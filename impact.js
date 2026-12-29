// Impact page: runs sim.js for "today" and "with Optima", then draws the results.
const F = window.OPTIMA, Sim = window.OptimaSim, forecast = window.OPTIMA_FORECAST;
const $ = id => document.getElementById(id);
const slotCapacity = F.carsPerMin * F.slotLen;
const CARS_PER_BLOCK = 5, SIM_MIN_PER_SEC = 3;
const TODAY = { follow: 0, mode: "different" };

const colour = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const one = n => n.toFixed(1), whole = n => Math.round(n).toLocaleString("en");
function clock(min) {
  const h = Math.floor(min / 60);
  return `${h % 12 || 12}:${String(min % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

// ---------- one rush, minute by minute ----------
// Counts at time t. "indoors" = wanted to leave already, but waits with the engine off.
function countsAt(cars, t) {
  const c = { indoors: 0, queue: 0, left: 0 };
  for (const car of cars) {
    if (car.out <= t) c.left++;
    else if (car.arrive <= t) c.queue++;
    else if (car.want <= t) c.indoors++;
  }
  return c;
}

const todayCars = Sim.runOnce(TODAY), todayAvg = Sim.average(TODAY);
let optimaCars, endMin, time = 0, playing = !matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- settings changed: run the simulation again ----------
function update() {
  const follow = $("follow").value / 100;
  const mode = document.querySelector("[name=mode]:checked").value;
  const avg = Sim.average({ follow, mode });
  optimaCars = Sim.runOnce({ follow, mode });
  endMin = Math.ceil(Math.max(todayCars.at(-1).out, optimaCars.at(-1).out) / 5) * 5;
  if (time > endMin) time = 0;
  $("followText").textContent = `${$("follow").value}%`;
  drawResults(avg);
  drawQueueChart();
  drawLearning(follow);
  drawFrame();
}

function drawResults(avg) {
  const change = (now, then) => {
    const pct = Math.round((now - then) / then * 100);
    return pct === 0 ? "No change" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}%`;
  };
  const rows = [
    ["Idling per car (minutes)", todayAvg.idleMin, avg.idleMin, one],
    ["Petrol used while idling (litres)", todayAvg.litres, avg.litres, whole],
    ["CO2 from idling (kg)", todayAvg.co2, avg.co2, whole],
    ["Average car drives out after (minutes)", todayAvg.outMin, avg.outMin, one],
    ["Last car drives out after (minutes)", todayAvg.lastOut, avg.lastOut, one]
  ];
  $("results").tBodies[0].innerHTML = rows.map(([name, a, b, show]) =>
    `<tr><td>${name}</td><td>${show(a)}</td><td>${show(b)}</td><td>${change(b, a)}</td></tr>`).join("");
  $("verdict").textContent = avg.outMin - todayAvg.outMin > 2
    ? "Sending this many drivers at the same time leaves the exit empty first, then creates a new queue."
    : "Optima does not get people home earlier on average. The exit is just as busy, but more drivers wait indoors with the engine off.";
  const later = avg.followOutMin - todayAvg.outMin, earlier = todayAvg.outMin - avg.otherOutMin;
  if (later > 1 && earlier > 1)
    $("verdict").textContent += ` Drivers who follow their time leave about ${whole(later)} minutes later than today, and everyone else leaves about ${whole(earlier)} minutes sooner.`;
}

// ---------- animation ----------
function drawRoad(side, cars) {
  const box = document.querySelector(`[data-side=${side}]`), canvas = box.querySelector("canvas");
  const c = countsAt(cars, time), g = canvas.getContext("2d");
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = devicePixelRatio || 1;
  canvas.width = w * scale; canvas.height = h * scale;
  g.scale(scale, scale);
  g.fillStyle = colour("--ground");
  g.fillRect(0, 0, w, h);
  // Exit barrier on the right: raised while cars are leaving.
  const exitX = w - 26, moving = c.queue > 0;
  g.fillStyle = colour("--ink");
  g.fillRect(exitX, h - 34, 6, 34);
  g.strokeStyle = colour("--yellow"); g.lineWidth = 5;
  g.beginPath(); g.moveTo(exitX + 3, h - 32);
  g.lineTo(moving ? exitX + 3 : exitX - 34, moving ? h - 72 : h - 32); g.stroke();
  // Queue: fills from the exit backwards, five lanes deep.
  const lanes = 5, laneH = h / lanes, step = Math.min(17, (exitX - 44) / Math.ceil(F.rushCars / CARS_PER_BLOCK / lanes));
  g.fillStyle = colour(`--${side}`);
  for (let i = 0; i < Math.ceil(c.queue / CARS_PER_BLOCK); i++) {
    const x = exitX - 40 - (Math.floor(i / lanes) + 1) * step;
    g.fillRect(x, (i % lanes) * laneH + 6, step - 3, laneH - 12);
  }
  box.querySelector(".counts").innerHTML =
    `<span><b>${c.queue}</b> queuing, engine on</span><span><b>${c.indoors}</b> waiting indoors</span><span><b>${c.left}</b> left</span>`;
}
function drawFrame() {
  drawRoad("today", todayCars);
  drawRoad("optima", optimaCars);
  $("simClock").textContent = `${Math.floor(time)} min`;
  const line = document.querySelector(".playhead");
  line.setAttribute("x1", queueX(time)); line.setAttribute("x2", queueX(time));
}
let lastFrame = 0;
function animate(now) {
  const seconds = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (playing) {
    time += seconds * SIM_MIN_PER_SEC;
    if (time > endMin) time = 0;
    drawFrame();
  }
  requestAnimationFrame(animate);
}
const showPlay = () => $("play").textContent = playing ? "Pause" : "Play";
$("play").onclick = () => { playing = !playing; showPlay(); };

// ---------- charts ----------
const tip = $("tip");
function addTips(chart, textFor) {
  chart.querySelectorAll(".hit").forEach((hit, i) => {
    hit.onpointermove = e => {
      tip.hidden = false;
      tip.textContent = textFor(i);
      tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + "px";
      tip.style.top = e.clientY - tip.offsetHeight - 10 + "px";
    };
    hit.onpointerleave = () => tip.hidden = true;
  });
}
const table = (head, rows) =>
  `<thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r =>
    `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>`;

const Q = { w: 580, h: 230, left: 40, right: 12, top: 10, bottom: 40 };
const queueX = t => Q.left + t / endMin * (Q.w - Q.left - Q.right);
function drawQueueChart() {
  const points = [];
  for (let t = 0; t <= endMin; t++)
    points.push({ t, today: countsAt(todayCars, t).queue, optima: countsAt(optimaCars, t).queue });
  const top = Math.ceil(Math.max(...points.map(p => Math.max(p.today, p.optima))) / 200) * 200;
  const y = v => Q.h - Q.bottom - v / top * (Q.h - Q.top - Q.bottom);
  const line = side => points.map((p, i) => `${i ? "L" : "M"}${queueX(p.t)} ${y(p[side])}`).join("");
  let svg = "";
  for (let v = 0; v <= top; v += 200)
    svg += `<line class="gridline" x1="${Q.left}" x2="${Q.w - Q.right}" y1="${y(v)}" y2="${y(v)}"/><text x="${Q.left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  for (let t = 0; t <= endMin; t += 10)
    svg += `<text x="${queueX(t)}" y="${Q.h - 20}" text-anchor="middle">${t}</text>`;
  svg += `<text x="${(Q.w + Q.left) / 2}" y="${Q.h - 2}" text-anchor="middle">Minutes since the rush began</text>`;
  svg += `<path class="line today" d="${line("today")}"/><path class="line optima" d="${line("optima")}"/><line class="playhead" y1="${Q.top}" y2="${Q.h - Q.bottom}"/>`;
  const step = queueX(1) - queueX(0);
  svg += points.map(p => `<rect class="hit" x="${queueX(p.t) - step / 2}" y="${Q.top}" width="${step}" height="${Q.h - Q.top - Q.bottom}"/>`).join("");
  $("queueChart").innerHTML = `<svg viewBox="0 0 ${Q.w} ${Q.h}" role="img" aria-label="Line chart of cars queuing over time, today and with Optima">${svg}</svg>`;
  addTips($("queueChart"), i => `Minute ${points[i].t}\nToday: ${points[i].today} cars\nWith Optima: ${points[i].optima} cars`);
  $("queueTable").innerHTML = table(["Minute", "Today", "With Optima"],
    points.filter(p => p.t % 5 === 0).map(p => [p.t, p.today, p.optima]));
}

function drawForecast() {
  const slots = forecast.slots, over = slots.filter(s => s.cars > slotCapacity);
  const busiest = slots.reduce((a, b) => b.cars > a.cars ? b : a);
  $("forecastText").textContent = over.length
    ? `At ${clock(busiest.start)}, about ${busiest.cars} cars want to leave but the exit clears only ${slotCapacity} (dark bar). Optima moves drivers into the quiet slots around it.`
    : `No slot is over the exit's limit of ${slotCapacity} cars today.`;
  const w = 1180, h = 260, left = 44, right = 12, topPad = 20, bottom = 30;
  const top = Math.ceil(Math.max(slotCapacity, busiest.cars) / 200) * 200;
  const band = (w - left - right) / slots.length, bar = Math.min(24, band - 4);
  const y = v => h - bottom - v / top * (h - topPad - bottom);
  let svg = "";
  for (let v = 0; v <= top; v += 200)
    svg += `<line class="gridline" x1="${left}" x2="${w - right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  slots.forEach((s, i) => {
    const x = left + i * band + (band - bar) / 2, tall = y(0) - y(s.cars), r = Math.min(4, tall);
    svg += `<path class="bar ${s.cars > slotCapacity ? "over" : ""}" d="M${x} ${y(0)}v${-(tall - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${tall - r}z"/>`;
    if (s === busiest) svg += `<text class="strong" x="${x + bar / 2}" y="${y(s.cars) - 6}" text-anchor="middle">${s.cars}</text>`;
    if (s.start % 60 === 0) svg += `<text x="${left + i * band}" y="${h - 8}" text-anchor="middle">${clock(s.start).replace(":00", "")}</text>`;
  });
  svg += `<line class="limit" x1="${left}" x2="${w - right}" y1="${y(slotCapacity)}" y2="${y(slotCapacity)}"/><text class="strong" x="${left + 6}" y="${y(slotCapacity) - 7}">Exit limit: ${slotCapacity} cars</text>`;
  svg += slots.map((s, i) => `<rect class="hit" x="${left + i * band}" y="${topPad}" width="${band}" height="${h - topPad - bottom}"/>`).join("");
  $("forecastChart").innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Bar chart of forecast departures in each 15 minutes against the exit limit">${svg}</svg>`;
  addTips($("forecastChart"), i => `${clock(slots[i].start)} to ${clock(slots[i].start + F.slotLen)}\n${slots[i].cars} cars want to leave\nExit limit: ${slotCapacity}`);
  $("forecastTable").innerHTML = table(["Slot starts", "Cars", "Exit limit"], slots.map(s => [clock(s.start), s.cars, slotCapacity]));
}

function drawErrors() {
  const e = forecast.errors;
  if (!e) { $("errorsNote").textContent = "The trained model has not been exported yet."; return; }
  const row = (name, x) => [`${name} (${whole(x.slots)} slots)`, one(x.baseline), one(x.model)];
  $("errors").innerHTML = table(["Average error, cars per slot", "Simple average", "AI model"],
    [row("All slots", e.all), row("Days without an event", e.no_event_days), row("Rush after an event", e.event_rush)]);
  $("errorsNote").textContent = `Tested on ${e.test_days} later days the model never saw. The data is synthetic and we built the patterns into it, so this shows the method works, not how accurate it would be in a real car park. Days without an event are compared with the average of such days only. Most of the gain comes from knowing about events.`;
}

// Optima starts with a guess, then corrects it after every rush.
function drawLearning(follow) {
  const firstGuess = follow >= 0.5 ? 0.3 : 0.6; // deliberately wrong
  let estimate = firstGuess;
  const rows = [];
  for (let rush = 1; rush <= 5; rush++) {
    const r = Sim.average({ follow, mode: "different", expected: estimate });
    rows.push([`Rush ${rush}`, `${Math.round(estimate * 100)}%`, one(r.idleMin), one(r.lastOut)]);
    estimate = Sim.updateFollowRate(estimate, follow);
  }
  $("learnText").textContent = `Suppose Optima first guesses that ${firstGuess * 100}% will follow, but ${Math.round(follow * 100)}% really do. After each rush it moves its estimate halfway to what happened. If it guesses too high, a queue forms. If it guesses too low, the last cars leave later than needed.`;
  $("learning").innerHTML = table(["Different times", "Optima's estimate", "Idling (min)", "Last car out (min)"], rows);
}

// ---------- start ----------
$("place").textContent = F.place;
$("lead").textContent = `A simulated sharp rush, such as an event ending: ${F.rushCars} cars, one exit that clears ${F.carsPerMin} a minute. A gentler rush would save less. Move the slider to see what happens when more drivers wait indoors for their own time.`;
$("follow").value = F.followRate * 100;
$("follow").oninput = update;
document.querySelectorAll("[name=mode]").forEach(r => r.onchange = update);
addEventListener("resize", drawFrame);
drawForecast();
drawErrors();
update();
showPlay();
requestAnimationFrame(animate);

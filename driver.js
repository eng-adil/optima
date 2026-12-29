// Driver website: work out which slots are open, then give each driver
// their own exact minute inside the slot they choose.
const F = window.OPTIMA;
const forecast = window.OPTIMA_FORECAST.slots;
const $ = id => document.getElementById(id);
const ticket = new URLSearchParams(location.search).get("t") || "A-4827";
const slotCapacity = F.carsPerMin * F.slotLen;
const openedAt = Date.now();
let want = 18 * 60;

// ---------- time ----------
const nowMin = () => F.demoNow + (Date.now() - openedAt) / 60000;
function clock(min) {
  const m = Math.floor(min), h = Math.floor(m / 60);
  return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
const bigClock = min => clock(min).replace(/ (am|pm)/, '<small class="ap"> $1</small>');
const money = qr => qr === 0 ? "Free" : `QR ${Number.isInteger(qr) ? qr : qr.toFixed(2)}`;

// ---------- bookings, shared with the impact page through localStorage ----------
const KEY = "optima.bookings";
const loadBookings = () => JSON.parse(localStorage.getItem(KEY) || "[]");
const saveBookings = list => localStorage.setItem(KEY, JSON.stringify(list));
const myBooking = () => loadBookings().find(b => b.ticket === ticket);
function saveMine(changes) {
  const mine = { ...myBooking(), ticket, ...changes };
  saveBookings([...loadBookings().filter(b => b.ticket !== ticket), mine]);
}

// ---------- slot rules ----------
function getSlots() {
  const others = loadBookings().filter(b => b.ticket !== ticket);
  let waiting = 0; // cars still queuing from the slot before
  return forecast.map(({ start, cars }) => {
    const notUsingOptima = cars * (1 - F.followRate);
    const booked = (F.demoBookings[start] || 0) + others.filter(b => b.slot === start).length;
    const expected = waiting + notUsingOptima + booked;
    const slot = {
      start,
      booked,
      queueMin: Math.round(waiting / F.carsPerMin),
      placesLeft: Math.floor(slotCapacity * F.safeShare - expected),
      deal: F.discounts.find(d => expected / slotCapacity < d.below) || F.discounts.at(-1)
    };
    waiting = Math.max(0, expected - slotCapacity);
    return slot;
  });
}
const visibleSlots = () =>
  getSlots().filter(s => s.start + F.slotLen > nowMin() + F.walkMin + 1);

// Best slot: close to the time the driver wants, with the biggest discount.
function bestSlot(slots) {
  const score = s => Math.abs(s.start - want) / F.slotLen
    + (s.start < want ? 0.5 : 0) - 6 * s.deal.off;
  return slots.filter(s => s.placesLeft > 0).sort((a, b) => score(a) - score(b))[0];
}

// Exact minute: the one with the fewest bookings, so drivers are spread out.
function pickMinute(slot) {
  const mine = loadBookings().filter(b => b.ticket !== ticket && b.slot === slot.start);
  const seeded = F.demoBookings[slot.start] || 0;
  const earliest = Math.ceil(nowMin() + F.walkMin);
  let options = [];
  for (let i = 0; i < F.slotLen; i++) {
    const minute = slot.start + i;
    if (minute < earliest) continue;
    const count = Math.floor(seeded / F.slotLen) + (i < seeded % F.slotLen ? 1 : 0)
      + mine.filter(b => b.exit === minute).length;
    options.push({ minute, count });
  }
  if (!options.length) return undefined;
  const least = Math.min(...options.map(o => o.count));
  options = options.filter(o => o.count === least);
  const spread = [...ticket].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return options[spread % options.length].minute;
}

// ---------- screens ----------
function show(view) {
  for (const v of ["start", "slots", "pass", "result"]) $("view-" + v).hidden = v !== view;
  document.body.dataset.view = view;
  if (view === "slots") drawSlots();
  if (view === "pass") drawPass();
  scrollTo(0, 0);
}
// The evening ahead as stacks of cars, one stack for each 15 minutes.
const CARS_EACH = 20;
function drawStart() {
  const slots = forecast.filter(s => s.start + F.slotLen > nowMin() + F.walkMin + 1);
  const busiest = slots.reduce((a, b) => b.cars > a.cars ? b : a);
  const col = 34, row = 16, floor = Math.round(busiest.cars / CARS_EACH) * row + 6;
  const peakAt = slots.indexOf(busiest), labelLeft = peakAt > slots.length / 2;
  const labelX = labelLeft ? peakAt * col - 8 : (peakAt + 1) * col + 8;
  const stacks = slots.map((s, i) => {
    const cars = Array.from({ length: Math.max(1, Math.round(s.cars / CARS_EACH)) }, (_, k) =>
      `<use href="#car" x="${i * col + 2}" y="${floor - (k + 1) * row}" width="28" height="14" style="--i:${k}"/>`);
    const label = i % 2 ? "" : `<text x="${i * col + 16}" y="${floor + 18}" text-anchor="middle">${clock(s.start).slice(0, -3)}</text>`;
    return `<g class="${s === busiest ? "peak" : ""}"><title>${clock(s.start)}: about ${Math.round(s.cars)} cars</title>${cars.join("")}${label}</g>`;
  });
  $("rush").setAttribute("viewBox", `0 0 ${slots.length * col} ${floor + 24}`);
  $("rush").setAttribute("aria-label", `Cars expected to leave this evening. The rush is at ${clock(busiest.start)}.`);
  $("rush").innerHTML = stacks.join("") + `<text class="call" text-anchor="${labelLeft ? "end" : "start"}">
    <tspan x="${labelX}" y="42">Rush at</tspan><tspan x="${labelX}" y="80">${clock(busiest.start)}</tspan></text>
    <text x="${labelX}" y="106" text-anchor="${labelLeft ? "end" : "start"}">Each car stands for ${CARS_EACH}</text>`;
  $("offer").textContent = `${F.discounts[0].label} at quiet times`;
}
function drawSlots() {
  const slots = visibleSlots(), best = bestSlot(slots);
  $("wantTime").textContent = clock(want);
  // Our suggestion comes first and biggest, then every other time in order.
  const ordered = best ? [best, ...slots.filter(s => s !== best)] : slots;
  $("slots").replaceChildren(...ordered.map(s => {
    const li = document.createElement("li"), full = s.placesLeft <= 0;
    const queue = s.queueMin ? `, ${s.queueMin} min queue` : "";
    li.innerHTML = `<button class="slot">${s === best ? '<span class="tag">Best for you</span>' : ""}
      <time>${bigClock(s.start)}</time><b>${full ? "Full" : s.deal.label + queue}</b></button>`;
    const button = li.querySelector("button");
    button.disabled = full;
    if (!full && s.deal.off) button.classList.add("off" + s.deal.off * 100);
    button.classList.toggle("best", s === best);
    li.classList.toggle("top", s === best);
    button.onclick = () => {
      const exit = pickMinute(s);
      if (exit === undefined) return drawSlots(); // that slot has just passed
      saveMine({ slot: s.start, exit, pay: F.parkingFee * (1 - s.deal.off), status: "booked" });
      show("pass");
    };
    return li;
  }));
}
function drawPass() {
  const b = myBooking();
  $("exitTime").innerHTML = bigClock(b.exit);
  $("walkTime").innerHTML = bigClock(b.exit - F.walkMin);
  $("window").textContent = `On time from ${clock(b.exit - F.graceMin)} to ${clock(b.exit + F.graceMin)}`;
  $("pay").innerHTML = money(b.pay) + (b.pay < F.parkingFee ? ` <s><span class="sr">instead of </span>${money(F.parkingFee)}</s>` : "");
  tick();
}
function finish(status) {
  const b = myBooking(), onTime = status === "on_time";
  saveMine({ status });
  document.body.dataset.result = status;
  $("resTitle").textContent = onTime ? "Right on time" : "You missed your time";
  $("resPay").textContent = money(onTime ? b.pay : F.parkingFee);
  $("resText").textContent = onTime
    ? (b.pay < F.parkingFee ? `You saved ${money(F.parkingFee - b.pay)}` : "Normal price")
    : "Normal price, no fine";
  show("result");
}
function tick() {
  $("clock").textContent = clock(nowMin());
  const b = myBooking();
  if (b && !$("view-pass").hidden) {
    const left = Math.max(0, Math.ceil(b.exit - F.walkMin - nowMin()));
    $("countdown").textContent = left ? `Relax for ${left} more minutes` : "Time to walk to your car";
    const waited = (nowMin() - F.demoNow) / (b.exit - F.demoNow);
    $("roadCar").style.left = `calc(${Math.min(1, waited)} * (100% - 84px))`;
  }
}

document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => show(b.dataset.go));
document.querySelectorAll("[data-result]").forEach(b => b.onclick = () => finish(b.dataset.result));
const moveWant = step => {
  want = Math.min(F.closeMin - F.slotLen, Math.max(Math.floor(F.demoNow / 15) * 15, want + step));
  drawSlots();
};
$("earlier").onclick = () => moveWant(-F.slotLen);
$("later").onclick = () => moveWant(F.slotLen);
$("restart").onclick = () => {
  saveBookings(loadBookings().filter(b => b.ticket !== ticket));
  show("start");
};
drawStart();
tick();
setInterval(tick, 1000);
show(myBooking()?.status === "booked" ? "pass" : "start");

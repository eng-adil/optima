// Exit queue simulation. One rush, one exit, first come first served.
// Pure functions with no page code, so sim_test.html and impact.js share them.
window.OptimaSim = (() => {
  const F = window.OPTIMA;

  // Our assumptions about driver behaviour. Minute 0 = the rush starts.
  const A = {
    wantMean: 3, wantSd: 3,    // when drivers would like to leave
    sameMinute: 20, sameSd: 2, // "same time": everyone is sent to minute 20
    jitterSd: 1.5,             // how closely drivers keep their own minute
    learnShare: 0.5            // weight of the newest rush in the follow-rate estimate
  };

  // Repeatable random numbers: the same seed always gives the same rush.
  function makeRandom(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const normal = (rand, mean, sd) =>
    mean + sd * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

  // follow:   share of drivers who really keep their Optima time (0 to 1)
  // mode:     "same" (one time for everyone) or "different" (own minute each)
  // expected: the follow rate Optima planned for; leave out for a perfect guess
  function runOnce({ follow, mode, expected = follow, seed = 1 }) {
    const rand = makeRandom(seed);
    const followers = Math.round(F.rushCars * follow);
    // Optima starts sending followers once it thinks everyone else has cleared.
    const firstMinute = F.rushCars * (1 - expected) / F.carsPerMin;

    const cars = [];
    for (let i = 0; i < F.rushCars; i++) {
      const want = Math.max(0, normal(rand, A.wantMean, A.wantSd));
      let arrive = want;
      if (i < followers) {
        arrive = mode === "same"
          ? normal(rand, A.sameMinute, A.sameSd)
          : firstMinute + i / F.carsPerMin + normal(rand, 0, A.jitterSd);
        arrive = Math.max(0, arrive);
      }
      cars.push({ want, arrive, follows: i < followers });
    }

    // The queue: a car leaves when it has arrived and the exit is free.
    cars.sort((a, b) => a.arrive - b.arrive);
    let exitFree = 0;
    for (const car of cars) {
      car.out = Math.max(car.arrive, exitFree);
      exitFree = car.out + 1 / F.carsPerMin;
    }
    return cars;
  }

  const mean = list => list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN;

  // Average several random rushes, so one lucky run does not decide the result.
  function average(options, runs = 20, firstSeed = 1) {
    const idle = [], out = [], last = [], followOut = [], otherOut = [];
    for (let r = 0; r < runs; r++) {
      const cars = runOnce({ ...options, seed: firstSeed + r });
      idle.push(mean(cars.map(c => c.out - c.arrive)));
      out.push(mean(cars.map(c => c.out)));
      last.push(cars[cars.length - 1].out);
      followOut.push(mean(cars.filter(c => c.follows).map(c => c.out)));
      otherOut.push(mean(cars.filter(c => !c.follows).map(c => c.out)));
    }
    const idleMin = mean(idle);
    const litres = F.rushCars * idleMin / 60 * F.idleLitresPerHour;
    return {
      idleMin, litres, co2: litres * F.co2PerLitre, outMin: mean(out), lastOut: mean(last),
      followOutMin: mean(followOut), otherOutMin: mean(otherOut)
    };
  }

  // After each rush, move the estimate part of the way to what really happened.
  const updateFollowRate = (estimate, observed) =>
    estimate + A.learnShare * (observed - estimate);

  return { A, runOnce, average, updateFollowRate };
})();

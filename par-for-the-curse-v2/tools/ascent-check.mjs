// Smoke test for the local game. Run from the V2 title screen on localhost:
// await import('./tools/ascent-check.mjs').then(m => m.checkAscent(window.__g))
// Uses the real collision geometry and movers, with a private simulation clock.
export function checkAscent({ course, world, THREE }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const frame = course.holes[1].frame;
  const R = course.holes[1].tee.y;
  const ok = (test, why) => { if (!test) throw new Error(why); };
  const sim = new world.constructor();
  sim.cols = world.cols;
  sim.movers = world.movers;
  const tick = 1 / 60;
  const wind = V();
  function launch(p, v, delay, seconds, wedge = false) {
    const b = { p: p.clone(), v, spin: 0, gN: V(0, 1, 0), gVel: V(), airT: 0, grounded: false };
    let rest = 0, land = true;
    sim.t = delay;
    sim.advance(sim.t, tick);
    for (let j = 0; j < seconds / tick; j++) {
      sim.stepBall(b, tick, (b, dt) => {
        course.windAt(b.p, wind);
        b.v.addScaledVector(wind, dt * (b.grounded ? .35 : 1));
        const z = b.grounded && course.zoneAt(b.p);
        b.surfOverride = z && z.type !== 'tee' && z.type !== 'water' ? z.type : null;
        if (z?.type === 'water') b.wet = true;
      });
      if (b.grounded && land && (j + 1) * tick > .05) {
        land = false;
        if (wedge) {
          const vn = b.v.dot(b.gN);
          b.v.addScaledVector(b.gN, -vn).multiplyScalar(.45).addScaledVector(b.gN, vn);
        }
      }
      if (!b.grounded && b.airT > .5) land = true;
      rest = b.grounded && b.v.length() < .1 ? rest + tick : 0;
      b.time = (j + 1) * tick;
      if (b.wet || rest > .9 || b.p.y < -36) break;
    }
    return b;
  }

  // Find a legal three-pitch line per hole under the club's clean-strike limit.
  // Use actual end lies for the following shots and wait for shutters to pass.
  function pitch(from, to, h, key, goal) {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const height = to.y - from.y;
    const angle = THREE.MathUtils.degToRad(51);
    const okLie = key === 'green' ? 6 : 4.7;
    for (const lead of (to !== goal ? [-.4, 0, .4] : [2.3, 3.8, 1, 5.1, -.3, 6.6, 8])) {
      const run = distance - lead;
      const speed = Math.sqrt(11 * run * run / (2 * (run * Math.tan(angle) - height))) / Math.cos(angle);
      if (!(speed > 0 && speed < 20.5)) continue;
      for (const delay of [0, 1.4, 2.7]) {
        const v = to.clone().sub(from);
        v.y = 0;
        v.x -= .5 * (course.windFor(h.i, wind) ? wind.x : 0) * (run / (speed * Math.cos(angle))) ** 2;
        v.normalize().multiplyScalar(speed * Math.cos(angle));
        v.y = speed * Math.sin(angle);
        const b = launch(from, v, delay, 12, true);
        if (!b.wet && b.v.length() < .1 && Math.abs(b.p.y - goal.y) < .15 && b.p.distanceTo(goal) < okLie) {
          return { p: b.p, speed: +speed.toFixed(1), delay };
        }
      }
    }
    return null;
  }

  const lines = [];
  const prior = course.winds.map(w => w.gust.v);
  try {
    for (const c of world.cols) {
      if (c.tag !== 'bank') continue;
      const a = V(), b = V(), d = V();
      for (let i = 0; i < c.tris.length; i += 9) {
        a.fromArray(c.tris, i);
        b.fromArray(c.tris, i + 3).sub(a);
        d.fromArray(c.tris, i + 6).sub(a);
        ok(b.cross(d).lengthSq() > 1e-12, 'Degenerate ' + c.tag + ' on ' + c.hole);
      }
    }
    for (const w of course.winds) w.gust.v = 1;
    for (const h of course.holes.slice(1)) {
      const f = h.frame;
      for (const at of [h.tee, h.cup]) {
        const ground = world.groundAt(at.x, at.y + .4, at.z);
        ok(ground && Math.abs(ground.y - (at.y - (at === h.tee ? R : 0))) < .01, 'No support on hole ' + h.i);
      }
      for (let x = 0; x <= 79; x += .5) {
        const p = f.w(x, 30, 0);
        const g = world.groundAt(p.x, p.y, p.z);
        ok(g && g.y >= f.o.y - .01, 'Gap at ' + h.i + '/' + x);
        // Sample inside each segment, away from exact shared triangle edges.
        const right = f.w(x + .01, 30, 6.05);
        const turf = world.groundAt(right.x, right.y, right.z);
        for (const side of [7.3, 8.7]) {
          const edge = f.w(x + .01, 30, side);
          const floor = world.groundAt(edge.x, edge.y, edge.z);
          ok(turf && floor && Math.abs(floor.y - turf.y) < .02, 'Missing right turf at ' + h.i + '/' + x);
        }
      }
      const base = h.aims.map(([x, z, y]) => f.w(x, y + R, z));
      const cup = h.cup.clone().add(V(0, R, 0));
      const targets = h.i === 3 ? [base[1], cup] : [...base, cup];
      const shots = [];
      let start = h.tee;
      for (const goal of targets) {
        const landing = h.i === 3 && goal === base[1] ? base[0] : goal;
        const shot = pitch(start, landing, h, goal === cup ? 'green' : 'shelf', goal);
        ok(shot, 'No playable wedge route on ' + h.i + ' at shot ' + (shots.length + 1));
        shots.push(shot.speed + (shot.delay ? '+' + shot.delay : ''));
        start = shot.p;
      }
      lines.push({ hole: h.i, shots: shots.join(' / ') });
    }
    // An 18 m/s shank should ride up to the rim and come back onto the turf.
    for (const side of [-1, 1]) {
      const bank = launch(frame.w(26, 5 + R, 0), V(side * 18, 0, 0), 0, 10);
      ok(Math.abs(bank.p.x) < 9 && Math.abs(bank.p.y - 5) < .1, 'Bank failed on side ' + side);
    }
    const lie = frame.w(26, 5 + R, 7.3);
    ok(launch(lie, V(), 0, 3).p.distanceTo(lie) < .01, 'Level grass should hold the ball');
    // A hard, downhill drive straight across the shelves can still reach the foot.
    const run = launch(frame.w(711, 162 + R, 6.2), V(0, 0, 28), 0, 60);
    ok(run.time < 60 && Math.abs(run.p.y - R) < .02 && !run.wet &&
      course.holeAt(run.p, 9) === 1, 'Full downhill roll failed');
    return { lines, fullFallSeconds: +run.time.toFixed(2) };
  } finally {
    course.winds.forEach((w, i) => { w.gust.v = prior[i]; });
    world.advance(world.t, tick);
  }
}

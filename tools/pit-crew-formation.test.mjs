// Run alongside tools/dev.mjs on localhost. No production accounts or saves.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await browser.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (/GL_INVALID|Using sprite renderer/.test(m.text())) errors.push(m.text());
  });
  await p.goto('http://localhost:' + (process.env.PORT || 3187) + '/pit-crew-2027/?splash=0');
  await p.waitForFunction(() => window.__pc?.scene);
  const result = await p.evaluate(async () => {
    __pc.speed = 0;
    const { walk, wander } = await import('./js/footwork.js');
    const { skeleton } = await import('./js/rig.js');
    const { Formation } = await import('./js/motion.js');
    const { buildCircuit } = await import('./js/circuit.js');
    const { bakeMap, BAY, WALL_END } = await import('./js/scene.js');
    const { Race, PIT_IN, PIT_OUT, IN_T, OUT_T } = await import('./js/race.js');
    const { TRACKS, PEOPLE } = await import('./js/data.js');
    const { portrait } = await import('./js/gfx.js');
    function check(ok, message) {
      if (!ok) throw Error(message);
    }
    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    let plants = 0;
    for (const goal of [
      [-1, 9.8, -1.57],
      [0.05, -2.87, -1.57],
      [1, 1.46, 2.62],
      [-4, 2.35, 0.2],
    ]) {
      let last = {};
      for (let j = 0; j <= 1200; j++) {
        const gait = walk([0.05, 1.46, 2.61], goal, j / 1200);
        const { limbs } = skeleton(j / 120, 0, 0.2, 0.8, 0.3, 0, { gait });
        const c = Math.cos(gait.yaw),
          s = Math.sin(gait.yaw);
        let support = 0;
        for (const {
          side,
          leg: { end: f },
        } of limbs) {
          if (f.y > 0.10600001) {
            delete last[side];
            continue;
          }
          support++;
          const ground = [gait.x + c * f.x + s * f.z, gait.z - s * f.x + c * f.z];
          if (last[side]) {
            check(near(last[side], ground), 'moving planted boot');
            plants++;
          }
          last[side] = ground;
          if (f.y < 0.10599) throw Error('buried heel');
          if (gait.feet[-side].y > 0.215)
            check(Math.hypot(gait.x - ground[0], gait.z - ground[1]) < 0.125, 'unsupported stance');
        }
        check(support > 0, 'both feet in air');
      }
    }
    let folded = 0;
    for (let idleTime = 0; idleTime < 40; idleTime += 0.1) {
      const gait = wander({ seed: 12, idleTime }, [1.08, 1.34]);
      if (gait.fold === 1) {
        folded++;
        const { limbs } = skeleton(idleTime, 0.058, 0.44, 0.8, 0.25, 0, { gait, relax: 1, fold: 1 });
        for (const { side, arm } of limbs) check(side * arm.end.z < 0 && arm.end.x > 0.27, 'folded glove');
        check(gait.feet[1].y < 0.107 && gait.feet[-1].y < 0.107, 'folding while walking');
      }
    }
    check(folded > 100, 'insufficient rest time');
    for (const track of TRACKS) {
      const circuit = buildCircuit(track);
      check(
        WALL_END > 2 * BAY + 5 &&
          circuit.pose(PIT_IN)[0] < -WALL_END - 12 &&
          circuit.pose(PIT_OUT)[0] > WALL_END + 12,
        'pit gate clearance',
      );
      circuit.mesh.geometry.dispose();
      circuit.mesh.material.dispose();
      const m = bakeMap(track, 104, 66);
      const at = (state, stateT, dist = 0) => m.position({ state, stateT, dist });
      check(near(at('in', 0), at('run', 0, PIT_IN)), 'entry');
      check(near(at('in', IN_T), at('box', 0)), 'pit stall');
      check(near(at('box', 0), at('out', 0)), 'exit from stall');
      check(near(at('out', OUT_T), at('run', 0, PIT_OUT)), 'merge');
      check(at('wait', 0)[0] < at('box', 0)[0], 'queue order');
      check(at('box', 0)[1] > at('run', 0)[1] + 5, 'garage-side lane clearance');
    }
    const race = new Race(TRACKS[0], { flagChance: 0 });
    race.start();
    for (const c of race.cars) c.dist = race.laps - 0.0001;
    race.cars[1].dist -= 0.01;
    race.update(1 / 60);
    const winner = race.cars[0],
      finish = winner.finish,
      fuel = winner.fuel,
      dist = winner.dist;
    check(finish != null && !race.over, 'leader crossed');
    race.update(1 / 60);
    check(winner.dist > dist && winner.dist - dist < 1 / (winner.base * 60), 'slower cooldown');
    for (let i = 0; i < 60; i++) race.update(1 / 60);
    const after = winner.dist,
      time = race.time;
    race.update(1 / 60);
    check(
      race.over && winner.dist > after && race.time === time && winner.finish === finish && winner.fuel === fuel,
      'motion after classification',
    );
    const f = new Formation(),
      cars = [
        { dist: 10, state: 'run' },
        { dist: 9, state: 'run' },
      ];
    const tick = (n) => {
      for (let i = 0; i < n; i++) f.update(1 / 60, null, null, cars, false, 11);
    };
    tick(90);
    check(f.pack === 0, 'early stand-down');
    cars[1].box = true;
    tick(180);
    check(f.deploy === 1 && f.ready === 0, 'box call');
    cars[1].state = 'in';
    tick(50);
    check(f.ready === 1, 'arrival');
    Object.assign(cars[1], { state: 'run', dist: 10, box: false });
    tick(580);
    check(f.pack === 1 && f.deploy === 0, 'final lap');
    const sprites = Object.values(PEOPLE).map((p) => portrait(p, 1).toDataURL());
    check(new Set(sprites).size === 8 && sprites.every((s) => s.length > 5000), 'portrait sheet');
    const now = Date.now;
    try {
      for (let seed = 1; seed <= 100; seed++) {
        Date.now = () => seed;
        __pc.go('practice');
        const mods = __pc.scene.stop.mods;
        check(!mods.has('heat') || !mods.has('cold'), 'incompatible practice temperatures');
      }
    } finally {
      Date.now = now;
    }
    __pc.go('practice');
    __pc.step(102);
    const st = __pc.scene.stop;
    st.press('space');
    __pc.step(52);
    st.press('d');
    __pc.step(40);
    for (const variant of [1, 2, 3]) {
      st.repair = { variant, st: 'combo', idx: 0, seq: ['up', 'right'], lock: 0, t: 0, shake: 0 };
      __pc.step(1);
      st.press('up');
      st.releaseKey('up');
      st.press('right');
      st.releaseKey('right');
      check(st.repair.st === 'fit', 'nose release');
      __pc.step(12);
      __pc.step(20);
      check(st.repair.st === 'done', 'nose refit');
    }
    return { plants, tracks: TRACKS.length, portraits: sprites.length };
  });
  assert.deepEqual(errors, []);
  console.log(result);
} finally {
  await browser.close();
}

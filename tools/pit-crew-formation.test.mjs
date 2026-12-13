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
    const { walk } = await import('./js/footwork.js');
    const { skeleton } = await import('./js/rig.js');
    const { Formation } = await import('./js/motion.js');
    const { bakeMap } = await import('./js/scene.js');
    const { PIT_IN, PIT_OUT, IN_T, OUT_T } = await import('./js/race.js');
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
    for (const track of TRACKS) {
      const m = bakeMap(track, 104, 66);
      const at = (state, stateT, dist = 0) => m.position({ state, stateT, dist });
      check(near(at('in', 0), at('run', 0, PIT_IN)), 'entry');
      check(near(at('in', IN_T), at('box', 0)), 'pit stall');
      check(near(at('box', 0), at('out', 0)), 'exit from stall');
      check(near(at('out', OUT_T), at('run', 0, PIT_OUT)), 'merge');
      check(at('wait', 0)[0] < at('box', 0)[0], 'queue order');
      check(at('box', 0)[1] > at('run', 0)[1] + 5, 'garage-side lane clearance');
    }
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

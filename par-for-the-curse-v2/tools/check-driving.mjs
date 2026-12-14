// Run with Node and three@0.160.0. Optional arguments select a single stage and frame rate.
// Drive the real Cart over the complete mountain using keyboard inputs and the horn.
// No renderer required. A missing puzzle, falling below the road, a pendulum hit or
// failing to reach the next bay within 36 seconds should fail the run.
import assert from 'node:assert/strict';
import { Scene, Vector3 } from 'three';
import { World, Collider, BALL_R } from '../js/physics.js';
import { Cart, BUMP, collideBody } from '../js/cart.js';

const ctx = new Proxy({}, { get: (t, k) => t[k] ?? (() => {}) });
globalThis.HTMLCanvasElement = class {
  getContext() { return ctx; }
  toDataURL() { return 'data:,'; }
};
globalThis.document = { createElement: () => new HTMLCanvasElement() };
const { Course, frames } = await import('../js/course.js');
const world = new World(), scene = new Scene();
const course = new Course(scene, world);
const lane = -15.6;
const { plates, gates, lifts, wreckers, rocks, bridges } = course.puzzles;

// A collapsed bank triangle adjacent to the real surface should not poison a
// contact normal. Before filtering degenerates this produced NaN on left hooks.
const taper = new Collider('mesh', { tag: 'bank', tris: new Float32Array([
  0, 0, 0, 0, 0, 1, 1, 0, 1,
  0, 0, 0, 0, 0, 0, 1, 0, 1,
]) });
const normal = new Vector3(), point = new Vector3();
assert(taper.contact(new Vector3(0.1, 0.01, 0.1), BALL_R, normal, point) > 0 && normal.y > 0.99);

function checkBoundary(F) {
  const c = new Cart(scene, { p: F.w(2, 0, 0), yaw: F.yaw });
  for (let i = 0; i < 120; i++) c.update(1 / 60, { throttle: 1, steer: 0 }, world);
  const limit = F.local(c.pos).x;
  assert(limit > 7 && limit < 8.65, 'A cart must stop at the white line');
  for (let i = 0; i < 45; i++) c.update(1 / 60, { throttle: -1, steer: 0 }, world);
  assert(F.local(c.pos).x < limit - 1, 'The cart must be able to reverse');
  scene.remove(c.mesh);
  const walker = F.w(8.65, 0, 0);
  collideBody(world, walker, [new Vector3(0, 0.55, 0)], 0.17, 0.46);
  assert(Math.abs(F.local(walker).x - 8.65) < 1e-4, 'Walkers may cross the line');
}

function resetPuzzles() {
  for (const k of rocks) { k.p.copy(k.home); k.v.set(0, 0, 0); k.lost = 0; }
  for (const p of plates) { p.bridge.until = -9; p.on = false; }
  for (const g of gates) { g.open = 0; g.until = -9; }
  for (const b of bridges) { b.down = 0; b.until = -9; }
}

function test(n, fps) {
  resetPuzzles();
  const F = frames[n], dt = 1 / fps;
  const c = new Cart(scene, { p: F.w(-2, 0, lane), yaw: F.yaw });
  const route = course.cartRoute[n].map(p => F.local(p));
  const bridge = bridges.find(b => b.col.hole === n);
  const aimLine = x => {
    const i = route.findIndex(v => v.x >= x);
    if (i < 1) return lane;
    const a = route[i - 1], b = route[i];
    return a.z + (b.z - a.z) * (x - a.x) / (b.x - a.x);
  };
  let phase = 0, lastHonk = -10, status = 'timeout';
  for (let frame = 0; frame < fps * 36; frame++) {
    const t = frame * dt;
    const { x, y, z } = F.local(c.pos);
    if (y < -3) { status = 'fell'; break; }
    if (course.inBay(c.pos, n)) { status = 'pass'; break; }
    const ahead = Math.max(1.3, Math.abs(c.speed) * 0.4);
    let target = aimLine(x + ahead), speed = 7.5, brake = false;
    if (n === 3 && x > 22 && x < 38 && bridge.down < 1) speed = 5.5;
    if (n === 5 && x > 17 && x < 36) {
      const u = lifts[0].at(t);
      if (!phase && u === 0 && lifts[0].at(t + 1.25) === 0 && x > 25) phase = 1;
      if (phase === 1 && u === 1) phase = 2;
      speed = phase === 2 ? 5.2 : Math.min(4.3, Math.sqrt(28 * Math.max(0, (phase ? 32 : 28.5) - x)));
      brake = speed === 0;
    }
    if (n === 6) {
      // Push the boulder, reverse for clearance, then drive around it.
      if (x > 18 && x < 32.4) target = lane - 1.9;
      if (x > 17 && x < 33) speed = 3.5;
      if (x >= 32.4 && !phase) phase = 1;
      if (phase === 1) {
        if (Math.abs(c.speed) > 0.1) brake = true;
        else phase = 2;
      }
      if (phase === 2) {
        target = lane - 1.9;
        speed = -2.3;
        if (x < 28) phase = 3;
      }
      if (phase === 3) { target = lane; speed = 4.5; }
    }
    if (n === 7) speed = x < 38 ? 14 : x < 51 ? 5.5 : 7;
    if (n === 8) {
      if (x > 21 && x < 26) target = lane - 3;
      if (x >= 26 && x < 35) target = lane + 0.6;
      if (x > 18 && x < 42) speed = 4.5;
      if (x > 40.4 && x < 42 && bridge.down < 1) brake = true;
    }
    if (n === 9) {
      // Stop beyond the landing until there's a window to clear the pendulum.
      speed = x < 38 ? 14 : x < 53 ? 5 : 7;
      if (!phase && x > 40) {
        speed = 3;
        if (x > 49.8) {
          const crossing = t + 0.86;
          if (c.speed < 0.5 && Math.abs(Math.sin(crossing * 1.45 + 53)) > 0.97) phase = 1;
          brake = !phase;
        }
      }
    }
    const err = F.yaw - Math.atan2(target - z, ahead) - c.yaw;
    const steer = (phase === 2 && n === 6) || Math.abs(err) < 0.04 ? 0 : Math.sign(err);
    const throttle = brake ? 0 : Math.sign(speed) * Number(c.speed * Math.sign(speed) < Math.abs(speed));
    brake ||= Math.sign(speed) * c.speed > Math.abs(speed) + 0.6;
    for (let j = 0; j < 4; j++) world.advance(t + (j + 1) * dt / 4, dt / 4);
    c.update(dt, { steer, throttle, brake }, world);
    course.update(t, dt);
    const honk = gates.some(g => g.p.distanceTo(c.pos) < 9) && t - lastHonk > 2;
    if (honk) lastHonk = t;
    const H = c.heading();
    const pushers = [1, -1].map(a => ({
      x: c.pos.x + H.x * BUMP.off * a, y: c.pos.y, z: c.pos.z + H.z * BUMP.off * a,
      r: BUMP.r, vx: H.x * c.speed, vz: H.z * c.speed, cart: c, who: 'me'
    }));
    course.driveTick(dt, [c.pos], honk ? [c.pos] : [], pushers);
    const hit = wreckers.some(w => Math.hypot(c.pos.x - w.col.pos.x, c.pos.z - w.col.pos.z) <= w.R + 0.75 &&
      Math.abs(w.col.pos.y - c.pos.y - 0.55) <= w.R + 0.55);
    if (hit) { status = 'wrecked'; break; }
  }
  scene.remove(c.mesh);
  if (status !== 'pass') {
    process.exitCode = 1;
    console.error('Failed road', n, 'at', fps, 'Hz', status, F.local(c.pos).toArray());
  }
  return status === 'pass';
}

const stages = process.argv[2] ? [+process.argv[2]] : course.H.map(h => h.i);
for (const n of stages) checkBoundary(frames[n]);
for (const fps of process.argv[3] ? [+process.argv[3]] : [30, 60, 120]) {
  const passes = stages.filter(n => test(n, fps));
  console.log(fps + ' Hz', passes.length + '/' + stages.length + ' roads passed');
}

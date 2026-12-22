// The Cart Golem rolls like a shopping cart (Tim): fixed back wheels, swivelling front ones, never a sidestep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoll, CART } from '../js/cart-roll.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DT = 1 / 60;
// Drive the point along path(t); check on every frame that the rear axle never slides sideways.
function drive(roll, path, secs, foe = null) {
  let slip = 0, lag = 0, spin = 0;
  for (let t = 0; t < secs; t += DT) {
    const [x, z] = path(t), a = [roll.ax, roll.az], f = roll.face;
    roll.step(DT, x, z, foe);
    const mid = f + wrap(roll.face - f) / 2, dx = roll.ax - a[0], dz = roll.az - a[1];
    slip = Math.max(slip, Math.abs(dx * Math.cos(mid) - dz * Math.sin(mid)));
    lag = Math.max(lag, Math.hypot(roll.x - x, roll.z - z)); spin = Math.max(spin, Math.abs(wrap(roll.face - f)) / DT);
    for (const v of [roll.x, roll.z, roll.face, ...roll.rear, ...roll.casters.flatMap(c => [c.swivel, c.roll])]) assert.ok(Number.isFinite(v));
  }
  return { slip, lag, spin };
}
const SPEED = 6.5;
test('it turns to face the way it goes, with no sideways slip, and its wheels line up', () => {
  for (const a of [0, 0.7, 1.57, 2.4, 3.1, -2]) {
    const c = createRoll(0, 0, 0), r = drive(c, t => [Math.sin(a) * SPEED * t, Math.cos(a) * SPEED * t], 3);
    assert.ok(r.slip < 2e-3, `slip ${r.slip}`); assert.ok(Math.abs(wrap(c.face - a)) < 0.05, `heading ${c.face} for ${a}`);
    assert.ok(r.lag < 4, `lag ${r.lag}`); assert.ok(Math.hypot(c.x - Math.sin(a) * SPEED * 3, c.z - Math.cos(a) * SPEED * 3) < 1.2, 'caught up');
    for (const k of c.casters) assert.ok(Math.abs(k.swivel) < 0.1, 'casters trail straight');
    assert.ok(c.rear[0] > 50 && c.rear[1] > 50, 'the wheels turned');
  }
});
test('corners, circles and zigzags: still no slip, and the front wheels steer into the bend', () => {
  const c = createRoll(0, 0, 0);
  const r = drive(c, t => [Math.cos(t * 1.3) * 5 - 5, Math.sin(t * 1.3) * 5], 8);
  assert.ok(r.slip < 2e-3 && r.lag < 2.5, JSON.stringify(r));
  assert.ok(c.casters.every(k => Math.abs(k.swivel) > 0.05 && Math.abs(k.swivel) < 0.6), 'swivelled: ' + c.casters.map(k => k.swivel));
  assert.ok(Math.abs(c.rear[0] - c.rear[1]) > 5, 'the outside back wheel went farther');
  const z = createRoll(8, 0, 0), q = drive(z, t => [Math.abs((t % 2) - 1) * 8, t * 3], 8);
  assert.ok(q.slip < 2e-3 && q.lag < 4, JSON.stringify(q));
});
test('it comes to rest, and stays at rest', () => {
  const c = createRoll(0, 0, 0); drive(c, t => [Math.min(t * SPEED, 12), 0], 5);
  const at = [c.x, c.z, c.face, ...c.rear]; drive(c, () => [12, 0], 3);
  [c.x, c.z, c.face, ...c.rear].forEach((v, i) => assert.ok(Math.abs(v - at[i]) < 0.02, 'still ' + i));
  assert.ok(Math.hypot(c.x - 12, c.z) < 1);
});
test('in a fight it swings round on its back wheels to face the monster', () => {
  for (const foe of [{ x: 2, z: 0 }, { x: -1.5, z: -1.5 }, { x: 0, z: -2 }]) {
    const c = createRoll(0, 0, 0), r = drive(c, () => [0, 0], 4, foe);
    assert.ok(r.slip < 2e-3); assert.ok(Math.abs(wrap(Math.atan2(foe.x - c.ax, foe.z - c.az) - c.face)) < 0.12, 'faces it');
    assert.ok(Math.hypot(c.x, c.z) < 1.2, 'near its place');
  }
});
test('backing up flips the casters round; a teleport just puts it there', () => {
  const c = createRoll(0, 0, 0); let most = 0;
  for (let t = 0; t < 1.2; t += DT) { c.step(DT, 0, -Math.min(0.7, t * 1.5), null); most = Math.max(most, ...c.casters.map(k => Math.abs(k.swivel))); }
  assert.ok(most > 1.5, 'swivelled ' + most);
  c.step(DT, 200, 50); assert.ok(Math.hypot(c.x - 200, c.z - 50) < 1);
  assert.equal(CART.rearZ < CART.frontZ, true);
});

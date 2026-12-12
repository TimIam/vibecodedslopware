import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, blade, groundPose, makeRound, neutral, RECOVERY, STEP } from '../mostly-sword/js/arena.js';
import { CATCH, catchBalance, footing, load } from '../mostly-sword/js/footwork.js';
import { jointPose } from '../mostly-sword/js/pose.js';
import { guestPrediction } from '../mostly-sword/js/prediction.js';
import { packState, unpackState } from '../mostly-sword/js/packets.js';
import { balanceDrill, makeYard, measureTake } from '../mostly-sword/js/yard.js';
import { applyWound } from '../mostly-sword/js/contact.js';

function setup(fields) {
  const g = makeRound(1, false);
  g.p[1].z = 7;
  const p = Object.assign(g.p[0], { z: 0 }, fields);
  function step(n, command = {}) {
    const input = { ...neutral(), ...command };
    for (let i = 0; i < n; i++) advance(g, 0, input, STEP);
  }
  const pose = () => jointPose(p, blade(p), groundPose(p), g.p[1], blade(p, 'L'));
  return { g, p, step, pose };
}

test('armor and both hands affect acceleration, sprint cost, braking and jumps', () => {
  const results = [0, 1, 2].map((armor) => {
    const { p, step } = setup({ armor });
    step(90, { run: true, fwd: 1 });
    const { z, fatigue, vz } = p;
    p.vz = 2;
    step(10);
    const residual = p.vz;
    step(45);
    step(26, { jumpId: 1, jumpPower: 1 });
    return { z, fatigue, vz, residual, height: p.height };
  });
  const [light, standard, heavy] = results;
  assert.equal(standard.vz, 4.05);
  for (const key of ['z', 'height', 'vz'])
    assert.ok(light[key] > standard[key] && standard[key] > heavy[key]);
  for (const key of ['fatigue', 'residual'])
    assert.ok(light[key] < standard[key] && standard[key] < heavy[key]);
  const { p } = setup();
  assert.equal(load(p), 0);
  p.left = 2;
  const dual = load(p);
  p.right = -1;
  assert.ok(dual > load(p) && load(p) > 0);
  p.left = -1;
  assert.ok(load(p) < 0);
});

test('planting the feet spares balance while leaving the same armor and wound', () => {
  const hit = { region: 1, segment: 'Chest', part: 'edge' };
  const strike = (state) => {
    const { p } = setup(state);
    applyWound(p, hit, 0, 8, footing(p));
    return p;
  };
  const planted = strike({ bend: 0.85, guard: true }),
    moving = strike({ running: true, vz: 3 }),
    air = strike({ height: 0.2 });
  assert.equal(planted.hp, moving.hp);
  assert.deepEqual(planted.wounds, air.wounds);
  assert.ok(planted.balance > moving.balance && moving.balance > air.balance);
  const rest = setup({ balance: 40 }),
    sprint = setup({ balance: 40 });
  rest.step(90);
  sprint.step(90, { fwd: 1, run: true });
  assert.ok(rest.p.balance > sprint.p.balance + 9);
});

test('a moving hit plants the correct foot, keeps guard responsive and does not retrigger every tick', () => {
  for (const side of [1, -1]) {
    const { g, p, step, pose } = setup({ balance: 30, vx: side * 1.7 });
    catchBalance(p, 7);
    assert.equal(p.catchTime, CATCH);
    step(10, { guard: true });
    const joints = pose();
    const foot = side === 1 ? 'L' : 'R';
    assert.ok(joints['Foot' + foot][1] > 0.14);
    assert.ok((joints['Foot' + foot][0] - p.x) * side > 0.2);
    assert.ok(p.guard);
    const time = p.catchTime;
    catchBalance(p, 6);
    assert.equal(p.catchTime, time);
    const copy = unpackState(JSON.parse(JSON.stringify(packState(g)))).p[0];
    assert.equal(copy.catchX, side);
    assert.ok(Math.abs(copy.catchTime - time) < 0.0001);
    step(45);
    assert.equal(p.catchTime, 0);
    assert.ok(p.balance > 40);
  }
});

test('a stronger follow-up can interrupt a catch and initiate one recoverable fall', () => {
  const { p, step } = setup({ balance: 26, vz: -1.5 });
  catchBalance(p, 6);
  p.balance = 7;
  catchBalance(p, 8);
  assert.equal(p.recovery, RECOVERY);
  assert.equal(p.catchTime, 0);
  step(50);
  const remaining = p.recovery;
  catchBalance(p, 9);
  assert.equal(p.recovery, remaining);
  step(210);
  assert.ok(!p.recovery && p.balance >= 52);
});

test('a roll commits once, posts a free hand and returns control before the rise ends', () => {
  for (const side of [1, -1]) {
    const { p, step, pose } = setup({ balance: 5, left: -1, right: -1 });
    catchBalance(p, 9);
    step(76, { side });
    const leg = side === 1 ? 'R' : 'L';
    assert.ok(pose()['Foot' + leg][1] > 0.28);
    step(59, { side: -side });
    assert.equal(p.rollSide, side);
    assert.ok(pose()['Hand' + leg][1] < 0.09);
    step(85);
    assert.ok(-side * p.x > 0.54 && -side * p.x < 0.66);
    step(16, { guard: true, fwd: 1, jumpId: 1, jumpPower: 1 });
    assert.ok(p.recovery > 0 && p.guard && p.vz > 0);
    assert.equal(p.height, 0);
    step(25);
    assert.equal(p.recovery, 0);
    assert.ok(pose().Head[1] > 1.45);
  }
});

test('a guest predicts the roll and early guard without modifying the host snapshot', () => {
  const state = { ...makeRound(1, false), inputAck: 0 };
  const p = state.p[1],
    prediction = guestPrediction();
  p.balance = 7;
  catchBalance(p, 9);
  prediction.accept(state);
  prediction.step({ ...neutral(), side: 1 }, STEP);
  assert.equal(prediction.fighter.rollSide, 1);
  assert.equal(prediction.fighter.rollIntent, 1);
  assert.equal(p.rollIntent, 0);
  state.inputAck = 1;
  p.recovery = 0.32;
  prediction.accept(state);
  prediction.step({ ...neutral(), guard: true }, STEP);
  assert.ok(prediction.fighter.guard);
  assert.equal(p.guard, false);
});

test('practice drills exercise normal recovery without damaging or resetting equipment', () => {
  const g = makeYard(2, 0, 2);
  const p = g.p[0];
  assert.equal(balanceDrill(g, false), true);
  assert.equal(p.catchTime, CATCH);
  assert.equal(balanceDrill(g, true), false);
  for (let i = 0; i < 45; i++) advance(g, 0, neutral(), STEP);
  assert.equal(balanceDrill(g, true), true);
  assert.equal(p.recovery, RECOVERY);
  assert.equal(balanceDrill(g, true), false);
  assert.equal(p.hp, 100);
  assert.equal(p.right, 2);
  assert.equal(p.armor, 2);
  assert.equal(g.p[1].armor, 0);
  assert.equal(balanceDrill(makeRound(), true), false);
});

test('practice replays keep the selected armor independent from the dummy', () => {
  const clip = Array.from({ length: 35 }, () => ({ ...neutral(), run: true, side: 1 }));
  const ends = [0, 2].map((armor) => {
    let last;
    measureTake(
      clip,
      0,
      1,
      (g) => {
        last = g;
      },
      armor
    );
    assert.equal(last.p[0].armor, armor);
    assert.equal(last.p[1].armor, 1);
    return Math.abs(last.p[0].x);
  });
  assert.ok(ends[0] > ends[1]);
});

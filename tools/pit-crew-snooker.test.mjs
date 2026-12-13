import assert from 'node:assert/strict';
import {
  ball,
  layout,
  guide,
  advance,
  strike,
  CX,
  CY,
  X,
  Y,
  E,
  S,
  R,
  pockets,
} from '../pit-crew-2027/js/minigames/billiards.js';
import { frame } from '../pit-crew-2027/js/minigames/frame.js';

// Compare launch speed and rolling distance independently against v13.
const white = ball('white', 65, 112);
strike(white, 0, 1, { x: 0, y: 0 });
assert.ok(white.vx >= 526 * 2);
for (const k of ['white', 'red']) {
  const roller = ball(k, 65, 112);
  roller.vx = roller.rollX = 45;
  const shot = { pots: [] };
  let frames = 0;
  while (advance([roller], 1 / 60, shot)) assert.ok(++frames < 600);
  assert.ok(roller.x - 65 >= 2 * 50.31, k + ' coast distance');
  assert.ok(frames >= 270, k + ' coast time');
}

function play(balls, angle, tip, power, frames = 1500) {
  const shot = { first: null, pots: [] };
  strike(balls[0], angle, power, tip);
  for (let i = 0; i < frames; i++) {
    if (!advance(balls, 1 / 60, shot)) return shot;
  }
  assert.ok(frames < 1500, 'shot did not settle');
  return shot;
}
function straight(x, y) {
  const w = ball('white', 130, 128),
    r = ball('red', 150, 128);
  const shot = play([w, r], 0, { x, y }, 0.72, 18);
  assert.equal(shot.first, r);
  return [w.vx, r.vy];
}
assert.ok(straight(0, -1)[0] > 40, 'follow');
assert.ok(straight(0, 1)[0] < -35, 'draw');
assert.ok(straight(-1, 0)[1] > 5 && straight(1, 0)[1] < -5, 'spin-induced throw');
for (const x of [-1, 1]) {
  const w = ball('white', CX - 50, CY);
  play([w], -Math.PI / 2, { x, y: 0 }, 0.65, 27);
  assert.ok(w.vy > 0 && w.vx * x > 25, 'side spin off the top cushion');
}
for (const [px, py] of pockets) {
  const w = ball('white', CX - 50, CY);
  const a = Math.atan2(py - w.y, px - w.x);
  assert.deepEqual(play([w], a, { x: 0, y: 0 }, 0.65).pots, [w]);
}
for (let i = 0; i < 80; i++) {
  const rack = layout(),
    w = rack[0],
    end = rack.at(-1);
  const a = Math.atan2(end.y - w.y, end.x - w.x) + (i * Math.PI) / 40;
  const predicted = guide(rack, a).hit;
  const shot = play(rack, a, { x: Math.cos(i), y: Math.sin(i) }, 1);
  if (i === 0) {
    assert.equal(predicted.k, 'red');
    assert.equal(shot.first, predicted);
  }
  for (const b of rack)
    if (b.on) assert.ok(b.x >= X - R && b.x <= E + R && b.y >= Y - R && b.y <= S + R, 'ball escaped');
}

const f = frame(true);
function pot(k) {
  const first = f.balls.find((b) => b.on && b.k === k);
  first.on = false;
  f.judge({ first, pots: [first] });
}
for (let i = 0; i < 15; i++) {
  assert.equal(f.on, 'red');
  pot('red');
  assert.equal(f.on, 'colour');
  pot('black');
}
for (const k of ['yellow', 'green', 'brown', 'blue', 'pink', 'black']) {
  assert.equal(f.on, k);
  pot(k);
}
assert.ok(f.finished);
assert.deepEqual(f.scores, [147, 0]);
const foul = frame(true);
foul.hand = false;
foul.white.on = false;
foul.judge({ first: foul.balls.find((b) => b.k === 'pink'), pots: [foul.white] });
assert.equal(foul.player, 1);
assert.equal(foul.scores[1], 6);
assert.ok(foul.hand && foul.white.on);
assert.ok(!foul.place(CX, CY));
console.log('Snooker passed spin, cushions, pockets, breaks, clearance and fouls.');

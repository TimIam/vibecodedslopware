import assert from 'node:assert/strict';
import {
  ball,
  layout,
  guide,
  diagonal,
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

const cue = ball('white', 89, 110),
  red = ball('red', 145, 110);
const centre = { x: 0, y: 0 };
const guides = [0, 1, 2, 3, 4].map((n) => guide([cue, red], 0, centre, 1, n));
assert.equal(guides[0].hit, red);
assert.ok(Math.abs(guides[0].object.dist - diagonal) < 1e-6);
assert.ok(guides[0].object.cushions.length);
assert.ok(guides[0].rebound && !guides[1].rebound);
assert.ok(guides[1].object.dist < diagonal && guides[1].object.dist > guides[2].object.dist);
assert.ok(!guides[3].object && guides[3].dist > 0);
assert.equal(guides[4].dist, 0);
const banks = [0, 1, 2, 3, 4].map((n) => guide([cue], Math.PI / 2, centre, 1, n));
assert.ok(Math.abs(banks[0].dist - diagonal) < 1e-6);
assert.equal(banks[0].cushions.length, 2);
assert.equal(banks[1].cushions.length, 0);
assert.ok(Math.abs(banks[1].y - (S - R)) < 1e-6);
const lengths = [0, 1, 2, 3, 4].map((n) => guide([cue], 0, centre, 1, n).dist);
for (let i = 1; i < lengths.length; i++) assert.ok(lengths[i] < lengths[i - 1]);
assert.ok(guide([ball('white', CX, CY)], Math.PI / 2).pot);
const blocker = ball('blue', 190, 110);
assert.equal(guide([cue, red, blocker], 0).object.hit, blocker);
assert.deepEqual([cue, red], [ball('white', 89, 110), ball('red', 145, 110)], 'preview is non-destructive');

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
// Weak shots must run out of travel. A bank with english should finish at
// the same spot as the real shot if it stays within the display distance.
for(const tip of [{x:0,y:.35},{x:.75,y:-.25},{x:-.75,y:-.25}]) {
  const w=ball('white',CX-50,CY);
  const predicted=guide([w],-Math.PI/2,tip,.28);
  play([w],-Math.PI/2,tip,.28);
  assert.ok(predicted.dist<diagonal && Math.hypot(w.x-predicted.x,w.y-predicted.y)<.01);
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

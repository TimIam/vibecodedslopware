// How the body turns when somebody runs another way than he faces (js/strafe.js), without a browser.
//   node --test tools/strafe.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { fresh, step, legsFor, wrap, Track, BACK } from '../js/strafe.js';
import { createGame } from '../js/game.js';
const D = Math.PI / 180, DT = 1 / 60, near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} is not ${b}`);
const run = (S, off, n, aim = 0, see) => { for (let i = 0; i < n; i++) { step(S, DT, off * D, aim); see?.(S, i); } return S; };

test('sideways and diagonally he turns to his run, behind him he steps back', () => {
  for (const [off, turn, back] of [[0, 0, 0], [45, 45, 0], [-45, -45, 0], [90, 90, 0], [-90, -90, 0], [180, 0, 1], [-180, 0, 1], [135, -45, 1], [-135, 45, 1]]) {
    const [t, r] = legsFor(off * D); near(t / D, turn, 1e-9, off + ''); assert.equal(+r, back);
    const S = run(fresh(), off, 60); near(S.turn / D, turn, 0.1); near(S.back, back, 0.01);
    near(Math.cos(S.turn + (back ? Math.PI : 0) - off * D), 1, 1e-4, 'the stride goes along the run');
  }
});
test('most of a turn is done in 0.15 s, always by way of the front, with no snap', () => {
  const at = [90, -90, 45, -45, 0, 180, 135, -135];
  for (const a of at) for (const b of at) {
    const S = run(fresh(), a, 80), t0 = S.turn, to = legsFor(b * D, S.rear)[0]; let was = S.turn, bs = S.back;
    run(S, b, 60, 0, (S, i) => { assert.ok(Math.abs(S.turn) <= BACK + 1e-9); assert.ok(Math.abs(S.turn - was) < 37 * D, `${a} to ${b}: ${(S.turn - was) / D} degrees in a frame`); assert.ok(Math.abs(S.back - bs) < 0.21); was = S.turn; bs = S.back; if (i === 8) assert.ok(Math.abs(S.turn - to) <= Math.abs(t0 - to) * 0.2, `${a} to ${b} after 0.15 s`); });
  }
});
test('the button going down or up: the model\'s own turn and the legs\' make up for each other', () => {
  for (const off of [90, -90, 45]) { const S = fresh(); let g = off * D; for (let i = 0; i < 40; i++) { step(S, DT, off * D); g += wrap(0 - g) * Math.min(1, DT * 12); near((g + S.turn) / D, off, 1e-6); } for (let i = 0; i < 40; i++) { step(S, DT, 0); g += wrap(off * D - g) * Math.min(1, DT * 12); near((g + S.turn) / D, off, 0.2); } }
});
test('it does not flicker between running and backing at the edge', () => {
  const S = run(fresh(), 119, 30); let n = 0, was = S.rear; for (let i = 0; i < 200; i++) { step(S, DT, (112.5 + 7 * Math.sin(i)) * D); if (S.rear !== was) { n++; was = S.rear; } } assert.ok(n <= 1, n + ' changes');
});
test('on the run the head looks after the facing; in a blow the chest is square to it and the legs run on', () => {
  for (const off of [90, -90, 45, 135]) {
    const S = run(fresh(), off, 60), s = Math.sign(S.turn); assert.ok(S.head * s < 0 && Math.abs(S.head) <= 45.01 * D); assert.ok(Math.abs(S.chest) < 15 * D); near(S.legs, 0, 1e-9);
    run(S, off, 40, 1); near(S.hips + S.chest, 0, 0.01, 'chest'); near(S.hips + S.legs, S.turn, 1e-9, 'legs'); assert.ok(Math.abs(S.hips) < 61 * D, 'a waist can do it'); near(S.head, 0, 0.01);
  }
});
test('standing or running ahead it is exactly nothing', () => {
  const S = fresh(); run(S, 0, 10); assert.deepEqual([S.on, S.turn, S.back, S.hips, S.legs, Math.abs(S.chest), Math.abs(S.head)], [false, 0, 0, 0, 0, 0, 0]);
  run(S, 180, 30); run(S, 0, 90); assert.equal(S.on, false); assert.equal(S.hips, 0);
});
test('another player, seen five times a second: sideways is told, turning about is not', () => {
  const see = (way, face, secs = 3, v = 6) => { const T = new Track(), out = []; let x = 0, z = 0, sx = 0, sz = 0, sf = 0; for (let i = 0; i < secs * 60; i++) { const a = way(i / 60); x += Math.sin(a) * v / 60; z += Math.cos(a) * v / 60; if (i % 12 === 0) { sx = x; sz = z; sf = face(i / 60); } out.push(T.see(DT, sx, sz, sf) / D); } return out; };
  for (const off of [90, -90, 45, 180]) near(Math.abs(wrap((see(() => off * D, () => 0).at(-1) - off) * D)), 0, 0.01, off + ' off');
  assert.ok(see(t => t * 2, t => t * 2).every(v => v === 0), 'running in a circle'); assert.ok(see(t => Math.floor(t) * Math.PI / 2, t => Math.floor(t) * Math.PI / 2).every(v => v === 0), 'corners');
  assert.ok(see(t => Math.floor(t * 2) * Math.PI, t => Math.floor(t * 2) * Math.PI).every(v => v === 0), 'to and fro'); assert.ok(see(() => 1.5, () => 0, 3, 0.3).every(v => v === 0), 'a shuffle');
  const T = new Track(); for (let i = 0; i < 90; i++) T.see(DT, i / 10, 0, 0); assert.ok(T.off > 1); for (let i = 0; i < 30; i++) T.see(DT, 9, 0, 0); assert.equal(T.off, 0, 'he stands'); assert.equal(T.see(DT, 90, 0, 0), 0, 'a door');
});
test('the game still faces a runner the way he goes: nothing here changes a rule', async () => {
  const G = createGame({ seed: 5 }); await G.start({ name: 'S', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.hero.face = 0; G.input.dx = 1; G.input.dz = 0; G.step(DT); near(G.hero.face, Math.PI / 2, 1e-9); assert.deepEqual(G.hero.move, { x: 1, y: 0 }); G.input.dx = 0; G.step(DT); assert.ok(!G.hero.moving);
});

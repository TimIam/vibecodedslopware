// The jump without a browser: the curve, the key's timing, and that it changes nothing in the game but the picture.
//   node --test tools/jump.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { JUMP, DOWN, END, Hop, height, rising, sink, pose, nextContact, eyeSway } from '../js/jump.js';
import { createGame } from '../js/game.js'; import * as C from '../js/combat.js';
const DT = 1 / 60, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} is not ${b}`);
async function game(cls = 'bouncer', seed = 5) { const G = createGame({ seed }); await G.start({ name: 'J', race: 'hearthfolk', cls, ruleset: 'pve' }); G.world.ents = G.world.ents.filter(e => e === G.hero); return G; }
const steps = (G, n) => { for (let i = 0; i < n; i++) G.step(DT); };

test('about a metre up, down again within three quarters of a second, no hanging', () => {
  let top = 0, high = 0; for (let t = 0; t < 1; t += 0.001) { top = Math.max(top, height(t)); if (height(t) > 0.9) high += 0.001; }
  near(top, 1, 0.01); assert.ok(DOWN >= 0.6 && DOWN <= 0.75, `${DOWN} s`); assert.ok(JUMP.coil <= 0.1, 'he leaves the ground at once'); assert.ok(high < 0.22, `${high} s near the top`);
  assert.equal(height(0), 0); assert.equal(height(DOWN), 0); assert.ok(height(DOWN - DT) > 0); near(rising(DOWN - 1e-4), -rising(JUMP.coil + 1e-4), 0.01);
});
test('the pose has no jumps in it and ends as it began', () => {
  for (const run of [0, 0.5, 1]) {
    const flat = t => { const p = pose(t, run); return [...p.fwd, ...p.back, p.lean, p.toes, p.down * 100, ...[p.lead, p.rear].flatMap(l => l.map(v => v * p.legs))]; };
    let was = flat(0); for (const v of was) near(v, 0, 1e-6, 'start');
    for (let t = 0.002; t <= END; t += 0.002) { const now = flat(t); now.forEach((v, i) => assert.ok(Math.abs(v - was[i]) < 6, `run ${run} t ${t.toFixed(3)} #${i}: ${was[i]} -> ${v}`)); was = now; }
    for (const v of was) near(v, 0, 1.5, 'end');
  }
  assert.ok(sink(DOWN + 0.05) > 0.1, 'the knees give'); assert.ok(Math.abs(eyeSway(0.39)) < 1);
  for (let p = 0; p < 7; p += 0.1) { const c = nextContact(p); near(Math.abs(Math.sin(c)), 1, 1e-9); assert.ok(c - p >= 0.7 - 1e-9 && c - p <= 0.7 + Math.PI); }
});
test('one jump at a time; a press just before landing is kept, an early one is not', () => {
  const h = new Hop(); assert.ok(h.press()); const n = h.n; for (let i = 0; i < 20; i++) h.step(DT); assert.equal(h.press(), false); assert.equal(h.wait, false); assert.equal(h.n, n, 'no second jump in the air');
  while (h.t < DOWN - 0.1) h.step(DT); assert.equal(h.press(), false); assert.ok(h.wait); let on = 0; while (h.n === n && on < 60) { h.step(DT); on++; } assert.ok(on * DT < 0.1 + JUMP.again + 0.03, 'off again as he lands'); assert.equal(h.y, 0);
  while (h.live) h.step(DT); assert.ok(h.press());
  h.t = DOWN - 0.05; h.press(); const m = h.n; for (let i = 0; i < 40; i++) h.step(DT, () => false); assert.equal(h.n, m, 'a kept press asks again whether he may');
});
test('not while dead, stunned, asleep, afraid, rooted, fishing, eating, swimming or on the trolley', async () => {
  const G = await game(), h = G.hero; assert.ok(G.jump()); G.hop.stop();
  for (const kind of ['stun', 'mez', 'root', 'fear']) { h.cc[kind] = { until: G.world.t + 5, src: h.id }; assert.equal(G.jump(), false, kind); delete h.cc[kind]; }
  G.fishing = { phase: 'wait' }; assert.equal(G.jump(), false); G.fishing = null; G.eating = {}; assert.equal(G.jump(), false); G.eating = null;
  const r = G.riding; G.riding = () => true; assert.equal(G.jump(), false); G.riding = r; h.swimming = true; assert.equal(G.jump(), false, 'swimming'); h.swimming = false; h.alive = false; assert.equal(G.jump(), false); h.alive = true; assert.ok(G.jump());
});
test('a jump breaks off a cast, as a step does, and leaves the auto-attack alone', async () => {
  const G = await game('hexer'), h = G.hero; h.casting = { ab: h.abilities[0], ends: G.world.t + 2, target: null }; h.autoTarget = 77; assert.ok(G.jump()); assert.ok(!h.casting); assert.equal(h.autoTarget, 77);
});
test('the ground knows nothing of it: the same way, the same speed, the same wall', async () => {
  const run = async (hop, wall) => { const G = await game(), h = G.hero, x0 = h.x, z0 = h.z, trail = []; G.world.canStand = G.world.canWalk = (x, z) => !wall || x < x0 + 2; G.world.swim = null; G.input.dx = 1; for (let i = 0; i < 240; i++) { if (hop) G.jump(); G.step(DT); trail.push(+(h.x - x0).toFixed(6), +(h.z - z0).toFixed(6)); } return { trail, n: G.hop.n, h }; };
  const a = await run(false), b = await run(true); assert.deepEqual(b.trail, a.trail, 'hopping all the way is no faster'); assert.ok(a.trail.at(-2) > 5, 'he did run');
  const w = await run(true, true); assert.ok(Math.max(...w.trail.filter((_, i) => i % 2 === 0)) < 2, 'a wall stops him in the air');
  assert.equal(b.h.y, a.h.y, 'the fighter has no height');
});
test('what the ground does to him it does to him in the air', async () => {
  const hit = async hop => { const G = await game(), h = G.hero, hp = h.hp; if (hop) { G.jump(); steps(G, 20); assert.ok(G.hop.y > 0.8); } else steps(G, 20); C.dealDamage(G.world, h, h, 10, { direct: false }); return hp - h.hp; }; near(await hit(true), await hit(false), 1e-6);
});
test('through a door he arrives on his feet', async () => { const G = await game(); G.jump(); steps(G, 15); assert.ok(G.hop.y > 0); G.enter('town'); assert.equal(G.hop.y, 0); assert.equal(G.hop.live, false); });

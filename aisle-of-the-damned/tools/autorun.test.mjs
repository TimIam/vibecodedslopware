// Auto-run (js/autorun.js): the hero runs to what the quest arrow points at and stops when it is in sight.
//   node --test tools/autorun.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { MONSTER } from '../js/world.js';
import { outdoorSurface } from '../js/nav.js';
import { attachAutoRun, arrived, clearSight, goalKind, pickFor, turnToward, RUN } from '../js/autorun.js';
import { pickQuestTarget } from '../js/questnav.js';

const DT = 1 / 30;
async function game({ blockers = null, opts = {} } = {}) {
  const G = createGame({ seed: 11 });
  await G.start({ name: 'Runner', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.popup = null;
  G.enter('field', { zone: 'furrowfield' });
  for (const e of G.world.ents) if (e !== G.hero) e.alive = false;      // the test's own monsters only
  if (G.stream) G.stream.update = () => {}; G.respawns = [];
  if (blockers) { G.world.canStand = G.world.canWalk = outdoorSurface(blockers, 300, 300, 0, opts); G.world.swim = null; }      // its own ground, without the zone's rivers
  const h = G.hero; h.maxHp = h.hp = 1e6; if (blockers) { h.x = 0; h.z = 0; }
  const s = { target: null, faced: null };
  const A = attachAutoRun(G, { target: (from, q) => (typeof s.target === 'function' ? s.target(from, q) : s.target), inPicture: (x, z) => !s.hidden, face: (x, z) => { s.faced = [x, z]; } });
  const run = (secs, each) => { for (let t = 0; t < secs && A.on; t += DT) { G.step(DT); each?.(); } };
  const said = () => G.log.at(-1)?.msg;
  return { G, h, A, s, run, said };
}
const rat = (x, z, more = {}) => ({ kind: 'objective', spot: 'mon', name: 'Weevil Rat', label: 'Weevil Rat 0/6', questId: 'q', x, z, ...more });
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('runs at the ordinary pace and stops as soon as the monster is in sight', async () => {
  const { G, h, A, s, run, said } = await game({ blockers: [] });
  s.target = rat(60, 0);
  assert.ok(A.start()); assert.ok(A.on);
  const speed = F.moveSpeed(G.world, h); let px = h.x, pz = h.z, top = 0;
  run(30, () => { top = Math.max(top, Math.hypot(h.x - px, h.z - pz)); px = h.x; pz = h.z; });
  assert.ok(top <= speed * DT + 1e-6, 'never faster than a walk');
  assert.equal(A.on, false); assert.equal(G.moveTo, null);
  const d = dist(h, s.target); assert.ok(d <= RUN.sight && d > RUN.sight - 2.5, `stopped ${d} m short`);
  assert.match(said(), /Weevil Rat is in sight/); assert.deepEqual(s.faced, [60, 0]);
  const at = h.x; for (let i = 0; i < 30; i++) G.step(DT); assert.equal(h.x, at, 'and stays there');
});
test('seen from above, it runs on until the monster is in the picture; very near is near enough', async () => {
  const { h, A, s, run } = await game({ blockers: [] });
  s.target = rat(40, 0); s.hidden = true; A.start(); run(30);
  assert.ok(dist(h, s.target) <= RUN.near && dist(h, s.target) > RUN.near - 2.5);
});
test('already in sight, already there, nothing to run to: says so and stays', async () => {
  const { G, h, A, s, said } = await game({ blockers: [] });
  s.target = rat(10, 0); assert.equal(A.start(), false); assert.match(said(), /already in sight/);
  s.target = { ...rat(2, 0), kind: 'turnin', spot: 'npc', name: 'Marrow' }; assert.equal(A.start(), false); assert.match(said(), /already there: Marrow/);
  s.target = null; assert.equal(A.start(), false); assert.match(said(), /no place to run/);
  s.target = { kind: 'hint', questId: 'q', label: 'Sell something' }; assert.equal(A.start(), false);
  assert.equal(G.moveTo, null); assert.equal(h.x, 0);
});
test('an NPC: runs up to talking distance', async () => {
  const { h, A, s, run, said } = await game({ blockers: [] });
  s.target = { ...rat(25, 5), kind: 'turnin', spot: 'npc', name: 'Marrow' }; A.start(); run(20);
  assert.ok(dist(h, s.target) <= RUN.reach + 0.1); assert.match(said(), /reached Marrow/);
});
test('keys, a click, a skill, an attack, the interact key, the card and a stun end it', async () => {
  const { G, h, A, s, run } = await game({ blockers: [] });
  s.target = rat(150, 0);
  const go = () => { h.x = h.z = 0; assert.ok(A.start()); run(0.5); assert.ok(A.on && h.x > 1); };
  go(); G.input.dx = -1; G.step(DT); assert.equal(A.on, false); G.input.dx = 0; assert.equal(G.moveTo, null);
  go(); G.moveTo = { x: 0, z: 30 }; G.step(DT); assert.equal(A.on, false); assert.equal(G.moveTo?.z, 30, 'the click goes on'); G.moveTo = null;
  go(); G.cast(0, true); assert.equal(A.on, false);
  const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: 0, z: 90, level: 1 }); m.speed = 0; m.aggroR = 0.01; m.maxHp = m.hp = 1e6;
  go(); G.attack(m); assert.equal(A.on, false); assert.equal(G.moveTo.follow, m); G.selectTarget(null);
  go(); G.interact('nothing'); assert.equal(A.on, false);
  go(); A.toggle(); assert.equal(A.on, false); assert.equal(G.moveTo, null);
  go(); assert.equal(A.stop(), true, 'Escape'); assert.equal(A.stop(), false);
  go(); C.applyCC(G.world, m, h, { kind: 'stun', duration: 2 }); G.step(DT); assert.equal(A.on, false);
});
test('a wound and death end it; a selected monster does not', async () => {
  const { G, h, A, s, run, said } = await game({ blockers: [] });
  s.target = rat(150, 0);
  const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: 0, z: 90, level: 1 }); m.speed = 0; m.aggroR = 0.01;
  A.start(); run(0.5); G.selectTarget(m); run(0.5); assert.ok(A.on); G.selectTarget(null); run(0.5); assert.ok(A.on, 'dropping the target neither');
  C.dealDamage(G.world, m, h, 5, { direct: true }); G.step(DT); assert.equal(A.on, false); assert.match(said(), /hurt/); assert.equal(G.moveTo, null);
  A.start(); run(0.5); assert.ok(A.on, 'an old wound does not count'); h.hp = 1; C.dealDamage(G.world, m, h, 1e7, {}); G.step(DT); assert.equal(A.on, false);
});
test('goes round a wall, and does not stop at a monster behind one', async () => {
  const wall = { x: 20, z: 0, hw: 1, hd: 25 }, { h, A, s, run } = await game({ blockers: [wall] });
  s.target = rat(32, 0); assert.ok(A.start());
  let out = 0; run(40, () => { out = Math.max(out, Math.abs(h.z)); assert.ok(Math.abs(h.x - 20) > 1 - 1e-3 || Math.abs(h.z) > 25 - 1e-3, 'never in the wall'); });
  assert.equal(A.on, false); assert.ok(out > 20, 'round the end of it'); assert.ok(clearSight(outdoorSurface([wall], 300, 300), h, s.target)); assert.ok(dist(h, s.target) <= RUN.sight);
});
test('crosses water by the bridge', async () => {
  const river = [{ x: 40, z: -152, hw: 6, hd: 148, low: true }, { x: 40, z: 156, hw: 6, hd: 144, low: true }];      // a gap of 16 m, at z -4..12
  const { h, A, s, run } = await game({ blockers: river, opts: { portals: [[[32, 4], [48, 4]]] } });
  h.z = -40; s.target = rat(90, -40); assert.ok(A.start());
  run(60, () => { if (Math.abs(h.x - 40) < 5.9) assert.ok(h.z > -4.1 && h.z < 12.1, `in the water at ${h.x}, ${h.z}`); });
  assert.ok(h.x > 46); assert.ok(dist(h, s.target) <= RUN.sight);
});
test('no way there: gives up with a word', async () => {
  const ring = Array.from({ length: 80 }, (_, i) => ({ x: 60 + Math.cos(i / 80 * 6.2832) * 24, z: Math.sin(i / 80 * 6.2832) * 24, r: 1.6 }));
  const { G, A, s, run, said } = await game({ blockers: ring });
  s.target = rat(60, 0); s.hidden = true; A.start(); run(60);
  assert.equal(A.on, false); assert.equal(G.moveTo, null); assert.match(said(), /no way to Weevil Rat|blocked/);
});
test('no headway: gives up', async () => {
  const { G, A, s, run, said } = await game({ blockers: [] });
  s.target = rat(100, 0); G.fieldStep = () => false; A.start(); run(20);
  assert.equal(A.on, false); assert.match(said(), /blocked/);
});
test('the goal walks, changes and goes away: the run follows it, then ends', async () => {
  const { h, A, s, run } = await game({ blockers: [] });
  s.target = rat(80, 0); A.start(); run(1); s.target = rat(0, 90, { label: 'Weevil Rat 1/6' }); run(40);
  assert.ok(h.z > 60 && dist(h, s.target) <= RUN.sight);
  h.x = h.z = 0; s.target = rat(80, 0); A.start(); run(1); s.target = null; run(1); assert.equal(A.on, false);
});
test('it keeps to the camp it set out for, but stops at a nearer one of the same kind', async () => {
  const { h, A, s, run } = await game({ blockers: [] });
  const rats = [[-50, 0], [48, 0]];
  s.target = from => rats.map(([x, z]) => rat(x, z)).sort((a, b) => dist(a, from) - dist(b, from))[0];
  A.start(); assert.equal(A.goal.x, 48); h.x = -5; run(2); assert.equal(A.goal.x, 48, 'no turning back half way');
  rats.push([h.x + 3, 14]); run(1); assert.equal(A.on, false); assert.ok(h.x < 20);
});
test('a road out: takes it and runs on in the next zone', async () => {
  const { G, h, A, s, run } = await game();
  const exit = G.zone.exits[0], to = exit.to; s.target = () => (G.zoneId === 'furrowfield' ? { ...rat(exit.x, exit.z), via: { to, zone: to } } : undefined);
  const k = Math.hypot(exit.x, exit.z); h.x = exit.x - exit.x / k * 25; h.z = exit.z - exit.z / k * 25;
  if (!G.world.canStand(h.x, h.z)) { h.x = exit.x; h.z = exit.z - Math.sign(exit.z) * 8; }
  A.start(); run(30, () => { if (G.zoneId === to && typeof s.target === 'function') { const p = [G.hero.x, G.hero.z]; s.target = rat(p[0] * 0.9, p[1] * 0.9); for (const e of G.world.ents) if (e !== G.hero) e.alive = false; if (G.stream) G.stream.update = () => {}; } });
  assert.equal(G.zoneId, to, 'in the next zone'); assert.equal(A.on, false); assert.ok(dist(G.hero, s.target) <= RUN.sight, 'and at the objective there');
  assert.match(G.log.at(-1).msg, /in sight/);
});
test('another door ends it', async () => {
  const { G, A, s, run } = await game({ blockers: [] });
  s.target = rat(100, 0); A.start(); run(0.5); G.enter('town', {}); G.step(DT); assert.equal(A.on, false);
});
test('the pieces: kinds of goal, sight over water, the camera turn', () => {
  assert.equal(goalKind({ spot: 'mon' }), 'sight'); assert.equal(goalKind({ spot: 'npc' }), 'touch'); assert.equal(goalKind({ spot: 'npc', via: {} }), 'road');
  const cs = outdoorSurface([{ x: 5, z: 0, r: 2, low: true }], 50, 50); assert.ok(clearSight(cs, { x: 0, z: 0 }, { x: 10, z: 0 }), 'water does not hide anything');
  assert.equal(arrived({ mode: 'dungeon', hero: { x: 0, z: 0 }, world: {} }, { spot: 'job', x: 14, z: 0 }), false, 'the dark is closer');
  let y = 0; for (let i = 0; i < 200; i++) y = turnToward(y, 1, 0, 1 / 60); assert.ok(Math.abs(y + Math.PI / 2) < 0.16, 'camera behind a run to +x');
});
test('the arrow stays with the quest of the run, and with the player’s pin before that', () => {
  const ctx = { level: 1, quests: { active: {}, done: {}, story: {} }, counts: {}, zone: 'furrowfield', x: 0, z: 0, npcs: [], mobs: [], nodes: [], exits: [], dungeons: [] };
  assert.equal(pickFor(null, ctx), null); assert.deepEqual(pickFor(ctx, { x: 0, z: 0 }, 'gone'), pickQuestTarget(ctx), 'a quest that is over: whatever the arrow says');
  const pin = { id: 'p', title: 'P', hint: 'h' }; assert.equal(pickFor({ ...ctx, pin }, ctx, 'other').questId, 'p');
});

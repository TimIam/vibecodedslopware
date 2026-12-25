// /follow (js/follow.js): the hero runs behind another player and stops when it should.
//   node --test tools/follow.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../js/game.js';
import * as F from '../js/fight.js';
import * as C from '../js/combat.js';
import { MONSTER } from '../js/world.js';
import { outdoorSurface } from '../js/nav.js';
import { attachAutoRun } from '../js/autorun.js';
import { attachFollow, FOLLOW } from '../js/follow.js';

const DT = 1 / 30, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function game(blockers = [], opts = {}) {
  const G = createGame({ seed: 11 });
  await G.start({ name: 'Runner', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); G.popup = null;
  G.enter('field', { zone: 'furrowfield' });
  for (const e of G.world.ents) if (e !== G.hero) e.alive = false;
  if (G.stream) G.stream.update = () => {}; G.respawns = [];
  G.world.canStand = G.world.canWalk = outdoorSurface(blockers, 300, 300, 0, opts); G.world.swim = null;      // its own ground, without the zone's rivers
  const h = G.hero; h.maxHp = h.hp = 1e6; h.x = h.z = 0;
  // the leader: at walks where it says; the wire tells of it five times a second, as online
  const L = { id: 'b', name: 'Bob', x: 8, z: 0, here: true, zone: 'furrowfield', move: null }, wire = { id: 'b', name: 'Bob', x: 8, z: 0 }; let clock = 0;
  const target = { kind: 'objective', spot: 'mon', name: 'Rat', label: 'Rat', questId: 'q', x: 150, z: 0 };
  const auto = attachAutoRun(G, { target: () => target }), A = attachFollow(G, { others: () => (L.here ? [wire] : []), zoneOf: () => L.zone, before: () => auto.stop() });
  const run = (secs, each) => { for (let t = 0; t < secs; t += DT) { L.move?.(DT); if ((clock += DT) >= 0.2) { clock = 0; wire.x = L.x; wire.z = L.z; } G.step(DT); each?.(); } };
  const put = (x, z) => { L.x = wire.x = x; L.z = wire.z = z; };
  return { G, h, A, L, auto, run, put, start: () => A.start({ id: 'b', name: 'Bob' }), said: () => G.log.at(-1)?.msg, speed: () => F.moveSpeed(G.world, h) };
}
const toward = (L, x, z, v) => dt => { const d = Math.hypot(x - L.x, z - L.z), k = Math.min(1, v * dt / (d || 1)); L.x += (x - L.x) * k; L.z += (z - L.z) * k; };

test('stops a couple of metres behind, keeps pace, never runs faster than you can, and starts again', async () => {
  const { G, h, A, L, run, start, said, speed } = await game();
  assert.ok(start()); assert.match(said(), /following Bob/); run(4);
  assert.ok(dist(h, L) > 1 && dist(h, L) < 3, `${dist(h, L)} m behind`); const x = h.x; run(1); assert.equal(h.x, x, 'and waits there');
  const v = speed(); L.move = toward(L, 100, 0, v); let top = 0, px = h.x, pz = h.z, stood = 0, n = 0;
  run(100 / v - 2, () => { top = Math.max(top, dist(h, { x: px, z: pz })); px = h.x; pz = h.z; n++; if (!h.moving) stood++; });
  assert.ok(top <= v * DT + 1e-6, 'your own pace'); assert.ok(A.on && dist(h, L) < 6, `kept up: ${dist(h, L)}`); assert.ok(stood < n * 0.15, `no hopping: stood ${stood} of ${n}`);
  L.move = null; run(4); assert.ok(dist(h, L) < 3.6); L.move = toward(L, L.x, 20, v); run(2); assert.ok(h.z > 2, 'off again'); assert.equal(G.mode, 'field');
});
test('a slow leader is not run over', async () => {
  const { h, A, L, run, start } = await game(); start(); run(3); L.move = toward(L, 40, 0, 1.5); let near = 9; run(12, () => { near = Math.min(near, dist(h, L)); }); assert.ok(A.on && near > 0.8, `${near}`);
});
test('a leader who runs and pulls up is not run into', async () => {
  for (const turn of [false, true]) { const { h, A, L, run, start, speed } = await game(); start(); run(3); L.move = toward(L, 40, 0, speed()); run(3.33); const at = L.x; L.move = turn ? toward(L, at, 30, speed()) : null; let near = 9; run(3, () => { near = Math.min(near, dist(h, L)); }); assert.ok(A.on && near > 1.3, `turn ${turn}: ${near} m`); }
});
test('goes round a wall and over a bridge', async () => {
  const wall = { x: 20, z: 0, hw: 1, hd: 14 }, R = await game([wall]); R.start(); R.run(2); R.put(28, 0);
  R.run(12, () => assert.ok(Math.abs(R.h.x - 20) > 1 - 1e-3 || Math.abs(R.h.z) > 14 - 1e-3, 'never in the wall')); assert.ok(R.A.on && dist(R.h, R.L) < 3.6, `${dist(R.h, R.L)}`);
  const W = await game([{ x: 20, z: -152, hw: 6, hd: 148, low: true }, { x: 20, z: 156, hw: 6, hd: 144, low: true }]); W.h.z = -10; W.put(30, -10); W.start(); W.run(14); assert.ok(W.A.on && dist(W.h, W.L) < 3.6, `${dist(W.h, W.L)}`);
});
test('no way to them: says so and stands still', async () => {
  const { G, h, A, run, put, start, said } = await game([{ x: 20, z: 0, hw: 1, hd: 299 }]); start(); run(1); put(26, 0); run(20);
  assert.equal(A.on, false); assert.match(said(), /no way|blocked/); assert.equal(G.moveTo, null); assert.ok(h.x < 20);
});
test('a key, a click, a skill at an enemy, an attack and Escape end it', async () => {
  const { G, h, A, L, run, start, said } = await game(); L.x = 30;
  const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: 0, z: 90, level: 1 }); m.speed = 0; m.aggroR = 0.01; m.maxHp = m.hp = 1e6;
  const go = () => { h.x = h.z = 0; assert.ok(start()); run(0.4); assert.ok(A.on && h.x > 1); };
  go(); G.input.dx = -1; run(DT); assert.equal(A.on, false); assert.equal(said(), 'You stopped following Bob.'); G.input.dx = 0; assert.equal(G.moveTo, null);
  go(); G.moveTo = { x: 0, z: 30 }; run(DT); assert.equal(A.on, false); assert.equal(G.moveTo?.z, 30, 'the click goes on'); G.moveTo = null;
  go(); G.attack(m); assert.equal(A.on, false); assert.match(said(), /in a fight/); assert.equal(G.moveTo.follow, m); G.stopAttack(); assert.equal(G.moveTo, null); assert.equal(G.target, m); assert.equal(G.fightTarget(), null);
  go(); G.target = m; G.looking = null; run(DT); assert.equal(A.on, false); G.selectTarget(null);
  go(); assert.equal(A.stop('x'), true, 'Escape'); assert.equal(A.stop(), false);
  go(); G.selectTarget(m); run(1); assert.ok(A.on, 'only looking at a monster does not'); G.selectTarget(null); run(0.2); assert.ok(A.on);
});
test('auto-run and following take turns', async () => {
  const { A, auto, L, run, start } = await game(); L.x = 30;
  auto.start(); run(0.3); assert.ok(auto.on); start(); run(0.3); assert.ok(A.on && !auto.on); auto.start(); run(0.3); assert.ok(auto.on && !A.on);
});
test('a wound, a stun and death end it', async () => {
  const { G, h, A, L, run, start, said } = await game(); L.x = 30;
  const m = F.makeMonster(G.world, MONSTER.weevil_rat, { x: 0, z: 90, level: 1 }); m.speed = 0; m.aggroR = 0.01;
  start(); run(0.3); C.dealDamage(G.world, m, h, 5, { direct: true }); run(DT); assert.equal(A.on, false); assert.match(said(), /under attack/); assert.equal(G.moveTo, null);
  assert.equal(start(), false); assert.match(said(), /middle of a fight/);
  run(6); L.x = h.x + 20; run(0.3); assert.ok(start()); C.applyCC(G.world, m, h, { kind: 'stun', duration: 1 }); run(DT * 2); assert.equal(A.on, false);
  run(8); L.x = h.x + 20; run(0.3); assert.ok(start()); h.hp = 1; C.dealDamage(G.world, m, h, 1e7, {}); run(DT); assert.equal(A.on, false); assert.ok(G.log.some(l => /you died/.test(l.msg)), G.log.slice(-6).map(l => l.msg).join(' / '));
});
test('the leader changes zone, vanishes or gets too far away', async () => {
  let R = await game(); R.start(); R.run(1); R.L.here = false; R.L.zone = 'town'; R.run(DT); assert.equal(R.A.on, false); assert.match(R.said(), /somewhere else/); assert.equal(R.G.zoneId, 'furrowfield'); assert.equal(R.G.moveTo, null);
  R = await game(); R.start(); R.run(1); R.L.here = false; R.L.zone = null; R.run(1); assert.ok(R.A.on, 'a missed report is forgiven'); R.run(1); assert.equal(R.A.on, false); assert.match(R.said(), /lost sight/);
  R = await game(); R.start(); R.run(1); R.put(FOLLOW.lose + 20, 0); R.run(DT); assert.equal(R.A.on, false); assert.match(R.said(), /too far/);
});
test('too far, hidden or not there is all the same answer', async () => {
  const { A, L, put, start, said } = await game(); put(FOLLOW.start + 5, 0); assert.equal(start(), false); const far = said(); L.here = false; assert.equal(start(), false); assert.equal(said(), far); assert.equal(A.on, false);
});
test('your own change of zone ends it', async () => {
  const { G, A, run, start } = await game(); start(); run(0.3); G.enter('town'); run(DT); assert.equal(A.on, false); assert.ok(G.log.some(l => /you went somewhere else/.test(l.msg)));
});

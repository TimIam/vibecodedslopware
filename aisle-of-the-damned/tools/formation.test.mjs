// The group walks in a formation (js/formation.js):  node --test tools/formation.test.mjs
// tools/formation-report.mjs prints the same measurements next to those without it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { group, drive, place, openSpot, mates, pet, pairs, quiet, fight, H, DT } from './formation-lab.mjs';
import { FORM, formOf, march, placeOf } from '../js/formation.js';
import * as F from '../js/fight.js';
import * as W from '../js/world.js';
import * as A from '../js/agents.js';
import { outdoorSurface } from '../js/nav.js';

const near = G => mates(G).map(a => H(a.x - G.hero.x, a.z - G.hero.z));
const field = async (o = {}) => { const G = await group(o), [x, z] = openSpot(G, 16); place(G, x, z); return { G, x, z }; };

test('places do not overlap, with and without a pet', () => {
  for (const p of [false, true]) { const l = [{ x: 0, z: 0 }, ...(p ? [{ x: 0, z: 3 }] : []), ...[0, 1, 2, 3, 4].map(k => { const [x, z] = placeOf(k, 5, p); return { x, z }; })]; assert.ok(pairs(l) >= 1.45, `${pairs(l)}`); }
});
test('running, turning, circling, stopping: nobody on top of anybody, nobody left behind, no jerks', async () => {
  for (const [name, keys, min] of [['straight', () => [0, 1], 1.3], ['turning', t => [[0, 1], [1, 0], [0, -1], [-1, 0]][Math.floor(t / 1.2) % 4], 1], ['circling', t => [Math.sin(t * 1.2), Math.cos(t * 1.2)], 1]]) {
    const { G, x, z } = await field(); if (name === 'straight') place(G, x, z - 14);
    const S = drive(G, name === 'straight' ? 4.5 : 9, keys, { from: 1.5 });
    assert.ok(S.min > min, `${name}: nearest ${S.min}`); assert.ok(S.far < 6, `${name}: farthest ${S.far}`); assert.ok(S.lead > 1, `${name}: ${S.lead} from you`); assert.ok(S.shake < 2, `${name}: ${S.shake} m/s in one step`);
  }
  const { G } = await field(); drive(G, 2, () => [1, 0]); drive(G, 2);
  const at = mates(G).map(a => [a.x, a.z, a.face]), S = drive(G, 5); assert.equal(S.moved, 0, 'standing, they stand still'); assert.ok(S.min > 1.2 && S.lead > 1.2);
  assert.deepEqual(mates(G).map(a => [a.x, a.z, a.face]), at);
});
test('without it they stood on one spot: the measurement can tell', async () => {
  try { const G = await group({ before: true }), [x, z] = openSpot(G, 16); place(G, x, z); assert.ok(drive(G, 6, t => [Math.sin(t), Math.cos(t)], { from: 2 }).min < 0.1); } finally { FORM.on = true; }
});
test('a spin on the spot, a look round and a tap on the keys move nobody', async () => {
  const { G } = await field(); drive(G, 2, () => [1, 0]); drive(G, 2);
  const S = drive(G, 4, t => (Math.floor(t * 60) % 40 === 0 ? [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(t * 1.5) % 4] : [0, 0]), { each: t => { G.hero.face = t * 9; } });
  assert.equal(S.moved, 0);
});
test('turned right round, nobody changes sides and everybody falls in again', async () => {
  const { G, z } = await field(); drive(G, 2, () => [1, 0]);
  const side = () => mates(G).map(a => Math.sign(Math.round((a.z - G.hero.z) * 2)) + 0), was = side(); assert.ok(was.filter(s => s > 0).length === 2 && was.filter(s => s < 0).length === 2, was.join());
  drive(G, 2.2, () => [-1, 0]); assert.deepEqual(side(), was); assert.ok(mates(G).every(a => a.x - G.hero.x > 0.3), 'behind you again'); assert.ok(Math.max(...near(G)) < 6);
});
test('through a door a body wide, down a corridor and round its corner: single file, all of them, and out in the open again', async () => {
  const { G, x, z } = await field(), w = G.world, wall = (cx, cz, hw, hd) => ({ x: cx, z: cz, hw, hd, rot: 0 });
  // a wall with a gap of 1.4 m, a corridor 1.8 m wide and 9 m long behind it, and a turn to the right at its end
  const boxes = [wall(x - 10.7, z, 10, 0.3), wall(x + 10.7, z, 10, 0.3), wall(x - 1.2, z + 6, 0.3, 6), wall(x + 1.2, z + 4.5, 0.3, 4.5), wall(x + 4, z + 11.6, 5, 0.3), wall(x + 5, z + 9.2, 4, 0.3)];
  w.canStand = w.canWalk = outdoorSurface(boxes, 1000, 1000, 0.4); w.swim = null; w.navCache = null; place(G, x, z - 6);
  drive(G, 1.5); let filed = 0; const go = (tx, tz) => { G.moveTo = { x: tx, z: tz, range: 0.3 }; const S = drive(G, 14, undefined, { stop: () => !G.moveTo, each: () => { if ([...formOf(G.hero).men.values()].every(m => m.level === 2)) filed++; } }); assert.ok(H(G.hero.x - tx, G.hero.z - tz) < 1, 'you got there'); assert.ok(mates(G).every(a => w.canStand(a.x, a.z)), 'nobody in a wall'); return S; };
  const S = go(x, z + 8); assert.ok(filed > 10, 'in single file'); assert.ok(S.far < 11);
  go(x + 3.5, z + 10.4); go(x + 14, z + 10.4); drive(G, 3); assert.ok(Math.max(...near(G)) < 6, `everybody is through: ${near(G)}`); assert.ok(pairs(mates(G)) > 1);
});
test('a pocket with no room: they stand on each other rather than get stuck', async () => {
  const { G, x, z } = await field(), w = G.world, b = (cx, cz, hw, hd) => ({ x: cx, z: cz, hw, hd, rot: 0 });
  w.canStand = w.canWalk = outdoorSurface([b(x - 1.4, z, 0.3, 3), b(x + 1.4, z, 0.3, 3), b(x, z + 1.4, 1.5, 0.3), b(x, z - 2.4, 1.5, 0.3)], 1000, 1000, 0.4); w.swim = null; place(G, x, z);
  mates(G).forEach(a => { a.x = x; a.z = z - 1; }); drive(G, 3); assert.ok(near(G).every(d => d < 3)); assert.ok(mates(G).every(a => w.canStand(a.x, a.z))); assert.equal(drive(G, 2).moved < 0.5, true, 'and are quiet about it');
});
for (const z of ['furrowfield', 'scarecrow_ridge']) test(`over every bridge of ${z}, dry and together`, async () => {
  const G = await group({ zone: z }), w = G.world; let n = 0;
  for (const b of G.zone.water.bridges.slice(0, 4)) {
    const end = s => { for (let k = b.len / 2 + 9; k > b.len / 2 + 1; k -= 0.5) { const p = [b.x + b.ux * k * s, b.z + b.uz * k * s]; if (w.canWalk(...p) && w.canWalk.clearLine(b.x, b.z, ...p)) return p; } };
    const s = end(-1), e = end(1); if (!s || !e) continue; n++; quiet(G); place(G, ...s, Math.atan2(b.ux, b.uz)); drive(G, 1.5); G.moveTo = { x: e[0], z: e[1], range: 0.4 };
    let wet = 0; const S = drive(G, 20, undefined, { stop: () => !G.moveTo, each: () => { for (const a of mates(G)) if (a.wet > 0) wet++; } }); drive(G, 2);
    assert.equal(wet, 0, 'nobody in the water'); assert.ok(S.far < 9 && Math.max(...near(G)) < 6);
  }
  assert.ok(n >= 2);
});
for (const d of W.DUNGEONS.map(d => d.id)) test(`${d}: from room to room with a cart, and nobody lost`, async () => {
  const G = await group({ dungeon: d, cls: 'wrangler' }); quiet(G); const h = G.hero; F.cast(G.world, h, G.abilityList().find(a => a.summon)?.id, null); drive(G, 3);
  for (const r of G.floor.rooms.slice(0, 6)) { G.moveTo = { x: r.cx ?? r.x, z: r.cz ?? r.z, range: 0.5 }; const S = drive(G, 60, undefined, { stop: () => !G.moveTo }); assert.ok(S.far < 13, `${S.far} m behind`); assert.ok(S.stacked < 0.2, `on top of each other ${S.stacked}`); drive(G, 2); assert.ok(Math.max(...near(G)) < 11); if (pet(G)) assert.ok(H(pet(G).x - h.x, pet(G).z - h.z) < 6, 'the cart comes too'); }
});
test('in a fight they stand round it, as far from it as before, and do as much', async () => {
  let b, a; try { b = await fight({ before: true, seeds: 5 }); } finally { FORM.on = true; } a = await fight({ seeds: 5 });
  assert.ok(b.near < 0.6 && a.near > 1.1, `${b.near} -> ${a.near}`); assert.ok(a.stacked < 0.02); assert.ok(a.walked < 0.6, `they stand, they do not pace: ${a.walked} m/s`);
  assert.ok(Math.abs(a.dmg / b.dmg - 1) < 0.05, `damage ${b.dmg} -> ${a.dmg}`); assert.ok(Math.abs(a.heal - b.heal) < 6, `healing ${b.heal} -> ${a.heal}`);
  for (const c of ['butcher', 'shoplifter']) assert.ok(Math.abs(a.reach[c] - b.reach[c]) < 0.3, c); for (const c of ['mender', 'hexer', 'stocker']) assert.ok(a.reach[c] > 6 && a.reach[c] < 14, c);
});
test('after a fight they come back to their places', async () => {
  const { G, x, z } = await field(); const m = F.makeMonster(G.world, W.creature('weevil_rat'), { x: x + 7, z, level: 12 }); G.attack(m); drive(G, 25, undefined, { stop: () => !m.alive }); assert.ok(!m.alive); drive(G, 4);
  assert.ok(Math.max(...near(G)) < 6.5); assert.ok(pairs(mates(G)) > 1.2); assert.equal(drive(G, 2).moved, 0);
});
test('joining, leaving, falling, getting up and changing zone', async () => {
  const { G } = await field({ n: 2 }), place = id => formOf(G.hero).men.get(G.world.ents.find(e => e.partyId === id)).k; drive(G, 2, () => [1, 0]);
  const k0 = place('m0'), k1 = place('m1'); G.hero.lastCombatAt = -99;
  G.invite({ id: 'n', name: 'New', cls: 'hexer', level: 12 }); drive(G, 3, () => [-1, 0]); assert.equal(place('m0'), k0); assert.equal(place('m1'), k1); assert.equal(place('n'), 2); assert.ok(pairs(mates(G)) > 1.2);
  const dead = mates(G)[1]; dead.alive = false; dead.hp = 0; drive(G, 2, () => [1, 0]); assert.equal(place('m1'), k1, 'its place is kept'); F.revive(dead, 1); drive(G, 4); assert.equal(place('m1'), k1); assert.ok(Math.max(...near(G)) < 6);
  const first = k0 === 0 ? 'm0' : 'm1'; G.leaveParty(first); drive(G, 3, () => [0, 1]); assert.deepEqual([...formOf(G.hero).men.values()].map(m => m.k).sort(), [0, 1], 'the last one moves up');
  G.enter('field', { zone: 'millbrook_downs' }); quiet(G); drive(G, 1.5); assert.equal(mates(G).length, 2); assert.ok(pairs([...mates(G), G.hero]) > 1.1, 'not in a heap where you come in');
});
test('they keep up with a faster leader, are held by a snare or a root, and are fetched when hopelessly behind', async () => {
  const { G, x, z } = await field(), h = G.hero; place(G, x - 14, z); h.speed *= 1.5; const S = drive(G, 3, () => [1, 0]); assert.ok(S.far < 8, `${S.far}`);
  h.speed /= 1.5; place(G, x, z); drive(G, 1.5); const a = mates(G)[0]; a.cc.root = { until: G.world.t + 2 }; const at = [a.x, a.z]; drive(G, 1, () => [1, 0]); assert.deepEqual([a.x, a.z], at, 'rooted');
  drive(G, 4); mates(G)[2].x += 60; drive(G, 1); assert.ok(near(G)[2] < 8);
});
test('a charge or a blink of the leader snaps nobody anywhere', async () => {
  const { G } = await field(), h = G.hero; drive(G, 1.5); for (const a of mates(G)) { a.x = h.x + 5; a.z = h.z; } drive(G, DT); const at = mates(G).map(a => [a.x, a.z]); h.x += 5; drive(G, DT);
  mates(G).forEach((a, i) => assert.ok(H(a.x - at[i][0], a.z - at[i][1]) < 0.3)); drive(G, 4); assert.ok(pairs(mates(G)) > 1.2 && Math.max(...near(G)) < 6);
});
test('real players about are given room, and other clients\' puppets are not steered', async () => {
  const { G } = await field(), h = G.hero; drive(G, 1.5); const [sx, sz] = [mates(G)[0].x, mates(G)[0].z];
  const p = F.makeHero(G.world, 'hexer', { x: sx, z: sz, kind: 'ally', level: 12, name: 'Real' }); p.puppet = p.real = true; p.partyId = 'r'; drive(G, 3);
  assert.deepEqual([p.x, p.z], [sx, sz]); assert.equal(formOf(h).men.has(p), false); assert.ok(pairs([p, ...mates(G)]) > 0.8, `${pairs([p, ...mates(G)])}`);
});
test('agents of your group walk with you in town as well', async () => {
  let clock = 1.8e9; const { createGame } = await import('../js/game.js'), G = createGame({ seed: 5 }); G.agents.now = () => clock;
  await G.start({ name: 'Tess', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve', agents: true }); G.popup = null;
  const l = G.agents.debug().recs.slice(0, 4).map(q => q.a); for (const a of l) G.party.push({ id: a.id, name: a.name, cls: a.cls, level: a.level });
  G.enter('town'); const h = G.hero, mine = () => G.others.filter(o => l.some(a => a.id === o.id)), run = (s, d) => { for (let t = 0; t < s; t += DT) { clock += DT; [G.input.dx, G.input.dz] = d; G.step(DT); } };
  run(2, [0, 0]); assert.equal(mine().length, 4); let min = Infinity, jump = 0; const was = new Map();
  for (let i = 0; i < 240; i++) { run(DT / 2, [[1, 0], [0, 1], [-1, 0], [0, -1]][i >> 6]); min = Math.min(min, pairs(mine())); for (const o of mine()) { const p = was.get(o.id); if (p) jump = Math.max(jump, H(o.x - p[0], o.z - p[1])); was.set(o.id, [o.x, o.z]); } }
  assert.ok(mine().every(o => H(o.x - h.x, o.z - h.z) < 10)); assert.ok(min > 0.4, `${min}`); assert.ok(jump < 0.4, `smooth: ${jump} m in a step`);
  run(3, [0, 0]); assert.ok(pairs(mine()) > 1.1, `${pairs(mine())}`);
});
test('it costs next to nothing', async () => {
  const { G } = await field(), h = G.hero; let ms = 0, n = 0; drive(G, 1);
  for (let i = 0; i < 3000; i++) { h.x += (i >> 9) % 2 ? -0.1 : 0.1; G.world.t += DT; const t = performance.now(), f = march(G.world, h, DT, { others: G.others }); for (const a of mates(G)) f.walk(a, DT, G.move); if (i > 500) { ms += performance.now() - t; n++; } }
  console.log(`# formation of five: ${(ms / n * 1000).toFixed(0)} microseconds a step`); assert.ok(ms / n < 0.3);
});

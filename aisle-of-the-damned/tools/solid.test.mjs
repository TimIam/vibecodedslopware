// Trees, rocks and dressing are solid, low things can be stood on, and none of it breaks the game.   node --test tools/solid.test.mjs
// (js/solids.js, js/perch.js, js/solid-data.js; tools/solid-check.mjs walks the real game into them)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildZone, ZONE_LAYOUT, arrivalPoint } from '../js/zone.js';
import { groundPlan, solidsOf, wallsOf, wallsFor } from '../js/solids.js';
import { SOLID } from '../js/solid-data.js';
import { Perch, heightOn, topOf } from '../js/perch.js';
import { Hop } from '../js/jump.js';
import { createGame, standingIn, fieldSurface } from '../js/game.js';
import { outdoorSurface, pathTo } from '../js/nav.js';
import * as F from '../js/fight.js';
import * as W from '../js/world.js';
import { build } from './gen-solids.mjs';

const DT = 1 / 60, zone = id => buildZone(id), who = z => standingIn(z);
test('the sizes are the built models\' own', () => assert.equal(fs.readFileSync(new URL('../js/solid-data.js', import.meta.url), 'utf8').replace(/\r/g, ''), build(), 'run node tools/gen-solids.mjs'));

test('every tree drawn in the field has a trunk to walk into, never its crown', () => {
  for (const id of ['middling_wood', 'wilted_orchard', 'furrowfield', 'gillshade_glen']) {
    const z = zone(id), P = groundPlan(z, who(z)), S = solidsOf(z), trunks = S.filter(w => w.tree), at = new Set(trunks.map(w => w.x + ',' + w.z));
    assert.ok(P.trees.length > 1000); for (const t of P.trees) assert.ok(at.has(t.x + ',' + t.z), id + ' ' + t.name);
    for (const w of trunks) assert.ok(w.r >= 0.28 && w.r <= 0.6, w.r);
    for (const w of S) assert.ok(w.thin, 'a trunk or a crate is no cover');
  }
});
test('a rock is drawn as wide as it is', () => {
  for (const id of Object.keys(ZONE_LAYOUT)) { const z = zone(id), P = groundPlan(z, who(z)); for (const k of P.rocks) { const d = SOLID[k.name], wide = (d.r || (d.hw + d.hd) / 2) * k.s, b = z.blockers.find(q => q.x === k.x && q.z === k.z); assert.ok(b && Math.abs(b.r - wide) < 0.02, `${id} ${k.name} ${wide}`); } }
});
test('solids of a new kind leave a body\'s width between them, or none', () => {
  const tight = [];
  for (const id of ['middling_wood', 'furrowfield', 'the_endcap', 'whistling_shafts', 'thornback_mesa']) {
    const z = zone(id), r = w => w.hw ? Math.min(w.hw, w.hd) : w.r, S = solidsOf(z).filter(w => w.tree), grid = new Map(), k = (x, y) => Math.floor(x / 8) + ',' + Math.floor(y / 8);
    for (const w of S) { const q = k(w.x, w.z); (grid.get(q) || grid.set(q, []).get(q)).push(w); }
    for (const a of S) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const b of grid.get(k(a.x + i * 8, a.z + j * 8)) || []) if (a !== b) { const gap = Math.hypot(a.x - b.x, a.z - b.z) - r(a) - r(b); if (gap < 0.85) tight.push(`${id} ${gap.toFixed(2)}`); }
  }
  assert.deepEqual(tight, []);
});

// everything a hero has to get to, and whether the ground lets him: a flood over a 1 m grid from the hub
export function reach(z, free) {
  const H = z.half, n = 2 * H, seen = new Uint8Array(n * n), q = new Int32Array(n * n), cell = (x, y) => Math.floor(y + H) * n + Math.floor(x + H); let head = 0, tail = 0;
  const s = pathTo(free, ...arrivalPoint(z), 0, 30, 0.15)?.at(-1) || arrivalPoint(z); seen[cell(...s)] = 1; q[tail++] = cell(...s);
  while (head < tail) { const c = q[head++], i = c % n, j = (c - i) / n, x = i - H + 0.5, y = j - H + 0.5; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b, k = v * n + u; if (u < 0 || v < 0 || u >= n || v >= n || seen[k]) continue; if (!free.clearLine(x, y, x + a, y + b)) continue; seen[k] = 1; q[tail++] = k; } }
  for (const br of free.portals || []) void br;
  return (x, y, r) => { for (let i = Math.floor(x + H - r); i <= x + H + r; i++) for (let j = Math.floor(y + H - r); j <= y + H + r; j++) if (i >= 0 && j >= 0 && i < n && j < n && seen[j * n + i] && Math.hypot(i - H + 0.5 - x, j - H + 0.5 - y) <= r) return true; return false; };
}
export const goals = z => [...z.npcs.map(p => ['npc ' + p.id, p.x, p.z, 2.6]), ...z.nodes.map(p => [p.kind + ' ' + p.id, p.x, p.z, 2.2]), ...z.exits.map(p => ['exit ' + p.to, p.x, p.z, 2]), ...z.dungeons.map(p => ['dungeon ' + p.id, p.x, p.z, 3]), ...z.pois.map(p => ['place ' + p.name, ...p.spot, 1.5]), ...z.camps.flatMap(c => c.members.map(m => ['monster ' + m.def, m.x, m.z, 1.5])), ...(z.rares || []).map(p => ['rare', p.x, p.z, 2])].filter(g => g[1] != null);
const lost = id => {
  const z = zone(id), now = fieldSurface(z), was = outdoorSurface(z.blockers, z.half, z.half, { radius: 0.4, boxes: z.boxes }), a = reach(z, now), b = reach(z, was), out = [];
  for (const [name, x, y, r] of goals(z)) { if (b(x, y, r) && !a(x, y, r)) out.push(`${id}: ${name} at ${x.toFixed(1)}, ${y.toFixed(1)} cannot be reached any more`); if (/^(npc|exit|monster|place)/.test(name) && was(x, y) && !now(x, y)) out.push(`${id}: ${name} stands in something`); }
  for (const e of z.exits) { const p = arrivalPoint(z, e.to); if (was(...p) && !now(...p)) out.push(`${id}: you arrive from ${e.to} inside something`); }
  return out;
};
test('nobody is walled in: people, nodes, exits, doors, monsters and arrivals, as open as before', () => {
  const ids = process.env.ALL ? Object.keys(ZONE_LAYOUT) : ['middling_wood', 'furrowfield', 'wilted_orchard', 'the_endcap'];
  assert.deepEqual(ids.flatMap(lost), []);
});

// ---- the hero
const rockAt = (up, extra = {}) => { const name = 'rock_m', s = up / SOLID.rock_m.up; return { x: 0, z: 0, r: 1, up, lift: { name, x: 0, z: 0, rot: 0, s }, ...extra }; };
function hero(walls, x, z, half = 50) {
  const free = outdoorSurface(walls, half, half, 0.4), P = new Perch(), H = new Hop(), h = { x, z, P, H, free, top: 0 };
  h.go = (n, dx, dz, on = () => {}) => { for (let i = 0; i < n; i++) { H.step(DT); [h.x, h.z] = P.walk(free, h.x, h.z, dx * 6 * DT, dz * 6 * DT); const to = P.step(DT, H, h.x, h.z, free); if (to) [h.x, h.z] = to; h.top = Math.max(h.top, P.y); on(h); } return h; };
  return h;
}
test('walking into a rock stops him; a jump takes him up, he stands, walks off and is down again', () => {
  const w = rockAt(0.85); assert.ok(topOf([w], 0, 0) > 0.6);
  const a = hero([w], -4, 0).go(120, 1, 0); assert.ok(a.x < -1.35 && !a.P.y, 'a wall from the ground: ' + a.x);
  const h = hero([w], -4, 0); h.go(20, 1, 0); h.H.press(); h.go(25, 1, 0); assert.ok(h.P.up, 'over it'); h.go(12, 0.0001, 0);
  h.go(60, 0, 0); assert.ok(h.P.y > 0.4 && Math.abs(h.P.y - heightOn(w, h.x, h.z)) < 0.03, `stands on it: ${h.P.y} at ${h.x}`);
  h.go(80, 1, 0); assert.equal(h.P.y, 0); assert.ok(h.x > 1.4 && h.free(h.x, h.z), 'down on open ground'); assert.ok(!h.P.up);
});
test('from up there he may jump higher; a tall one is a wall in the air too', () => {
  const tall = hero([rockAt(1.9)], -4, 0); tall.go(20, 1, 0); tall.H.press(); tall.go(100, 1, 0); assert.ok(tall.x < -1.35 && !tall.P.up);
  const step = { ...rockAt(0.85), x: -2.2 }; step.lift = { ...step.lift, x: -2.2 };
  const h = hero([step, rockAt(1.7)], -5.5, 0); h.go(18, 1, 0); h.H.press(); h.go(24, 1, 0); h.go(40, 0, 0); assert.ok(h.P.y > 0.3, 'on the low one'); h.H.press(); h.go(90, 1, 0, q => { if (q.P.y > 1.5) q.high = true; }); assert.ok(h.high, 'and from it onto the high one: ' + h.top);
});
test('a tree cannot be climbed or jumped, and he slides round it', () => {
  const t = wallsFor('tree_oak', 0, 0, 0, 1.2); const h = hero(t, -3, 0.12); h.H.press(); h.go(30, 1, 0); assert.ok(!h.P.up); h.go(90, 1, 0); assert.ok(h.x > 1, 'past it: ' + h.x);
});
test('no corner of a field holds him: a thousand jumps and turns in the thickest wood end on open ground', () => {
  const z = zone('middling_wood'), free = fieldSurface(z), P = new Perch(), H = new Hop(), climbs = wallsOf(z).filter(w => w.up && w.up < 1.3 && w.lift); let seed = 7, ups = 0, landed = 0, tries = 0; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  assert.ok(climbs.length > 40, climbs.length + ' things to climb');
  for (let k = 0; k < 250; k++) {
    const w = climbs[Math.floor(r() * climbs.length)]; let a = r() * 6.283, x = w.x + Math.cos(a) * 4, y = w.z + Math.sin(a) * 4; if (!free(x, y)) continue; P.clear(); H.stop(); a += Math.PI; tries++; const was = ups;
    for (let i = 0; i < 260; i++) { if (i % 65 === 24) H.press(); if (i % 65 === 64 && i > 100) a += (r() - 0.5) * 3; H.step(DT); [x, y] = P.walk(free, x, y, Math.cos(a) * 0.1, Math.sin(a) * 0.1); const to = P.step(DT, H, x, y, free); if (to) [x, y] = to; if (P.up && P.y > 0.3 && !H.air) ups++; assert.ok(P.y >= 0 && P.y < 4 && Number.isFinite(x + y)); }
    if (ups > was) landed++;
    a = r() * 6.283; for (let i = 0; i < 300; i++) { if (i % 60 === 59) a += 2; H.step(DT); [x, y] = P.walk(free, x, y, Math.cos(a) * 0.1, Math.sin(a) * 0.1); const to = P.step(DT, H, x, y, free); if (to) [x, y] = to; if (free(x, y) && !P.up) break; }
    assert.ok(free(x, y), `held at ${x}, ${y} by ${w.lift.name}`);
  }
  assert.ok(landed > tries / 4, `${landed} of ${tries} runs came to stand on something`);
});
// a monster's step as js/game.js move takes it: straight, or along one axis
const crawl = (free, e, dx, dz) => { if (free(e.x + dx, e.z + dz)) { e.x += dx; e.z += dz; } else if (free(e.x + dx, e.z)) e.x += dx; else if (free(e.x, e.z + dz)) e.z += dz; };
test('up on a rock is not out of reach: a monster walks round to him and hits, a shooter still sees him', () => {
  const z = zone('middling_wood');
  for (const ranged of [false, true]) {
    const def = W.MONSTERS.find(m => m.rank === 'normal' && (m.scale || 1) <= 1 && ranged === (m.abilities || []).includes('ranged_shot')) || W.MONSTERS.find(m => m.rank === 'normal' && F.makeMonster(F.newWorld(1), m, { x: 0, z: 0, level: 5 }).ranged === ranged); if (!def) continue;
    let tried = 0;
    for (const w of wallsOf(z).filter(q => q.up && q.lift && q.r > 1.4).slice(0, 8)) {
      const free = fieldSurface(z), W1 = F.newWorld(3), a = 1.1, x = w.x + Math.cos(a) * w.r * 0.8, y = w.z + Math.sin(a) * w.r * 0.8, mx = w.x - Math.cos(a) * 7, my = w.z - Math.sin(a) * 7; if (!free(mx, my)) continue; tried++;
      W1.canStand = free; free.under = [w]; const h = F.makeHero(W1, 'bouncer', { x, z: y, level: 5 }); h.maxHp = h.hp = 1e9;
      const m = F.makeMonster(W1, def, { x: mx, z: my, level: 5 }); m.autoTarget = h.id; const move = (e, dx, dz) => { if (e !== h) crawl(free, e, dx, dz); };
      for (let i = 0; i < 60 * 14; i++) { W1.fx.length = 0; F.stepMonster(W1, m, DT, move, {}); F.stepWorld(W1, DT); }
      assert.ok(h.hp < 1e9 - 20, `${def.id} never hit him on ${w.lift.name}`); assert.ok(!m.evading, def.id + ' gave up');
    }
    assert.ok(tried > 0);
  }
});
test('monsters come round the trees of the thickest wood: they get to him and hit', () => {
  const z = zone('middling_wood'), free = fieldSurface(z), P = groundPlan(z), def = W.MONSTERS.find(m => m.rank === 'normal' && !F.makeMonster(F.newWorld(1), m, { x: 0, z: 0, level: 5 }).ranged), late = [];
  let seed = 11, n = 0; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  while (n < 200) {
    const t = P.trees[Math.floor(r() * P.trees.length)], x = t.x + 1.4, y = t.z + 1.4, a = r() * 6.283, mx = x + Math.cos(a) * 16, my = y + Math.sin(a) * 16;
    if (!free(x, y) || !free(mx, my) || !free.clearLine(x, y, x + 0.1, y) || pathTo(free, mx, my, x, y, 1) === undefined || z.water && z.water.depth(mx, my) > -3) continue;
    const w = F.newWorld(n + 1); w.canStand = free; const h = F.makeHero(w, 'bouncer', { x, z: y, level: 5 }); h.maxHp = h.hp = 1e9; const m = F.makeMonster(w, def, { x: mx, z: my, level: 5 }); m.autoTarget = h.id; n++;
    let i = 0; for (; i < 60 * 15 && h.hp > 1e9 - 1; i++) { w.fx.length = 0; F.stepMonster(w, m, DT, (e, dx, dz) => { if (e !== h) crawl(free, e, dx, dz); }, {}); F.stepWorld(w, DT); }
    if (h.hp > 1e9 - 1) late.push([x, y, mx, my].map(v => v.toFixed(1)).join(' '));
  }
  assert.ok(late.length <= 2, late.join(' | '));      // (about one in 300 takes longer than 15 s there, and did before the wild plants were spread out)
});
test('in the game: jumping up, the save from before the trees, charging and the pet', async () => {
  const G = createGame({ seed: 5 }); await G.start({ name: 'S', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' });
  G.enter('field', { zone: 'middling_wood' }); const z = G.zone, tree = groundPlan(z).trees[500];
  G.enter('field', { zone: 'middling_wood', at: [tree.x, tree.z] }); assert.ok(G.world.canStand(G.hero.x, G.hero.z), 'moved out of the tree'); assert.ok(Math.hypot(G.hero.x - tree.x, G.hero.z - tree.z) < 3);
  G.world.ents = G.world.ents.filter(e => e === G.hero);
  const free = G.world.canStand, w = wallsOf(z).find(q => q.up && q.up < 1 && q.lift?.name.startsWith('rock') && [0, 1, 2, 3, 4].every(k => free(q.x - q.r - 0.6 - k, q.z)));
  G.enter('field', { zone: 'middling_wood', at: [w.x - w.r - 3.4, w.z] }); G.world.ents = G.world.ents.filter(e => e === G.hero);
  G.input.dx = 1; G.input.dz = 0; let up = 0; for (let i = 0; i < 60; i++) { if (i === 14) G.jump(); if (i === 40) G.input.dx = 0; G.step(DT); up = Math.max(up, G.perch.y); }
  assert.ok(G.perch.up && G.perch.y > 0.2, `on the rock: ${G.perch.y}, ${up}`);
  G.moveTo = { x: w.x - w.r - 5, z: w.z }; for (let i = 0; i < 200; i++) G.step(DT); assert.ok(!G.perch.up && free(G.hero.x, G.hero.z), 'a click walks him off it');
  G.jump(); G.step(DT); G.enter('town'); assert.equal(G.perch.y, 0);
});

// Buildings stand on the ground and nobody stands in one, in every zone.   node --test tools/ground.test.mjs
// (tools/ground-check.mjs measures the same, and every prop besides, in the running game)
// Vane's stores hung in the air: js/scenery.js put them at the height of the hill and js/land-view.js lifted them by it again.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildZone } from '../js/zone.js';
import { LAND } from '../js/land-data.js';
import { createGame, marketFor, standingIn, fieldSurface } from '../js/game.js';
import { sunkIn } from '../js/stand.js';
import { wallsOf } from '../js/solids.js';
import { readModels } from './gen-solids.mjs';

const zones = Object.keys(LAND).map(id => buildZone(id)), src = f => fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const single = l => l.model !== 'dun_entrance' && l.model !== 'crypt';      // (those two are props: tools/stand.test.mjs)
const shapes = new Map(), triangles = m => { if (!shapes.has(m)) shapes.set(m, [...readModels(new URL(`../assets/blockout/${m}.glb`, import.meta.url)).values()].flat().map(p => p.tri)); return shapes.get(m); };
const looks = m => ['', '_b', '_c'].map(k => m + k).filter(k => fs.existsSync(new URL(`../assets/blockout/${k}.glb`, import.meta.url)));
const world = (l, x, z) => { const c = Math.cos(l.rot), s = Math.sin(l.rot), k = l.s || 1; return [l.x + (x * c + z * s) * k, l.z + (z * c - x * s) * k]; };
const local = (l, x, z) => { const c = Math.cos(l.rot), s = Math.sin(l.rot), k = l.s || 1, dx = x - l.x, dz = z - l.z; return [(dx * c - dz * s) / k, (dx * s + dz * c) / k]; };

test('the hill is added once: nothing js/land-view.js lifts is placed at the height of the land', () => {
  const calls = src('scenery.js').split('\n').flatMap(line => [...line.matchAll(/\bput\((?!\()[^;]*;/g)].map(m => m[0]));
  assert.ok(calls.length >= 5, 'the calls are still found'); assert.deepEqual(calls.filter(c => /land\b[^;]*\.at\(/.test(c)), []);
});
test('every building of every zone touches the ground, and no side of it hangs', () => {
  let n = 0, raised = 0;
  for (const z of zones) for (const l of z.landmarks.filter(single)) {
    n++; const lift = z.land.at(l.x, l.z), y = lift + sunkIn(z.land, l); if (lift > 0.1) raised++;      // what js/scenery.js gives it, and js/land-view.js
    for (const m of looks(l.model)) { let gap = 1e9, hang = -1e9, deep = -1e9; for (const t of triangles(m)) for (let i = 0; i < t.length; i += 3) if (t[i + 1] < 0.05) { const [x, w] = world(l, t[i], t[i + 2]), d = y + t[i + 1] * (l.s || 1) - z.land.at(x, w); gap = Math.min(gap, d); hang = Math.max(hang, d); deep = Math.max(deep, -d); }
      const at = `${z.id}: ${m} at ${l.x.toFixed(0)}, ${l.z.toFixed(0)}`; assert.ok(gap < 0.05, `${at} is ${gap.toFixed(2)} m up`); assert.ok(hang < 0.2, `${at}: a side hangs ${hang.toFixed(2)} m up`); assert.ok(deep < 0.6, `${at} is ${deep.toFixed(2)} m deep`); }
  }
  assert.ok(n >= 20 && raised >= 10, `${n} buildings, ${raised} on raised land`);
});
test('whoever sells beside a building stands clear of it, with the counter, and can be walked to', () => {
  const inside = []; let n = 0;
  for (const z of zones) { const free = fieldSurface(z); for (const p of marketFor(z)) { if (p.landmark == null) continue; n++; const l = z.landmarks[p.landmark];
    if (![1, 1.5, 2].some(r => Array.from({ length: 12 }, (_, k) => k * 0.5236).some(a => free(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r)))) inside.push(`${z.id} ${p.id} is shut in`);
    const spots = [[p.x, p.z]]; if (p.trade) for (const u of [-0.8, 0, 0.8]) spots.push([p.x + u * Math.cos(p.rot) + 0.8 * Math.sin(p.rot), p.z - u * Math.sin(p.rot) + 0.8 * Math.cos(p.rot)]);
    for (const m of looks(l.model)) { const box = [1e9, 1e9, -1e9, -1e9]; for (const t of triangles(m)) for (let i = 0; i < t.length; i += 3) if (t[i + 1] > 0.1 && t[i + 1] < 1.8) { box[0] = Math.min(box[0], t[i]); box[1] = Math.min(box[1], t[i + 2]); box[2] = Math.max(box[2], t[i]); box[3] = Math.max(box[3], t[i + 2]); }
      if (spots.some(([x, w]) => { const [u, v] = local(l, x, w); return u > box[0] - 0.25 && u < box[2] + 0.25 && v > box[1] - 0.25 && v < box[3] + 0.25; })) inside.push(`${z.id} ${p.id} in ${m}`); } } }
  assert.ok(n > 30, n + ' people'); assert.deepEqual(inside, []);
});
test('the server, which sells within 5 m of the spot it knows, agrees wherever a shop opens', async () => {
  const g = createGame({ seed: 55 }); await g.start({ name: 'Buyer', race: 'hearthfolk', cls: 'butcher', ruleset: 'pve' }); let n = 0;
  for (const id of ['ashen_outlet', 'foothill_lots', 'the_endcap']) { g.enter('field', { zone: id }); for (const p of g.market.filter(q => q.stand && q.trade)) { n++; let opened = 0;
    for (let k = 0; k < 16; k++) for (const r of [1.2, 2, 2.55]) { const x = p.x + Math.cos(k * 0.3927) * r, z = p.z + Math.sin(k * 0.3927) * r; if (!g.world.canStand(x, z)) continue; Object.assign(g.hero, { x, z }); if (g.nearest()?.id !== p.id || !g.interact(p.id)) continue; opened++;
      assert.ok(Math.hypot(x - p.stand[0], z - p.stand[1]) <= 5, `${p.id}: too far for the server`); g.char.gold = 1e4; g.char.bag.slots.fill(null); assert.ok((await g.buyMarket(g.vendor.stock[0].key, p.id)).ok, p.id); }
    assert.ok(opened > 12, `${p.id} opens from ${opened} spots`);
    Object.assign(g.hero, { x: p.x + Math.sin(p.rot) * 3.5, z: p.z + Math.cos(p.rot) * 3.5 }); assert.equal((await g.buyMarket(g.vendor.stock[0].key, p.id)).ok, false, 'further off he is told to come back'); } }
  assert.equal(n, 12);
});
test('the front of a Vane store is solid where it is drawn, and shuts nobody in', () => {
  let n = 0;
  for (const z of zones) { const stores = z.landmarks.filter(l => l.model === 'bld_vane_warehouse'); if (!stores.length) continue; const free = fieldSurface(z), walls = wallsOf(z, standingIn(z)).filter(w => w.of); assert.equal(walls.length, stores.length * 3);
    for (const l of stores) { n++; for (const [x, w] of [[-4, 4.9], [0.3, 3.9], [4.3, 5.2]]) assert.ok(!free(...world(l, x, w)), `${z.id}: he walks into the store at ${x}, ${w}`); }
    for (const d of z.dungeons) assert.ok(free(d.x, d.z) || [0.6, 1, 1.4].some(r => [0, 1, 2, 3, 4, 5].some(k => free(d.x + Math.cos(k) * r, d.z + Math.sin(k) * r))), z.id + ' ' + d.dungeon);
    for (const q of [...z.npcs, ...z.nodes, ...z.camps.flatMap(c => c.members)]) assert.ok(!walls.some(w => { const [u, v] = local({ ...w, s: 1 }, q.x, q.z); return Math.abs(u) < w.hw + 0.4 && Math.abs(v) < w.hd + 0.4; }), z.id + ' ' + (q.id || q.def)); }
  assert.ok(n > 5, n + ' stores');
});

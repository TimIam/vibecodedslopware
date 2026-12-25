// Lakes, rivers and bridges (js/water.js): nothing is cut off, nothing stands in the water, and long walks use the
// bridges. Run: node --test aisle-of-the-damned/tools/water.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONE } from '../js/world.js';
import { buildZone } from '../js/zone.js';
import { ZONE_WATER, bridgeEnds, deckDistance } from '../js/water.js';
import { outdoorSurface, pathTo } from '../js/nav.js';
import { hasSight } from '../js/field-kits.js';

const zones = Object.keys(ZONE).map(id => buildZone(id)), wet = zones.filter(z => z.water);
const surf = new Map(), S = z => surf.get(z) || surf.set(z, outdoorSurface(z.blockers, z.half, z.half, { radius: 0.4, boxes: z.boxes, portals: z.water?.bridges.map(bridgeEnds) })).get(z);

test('most of the lands have water, every river has bridges', () => {
  assert.ok(wet.length >= 27, wet.length + ' zones with water');
  for (const z of wet) if (z.water.rivers.length) assert.ok(z.water.bridges.length >= 3, `${z.id}: ${z.water.bridges.length} bridges`);
  assert.deepEqual(Object.keys(ZONE_WATER).filter(id => !ZONE[id]), []);
});

test('nothing you walk to is in the water', () => {
  for (const z of wet) {
    const d = z.water.depth;
    for (const [what, list] of Object.entries({ camp: z.camps.filter(c => !c.water), node: z.nodes, exit: z.exits, dungeon: z.dungeons, person: z.npcs, place: z.pois }))
      for (const p of list) assert.ok(d(p.x, p.z) < 0, `${z.id}: ${what} in the water at ${p.x},${p.z}`);
    for (const r of z.roads) for (const [x, zz] of r.pts) if (Math.abs(x) < z.half && Math.abs(zz) < z.half)
      assert.ok(d(x, zz) < 0 || z.water.bridges.some(b => deckDistance(b, x, zz) <= 0), `${z.id}: road in the water at ${x},${zz}`);
  }
});

test('every bridge can be walked over, and water beside it cannot be entered', () => {
  for (const z of wet) for (const b of z.water.bridges) {
    const [a, c] = bridgeEnds(b), s = S(z);
    assert.ok(s(...a) && s.clearLine(...a, ...c), `${z.id}: bridge at ${b.x},${b.z}`);
    const side = b.w / 2 + 2.5, px = b.x - b.uz * side, pz = b.z + b.ux * side;
    if (z.water.depth(px, pz) > 1) assert.equal(s(px, pz), false, `${z.id}: water beside the bridge at ${px},${pz}`);
  }
});

test('camps, exits and dungeons are all reachable from the middle', () => {
  for (const z of wet) {
    const s = S(z), step = 1, n = Math.floor(z.half / step), W = 2 * n + 1, seen = new Uint8Array(W * W), id = (i, j) => (j + n) * W + i + n;
    const from = [0, 4], q = [id(from[0], from[1])]; seen[q[0]] = 1;
    for (let k = 0; k < q.length; k++) {
      const i = q[k] % W - n, j = Math.floor(q[k] / W) - n;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (Math.abs(a) > n || Math.abs(b) > n) continue; const t = id(a, b); if (!seen[t] && s(a, b)) { seen[t] = 1; q.push(t); } }
    }
    const near = (x, zz, r) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const i = Math.round(x) + a, j = Math.round(zz) + b; if (Math.abs(i) <= n && Math.abs(j) <= n && seen[id(i, j)]) return true; } return false; };
    for (const [what, list, r] of [['camp', z.camps.filter(c => !c.water), 3], ['exit', z.exits, 4], ['dungeon', z.dungeons, 4], ['node', z.nodes, 3]])
      for (const p of list) assert.ok(near(p.x, p.z, r), `${z.id}: ${what} at ${p.x},${p.z} is cut off`);
  }
});

test('a long walk finds the bridge', () => {
  let n = 0;
  for (const z of wet) for (const b of z.water.bridges) {
    const s = S(z), pt = k => [b.x + b.ux * k, b.z + b.uz * k], a = pt(-(b.len / 2 + 9)), c = pt(b.len / 2 + 9);
    const off = [c[0] - b.uz * 8, c[1] + b.ux * 8];
    if (!s(...a) || !s(...off) || s.clearLine(...a, ...off)) continue;
    const path = pathTo(s, ...a, ...off);
    assert.ok(path?.length, `${z.id}: no way over the bridge at ${b.x},${b.z}`);
    let [x, zz] = a;
    for (const [tx, tz] of path) { assert.ok(s.clearLine(x, zz, tx, tz), `${z.id}: the path at ${b.x},${b.z} goes through something`); [x, zz] = [tx, tz]; }
    n++;
  }
  assert.ok(n > 60, n + ' bridges crossed');
});

test('you can shoot across a river but not walk through it', () => {
  let n = 0;
  for (const z of wet) for (const rv of z.water.rivers) for (let i = 4; i < rv.pts.length - 4; i += 12) {
    const [x, zz, hw] = rv.pts[i], [ax, az] = rv.pts[i - 1], l = Math.hypot(x - ax, zz - az) || 1, nx = -(zz - az) / l * (hw + 2.5), nz = (x - ax) / l * (hw + 2.5);
    const a = { x: x + nx, z: zz + nz }, c = { x: x - nx, z: zz - nz }, s = S(z);
    if (!s(a.x, a.z) || !s(c.x, c.z) || z.water.bridges.some(b => Math.hypot(b.x - x, b.z - zz) < 20)) continue;
    assert.equal(s.clearLine(a.x, a.z, c.x, c.z), false, `${z.id}: walked through the river at ${x},${zz}`);
    if (s.seeLine(a.x, a.z, c.x, c.z)) { assert.ok(hasSight(z, a, c), `${z.id}: sight at ${x},${zz}`); n++; }
  }
  assert.ok(n > 100, n + ' shots across');
});

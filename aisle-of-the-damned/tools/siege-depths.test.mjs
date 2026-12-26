// The Understock's layout (js/siege/depths.js): node --test tools/siege-depths.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { layDepths, fillCamps, wingCast } from '../js/siege/depths.js';
import { WINGS, DEPTHS } from '../js/siege/data.js';
import { outdoorSurface } from '../js/nav.js';
import { solidsOf } from '../js/solids.js';

const t0 = performance.now(), Z = layDepths(), took = performance.now() - t0, S = Z.siege;
const free = outdoorSurface(Z.blockers, Z.half, Z.half, { radius: 0.4, boxes: Z.boxes });
// Everywhere a body can walk to from the way in, on a 1 m grid. step finer than a wall is thick: nothing is jumped over.
const N = Z.half, W = 2 * N + 1, seen = new Uint8Array(W * W), at = (x, z) => (Math.round(z) + N) * W + Math.round(x) + N;
{
  const q = [[Math.round(Z.arrive[0]), Math.round(Z.arrive[1])]]; seen[at(...q[0])] = 1;
  for (let i = 0; i < q.length; i++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const x = q[i][0] + dx, z = q[i][1] + dz;
    if (Math.abs(x) > N || Math.abs(z) > N || seen[at(x, z)] || !free(x, z) || !free.clearLine(q[i][0], q[i][1], x, z)) continue;
    seen[at(x, z)] = 1; q.push([x, z]);
  }
}
const reach = (x, z, d = 1) => { for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) if (seen[at(x + i, z + j)]) return true; return false; };
const gap = (b, x, z) => { const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z; return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - b.hw), Math.max(0, Math.abs(s * dx + c * dz) - b.hd)); };

test('the same every time, and quick', () => {
  assert.equal(JSON.stringify(layDepths()), JSON.stringify(Z));
  assert.ok(took < 1500, `${took.toFixed(0)} ms`);
});
test('every room, monster, boss, node and the merchant can be walked to', () => {
  assert.ok(free(...Z.arrive));
  for (const p of Z.pois) assert.ok(p.spot && reach(...p.spot), p.id);
  for (const c of Z.camps) for (const m of c.members) assert.ok(free(m.x, m.z) && reach(m.x, m.z), `camp ${c.id} in ${c.room || c.hall}`);
  for (const n of [...Z.npcs, ...Z.nodes]) assert.ok(free(n.x, n.z) && reach(n.x, n.z), n.id);
});
test('watertight: nobody walks out of it, or into a pit', () => {
  let out = 0, floor = 0;
  for (let x = -N; x <= N; x++) for (let z = -N; z <= N; z++) if (seen[at(x, z)]) { floor++; if (!S.inside(x, z)) out++; }
  assert.equal(out, 0); assert.ok(floor > 250000, `${floor} m² of floor`);
  for (const r of S.rooms) if (r.pit) assert.ok(!S.inside(r.pit.x, r.pit.z) && !reach(r.pit.x, r.pit.z), r.id);
});
test('nothing cramped: halls 16 m and wider all the way, rooms 50 m and more', () => {
  assert.ok(S.rooms.length >= 20);
  for (const r of S.rooms) { const b = [0, 1].map(k => Math.max(...r.pts.map(p => p[k])) - Math.min(...r.pts.map(p => p[k])) - 2); assert.ok(Math.min(...b) >= 50, `${r.id} ${b}`); assert.ok(r.h >= 24 && r.h <= 60); }
  for (const h of S.halls) {
    assert.ok(h.w >= 16 && h.w <= 26 && h.h >= 24);
    for (let i = 1; i < h.pts.length; i++) {      // no wall and no column within its clear width, mouth to mouth
      const [a, b] = [h.pts[i - 1], h.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let s = 0; s <= L; s += 2) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; assert.ok(!Z.boxes.some(w => gap(w, x, z) < h.w / 2 - 0.6), `${h.from} to ${h.to} at ${x.toFixed(0)}, ${z.toFixed(0)}`); }
    }
  }
});
test('halls touch only the rooms they join', () => {
  for (const h of S.halls) for (let i = 1; i < h.pts.length; i++) for (let t = 0; t <= 1; t += 0.01) {
    const x = h.pts[i - 1][0] + (h.pts[i][0] - h.pts[i - 1][0]) * t, z = h.pts[i - 1][1] + (h.pts[i][1] - h.pts[i - 1][1]) * t, r = S.roomAt(x, z);
    assert.ok(!r || r.id === h.from || r.id === h.to, `${h.from} to ${h.to} runs through ${r?.id}`);
  }
});
test('boxes keep to the server\'s limit, inside the field', () => {
  for (const b of Z.boxes) { assert.ok(b.hw ** 2 + b.hd ** 2 <= 576); assert.ok(Math.abs(b.x) + b.hw * Math.abs(Math.cos(b.rot)) < Z.half && Math.abs(b.z) + b.hw * Math.abs(Math.sin(b.rot)) < Z.half); }
  assert.equal(Z.boxes.length, S.walls.length);
});
test('camps: packs of 3 to 6, room between them, a quiet way in', () => {
  const packs = Z.camps.filter(c => !c.boss);
  assert.ok(packs.length > 500, `${packs.length} packs`);
  assert.equal(new Set(Z.camps.map(c => c.id)).size, Z.camps.length);
  for (const c of packs) assert.ok(c.members.length >= 3 && c.members.length <= 6 && WINGS[c.wing]);
  for (const c of Z.camps) for (const m of c.members) assert.ok(Math.hypot(m.x - Z.arrive[0], m.z - Z.arrive[1]) >= 45);
  for (let i = 0; i < Z.camps.length; i++) for (let j = 0; j < i; j++) { const a = Z.camps[i], b = Z.camps[j]; if (Math.hypot(a.x - b.x, a.z - b.z) < 30) for (const m of a.members) for (const o of b.members) assert.ok(Math.hypot(m.x - o.x, m.z - o.z) >= 6, `${a.id} by ${b.id}`); }
});
test('bosses: in order of depth, the end boss on the top floor', () => {
  const B = (wing, order, more) => ({ id: `${wing}${order}`, zone: DEPTHS.id, wing, rank: 'boss', order, levels: [25, 25], ...more });
  const list = Object.keys(WINGS).flatMap(w => [{ id: w + '_n', zone: DEPTHS.id, wing: w, rank: 'normal', levels: [25, 25] }, B(w, 2), B(w, 1), ...(w === 'office' ? [B(w, 3), B(w, 4, { endBoss: true })] : [])]);
  assert.equal(wingCast(list, 'office').boss.at(-1).endBoss, true);
  const z = layDepths(list), bosses = z.camps.filter(c => c.boss), room = id => bosses.find(c => c.members[0].def === id).room;
  assert.equal(bosses.length, 14); assert.equal(room('office4'), 'top_floor'); assert.equal(room('dock2'), 'bay_nought'); assert.equal(room('office1'), 'open_plan');
  for (const c of bosses) { assert.ok(free(c.x, c.z) && reach(c.x, c.z), c.room); assert.equal(z.siege.wingAt(c.x, c.z), c.wing); assert.ok(z.camps.every(o => o === c || o.members.every(m => Math.hypot(m.x - c.x, m.z - c.z) > 20))); }
});
test('every wing has its own things to gather', () => { for (const w of Object.keys(WINGS)) assert.ok(Z.nodes.filter(n => n.wing === w && S.wingAt(n.x, n.z) === w).length >= 10, w); });
test('nothing of the outdoors grows in here', () => { assert.equal(solidsOf(Z, []).length, 0); });

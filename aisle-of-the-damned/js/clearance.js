// Nothing the scenery plants may stand in a person (Tim: a mushroom grew out of the Luthier's hat).
//
// Townspeople, merchants with their counters, guards and dock clerks are placed by the rules (market.js, zone.js,
// townsfolk.js, travel.js); trees, mushrooms, planters, barrels and the rest by the scenery, which does not know them
// all. So the scenery asks here, thing by thing, at the moment it draws: does this model, where it is about to stand,
// come into the space somebody takes up? If so that one thing is left out and nothing else moves. It is the real
// shape that counts, sliced at a few heights: a tree's crown may hang over a head, its trunk may not go through one.
// No three.js here: a geometry is anything with position and index accessors. tools/people-clearance.mjs checks the result.
const HEIGHTS = [0.3, 0.6, 0.95, 1.3, 1.65], BODY = 0.36, CELL = 8;

/** people: [{ x, z, rot, trade }] -> what clashes() looks people up in. A trade: there is a counter in front of them. */
export function standing(people) {
  const grid = new Map(), all = [];
  const put = d => { all.push(d); const k = Math.floor(d.x / CELL) + ',' + Math.floor(d.z / CELL); (grid.get(k) || grid.set(k, []).get(k)).push(d); };
  for (const p of people) {
    if (p.x == null || p.z == null) continue;
    put({ x: p.x, z: p.z, r: BODY, top: 1.8 });
    if (p.trade) { const s = Math.sin(p.rot || 0), c = Math.cos(p.rot || 0); for (const u of [-0.66, 0, 0.66]) put({ x: p.x + u * c + 0.76 * s, z: p.z - u * s + 0.76 * c, r: 0.3, top: 1.1 }); }
  }
  return { size: all.length, near(x, z, r) {
    const out = [], a = Math.floor((x - r - 0.4) / CELL), b = Math.floor((x + r + 0.4) / CELL), c = Math.floor((z - r - 0.4) / CELL), d = Math.floor((z + r + 0.4) / CELL);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const q of grid.get(i + ',' + j) || []) if (Math.hypot(q.x - x, q.z - z) < r + q.r) out.push(q);
    return out;
  } };
}

const T = new Float64Array(9);
function vertex(pos, i, e, o) {
  const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
  T[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; T[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; T[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
}
// does the triangle in T cut the disc q at height y?
function cuts(q, y) {
  let ax, az, n = 0;
  for (let a = 0; a < 3; a++) {
    const i = a * 3, j = (a + 1) % 3 * 3, y0 = T[i + 1] - y, y1 = T[j + 1] - y;
    if (y0 * y1 >= 0) continue;
    const k = y0 / (y0 - y1), x = T[i] + (T[j] - T[i]) * k - q.x, z = T[i + 2] + (T[j + 2] - T[i + 2]) * k - q.z;
    if (!n++) { ax = x; az = z; continue; }
    const dx = x - ax, dz = z - az, t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1e-9)));
    return Math.hypot(ax + dx * t, az + dz * t) < q.r;
  }
  return false;
}
/** Would a model (its geometries, under the matrix elements m: 16 numbers, column by column) stand in one of them? */
export function clashes(who, geometries, m, ground = m[13]) {
  if (!who?.size) return false;
  for (const g of geometries) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    const { center: c, radius } = g.boundingSphere, scale = Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10]));
    const near = who.near(m[0] * c.x + m[4] * c.y + m[8] * c.z + m[12], m[2] * c.x + m[6] * c.y + m[10] * c.z + m[14], radius * scale);
    if (!near.length) continue;
    const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) vertex(pos, idx ? idx.getX(i + k) : i + k, m, k * 3);
      for (const q of near) for (const h of HEIGHTS) if (h <= q.top && cuts(q, ground + h)) return true;
    }
  }
  return false;
}

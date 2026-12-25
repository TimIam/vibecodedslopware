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

// The other way round: where a person walking about would bump into something. What the scenery really put down, seen from
// above: the same slices, marked on a grid of quarter metres. js/townsfolk.js walks round what is marked.
//   box: [x0, z0, x1, z1]    add(geometries, matrix elements, ground)    hit(x, z, r): is anything that near?
const Q = 0.25, STEP = 0.12, SHIN = [0.15, ...HEIGHTS];
export function floorPlan([x0, z0, x1, z1]) {
  const w = Math.ceil((x1 - x0) / Q) + 1, d = Math.ceil((z1 - z0) / Q) + 1, bits = new Uint8Array(w * d), shapes = new Map();
  const mark = (x, z) => { const i = Math.floor((x - x0) / Q), j = Math.floor((z - z0) / Q); if (i >= 0 && j >= 0 && i < w && j < d) bits[j * w + i] = 1; };
  // the outline of a model under e at every height, as points no further apart than STEP
  const outline = (geometries, e, ground) => {
    const seen = new Set(), out = [];
    for (const g of geometries) {
      const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count;
      for (let i = 0; i < n; i += 3) {
        for (let k = 0; k < 3; k++) vertex(pos, idx ? idx.getX(i + k) : i + k, e, k * 3);
        const lo = Math.min(T[1], T[4], T[7]) - ground, hi = Math.max(T[1], T[4], T[7]) - ground;
        for (const h of SHIN) if (h > lo && h < hi) {
          let ax, az, m = 0;
          for (let a = 0; a < 3; a++) {
            const p = a * 3, q = (a + 1) % 3 * 3, y0 = T[p + 1] - ground - h, y1 = T[q + 1] - ground - h; if (y0 * y1 >= 0) continue;
            const k = y0 / (y0 - y1), x = T[p] + (T[q] - T[p]) * k, z = T[p + 2] + (T[q + 2] - T[p + 2]) * k;
            if (!m++) { ax = x; az = z; continue; }
            const s = Math.max(1, Math.ceil(Math.hypot(x - ax, z - az) / STEP));
            for (let t = 0; t <= s; t++) { const X = ax + (x - ax) * t / s, Z = az + (z - az) * t / s, key = Math.round(X / STEP) * 65536 + Math.round(Z / STEP); if (!seen.has(key)) { seen.add(key); out.push(X, Z); } }
          }
        }
      }
    }
    return out;
  };
  return {
    add(geometries, m, ground = m[13]) {
      if (Math.abs(m[1]) + Math.abs(m[4]) + Math.abs(m[6]) + Math.abs(m[9]) > 1e-4) { const o = outline(geometries, m, ground); for (let i = 0; i < o.length; i += 2) mark(o[i], o[i + 1]); return; }
      // upright: one outline for each model and size, turned and moved into place
      const sx = Math.hypot(m[0], m[2]), sz = Math.hypot(m[8], m[10]), r = v => Math.round(v * 20) / 20, k = [geometries[0].id ?? geometries[0].uuid, r(sx), r(m[5]), r(sz), r(m[13] - ground)].join();
      let o = shapes.get(k); if (!o) shapes.set(k, o = outline(geometries, [sx, 0, 0, 0, 0, m[5], 0, 0, 0, 0, sz, 0, 0, m[13] - ground, 0, 1], 0));
      const c = m[0] / sx, s = -m[2] / sx;
      for (let i = 0; i < o.length; i += 2) mark(m[12] + o[i] * c + o[i + 1] * s, m[14] - o[i] * s + o[i + 1] * c);
    },
    hit(x, z, r = 0.3) {
      const a = Math.max(0, Math.floor((x - r - x0) / Q)), b = Math.min(w - 1, Math.floor((x + r - x0) / Q)), c = Math.max(0, Math.floor((z - r - z0) / Q)), e = Math.min(d - 1, Math.floor((z + r - z0) / Q));
      for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) if (bits[j * w + i]) { const dx = Math.max(0, Math.abs(x - x0 - (i + 0.5) * Q) - Q / 2), dz = Math.max(0, Math.abs(z - z0 - (j + 0.5) * Q) - Q / 2); if (dx * dx + dz * dz < r * r) return true; }
      return false;
    },
  };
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

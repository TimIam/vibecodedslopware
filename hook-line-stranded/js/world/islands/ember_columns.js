// Ember Atoll: the basalt. A causeway that steps down from a cliff into the sea, and stacks standing off the beach.
// The columns are the cells of a jittered lattice, so they fit together like the real thing (four to seven sides, no
// two alike), and only the faces that stand clear of their neighbours are built.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng, noise2, fbm } from '../../core/util.js';
import { groundHeight } from './ember_terrain.js';

const D = 0.62, ROW = D * 0.866, X0 = -64, Z0 = 0, key = (i, j) => i * 1000 + j;
const hash = (i, j, k) => { let h = Math.imul(i + 911, 374761393) ^ Math.imul(j + 577, 668265263) ^ Math.imul(k + 13, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const seedX = (i, j) => X0 + (i + (j & 1) * 0.5) * D + (hash(i, j, 1) - 0.5) * D * 0.62;
const seedZ = (i, j) => Z0 + j * ROW + (hash(i, j, 2) - 0.5) * D * 0.62;

// a natural stair through the blocks, beach to lookout: [x, z, height]
const STAIR = [[25.8, 32.6, 1.25], [33, 30.4, 3.3], [28.6, 13.6, 8.3]];
function stairAt(x, z) { // d: how far from the line of the stair, h: its height there, sea: on the seaward side of it
  let best = { d: 1e9, h: 0, sea: false };
  for (let i = 0; i < 2; i++) { const a = STAIR[i], b = STAIR[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < best.d) best = { d, h: lerp(a[2], b[2], t), sea: (x - px) + (z - pz) * 0.6 > 0 }; }
  if (Math.hypot(x - 28.6, z - 13.6) < 2.1) best = { d: 0, h: 8.3 }; // the lookout
  return best;
}
// it broke in benches: flat paving, then a sheer face as high as a man or two
const BENCH = [-0.35, 0.25, 0.85, 1.7, 3.1, 5.1, 7.4, 9.8];
function bench(h) { let k = 0; while (k < BENCH.length - 2 && h > (BENCH[k] + BENCH[k + 1]) / 2) k++; return BENCH[k]; }
function causeway(x, z, odd, jit) {
  const ax = 27, az = 11, bx = 37.5, bz = 43, ux = bx - ax, uz = bz - az, L = Math.hypot(ux, uz);
  const t = ((x - ax) * ux + (z - az) * uz) / (L * L), s = ((x - ax) * uz - (z - az) * ux) / L; // s>0: seaward/east side
  const wob = (fbm(x * 0.24 + 60, z * 0.24, 3) - 0.5) * 8, wl = lerp(5.6, 5.4, t) + wob * 0.55, wr = lerp(8, 6.2, t) - wob * 0.5;
  if (t < -0.12 || t > 1.06 || s < -wl || s > wr) return null;
  const crest = 10.6 * Math.pow(clamp(1 - t * 0.95), 1.15), block = noise2(x * 0.3 + 70, z * 0.3 + 3) - 0.5, ragged = noise2(x * 0.9 + 9, z * 0.9 + 31) - 0.5;
  let h = crest * (1 - smooth(wr * 0.05, wr, s) * 0.72) * (1 - smooth(0.02, -0.12, t) * 0.45) - smooth(0.88, 1.06, t) * 1.3;
  h += block * Math.min(3.4, 0.5 + h * 0.6) + ragged * Math.min(1.1, h * 0.3);
  const top = bench(h), edge = top - bench(h - Math.min(1.1, 0.25 + h * 0.16)); // near the lip of a bench
  let y = top + jit * (0.12 + Math.min(0.16, Math.max(0, top) * 0.05));
  if (edge > 0 && odd > 0.84) y -= edge * (0.25 + (odd - 0.84) * 4.2); // snapped-off ones
  else if (odd < 0.05) y -= 0.35;
  // the landward face: sheer, with a skirt of broken stumps
  const foot = s + wl; if (foot < 1.7) { const f = foot + (hash(Math.round(x * 9), Math.round(z * 9), 7) - 0.5) * 0.7; y = f < 0.55 ? Math.min(y, 0.55 + odd * 0.75) : f < 1.05 ? Math.min(y, lerp(1.1, y, 0.35 + odd * 0.25)) : y; }
  return y;
}
// stacks off the beach: [x, z, radius, height, lean x, lean z]
const STACKS = [[42.5, 48.5, 3.3, 2.5, 0.05, 0.03], [39, 54, 2.3, 0.9, 0, 0], [-31, 41, 3.2, 4.4, -0.07, 0.03], [-36.5, 36.5, 2.4, 1.8, 0.05, -0.04], [-26.4, 45.5, 1.8, 0.7, 0, 0], [49, 41, 2.6, 1.2, 0.03, 0], [-51.5, 34, 3.9, 8.4, 0.05, 0.05], [-56.5, 40, 2.7, 3.6, -0.08, 0.05], [-46.6, 38.6, 1.7, 1.3, 0, 0], [6.6, 46.4, 0, 0, 0, 0]];
function stack(x, z, odd, jit) {
  for (const [cx, cz, R, H, lx, lz] of STACKS) {
    const d = Math.hypot(x - cx, z - cz) / (R || 1); if (!R || d > 1.25) continue;
    const e = d + (noise2(x * 0.55 + cx, z * 0.55 + cz) - 0.5) * 0.75; if (e > 1) continue;
    const step = e < 0.42 ? 1 : e < 0.62 ? 0.72 : e < 0.8 ? 0.42 : 0.12; let y = (H + 0.5) * step - 0.45 + jit * (0.16 + H * 0.045);
    if (odd > 0.86) y -= (odd - 0.86) * H * 1.6; return { y, lx, lz };
  }
  return null;
}

const cells = new Map();
for (let j = 0; j < 108; j++) for (let i = 0; i < 188; i++) {
  const x = seedX(i, j), z = seedZ(i, j), causey = x > 17 && x < 47 && z > 4 && z < 48; let off = null;
  if (!causey || z > 43) { off = stack(x, z, hash(i, j, 3), hash(i, j, 4) - 0.5); }
  const jit = hash(i, j, 4) - 0.5; let top = off ? off.y : causey ? causeway(x, z, hash(i, j, 3), jit) : null; if (top === null) continue;
  if (!off) { const st = stairAt(x, z); if (st.d < 1.25) top = st.h + jit * 0.14; else if (st.sea && st.d < 4.5) top = Math.min(top, st.h + (hash(i, j, 9) > 0.8 ? 0.5 : -0.1) + jit * 0.2 - (st.d - 1.25) * 0.25); }
  const g = groundHeight(x, z); if (top < g + 0.1) continue;
  cells.set(key(i, j), { i, j, x, z, top, g, lx: off?.lx || 0, lz: off?.lz || 0, off: !!off });
}
export const columns = [...cells.values()];
function columnAt(x, z) {
  if (z < 3 || z > 58) return null;
  const j0 = Math.round((z - Z0) / ROW); let best = null, bd = 9;
  for (let j = j0 - 1; j <= j0 + 1; j++) { const i0 = Math.round((x - X0) / D - (j & 1) * 0.5); for (let i = i0 - 1; i <= i0 + 1; i++) { const d = (seedX(i, j) - x) ** 2 + (seedZ(i, j) - z) ** 2; if (d < bd) { bd = d; best = key(i, j); } } }
  return cells.get(best) || null;
}
export function heightAt(x, z) { const g = groundHeight(x, z), c = columnAt(x, z); return c && c.top > g ? c.top : g; }

// the cell of one seed: corners in order, and which neighbour lies across each side
function cellOf(c) {
  let poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(p => ({ x: p[0], z: p[1], n: null }));
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    if (!di && !dj) continue; const nx = seedX(c.i + di, c.j + dj) - c.x, nz = seedZ(c.i + di, c.j + dj) - c.z, m = (nx * nx + nz * nz) / 2; if (m > 1.2) continue;
    const out = [], side = p => p.x * nx + p.z * nz - m, id = key(c.i + di, c.j + dj);
    for (let k = 0; k < poly.length; k++) { // p.n names the side from p to the next corner
      const p = poly[k], q = poly[(k + 1) % poly.length], a = side(p), b = side(q), t = a / (a - b), mid = () => ({ x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t) });
      if (a <= 0) { out.push(p); if (b > 0) out.push({ ...mid(), n: id }); } else if (b <= 0) out.push({ ...mid(), n: p.n });
    }
    poly = out;
  }
  return poly.filter((p, k) => { const q = poly[(k + 1) % poly.length]; return Math.hypot(p.x - q.x, p.z - q.z) > 0.025; }); // no slivers
}

// Writes one column. sides: [{x,z,bottom,open}] corners round the centre with how far down each side must reach.
function column(out, seed, poly, top, { lean = [0, 0], tone = [1, 1, 1], crust = 0, lime = 0, closed = false } = {}) {
  const r = rng(seed), n = poly.length, low = Math.min(...poly.map(p => p.bottom)), joints = [], u0 = r() * 9, v0 = r() * 9;
  for (let y = top - 0.22 - r() * 0.75; y > low + 0.12; y -= 0.45 + r() * r() * 1.5) joints.push(y);
  const seg = [...joints, 0].map(() => ({ x: (r() - 0.5) * 0.012, z: (r() - 0.5) * 0.012, s: 1 + r() * 0.022, k: 0.86 + r() * 0.3 }));
  // each corner is two points, so the arris between two faces is worn round
  const pts = []; for (let k = 0; k < n; k++) {
    const p = poly[k], q = poly[(k + 1) % n], L = Math.hypot(q.x - p.x, q.z - p.z), f = Math.min(0.3, 0.034 / L), nx = (q.z - p.z) / L, nz = -(q.x - p.x) / L;
    pts.push({ x: lerp(p.x, q.x, f), z: lerp(p.z, q.z, f), nx, nz, u: 0 }, { x: lerp(p.x, q.x, 1 - f), z: lerp(p.z, q.z, 1 - f), nx, nz, u: L });
  }
  const chips = poly.map(() => ({ row: r() < 0.5 ? Math.floor(r() * (joints.length + 1)) : -1, d: 0.05 + r() * 0.14 }));
  // rows from the rim down: [y, scale, brightness, segment, tilt]
  const rows = [[top, 0.95, 1.15, 0, 0.8], [top - 0.022, 1, 1.1, 0, 0.12]];
  joints.forEach((y, i) => rows.push([y + 0.028, 1, 0.92, i, 0], [y, 0.965, 0.4, -1 - i, 0], [y - 0.028, 1, 1.02, i + 1, 0]));
  const put = (p, y, sc, tilt, sg, k, chip, u) => {
    const s = sg >= 0 ? seg[sg] : { x: (seg[-1 - sg].x + seg[-sg].x) / 2, z: (seg[-1 - sg].z + seg[-sg].z) / 2, s: 1, k: 1 }, w = sc * s.s  * (1 - (chip || 0)), h = y - top;
    out.pos.push(out.x + p.x * w + s.x + lean[0] * h, y, out.z + p.z * w + s.z + lean[1] * h); const q = 1 / Math.hypot(1, tilt); out.nor.push(p.nx * q, tilt * q, p.nz * q); out.uv.push(u0 + (u ?? p.u + p.nx * 1.7), v0 + y);
    const run = lime * smooth(0.25 + lime * 1.6 * noise2(p.nx * 7 + seed, p.nz * 7 + (u ?? p.u) * 6), 0, top - y), b = k * s.k * (0.82 + noise2(y * 0.9 + seed, p.nx * 3 + p.nz * 5) * 0.4) * (1 + run * 1.5); out.col.push(b * tone[0], b * tone[1], b * tone[2]); return out.pos.length / 3 - 1;
  };
  const strip = (A, B, ca, cb, bottom, clear, uA, uB, hideA = -99, hideB = -99) => { // down one face, or one arris
    let a0 = -1, b0 = -1; const list = rows.filter(q => q[0] > bottom + 0.03);
    const lastSeg = list[list.length - 1][3], sg = lastSeg < 0 ? -lastSeg : lastSeg; // a joint row belongs to the one above; go on below it
    if (clear > bottom && list[list.length - 1][0] - clear > 0.4) list.push([clear + 0.3, 1, 0.92, sg, 0]);
    if (clear > bottom && list[list.length - 1][0] > clear + 0.02) list.push([clear + 0.01, 1, 0.42, sg, 0]);
    list.push([bottom, 1, 0.1, sg, 0]);
    for (const [y, sc, k, s, tilt] of list) { const g = rows.findIndex(q => q[0] === y), jr = g < 2 ? 0 : Math.floor((g - 2) / 3) + 1, ka = k * (y < hideA ? 0.3 : 1), kb = k * (y < hideB ? 0.3 : 1), a = put(A, y, sc, tilt, s, ka, ca && g >= 0 && ca.row === jr ? ca.d : 0, uA), b = put(B, y, sc, tilt, s, kb, cb && g >= 0 && cb.row === jr ? cb.d : 0, uB); if (a0 >= 0) out.idx.push(a0, b0, a, b0, b, a); a0 = a; b0 = b; }
  };
  for (let k = 0; k < n; k++) {
    const e = poly[k], f = poly[(k + 1) % n], c0 = chips[k], c1 = chips[(k + 1) % n];
    strip(pts[k * 2], pts[k * 2 + 1], c0, c1, e.bottom, e.clear);
    strip(pts[k * 2 + 1], pts[(k * 2 + 2) % (2 * n)], c1, c1, Math.min(e.bottom, f.bottom), Math.min(e.clear, f.clear), pts[k * 2 + 1].u + pts[k * 2 + 1].nx * 1.7, pts[k * 2 + 1].u + pts[k * 2 + 1].nx * 1.7 + 0.05, e.clear, f.clear); // dark in the crack against a neighbour
    // and something solid behind the crack: the side that touches its neighbour
    for (const [o, near, far] of [[poly[(k + n - 1) % n], pts[k * 2], pts[k * 2 + 1]], [f, pts[k * 2 + 1], pts[k * 2]]]) if (o.clear < e.clear - 0.1) {
      const mid = { ...near, x: far.x, z: far.z }, q = near === pts[k * 2] ? [near, mid] : [mid, near], y0 = e.clear, y1 = o.bottom, v = [[q[0], y0], [q[1], y0], [q[0], y1], [q[1], y1]].map(([p, y]) => put(p, y, 0.985, 0, 0, 0.12, 0)); out.idx.push(v[0], v[1], v[2], v[1], v[3], v[2]);
    }
  }
  const cap = (y, up) => { // a shallow dish, a little lichen or salt on it
    const sg = up ? 0 : seg.length - 1, base = out.pos.length / 3, dip = up ? -0.02 - r() * 0.035 : 0, s = seg[sg]; let i = 0;
    const lift = up ? (1 + crust * 1.3) * (1 + lime * 1.5) : 0.7, col = m => out.col.push(m * tone[0] * lerp(1, 1.12, crust), m * tone[1] * lerp(1, 1.06, crust), m * tone[2] * lerp(1, 0.86, crust));
    out.pos.push(out.x + s.x + lean[0] * (y - top), y + dip, out.z + s.z + lean[1] * (y - top)); out.nor.push(0, up ? 1 : -1, 0); out.uv.push(u0, v0); col((0.78 + r() * 0.3) * lift);
    for (const p of pts) { const c = chips[Math.ceil(i / 2) % n], w = (up ? 0.95 : 1) * s.s  * (1 - (up && c.row === 0 ? c.d : 0)); out.pos.push(out.x + p.x * w + s.x + lean[0] * (y - top), y, out.z + p.z * w + s.z + lean[1] * (y - top)); const t = up ? 0.12 : 0, q = 1 / Math.hypot(1, t); out.nor.push(-p.nx * t * q, up ? q : -q, -p.nz * t * q); out.uv.push(u0 + p.x, v0 + p.z); col((0.95 + r() * 0.25) * lift); i++; }
    for (let k = 0; k < pts.length; k++) { const a = base + 1 + k, b = base + 1 + (k + 1) % pts.length; up ? out.idx.push(base, b, a) : out.idx.push(base, a, b); }
  };
  cap(top, true); if (closed) cap(low, false);
}

export function buildColumns(ctx, colliders) {
  const out = { pos: [], nor: [], uv: [], col: [], idx: [], x: 0, z: 0 }, cast = { pos: [], idx: [] };
  for (const c of columns) {
    const poly = c.poly = cellOf(c); c.low = c.top;
    for (const p of poly) { // how far down this side can be seen
      const q = poly[(poly.indexOf(p) + 1) % poly.length], nb = cells.get(p.n), g = Math.max(-5, Math.min(groundHeight(c.x + p.x * 1.1, c.z + p.z * 1.1), groundHeight(c.x + q.x * 1.1, c.z + q.z * 1.1)));
      p.clear = nb ? Math.max(g, nb.top) : g; p.bottom = Math.min(c.top - 0.16, nb ? p.clear - 0.2 : g - 0.3);
    }
    for (const p of poly) { p.clear = Math.min(p.clear, c.top - 0.1); c.low = Math.min(c.low, p.clear); }
  }
  for (const c of columns) {
    const poly = c.poly, n = poly.length; if (n < 3) continue; out.x = c.x; out.z = c.z;
    const a = hash(c.i, c.j, 5), b = hash(c.i, c.j, 6), patch = fbm(c.x * 0.35 + 4, c.z * 0.35 + 8, 3), wet = smooth(1.2, 0.2, c.top), k = lerp(0.6 + a * 0.72, 0.55, wet), warm = (b - 0.5) * 0.2 + (patch - 0.5) * 0.5;
    column(out, c.i * 911 + c.j, poly, c.top, { lean: [c.lx, c.lz], tone: [k * (1 + warm * 0.5), k, k * (1 - warm * 0.55)], lime: c.off && c.top > 1.4 && hash(c.i, c.j, 8) > 0.6 ? 0.4 + hash(c.i, c.j, 11) * 0.6 : 0, crust: clamp(smooth(0.45, 0.62, patch + (b - 0.5) * 0.3) * (1 - wet)) * 0.9 });
    const quad = (o, p, q, s, y0, y1) => { const b = o.pos.length / 3; for (const [e, y] of [[p, y0], [q, y0], [p, y1], [q, y1]]) o.pos.push(c.x + e.x * s + c.lx * (y - c.top), y, c.z + e.z * s + c.lz * (y - c.top)); o.idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); };
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % n], nb = cells.get(p.n);
      // a dark wall behind a neighbour that stands free, or daylight shows through the cracks from the far side
      if (nb && nb.low < p.clear - 0.1) { quad(out, p, q, 0.97, p.clear - 0.05, nb.low - 0.1); const l = Math.hypot(q.x - p.x, q.z - p.z); for (let i = 0; i < 4; i++) { out.nor.push((q.z - p.z) / l, 0, -(q.x - p.x) / l); out.uv.push(0, 0); out.col.push(0.08, 0.08, 0.08); } }
      quad(cast, p, q, 0.97, c.top - 0.03, p.bottom);
    });
    const b0 = cast.pos.length / 3; for (const p of poly) cast.pos.push(c.x + p.x * 0.97, c.top - 0.03, c.z + p.z * 0.97); for (let k = 1; k < n - 1; k++) cast.idx.push(b0, b0 + k + 1, b0 + k);
  }
  const mesh = geometry => { const m = new THREE.Mesh(geometry, ctx.surfaces.get('granite', { vertexColors: true, repeat: 1.5, tint: 0x4f5157, roughness: 1.1 })); m.castShadow = m.receiveShadow = true; m.name = 'ember-columns'; return m; };
  const finish = o => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3)); g.setIndex(o.idx); return g; };
  const group = new THREE.Group(), body = mesh(finish(out)); body.castShadow = false; group.add(body);
  // plain prisms throw the shadow: a sixth of the triangles and nobody can tell
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cast.pos, 3)); cg.setIndex(cast.idx); cg.computeVertexNormals();
  const caster = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.castShadow = true; caster.name = 'ember-columns-shadow'; caster.layers.set(ctx.LAYER_NOREFLECT); group.add(caster);

  // drums that came down: at the foot of the landward face, and rolled onto the beach
  const r = rng(77), M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3(), all = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const FALLEN = [[23.4, 27.6], [22.6, 29.5], [24.4, 34.6], [23.2, 25.2], [26.6, 36.4], [28.4, 38.8], [22.2, 36.9], [29.4, 41.4], [25.6, 39.8], [21.2, 32.4], [27.6, 43.4], [-22.6, 40.6], [-24.4, 38.9], [-34.6, 32.2], [24.3, 30.6], [30.9, 43.6]];
  for (const [x, z] of FALLEN) {
    const len = 0.4 + r() * r() * 1.9, sides = 5 + Math.floor(r() * 2), R = 0.27 + r() * 0.08, o = { pos: [], nor: [], uv: [], col: [], idx: [], x: 0, z: 0 }, a0 = r() * 6;
    const poly = Array.from({ length: sides }, (_, i) => { const a = a0 + (i + (r() - 0.5) * 0.45) / sides * 6.283; return { x: Math.cos(a) * R, z: Math.sin(a) * R, bottom: -len, clear: -len }; });
    const k = 0.75 + r() * 0.45; column(o, Math.floor(r() * 1e6), poly, 0, { tone: [k, k, k * 0.97], crust: r() * 0.5, closed: true });
    const ry = r() * 6.28, lie = Math.PI / 2 + (r() - 0.5) * 0.35, g = Math.min(groundHeight(x, z), groundHeight(x + Math.sin(ry) * len * 0.6, z + Math.cos(ry) * len * 0.6));
    M.makeRotationFromEuler(new THREE.Euler(lie, ry, 0, 'YXZ')); M.setPosition(x, g + R * 0.62, z); N.getNormalMatrix(M); const base = all.pos.length / 3;
    for (let i = 0; i < o.pos.length; i += 3) { V.set(o.pos[i], o.pos[i + 1] + len / 2, o.pos[i + 2]).applyMatrix4(M); all.pos.push(V.x, V.y, V.z); V.set(o.nor[i], o.nor[i + 1], o.nor[i + 2]).applyMatrix3(N).normalize(); all.nor.push(V.x, V.y, V.z); }
    all.uv.push(...o.uv); for (const c of o.col) all.col.push(Math.max(c, 0.42)); all.idx.push(...o.idx.map(i => i + base)); if (g > -0.6) colliders.push({ x, z, r: Math.max(0.3, len * 0.38), top: g + R * 1.6 });
  }
  group.add(mesh(finish(all)));
  return group;
}

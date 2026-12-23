// Rocks: boulders cut by random planes with worn edges (granite, mossy), pitted and undercut limestone, sharp or
// columnar basalt. Shape and cavity shading in the mesh, stone picture from the triplanar material. Owner: flora.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, lerp, smooth, TAU } from '../core/util.js';

const h3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) + Math.imul(s, 974711); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise3(x, y, z, s) {
  const a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), f = q => q * q * (3 - 2 * q), u = f(x - a), v = f(y - b), w = f(z - c);
  const L = (i, j) => lerp(h3(a, b + i, c + j, s), h3(a + 1, b + i, c + j, s), u);
  return lerp(lerp(L(0, 0), L(1, 0), v), lerp(L(0, 1), L(1, 1), v), w) * 2 - 1;
}
const fbm3 = (x, y, z, s, o = 4) => { let q = 0, a = 0.5; for (let i = 0; i < o; i++) { q += a * noise3(x, y, z, s + i); x *= 2.1; y *= 2.1; z *= 2.1; a *= 0.5; } return q; };
const ball = new Map();
const sphere = d => { if (!ball.has(d)) { const g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); ball.set(d, mergeVertices(g, 1e-4)); } return ball.get(d); };

function lump(out, { kind, seed, size, at, detail, sink = 0.32 }) {
  const r = rng(seed * 7919 + 17), src = sphere(detail), pos = src.attributes.position, n = pos.count, cuts = [], hard = kind === 'basalt', lime = kind === 'limestone';
  for (let i = 0, m = hard ? 15 : lime ? 7 : 12; i < m; i++) { const y = r() * 1.7 - 0.85, a = r() * TAU, q = Math.sqrt(1 - y * y); cuts.push([Math.cos(a) * q, y, Math.sin(a) * q, (hard ? 0.5 : lime ? 0.72 : 0.56) + r() * 0.34]); }
  const sx = 0.9 + r() * 0.35, sz = 0.8 + r() * 0.3, sy = lime ? 0.62 + r() * 0.2 : 0.64 + r() * 0.24, tx = (r() - 0.5) * 0.4, k = hard ? 34 : lime ? 9 : 26, yaw = r() * TAU, cy = Math.cos(yaw), s1 = Math.sin(yaw), first = out.pos.length / 3;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let acc = Math.exp(-k * 1.0); for (const c of cuts) { const d = x * c[0] + y * c[1] + z * c[2]; if (d > 0.05) acc += Math.exp(-k * Math.min(3, c[3] / d)); }
    let q = -Math.log(acc) / k, cav = 0;
    const f = fbm3(x * 2.2 * q + 9, y * 2.2 * q, z * 2.2 * q, seed), g = fbm3(x * 7 * q, y * 7 * q + 5, z * 7 * q, seed + 9, 3), crack = Math.abs(fbm3(x * 1.6, y * 1.6 + 3, z * 1.6, seed + 21, 3));
    if (lime) { const st = Math.sin((y * q * 9 + f * 3)); q *= 1 + 0.13 * f + 0.035 * st + 0.05 * g; cav += st * 0.3; const pit = noise3(x * 4.5, y * 4.5, z * 4.5, seed + 40); if (pit > 0.35) { q -= (pit - 0.35) * 0.22; cav -= (pit - 0.35) * 1.6; } q *= 1 - 0.08 * smooth(0.0, -0.35, y); }
    else { q *= 1 + (hard ? 0.07 : 0.085) * f + (hard ? 0.05 : 0.035) * g; if (crack < 0.045) { const c = 1 - crack / 0.045; q -= c * 0.045; cav -= c * 0.6; } }
    cav += g * 0.9 + f * 0.5;
    const px = (x * sx + tx * y) * q, py = y * sy * q, pz = z * sz * q;
    const X = (px * cy + pz * s1) * size, Y = (py + sy * (0.72 - sink * 1.4)) * size, Z = (-px * s1 + pz * cy) * size;
    out.pos.push(X + at[0], Y + at[1], Z + at[2]);
    const ao = clamp(0.92 + cav * 0.42, 0.45, 1.2) * lerp(0.5, 1, smooth(-0.08, 0.42, Y / size)) * lerp(0.7, 1, smooth(-0.7, 0.3, y)), warm = noise3(x * 1.3, y * 1.3, z * 1.3, seed + 60) * 0.06;
    out.col.push(ao * (1 + warm), ao, ao * (1 - warm));
  }
  for (const i of src.index.array) out.idx.push(i + first);
}
const finish = out => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(out.idx), 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.pos.length / 3 * 2), 2)); g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true; return g;
};
export function rock({ size, seed, kind }, lo) {
  const out = { pos: [], col: [], idx: [] }, r = rng(seed * 41 + 3), d = lo ? 5 : size < 0.35 ? 6 : size < 1 ? 10 : size < 3 ? 14 : 19;
  lump(out, { kind, seed: seed + 1, size, at: [0, 0, 0], detail: d });
  if (size > 0.5 && seed % 5 !== 0) for (let i = 0, m = 1 + seed % 3; i < m; i++) { const a = r() * TAU, s = size * (0.2 + r() * 0.28); lump(out, { kind, seed: seed * 5 + i + 60, size: s, at: [Math.cos(a) * size * 0.92, 0, Math.sin(a) * size * 0.88], detail: lo ? 3 : 8 }); }
  return finish(out);
}
// a cluster of upright six-sided columns, broken at different heights
export function columns({ size, height, seed }, lo) {
  const out = { pos: [], col: [], idx: [] }, r = rng(seed * 61 + 9), a = Math.max(0.16, size * 0.17), R = Math.ceil(size / a / 1.6);
  const put = (x, y, z, k) => { out.pos.push(x, y, z); out.col.push(k, k, k * 0.98); return out.pos.length / 3 - 1; };
  for (let q = -R; q <= R; q++) for (let s = -R; s <= R; s++) {
    const cx = a * 1.72 * (q + s / 2), cz = a * 1.49 * s, d = Math.hypot(cx, cz) / size; if (d > 1 + (r() - 0.5) * 0.2) continue;
    const h = height * clamp(1.05 - d * d * 0.85 + (r() - 0.5) * 0.35, 0.12, 1.2), ti = (r() - 0.5) * a * 0.5, tj = (r() - 0.5) * a * 0.5, co = [], tone = 0.8 + r() * 0.35, lx = (r() - 0.5) * 0.05, lz = (r() - 0.5) * 0.05;
    for (let k = 0; k < 6; k++) { const an = (k + 0.5) / 6 * TAU + (r() - 0.5) * 0.16, rr = a * (0.93 + r() * 0.09); co.push([Math.cos(an) * rr, Math.sin(an) * rr]); }
    const seg = lo ? 1 : Math.max(2, Math.round(h / 0.45)), bv = a * 0.12, ring = [], N = 12;
    for (let k = 0; k < 6; k++) { const p = co[k], n = co[(k + 1) % 6]; ring.push([lerp(p[0], n[0], 0.07), lerp(p[1], n[1], 0.07)], [lerp(p[0], n[0], 0.93), lerp(p[1], n[1], 0.93)]); }
    const ty = c => h + (c[0] * ti + c[1] * tj) / a, join = (A, B) => { for (let k = 0; k < N; k++) { const n = (k + 1) % N; out.idx.push(A + k, B + k, B + n, A + k, B + n, A + n); } };
    let prev = -1;
    for (let j = 0; j <= seg; j++) { // joints between drums: each level is shifted a little, darker at the seam
      const t = j / seg, y = lerp(-0.5, h - bv, t), first = out.pos.length / 3; let jog = 1;
      ring.forEach((c, k) => { if (k % 2 === 0) jog = 1 - 0.045 * r(); put(cx + c[0] * jog + lx * y, j === seg ? ty(c) - bv : y, cz + c[1] * jog + lz * y, tone * lerp(0.42, 1, smooth(0, 0.5, t)) * (0.82 + r() * 0.24)); });
      if (prev >= 0) join(prev, first); prev = first;
    }
    const lip = out.pos.length / 3; ring.forEach(c => put(cx + c[0] * 0.86 + lx * h, ty(c), cz + c[1] * 0.86 + lz * h, tone * 1.15)); join(prev, lip);
    const top = out.pos.length / 3; ring.forEach(c => put(cx + c[0] * 0.86 + lx * h, ty(c), cz + c[1] * 0.86 + lz * h, tone)); const mid = put(cx + lx * h, h - a * 0.05, cz + lz * h, tone * 0.85); for (let k = 0; k < N; k++) out.idx.push(top + k, mid, top + (k + 1) % N);
  }
  return finish(out);
}

// The stable's horse: a draught cob in a price-tagged bridle, with the shopping in its saddlebags. Sculpted here in code
// (soft capsules melted into one skin, painted by vertex, skinned to 21 bones) and walked and cantered by the metres it
// covers, so its hooves hold the ground. Geometry and materials are made once and shared by every horse.
//
//   const h = makeHorse(coat)          a THREE.Group, hooves on y = 0, facing +z, about 2.5 m long; coats 0..3
//   h.userData.pose(dt, metres, v)     move it: metres gone this frame, speed in m/s (0: it stands, breathes, flicks an ear)
//   h.userData.seat                    { y, rest, pitch, go 0..1 at a canter } of the saddle now, for the rider (js/chars.js userData.ride)
//   h.userData.free()                  its bones' texture (geometry and materials stay, they are everybody's)
import * as THREE from 'three';
import { dress } from './surfaces.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const noise = (x, y, z) => Math.sin(x * 7.1 + y * 3.3) * Math.sin(y * 6.7 - z * 2.9) * Math.sin(z * 5.9 + x * 4.1);

// ---------------------------------------------------------------- bones: [name, parent, y, z, side]
const BONES = [['body', null, 1.12, 0, 0], ['neck1', 'body', 1.3, 0.52, 0], ['neck2', 'neck1', 1.56, 0.78, 0], ['head', 'neck2', 1.84, 1.0, 0],
  ['tail1', 'body', 1.3, -0.84, 0], ['tail2', 'tail1', 1.06, -1.0, 0], ['tail3', 'tail2', 0.78, -1.02, 0]];
for (const [s, n] of [[-1, 'L'], [1, 'R']]) BONES.push(['fu' + n, 'body', 1.17, 0.42, s * 0.17], ['fl' + n, 'fu' + n, 0.6, 0.5, s * 0.17], ['fh' + n, 'fl' + n, 0.2, 0.48, s * 0.17],
  ['hu' + n, 'body', 1.14, -0.5, s * 0.17], ['hs' + n, 'hu' + n, 0.86, -0.4, s * 0.17], ['hk' + n, 'hs' + n, 0.54, -0.72, s * 0.17], ['hh' + n, 'hk' + n, 0.2, -0.68, s * 0.17]);
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i])), BP = BONES.map(b => [b[4], b[2], b[3]]);

// ---------------------------------------------------------------- the body as a distance field (one half; it is mirrored)
// c: a round cone from a to b; e: an ellipsoid (centre, radii). k: how softly it melts into the rest
const C = (bone, a, ra, b, rb, k = 0.07) => ({ bone, a, ra, b, rb, k }), E = (bone, c, r, k = 0.09) => ({ bone, c, r, k });
const FLESH = [
  E('body', [0, 1.1, 0.02], [0.295, 0.325, 0.6]), E('body', [0, 1.09, 0.44], [0.25, 0.31, 0.27]), E('body', [0.075, 1.17, -0.5], [0.225, 0.265, 0.33]),
  C('body', [0, 1.35, 0.34], 0.1, [0, 1.32, -0.42], 0.12), E('body', [0.1, 1.0, 0.62], [0.12, 0.15, 0.12]),
  C('neck1', [0, 1.22, 0.5], 0.225, [0, 1.52, 0.78], 0.165, 0.1), C('neck2', [0, 1.52, 0.78], 0.165, [0, 1.82, 0.99], 0.12, 0.08), C('neck1', [0, 1.42, 0.5], 0.09, [0, 1.72, 0.76], 0.075), C('neck2', [0, 1.72, 0.76], 0.075, [0, 1.93, 0.96], 0.05),
  C('head', [0, 1.835, 1.03], 0.115, [0, 1.6, 1.31], 0.078, 0.06), E('head', [0.05, 1.735, 1.07], [0.066, 0.105, 0.105], 0.05), C('head', [0, 1.6, 1.31], 0.074, [0, 1.525, 1.4], 0.08, 0.04), E('head', [0.043, 1.545, 1.425], [0.04, 0.042, 0.045], 0.03), E('head', [0, 1.485, 1.355], [0.05, 0.04, 0.06], 0.04), E('head', [0.075, 1.815, 1.1], [0.032, 0.036, 0.045], 0.03),
  E('fuR', [0.165, 1.06, 0.47], [0.1, 0.22, 0.145], 0.08), C('fuR', [0.172, 0.93, 0.5], 0.098, [0.168, 0.63, 0.505], 0.063, 0.06), E('flR', [0.168, 0.585, 0.51], [0.063, 0.07, 0.066], 0.03), C('flR', [0.168, 0.55, 0.5], 0.052, [0.168, 0.26, 0.485], 0.045, 0.03), E('fhR', [0.168, 0.2, 0.485], [0.058, 0.058, 0.062], 0.03), C('fhR', [0.168, 0.18, 0.49], 0.05, [0.168, 0.1, 0.545], 0.056, 0.03),
  E('huR', [0.165, 1.0, -0.5], [0.125, 0.27, 0.215], 0.09), C('huR', [0.185, 0.95, -0.42], 0.13, [0.185, 0.84, -0.44], 0.115, 0.07), C('hsR', [0.18, 0.84, -0.46], 0.105, [0.17, 0.58, -0.7], 0.058, 0.06), E('hkR', [0.17, 0.55, -0.715], [0.056, 0.075, 0.07], 0.03), C('hkR', [0.17, 0.52, -0.71], 0.055, [0.17, 0.25, -0.685], 0.047, 0.03), E('hhR', [0.17, 0.2, -0.675], [0.06, 0.06, 0.064], 0.03), C('hhR', [0.17, 0.18, -0.67], 0.052, [0.17, 0.1, -0.615], 0.058, 0.03)];
for (const p of FLESH) if (p.a) { p.d = p.b.map((v, i) => v - p.a[i]); p.l2 = p.d.reduce((s, v) => s + v * v, 0); }
function dist(p, x, y, z) {
  if (p.c) { const [a, b, c] = p.r, u = (x - p.c[0]), v = (y - p.c[1]), w = (z - p.c[2]), k0 = Math.hypot(u / a, v / b, w / c), k1 = Math.hypot(u / (a * a), v / (b * b), w / (c * c)); return k1 ? k0 * (k0 - 1) / k1 : -Math.min(a, b, c); }
  const u = x - p.a[0], v = y - p.a[1], w = z - p.a[2], t = clamp((u * p.d[0] + v * p.d[1] + w * p.d[2]) / p.l2, 0, 1);
  return Math.hypot(u - p.d[0] * t, v - p.d[1] * t, w - p.d[2] * t) - lerp(p.ra, p.rb, t);
}
function field(x, y, z, only) {
  x = Math.abs(x); let d = 9;
  for (const p of FLESH) { if (only && !only.includes(p.bone)) continue; const q = dist(p, x, y, z); if (q > d + p.k || q > 0.6) { if (d === 9) d = Math.min(d, q); continue; } const h = Math.max(p.k - Math.abs(d - q), 0) / p.k; d = Math.min(d, q) - h * h * p.k * 0.25; }
  return d;
}
const grad = (x, y, z, f = field) => { const e = 0.006, g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)], l = Math.hypot(...g) || 1; return g.map(v => v / l); };
function weights(x, y, z) {
  const s = x < 0 ? 'L' : 'R', by = new Map();
  for (const p of FLESH) { const b = p.bone.endsWith('R') ? p.bone.slice(0, -1) + s : p.bone, w = Math.exp(-Math.max(0, dist(p, Math.abs(x), y, z)) / 0.026); by.set(b, Math.max(by.get(b) || 0, w)); }
  const l = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4), t = l.reduce((n, a) => n + a[1], 0);
  return l.map(([b, w]) => [BI[b], w / t]);
}

// ---------------------------------------------------------------- a mesh being built: position, normal, colour, bones
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.si = []; this.sw = []; this.i = []; this.coat = []; }
  v(p, n, c, w, coat = 0) { this.p.push(...p); this.n.push(...n); this.c.push(...c); for (let k = 0; k < 4; k++) { this.si.push(w[k]?.[0] || 0); this.sw.push(w[k]?.[1] || 0); } this.coat.push(coat); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', f(this.sw, 4)); g.setIndex(this.i);
    g.userData.shared = true; return g;
  }
}
const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, mul = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
// COATS: body, its underside, points (legs, muzzle), mane, blaze and feathers
const COATS = [['#8a4522', '#b8743f', '#2a1712', '#1d1311', '#f0e6d2'], ['#cfc7ba', '#e8e2d6', '#6a625d', '#f1ece0', '#f6f1e6'], ['#4a3226', '#6d4c37', '#1c1412', '#e2cfa2', '#efe3c8'], ['#c58a45', '#e0b679', '#6b4527', '#f3e6c4', '#f8f0dc']].map(a => a.map(rgb));
const HOOF = rgb('#3b2f28');

// what colour the skin is here: lit back, pale belly, dark points, a blaze, hollows between leg and barrel
function skin(coat, x, y, z, n) {
  const [body, under, point, , white] = COATS[coat]; let c = mix(body, under, ss(0.15, -0.75, n[1]) * 0.75);
  c = mul(c, 0.9 + 0.22 * ss(-0.2, 0.9, n[1]) + 0.09 * noise(x * 1.6, y * 1.6, z * 1.6));
  if (coat === 1) c = mul(c, 1 + 0.13 * noise(x * 5, y * 5, z * 5));                       // dapples
  const leg = y < 0.95 && (Math.abs(z - 0.5) < 0.2 || z < -0.35) ? ss(0.86, 0.5, y) : 0; c = mix(c, point, leg * 0.9);
  if (z > 1.18) c = mix(c, point, ss(1.3, 1.42, z) * 0.75);
  if (z > 1.0 && Math.abs(x) < 0.05 && n[1] + n[2] > 0.5) c = mix(c, white, ss(0.05, 0.03, Math.abs(x) + 0.012 * noise(1, y * 9, z * 9)) * ss(1.0, 1.06, z) * ss(1.46, 1.42, z));
  const ao = 1 - 0.38 * ss(0.05, -0.02, field(x + n[0] * 0.09, y + n[1] * 0.09, z + n[2] * 0.09) - 0.045);
  return mul(c, ao);
}
function flesh(B) {
  const h = 0.041, x0 = -h / 2, y0 = 0.06, z0 = -0.98, nx = 12, ny = 49, nz = 62, V = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), idx = new Int32Array(nx * ny * nz * 2).fill(-1);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) V[at(i, j, k)] = field(x0 + i * h, y0 + j * h, z0 + k * h);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {        // one point per cell the skin runs through
    let m = 0, sx = 0, sy = 0, sz = 0, ct = 0; for (let q = 0; q < 8; q++) if (V[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))] < 0) m |= 1 << q;
    if (!m || m === 255) continue;
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit) && (m >> a & 1) !== (m >> (a | bit) & 1)) {
      const b = a | bit, va = V[at(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))], vb = V[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))], t = va / (va - vb);
      sx += (a & 1) + (bit === 1 ? t : 0); sy += (a >> 1 & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0); ct++;
    }
    let x = x0 + (i + sx / ct) * h, y = y0 + (j + sy / ct) * h, z = z0 + (k + sz / ct) * h; if (i === 0) x = 0;
    for (let r = 0; r < 2; r++) { const n = grad(x, y, z), d = field(x, y, z); if (i) x = Math.max(0.001, x - n[0] * d); y -= n[1] * d; z -= n[2] * d; }
    const n = grad(x, y, z), c = COATS.map((_, q) => skin(q, x, y, z, n)), id = at(i, j, k);
    idx[id * 2] = B.v([x, y, z], n, c[0], weights(x, y, z), c); idx[id * 2 + 1] = i ? B.v([-x, y, z], [-n[0], n[1], n[2]], c[0], weights(-x, y, z), c) : idx[id * 2];
  }
  const face = (a, b, c, d, flip) => { for (const s of [0, 1]) { const q = [a, b, c, d].map(v => idx[v * 2 + s]); if (q.some(v => v < 0)) continue; if (flip !== !!s) q.reverse(); B.quad(...q); } };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = V[at(i, j, k)] < 0, X = V[at(i + 1, j, k)] < 0, Y = V[at(i, j + 1, k)] < 0, Z = V[at(i, j, k + 1)] < 0;
    if (v !== X) face(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), !v);
    if (i && v !== Y) face(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), !v);
    if (i && v !== Z) face(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), !v);
  }
}

// ---------------------------------------------------------------- everything on it
// a tube along points [x, y, z, rx, ry?], flattened: rings of m; col(t, a) -> colour (or one per coat); w(t) -> bone weights
function tube(B, pts, m, col, w, { coat = false, cap = true } = {}) {
  const P = pts.map(p => new THREE.Vector3(...p)), rows = [], up = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++) {
    T.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(i - 1, 0)]).normalize(); if (Math.abs(T.x) > 0.9) up.set(0, 1, 0); else up.set(1, 0, 0);
    U.crossVectors(T, up).normalize(); S.crossVectors(U, T).normalize(); const [, , , rx, ry = rx] = pts[i], row = [], t = i / (pts.length - 1);
    for (let k = 0; k < m; k++) { const a = k / m * TAU, cx = Math.cos(a), sy = Math.sin(a); N.copy(S).multiplyScalar(cx / Math.max(rx, 1e-3)).addScaledVector(U, sy / Math.max(ry, 1e-3)).normalize(); const p = P[i].clone().addScaledVector(S, cx * rx).addScaledVector(U, sy * ry), c = col(t, a, p); row.push(B.v(p.toArray(), N.toArray(), coat ? c[0] : c, w(t, p), coat ? c : 0)); }
    rows.push(row);
  }
  for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < m; k++) B.quad(rows[i][k], rows[i][(k + 1) % m], rows[i + 1][(k + 1) % m], rows[i + 1][k]);
  if (cap) for (const [i, s] of [[0, 0], [rows.length - 1, 1]]) for (let k = 1; k < m - 1; k++) s ? B.tri(rows[i][0], rows[i][k], rows[i][k + 1]) : B.tri(rows[i][0], rows[i][k + 1], rows[i][k]);
}
const one = b => () => [[BI[b], 1]];
const byBody = (t, p) => weights(p.x, p.y, p.z);
// hair, one lock: from a root, falling along a curve; a coat's mane colour, lighter at the tip
const lock = (B, pts, w, k = 1) => tube(B, pts, 5, (t, a) => COATS.map(c => mul(mix(c[3], c[1], 0.12 + 0.2 * t), (0.8 + 0.35 * Math.max(0, Math.sin(a)) + 0.12 * t) * k)), w, { coat: true });
function hair(B) {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const crest = t => { const a = t < 0.5 ? [1.5, 0.44] : [1.79, 0.73], b = t < 0.5 ? [1.79, 0.73] : [1.985, 0.96], u = t < 0.5 ? t * 2 : t * 2 - 1; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; };
  for (let i = 0; i < 17; i++) for (const side of [1, -1]) {                      // most of the mane falls to its right, a little to the left
    const t = (i + r() * 0.5) / 17; if (side < 0 && i % 3) continue; const [y, z] = crest(t), L = (0.34 - 0.1 * t) * (side < 0 ? 0.5 : 1) * (0.85 + r() * 0.35), wd = 0.036 + r() * 0.014, th = lerp(0.155, 0.09, t);
    const w = byBody, back = 0.1 + r() * 0.05; const q = u => [side * (0.01 + (th + 0.045) * Math.sin(Math.min(1, u * 1.7) * 1.5)), y + 0.02 - L * u * u * 0.9 - 0.06 * u, z - back * u + 0.015 * Math.sin(u * 6 + i)];
    lock(B, [[...q(0), 0.02, wd * 0.8], [...q(0.25), 0.026, wd], [...q(0.5), 0.024, wd * 0.95], [...q(0.78), 0.018, wd * 0.7], [...q(1), 0.004, 0.006]], w, 0.9 + r() * 0.25);
  }
  for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.024; lock(B, [[x * 0.6, 1.985, 1.0, 0.018, 0.02], [x, 1.955, 1.1, 0.022, 0.02], [x * 1.4, 1.87, 1.165, 0.018, 0.016], [x * 1.5, 1.79 + r() * 0.03, 1.2, 0.004, 0.004]], one('head'), 0.95 + r() * 0.2); }
  const tw = (t, p) => { const y = p.y; return y > 1.06 ? [[BI.tail1, 1]] : y > 0.78 ? [[BI.tail1, (y - 0.78) / 0.28], [BI.tail2, 1 - (y - 0.78) / 0.28]] : [[BI.tail2, clamp((y - 0.5) / 0.28, 0, 1)], [BI.tail3, 1 - clamp((y - 0.5) / 0.28, 0, 1)]]; };
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, x = Math.cos(a) * 0.055, z = Math.sin(a) * 0.05, e = 0.36 + r() * 0.16; if (i === 8) { lock(B, [[0, 1.31, -0.78, 0.045], [0, 1.27, -0.9, 0.06], [0, 1.05, -1.0, 0.085, 0.08], [0, 0.75, -1.03, 0.07], [0, 0.45, -1.01, 0.01]], tw); continue; }
    lock(B, [[x * 0.4, 1.3 + z * 0.3, -0.83, 0.024], [x * 0.9, 1.22, -0.95 + z * 0.6, 0.036], [x * 1.5, 1.0, -1.03 + z, 0.044], [x * 1.7, 0.72, -1.05 + z * 1.2, 0.038], [x * 1.2, e, -1.02 + z, 0.004]], tw, 0.85 + r() * 0.3); }
  // feathers over the hooves, and the hooves
  for (const [n, sx] of [['L', -1], ['R', 1]]) for (const [b, z, zt] of [['fh', 0.485, 0.575], ['hh', -0.675, -0.585]]) {
    const w = one(b + n), x = sx * 0.169;
    tube(B, [[x, 0.105, zt - 0.03, 0.064, 0.066], [x, 0.06, zt - 0.008, 0.073, 0.078], [x, 0.002, zt + 0.012, 0.081, 0.09]], 12, (t, a) => mul(HOOF, 1.25 - 0.45 * t + 0.1 * Math.cos(a * 3)), w);
    tube(B, [[x, 0.27, z - 0.005, 0.05, 0.053], [x, 0.21, z + 0.005, 0.066, 0.07], [x, 0.14, z + 0.035, 0.078, 0.086], [x, 0.075, z + 0.06, 0.083, 0.098], [x, 0.045, z + 0.065, 0.07, 0.085]], 10, (t, a) => COATS.map(k => mul(mix(k[2], k[4], ss(0, 0.45, t)), 0.8 + 0.12 * Math.sin(a * 5))), w, { coat: true });
    for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + 0.2, cx = Math.cos(a), cz = Math.sin(a), back = Math.max(0, -cz); const c = COATS.map(k => mul(k[4], 0.8 + 0.2 * r())), low = 0.018 + r() * 0.035;
      tube(B, [[x + cx * 0.05, 0.21 + back * 0.06 + r() * 0.03, z + cz * 0.055, 0.012], [x + cx * 0.07, 0.15, z + 0.03 + cz * 0.078, 0.019, 0.022], [x + cx * 0.084, 0.085, z + 0.058 + cz * 0.097, 0.018, 0.02], [x + cx * 0.09, low, z + 0.066 + cz * 0.106, 0.003]], 5, (t) => c.map(k => mul(k, 0.78 + 0.26 * t)), w, { coat: true }); }
  }
  // ears and eyes
  for (const s of [-1, 1]) {
    tube(B, [[s * 0.055, 1.9, 0.985, 0.03, 0.026], [s * 0.066, 1.96, 0.985, 0.036, 0.024], [s * 0.076, 2.03, 0.995, 0.024, 0.014], [s * 0.08, 2.085, 1.01, 0.003, 0.003]], 7, (t, a) => COATS.map(c => Math.sin(a) > 0.5 && t > 0.1 && t < 0.95 ? mix(c[1], c[2], 0.35) : mul(c[0], 1.05 - 0.3 * t)), one('head'), { coat: true });
    const ex = s * 0.1, ey = 1.818, ez = 1.108, R = 0.024; for (const [dx, rr, c] of [[0, R, [0.012, 0.007, 0.005]], [0.017, 0.006, [1.2, 1.2, 1.2]]]) tube(B, [-1, -0.7, 0, 0.7, 1].map(q => [ex + s * dx + s * q * rr * 0.75, ey + (dx ? 0.009 : 0), ez + (dx ? 0.008 : 0), Math.sqrt(1 - q * q) * rr + 1e-4]), 9, () => c, one('head'));
    tube(B, [[s * 0.079, 1.546, 1.446, 0.012, 0.01], [s * 0.086, 1.549, 1.452, 0.002, 0.002]], 7, () => [0.02, 0.012, 0.01], one('head'));
  }
}
// a shell round the barrel: angle from the top (0) out to the flanks, off: how far off the skin
const barrel = (a, z, off) => { const cy = 1.1, sx = Math.sin(a), c = Math.cos(a), F = (x, y, zz) => field(x, y, zz, ['body']); let r = 0.2; for (let i = 0; i < 9; i++) r -= F(sx * r, cy + c * r, z); r += off; return [sx * r, cy + c * r, z]; };
function shell(B, na, nz, a0, a1, z0, z1, off, col, w = one('body')) {
  const P = [], q = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
  for (let k = 0; k <= nz; k++) { P.push([]); for (let i = 0; i <= na; i++) P[k].push(new THREE.Vector3(...barrel(lerp(a0, a1, i / na), lerp(z0, z1, k / nz), off(i / na, k / nz)))); }
  const N = (k, i) => { e.copy(P[k][Math.min(na, i + 1)]).sub(P[k][Math.max(0, i - 1)]); f.copy(P[Math.min(nz, k + 1)][i]).sub(P[Math.max(0, k - 1)][i]); return q.crossVectors(f, e).normalize().toArray(); };
  for (let k = 0; k < nz; k++) for (let i = 0; i < na; i++) { const c = col((i + 0.5) / na, (k + 0.5) / nz, i, k); if (!c) continue; const v = [[k, i], [k, i + 1], [k + 1, i + 1], [k + 1, i]].map(([a, b]) => B.v(P[a][b].toArray(), N(a, b), c, w())); B.quad(v[0], v[3], v[2], v[1]); }
}
const LEATHER = rgb('#6b3417'), DARK = rgb('#3a1c10'), RED = rgb('#b32a22'), CREAM = rgb('#f1e4c6'), GOLD = rgb('#d9a441');
const strap = (B, pts, w, c = DARK, r = 0.007, wd = 0.014) => tube(B, pts.map(p => [...p, p[3] ? p[3] : r, wd]), 6, (t, a) => mul(c, 0.85 + 0.35 * Math.max(0, Math.sin(a))), w);
function box(B, c, h, rot, col, w, soft = 0.25) {              // a rounded box, bulging: bags
  const e = new THREE.Euler(...rot), v = new THREE.Vector3(), n = new THREE.Vector3(), K = 5;
  for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const g = []; for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) { const q = [0, 0, 0]; q[ax] = s; q[(ax + 1) % 3] = (i / K * 2 - 1); q[(ax + 2) % 3] = (j / K * 2 - 1); const l = Math.hypot(...q.map(x => Math.abs(x) ** 2.6)) ** (1 / 2.6), o = q.map(x => lerp(x, x / l, soft)); n.set(o[0] / h[0], o[1] / h[1], o[2] / h[2]).normalize().applyEuler(e); v.set(o[0] * h[0], o[1] * h[1], o[2] * h[2]).applyEuler(e); g.push(B.v([c[0] + v.x, c[1] + v.y, c[2] + v.z], n.toArray(), col(o, ax), w())); }
    for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const a = i * (K + 1) + j; if (s > 0) B.quad(g[a], g[a + K + 1], g[a + K + 2], g[a + 1]); else B.quad(g[a], g[a + 1], g[a + K + 2], g[a + K + 1]); } }
}
function tack(B, L) {
  // the blanket: a gingham tablecloth with a hem, and the saddle on it
  shell(B, 24, 18, -1.62, 1.62, -0.42, 0.34, () => 0.014, (u, v, i, k) => { const hem = i === 0 || i === 23 || k === 0 || k === 17, a = (i >> 1) % 2, b = (k >> 1) % 2; return hem ? RED : a && b ? RED : a || b ? mix(RED, CREAM, 0.5) : CREAM; });
  const K = B; B = L;
  const seat = (u, v) => { const a = Math.abs(u - 0.5) * 2, top = 1 - ss(0.25, 0.6, a); return 0.03 + top * (0.02 + 0.085 * ss(0.78, 1, v) + 0.1 * ss(0.3, 0, v)) + 0.012 * Math.sin(Math.PI * v) * (1 - top); };
  shell(B, 22, 14, -1.3, 1.3, -0.27, 0.24, (u, v) => { const a = Math.abs(u - 0.5) * 2; return a > 0.97 || v < 0.001 || v > 0.999 ? 0.012 : seat(u, v); }, (u, v) => { const a = Math.abs(u - 0.5) * 2; if (a > 0.55 && (v < 0.16 + (a - 0.55) * 0.5 || v > 0.86)) return null; return a > 0.93 ? DARK : a < 0.34 && v > 0.2 && v < 0.82 ? mix(LEATHER, GOLD, 0.16) : mul(LEATHER, 0.9 + 0.25 * Math.sin(v * 3)); });
  shell(B, 30, 2, 1.2, TAU - 1.2, 0.06, 0.13, () => 0.016, () => DARK);                                   // the girth
  tube(B, [[0, 1.5, 0.215, 0.016], [0, 1.545, 0.235, 0.02], [0, 1.565, 0.24, 0.03, 0.024], [0, 1.58, 0.242, 0.012]], 8, () => mul(LEATHER, 1.25), one('body'));      // the horn
  for (const s of [-1, 1]) { const p = barrel(s * 1.28, 0.03, 0.045), q = [s * 0.375, 0.79, 0.05]; strap(B, [p, [s * 0.372, 0.92, 0.04], q], one('body'));
    strap(B, [q, [q[0], 0.72, -0.012], [q[0], 0.66, -0.012]], one('body'), GOLD, 0.01, 0.012); strap(B, [q, [q[0], 0.72, 0.112], [q[0], 0.66, 0.112]], one('body'), GOLD, 0.01, 0.012); strap(B, [[q[0], 0.662, -0.02], [q[0], 0.655, 0.05], [q[0], 0.662, 0.12]], one('body'), GOLD, 0.012, 0.03); }
  // saddlebags: two paper grocery bags in a leather yoke: a loaf in one, leeks and carrots in the other
  const PAPER = rgb('#c79a63');
  for (const s of [-1, 1]) {
    box(K, [s * 0.36, 1.05, -0.48], [0.085, 0.16, 0.15], [0, 0, s * 0.1], o => mul(PAPER, 0.78 + 0.22 * (o[1] + 1) / 2 + 0.05 * noise(o[0] * 3, o[1] * 5, o[2] * 5)), one('body'), 0.2);
    strap(B, [[s * 0.06, 1.44, -0.44], [s * 0.27, 1.35, -0.45], [s * 0.42, 1.2, -0.45], [s * 0.455, 1.05, -0.45], [s * 0.43, 0.89, -0.45]], one('body'), LEATHER, 0.008, 0.022);
    if (s > 0) tube(K, [[0.35, 1.16, -0.54, 0.02], [0.36, 1.22, -0.53, 0.042], [0.39, 1.36, -0.5, 0.044], [0.42, 1.44, -0.49, 0.018]], 8, (t, a) => mix(rgb('#b8702c'), rgb('#e9b866'), 0.5 + 0.5 * Math.sin(t * 26)), one('body'));
    else for (let i = 0; i < 4; i++) { const z = -0.57 + i * 0.055, g = i % 2; tube(K, g ? [[-0.36, 1.16, z, 0.022], [-0.37, 1.27, z, 0.026], [-0.38, 1.32, z, 0.02]] : [[-0.35, 1.14, z, 0.02], [-0.37, 1.3, z, 0.02], [-0.41, 1.4, z - 0.03, 0.03, 0.016], [-0.45, 1.47, z - 0.05, 0.006]], 6, t => g ? rgb('#e2701f') : mix(rgb('#eef0d2'), rgb('#4d8a34'), ss(0.25, 0.7, t)), one('body')); }
  }
  // the bridle, its brow band red, a price tag under the cheek; the reins to the horn
  const H = one('head'), ring = (y0, z0, r, n = 12) => { const o = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, dy = Math.cos(a), dx = Math.sin(a); let q = 0.09; const uy = dy * 0.77, uz = dy * 0.64; for (let k = 0; k < 7; k++) q -= field(dx * q, y0 + uy * q, z0 + uz * q); q += r; o.push([dx * q, y0 + uy * q, z0 + uz * q]); } return o; };
  strap(B, ring(1.62, 1.28, 0.006), H, DARK, 0.007, 0.016); strap(B, ring(1.845, 1.03, 0.006), H, RED, 0.008, 0.017);
  for (const s of [-1, 1]) { const a = ring(1.62, 1.28, 0.008)[s > 0 ? 3 : 9], b = ring(1.845, 1.03, 0.008)[s > 0 ? 3 : 9]; strap(B, [b, [s * 0.128, 1.735, 1.12], a], H); tube(B, [[a[0], a[1] - 0.02, a[2], 0.016], [a[0] + s * 0.012, a[1] - 0.02, a[2], 0.016]], 8, () => GOLD, H);
    strap(B, [[a[0], a[1] - 0.02, a[2]], [s * 0.17, 1.56, 1.08], [s * 0.2, 1.52, 0.84], [s * 0.16, 1.55, 0.55], [s * 0.05, 1.555, 0.3], [0, 1.555, 0.27]], (t, p) => p.z > 1.15 ? [[BI.head, 1]] : p.z > 0.95 ? [[BI.head, 0.5], [BI.neck2, 0.5]] : p.z > 0.7 ? [[BI.neck2, 0.6], [BI.neck1, 0.4]] : p.z > 0.45 ? [[BI.neck1, 0.6], [BI.body, 0.4]] : [[BI.body, 1]], DARK, 0.006, 0.011); }
  box(B, [0.14, 1.66, 1.12], [0.006, 0.055, 0.034], [0.25, 0, 0.12], (o) => o[1] > 0.7 ? RED : CREAM, H, 0.1);
}

// ---------------------------------------------------------------- shared parts
let S = null;
function parts() {
  if (S) return S;
  const mk = f => { const B = new Build(); f(B); return B; }, coated = B => COATS.map((_, q) => { const g = B.geo(); if (q) { const a = g.attributes.color.array; B.coat.forEach((c, i) => { if (c) { a[i * 3] = c[q][0]; a[i * 3 + 1] = c[q][1]; a[i * 3 + 2] = c[q][2]; } }); } return g; });
  const share = l => { for (const g of l.slice(1)) for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, l[0].attributes[k]); for (const g of l) { g.setIndex(l[0].index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.05, 0.15), 1.75); } return l; };
  const mat = (name, rough, o) => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...o }); m.name = name; m.userData.shared = true; return dress(m); };
  const bind = BP.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
  return S = { skin: share(coated(mk(flesh))), hair: share(coated(mk(hair))), ...(() => { const a = new Build(), b = new Build(); tack(a, b); return { cloth: share([a.geo()]), tack: share([b.geo()]) }; })(), bind, fur: mat('srfw_skin', 0.55), weave: mat('srfw_cloth', 0.85, { side: THREE.DoubleSide }), lock: mat('horse_hair', 0.55), leather: mat('srfw_leather', 0.6, { side: THREE.DoubleSide }) };
}
export const horseStats = () => { const s = parts(), n = g => g.index.count / 3; return { skin: n(s.skin[0]), hair: n(s.hair[0]), tack: n(s.tack[0]) + n(s.cloth[0]) }; };

const FEET = { walk: [0.25, 0.75, 0, 0.5], canter: [0.42, 0.72, 0, 0.36] };       // when each foot lands: fore L, fore R, hind L, hind R
export function makeHorse(coat = 0, { tacked = true } = {}) {
  const s = parts(), g = new THREE.Group(); g.name = 'horse';
  const bones = BONES.map(([n, p], i) => { const b = new THREE.Bone(); b.name = n; const q = p ? BP[BI[p]] : [0, 0, 0]; b.position.set(BP[i][0] - q[0], BP[i][1] - q[1], BP[i][2] - q[2]); return b; });
  BONES.forEach(([, p], i) => (p ? bones[BI[p]] : g).add(bones[i]));
  const sk = new THREE.Skeleton(bones, s.bind), c = ((coat % COATS.length) + COATS.length) % COATS.length;
  for (const [geo, m] of [[s.skin[c], s.fur], [s.hair[c], s.lock], ...(tacked ? [[s.cloth[0], s.weave], [s.tack[0], s.leather]] : [])]) { const k = new THREE.SkinnedMesh(geo, m); k.bind(sk, new THREE.Matrix4()); k.castShadow = k.receiveShadow = true; k.boundingSphere = geo.boundingSphere; g.add(k); }
  const st = { ph: 0, v: 0, t: coat * 3.7, can: 0 }, seat = { y: SEAT, rest: SEAT, pitch: 0, go: 0 }, body = bones[0], W = new Float32Array(BONES.length);
  // turn a bone so that its segment points along world angle a (0: as at rest)
  const turn = (n, a) => { const i = BI[n], p = BONES[i][1]; W[i] = a; bones[i].rotation.x = a - (p ? W[BI[p]] : 0); };
  const ang = (y, z) => Math.atan2(-z, -y);              // of a segment going (y, z): 0 straight down, positive backward... the same sign as rotation.x
  const RF = [ang(-0.57, 0.08), ang(-0.4, -0.02)], RH = [ang(-0.28, 0.1), ang(-0.32, -0.32)], LF = [Math.hypot(0.57, 0.08), Math.hypot(0.4, 0.02)], LH = [Math.hypot(0.28, 0.1), Math.hypot(0.32, 0.32)], LK = Math.hypot(0.34, 0.04), RK = ang(-0.34, 0.04);
  const two = (dy, dz, a, b, fwd, out) => { const d = clamp(Math.hypot(dy, dz), Math.abs(a - b) + 0.02, a + b - 1e-4), base = ang(dy, dz), k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), q = Math.acos(clamp((b * b + d * d - a * a) / (2 * b * d), -1, 1)); out[0] = base - k * fwd; out[1] = base + q * fwd; };
  const o2 = [0, 0];
  g.userData.seat = seat;
  g.userData.pose = (dt, metres = 0, v = 0) => {
    st.t += dt; st.v += (v - st.v) * Math.min(1, dt * 6); const go = ss(0.15, 1, st.v); st.can += ((st.v > 4.2 ? 1 : 0) - st.can) * Math.min(1, dt * 4);
    const can = st.can, stride = lerp(lerp(1.15, 1.75, ss(0.6, 2.4, st.v)), lerp(2.6, 3.9, ss(4, 11, st.v)), can), duty = lerp(0.62, 0.3, can);
    st.ph = (st.ph + metres / stride) % 1; const ph = st.ph * TAU, br = Math.sin(st.t * 1.5);
    const bob = go * lerp(0.012 * Math.sin(ph * 2 + 0.6), 0.065 * Math.sin(ph - 0.9), can) - can * 0.03 + (1 - go) * 0.004 * br, pitch = go * lerp(0.012 * Math.sin(ph * 2), 0.085 * Math.sin(ph + 0.5), can);
    body.position.y = BP[0][1] + bob; W[0] = pitch; body.rotation.x = pitch; body.rotation.z = go * (1 - can) * 0.018 * Math.sin(ph);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let i = 0; i < 4; i++) {
      const hind = i > 1, n = i % 2 ? 'R' : 'L', f = (((st.ph - lerp(FEET.walk[i], FEET.canter[i], can)) % 1) + 1) % 1, sweep = Math.min(stride * duty, 1.04), idle = !hind || i === 2 ? 0 : ss(0.2, 0.5, Math.sin(st.t * 0.23)) * (1 - go);
      let z, lift, sw = 0; if (f < duty) { z = sweep * (0.5 - f / duty); lift = 0; } else { sw = (f - duty) / (1 - duty); const e = sw * sw * (3 - 2 * sw); z = sweep * (e - 0.5); lift = Math.sin(Math.PI * Math.min(1, sw * 1.08)) * lerp(0.13, 0.26, can); if (sw > 0.926) lift = 0; }
      const flex = Math.sin(Math.PI * sw) * go; z = z * go + (hind ? 0.02 : 0) * go; lift = lift * go + idle * 0.05;
      const jy = hind ? 1.14 - 1.12 : 1.17 - 1.12, jz = hind ? -0.5 : 0.42, wy = BP[0][1] + bob + jy * cp - jz * sp, wz = jz * cp + jy * sp;     // where the hip or shoulder is now
      if (hind) {
        const ka = RK + flex * lerp(0.75, 1.15, can) - z * 0.35 * (1 - flex) + idle * 0.25, fy = 0.2 + lift, fz = -0.68 + z;
        two(fy + Math.cos(ka) * LK - wy, fz + Math.sin(ka) * LK - wz, LH[0], LH[1], 1, o2);
        turn('hu' + n, o2[0] - RH[0]); turn('hs' + n, o2[1] - RH[1]); turn('hk' + n, ka - RK); turn('hh' + n, flex * 0.9 + Math.max(0, -z) * 0.5 * (1 - flex) + idle * 0.5);
      } else {
        two(0.2 + lift - wy, 0.48 + z - wz, LF[0], LF[1], 1, o2);
        turn('fu' + n, o2[0] - RF[0]); turn('fl' + n, o2[1] - RF[1]); turn('fh' + n, flex * 1.1 + Math.max(0, -z) * 0.6 * (1 - flex));
      }
    }
    const nod = go * lerp(0.05 * Math.sin(ph * 2 + 2.2), 0.1 * Math.sin(ph + 2.4), can), graze = (1 - go) * (0.05 * Math.sin(st.t * 0.41) + 0.02 * br);
    turn('neck1', pitch * 0.4 + nod + graze + go * lerp(0.08, 0.24, can)); turn('neck2', W[BI.neck1] * 0.9 + graze + go * can * 0.08); turn('head', W[BI.neck2] * 0.5 - go * can * 0.12 - nod * 0.4);
    bones[BI.neck1].rotation.y = (1 - go) * 0.13 * Math.sin(st.t * 0.31); bones[BI.head].rotation.y = (1 - go) * 0.2 * Math.sin(st.t * 0.31 + 0.6);
    const sway = 0.09 * Math.sin(st.t * 1.3) + go * 0.1 * Math.sin(ph), fly = go * lerp(0.12, 0.62, can);
    bones[BI.tail1].rotation.set(fly - pitch, 0, sway * 0.6); bones[BI.tail2].rotation.set(fly * 0.5 + go * 0.08 * Math.sin(ph - 1), 0, sway); bones[BI.tail3].rotation.set(-fly * 0.3 + go * 0.12 * Math.sin(ph - 2), 0, sway);
    seat.y = SEAT + bob; seat.pitch = pitch; seat.go = go * can;
  };
  g.userData.free = () => sk.dispose();
  g.userData.pose(0);
  return g;
}
export const SEAT = 1.455;            // the top of the saddle, where a rider's seat goes

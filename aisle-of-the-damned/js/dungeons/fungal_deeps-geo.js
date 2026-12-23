// The Fungal Deeps' own shapes: everything that grows down there, made in code. Browser only (fungal_deeps-view.js).
// Caps breathe: aC = the middle of the cap a point belongs to, and that cap's radius (0: it does not breathe).
// A Shape gathers rings and ribbons into one geometry with three extras a vertex: colour, and aG = (how much it glows,
// 0 the room's own hue .. 1 its accent, how much of that hue is in the flesh). One material then draws all of it.
import * as THREE from 'three';

const TAU = Math.PI * 2, C = new THREE.Color();
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = c => { if (Array.isArray(c)) return c; C.set(c); return [C.r, C.g, C.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

let K = 1;      // how fine a round thing is made: 1, less on the low setting (detail() sets it)
export const detail = k => { K = k; };
export class Shape {
  constructor() { this.p = []; this.c = []; this.g = []; this.i = []; this.k = []; this.cap3 = [0, 0, 0, 0]; this.m = new THREE.Matrix4(); this.v = new THREE.Vector3(); }
  get n() { return this.p.length / 3; }
  /** Where the next parts go: a Matrix4, or null for the origin. */
  at(m) { this.m.copy(m || new THREE.Matrix4()); return this; }
  vert(x, y, z, c, g) { const m = this.m.elements, k = this.cap3; this.p.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); this.c.push(c[0], c[1], c[2]); this.g.push(g[0], g[1], g[2]); this.k.push(k[0], k[1], k[2], k[3]); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Rings: ring(t) -> { x, z, y, r } for t 0..1 in `rows` steps; col(t, a), glow(t, a) -> colour, [glow, accent, hue]; lobe(t, a) -> times r. */
  tube(rows, seg, ring, col, glow, { lobe = null, arc = TAU, start = 0, flip = false, sag = null } = {}) {
    if (K < 1) { if (seg > 7) seg = Math.max(7, Math.round(seg * K)); if (rows > 3) rows = Math.max(3, Math.round(rows * K)); }
    const b = this.n, closed = arc >= TAU - 1e-6, w = seg + 1;
    for (let q = 0; q <= rows; q++) { const t = q / rows, o = ring(t); for (let s = 0; s <= seg; s++) { const a = start + (s % (closed ? seg : 1e9)) / seg * arc, k = o.r * (lobe ? lobe(t, a) : 1); this.vert((o.x || 0) + Math.sin(a) * k, o.y + (sag ? sag(t, a) : 0), (o.z || 0) + Math.cos(a) * k, col(t, a), glow(t, a)); } }
    for (let q = 0; q < rows; q++) for (let s = 0; s < seg; s++) { const k = b + q * w + s; if (flip) this.quad(k, k + w, k + w + 1, k + 1); else this.quad(k, k + 1, k + w + 1, k + w); }
    return this;
  }
  /** A stalk that leans: feet at 0, top at (dx, h, dz), r0 at the foot, r1 at the top. Returns where it ends. */
  stem({ h, r0, r1, dx = 0, dz = 0, seg = 9, rows = 7, low = '#2a2440', high = '#8f86b8', hue = 0.45, glow = 0.05, foot = 1.5, x = 0, z = 0, y = -0.08, ribs = 0.05, n = 5 }) {
    const a = rgb(low), b = rgb(high), at = t => ({ x: x + dx * t * t * (1.6 - 0.6 * t), z: z + dz * t * t * (1.6 - 0.6 * t), y: y + (h - y) * t, r: lerp(r0, r1, Math.pow(t, 0.7)) * (1 + (foot - 1) * Math.pow(1 - t, 6)) });
    this.tube(rows, seg, at, t => mix3(a, b, Math.pow(t, 0.8)), t => [glow * smooth(0.25, 1, t) + 0.55 * smooth(0.74, 1, t), 0, hue + (1 - hue) * smooth(0.74, 1, t)], { lobe: (t, q) => 1 + ribs * Math.sin(q * n + t * 3) + ribs * 0.7 * Math.sin(q * 3 - t * 5) });
    return at(1);
  }
  /** A cap with its apex at (0, H, 0), rim at y = 0 - droop, gills beneath. bump: how pointed. */
  cap({ R, H, droop = 0.1, rs = 0.1, seg = 22, rows = 7, power = 2.2, blades = 26, top = '#3a2c6a', rim = '#7a6cc0', hue = 0.7, gill = 1, spots = 0, spotR = 0.12, r, wave = 0.04, waves = 5, deep = 0.16, skinGlow = 0.05, rimGlow = 0.5, accent = 0, inner = 3 }) {
    { const o = new THREE.Vector3(0, 0, 0).applyMatrix4(this.m); this.cap3 = [o.x, o.y, o.z, R]; }
    const a = rgb(top), b = rgb(rim), ph = r() * TAU, edge = q => 1 + wave * Math.sin(q * waves + ph) + wave * 0.6 * Math.sin(q * (waves + 3) - ph), yAt = u => H * (1 - Math.pow(u, power)) - droop * Math.pow(u, 6);
    this.tube(rows, seg, t => { const u = Math.sin(t * Math.PI / 2); return { y: yAt(u), r: R * u + 1e-4 }; }, (t, q) => { const s = 0.86 + 0.14 * Math.sin(q * 17 + ph) * Math.sin(q * 7 - ph), m = mix3(a, b, Math.pow(t, 2.2)); return m.map(v => v * lerp(1, s, t)); }, t => [skinGlow + rimGlow * Math.pow(t, 9), Math.max(accent, 0.55 * (1 - smooth(0.05, 0.75, t))), hue], { lobe: (t, q) => lerp(1, edge(q), t), flip: true });
    // the rim curls under, then the flesh runs in to the stalk
    const lip = R * 0.05 + 0.015, inY = u => -droop - lip + deep * R * Math.pow(1 - u, 0.8);
    this.tube(inner, seg, t => ({ y: t < 0.34 ? -droop : inY(lerp(1, rs / R, (t - 0.34) / 0.66)), r: t < 0.34 ? R : lerp(R * 0.955, rs, (t - 0.34) / 0.66) }), t => mix3(b, [0.5, 0.5, 0.6], t), t => [gill * lerp(0.35, 0.62, t), accent, 1], { lobe: (t, q) => lerp(edge(q), 1, t), flip: true });
    const N = 5, pale = [0.6, 0.6, 0.7];
    if (K < 1) blades = Math.round(blades * K);
    for (let k = 0; k < blades; k++) {
      const q = (k + 0.5) / blades * TAU, s = Math.sin(q), c = Math.cos(q), b0 = this.n, from = k % 2 ? 0.45 : rs / R;
      for (let m = 0; m <= N; m++) { const u = lerp(from, 0.89, m / N), d = Math.min(deep * R * 0.62 * Math.sin(Math.PI * Math.pow(m / N, 0.7)), deep * R * Math.pow(1 - u, 0.8) * 0.92) + 0.004, rr = R * u * lerp(1, edge(q), u), y = inY(u); this.vert(s * rr, y + 0.01, c * rr, pale, [gill * 0.35, accent, 1]); this.vert(s * rr, y - d, c * rr, pale, [gill * lerp(1.25, 0.85, m / N), accent, 1]); }
      for (let m = 0; m < N; m++) this.quad(b0 + m * 2, b0 + m * 2 + 1, b0 + m * 2 + 3, b0 + m * 2 + 2);
    }
    if (R > 1 && rs > 0.15 && inner > 2) this.tube(4, seg, t => ({ y: inY(rs / R) - 0.42 + t * 0.46, r: rs * (1.02 + 1.5 * t * t) }), t => mix3(rgb('#8f86b8'), pale, t), t => [gill * (0.5 + 0.3 * t), accent, 1]);
    // warts: flat drops of the other colour
    for (let k = 0; k < spots; k++) { const u = Math.sqrt(0.06 + r() * 0.72), q = k * 2.4 + r() * 0.8, rr = R * u, sz = spotR * (0.5 + r() * 0.9) * (1.15 - u * 0.5); const m0 = this.m.clone(), sl = Math.atan2(yAt(u - 0.04) - yAt(u + 0.04), 0.08 * R); this.m.multiply(new THREE.Matrix4().makeTranslation(Math.sin(q) * rr, yAt(u), Math.cos(q) * rr)).multiply(new THREE.Matrix4().makeRotationY(q)).multiply(new THREE.Matrix4().makeRotationX(sl)); this.drop(0, -sz * 0.06, 0, sz, 0.42, pale, [0.5, 1, 1], R > 1 ? 14 : 9, R > 1 ? 4 : 2); this.m.copy(m0); }
    this.cap3 = [0, 0, 0, 0]; return this;
  }
  /** Half a ball, flattened: warts, pebbles, buttons. */
  drop(x, y, z, R, flat, col, glow, seg = 7, rows = 3) { const c = rgb(col); return this.tube(rows, seg, t => { const a = t * Math.PI / 2; return { x, z, y: y + Math.cos(a) * R * flat, r: Math.sin(a) * R + 1e-4 }; }, () => c, () => glow, { flip: true }); }
  /** A torn veil round a stalk. */
  skirt(o, r, w, h, col, glow, k = 7) { const c = rgb(col); return this.tube(4, 84, t => ({ x: o.x, z: o.z, y: o.y - t * h, r: r + w * Math.pow(t, 1.6) }), () => c, t => [glow * t * t, 0, 0.7], { lobe: (t, q) => 1 + 0.12 * t * Math.sin(q * k), sag: (t, q) => t * h * 0.26 * Math.sin(q * k + 1) }); }
  box(sx, sy, sz, col, glow = [0, 0, 0], shade = 0.12) {
    const c = rgb(col), q = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    q.forEach(([x, y, z], k) => { const u = x ? [0, 0, -x] : [y ? 1 : z, 0, 0], v = y ? [0, 0, -y] : [0, 1, 0], b = this.n, m = 1 - shade * [1, 1.6, 0, 3, 0.4, 2][k]; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.vert((x + u[0] * i + v[0] * j) * sx / 2, (y + v[1] * j) * sy / 2, (z + u[2] * i + v[2] * j) * sz / 2, c.map(w => w * m), glow); this.quad(b, b + 1, b + 2, b + 3); });
    return this;
  }
  /** A ribbon through points [x, y, z] w wide, crossed so it reads from every side. */
  strand(pts, w, col, glow) {
    const c = rgb(col); for (const [ux, uz] of [[1, 0], [0, 1]]) { const b = this.n; pts.forEach((p, i) => { const t = i / (pts.length - 1), k = (typeof w === 'function' ? w(t) : w) / 2, g = typeof glow === 'function' ? glow(t) : glow; this.vert(p[0] - ux * k, p[1], p[2] - uz * k, c, g); this.vert(p[0] + ux * k, p[1], p[2] + uz * k, c, g); }); for (let i = 0; i < pts.length - 1; i++) this.quad(b + i * 2, b + i * 2 + 1, b + i * 2 + 3, b + i * 2 + 2); }
    return this;
  }
  /** A round branch through points, thinning. */
  limb(pts, r0, r1, col, glow, seg = 6, low = null, flat = 1, rib = 0) {      // rib: furrows along it, a point in, a point out (an even seg)
    const c = rgb(col), l = low ? rgb(low) : c, b = this.n, n = pts.length, d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), was = new THREE.Vector3();
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], z = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), R = typeof r0 === 'function' ? r0(t) : lerp(r0, r1, t); d.set(z[0] - a[0], z[1] - a[1], z[2] - a[2]).normalize(); if (!i) u.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); else u.copy(was).addScaledVector(d, -was.dot(d)).normalize(); was.copy(u); w.crossVectors(d, u);      // (the ring is carried along the way: chosen anew at each point it would turn over where a branch goes from flat to steep)
      for (let s = 0; s <= seg; s++) { const k = rib ? 1 + (s % 2 ? rib : -rib) * (0.6 + 0.4 * Math.sin(i * 0.7 + s * 2)) : 1, q = (s % seg) / seg * TAU, x = Math.cos(q) * R * k, y = Math.sin(q) * R * flat * k; this.vert(p[0] + u.x * x + w.x * y, p[1] + u.y * x + w.y * y, p[2] + u.z * x + w.z * y, rib ? mix3(l, c, t).map(v => v * (s % 2 ? 1.25 : 0.45)) : mix3(l, c, t), typeof glow === 'function' ? glow(t, s) : glow); }
    });
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const k = b + i * (seg + 1) + s; this.quad(k, k + 1, k + seg + 2, k + seg + 1); }
    return this;
  }
  /** A sheet: at(u, v) -> [x, y, z], both 0..1. */
  sheet(nu, nv, at, col, glow) { const b = this.n; for (let q = 0; q <= nv; q++) for (let s = 0; s <= nu; s++) { const u = s / nu, v = q / nv; this.vert(...at(u, v), col(u, v), glow(u, v)); } for (let q = 0; q < nv; q++) for (let s = 0; s < nu; s++) { const k = b + q * (nu + 1) + s; this.quad(k, k + nu + 1, k + nu + 2, k + 1); } return this; }
  geometry(keep, weld = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 3)); while (this.k.length < this.n * 4) this.k.push(0); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.k, 4)); g.setIndex(this.i); normals(g);
    // the seam of a ring has two rows of points: give both the same normal
    if (weld) { const P = this.p, N = g.attributes.normal.array, map = new Map(), R = v => Math.round(v * 400) + 65536; for (let i = 0, n = P.length; i < n; i += 3) { const k = (R(P[i]) * 262144 + R(P[i + 1])) * 32768 + (R(P[i + 2]) & 32767), o = map.get(k); if (o === undefined) { map.set(k, i); continue; } if (N[o] * N[i] + N[o + 1] * N[i + 1] + N[o + 2] * N[i + 2] < 0.25) continue; const x = N[o] + N[i], y = N[o + 1] + N[i + 1], z = N[o + 2] + N[i + 2], q = Math.hypot(x, y, z) || 1; N[o] = N[i] = x / q; N[o + 1] = N[i + 1] = y / q; N[o + 2] = N[i + 2] = z / q; } }
    g.computeBoundingSphere(); return keep ? keep(g) : g;
  }
}
/** computeVertexNormals, several times as fast: no vectors, no accessors. */
export function normals(g) {
  const P = g.attributes.position.array, I = g.index.array, N = new Float32Array(P.length);
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, x1 = P[c] - P[b], y1 = P[c + 1] - P[b + 1], z1 = P[c + 2] - P[b + 2], x2 = P[a] - P[b], y2 = P[a + 1] - P[b + 1], z2 = P[a + 2] - P[b + 2], x = y1 * z2 - z1 * y2, y = z1 * x2 - x1 * z2, z = x1 * y2 - y1 * x2; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z; }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  if (g.attributes.normal) { g.attributes.normal.array.set(N); g.attributes.normal.needsUpdate = true; } else g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
/** A way through points [x, y, z] or [x, z] drawn smooth (Catmull-Rom), a point every `step` metres. */
export function spline(pts, step) {
  const n = pts.length, D = pts[0].length, out = []; for (let i = 0; i < n - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)], l = Math.hypot(...b.map((v, k) => c[k] - v)), m = Math.max(1, Math.round(l / step)); for (let q = 0; q < m; q++) { const t = q / m, o = []; for (let k = 0; k < D; k++) o.push(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); out.push(o); } } out.push(pts[n - 1]); return out;
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M.clone().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(s, s, s));

// ------------------------------------------------------------------ what grows. Local +z is away from the wall.
/** The great bell: three times the hero, leaning out over the way. */
export function giant(r) {
  const S = new Shape(), o = S.stem({ h: 3.75, r0: 0.4, r1: 0.23, dx: 0.35, dz: 0.75, seg: 16, rows: 11, foot: 1.75 });
  S.skirt({ x: o.x * 0.62, z: o.z * 0.62, y: 2.95 }, 0.3, 0.42, 0.45, '#8f86b8', 0.7);
  S.at(place(o.x, o.y - 0.12, o.z, 0.16, 0, -0.07)).cap({ R: 1.95, H: 1.05, droop: 0.42, rs: 0.22, seg: 48, rows: 9, power: 2.0, blades: 40, spots: 13, spotR: 0.21, r, deep: 0.3, wave: 0.035 });
  // two young ones at its foot
  S.at(null); for (const [x, z, h, R] of [[-0.62, 0.42, 1.15, 0.42], [0.58, 0.5, 0.7, 0.3]]) { const p = S.stem({ h, r0: 0.1, r1: 0.055, dx: x * 0.35, dz: 0.1, x, z, seg: 7, rows: 5 }); S.at(place(p.x, p.y - 0.03, p.z, 0.1, 0, -x * 0.2)).cap({ R, H: R * 0.75, droop: R * 0.2, rs: 0.05, seg: 14, rows: 5, blades: 14, spots: 3, spotR: 0.08, r }).at(null); }
  return S;
}
/** The umbrella: wide and flat, a lamp over the middle of a room. */
export function umbrella(r) {
  const S = new Shape(), o = S.stem({ h: 4.1, r0: 0.33, r1: 0.17, dx: 0.4, dz: -0.25, seg: 11, rows: 10, foot: 1.9, high: '#a59cc8' });
  S.at(place(o.x, o.y - 0.1, o.z, -0.05, 0, -0.08)).cap({ R: 2.25, H: 0.62, droop: 0.12, rs: 0.16, seg: 50, rows: 9, power: 1.5, blades: 52, spots: 8, spotR: 0.15, r, deep: 0.17, wave: 0.055, waves: 6, top: '#57408c' });
  S.at(null); const p = S.stem({ h: 0.85, r0: 0.09, r1: 0.05, dx: 0.12, dz: 0.15, x: 0.4, z: 0.25, seg: 7, rows: 5 }); S.at(place(p.x, p.y - 0.02, p.z)).cap({ R: 0.36, H: 0.2, droop: 0.04, rs: 0.05, seg: 14, rows: 4, blades: 14, r });
  return S.at(null);
}
/** The caps that come up out of a pit: seen from above only, so no gills. */
export function pitcap(r) {
  const S = new Shape(), o = S.stem({ h: 4.1, r0: 0.4, r1: 0.2, dx: 0.4, dz: -0.25, seg: 10, rows: 5, foot: 1.9 });
  return S.at(place(o.x, o.y - 0.1, o.z, -0.05, 0, -0.08)).cap({ R: 2.25, H: 0.62, droop: 0.14, rs: 0.16, seg: 36, rows: 9, power: 1.6, blades: 0, inner: 2, spots: 9, spotR: 0.16, r, deep: 0.13, wave: 0.055, waves: 6, top: '#57408c', rimGlow: 1.1 }).at(null);
}
/** Three or four together, knee to chest high. */
export function trio(r) {
  const S = new Shape(); for (const [x, z, h, R, k] of [[0.02, -0.05, 1.75, 0.62, 1.15], [-0.38, 0.2, 1.05, 0.46, 0.8], [0.4, 0.16, 0.72, 0.4, 0.62], [0.05, 0.42, 0.36, 0.22, 0.9]]) {
    const p = S.stem({ h, r0: 0.13 * h ** 0.5, r1: 0.06 * h ** 0.5, dx: x * 0.55, dz: 0.18 * h, x, z, seg: 9, rows: 5, foot: 1.6 });
    S.at(place(p.x, p.y - 0.03, p.z, 0.14, 0, -x * 0.3)).cap({ R, H: R * k, droop: R * 0.22, rs: 0.06, seg: h > 0.6 ? 22 : 15, rows: 6, blades: h > 0.6 ? 20 : 12, spots: h > 0.6 ? 6 : 0, spotR: 0.085, r, deep: 0.2 }).at(null);
  }
  return S;
}
// One shelf: a closed skin over the top, round a fat wet rim that wanders in and out, and back in underneath. Only the underside is alight, strongest at the rim.
const PROF = [[0.1, 0], [0.34, 0], [0.56, 0], [0.74, 0], [0.87, 0], [0.955, 0], [0.99, 0.22], [1, 0.5], [0.98, 0.8], [0.93, 1], [0.8, 1], [0.5, 1], [0.1, 1]], PROF2 = [[0.1, 0], [0.55, 0], [0.88, 0], [1, 0.4], [0.95, 1], [0.6, 1], [0.1, 1]];
function shelf(S, r, x, y, z, R, seg, fine = true) {
  if (K < 1) { seg = Math.max(8, Math.round(seg * K)); fine = false; }
  const T = 0.11 + R * 0.15, e = 0.026 + R * 0.026, tilt = -0.05 - r() * 0.13, roll = (r() - 0.5) * 0.3, ph = r() * 9, arc = Math.PI * 1.18, b = S.n, w = seg + 1, P = fine ? PROF : PROF2, lob = 3 + (r() * 3 | 0);
  P.forEach(([u, v]) => { for (let s = 0; s <= seg; s++) {
    const a = -arc / 2 + s / seg * arc, notch = Math.pow(Math.abs(Math.sin(a * lob * 0.5 + ph)), 0.55), wave = 1 + (0.13 * (notch - 0.75) + 0.035 * Math.sin(a * 11 - ph) + 0.05 * Math.sin(a * 2.3 + ph * 2)) * u * u, X = Math.sin(a) * R * u * wave, Z = Math.cos(a) * R * u * wave * 0.86, under = v > 0.7, dome = T * (1 - Math.pow(u, 2.3)), sag = (0.05 * Math.sin(a * lob + ph * 2 + 1) - 0.03 * notch) * u * u * Math.min(1.4, R * 1.5);
    const Y = (under ? -e * 2 - T * 0.75 * Math.pow(1 - u, 0.8) : v ? -e * v * 2 : dome) + sag + Z * tilt + X * roll * 0.5, ring = 0.5 + 0.5 * Math.sin(u * 24 + notch * 1.6 + Math.sin(a * 3 + ph) * 0.8), top = mix3(mix3([0.055, 0.035, 0.11], [0.30, 0.20, 0.42], u * u), [0.66, 0.56, 0.72], smooth(0.84, 1, u) * 0.8);
    S.vert(x + X, y + Y, z + Z, under ? [0.5, 0.5, 0.6] : top.map(c => c * (0.55 + 0.6 * ring)), under ? [lerp(0.16, 1.0, u * u), 0, 1] : [v ? 0.22 + 0.5 * v : 0.012, 0.35 * (1 - u), 0.7]);
  } });
  for (let q = 0; q + 1 < P.length; q++) for (let s = 0; s < seg; s++) { const a = b + q * w + s; S.quad(a, a + w, a + w + 1, a + 1); }
}
/** Shelf fungus: steps up the wall, the big ones low. */
export function shelves(r) {
  const S = new Shape(), size = [1.3, 1.02, 1.16, 0.84, 0.95, 0.62, 0.7, 0.42]; let y = 0.22;
  size.forEach((R0, k) => { const R = R0 * (0.92 + r() * 0.16); shelf(S, r, -0.55 + (k / 7) * 1.0 + (k % 2 ? 0.34 : -0.16), y, -0.66, R, R > 0.8 ? 25 : 17); y += 0.3 + R * 0.16; });
  return S;
}
/** The great stair: shelves as wide as a man is tall that climb four metres along the wall, with small ones filling in between. */
export function stair(r) {
  const S = new Shape(); for (let k = 0; k < 12; k++) { const t = k / 11; shelf(S, r, lerp(-1.9, 1.85, t) + (k % 2 ? 0.16 : -0.1), 0.2 + 3.35 * Math.pow(t, 0.92), -0.82, lerp(1.32, 0.78, t) * (0.9 + r() * 0.22), 28); }
  for (let k = 0; k < 13; k++) { const x = lerp(-2.0, 2.2, r()), y = clamp((x + 1.9) / 3.75) * 3.3; shelf(S, r, x, clamp(y + (r() < 0.6 ? 0.7 + r() * 1.1 : -0.6 - r()), 0.15, 3.9), -0.72, 0.24 + r() * 0.26, 14, false); }
  return S;
}
/** A handful of little shelves for a bare stretch of wall. 0 is the wall's face. */
export function bracket(r) {
  const S = new Shape(); for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.16 * k ** 0.75; shelf(S, r, Math.cos(a) * d, Math.sin(a) * d * 0.9, -0.16, (0.36 - k * 0.022) * (0.75 + r() * 0.5), 12, false); }
  return S;
}
/** A giant that fell: its cap leans on the wall with the gills to the room, its stalk lies across the floor, torn out by the root. */
export function fallen(r) {
  const S = new Shape(); S.at(place(0, 1.72, 0.72, -1.12, 0, 0.1)).cap({ R: 2.1, H: 1.0, droop: 0.4, rs: 0.26, seg: 44, rows: 10, power: 2, blades: 58, spots: 12, spotR: 0.2, r, deep: 0.26, wave: 0.06, gill: 1.15 }); S.at(null);
  const pts = []; for (let i = 0; i <= 13; i++) { const t = i / 13; pts.push([0.05 + 0.5 * t * t + 0.06 * Math.sin(t * 7), 1.62 - 1.32 * smooth(0, 0.62, t) + 0.05 * Math.sin(t * 9), 0.9 + 2.55 * t]); }
  S.limb(pts, t => lerp(0.25, 0.42, t) * (1 + 0.05 * Math.sin(t * 23)), 0, '#7a7098', (t, s) => [0.55 * smooth(0.3, 0, t) + 0.05 + 0.10 * (s % 4 === 0 ? 1 : 0), 0, 0.5], 18, '#a59cc8');
  // the torn foot, its roots in the air
  const e = pts[13]; S.at(place(e[0], e[1] + 0.05, e[2], Math.PI / 2 + 0.1)).drop(0, -0.1, 0, 0.62, 0.75, '#2c2434', [0.02, 0, 0.3], 16, 5).at(null);
  for (let k = 0; k < 13; k++) { const a = k * 2.4, d = 0.18 + 0.032 * k, l = 0.45 + r() * 0.65, p = []; for (let i = 0; i <= 6; i++) { const t = i / 6; p.push([e[0] + Math.cos(a) * (d + t * l * 0.75) + 0.06 * Math.sin(t * 6 + k), Math.max(0.02, e[1] + Math.sin(a) * (d + t * l * 0.7) - t * t * 0.3), e[2] + 0.12 + t * (0.55 - d) * l * 1.4]); } S.limb(p, t => (0.075 - k * 0.002) * Math.pow(1 - t, 0.7) + 0.004, 0, '#4a4058', t => [0.02 + 0.5 * Math.pow(t, 3), 1, 0.4], 7, '#2c2434'); }
  // what lives on it now
  for (let k = 0; k < 15; k++) { const t = 0.25 + r() * 0.68, i = t * 13 | 0, p = pts[i], a = (r() - 0.5) * 1.9, q = lerp(0.25, 0.42, t), h = 0.1 + r() * 0.26, x = p[0] + Math.sin(a) * q, y = p[1] + Math.cos(a) * q; const o = S.stem({ h: y + h, y: y - 0.05, x, z: p[2], dx: Math.sin(a) * h * 0.5, r0: 0.026, r1: 0.016, seg: 6, rows: 3 }); S.at(place(o.x, o.y - 0.01, o.z, 0, 0, -a * 0.35)).cap({ R: 0.07 + r() * 0.11, H: 0.1, droop: 0.025, rs: 0.02, seg: 14, rows: 4, blades: 8, r, accent: k % 3 ? 1 : 0, skinGlow: 0.3 }).at(null); }
  return S;
}
/** What is left where no pillar would fit: a fist of its roots coming up through the floor. */
export function knot(r) {
  const S = new Shape(); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, l = 0.9 + r() * 0.8, p = []; for (let i = 0; i <= 10; i++) { const t = i / 10, d = lerp(0.12, l, t * t), q = a + t * 1.3; p.push([Math.cos(q) * d, 0.62 * Math.sin((0.35 + t * 0.65) * Math.PI) - 0.05 - 0.05 * t, Math.sin(q) * d]); } S.limb(p, t => 0.17 * Math.pow(1 - t, 0.6) + 0.01, 0, '#6a5c98', (t, s) => [s % 4 === 0 ? 0.7 : 0.06, 0, 0.5], 9, '#241c3c'); }
  return S;
}
/** Little mushrooms that grow down out of the roof: a bent stalk, the gills to the ground. */
export function stud(r) {
  const S = new Shape(); for (const [x, z, l, R] of [[0, 0, 0.34, 0.25], [0.30, 0.12, 0.20, 0.17], [-0.20, 0.26, 0.26, 0.14], [0.04, -0.30, 0.15, 0.12]]) {
    const pts = []; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push([x * (0.6 + 0.4 * t) + 0.05 * Math.sin(t * 4 + x * 9), 0.16 - t * (l + 0.16), z * (0.6 + 0.4 * t)]); } const e = pts[5];
    S.limb(pts, t => R * lerp(0.34, 0.13, Math.pow(t, 0.6)), 0, '#8a80b0', t => [0.03 + 0.2 * t * t, 0, 0.6], 6, '#241c3c');
    S.at(place(e[0], e[1] - R * 0.62, e[2], 0.25 * z, 0, -0.25 * x)).cap({ R, H: R * 0.66, droop: R * 0.2, rs: R * 0.14, seg: R > 0.2 ? 18 : 12, rows: 3, inner: 2, blades: R > 0.2 ? 14 : 0, r, deep: 0.24, skinGlow: 0.05, rimGlow: 0.8, gill: 1.0, hue: 0.85 }).at(null); }
  return S;
}
/** What hangs over the inner edge of a wall that is cut down for the camera above: 0 is the edge, +z the floor's side. */
export function kerb(r) {
  const S = new Shape(); for (const [x, y, z, R, f, c] of [[0, -0.04, -0.06, 0.34, 0.5, '#2c5a50'], [0.42, -0.10, 0.04, 0.24, 0.6, '#244a46'], [-0.40, -0.08, 0.0, 0.27, 0.55, '#2c5a50'], [0.1, -0.30, 0.16, 0.25, 0.75, '#24403e'], [-0.24, -0.36, 0.14, 0.2, 0.8, '#3c4052'], [0.66, -0.34, 0.12, 0.18, 0.8, '#3c4052'], [-0.72, -0.2, 0.02, 0.17, 0.7, '#24403e']])
    S.tube(4, 10, t => { const a = t * Math.PI * 0.8; return { x, z, y: y + Math.cos(a) * R * f, r: Math.sin(a) * R + 1e-4 }; }, t => mix3(rgb(c), [0.02, 0.05, 0.05], t), t => [0.006, 0, 0.25], { flip: true, lobe: (t, a) => 1 + 0.12 * Math.sin(a * 3 + x * 9) + 0.08 * Math.sin(a * 5 - z * 14) });
  for (const [x, z, h, R] of [[-0.12, 0.10, 0.30, 0.13], [0.14, 0.04, 0.18, 0.09], [0.36, 0.14, 0.22, 0.10], [-0.46, 0.08, 0.16, 0.08]]) { const p = S.stem({ h: h, y: -0.05, r0: 0.028, r1: 0.016, x, z, dz: 0.12, seg: 4, rows: 2 }); S.at(place(p.x, p.y - 0.01, p.z, 0.3)).cap({ R, H: R * 0.7, droop: R * 0.2, rs: 0.02, seg: 10, rows: 3, blades: 0, inner: 1, r, skinGlow: 0.10, rimGlow: 0.9 }).at(null); }
  for (let k = 0; k < 9; k++) { const x = (k / 8 - 0.5) * 1.5 + (r() - 0.5) * 0.1, l = 0.25 + r() * 0.35, p = []; for (let q = 0; q <= 3; q++) { const t = q / 3; p.push([x + 0.05 * Math.sin(t * 4 + k), -0.10 - l * t, 0.12 + 0.18 * Math.sin(Math.min(1, t * 1.4) * 1.57)]); } S.strand(p, t => 0.026 * (1 - 0.8 * t), '#3a6a60', t => [0.06 + 0.5 * t * t, 0, 0.8]); }
  return S;
}
/** A low cushion of moss with a few pebbles and threads of growth on it. */
export function mound(r) {
  const S = new Shape(); for (const [x, z, R, h] of [[0, 0, 0.85, 0.15], [0.62, 0.35, 0.5, 0.11], [-0.55, 0.42, 0.42, 0.1]]) S.tube(6, 26, t => { const a = t * Math.PI / 2; return { x, z, y: -0.03 + Math.pow(Math.cos(a), 1.3) * h * 1.2, r: Math.sin(a) * R + 1e-4 }; }, t => mix3([0.16, 0.42, 0.26], [0.03, 0.07, 0.06], t), t => [0.012 * (1 - t), 0, 0.3], { flip: true, lobe: (t, a) => 1 + 0.12 * Math.sin(a * 3 + x * 9) + 0.07 * Math.sin(a * 7 + z * 5) });
  for (let k = 0; k < 6; k++) { const a = r() * TAU, d = 0.6 + r() * 0.5; S.drop(Math.cos(a) * d, -0.02, Math.sin(a) * d, 0.06 + r() * 0.1, 0.6, '#35363f', [0.004, 0, 0.2], 8, 3); }
  return S;
}
/** Pebbles for the edge of standing water. */
export function pebbles(r) { const S = new Shape(); for (let k = 0; k < 8; k++) S.drop((r() - 0.5) * 1.1, -0.02, (r() - 0.5) * 0.5, 0.035 + r() * r() * 0.13, 0.55 + r() * 0.25, k % 3 ? '#50566a' : '#74788e', [0, 0, 0], 9, 3); return S; }
/** Coral fungus: a hot little bush of antlers. */
export function coral(r, deep = null) {
  const S = deep || new Shape(), grow = (p, d, len, R, k) => {
    const pts = [p]; for (let i = 1; i <= 3; i++) { const q = pts[i - 1]; d = [d[0] * 0.86 + (r() - 0.5) * 0.25, d[1] + 0.1, d[2] * 0.86 + (r() - 0.5) * 0.25]; const l = Math.hypot(...d); pts.push([q[0] + d[0] / l * len / 3, q[1] + d[1] / l * len / 3, q[2] + d[2] / l * len / 3]); }
    const g0 = [0.16, 0.05, 0.015][k]; S.limb(pts, R, R * 0.66, k ? '#8a5a74' : '#e0a8b8', t => [g0 + (k ? 0.06 * t : 1.3 * t * t), 1, 0.75], k > 1 ? 9 : k ? 8 : 6, k > 1 ? '#2c1a34' : k ? '#4a2c4e' : '#8a5a74');
    if (!k) { const e = pts[3]; S.drop(e[0], e[1] - R * 0.5, e[2], R * 1.15, 1.3, '#ffffff', [1.6, 1, 1], 5, 2); return; }
    const m = k > 1 ? 3 : 2, a0 = r() * TAU; for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU + r(); grow(pts[3], [Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75], len * (0.62 + r() * 0.2), R * 0.66, k - 1); }
  };
  if (deep) return grow;
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + r(); grow([Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.16], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], 0.62, 0.085, 2); }
  return S;
}
/** A young one for a bed of them: one stem, two forks, bright ends. */
export function coralling(r) {
  const S = new Shape(), limb = (p, a, up, len, R, k) => { const q = [p[0] + Math.cos(a) * len * (1 - up), p[1] + len * up, p[2] + Math.sin(a) * len * (1 - up)], m = [lerp(p[0], q[0], 0.6), lerp(p[1], q[1], 0.45), lerp(p[2], q[2], 0.6)]; S.limb([p, m, q], R, R * 0.7, k ? '#8a5a74' : '#e0a8b8', t => [k ? 0.06 + 0.05 * t : 0.2 + 1.2 * t * t, 1, 0.75], 5, k ? '#4a2c4e' : '#8a5a74'); if (!k) { S.drop(q[0], q[1] - R * 0.4, q[2], R * 1.2, 1.2, '#ffffff', [1.6, 1, 1], 5, 2); return; } for (let i = 0; i < (k > 1 ? 3 : 2); i++) limb(q, a + (i - 0.5) * 2.1 + r(), 0.72, len * 0.62, R * 0.7, k - 1); };
  for (let i = 0; i < 4; i++) limb([Math.cos(i * 1.6) * 0.12, -0.04, Math.sin(i * 1.6) * 0.12], i * 1.6 + r(), 0.74, 0.5, 0.075, 2);
  return S;
}
/** A grove of it: one as tall as a man, more round it. */
export function grove(r) {
  const S = new Shape(), grow = coral(r, S); for (const [x, z, s, n] of [[0, -0.1, 2.5, 5], [-1.25, 0.05, 1.5, 4], [1.2, 0, 1.7, 4], [-0.55, 0.75, 0.75, 3], [0.7, 0.8, 0.9, 3], [-1.95, 0.25, 0.7, 3], [1.95, 0.2, 0.8, 3]]) { S.at(place(x, 0, z, 0, r() * TAU, 0, s)); for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.6; grow([Math.cos(a) * 0.14, -0.05, Math.sin(a) * 0.14], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], 0.56, 0.075, 2); } }
  return S.at(null);
}
/** Puffballs about to go off: glowing skins with a mouth. */
export function puffs(r) {
  const S = new Shape(); for (const [x, z, R] of [[0, 0, 0.44], [0.42, 0.16, 0.28], [-0.32, 0.3, 0.24], [-0.24, -0.34, 0.19], [0.24, 0.46, 0.13]])
    S.tube(11, 20, t => { const a = t * Math.PI * 0.94; return { x, z, y: R * 0.9 - Math.cos(a) * R * -1 + (t < 0.12 ? (0.12 - t) * R * -1.4 : 0), r: Math.sin(a) * R + (t < 0.03 ? R * 0.13 : 0) }; }, t => mix3([0.3, 0.2, 0.36], [0.13, 0.08, 0.22], t), t => [t < 0.1 ? 1.2 : 0.26 * Math.pow(1 - t, 1.6) + 0.03, 1, 0.8], { lobe: (t, q) => 1 + 0.05 * Math.sin(q * 7) * Math.sin(t * Math.PI), flip: true });
  return S;
}
/** A lantern mushroom: a crook out of the wall with a bright bell hanging from it. Hue 0 = the lamp's own colour (instance colour). */
export function lantern(r) {
  const S = new Shape(), pts = []; for (let i = 0; i <= 9; i++) { const t = i / 9, a = t * Math.PI * 1.02; pts.push([Math.sin(t * 5) * 0.05, 0.1 + 2.62 * Math.sin(Math.min(1, t * 1.28) * Math.PI / 2) - Math.max(0, t - 0.78) * 1.6, -0.42 + 0.72 * Math.pow(t, 1.7) + Math.sin(a) * 0.05]); }
  S.limb(pts, 0.13, 0.035, '#8a80b0', t => [0.04 + 0.1 * t, 0, 0.6], 8, '#1c1630'); const e = pts[9];
  S.at(place(e[0], e[1] - 0.4, e[2], 0.12)).cap({ R: 0.37, H: 0.42, droop: 0.13, rs: 0.04, seg: 20, rows: 7, power: 2.6, blades: 18, r, deep: 0.3, skinGlow: 0.62, rimGlow: 0.7, gill: 1.5, hue: 1, top: '#b8b0d8', rim: '#e0dcff' });
  S.drop(0, -0.2, 0, 0.1, -1, '#ffffff', [2.4, 0, 1], 8, 4); S.at(null);
  for (const [x, z, h] of [[0.2, -0.1, 0.42], [-0.17, 0.02, 0.28]]) { const p = S.stem({ h, r0: 0.045, r1: 0.025, x, z, dz: 0.08, seg: 6, rows: 3 }); S.at(place(p.x, p.y - 0.01, p.z)).cap({ R: 0.13, H: 0.1, droop: 0.03, rs: 0.025, seg: 9, rows: 3, blades: 0, r, skinGlow: 0.25 }).at(null); }
  return S;
}
/** The lair's heart: stalks grown into one trunk from floor to roof, a stair of shelves winding up it. It burns from below: charred
 *  flesh with fire in the folds, feet that run out as roots, dead caps round them. aG.x is how deep in a fold a point lies there, aG.y 1 where the fire is. */
export function pillar(r) {
  const S = new Shape(), H = 8.2, rows = 38, seg = 98, N = 7, char = [0.032, 0.022, 0.034], ash = [0.13, 0.115, 0.135], low = [0.05, 0.03, 0.10], high = [0.27, 0.20, 0.44];
  const lobes = (t, a) => { const w = a + t * 1.7 + 0.22 * Math.sin(t * 7 + a), f = Math.abs(Math.cos(w * N / 2)), k = 0.75 + 0.25 * Math.sin(Math.floor(w * N / TAU + 0.5) * 2.7); return [Math.pow(f, 0.55), k]; };      // 0 in a fold, 1 on the back of a column
  const rad = (t, a) => { const [f, k] = lobes(t, a), foot = Math.pow(1 - t, 16), top = Math.pow(t, 5); return (0.50 + 0.42 * f * k) * (1 + 0.10 * Math.sin(t * 13 + k * 9) * f) + foot * (0.10 + 0.55 * f) + top * 0.7; };
  S.tube(rows, seg, t0 => { const t = Math.pow(t0, 1.35); return { x: 0.10 * Math.sin(t * 5), z: 0.08 * Math.sin(t * 4 + 2), y: -0.12 + t * (H + 0.12), r: 1 }; }, (t0, a) => {
    const t = Math.pow(t0, 1.35), y = t * H, [f] = lobes(t, a), burnt = 1 - smooth(0.9, 3.3, y + 0.7 * Math.sin(a * 5 + 1) + 0.35 * Math.sin(a * 13)), crust = 0.5 + 0.5 * Math.sin(a * 41 + y * 17) * Math.sin(y * 9 - a * 11), c = mix3(low, high, f * (0.75 + 0.25 * Math.sin(a * 29 + y * 6))); return mix3(c, mix3(char, ash, f * f * crust), burnt);
  }, (t0, a) => { const t = Math.pow(t0, 1.35), y = t * H, [f] = lobes(t, a), hot = 1 - smooth(1.0, 3.6, y); return [hot > 0.02 ? Math.pow(1 - f, 1.5) * hot : 0.05 + 0.16 * Math.pow(1 - f, 3), hot, 0.55 * (1 - hot)]; }, { lobe: (t0, a) => rad(Math.pow(t0, 1.35), a) });
  // its feet: every column goes on over the floor as a root
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + r() * 0.3, l = 1.15 + r() * 0.85, bend = (r() - 0.5) * 0.9, p = []; for (let i = 0; i <= 9; i++) { const t = i / 9, d = 0.72 + l * t, q = a + bend * t * t + 0.05 * Math.sin(t * 9 + k); p.push([Math.cos(q) * d, 0.42 * Math.pow(1 - t, 2.4) - 0.045 * t, Math.sin(q) * d]); }
    S.limb(p, t => lerp(0.27, 0.035, Math.pow(t, 0.7)) * (1 + 0.06 * Math.sin(t * 21 + k)), 0, '#2a2028', (t, s) => [s === 3 || s === 9 ? 0.95 - 0.5 * t : 0.05, 1, 0], 12, '#120c14'); }
  // what lived round it when it caught fire
  for (let k = 0; k < 9; k++) { const a = k * 2.4 + r() * 0.5, d = 1.35 + r() * 0.75, h = 0.14 + r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, p = S.stem({ h, r0: 0.035, r1: 0.02, x, z, dx: (r() - 0.5) * 0.12, seg: 6, rows: 3, low: '#140e14', high: '#2e262c', hue: 0, glow: 0.0 }); S.at(place(p.x, p.y - 0.01, p.z, r() * 0.5 - 0.25, 0, r() * 0.5 - 0.25)).cap({ R: 0.09 + r() * 0.1, H: 0.08, droop: 0.03, rs: 0.02, seg: 12, rows: 4, blades: 0, inner: 1, r, top: '#1c161c', rim: '#4a3a3c', hue: 0, skinGlow: 0, rimGlow: 0.8, gill: 0.7, accent: 1, wave: 0.12 }).at(null); }
  for (let k = 0; k < 14; k++) { const a = k * 0.83, y = 1.15 + k * 0.42, R = 0.70 - k * 0.012; S.at(place(Math.cos(a) * 0.56, y, Math.sin(a) * 0.56, 0, 0, 0)).cap({ R, H: 0.2, droop: 0.05, rs: 0.1, seg: 18, rows: 4, blades: 20, r, deep: 0.16, power: 1.7, accent: k % 2, top: k < 4 ? '#2c1c34' : '#4a357c', rimGlow: 0.9 }); }
  return S.at(null);
}
/** The stalk of the mother: a trunk that leaves the wall and leans over the hall to the middle of her cap. len, top: how far, how high. */
export function motherStem(r, len, top) {
  const S = new Shape(), at = t => [0.5 * Math.sin(t * 4), -0.25 + (top + 0.25) * Math.sin(Math.min(1, t * 1.02) * Math.PI / 2), len * Math.pow(t, 2.1)];
  // round the way it goes at t: a out from the middle, R metres
  const skin = (t, a, R) => { const p = at(t), tilt = smooth(0.1, 0.8, t) * 1.15, u = Math.cos(a) * R, v = Math.sin(a) * R; return [p[0] + u, p[1] + v * Math.sin(tilt), p[2] + v * Math.cos(tilt)]; };
  const rad = t => 1.35 + 1.15 * Math.pow(1 - t, 6) + 0.12 * Math.sin(t * 11) + 2.6 * Math.pow(t, 8), low = [0.055, 0.04, 0.105], high = [0.33, 0.27, 0.5], rows = 34, seg = 80, b = S.n;
  for (let q = 0; q <= rows; q++) for (let s = 0; s <= seg; s++) { const t = q / rows, a = (s % seg) / seg * TAU, tw = a + t * 1.9, f1 = Math.sin(tw * 11 + Math.sin(t * 9 + a) * 0.5), f2 = Math.sin(tw * 5 - t * 6), f3 = Math.sin(a * 29 + t * 14), up = Math.pow(0.5 + 0.5 * f1, 0.7);
    const [x, y, z] = skin(t, a, rad(t) * (0.9 + 0.14 * up + 0.06 * f2 + 0.012 * f3)); S.vert(x, y, z, mix3(low, high, up * (0.55 + 0.25 * t) + 0.1 * f3), [0.75 * Math.pow(1 - up, 3) * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 16 + a * 3), 2)) + 0.5 * smooth(0.82, 1, t), 0, 0.5]); }
  for (let q = 0; q < rows; q++) for (let s = 0; s < seg; s++) { const k = b + q * (seg + 1) + s; S.quad(k, k + seg + 1, k + seg + 2, k + 1); }
  // the torn veil: two frills round the trunk
  for (const [t0, w, h, g] of [[0.30, 1.1, 1.2, 1], [0.36, 0.75, 0.8, 0.8]]) { const c = S.n, n = 90; for (let q = 0; q <= 5; q++) for (let s = 0; s <= n; s++) { const v = q / 5, a = (s % n) / n * TAU, R = rad(t0) * 1.02 + w * Math.pow(v, 0.75) * (1 + 0.1 * Math.sin(a * 13)), [x, y, z] = skin(t0, a, R); S.vert(x, y - h * v * v * (1 + 0.22 * Math.sin(a * 7 + 1) + 0.12 * Math.sin(a * 17)), z, mix3([0.42, 0.36, 0.6], [0.7, 0.66, 0.85], v), [g * (0.10 + 0.9 * v * v * v), 0, 0.8]); } for (let q = 0; q < 5; q++) for (let s = 0; s < n; s++) { const k = c + q * (n + 1) + s; S.quad(k, k + n + 1, k + n + 2, k + 1); } }
  // a stair of shelves going round and up it
  for (let k = 0; k < 13; k++) { const t = 0.05 + k * 0.024, a = 0.3 + k * 0.42, R = 0.95 - k * 0.035 + r() * 0.15, [x, y, z] = skin(t, a, rad(t) * 1.02); S.at(place(x, y, z, 0.1, 0, 0)).cap({ R, H: 0.2, droop: 0.06, rs: 0.1, seg: 22, rows: 6, blades: 26, r, accent: k % 3 === 1 ? 1 : 0, rimGlow: 1, power: 1.8 }); }
  // and the young that crowd its foot
  S.at(null); for (let k = 0; k < 9; k++) { const a = 0.1 + k * 0.37 + r() * 0.15, d = 2.35 + r() * 0.5, h = 0.35 + r() * 0.8, x = Math.cos(a) * d, z = Math.sin(a) * d - 0.2, p = S.stem({ h, r0: 0.09, r1: 0.05, x, z, dx: x * 0.05, dz: 0.08, seg: 8, rows: 4 }); S.at(place(p.x, p.y - 0.02, p.z, 0.1)).cap({ R: 0.2 + h * 0.2, H: 0.18 + h * 0.12, droop: 0.06, rs: 0.045, seg: 16, rows: 5, blades: 12, r, accent: k % 4 === 0 ? 1 : 0, spots: 4, spotR: 0.06 }).at(null); }
  return S;
}
/** A little one: they light when you come near. */
export function tiny(r, k) {
  const S = new Shape(); if (k === 1) { for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4, h = 0.16 + r() * 0.2, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, p = S.stem({ h, r0: 0.018, r1: 0.01, x, z, dx: x * 0.5, dz: z * 0.5, seg: 4, rows: 1 }); S.at(place(p.x, p.y, p.z)).cap({ R: 0.055, H: 0.075, droop: 0.015, rs: 0.01, seg: 8, rows: 3, blades: 0, inner: 1, r, skinGlow: 0.8, rimGlow: 0.5 }).at(null); } return S; }
  for (const [x, z, h, R] of [[0, 0, 0.3, 0.13], [0.13, 0.08, 0.17, 0.085]]) { const p = S.stem({ h, r0: 0.03, r1: 0.017, x, z, dx: 0.03, seg: 5, rows: 2 }); S.at(place(p.x, p.y - 0.01, p.z, 0.1)).cap({ R, H: R * 0.7, droop: R * 0.2, rs: 0.02, seg: 10, rows: 3, blades: 0, inner: 1, r, skinGlow: 0.55, rimGlow: 0.8 }).at(null); }
  return S;
}
/** Spore cups. */
export function pod(r) {
  const S = new Shape(); for (const [x, z, h] of [[0, 0, 0.2], [0.11, 0.05, 0.12]]) { const p = S.stem({ h, r0: 0.02, r1: 0.013, x, z, dx: x * 0.4, seg: 5, rows: 2 }), R = h * 0.42; S.tube(5, 10, t => { const a = t * Math.PI * 0.8 + 0.35; return { x: p.x, z: p.z, y: p.y + R * 0.7 + Math.cos(a) * R, r: Math.sin(a) * R * 0.92 }; }, () => [0.45, 0.35, 0.5], t => [0.75 - t * 0.5, 1, 1], { flip: true }); S.drop(p.x, p.y + R * 1.2, p.z, R * 0.42, 0.9, '#ffffff', [1.5, 1, 1], 6, 2); }
  return S;
}
/** A veil of threads, 0 at the top and hanging down; drops of light sit on them. */
export function threads(r, n, w, L, depth = 0.2) {
  // S.beads: where the drops sit, [x, y, z, size, accent]; the view draws them as little lights
  const S = new Shape(); S.beads = [];
  for (let k = 0; k < n; k++) { const x = (k / (n - 1) - 0.5) * w + (r() - 0.5) * 0.1, z = (r() - 0.5) * depth, l = L * (0.45 + 0.55 * r()) * (0.72 + 0.28 * Math.sin(k / (n - 1) * Math.PI)), hot = k % 5 === 2 ? 1 : 0, pts = [], N = K < 1 ? 4 : 9; for (let i = 0; i <= N; i++) { const t = i / N; pts.push([x + 0.05 * Math.sin(t * 5 + k), 0.25 - t * l, z + 0.03 * Math.sin(t * 7 + k * 2)]); }
    S.strand(pts, t => 0.017 * (1 - t * 0.8), '#8a9cc0', t => [0.16 + 0.35 * t, hot, 1]); const m = 1 + (r() * 2.4 | 0); for (let i = 0; i < m; i++) { const t = i ? 0.25 + r() * 0.65 : 1; S.beads.push([x + 0.05 * Math.sin(t * 5 + k), 0.25 - t * l, z, i ? 0.7 + r() * 0.4 : 1.25, hot]); } }
  return S;
}
/** Bells let down from the roof on long stalks: what lights the vault. */
export function bells(r, more = 0) {
  const S = new Shape(); S.beads = [];
  for (const [x, z, l0, R] of [[0, 0, 2.3, 0.62], [0.95, 0.35, 1.35, 0.42], [-0.7, 0.55, 1.7, 0.36], [-0.25, -0.85, 0.95, 0.5]]) {
    const l = l0 + more, pts = []; for (let i = 0; i <= 7; i++) { const t = i / 7; pts.push([x * (0.35 + 0.65 * t) + 0.06 * Math.sin(t * 6 + x), 0.4 - t * (l + 0.4), z * (0.35 + 0.65 * t)]); }
    S.limb(pts, t => lerp(0.11, 0.035, Math.pow(t, 0.5)), 0, '#8a80b0', t => [0.05 + 0.2 * t * t, 0, 0.6], 7, '#241c3c'); const e = pts[7], hot = R === 0.42 ? 1 : 0;
    S.at(place(e[0], e[1] - R * 0.86, e[2], 0.1 * x, 0, 0.1 * z)).cap({ R, H: R * 0.95, droop: R * 0.3, rs: 0.05, seg: 26, rows: 9, power: 2.7, blades: 36, r, deep: 0.22, skinGlow: 0.10, rimGlow: 0.9, gill: 1.25, hue: 0.9, accent: hot }); S.at(null); S.beads.push([e[0], e[1] - R * 1.25, e[2], 2.6, hot]);
  }
  return S;
}
/** Lost parcels: [cardboard, what grew on it]. */
export function parcels(r) {
  const S = new Shape(), G = new Shape(), box = (x, y, z, sx, sy, sz, ry, rx = 0, c = '#a07a50') => {
    const m = place(x, y, z, rx, ry); S.at(m).box(sx, sy, sz, c); S.at(m.clone().multiply(place(0, 0, 0))).box(sx * 0.16, sy * 1.012, sz * 1.012, '#c8b48a'); S.at(m.clone().multiply(place(sx * 0.27, sy * 0.12, sz / 2 + 0.006))).box(sx * 0.3, sy * 0.34, 0.01, '#e4e0d4'); S.at(m.clone().multiply(place(sx * 0.27, sy * 0.1, sz / 2 + 0.013))).box(sx * 0.2, sy * 0.05, 0.01, '#3a3440'); return m;
  };
  const a = box(-0.28, 0.36, -0.12, 0.92, 0.72, 0.78, 0.12), b = box(0.56, 0.25, 0.05, 0.62, 0.5, 0.6, -0.35, 0, '#8c6844'), c = box(-0.2, 0.94, -0.16, 0.6, 0.44, 0.52, -0.3, 0, '#b08a5c'); box(0.18, 0.13, 0.62, 0.44, 0.26, 0.34, 0.6, 0, '#94704a');
  const top = (m, sx, sy, n) => { for (let i = 0; i < n; i++) { const x = (r() - 0.5) * sx * 0.7, z = (r() - 0.5) * sx * 0.6, h = 0.1 + r() * 0.24; G.at(m.clone().multiply(place(x, sy / 2, z))); const p = G.stem({ h, r0: 0.03, r1: 0.018, dx: 0.04, seg: 5, rows: 3 }); G.at(m.clone().multiply(place(x + 0.04, sy / 2 + p.y - 0.01, z))).cap({ R: 0.07 + r() * 0.09, H: 0.08, droop: 0.02, rs: 0.02, seg: 10, rows: 3, blades: 8, r, accent: i % 3 === 0 ? 1 : 0, skinGlow: 0.3 }); } };
  top(a, 0.9, 0.72, 5); top(b, 0.6, 0.5, 4); top(c, 0.6, 0.44, 5); G.at(null);
  for (let i = 0; i < 5; i++) G.drop(-0.7 + i * 0.36 + r() * 0.1, 0, 0.3 + r() * 0.35, 0.16 + r() * 0.14, 0.45, '#2c4a48', [0.04, 0, 0.5], 9, 3);
  for (const [x, y, z, l] of [[-0.55, 0.74, 0.28, 0.6], [-0.1, 0.74, 0.29, 0.42], [0.4, 0.52, 0.36, 0.4], [-0.35, 1.18, 0.12, 0.7], [0.02, 1.18, 0.1, 0.5]]) G.strand([[x, y, z - 0.05], [x, y - 0.02, z + 0.02], [x + 0.03, y - l * 0.5, z + 0.04], [x, y - l, z + 0.05]], 0.03, '#8a9cc0', t => [0.3 + 0.5 * t, 0, 1]);
  return [S.at(null), G];
}
/** The Returns desk: [wood, paper, growth]. The sign's face is made by the view. */
export function desk(r) {
  const W = new Shape(), P = new Shape(), G = new Shape(), w = '#6a4a38';
  W.at(place(0, 0.5, 0)).box(2.3, 1.0, 0.7, w); W.at(place(0, 1.04, 0.04)).box(2.5, 0.1, 0.92, '#8a6448'); for (const x of [-0.76, 0, 0.76]) W.at(place(x, 0.5, 0.36)).box(0.62, 0.72, 0.04, '#7c5844');
  for (const x of [-1.1, 1.1]) W.at(place(x, 1.62, -0.24, 0, 0, x * 0.03)).box(0.11, 3.0, 0.11, '#54392c'); W.at(place(0, 2.84, -0.2, 0.06, 0, 0.035)).box(2.6, 0.72, 0.1, '#54392c');
  const box = (x, y, z, sx, sy, sz, ry, c) => { P.at(place(x, y + sy / 2, z, 0, ry)).box(sx, sy, sz, c); P.at(place(x, y + sy / 2, z, 0, ry)).box(sx * 0.16, sy * 1.02, sz * 1.02, '#d0bc92'); };
  box(-0.78, 1.09, 0, 0.5, 0.36, 0.44, 0.2, '#a07a50'); box(-0.7, 1.45, 0, 0.34, 0.24, 0.3, -0.3, '#8c6844'); box(0.86, 1.09, -0.05, 0.42, 0.5, 0.4, -0.15, '#b08a5c'); box(1.5, 0, 0.1, 0.62, 0.6, 0.6, 0.3, '#94704a'); box(-1.5, 0, 0.05, 0.56, 0.44, 0.5, -0.4, '#a07a50');
  const put = (x, y, z, h, R, k) => { G.at(null); const p = G.stem({ h, r0: 0.05 * h ** 0.5 + 0.02, r1: 0.03, x, z, y, dx: x * 0.1, dz: 0.08 }); G.at(place(p.x, p.y - 0.02, p.z, 0.12)).cap({ R, H: R * 0.7, droop: R * 0.2, rs: 0.03, seg: 14, rows: 4, blades: 14, r, accent: k, spots: 3, spotR: 0.05, skinGlow: 0.14 }); };
  put(0.1, 1.08, -0.1, 1.55, 0.26, 0); put(0.28, 1.08, 0.12, 1.32, 0.15, 1); put(-0.3, 1.08, -0.2, 1.4, 0.17, 0); put(1.05, 3.1, -0.2, 3.5, 0.28, 1); put(0.8, 3.12, -0.2, 3.32, 0.16, 1); put(-1.0, 3.12, -0.2, 3.38, 0.2, 0); put(1.55, 0.58, 0.1, 0.95, 0.24, 1); put(-1.2, 0, 0.5, 0.55, 0.24, 0); put(0.5, 0, 0.55, 0.3, 0.14, 1);
  G.at(null); for (const [x, l] of [[-1.15, 0.7], [-0.9, 0.35], [-0.55, 0.5], [0.35, 0.3], [0.7, 0.6], [1.1, 0.85], [1.2, 0.5]]) G.strand([[x, 2.5, -0.14], [x + 0.02, 2.5 - l * 0.5, -0.12], [x, 2.5 - l, -0.1]], 0.03, '#8a9cc0', t => [0.4 + 0.6 * t, 0, 1]);
  return [W.at(null), P.at(null), G];
}
/** Pin mushrooms that lean out of a wall, 0 is the wall's face: a patch of lamps for a bare stretch. */
export function pins(r) {
  const S = new Shape(); for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.17 * Math.pow(k, 0.62), x = Math.cos(a) * d * 1.15, y = Math.sin(a) * d, l = 0.16 + r() * 0.20, R = 0.06 + r() * 0.07, p = []; for (let i = 0; i <= 3; i++) { const t = i / 3; p.push([x * (1 + 0.25 * t), y + l * 0.9 * t * t, -0.14 + (0.14 + l) * Math.sin(t * Math.PI / 2)]); }
    S.limb(p, 0.024, 0.013, '#8f86b8', t => [0.05 + 0.5 * t * t * t, 0, 0.6], 5, '#2a2440'); const e = p[3]; S.at(place(e[0], e[1] - 0.012, e[2], 0.35 + r() * 0.2)).cap({ R, H: R * 0.75, droop: R * 0.22, rs: 0.014, seg: 10, rows: 3, blades: 0, inner: 1, r, accent: k % 4 === 1 ? 1 : 0, skinGlow: 0.16, rimGlow: 0.9 }).at(null); }
  for (let k = 0; k < 4; k++) S.drop((r() - 0.5) * 0.8, (r() - 0.5) * 0.5, -0.10, 0.14 + r() * 0.10, 0.6, '#1c2c30', [0.004, 0, 0.3], 7, 3);
  return S;
}
/** What the lip of a pit is made of: lumps of stone and moss that lean over the edge, a few caps, threads let down. +z is out over the pit, 0 the edge. */
export function lip(r) {
  const S = new Shape(); for (const [x, y, z, R, f, c] of [[-0.05, -0.10, 0.12, 0.42, 0.72, '#6a6280'], [0.55, -0.10, 0.06, 0.32, 0.8, '#5c5874'], [-0.55, -0.08, 0.08, 0.30, 0.85, '#6e6480'], [0.24, -0.34, 0.24, 0.34, 0.9, '#7a5064'], [-0.36, -0.42, 0.18, 0.36, 0.9, '#70485c'], [0.12, -0.02, -0.12, 0.26, 0.5, '#3c6a5c'], [-0.4, -0.02, -0.10, 0.2, 0.55, '#3c6a5c']])
    S.tube(5, 12, t => { const a = t * Math.PI * 0.86; return { x, z, y: y + Math.cos(a) * R * f, r: Math.sin(a) * R + 1e-4 }; }, t => mix3(rgb(c), [0.30, 0.07, 0.10], t * (y < -0.3 ? 0.9 : 0.35)), () => [0.003, 0, 0.12], { flip: true, lobe: (t, a) => 1 + 0.14 * Math.sin(a * 3 + x * 9) + 0.08 * Math.sin(a * 5 - z * 14) + 0.05 * Math.sin(a * 9 + t * 7) });
  for (const [x, z, h, R] of [[-0.24, 0.06, 0.22, 0.15], [-0.05, -0.08, 0.13, 0.09], [0.42, 0.10, 0.17, 0.11], [0.56, -0.04, 0.10, 0.07]]) { const p = S.stem({ h: h + 0.08, y: 0, r0: 0.03, r1: 0.017, x, z, dz: 0.07, seg: 6, rows: 3 }); S.at(place(p.x, p.y - 0.01, p.z, 0.2)).cap({ R, H: R * 0.7, droop: R * 0.2, rs: 0.02, seg: 11, rows: 3, blades: 0, inner: 1, r, accent: 1, skinGlow: 0.12, rimGlow: 0.9 }).at(null); }
  for (let k = 0; k < 9; k++) { const x = (k / 8 - 0.5) * 1.3 + (r() - 0.5) * 0.1, z = 0.30 + 0.10 * Math.cos(x * 3) + r() * 0.1, l = 0.35 + r() * 0.9, p = []; for (let q = 0; q <= 6; q++) { const t = q / 6; p.push([x + 0.05 * Math.sin(t * 4 + k), -0.18 - l * t, z + 0.02 * Math.sin(t * 5 + k)]); } S.strand(p, t => 0.026 * (1 - 0.75 * t), '#5a3a4a', t => [0.12 + 0.7 * t * t, 1, 0.8]); }
  return S;
}

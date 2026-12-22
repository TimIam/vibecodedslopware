// The Fungal Deeps' own shapes: everything that grows down there, made in code. Browser only (fungal_deeps-view.js).
// A Shape gathers rings and ribbons into one geometry with three extras a vertex: colour, and aG = (how much it glows,
// 0 the room's own hue .. 1 its accent, how much of that hue is in the flesh). One material then draws all of it.
import * as THREE from 'three';

const TAU = Math.PI * 2, C = new THREE.Color();
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const rgb = c => { if (Array.isArray(c)) return c; C.set(c); return [C.r, C.g, C.b]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Shape {
  constructor() { this.p = []; this.c = []; this.g = []; this.i = []; this.m = new THREE.Matrix4(); this.v = new THREE.Vector3(); }
  get n() { return this.p.length / 3; }
  /** Where the next parts go: a Matrix4, or null for the origin. */
  at(m) { this.m.copy(m || new THREE.Matrix4()); return this; }
  vert(x, y, z, c, g) { const v = this.v.set(x, y, z).applyMatrix4(this.m); this.p.push(v.x, v.y, v.z); this.c.push(...c); this.g.push(...g); return this.n - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** Rings: ring(t) -> { x, z, y, r } for t 0..1 in `rows` steps; col(t, a), glow(t, a) -> colour, [glow, accent, hue]; lobe(t, a) -> times r. */
  tube(rows, seg, ring, col, glow, { lobe = null, arc = TAU, start = 0, flip = false, sag = null } = {}) {
    const b = this.n, closed = arc >= TAU - 1e-6, w = seg + 1;
    for (let q = 0; q <= rows; q++) { const t = q / rows, o = ring(t); for (let s = 0; s <= seg; s++) { const a = start + (s % (closed ? seg : 1e9)) / seg * arc, k = o.r * (lobe ? lobe(t, a) : 1); this.vert((o.x || 0) + Math.sin(a) * k, o.y + (sag ? sag(t, a) : 0), (o.z || 0) + Math.cos(a) * k, col(t, a), glow(t, a)); } }
    for (let q = 0; q < rows; q++) for (let s = 0; s < seg; s++) { const k = b + q * w + s; if (flip) this.quad(k, k + w, k + w + 1, k + 1); else this.quad(k, k + 1, k + w + 1, k + w); }
    return this;
  }
  /** A stalk that leans: feet at 0, top at (dx, h, dz), r0 at the foot, r1 at the top. Returns where it ends. */
  stem({ h, r0, r1, dx = 0, dz = 0, seg = 9, rows = 7, low = '#2a2440', high = '#8f86b8', hue = 0.45, glow = 0.05, foot = 1.5, x = 0, z = 0, y = -0.08, ribs = 0.05, n = 5 }) {
    const a = rgb(low), b = rgb(high), at = t => ({ x: x + dx * t * t * (1.6 - 0.6 * t), z: z + dz * t * t * (1.6 - 0.6 * t), y: y + (h - y) * t, r: lerp(r0, r1, Math.pow(t, 0.7)) * (1 + (foot - 1) * Math.pow(1 - t, 6)) });
    this.tube(rows, seg, at, t => mix3(a, b, Math.pow(t, 0.8)), t => [glow * smooth(0.25, 1, t), 0, hue], { lobe: (t, q) => 1 + ribs * Math.sin(q * n + t * 3) + ribs * 0.7 * Math.sin(q * 3 - t * 5) });
    return at(1);
  }
  /** A cap with its apex at (0, H, 0), rim at y = 0 - droop, gills beneath. bump: how pointed. */
  cap({ R, H, droop = 0.1, rs = 0.1, seg = 22, rows = 7, power = 2.2, blades = 26, top = '#3a2c6a', rim = '#7a6cc0', hue = 0.7, gill = 1, spots = 0, spotR = 0.12, r, wave = 0.04, waves = 5, deep = 0.16, skinGlow = 0.05, rimGlow = 0.5, accent = 0, inner = 3 }) {
    const a = rgb(top), b = rgb(rim), ph = r() * TAU, edge = q => 1 + wave * Math.sin(q * waves + ph) + wave * 0.6 * Math.sin(q * (waves + 3) - ph), yAt = u => H * (1 - Math.pow(u, power)) - droop * Math.pow(u, 6);
    this.tube(rows, seg, t => { const u = Math.sin(t * Math.PI / 2); return { y: yAt(u), r: R * u + 1e-4 }; }, (t, q) => { const s = 0.86 + 0.14 * Math.sin(q * 17 + ph) * Math.sin(q * 7 - ph), m = mix3(a, b, Math.pow(t, 2.2)); return m.map(v => v * lerp(1, s, t)); }, t => [skinGlow + rimGlow * Math.pow(t, 9), Math.max(accent, 0.55 * (1 - smooth(0.05, 0.75, t))), hue], { lobe: (t, q) => lerp(1, edge(q), t), flip: true });
    // the rim curls under, then the flesh runs in to the stalk
    const lip = R * 0.05 + 0.015, inY = u => -droop - lip + deep * R * Math.pow(1 - u, 0.8);
    this.tube(inner, seg, t => ({ y: t < 0.34 ? -droop : inY(lerp(1, rs / R, (t - 0.34) / 0.66)), r: t < 0.34 ? R : lerp(R * 0.955, rs, (t - 0.34) / 0.66) }), t => mix3(b, [0.5, 0.5, 0.6], t), t => [gill * lerp(0.35, 0.62, t), accent, 1], { lobe: (t, q) => lerp(edge(q), 1, t), flip: true });
    const N = 5, pale = [0.6, 0.6, 0.7];
    for (let k = 0; k < blades; k++) {
      const q = (k + 0.5) / blades * TAU, s = Math.sin(q), c = Math.cos(q), b0 = this.n, from = k % 2 ? 0.45 : rs / R;
      for (let m = 0; m <= N; m++) { const u = lerp(from, 0.96, m / N), d = deep * R * 0.62 * Math.sin(Math.PI * Math.pow(m / N, 0.7)) + 0.004, rr = R * u * lerp(1, edge(q), u), y = inY(u); this.vert(s * rr, y + 0.01, c * rr, pale, [gill * 0.35, accent, 1]); this.vert(s * rr, y - d, c * rr, pale, [gill * lerp(1.25, 0.85, m / N), accent, 1]); }
      for (let m = 0; m < N; m++) this.quad(b0 + m * 2, b0 + m * 2 + 1, b0 + m * 2 + 3, b0 + m * 2 + 2);
    }
    // warts: flat drops of the other colour
    for (let k = 0; k < spots; k++) { const u = Math.sqrt(0.06 + r() * 0.72), q = k * 2.4 + r() * 0.8, rr = R * u, sz = spotR * (0.5 + r() * 0.9) * (1.15 - u * 0.5); const m0 = this.m.clone(), sl = Math.atan2(yAt(u - 0.04) - yAt(u + 0.04), 0.08 * R); this.m.multiply(new THREE.Matrix4().makeTranslation(Math.sin(q) * rr, yAt(u), Math.cos(q) * rr)).multiply(new THREE.Matrix4().makeRotationY(q)).multiply(new THREE.Matrix4().makeRotationX(sl)); this.drop(0, -sz * 0.06, 0, sz, 0.42, pale, [0.5, 1, 1], R > 1 ? 9 : 8, R > 1 ? 3 : 2); this.m.copy(m0); }
    return this;
  }
  /** Half a ball, flattened: warts, pebbles, buttons. */
  drop(x, y, z, R, flat, col, glow, seg = 7, rows = 3) { const c = rgb(col); return this.tube(rows, seg, t => { const a = t * Math.PI / 2; return { x, z, y: y + Math.cos(a) * R * flat, r: Math.sin(a) * R + 1e-4 }; }, () => c, () => glow, { flip: true }); }
  /** A torn veil round a stalk. */
  skirt(o, r, w, h, col, glow, k = 7) { const c = rgb(col); return this.tube(3, 42, t => ({ x: o.x, z: o.z, y: o.y - t * h, r: r + w * Math.pow(t, 1.6) }), () => c, t => [glow * t * t, 0, 0.7], { lobe: (t, q) => 1 + 0.12 * t * Math.sin(q * k), sag: (t, q) => t * h * 0.35 * Math.sin(q * k + 1) }); }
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
  limb(pts, r0, r1, col, glow, seg = 6, low = null) {
    const c = rgb(col), l = low ? rgb(low) : c, b = this.n, n = pts.length, d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3();
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], z = pts[Math.min(n - 1, i + 1)], t = i / (n - 1), R = lerp(r0, r1, t); d.set(z[0] - a[0], z[1] - a[1], z[2] - a[2]).normalize(); u.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); w.crossVectors(d, u);
      for (let s = 0; s <= seg; s++) { const q = (s % seg) / seg * TAU, x = Math.cos(q) * R, y = Math.sin(q) * R; this.vert(p[0] + u.x * x + w.x * y, p[1] + u.y * x + w.y * y, p[2] + u.z * x + w.z * y, mix3(l, c, t), typeof glow === 'function' ? glow(t) : glow); }
    });
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const k = b + i * (seg + 1) + s; this.quad(k, k + 1, k + seg + 2, k + seg + 1); }
    return this;
  }
  geometry(keep, weld = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aG', new THREE.Float32BufferAttribute(this.g, 3)); g.setIndex(this.i); g.computeVertexNormals();
    // the seam of a ring has two rows of points: give both the same normal
    if (weld) { const P = this.p, N = g.attributes.normal.array, map = new Map(), R = v => Math.round(v * 400) + 65536; for (let i = 0, n = P.length; i < n; i += 3) { const k = (R(P[i]) * 262144 + R(P[i + 1])) * 32768 + (R(P[i + 2]) & 32767), o = map.get(k); if (o === undefined) { map.set(k, i); continue; } if (N[o] * N[i] + N[o + 1] * N[i + 1] + N[o + 2] * N[i + 2] < 0.25) continue; const x = N[o] + N[i], y = N[o + 1] + N[i + 1], z = N[o + 2] + N[i + 2], q = Math.hypot(x, y, z) || 1; N[o] = N[i] = x / q; N[o + 1] = N[i + 1] = y / q; N[o + 2] = N[i + 2] = z / q; } }
    g.computeBoundingSphere(); return keep ? keep(g) : g;
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
export const place = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M.clone().compose(new THREE.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), new THREE.Vector3(s, s, s));

// ------------------------------------------------------------------ what grows. Local +z is away from the wall.
/** The great bell: three times the hero, leaning out over the way. */
export function giant(r) {
  const S = new Shape(), o = S.stem({ h: 3.75, r0: 0.4, r1: 0.23, dx: 0.35, dz: 0.75, seg: 12, rows: 10, foot: 1.75 });
  S.skirt({ x: o.x * 0.62, z: o.z * 0.62, y: 2.95 }, 0.3, 0.42, 0.45, '#8f86b8', 0.7);
  S.at(place(o.x, o.y - 0.12, o.z, 0.16, 0, -0.07)).cap({ R: 1.95, H: 1.05, droop: 0.42, rs: 0.22, seg: 32, rows: 9, power: 2.0, blades: 46, spots: 13, spotR: 0.21, r, deep: 0.2, wave: 0.035 });
  // two young ones at its foot
  S.at(null); for (const [x, z, h, R] of [[-0.62, 0.42, 1.15, 0.42], [0.58, 0.5, 0.7, 0.3]]) { const p = S.stem({ h, r0: 0.1, r1: 0.055, dx: x * 0.35, dz: 0.1, x, z, seg: 7, rows: 5 }); S.at(place(p.x, p.y - 0.03, p.z, 0.1, 0, -x * 0.2)).cap({ R, H: R * 0.75, droop: R * 0.2, rs: 0.05, seg: 14, rows: 5, blades: 14, spots: 3, spotR: 0.08, r }).at(null); }
  return S;
}
/** The umbrella: wide and flat, a lamp over the middle of a room. */
export function umbrella(r) {
  const S = new Shape(), o = S.stem({ h: 4.1, r0: 0.33, r1: 0.17, dx: 0.4, dz: -0.25, seg: 11, rows: 10, foot: 1.9, high: '#a59cc8' });
  S.at(place(o.x, o.y - 0.1, o.z, -0.05, 0, -0.08)).cap({ R: 2.25, H: 0.62, droop: 0.12, rs: 0.16, seg: 34, rows: 8, power: 1.5, blades: 60, spots: 8, spotR: 0.15, r, deep: 0.13, wave: 0.055, waves: 6, top: '#57408c' });
  S.at(null); const p = S.stem({ h: 0.85, r0: 0.09, r1: 0.05, dx: 0.12, dz: 0.15, x: 0.4, z: 0.25, seg: 7, rows: 5 }); S.at(place(p.x, p.y - 0.02, p.z)).cap({ R: 0.36, H: 0.2, droop: 0.04, rs: 0.05, seg: 14, rows: 4, blades: 14, r });
  return S.at(null);
}
/** Three or four together, knee to chest high. */
export function trio(r) {
  const S = new Shape(); for (const [x, z, h, R, k] of [[0.02, -0.05, 1.75, 0.62, 1.15], [-0.38, 0.2, 1.05, 0.46, 0.8], [0.4, 0.16, 0.72, 0.4, 0.62], [0.05, 0.42, 0.36, 0.22, 0.9]]) {
    const p = S.stem({ h, r0: 0.13 * h ** 0.5, r1: 0.06 * h ** 0.5, dx: x * 0.55, dz: 0.18 * h, x, z, seg: 8, rows: 6, foot: 1.6 });
    S.at(place(p.x, p.y - 0.03, p.z, 0.14, 0, -x * 0.3)).cap({ R, H: R * k, droop: R * 0.22, rs: 0.06, seg: 20, rows: 6, blades: 22, spots: h > 0.6 ? 6 : 0, spotR: 0.085, r, deep: 0.2 }).at(null);
  }
  return S;
}
/** Shelf fungus: steps up the wall. */
export function shelves(r) {
  const S = new Shape(), n = 8;
  for (let k = 0; k < n; k++) {
    const t = k / (n - 1), x = Math.sin(k * 1.35 + 0.4) * 0.62, y = 0.25 + t * 3.3, R = lerp(1.18, 0.62, t) * (0.9 + r() * 0.22), T = 0.17 + R * 0.17, z = -0.62, sq = 0.84, b = [0.075, 0.05, 0.16];
    const at = (u, s) => { const e = 1 + 0.06 * Math.sin(s * 5 + k); return [x + Math.sin(s) * R * u * e, z + Math.cos(s) * R * u * e * sq]; }, arc = Math.PI * 1.16, seg = 15, rows = 5, i0 = S.n;
    for (let q = 0; q <= rows; q++) for (let s = 0; s <= seg; s++) { const u = q / rows, a = -arc / 2 + s / seg * arc, [X, Z] = at(u, a), band = 0.5 + 0.5 * Math.sin(u * 19); S.vert(X, y + T * (1 - u ** 2.4) + 0.03 * Math.sin(a * 5 + k) * u, Z, mix3([0.10, 0.06, 0.2], [0.42, 0.34, 0.62], u * u * 0.7 + band * 0.18), [0.03 + 0.7 * u ** 14, 0.5 * (1 - u), 0.7]); }
    for (let q = 0; q < rows; q++) for (let s = 0; s < seg; s++) { const a = i0 + q * (seg + 1) + s; S.quad(a, a + seg + 1, a + seg + 2, a + 1); }
    const i1 = S.n; for (let q = 0; q <= 2; q++) for (let s = 0; s <= seg; s++) { const u = 1 - q / 2, a = -arc / 2 + s / seg * arc, [X, Z] = at(u * 0.985, a); S.vert(X, y - 0.025 - (1 - u) * T * 1.1 + 0.03 * Math.sin(a * 5 + k) * u, Z, [0.5, 0.5, 0.6], [lerp(0.8, 0.3, q / 2), 0, 1]); }
    for (let q = 0; q < 2; q++) for (let s = 0; s < seg; s++) { const a = i1 + q * (seg + 1) + s; S.quad(a, a + seg + 1, a + seg + 2, a + 1); }
  }
  return S;
}
/** Coral fungus: a hot little bush of antlers. */
export function coral(r) {
  const S = new Shape(), grow = (p, d, len, R, k) => {
    const pts = [p]; for (let i = 1; i <= 3; i++) { const q = pts[i - 1]; d = [d[0] * 0.86 + (r() - 0.5) * 0.25, d[1] + 0.1, d[2] * 0.86 + (r() - 0.5) * 0.25]; const l = Math.hypot(...d); pts.push([q[0] + d[0] / l * len / 3, q[1] + d[1] / l * len / 3, q[2] + d[2] / l * len / 3]); }
    const g0 = 0.12 + (3 - k) * 0.12; S.limb(pts, R, R * 0.66, '#b87a90', t => [g0 + t * (k ? 0.16 : 1.25), 1, 1], k > 1 ? 7 : 5, '#5a3560');
    if (!k) { const e = pts[3]; S.drop(e[0], e[1] - R * 0.5, e[2], R * 1.15, 1.3, '#ffffff', [1.6, 1, 1], 5, 2); return; }
    const m = k > 1 ? 3 : 2, a0 = r() * TAU; for (let i = 0; i < m; i++) { const a = a0 + i / m * TAU + r(); grow(pts[3], [Math.cos(a) * 0.75, 0.75, Math.sin(a) * 0.75], len * (0.62 + r() * 0.2), R * 0.66, k - 1); }
  };
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + r(); grow([Math.cos(a) * 0.16, -0.05, Math.sin(a) * 0.16], [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55], 0.62, 0.085, 2); }
  return S;
}
/** Puffballs about to go off: glowing skins with a mouth. */
export function puffs(r) {
  const S = new Shape(); for (const [x, z, R] of [[0, 0, 0.44], [0.42, 0.16, 0.28], [-0.32, 0.3, 0.24], [-0.24, -0.34, 0.19], [0.24, 0.46, 0.13]])
    S.tube(9, 14, t => { const a = t * Math.PI * 0.94; return { x, z, y: R * 0.9 - Math.cos(a) * R * -1 + (t < 0.12 ? (0.12 - t) * R * -1.4 : 0), r: Math.sin(a) * R + (t < 0.03 ? R * 0.13 : 0) }; }, t => mix3([0.3, 0.2, 0.36], [0.13, 0.08, 0.22], t), t => [t < 0.1 ? 1.2 : 0.26 * Math.pow(1 - t, 1.6) + 0.03, 1, 0.8], { lobe: (t, q) => 1 + 0.05 * Math.sin(q * 7) * Math.sin(t * Math.PI), flip: true });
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
/** The lair's heart: a column of grown-together stalks from floor to roof with a stair of shelves winding up it. */
export function pillar(r) {
  const S = new Shape(), H = 8.2, tw = 1.5;
  for (let k = 0; k < 7; k++) { const a0 = k / 7 * TAU, pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = a0 + t * tw * (k % 2 ? 1 : 1.25), R = 0.5 + 0.55 * Math.pow(1 - t, 5) + 0.5 * Math.pow(t, 4) + 0.07 * Math.sin(t * 9 + k); pts.push([Math.cos(a) * R, -0.1 + t * H, Math.sin(a) * R]); } S.limb(pts, 0.34, 0.2, '#6a5c98', t => [0.06 + 0.1 * Math.sin(t * 20 + k) ** 2, 0, 0.55], 8, '#241c3c'); }
  for (let k = 0; k < 15; k++) { const a = k * 0.83, y = 0.7 + k * 0.42, R = 0.68 - k * 0.012; S.at(place(Math.cos(a) * 0.52, y, Math.sin(a) * 0.52, 0, 0, 0)).cap({ R, H: 0.2, droop: 0.05, rs: 0.1, seg: 18, rows: 4, blades: 22, r, deep: 0.16, power: 1.7, accent: k % 4 === 3 ? 1 : 0, top: '#4a357c', rimGlow: 0.9 }); }
  return S.at(null);
}
/** The stalk of the mother: a trunk that leaves the wall and leans over the hall to the middle of her cap. len, top: how far, how high. */
export function motherStem(r, len, top) {
  const S = new Shape(), at = t => { const y = -0.2 + (top + 0.2) * Math.sin(Math.min(1, t * 1.02) * Math.PI / 2), z = len * Math.pow(t, 2.1); return [0.5 * Math.sin(t * 4), y, z]; };
  const strands = 15; for (let k = 0; k < strands; k++) { const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18, p = at(t), a = k / strands * TAU + t * 2.2, R = 1.25 + 1.0 * Math.pow(1 - t, 5) + 2.2 * Math.pow(t, 7), tilt = smooth(0.1, 0.8, t) * 1.15; const u = Math.cos(a) * R, v = Math.sin(a) * R; pts.push([p[0] + u, p[1] + v * Math.sin(tilt), p[2] + v * Math.cos(tilt)]); } S.limb(pts, 0.56, 0.34, k % 3 ? '#6e6298' : '#8a7eb4', t => [0.02 + 0.10 * Math.sin(t * 22 + k * 2) ** 6 + 0.35 * smooth(0.78, 1, t), 0, 0.5], 10, '#2a2244'); }
  for (let k = 0; k < 14; k++) { const pts = []; for (let i = 0; i <= 26; i++) { const t = i / 26, p = at(t), a = k / 14 * TAU - t * 3.4, R = 1.72 + 1.15 * Math.pow(1 - t, 5) + 2.3 * Math.pow(t, 7) + 0.08 * Math.sin(t * 30 + k), tilt = smooth(0.1, 0.8, t) * 1.15, u = Math.cos(a) * R, v = Math.sin(a) * R; pts.push([p[0] + u, p[1] + v * Math.sin(tilt), p[2] + v * Math.cos(tilt)]); } S.limb(pts, 0.13, 0.07, '#a99cd4', t => [0.05 + 0.4 * Math.sin(t * 18 + k * 2.4) ** 12, 0, 0.5], 6, '#4a3c70'); }
  for (let k = 0; k < 9; k++) { const a = -1.3 + k * 0.33 + r() * 0.2, y = 0.5 + r() * 3.4; S.at(place(Math.sin(a) * 1.75, y, Math.cos(a) * 1.75 + len * 0.02)).cap({ R: 0.5 + r() * 0.35, H: 0.2, droop: 0.05, rs: 0.1, seg: 16, rows: 4, blades: 18, r, accent: k % 2, rimGlow: 1 }); }
  return S.at(null);
}
/** A little one: they light when you come near. */
export function tiny(r, k) {
  const S = new Shape(); if (k === 1) { for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.4, h = 0.16 + r() * 0.2, x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1, p = S.stem({ h, r0: 0.018, r1: 0.01, x, z, dx: x * 0.5, dz: z * 0.5, seg: 3, rows: 1 }); S.at(place(p.x, p.y, p.z)).cap({ R: 0.055, H: 0.075, droop: 0.015, rs: 0.01, seg: 5, rows: 2, blades: 0, inner: 1, r, skinGlow: 0.8, rimGlow: 0.5 }).at(null); } return S; }
  for (const [x, z, h, R] of [[0, 0, 0.3, 0.13], [0.13, 0.08, 0.17, 0.085]]) { const p = S.stem({ h, r0: 0.03, r1: 0.017, x, z, dx: 0.03, seg: 4, rows: 1 }); S.at(place(p.x, p.y - 0.01, p.z, 0.1)).cap({ R, H: R * 0.7, droop: R * 0.2, rs: 0.02, seg: 7, rows: 2, blades: 0, inner: 1, r, skinGlow: 0.55, rimGlow: 0.8 }).at(null); }
  return S;
}
/** Spore cups. */
export function pod(r) {
  const S = new Shape(); for (const [x, z, h] of [[0, 0, 0.2], [0.11, 0.05, 0.12]]) { const p = S.stem({ h, r0: 0.02, r1: 0.013, x, z, dx: x * 0.4, seg: 5, rows: 2 }), R = h * 0.42; S.tube(3, 7, t => { const a = t * Math.PI * 0.8 + 0.35; return { x: p.x, z: p.z, y: p.y + R * 0.7 + Math.cos(a) * R, r: Math.sin(a) * R * 0.92 }; }, () => [0.45, 0.35, 0.5], t => [0.75 - t * 0.5, 1, 1], { flip: true }); S.drop(p.x, p.y + R * 1.2, p.z, R * 0.42, 0.9, '#ffffff', [1.5, 1, 1], 6, 2); }
  return S;
}
/** A veil of threads, 0 at the top and hanging down; drops of light sit on them. */
export function threads(r, n, w, L, depth = 0.2) {
  const S = new Shape(); for (let k = 0; k < n; k++) { const x = (k / (n - 1) - 0.5) * w + (r() - 0.5) * 0.1, z = (r() - 0.5) * depth, l = L * (0.45 + 0.55 * r()) * (0.72 + 0.28 * Math.sin(k / (n - 1) * Math.PI)), pts = []; for (let i = 0; i <= 3; i++) { const t = i / 3; pts.push([x + 0.05 * Math.sin(t * 5 + k), 0.25 - t * l, z]); } S.strand(pts, t => 0.022 * (1 - t * 0.5), '#8a9cc0', t => [0.3 + 0.35 * t, k % 5 === 2 ? 1 : 0, 1]); const m = 1 + (r() * 2.4 | 0); for (let i = 0; i < m; i++) { const t = i ? 0.25 + r() * 0.65 : 1, y = 0.25 - t * l; S.drop(x + 0.05 * Math.sin(t * 5 + k), y, z, 0.03 + r() * 0.02, 1.3, '#ffffff', [2.2, k % 5 === 2 ? 1 : 0, 1], 4, 1); S.drop(x + 0.05 * Math.sin(t * 5 + k), y, z, 0.034, -0.9, '#ffffff', [2.2, k % 5 === 2 ? 1 : 0, 1], 4, 1); } }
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

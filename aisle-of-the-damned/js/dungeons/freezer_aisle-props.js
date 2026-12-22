// The things that stand in the Freezer Aisle, built in code. Every shape is { geometry } with vertex colours; the
// material reads them: dark blue is ice (it shows what is in it), anything pale or coloured is snow, steel, card or cloth.
import * as THREE from 'three';
import { rng } from '../rng.js';
import { HELD } from './freezer_aisle-held.js';

export const INK = { ice: '#1d4f7c', tip: '#2f7fa0', core: '#123a60', snow: '#c9dcf4', shade: '#93b1dc', steel: '#7d8fa3', dark: '#1a2634', white: '#d5dde4', red: '#b8352c', orange: '#d87f2a', green: '#4f9a4a', yellow: '#e0b43c', wood: '#7a5230' };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), W = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), C2 = new THREE.Color();
const mat = ({ x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1, sx = 1, sy = 1, sz = 1 } = {}) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), W.set(s * sx, s * sy, s * sz));

/** Collects shapes into one geometry. */
export class Shape {
  constructor(seed = 1) { this.p = []; this.n = []; this.c = []; this.u = []; this.r = rng(seed); }
  /** g: a geometry (smooth unless flat), color: a hex or (x, y, z, out Color) => void in its own space, at: where. */
  add(g, color, at, flat = false) {
    if (flat || g.index) { const k = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g; if (flat) k.computeVertexNormals(); if (k !== g) g.dispose(); g = k; }
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (typeof color === 'string') C.set(color);
    const m = mat(at).clone(), nm = new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      if (typeof color === 'function') color(p.getX(i), p.getY(i), p.getZ(i), C); V.fromBufferAttribute(p, i).applyMatrix4(m); W.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.p.push(V.x, V.y, V.z); this.n.push(W.x, W.y, W.z); this.c.push(C.r, C.g, C.b); this.u.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    g.dispose(); return this;
  }
  /** A box with chamfered edges. */
  box(sx, sy, sz, color, at, b = 0.03) {
    b = Math.min(b, sx * 0.3, sy * 0.3, sz * 0.3); const s = new THREE.Shape(), w = sx / 2 - b, h = sy / 2 - b; s.moveTo(-w, -h - b); s.lineTo(w, -h - b); s.lineTo(w + b, -h); s.lineTo(w + b, h); s.lineTo(w, h + b); s.lineTo(-w, h + b); s.lineTo(-w - b, h); s.lineTo(-w - b, -h); s.closePath();
    if (b < 0.008) return this.add(new THREE.BoxGeometry(sx, sy, sz), color, at, true);
    return this.add(new THREE.ExtrudeGeometry(s, { depth: sz - b * 2, bevelEnabled: true, bevelSegments: 1, bevelSize: 0, bevelThickness: 0, steps: 1 }).translate(0, 0, -sz / 2 + b), color, at, true);
  }
  rod(a, b, r, color, seg = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); return this.add(new THREE.CylinderGeometry(r, r, l, seg, 1), color, { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx: e.x, ry: e.y, rz: e.z }); }
  ball(x, y, z, rx, ry, rz, color, det = 2, rough = 0) { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position; if (rough) { const o = this.r() * 9; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + rough * (Math.sin(a * 4.1 + o) * Math.cos(c * 3.7 + o * 2) + 0.5 * Math.sin(b * 7 + a * 5 + o)); p.setXYZ(i, a * k, b * k, c * k); } g.computeVertexNormals(); } return this.add(g, color, { x, y, z, sx: rx, sy: ry, sz: rz }); }
  /** A spike of ice, grown drip on drip. down: it hangs. Rings of old meltwater, flutes, a lean, a foot of snow or a broad root. */
  spike({ x = 0, y = 0, z = 0, h = 2, r = 0.4, seg = 9, rows = 12, lean = 0.12, down = false, ring = 0.13, foot = 1.5, snow = !down, pow = 0.85, blunt = 0.06, tip = INK.tip }) {
    const R = this.r, a0 = R() * 6.283, la = R() * 6.283, lobes = 3 + Math.floor(R() * 2), ph = R() * 9, pos = [], col = [], idx = [], A = new THREE.Color(INK.ice), B = new THREE.Color(tip), S = new THREE.Color(INK.snow), D = new THREE.Color(INK.core);
    for (let q = 0; q <= rows; q++) {
      const t = q / rows, rr = r * (Math.pow(1 - t, pow) * (1 - blunt) + blunt * (1 - t * 0.7)) * (1 + (foot - 1) * Math.pow(1 - t, 7)) * (1 + ring * Math.sin(t * h * 5.5 + ph) * (1 - t * 0.5) + ring * 0.5 * Math.sin(t * h * 13 + ph * 2)), bend = lean * h * t * t;
      for (let i = 0; i < seg; i++) { const a = a0 + i / seg * 6.283, k = 1 + 0.13 * Math.sin(a * lobes + ph + t * 1.4) + (R() - 0.5) * 0.06, Y = (down ? -1 : 1) * t * h; pos.push(x + Math.cos(a) * rr * k + Math.cos(la) * bend, y + Y, z + Math.sin(a) * rr * k + Math.sin(la) * bend); C.copy(D).lerp(A, Math.min(1, t * 3)).lerp(B, t * t); if (snow) C.lerp(S, Math.max(0, 1 - t * h / 0.22)); col.push(C.r, C.g, C.b); }
    }
    pos.push(x + Math.cos(la) * lean * h, y + (down ? -1 : 1) * h * 1.02, z + Math.sin(la) * lean * h); col.push(B.r, B.g, B.b); const top = rows * seg + seg;
    for (let q = 0; q < rows; q++) for (let i = 0; i < seg; i++) { const a = q * seg + i, b = q * seg + (i + 1) % seg, c = a + seg, d = b + seg; if (down) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    for (let i = 0; i < seg; i++) { const a = rows * seg + i, b = rows * seg + (i + 1) % seg; if (down) idx.push(a, b, top); else idx.push(a, top, b); }
    return this.raw(pos, idx, col);
  }
  raw(pos, idx, col) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal; for (const i of idx) { this.p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); this.n.push(n.getX(i), n.getY(i), n.getZ(i)); this.c.push(col[i * 3], col[i * 3 + 1], col[i * 3 + 2]); this.u.push(0, 0); } g.dispose(); return this; }
  /** A six-sided crystal, flat faces, a cut point. */
  shard({ x = 0, y = 0, z = 0, h = 1.4, r = 0.2, rx = 0, rz = 0, ry = 0, color = INK.ice, tip = INK.tip }) {
    const g = new THREE.CylinderGeometry(r * 0.86, r, h * 0.78, 6, 1).translate(0, h * 0.39, 0).toNonIndexed(), k = new THREE.ConeGeometry(r * 0.86, h * 0.24, 6, 1).translate((this.r() - 0.5) * r * 0.5, h * 0.9, 0).toNonIndexed(); C2.set(tip); const base = new THREE.Color(color);
    const paint = (a, b, c, o) => o.copy(base).lerp(C2, Math.max(0, b / h) ** 2); this.add(g, paint, { x, y, z, rx, ry, rz }, true); return this.add(k, paint, { x, y, z, rx, ry, rz }, true);
  }
  /** A low heap of snow. */
  mound(x, z, rx, rz, h, y = -0.03, seg = 13) { const g = new THREE.SphereGeometry(1, seg, 4, 0, 6.2832, 0, 1.5708), p = g.attributes.position, o = this.r() * 9; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + 0.12 * Math.sin(a * 5 + o) * Math.cos(c * 4 + o); p.setXYZ(i, a * k, Math.pow(Math.max(0, b), 1.35) - (b < 0.02 ? 0.12 : 0), c * k); } g.computeVertexNormals(); const s = new THREE.Color(INK.snow), d = new THREE.Color(INK.shade); return this.add(g, (a, b, c, out) => out.copy(d).lerp(s, b), { x, y, z, sx: rx, sy: h, sz: rz }); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); return g; }
}
const sign = (w, h, cell, at) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (cell[0] + 0.01 + u.getX(i) * 0.98) / 2, 1 - (cell[1] + 1 - (0.01 + u.getY(i) * 0.98)) / 2); g.applyMatrix4(mat(at)); g.deleteAttribute('color'); return g; };
export { sign };

export function stalagmites(seed) { const s = new Shape(seed), k = seed % 2; s.spike({ h: k ? 1.75 : 1.15, r: 0.33, seg: 9, rows: 10, lean: 0.08 }); s.spike({ x: 0.34, z: 0.16, h: k ? 0.85 : 1.6, r: k ? 0.19 : 0.24, rows: 8, seg: 8, lean: 0.12 }); s.spike({ x: -0.24, z: 0.3, h: 0.45, r: 0.16, rows: 6, seg: 7 }); s.mound(0.05, 0.08, 0.86, 0.74, 0.2); return s.geometry(); }
// The big ones, against the walls: as tall as the walls are, with young round their feet
export function giant(seed) { const s = new Shape(seed), r = s.r; s.spike({ h: 3.9, r: 0.72, seg: 15, rows: 24, lean: 0.05, foot: 1.5, ring: 0.1, pow: 0.8 }); s.spike({ x: 0.72, z: 0.14, h: 2.3, r: 0.4, seg: 11, rows: 15, lean: 0.07, foot: 1.5 }); s.spike({ x: -0.66, z: 0.3, h: 1.5, r: 0.32, seg: 9, rows: 11, lean: 0.1 }); for (let i = 0; i < 4; i++) { const a = 0.3 + i * 0.8, d = 0.9 + r() * 0.25; s.spike({ x: Math.cos(a) * d, z: Math.sin(a) * d * 0.8, h: 0.35 + r() * 0.6, r: 0.13 + r() * 0.07, seg: 7, rows: 6, lean: 0.15 }); } s.mound(0, 0.1, 1.55, 1.25, 0.3, -0.03, 18); return s.geometry(); }
// Two that have met. It is 4.2 m tall (the walls' height); what goes on up to the roof is a second piece the classic camera does not see.
export function column(seed) {
  const s = new Shape(seed), r = s.r, H = 4.25, seg = 20, rows = 22, pos = [], col = [], idx = [], ph = r() * 9, A = new THREE.Color(INK.ice), B = new THREE.Color(INK.tip), S = new THREE.Color(INK.snow), D = new THREE.Color(INK.core);
  for (let q = 0; q <= rows; q++) { const t = q / rows, y = t * (H + 0.2) - 0.2, waist = 0.24 + 0.34 * Math.pow(Math.abs(t - 0.56) * (t > 0.56 ? 1.7 : 1.9), 1.7) + 0.16 * Math.pow(1 - t, 8); for (let i = 0; i < seg; i++) { const a = i / seg * 6.283, k = 1 + 0.17 * Math.sin(a * 4 + ph + Math.sin(t * 3) * 0.5) + 0.08 * Math.sin(a * 9 + ph * 2) + 0.07 * Math.sin(y * 6.5 + ph) + 0.04 * Math.sin(y * 15); pos.push(Math.cos(a) * waist * k + Math.sin(t * 2.6 + ph) * 0.07, y, Math.sin(a) * waist * k); C.copy(D).lerp(A, Math.min(1, t * 4)).lerp(B, 1 - Math.min(1, Math.abs(t - 0.56) * 3)); C.lerp(S, Math.max(0, 1 - Math.max(0, y) / 0.35)); col.push(C.r, C.g, C.b); } }
  for (let q = 0; q < rows; q++) for (let i = 0; i < seg; i++) { const a = q * seg + i, b = q * seg + (i + 1) % seg; idx.push(a, a + seg, b, b, a + seg, b + seg); }
  s.raw(pos, idx, col); s.spike({ x: 0.5, z: 0.12, h: 1.15, r: 0.2, rows: 9, seg: 8 }); s.spike({ x: -0.36, z: 0.34, h: 0.7, r: 0.17, rows: 7, seg: 7 }); for (const [x, z, h] of [[0.4, 0.24, 1.2], [-0.44, 0.2, 0.9], [0.1, 0.5, 0.75], [-0.2, -0.42, 1]]) s.spike({ x, z, y: H, h, r: 0.13, rows: 7, seg: 7, down: true, lean: 0.02, foot: 1.7 });
  s.mound(0, 0.05, 1.3, 1.15, 0.34, -0.03, 20); return s.geometry();
}
// One that has a way to go yet: stands in the open, so it is a spire and not a wall
export function spire(seed) { const s = new Shape(seed); s.spike({ h: 2.9, r: 0.46, seg: 13, rows: 22, lean: 0.05, foot: 1.4, pow: 0.75 }); for (const [x, z, h, r] of [[0.46, 0.2, 1.3, 0.22], [-0.36, 0.42, 0.9, 0.2], [-0.4, -0.3, 1.6, 0.21], [0.3, -0.44, 0.6, 0.16]]) s.spike({ x, z, h, r, seg: 8, rows: 9, lean: 0.12 }); s.mound(0, 0.05, 1.15, 1.1, 0.24, -0.03, 16); return s.geometry(); }
export function columnTop() { const s = new Shape(5), p = [[0.52, -0.1], [0.6, 0.35], [0.8, 0.8], [1.3, 1.5]].map(q => new THREE.Vector2(...q)); s.add(new THREE.LatheGeometry(p, 14), INK.ice); return s.geometry(); }
// Icicles in a clump, hanging. y 0 is the roof.
export function hanging(seed, h = 2.2, n = 5) { const s = new Shape(seed), r = s.r; s.spike({ h, r: 0.2 + h * 0.07, seg: 8, rows: 9, down: true, lean: 0.03, foot: 2 }); for (let i = 1; i < n; i++) { const a = r() * 6.283, d = 0.3 + r() * 0.5; s.spike({ x: Math.cos(a) * d, z: Math.sin(a) * d, h: h * (0.25 + r() * 0.45), r: 0.09 + r() * 0.1, seg: 6, rows: 5, down: true, lean: 0.03, foot: 1.9 }); } return s.geometry(); }
// A fringe 1 m wide: the edge of a wall top or of the chasm.
export function fringe(seed, k = 1) { const s = new Shape(seed), r = s.r; for (let i = 0; i < 5; i++) s.spike({ x: -0.42 + i * 0.21 + (r() - 0.5) * 0.12, z: (r() - 0.5) * 0.12, y: 0.06, h: (0.22 + r() * r() * 1.1) * k, r: 0.05 + r() * 0.045, seg: 4, rows: 3, down: true, lean: 0.02, foot: 1.8, ring: 0.08 }); return s.geometry(); }
// Water that froze as it fell: ropes of ice side by side. Its back is against the wall (z 0), it reaches from top down to low.
export function curtain(seed, wide = 1.1, top = 4.05, low = 0, n = 10, fat = 1) {
  const s = new Shape(seed), r = s.r, H = top - low;
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, h = H * (1 - Math.abs(t) * 0.35 * r()) * (r() < 0.25 ? 0.6 : 1); s.spike({ x: t * wide + (r() - 0.5) * 0.22 * fat, y: top - r() * 0.12, z: 0.05 + (1 - t * t) * 0.16 * fat + r() * 0.16 * fat, h, r: (0.17 + r() * 0.2) * fat, seg: 7, rows: Math.round(5 + H * 1.1), down: true, lean: 0.015, foot: 1.35, ring: 0.045 + r() * 0.05, pow: 0.36 + r() * 0.3, blunt: 0.16 }); }
  for (const q of [-0.62, 0.05, 0.6]) s.mound(q * wide, -0.42 * fat, wide * 0.62, 0.62 * fat, 0.5 + r() * 0.25, top - 0.42); if (low === 0) s.mound(0, 0.12, wide * 1.15, 0.5, 0.28); return s.geometry();
}
export function shards(seed, big = 1) { const s = new Shape(seed), r = s.r; s.shard({ h: 1.5 * big, r: 0.2 * big, rx: 0.1, rz: -0.12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + r() * 0.6, l = 0.35 + r() * 0.5; s.shard({ x: Math.cos(a) * 0.16 * big, z: Math.sin(a) * 0.16 * big, h: (0.5 + r() * 0.6) * big, r: (0.08 + r() * 0.08) * big, rx: Math.sin(a) * l, rz: -Math.cos(a) * l }); } s.mound(0, 0, 0.5 * big, 0.5 * big, 0.12); return s.geometry(); }
export function drift(seed) { const s = new Shape(seed); s.mound(0, 0, 1.25, 0.72, 0.42); s.mound(0.7, 0.22, 0.75, 0.5, 0.24); s.mound(-0.75, 0.16, 0.6, 0.46, 0.2); return s.geometry(); }
export function rubble(seed) { const s = new Shape(seed), r = s.r; for (let i = 0; i < 6; i++) { const g = new THREE.IcosahedronGeometry(1, 0), a = r() * 6.283, d = i ? 0.2 + r() * 0.5 : 0, q = i ? 0.06 + r() * 0.13 : 0.26; s.add(g, i % 3 ? INK.ice : INK.tip, { x: Math.cos(a) * d, y: q * 0.45, z: Math.sin(a) * d, rx: r() * 6, ry: r() * 6, sx: q * (0.8 + r() * 0.5), sy: q * 0.8, sz: q }, true); } s.mound(0.05, 0, 0.55, 0.42, 0.08); return s.geometry(); }
// Small goods on the floor: fish fingers, peas, a tub, a lolly. Bright enough to find, too few to clutter.
export function boxes(seed) {
  const s = new Shape(seed), r = s.r, kinds = [INK.orange, INK.green, INK.red, '#3f6fb4', INK.yellow];
  for (let i = 0; i < 4; i++) { const c = kinds[(seed + i * 2) % 5], a = r() * 6.283, d = i * 0.22, x = Math.cos(a) * d, z = Math.sin(a) * d, ry = r() * 6; if (i === 3) { s.add(new THREE.CylinderGeometry(0.12, 0.1, 0.15, 10), INK.white, { x, y: 0.09, z, ry }, false); s.add(new THREE.CylinderGeometry(0.128, 0.128, 0.035, 10), c, { x, y: 0.175, z }); continue; } const w = 0.34, h = i === 1 ? 0.24 : 0.085, y = h / 2 + (i === 2 ? 0.09 : 0); s.box(w, h, 0.23, c, { x, y, z, ry }, 0.012); s.box(w * 0.62, h * 1.02, 0.236, INK.white, { x, y, z, ry }, 0.004); s.box(w * 0.4, 0.012, 0.15, INK.yellow, { x, y: y + h / 2 + 0.003, z, ry: ry + 0.2 }, 0.001); }
  s.mound(0.1, -0.12, 0.5, 0.34, 0.1); return s.geometry();
}
// An upright freezer, two glass doors, the right one ajar. 1.5 wide, 0.8 deep, 2.35 tall; front is +z. Returns { body, glow, glass, sign }.
export function cabinet() {
  const b = new Shape(3), r = b.r, W2 = 0.76, H = 2.2, D = 0.4, frame = '#5d7186', side = '#33475c';
  for (const x of [-W2 + 0.05, W2 - 0.05]) b.box(0.1, H, D * 2, side, { x, y: H / 2, z: 0 }); b.box(W2 * 2, H, 0.08, side, { y: H / 2, z: -D + 0.04 }); b.box(W2 * 2 + 0.04, 0.3, D * 2 + 0.03, side, { y: 0.15 }); b.box(W2 * 2 + 0.08, 0.34, D * 2 + 0.1, frame, { y: H + 0.02, z: 0.02 }, 0.05);
  for (let i = 0; i < 9; i++) b.box(0.11, 0.028, 0.02, INK.dark, { x: -0.56 + i * 0.14, y: 0.16, z: D + 0.02 }, 0.004); b.box(0.06, H - 0.4, 0.06, frame, { y: H / 2 + 0.08, z: D - 0.02 });
  for (const y of [0.34, 0.78, 1.2, 1.62]) { b.box(W2 * 2 - 0.2, 0.03, D * 1.55, INK.steel, { y, z: -0.03 }, 0.006); let x = -W2 + 0.2; while (x < W2 - 0.2) { const w = 0.13 + r() * 0.13, h = 0.16 + r() * 0.17, c = r.pick([INK.orange, INK.green, INK.red, '#3f6fb4', INK.yellow, INK.white, '#c77aa0']); if (r() < 0.8) { b.box(w, h, 0.24, c, { x: x + w / 2, y: y + 0.02 + h / 2, z: 0.12 + r() * 0.08, ry: (r() - 0.5) * 0.25 }, 0.01); if (r() < 0.6) b.box(w * 0.7, h * 0.34, 0.246, INK.white, { x: x + w / 2, y: y + 0.03 + h * 0.6, z: 0.12 + 0.06 }, 0.003); } x += w + 0.03; } }
  const door = (g, hinge, open, fn) => { for (const f of fn) { const [w, h, d, c, x, y, z = 0] = f, a = open, X = hinge + Math.cos(a) * x, Z = D + 0.04 + Math.sin(a) * x + z; g.box(w, h, d, c, { x: X, y, z: Z, ry: -a }, 0.012); } };
  const rails = s => [[0.06, 1.74, 0.05, frame, s * 0.03, 1.18], [0.06, 1.74, 0.05, frame, s * 0.67, 1.18], [0.7, 0.07, 0.05, frame, s * 0.35, 0.34], [0.7, 0.07, 0.05, frame, s * 0.35, 2.02], [0.035, 0.6, 0.05, INK.white, s * 0.62, 1.2, 0.05]];
  door(b, -W2 + 0.02, 0, rails(1)); door(b, W2 - 0.02, Math.PI - 0.75, rails(1));
  for (const [x, h, q] of [[-0.6, 0.5, 0.06], [-0.35, 0.28, 0.045], [-0.1, 0.4, 0.05], [0.3, 0.22, 0.04], [0.55, 0.46, 0.055]]) b.spike({ x, y: H - 0.1, z: D + 0.08, h, r: q, seg: 6, rows: 5, down: true, foot: 1.6, lean: 0.02 });
  b.mound(0, 0, 0.8, 0.44, 0.24, H + 0.17); b.mound(-0.3, 0.52, 0.7, 0.3, 0.2); b.mound(0.85, 0.1, 0.4, 0.5, 0.35); b.mound(-0.88, 0, 0.35, 0.5, 0.5);
  const glow = new Shape(4); glow.box(W2 * 2 - 0.2, 1.74, 0.02, '#ffffff', { y: 1.18, z: -D + 0.1 }, 0.001); for (const x of [-W2 + 0.13, W2 - 0.13]) glow.box(0.035, 1.6, 0.05, '#ffffff', { x, y: 1.18, z: D - 0.12 }, 0.004);
  const glass = new Shape(5); door(glass, -W2 + 0.02, 0, [[0.62, 1.64, 0.02, '#2f7fa0', 0.35, 1.18]]); door(glass, W2 - 0.02, Math.PI - 0.75, [[0.62, 1.64, 0.02, '#2f7fa0', 0.35, 1.18]]);
  return { body: b.geometry(), glow: glow.geometry(), glass: glass.geometry(), sign: sign(0.86, 0.25, [0, 0], { y: H + 0.03, z: D + 0.09 }) };
}
// An ice cream chest with its lid shoved back, half full of snow. 1.6 wide, 0.85 deep.
export function chest() {
  const b = new Shape(9), r = b.r, H = 0.86; b.box(1.62, H - 0.12, 0.84, '#8fa3b6', { y: H / 2 + 0.05 }, 0.07); b.box(1.5, 0.1, 0.74, INK.dark, { y: 0.06 }); b.box(1.645, 0.2, 0.865, INK.red, { y: 0.42 }, 0.03); b.box(1.65, 0.03, 0.87, INK.yellow, { y: 0.55 }, 0.006);
  for (const [x, z, w, d] of [[0, 0.4, 1.66, 0.08], [0, -0.4, 1.66, 0.08], [-0.79, 0, 0.08, 0.8], [0.79, 0, 0.08, 0.8]]) b.box(w, 0.08, d, INK.white, { x, y: H + 0.02, z }, 0.02);
  for (let i = 0; i < 9; i++) { const c = [INK.red, INK.yellow, '#c77aa0', INK.green, '#3f6fb4'][i % 5], x = -0.62 + r() * 0.85, z = (r() - 0.5) * 0.5; if (i % 2) b.add(new THREE.CylinderGeometry(0.1, 0.085, 0.13, 9), c, { x, y: H - 0.02, z, rx: r() - 0.5, rz: r() - 0.5 }); else b.box(0.24, 0.07, 0.12, c, { x, y: H + 0.01, z, ry: r() * 6, rz: r() * 0.6 }, 0.01); }
  b.mound(-0.2, 0, 0.58, 0.32, 0.12, H - 0.06); b.mound(0.5, -0.05, 0.36, 0.34, 0.2, H + 0.07); b.mound(0, 0.42, 1.0, 0.3, 0.2); b.mound(-0.85, -0.1, 0.34, 0.5, 0.42);
  for (const [x, h] of [[-0.6, 0.34], [-0.4, 0.2], [0.1, 0.26], [0.45, 0.4], [0.66, 0.22]]) b.spike({ x, y: H - 0.02, z: 0.45, h, r: 0.04, seg: 6, rows: 5, down: true, lean: 0.02 });
  const g = new Shape(2); g.box(0.86, 0.025, 0.7, INK.tip, { x: 0.44, y: H + 0.075, z: 0 }, 0.006); return { body: b.geometry(), glass: g.geometry(), sign: sign(0.7, 0.3, [0, 0], { y: 0.42, z: 0.437 }) };
}
// Who is in the ice (freezer_aisle-held.js): the game's own people and beasts, posed and thinned
export function held(name, { s = 1, x = 0, y = 0, z = 0, ry = 0 } = {}) {
  const [n, , P, K, T] = HELD[name], b = t => { const q = atob(t), u = new Uint8Array(q.length); for (let i = 0; i < u.length; i++) u[i] = q.charCodeAt(i); return u; }, xyz = new Int16Array(b(P).buffer), rgb = b(K), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < n * 3; i++) { pos[i] = xyz[i] / 1000; col[i] = Math.pow(rgb[i] / 255, 2.2); } g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b(T).buffer), 1)); g.applyMatrix4(mat({ x, y, z, ry, s })); g.computeVertexNormals(); return g;
}
// A block of clear ice round something: swollen, slumped, wider at the foot, nothing about it square.
function block(seed, w, h, d) {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, o = seed * 1.7; const box = (v, k) => Math.sign(v) * Math.pow(Math.abs(v), k);
  for (let i = 0; i < p.count; i++) { let x = box(p.getX(i), 0.55), y = box(p.getY(i), 0.6), z = box(p.getZ(i), 0.55); const t = (y + 1) / 2, k = (1.16 - 0.34 * t) * (1 + 0.07 * Math.sin(t * 7 + o + x * 2.2) + 0.05 * Math.sin(z * 4.5 + x * 3.7 + o * 2) + 0.035 * Math.sin(t * 17 + x * 6 + z * 5)); p.setXYZ(i, x * w / 2 * k + 0.1 * Math.sin(t * 3 + o), Math.max(-0.05, t * h * (1 + 0.05 * Math.sin(x * 3 + o))), z * d / 2 * k); }
  const s = new Shape(seed); g.computeVertexNormals(); return s.add(mend(g), INK.tip).geometry();
}
// one normal for points that lie together (an icosphere comes in loose triangles)
function mend(g) { const p = g.attributes.position, n = g.attributes.normal, m = new Map(), key = i => Math.round(p.getX(i) * 500) + ',' + Math.round(p.getY(i) * 500) + ',' + Math.round(p.getZ(i) * 500); for (let i = 0; i < p.count; i++) { const k = key(i), v = m.get(k) || [0, 0, 0]; v[0] += n.getX(i); v[1] += n.getY(i); v[2] += n.getZ(i); m.set(k, v); } for (let i = 0; i < p.count; i++) { const v = m.get(key(i)), l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); } return g; }
export function frozenShopper(pose) { const s = new Shape(4 + pose); s.mound(0, 0.1, 1.15, 1.05, 0.3, -0.03, 18); s.mound(0.05, -0.02, 0.4, 0.34, 0.14, 2.12); s.mound(0.7, 0.35, 0.5, 0.42, 0.3); for (const [x, z, h, r] of [[-0.62, 0.28, 0.9, 0.17], [0.66, -0.1, 1.25, 0.2], [0.42, 0.56, 0.45, 0.12]]) s.spike({ x, z, h, r, seg: 8, rows: 8, lean: 0.1 }); return { inside: held(pose ? 'flee' : 'panic', { s: 1.02, y: 0.1, z: -0.05, ry: pose ? 0.7 : 0 }), snow: s.geometry(), ice: block(7 + pose, pose ? 1.5 : 1.35, 2.3, 1.2) }; }
export function frozenCart() { const s = new Shape(6), g = held('cart', { s: 1.05, y: 0.12 }); g.applyMatrix4(mat({ rz: 0.3, rx: -0.25, y: 0.1, ry: 0.5 })); g.computeVertexNormals(); s.mound(0, 0, 1.15, 1.05, 0.26, -0.03, 18); s.mound(0.05, 0, 0.45, 0.36, 0.12, 1.42); s.shard({ x: 0.7, z: 0.2, h: 0.8, r: 0.13, rz: -0.4 }); return { inside: g, snow: s.geometry(), ice: block(12, 1.5, 1.6, 1.25) }; }
// The lair: it went for whoever shut the door, and the glacier got there first. A face of clear ice 6 m wide that is part of
// the wall (its back is at z -2.05), the beast in it backlit, one hand already out.
export const FACE = { w: 3.35, h: 5.1 };
export function monolith() {
  const beast = held('yeti', { s: 1.72, x: 0.2, y: 0.12, z: -0.55, ry: 0.12 }), p = beast.attributes.position; let claw = [0, 0, -9]; for (let i = 0; i < p.count; i++) if (p.getZ(i) > claw[2]) claw = [p.getX(i), p.getY(i), p.getZ(i)];
  const grid = (nu, nv, f) => { const pos = [], uv = [], col = [], idx = [], c = new THREE.Color(INK.tip); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu * 2 - 1, v = j / nv; pos.push(...f(u, v)); uv.push(u, v); col.push(c.r, c.g, c.b); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  // the front: swollen, dished by meltwater, broken open where the hand comes through, and over at the top
  const skin = (u, v) => { const a = Math.abs(u), side = Math.pow(Math.max(0, 1 - Math.pow(a, 2.5)), 0.8), roof = v > 0.8 ? Math.pow((v - 0.8) / 0.2, 2) : 0; let x = FACE.w * u * (1 - 0.1 * v + 0.05 * Math.sin(v * 5 + 1)), y = FACE.h * (v - 0.06 * roof) * (1 - 0.12 * a * a), z = -2.3 + (claw[2] + 2.05) * side * (1 - 0.13 * v) * (1 - roof * 0.96) + 0.13 * Math.sin(x * 2.3 + Math.sin(y * 1.7) * 1.4) * side + 0.09 * Math.sin(y * 3.1 + x * 1.3) * side; const d = Math.hypot(x - claw[0], y - claw[1]); z -= 0.42 * Math.exp(-d * d * 5); return [x, y - 0.05, z]; };
  const back = grid(16, 12, (u, v) => { const [x, y, z] = skin(u, v); return [x * 0.97, y, Math.min(z - 0.3, -1.75 + 0.2 * Math.sin(x * 3 + y * 2))]; }), s = new Shape(8);
  s.mound(-0.4, 0.75, 3.0, 1.05, 0.4, -0.03, 20); s.mound(0.5, -1.0, 2.5, 0.9, 0.42, FACE.h - 0.42, 18); s.mound(2.3, 0.1, 1.1, 0.9, 0.62); s.mound(-2.5, 0, 1.1, 0.8, 0.55);
  for (const [x, z, h, r] of [[-2.9, -0.55, 3.1, 0.5], [-2.35, 0.15, 1.7, 0.32], [-3.3, -0.2, 1.2, 0.26], [2.95, -0.6, 2.6, 0.46], [2.5, 0.25, 1.2, 0.26], [1.7, 1.0, 0.55, 0.15], [-1.5, 1.15, 0.7, 0.17]]) s.spike({ x, z, h, r, seg: 11, rows: 14, lean: 0.06, foot: 1.5 });
  for (let i = 0; i < 9; i++) { const u = -0.75 + i * 0.19, q = skin(u, 0.86); s.spike({ x: q[0], y: q[1], z: q[2] - 0.05, h: 0.4 + s.r() * s.r() * 1.7, r: 0.09 + s.r() * 0.06, seg: 7, rows: 7, down: true, lean: 0.02, foot: 1.8 }); }
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, l = 0.22 + s.r() * 0.2; s.shard({ x: claw[0] + Math.cos(a) * 0.36, y: claw[1] + Math.sin(a) * 0.36, z: claw[2] - 0.52, h: l + 0.25, r: 0.07, rx: 1.2, rz: -Math.cos(a) * 0.7, ry: 0 }); s.shard({ x: claw[0] + (s.r() - 0.5) * 1.5, y: 0.1, z: claw[2] + 0.1 + s.r() * 0.5, h: 0.26, r: 0.07, rx: 1.4, ry: s.r() * 6 }); }
  return { inside: beast, back, ice: grid(34, 26, skin), snow: s.geometry(), claw };
}
// The side rooms: the one member of staff who never asked to go home.
export function snowman() {
  const b = new Shape(61); b.ball(0, 0.5, 0, 0.62, 0.56, 0.6, INK.snow, 3, 0.03); b.ball(0, 1.22, 0, 0.45, 0.42, 0.43, INK.snow, 3, 0.03); b.ball(0, 1.79, 0.01, 0.31, 0.3, 0.3, INK.snow, 3, 0.02);
  b.add(new THREE.ConeGeometry(0.06, 0.42, 7), INK.orange, { y: 1.78, z: 0.48, rx: Math.PI / 2 }); for (const x of [-0.11, 0.11]) b.ball(x, 1.89, 0.27, 0.036, 0.042, 0.03, INK.dark, 1); for (let i = -2; i < 3; i++) b.ball(i * 0.06, 1.64 + Math.abs(i) * 0.02, 0.28, 0.02, 0.02, 0.02, INK.dark, 0);
  b.box(0.5, 0.6, 0.03, '#1f5f57', { y: 1.02, z: 0.45, rx: -0.12 }, 0.02); b.rod([-0.24, 1.3, 0.42], [-0.16, 1.58, 0.2], 0.018, '#1f5f57'); b.rod([0.24, 1.3, 0.42], [0.16, 1.58, 0.2], 0.018, '#1f5f57');        // an apron
  b.add(new THREE.CylinderGeometry(0.25, 0.27, 0.16, 12), INK.red, { y: 2.06 }); b.box(0.42, 0.03, 0.24, INK.red, { y: 2.0, z: 0.3, rx: 0.12 }, 0.01); b.add(new THREE.TorusGeometry(0.33, 0.07, 6, 14), INK.yellow, { y: 1.55, rx: Math.PI / 2 }); b.box(0.13, 0.42, 0.06, INK.yellow, { x: 0.34, y: 1.36, z: 0.24, rz: 0.3 }, 0.02);
  const arm = x => { b.rod([x * 0.38, 1.3, 0.05], [x * 0.86, 1.56, 0.12], 0.026, INK.wood); b.rod([x * 0.86, 1.56, 0.12], [x * 0.98, 1.76, 0.12], 0.016, INK.wood); b.rod([x * 0.86, 1.56, 0.12], [x * 1.06, 1.6, 0.16], 0.016, INK.wood); }; arm(1); arm(-1);
  b.rod([1.0, 0.02, 0.2], [0.93, 1.75, 0.12], 0.022, INK.wood); b.box(0.42, 0.1, 0.1, INK.yellow, { x: 1.0, y: 0.1, z: 0.2 }, 0.02); b.mound(0, 0.05, 1.0, 0.85, 0.16); return { body: b.geometry(), sign: sign(0.3, 0.15, [1, 1], { x: 0, y: 1.14, z: 0.487, rx: -0.12 }) };
}
// The way in: the door of a walk-in cold store, set in the ice, frozen half open. Flush with the wall.
export function coldstore() {
  const b = new Shape(71), z = 0.08; b.box(2.7, 0.24, 0.34, '#40566c', { y: 2.72, z }, 0.05); for (const x of [-1.23, 1.23]) b.box(0.24, 2.7, 0.34, '#40566c', { x, y: 1.35, z }, 0.05); b.box(2.25, 0.06, 0.4, '#7f8d9b', { y: 0.03, z: 0.15 }, 0.02); b.box(2.24, 2.6, 0.04, '#050a12', { y: 1.3, z: -0.06 }, 0.01);
  const at = (x, y, dz) => ({ x: -1.12 + 0.989 * x + 0.148 * -dz, y, z: 0.16 + 0.148 * x + dz, ry: -0.149 });
  b.box(1.86, 2.5, 0.14, '#9fb1c0', at(0.96, 1.3, 0), 0.05); for (const y of [0.42, 1.3, 2.16]) b.box(1.7, 0.07, 0.17, '#74879a', at(0.96, y, 0.01), 0.02); b.box(0.08, 0.62, 0.12, INK.red, at(1.72, 1.35, 0.13), 0.03); b.box(0.2, 0.16, 0.1, INK.steel, at(1.72, 1.08, 0.09), 0.03);
  for (let i = 0; i < 9; i++) b.spike({ x: -1.15 + i * 0.29, y: 2.64, z: 0.24, h: 0.2 + b.r() * 0.7, r: 0.05, seg: 6, rows: 6, down: true, lean: 0.02, foot: 1.7 }); b.mound(0, 0.05, 1.5, 0.3, 0.2, 2.82); b.mound(-1.35, 0.2, 0.7, 0.55, 0.55); b.mound(1.35, 0.2, 0.6, 0.5, 0.4); b.mound(0.2, 0.3, 1.2, 0.35, 0.1);
  b.add(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 8), INK.steel, { x: 0, y: 3.12, z: 0.2, rx: 1.2 });
  const g = new Shape(2); g.box(0.36, 2.44, 0.02, '#ffffff', { x: 0.88, y: 1.32, z: 0 }, 0.001); g.ball(0, 3.08, 0.28, 0.1, 0.1, 0.1, '#ffffff', 1); return { body: b.geometry(), glow: g.geometry(), sign: sign(0.95, 0.48, [1, 0], at(0.9, 1.72, 0.085)) };
}
// The boss's seat, built out of the aisle itself: chest freezers for steps, cabinets for arms, their doors for a back, and
// behind it a crown of ice that goes up into the dark. About 7 m wide and 8 m tall; its back is against the wall.
export function throne() {
  const b = new Shape(81), g = new Shape(2), glass = new Shape(5), r = b.r, steel = '#4d637a', side = '#2c3f54';
  // steps: two open chests, one on the other, with the goods still in and snow over them
  const chestAt = (y, z, w, h, d, band) => { b.box(w, h, d, '#90a4b7', { y: y + h / 2, z }, 0.09); b.box(w + 0.03, h * 0.3, d + 0.03, band, { y: y + h * 0.42, z }, 0.03); b.box(w + 0.06, 0.09, d + 0.06, INK.white, { y: y + h - 0.02, z }, 0.03); for (let i = 0; i < w * 5; i++) { const x = (r() - 0.5) * (w - 0.5), c = r.pick([INK.orange, INK.green, INK.red, '#3f6fb4', INK.yellow, '#c77aa0']); b.box(0.3, 0.1, 0.2, c, { x, y: y + h + 0.03, z: z + d * 0.33 + (r() - 0.5) * 0.24, ry: r() * 6, rz: (r() - 0.5) * 0.5 }, 0.015); } for (let i = 0; i < w * 3.4; i++) b.spike({ x: -w / 2 + 0.15 + i / 3.4, y: y + h - 0.04, z: z + d / 2 + 0.05, h: 0.14 + r() * r() * 0.5, r: 0.045, seg: 6, rows: 4, down: true, lean: 0.02 }); };
  chestAt(0, 0.75, 4.3, 0.62, 2.3, INK.red); chestAt(0.55, 0.05, 3.1, 0.62, 2.0, '#2f6aa8');
  // the seat: a slab of old ice, frosted, cracked where he sits down
  b.box(1.85, 0.34, 1.35, INK.ice, { y: 1.42, z: 0.0 }, 0.12); b.mound(0, 0.05, 0.8, 0.55, 0.1, 1.56); for (let i = 0; i < 6; i++) b.box(0.5 + r() * 0.2, 0.02, 0.016, INK.white, { x: (r() - 0.5) * 1.2, y: 1.6, z: 0.35 + (r() - 0.5) * 0.3, ry: r() * 3 }, 0.001);
  // arms: cabinets cut down to size, their light still on
  for (const q of [-1, 1]) { b.box(0.62, 1.25, 1.55, side, { x: q * 1.28, y: 1.75, z: -0.05 }, 0.06); b.box(0.72, 0.16, 1.68, steel, { x: q * 1.28, y: 2.42, z: -0.03 }, 0.05); g.box(0.4, 0.85, 0.02, '#ffffff', { x: q * 1.28, y: 1.78, z: 0.74 }, 0.001); for (let i = 0; i < 3; i++) b.box(0.42, 0.03, 0.05, INK.steel, { x: q * 1.28, y: 1.48 + i * 0.3, z: 0.76 }, 0.004); b.mound(q * 1.28, -0.05, 0.42, 0.75, 0.2, 2.48); for (let i = 0; i < 4; i++) b.spike({ x: q * (1.05 + i * 0.15), y: 2.38, z: 0.82, h: 0.2 + r() * 0.5, r: 0.045, seg: 6, rows: 5, down: true, lean: 0.02 }); b.shard({ x: q * 1.28, y: 2.45, z: 0.55, h: 0.75, r: 0.14, rx: 0.2 }); }
  // the back: five freezer doors, fanned, lit from behind, the middle one tallest
  for (let i = -2; i <= 2; i++) { const a = -i * 0.2, X = i * 0.84, H = 3.3 - Math.abs(i) * 0.42, at = (x, y, z) => ({ x: X + x * Math.cos(a) - y * Math.sin(a), y: 1.5 + x * Math.sin(a) + y * Math.cos(a), z: -0.78 - Math.abs(i) * 0.05 + z, rz: a }), f = i % 2 ? '#7f93a8' : '#9fb1c2'; for (const q of [-1, 1]) b.box(0.09, H, 0.13, f, at(q * 0.39, H / 2, 0), 0.02); for (const y of [0.05, H - 0.05]) b.box(0.86, 0.12, 0.13, f, at(0, y, 0), 0.02); b.box(0.045, 0.7, 0.16, INK.white, at(i < 0 ? 0.28 : -0.28, H * 0.5, 0.09), 0.015); glass.box(0.72, H - 0.12, 0.03, INK.tip, at(0, H / 2, 0), 0.002); g.box(0.05, H - 0.4, 0.03, '#ffffff', at(0.3, H / 2, -0.12), 0.001); g.box(0.05, H - 0.4, 0.03, '#ffffff', at(-0.3, H / 2, -0.12), 0.001); b.box(0.74, H - 0.2, 0.05, '#0c2236', at(0, H / 2, -0.24), 0.004); for (let y = 0.5; y < H - 0.3; y += 0.62) b.box(0.7, 0.03, 0.14, INK.steel, at(0, y, -0.14), 0.004); }
  // the crown: three rows of great icicles, growing out of the wall and leaning over him
  for (let row = 0; row < 3; row++) { const n = [9, 8, 7][row]; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, mid = 1 - t * t, h = (3.4 + mid * 4.2) * (1 - row * 0.16) * (0.82 + r() * 0.3), k = new Shape(300 + row * 20 + i); k.spike({ h, r: 0.26 + mid * 0.15 + r() * 0.07, seg: 8, rows: 13, lean: 0.03, foot: 1.35, snow: false, pow: 0.72, ring: 0.07 }); const q = k.geometry(); b.add(q, (() => { const c = q.attributes.color; let j = 0; return (x, y, z, o) => o.setRGB(c.getX(j), c.getY(j), c.getZ(j++)); })(), { x: t * (2.5 + row * 0.35), y: 0.1, z: -1.15 - row * 0.42, rz: -t * (0.42 + row * 0.1), rx: 0.05 - row * 0.05 }); } }
  for (const q of [-1, 1]) { b.spike({ x: q * 2.75, z: 0.15, h: 2.5, r: 0.42, seg: 11, rows: 14, lean: 0.05 }); b.spike({ x: q * 2.4, z: 1.2, h: 1.1, r: 0.26, seg: 9, rows: 9 }); b.spike({ x: q * 3.2, z: -0.5, h: 3.6, r: 0.5, seg: 11, rows: 16, lean: 0.05 }); b.mound(q * 2.4, 0.7, 1.15, 1.1, 0.5, -0.03, 16); } b.mound(0, 1.7, 2.6, 0.8, 0.22, -0.03, 20); b.mound(-1.2, 1.0, 0.8, 0.6, 0.16, 0.6); b.mound(1.1, 0.6, 0.6, 0.4, 0.14, 1.14);
  return { body: b.geometry(), glow: g.geometry(), glass: glass.geometry(), sign: sign(1.25, 0.56, [0, 1], { y: 0.36, z: 1.93 }) };
}
export function titan(seed) { const s = new Shape(seed), r = s.r; s.spike({ h: 9.5, r: 1.22, seg: 17, rows: 34, lean: 0.035, foot: 1.35, ring: 0.075, pow: 0.82 }); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283 + r() * 0.5, d = 1.12 + r() * 0.3; s.spike({ x: Math.cos(a) * d, z: Math.sin(a) * d, h: 1.0 + r() * r() * 4, r: 0.26 + r() * 0.16, seg: 9, rows: 11, lean: 0.07 }); } s.mound(0, 0, 2.1, 2.0, 0.36, -0.03, 20); return s.geometry(); }
// What stands on the glacier's back, over the shop: a sign on its poles, the top of a shelf with the stock still on it, a cart nobody came back for
export function relicSign() { const s = new Shape(131); for (const x of [-0.62, 0.62]) s.rod([x, -0.5, 0], [x * 1.02, 1.25, 0.02], 0.045, '#6d8093', 6); s.box(1.7, 0.56, 0.12, '#24435f', { y: 0.95 }, 0.04); s.mound(0, 0, 0.8, 0.12, 0.1, 1.22); s.mound(0.1, 0.1, 1.2, 0.65, 0.3); for (let i = 0; i < 6; i++) s.spike({ x: -0.7 + i * 0.28, y: 0.69, z: 0.03, h: 0.12 + s.r() * 0.35, r: 0.035, seg: 5, rows: 3, down: true }); const q = sign(1.55, 0.44, [0, 0], { y: 0.95, z: 0.065 }); return { body: s.geometry(), sign: q }; }
export function relicShelf() { const s = new Shape(133), r = s.r; for (const y of [0.12, 0.62]) { s.box(2.3, 0.05, 0.62, INK.steel, { y, rz: 0.02 }, 0.012); for (let x = -1; x < 1;) { const w = 0.16 + r() * 0.14, h = 0.2 + r() * 0.18; if (r() < 0.75) { const c = r.pick([INK.orange, INK.green, INK.red, '#3f6fb4', INK.yellow, '#c77aa0']); s.box(w, h, 0.3, c, { x: x + w / 2, y: y + 0.03 + h / 2, z: 0.08, ry: (r() - 0.5) * 0.3 }, 0.012); s.box(w * 0.7, h * 0.35, 0.306, INK.white, { x: x + w / 2, y: y + 0.05 + h * 0.6, z: 0.08 }, 0.003); } x += w + 0.05; } } for (const x of [-1.13, 1.13]) s.box(0.06, 1.3, 0.66, '#5a6e82', { x, y: 0.45 }, 0.015); s.box(2.3, 1.1, 0.04, '#33475c', { y: 0.5, z: -0.3 }, 0.01); s.mound(0, 0, 1.2, 0.36, 0.14, 1.02); s.mound(-0.5, 0.35, 1.3, 0.6, 0.34); s.mound(0.9, 0.2, 0.7, 0.6, 0.46); return s.geometry(); }
export function relicIce() { const s = new Shape(135); s.spike({ h: 1.1, r: 0.3, seg: 9, rows: 9 }); s.spike({ x: 0.4, z: 0.2, h: 0.7, r: 0.2, seg: 8, rows: 7 }); s.spike({ x: -0.3, z: 0.35, h: 0.4, r: 0.17, seg: 7, rows: 5 }); s.shard({ x: 0.1, z: -0.4, h: 0.9, r: 0.13, rx: -0.4 }); s.mound(0, 0, 1.0, 0.9, 0.26); return s.geometry(); }
// The doors inside: a walk-in's steel frame grown over with ice, a sign, and strips of cold vinyl. x is across, w the clear width.
export function doorway(w, boss, seed) {
  const s = new Shape(seed), t = new Shape(seed + 1), r = s.r, h = boss ? 3.0 : 2.7, X = w / 2 + 0.02, steel = '#5a7086', fr = boss ? 0.42 : 0.32;
  for (const q of [-1, 1]) { s.box(fr, h, 0.5, steel, { x: q * X, y: h / 2 }, 0.06); s.box(fr * 0.5, h - 0.3, 0.54, '#2c3f54', { x: q * X, y: h / 2 }, 0.03); s.spike({ x: q * (X + 0.45), z: 0.3, h: 2.6, r: 0.42, seg: 11, rows: 14, lean: 0.03 }); s.spike({ x: q * (X + 0.5), z: -0.35, h: 3.2, r: 0.46, seg: 11, rows: 15, lean: 0.03 }); s.spike({ x: q * (X + 0.1), z: 0.5, h: 0.8, r: 0.2, seg: 8, rows: 8 }); s.spike({ x: q * (X + 0.12), z: -0.5, h: 1.0, r: 0.22, seg: 8, rows: 8 }); s.mound(q * (X + 0.3), 0, 0.75, 0.95, 0.42); }
  t.box(w + fr * 2 + 0.3, boss ? 0.72 : 0.55, 0.56, steel, { y: h + 0.25 }, 0.07); t.box(w + fr * 2 + 0.34, 0.07, 0.6, '#f3c53a', { y: h - 0.02 }, 0.01); const n = Math.round(w / 0.24); for (const z of [-0.3, 0.3]) for (let i = 0; i < n; i++) t.spike({ x: -w / 2 + (i + r()) / n * w, y: h - 0.02, z, h: 0.12 + r() * r() * 0.55, r: 0.04 + r() * 0.03, seg: 6, rows: 4, down: true, lean: 0.02 });
  t.mound(0, 0, w / 2 + 0.6, 0.4, 0.34, h + (boss ? 0.58 : 0.5), 18); if (boss) for (let i = -3; i <= 3; i++) t.spike({ x: i * w / 7, y: h + 0.5, z: -0.05, h: 1.9 - Math.abs(i) * 0.38, r: 0.2, seg: 9, rows: 9, lean: 0.03, snow: false });
  const cell = boss ? [1, 0] : [0, 1], a = sign(boss ? 1.3 : 0.95, boss ? 0.6 : 0.46, cell, { y: h + 0.25, z: 0.295 }), b = sign(boss ? 1.3 : 0.95, boss ? 0.6 : 0.46, cell, { y: h + 0.25, z: -0.295, ry: Math.PI });
  // strips: uv.x across the strip, uv.y 0 at the rail .. 1 at the floor, color.r its own number
  const pos = [], uv = [], col = [], idx = [], K = 7, N = Math.max(6, Math.round(w / 0.27)), wide = w / N * 1.18; for (let i = 0; i < N; i++) { const x = -w / 2 + (i + 0.5) / N * w, id = r(), z = i % 2 ? 0.02 : -0.02, long = h - 0.16 - r() * 0.12; for (let k = 0; k <= K; k++) for (const e of [-1, 1]) { pos.push(x + e * wide / 2, h - 0.05 - k / K * long, z); uv.push(e, k / K); col.push(id, x, 0); } for (let k = 0; k < K; k++) { const o = pos.length / 3 - (K + 1) * 2 + k * 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return { frame: s.geometry(), top: t.geometry(), signs: [a, b], strips: g };
}
export function lantern() {      // hangs from an iron hook driven into the ice; the flame is not the staff's idea of safe
  const b = new Shape(91); b.rod([0, 2.75, -0.1], [0, 2.82, 0.42], 0.025, INK.dark, 5); b.rod([0, 2.8, 0.4], [0, 2.62, 0.4], 0.01, INK.dark, 4); b.add(new THREE.ConeGeometry(0.17, 0.13, 6), '#3a3028', { y: 2.57, z: 0.4 }, true); b.add(new THREE.CylinderGeometry(0.13, 0.15, 0.05, 6), '#3a3028', { y: 2.18, z: 0.4 }, true); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; b.rod([Math.cos(a) * 0.125, 2.2, 0.4 + Math.sin(a) * 0.125], [Math.cos(a) * 0.12, 2.52, 0.4 + Math.sin(a) * 0.12], 0.011, '#3a3028', 4); } b.ball(0, 2.63, 0.4, 0.12, 0.05, 0.12, INK.snow, 1); b.spike({ x: 0.07, y: 2.17, z: 0.45, h: 0.16, r: 0.02, seg: 5, rows: 3, down: true }); b.spike({ x: 0, y: 2.8, z: 0.2, h: 0.22, r: 0.025, seg: 5, rows: 3, down: true });
  const g = new Shape(1); g.add(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 6), '#ffffff', { y: 2.36, z: 0.4 }, true); return { body: b.geometry(), glow: g.geometry() };
}

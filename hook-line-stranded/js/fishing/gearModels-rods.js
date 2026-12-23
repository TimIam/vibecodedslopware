// The eleven rods. Everything on a rod is merged per material into skinned meshes on one chain of bones, so the whole
// thing (blank, wraps, guides, line) bends together. Rod axis = Z, butt at +z, tip at -z, right hand at z = 0.
import * as THREE from 'three';
import { mat, clamp, mix, step } from './gearModels-mats.js';

const TAU = Math.PI * 2, BONE0 = -0.36, BONES = 22;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

export class Builder {
  constructor() { this.lists = new Map(); }
  list(m) { if (!this.lists.has(m)) this.lists.set(m, { p: [], n: [], u: [], c: [], s: [], i: [] }); return this.lists.get(m); }
  // surface of revolution along the rod. prof = [[z, r, shade?], ...] from butt to tip. opts.wob(theta, z) adds to r
  tube(m, prof, { seg = 20, wob, smooth = true, caps = true, tint = [1, 1, 1], cx, cy, v0 = 0 } = {}) {
    const L = this.list(m), rows = [];
    let pts = prof.map(a => [a[0], a[1], a[2] ?? 1]);
    if (caps) pts = [[pts[0][0], 0, pts[0][2]], ...pts, [pts[pts.length - 1][0], 0, pts[pts.length - 1][2]]];
    for (let k = 0; k < pts.length - 1; k++) { // sharp corners get their own vertices
      const [z0, r0, s0] = pts[k], [z1, r1, s1] = pts[k + 1], l = Math.hypot(z1 - z0, r1 - r0) || 1e-9;
      rows.push({ z: z0, r: r0, s: s0, nz: (r1 - r0) / l, nr: -(z1 - z0) / l, k }, { z: z1, r: r1, s: s1, nz: (r1 - r0) / l, nr: -(z1 - z0) / l, k });
    }
    if (smooth) for (let k = 1; k < rows.length - 1; k += 2) {
      const a = rows[k], b = rows[k + 1]; if (a.nz * b.nz + a.nr * b.nr > 0.72) { const nz = a.nz + b.nz, nr = a.nr + b.nr, l = Math.hypot(nz, nr); a.nz = b.nz = nz / l; a.nr = b.nr = nr / l; }
    }
    const base = L.p.length / 3; let run = v0;
    rows.forEach((w, k) => {
      if (k) run += Math.hypot(w.z - rows[k - 1].z, w.r - rows[k - 1].r);
      const ox = cx ? cx(w.z) : 0, oy = cy ? cy(w.z) : 0;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * TAU, ca = Math.cos(a), sa = Math.sin(a), d = wob && w.r > 0 ? wob(a, w.z) : 0;
        let nx = ca * w.nr, ny = sa * w.nr, nz = w.nz;
        if (d) { const e = 0.06, g = (wob(a + e, w.z) - wob(a - e, w.z)) / (2 * e * w.r); nx += sa * g * w.nr; ny -= ca * g * w.nr; const gz = (wob(a, w.z + 0.002) - wob(a, w.z - 0.002)) / 0.004; nz -= gz * w.nr; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; }
        L.p.push(ox + ca * (w.r + d), oy + sa * (w.r + d), w.z); L.n.push(nx, ny, nz); L.u.push(j / seg, run); L.s.push(w.z);
        const shade = w.s * (d ? clamp(1 + d * 60, 0.55, 1.15) : 1); L.c.push(tint[0] * shade, tint[1] * shade, tint[2] * shade);
      }
    });
    for (let k = 0; k < rows.length; k += 2) for (let j = 0; j < seg; j++) {
      const a = base + k * (seg + 1) + j, b = a + seg + 1; L.i.push(a, b, a + 1, b, b + 1, a + 1); }
    return this;
  }
  // any geometry, rigid on the rod at station z (or per-vertex stations when z is null)
  add(m, geo, z = null, tint = [1, 1, 1]) {
    const L = this.list(m), g = geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, base = L.p.length / 3;
    for (let k = 0; k < P.count; k++) {
      L.p.push(P.getX(k), P.getY(k), P.getZ(k)); L.n.push(N.getX(k), N.getY(k), N.getZ(k)); L.u.push(U ? U.getX(k) : 0, U ? U.getY(k) * 0.02 : 0); L.s.push(z ?? P.getZ(k));
      if (C) L.c.push(C.getX(k) * tint[0], C.getY(k) * tint[1], C.getZ(k) * tint[2]); else L.c.push(...tint);
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) L.i.push(base + g.index.getX(k)); else for (let k = 0; k < P.count; k++) L.i.push(base + k);
    geo.dispose(); return this;
  }
  build(joints) {
    const out = [], n = joints.length;
    for (const [m, L] of this.lists) {
      const g = new THREE.BufferGeometry(), c = L.s.length, si = new Uint16Array(c * 4), sw = new Float32Array(c * 4);
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(L.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(L.c, 3));
      for (let k = 0; k < c; k++) {
        const s = L.s[k]; let b = 0; while (b < n - 1 && s < joints[b + 1]) b++;
        const z0 = joints[b], z1 = joints[Math.min(n - 1, b + 1)], t = s > z0 ? 0.5 : z1 === z0 ? 0.5 : (z0 - s) / (z0 - z1);
        const o = t > 0.5 ? Math.min(n - 1, b + 1) : Math.max(0, b - 1), w = Math.abs(t - 0.5);
        si[k * 4] = b; si[k * 4 + 1] = o; sw[k * 4] = 1 - w; sw[k * 4 + 1] = w;
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      g.setIndex(L.i); out.push([g, m]);
    }
    return out;
  }
}

// a round wire through points
export const wire = (pts, r, seg = 16, closed = false, rs = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : v3(...p)), closed), seg, r, rs, closed);
const ring = (R, r, rs = 8, ts = 26) => new THREE.TorusGeometry(R, r, rs, ts);

// ---- fittings
function guide(b, z, rb, R, k, S) { // k = -1 under the rod, +1 on top; R = ring radius
  const h = rb + R * (S.stand ?? 1.25) + 0.004, y = k * h, wireR = Math.max(0.0007, R * 0.085) * (S.heavy || 1), F = S.frame;
  if (S.type === 'bent') { // a loop of wire, tied on
    b.add(F, wire([[0.0, k * rb, z + 0.022], [0.001, k * (rb + 0.002), z + 0.010], [R * 0.7, k * (rb + R * 0.8), z + 0.002], [R * 0.75, k * (rb + R * 1.9), z], [0, k * (rb + R * 2.5), z], [-R * 0.75, k * (rb + R * 1.9), z], [-R * 0.7, k * (rb + R * 0.8), z - 0.002], [-0.001, k * (rb + 0.002), z - 0.010], [0, k * rb, z - 0.022]], 0.0010, 34), z);
    wrapAt(b, z + 0.016, rb, 0.012, S); wrapAt(b, z - 0.016, rb, 0.012, S); return k * (rb + R * 1.5);
  }
  if (S.type === 'roller') {
    const w = R * 0.75, H = R * 1.5, yy = k * (rb + H);
    for (const s of [-1, 1]) { // side plates
      const sh = new THREE.Shape(); sh.moveTo(-R * 1.9, 0); sh.quadraticCurveTo(-R * 0.9, H * 0.35, -R * 0.75, H * 1.0); sh.absarc(0, H, R * 0.78, Math.PI, 0, true); sh.quadraticCurveTo(R * 0.9, H * 0.35, R * 1.9, 0); sh.closePath();
      const win = new THREE.Path(); win.moveTo(-R * 0.55, H * 0.16); win.lineTo(R * 0.55, H * 0.16); win.lineTo(0, H * 0.48); win.closePath(); sh.holes.push(win);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.0008, bevelEnabled: true, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 2, curveSegments: 10 });
      g.rotateY(Math.PI / 2); if (k < 0) g.rotateZ(Math.PI); g.translate(s * w - 0.0004 * k, k * rb * 0.92, z); b.add(F, g, z);
      const screw = new THREE.CylinderGeometry(R * 0.26, R * 0.3, 0.0016, 12).rotateZ(Math.PI / 2).translate(s * (w + 0.0012), yy, z); b.add(S.accent || F, screw, z);
    }
    b.add(S.ringMat, new THREE.LatheGeometry([[0.001, -w * 0.9], [R * 0.62, -w * 0.9], [R * 0.62, -w * 0.7], [R * 0.36, -w * 0.25], [R * 0.36, w * 0.25], [R * 0.62, w * 0.7], [R * 0.62, w * 0.9], [0.001, w * 0.9]].map(p => new THREE.Vector2(...p)), 20).rotateZ(Math.PI / 2).translate(0, yy, z), z);
    b.add(F, new THREE.BoxGeometry(w * 1.6, 0.0012, R * 4.4).translate(0, k * (rb + 0.0003), z), z);
    wrapAt(b, z + R * 2.6, rb + 0.0006, R * 2.4, S); wrapAt(b, z - R * 2.6, rb + 0.0006, R * 2.4, S); return k * (rb + H + R * 0.5);
  }
  b.add(F, ring(R, wireR * 1.25).translate(0, y, z), z); b.add(S.ringMat, ring(R - wireR * 1.0, wireR * 0.95).translate(0, y, z), z);
  const legs = [[-1, 1], [1, 1]], foot = R * 1.7 + 0.008;
  for (const [s] of legs) b.add(F, wire([[s * R * 0.72, y - k * R * 0.70, z], [s * R * 0.62, k * (rb + R * 0.42), z - foot * 0.28], [s * 0.0016, k * (rb + 0.0010), z - foot * 0.72], [0, k * (rb + 0.0004), z - foot * 1.25]], wireR, 14), z);
  if (R > 0.0055) b.add(F, wire([[0, y - k * R, z], [0, k * (rb + R * 0.34), z + foot * 0.34], [0, k * (rb + 0.0010), z + foot * 0.72], [0, k * (rb + 0.0004), z + foot * 1.25]], wireR * 1.1, 14), z);
  wrapAt(b, z - foot * 1.0, rb, foot * 0.72, S); if (R > 0.0055) wrapAt(b, z + foot * 1.0, rb, foot * 0.72, S);
  return y;
}
// thread under a skin of epoxy, with a contrast band at each end
function wrapAt(b, z, r, len, S) {
  const h = len / 2, t = S.wrapT || 0.0008, e = Math.min(0.0016, len * 0.15), m = S.wrap;
  b.tube(m, [[z + h + e, r * 0.98], [z + h, r + t * 0.6], [z + h - e, r + t], [z - h + e, r + t], [z - h, r + t * 0.6], [z - h - e, r * 0.98]], { seg: 14, caps: false });
  if (S.trim) for (const s of [-1, 1]) b.tube(S.trim, [[z + s * h * 0.72 + 0.0011, r + t * 1.02], [z + s * h * 0.72 + 0.0009, r + t * 1.32], [z + s * h * 0.72 - 0.0009, r + t * 1.32], [z + s * h * 0.72 - 0.0011, r + t * 1.02]], { seg: 14, caps: false });
}
const bead = (b, m, z, r, w, seg = 24) => b.tube(m, [[z + w / 2, r * 0.93], [z + w * 0.42, r * 0.985], [z + w * 0.3, r], [z - w * 0.3, r], [z - w * 0.42, r * 0.985], [z - w / 2, r * 0.93]], { seg });
const grip = (b, m, pts, seg = 28, wob) => b.tube(m, pts, { seg, wob });
// smooth profile through control points
function curve(pts, n = 8) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => v3(p[0], p[1], 0)), false, 'centripetal'), out = [];
  for (const p of c.getPoints((pts.length - 1) * n)) out.push([p.x, Math.max(0.0005, p.y)]); return out;
}
// cork: glued rings, each a hair different in width and tone
function corkGrip(b, pts, seed = 1, burl = []) {
  const P = curve(pts, 10), z0 = P[0][0], z1 = P[P.length - 1][0], n = Math.max(1, Math.round((z0 - z1) / 0.0127));
  const at = z => { let i = 0; while (i < P.length - 2 && P[i + 1][0] > z) i++; const [a, ra] = P[i], [c, rc] = P[i + 1]; return mix(ra, rc, clamp((a - z) / (a - c || 1))); };
  for (let i = 0; i < n; i++) {
    const a = mix(z0, z1, i / n), c = mix(z0, z1, (i + 1) / n), h = Math.sin((i + seed) * 91.7) * 43758.5, f = h - Math.floor(h), w = a - c, e = 0.00035, isB = burl.includes(i) || burl.includes(i - n), k = 0.88 + f * 0.2;
    b.tube(mat(isB ? 'cork_burl' : 'cork'), [[a, at(a) - e, 0.55], [a - w * 0.07, at(a - w * 0.07), 0.95], [a - w * 0.35, at(a - w * 0.35) + f * 0.0002], [a - w * 0.65, at(a - w * 0.65) + f * 0.0002], [c + w * 0.07, at(c + w * 0.07), 0.95], [c, at(c) - e, 0.55]], { seg: 28, v0: f * 3.7, caps: i === 0 || i === n - 1, tint: [k, k * (0.96 + f * 0.05), k * (0.92 + f * 0.1)] });
  }
}
// reel seat: threaded barrel, fixed hood, sliding hood with a knurled lock ring. side = where the reel foot sits
function reelSeat(b, zc, side, S, half = 0.058) {
  const r = 0.0118;
  b.tube(S.seat, [[zc + half, r * 0.9], [zc + half - 0.002, r], [zc - half + 0.002, r], [zc - half, r * 0.9]], { seg: 28 });
  const hood = (z, d) => {
    b.tube(S.hood, [[z + 0.011, r + 0.0006], [z + 0.010, r + 0.0026], [z + 0.004, r + 0.0034], [z - 0.006, r + 0.0034], [z - 0.010, r + 0.0022], [z - 0.011, r + 0.0006]].map(p => d > 0 ? p : p), { seg: 28 });
  };
  hood(zc + half - 0.012, -1); hood(zc - half + 0.022, 1);
  for (let i = 0; i < 7; i++) b.tube(S.hood, [[zc - half + 0.012 - i * 0.0018, r + 0.0001], [zc - half + 0.0112 - i * 0.0018, r + 0.0009], [zc - half + 0.0104 - i * 0.0018, r + 0.0001]], { seg: 20, caps: false });
  knurl(b, S.lock || S.hood, zc - half + 0.0085, r + 0.0036, 0.006);
}
export function knurl(b, m, z, r, w, n = 24) {
  b.tube(m, [[z + w / 2, r - 0.001], [z + w / 2 - 0.0008, r], [z - w / 2 + 0.0008, r], [z - w / 2, r - 0.001]], { seg: n * 4, wob: a => Math.sin(a * n) * 0.00035 });
}
function gimbal(b, m, z, r) { // slotted butt cap for a fighting belt
  b.tube(m, [[z, r * 0.8], [z - 0.002, r], [z - 0.030, r], [z - 0.032, r * 0.9]], { seg: 32 });
  for (const a of [0, Math.PI / 2]) b.add(mat('rubber'), new THREE.BoxGeometry(r * 1.75, 0.0032, 0.003).rotateZ(a).translate(0, 0, z + 0.0002));
  for (const q of [0.010, 0.022]) b.tube(m, [[z - q + 0.0012, r], [z - q + 0.0008, r + 0.0008], [z - q - 0.0008, r + 0.0008], [z - q - 0.0012, r]], { seg: 32, caps: false });
}
const hookKeeper = (b, z, r, k, S) => { b.add(S.frame, wire([[0, k * r, z + 0.009], [0, k * (r + 0.004), z + 0.004], [0, k * (r + 0.004), z - 0.004], [0, k * r, z - 0.009]], 0.0007, 12), z); wrapAt(b, z + 0.010, r, 0.007, S); wrapAt(b, z - 0.010, r, 0.007, S); };
// lashing of twine
const lash = (b, z, r, len, m = mat('twine'), wob) => b.tube(m, [[z + len / 2, r * 0.9], [z + len / 2 - 0.002, r + 0.0014], [z - len / 2 + 0.002, r + 0.0014], [z - len / 2, r * 0.9]], { seg: 22, wob });

// ---- blanks
function blank(b, m, z0, z1, r0, r1, { taper = 0.85, tint, cols, seg = 18, step: st = 0.05 } = {}) {
  const p = [], n = Math.ceil((z0 - z1) / st); for (let i = 0; i <= n; i++) { const t = i / n; p.push([mix(z0, z1, t), mix(r0, r1, Math.pow(t, taper))]); }
  if (!cols) b.tube(m, p, { seg, tint });
  else { // colour fade along the blank
    b.tube(m, p, { seg }); const L = b.list(m), k = L.c.length / 3, cnt = (p.length + 1) * 2 * (seg + 1);
    for (let i = k - cnt; i < k; i++) { const t = clamp((z0 - L.s[i]) / (z0 - z1)); let a = 0; while (a < cols.length - 2 && t > cols[a + 1][0]) a++; const [ta, ca] = cols[a], [tb, cb] = cols[a + 1], q = step(ta, tb, t); for (let j = 0; j < 3; j++) L.c[i * 3 + j] = mix(ca[j], cb[j], q); }
  }
  return z => mix(r0, r1, Math.pow(clamp((z0 - z) / (z0 - z1)), taper));
}
const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

// ---- the rods. Each gets (b, k): k = +1 when the reel (and guides) sit on top, -1 when it hangs below.
// Returns { len: tip z, tipY, seatZ, whip, power, lineY(z) list }
function guides(b, k, zs, Rs, radius, S) { return zs.map((z, i) => [guide(b, z, radius(z), Rs[i], k, S), z]); }
function spacing(z0, z1, n, p = 1.25) { return Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return mix(z0, z1, 1 - Math.pow(1 - t, p)); }); }
const sizes = (a, c, n, p = 2) => Array.from({ length: n }, (_, i) => c + (a - c) * Math.pow(1 - i / (n - 1), p));
function tipTop(b, z, r, k, S, R = 0.0036) {
  b.tube(S.frame, [[z + 0.016, r + 0.0002], [z + 0.015, r + 0.0009], [z, r + 0.0008], [z - 0.001, r * 0.6]], { seg: 12 });
  if (S.type === 'roller') return guide(b, z + 0.004, 0.0004, R * 1.5, k, { ...S, noWrap: 1 }) , [k * R * 2.6, z];
  const y = k * (R + 0.0012); b.add(S.frame, ring(R, 0.0007).translate(0, y, z - 0.004)); b.add(S.ringMat, ring(R - 0.0006, 0.0006).translate(0, y, z - 0.004));
  b.add(S.frame, wire([[R * 0.7, y - k * R * 0.6, z - 0.004], [r * 0.7, 0, z + 0.008]], 0.0006, 6)); b.add(S.frame, wire([[-R * 0.7, y - k * R * 0.6, z - 0.004], [-r * 0.7, 0, z + 0.008]], 0.0006, 6));
  return [y, z - 0.004];
}
const chrome = () => mat('polished', { color: 0xd6dadf }), gun = () => mat('satin', { color: 0x5b6068 }), black = () => mat('satin', { color: 0x24262a }), steel = () => mat('satin', { color: 0xb4b9c0 }),
  brass = () => mat('polished', { color: 0xc99a45, roughness: 0.42 }), gold = () => mat('anod', { color: 0xd9a548 });
const cer = c => mat('ceramic', { color: c });

export const ROD_BUILD = {
  driftwood(b, k, sp) {
    const wood = mat('driftwood'), n = (a, z) => (Math.sin(a * 2 + z * 9) * 0.0011 + Math.sin(a * 3 - z * 23 + 1) * 0.0007 + Math.sin(a * 5 + z * 61) * 0.0003) * step(-1.7, -0.6, z) + Math.sin(a + z * 40) * 0.0002;
    const wx = z => (Math.sin(z * 4.1 + 0.6) - Math.sin(0.6)) * 0.010 + (Math.sin(z * 11) * 0.003), wy = z => (Math.sin(z * 3.3) * 0.009 + Math.sin(z * 9.3) * 0.0022);
    const knots = [0.06, -0.21, -0.52, -0.83, -1.12, -1.38], p = [];
    for (let i = 0; i <= 110; i++) { const z = mix(0.27, -1.58, i / 110); let r = mix(0.0152, 0.0036, Math.pow(i / 110, 0.9)); for (const q of knots) r += 0.0030 * (r / 0.014) * Math.exp(-Math.pow((z - q) / 0.011, 2)); p.push([z, r]); }
    b.tube(wood, p, { seg: 24, wob: n, cx: wx, cy: wy });
    const R = z => mix(0.0152, 0.0036, Math.pow(clamp((0.27 - z) / 1.85), 0.9));
    for (const [z, a, l] of [[-0.215, 2.4, 0.028], [-0.525, 0.5, 0.040], [-0.835, 3.6, 0.022], [-1.125, 1.2, 0.03]]) { // snapped-off side twigs
      const r = R(z), d = v3(Math.cos(a), Math.sin(a), -0.75).normalize(), o = v3(wx(z), wy(z), z); const g = wire([o.clone().addScaledVector(d, r * 0.4), o.clone().addScaledVector(d, r + l * 0.4), o.clone().addScaledVector(d, r + l).add(v3(0.002, 0.003, 0))], r * 0.36, 8); { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, 0.3 + U.getY(i) * 0.12, 6 + U.getX(i) * l * 50); } b.add(wood, g, z, [1.0, 0.94, 0.86]); }
    const tw = mat('twine'), at = z => ({ cx: wx, cy: wy, seg: 22 });
    const coil = (z, len, extra = 0) => { const r = R(z) + extra; b.tube(tw, [[z + len / 2, r * 0.92], [z + len / 2 - 0.0015, r + 0.0016], [z - len / 2 + 0.0015, r + 0.0016], [z - len / 2, r * 0.92]], at(z)); };
    coil(0.205, 0.035, 0.0012); coil(-0.165, 0.030, 0.0006); coil(-0.062, 0.016, 0.0006); coil(-1.555, 0.03);
    b.add(tw, wire([[wx(-0.17) + 0.012, wy(-0.17) + 0.006, -0.178], [0.022, -0.004, -0.186], [0.026, -0.026, -0.190], [0.021, -0.050, -0.186]].map(q => v3(...q)), 0.0010, 14), -0.18);
    // one loop of rusty wire near the tip and the notch the string runs over
    const S = { type: 'bent', frame: mat('rust'), wrap: tw, wrapT: 0.0012 }, zs = [-0.70, -1.18];
    const pts = zs.map(z => { const B = new Builder(); const y = guide(B, z, R(z) + 0.001, 0.0055, k, S); for (const [m, L] of B.lists) { const T = b.list(m), o = T.p.length / 3; for (let i = 0; i < L.p.length; i += 3) T.p.push(L.p[i] + wx(z), L.p[i + 1] + wy(z), L.p[i + 2]); T.n.push(...L.n); T.u.push(...L.u); T.c.push(...L.c); T.s.push(...L.s); T.i.push(...L.i.map(q => q + o)); } return [y + wy(z), z, wx(z)]; });
    return { len: -1.58, seatZ: sp ? 0 : -0.118, line: [...pts, [wy(-1.575) + k * 0.005, -1.575, wx(-1.575)]], whip: 0.75, seatR: R(-0.11) };
  },
  bamboo(b, k, sp) {
    const m = mat('bamboo'), nodes = [0.235, 0.05, -0.17, -0.42, -0.69, -0.95, -1.20, -1.43, -1.62], p = [], z0 = 0.29, z1 = -1.72, R = z => mix(0.0128, 0.0030, Math.pow(clamp((z0 - z) / (z0 - z1)), 0.92));
    for (let i = 0; i <= 200; i++) { const z = mix(z0, z1, i / 200); p.push([z, R(z)]); }
    for (const q of nodes) for (const [d, e] of [[0.006, 0], [0.003, 0.0004], [0.0012, 0.0014], [0, 0.0017], [-0.0012, 0.0008], [-0.0024, 0.0011], [-0.004, 0.0002]]) p.push([q + d, R(q + d) + e * (R(q) / 0.011), e > 0.0012 ? 0.62 : e ? 0.8 : 1]);
    p.sort((a, c) => c[0] - a[0]); b.tube(m, p, { seg: 22, wob: (a, z) => Math.cos(a) * 0.00016 });
    const red = mat('thread', { color: 0xa8281c }), S = { type: 'bent', frame: mat('satin', { color: 0x9c8a62 }), wrap: red, trim: null };
    const tw = mat('twine'); b.tube(tw, [[0.088, 0.0118], [0.086, 0.0142], [-0.050, 0.0141], [-0.052, 0.0115]], { seg: 26 }); for (const z of [0.094, -0.058]) wrapAt(b, z, 0.0120, 0.010, { ...S, wrapT: 0.0011 });
    lash(b, -0.083, 0.0112, 0.016); lash(b, -0.148, 0.0108, 0.016); b.tube(mat('wood'), [[0.296, 0.009], [0.294, 0.0145], [0.284, 0.0155], [0.276, 0.0135]], { seg: 22 });
    const zs = spacing(-0.52, -1.60, 5), g = guides(b, k, zs, sizes(0.0085, 0.0042, 5), z => R(z), S); for (const z of zs.slice(0, -1).map((z, i) => (z + zs[i + 1]) / 2)) wrapAt(b, z, R(z), 0.007, S);
    const t = tipTop(b, z1, R(z1), k, { ...S, type: 'x', ringMat: S.frame }); return { len: z1, seatZ: sp ? 0 : -0.118, line: [...g, t], whip: 1.0 };
  },
  fiberglass(b, k, sp) {
    const z0 = 0.27, z1 = -1.78, R = blank(b, mat('gloss', { color: 0xffffff }), z0, z1, 0.0088, 0.0022, { cols: [[0, lin(0x0f5c80)], [0.35, lin(0x1c86ad)], [0.55, lin(0xbfe3e6)], [1, lin(0xf4f3ea)]] });
    const S = { frame: chrome(), ringMat: cer(0xe9e4d6), wrap: mat('thread', { color: 0x123a63 }), trim: mat('metal_thread', { color: 0xe8e8ee }), seat: mat('plastic', { color: 0x15171a }), hood: chrome() };
    const sz = sp ? 0 : -0.118; corkGrip(b, [[0.262, 0.0125], [0.250, 0.0142], [0.18, 0.0128], [0.12, 0.0134], [sz < 0 ? -0.055 : 0.060, 0.0146]], 3); reelSeat(b, sz, k, S); corkGrip(b, [[sz - 0.058, 0.0142], [sz - 0.085, 0.0130], [sz - 0.115, 0.0092]], 9);
    b.tube(mat('rubber'), [[0.272, 0.010], [0.270, 0.0148], [0.258, 0.0148], [0.256, 0.0125]], { seg: 26 }); bead(b, chrome(), sz - 0.117, 0.0098, 0.004); const zz = sz - 0.15; hookKeeper(b, zz, R(zz), k, S);
    b.tube(mat('weave', { cols: [0x123a63, 0xe8e8ee, 0x2f9ec2, 0x0b1c30], n: 2 }), [[zz - 0.03, R(zz)], [zz - 0.031, R(zz) + 0.0008], [zz - 0.10, R(zz - 0.1) + 0.0008], [zz - 0.101, R(zz - 0.1)]], { seg: 22, caps: false });
    const zs = spacing(-0.56, -1.68, 6), g = guides(b, k, zs, sizes(sp ? 0.0135 : 0.0085, 0.0040, 6), R, S), t = tipTop(b, z1, R(z1), k, S); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.9 };
  },
  mangrove_stick(b, k, sp) {
    const z0 = 0.30, z1 = -1.72, R = blank(b, mat('matte', { color: 0x3c4a2c }), z0, z1, 0.0104, 0.0027), eva = mat('eva', { color: 0x3a3d33 }), org = mat('thread', { color: 0xe06a18 });
    const S = { frame: gun(), ringMat: cer(0x2c2f33), wrap: mat('thread', { color: 0x1d2416 }), trim: org, seat: mat('matte', { color: 0x1c1f1a }), hood: gun(), heavy: 1.2 }, sz = sp ? 0 : -0.118;
    grip(b, eva, curve([[0.300, 0.0120], [0.292, 0.0168], [0.262, 0.0158], [0.232, 0.0112]], 6)); bead(b, mat('anod', { color: 0xd86a1c }), 0.228, 0.0118, 0.005);
    if (sp) grip(b, eva, curve([[0.120, 0.0108], [0.105, 0.0142], [0.070, 0.0150], [0.058, 0.0148]], 6)); else grip(b, eva, curve([[0.120, 0.0108], [0.105, 0.0142], [0.04, 0.0146], [0, 0.0140], [-0.04, 0.0148], [-0.058, 0.0140]], 6));
    reelSeat(b, sz, k, S); grip(b, mat('eva_knurl', { color: 0x40443a }), curve([[sz - 0.059, 0.0140], [sz - 0.08, 0.0150], [sz - 0.125, 0.0126], [sz - 0.150, 0.0104]], 6)); bead(b, mat('anod', { color: 0xd86a1c }), sz - 0.152, 0.0108, 0.004);
    const zz = sz - 0.18; wrapAt(b, zz, R(zz), 0.036, { ...S, wrap: org, trim: S.wrap }); wrapAt(b, zz - 0.04, R(zz), 0.02, S);
    const zs = spacing(-0.56, -1.63, 6), g = guides(b, k, zs, sizes(sp ? 0.0135 : 0.0092, 0.0045, 6), R, S), t = tipTop(b, z1, R(z1), k, S); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.72 };
  },
  carbon(b, k, sp) {
    const z0 = 0.27, z1 = -1.80; const cf = mat('carbon', { color: 0xc8ccd4 }), R = blank(b, cf, z0, z1, 0.0090, 0.0019), red = mat('anod', { color: 0xc4181f }), eva = mat('eva', { color: 0x26282d });
    const S = { frame: black(), ringMat: cer(0x3a5e8c), wrap: mat('thread', { color: 0x101114 }), trim: mat('metal_thread', { color: 0xe0222c }), seat: cf, hood: black(), lock: red }, sz = sp ? 0 : -0.118;
    grip(b, eva, curve([[0.268, 0.0100], [0.262, 0.0150], [0.236, 0.0160], [0.205, 0.0104]], 7)); bead(b, red, 0.203, 0.0108, 0.004); bead(b, red, 0.271, 0.0126, 0.004);
    if (sp) grip(b, eva, curve([[0.110, 0.0100], [0.095, 0.0134], [0.070, 0.0146], [0.058, 0.0144]], 6)); else { grip(b, eva, curve([[0.120, 0.0100], [0.100, 0.0136], [0.03, 0.0146], [-0.02, 0.0140], [-0.058, 0.0136]], 6)); b.add(black(), wire([[0, -0.010, -0.085], [0, -0.017, -0.078], [0, -0.026, -0.070], [0, -0.029, -0.063]], 0.0034, 14, false, 10)); }
    bead(b, red, sp ? 0.112 : 0.122, 0.0106, 0.004); reelSeat(b, sz, k, S); grip(b, eva, curve([[sz - 0.059, 0.0136], [sz - 0.075, 0.0138], [sz - 0.100, 0.0098]], 6)); bead(b, red, sz - 0.102, 0.0104, 0.004);
    const zz = sz - 0.13; hookKeeper(b, zz, R(zz), k, S); wrapAt(b, zz - 0.035, R(zz), 0.024, S);
    const zs = spacing(-0.52, -1.72, 8, 1.35), g = guides(b, k, zs, sizes(sp ? 0.0125 : 0.0062, 0.0030, 8), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0030); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.62 };
  },
  ice_rod(b, k, sp) {
    const z0 = 0.27, z1 = -1.72, R = blank(b, mat('gloss', { color: 0xffffff }), z0, z1, 0.0096, 0.0024, { cols: [[0, lin(0x0d2740)], [0.28, lin(0x1c4c74)], [0.6, lin(0x9fd0e6)], [1, lin(0xf2fafd)]] }), leather = mat('leather', { color: 0x7a4726 }), wool = mat('wool', { color: 0xe4dccb });
    const S = { frame: chrome(), ringMat: cer(0xcfe6f2), wrap: mat('thread', { color: 0xb3202a }), trim: mat('metal_thread', { color: 0xf0f2f6 }), seat: mat('wood', { color: 0xc8b8a4 }), hood: steel() }, sz = sp ? 0 : -0.118, end = sp ? 0.060 : -0.056;
    const spiral = (a, z) => Math.pow(Math.max(0, Math.cos((z * 46) * TAU / 1 + a)), 18) * -0.0009; // leather strip wound on, seam showing
    const body = curve([[0.262, 0.0140], [0.240, 0.0152], [0.16, 0.0142], [0.10, 0.0146], [end, 0.0150]], 40); grip(b, leather, body, 36, spiral);
    b.tube(wool, [[0.282, 0.012], [0.280, 0.0185], [0.262, 0.0195], [0.246, 0.0185], [0.244, 0.0140]], { seg: 28, wob: (a, z) => Math.sin(a * 9 + z * 400) * 0.0005 });
    for (const z of [0.118, end + 0.012]) { wrapAt(b, z, 0.0152, 0.012, { ...S, wrapT: 0.001 }); } reelSeat(b, sz, k, S); grip(b, leather, curve([[sz - 0.059, 0.0142], [sz - 0.075, 0.0146], [sz - 0.110, 0.0110]], 20), 32, spiral); b.tube(wool, [[sz - 0.106, 0.011], [sz - 0.108, 0.0148], [sz - 0.118, 0.0152], [sz - 0.126, 0.0138], [sz - 0.128, 0.010]], { seg: 26, wob: (a, z) => Math.sin(a * 8 + z * 500) * 0.0004 });
    const zz = sz - 0.145; b.tube(mat('weave', { cols: [0xb3202a, 0xf4f2ea, 0x16324e, 0xf4f2ea], n: 3 }), [[zz, R(zz)], [zz - 0.001, R(zz) + 0.0009], [zz - 0.088, R(zz - 0.088) + 0.0009], [zz - 0.089, R(zz - 0.089)]], { seg: 24, caps: false }); hookKeeper(b, zz - 0.115, R(zz - 0.115), k, S);
    const zs = spacing(-0.62, -1.62, 6), g = guides(b, k, zs, sizes(sp ? 0.0135 : 0.0092, 0.0052, 6), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0044); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.78 };
  },
  graphite(b, k, sp) {
    const z0 = 0.31, z1 = -2.08, R = blank(b, mat('gloss', { color: 0x12392c }), z0, z1, 0.0092, 0.0017, { taper: 0.8 }), ti = mat('satin', { color: 0xa8adb0 }), gd = gold();
    const S = { frame: ti, ringMat: cer(0xd8b46a), wrap: mat('thread', { color: 0x1c5a40 }), trim: mat('metal_thread', { color: 0xf0c860 }), seat: mat('wood', { color: 0xd89a62, clearcoat: 1 }), hood: mat('polished', { color: 0xd4b070 }), lock: gd }, sz = sp ? 0 : -0.118, end = sp ? 0.059 : -0.057;
    corkGrip(b, [[0.304, 0.0150], [0.290, 0.0168], [0.262, 0.0148], [0.21, 0.0116], [0.13, 0.0122], [end + 0.02, 0.0148], [end, 0.0142]], 5, [1, 2, -2]); b.tube(mat('polished', { color: 0xd4b070 }), [[0.312, 0.006], [0.311, 0.0128], [0.306, 0.0150], [0.302, 0.0148]], { seg: 30 }); bead(b, gd, 0.212, 0.0121, 0.003);
    reelSeat(b, sz, k, S); corkGrip(b, [[sz - 0.058, 0.0142], [sz - 0.09, 0.0140], [sz - 0.14, 0.0112], [sz - 0.165, 0.0088]], 2, [0, 5]); bead(b, S.hood, sz - 0.168, 0.0094, 0.005);
    const zz = sz - 0.19; hookKeeper(b, zz, R(zz), k, S); wrapAt(b, zz - 0.05, R(zz), 0.05, S); for (const q of [0.070, 0.074, 0.080, 0.090]) wrapAt(b, zz - 0.02 - q, R(zz - q), 0.0022, { wrap: S.trim, wrapT: 0.0006 });
    const zs = spacing(-0.62, -1.99, 9, 1.35), g = guides(b, k, zs, sizes(sp ? 0.0140 : 0.0080, 0.0030, 9), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0030); return { len: z1, seatZ: sz, line: [...g, t], whip: 1.15 };
  },
  harbor_pole(b, k, sp) {
    const z0 = 0.29, z1 = -1.86, lac = mat('lacquer', { color: 0xa30d0a }), R = blank(b, lac, z0, z1, 0.0108, 0.0024), br = brass(), blk = mat('lacquer', { color: 0x0c0a0b });
    const S = { frame: br, ringMat: br, wrap: mat('thread', { color: 0x141012 }), trim: mat('metal_thread', { color: 0xf2c050 }), seat: blk, hood: br }, sz = sp ? 0 : -0.118, end = sp ? 0.060 : -0.056;
    b.tube(mat('rattan'), [[0.250, 0.0120], [0.248, 0.0142], [0.12, 0.0138], [end + 0.001, 0.0146], [end, 0.012]], { seg: 28 }); for (const z of [0.252, 0.10, end]) { b.tube(br, [[z + 0.005, 0.0138], [z + 0.0042, 0.0152], [z + 0.0015, 0.0148], [z - 0.0015, 0.0148], [z - 0.0042, 0.0152], [z - 0.005, 0.0138]], { seg: 32 }); }
    b.tube(blk, [[0.292, 0.007], [0.290, 0.0125], [0.284, 0.0145], [0.257, 0.0138]], { seg: 30 }); b.tube(br, [[0.297, 0.004], [0.295, 0.0085], [0.290, 0.0100], [0.288, 0.0095]], { seg: 28 }); reelSeat(b, sz, k, S);
    b.tube(blk, curve([[sz - 0.058, 0.0138], [sz - 0.085, 0.0142], [sz - 0.115, 0.0112]], 6), { seg: 30 }); bead(b, br, sz - 0.117, 0.0120, 0.006); for (const q of [0.078, 0.082]) bead(b, br, sz - q, 0.0146, 0.0014);
    const zz = sz - 0.15; b.tube(mat('weave', { cols: [0x0e0b0c, 0xe8b440, 0xb8841f, 0x8e1410], n: 2 }), [[zz, R(zz)], [zz - 0.001, R(zz) + 0.0009], [zz - 0.11, R(zz - 0.11) + 0.0009], [zz - 0.111, R(zz - 0.111)]], { seg: 24, caps: false }); hookKeeper(b, zz - 0.14, R(zz - 0.14), k, S);
    for (const q of [-0.86, -1.24, -1.52]) { b.tube(blk, [[q + 0.022, R(q) + 0.0001], [q + 0.021, R(q) + 0.0006], [q - 0.021, R(q) + 0.0006], [q - 0.022, R(q) + 0.0001]], { seg: 18, caps: false }); for (const e of [-0.022, 0.022]) bead(b, br, q + e, R(q) + 0.0011, 0.0022, 18); }
    const zs = spacing(-0.58, -1.77, 7), g = guides(b, k, zs, sizes(sp ? 0.0135 : 0.0088, 0.0042, 7), R, S), t = tipTop(b, z1, R(z1), k, S); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.8 };
  },
  jigging(b, k, sp) {
    const z0 = 0.29, z1 = -1.52, R = blank(b, mat('gloss', { color: 0xffffff }), z0, z1, 0.0118, 0.0032, { cols: [[0, lin(0x0a0b0d)], [0.45, lin(0x101418)], [0.72, lin(0x3f9a1c)], [1, lin(0xc6f03a)]] }), lime = mat('anod', { color: 0x9adf26 }), eva = mat('eva', { color: 0x23252a });
    const S = { frame: mat('satin', { color: 0x8f96a0 }), ringMat: cer(0x24303a), wrap: mat('thread', { color: 0x0f1114 }), trim: mat('metal_thread', { color: 0xa6f02a }), seat: mat('carbon', { color: 0xb8bcc4 }), hood: black(), lock: lime, heavy: 1.35 }, sz = sp ? 0 : -0.118;
    gimbal(b, black(), 0.300, 0.0150); grip(b, eva, curve([[0.268, 0.0140], [0.255, 0.0168], [0.19, 0.0150], [0.15, 0.0122]], 6)); bead(b, lime, 0.147, 0.0130, 0.005);
    grip(b, mat('carbon', { color: 0xb8bcc4 }), [[0.145, 0.0118], [0.11, 0.0118]]); bead(b, lime, 0.108, 0.0130, 0.005); grip(b, eva, curve(sp ? [[0.105, 0.0124], [0.085, 0.0150], [0.059, 0.0150]] : [[0.105, 0.0124], [0.085, 0.0150], [0, 0.0146], [-0.057, 0.0148]], 8)); reelSeat(b, sz, k, S);
    grip(b, mat('eva_knurl', { color: 0x2c2f35 }), curve([[sz - 0.059, 0.0150], [sz - 0.08, 0.0166], [sz - 0.15, 0.0150], [sz - 0.185, 0.0122]], 6)); bead(b, lime, sz - 0.187, 0.0130, 0.005);
    const zz = sz - 0.20; b.tube(mat('weave', { cols: [0x0e1013, 0xa6f02a, 0x3f8f1a, 0xd8dde4], n: 3 }), [[zz, R(zz)], [zz - 0.001, R(zz) + 0.001], [zz - 0.13, R(zz - 0.13) + 0.001], [zz - 0.131, R(zz - 0.131)]], { seg: 26, caps: false });
    const zs = spacing(-0.60, -1.44, 7, 1.3), g = guides(b, k, zs, sizes(sp ? 0.0145 : 0.0098, 0.0056, 7), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0048); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.6 };
  },
  trolling(b, k, sp) {
    const z0 = 0.31, z1 = -1.62, R = blank(b, mat('gloss', { color: 0xffffff }), z0, z1, 0.0126, 0.0040, { cols: [[0, lin(0xf2f4f6)], [0.5, lin(0xe9eef4)], [0.56, lin(0x123a78)], [1, lin(0x0c2550)]] }), al = mat('turned', { color: 0xd4d9e0 }), navy = mat('anod', { color: 0x1d4c9c }), eva = mat('eva', { color: 0x1b2b48 });
    const S = { type: 'roller', frame: mat('satin', { color: 0xc4cad2 }), accent: navy, ringMat: mat('polished', { color: 0xe8ebf0 }), wrap: mat('thread', { color: 0x12326c }), trim: mat('metal_thread', { color: 0xe4e8f0 }), seat: al, hood: al, lock: navy }, sz = sp ? 0 : -0.118;
    gimbal(b, al, 0.325, 0.0168); b.tube(al, [[0.292, 0.0130], [0.290, 0.0140], [0.16, 0.0136], [0.158, 0.0128]], { seg: 30 }); bead(b, navy, 0.225, 0.0152, 0.012); bead(b, navy, 0.156, 0.0152, 0.007); grip(b, eva, curve(sp ? [[0.152, 0.0130], [0.135, 0.0158], [0.08, 0.0150], [0.059, 0.0152]] : [[0.152, 0.0130], [0.135, 0.0158], [0.04, 0.0148], [0, 0.0146], [-0.057, 0.0154]], 7));
    reelSeat(b, sz, k, S); grip(b, eva, curve([[sz - 0.059, 0.0154], [sz - 0.085, 0.0182], [sz - 0.17, 0.0172], [sz - 0.21, 0.0136]], 7), 32); bead(b, navy, sz - 0.213, 0.0146, 0.006); bead(b, al, sz - 0.219, 0.0140, 0.004);
    const zz = sz - 0.23; b.tube(mat('weave', { cols: [0x12326c, 0xf0f2f6, 0x4c92dc, 0xd8b04a], n: 3 }), [[zz, R(zz)], [zz - 0.001, R(zz) + 0.001], [zz - 0.15, R(zz - 0.15) + 0.001], [zz - 0.151, R(zz - 0.151)]], { seg: 26, caps: false });
    const zs = spacing(-0.66, -1.50, 5, 1.2), g = guides(b, k, zs, sizes(0.0088, 0.0060, 5), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0044); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.55 };
  },
  big_game(b, k, sp) {
    const z0 = 0.33, z1 = -1.68, pearl = mat('gloss', { color: 0x14141c, iridescence: 0.9, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420 }), R = blank(b, pearl, z0, z1, 0.0140, 0.0046), gd = mat('anod', { color: 0xe0a63e }), dk = mat('turned', { color: 0x3a3c44 }), eva = mat('leather', { color: 0x33241c });
    const S = { type: 'roller', frame: gd, accent: dk, ringMat: mat('polished', { color: 0xeef0f4 }), wrap: mat('thread', { color: 0x141218 }), trim: mat('metal_thread', { color: 0xffc850 }), seat: dk, hood: gd, lock: gd }, sz = sp ? 0 : -0.118;
    gimbal(b, gd, 0.345, 0.0176); b.tube(dk, [[0.312, 0.0136], [0.310, 0.0148], [0.166, 0.0142], [0.164, 0.0130]], { seg: 32 }); for (const z of [0.290, 0.284, 0.196, 0.190]) bead(b, gd, z, 0.0157, 0.0026); bead(b, gd, 0.161, 0.0160, 0.008);
    const spiral = (a, z) => Math.pow(Math.max(0, Math.cos(z * 40 * TAU + a)), 22) * -0.0010; grip(b, eva, curve(sp ? [[0.157, 0.0136], [0.140, 0.0160], [0.08, 0.0152], [0.059, 0.0154]] : [[0.157, 0.0136], [0.140, 0.0160], [0.04, 0.0150], [0, 0.0148], [-0.057, 0.0156]], 30), 36, spiral);
    reelSeat(b, sz, k, S); grip(b, eva, curve([[sz - 0.059, 0.0156], [sz - 0.085, 0.0190], [sz - 0.18, 0.0180], [sz - 0.225, 0.0146]], 40), 36, spiral); bead(b, gd, sz - 0.229, 0.0158, 0.008); bead(b, dk, sz - 0.236, 0.0150, 0.004); bead(b, gd, sz - 0.240, 0.0152, 0.003);
    const zz = sz - 0.25; b.tube(mat('weave', { cols: [0x17141c, 0xffc850, 0xb0602a, 0xf4ead0], n: 4 }), [[zz, R(zz)], [zz - 0.001, R(zz) + 0.0012], [zz - 0.19, R(zz - 0.19) + 0.0012], [zz - 0.191, R(zz - 0.191)]], { seg: 30, caps: false }); bead(b, gd, zz - 0.193, R(zz - 0.193) + 0.0016, 0.004);
    const zs = spacing(-0.72, -1.55, 5, 1.2), g = guides(b, k, zs, sizes(0.0108, 0.0072, 5), R, S), t = tipTop(b, z1, R(z1), k, S, 0.0054); return { len: z1, seatZ: sz, line: [...g, t], whip: 0.5 };
  },
};

// Assemble: geometry is cached per rod + reel side + reel line exit, so re-equipping is instant.
const cache = new Map();
export function buildRod(rodId, mountSide, stem, lineFrom, lineCol) {
  const key = [rodId, mountSide, stem, lineFrom.map(v => v.toFixed(3)), lineCol].join();
  if (!cache.has(key)) {
    const b = new Builder(), info = (ROD_BUILD[rodId] || ROD_BUILD.driftwood)(b, mountSide, stem), z1 = info.len;
    const joints = Array.from({ length: BONES }, (_, i) => mix(BONE0, z1, Math.pow(i / (BONES - 1), 0.85)));
    // the line, straight from ring to ring
    const m = mat('mono', { color: lineCol }), pts = [[lineFrom[1], lineFrom[2] + info.seatZ, lineFrom[0]], ...info.line.map(p => [p[0], p[1], p[2] || 0])];
    for (let i = 0; i < pts.length - 1; i++) b.add(m, wire([v3(pts[i][2], pts[i][0], pts[i][1]), v3((pts[i][2] + pts[i + 1][2]) / 2, (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2), v3(pts[i + 1][2], pts[i + 1][0], pts[i + 1][1])], rodId === 'driftwood' ? 0.0007 : 0.00042, 2, false, 5));
    const parts = b.build(joints); for (const [g] of parts) g.userData.shared = true;
    cache.set(key, { parts, joints, info });
  }
  return cache.get(key);
}

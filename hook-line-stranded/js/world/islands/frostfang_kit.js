// Small modelling kit for Frostfang: worn beams, logs, ropes, snow that sits on things, icicles. Everything goes into
// one merged mesh per material. UVs are in metres (contract), v along the grain.
import * as THREE from 'three';
import { rng, noise2, clamp, smooth } from '../../core/util.js';

export class Kit {
  constructor(seed = 1) { this.R = rng(seed); this.buckets = new Map(); this.stack = [new THREE.Matrix4()]; }
  r(a = 1, b) { return b === undefined ? (this.R() * 2 - 1) * a : a + this.R() * (b - a); }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)); this.stack.push(this.top.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  get top() { return this.stack[this.stack.length - 1]; }
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
  // raw mesh data: p positions, n normals, u uvs, c colours (rgb), i indices
  raw(mat, d, tint = 1) {
    let b = this.buckets.get(mat); if (!b) this.buckets.set(mat, b = { p: [], n: [], u: [], c: [], i: [] });
    const base = b.p.length / 3, m = this.top, e = m.elements, t = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (let k = 0; k < d.p.length; k += 3) {
      const x = d.p[k], y = d.p[k + 1], z = d.p[k + 2], nx = d.n[k], ny = d.n[k + 1], nz = d.n[k + 2];
      b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
      b.n.push(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz);
      const c = d.c ? d.c[k / 3] : 1; b.c.push(c * t[0], c * t[1], c * t[2]);
    }
    for (const v of d.u) b.u.push(v); for (const v of d.i) b.i.push(v + base);
  }
  // any three geometry, uv scaled by us/vs
  geo(mat, g, tint = 1, us = 1, vs = 1) { const u = Array.from(g.attributes.uv.array); for (let k = 0; k < u.length; k += 2) { u[k] *= us; u[k + 1] *= vs; } this.raw(mat, { p: g.attributes.position.array, n: g.attributes.normal.array, u, i: g.index ? g.index.array : Array.from({ length: g.attributes.position.count }, (_, i) => i) }, tint); g.dispose(); }
  // chamfered board from a to b (length along local z), w across, h thick; slightly crooked, darker worn ends
  beam(mat, a, b, w, h, { tint = 1, bevel = Math.min(w, h) * 0.16, up = null, segs = 0, wob = 0.006, roll = 0 } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), L = dir.length(); dir.normalize();
    const U = up ? new THREE.Vector3(...up) : Math.abs(dir.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const X = new THREE.Vector3().crossVectors(U, dir).normalize(), Y = new THREE.Vector3().crossVectors(dir, X);
    if (roll) { X.applyAxisAngle(dir, roll); Y.applyAxisAngle(dir, roll); }
    const n = segs || Math.max(1, Math.min(5, Math.round(L / 0.9))), hw = w / 2, hh = h / 2, q = bevel;
    const prof = [[-hw + q, hh], [hw - q, hh], [hw, hh - q], [hw, -hh + q], [hw - q, -hh], [-hw + q, -hh], [-hw, -hh + q], [-hw, hh - q]];
    const d = { p: [], n: [], u: [], c: [], i: [] }, off = [], uo = this.R() * 7, vo = this.R() * 9;
    for (let s = 0; s <= n; s++) off.push([this.r(wob), this.r(wob), 1 + this.r(wob) * 1.5]);
    const P = (k, s) => { const [x, y] = prof[k % 8], o = off[s], sx = (x * o[2] + o[0]), sy = (y * o[2] + o[1]), z = s / n * L; return [A.x + X.x * sx + Y.x * sy + dir.x * z, A.y + X.y * sx + Y.y * sy + dir.y * z, A.z + X.z * sx + Y.z * sy + dir.z * z]; };
    let per = 0;
    for (let k = 0; k < 8; k++) {
      const [x0, y0] = prof[k], [x1, y1] = prof[(k + 1) % 8], el = Math.hypot(x1 - x0, y1 - y0), nx = (y0 - y1) / el * -1, ny = (x0 - x1) / el * -1;
      // outward normal of a clockwise profile
      const ox = -(y1 - y0) / el, oy = (x1 - x0) / el, N = [X.x * ox + Y.x * oy, X.y * ox + Y.y * oy, X.z * ox + Y.z * oy], base = d.p.length / 3, wear = k % 2 ? 1.14 : k === 4 ? 0.7 : 1;
      for (let s = 0; s <= n; s++) for (const e of [0, 1]) { d.p.push(...P(k + e, s)); d.n.push(...N); d.u.push(uo + per + e * el, vo + s / n * L); d.c.push(wear * (s === 0 || s === n ? 0.8 : 1)); }
      for (let s = 0; s < n; s++) { const o = base + s * 2; d.i.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      per += el;
    }
    for (const s of [0, n]) { const base = d.p.length / 3, sg = s ? 1 : -1; for (let k = 0; k < 8; k++) { d.p.push(...P(k, s)); d.n.push(dir.x * sg, dir.y * sg, dir.z * sg); d.u.push(uo + prof[k][0], vo + prof[k][1]); d.c.push(0.72); } for (let k = 1; k < 7; k++) s ? d.i.push(base, base + k + 1, base + k) : d.i.push(base, base + k, base + k + 1); }
    fixWinding(d); this.raw(mat, d, tint);
  }
  // round timber from a to b
  log(mat, a, b, r0, r1 = r0, { tint = 1, sides = 11, segs = 0, rough = 0.07, endMat = null, endTint = 1 } = {}) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B), n = segs || Math.max(2, Math.min(7, Math.round(L / 0.8))), pts = [], sd = this.R() * 99;
    for (let s = 0; s <= n; s++) pts.push(A.clone().lerp(B, s / n).add(new THREE.Vector3(this.r(1), this.r(0.4), this.r(1)).multiplyScalar(s && s < n ? r0 * 0.09 : 0)));
    this.tube(mat, pts, s => r0 + (r1 - r0) * s, { tint, sides, bump: (a, s) => 1 + (noise2(Math.cos(a) * 1.6 + sd, s * L * 1.1 + Math.sin(a) * 1.6) - 0.5) * 2 * rough, caps: endMat || mat, capTint: endTint });
  }
  tube(mat, pts, rad, { tint = 1, sides = 7, bump = null, caps = null, capTint = 1, shade = null } = {}) {
    const d = { p: [], n: [], u: [], c: [], i: [] }, n = pts.length - 1, X = new THREE.Vector3(), Y = new THREE.Vector3(), T = new THREE.Vector3(), uo = this.R() * 5; let len = 0;
    const T0 = pts[1].clone().sub(pts[0]).normalize(); X.crossVectors(Math.abs(T0.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0), T0).normalize();
    const cap = []; const RR = typeof rad === 'function' ? rad : () => rad;
    for (let s = 0; s <= n; s++) {
      T.copy(pts[Math.min(n, s + 1)]).sub(pts[Math.max(0, s - 1)]).normalize(); X.addScaledVector(T, -X.dot(T)).normalize(); Y.crossVectors(T, X);
      if (s) len += pts[s].distanceTo(pts[s - 1]); const r = RR(s / n), circ = Math.max(0.2, Math.round(2 * Math.PI * r * 5) / 5), ring = [];
      for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, q = r * (bump ? bump(k === sides ? 0 : a, s / n) : 1), cx = Math.cos(a), sy = Math.sin(a), nx = X.x * cx + Y.x * sy, ny = X.y * cx + Y.y * sy, nz = X.z * cx + Y.z * sy; d.p.push(pts[s].x + nx * q, pts[s].y + ny * q, pts[s].z + nz * q); d.n.push(nx, ny, nz); d.u.push(uo + k / sides * circ, len); d.c.push(shade ? shade(s / n, a) : 1); ring.push(d.p.length / 3 - 1); }
      if (caps && (s === 0 || s === n)) cap.push([ring, T.clone().multiplyScalar(s ? 1 : -1), pts[s].clone(), X.clone(), Y.clone()]);
    }
    for (let s = 0; s < n; s++) for (let k = 0; k < sides; k++) { const o = s * (sides + 1) + k, e = o + sides + 1; d.i.push(o, o + 1, e, o + 1, e + 1, e); }
    this.raw(mat, d, tint);
    for (const [ring, nn, c, x, y] of cap) { const e = { p: [c.x + nn.x * 0.006, c.y + nn.y * 0.006, c.z + nn.z * 0.006], n: [nn.x, nn.y, nn.z], u: [0, 0], c: [0.8], i: [] }; for (const q of ring) { const v = [d.p[q * 3], d.p[q * 3 + 1], d.p[q * 3 + 2]]; e.p.push(...v); e.n.push(nn.x, nn.y, nn.z); const w = new THREE.Vector3(...v).sub(c); e.u.push(w.dot(x), w.dot(y)); e.c.push(1.05); } for (let k = 1; k < ring.length; k++) e.i.push(0, k, k + 1); fixWinding(e); this.raw(caps, e, capTint); }
  }
  rope(mat, a, b, sag = 0.3, r = 0.02, o = {}) { const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)); } this.tube(mat, pts, r, { sides: 5, ...o }); }
  coil(mat, x, y, z, R = 0.28, r = 0.022, turns = 5) { const pts = []; for (let k = 0; k <= turns * 14; k++) { const a = k / 14 * Math.PI * 2, t = k / (turns * 14); pts.push(new THREE.Vector3(x + Math.cos(a) * (R - (k % 28 > 14 ? 0.03 : 0) + this.r(0.012)), y + r + t * r * 2 * turns * 0.8, z + Math.sin(a) * (R + this.r(0.012)))); } this.tube(mat, pts, r, { sides: 5 }); }
  lathe(mat, prof, x, y, z, { tint = 1, seg = 20, us = 1 } = {}) { const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg); g.translate(x, y, z); let h = 0; for (let k = 1; k < prof.length; k++) h += Math.hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1]); this.geo(mat, g, tint, Math.max(1, Math.round(prof.reduce((m, p) => Math.max(m, p[0]), 0) * 6.28)) * us, h); }
  // settled snow on a w (x) by l (z) top, centred, y = 0 underneath; rounded, uneven, hanging over a little
  snow(w, l, h = 0.12, { over = 0.03, res = 0.16, patch = 0, tint = 1, mat = 'snow', droop = 0.05 } = {}) {
    const nx = clamp(Math.round(w / res), 3, 60), nz = clamp(Math.round(l / res), 3, 220), d = { p: [], n: [], u: [], c: [], i: [] }, sd = this.R() * 99, W = w / 2 + over, L = l / 2 + over;
    const e = Math.min(0.5, 0.3 + h) * Math.min(1, Math.min(w, l) * 1.6), warp = t => Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.5));
    const hy = (x, z) => { const ed = Math.min(W - Math.abs(x), L - Math.abs(z)), k = clamp(ed / e), dome = Math.sqrt(Math.max(0, 1 - (1 - k) * (1 - k))); const nn = noise2(x * 1.7 + sd, z * 1.7), n2 = noise2(x * 5 + sd, z * 5); let y = h * dome * (0.55 + nn * 0.75 + n2 * 0.14); if (patch) y -= h * patch * smooth(0.35, 0.62, noise2(x * 1.1 + sd * 2, z * 0.8 + 4)) * 1.4; if (ed < 0.004) y -= droop * (0.4 + nn); return y; };
    const V = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = warp(i / nx * 2 - 1) * W, z = warp(j / nz * 2 - 1) * L; V.push([x + (noise2(z * 2 + sd, 3) - 0.5) * 0.05 * (Math.abs(x) / W), hy(x, z), z + (noise2(x * 2 + sd, 8) - 0.5) * 0.05 * (Math.abs(z) / L)]); }
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const o = (a, b) => V[clamp(b, 0, nz) * (nx + 1) + clamp(a, 0, nx)], v = o(i, j), a = o(i - 1, j), b = o(i + 1, j), c = o(i, j - 1), f = o(i, j + 1); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = f[0] - c[0], vy = f[1] - c[1], vz = f[2] - c[2]; let X = vy * uz - vz * uy, Y = vz * ux - vx * uz, Z = vx * uy - vy * ux; const q = Math.hypot(X, Y, Z) || 1; d.p.push(...v); d.n.push(X / q, Y / q, Z / q); d.u.push(v[0] + sd, v[2]); d.c.push(0.92 + 0.08 * clamp(v[1] / h)); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, c = a + nx + 1; d.i.push(a, c, a + 1, a + 1, c, c + 1); }
    this.raw(mat, d, tint);
  }
  snowAt(x, y, z, w, l, h, ry = 0, o = {}) { this.push(x, y, z, ry); this.snow(w, l, h, o); this.pop(); }
  // a heap with a soft, uneven outline that runs out to nothing: wind drift (sharp = 2) or a settled patch (sharp = 0.6).
  // ground(x, z), in world metres, makes it lie on the land; without it the heap lies on local y = 0
  drift(w, l, h, { ground = null, sharp = 2, rings = 7, seg = 26, skew = 0, rise = 99, tint = 1 } = {}) {
    const d = { p: [], n: [], u: [], c: [], i: [] }, sd = this.R() * 99, gy = this.top.elements[13], at = (r, a) => {
      const c = Math.cos(a), s = Math.sin(a), q = r * (0.8 + 0.4 * noise2(c * 1.6 + sd, s * 1.6 + 7) + (sharp < 1 ? 0.3 * (noise2(c * 4.5 + sd, s * 4.5) - 0.5) : 0)), x = c * q * w / 2, z = s * q * l / 2; let y = h * Math.pow(Math.max(0, 1 - r * r), sharp) * (0.75 + 0.5 * noise2(x * 1.4 + sd, z * 1.4)) * (1 + skew * c) - 0.035 * r * r;
      if (ground) { const p = this.world(x, 0, z); y += Math.min(rise, ground(p.x, p.z) - gy); } return [x, y, z]; };
    for (let j = 0; j <= rings; j++) for (let k = 0; k <= seg; k++) { const r = Math.max(0.001, (j / rings) ** 0.85), a = k / seg * 6.2832, p = at(r, a), e = 0.03, A = at(r + e, a), B = at(r, a + e / Math.max(r, 0.2)); const ux = A[0] - p[0], uy = A[1] - p[1], uz = A[2] - p[2], vx = B[0] - p[0], vy = B[1] - p[1], vz = B[2] - p[2]; let X = vy * uz - vz * uy, Y = vz * ux - vx * uz, Z = vx * uy - vy * ux; if (Y < 0) { X = -X; Y = -Y; Z = -Z; } const q = Math.hypot(X, Y, Z) || 1; d.p.push(...p); d.n.push(j ? X / q : 0, j ? Y / q : 1, j ? Z / q : 0); d.u.push(p[0] + sd, p[2]); d.c.push(1); }
    for (let j = 0; j < rings; j++) for (let k = 0; k < seg; k++) { const o = j * (seg + 1) + k, e = o + seg + 1; d.i.push(o, o + 1, e, o + 1, e + 1, e); }
    this.raw('snow', d, tint);
  }
  driftAt(x, y, z, w, l, h, ry = 0, o = {}) { this.push(x, y, z, ry); this.drift(w, l, h, o); this.pop(); }
  // round snow cap on a post
  cap(x, y, z, r, h = r * 0.8) { const p = []; for (let k = 0; k <= 7; k++) { const a = k / 7 * Math.PI / 2; p.push([r * 1.12 * Math.cos(a) + 0.0005, y + h * Math.sin(a)]); } p.unshift([r * 0.98, y - 0.03]); this.lathe('snow', p, x, 0, z, { seg: 11 }); }
  icicles(a, b, count, len = 0.35, r = 0.018, mat = 'ice') { // along the edge a-b
    for (let k = 0; k < count; k++) { const t = (k + this.R()) / count, l = len * (0.2 + this.R() ** 2 * 1.1) * (0.55 + noise2(t * 7 + a[0], a[2]) * 0.9), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t, q = r * (0.6 + l * 1.4), p = [], n = l > 0.3 ? 6 : 4, ph = this.R() * 9; for (let s = 0; s <= n; s++) { const u = s / n; p.push([Math.max(0.0008, q * Math.pow(1 - u, 0.75) * (1 + 0.14 * Math.sin(u * l * 60 + ph))), -u * l]); } p.reverse(); this.lathe(mat, p, x, y + 0.015, z, { seg: l > 0.2 ? 6 : 5 }); }
  }
  build(materials, group) {
    for (const [name, b] of this.buckets) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); const mat = materials(name); const m = new THREE.Mesh(g, mat); m.name = 'kit:' + name; m.castShadow = !mat.transparent && name !== 'snow'; // settled snow hugs what already casts, and its thin sheet would only shadow itself
      m.receiveShadow = true; group.add(m); }
    this.buckets.clear();
  }
}
function fixWinding(d) { // make every triangle agree with its normals
  for (let k = 0; k < d.i.length; k += 3) { const [a, b, c] = [d.i[k] * 3, d.i[k + 1] * 3, d.i[k + 2] * 3], p = d.p, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; if ((uy * vz - uz * vy) * d.n[a] + (uz * vx - ux * vz) * d.n[a + 1] + (ux * vy - uy * vx) * d.n[a + 2] < 0) { const t = d.i[k + 1]; d.i[k + 1] = d.i[k + 2]; d.i[k + 2] = t; } }
}

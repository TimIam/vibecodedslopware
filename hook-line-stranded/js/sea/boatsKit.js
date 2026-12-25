// Geometry kit for the boats: collects parts per material into a few merged meshes, with vertex AO baked from a
// coarse voxel grid at the end. Everything is in boat-local metres, bow +Z, up +Y.
import * as THREE from 'three';
import { rng, lerp, clamp } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export { V };
const _c = new THREE.Color(), _v = V(0, 0, 0), _n = V(0, 0, 0), UP = V(0, 1, 0);
export const col = c => { _c.set(c); return [_c.r, _c.g, _c.b]; };

export class Kit {
  constructor(seed = 1) { this.b = {}; this.stack = [new THREE.Matrix4()]; this.r = rng(seed); this.subs = []; this.d = { color: 0x9a7650, paint: 0, wear: 0.4 }; }
  get m() { return this.stack[this.stack.length - 1]; }
  at(x, y, z, ry = 0, rx = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));
    this.stack.push(this.m.clone().multiply(m)); return this;
  }
  end() { this.stack.pop(); return this; }
  group(x, y, z, ry, rx, rz, s, fn) { this.at(x, y, z, ry, rx, rz, s); fn(); this.end(); return this; }
  // raw arrays in local space
  push(mat, pos, nor, uv, idx, o = {}) {
    const B = this.b[mat] ||= { pos: [], nor: [], uv: [], col: [], surf: [], idx: [] }, base = B.pos.length / 3, m = this.m, nm = new THREE.Matrix3().getNormalMatrix(m);
    const flip = m.determinant() < 0, n = pos.length / 3, dc = o.cols ? null : col(o.color ?? this.d.color), j = o.jitter ?? 0.06, k = 1 + (this.r() - 0.5) * 2 * j;
    const s = o.surf || [o.paint ?? this.d.paint, o.wear ?? this.d.wear, o.hull ? 1 : 0, 1], u0 = o.uvr === false ? 0 : this.r() * 7, v0 = o.uvr === false ? 0 : this.r() * 7;
    for (let i = 0; i < n; i++) {
      _v.fromArray(pos, i * 3).applyMatrix4(m); _n.fromArray(nor, i * 3).applyMatrix3(nm).normalize();
      B.pos.push(_v.x, _v.y, _v.z); B.nor.push(_n.x, _n.y, _n.z); B.uv.push(uv[i * 2] + u0, uv[i * 2 + 1] + v0);
      if (o.cols) B.col.push(o.cols[i * 3] * k, o.cols[i * 3 + 1] * k, o.cols[i * 3 + 2] * k); else B.col.push(dc[0] * k, dc[1] * k, dc[2] * k);
      if (o.surfs) B.surf.push(o.surfs[i * 4], o.surfs[i * 4 + 1], o.surfs[i * 4 + 2], o.surfs[i * 4 + 3]); else B.surf.push(s[0], s[1], s[2], s[3]);
    }
    for (let i = 0; i < idx.length; i += 3) flip ? B.idx.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]) : B.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    return this;
  }
  // grid surface. fn(i,j) -> [x,y,z,u,v, color?, shade?]; smooth normals; o.flip turns it over
  grid(mat, ni, nj, fn, o = {}) {
    const pos = [], uv = [], idx = [], cols = o.shade || o.colorFn ? [] : null, surfs = o.surfFn ? [] : null, base = col(o.color ?? this.d.color);
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) {
      const p = fn(i, j); pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]);
      if (cols) { const c = o.colorFn ? o.colorFn(i, j) : base, s = p[5] ?? 1; cols.push(c[0] * s, c[1] * s, c[2] * s); }
      if (surfs) surfs.push(...o.surfFn(i, j));
    }
    const w = nj + 1;
    for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1; o.flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return this.push(mat, pos, g.attributes.normal.array, uv, idx, { ...o, cols, surfs });
  }
  // chamfered block, grain along its longest side; knock = random corner damage
  box(mat, w, h, l, o = {}) {
    const c = Math.min(o.bevel ?? 0.012, w * 0.3, h * 0.3, l * 0.3), k = o.knock ?? 0, x = w / 2, y = h / 2, z = l / 2;
    const jit = []; for (let i = 0; i < 8; i++) jit.push([(this.r() - 0.5) * k, (this.r() - 0.5) * k, (this.r() - 0.5) * k]);
    const pos = [], nor = [], uv = [], idx = [], dims = [w, h, l], long = l >= w && l >= h ? 2 : w >= h ? 0 : 1;
    const P = (sx, sy, sz, ax) => { const J = jit[(sx > 0 ? 1 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 4 : 0)]; return [sx * (ax === 0 ? x : x - c) + J[0], sy * (ax === 1 ? y : y - c) + J[1], sz * (ax === 2 ? z : z - c) + J[2]]; };
    const poly = (pts, n) => { const b = pos.length / 3, a = V(...pts[1]).sub(V(...pts[0])), e = V(...pts[2]).sub(V(...pts[0])), rev = a.cross(e).dot(V(...n)) < 0; if (rev) pts.reverse();
      for (const p of pts) { pos.push(...p); nor.push(...n); const ax = Math.abs(n[0]) > 0.8 ? 0 : Math.abs(n[1]) > 0.8 ? 1 : 2, oth = [0, 1, 2].filter(q => q !== long && q !== ax); uv.push(ax === long ? p[oth[0]] * 0.3 : p[long], ax === long ? p[oth[1]] : p[oth[0]]); }
      for (let i = 2; i < pts.length; i++) idx.push(b, b + i - 1, b + i); };
    const S = [-1, 1], q = Math.SQRT1_2, t = 0.57735;
    for (let ax = 0; ax < 3; ax++) for (const s of S) { const n = [0, 0, 0]; n[ax] = s; const f = (a, b) => { const v = [0, 0, 0]; v[ax] = s; v[(ax + 1) % 3] = a; v[(ax + 2) % 3] = b; return P(...v, ax); }; poly([f(-1, -1), f(1, -1), f(1, 1), f(-1, 1)], n); }
    if (o.bevel !== 0) {
      for (let ax = 0; ax < 3; ax++) { const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3; for (const s of S) for (const r of S) { const f = (e, face) => { const v = [0, 0, 0]; v[ax] = e; v[a1] = s; v[a2] = r; return P(...v, face); }, n = [0, 0, 0]; n[a1] = s * q; n[a2] = r * q; poly([f(-1, a1), f(1, a1), f(1, a2), f(-1, a2)], n); } }
      for (const a of S) for (const b of S) for (const d of S) poly([P(a, b, d, 0), P(a, b, d, 1), P(a, b, d, 2)], [a * t, b * t, d * t]);
    }
    return this.push(mat, pos, nor, uv, idx, o);
  }
  // block w (sideways) x h (up) from a to b
  beam(mat, a, b, w, h, o = {}) {
    a = Array.isArray(a) ? V(...a) : a; b = Array.isArray(b) ? V(...b) : b;
    const d = b.clone().sub(a), l = d.length(); d.normalize(); const up = Math.abs(d.y) > 0.98 ? V(0, 0, 1) : o.up || UP, x = V(0, 0, 0).crossVectors(up, d).normalize(), y = V(0, 0, 0).crossVectors(d, x), m = new THREE.Matrix4().makeBasis(x, y, d).setPosition(a.add(b).multiplyScalar(0.5));
    this.stack.push(this.m.clone().multiply(m)); this.box(mat, w, h, l + (o.over || 0), o); this.stack.pop(); return this;
  }
  // round bar / rope / log along points. r number or t=>r. o.curve smooths through the points
  tube(mat, pts, r, o = {}) {
    pts = pts.map(p => Array.isArray(p) ? V(...p) : p); if (pts.length > 2 && o.curve !== false) { const c = new THREE.CatmullRomCurve3(pts, !!o.closed, 'centripetal'); pts = c.getPoints(o.steps || pts.length * 5); } else if (o.steps) { const [a, b] = [pts[0], pts[pts.length - 1]]; if (pts.length === 2) pts = Array.from({ length: o.steps + 1 }, (_, i) => a.clone().lerp(b, i / o.steps)); }
    const n = pts.length - 1, sg = o.segs || 8, R = typeof r === 'function' ? r : () => r, pos = [], nor = [], uv = [], idx = [], rough = o.rough || 0; let L = 0, nx = null;
    const ropeUV = mat === 'rope'; const rs = []; if (rough) for (let i = 0; i <= n; i++) rs.push(Array.from({ length: sg }, () => 1 + (this.r() - 0.5) * rough));
    for (let i = 0; i <= n; i++) {
      const p = pts[i], T = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); if (i) L += p.distanceTo(pts[i - 1]);
      if (!nx) nx = V(0, 0, 0).crossVectors(Math.abs(T.y) > 0.9 ? V(1, 0, 0) : UP, T).normalize(); else nx.addScaledVector(T, -nx.dot(T)).normalize();
      const ny = V(0, 0, 0).crossVectors(T, nx), rad = R(i / n);
      for (let s = 0; s <= sg; s++) { const a = s / sg * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), k = rough ? rs[i][s % sg] : 1, N = nx.clone().multiplyScalar(c).addScaledVector(ny, q);
        pos.push(p.x + N.x * rad * k, p.y + N.y * rad * k, p.z + N.z * rad * k); nor.push(N.x, N.y, N.z); uv.push(ropeUV ? L / (rad * 11) : L, ropeUV ? s / sg : s / sg * rad * 6.28); }
    }
    const w = sg + 1; for (let i = 0; i < n; i++) for (let s = 0; s < sg; s++) { const a = i * w + s, b = a + 1, c = a + w, d = c + 1; idx.push(a, b, c, b, d, c); }
    if (!o.closed && o.caps !== false) for (const e of [0, n]) { const T = pts[e].clone().sub(pts[e ? e - 1 : 1]).normalize(), b = pos.length / 3; for (let s = 0; s <= sg; s++) { const q = (e * w + s) * 3; pos.push(pos[q], pos[q + 1], pos[q + 2]); nor.push(T.x, T.y, T.z); const a = s / sg * 6.283; uv.push(Math.cos(a) * R(e / n) * 0.3, Math.sin(a) * R(e / n)); } for (let s = 1; s < sg - 0; s++) e ? idx.push(b, b + s, b + s + 1) : idx.push(b, b + s + 1, b + s); }
    return this.push(mat, pos, nor, uv, idx, { ...o, uvr: ropeUV ? false : o.uvr });
  }
  rope(pts, r = 0.012, o = {}) { return this.tube('rope', pts, r, { segs: 6, color: 0xb99b68, ...o }); }
  // rope hanging between two points
  sag(a, b, drop, r = 0.012, o = {}) { const p = []; for (let i = 0; i <= 8; i++) { const t = i / 8; p.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)]); } return this.tube(o.mat || 'rope', p, r, { segs: 5, color: 0xb99b68, steps: 14, ...o }); }
  // turned shape: profile [[r,y],...] bottom to top, axis +Y
  lathe(mat, prof, o = {}) {
    const sg = o.segs || 16, crisp = o.crisp ?? 0.6; const rows = []; // split rows at hard corners
    const P = prof; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue; const n = [b[1] - a[1], -(b[0] - a[0])], l = Math.hypot(...n); rows.push({ a, b, n: [n[0] / l, n[1] / l] }); }
    const pos = [], nor = [], uv = [], idx = []; let L = 0;
    rows.forEach((s, i) => { const p = rows[i - 1], q = rows[i + 1], bl = (A, B) => { if (!B || A.n[0] * B.n[0] + A.n[1] * B.n[1] < crisp) return A.n; const x = A.n[0] + B.n[0], y = A.n[1] + B.n[1], l = Math.hypot(x, y); return [x / l, y / l]; }; const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), base = pos.length / 3;
      for (const [e, n, u] of [[s.a, bl(s, p), L], [s.b, bl(s, q), L + len]]) for (let k = 0; k <= sg; k++) { const t = k / sg * Math.PI * 2, c = Math.cos(t), z = Math.sin(t); pos.push(e[0] * c, e[1], e[0] * z); nor.push(n[0] * c, n[1], n[0] * z); uv.push(u, t * Math.max(s.a[0], s.b[0])); }
      L += len; const w = sg + 1; for (let k = 0; k < sg; k++) { const a = base + k, b = a + 1, c = a + w, d = c + 1; idx.push(a, c, b, b, c, d); } });
    return this.push(mat, pos, nor, uv, idx, o);
  }
  cyl(mat, r, h, o = {}) { const b = Math.min(o.bevel ?? 0.01, r * 0.4, h * 0.3), r2 = o.r2 ?? r; return this.lathe(mat, [[0, 0], [r - b, 0], [r, b], [r2, h - b], [r2 - b, h], [0, h]], o); }
  ball(mat, r, o = {}) { const p = []; for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r * (o.sy || 1)]); } return this.lathe(mat, p, o); }
  geom(mat, g, o = {}) { const n = g.index ? null : g.attributes.position.count; return this.push(mat, g.attributes.position.array, g.attributes.normal.array, g.attributes.uv.array, g.index ? g.index.array : Array.from({ length: n }, (_, i) => i), o); }
  // flat panel with holes, from a to b along the ground, h high. holes [[u0,v0,u1,v1,corner]] in metres
  wall(mat, a, b, h, holes = [], o = {}) {
    const t = o.t ?? 0.05, d = V(b[0] - a[0], 0, b[2] - a[2]), L = d.length(); d.normalize();
    const s = new THREE.Shape(o.outline ? o.outline(L, h).map(p => new THREE.Vector2(...p)) : [[0, 0], [L, 0], [L, o.h2 ?? h], [0, h]].map(p => new THREE.Vector2(...p)));
    for (const q of holes) s.holes.push(rr(q[0], q[1], q[2], q[3], q[4] ?? 0.06, true));
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 4 }), z = V(0, 0, 0).crossVectors(d, UP), m = new THREE.Matrix4().makeBasis(d, UP, z).setPosition(V(...a).addScaledVector(z, -t / 2));
    this.stack.push(this.m.clone().multiply(m)); this.geom(mat, g, { ...o, surf: [o.paint ?? 0, o.wear ?? 0.4, 0, -0.9] }); // big faces: no baked AO, it would show the triangles
    for (const q of holes) { if (q[5] === 'door') continue; const w = q[2] - q[0], H = q[3] - q[1], rad = q[4] ?? 0.06, f = o.frame ?? 0.045; // frames and glass
      const outer = rr(q[0] - f, q[1] - f, q[2] + f, q[3] + f, rad + f); outer.holes.push(rr(q[0] + 0.008, q[1] + 0.008, q[2] - 0.008, q[3] - 0.008, rad, true));
      const fg = new THREE.ExtrudeGeometry(outer, { depth: t + 0.03, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 4 }); fg.translate(0, 0, -0.015);
      this.geom(o.frameMat || 'wood', fg, { color: o.frameColor ?? 0x7a4a26, paint: o.framePaint ?? 0, wear: 0.15 });
      this.at(q[0] + w / 2, q[1] + H / 2, t / 2); this.push('glass', [-w / 2, -H / 2, 0, w / 2, -H / 2, 0, w / 2, H / 2, 0, -w / 2, H / 2, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 0, w, 0, w, H, 0, H], [0, 1, 2, 0, 2, 3]); this.end(); }
    this.stack.pop(); return this;
  }
  sub(name, x, y, z, ry = 0) { const k = new Kit(this.r() * 1e6 | 0); k.name = name; k.place = [x, y, z, ry]; this.subs.push(k); return k; }
  build(mats, parent, { ao = true } = {}) {
    if (ao) bakeAO(this.b);
    const out = {};
    for (const [name, B] of Object.entries(this.b)) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(B.col, 3)); g.setAttribute('aSurf', new THREE.Float32BufferAttribute(B.surf, 4)); g.setIndex(B.idx);
      const m = new THREE.Mesh(g, mats[name]); m.name = name; m.castShadow = name !== 'glass' && name !== 'glow' && name !== 'water'; m.receiveShadow = m.castShadow; parent.add(m); out[name] = m;
    }
    for (const s of this.subs) { const g = new THREE.Group(); g.name = s.name; g.position.set(s.place[0], s.place[1], s.place[2]); g.rotation.y = s.place[3]; s.build(mats, g, { ao: false }); parent.add(g); out[s.name] = g; }
    return out;
  }
}
function rr(x0, y0, x1, y1, r, hole) { r = Math.min(r, (x1 - x0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3); const p = hole ? new THREE.Path() : new THREE.Shape(); p.moveTo(x0 + r, y0); p.lineTo(x1 - r, y0); p.quadraticCurveTo(x1, y0, x1, y0 + r); p.lineTo(x1, y1 - r); p.quadraticCurveTo(x1, y1, x1 - r, y1); p.lineTo(x0 + r, y1); p.quadraticCurveTo(x0, y1, x0, y1 - r); p.lineTo(x0, y0 + r); p.quadraticCurveTo(x0, y0, x0 + r, y0); return p; }

// Mark the voxels every triangle passes through, then look out of each vertex along a few directions.
const DIRS = (() => { const d = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(1 - y * y), a = i * 2.39996; d.push([Math.cos(a) * r, y, Math.sin(a) * r]); } return d; })();
function bakeAO(b) {
  const solid = ['wood', 'metal', 'cloth'].map(k => b[k]).filter(Boolean); if (!solid.length) return;
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (const B of solid) for (let i = 0; i < B.pos.length; i++) { const a = i % 3, v = B.pos[i]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
  const vol = (mx[0] - mn[0] + 1) * (mx[1] - mn[1] + 1) * (mx[2] - mn[2] + 1), S = Math.max(0.085, Math.cbrt(vol / 3.2e6)), nx = Math.ceil((mx[0] - mn[0]) / S) + 3, ny = Math.ceil((mx[1] - mn[1]) / S) + 3, nz = Math.ceil((mx[2] - mn[2]) / S) + 3, G = new Uint8Array(nx * ny * nz);
  const id = (x, y, z) => { const i = ((x - mn[0]) / S + 1) | 0, j = ((y - mn[1]) / S + 1) | 0, k = ((z - mn[2]) / S + 1) | 0; return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
  for (const B of solid) { const p = B.pos, I = B.idx; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, q = I[t + 1] * 3, c = I[t + 2] * 3, e = Math.max(Math.abs(p[a] - p[q]), Math.abs(p[a + 1] - p[q + 1]), Math.abs(p[a + 2] - p[q + 2]), Math.abs(p[a] - p[c]), Math.abs(p[a + 1] - p[c + 1]), Math.abs(p[a + 2] - p[c + 2])), n = Math.min(80, Math.ceil(e / S * 1.05)) || 1;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, k = id(p[a] * w + p[q] * u + p[c] * v, p[a + 1] * w + p[q + 1] * u + p[c + 1] * v, p[a + 2] * w + p[q + 2] * u + p[c + 2] * v); if (k >= 0) G[k] = 1; } } }
  for (const k of ['wood', 'metal', 'cloth', 'rope']) { const B = b[k]; if (!B) continue;
    for (let i = 0; i < B.pos.length; i += 3) { if (B.surf[i / 3 * 4 + 3] < 0) continue; const x = B.nor[i], y = B.nor[i + 1], z = B.nor[i + 2], ox = B.pos[i] + x * S * 1.5, oy = B.pos[i + 1] + y * S * 1.5, oz = B.pos[i + 2] + z * S * 1.5; let hit = 0, tot = 0;
      for (const d of DIRS) { const c = d[0] * x + d[1] * y + d[2] * z; if (c < 0.12) continue; tot += c; for (let s = 1; s <= 9; s++) { const l = S * s * (0.8 + s * 0.12), q = id(ox + d[0] * l, oy + d[1] * l, oz + d[2] * l); if (q >= 0 && G[q]) { hit += c * (1 - s / 12); break; } } }
      B.surf[i / 3 * 4 + 3] *= clamp(1 - hit / (tot || 1) * 0.95, 0.12, 1); } }
}

// 1D curve through [[t,v],...], monotone cubic so hull lines stay fair without overshoot
export function curve(k) {
  const n = k.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((k[i + 1][1] - k[i][1]) / (k[i + 1][0] - k[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return t => { t = clamp(t, k[0][0], k[n - 1][0]); let i = 0; while (i < n - 2 && t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], s = (t - k[i][0]) / h, s2 = s * s, s3 = s2 * s; return (2 * s3 - 3 * s2 + 1) * k[i][1] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * k[i + 1][1] + (s3 - s2) * h * m[i + 1]; };
}

// bar with a fixed cross-section (profile, counter-clockwise [x sideways, y up]) following points; stays upright
Kit.prototype.sweep = function (mat, pts, prof, o = {}) {
  const n = pts.length - 1, m = prof.length, L = [0], fr = []; for (let i = 1; i <= n; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  for (let i = 0; i <= n; i++) { const T = pts[Math.min(n, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), X = V(0, 0, 0).crossVectors(UP, T).normalize(), k = o.scale ? o.scale(i / n) : 1; fr.push([X, V(0, 0, 0).crossVectors(T, X), k]); }
  const pos = [], nor = [], uv = [], idx = []; let g = 0;
  for (let e = 0; e < m; e++) { const a = prof[e], b = prof[(e + 1) % m], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, base = pos.length / 3;
    for (let i = 0; i <= n; i++) for (const p of [a, b]) { const [X, Y, k] = fr[i]; pos.push(pts[i].x + (X.x * p[0] + Y.x * p[1]) * k, pts[i].y + (X.y * p[0] + Y.y * p[1]) * k, pts[i].z + (X.z * p[0] + Y.z * p[1]) * k); nor.push(X.x * nx + Y.x * ny, X.y * nx + Y.y * ny, X.z * nx + Y.z * ny); uv.push(L[i], g + (p === a ? 0 : l)); }
    g += l; for (let i = 0; i < n; i++) { const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, b, c, b, d, c); } }
  for (const i of [0, n]) { const base = pos.length / 3, [X, Y, k] = fr[i], T = V(0, 0, 0).crossVectors(X, Y).multiplyScalar(i ? 1 : -1); for (const p of prof) { pos.push(pts[i].x + (X.x * p[0] + Y.x * p[1]) * k, pts[i].y + (X.y * p[0] + Y.y * p[1]) * k, pts[i].z + (X.z * p[0] + Y.z * p[1]) * k); nor.push(T.x, T.y, T.z); uv.push(p[0], p[1]); } for (let j = 2; j < m; j++) i ? idx.push(base, base + j - 1, base + j) : idx.push(base, base + j, base + j - 1); }
  return this.push(mat, pos, nor, uv, idx, o);
};
export const rectProf = (w, h, c = 0.012) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]];
export const roundProf = (r, n = 8, sy = 1) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.2832) * r, Math.sin(i / n * 6.2832) * r * sy]);

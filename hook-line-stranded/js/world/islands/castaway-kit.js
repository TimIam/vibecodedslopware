// Castaway Cay: geometry kit. Everything is built from two generators (loft = flat-faced sections, tube = round
// sections) and collected in a Batch that merges per material, so a hundred props cost a handful of draw calls.
import * as THREE from 'three';
import { rng, noise2, lerp, clamp, TAU } from '../../core/util.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), Array.isArray(s) ? V(...s) : V(s, s, s));
export const hex = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const curve = (pts, n = 24) => new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p))).getPoints(n);

function geo(pos, uv, idx, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
// sections: arrays of Vector3 corners, same count. Faces between corners stay crisp. shade(i 0..1, k corner) -> grey.
export function loft(sections, { caps = true, uv0 = [0, 0], shade, open = false } = {}) {
  const S = sections.length, K = sections[0].length, F = open ? K - 1 : K, pos = [], uv = [], idx = [], col = [];
  const len = [0]; for (let i = 1; i < S; i++) len[i] = len[i - 1] + sections[i][0].distanceTo(sections[i - 1][0]);
  let per = 0;
  for (let k = 0; k < F; k++) {
    const k2 = (k + 1) % K, w = sections[S >> 1][k].distanceTo(sections[S >> 1][k2]), base = pos.length / 3;
    for (let i = 0; i < S; i++) for (const [q, du] of [[k, 0], [k2, w]]) {
      const p = sections[i][q]; pos.push(p.x, p.y, p.z); uv.push(uv0[0] + (per + du) * 2, uv0[1] + len[i]);
      const c = shade ? shade(i / (S - 1), q) : 1; col.push(c, c, c);
    }
    for (let i = 0; i < S - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    per += w;
  }
  if (caps && !open) for (const e of [0, S - 1]) {
    const b = pos.length / 3; for (let k = 0; k < K; k++) { const p = sections[e][k]; pos.push(p.x, p.y, p.z); uv.push(uv0[0] + p.y * 2 + p.x, uv0[1] + p.z * 0.4); const c = 0.72; col.push(c, c, c); }
    for (let k = 1; k < K - 1; k++) e ? idx.push(b, b + k, b + k + 1) : idx.push(b, b + k + 1, b + k);
  }
  const g = geo(pos, uv, idx, col);
  // make sure faces look outward whatever the corner order was
  const c = V(), n = V(), p = V(), a = g.attributes.position, nn = g.attributes.normal; for (const s of sections[S >> 1]) c.add(s); c.divideScalar(K);
  let dot = 0; for (let k = 0; k < F; k++) { const i = k * S * 2 + (S >> 1) * 2; p.fromBufferAttribute(a, i).sub(c); n.fromBufferAttribute(nn, i); dot += p.dot(n); }
  if (dot < 0 && !open) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) { const t = q[i]; q[i] = q[i + 1]; q[i + 1] = t; } g.computeVertexNormals(); }
  return g;
}
// An old board, long axis X, centred. Chamfered, slightly cupped and bowed, ends chewed by the sea.
export function board(l, w, t, { seed = 1, warp = 1, rag = 1, n = 0, taper = 0 } = {}) {
  const r = rng(seed * 7919 + 13), N = n || Math.max(3, Math.min(14, Math.ceil(l / 0.3))), c = Math.min(t, w) * 0.24, W = w / 2, T = t / 2, sec = [];
  const cor = [[W - c, T], [W, T - c], [W, -T + c], [W - c, -T], [-W + c, -T], [-W, -T + c], [-W, T - c], [-W + c, T]];
  const chew = cor.map(() => [(r() - 0.5) * 0.05 * rag, (r() - 0.5) * 0.05 * rag]), bow = (r() - 0.5) * 0.02 * l * warp, tw = (r() - 0.5) * 0.09 * warp, o = r() * 99;
  for (let i = 0; i <= N; i++) {
    const u = i / N, x = (u - 0.5) * l, e = 1 - taper * u, y0 = bow * (1 - 4 * (u - 0.5) ** 2), a = tw * (u - 0.5);
    sec.push(cor.map(([z, y], k) => { const j = i && i < N ? 0 : 1, zz = z * e * (1 + (noise2(o + u * l * 3, k > 3 ? 7 : 1) - 0.5) * 0.09 * warp), yy = y + (noise2(o + u * l * 2.2, k + 20) - 0.5) * 0.006 * warp; return V(x + (j ? (i ? chew[k][0] : chew[k][1]) : 0), y0 + yy + zz * a, zz); }));
  }
  return loft(sec, { uv0: [r() * 3, r() * 3], shade: (u, k) => (k === 0 || k === 7 ? 1 : k === 1 || k === 6 ? 0.86 : 0.7) * (u < 0.02 || u > 0.98 ? 0.86 : 1) });
}
// Round, organic: driftwood, pilings, bones, rope. rad: number or f(u). rough: silhouette lumpiness.
export function tube(pts, rad, { sides = 8, rough = 0, seed = 1, uvw = 0.5, rope = false, caps = true, shade, flat = 1, fr = 3 } = {}) {
  const n = pts.length, pos = [], uv = [], idx = [], col = [], R = typeof rad === 'function' ? rad : () => rad, T = V(), N = V(), B = V(), P = V(), len = [0];
  const round = seed * 0.37, across = Math.max(uvw, Math.round(TAU * R(0.4) * 4) / 2); // one width for the whole length, or the grain shears where it tapers
  for (let i = 1; i < n; i++) len[i] = len[i - 1] + pts[i].distanceTo(pts[i - 1]);
  T.subVectors(pts[1], pts[0]).normalize(); N.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0); N.addScaledVector(T, -N.dot(T)).normalize();
  for (let i = 0; i < n; i++) {
    T.subVectors(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize(); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
    const u = i / (n - 1), r0 = R(u);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, ca = Math.cos(a), sa = Math.sin(a), m = rough ? 1 + rough * 2 * (noise2(seed * 17 + ca * 1.3 + len[i] * fr, sa * 1.3 + seed * 5 + len[i] * 0.6) - 0.5) : 1, r = r0 * m;
      P.copy(pts[i]).addScaledVector(N, ca * r).addScaledVector(B, sa * r * flat); pos.push(P.x, P.y, P.z);
      if (rope) uv.push(k / sides, len[i] / (TAU * r0 * 1.5)); else uv.push(round + k / sides * across, seed * 0.61 + len[i]);
      const c = shade ? shade(u, a, P) : 1; Array.isArray(c) ? col.push(...c) : col.push(c, c, c);
    }
  }
  const s1 = sides + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = i * s1 + k; idx.push(a, a + 1, a + s1, a + 1, a + s1 + 1, a + s1); }
  if (caps) for (const e of [0, n - 1]) {
    const b = pos.length / 3, c0 = e * s1; pos.push(pts[e].x, pts[e].y, pts[e].z); uv.push(0.2, 0.2); col.push(0.7, 0.68, 0.64);
    for (let k = 0; k <= sides; k++) { const q = c0 + k; pos.push(pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]); uv.push(0.2 + Math.cos(k / sides * TAU) * R(e ? 1 : 0), 0.2 + Math.sin(k / sides * TAU) * R(e ? 1 : 0) * 0.25); col.push(0.82, 0.78, 0.7); }
    for (let k = 0; k < sides; k++) e ? idx.push(b, b + 1 + k, b + 2 + k) : idx.push(b, b + 2 + k, b + 1 + k);
  }
  const g = geo(pos, uv, idx, col), nn = g.attributes.normal;
  for (let i = 0; i < n; i++) { const a = i * s1, b = a + sides, x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
export const ropeLine = (a, b, sag = 0.2, r = 0.018, n = 14) => tube(Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return V(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - sag * 4 * u * (1 - u), lerp(a.z, b.z, u)); }), r, { sides: 6, rope: true, caps: false });
// rope wound round a post: `turns` turns starting at height y
export function wrap(R, y, turns, r = 0.02, seed = 1) {
  const rr = rng(seed), n = turns * 14, p = []; for (let i = 0; i <= n; i++) { const a = i / 14 * TAU; p.push(V(Math.cos(a) * (R + r * 0.7), y + i / 14 * r * 2.02 + Math.sin(a * 3 + seed) * r * 0.2, Math.sin(a) * (R + r * 0.7))); }
  p.push(V(p[n].x * 1.12, p[n].y - 0.06, p[n].z * 1.12 + 0.03), V(p[n].x * 1.18, p[n].y - 0.16 - rr() * 0.12, p[n].z * 1.1 + 0.05));
  return tube(p, r, { sides: 6, rope: true, caps: false });
}
export function coil(R, r, turns, seed = 1) { const p = [], N = turns * 22; for (let i = 0; i <= N; i++) { const a = i / 22 * TAU, k = Math.floor(i / 22); p.push(V(Math.cos(a) * (R + Math.sin(a * 2 + k + seed) * 0.02 + (k % 2) * r * 0.7), r + k * r * 1.5 + Math.sin(a * 3 + k) * r * 0.3, Math.sin(a) * (R + (k % 3) * r * 0.5))); } p.push(V(R * 1.5, r, 0.12), V(R * 2.1, r * 0.8, 0.3)); return tube(p, r, { sides: 6, rope: true }); }
export function lathe(profile, seg = 20, tint = 1) {
  const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg); return g;
}
export function lump(size, seed, { det = 3, amp = 0.35, f = 1.3, flat = 1 } = {}) {
  let g = new THREE.IcosahedronGeometry(size, det); const p = g.attributes.position, u = g.attributes.uv, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const l = v.length(), d = 1 + amp * (noise2(seed * 31 + v.x / size * f + 9, v.y / size * f + v.z / size * f * 1.7) - 0.5) * 2; v.multiplyScalar(d); v.y *= flat; p.setXYZ(i, v.x, v.y, v.z); u.setXY(i, v.x + v.y * 0.5, v.z + v.y * 0.5); }
  g = weld(g); return g;
}
export function weld(g) { // merge equal positions so displaced shapes shade smoothly
  const p = g.attributes.position, u = g.attributes.uv, map = new Map(), pos = [], uv = [], idx = [];
  for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`; let j = map.get(k); if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); uv.push(u.getX(i), u.getY(i)); } idx.push(j); }
  const src = g.index ? Array.from(g.index.array, i => idx[i]) : idx; return geo(pos, uv, src);
}
// Hanging/draped cloth: f(u,v) -> Vector3
export function sheet(f, nu = 20, nv = 14) {
  const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, 1 - j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } return geo(pos, uv, idx);
}

export class Batch {
  constructor() { this.m = new Map(); this.stack = [new THREE.Matrix4()]; }
  push(m) { this.stack.push(this.stack.at(-1).clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  get top() { return this.stack.at(-1); }
  // tint: [r,g,b] linear or hex number; f(p world)-> multiplier for dirt/AO
  add(mat, g, m, tint = [1, 1, 1], f) {
    if (typeof tint === 'number') tint = hex(tint);
    let b = this.m.get(mat); if (!b) this.m.set(mat, b = { pos: [], nor: [], uv: [], col: [], idx: [] });
    const mm = m ? this.top.clone().multiply(m) : this.top, nm = new THREE.Matrix3().getNormalMatrix(mm), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color, v = V(), base = b.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mm); b.pos.push(v.x, v.y, v.z); let k = f ? f(v) : 1; if (typeof k === 'number') k = [k, k, k];
      b.col.push(tint[0] * (c ? c.getX(i) : 1) * k[0], tint[1] * (c ? c.getY(i) : 1) * k[1], tint[2] * (c ? c.getZ(i) : 1) * k[2]);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z); b.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    const flip = mm.determinant() < 0;
    if (g.index) { const q = g.index.array; for (let i = 0; i < q.length; i += 3) flip ? b.idx.push(base + q[i], base + q[i + 2], base + q[i + 1]) : b.idx.push(base + q[i], base + q[i + 1], base + q[i + 2]); }
    else for (let i = 0; i < p.count; i += 3) flip ? b.idx.push(base + i, base + i + 2, base + i + 1) : b.idx.push(base + i, base + i + 1, base + i + 2);
    g.dispose(); return this;
  }
  build(group, { cast = true } = {}) {
    for (const [mat, b] of this.m) {
      const g = new THREE.BufferGeometry();
      for (const [k, a, s] of [['position', b.pos, 3], ['normal', b.nor, 3], ['uv', b.uv, 2], ['color', b.col, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
      g.setIndex(b.idx); const o = new THREE.Mesh(g, mat); o.castShadow = cast && !mat.transparent; o.receiveShadow = true; group.add(o);
    }
    this.m.clear();
  }
}
export function instances(geom, mat, list, { cast = true } = {}) { // list: [{m:Matrix4, c?:[r,g,b]}]
  const o = new THREE.InstancedMesh(geom, mat, list.length), c = new THREE.Color();
  list.forEach((e, i) => { o.setMatrixAt(i, e.m); if (e.c) o.setColorAt(i, c.setRGB(...e.c)); }); o.castShadow = cast; o.receiveShadow = true; o.computeBoundingSphere(); return o;
}
// Instances that are only sent to the card when they can be seen: within `far` metres and roughly in view. Beyond `near`
// the simpler `low` shape is drawn. Call the returned function every frame; it uploads only when the choice changes.
export function nearInstances(group, geom, mat, list, { cast = true, low = null, near = 14, far = 30, name = 'set-dressing', layer = 0 } = {}) {
  const make = g => { const o = instances(g, mat, list, { cast }); o.name = name; o.layers.set(layer); o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(o); return { o, last: null }; };
  const sets = [make(geom)]; if (low) sets.push(make(low));
  if (!geom.boundingSphere) geom.computeBoundingSphere();
  const n = list.length, mm = new Float32Array(n * 16), cc = list[0]?.c ? new Float32Array(n * 3) : null, at = list.map(e => new THREE.Sphere(V().setFromMatrixPosition(e.m), geom.boundingSphere.radius * e.m.getMaxScaleOnAxis() + 1.5));
  list.forEach((e, i) => { mm.set(e.m.elements, i * 16); cc?.set(e.c, i * 3); });
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), pick = [[], []];
  return cam => {
    fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); pick[0].length = pick[1].length = 0; const reach = far + Math.max(0, cam.position.y - 5) * 6; // from high up everything lies open
    for (let i = 0; i < n; i++) { const s = at[i], d = s.center.distanceToSquared(cam.position); if (d > reach * reach || (d > 25 && !fr.intersectsSphere(s))) continue; pick[low && d > near * near ? 1 : 0].push(i); }
    sets.forEach((s, k) => {
      const p = pick[k], o = s.o; if (s.last && s.last.length === p.length && s.last.every((v, i) => v === p[i])) return;
      s.last = p.slice(); o.count = p.length; o.visible = p.length > 0;
      p.forEach((v, i) => { o.instanceMatrix.array.set(mm.subarray(v * 16, v * 16 + 16), i * 16); cc && o.instanceColor.array.set(cc.subarray(v * 3, v * 3 + 3), i * 3); });
      o.instanceMatrix.needsUpdate = true; if (cc) o.instanceColor.needsUpdate = true;
    });
  };
}
export { rng, clamp, lerp, TAU };

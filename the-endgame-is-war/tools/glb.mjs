// Reads a GLB from The Endgame is 3D's realistic pack into plain arrays (no GPU, no three.js loader).
import fs from 'node:fs';
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { surfaceOf } from './surf.mjs';
export { THREE };
const R = new URL('../../the-endgame-is-3d/assets-real/', import.meta.url);
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const MAXV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const cache = new Map();
export function readGlb(name) {
  if (cache.has(name)) return cache.get(name);
  const b = fs.readFileSync(new URL(name + '.glb', R)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), off = 28 + n;
  const acc = i => {
    const a = j.accessors[i], bv = j.bufferViews[a.bufferView], T = CT[a.componentType], c = NC[a.type], sz = T.BYTES_PER_ELEMENT;
    const st = bv.byteStride || sz * c, o = off + (bv.byteOffset || 0) + (a.byteOffset || 0), out = new Float32Array(a.count * c);
    const dv = new DataView(b.buffer, b.byteOffset);
    const get = { 5120: p => dv.getInt8(p), 5121: p => dv.getUint8(p), 5122: p => dv.getInt16(p, true), 5123: p => dv.getUint16(p, true), 5125: p => dv.getUint32(p, true), 5126: p => dv.getFloat32(p, true) }[a.componentType];
    const k = a.normalized ? 1 / MAXV[a.componentType] : 1;
    for (let e = 0; e < a.count; e++) for (let q = 0; q < c; q++) out[e * c + q] = Math.max(-1e30, get(o + e * st + q * sz) * k);
    return out;
  };
  const r = { j, acc, name, nodes: j.nodes, image: i => { const v = j.bufferViews[j.images[i].bufferView]; return b.subarray(off + (v.byteOffset || 0), off + (v.byteOffset || 0) + v.byteLength); } };
  cache.set(name, r);
  return r;
}
// a growable soup of triangles; every vertex: p, n, c (linear rgb), surf id, tint (0 none, 1 primary, 2 secondary), j, w, uv
export class Soup {
  constructor() { this.v = []; }   // flat list of vertex objects, three to a triangle
  tri(a, b, c) { this.v.push(a, b, c); }
  add(s) { for (const q of s.v) this.v.push(q); return this; }
  get tris() { return this.v.length / 3; }
  map(f) { const s = new Soup(); s.v = this.v.map(q => ({ ...q, ...f(q) })); return s; }
  filter(f) { const s = new Soup(); for (let i = 0; i < this.v.length; i += 3) if (f(this.v[i], this.v[i + 1], this.v[i + 2])) s.v.push(this.v[i], this.v[i + 1], this.v[i + 2]); return s; }
  xf(m) { const nm = new THREE.Matrix3().getNormalMatrix(m), t = new THREE.Vector3(); return this.map(q => ({ p: t.fromArray(q.p).applyMatrix4(m).toArray(), n: t.fromArray(q.n).applyMatrix3(nm).normalize().toArray() })); }
}
// every primitive under a node, in that node's own space
export function soupOf(g, nodeIndex, { tint = () => 0, drop = null, local = true } = {}) {
  const s = new Soup(), j = g.j;
  const mat = n => new THREE.Matrix4().compose(new THREE.Vector3(...(n.translation || [0, 0, 0])), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1])));
  (function walk(i, m) {
    const n = j.nodes[i], M = i === nodeIndex && local ? new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion(...(n.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(n.scale || [1, 1, 1]))) : m.clone().multiply(mat(n));
    if (n.mesh != null) for (const p of j.meshes[n.mesh].primitives) {
      const mt = j.materials[p.material], role = mt.name.replace(/\.\d+$/, '');
      if (drop && drop(role)) continue;
      const P = g.acc(p.attributes.POSITION), N = g.acc(p.attributes.NORMAL), C = p.attributes.COLOR_0 != null ? g.acc(p.attributes.COLOR_0) : null, cn = C ? C.length / (P.length / 3) : 0;
      const J = p.attributes.JOINTS_0 != null ? g.acc(p.attributes.JOINTS_0) : null, W = J ? g.acc(p.attributes.WEIGHTS_0) : null, U = p.attributes.TEXCOORD_0 != null ? g.acc(p.attributes.TEXCOORD_0) : null;
      const I = p.indices != null ? g.acc(p.indices) : Float32Array.from({ length: P.length / 3 }, (_, k) => k);
      const f = mt.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1, 1], surf = surfaceOf(role), tn = tint(role);
      const tex = mt.pbrMetallicRoughness?.baseColorTexture, img = tex ? j.textures[tex.index].source : -1;
      const v3 = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(M);
      const verts = [];
      for (let k = 0; k < P.length / 3; k++) verts.push({
        p: J ? [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]] : v3.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).applyMatrix4(M).toArray(),
        n: J ? [N[k * 3], N[k * 3 + 1], N[k * 3 + 2]] : v3.set(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]).applyMatrix3(nm).normalize().toArray(),
        c: [0, 1, 2].map(q => f[q] * (C ? C[k * cn + q] : 1)), surf, tint: tn, role, img: img < 0 ? null : j.images[img].name,
        j: J ? [J[k * 4], J[k * 4 + 1], J[k * 4 + 2], J[k * 4 + 3]] : null, w: W ? [W[k * 4], W[k * 4 + 1], W[k * 4 + 2], W[k * 4 + 3]] : null,
        uv: U && img >= 0 ? [U[k * 2], U[k * 2 + 1]] : null,
      });
      for (let k = 0; k < I.length; k += 3) s.tri(verts[I[k]], verts[I[k + 1]], verts[I[k + 2]]);
    }
    for (const c of n.children || []) walk(c, M);
  })(nodeIndex, new THREE.Matrix4());
  return s;
}
export const nodeNamed = (g, name) => g.j.nodes.findIndex(n => n.name === name);

// ---- modelled here, for what the pack has no model of (pikes, bows, guns, siege engines)
const lin = h => new THREE.Color(h).toArray();
export const MAT = {
  wood: ['#6d4c2f', 2], wood_dark: ['#4a321f', 2], wood_pale: ['#9a764b', 2], steel: ['#b9c0c8', 5], iron: ['#5a5f66', 5], bronze: ['#b98a45', 6], dark: ['#2c2e33', 5],
  rope: ['#a58d62', 10], cloth1: ['#c8c8c8', 4, 1], cloth2: ['#c8c8c8', 4, 2], leather: ['#5b3d28', 13], stone: ['#8d8a82', 1], bone: ['#d8cdb0', 9], glow: ['#ffb347', 16], hole: ['#0c0b0a', 15],
};
const mk = (m, p, n, sh = 1) => { const q = MAT[m], c = lin(q[0]); return { p, n, c: c.map(x => x * sh), surf: q[1], tint: q[2] || 0, j: null, w: null, uv: null, role: m, img: null }; };
export function box(m, [cx, cy, cz], [sx, sy, sz], rot = null) {
  const s = new Soup(), g = new THREE.BoxGeometry(sx, sy, sz); return fromGeo(g, m, [cx, cy, cz], rot, s);
}
export function fromGeo(g, m, at = [0, 0, 0], rot = null, s = new Soup()) {
  const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(M); const P = g.attributes.position, N = g.attributes.normal, I = g.index ? g.index.array : [...Array(P.count).keys()];
  const v = [...Array(P.count).keys()].map(k => mk(m, [P.getX(k), P.getY(k), P.getZ(k)], [N.getX(k), N.getY(k), N.getZ(k)], 0.86 + 0.2 * (N.getY(k) * 0.5 + 0.5)));
  for (let k = 0; k < I.length; k += 3) s.tri(v[I[k]], v[I[k + 1]], v[I[k + 2]]);
  return s;
}
// a rod along +Y from y0 to y1
export const rod = (m, r0, r1, y0, y1, seg = 6, at = [0, 0, 0], rot = null) => fromGeo(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg, 1).translate(0, (y0 + y1) / 2, 0), m, at, rot);
export const ball = (m, r, at, a = 8, b = 6) => fromGeo(new THREE.SphereGeometry(r, a, b), m, at);
export const torus = (m, R1, r, at, rot, a = 6, b = 14, arc = Math.PI * 2) => fromGeo(new THREE.TorusGeometry(R1, r, a, b, arc), m, at, rot);
export const lathe = (m, pts, seg = 14, at = [0, 0, 0], rot = null) => fromGeo(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg), m, at, rot);
export const join = (...s) => s.reduce((a, b) => a.add(b), new Soup());

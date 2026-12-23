// Small construction kit for Ember Atoll: worn timbers, ropes, lofts, all merged per material. 1 UV unit = 1 metre.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise2, lerp, clamp } from '../../core/util.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M = new THREE.Matrix4(), S = new THREE.Vector3();
export function matrix({ p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) { return new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s)); }

export class Batch {
  constructor(ctx, base = new THREE.Matrix4(), seed = 1) { this.ctx = ctx; this.base = base; this.parts = new Map(); this.r = rng(seed); this.extra = new THREE.Group(); }
  // mat: surface name, or [name, opts], or a Material. color multiplies; shade(worldPos)->k multiplies per vertex
  add(geo, mat, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(o.color ?? 0xffffff), old = g.attributes.color;
    const k0 = 1 + (this.r() - 0.5) * (o.vary ?? 0.24), m = o.m || matrix(o); M.multiplyMatrices(this.base, m); g.applyMatrix4(M);
    const P = g.attributes.position;
    for (let i = 0; i < n; i++) { const k = k0 * (o.shade ? o.shade(P.getX(i), P.getY(i), P.getZ(i)) : 1); col[i * 3] = c.r * k * (old ? old.getX(i) : 1); col[i * 3 + 1] = c.g * k * (old ? old.getY(i) : 1); col[i * 3 + 2] = c.b * k * (old ? old.getZ(i) : 1); }
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.morphAttributes = {};
    const key = mat.isMaterial ? mat.uuid : JSON.stringify(mat);
    if (!this.parts.has(key)) this.parts.set(key, { mat, list: [], cast: o.cast !== false });
    this.parts.get(key).list.push(g); return this;
  }
  build() {
    const group = new THREE.Group();
    for (const { mat, list, cast } of this.parts.values()) {
      const m = mat.isMaterial ? mat : Array.isArray(mat) ? this.ctx.surfaces.get(mat[0], { vertexColors: true, ...mat[1] }) : this.ctx.surfaces.get(mat, { vertexColors: true });
      const g = mergeGeometries(list, false); list.forEach(x => x.dispose()); g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh);
    }
    group.add(this.extra); return group;
  }
}

// box-projected metric UVs; the long axis of the piece runs along V (grain), with a random patch of the texture
function metricUV(g, w, h, d, ox, oy) {
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, dims = [w, h, d], L = dims.indexOf(Math.max(w, h, d));
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)], n = [Math.abs(nr.getX(i)), Math.abs(nr.getY(i)), Math.abs(nr.getZ(i))], ax = n.indexOf(Math.max(...n));
    let u, v; if (ax === L) { [u, v] = [0, 1, 2].filter(k => k !== L).map(k => a[k]); } else { v = a[L]; u = a[3 - ax - L]; }
    uv.setXY(i, u + ox, v + oy);
  }
}
let seed = 1;
export function timber(w, h, d, { bevel, wear = 0.008, bend = 0, seg = 1 } = {}) {
  const b = bevel ?? Math.min(w, h, d) * 0.16, g = new RoundedBoxGeometry(w, h, d, seg, Math.min(b, Math.min(w, h, d) * 0.49)), r = rng(seed++ * 97), ox = r() * 7, oy = r() * 7;
  metricUV(g, w, h, d, ox, oy);
  const p = g.attributes.position, dims = [w, h, d], L = dims.indexOf(Math.max(w, h, d)), tw = (r() - 0.5) * wear * 6;
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)], t = a[L] / dims[L]; // -0.5..0.5
    const j = [0, 1, 2].filter(k => k !== L); a[j[0]] += (noise2(a[0] * 9 + ox * 9, a[1] * 9 + a[2] * 9 + oy) - 0.5) * wear * 2; a[j[1]] += (noise2(a[2] * 9 + oy * 9, a[1] * 9 + a[0] * 9 + ox) - 0.5) * wear * 2 + tw * t * a[j[0]] * 4 - bend * (0.25 - t * t) * 4;
    p.setXYZ(i, a[0], a[1], a[2]);
  }
  return g;
}
// round, slightly crooked pole standing on y=0
export function pole(h, r0, r1 = r0 * 0.85, { sides = 10, seg = 5, crook = 0.03 } = {}) {
  const g = new THREE.CylinderGeometry(r1, r0, h, sides, seg).translate(0, h / 2, 0), p = g.attributes.position, uv = g.attributes.uv, r = rng(seed++ * 31), a = r() * 9, c = r() * 6;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = noise2(y * 2 + a, Math.atan2(p.getZ(i), p.getX(i)) * 1.2 + 9); p.setX(i, p.getX(i) * (0.94 + k * 0.12) + Math.sin(y * 1.3 + c) * crook); p.setZ(i, p.getZ(i) * (0.94 + k * 0.12) + Math.cos(y * 1.1 + c) * crook); uv.setXY(i, uv.getX(i) * r0 * 6.28 + a, y + c); }
  g.computeVertexNormals(); return g;
}
export function between(a, b) { // matrix that takes a +Y unit pole from a to b (use with pole(|ab|))
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize();
  return new THREE.Matrix4().compose(A, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d), new THREE.Vector3(1, 1, 1));
}
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export function tube(pts, r = 0.02, seg = 24, sides = 6) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, seg, r, sides), uv = g.attributes.uv, L = c.getLength();
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * r * 6.28 * 1.5, uv.getX(i) * L); return g;
}
export function sag(a, b, drop, n = 8) { const o = []; for (let i = 0; i <= n; i++) { const t = i / n; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - drop * 4 * t * (1 - t), lerp(a[2], b[2], t)]); } return o; }
export function lathe(pts, sides = 20) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), sides), uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, p.getY(i)); return g; }
export function coil(r0, turns, layers, rr = 0.022) { const pts = [], r = rng(seed++); for (let l = 0; l < layers; l++) for (let i = 0; i < turns * 14; i++) { const t = i / 14, k = l & 1 ? turns - t : t, a = (l * turns + t) * 6.283; const R = r0 - k * rr * 1.95 + (r() - 0.5) * 0.006; pts.push([Math.cos(a) * R, rr + l * rr * 1.7 + (r() - 0.5) * 0.005, Math.sin(a) * R]); } return tube(pts, rr, pts.length * 2, 6); }

// faceted stone: a ball cut by random planes. Few planes = obsidian, many = boulder.
export function shard(seedN, planes = 9, stretch = [1, 1, 1], detail = 4) {
  const r = rng(seedN), g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, cut = [];
  for (let i = 0; i < planes; i++) { V.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); cut.push([V.x, V.y, V.z, 0.42 + r() * 0.36]); }
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1; for (const c of cut) { const d = x * c[0] + y * c[1] + z * c[2]; if (d > c[3]) k = Math.min(k, c[3] / d); } p.setXYZ(i, x * k * stretch[0], y * k * stretch[1], z * k * stretch[2]); g.attributes.uv.setXY(i, x * k, y * k + z * k); }
  g.computeVertexNormals(); return g;
}

// volcanic glass: a true convex splinter, clean conchoidal facets that come to a point
export function splinter(seedN) {
  const r = rng(seedN), pts = [new THREE.Vector3((r() - 0.5) * 0.2, 1.15 + r() * 0.25, (r() - 0.5) * 0.2)];
  for (const [y, R, n] of [[0.72, 0.2, 4], [0.25, 0.4, 6], [-0.35, 0.44, 6], [-0.9, 0.25, 4]]) { const o = r() * 6; for (let i = 0; i < n; i++) { const a = o + (i + r() * 0.6) / n * 6.283, q = R * (0.7 + r() * 0.5); pts.push(new THREE.Vector3(Math.cos(a) * q, y + (r() - 0.5) * 0.35, Math.sin(a) * q * 0.75)); } }
  return new ConvexGeometry(pts);
}

const OUT = {
  marlin: [[.5, .004], [.3, .03], [.22, .07], [.17, .1], [.14, .19], [.1, .14], [.02, .098], [-.12, .08], [-.25, .052], [-.29, .066], [-.32, .03], [-.385, .017], [-.43, .1], [-.5, .21], [-.455, .06], [-.445, .0], [-.455, -.06], [-.5, -.19], [-.43, -.09], [-.385, -.019], [-.3, -.035], [-.2, -.058], [-.17, -.13], [-.12, -.085], [.02, -.105], [.16, -.088], [.25, -.04], [.3, -.006]],
  tuna: [[.5, .0], [.42, .07], [.28, .13], [.12, .155], [.08, .21], [.03, .155], [-.04, .15], [-.1, .27], [-.1, .13], [-.24, .075], [-.37, .02], [-.42, .1], [-.5, .24], [-.45, .06], [-.44, 0], [-.45, -.06], [-.5, -.22], [-.42, -.09], [-.37, -.02], [-.24, -.07], [-.12, -.12], [-.13, -.26], [-.05, -.145], [.12, -.16], [.3, -.12], [.43, -.055]],
  mahi: [[.45, .06], [.44, .13], [.36, .18], [.28, .25], [.1, .24], [-.1, .18], [-.28, .1], [-.36, .045], [-.4, .035], [-.5, .19], [-.44, .02], [-.5, -.17], [-.4, -.03], [-.3, -.05], [-.18, -.11], [0, -.1], [.2, -.12], [.36, -.1], [.43, -.03]],
};
export function fishBoard(kind, len, thick = 0.05) {
  const s = new THREE.Shape(OUT[kind].map(p => new THREE.Vector2(p[0] * len, p[1] * len))), g = new THREE.ExtrudeGeometry(s, { depth: thick * 0.4, bevelEnabled: true, bevelThickness: thick * 0.3, bevelSize: len * 0.008, bevelSegments: 3 });
  g.translate(0, 0, -thick * 0.2); const p = g.attributes.position, uv = g.attributes.uv; // plumper through the body
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / len, y = p.getY(i) / len, body = clamp(1 - (x * 2.1) ** 2) * clamp(1 - (y / 0.12) ** 2); p.setZ(i, p.getZ(i) * (1 + body * 1.3)); uv.setXY(i, p.getY(i), p.getX(i)); }
  g.computeVertexNormals(); return g;
}

export function textBoard(w, h, draw, px = 256, extra = {}) {
  const c = document.createElement('canvas'); c.width = Math.round(w * px); c.height = Math.round(h * px); const g = c.getContext('2d'); draw(g, c.width, c.height);
  // weather it
  const r = rng(c.width * 7 + c.height), d = g.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4, n = noise2(x * 0.04, y * 0.35) * 0.6 + noise2(x * 0.3, y * 0.3) * 0.4, k = 0.74 + n * 0.34 + (r() - 0.5) * 0.06; a[i] *= k; a[i + 1] *= k; a[i + 2] *= k; }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.82, ...extra }));
}

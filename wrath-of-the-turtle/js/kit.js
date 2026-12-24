// The paintbox: every model is a pile of slightly crooked solids, coloured per vertex and merged into one mesh.
import * as THREE from "../vendor/three.module.js";
export { THREE };
const gradient = (() => { const d = new Uint8Array([70, 70, 128, 205, 250, 255, 255, 255]), t = new THREE.DataTexture(d, 8, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
export const toon = (o = {}) => new THREE.MeshToonMaterial({ gradientMap: gradient, vertexColors: true, side: THREE.DoubleSide, ...o });
export const PAINT = toon();
const cache = new Map(), geo = (key, f) => { if (!cache.has(key)) { let g = f(); if (g.index) g = g.toNonIndexed(); cache.set(key, g); } return cache.get(key); };
const C = new THREE.Color(), M = new THREE.Matrix4(), V = new THREE.Vector3(), E = new THREE.Euler(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), N3 = new THREE.Matrix3();
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

export class Kit {
  constructor(wobble = 0.03) { this.p = []; this.n = []; this.c = []; this.stack = [new THREE.Matrix4()]; this.wobble = wobble; }
  at(x, y, z, ry, s, fn) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(s, s, s)); this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop(); return this; }
  tilt(x, y, z, rx, ry, rz, fn) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)); this.stack.push(this.stack.at(-1).clone().multiply(m)); fn(this); this.stack.pop(); return this; }
  put(g, color, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), SC.set(sx, sy, sz)).premultiply(this.stack.at(-1)); N3.getNormalMatrix(M); C.set(color);
    const a = g.attributes.position, b = g.attributes.normal, w = this.wobble, flip = M.determinant() < 0, order = flip ? [0, 2, 1] : [0, 1, 2];
    for (let t = 0; t < a.count; t += 3) for (const o of order) { const i = t + o;
      V.fromBufferAttribute(a, i).applyMatrix4(M); const h = hash(Math.round(V.x * 50), Math.round(V.y * 50), Math.round(V.z * 50)), j = hash(h, 1, 2), k = hash(h, 5, 3); this.p.push(V.x + (h - 0.5) * w, V.y + (V.y > 0.02 ? (j - 0.5) * w : 0), V.z + (k - 0.5) * w);
      V.fromBufferAttribute(b, i).applyMatrix3(N3).normalize(); this.n.push(V.x, V.y, V.z); const q = 0.94 + h * 0.12; this.c.push(C.r * q, C.g * q, C.b * q); }
    return this;
  }
  // boxes, cylinders and cones stand on y; balls are centred on it
  box(w, h, d, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { return this.put(geo("box", () => new THREE.BoxGeometry(1, 1, 1)), c, x, y + h / 2, z, w, h, d, rx, ry, rz); }
  cyl(r, h, c, x = 0, y = 0, z = 0, top = 1, seg = 14, rx = 0, ry = 0, rz = 0) { return this.put(geo(`cyl${top}/${seg}`, () => new THREE.CylinderGeometry(top, 1, 1, seg)), c, x, y + h / 2, z, r, h, r, rx, ry, rz); }
  cone(r, h, c, x = 0, y = 0, z = 0, seg = 14, rx = 0, ry = 0, rz = 0) { return this.put(geo(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg)), c, x, y + h / 2, z, r, h, r, rx, ry, rz); }
  ball(r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, seg = 14) { return this.put(geo(`ball${seg}`, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7))), c, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz); }
  dome(r, c, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) { return this.put(geo("dome", () => new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)), c, x, y, z, r * sx, r * sy, r * sz); }
  ring(r, t, c, x = 0, y = 0, z = 0, rx = Math.PI / 2, ry = 0, rz = 0, arc = 1) { return this.put(geo(`ring${(t / r).toFixed(3)}/${arc}`, () => new THREE.TorusGeometry(1, t / r, 7, 22, Math.PI * 2 * arc)), c, x, y, z, r, r, r, rx, ry, rz); }
  roof(w, h, d, c, x = 0, y = 0, z = 0, ry = 0) { // a ridge along x
    return this.put(geo("roof", () => { const g = new THREE.BufferGeometry(), a = [-0.5, 0], v = []; const T = (...p) => v.push(...p.flat()); const L = [-0.5, 0, 0.5], R = [0.5, 0, 0.5], l = [-0.5, 0, -0.5], r = [0.5, 0, -0.5], A = [-0.5, 1, 0], B = [0.5, 1, 0]; T(L, R, B, L, B, A, r, l, A, r, A, B, l, L, A, R, r, B, L, l, r, L, r, R); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; }), c, x, y, z, w, h, d, 0, ry, 0);
  }
  lathe(pts, c, x = 0, y = 0, z = 0, s = 1, seg = 16) { return this.put(geo("lathe" + pts.join() + seg, () => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg)), c, x, y, z, s, s, s); }
  tube(pts, r, c, seg = 14) { return this.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 7).toNonIndexed(), c, 0, 0, 0); }
  flat(shape, c, x, y, z, s = 1, rx = 0, ry = 0, rz = 0, depth = 0.06) { const g = new THREE.ExtrudeGeometry(new THREE.Shape(shape.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: false }); return this.put(g.index ? g.toNonIndexed() : g, c, x, y, z, s, s, s, rx, ry, rz); }
  mesh(mat = PAINT) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}
export const model = (fn, wobble) => { const k = new Kit(wobble); fn(k); return k.mesh(); };
export const label = (text, w, h, { ink = "#3b2a2a", paper = "#f4e6c4", font = "Caveat Brush", size = 0.36, sub } = {}) => {
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512 * h / w); const g = c.getContext("2d"); if (paper) { g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); }
  g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle"; const L = text.split("|"); g.font = `${c.height * size}px "${font}", cursive`; const wide = Math.max(...L.map((t) => g.measureText(t).width)); if (wide > 480) g.font = `${c.height * size * 480 / wide}px "${font}", cursive`;
  L.forEach((t, i) => g.fillText(t, 256, c.height * (0.52 + (i - (L.length - 1) / 2) * size * 1.02)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, transparent: !paper })); return m;
};

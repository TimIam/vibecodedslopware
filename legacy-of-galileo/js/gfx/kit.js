// Shared parts for everything man-made: a builder that merges geometry per material, and the materials themselves.
import * as THREE from "three";
import { mergeGeometries } from "../../vendor/BufferGeometryUtils.js";
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- textures, painted once and shared ----
const cache = {};
const once = (k, f) => (cache[k] ??= f());
export function canvasTex(size, paint, { srgb = true, repeat = true } = {}) {
  const c = document.createElement("canvas"); c.width = c.height = size; paint(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
// Hull panels: subtle plate-to-plate tone changes, seams, rivet rows, streaks. Returns {map, roughnessMap, bumpMap}. One tile is about 4 m.
export const panelSet = (seed = 1, tone = 226, spread = 14) => once(`p${seed},${tone},${spread}`, () => {
  const rects = [], r = rng(seed); const split = (x, y, w, h, d) => { if (d <= 0 || (d < 3 && r() < 0.25) || Math.min(w, h) < 90) return rects.push([x, y, w, h, r(), r()]); const k = 0.3 + r() * 0.4; if (w > h) { split(x, y, w * k, h, d - 1); split(x + w * k, y, w * (1 - k), h, d - 1); } else { split(x, y, w, h * k, d - 1); split(x, y + h * k, w, h * (1 - k), d - 1); } };
  split(0, 0, 1024, 1024, 5);
  const each = (g, fill, line, lw, rivet) => { for (const [x, y, w, h, a, b] of rects) { g.fillStyle = fill(a, b); g.fillRect(x, y, w, h); } g.strokeStyle = line; g.lineWidth = lw; for (const [x, y, w, h] of rects) { g.strokeRect(x, y, w, h); if (rivet) { g.fillStyle = rivet; for (let i = 14; i < w - 8; i += 22) { g.fillRect(x + i, y + 7, 2.5, 2.5); g.fillRect(x + i, y + h - 10, 2.5, 2.5); } } } };
  const map = canvasTex(1024, (g) => { each(g, (a) => { const v = tone + (a - 0.5) * spread * 2; return `rgb(${v},${v - 1},${v - 4})`; }, `rgba(20,22,26,.55)`, 2, "rgba(30,32,36,.35)"); const q = rng(seed + 9); for (let i = 0; i < 90; i++) { const x = q() * 1024, y = q() * 1024, l = 30 + q() * 180, d = g.createLinearGradient(0, y, 0, y + l); d.addColorStop(0, `rgba(60,50,40,${0.05 + q() * 0.09})`); d.addColorStop(1, "rgba(60,50,40,0)"); g.fillStyle = d; g.fillRect(x, y, 2 + q() * 7, l); } });
  const roughnessMap = canvasTex(1024, (g) => each(g, (a, b) => { const v = 120 + b * 90; return `rgb(${v},${v},${v})`; }, "#ddd", 3), { srgb: false });
  const bumpMap = canvasTex(1024, (g) => each(g, () => "#999", "#222", 3, "#ccc"), { srgb: false });
  return { map, roughnessMap, bumpMap };
});
// Crinkled multi-layer insulation: use as a bump on gold or silver foil.
export const foilBump = () => once("foil", () => canvasTex(512, (g, n) => { g.fillStyle = "#808080"; g.fillRect(0, 0, n, n); const r = rng(5); for (let i = 0; i < 1500; i++) { const x = r() * n, y = r() * n, s = 8 + r() * 42, a = r() * 6.3; g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.05 + r() * 0.16})`; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * s, y + oy + Math.sin(a) * s); g.lineTo(x + ox + Math.cos(a + 0.9) * s * 0.7, y + oy + Math.sin(a + 0.9) * s * 0.7); g.fill(); } } }, { srgb: false }));

// ---- materials ----
const std = (o) => new THREE.MeshStandardMaterial(o);
export const M = {
  hull: (color = 0xffffff, seed = 1) => once(`hull${color},${seed}`, () => std({ color, ...panelSet(seed), metalness: 0.25, roughness: 0.85, bumpScale: 1.2 })),
  dark: () => once("dark", () => std({ color: 0x2b2e33, ...panelSet(7, 210, 25), metalness: 0.5, roughness: 0.9, bumpScale: 1 })),
  metal: (color = 0xa9adb3) => once(`metal${color}`, () => std({ color, metalness: 0.92, roughness: 0.38 })),
  truss: () => once("truss", () => std({ color: 0xc9ccd0, metalness: 0.7, roughness: 0.45 })),
  gold: () => once("gold", () => std({ color: 0xd99a34, metalness: 0.95, roughness: 0.32, bumpMap: foilBump(), bumpScale: 5 })),
  silver: () => once("silver", () => std({ color: 0xd4d8de, metalness: 0.95, roughness: 0.28, bumpMap: foilBump(), bumpScale: 5 })),
  nozzle: () => once("nozzle", () => std({ color: 0x55504c, metalness: 0.9, roughness: 0.42, side: THREE.DoubleSide })),
  radiator: () => once("radiator", () => std({ color: 0xe9ebee, metalness: 0.1, roughness: 0.5, side: THREE.DoubleSide })),
  black: () => once("black", () => std({ color: 0x0c0d10, metalness: 0.2, roughness: 0.7 })),
  solar: () => once("solar", () => std({ color: 0x141b3c, metalness: 0.6, roughness: 0.25, side: THREE.DoubleSide })),
  glass: () => once("glass", () => std({ color: 0x0a1016, metalness: 0.9, roughness: 0.06 })),
  paint: (color) => once(`paint${color}`, () => std({ color, metalness: 0.15, roughness: 0.6 })),
  // Lit windows and lamps. Emissive above 1 blooms.
  lamp: (color = 0xffd9a0, power = 3) => once(`lamp${color},${power}`, () => std({ color: 0x000000, emissive: color, emissiveIntensity: power })),
};

// ---- builder: b.add(material, geometry, position, rotation, scale); b.done() gives one mesh per material ----
export class Builder {
  constructor() { this.parts = new Map(); this.stack = [new THREE.Matrix4()]; }
  get m() { return this.stack[this.stack.length - 1]; }
  // Everything added inside fn is placed relative to this transform.
  at(pos, rot, fn, scale = 1) { const q = rot?.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))); this.stack.push(this.m.clone().multiply(new THREE.Matrix4().compose(pos, q, V(scale, scale, scale)))); fn(this); this.stack.pop(); return this; }
  add(mat, geo, pos = V(), rot = [0, 0, 0], scale = [1, 1, 1]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
    const q = rot.isQuaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    g.applyMatrix4(this.m.clone().multiply(new THREE.Matrix4().compose(pos, q, V(...scale)))); if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(g); return this;
  }
  box(mat, w, h, d, pos, rot) { return this.add(mat, metric(new THREE.BoxGeometry(w, h, d), "box", w, h, d), pos, rot); }
  // Cylinder or cone frustum along +Y, centred on pos. UVs are in metres / 4 so panels keep one size.
  cyl(mat, rTop, rBot, h, pos, rot, seg = 32, open = false) { return this.add(mat, metric(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), "wrap", (rTop + rBot) * Math.PI, h), pos, rot); }
  sphere(mat, r, pos, scale, seg = 32) { return this.add(mat, metric(new THREE.SphereGeometry(r, seg, seg / 2), "wrap", r * 6.28, r * 3.14), pos, [0, 0, 0], scale); }
  torus(mat, R, r, pos, rot, seg = 48, arc = Math.PI * 2) { return this.add(mat, new THREE.TorusGeometry(R, r, 10, seg, arc), pos, rot); }
  // Profile of [radius, y] points spun around Y: tanks, nozzles, noses.
  lathe(mat, pts, pos, rot, seg = 40) { let len = 0, rad = 0; pts.forEach(([r, y], i) => { rad = Math.max(rad, r); if (i) len += Math.hypot(r - pts[i - 1][0], y - pts[i - 1][1]); }); return this.add(mat, metric(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), seg), "wrap", rad * 6.28, len), pos, rot); }
  // A strut between two points.
  bar(mat, a, b, r = 0.05, seg = 6) { const d = b.clone().sub(a), l = d.length(); return this.add(mat, new THREE.CylinderGeometry(r, r, l, seg), a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); }
  // A bent pipe through points.
  pipe(mat, pts, r = 0.06, seg = 24) { return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1), seg, r, 8)); }
  // Square lattice boom from a to b, `w` wide.
  truss(mat, a, b, w = 1, r = 0.05, bay = w) {
    const d = b.clone().sub(a), l = d.length(), n = Math.max(1, Math.round(l / bay)), s = l / n, h = w / 2, c = [[-h, -h], [h, -h], [h, h], [-h, h]];
    return this.at(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), () => { for (let k = 0; k < 4; k++) { const [x, z] = c[k], [X, Z] = c[(k + 1) % 4]; this.bar(mat, V(x, 0, z), V(x, l, z), r); for (let i = 0; i <= n; i++) { this.bar(mat, V(x, i * s, z), V(X, i * s, Z), r * 0.7, 4); if (i < n) this.bar(mat, i % 2 ? V(x, i * s, z) : V(X, i * s, Z), i % 2 ? V(X, (i + 1) * s, Z) : V(x, (i + 1) * s, z), r * 0.6, 4); } } });
  }
  done(group = new THREE.Group()) { for (const [mat, list] of this.parts) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = m.receiveShadow = true; group.add(m); } this.parts.clear(); return group; }
}
function metric(g, kind, a, b, c) { const u = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { if (kind === "box") { const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)); u.setXY(i, u.getX(i) * (nx > 0.5 ? c : a) / 4, u.getY(i) * (ny > 0.5 ? c : b) / 4); } else u.setXY(i, u.getX(i) * Math.max(1, Math.round(a / 4)), u.getY(i) * b / 4); } return g; }
// Painted lettering on a transparent plane, for names and hull numbers.
export function decal(text, w, h, { color = "#22262c", font = "700 150px 'B612', Arial, sans-serif", bg } = {}) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = Math.max(32, Math.round(1024 * h / w)); const g = c.getContext("2d"); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); } g.fillStyle = color; g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; const k = Math.min(960 / g.measureText(text).width, c.height * 0.8 / 150); g.translate(512, c.height / 2); g.scale(k, k); g.fillText(text, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !bg, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
}

// The Ox (heavy propellant lander) and the Jupiter atmospheric probe.
import { THREE, V, M, Builder, rng, canvasTex, foilBump } from "./kit.js";

const { PI, sin, cos, hypot, min, max, abs } = Math, TAU = PI * 2, UP = V(0, 1, 0);
const RED = 0xb3201a, ORANGE = 0xe0561b;
const P = (a, r, y) => V(cos(a) * r, y, sin(a) * r);
const aim = (d) => new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize());
const lerp = (a, b, k) => a + (b - a) * k, clamp = (x) => min(1, max(0, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const cache = {}, once = (k, f) => (cache[k] ??= f()), std = (o) => new THREE.MeshStandardMaterial(o);

// Thin bars and rings get fewer, open-ended sides: these models have thousands of them.
class Lean extends Builder {
  bar(mat, a, b, r = 0.05, seg = 6) { const d = b.clone().sub(a), l = d.length(); return this.add(mat, new THREE.CylinderGeometry(r, r, l, seg, 1, r < 0.06 && l > 0.5), a.clone().add(b).multiplyScalar(0.5), aim(d)); }
  torus(mat, R, r, pos, rot, seg = 48, arc = TAU) { return this.add(mat, new THREE.TorusGeometry(R, r, r < 0.03 ? 5 : r < 0.06 ? 7 : 10, seg, arc), pos, rot); }
}

// Many stencils on one sheet, so all lettering on a model is one draw call.
class Stencils {
  constructor() { this.y = 4; this.x = 4; this.row = 0; this.known = {}; this.tex = canvasTex(1024, (g) => { this.g = g; }, { repeat: false }); this.mat = std({ map: this.tex, transparent: true, roughness: 0.75, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }); }
  slot(key, w, h, paint) { if (this.known[key]) return this.known[key]; if (this.x + w > 1020) { this.x = 4; this.y += this.row + 6; this.row = 0; } const { x, y, g } = this; g.save(); g.translate(x, y); paint(g, w, h); g.restore(); this.x += w + 6; this.row = max(this.row, h); return (this.known[key] = { u0: x / 1024, u1: (x + w) / 1024, v0: 1 - (y + h) / 1024, v1: 1 - y / 1024, k: w / h }); }
  text(str, color = "#22262c", px = 56) { const g = this.g, font = `700 ${px}px 'B612', Arial, sans-serif`; g.font = font; const lines = str.split("\n"), w = Math.ceil(max(...lines.map((l) => g.measureText(l).width))) + 8; return this.slot(str + color + px, w, lines.length * px * 1.08, (c) => { c.font = font; c.fillStyle = color; c.textBaseline = "middle"; c.textAlign = "center"; lines.forEach((l, i) => c.fillText(l, w / 2, px * (0.56 + i * 1.08))); }); }
  hazard() { return this.slot("hazard", 512, 40, (g) => { g.beginPath(); g.rect(0, 0, 512, 40); g.clip(); g.fillStyle = "#d9d4c6"; g.fillRect(0, 0, 512, 40); g.fillStyle = "#a81e18"; for (let i = -1; i < 14; i++) { g.beginPath(); g.moveTo(i * 40, 40); g.lineTo(i * 40 + 20, 40); g.lineTo(i * 40 + 60, 0); g.lineTo(i * 40 + 40, 0); g.fill(); } }); }
  trefoil() { return this.slot("tre", 120, 120, (g) => { g.fillStyle = "#d8a21c"; g.beginPath(); g.moveTo(60, 4); g.lineTo(118, 110); g.lineTo(2, 110); g.fill(); g.fillStyle = "#17181a"; g.translate(60, 72); g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - PI / 2 + PI / 3 * 2; g.beginPath(); g.arc(0, 0, 28, a - 0.52, a + 0.52); g.arc(0, 0, 10, a + 0.52, a - 0.52, true); g.fill(); } }); }
  target() { return this.slot("target", 90, 90, (g) => { g.fillStyle = "#eee"; g.fillRect(0, 0, 90, 90); g.fillStyle = "#111"; g.fillRect(0, 0, 45, 45); g.fillRect(45, 45, 45, 45); }); }
  // at(s, t) maps metres from the stencil centre (s right, t up) to {p, n}.
  put(b, s, h, at, nx = 10, ny = 3) {
    const w = h * s.k, g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const q = at(p.getX(i), p.getY(i)); p.setXYZ(i, q.p.x, q.p.y, q.p.z); n.setXYZ(i, q.n.x, q.n.y, q.n.z); u.setXY(i, lerp(s.u0, s.u1, u.getX(i)), lerp(s.v0, s.v1, u.getY(i))); }
    b.add(this.mat, g); return w;
  }
  onCyl(b, s, h, c, r, a, y) { return this.put(b, s, h, (x, t) => { const n = P(a - x / r, 1, 0); return { p: V(c.x + n.x * r, y + t, c.z + n.z * r), n }; }); }
  onFlat(b, s, h, pos, rot = [0, 0, 0]) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), n = V(0, 0, 1).applyQuaternion(q); return this.put(b, s, h, (x, t) => ({ p: V(x, t, 0).applyQuaternion(q).add(pos), n }), 1, 1); }
  onSphere(b, s, h, R, lat, lon) { return this.put(b, s, h, (x, t) => { const n = sph(lat + t / R, lon - x / R / cos(lat)); return { p: n.clone().multiplyScalar(R), n }; }, 14, 6); }
}
const sph = (lat, lon) => V(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));

// ---- private materials ----
const bellMat = () => once("bell", () => {
  const map = canvasTex(1024, (g) => { const v = g.createLinearGradient(0, 1024, 0, 0); [[0, "#8a7f78"], [0.08, "#6d6a78"], [0.2, "#5a5450"], [0.42, "#6b5a4a"], [0.55, "#4a4440"], [0.7, "#3a3634"], [1, "#6b6560"]].forEach(([k, c]) => v.addColorStop(k, c)); g.fillStyle = v; g.fillRect(0, 0, 1024, 1024); const r = rng(3); for (let i = 0; i < 128; i++) { g.fillStyle = `rgba(0,0,0,${0.18 + r() * 0.2})`; g.fillRect(i * 8, 0, 2, 1024); g.fillStyle = `rgba(255,240,225,${r() * 0.12})`; g.fillRect(i * 8 + 3, 0, 3, 1024); } });
  const bumpMap = canvasTex(1024, (g) => { for (let i = 0; i < 128; i++) { const d = g.createLinearGradient(i * 8, 0, i * 8 + 8, 0); d.addColorStop(0, "#111"); d.addColorStop(0.5, "#fff"); d.addColorStop(1, "#111"); g.fillStyle = d; g.fillRect(i * 8, 0, 8, 1024); } }, { srgb: false });
  return std({ map, bumpMap, bumpScale: 3, metalness: 0.85, roughness: 0.45, side: THREE.DoubleSide });
});
const radMat = () => once("rad", () => {
  const paint = (base, line, edge) => (g) => { g.fillStyle = base; g.fillRect(0, 0, 1024, 1024); for (let y = 0; y < 1024; y += 32) { g.fillStyle = line; g.fillRect(0, y, 1024, 4); } g.fillStyle = edge; for (let x = 0; x < 1024; x += 256) g.fillRect(x, 0, 3, 1024); };
  const map = canvasTex(1024, (g) => { paint("#dcdfe2", "#b9bdc2", "#9a9ea4")(g); const r = rng(8); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(90,80,65,${r() * 0.09})`; g.fillRect(r() * 1024, (r() * 32 | 0) * 32, 60 + r() * 300, 32); } });
  return std({ map, bumpMap: canvasTex(1024, paint("#777", "#fff", "#222"), { srgb: false }), bumpScale: 2, metalness: 0.1, roughness: 0.55 });
});
const grate = () => once("grate", () => std({ map: canvasTex(1024, (g) => { g.fillStyle = "#8b9096"; g.fillRect(0, 0, 1024, 1024); g.fillStyle = "#34373b"; for (let x = 0; x < 1024; x += 16) for (let y = 0; y < 1024; y += 32) g.fillRect(x + 3, y + 3, 10, 26); g.fillStyle = "#a9adb2"; for (let i = 0; i < 4; i++) { g.fillRect(i * 256, 0, 8, 1024); g.fillRect(0, i * 256, 1024, 8); } }), metalness: 0.6, roughness: 0.6 }));
// A lit cockpit seen through glass: ceiling strip, instrument glow, seat silhouettes.
const cabinGlass = () => once("cabin", () => { const t = canvasTex(256, (g) => { const d = g.createLinearGradient(0, 0, 0, 256); d.addColorStop(0, "#ffdca6"); d.addColorStop(0.12, "#c08a4c"); d.addColorStop(0.5, "#4a3018"); d.addColorStop(1, "#0c0a0a"); g.fillStyle = d; g.fillRect(0, 0, 256, 256); g.fillStyle = "#ffe9c8"; g.fillRect(40, 14, 176, 12); g.fillStyle = "#0a0908"; g.beginPath(); g.ellipse(92, 160, 30, 44, 0, 0, TAU); g.fill(); g.fillRect(58, 176, 70, 80); g.fillRect(150, 120, 90, 136); ["#6fd0ff", "#ffb14a", "#8dffb0"].forEach((c, i) => { g.fillStyle = c; g.fillRect(160 + i * 25, 134, 17, 12); g.fillRect(160 + i * 25, 156, 17, 5); }); }, { repeat: false }); return std({ color: 0x06090c, metalness: 0.7, roughness: 0.08, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.9 }); });
// Foil with a tighter crinkle than the shared one, for big domes seen up close.
const foil = (color) => once(`foil${color}`, () => { const t = foilBump().clone(); t.repeat.set(3, 3); t.needsUpdate = true; return std({ color, metalness: 0.95, roughness: 0.34, bumpMap: t, bumpScale: 2.2 }); });
const rubber = () => once("rubber", () => std({ color: 0x17181a, metalness: 0, roughness: 0.85 }));

// ---- small shared fittings ----
function bolts(b, mat, R, n, r, y, h = r) { for (let i = 0; i < n; i++) b.add(mat, new THREE.CylinderGeometry(r, r, h, 6), P(i / n * TAU, R, y)); }
function rail(b, pts, posts = true, y0 = 0) { for (let i = 1; i < pts.length; i++) { b.bar(M.truss(), pts[i - 1], pts[i], 0.022, 6); b.bar(M.truss(), pts[i - 1].clone().setY(lerp(y0, pts[i - 1].y, 0.5)), pts[i].clone().setY(lerp(y0, pts[i].y, 0.5)), 0.015, 5); } if (posts) for (const p of pts) b.bar(M.truss(), p.clone().setY(y0), p, 0.022, 6); }
function ladder(b, a, c, side, mat = M.truss(), w = 0.42) { const s = side.clone().setLength(w / 2), n = Math.round(a.distanceTo(c) / 0.3); b.bar(mat, a.clone().add(s), c.clone().add(s), 0.024); b.bar(mat, a.clone().sub(s), c.clone().sub(s), 0.024); for (let i = 1; i < n; i++) { const p = a.clone().lerp(c, i / n); b.bar(mat, p.clone().add(s), p.clone().sub(s), 0.016, 5); } }

export function ox() {
  const group = new THREE.Group(), b = new Lean(), st = new Stencils(), ud = group.userData;
  const hull = M.hull(0xf1f0ec, 21), dark = M.dark(), truss = M.truss(), steel = M.metal(), silver = foil(0xd4d8de), gold = foil(0xd99a34), red = M.paint(RED), black = M.black(), rub = rubber();
  const legA = [...Array(6)].map((_, i) => PI / 6 + i * PI / 3), tankA = [...Array(6)].map((_, i) => i * PI / 3);
  const TR = 1.92, RR = 3.95;                                   // tank radius, ring radius
  const HR = 4.75, HY = 8.2;                                    // leg hinge
  ud.engines = []; ud.rcs = []; ud.lamps = [];

  // Four solid-core nuclear engines under one shadow shield.
  for (let i = 0; i < 4; i++) {
    const c = P(PI / 4 + i * PI / 2, 1.72, 0); ud.engines.push({ pos: V(c.x, 2, c.z), r: 1 });
    b.at(c, [0, -PI / 4 - i * PI / 2, 0], () => {
      b.lathe(bellMat(), [[1, 2], [0.985, 2.12], [0.93, 2.45], [0.83, 2.9], [0.68, 3.4], [0.5, 3.85], [0.33, 4.18], [0.25, 4.36], [0.3, 4.5], [0.44, 4.68], [0.5, 4.8]], V(), undefined, 56);
      b.torus(steel, 1, 0.03, V(0, 2.01, 0), [PI / 2, 0, 0], 56);
      for (const [y, r] of [[2.55, 0.92], [3.05, 0.8], [3.55, 0.64]]) b.torus(steel, r, 0.026, V(0, y, 0), [PI / 2, 0, 0], 48);
      b.torus(steel, 0.43, 0.075, V(0, 4.16, 0), [PI / 2, 0, 0], 36);        // coolant inlet manifold
      b.cyl(dark, 0.58, 0.58, 1.35, V(0, 5.48, 0), undefined, 28); for (const y of [4.82, 5.3, 5.75, 6.14]) b.cyl(steel, 0.62, 0.62, 0.05, V(0, y, 0), undefined, 28);
      for (let k = 0; k < 12; k++) { const p = P(k / 12 * TAU, 0.5, 6.28); b.cyl(k % 3 ? steel : red, 0.055, 0.055, 0.3, p, undefined, 8); } // control drum actuators
      b.cyl(steel, 0.2, 0.36, 0.4, V(0, 6.35, 0), undefined, 20);
      b.pipe(silver, [V(0.72, 6.6, 0.3), V(0.74, 5.6, 0.34), V(0.68, 4.7, 0.3), V(0.42, 4.2, 0.12)], 0.07); b.pipe(silver, [V(-0.6, 6.6, -0.4), V(-0.66, 5.5, -0.42), V(-0.5, 4.9, -0.3)], 0.05);
      for (const s of [-1, 1]) { const top = V(0.55, 6.45, s * 0.62), low = V(0.42, 4.42, s * 0.2); b.bar(steel, top, low, 0.035); b.bar(dark, top, top.clone().lerp(low, 0.5), 0.065, 10); }     // gimbal rams
      b.sphere(dark, 0.17, V(-0.62, 6.32, 0.35), [1, 1.5, 1], 14); b.cyl(steel, 0.1, 0.1, 0.35, V(-0.62, 6.1, 0.35), undefined, 12); // turbopump
    });
  }
  b.cyl(dark, 3.45, 3.05, 0.42, V(0, 6.85, 0), undefined, 48); b.cyl(steel, 3.47, 3.47, 0.08, V(0, 7.08, 0), undefined, 48); b.cyl(gold, 3.02, 3.02, 0.05, V(0, 6.62, 0), undefined, 48);
  for (let i = 0; i < 12; i++) b.box(steel, 0.9, 0.05, 0.07, P(i / 12 * TAU, 2.45, 7.13), [0, -i / 12 * TAU, 0]);

  // Hexagonal thrust frame between the shield and the tanks.
  const cor = (i, r, y) => P(legA[(i + 6) % 6], r, y);
  for (let i = 0; i < 6; i++) {
    const a0 = cor(i, 4.7, 5.9), a1 = cor(i + 1, 4.7, 5.9), c0 = cor(i, 4.7, HY), c1 = cor(i + 1, 4.7, HY), m0 = a0.clone().lerp(a1, 0.5), m1 = c0.clone().lerp(c1, 0.5);
    b.bar(truss, a0, a1, 0.1, 10); b.bar(truss, c0, c1, 0.15, 10); b.bar(truss, a0, c0, 0.12, 10); b.bar(truss, c0, m0, 0.075, 8); b.bar(truss, c1, m0, 0.075, 8); b.bar(truss, m0, m1, 0.06, 8);
    b.sphere(steel, 0.2, a0, undefined, 14); b.sphere(steel, 0.17, m0, undefined, 12);
    const inn = cor(i, 1.75, HY), low = cor(i, 3.2, 7.1); b.truss(truss, inn, cor(i, 4.55, HY), 0.36, 0.045, 0.45); b.bar(truss, a0, low, 0.07, 8); b.bar(truss, c0, low, 0.07, 8);
    // Tank cradle
    const a = tankA[(i + 1) % 6];
    b.at(P(a, RR, 0), [0, -a, 0], () => {
      for (const s of [-1, 1]) { b.bar(truss, V(0.12, HY, s * 1.7), V(1.45, 10.3, s * 1.26), 0.06, 8); b.bar(truss, V(0.12, HY, s * 0.5), V(1.45, 10.3, s * 1.26), 0.05, 8); b.bar(truss, V(0.12, HY, s * 0.5), V(1.9, 10.3, s * 0.2), 0.05, 8); }
      if (i % 2) for (const z of [-0.95, 0.95]) { b.sphere(gold, 0.46, V(-0.12, 7.2, z), undefined, 24); b.torus(steel, 0.47, 0.025, V(-0.12, 7.2, z), [PI / 2, 0, 0]); b.pipe(steel, [V(-0.12, 7.66, z), V(-0.1, 7.9, z * 0.8), V(-0.3, 8.1, z * 0.5)], 0.025, 10); b.bar(steel, V(0.1, 5.95, z), V(-0.12, 6.78, z), 0.04); }
      else { b.box(i ? silver : hull, 0.75, 1.15, 1.7, V(-0.2, 7.1, 0)); b.box(dark, 0.06, 0.8, 0.62, V(0.2, 7.1, -0.4)); b.box(steel, 0.05, 0.35, 0.5, V(0.2, 7.3, 0.42)); for (let k = 0; k < 3; k++) b.pipe(rub, [V(0.15, 7.4, 0.2 + k * 0.15), V(0.35, 7.7, 0.15 + k * 0.15), V(0.1, 8.05, 0.1 + k * 0.2)], 0.025, 10); }
    });
  }
  // Ground refuelling manifold, on the front lower bay.
  b.at(P(PI / 3, 4.05, 6), [0, -PI / 3, 0], () => { b.box(dark, 0.3, 0.62, 2.2, V(0.12, 0.42, 0)); for (let k = 0; k < 4; k++) { const z = -0.78 + k * 0.52; b.cyl(k % 2 ? steel : red, 0.17, 0.17, 0.3, V(0.4, 0.42, z), [0, 0, PI / 2], 20); b.cyl(steel, 0.21, 0.21, 0.05, V(0.44, 0.42, z), [0, 0, PI / 2], 20); b.cyl(black, 0.1, 0.1, 0.02, V(0.555, 0.42, z), [0, 0, PI / 2], 16); b.box(steel, 0.12, 0.05, 0.26, V(0.42, 0.68, z)); } });

  // Core tank and the six big propellant tanks.
  b.cyl(dark, 1.7, 1.7, 9.6, V(0, 12.9, 0), undefined, 32); b.cyl(steel, 1.75, 1.75, 0.18, V(0, 8.2, 0)); b.lathe(silver, [[1.7, 8.1], [1.5, 7.6], [0.9, 7.25], [0, 7.15]].reverse());
  const dome = (k) => [...Array(13)].map((_, j) => { const t = j / 12 * PI / 2; return k > 0 ? [TR * cos(t), 15.75 + 1.72 * sin(t)] : [TR * sin(t), 10.35 - 1.72 * cos(t)]; });
  tankA.forEach((a, i) => {
    const c = P(a, RR, 0);
    b.at(c, [0, -a, 0], () => {
      b.cyl(hull, TR, TR, 5.4, V(0, 13.05, 0), [0, i * 1.7, 0], 48, true); b.lathe(silver, dome(1), V(), undefined, 48); b.lathe(silver, dome(-1), V(), undefined, 48);
      for (const y of [10.35, 15.75]) { b.cyl(steel, TR + 0.05, TR + 0.05, 0.14, V(0, y, 0), undefined, 48); bolts(b, steel, TR + 0.06, 40, 0.028, y, 0.2); }
      for (const y of [11.7, 13.1, 14.4]) b.torus(steel, TR + 0.005, 0.022, V(0, y, 0), [PI / 2, 0, 0], 48);
      b.cyl(red, TR + 0.008, TR + 0.008, 0.42, V(0, 15.2, 0), undefined, 48, true);
      for (const y of [16.35, 16.95]) { const r = TR * Math.sqrt(1 - ((y - 15.75) / 1.72) ** 2); b.torus(steel, r + 0.01, 0.018, V(0, y, 0), [PI / 2, 0, 0], 40); b.torus(steel, r + 0.01, 0.018, V(0, 26.1 - y, 0), [PI / 2, 0, 0], 40); }
      b.cyl(steel, 0.42, 0.5, 0.16, V(0, 17.48, 0), undefined, 24); b.cyl(steel, 0.5, 0.4, 0.2, V(0, 8.62, 0), undefined, 24);
      // Systems tunnel, gauge line and vent stack on the outboard face
      const f = (t, y, d = 0) => V(cos(t) * (TR + d), y, sin(t) * (TR + d));
      b.box(hull, 0.16, 5.2, 0.34, f(0.98, 13.05, 0.05), [0, -0.98, 0]); for (let y = 10.8; y < 15.6; y += 0.7) b.box(steel, 0.19, 0.05, 0.4, f(0.98, y, 0.05), [0, -0.98, 0]);
      b.pipe(silver, [f(-0.72, 17, -0.75), f(-0.72, 16.3, -0.02), f(-0.72, 15.7, 0.14), f(-0.72, 13, 0.14), f(-0.72, 10.3, 0.14), f(-0.72, 9.6, 0), f(-0.6, 8.7, -0.7), V(0.6, 8.3, -0.5)], 0.085, 40);
      b.pipe(steel, [f(-0.6, 15.6, 0.09), f(-0.6, 13, 0.09), f(-0.6, 10.2, 0.09)], 0.03, 8); for (let y = 10.9; y < 15.6; y += 0.9) b.box(steel, 0.12, 0.07, 0.42, f(-0.66, y, 0.06), [0, 0.66, 0]);
      b.box(dark, 0.16, 0.5, 0.42, f(-0.3, 10.95, 0.06), [0, 0.3, 0]); b.box(red, 0.05, 0.1, 0.1, f(-0.3, 11.05, 0.15), [0, 0.3, 0]); b.cyl(steel, 0.05, 0.05, 0.3, f(0.2, 10.75, 0.1), [0, 0, PI / 2], 10);
      if (i === 1 || i === 4) ladder(b, f(0.62, 10.2, 0.2), f(0.62, 18.2, 0.2), V(-sin(0.62), 0, cos(0.62))), [10.35, 12, 13.6, 15.75].forEach((y) => { for (const d of [-0.1, 0.1]) b.bar(steel, f(0.62 + d, y, 0), f(0.62 + d, y, 0.2), 0.02); });
      // Top struts to the deck ring
      for (const s of [-1, 1]) { b.bar(truss, V(0.1, 17.75, s * 1.8), V(1.4, 15.8, s * 1.32), 0.055, 8); b.bar(truss, V(0.1, 17.75, s * 0.4), V(1.4, 15.8, s * 1.32), 0.045, 8); }
    });
    const no = `${["LH2", "H2O", "LH2", "LOX", "LH2", "H2O"][i]}`;
    st.onCyl(b, st.text(no, "#2b2f35", 110), 0.72, c, TR + 0.006, a, 13.75); st.onCyl(b, st.text(`TANK ${i + 1}   48 000 KG MAX`, "#2b2f35", 40), 0.17, c, TR + 0.006, a, 12.85);
    st.onCyl(b, st.text("VENT BEFORE\nCONNECTING", "#a81e18", 40), 0.3, c, TR + 0.006, a - 0.02, 11.35);
  });
  legA.forEach((a) => { b.pipe(silver, [P(a, 4.2, 8.4), P(a, 4.2, 13), P(a, 4.2, 17.6)], 0.09, 4); for (let y = 9.6; y < 17.5; y += 1.55) { b.cyl(steel, 0.12, 0.12, 0.1, P(a, 4.2, y), undefined, 12); b.box(steel, 0.6, 0.05, 0.05, P(a, 3.92, y), [0, -a, 0]); } });

  // Service deck.
  const DY = 18.1;
  for (let i = 0; i < 6; i++) { b.bar(truss, cor(i, 4.7, 17.72), cor(i + 1, 4.7, 17.72), 0.11, 10); b.truss(truss, cor(i, 1.7, 17.8), cor(i, 4.6, 17.8), 0.3, 0.04, 0.45); b.bar(truss, cor(i, 4.7, 17.72), cor(i, 5.3, DY - 0.06), 0.06); }
  b.add(grate(), (() => { const g = new THREE.CylinderGeometry(5.35, 5.35, 0.08, 6), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 2, p.getZ(i) / 2); return g; })(), V(0, DY, 0));
  for (let i = 0; i < 6; i++) { b.bar(dark, cor(i, 5.36, DY), cor(i + 1, 5.36, DY), 0.075, 8); const A = cor(i, 5.25, DY + 1.05), B = cor(i + 1, 5.25, DY + 1.05), at = (k) => A.clone().lerp(B, k); if (i === 2 || i === 5) rail(b, [at(0.02), at(0.18), at(0.34)], true, DY), rail(b, [at(0.66), at(0.82), at(0.98)], true, DY); else if (i === 3) rail(b, [at(0), at(0.25), at(0.5)], true, DY); else rail(b, [0, 0.25, 0.5, 0.75, 1].map(at), true, DY); }

  // Cabin on a short neck.
  b.cyl(dark, 1.5, 1.7, 0.7, V(0, 18.4, 0)); for (let k = 0; k < 16; k++) b.box(steel, 0.07, 0.6, 0.05, P(k / 16 * TAU, 1.62, 18.42), [0, -k / 16 * TAU, 0]);
  b.lathe(hull, [[1.45, 18.72], [1.95, 18.95], [2.1, 19.2], [2.1, 22.2], [2.0, 22.55]], V(), undefined, 48); b.lathe(silver, [[2.0, 22.55], [1.65, 23.2], [1.15, 23.75], [1.0, 23.9]], V(), undefined, 48);
  for (const y of [19.2, 22.2]) { b.torus(steel, 2.11, 0.035, V(0, y, 0), [PI / 2, 0, 0], 56); } b.cyl(red, 2.108, 2.108, 0.16, V(0, 21.95, 0), undefined, 48, true);
  // Docking port
  b.cyl(hull, 0.95, 1.02, 0.95, V(0, 24.3, 0)); b.cyl(steel, 1.08, 1.08, 0.1, V(0, 24.0, 0)); b.cyl(steel, 1.06, 1.06, 0.12, V(0, 24.8, 0)); bolts(b, steel, 1.0, 24, 0.03, 24.88, 0.06);
  b.lathe(steel, [[0.98, 24.85], [0.98, 25.5], [0.9, 25.6], [0.78, 25.6], [0.74, 25.5], [0.74, 25.2], [0.02, 25.2]], V(), undefined, 48); b.cyl(black, 0.62, 0.62, 0.03, V(0, 25.22, 0)); b.torus(rub, 0.86, 0.03, V(0, 25.59, 0), [PI / 2, 0, 0]); b.cyl(steel, 0.12, 0.12, 0.06, V(0, 25.26, 0));
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.5; b.box(steel, 0.05, 0.34, 0.36, P(a, 0.72, 25.52), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0.35, "YXZ"))); b.cyl(steel, 0.05, 0.05, 0.6, P(a + 0.5, 1.03, 25.15), undefined, 10); }
  st.onCyl(b, st.target(), 0.3, V(), 0.99, PI / 2, 24.4); ud.dock = V(0, 25.62, 0);
  // Landing cockpit: a brow that lets the pilot look down past the tanks
  { const s = new THREE.Shape([[1.5, 22.05], [2.75, 21.95], [3.05, 21.7], [2.55, 20.1], [2.2, 19.6], [1.5, 19.5]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(s, { depth: 2.7, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 4); b.add(hull, g, V(1.35, 0, 0), [0, -PI / 2, 0]);
    const t = Math.atan2(0.5, 1.6); b.at(V(0, 20.9, 2.855), [t, 0, 0], () => { for (const x of [-0.88, 0, 0.88]) { b.box(dark, 0.84, 1.3, 0.06, V(x, 0, 0)); b.add(cabinGlass(), new THREE.PlaneGeometry(0.7, 1.14), V(x, 0, 0.045)); for (const s of [-1, 1]) { b.box(steel, 0.05, 1.2, 0.05, V(x + s * 0.38, 0, 0.04)); b.box(steel, 0.8, 0.05, 0.05, V(x, s * 0.6, 0.04)); } } });
    b.box(dark, 2.75, 0.05, 0.4, V(0, 22.06, 2.55), [0.12, 0, 0]); for (const s of [-1, 1]) { b.box(dark, 0.04, 0.72, 0.62, V(s * 1.41, 21.2, 2.35)); b.add(cabinGlass(), new THREE.PlaneGeometry(0.5, 0.6), V(s * 1.435, 21.2, 2.35), [0, s * PI / 2, 0]); b.bar(steel, V(s * 1.5, 20.2, 2.0), V(s * 1.5, 20.2, 2.45), 0.02); 
      b.cyl(dark, 0.15, 0.11, 0.2, V(s * 1.05, 19.42, 2.35), [-1.1, 0, 0], 16); b.add(M.lamp(0xfff0d8, 5), new THREE.CircleGeometry(0.13, 20), V(s * 1.05, 19.375, 2.445), [1.1 - 0.62, 0, 0]); ud.lamps.push({ pos: V(s * 1.05, 19.35, 2.5), color: 0xfff0d8 }); }
    st.onFlat(b, st.text("OX", "#a81e18", 110), 0.6, V(-1.41, 20.45, 1.95), [0, -PI / 2, 0]); st.onFlat(b, st.text("OX", "#a81e18", 110), 0.6, V(1.41, 20.45, 1.95), [0, PI / 2, 0]); }
  const onCab = (a, y, fn, r = 2.1) => b.at(P(a, r, y), [0, -a, 0], fn);
  for (const a of [-0.55, 0.25, PI - 0.25, PI + 0.55]) onCab(a, 20.95, () => { b.cyl(steel, 0.33, 0.33, 0.1, V(0.02, 0, 0), [0, 0, PI / 2], 28); b.add(cabinGlass(), new THREE.CircleGeometry(0.24, 28), V(0.076, 0, 0), [0, PI / 2, 0]); for (let k = 0; k < 12; k++) b.box(dark, 0.03, 0.03, 0.03, V(0.08, 0.285 * sin(k * TAU / 12), 0.285 * cos(k * TAU / 12))); });
  // EVA hatch, porch and ladder at the back
  onCab(-PI / 2, 20.35, () => { b.box(dark, 0.24, 2.0, 1.15, V(0, 0, 0)); b.box(hull, 0.14, 1.8, 0.95, V(0.09, 0, 0)); b.cyl(steel, 0.15, 0.15, 0.05, V(0.18, 0.45, 0), [0, 0, PI / 2], 20); b.add(cabinGlass(), new THREE.CircleGeometry(0.11, 20), V(0.21, 0.45, 0), [0, PI / 2, 0]); b.torus(red, 0.16, 0.018, V(0.24, -0.1, 0), [0, PI / 2, 0], 20); b.box(steel, 0.05, 0.05, 0.4, V(0.2, -0.45, 0)); for (const z of [-0.72, 0.72]) b.bar(steel, V(0.16, -0.85, z), V(0.16, 0.85, z), 0.022);
    b.box(grate(), 1.0, 0.06, 1.5, V(0.55, -1.12, 0)); for (const z of [-0.7, 0.7]) { b.bar(truss, V(1.0, -1.12, z), V(0.1, -1.5, z * 0.8), 0.03); rail(b, [V(0.2, -0.1, z), V(1.0, -0.1, z)], true, -1.12); } ladder(b, V(1.08, -2.2, 0), V(1.08, -1.05, 0), V(0, 0, 1)); });
  st.onCyl(b, st.text("RESCUE", "#a81e18", 48), 0.13, V(), 2.11, -PI / 2, 21.5);
  st.onCyl(b, st.text("JSV OX", "#2b2f35", 90), 0.42, V(), 2.108, -0.78, 19.75); st.onCyl(b, st.text("JSV OX", "#2b2f35", 90), 0.42, V(), 2.108, PI + 0.78, 19.75);
  onCab(-1.05, 21.0, () => { b.box(hull, 0.3, 0.6, 0.5, V(0.1, 0, 0)); b.box(dark, 0.05, 0.3, 0.3, V(0.26, 0, 0)); }); onCab(PI + 1.05, 21.0, () => { b.box(gold, 0.36, 0.75, 0.6, V(0.1, 0, 0)); b.box(steel, 0.05, 0.4, 0.05, V(0.3, 0, 0)); });
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.3; b.bar(steel, P(a, 2.02, 22.8), P(a + 0.32, 2.02, 22.8), 0.02); for (const e of [0.02, 0.3]) b.bar(steel, P(a + e, 1.82, 22.75), P(a + e, 2.02, 22.8), 0.016); }

  // Radiator wings, edge-on to the reactors, hinged off the deck.
  for (const s of [-1, 1]) b.at(V(s * 2.95, 19.0, -0.1), [0, s > 0 ? 0 : PI, 0], () => {
    b.cyl(steel, 0.09, 0.09, 5.5, V(0, 2.3, 0), undefined, 14); b.box(dark, 0.4, 0.85, 0.5, V(0, -0.5, 0)); b.pipe(silver, [V(0.1, -0.5, 0.2), V(0.3, -0.25, 0.1), V(0.4, 0.0, 0)], 0.06, 10);
    b.bar(truss, V(-0.75, 1.6, 0), V(0, 2.3, 0), 0.04); b.bar(truss, V(-0.85, 2.5, 0), V(0, 2.3, 0), 0.04);
    for (const y of [0, 4.95]) { b.cyl(silver, 0.075, 0.075, 5.5, V(2.75, y, 0), [0, 0, PI / 2], 14); for (let k = 0; k <= 4; k++) b.cyl(steel, 0.11, 0.11, 0.14, V(0.12 + k * 1.34, y, 0), [0, 0, PI / 2], 14); }
    for (let k = 0; k < 4; k++) { const x = 0.82 + k * 1.34; b.box(radMat(), 1.24, 4.72, 0.05, V(x, 2.47, 0)); for (const e of [-1, 1]) b.box(steel, 0.05, 4.8, 0.09, V(x + e * 0.62, 2.47, 0)); for (const y of [0.9, 2.47, 4.05]) for (const z of [-1, 1]) b.box(steel, 1.24, 0.045, 0.03, V(x, y, z * 0.04)); }
    b.bar(truss, V(0, -0.1, 0.5), V(5.45, -0.02, 0.05), 0.045); b.bar(truss, V(0, -0.1, -0.5), V(5.45, -0.02, -0.05), 0.045); for (const z of [-0.5, 0.5]) b.bar(truss, V(0, -0.1, z), V(0, -0.85, z), 0.05); b.box(red, 0.07, 4.95, 0.1, V(5.5, 2.47, 0));
  });

  // Crane, slewed over the side of the deck.
  b.at(P(legA[2], 4.05, DY), [0, -1.98, 0], () => {
    b.cyl(dark, 0.42, 0.5, 0.35, V(0, 0.2, 0), undefined, 24); b.cyl(steel, 0.46, 0.46, 0.08, V(0, 0.42, 0), undefined, 24); b.cyl(hull, 0.24, 0.3, 1.5, V(0, 1.2, 0), undefined, 20); b.box(dark, 0.7, 0.45, 0.6, V(-0.25, 2.05, 0)); b.cyl(steel, 0.2, 0.2, 0.7, V(-0.35, 2.4, 0), [PI / 2, 0, 0], 20); b.box(red, 0.3, 0.5, 0.62, V(-0.72, 2.05, 0));
    const A = V(0.15, 2.05, 0), B = V(5.6, 3.7, 0); b.truss(red, A, B, 0.34, 0.032, 0.42); b.bar(steel, V(0.25, 1.1, 0), V(1.9, 2.45, 0), 0.05, 10); b.bar(dark, V(0.25, 1.1, 0), V(1.1, 1.8, 0), 0.085, 12);
    b.cyl(steel, 0.17, 0.17, 0.12, B, [PI / 2, 0, 0], 20); for (const z of [-0.04, 0.04]) { b.bar(black, V(5.75, 3.68, z), V(5.75, 2.75, z), 0.012, 4); b.bar(black, V(-0.35, 2.6, z), V(5.5, 3.88, z), 0.012, 4); } b.box(steel, 0.22, 0.34, 0.16, V(5.75, 2.6, 0)); b.box(red, 0.24, 0.1, 0.18, V(5.75, 2.6, 0)); b.torus(steel, 0.11, 0.03, V(5.75, 2.32, 0), undefined, 16, PI * 1.5); });
  // Hose reels: ten-metre transfer hoses with quick couplings.
  for (const [a, m] of [[-PI / 2 - 0.62, 1], [-PI / 2 + 0.62, -1]]) b.at(P(a, 3.85, DY), [0, -a, 0], () => {
    for (const z of [-0.62, 0.62]) { b.cyl(steel, 0.82, 0.82, 0.05, V(0, 0.98, z), [PI / 2, 0, 0], 32); b.torus(red, 0.82, 0.035, V(0, 0.98, z), undefined, 40); b.bar(truss, V(-0.5, 0.05, z * 1.15), V(0, 0.98, z * 1.15), 0.05); b.bar(truss, V(0.5, 0.05, z * 1.15), V(0, 0.98, z * 1.15), 0.05); for (let k = 0; k < 6; k++) b.box(dark, 0.1, 0.62, 0.02, V(cos(k * PI / 3) * 0.42, 0.98 + sin(k * PI / 3) * 0.42, z * 1.06), [0, 0, k * PI / 3 - PI / 2]); }
    for (let k = 0; k < 8; k++) b.torus(rub, 0.62, 0.075, V(0, 0.98, -0.52 + k * 0.149), undefined, 32); b.cyl(steel, 0.12, 0.12, 1.6, V(0, 0.98, 0), [PI / 2, 0, 0], 14); b.box(dark, 0.4, 0.4, 0.28, V(0, 0.98, m * 0.86));
    b.pipe(rub, [V(0.6, 0.85, 0.2), V(0.98, 0.7, 0.2), V(1.0, 0.45, 0.22), V(0.98, 0.3, 0.24)], 0.07, 16); b.cyl(steel, 0.12, 0.12, 0.22, V(0.98, 0.3, 0.24), undefined, 16); b.cyl(red, 0.15, 0.15, 0.08, V(0.98, 0.22, 0.24), undefined, 16); });
  // Deck clutter: lockers, avionics, dish mast, antennas
  b.at(P(PI / 6, 4.1, DY), [0, -PI / 6, 0], () => { b.box(hull, 0.8, 0.7, 1.2, V(0, 0.4, 0)); b.box(silver, 0.55, 0.5, 0.7, V(-0.1, 1.0, 0.2)); b.box(steel, 0.05, 0.1, 0.5, V(0.42, 0.45, 0)); });
  b.at(P(PI / 2, 3.6, DY), [0, -PI / 2, 0], () => { b.box(dark, 0.9, 0.35, 1.8, V(0.1, 0.22, 0)); b.cyl(gold, 0.2, 0.2, 1.3, V(0.1, 0.55, 0), [PI / 2, 0, 0], 20); for (const z of [-0.45, 0.45]) b.cyl(steel, 0.215, 0.215, 0.05, V(0.1, 0.55, z), [PI / 2, 0, 0], 20); });
  b.at(P(-PI / 6, 4.5, DY), [0, 0, 0], () => { b.cyl(steel, 0.06, 0.08, 1.9, V(0, 0.95, 0), undefined, 12); b.box(dark, 0.3, 0.3, 0.3, V(0, 0.2, 0)); for (const s of [0.35, -0.25]) b.bar(steel, V(s, 0.05, 0.3), V(0, 1.2, 0), 0.025); });
  b.at(P(-PI * 5 / 6, 4.6, DY), [0, 0, 0], () => { b.box(dark, 0.4, 0.5, 0.4, V(0, 0.27, 0)); b.bar(steel, V(0, 0.5, 0), V(0, 3.6, 0), 0.022); b.bar(steel, V(0.12, 0.5, 0.1), V(0.12, 2.4, 0.1), 0.015); b.cyl(hull, 0.09, 0.09, 0.3, V(0, 3.7, 0), undefined, 12); });
  // RCS quads on outriggers, firing clear of tanks and radiators
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + i * PI / 2, c = P(a, 6.55, 18.75), sx = Math.sign(cos(a)), sz = Math.sign(sin(a));
    for (const [r, y, t] of [[4.6, DY, 0.09], [4.6, DY, -0.09], [4.2, 17.75, 0]]) b.bar(truss, P(a + t, r, y), c, 0.045); b.pipe(steel, [P(a, 4.6, DY + 0.1), P(a, 5.6, 18.55), c], 0.022, 8);
    b.box(hull, 0.5, 0.5, 0.5, c); b.box(red, 0.52, 0.09, 0.52, c.clone().setY(18.9)); b.box(gold, 0.34, 0.34, 0.34, P(a, 6.1, 18.62), [0, -a, 0]);
    for (const d of [V(0, 1, 0), V(0, -1, 0), V(sx, 0, 0), V(0, 0, sz)]) { b.at(c.clone().addScaledVector(d, 0.25), aim(d), () => { b.cyl(steel, 0.08, 0.1, 0.1, V(0, 0.03, 0), undefined, 14); b.lathe(M.nozzle(), [[0.05, 0.06], [0.045, 0.12], [0.08, 0.2], [0.12, 0.32], [0.14, 0.42]], V(), undefined, 20); }); ud.rcs.push({ pos: c.clone().addScaledVector(d, 0.67), dir: d }); }
  }
  // Nav lights and work lamps
  for (const [p, c, blink] of [[P(0, 4.75, DY + 0.1), 0x30ff60], [P(PI, 4.75, DY + 0.1), 0xff2818], [V(1.1, 24.15, 0), 0xffffff, 1.6], [P(-PI * 5 / 6, 4.6, DY + 4), 0xff2818, 2.2]]) { b.sphere(M.lamp(c, 4), 0.06, p, undefined, 10); ud.lamps.push({ pos: p.clone(), color: c, ...(blink && { blink }) }); }
  for (const i of [1, 4]) { const p = cor(i, 4.95, 7.0); b.box(dark, 0.18, 0.22, 0.3, p, [0, -legA[i], 0]); const o = cor(i, 5.06, 6.95); b.box(M.lamp(0xfff0d8, 5), 0.02, 0.15, 0.22, o, [0, -legA[i], 0]); ud.lamps.push({ pos: cor(i, 5.15, 6.95), color: 0xfff0d8 }); }
  st.onCyl(b, st.trefoil(), 0.42, V(), 3.42, PI / 3 + 0.35, 6.87); st.onCyl(b, st.trefoil(), 0.42, V(), 3.42, PI * 4 / 3 + 0.35, 6.87);
  b.done(group);

  // Dish, tracking slowly
  const dish = new THREE.Group(); dish.position.copy(P(-PI / 6, 4.5, DY + 2)); b.lathe(hull, [[0.02, 0], [0.3, 0.04], [0.55, 0.14], [0.75, 0.3], [0.77, 0.3], [0.56, 0.1], [0.3, -0.01], [0.02, -0.04]], V(0, 0.18, 0), undefined, 32); for (let k = 0; k < 3; k++) b.bar(steel, P(k * TAU / 3, 0.6, 0.35), V(0, 0.75, 0), 0.012, 4); b.cyl(steel, 0.06, 0.04, 0.12, V(0, 0.75, 0), undefined, 10); b.box(dark, 0.2, 0.24, 0.2, V(0, 0.04, 0)); b.done(dish); dish.rotation.set(0.7, 0, 0, "YXZ"); group.add(dish);
  ud.update = (t) => { dish.rotation.y = 2.6 + sin(t * 0.05) * 0.8; };

  // Legs: one built, drawn six times. Hinge at the origin, +X outward, in the deployed pose.
  const ank = V(4.75, -7.55, 0), dir = ank.clone().normalize(), L = ank.length(), D = 7, on = (d, z = 0, o = 0) => V(dir.x * d - dir.y * o, dir.y * d + dir.x * o, z);
  b.cyl(steel, 0.13, 0.13, 1.15, V(), [PI / 2, 0, 0], 18); for (const z of [-0.42, 0.42]) b.box(dark, 0.42, 0.42, 0.1, V(-0.02, 0, z));
  const w = (d) => lerp(0.42, 0.17, d / D);
  for (const s of [-1, 1]) for (const o of [-0.2, 0.2]) b.bar(truss, on(0.1, s * 0.42, o), on(D, s * 0.17, o * 0.7), 0.055, 8);
  for (let k = 0; k < 11; k++) { const d = 0.3 + k * 0.62, e = d + 0.62; for (const o of [-0.2, 0.2]) b.bar(truss, on(d, -w(d), o), on(d, w(d), o), 0.03, 6); if (k < 10) for (const s of [-1, 1]) b.bar(truss, on(d, s * w(d), k % 2 ? 0.2 : -0.2), on(e, s * w(e), k % 2 ? -0.2 : 0.2), 0.03, 6), k % 2 && b.bar(truss, on(d, s * w(d), 0.2), on(e, -s * w(e), 0.2), 0.026, 6); }
  b.bar(hull, on(0.4), on(5.6), 0.13, 20); b.bar(dark, on(5.5), on(7.3), 0.19, 20); b.bar(red, on(5.6), on(5.85), 0.196, 20); b.bar(steel, on(7.2), on(L), 0.12, 20);
  for (const d of [5.5, 7.02, 7.3]) b.bar(steel, on(d - 0.05), on(d + 0.05), 0.235, 20); b.box(steel, 0.3, 0.3, 0.72, on(D), [0, 0, Math.atan2(dir.y, dir.x)]);
  b.pipe(rub, [on(0.3, 0.1, 0.24), on(2.5, 0.1, 0.24), on(5.5, 0.06, 0.24), on(7.5, 0.03, 0.2)], 0.022, 16);
  b.sphere(steel, 0.24, ank, undefined, 20); b.at(V(ank.x, -HY, 0), undefined, () => { b.lathe(steel, [[0.05, 0.02], [0.55, 0], [0.8, 0.05], [0.95, 0.2], [0.98, 0.21], [0.96, 0.14], [0.82, 0], [0.02, 0]].map(([r, y], i) => [r, i > 3 ? y : y + 0.05]).reverse(), V(), undefined, 40); b.lathe(gold, [[0.02, 0.09], [0.55, 0.09], [0.78, 0.13], [0.9, 0.22]].reverse(), V(), undefined, 40); b.cyl(steel, 0.2, 0.36, 0.4, V(0, 0.3, 0), undefined, 20); for (let k = 0; k < 8; k++) b.box(steel, 0.5, 0.14, 0.03, P(k * PI / 4, 0.52, 0.16), [0, -k * PI / 4, 0.0]); });
  const proto = b.done(), inst = [], mk = (mesh, n) => { const m = new THREE.InstancedMesh(mesh.geometry, mesh.material, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m; };
  for (const m of proto.children) inst.push(mk(m, 6));
  const outer = mk(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 4.8, 14).translate(0, 2.4, 0), dark), 12), inner = mk(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.8, 12).translate(0, -2.4, 0), steel), 12), joint = mk(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), steel), 12);
  const one = V(1, 1, 1), zAx = V(0, 0, 1), fold = PI / 2 - 0.03 - Math.atan2(dir.y, dir.x);
  ud.setLegs = (k) => {
    k = clamp(k); const q = new THREE.Quaternion().setFromAxisAngle(zAx, fold * (1 - k)), m = new THREE.Matrix4();
    legA.forEach((a, i) => { const y = new THREE.Quaternion().setFromAxisAngle(UP, -a), o = P(a, HR, HY); m.compose(o, y.clone().multiply(q), one); inst.forEach((im) => im.setMatrixAt(i, m));
      [-1, 1].forEach((s, j) => { const A = V(4.65, 5.9, s * 0.7).applyQuaternion(y), B = on(D, s * 0.36).applyQuaternion(q).applyQuaternion(y).add(o), t = aim(B.clone().sub(A)), n = i * 2 + j; outer.setMatrixAt(n, m.compose(A, t, one)); inner.setMatrixAt(n, m.compose(B, t, one)); joint.setMatrixAt(n, m.compose(A, t, one)); }); });
    for (const im of [...inst, outer, inner, joint]) { im.instanceMatrix.needsUpdate = true; im.boundingBox = im.boundingSphere = null; }
  };
  ud.setLegs(1); ud.height = 25.62; ud.radius = 10.5; ud.com = V(0, 11.8, 0);
  return group;
}

// ---- the probe ----
// Ablator painted in plan view (projected along Y), so nothing pinches at the nose.
const ablator = () => once("ablator", () => {
  const draw = (bump) => (g) => {
    const r = rng(77), C = 512; g.fillStyle = bump ? "#808080" : "#1d1a18"; g.fillRect(0, 0, 1024, 1024);
    const d = g.createRadialGradient(C, C, 0, C, C, 512); if (!bump) { [[0, "#4b4744"], [0.22, "#393532"], [0.5, "#2c2927"], [0.85, "#352d27"], [1, "#544335"]].forEach(([k, c]) => d.addColorStop(k, c)); g.fillStyle = d; g.fillRect(0, 0, 1024, 1024); }
    g.lineCap = "round";
    for (let i = 0; i < 110; i++) { const q = 128 + i * 3.6; g.strokeStyle = bump ? `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${r() * 0.1})` : `rgba(${r() < 0.5 ? "120,105,92" : "0,0,0"},${r() * 0.13})`; g.lineWidth = 1.6; g.beginPath(); g.arc(C, C, q, 0, TAU); g.stroke(); }   // tape-wrap plies
    for (let i = 0; i < 2600; i++) { const a = r() * TAU, s = 60 + r() ** 0.7 * 420, l = 12 + r() * 110, v = r(); g.strokeStyle = bump ? `rgba(${v < 0.5 ? "0,0,0" : "255,255,255"},${0.04 + r() * 0.14})` : v < 0.45 ? `rgba(4,3,3,${r() * 0.35})` : v < 0.8 ? `rgba(138,118,100,${r() * 0.16})` : `rgba(190,180,168,${r() * 0.13})`; g.lineWidth = 0.8 + r() * 3.4; g.beginPath(); g.moveTo(C + cos(a) * s, C + sin(a) * s); g.lineTo(C + cos(a + 0.006) * (s + l), C + sin(a + 0.006) * (s + l)); g.stroke(); }
    for (let i = 0; i < 1500; i++) { const a = r() * TAU, s = Math.sqrt(r()) * 505, q = 0.6 + r() ** 5 * 3.6; g.fillStyle = bump ? `rgba(0,0,0,${0.2 + r() * 0.4})` : `rgba(0,0,0,${0.15 + r() * 0.3})`; g.beginPath(); g.ellipse(C + cos(a) * s, C + sin(a) * s, q * 1.8, q, a, 0, TAU); g.fill(); }
    for (let i = 0; i < 260; i++) { const a = r() * TAU, s = r() * 500; g.strokeStyle = bump ? "rgba(0,0,0,.55)" : "rgba(0,0,0,.6)"; g.lineWidth = 0.9; g.beginPath(); let x = C + cos(a) * s, y = C + sin(a) * s, t = r() * TAU; g.moveTo(x, y); for (let k = 0; k < 5; k++) { t += (r() - 0.5) * 1.8; x += cos(t) * 7; y += sin(t) * 7; g.lineTo(x, y); } g.stroke(); }  // char crazing
    g.strokeStyle = bump ? "#101010" : "#050404"; g.lineWidth = 4; for (const q of [126, 330]) { g.beginPath(); g.arc(C, C, q, 0, TAU); g.stroke(); }
    if (!bump) { g.strokeStyle = "rgba(170,150,130,.22)"; g.lineWidth = 2; for (const q of [129.5, 333.5]) { g.beginPath(); g.arc(C, C, q, 0, TAU); g.stroke(); } }
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4, x = C + cos(a) * 262, y = C + sin(a) * 262; g.fillStyle = bump ? "#222" : "#0a0908"; g.beginPath(); g.arc(x, y, 15, 0, TAU); g.fill(); g.fillStyle = bump ? "#777" : "#2c2723"; g.beginPath(); g.arc(x, y, 11.5, 0, TAU); g.fill(); }  // plugs over the support bolts
  };
  return std({ map: canvasTex(1024, draw(false)), bumpMap: canvasTex(1024, draw(true), { srgb: false }), bumpScale: 3, metalness: 0.05, roughness: 0.82 });
});
const aftMat = () => once("aft", () => {
  const draw = (bump) => (g) => { const r = rng(12), C = 512; g.fillStyle = bump ? "#888" : "#b39a78"; g.fillRect(0, 0, 1024, 1024);
    if (!bump) { const d = g.createRadialGradient(C, C, 60, C, C, 512); d.addColorStop(0, "rgba(214,200,172,.8)"); d.addColorStop(0.55, "rgba(170,138,98,.3)"); d.addColorStop(0.86, "rgba(82,56,36,.75)"); d.addColorStop(1, "rgba(28,20,15,.95)"); g.fillStyle = d; g.fillRect(0, 0, 1024, 1024); }
    for (let i = 0; i < 1500; i++) { const a = r() * TAU, s = 512 - r() ** 1.6 * 400, l = 20 + r() * 130; g.strokeStyle = bump ? `rgba(0,0,0,${r() * 0.1})` : `rgba(${r() < 0.7 ? "40,26,16" : "235,220,190"},${r() * 0.16})`; g.lineWidth = 1 + r() * 5; g.beginPath(); g.moveTo(C + cos(a) * s, C + sin(a) * s); g.lineTo(C + cos(a) * (s - l), C + sin(a) * (s - l)); g.stroke(); }
    g.strokeStyle = bump ? "#111" : "rgba(30,20,14,.8)"; g.lineWidth = 3; for (const q of [160, 330]) { g.beginPath(); g.arc(C, C, q, 0, TAU); g.stroke(); } for (let i = 0; i < 12; i++) { const a = i * TAU / 12; g.beginPath(); g.moveTo(C + cos(a) * (i % 2 ? 330 : 160), C + sin(a) * (i % 2 ? 330 : 160)); g.lineTo(C + cos(a) * 512, C + sin(a) * 512); g.stroke(); }
    g.fillStyle = bump ? "#333" : "#4a3625"; for (const [q, n] of [[172, 24], [318, 36], [342, 36], [490, 60]]) for (let i = 0; i < n; i++) { g.beginPath(); g.arc(C + cos((i + 0.5) / n * TAU) * q, C + sin((i + 0.5) / n * TAU) * q, 3, 0, TAU); g.fill(); } };
  return std({ map: canvasTex(1024, draw(false)), bumpMap: canvasTex(1024, draw(true), { srgb: false }), bumpScale: 3, metalness: 0.02, roughness: 0.85 });
});
const planUV = (g, R) => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 0.5 + p.getX(i) / R / 2, 0.5 + p.getZ(i) / R / 2); return g; };
const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(max(r, 1e-4), y)), seg);
// Forged and machined titanium: turning marks, weld-heat tint by the seams, tool scratches, faint handling stains.
const tiTex = () => once("ti", () => {
  const draw = (mode) => (g) => { const r = rng(41); g.fillStyle = ["#b2b2b1", "#707070", "#808080"][mode]; g.fillRect(0, 0, 1024, 1024);
    for (let y = 0; y < 1024; y++) { const v = r(); g.fillStyle = `rgba(${v < 0.5 ? "0,0,0" : "255,255,255"},${r() * [0.045, 0.09, 0.05][mode]})`; g.fillRect(0, y, 1024, 1); }
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${r() * 0.07})`; g.fillRect(r() * 1024, r() * 1024, 20 + r() * 160, 1); }   // turning marks
    if (mode !== 1) for (let i = 0; i < 24; i++) { g.fillStyle = mode ? "rgba(0,0,0,.5)" : "rgba(40,40,44,.28)"; g.fillRect(i * 1024 / 24, i % 2 ? 250 : 512, 1.6, i % 2 ? 262 : 262); }                      // gore welds
    for (let i = 0; i < 70; i++) { const x = r() * 1024, y = r() * 1024, s = 30 + r() * 130, d = g.createRadialGradient(x, y, 0, x, y, s), c = mode === 1 ? (r() < 0.5 ? "0,0,0" : "255,255,255") : mode ? "0,0,0" : r() < 0.5 ? "96,84,72" : "205,200,196"; d.addColorStop(0, `rgba(${c},${mode === 2 ? 0.02 : 0.13})`); d.addColorStop(1, `rgba(${c},0)`); g.fillStyle = d; g.fillRect(x - s, y - s, s * 2, s * 2); }
    for (const y of [512, 250, 774]) { if (!mode) { const d = g.createLinearGradient(0, y - 34, 0, y + 34); d.addColorStop(0, "rgba(150,120,70,0)"); d.addColorStop(0.3, "rgba(168,128,66,.32)"); d.addColorStop(0.42, "rgba(96,84,140,.38)"); d.addColorStop(0.5, "rgba(90,86,84,.6)"); d.addColorStop(0.58, "rgba(96,84,140,.38)"); d.addColorStop(0.7, "rgba(168,128,66,.32)"); d.addColorStop(1, "rgba(150,120,70,0)"); g.fillStyle = d; g.fillRect(0, y - 34, 1024, 68); } if (mode !== 1) for (let x = 0; x < 1024; x += 5) { g.strokeStyle = mode ? (x % 2 ? "#fff" : "#bbb") : "rgba(50,46,44,.5)"; g.lineWidth = mode ? 4 : 1; g.beginPath(); g.arc(x, y, 4, -1.2, 1.2); g.stroke(); } }
    if (mode < 2) for (let i = 0; i < 160; i++) { const x = r() * 1024, y = r() * 1024, a = r() * TAU, l = 6 + r() * 46; g.strokeStyle = `rgba(255,255,255,${r() * 0.24})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(a) * l, y + sin(a) * l); g.stroke(); } };
  return { map: canvasTex(1024, draw(0)), roughnessMap: canvasTex(1024, draw(1), { srgb: false }), bumpMap: canvasTex(1024, draw(2), { srgb: false }) };
});
// Patches a material so uChar 0..1 takes it from clean, through straw and bronze heat tint, to flaking black.
function charring(mat, uniform) {
  mat.onBeforeCompile = (s) => { s.uniforms.uChar = uniform;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvCp = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vCp; uniform float uChar; float cHeat, cSoot;
float cH(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float cN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(cH(i),cH(i+vec3(1,0,0)),f.x),mix(cH(i+vec3(0,1,0)),cH(i+vec3(1,1,0)),f.x),f.y),mix(mix(cH(i+vec3(0,0,1)),cH(i+vec3(1,0,1)),f.x),mix(cH(i+vec3(0,1,1)),cH(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float cn=cN(vCp*vec3(3.4,1.7,3.4)+4.)*.55+cN(vCp*vec3(11.,4.,11.))*.3+cN(vCp*38.)*.15;
float cx=uChar*1.75-cn*.62-(vCp.y+.8)*.13*(1.-uChar); cHeat=smoothstep(0.,.42,cx)*step(.001,uChar); cSoot=smoothstep(.42,1.02,cx)*step(.001,uChar);
vec3 cT=mix(vec3(1.),vec3(1.02,.74,.40),smoothstep(0.,.45,cHeat)); cT=mix(cT,vec3(.52,.27,.15),smoothstep(.4,1.,cHeat));
diffuseColor.rgb*=cT; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.014,.012,.011),vec3(.036,.027,.022),smoothstep(.2,.9,cN(vCp*7.+2.)*.5+cN(vCp*23.)*.3+cN(vCp*90.)*.2)),cSoot*.95);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.7+.25*cn,max(cSoot,cHeat*.35));").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor=mix(metalnessFactor,.35,cSoot);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance*=1.-cSoot*.85;"); };
  mat.customProgramCacheKey = () => "char1"; return mat;
}
// Buckling: a pressure sphere fails by snapping caps inside out. Each dimple mirrors its cap, leaving sharp ridges where they meet.
const DENTS = [[0.05, 0.95, 0.46], [-0.35, 3.3, 0.4], [0.5, 4.9, 0.34], /* stage two */ [-0.55, 1.75, 0.5], [0.12, 2.35, 0.44], [-0.1, 4.25, 0.5], [0.3, 5.75, 0.46], [-0.6, 5.3, 0.42], [-0.95, 0.2, 0.42], [0.72, 1.6, 0.3], [0.62, 3.2, 0.36], [-0.15, 0.1, 0.36]].map(([la, lo, w]) => ({ d: sph(la, lo), w, h: 1 - cos(w) }));
function crushScale(x, y, z, stage) { // fraction of the radius lost in the direction of (x,y,z)
  const l = hypot(x, y, z) || 1, n = stage ? DENTS.length : 3; let best = 0; for (let i = 0; i < n; i++) { const D = DENTS[i], c = (x * D.d.x + y * D.d.y + z * D.d.z) / l, e = 1 - (1 - c) / D.h; if (e > 0) best = max(best, 2 * D.h * e * (stage ? (i < 3 ? 1.4 : 1.2) : 1.05)); }
  return best + (stage ? 0.035 + 0.012 * sin(x * 21 / l + z * 9 / l) * sin(y * 17 / l + 2) : 0.004);
}
function addCrush(g) {
  const p = g.attributes.position, n = g.attributes.normal, N = p.count, out = [0, 1].map(() => [new Float32Array(N * 3), new Float32Array(N * 3)]), e = 0.004, seen = new Map();
  const f = (x, y, z, s, o) => { const k = 1 - crushScale(x, y, z, s) * min(1, 0.8 / hypot(x, y, z)); o[0] = x * k; o[1] = y * k; o[2] = z * k; return o; }, A = [], B = [], C = [];
  for (let i = 0; i < N; i++) {
    const x = p.array[i * 3], y = p.array[i * 3 + 1], z = p.array[i * 3 + 2], nx = n.array[i * 3], ny = n.array[i * 3 + 1], nz = n.array[i * 3 + 2], key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)},${nx.toFixed(2)},${ny.toFixed(2)},${nz.toFixed(2)}`, j = seen.get(key);
    if (j !== undefined) { for (const t of out) for (const a of t) a.copyWithin(i * 3, j * 3, j * 3 + 3); continue; } seen.set(key, i);
    let tx = abs(ny) > 0.9 ? 1 : 0, ty = tx ? 0 : 1, ux = ty * nz, uy = -tx * nz, uz = tx * ny - ty * nx; const l = hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    for (let s = 0; s < 2; s++) { f(x, y, z, s, A); f(x + ux * e, y + uy * e, z + uz * e, s, B); f(x + vx * e, y + vy * e, z + vz * e, s, C); const a = B[0] - A[0], b = B[1] - A[1], c = B[2] - A[2], a2 = C[0] - A[0], b2 = C[1] - A[1], c2 = C[2] - A[2]; let mx = b * c2 - c * b2, my = c * a2 - a * c2, mz = a * b2 - b * a2; const q = hypot(mx, my, mz) || 1; mx /= q; my /= q; mz /= q; out[s][0].set([A[0] - x, A[1] - y, A[2] - z], i * 3); out[s][1].set([mx - nx, my - ny, mz - nz], i * 3); }
  }
  for (let i = 0; i < N * 3; i++) { out[1][0][i] -= out[0][0][i]; out[1][1][i] -= out[0][1][i]; }
  g.morphAttributes.position = out.map((t) => new THREE.BufferAttribute(t[0], 3)); g.morphAttributes.normal = out.map((t) => new THREE.BufferAttribute(t[1], 3)); g.morphTargetsRelative = true;
}
// Ribbon cloth: lets the sun glow through from behind.
const cloth = (color) => once(`cloth${color}`, () => { const m = std({ color, roughness: 0.85, metalness: 0, side: THREE.DoubleSide, vertexColors: false }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
#pragma unroll_loop_start
for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) { reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[ i ].color * saturate( dot( - normal, directionalLights[ i ].direction ) ) * .13; }
#pragma unroll_loop_end
#endif`); }; m.customProgramCacheKey = () => "cloth1"; return m; });

export function probe() {
  const group = new THREE.Group(), ud = group.userData, b = new Lean(), steel = M.metal(), R = 0.8, st = new Stencils(), part = (name) => { const g = new THREE.Group(); g.name = name; group.add(g); return (ud[name] = g); };
  const heatshield = part("heatshield"), aftshell = part("aftshell"), sphere = part("sphere"), chute = part("chute"), alu = M.metal(0xc2c5c8), honey = M.gold(), rub = rubber();

  // Forebody: 45 degree cone, 0.5 m nose, 3 m across, on an aluminium shell.
  { const h = 1.49, rn = 0.5, cy = -h + rn * Math.SQRT2, o = []; for (let i = 0; i <= 14; i++) { const t = i / 14 * PI / 4; o.push([rn * sin(t), cy - rn * cos(t)]); } for (let i = 1; i <= 16; i++) { const r = lerp(o[14][0], 1.455, i / 16); o.push([r, r - h]); } const sx = 1.455, sy = 1.455 - h, q = 0.045; for (let i = 1; i <= 6; i++) { const t = -PI / 4 + i / 6 * PI * 0.75; o.push([sx - q * cos(-PI / 4) + q * cos(t), sy + q * sin(PI / 4) + q * sin(t)]); }
    b.add(ablator(), planUV(lathe(o, 128), 1.52)); const e = o[o.length - 1]; b.add(ablator(), planUV(lathe([e, [1.36, e[1] + 0.005], [1.34, e[1] - 0.03]], 96), 1.52));
    const inn = [[1.34, e[1] - 0.03], [0.62, -0.72], [0.4, -0.9], [0, -0.98]]; b.lathe(alu, inn.slice().reverse().map((p) => p).reverse(), V(), undefined, 72);
    b.add(honey, lathe([[1.24, -0.095], [0.72, -0.61]], 72)); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; b.bar(alu, P(a, 1.3, -0.045), P(a, 0.62, -0.7), 0.014); }
    for (const [r, y] of [[1.33, -0.02], [0.98, -0.345], [0.68, -0.645]]) b.torus(alu, r, 0.018, V(0, y, 0), [PI / 2, 0, 0], 72); for (let i = 0; i < 36; i++) b.cyl(steel, 0.011, 0.011, 0.012, P((i + 0.5) / 36 * TAU, 1.35, e[1] - 0.004), undefined, 6);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4; b.at(V(), [0, -a, 0], () => { b.box(steel, 0.2, 0.06, 0.16, V(0.93, -0.33, 0), [0, 0, PI / 4]); b.bar(steel, V(0.93, -0.33, 0.05), V(0.84, -0.18, 0.05), 0.016); b.bar(steel, V(0.93, -0.33, -0.05), V(0.84, -0.18, -0.05), 0.016); b.cyl(M.paint(RED), 0.026, 0.026, 0.1, V(0.9, -0.24, 0), undefined, 10); }); }
    b.pipe(rub, [P(1, 1.28, -0.04), P(1.3, 1.05, -0.25), P(1.6, 1.0, -0.31), P(1.9, 0.9, -0.4)], 0.014, 16); b.done(heatshield); }

  // Aft cover
  { const o = [[1.445, 0.045], [1.45, 0.1], [1.4, 0.2], [1.25, 0.42], [1.02, 0.72], [0.8, 0.93], [0.6, 1.035], [0.46, 1.075], [0.44, 1.08]], A = aftMat(); b.add(A, planUV(lathe(o, 96), 1.47)); b.add(M.gold(), lathe(o.map(([r, y]) => [r - 0.03, y - 0.015]).reverse(), 64)); b.cyl(steel, 1.452, 1.452, 0.022, V(0, 0.1, 0), undefined, 96, true); b.cyl(steel, 1.43, 1.43, 0.018, V(0, 0.044, 0), undefined, 96);
    b.cyl(M.paint(0xcfc4ac), 0.4, 0.42, 0.05, V(0, 1.09, 0), undefined, 48); b.torus(steel, 0.43, 0.012, V(0, 1.085, 0), [PI / 2, 0, 0], 48); bolts(b, steel, 0.37, 12, 0.012, 1.12, 0.014); b.cyl(M.paint(0x8b7a5e), 0.17, 0.17, 0.025, V(0, 1.125, 0), undefined, 32); b.torus(steel, 0.175, 0.008, V(0, 1.13, 0), [PI / 2, 0, 0], 32); for (const s of [-1, 1]) b.box(steel, 0.05, 0.03, 0.02, V(s * 0.24, 1.125, 0));
    const face = (a, r0, y0, fn) => b.at(P(a, r0, y0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, -0.915, "YXZ")), fn); // on the main cone, +Y out
    for (let i = 0; i < 3; i++) face(i * TAU / 3 + 0.4, 1.135, 0.57, () => { b.cyl(steel, 0.05, 0.06, 0.03, V(0, 0.012, 0), undefined, 20); b.cyl(M.black(), 0.03, 0.03, 0.01, V(0, 0.03, 0), undefined, 16); });
    face(1.5, 1.135, 0.57, () => { b.box(steel, 0.3, 0.012, 0.22, V(0, 0.006, 0)); b.box(M.paint(0xcfc4ac), 0.26, 0.012, 0.18, V(0, 0.014, 0)); for (const x of [-0.13, 0.13]) for (const z of [-0.09, 0, 0.09]) b.cyl(steel, 0.007, 0.007, 0.01, V(x, 0.022, z), undefined, 6); });
    face(3.6, 1.135, 0.57, () => { b.cyl(steel, 0.075, 0.085, 0.05, V(0, 0.02, 0), undefined, 24); for (let k = 0; k < 7; k++) b.cyl(M.gold(), 0.01, 0.01, 0.02, k ? P(k * PI / 3, 0.04, 0.05) : V(0, 0.05, 0), undefined, 8); b.cyl(M.black(), 0.06, 0.06, 0.006, V(0, 0.047, 0), undefined, 20); });
    face(5.2, 1.135, 0.57, () => { for (let k = -2; k < 3; k++) b.box(M.black(), 0.012, 0.012, 0.13, V(k * 0.03, 0.004, 0)); b.box(steel, 0.18, 0.008, 0.17, V(0, 0.001, 0)); });
    const cone = (a0, m) => (x, t) => { const d = 0.6 + t * 0.61, r = 1.135 - t * 0.61, a = a0 - x / 1.135; return { p: P(a, r + 0.003, 0.57 + t * 0.793 + 0.003), n: P(a, 0.793, 0.61) }; };
    st.put(b, st.text("GALILEO II", "#2a1d13", 84), 0.17, cone(3.05), 16, 3); st.put(b, st.text("JOVIAN ATMOSPHERIC PROBE", "#2a1d13", 40), 0.055, (x, t) => cone(3.05)(x, t - 0.15), 16, 2); st.put(b, st.text("PILOT MORTAR ABOVE\nSTAND CLEAR", "#8a1a12", 34), 0.1, cone(5.75), 10, 2); st.put(b, st.text("GALILEO II", "#2a1d13", 84), 0.17, cone(0.95), 16, 3);
    b.done(aftshell); }

  // Descent module. Every part here rides the crush morph and the char shader.
  const uChar = { value: 0 }, own = new Map(), C = (m, o) => { const k = m.uuid + (o ? JSON.stringify(o) : ""); if (!own.has(k)) own.set(k, charring(Object.assign(m.clone(), o), uChar)); return own.get(k); };
  { const ti = C(std({ color: 0xe2e3e4, ...tiTex(), metalness: 0.88, roughness: 0.95, bumpScale: 1.2 })), S = C(steel), T = C(M.metal(0x8d8a86)), G = C(M.gold()), K = C(M.black()), W = C(M.paint(0xd9d6cc)), O = C(M.paint(ORANGE)), X = C(rub), sap = C(std({ color: 0x0b1830, metalness: 0.75, roughness: 0.04 })), glow = C(M.lamp(0xffe6c0, 4));
    { const m = new THREE.Mesh(new THREE.SphereGeometry(R, 176, 120), ti); m.castShadow = m.receiveShadow = true; sphere.add(m); }
    const on = (lat, lon, fn, lift = 0) => { const n = sph(lat, lon), e = V(sin(lon), 0, -cos(lon)), m = new THREE.Matrix4().makeBasis(e, n, e.clone().cross(n)); b.at(n.multiplyScalar(R + lift), new THREE.Quaternion().setFromRotationMatrix(m), fn); };
    // Equatorial flange with its bolt circle
    b.lathe(T, [[0.79, -0.035], [0.852, -0.035], [0.858, -0.03], [0.858, -0.004], [0.85, -0.002], [0.85, 0.002], [0.858, 0.004], [0.858, 0.03], [0.852, 0.035], [0.79, 0.035]], V(), undefined, 128); for (let i = 0; i < 48; i++) { const p = P(i / 48 * TAU, 0.828, 0); b.cyl(S, 0.0105, 0.0105, 0.092, p, undefined, 6); b.cyl(S, 0.016, 0.016, 0.074, p, undefined, 12); }
    for (const la of [0.42, -0.42]) b.torus(T, R * cos(la) + 0.002, 0.007, V(0, R * sin(la), 0), [PI / 2, 0, 0], 96);
    // Spin vanes on a ring just above the flange
    for (let i = 0; i < 16; i++) on(0.17, i / 16 * TAU + 0.1, () => { b.box(T, 0.055, 0.012, 0.09, V(0, 0.004, 0)); b.at(V(0, 0.055, 0), [0, 0.42, 0], () => b.box(i % 4 ? W : O, 0.005, 0.105, 0.115)); for (const z of [-0.032, 0.032]) for (const x of [-0.019, 0.019]) b.cyl(S, 0.0045, 0.0045, 0.008, V(x, 0.013, z), undefined, 6); });
    // Sapphire windows: recessed lens, retaining ring, bolt circle
    const win = (lat, lon, r) => on(lat, lon, () => { b.lathe(T, [[r * 1.75, -0.012], [r * 1.72, 0.012], [r * 1.6, 0.02], [r * 1.45, 0.02], [r * 1.4, 0.034], [r * 1.05, 0.036], [r, 0.03], [r * 0.96, 0.008]], V(), undefined, 48); b.lathe(sap, [[r * 0.98, 0.012], [r * 0.7, 0.019], [r * 0.35, 0.023], [0, 0.024]], V(), undefined, 40); bolts(b, S, r * 1.22, 12, r * 0.075, 0.038, 0.01); b.torus(G, r * 0.985, r * 0.03, V(0, 0.018, 0), [PI / 2, 0, 0], 40); });
    win(-0.2, 1.2, 0.085); win(-0.2, 1.72, 0.085); win(0.62, 0.55, 0.06); win(-0.7, 3.9, 0.075); win(-0.22, 5.2, 0.065);
    on(-0.24, 1.46, () => { b.cyl(T, 0.045, 0.05, 0.05, V(0, 0.02, 0), undefined, 24); b.add(glow, new THREE.CircleGeometry(0.034, 24), V(0, 0.0465, 0), [-PI / 2, 0, 0]); b.torus(S, 0.037, 0.005, V(0, 0.046, 0), [PI / 2, 0, 0], 24); }); ud.lamps = [{ pos: sph(-0.24, 1.46).multiplyScalar(0.86), color: 0xffe6c0 }];
    // Vent ports
    for (let i = 0; i < 6; i++) on(-0.52, i * TAU / 6 + 0.25, () => { b.cyl(T, 0.034, 0.042, 0.022, V(0, 0.008, 0), undefined, 24); b.cyl(K, 0.021, 0.021, 0.004, V(0, 0.02, 0), undefined, 20); for (let k = 0; k < 3; k++) b.box(S, 0.04, 0.004, 0.004, V(0, 0.0235, (k - 1) * 0.011)); bolts(b, S, 0.031, 6, 0.0035, 0.021, 0.006); });
    // Mass spectrometer inlets and helium detector at the stagnation point
    b.lathe(T, [[0.02, -0.955], [0.05, -0.955], [0.055, -0.94], [0.055, -0.88], [0.1, -0.86], [0.17, -0.8], [0.19, -0.77]].reverse().map((p) => p), V(), undefined, 40); b.cyl(K, 0.026, 0.026, 0.004, V(0, -0.956, 0), undefined, 20); for (let i = 0; i < 8; i++) b.cyl(S, 0.008, 0.008, 0.02, P(i / 8 * TAU, 0.145, -0.825), undefined, 6);
    for (const [lo, l] of [[0.6, 0.11], [2.7, 0.085], [4.8, 0.1]]) on(-1.2, lo, () => { b.cyl(T, 0.034, 0.042, 0.03, V(0, 0.01, 0), undefined, 20); b.cyl(S, 0.012, 0.016, l, V(0, l / 2, 0), undefined, 14); b.cyl(G, 0.018, 0.018, 0.014, V(0, l * 0.6, 0), undefined, 14); b.cyl(K, 0.008, 0.008, 0.002, V(0, l + 0.001, 0), undefined, 10); });
    // Temperature sensor stalk and nephelometer arm with its mirrors
    on(-0.4, 0.62, () => { b.box(T, 0.09, 0.025, 0.07, V(0, 0.008, 0)); b.bar(S, V(0, 0, 0), V(0, 0.17, 0.02), 0.011, 12); b.torus(S, 0.035, 0.005, V(0, 0.205, 0.024), [0.12, 0, 0], 24); b.bar(G, V(-0.034, 0.205, 0.024), V(0.034, 0.205, 0.024), 0.0025, 6); b.bar(G, V(0, 0.171, 0.02), V(0, 0.239, 0.028), 0.0025, 6); });
    on(-0.3, 2.45, () => { b.box(T, 0.12, 0.05, 0.09, V(0, 0.018, 0)); b.bar(S, V(0, 0.03, 0), V(-0.03, 0.2, 0), 0.013, 12); b.bar(S, V(-0.03, 0.2, 0), V(-0.24, 0.24, 0), 0.01, 10); for (let k = 0; k < 4; k++) { const p = V(-0.06 - k * 0.055, 0.207 + k * 0.0105, 0); b.box(T, 0.03, 0.036, 0.012, p.clone().setZ(0.014)); b.cyl(sap, 0.011, 0.011, 0.004, p.clone().setZ(0.022), [PI / 2, 0, 0], 14); } b.cyl(sap, 0.02, 0.02, 0.01, V(-0.04, 0.045, 0.02), undefined, 16); });
    // Avionics saddles, harness and connectors on the upper hemisphere
    on(0.7, 2.3, () => { b.box(W, 0.26, 0.06, 0.18, V(0, 0.018, 0)); b.box(T, 0.29, 0.012, 0.21, V(0, 0, 0)); for (const x of [-0.08, 0, 0.08]) { b.cyl(S, 0.017, 0.017, 0.03, V(x, 0.02, 0.098), [PI / 2, 0, 0], 14); b.pipe(X, [V(x, 0.02, 0.11), V(x, 0.03, 0.15), V(x * 0.6, 0.012, 0.21), V(x * 0.3, -0.03, 0.3)], 0.007, 12); } for (const x of [-0.115, 0.115]) for (const z of [-0.075, 0.075]) b.cyl(S, 0.007, 0.007, 0.01, V(x, 0.052, z), undefined, 6); });
    on(0.66, 5.4, () => { b.box(G, 0.22, 0.07, 0.17, V(0, 0.02, 0)); b.box(T, 0.25, 0.01, 0.2, V(0, 0, 0)); b.cyl(S, 0.02, 0.02, 0.03, V(0.06, 0.06, 0), undefined, 14); b.cyl(S, 0.02, 0.02, 0.03, V(-0.04, 0.06, 0.03), undefined, 14); });
    on(0.66, 3.75, () => { b.sphere(G, 0.075, V(0, 0.065, 0), undefined, 28); b.torus(T, 0.077, 0.006, V(0, 0.065, 0), [PI / 2, 0, 0], 32); b.cyl(T, 0.06, 0.07, 0.03, V(0, 0.005, 0), undefined, 24); b.pipe(S, [V(0, 0.14, 0), V(0.03, 0.17, 0.02), V(0.1, 0.12, 0.04), V(0.14, 0.02, 0.05), V(0.17, -0.04, 0.07)], 0.006, 20); });
    { const line = (lat, a0, a1, r, m, l) => { const pts = []; for (let i = 0; i <= 14; i++) pts.push(sph(lat + 0.008 * sin(i * 2.1), lerp(a0, a1, i / 14)).multiplyScalar(R + l)); b.pipe(m, pts, r, 50); for (const a of [a0, a1]) on(lat, a, () => { b.box(T, 0.05, 0.035, 0.05, V(0, 0.012, 0)); b.cyl(S, 0.013, 0.013, 0.07, V(0, 0.012, 0), [0, 0, PI / 2], 12); }); for (let i = 1; i < 14; i += 2) on(lat, lerp(a0, a1, i / 14), () => b.box(S, 0.012, 0.022, 0.03, V(0, 0.006, 0))); }; line(0.33, 0.2, 2.6, 0.008, X, 0.009); line(0.365, 0.2, 5.1, 0.006, O, 0.007); line(-0.62, 3.0, 5.9, 0.007, S, 0.008); }
    // Handling lugs that also bolt into the heat shield
    for (let i = 0; i < 3; i++) on(-0.215, i * TAU / 3 + 0.4, () => { b.box(T, 0.13, 0.03, 0.1, V(0, 0.01, 0)); b.box(T, 0.03, 0.05, 0.07, V(-0.035, 0.03, 0)); b.box(T, 0.03, 0.05, 0.07, V(0.035, 0.03, 0)); b.cyl(S, 0.012, 0.012, 0.12, V(0, 0.034, 0), [0, 0, PI / 2], 12); });
    // Antenna deck: relay patch, turnstile elements, parachute bridle fittings
    b.cyl(T, 0.3, 0.34, 0.07, V(0, 0.765, 0), undefined, 48); b.cyl(W, 0.29, 0.29, 0.02, V(0, 0.808, 0), undefined, 48); bolts(b, S, 0.275, 18, 0.007, 0.822, 0.01); b.cyl(T, 0.05, 0.06, 0.07, V(0, 0.85, 0), undefined, 24); b.cyl(W, 0.034, 0.034, 0.12, V(0, 0.94, 0), undefined, 20); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.3; b.bar(S, V(0, 0.985, 0), P(a, 0.17, 0.915), 0.0065, 8); b.cyl(O, 0.01, 0.01, 0.018, P(a, 0.17, 0.915), undefined, 10); } b.cyl(T, 0.02, 0.036, 0.02, V(0, 1.008, 0), undefined, 20);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.9; b.at(V(), [0, -a, 0], () => { b.box(T, 0.06, 0.09, 0.018, V(0.33, 0.8, 0.02)); b.box(T, 0.06, 0.09, 0.018, V(0.33, 0.8, -0.02)); b.cyl(S, 0.012, 0.012, 0.07, V(0.335, 0.825, 0), [PI / 2, 0, 0], 12); b.box(T, 0.12, 0.02, 0.09, V(0.34, 0.755, 0), [0, 0, -0.42]); }); }
    // Stencils
    const ink = "#23262b", M2 = charring(st.mat.clone(), uChar), base = st.mat; st.mat = M2;
    st.onSphere(b, st.text("GALILEO II", ink, 84), 0.115, R + 0.0015, 0.545, 1.35); st.onSphere(b, st.text("DESCENT MODULE  S/N 002", ink, 40), 0.03, R + 0.0015, 0.452, 1.35); st.onSphere(b, st.text("GALILEO II", ink, 84), 0.115, R + 0.0015, -0.27, 3.35);
    st.onSphere(b, st.text("VENT - KEEP CLEAR", "#9c1c14", 40), 0.024, R + 0.0015, -0.64, 1.3); st.onSphere(b, st.text("VENT - KEEP CLEAR", "#9c1c14", 40), 0.024, R + 0.0015, -0.64, 4.44); st.onSphere(b, st.text("SAPPHIRE\nDO NOT TOUCH", "#9c1c14", 34), 0.045, R + 0.0015, -0.05, 1.46); st.onSphere(b, st.text("PROOF 24 MPa\nTi-6Al-4V  WT 41 mm", ink, 34), 0.055, R + 0.0015, -0.12, 0.05); st.onSphere(b, st.text("LIFT HERE", ink, 40), 0.026, R + 0.0015, -0.11, 0.4 + TAU / 3); st.onSphere(b, st.target(), 0.07, R + 0.0015, 0.55, 0.05); st.onSphere(b, st.target(), 0.07, R + 0.0015, -0.27, 5.75); st.onSphere(b, st.text("NO STEP", "#9c1c14", 48), 0.035, R + 0.0015, 0.6, 3.05); st.onSphere(b, st.hazard(), 0.03, R + 0.0015, 0.86, 2.3);
    st.mat = base; b.done(sphere); for (const m of sphere.children) { addCrush(m.geometry); m.updateMorphTargets(); m.geometry.computeBoundingSphere(); }
  }

  // Conical ribbon parachute: 48 gores, 18 ribbons, swivel, bridle.
  { const N = 48, RB = 19, wh = cloth(0xe9e4d6), or = cloth(ORANGE), cord = once("cord", () => std({ color: 0xd8d2c0, roughness: 0.9 })), web = cloth(0xc9c2ae), prof = (s) => { const f = lerp(0.075, 1.72, s); return [6.95 * sin(f) * (1 - 0.05 * sin(s * PI)), 22.9 + 4.1 * cos(f)]; };
    const pos = { w: [], o: [] }, up = V(0, 1.25, 0).y; const pt = (s, g, u) => { const [r, y] = prof(s), a = (g + u) / N * TAU, k = 4 * u * (1 - u) * 0.16 * (0.3 + s); const f = lerp(0.075, 1.72, s); return [cos(a) * (r + k * sin(f)), y + k * cos(f), sin(a) * (r + k * sin(f))]; };
    for (let j = 0; j < RB; j++) { const s0 = lerp(0.015, 1, j / RB), s1 = s0 + 0.985 / RB * (j === RB - 1 ? 0.98 : 0.74); for (let g = 0; g < N; g++) { const isO = (j === RB - 3) || (g % 8 < 4 && j > 2 && j < RB - 4), l = isO ? pos.o : pos.w; for (let q = 0; q < 4; q++) { const A = pt(s0, g, q / 4), B = pt(s0, g, (q + 1) / 4), C2 = pt(s1, g, q / 4), D = pt(s1, g, (q + 1) / 4); l.push(...A, ...B, ...C2, ...B, ...D, ...C2); } } }
    // Smooth-ish normals from the profile, so ribbons shade as one canopy
    for (const [l, m] of [[pos.w, wh], [pos.o, or]]) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(l, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(l.length / 3 * 2), 2)); g.computeVertexNormals(); b.add(m, g); }
    const strap = []; for (let g = 0; g < N; g++) for (let i = 0; i < 20; i++) { const w = 0.03, q = (s, e) => { const [r, y] = prof(s), a = g / N * TAU, x = r + 0.012, t = e * w; return [cos(a) * x - sin(a) * t, y + 0.01, sin(a) * x + cos(a) * t]; }, A = q(i / 20, -1), B = q(i / 20, 1), C2 = q((i + 1) / 20, -1), D = q((i + 1) / 20, 1); strap.push(...A, ...B, ...C2, ...B, ...D, ...C2); }
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(strap, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(strap.length / 3 * 2), 2)); g.computeVertexNormals(); b.add(web, g); }
    const [sr, sy] = prof(1), [vr, vy] = prof(0.015); b.torus(cord, vr, 0.03, V(0, vy, 0), [PI / 2, 0, 0], 48); b.torus(cord, sr, 0.03, V(0, sy, 0), [PI / 2, 0, 0], 96); for (let k = 0; k < 6; k++) b.bar(cord, P(k * PI / 6, vr, vy), P(k * PI / 6 + PI, vr, vy), 0.012, 4);
    for (let g = 0; g < N; g++) b.bar(cord, P(g / N * TAU, 0.05, 5.55), P(g / N * TAU, sr, sy), 0.011, 4);
    b.cyl(cord, 0.06, 0.045, 0.5, V(0, 5.4, 0), undefined, 16); for (const y of [5.22, 5.38, 5.56]) b.torus(rub, 0.056, 0.012, V(0, y, 0), [PI / 2, 0, 0], 20); for (let k = 0; k < 4; k++) b.bar(cord, P(k * PI / 2, 0.018, 2.15), P(k * PI / 2, 0.03, 5.2), 0.014, 6);
    // Swivel
    b.cyl(steel, 0.05, 0.05, 0.12, V(0, 2.0, 0), undefined, 24); b.cyl(alu, 0.064, 0.064, 0.03, V(0, 2.0, 0), undefined, 24); b.torus(steel, 0.045, 0.014, V(0, 2.11, 0), undefined, 24); b.cyl(steel, 0.075, 0.03, 0.05, V(0, 1.915, 0), undefined, 24);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3 + 0.9; b.bar(cord, P(a, 0.335, 0.835), P(a, 0.055, 1.91), 0.012, 8); b.torus(steel, 0.022, 0.007, P(a, 0.335, 0.835), [0, -a + PI / 2, 0], 14); b.bar(M.paint(RED), P(a, 0.3, 0.96), P(a, 0.27, 1.08), 0.02, 12); }
    b.done(chute); }

  ud.setStage = (n) => { ud.stage = n; heatshield.visible = n < 2; aftshell.visible = n < 1; chute.visible = n === 1 || n === 2; };
  ud.setChar = (k) => { uChar.value = clamp(k); };
  ud.setCrush = (k) => { k = clamp(k); for (const m of sphere.children) { m.morphTargetInfluences[0] = smooth(0, 0.45, k); m.morphTargetInfluences[1] = smooth(0.4, 1, k); } };
  ud.setStage(0); ud.setCrush(0); ud.height = 2.4; ud.radius = 1.5; ud.com = V();
  return group;
}

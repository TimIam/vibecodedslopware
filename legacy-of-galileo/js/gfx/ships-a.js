// The two lander tenders: starling() (light tender) and drover() (livestock and crew carrier). See docs/ART.md for the contract.
import { THREE, Builder, M, V, rng, canvasTex } from "./kit.js";

const PI = Math.PI, D = PI / 180, UP = V(0, 1, 0);
const OCHRE = 0xb9781f, TEAL = 0x0e565c;
const P = (r, deg, y) => V(Math.cos(deg * D) * r, y, Math.sin(deg * D) * r); // polar; 0 = +X, 90 = +Z (front)
const each = (n, f) => { for (let i = 0; i < n; i++) f(i); };
const lerp = (a, b, k) => a + (b - a) * k;
// Local frame at a polar spot: +Z outward, +X tangential, +Y up.
const out = (b, r, deg, y, fn) => b.at(P(r, deg, y), [0, PI / 2 - deg * D, 0], fn);

// Leaner struts and rings than the kit's: these ships carry thousands, and nobody sees the end caps buried in a joint.
class Kit extends Builder {
  bar(mat, a, b, r = 0.05, seg = 6) { const d = b.clone().sub(a), l = d.length(); return this.add(mat, new THREE.CylinderGeometry(r, r, l, r < 0.02 ? 4 : seg, 1, r < 0.045), a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); }
  torus(mat, R, r, pos, rot, seg = 48) { return this.add(mat, new THREE.TorusGeometry(R, r, r < 0.03 ? 5 : 8, seg), pos, rot); }
  pipe(mat, pts, r = 0.06, seg = 24) { return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.1), seg, r, r < 0.04 ? 5 : 8), V()); }
}

// ---- private materials ----
const mats = {}, once = (k, f) => (mats[k] ??= f()), std = (o) => new THREE.MeshStandardMaterial(o);
const bellMat = () => once("bell", () => { // brazed coolant tubes, heat-tinted towards the throat
  const map = canvasTex(512, (g, n) => { const q = g.createLinearGradient(0, 0, 0, n); [[0, "#6f6257"], [0.18, "#5d5a63"], [0.35, "#6a6466"], [0.6, "#857a6c"], [0.85, "#8d8479"], [1, "#5b554f"]].forEach(([k, c]) => q.addColorStop(k, c)); g.fillStyle = q; g.fillRect(0, 0, n, n); for (let x = 0; x < n; x += 8) { g.fillStyle = "rgba(10,8,8,.42)"; g.fillRect(x, 0, 2.5, n); } const r = rng(3); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(20,16,14,${r() * 0.16})`; g.fillRect(r() * n, 0, 4 + r() * 18, n * (0.3 + r() * 0.7)); } });
  map.repeat.set(2, 1); const bump = canvasTex(256, (g, n) => { for (let x = 0; x < n; x += 8) { g.fillStyle = "#444"; g.fillRect(x, 0, 8, n); g.fillStyle = "#ccc"; g.fillRect(x + 2, 0, 5, n); } }, { srgb: false }); bump.repeat.set(4, 1);
  return std({ map, bumpMap: bump, bumpScale: 1.5, metalness: 0.85, roughness: 0.45, side: THREE.DoubleSide });
});
const winMat = () => once("win", () => { // a glimpse of a working cabin behind dark glass
  const t = canvasTex(512, (g, n) => { const q = g.createLinearGradient(0, 0, 0, n); q.addColorStop(0, "#c99a62"); q.addColorStop(0.16, "#8a6440"); q.addColorStop(0.5, "#33261b"); q.addColorStop(1, "#0b0a09"); g.fillStyle = q; g.fillRect(0, 0, n, n); g.fillStyle = "#fff0d2"; g.fillRect(60, 30, 120, 9); g.fillRect(330, 30, 120, 9); g.fillStyle = "rgba(12,9,7,.8)"; for (const [x, y, w, h] of [[0, 78, n, 7], [190, 60, 130, 120], [205, 190, 60, 14], [20, 150, 90, 160], [400, 130, 112, 200], [120, 320, 300, 192]]) g.fillRect(x, y, w, h); g.fillStyle = "#0b0a0a"; g.fillRect(0, 430, n, 82); const r = rng(8), c = ["#7fe0ff", "#ffb24a", "#8dffb0", "#ff6a4a"]; for (let i = 0; i < 70; i++) { g.fillStyle = c[(r() * 4) | 0]; g.fillRect(r() * n, (i % 3 ? 436 : 70 + r() * 100) + r() * 66, 4 + r() * 9, 4); } });
  return std({ color: 0x05070a, metalness: 0.6, roughness: 0.07, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.75 });
});
const portMat = () => once("port", () => { // brine behind 80 mm of glass, with something large moving in it: four views in one sheet
  const t = canvasTex(1024, (g, n) => { const h = n / 2, r = rng(21); each(4, (k) => { const x = (k % 2) * h, y = (k >> 1) * h; g.save(); g.beginPath(); g.rect(x, y, h, h); g.clip(); g.translate(x, y);
    const q = g.createRadialGradient(h * 0.5, h * 0.3, 10, h * 0.5, h * 0.5, h * 0.55); q.addColorStop(0, "#6fd6c4"); q.addColorStop(0.45, "#1f8a86"); q.addColorStop(1, "#04292f"); g.fillStyle = q; g.fillRect(0, 0, h, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(200,255,240,${r() * 0.35})`; g.beginPath(); g.arc(r() * h, r() * h, 1 + r() * 3, 0, 7); g.fill(); }
    if (k !== 2) { g.translate(h * (0.45 + k * 0.05), h * (0.52 + 0.06 * (k % 2))); g.rotate([-0.25, 0.35, 0, 0.1][k]); g.fillStyle = "rgba(2,26,32,.86)"; g.beginPath(); g.moveTo(-210, 10); g.bezierCurveTo(-140, -90, 40, -95, 130, -18); g.lineTo(250, -50); g.lineTo(225, 14); g.lineTo(255, 66); g.lineTo(130, 30); g.bezierCurveTo(40, 80, -130, 80, -210, 10); g.fill(); g.beginPath(); g.moveTo(-40, 30); g.lineTo(30, 135); g.lineTo(60, 30); g.fill(); g.fillStyle = "rgba(150,255,225,.75)"; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-120 + i * 28, -4 + Math.sin(i) * 5, 4, 0, 7); g.fill(); } }
    g.restore(); }); });
  return std({ color: 0x02090b, metalness: 0.3, roughness: 0.08, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.85 });
});
const radMat = () => once("rad", () => { // heat-pipe facesheet
  const t = canvasTex(512, (g, n) => { const r = rng(4); g.fillStyle = "#dfe1e2"; g.fillRect(0, 0, n, n); for (let y = 0; y < n; y += 64) for (let x = 0; x < n; x += 128) { const v = 214 + r() * 22; g.fillStyle = `rgb(${v},${v},${v - 3})`; g.fillRect(x + 1, y + 1, 126, 62); } g.fillStyle = "rgba(60,64,70,.35)"; for (let y = 0; y < n; y += 16) g.fillRect(0, y, n, 1.5); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(120,96,66,${r() * 0.13})`; g.fillRect(r() * n, r() * n, 6 + r() * 60, 30 + r() * 120); } });
  return std({ map: t, metalness: 0.15, roughness: 0.55, side: THREE.DoubleSide });
});
const deckMat = () => once("deck", () => { const t = canvasTex(256, (g, n) => { g.fillStyle = "#5c6066"; g.fillRect(0, 0, n, n); g.fillStyle = "#24272b"; for (let y = 4; y < n; y += 16) for (let x = 4; x < n; x += 32) g.fillRect(x, y, 25, 9); }); t.repeat.set(5, 5); return std({ map: t, metalness: 0.6, roughness: 0.6 }); });
const red = () => M.lamp(0xff2a1c, 5), green = () => M.lamp(0x2cff6a, 4), white = () => M.lamp(0xf4f7ff, 6);

// ---- lettering: one sheet, one draw call ----
class Stencils {
  constructor() { this.c = document.createElement("canvas"); this.c.width = this.c.height = 1024; this.g = this.c.getContext("2d"); this.x = this.y = this.row = 0; this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8; this.mat = std({ map: this.t, transparent: true, roughness: 0.75, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }); }
  cell(text, w, h, o) {
    let pw = Math.min(1000, Math.max(120, w * (o.res || 190))), ph = pw * h / w; if (this.x + pw > 1022) { this.x = 0; this.y += this.row + 4; this.row = 0; }
    const g = this.g, x = this.x + 1, y = this.y + 1; this.x += pw + 4; this.row = Math.max(this.row, ph); if (y + ph > 1024) console.warn("stencil sheet full:", text);
    g.save(); g.beginPath(); g.rect(x, y, pw, ph); g.clip(); g.translate(x, y); if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, pw, ph); }
    if (text === "//") { g.fillStyle = "#17181a"; for (let i = -ph; i < pw + ph; i += ph * 1.6) { g.beginPath(); g.moveTo(i, ph); g.lineTo(i + ph, 0); g.lineTo(i + ph * 1.8, 0); g.lineTo(i + ph * 0.8, ph); g.fill(); } }
    else { const lines = text.split("|"), lh = ph / lines.length; g.fillStyle = o.color || "#23262b"; g.textBaseline = "middle"; g.textAlign = "center"; g.font = "700 100px 'B612', 'Arial Narrow', Arial, sans-serif"; const k = Math.min(...lines.map((l) => pw * 0.94 / g.measureText(l).width), lh * 0.82 / 78); lines.forEach((l, i) => { g.save(); g.translate(pw / 2, lh * (i + 0.53)); g.scale(k, k); g.fillText(l, 0, 0); g.restore(); }); if (o.box) { g.strokeStyle = g.fillStyle; g.lineWidth = 3; g.strokeRect(2, 2, pw - 4, ph - 4); } }
    g.restore(); this.t.needsUpdate = true; return [x / 1024, 1 - (y + ph) / 1024, pw / 1024, ph / 1024];
  }
  map(geo, c) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, c[0] + u.getX(i) * c[2], c[1] + u.getY(i) * c[3]); return geo; }
  flat(b, text, w, h, pos, rot, o = {}) { b.add(this.mat, this.map(new THREE.PlaneGeometry(w, h), this.cell(text, w, h, o)), pos, rot); }
  // Around a cylinder of radius r, centred on polar angle deg.
  wrap(b, text, w, h, r, deg, y, o = {}) { const a = w / r; b.add(this.mat, this.map(new THREE.CylinderGeometry(r, r, h, 16, 1, true, PI / 2 - deg * D - a / 2, a), this.cell(text, w, h, o)), V(0, y, 0)); }
}

// ---- small hardware ----
// Chamfered box: edges catch the sun.
function rbox(b, mat, w, h, d, pos, rot, c = 0.03) { const s = new THREE.Shape(), x = w / 2 - c, y = h / 2 - c; s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); const g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * c, bevelSize: c, bevelThickness: c, bevelSegments: 1 }); g.translate(0, 0, c - d / 2); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 4); b.add(mat, g, pos, rot); }
function beam(b, mat, p, q, w = 0.12, h = 0.16) { const d = q.clone().sub(p), l = d.length(), z = d.normalize(), x = V().crossVectors(UP, z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = V().crossVectors(z, x); b.box(mat, w, h, l, p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))); }
function rail(b, p, q, n, mat = M.metal(0xd8d2c0)) { const o = n.clone().multiplyScalar(0.09), a = p.clone().add(o), c = q.clone().add(o); b.bar(mat, a, c, 0.018, 6); const k = Math.max(1, Math.round(p.distanceTo(q) / 0.9)); for (let i = 0; i <= k; i++) { const t = lerp(0.06, 0.94, i / k); b.bar(mat, p.clone().lerp(q, t), a.clone().lerp(c, t), 0.014, 5); } }
function ladder(b, p, q, side, mat = M.truss()) { const s = side.clone().multiplyScalar(0.2), n = Math.round(p.distanceTo(q) / 0.3); b.bar(mat, p.clone().add(s), q.clone().add(s), 0.024); b.bar(mat, p.clone().sub(s), q.clone().sub(s), 0.024); for (let i = 1; i < n; i++) { const c = p.clone().lerp(q, i / n); b.bar(mat, c.clone().add(s), c.clone().sub(s), 0.015, 5); } }
// An avionics or pump box on a wall: local +Z out.
function unit(b, w, h, d, mat, r = Math.random) { rbox(b, mat, w, h, d, V(0, 0, d / 2)); rbox(b, M.dark(), w * 0.72, h * 0.62, 0.03, V(0, h * 0.05, d + 0.008), [0, 0, 0], 0.008); for (const x of [-1, 1]) for (const y of [-1, 1]) b.cyl(M.metal(), 0.013, 0.013, 0.02, V(x * (w / 2 - 0.055), y * (h / 2 - 0.055), d + 0.004), [PI / 2, 0, 0], 6); each(2 + (r() * 2 | 0), (i) => b.cyl(M.metal(), 0.032, 0.038, 0.1, V(-w * 0.3 + i * 0.13, -h / 2 - 0.04, d * 0.5), [0, 0, 0], 10)); }
function bottle(b, r, pos, mat = M.metal(0x9c968c)) { b.sphere(mat, r, pos, [1, 1, 1], 20); b.torus(M.truss(), r * 1.01, 0.014, pos, [PI / 2, 0, 0], 24); b.torus(M.truss(), r * 1.01, 0.014, pos, [0, 0, 0], 24); b.cyl(M.metal(), 0.03, 0.045, 0.12, pos.clone().add(V(0, r + 0.04, 0)), [0, 0, 0], 8); }
// Floodlight, facing local +Z.
function flood(b, pos, rot, s = 1) { b.at(pos, rot, () => { b.cyl(M.dark(), 0.11, 0.07, 0.13, V(0, 0, -0.07), [PI / 2, 0, 0], 16); b.cyl(M.metal(), 0.12, 0.12, 0.03, V(), [PI / 2, 0, 0], 16); b.cyl(M.lamp(0xfff2da, 5), 0.09, 0.09, 0.02, V(0, 0, 0.01), [PI / 2, 0, 0], 16); b.box(M.metal(), 0.27, 0.025, 0.04, V(0, -0.13, -0.05)); for (const x of [-1, 1]) b.box(M.metal(), 0.015, 0.15, 0.04, V(x * 0.128, -0.06, -0.05)); }, s); }
function beacon(b, mat, pos) { b.cyl(M.dark(), 0.05, 0.07, 0.06, pos.clone().add(V(0, 0.03, 0)), [0, 0, 0], 12); b.sphere(mat, 0.05, pos.clone().add(V(0, 0.08, 0)), [1, 1.2, 1], 10); }
// Pressure hatch, local +Z out.
function hatch(b, r, S, label, squash = 1, glass = winMat()) { b.at(V(), [0, 0, 0], () => { b.add(M.metal(), new THREE.TorusGeometry(r, 0.05, 8, 40), V(0, 0, 0.05), [0, 0, 0], [1, squash, 1]); b.add(M.hull(0xe0e1df), new THREE.CylinderGeometry(r * 0.94, r * 0.97, 0.09, 40), V(0, 0, 0.05), [PI / 2, 0, 0], [1, 1, squash]); b.add(M.truss(), new THREE.TorusGeometry(r * 0.62, 0.018, 6, 32), V(0, 0, 0.1), [0, 0, 0], [1, squash, 1]); each(8, (i) => { const a = i * PI / 4 + PI / 8; rbox(b, M.dark(), 0.1, 0.07, 0.07, V(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02 * squash, 0.09), [0, 0, a], 0.01); }); b.cyl(M.metal(), 0.035, 0.035, 0.14, V(0, -r * 0.1, 0.14), [PI / 2, 0, 0], 10); b.torus(M.metal(), 0.13, 0.014, V(0, -r * 0.1, 0.2), [0, 0, 0], 20); b.bar(M.metal(), V(-0.13, -r * 0.1, 0.2), V(0.13, -r * 0.1, 0.2), 0.012, 5); b.cyl(glass, r * 0.2, r * 0.2, 0.02, V(0, r * 0.42 * squash, 0.105), [PI / 2, 0, 0], 20); b.torus(M.metal(), r * 0.21, 0.02, V(0, r * 0.42 * squash, 0.105), [0, 0, 0], 20); if (label) S.flat(b, label, r * 0.7, r * 0.17, V(0, -r * 0.62 * squash, 0.099), [0, 0, 0]); }); }
// Androgynous docking port on a tunnel; y is the base, returns the face height.
function dockPort(b, y, h, r = 0.68) {
  b.cyl(M.hull(0xe0e1df), r * 0.92, r, h * 0.62, V(0, y + h * 0.31, 0), [0, 0, 0], 40); b.cyl(M.dark(), r * 1.05, r * 0.95, h * 0.16, V(0, y + h * 0.7, 0), [0, 0, 0], 40); b.cyl(M.metal(), r * 1.05, r * 1.05, h * 0.1, V(0, y + h * 0.83, 0), [0, 0, 0], 40);
  b.torus(M.metal(0xbfc2c6), r * 0.9, 0.045, V(0, y + h - 0.045, 0), [PI / 2, 0, 0], 48); b.cyl(M.dark(), r * 0.72, r * 0.72, 0.02, V(0, y + h * 0.89, 0), [0, 0, 0], 32); b.torus(M.truss(), r * 0.5, 0.02, V(0, y + h * 0.9, 0), [PI / 2, 0, 0], 28); b.bar(M.truss(), V(-r * 0.5, y + h * 0.9, 0), V(r * 0.5, y + h * 0.9, 0), 0.02);
  each(3, (i) => out(b, r * 0.8, 30 + i * 120, y + h * 0.95, () => b.add(M.metal(0xbfc2c6), new THREE.CylinderGeometry(0.1, 0.2, 0.2, 4, 1), V(0, 0.02, 0), [0.35, PI / 4, 0], [1, 1, 0.2])));
  each(12, (i) => out(b, r * 1.06, i * 30, y + h * 0.78, () => rbox(b, M.truss(), 0.09, h * 0.2, 0.05, V(), [0, 0, 0], 0.01))); each(4, (i) => { const a = 45 + i * 90; b.pipe(M.metal(), [P(r * 1.04, a, y), P(r * 1.09, a, y + h * 0.3), P(r * 1.02, a, y + h * 0.66)], 0.022, 8); });
  return y + h;
}
// RCS quad on a boom from `root`. Nozzles: up, down and the two horizontal directions away from the ship.
function quad(b, root, pos, rcs, accent, s = 1) {
  const sx = Math.sign(pos.x), sz = Math.sign(pos.z), dirs = [V(0, 1, 0), V(0, -1, 0), V(sx, 0, 0), V(0, 0, sz)];
  const side = V(-sz, 0, sx).normalize().multiplyScalar(0.22), lift = V(0, 0.3, 0); for (const o of [side, side.clone().negate()]) b.bar(M.truss(), root.clone().add(o), pos, 0.035); b.bar(M.truss(), root.clone().sub(lift), pos, 0.03); b.pipe(M.metal(), [root.clone().add(V(0, 0.1, 0)), root.clone().lerp(pos, 0.5).add(V(0, 0.09, 0)), pos], 0.018, 8);
  b.at(pos, [0, 0, 0], () => { rbox(b, M.hull(0xe0e1df), 0.36 * s, 0.36 * s, 0.36 * s, V(), [0, 0, 0], 0.07 * s); b.box(M.paint(accent), 0.365 * s, 0.05 * s, 0.365 * s, V());
    for (const d of dirs) b.at(V(), new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), d), () => { b.cyl(M.metal(), 0.06 * s, 0.06 * s, 0.1 * s, V(0, -0.22 * s, 0), [0, 0, 0], 12); b.add(bellMat(), new THREE.LatheGeometry([[0.1, -0.46], [0.088, -0.4], [0.062, -0.33], [0.028, -0.27]].map(([r, y]) => new THREE.Vector2(r * s, y * s)), 18)); b.torus(M.metal(0x8b8680), 0.1 * s, 0.007 * s, V(0, -0.46 * s, 0), [PI / 2, 0, 0], 18); }); });
  for (const d of dirs) rcs.push({ pos: pos.clone().addScaledVector(d, 0.46 * s), dir: d });
}

// ---- nuclear thermal engine: bell exit at local y 0, exit radius 1, thrust frame at 3.9 ----
function ntr(b, pos, s) {
  b.at(pos, [0, 0, 0], () => {
    const prof = []; for (let i = 0; i <= 26; i++) { const t = i / 26, q = 1 - t; prof.push([q * q * 1 + 2 * q * t * 0.8 + t * t * 0.2, 2 * q * t * 1.1 + t * t * 2]); }
    const rAt = (y) => { for (let i = 1; i < prof.length; i++) if (prof[i][1] >= y) return lerp(prof[i - 1][0], prof[i][0], (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1])); return 0.2; };
    b.add(bellMat(), new THREE.LatheGeometry([...prof, [0.2, 2.05], [0.27, 2.16], [0.42, 2.32]].map(([r, y]) => new THREE.Vector2(r, y)), 72));
    b.torus(M.metal(0x8b8680), 1.0, 0.022, V(0, 0.02, 0), [PI / 2, 0, 0], 72);
    for (const y of [0.32, 0.62, 0.9, 1.15, 1.37, 1.56]) b.torus(M.metal(0x8b8680), rAt(y) + 0.008, 0.013, V(0, y, 0), [PI / 2, 0, 0], 56);
    // coolant manifold a third of the way up and its two downcomers
    b.torus(M.metal(), rAt(0.76) + 0.045, 0.05, V(0, 0.76, 0), [PI / 2, 0, 0], 64);
    for (const a of [20, 200]) b.pipe(M.metal(), [P(rAt(0.76) + 0.05, a, 0.76), P(0.86, a, 1.25), P(0.76, a, 1.9), P(0.74, a, 2.7), P(0.7, a, 3.5), P(0.42, a, 3.82)], 0.045, 36);
    b.cyl(M.black(), 0.4, 0.4, 0.03, V(0, 2.33, 0), [0, 0, 0], 32);
    // reactor pressure vessel, flanged, with control-drum actuators on the forward head
    b.lathe(M.silver(), [[0.43, 2.3], [0.56, 2.4], [0.6, 2.52], [0.6, 3.38], [0.55, 3.52], [0.4, 3.62], [0.001, 3.66]], V(), [0, 0, 0], 48);
    for (const [y, r] of [[2.34, 0.5], [2.54, 0.635], [3.36, 0.635]]) { b.cyl(M.metal(0x8d9197), r, r, 0.055, V(0, y, 0), [0, 0, 0], 48); each(20, (i) => b.cyl(M.metal(), 0.016, 0.016, 0.085, P(r - 0.025, i * 18, y), [0, 0, 0], 6)); }
    for (const y of [2.76, 2.95, 3.14]) b.torus(M.metal(0x8d9197), 0.603, 0.014, V(0, y, 0), [PI / 2, 0, 0], 48);
    each(12, (i) => { const p = P(0.45, i * 30 + 15, 3.66); b.cyl(M.dark(), 0.05, 0.05, 0.2, p, [0, 0, 0], 12); b.cyl(M.metal(), 0.03, 0.03, 0.07, p.clone().add(V(0, 0.13, 0)), [0, 0, 0], 8); });
    each(6, (i) => out(b, 0.6, i * 60 + 50, 2.95, () => { b.box(M.dark(), 0.1, 0.62, 0.05, V(0, 0, 0.03)); b.bar(M.metal(), V(0, 0.3, 0.05), V(0, 0.72, -0.08), 0.013, 6); }));
    // turbopump and its lines
    b.at(P(0.74, 110, 3.3), [0, 0, 0], () => { b.cyl(M.metal(0x8d9197), 0.11, 0.11, 0.34, V(), [0, 0, 0], 20); b.sphere(M.metal(0x8d9197), 0.15, V(0, -0.2, 0), [1, 0.6, 1], 20); b.cyl(M.metal(), 0.14, 0.14, 0.05, V(0, 0.17, 0), [0, 0, 0], 20); });
    b.pipe(M.metal(), [P(0.74, 110, 3.45), P(0.74, 110, 3.7), P(0.5, 110, 3.95)], 0.06, 14); b.pipe(M.metal(), [P(0.74, 110, 3.05), P(0.83, 135, 2.9), P(0.72, 160, 2.62), P(0.5, 165, 2.4)], 0.04, 20); b.pipe(M.gold(), [P(0.8, 112, 3.2), P(0.85, 85, 2.7), P(0.85, 78, 1.9), P(0.8, 76, 1.45)], 0.035, 24); b.cyl(bellMat(), 0.035, 0.08, 0.2, P(0.8, 76, 1.38), [0, 0, 0], 14, true);
    // gimbal struts up to the shield
    each(6, (i) => b.bar(M.truss(), P(0.6, i * 60 + 20, 3.4), P(0.62, i * 60 + (i % 2 ? 48 : -8), 3.95), 0.028));
  }, s);
}
// ---- propellant tank: axis Y, y0..y1, foil or painted; seams, straps, lines and access caps ----
function tank(b, mat, r, y0, y1, pos, { dome = r * 0.62, band, tape = M.metal(0x9c968c), face = 0, foilEnds } = {}) {
  b.at(pos, [0, 0, 0], () => {
    const arc = (top) => { const p = []; for (let i = 0; i <= 8; i++) { const a = i / 8 * PI / 2; p.push(top ? [Math.cos(a) * r, y1 - dome + Math.sin(a) * dome] : [Math.sin(a) * r, y0 + dome - Math.cos(a) * dome]); } return p; };
    if (foilEnds) { b.lathe(foilEnds, arc(false), V()); b.lathe(foilEnds, arc(true), V()); b.cyl(mat, r, r, y1 - y0 - 2 * dome, V(0, (y0 + y1) / 2, 0), [0, 0, 0], 40, true); } else b.lathe(mat, [...arc(false), ...arc(true)], V());
    const a = y0 + dome, c = y1 - dome, n = Math.max(2, Math.round((c - a) / 0.62)); for (let i = 0; i <= n; i++) b.cyl(i % n ? tape : M.metal(0x8d9197), r + 0.012, r + 0.012, i % n ? 0.03 : 0.07, V(0, lerp(a, c, i / n), 0), [0, 0, 0], 40, true);
    each(6, (i) => out(b, r + 0.006, face + 30 + i * 60, (a + c) / 2, () => b.box(tape, 0.03, c - a, 0.012, V())));
    if (band) b.cyl(M.paint(band), r + 0.009, r + 0.009, 0.16, V(0, lerp(a, c, 0.84), 0), [0, 0, 0], 40, true);
    b.cyl(M.metal(), 0.16, 0.2, 0.08, V(0, y1 + 0.01, 0), [0, 0, 0], 20); b.cyl(M.metal(), 0.2, 0.14, 0.1, V(0, y0 - 0.01, 0), [0, 0, 0], 20);
    out(b, r, face, (a + c) / 2, () => { b.box(M.metal(), 0.07, c - a + 0.1, 0.035, V(0.16, 0, 0.02)); b.bar(M.metal(), V(0.07, -(c - a) / 2 - 0.12, 0.05), V(0.07, (c - a) / 2 + 0.12, 0.05), 0.022, 8); b.at(V(-0.22, (c - a) * 0.16, 0), [0, 0, 0], () => unit(b, 0.26, 0.34, 0.1, M.hull(0xe0e1df), () => 0)); });
  });
}
// ---- folding radiator wing on side s (+1 or -1), first hinge at x0, hanging between y0 and y1 ----
function wing(b, s, x0, y0, y1, n, w, zig, z = 0) {
  let p = V(s * x0, 0, z); const h = y1 - y0, ym = (y0 + y1) / 2;
  for (let i = 0; i < n; i++) { const a = (i % 2 ? -1 : 1) * zig, d = V(s * Math.cos(a), 0, Math.sin(a)), q = p.clone().addScaledVector(d, w), mid = p.clone().lerp(q, 0.5), rot = [0, -Math.atan2(d.z, d.x), 0];
    b.at(V(mid.x, ym, mid.z), rot, () => { const W = w - 0.14; b.box(radMat(), W, h, 0.035, V()); for (const y of [-h / 2, h / 2]) b.bar(M.metal(), V(-W / 2, y, 0), V(W / 2, y, 0), 0.045, 10); for (const x of [-W / 2, W / 2]) b.box(M.truss(), 0.05, h + 0.04, 0.07, V(x, 0, 0)); const k = Math.round(h / 0.3); for (let j = 1; j < k; j++) b.bar(M.truss(), V(-W / 2, -h / 2 + j * h / k, 0.024), V(W / 2, -h / 2 + j * h / k, 0.024), 0.011, 4); for (let j = 1; j < k; j++) b.bar(M.truss(), V(-W / 2, -h / 2 + j * h / k, -0.024), V(W / 2, -h / 2 + j * h / k, -0.024), 0.011, 4); });
    for (const y of [-0.36, 0, 0.36]) b.cyl(M.metal(0x8d9197), 0.05, 0.05, 0.32, V(p.x, ym + y * h, p.z), [0, 0, 0], 12); b.cyl(M.metal(), 0.02, 0.02, h * 0.96, V(p.x, ym, p.z), [0, 0, 0], 8);
    if (i) for (const y of [y0, y1]) b.pipe(M.black(), [p.clone().addScaledVector(d, 0.1).setY(y), p.clone().add(V(0, y + 0.07 * Math.sign(y - ym), 0.1)), p.clone().add(V(-s * 0.1, y, (i % 2 ? 1 : -1) * Math.sin(zig) * 0.1))], 0.022, 10); p = q; }
  return p;
}

// ---- landing gear: n telescoping legs with crushable struts, drawn as instances so all of them cost a handful of calls ----
function gear(group, { n, a0, hinge: [hr, hy], foot, ankle = 0.3, pad = 0.55, brace: [br, by, bw], fold = 0.05, slide = 2.6, accent, r = 0.13, ladderLeg = 0 }) {
  const dr = foot - hr, dy = hy - ankle, L = Math.hypot(dr, dy), phi = Math.atan2(dr, dy), Lu = L * 0.58, collar = L * 0.46, sets = [];
  const make = (fn, count) => { const b = new Kit(), list = []; fn(b); for (const m of [...b.done().children]) { const im = new THREE.InstancedMesh(m.geometry, m.material, count); im.castShadow = im.receiveShadow = true; group.add(im); list.push(im); } sets.push(list); return list; };
  const upper = make((b) => {
    b.cyl(M.metal(), 0.1, 0.1, r * 4.2, V(), [0, 0, PI / 2], 18); b.cyl(M.hull(0xe0e1df), r, r, Lu - 0.15, V(0, -Lu / 2 - 0.05, 0), [0, 0, 0], 24);
    for (const y of [0.3, collar - 0.55, collar + 0.2, Lu - 0.06]) b.cyl(M.metal(), r + 0.03, r + 0.03, 0.09, V(0, -y, 0), [0, 0, 0], 24); b.cyl(M.metal(0x8d9197), r + 0.05, r + 0.05, 0.22, V(0, -collar, 0), [0, 0, 0], 24); b.box(M.metal(0x8d9197), r * 4.6, 0.12, 0.09, V(0, -collar, -0.04));
    b.cyl(M.gold(), r + 0.022, r + 0.022, Lu - collar - 0.5, V(0, -(Lu + collar) / 2 - 0.05, 0), [0, 0, 0], 24); b.cyl(M.paint(accent), r + 0.004, r + 0.004, 0.2, V(0, -0.95, 0), [0, 0, 0], 24);
    b.pipe(M.black(), [V(r * 0.8, -0.35, -r * 0.8), V(r + 0.03, -1.2, -0.05), V(r + 0.03, -collar + 0.4, -0.05), V(r + 0.06, -collar - 0.3, -0.05), V(r + 0.05, -Lu, -0.02)], 0.018, 20);
    b.at(V(0, -collar * 0.66, r + 0.06), [0, 0, 0], () => { rbox(b, M.dark(), 0.62, 1.05, 0.03, V(), [0, 0, 0], 0.012); for (const y of [-0.35, 0.35]) b.box(M.truss(), 0.5, 0.05, 0.05, V(0, y, -0.035)); }); // thruster plume shield
    b.pipe(M.metal(), [V(0, -Lu + 0.2, -r - 0.05), V(0, -Lu * 0.7, -r - 0.09), V(0, -collar - 0.1, -r - 0.05)], 0.03, 10);
  }, n);
  const lower = make((b) => { b.cyl(M.metal(0xbfc2c6), r * 0.72, r * 0.72, L - Lu + 0.75, V(0, -(L + Lu - 0.75) / 2, 0), [0, 0, 0], 20); b.cyl(M.metal(0x8d9197), r * 0.95, r * 0.95, 0.16, V(0, -L + 0.42, 0), [0, 0, 0], 20); b.cyl(M.metal(0x8d9197), r * 0.72, r * 0.45, 0.2, V(0, -L + 0.13, 0), [0, 0, 0], 20); }, n);
  const feet = make((b) => { const k = pad; b.lathe(M.metal(0x9c968c), [[0.001, 0], [k * 0.8, 0], [k * 0.97, 0.07], [k, 0.13], [k * 0.96, 0.14], [k * 0.78, 0.07], [k * 0.3, 0.09], [k * 0.24, 0.2], [0.001, 0.22]], V(), [0, 0, 0], 40); each(8, (i) => out(b, k * 0.52, i * 45, 0.115, () => b.box(M.metal(0x9c968c), 0.022, 0.08, k * 0.62, V()))); b.sphere(M.metal(), r * 0.75, V(0, ankle - 0.03, 0), [1, 1, 1], 18); b.torus(M.metal(0x9c968c), k * 0.2, 0.025, V(0, 0.23, 0), [PI / 2, 0, 0], 24); }, n);
  const braces = make((b) => { b.cyl(M.metal(0xbfc2c6), 0.07, 0.07, 0.6, V(0, 0.3, 0), [0, 0, 0], 14); b.cyl(M.metal(0xbfc2c6), 0.085, 0.085, 0.03, V(0, 0.585, 0), [0, 0, 0], 14); b.cyl(M.metal(0xbfc2c6), 0.042, 0.042, 0.42, V(0, 0.79, 0), [0, 0, 0], 12); }, n * 2);
  const climb = [new Kit(), new Kit()]; for (const [i, [y0, y1]] of [[0.5, Lu - 0.05], [Lu - 0.05, L - 0.85]].entries()) { const z = r + (i ? 0.17 : 0.2); ladder(climb[i], V(0, -y0, z), V(0, -y1, z), V(1, 0, 0), M.metal(0xd8d2c0)); for (let y = y0 + 0.25; y < y1; y += 1.1) for (const x of [-1, 1]) climb[i].bar(M.metal(0xd8d2c0), V(x * 0.2, -y, z), V(x * r * 0.5, -y, 0.05), 0.014, 5); }
  const climbM = climb.map((b) => b.done().children[0]); for (const m of climbM) { m.matrixAutoUpdate = false; group.add(m); }
  const one = V(1, 1, 1), m = new THREE.Matrix4(), t = new THREE.Matrix4();
  return (k) => {
    k = Math.min(1, Math.max(0, k)); const a = lerp(fold, phi, k), s = slide * (1 - k);
    for (let i = 0; i < n; i++) { const deg = a0 + i * 360 / n, yaw = new THREE.Quaternion().setFromAxisAngle(UP, PI / 2 - deg * D), q = yaw.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -a)), h = P(hr, deg, hy);
      m.compose(h, q, one); upper.forEach((x) => x.setMatrixAt(i, m)); if (i === ladderLeg) (climbM[0].matrix.copy(m), climbM[0].matrixWorldNeedsUpdate = true); t.makeTranslation(0, s, 0); const ml = m.clone().multiply(t); lower.forEach((x) => x.setMatrixAt(i, ml)); if (i === ladderLeg) (climbM[1].matrix.copy(ml), climbM[1].matrixWorldNeedsUpdate = true);
      const f = V(0, -L, 0).applyMatrix4(ml); f.y -= ankle; if (k === 1) f.y = 0; feet.forEach((x) => x.setMatrixAt(i, t.compose(f, yaw, one)));
      for (const e of [0, 1]) { const x = e ? 1 : -1, A = V(x * bw, by, br).applyQuaternion(yaw), B = V(x * r * 2.1, -collar, -0.04).applyMatrix4(m), d = B.clone().sub(A), l = d.length(); braces.forEach((g) => g.setMatrixAt(i * 2 + e, t.compose(A, new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, l, 1)))); } }
    for (const list of sets) for (const x of list) { x.instanceMatrix.needsUpdate = true; x.computeBoundingSphere(); x.computeBoundingBox(); }
  };
}

// ---- faceted pressure cabin, lofted through chamfered-rectangle rings ----
const ring = (y, hw, f, k, c, c2 = c) => [[hw, f - c], [hw - c, f], [c - hw, f], [-hw, f - c], [-hw, c2 - k], [c2 - hw, -k], [hw - c2, -k], [hw, c2 - k]].map(([x, z]) => V(x, y, z));
function quadGeo(p) { const g = new THREE.BufferGeometry(), v = [p[0], p[1], p[2], p[0], p[2], p[3]], w = p[0].distanceTo(p[1]) / 4, h = p[0].distanceTo(p[3]) / 4; g.setAttribute("position", new THREE.Float32BufferAttribute(v.flatMap((q) => [q.x, q.y, q.z]), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, w, 0, w, h, 0, 0, w, h, 0, h], 2)); g.computeVertexNormals(); return g; }
function loft(b, rings, matAt) {
  const face = (l, i) => { const j = (i + 1) % 8, A = rings[l], B = rings[l + 1]; return [A[j], A[i], B[i], B[j]]; };
  for (let l = 0; l < rings.length - 1; l++) for (let i = 0; i < 8; i++) { b.add(matAt(l, i), quadGeo(face(l, i))); b.bar(M.metal(0xbfc2c6), rings[l][i], rings[l + 1][i], 0.022, 6); }
  for (const [l, flip] of [[0, 1], [rings.length - 1, 0]]) { const s = new THREE.BufferGeometry(), v = [], u = []; for (let i = 1; i < 7; i++) for (const q of flip ? [0, i, i + 1] : [0, i + 1, i]) { const p = rings[l][q]; v.push(p.x, p.y, p.z); u.push(p.x / 4, p.z / 4); } s.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); s.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); s.computeVertexNormals(); b.add(matAt(l, -1), s); }
  for (const R of rings) R.forEach((p, i) => b.bar(M.metal(0xbfc2c6), p, R[(i + 1) % 8], 0.022, 6));
  // Local frame on a face: origin at (u, v) of it, +Z out, +X right as seen from outside. fn also gets the face width and height there.
  const on = (l, i, u, v, fn) => { const [a, c, d, e] = face(l, i), L = a.clone().lerp(e, v), R = c.clone().lerp(d, v), x = R.clone().sub(L), w = x.length(), z = V().crossVectors(x, e.clone().sub(a)).normalize(); x.normalize(); const y = V().crossVectors(z, x); b.at(L.lerp(R, u), new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), () => fn(w, a.clone().add(c).distanceTo(d.clone().add(e)) / 2)); };
  return on;
}
// Window: heavy bolted frame, recessed lit pane. Local +Z out; k = top width / bottom width.
function pane(b, w, h, k = 1) {
  const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2 * k, h / 2], [-w / 2 * k, h / 2]], pts = (g, z) => c.map(([x, y]) => V(x + Math.sign(x) * g, y + Math.sign(y) * g, z));
  const o = pts(0.08, 0.05), i = pts(0, 0.05), d = pts(-0.03, 0.012), e = pts(0.1, -0.02);
  each(4, (j) => { const n = (j + 1) % 4; b.add(M.dark(), quadGeo([o[j], o[n], i[n], i[j]])); b.add(M.black(), quadGeo([i[j], i[n], d[n], d[j]])); b.add(M.dark(), quadGeo([e[j], e[n], o[n], o[j]])); b.bar(M.metal(0x8d9197), o[j], o[n], 0.011, 5); const m = Math.max(2, Math.round(o[j].distanceTo(o[n]) / 0.14)); for (let q = 0; q < m; q++) b.cyl(M.metal(), 0.011, 0.011, 0.012, o[j].clone().lerp(i[j], 0.5).lerp(o[n].clone().lerp(i[n], 0.5), q / m).setZ(0.053), [PI / 2, 0, 0], 6); });
  const g = quadGeo(d), u = g.attributes.uv, x = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]; x.forEach(([p, q], j) => u.setXY(j, p, q)); b.add(winMat(), g);
}
// High-gain dish on a two-axis mount, a separate node so it can track.
function dish(group, root, tip, r) {
  const b = new Kit(); b.lathe(M.radiator(), [[0.03, 0], [r * 0.4, r * 0.05], [r * 0.75, r * 0.18], [r, r * 0.34], [r * 1.02, r * 0.34], [r * 0.76, r * 0.15], [r * 0.4, r * 0.02], [0.03, -0.03]], V(), [PI / 2, 0, 0], 36); each(3, (i) => { const a = i * 2.094; b.bar(M.metal(), V(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, r * 0.28), V(0, 0, r * 0.82), 0.01, 5); }); b.cyl(M.metal(), 0.05, 0.035, 0.1, V(0, 0, r * 0.84), [PI / 2, 0, 0], 12); b.cyl(M.metal(), 0.07, 0.09, 0.16, V(0, 0, -0.1), [PI / 2, 0, 0], 14); each(8, (i) => { const a = i * PI / 4; b.bar(M.metal(), V(0, 0, -0.1), V(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.09), 0.009, 4); });
  const g = b.done(); g.position.copy(tip); g.rotation.order = "YXZ"; group.add(g); return (t) => g.rotation.set(-0.5 + Math.sin(t * 0.11) * 0.12, 2.6 + Math.sin(t * 0.07) * 0.4, 0);
}
function whip(b, p, h, r = 0.012) { b.cyl(M.dark(), 0.035, 0.05, 0.12, p.clone().add(V(0, 0.06, 0)), [0, 0, 0], 10); b.bar(M.metal(), p, p.clone().add(V(0, h, 0)), r, 5); }
// Polygonal truss ring between two heights.
function frame(b, n, a0, r, y0, y1, w = 0.12) { each(n, (i) => { const a = a0 + i * 360 / n, c = a + 360 / n, m = (a + c) / 2, rm = r * Math.cos(PI / n); beam(b, M.truss(), P(r, a, y0), P(r, c, y0), w, w * 1.3); beam(b, M.truss(), P(r, a, y1), P(r, c, y1), w, w * 1.3); b.bar(M.truss(), P(r, a, y0), P(r, a, y1), w * 0.42, 8); b.bar(M.truss(), P(r, a, y0), P(rm, m, y1), w * 0.28); b.bar(M.truss(), P(rm, m, y1), P(r, c, y0), w * 0.28); rbox(b, M.metal(0x8d9197), w * 1.7, w * 1.6, w * 1.7, P(r, a, y0), [0, -a * D, 0], 0.03); rbox(b, M.metal(0x8d9197), w * 1.7, w * 1.6, w * 1.7, P(r, a, y1), [0, -a * D, 0], 0.03); }); }
function shield(b, r, y0, y1) { const h = y1 - y0; b.cyl(M.dark(), r, r * 0.97, h * 0.34, V(0, y0 + h * 0.17, 0), [0, 0, 0], 64); b.cyl(M.hull(0xb9bcbf), r * 0.975, r * 0.975, h * 0.34, V(0, y0 + h * 0.5, 0), [0, 0, 0], 64); b.cyl(M.metal(0x8d9197), r * 0.985, r, h * 0.3, V(0, y1 - h * 0.15, 0), [0, 0, 0], 64); const n = Math.round(r * 22); each(n, (i) => { b.cyl(M.metal(), 0.02, 0.02, 0.03, P(r * 0.94, i * 360 / n, y1 + 0.01), [0, 0, 0], 6); b.cyl(M.metal(), 0.02, 0.02, 0.03, P(r * 0.92, i * 360 / n, y0 - 0.01), [0, 0, 0], 6); }); each(12, (i) => out(b, r * 0.985, i * 30, y0 + h * 0.5, () => b.box(M.metal(0x8d9197), 0.06, h * 0.9, 0.03, V()))); }
function finish(b, S, group) { b.done(group); for (const m of group.children) if (m.material === M.gold() || m.material === M.silver()) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.array.length; i++) u.array[i] *= 3; } for (const m of group.children) if (m.material === S.mat) { m.castShadow = false; m.renderOrder = 1; } }

// =====================================================================================================================
export function starling() {
  const G = new THREE.Group(), b = new Kit(), S = new Stencils(), r = rng(77), rcs = [], lamps = [], W = M.hull(0xf1efe9), GREY = M.hull(0xb9bcbf);
  G.name = "starling"; const lamp = (pos, color, blink) => lamps.push(blink ? { pos, color, blink } : { pos, color });
  // engine, shield, thrust frame
  ntr(b, V(0, 1.6, 0), 1); shield(b, 1.3, 5.52, 5.88);
  each(8, (i) => { const a = 22.5 + i * 45; b.bar(M.truss(), P(1.12, a - 14, 5.9), P(2.35, a, 6.95), 0.05, 8); b.bar(M.truss(), P(1.12, a + 14, 5.9), P(2.35, a, 6.95), 0.05, 8); }); b.torus(M.truss(), 1.12, 0.06, V(0, 5.92, 0), [PI / 2, 0, 0], 48);
  frame(b, 8, 22.5, 2.35, 6.95, 7.35); each(8, (i) => b.bar(M.truss(), P(2.3, 22.5 + i * 45, 7.35), P(1.02, 22.5 + i * 45, 7.55), 0.04, 8));
  each(4, (i) => { const a = i * 90; b.pipe(M.metal(), [P(1.9, a, 7.45), P(1.85, a, 7.05), P(1.5, a + 6, 6.7), P(0.95, a + 14, 6.35), P(0.5, a + 20, 6.12), P(0.4, a + 20, 5.88)], 0.055, 30); b.cyl(M.dark(), 0.1, 0.1, 0.18, P(1.12, a + 11.5, 6.46), [0, -(a + 11.5) * D, 1.0], 14); }); b.cyl(M.metal(), 0.13, 0.13, 0.75, V(0, 6.2, 0), [0, 0, 0], 20);
  each(4, (i) => out(b, 0.95, 45 + i * 90, 6.12, () => unit(b, 0.42, 0.3, 0.22, i % 2 ? M.gold() : GREY, r)));
  // propellant: silver core, four side tanks (two foil, two white)
  tank(b, M.silver(), 1.02, 6.5, 10.62, V(), { face: 45 });
  each(4, (i) => { const a = i * 90, white = i % 2 === 1; tank(b, white ? W : M.gold(), 0.86, 7.52, 10.6, P(1.92, a, 0), { band: white ? OCHRE : 0, face: a + 38, foilEnds: white ? M.silver() : null });
    for (const s of [-1, 1]) { const u = P(0.58 * s, a + 90, 0); b.bar(M.truss(), P(2.12, a, 7.78).add(u), P(2.33, a + s * 22.5, 7.35), 0.045, 8); b.bar(M.truss(), P(1.62, a, 7.74).add(u), P(1.2, a + s * 22.5, 7.52), 0.04, 8); } b.pipe(M.metal(), [P(1.92, a, 10.62), P(1.6, a + 4, 10.72), P(0.9, a + 12, 10.68)], 0.035, 12);
    for (const y of [8.25, 9.85]) for (const s of [-1, 1]) b.bar(M.truss(), P(2.05, a + s * 24, y), P(2.15, a + s * 41, y), 0.028); });
  b.at(P(1.92, 90, 0), [0, 0, 0], () => S.wrap(b, "LH2|TANK 2", 0.7, 0.4, 0.875, 68, 9.06, { bg: "#dedbd2" }));
  b.at(P(1.92, 270, 0), [0, 0, 0], () => S.wrap(b, "LH2|TANK 4", 0.7, 0.4, 0.875, 292, 9.06, { bg: "#dedbd2" }));
  // corner columns between the tanks; the gear hangs on these
  each(4, (i) => { const a = 45 + i * 90; b.truss(M.truss(), P(2.12, a, 7.35), P(2.12, a, 10.75), 0.42, 0.035, 0.48);
    out(b, 2.12, a, 9.0, () => { for (const x of [-0.31, 0.31]) { rbox(b, M.metal(0x8d9197), 0.05, 0.34, 0.6, V(x, 0, 0.26), [0, 0, 0], 0.012); b.bar(M.truss(), V(x, -0.1, 0.4), V(x * 0.7, -0.85, 0.2), 0.03); b.bar(M.truss(), V(x, 0.1, 0.4), V(x * 0.7, 0.85, 0.2), 0.03); } });
    for (const x of [-1, 1]) out(b, 2.27, a, 7.1, () => rbox(b, M.metal(0x8d9197), 0.14, 0.2, 0.2, V(x * 0.72, 0, 0.02), [0, 0, 0], 0.02)); });
  ladder(b, P(2.45, 45, 9.35), P(2.45, 45, 11.95), P(1, 135, 0), M.metal(0xd8d2c0)); for (const y of [9.6, 10.5]) for (const s of [-1, 1]) b.bar(M.metal(0xd8d2c0), P(2.45, 45, y).add(P(0.2 * s, 135, 0)), P(2.2, 45, y).add(P(0.2 * s, 135, 0)), 0.014, 5);
  bottle(b, 0.27, P(2.0, 135, 8.05)); bottle(b, 0.27, P(2.0, 225, 8.05)); bottle(b, 0.27, P(2.0, 315, 8.05)); out(b, 2.3, 225, 10.1, () => unit(b, 0.5, 0.6, 0.24, M.gold(), r)); out(b, 2.3, 135, 10.1, () => unit(b, 0.5, 0.6, 0.24, GREY, r)); out(b, 2.3, 315, 10.1, () => unit(b, 0.5, 0.6, 0.24, GREY, r));
  // cargo deck
  frame(b, 8, 22.5, 2.95, 10.78, 11.12); b.cyl(deckMat(), 2.93, 2.93, 0.05, V(0, 11.22, 0), [0, PI / 8, 0], 8); each(4, (i) => { beam(b, M.truss(), P(2.7, i * 90, 11.08), P(0.5, i * 90, 11.08), 0.1, 0.2); beam(b, M.truss(), P(2.95, 22.5 + i * 90, 11.08), P(0.5, 22.5 + i * 90, 11.08), 0.08, 0.18); });
  each(8, (i) => out(b, 2.735, i * 45, 11.19, () => { b.box(M.metal(), 2.2, 0.1, 0.03, V(0, 0.05, 0)); if (i % 2 && i !== 1) for (const x of [-0.75, 0.75]) b.torus(M.metal(), 0.06, 0.014, V(x, 0.06, 0.05), [0, 0, 0], 12); }));
  S.flat(b, "//", 1.5, 0.1, V(0, 11.24, 2.755), [0, 0, 0], { bg: "#c98a20", res: 220 });
  { const y = 11.24; for (const s of [-1, 1]) { const e = P(2.7, 90 - 36 * s, y); for (const h of [0.55, 1.08]) b.bar(M.metal(0xd8d2c0), e.clone().add(V(0, h, 0)), V(s * 0.95, y + h, 2.66), 0.02); } // front guard rail
    for (const x of [-0.95, -0.32, 0.32, 0.95]) b.bar(M.metal(0xd8d2c0), V(x, y, 2.66), V(x, y + 1.08, 2.66), 0.02); for (const h of [0.55, 1.08]) b.bar(M.metal(0xd8d2c0), V(-0.95, y + h, 2.66), V(0.95, y + h, 2.66), 0.02); }
  // container, +X: ribbed ochre shipping box
  b.at(V(1.68, 12.18, 0), [0, 0, 0], () => { const C = M.hull(0xc98a34), w = 1.36, h = 1.78, l = 2.56; b.box(C, w - 0.08, h - 0.08, l - 0.08, V()); for (const x of [-1, 1]) for (const z of [-1, 1]) rbox(b, C, 0.12, h, 0.12, V(x * (w / 2 - 0.06), 0, z * (l / 2 - 0.06)), [0, 0, 0], 0.015); for (const y of [-1, 1]) { for (const x of [-1, 1]) b.box(C, 0.1, 0.12, l - 0.2, V(x * (w / 2 - 0.05), y * (h / 2 - 0.06), 0)); for (const z of [-1, 1]) b.box(C, w - 0.2, 0.12, 0.1, V(0, y * (h / 2 - 0.06), z * (l / 2 - 0.05))); for (const x of [-1, 1]) for (const z of [-1, 1]) rbox(b, M.metal(0x8d9197), 0.17, 0.13, 0.17, V(x * (w / 2 - 0.075), y * (h / 2 - 0.05), z * (l / 2 - 0.075)), [0, 0, 0], 0.012); }
    each(9, (i) => { if (i === 4) return; b.box(C, w - 0.02, h - 0.24, 0.07, V(0, 0, -1.04 + i * 0.26)); }); for (const x of [-0.22, 0.22]) { b.bar(M.metal(), V(x, -0.75, l / 2), V(x, 0.75, l / 2), 0.018, 6); rbox(b, M.dark(), 0.16, 0.07, 0.05, V(x + 0.05, -0.1, l / 2 + 0.01), [0, 0, 0], 0.01); }
    b.box(W, 0.02, 0.62, 0.62, V(w / 2 - 0.005, 0.1, 0)); S.flat(b, "GALILEAN|FREIGHT|GFU 2217", 0.56, 0.52, V(w / 2 + 0.008, 0.1, 0), [0, PI / 2, 0]); S.flat(b, "MAX GROSS 4 200 KG", 0.8, 0.11, V(0, 0.55, l / 2 - 0.036), [0, 0, 0]);
    for (const z of [-0.8, 0.8]) { b.box(M.black(), 0.012, h + 0.05, 0.07, V(w / 2 + 0.01, 0, z)); b.box(M.black(), w + 0.02, 0.012, 0.07, V(0, h / 2 + 0.02, z)); b.box(M.black(), 0.012, h + 0.05, 0.07, V(-w / 2 - 0.01, 0, z)); rbox(b, M.metal(), 0.05, 0.16, 0.11, V(w / 2 + 0.03, -0.35, z), [0, 0, 0], 0.01); b.bar(M.black(), V(w / 2 + 0.01, -h / 2, z), V(w / 2 + 0.2, -h / 2 - 0.06, z), 0.02); } });
  // pressure pod, -X: horizontal can in a cradle
  b.at(V(-1.72, 12.2, 0), [PI / 2, 0, 0], () => { b.lathe(W, [[0.001, -1.42], [0.36, -1.4], [0.68, -1.26], [0.84, -1.0], [0.84, 1.0], [0.68, 1.26], [0.36, 1.4], [0.001, 1.42]], V(), [0, 0, 0], 40); for (const y of [-1.0, -0.33, 0.33, 1.0]) b.cyl(M.metal(), 0.865, 0.865, 0.06, V(0, y, 0), [0, 0, 0], 40); b.at(V(0, 1.4, 0), [-PI / 2, 0, 0], () => hatch(b, 0.36, S, "")); for (const y of [-0.66, 0.66]) b.torus(M.black(), 0.855, 0.02, V(0, y, 0), [PI / 2, 0, 0], 48); each(5, (i) => b.bar(M.metal(), P(0.87, 150 + i * 7, -0.95), P(0.87, 150 + i * 7, 0.95), 0.014, 6)); S.wrap(b, "PRESSURISED CARGO  POD 3", 0.0001 + 1.5, 0.2, 0.856, 195, 0.0, {}); });
  for (const z of [-0.8, 0.8]) for (const s of [-1, 1]) { rbox(b, M.truss(), 0.1, 0.5, 0.16, V(-1.72 + s * 0.6, 11.47, z), [0, 0, s * 0.35], 0.015); b.box(M.truss(), 0.9, 0.09, 0.14, V(-1.72, 11.29, z)); }
  // airlock tunnel up the middle, hatch to the front porch
  b.cyl(W, 0.68, 0.68, 2.1, V(0, 12.27, 0), [0, 0, 0], 40); for (const y of [11.3, 13.2]) b.cyl(M.metal(), 0.75, 0.75, 0.09, V(0, y, 0), [0, 0, 0], 40); b.at(V(0, 12.2, 0.62), [0, 0, 0], () => { b.add(M.metal(), new THREE.CylinderGeometry(0.52, 0.52, 0.2, 40, 1, true), V(0, 0, 0), [PI / 2, 0, 0], [1, 1, 1.45]); b.at(V(0, 0, 0.06), [0, 0, 0], () => hatch(b, 0.5, S, "AIRLOCK", 1.45)); }); for (const x of [-0.62, 0.62]) rail(b, V(x, 11.75, 0.62), V(x, 12.8, 0.62), V(0, 0, 1));
  // aft equipment bay on the deck
  b.at(V(0, 11.25, -1.75), [0, PI, 0], () => { b.at(V(0.36, 0.42, 0), [0, 0, 0], () => unit(b, 0.62, 0.8, 0.5, M.gold(), r)); b.at(V(-0.36, 0.42, 0), [0, 0, 0], () => unit(b, 0.62, 0.8, 0.5, GREY, r)); b.at(V(0.02, 1.12, 0), [0, 0, 0], () => unit(b, 1.1, 0.46, 0.34, W, r)); b.pipe(M.black(), [V(-0.5, 0.05, 0.55), V(-0.75, 0.06, 0.3), V(-0.72, 0.6, -0.2), V(-0.5, 1.6, -0.4)], 0.03, 20); });
  // posts and cabin support frame
  const fx = 1.35, fz = 1.42; for (const x of [-1, 1]) { beam(b, M.truss(), V(x * fx, 13.25, -fz), V(x * fx, 13.25, fz), 0.12, 0.18); beam(b, M.truss(), V(-fx, 13.25, x * fz), V(fx, 13.25, x * fz), 0.12, 0.18); beam(b, M.truss(), V(-fx, 13.25, x * 0.6), V(fx, 13.25, x * 0.6), 0.08, 0.14); for (const z of [-1, 1]) { const c = V(x * fx, 13.2, z * fz); b.bar(M.truss(), V(x * 1.03, 11.25, z * 2.4), c, 0.05, 8); b.bar(M.truss(), V(x * 1.88, 11.25, z * 1.88), c, 0.05, 8); rbox(b, M.metal(0x8d9197), 0.2, 0.24, 0.2, V(x * fx, 13.25, z * fz), [0, 0, 0], 0.03); quad(b, V(x * 1.42, 13.28, z * 1.48), V(x * 2.42, 13.55, z * 2.42), rcs, OCHRE, 1.1); } }
  // cabin
  const R = [ring(13.36, 1.22, 0.98, 1.25, 0.35), ring(13.95, 1.42, 1.22, 1.45, 0.5), ring(15.0, 1.42, 1.72, 1.45, 0.72, 0.5), ring(15.32, 1.38, 1.62, 1.4, 0.7, 0.5), ring(15.72, 1.0, 1.08, 1.05, 0.5)], roof = 15.72;
  const on = loft(b, R, (l, i) => (l === 0 ? M.gold() : l === 3 ? GREY : i >= 4 && i <= 6 && l < 3 ? M.silver() : W));
  for (const u of [0.26, 0.74]) on(1, 1, u, 0.52, (w, h) => pane(b, 0.56, 0.74, 1)); for (const [i, k] of [[0, 1], [2, 1]]) on(1, i, 0.5, 0.52, () => pane(b, 0.44, 0.66, 1.28));
  on(1, 1, 0.5, 0.52, (w, h) => { b.box(M.metal(0x8d9197), 0.05, 0.9, 0.05, V(0, 0, 0.03)); }); on(2, 1, 0.5, 0.5, () => { S.flat(b, "STARLING", 1.15, 0.22, V(0, 0, 0.03), [0, 0, 0], { res: 420, color: "#8a5312" }); }); on(3, 1, 0.5, 0.45, () => { pane(b, 0.42, 0.3); }); // overhead rendezvous window
  for (const i of [7, 3]) { on(1, i, i === 7 ? 0.78 : 0.22, 0.6, () => pane(b, 0.4, 0.46)); on(1, i, i === 7 ? 0.3 : 0.7, 0.5, () => { S.flat(b, "JT-07", 0.95, 0.36, V(0, 0.2, 0.012), [0, 0, 0], { res: 330 }); S.flat(b, "JOVIAN TENDER SERVICE", 0.95, 0.1, V(0, -0.07, 0.012), [0, 0, 0], { res: 330 }); rail(b, V(-0.5, -0.34, 0), V(0.6, -0.34, 0), V(0, 0, 1)); }); on(1, i, 0.5, 0.02, (w) => b.box(M.paint(OCHRE), w, 0.09, 0.016, V(0, 0.08, 0.004))); on(0, i, 0.3, 0.55, () => unit(b, 0.5, 0.34, 0.12, GREY, r)); on(0, i, 0.72, 0.55, () => unit(b, 0.36, 0.3, 0.16, M.dark(), r)); on(2, i, 0.5, 0.5, () => rail(b, V(-0.8, 0, 0), V(0.8, 0, 0), V(0, 0, 1))); }
  on(0, 1, 0.5, 0.5, () => { for (const x of [-0.32, 0.32]) flood(b, V(x, 0.02, 0.18), [0.25, 0, 0]); }); lamp(V(-0.32, 13.65, 1.4), 0xfff2da); lamp(V(0.32, 13.65, 1.4), 0xfff2da);
  // aft bay and saddle bottles
  b.at(V(0, 14.42, -1.42), [0, PI, 0], () => { rbox(b, M.gold(), 1.5, 1.3, 0.5, V(0, 0, 0.24), [0, 0, 0], 0.07); b.at(V(-0.34, 0.02, 0.49), [0, 0, 0], () => unit(b, 0.6, 1.02, 0.16, W, r)); b.at(V(0.4, 0.4, 0.49), [0, 0, 0], () => unit(b, 0.5, 0.28, 0.1, M.dark(), r)); each(4, (i) => { rbox(b, M.metal(), 0.52, 0.035, 0.12, V(0.4, 0.08 - i * 0.09, 0.54), [0.5, 0, 0], 0.008); }); b.cyl(M.dark(), 0.12, 0.12, 0.1, V(0.4, -0.45, 0.52), [PI / 2, 0, 0], 20); b.torus(M.metal(), 0.12, 0.018, V(0.4, -0.45, 0.57), [0, 0, 0], 24); for (const y of [-0.28, 0.3]) { bottle(b, 0.24, V(1.0, y, 0.24)); b.pipe(M.metal(), [V(1.0, y + 0.26, 0.24), V(0.95, y + 0.33, 0.3), V(0.72, y + 0.33, 0.34)], 0.018, 8); } b.pipe(M.black(), [V(-0.6, -0.5, 0.52), V(-0.86, -0.45, 0.4), V(-0.88, 0.2, 0.3), V(-0.7, 0.68, 0.2)], 0.028, 14); });
  // roof: docking port, antennas, lights
  const face = dockPort(b, roof - 0.04, 1.02, 0.66); for (const x of [-1, 1]) rail(b, V(x * 0.86, roof, -0.6), V(x * 0.86, roof, 0.6), V(0, 1, 0)); b.at(V(0.72, roof + 0.02, 0.72), [0, 0.7, 0], () => { rbox(b, M.dark(), 0.2, 0.18, 0.26, V(0, 0.12, 0), [0, 0, 0], 0.03); b.cyl(M.glass(), 0.06, 0.06, 0.03, V(0, 0.14, 0.135), [PI / 2, 0, 0], 16); });
  whip(b, V(0.95, 15.5, -0.95), 1.4); b.bar(M.truss(), V(-0.95, 15.6, -0.8), V(-1.85, 16.05, -1.3), 0.04, 8); b.bar(M.truss(), V(-1.25, 15.15, -1.1), V(-1.85, 16.05, -1.3), 0.03, 8); b.cyl(M.dark(), 0.09, 0.09, 0.2, V(-1.85, 16.1, -1.3), [0, 0, 0], 14); const aim = dish(G, null, V(-1.85, 16.32, -1.3), 0.55);
  for (const [x, m, c] of [[1.47, red(), 0xff2a1c], [-1.47, green(), 0x2cff6a]]) { beacon(b, m, V(x, 15.02, 0.35)); lamp(V(x, 15.12, 0.35), c); } beacon(b, white(), V(0, 15.34, -1.36)); lamp(V(0, 15.44, -1.36), 0xf4f7ff, 1.6); beacon(b, red(), P(2.86, 270, 11.25)); lamp(P(2.86, 270, 11.34), 0xff2a1c, 1.1);
  for (const a of [112.5, 292.5]) { b.at(P(2.72, a, 10.62), [0, PI / 2 - a * D, 0], () => flood(b, V(0, -0.02, 0.05), [1.15, 0, 0], 1.3)); lamp(P(2.8, a, 10.56), 0xfff2da); }
  // radiators, hung from the deck and braced to the lower frame
  for (const s of [-1, 1]) { beam(b, M.truss(), V(s * 2.6, 10.9, 0), V(s * 3.12, 10.9, 0), 0.12, 0.16); b.bar(M.truss(), V(s * 2.17, 7.35, -0.6), V(s * 3.05, 7.55, 0), 0.04); b.bar(M.truss(), V(s * 2.17, 7.35, 0.6), V(s * 3.05, 7.55, 0), 0.04); b.cyl(M.truss(), 0.045, 0.045, 3.5, V(s * 3.05, 9.2, 0), [0, 0, 0], 12); b.pipe(M.metal(), [V(s * 1.9, 7.2, 0.35), V(s * 2.6, 7.3, 0.25), V(s * 3.0, 7.55, 0.08), V(s * 3.2, 7.7, 0.02)], 0.035, 14); b.pipe(M.metal(), [V(s * 2.5, 10.75, 0.25), V(s * 3.0, 10.65, 0.12), V(s * 3.2, 10.6, 0.02)], 0.035, 12); wing(b, s, 3.12, 7.7, 10.6, 3, 1.22, 0.16); }
  finish(b, S, G);
  const setLegs = gear(G, { n: 4, a0: 45, hinge: [2.62, 9.0], foot: 5.5, pad: 0.56, brace: [2.3, 7.1, 0.72], accent: OCHRE }); setLegs(1); aim(0);
  Object.assign(G.userData, { height: 17, radius: 6.9, engines: [{ pos: V(0, 1.6, 0), r: 1 }], rcs, dock: V(0, face, 0), setLegs, com: V(0, 9.2, 0), lamps, update: aim });
  return G;
}

// =====================================================================================================================
export function drover() {
  const G = new THREE.Group(), b = new Kit(), S = new Stencils(), r = rng(313), rcs = [], lamps = [], W = M.hull(0xe9ebea), GREY = M.hull(0xb9bcbf), T = M.paint(TEAL);
  G.name = "drover"; const lamp = (pos, color, blink) => lamps.push(blink ? { pos, color, blink } : { pos, color });
  // three engines behind one shield
  const engines = [90, 210, 330].map((a) => ({ pos: P(1.28, a, 1.7), r: 0.8 })); for (const e of engines) ntr(b, e.pos, 0.8); shield(b, 2.35, 4.84, 5.22); b.torus(M.truss(), 2.1, 0.07, V(0, 5.27, 0), [PI / 2, 0, 0], 64);
  each(12, (i) => { const a = i * 30; for (const s of [-8, 8]) b.bar(M.truss(), P(2.1, a + s, 5.27), P(2.95, a, 6.1), 0.055, 8); }); frame(b, 12, 0, 2.95, 6.1, 6.5); each(6, (i) => beam(b, M.truss(), P(2.95, i * 60 + 30, 6.45), P(0.3, i * 60 + 30, 6.45), 0.12, 0.2)); b.cyl(M.truss(), 0.35, 0.35, 0.3, V(0, 6.45, 0), [0, 0, 0], 24);
  engines.forEach((e, i) => { const a = 90 + i * 120; b.pipe(M.metal(), [P(1.0, a, 5.2), P(0.95, a, 5.6), P(0.6, a, 5.95), P(0.3, a, 6.3)], 0.08, 20); b.cyl(M.dark(), 0.13, 0.13, 0.2, P(1.0, a, 5.45), [0, 0, 0], 16); });
  each(6, (i) => { const a = i * 60; b.pipe(M.metal(), [P(2.0, a, 6.7), P(1.95, a, 6.2), P(1.5, a + 5, 5.85), P(0.7, a + 10, 5.9), P(0.3, a + 10, 6.15)], 0.055, 24); out(b, 1.85, a + 30, 5.55, () => unit(b, 0.5, 0.4, 0.24, i % 2 ? GREY : M.gold(), r)); });
  // six propellant tanks
  each(6, (i) => { const a = i * 60, white = i % 2; tank(b, white ? W : M.silver(), 0.95, 6.72, 9.65, P(2.02, a, 0), { face: a + 30, foilEnds: white ? M.gold() : null, band: white ? TEAL : 0 }); b.bar(M.truss(), P(2.74, a, 7.02), P(2.95, a, 6.5), 0.05, 8); b.bar(M.truss(), P(2.3, a, 6.8), P(2.95, a, 6.5), 0.04, 8); for (const s of [-1, 1]) { const u = P(0.68 * s, a + 90, 0); b.bar(M.truss(), P(2.02, a, 7.0).add(u), P(2.2, a + s * 30, 6.5), 0.045, 8); b.bar(M.truss(), P(1.5, a, 6.95), P(1.0, a + s * 30, 6.5), 0.04, 8); }
    b.truss(M.truss(), P(2.78, a + 30, 6.5), P(2.78, a + 30, 9.8), 0.36, 0.035, 0.47);
    out(b, 2.78, a + 30, 8.6, () => { for (const x of [-0.33, 0.33]) { rbox(b, M.metal(0x8d9197), 0.05, 0.36, 0.56, V(x, 0, 0.24), [0, 0, 0], 0.012); b.bar(M.truss(), V(x, -0.1, 0.4), V(x * 0.55, -0.9, 0.18), 0.03); b.bar(M.truss(), V(x, 0.1, 0.4), V(x * 0.55, 0.9, 0.18), 0.03); } }); for (const x of [-1, 1]) out(b, 2.86, a + 30, 6.3, () => rbox(b, M.metal(0x8d9197), 0.15, 0.24, 0.22, V(x * 0.74, 0, 0.02), [0, 0, 0], 0.02)); });
  for (const [k, a] of [120, 240].entries()) b.at(P(2.02, k ? 300 : 60, 0), [0, 0, 0], () => S.wrap(b, `LH2|TANK ${k ? 6 : 2}`, 0.75, 0.42, 0.965, k ? 293 : 67 - 14, 8.1, { bg: "#d6d8d7" }));
  // interstage frame with the pumps that keep the animals alive
  frame(b, 12, 0, 2.98, 9.85, 10.3, 0.13); each(6, (i) => beam(b, M.truss(), P(2.95, i * 60 + 30, 9.95), P(0.3, i * 60 + 30, 9.95), 0.12, 0.2)); b.cyl(M.dark(), 2.6, 2.6, 0.06, V(0, 10.12, 0), [0, 0, 0], 48);
  // livestock tank: ribbed brine vessel
  const vr = 2.52, y0 = 10.4, y1 = 15.1; b.lathe(W, [[0.001, y0 - 0.06], [1.6, y0], [2.25, y0 + 0.16], [vr, y0 + 0.45], [vr, y1 - 0.45], [2.25, y1 - 0.16], [1.6, y1], [0.001, y1 + 0.05]], V(), [0, 0, 0], 72); b.cyl(T, vr + 0.012, vr + 0.012, 1.2, V(0, 12.9, 0), [0, 0, 0], 72, true);
  const rings = [10.86, 11.36, 11.82, 12.27, 13.53, 13.98, 14.6]; for (const y of rings) { b.cyl(M.hull(0xe0e1df), 2.7, 2.7, 0.045, V(0, y - 0.05, 0), [0, 0, 0], 72); b.cyl(M.hull(0xe0e1df), 2.7, 2.7, 0.045, V(0, y + 0.05, 0), [0, 0, 0], 72); b.cyl(M.dark(), 2.62, 2.62, 0.06, V(0, y, 0), [0, 0, 0], 72, true); }
  const loading = (a) => Math.abs(a - 270) < 20; for (let j = 0; j < rings.length - 1; j++) { const h = rings[j + 1] - rings[j] - 0.14, y = (rings[j] + rings[j + 1]) / 2, n = j === 3 ? 12 : 36; each(n, (i) => { const a = i * 360 / n; if (!(loading(a) && j > 0 && j < 5)) out(b, vr + 0.07, a, y, () => b.box(M.hull(0xe0e1df), j === 3 ? 0.07 : 0.04, h, 0.15, V())); }); }
  // portholes
  each(12, (i) => { const a = 15 + i * 30; if (loading(a)) return; out(b, vr, a, 12.9, () => { b.add(M.metal(0xbfc2c6), new THREE.CylinderGeometry(0.44, 0.5, 0.3, 36, 1, true), V(0, 0, 0.13), [PI / 2, 0, 0]); b.add(M.metal(0xbfc2c6), new THREE.RingGeometry(0.345, 0.44, 36), V(0, 0, 0.28)); b.add(M.metal(0x8d9197), new THREE.CylinderGeometry(0.345, 0.33, 0.13, 36, 1, true).scale(-1, 1, 1), V(0, 0, 0.215), [PI / 2, 0, 0]); b.torus(M.metal(), 0.345, 0.018, V(0, 0, 0.28), [0, 0, 0], 36); each(12, (k) => b.cyl(M.metal(0x8d9197), 0.024, 0.024, 0.04, V(Math.cos(k * PI / 6) * 0.393, Math.sin(k * PI / 6) * 0.393, 0.29), [PI / 2, 0, 0], 6));
    const g = new THREE.CircleGeometry(0.34, 36), u = g.attributes.uv, q = (i * 7 + 1) % 4; for (let k = 0; k < u.count; k++) u.setXY(k, (u.getX(k) + (q % 2)) / 2, (u.getY(k) + (q >> 1)) / 2); b.add(portMat(), g, V(0, 0, 0.17)); for (const s of [-1, 1]) b.bar(M.metal(0x8d9197), V(s * 0.12, -0.36, 0.29), V(s * 0.12, 0.36, 0.29), 0.011, 6); rbox(b, M.dark(), 0.2, 0.09, 0.08, V(0, 0.52, 0.06), [0, 0, 0], 0.015); }); lamp(P(vr + 0.3, a, 12.9), 0x39b8a6); });
  // loading hatch, aft
  out(b, vr, 270, 12.75, () => { b.add(M.metal(), new THREE.CylinderGeometry(0.98, 1.06, 0.5, 48, 1, true), V(0, 0, 0.05), [PI / 2, 0, 0]); b.at(V(0, 0, 0.2), [0, 0, 0], () => hatch(b, 0.94, S, "LIVESTOCK TRANSFER", 1, M.glass())); for (const x of [-1.22, 1.22]) rail(b, V(x, -0.8, 0.06), V(x, 0.8, 0.06), V(0, 0, 1)); S.flat(b, "LIVE ANIMALS|KEEP BELOW 4 C", 0.6, 0.24, V(0, -0.98, 0.3), [0, 0, 0], { bg: "#e6e4dc", box: 1, res: 300 }); b.box(M.metal(), 0.64, 0.28, 0.27, V(0, -0.98, 0.16)); });
  // brine plumbing: risers, pumps, heat exchangers
  each(4, (i) => { const a = [48, 132, 228, 312][i]; b.pipe(M.metal(0xbfc2c6), [P(2.5, a, 10.1), P(2.78, a, 10.34), P(2.86, a, 10.7), P(2.86, a, 11.4), P(2.86, a, 14.1), P(2.78, a, 14.75), P(2.3, a, 15.12), P(1.95, a, 15.3)], 0.075, 44); for (const y of [11.0, 12.1, 13.7, 14.4]) out(b, 2.86, a, y, () => { b.cyl(M.dark(), 0.1, 0.1, 0.06, V(), [0, 0, 0], 16); b.box(M.truss(), 0.05, 0.05, 0.3, V(0, 0, -0.12)); }); out(b, 2.86, a, 11.55, () => { b.cyl(M.metal(0x8d9197), 0.13, 0.13, 0.22, V(), [0, 0, 0], 16); b.torus(T, 0.12, 0.015, V(0, 0, 0.25), [0, 0, 0], 18); b.bar(M.metal(), V(0, 0, 0.1), V(0, 0, 0.25), 0.015, 6); }); });
  each(6, (i) => { const a = i * 60 + 12; out(b, 2.62, a, 10.08, () => { if (i % 2) { b.cyl(M.metal(0x8d9197), 0.17, 0.17, 0.62, V(0, 0, 0.26), [0, 0, PI / 2], 20); b.sphere(M.metal(0x8d9197), 0.21, V(0.32, 0, 0.26), [0.7, 1, 1], 18); b.pipe(M.metal(0xbfc2c6), [V(0.32, 0.15, 0.26), V(0.34, 0.45, 0.2), V(0.2, 0.7, -0.02)], 0.05, 12); } else unit(b, 0.72, 0.4, 0.42, GREY, r); }); });
  S.wrap(b, "DROVER", 1.45, 0.4, 2.705, 69.5, 14.29, { res: 300, color: "#0c3f44" }); b.cyl(W, 2.7, 2.7, 0.5, V(0, 14.29, 0), [0, 0, 0], 24, true); // name band closes the upper bay
  for (const a of [24, 111, 156]) S.wrap(b, "LS-12", 1.0, 0.36, 2.705, a, 14.29, { res: 230 }); S.wrap(b, "DROVER", 2.3, 0.4, 2.705, 270, 14.29, { res: 300, color: "#0c3f44" }); S.wrap(b, "EUROPA LIVESTOCK CO-OPERATIVE|BRINE 41 T", 1.6, 0.26, 2.705, 206, 14.29, { res: 260 });
  // upper frame and crew quarters
  each(12, (i) => { const a = i * 30, c = a + (i % 2 ? 30 : -30) * 0.5; b.bar(M.truss(), P(2.45, a, 14.95), P(1.72, c, 15.62), 0.05, 8); }); b.torus(M.truss(), 2.45, 0.07, V(0, 14.95, 0), [PI / 2, 0, 0], 64); b.cyl(M.metal(), 1.76, 1.76, 0.1, V(0, 15.62, 0), [0, 0, 0], 56); b.cyl(W, 1.62, 1.62, 2.1, V(0, 16.65, 0), [0, 0, 0], 56); b.cyl(W, 0.8, 0.8, 0.6, V(0, 15.35, 0), [0, 0, 0], 32);
  for (const y of [15.98, 16.6, 17.22]) { const q = 0.27, R = 2.02; b.lathe(GREY, [[1.6, y - q], [R - 0.1, y - q], [R - 0.02, y - q + 0.05], [R, y - q + 0.12], [R, y + q - 0.12], [R - 0.02, y + q - 0.05], [R - 0.1, y + q], [1.6, y + q]], V(), [0, 0, 0], 64); each(12, (i) => out(b, R, i * 30 + 15, y, () => { b.box(M.metal(), 0.05, q * 1.5, 0.03, V()); })); for (const s of [-1, 1]) b.torus(M.metal(), R + 0.005, 0.014, V(0, y + s * 0.13, 0), [PI / 2, 0, 0], 64); for (const a of [70, 200, 340]) out(b, R, a, y, () => { b.cyl(M.metal(), 0.05, 0.06, 0.08, V(0, 0, 0.03), [PI / 2, 0, 0], 12); if (y < 17) b.pipe(M.metal(0xbfc2c6), [V(0, 0, 0.06), V(0, 0.1, 0.14), V(0, 0.52, 0.14), V(0, 0.62, 0.06)], 0.026, 14); }); }
  b.cyl(T, 2.026, 2.026, 0.1, V(0, 16.6, 0), [0, 0, 0], 64, true); S.wrap(b, "WATER JACKET 1.8 T  DO NOT DRILL", 1.3, 0.1, 2.03, 118, 16.02, { res: 260 });
  // flight deck
  const R = [ring(17.5, 1.45, 1.25, 1.35, 0.5), ring(17.85, 1.55, 1.45, 1.45, 0.6), ring(18.75, 1.5, 1.85, 1.4, 0.8, 0.6), ring(19.02, 1.45, 1.75, 1.35, 0.78, 0.6), ring(19.4, 1.02, 1.1, 1.0, 0.55, 0.45)], roof = 19.4; const on = loft(b, R, (l, i) => (l === 3 ? GREY : i >= 4 && i <= 6 && l ? M.gold() : W));
  for (const u of [0.2, 0.5, 0.8]) on(1, 1, u, 0.5, (w) => pane(b, 0.36, 0.6)); for (const i of [0, 2]) on(1, i, 0.5, 0.5, () => pane(b, 0.52, 0.56, 1.2)); for (const i of [7, 3]) { on(1, i, i === 7 ? 0.8 : 0.2, 0.55, () => pane(b, 0.36, 0.42)); on(1, i, i === 7 ? 0.32 : 0.68, 0.55, () => { unit(b, 0.62, 0.44, 0.1, GREY, r); rail(b, V(-0.5, 0.33, 0), V(0.5, 0.33, 0), V(0, 0, 1)); }); on(2, i, 0.5, 0.5, (w, h) => b.box(T, w * 0.96, 0.1, 0.012, V(0, 0, 0.005))); } on(2, 1, 0.5, 0.5, (w) => b.box(T, w * 0.96, 0.1, 0.012, V(0, 0, 0.005)));
  on(0, 1, 0.5, 0.3, () => { for (const x of [-0.45, 0, 0.45]) flood(b, V(x, 0.02, 0.2), [0.3, 0, 0]); }); for (const x of [-0.45, 0.45]) lamp(V(x, 17.6, 1.55), 0xfff2da);
  b.at(V(0, 18.35, -1.42), [0, PI, 0], () => { rbox(b, M.gold(), 1.5, 0.9, 0.4, V(0, 0, 0.18), [0, 0, 0], 0.06); for (const x of [-0.36, 0.36]) b.at(V(x, 0.05, 0.38), [0, 0, 0], () => unit(b, 0.56, 0.56, 0.12, x > 0 ? GREY : W, r)); for (const x of [-0.98, 0.98]) bottle(b, 0.22, V(x, 0, 0.2)); });
  const face = dockPort(b, roof - 0.05, 1.15, 0.72); for (const x of [-1, 1]) rail(b, V(x * 0.92, roof, -0.55), V(x * 0.92, roof, 0.55), V(0, 1, 0)); whip(b, V(0.95, 19.2, -0.95), 1.8); whip(b, V(1.15, 19.12, -0.6), 1.1); b.bar(M.truss(), V(-1.0, 19.2, -0.85), V(-2.0, 19.65, -1.35), 0.045, 8); b.bar(M.truss(), V(-1.35, 18.85, -1.1), V(-2.0, 19.65, -1.35), 0.035, 8); b.cyl(M.dark(), 0.1, 0.1, 0.22, V(-2.0, 19.7, -1.35), [0, 0, 0], 14); const aim = dish(G, null, V(-2.0, 19.97, -1.35), 0.7);
  // way up: front leg ladder, then lattice, then the vessel wall to an airlock in the crew quarters' base
  ladder(b, V(0, 9.0, 3.12), V(0, 15.0, 3.12), V(1, 0, 0), M.metal(0xd8d2c0)); for (const y of [9.4, 10.3, 11.36, 12.27, 13.53, 14.6]) for (const x of [-0.2, 0.2]) b.bar(M.metal(0xd8d2c0), V(x, y, 3.12), V(x, y, 2.68), 0.016, 5); for (const x of [-1, 1]) rail(b, V(x * 0.42, 15.72, 2.02), V(x * 0.42, 17.3, 2.02), V(0, 0, 1)); b.at(V(0, 14.99, 2.3), [0, 0, 0], () => { b.box(deckMat(), 1.4, 0.05, 1.0, V(0, 0.05, 0.05)); for (const x of [-0.68, 0.68]) { b.bar(M.metal(0xd8d2c0), V(x, 0.05, 0.5), V(x, 1.1, 0.5), 0.02); b.bar(M.metal(0xd8d2c0), V(x, 1.1, 0.5), V(x, 1.1, -0.35), 0.02); b.bar(M.metal(0xd8d2c0), V(x, 0.58, 0.5), V(x, 0.58, -0.35), 0.016); } });
  b.at(V(0, 16.56, 1.78), [0, 0, 0], () => { rbox(b, M.metal(), 1.1, 1.75, 0.6, V(0, 0, 0.02), [0, 0, 0], 0.08); b.at(V(0, 0, 0.31), [0, 0, 0], () => hatch(b, 0.44, S, "CREW", 1.6)); });
  // thrusters
  for (const x of [-1, 1]) for (const z of [-1, 1]) quad(b, V(x * 1.75, 15.0, z * 1.75), V(x * 2.75, 15.45, z * 2.75), rcs, TEAL, 1.25);
  // lights
  for (const [x, m, c] of [[1.55, red(), 0xff2a1c], [-1.55, green(), 0x2cff6a]]) { beacon(b, m, V(x, 18.74, 0.2)); lamp(V(x, 18.85, 0.2), c); } beacon(b, white(), V(0, 19.02, -1.33)); lamp(V(0, 19.14, -1.33), 0xf4f7ff, 1.6);
  for (const a of [60, 120, 240, 300]) { b.at(P(2.9, a, 9.62), [0, PI / 2 - a * D, 0], () => flood(b, V(0, 0, 0.1), [1.1, 0, 0], 1.35)); lamp(P(3.05, a, 9.55), 0xfff2da); }
  // radiators
  for (const s of [-1, 1]) { beam(b, M.truss(), V(s * 2.9, 10.1, 0), V(s * 3.5, 10.1, 0), 0.14, 0.18); beam(b, M.truss(), V(s * 2.65, 14.6, 0), V(s * 3.5, 14.6, 0), 0.12, 0.16); for (const z of [-0.8, 0.8]) { b.bar(M.truss(), V(s * 2.85, 10.1, z), V(s * 3.45, 10.1, 0), 0.04); b.bar(M.truss(), V(s * 2.58, 14.6, z), V(s * 3.45, 14.6, 0), 0.035); } b.cyl(M.truss(), 0.055, 0.055, 4.7, V(s * 3.45, 12.35, 0), [0, 0, 0], 12); b.pipe(M.metal(), [V(s * 2.6, 10.0, 0.4), V(s * 3.1, 10.0, 0.3), V(s * 3.5, 10.2, 0.1), V(s * 3.65, 10.35, 0.02)], 0.045, 14); b.pipe(M.metal(), [V(s * 2.6, 14.42, 0.35), V(s * 3.2, 14.42, 0.25), V(s * 3.65, 14.35, 0.03)], 0.045, 12); wing(b, s, 3.55, 10.35, 14.35, 3, 1.45, 0.16); }
  finish(b, S, G);
  const setLegs = gear(G, { n: 6, a0: 90, hinge: [3.2, 8.6], foot: 6.9, pad: 0.6, brace: [2.95, 6.3, 0.74], accent: TEAL, r: 0.14, slide: 2.5 }); setLegs(1); aim(0);
  Object.assign(G.userData, { height: 21, radius: 7.9, engines, rcs, dock: V(0, face, 0), setLegs, com: V(0, 10.8, 0), lamps, update: aim });
  return G;
}

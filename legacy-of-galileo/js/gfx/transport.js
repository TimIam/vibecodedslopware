// The generational cargo transport "Sidereus Nuncius", and the standard 12 m cargo containers it carries.
// Ship frame: +X is forward, the docking port hangs off the spine toward -Y at x = 0.
import { THREE, V, M, Builder, rng, canvasTex, panelSet, decal } from "./kit.js";
const PI = Math.PI, TAU = PI * 2, ALONG = [0, 0, -PI / 2], FACE_X = [0, PI / 2, 0], ACCENT = 0xd29a1e;
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const std = (o) => new THREE.MeshStandardMaterial(o);

// ---- materials ----
// Hull plating with 14 m tiles, for parts tens of metres across.
const plate = (color, seed = 1, k = 0.28) => once(`plate${color},${seed},${k}`, () => {
  const set = seed === 7 ? panelSet(7, 210, 25) : panelSet(seed), o = {};
  for (const [n, t] of Object.entries(set)) { o[n] = t.clone(); o[n].repeat.set(k, k); o[n].needsUpdate = true; }
  return std({ color, ...o, metalness: 0.2, roughness: 0.9, bumpScale: 3 });
});
const radiatorMat = (color) => once(`rad${color}`, () => {
  const map = once("radtex", () => canvasTex(512, (g, n) => {
    g.fillStyle = "#d9dadb"; g.fillRect(0, 0, n, n); const r = rng(31);
    for (let i = 0; i < 16; i++) { const y = i * 32; g.fillStyle = `rgba(20,20,24,${0.06 + r() * 0.12})`; g.fillRect(0, y, n, 32); g.fillStyle = "rgba(255,255,255,.55)"; g.fillRect(0, y + 12, n, 5); g.fillStyle = "rgba(20,22,28,.6)"; g.fillRect(0, y + 18, n, 3); }
    g.fillStyle = "rgba(20,22,28,.7)"; g.fillRect(0, 0, 5, n); g.fillRect(n / 2, 0, 3, n);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(70,48,30,${r() * 0.16})`; g.fillRect(r() * n, r() * n, 20 + r() * 160, 6 + r() * 20); }
  }));
  return std({ color, map, metalness: 0.25, roughness: 0.6, side: THREE.DoubleSide });
});
// One window: painted frame, glass, and a hint of the room behind it.
const windowMat = (kind) => once(`win${kind}`, () => {
  const lit = kind !== "dark", glow = { warm: ["#ffcf8a", "#8a4a18"], cool: ["#dcebff", "#55708f"], dark: ["#000", "#000"] }[kind];
  const pane = (g, n, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(n * 0.13, n * 0.16, n * 0.74, n * 0.68, n * 0.13); g.fill(); };
  const map = canvasTex(128, (g, n) => { g.fillStyle = "#8d9095"; g.fillRect(0, 0, n, n); g.strokeStyle = "#4a4d52"; g.lineWidth = 5; g.strokeRect(2, 2, n - 4, n - 4); pane(g, n, "#07090c"); }, { repeat: false });
  const emissiveMap = lit && canvasTex(128, (g, n) => { g.fillStyle = "#000"; g.fillRect(0, 0, n, n); const d = g.createLinearGradient(0, n, 0, 0); d.addColorStop(0.1, glow[1]); d.addColorStop(0.8, glow[0]); pane(g, n, d); g.fillStyle = "rgba(30,15,5,.45)"; g.fillRect(n * 0.13, n * 0.68, n * 0.5, n * 0.16); }, { repeat: false });
  return std({ map, roughness: 0.4, metalness: 0.3, ...(lit ? { emissiveMap, emissive: 0xffffff, emissiveIntensity: 2.6 } : {}) });
});
// Farm glazing: racks of crops under sodium-white lamps, 8 m of glazing per tile.
const farmMat = () => once("farm", () => {
  const paint = (lit) => (g, n) => {
    g.fillStyle = lit ? "#1c1a10" : "#0b0f0c"; g.fillRect(0, 0, n, n); const r = rng(77);
    if (lit) for (let row = 0; row < 4; row++) { const y = row * n / 4; g.fillStyle = "#ffe9bd"; g.fillRect(0, y + 8, n, 14); const d = g.createLinearGradient(0, y + 22, 0, y + n / 4); d.addColorStop(0, "#a98b50"); d.addColorStop(1, "#2a2a12"); g.fillStyle = d; g.fillRect(0, y + 22, n, n / 4 - 22); for (let i = 0; i < 260; i++) { const h = 20 + r() * 50; g.fillStyle = `rgb(${40 + r() * 50},${52 + r() * 50},${14 + r() * 22})`; g.beginPath(); g.ellipse(r() * n, y + n / 4 - h * 0.45, 5 + r() * 9, h * 0.5, 0, 0, TAU); g.fill(); } }
    g.fillStyle = lit ? "#000" : "#a4a7ab"; for (let i = 0; i < 4; i++) g.fillRect(i * n / 4, 0, 14, n); g.fillRect(0, 0, n, 10); g.fillRect(0, n / 2, n, 8);
  };
  return std({ map: canvasTex(512, paint(false)), emissiveMap: canvasTex(512, paint(true)), emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.25, metalness: 0.3 });
});
// Surfaces inside the pool of the port floodlamps: the game adds no light there, so they carry their own.
const flood = (mat, k = 0.42) => once(`flood${mat.uuid},${k}`, () => { const m = mat.clone(); m.emissive.copy(mat.color).multiply(new THREE.Color(0xfff0dc)); m.emissiveMap = mat.map; m.emissiveIntensity = k; m.metalness *= 0.6; return m; });
const hazard = () => once("hazard", () => std({ roughness: 0.7, map: canvasTex(256, (g, n) => { g.fillStyle = "#c8921c"; g.fillRect(0, 0, n, n); g.fillStyle = "#15161a"; for (let i = -1; i < 3; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128 + 64, 0); g.lineTo(i * 128 + 192, n); g.lineTo(i * 128 + 128, n); g.fill(); } const r = rng(4); for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(110,110,112,${r() * 0.6})`; g.fillRect(r() * n, r() * n, 2 + r() * 12, 1 + r() * 4); } }) }));
// Container skin: v 0.5..1 long side, 0.25..0.5 roof, 0..0.25 door end. Tinted per instance.
const boxSkin = () => once("boxskin", () => {
  const paint = (bump) => (g, n) => {
    const r = rng(12), s = n / 1024; g.scale(s, s); g.fillStyle = bump ? "#888" : "#d2d2d0"; g.fillRect(0, 0, 1024, 1024);
    for (let x = 12; x < 1012; x += 20) { g.fillStyle = bump ? "#333" : "rgba(0,0,0,.24)"; g.fillRect(x, 20, 7, 472); g.fillStyle = bump ? "#eee" : "rgba(255,255,255,.22)"; g.fillRect(x + 9, 20, 5, 472); g.fillStyle = bump ? "#555" : "rgba(0,0,0,.16)"; g.fillRect(x, 520, 6, 240); }
    g.fillStyle = bump ? "#fff" : "#a5a5a3"; for (const [y, h] of [[0, 512], [512, 256], [768, 256]]) { g.fillRect(0, y, 1024, 16); g.fillRect(0, y + h - 18, 1024, 18); g.fillRect(0, y, 13, h); g.fillRect(1011, y, 13, h); }
    g.fillStyle = bump ? "#222" : "#333"; g.fillRect(508, 784, 8, 224); for (const x of [160, 330, 690, 860]) { g.fillStyle = bump ? "#fff" : "#8b8b8b"; g.fillRect(x, 780, 16, 230); g.fillStyle = bump ? "#fff" : "#444"; g.fillRect(x - 30, 900, 90, 12); }
    if (bump) return;
    g.fillStyle = "#f0efe9"; g.fillRect(690, 90, 230, 120); g.fillStyle = "#24262b"; g.font = "700 60px Arial"; g.fillText("SN 4417", 40, 120); g.font = "700 34px Arial"; g.fillText("JOVIAN FREIGHT", 700, 140); g.fillText("30 480 KG", 700, 188);
    for (let i = 0; i < 90; i++) { const x = r() * 1024, y = r() * 480, l = 30 + r() * 130, d = g.createLinearGradient(0, y, 0, y + l); d.addColorStop(0, `rgba(70,38,18,${0.1 + r() * 0.35})`); d.addColorStop(1, "rgba(70,38,18,0)"); g.fillStyle = d; g.fillRect(x, y, 3 + r() * 14, l); }
  };
  return std({ map: canvasTex(1024, paint(false)), bumpMap: canvasTex(512, paint(true), { srgb: false }), bumpScale: 3, metalness: 0.25, roughness: 0.75 });
});
const iceMat = () => once("ice", () => {
  const paint = (bump) => (g, n) => {
    const r = rng(90); g.fillStyle = bump ? "#808080" : "#75726d"; g.fillRect(0, 0, n, n);
    const blob = (x, y, s, c) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { if (x + ox + s < 0 || x + ox - s > n || y + oy + s < 0 || y + oy - s > n) continue; const d = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, s); d.addColorStop(0, c); d.addColorStop(1, c.replace(/[\d.]+\)$/, "0)")); g.fillStyle = d; g.fillRect(x + ox - s, y + oy - s, 2 * s, 2 * s); } };
    for (let i = 0; i < 170; i++) blob(r() * n, r() * n, 20 + r() * 130, r() < 0.55 ? `rgba(44,37,32,${0.15 + r() * 0.4})` : `rgba(190,202,212,${0.1 + r() * 0.34})`);
    for (let i = 0; i < 900; i++) { const x = r() * n, y = r() * n, s = 1.2 + r() ** 6 * 26; blob(x - s * 0.4, y - s * 0.4, s * 1.7, "rgba(230,236,240,.5)"); blob(x, y, s, "rgba(20,17,15,.85)"); }
  };
  return std({ map: canvasTex(1024, paint(false)), bumpMap: canvasTex(512, paint(true), { srgb: false }), bumpScale: 6, roughness: 0.95, metalness: 0 });
});

// ---- geometry helpers ----
// Sweep a closed [r, x] polygon around the X axis between two angles, with hard profile edges. UVs in metres / 4.
function sweep(prof, a0 = 0, a1 = TAU, n = 48) {
  const P = [], N = [], U = [], caps = a1 - a0 < TAU - 1e-4; let area = 0, run = 0;
  prof.forEach(([r, x], i) => { const [R, X] = prof[(i + 1) % prof.length]; area += r * X - R * x; });
  const s = Math.sign(area), at = (r, x, a) => [x, r * Math.cos(a), r * Math.sin(a)];
  const tri = (p, q, r, np, nq, nr, up, uq, ur) => { P.push(...p, ...q, ...r); N.push(...np, ...nq, ...nr); U.push(...up, ...uq, ...ur); };
  prof.forEach(([r, x], i) => {
    const [R, X] = prof[(i + 1) % prof.length], l = Math.hypot(R - r, X - x); if (l < 1e-6) return;
    const nr = s * (X - x) / l, nx = -s * (R - r) / l, rm = Math.max(r, R), v0 = run / 4, v1 = (run + l) / 4; run += l;
    for (let k = 0; k < n; k++) {
      const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 1) / n, na = [nx, nr * Math.cos(a), nr * Math.sin(a)], nb = [nx, nr * Math.cos(b), nr * Math.sin(b)], u0 = a * rm / 4, u1 = b * rm / 4;
      const A = at(r, x, a), B = at(R, X, a), C = at(R, X, b), D = at(r, x, b);
      if (s > 0) { tri(A, C, B, na, nb, na, [u0, v0], [u1, v1], [u0, v1]); tri(A, D, C, na, nb, nb, [u0, v0], [u1, v0], [u1, v1]); }
      else { tri(A, B, C, na, na, nb, [u0, v0], [u0, v1], [u1, v1]); tri(A, C, D, na, nb, nb, [u0, v0], [u1, v1], [u1, v0]); }
    }
  });
  if (caps) { const c = prof.reduce((q, [r, x]) => [q[0] + r / prof.length, q[1] + x / prof.length], [0, 0]); for (const [a, d] of [[a0, -1], [a1, 1]]) { const m = [0, -Math.sin(a) * d, Math.cos(a) * d]; prof.forEach(([r, x], i) => { const [R, X] = prof[(i + 1) % prof.length], p = at(r, x, a), q = at(R, X, a), o = at(...c, a), f = s * d > 0; tri(o, ...(f ? [p, q] : [q, p]), m, m, m, [c[1] / 4, c[0] / 4], ...(f ? [[x / 4, r / 4], [X / 4, R / 4]] : [[X / 4, R / 4], [x / 4, r / 4]])); }); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); return g;
}
const cx = (b, mat, rFore, rAft, len, x, y = 0, z = 0, seg = 32, open = false) => b.cyl(mat, rFore, rAft, len, V(x, y, z), ALONG, seg, open);
const hoop = (b, mat, R, r, x, y = 0, z = 0, seg = 64) => b.torus(mat, R, r, V(x, y, z), FACE_X, seg);
// Lettering bent round a drum of radius `r` lying along X at `angle` about X (0 = +Y), reading correctly from outside.
function sign(b, text, w, h, r, places, opts = {}) {
  const mat = decal(text, w, h, opts).material;
  for (const [x, y, z, angle, roll = 0] of places) {
    const ball = opts.ball, g = new THREE.PlaneGeometry(w, h, ball ? 10 : 1, r ? 6 : 1); if (ball) { const p = g.attributes.position, n = g.attributes.normal, v = V(); for (let i = 0; i < p.count; i++) { const X = p.getX(i) + ball, Y = p.getY(i); v.set(X, Y, Math.sqrt(r * r - X * X - Y * Y)); p.setXYZ(i, v.x, v.y, v.z - r); v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } } else if (r) { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const a = p.getY(i) / r; p.setXYZ(i, p.getX(i), Math.sin(a) * r, Math.cos(a) * r - r); n.setXYZ(i, 0, Math.sin(a), Math.cos(a)); } }
    b.at(V(x, y, z), [angle - PI / 2, 0, 0], () => b.add(mat, g, V(0, 0, r || 0), roll ? [0, 0, roll] : [0, 0, 0]));
  }
}
function instances(geo, mat, list, colors) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color(); list.forEach((x, i) => { m.setMatrixAt(i, x); if (colors) m.setColorAt(i, c.set(colors[i])); });
  m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m;
}
const mat4 = (p, rot = [0, 0, 0], s = V(1, 1, 1)) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), s);
const single = (fn) => { const b = new Builder(); fn(b); return b.done().children[0].geometry; };
const ladder = (b, mat, a, len, w = 0.5) => { for (const s of [-1, 1]) b.bar(mat, V(a.x + s * w / 2, a.y, a.z), V(a.x + s * w / 2, a.y + len, a.z), 0.03, 5); for (let y = 0.15; y < len; y += 0.32) b.bar(mat, V(a.x - w / 2, a.y + y, a.z), V(a.x + w / 2, a.y + y, a.z), 0.018, 4); };
const skinned = () => once("skinned", () => {
  const g = new THREE.BoxGeometry(12, 2.9, 2.9), u = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < u.count; i++) { const end = Math.abs(n.getX(i)) > 0.5, roof = Math.abs(n.getY(i)) > 0.5; u.setY(i, end ? u.getY(i) * 0.25 : roof ? 0.25 + u.getY(i) * 0.25 : 0.5 + u.getY(i) * 0.5); }
  return g;
});

// ---- habitat wheel: spins about X, rim floor at r = 110 ----
const RIM = 110, SPIN = Math.sqrt(0.4 * 9.81 / RIM);
function wheelParts() {
  const b = new Builder(), r = rng(2210), wins = { warm: [], cool: [], dark: [] }, N = 36, step = TAU / N;
  const white = plate(0xe4e1d8, 1), tan = plate(0xb5a288, 2), grey = plate(0x8f959b, 1), dark = plate(0x55595f, 7), truss = M.truss(), metal = truss, silver = M.silver();
  const box = (h, w) => [[RIM, -w + 2], [RIM, w - 2], [RIM - 2, w], [RIM - h + 2.2, w], [RIM - h, w - 2.8], [RIM - h, -w + 2.8], [RIM - h + 2.2, -w], [RIM - 2, -w]];
  // The pressure tunnel that runs right round, seen in the joints and through the module under repair.
  b.add(dark, sweep(box(10, 7.8).map(([q, x]) => [q - 0.9, x]), 0, TAU, 72));
  for (const x of [-5.4, -4.2, 5]) hoop(b, metal, RIM + 0.45, x === 5 ? 0.42 : 0.24, x, 0, 0, 108);
  for (const x of [-9.4, 9.4]) hoop(b, truss, RIM - 8.6, 0.12, x, 0, 0, 108);
  for (let i = 0; i < N; i++) {
    const a0 = (i + 0.03) * step, a1 = (i + 0.97) * step, am = (i + 0.5) * step, kind = i === 7 ? "bare" : i === 25 ? "ballast" : [3, 14, 30].includes(i) ? "wide" : [10, 19, 20].includes(i) ? "tan" : [16, 33].includes(i) ? "grey" : "std";
    if (kind === "bare") { // plating stripped off for a rebuild
      for (const q of [RIM + 0.1, RIM - 11]) for (const x of [-8.6, 0, 8.6]) for (let k = 0; k < 4; k++) { const p = (j) => V(x, q * Math.cos(a0 + (a1 - a0) * j / 4), q * Math.sin(a0 + (a1 - a0) * j / 4)); b.bar(truss, p(k), p(k + 1), 0.16); }
      for (let k = 0; k <= 4; k++) b.at(V(), [a0 + (a1 - a0) * k / 4, 0, 0], () => { for (const x of [-8.6, 8.6]) b.bar(truss, V(x, RIM, 0), V(x, RIM - 11, 0), 0.16); for (const q of [RIM, RIM - 11]) b.bar(truss, V(-8.6, q, 0), V(8.6, q, 0), 0.16); });
      b.at(V(), [am, 0, 0], () => { b.box(M.paint(ACCENT), 0.25, 5, 6.5, V(8.9, RIM - 3.5, -3)); b.box(silver, 0.25, 6, 5, V(-8.2, RIM - 5, 3)); b.box(M.paint(ACCENT), 3, 1.6, 3, V(-2, RIM - 12, 4)); });
      continue;
    }
    const W = kind === "wide" ? 11.4 : 9, H = kind === "wide" ? 14 : 11.5, skin = { tan, grey, ballast: grey, wide: white, std: white }[kind];
    b.add(skin, sweep(box(H, W), a0, a1, 2));
    for (const e of [a0 + 0.004, a1 - 0.004]) b.add(kind === "tan" ? dark : grey, sweep([[RIM + 0.25, -W - 0.2], [RIM + 0.25, W + 0.2], [RIM - H - 0.2, W + 0.2], [RIM - H - 0.2, -W - 0.2]], e - 0.004, e + 0.004, 1));
    // Decks: rows of windows on both side walls, three storeys, with a band below each.
    const rows = kind === "ballast" ? [] : kind === "wide" ? [2.9, 6, 9.1] : [3, 5.9, 8.6];
    for (const s of [-1, 1]) {
      for (const [k, d] of rows.entries()) {
        b.add(dark, sweep([[RIM - d - 0.75, s * (W + 0.02)], [RIM - d - 0.75, s * (W + 0.12)], [RIM - d - 0.9, s * (W + 0.12)], [RIM - d - 0.9, s * (W + 0.02)]], a0 + 0.012, a1 - 0.012, 2));
        for (let j = 0; j < 8; j++) { if (r() < 0.12 || (k === 0 && j === 3)) continue; const q = r(), a = a0 + 0.018 + (a1 - a0 - 0.036) * (j + 0.5) / 8, half = (a1 - a0) / 4, off = Math.abs((a - a0) % (2 * half) - half), rr = (RIM - d) * Math.cos(half) / Math.cos(off); wins[q < 0.62 ? "warm" : q < 0.78 ? "cool" : "dark"].push(new THREE.Matrix4().makeRotationX(a).multiply(mat4(V(s * (W + 0.07), rr, 0), [0, s * PI / 2, 0], V(1.35, 0.95, 1)))); }
      }
      b.at(V(), [am, 0, 0], () => { // crew hatch, handrails and boxes on the wall
        const w = s * (W + 0.1); if (rows.length) { b.box(dark, 0.3, 2.2, 1.3, V(w, RIM - 2.95, -1.2)); b.box(metal, 0.5, 0.12, 1.5, V(w, RIM - 1.75, -1.2)); }
        if (r() < 0.7) b.box(r() < 0.3 ? tan : grey, 0.5 + r() * 0.6, 1 + r() * 1.4, 1.5 + r() * 3, V(w, RIM - 7.4 - r() * 0.3, (r() - 0.5) * 12));
      });
    }
    b.at(V(), [am, 0, 0], () => {
      const top = RIM - H, spoke = i % 6 === 0;
      if (kind === "ballast") { for (const x of [-5, 0, 5]) b.cyl(silver, 2.1, 2.1, 15, V(x, top - 1.5, 0), [PI / 2, 0, 0], 20); }
      else if (!spoke) { // roof: air handlers, skylights, tanks
        if (i % 3 === 1) { b.box(dark, 6, 0.5, 11, V(0, top - 0.25, 0)); b.box(farmMat(), 5.4, 0.5, 10.4, V(0, top - 0.4, 0)); }
        else { b.box(grey, 3 + r() * 2, 1.6, 3.5, V(-2 + r() * 2, top - 0.6, -4)); b.cyl(dark, 0.9, 0.9, 0.8, V(-1.5, top - 1.6, -4)); b.cyl(silver, 0.9, 0.9, 6, V(3, top - 0.8, 3), [PI / 2, 0, 0], 14); b.box(dark, 2, 0.9, 5, V(-3, top - 0.4, 3.4)); }
        for (const x of [-5.6, 5.6]) b.bar(truss, V(x, top - 1, -9), V(x, top - 1, 9), 0.06, 4);
      }
      // Belly: stand-off bumper plates against dust, a few replaced or lost.
      for (const z of [-6, 0, 6]) if (r() < 0.9) b.box(r() < 0.16 ? tan : r() < 0.3 ? dark : grey, 7, 0.16, 5.3, V(0.4, RIM + 0.75, z), [z / RIM, 0, 0]);
      if (r() < 0.35) b.box([tan, dark, tan][Math.floor(r() * 3)], 0.12, 2.4 + r() * 2, 2.5 + r() * 3, V(W + 0.1, RIM - 7, (r() - 0.5) * 9));
      
    });
  }
  // Spokes: a square lift tower with an inspection ladderway, guyed to its neighbours.
  for (let i = 0; i < 6; i++) b.at(V(), [(i * 6 + 0.5) * step, 0, 0], () => {
    const L = RIM - 11.5 - 11; b.cyl(white, 1.9, 1.9, L, V(0, 11 + L / 2, 0), [0, 0, 0], 20);
    b.truss(truss, V(0, 11, 0), V(0, 98, 0), 5.4, 0.17, 5.4);
    b.box(dark, 0.5, L - 4, 1.2, V(2, 11 + L / 2, 0)); b.box(dark, 0.5, L - 4, 0.8, V(-2, 11 + L / 2, 0.5)); b.pipe(metal, [V(1.2, 12, 2), V(1.2, 97, 2)], 0.22, 2);
    b.cyl(grey, 5.4, 4, 5, V(0, 96.2, 0), [0, 0, 0], 12); b.cyl(grey, 3.4, 4.6, 5, V(0, 13, 0), [0, 0, 0], 12);
    const lift = 30 + (i * 37) % 52; b.box(M.paint(ACCENT), 3, 4.2, 3, V(3.4, lift, 0)); for (const z of [-0.8, 0.8]) wins.warm.push(new THREE.Matrix4().makeRotationX((i * 6 + 0.5) * step).multiply(mat4(V(4.93, lift + 0.7, z), [0, PI / 2, 0], V(1.2, 1.2, 1))));
    for (let y = 22; y < 94; y += 9) wins[i % 2 ? "warm" : "cool"].push(new THREE.Matrix4().makeRotationX((i * 6 + 0.5) * step).multiply(mat4(V(0, y, 1.93), [0, 0, 0], V(0.8, 0.8, 1))));
    for (const s of [-1, 1]) for (const x of [-4, 4]) b.bar(metal, V(x * 0.9, 13, s * 2), V(x, 97.6 * Math.cos(PI / 6 * 0.8), s * 97.6 * Math.sin(PI / 6 * 0.8)), 0.07, 4);
  });
  // Hub: bearing drum round the static core.
  b.add(white, sweep([[8.2, -12], [11.5, -10.5], [11.5, 10.5], [8.2, 12], [7.6, 12], [7.6, -12]], 0, TAU, 48));
  for (const x of [-10.5, -4, 4, 10.5]) b.add(x * x > 50 ? dark : grey, sweep([[11.9, x - 0.5], [11.9, x + 0.5], [11, x + 0.5], [11, x - 0.5]], 0, TAU, 48));
  for (let i = 0; i < 12; i++) b.at(V(), [i * TAU / 12 + 0.35, 0, 0], () => { b.box(i % 3 ? grey : dark, 3, 1.4, 2.4, V(i % 2 ? 7.2 : -7.2, 11.9, 0)); b.box(M.paint(ACCENT), 0.7, 0.12, 0.35, V(i % 2 ? 7.2 : -7.2, 12.62, 0)); });
  return { b, wins };
}

// ---- docking port: built facing local +Y with the mating face at y = 0, then turned to face -Y ----
function port(b, group, lamps) {
  const white = flood(M.hull(0xe6e3da)), metal = flood(M.metal(), 0.22), dark = flood(M.dark(), 0.4), black = M.black(), truss = flood(M.truss(), 0.2), yellow = flood(M.paint(ACCENT), 0.4), sheet = flood(M.paint(0xf4f4f0), 0.7), lampW = M.lamp(0xfff0d8, 7), UP = [0, 0, PI / 2];
  const toWorld = (p) => V(p.x, -30 - p.y, -p.z);
  b.at(V(0, -30, 0), [PI, 0, 0], () => {
    const rev = (mat, prof, n = 64) => b.add(mat, sweep(prof, 0, TAU, n), V(), UP);
    // Mating ring: outer flange with 12 latches, seal grooves, tunnel and hatch.
    rev(metal, [[1.02, 0], [0.99, 0], [0.99, -0.02], [0.96, -0.02], [0.96, 0], [0.8, 0], [0.76, -0.05], [0.76, -0.9], [1.3, -0.9], [1.3, -0.22], [1.24, -0.16], [1.14, -0.16], [1.14, 0], [1.08, 0], [1.08, -0.02], [1.02, -0.02]], 72);
    rev(black, [[1.075, -0.012], [1.025, -0.012], [1.025, -0.05], [1.075, -0.05]], 72);
    for (let i = 0; i < 12; i++) b.at(V(), [0, i * TAU / 12, 0], () => { b.box(dark, 0.09, 0.14, 0.2, V(1.2, -0.12, 0)); b.box(metal, 0.05, 0.05, 0.1, V(1.17, -0.04, 0)); b.cyl(metal, 0.028, 0.028, 0.06, V(1.27, -0.2, 0.17), [0, 0, 0], 8); b.box(white, 0.16, 0.22, 0.12, V(1.36, -0.5, 0.12)); });
    b.cyl(dark, 0.75, 0.75, 0.06, V(0, -0.55, 0), [0, 0, 0], 40); b.cyl(white, 0.68, 0.7, 0.1, V(0, -0.5, 0), [0, 0, 0], 40); rev(metal, [[0.24, -0.4], [0.16, -0.4], [0.16, -0.5], [0.24, -0.5]], 28); b.cyl(M.lamp(0xffd9a0, 1.6), 0.16, 0.16, 0.02, V(0, -0.44, 0), [0, 0, 0], 20);
    for (let i = 0; i < 6; i++) b.at(V(), [0, i * TAU / 6 + 0.3, 0], () => b.box(metal, 0.26, 0.05, 0.05, V(0.46, -0.43, 0))); b.torus(yellow, 0.36, 0.02, V(0, -0.36, 0), [PI / 2, 0, 0], 28);
    // Tunnel, neck and the insulated trunk down to the spine.
    rev(white, [[1.42, -0.9], [1.95, -1.7], [1.95, -2.6], [1.2, -2.6], [1.2, -0.9]], 48);
    rev(flood(M.gold(), 0.25), [[1.9, -2.6], [1.9, -4.7], [1.2, -4.7], [1.2, -2.6]], 48);
    b.cyl(white, 2.2, 2.2, 7.6, V(0, -8.7, 0), [0, 0, 0], 48); b.cyl(white, 2.2, 4.2, 5, V(0, -15, 0), [0, 0, 0], 48); b.cyl(flood(plate(0xb5a288, 2), 0.14), 4.2, 4.2, 6, V(0, -20.5, 0), [0, 0, 0], 40);
    for (const y of [-2.6, -4.7, -7.4, -10, -12.5]) rev(y === -7.4 ? dark : metal, [[y === -2.6 ? 2.05 : 2.32, y], [y === -2.6 ? 2.05 : 2.32, y - 0.18], [1.8, y - 0.18], [1.8, y]], 48);
    rev(lampW, [[1.5, -0.98], [1.54, -1.06], [1.46, -1.06]], 48);
    for (let i = 0; i < 8; i++) b.at(V(), [0, i * TAU / 8 + 0.2, 0], () => { // propellant, water and power quick-disconnects
      b.box(i % 2 ? dark : white, 0.34, 0.5, 0.42, V(1.98, -1.95, 0)); b.cyl(i % 2 ? metal : yellow, 0.09, 0.11, 0.26, V(2, -1.58, 0), [0, 0, 0], 14); b.pipe(i % 3 ? metal : black, [V(2.1, -2.1, 0.1), V(2.35, -2.7, 0.14), V(2.36, -4, 0.16), V(2.42, -5.2, 0.16)], 0.06, 14);
      b.pipe(metal, [V(2.32, -5.4, 0.4), V(2.32, -12.4, 0.4), V(4.35, -17.4, 0.4), V(4.35, -21, 0.4)], 0.07 + (i % 3) * 0.03, 12);
      for (let y = -6.3; y > -12; y -= 1.9) { b.bar(yellow, V(2.42, y, -0.5), V(2.42, y - 1.2, -0.5), 0.025, 6); for (const d of [0, 1.2]) b.bar(yellow, V(2.18, y - d, -0.5), V(2.42, y - d, -0.5), 0.022, 5); }
    });
    // Docking targets: white plate, black cross, and a raised cross that lines up only when you are square on.
    for (const s of [1, -1]) b.at(V(0, -0.5, s * 1.98), [0, 0, 0], () => {
      b.box(dark, 0.12, 1.2, 0.12, V(0, -0.65, 0)); b.box(sheet, 0.8, 0.05, 0.8); b.box(black, 0.7, 0.012, 0.045, V(0, 0.031, 0)); b.box(black, 0.045, 0.012, 0.7, V(0, 0.031, 0)); for (const q of [-1, 1]) { b.box(black, 0.8, 0.054, 0.03, V(0, 0, q * 0.39)); b.box(black, 0.03, 0.054, 0.8, V(q * 0.39, 0, 0)); }
      b.torus(black, 0.24, 0.012, V(0, 0.03, 0), [PI / 2, 0, 0], 32); b.cyl(metal, 0.012, 0.012, 0.26, V(0, 0.15, 0), [0, 0, 0], 8); b.box(sheet, 0.3, 0.02, 0.04, V(0, 0.28, 0)); b.box(sheet, 0.04, 0.02, 0.3, V(0, 0.28, 0));
      for (const x of [-0.55, 0.55]) { b.box(dark, 0.16, 0.14, 0.16, V(x, -0.02, 0)); b.cyl(lampW, 0.055, 0.055, 0.03, V(x, 0.06, 0), [0, 0, 0], 12); }
    });
    // Approach collar: a grated work platform set well back from the face, hazard-striped at the edge.
    const PY = -5.4; for (const q of [2.7, 3.4, 4.1, 4.8, 5.5, 6.2]) b.torus(truss, q, 0.045, V(0, PY, 0), [PI / 2, 0, 0], 48);
    for (let i = 0; i < 48; i++) b.at(V(0, PY, 0), [0, i * TAU / 48, 0], () => b.box(i % 6 ? truss : yellow, 4.2, i % 6 ? 0.1 : 0.3, i % 6 ? 0.04 : 0.16, V(4.35, i % 6 ? -0.05 : -0.18, 0)));
    b.add(flood(hazard(), 0.4), sweep([[6.62, PY + 0.12], [6.62, PY - 0.42], [6.4, PY - 0.42], [6.4, PY + 0.12]], 0, TAU, 60), V(), UP);
    for (let i = 0; i < 24; i++) b.at(V(0, PY, 0), [0, (i + 0.5) * TAU / 24, 0], () => { b.bar(yellow, V(6.5, 0, 0), V(6.5, 1.1, 0), 0.028, 6); if (i % 3 === 0) b.bar(truss, V(6.2, -0.3, 0), V(2.3, -4.6, 0), 0.09); });
    for (const h of [0.55, 1.1]) b.torus(yellow, 6.5, 0.026, V(0, PY + h, 0), [PI / 2, 0, 0], 48);
    b.at(V(), [0, 0.65, 0], () => ladder(b, truss, V(0, -12.6, 2.5), 7.2)); b.at(V(), [0, -2.4, 0], () => { b.box(white, 1.5, 1.3, 0.9, V(0, PY + 0.65, 3.4)); b.box(dark, 1.1, 0.7, 0.05, V(0, PY + 0.75, 3.87)); b.cyl(M.silver(), 0.35, 0.35, 1.5, V(1.6, PY + 0.75, 3.3), [0, 0, 0], 16); b.cyl(M.silver(), 0.35, 0.35, 1.5, V(2.4, PY + 0.75, 3.1), [0, 0, 0], 16); });
    // Eight floodlamps on yokes round the collar, tipped inward at the ring.
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; b.at(V(0, PY, 0), [0, -a, 0], () => { b.bar(truss, V(6.6, -0.1, 0), V(7.5, 0.6, 0), 0.07); b.at(V(7.5, 0.85, 0), [0, 0, 0.5], () => { b.box(dark, 0.7, 0.35, 0.8); b.box(metal, 0.78, 0.06, 0.88, V(0, 0.18, 0)); b.box(lampW, 0.58, 0.05, 0.68, V(0, 0.2, 0)); for (const z of [-0.2, 0, 0.2]) b.box(metal, 0.6, 0.2, 0.05, V(0, -0.26, z)); }); }); if (i % 2) lamps.push({ pos: toWorld(V(7.4 * Math.cos(a), PY + 1.1, 7.4 * Math.sin(a))), color: 0xfff0d8 }); }
    // Four approach-light arms: white lead-in lights, a coloured light at each tip.
    const tips = [0x10ff48, 0xffffff, 0xff1a0c, 0xffffff]; for (let i = 0; i < 4; i++) { const a = i * TAU / 4; b.at(V(0, PY - 0.5, 0), [0, -a, 0], () => { b.truss(truss, V(6.6, 0, 0), V(17, 0, 0), 0.8, 0.05, 0.8); b.bar(truss, V(12, -0.4, 0), V(2.4, -6.4, 0), 0.08); for (let k = 0; k < 6; k++) { b.box(dark, 0.4, 0.18, 0.4, V(7.8 + k * 1.75, 0.5, 0)); b.cyl(k % 2 ? lampW : M.lamp(0xff9020, 3), 0.13, 0.15, 0.1, V(7.8 + k * 1.75, 0.63, 0), [0, 0, 0], 12); } b.box(dark, 0.7, 0.7, 0.7, V(17.2, 0.1, 0)); b.sphere((tips[i] === 0xffffff ? lampW : M.lamp(tips[i], 1.6)), 0.24, V(17.2, 0.55, 0), [1, 1, 1], 12); }); lamps.push({ pos: toWorld(V(17.2 * Math.cos(a), PY + 0.05, 17.2 * Math.sin(a))), color: tips[i], blink: 1.6 }); }
    // Docking control cab, windows canted toward the ring.
    b.at(V(4.3, -11.2, 0), [0, 0, -0.35], () => { b.box(white, 4, 3.4, 4.6); b.box(dark, 4.15, 0.25, 4.75, V(0, 1.55, 0)); b.box(dark, 4.15, 0.25, 4.75, V(0, -1.4, 0)); for (const z of [-1.45, 0, 1.45]) { b.box(dark, 2.6, 0.12, 1.24, V(0.2, 1.72, z)); b.box(M.lamp(0xffd9a0, 1.6), 2.3, 0.1, 1, V(0.2, 1.76, z)); b.box(dark, 0.12, 1.1, 1.24, V(2.02, 0.5, z)); b.box(M.lamp(0xffd9a0, 1.6), 0.1, 0.9, 1, V(2.06, 0.5, z)); } b.box(M.gold(), 3, 1.6, 0.25, V(0, -0.2, 2.36)); b.bar(truss, V(1.2, 1.6, 2), V(1.2, 3.4, 2), 0.04); b.cyl(metal, 0.45, 0.1, 0.25, V(1.2, 3.4, 2), [0.5, 0, 0], 16); });
    // Cargo arm, folded back along the trunk.
    b.at(V(-3.6, -10.5, 1.4), [0, 0.5, 0], () => { const p = [V(0, -4, 0), V(0, -1.4, 0), V(-3.6, 1.6, 0), V(-9.5, -2.8, 0), V(-10.4, -3.9, 0)]; b.cyl(white, 1, 1.3, 1.6, V(0.4, -4.4, 0)); b.box(white, 3, 1, 1.4, V(1.4, -4.6, 0)); for (let i = 0; i < 4; i++) { b.bar(i === 0 ? white : white, p[i], p[i + 1], i < 3 ? 0.3 : 0.2, 14); b.sphere(dark, 0.46, p[i + 1], [1, 1, 1], 16); b.cyl(yellow, 0.36, 0.36, 1, p[i + 1], [PI / 2, 0, 0], 16); } b.pipe(black, [V(0.3, -2, 0.35), V(-1.4, 0.6, 0.4), V(-3.6, 2.2, 0.35), V(-6, 0.4, 0.4), V(-9.3, -2.2, 0.35)], 0.05, 24); for (const z of [-0.25, 0.25]) b.box(metal, 0.12, 0.7, 0.14, V(-10.6, -4.4, z)); });
  });
  const post = (text, w, h, y, a, opts) => { const m = decal(text, w, h, opts); const g = new THREE.CylinderGeometry(2.225, 2.225, h, 16, 1, true, a - w / 2.225 / 2, w / 2.225); b.add(m.material, g, V(0, y, 0)); };
  post("PORT 1", 2.4, 0.75, -23.8, 0.45, { color: "#23262b" }); post("PORT 1", 2.4, 0.75, -23.8, 0.45 + PI, { color: "#23262b" }); post("CAUTION  THRUSTERS OFF INSIDE 20 M", 3, 0.26, -23.1, 0.45, { color: "#a3281c" });
}

// ---- the ship ----
export function transport() {
  const group = new THREE.Group(), b = new Builder(), r = rng(1610), lamps = [], rad = radiatorMat(0xf2f1ec), radHot = radiatorMat(0x9b9da0), radOld = radiatorMat(0xa08c70);
  const white = plate(0xe4e1d8, 1), tan = plate(0xb5a288, 2), grey = plate(0x8f959b, 1), dark = plate(0x34373c, 7), truss = M.truss(), metal = M.metal(), copper = M.paint(0x7a4a35), yellow = M.paint(ACCENT);
  const patches = [tan, grey, copper, dark, white];
  // Spine: square lattice with a pressurised tunnel, pipe runs and boxes inside it.
  for (const [a, c] of [[-292, -14], [14, 48], [136, 400]]) {
    b.truss(truss, V(a, 0, 0), V(c, 0, 0), 14, 0.42, 14); cx(b, grey, 2.4, 2.4, c - a, (a + c) / 2, 0, 0, 20, true);
    for (const [y, z, q, mt] of [[4, 3, 0.55, metal], [4, -3, 0.35, metal], [-4, 3.4, 0.7, M.silver()], [-4, -3, 0.45, copper], [0, 5, 0.3, metal], [-5, 0, 0.3, yellow]]) cx(b, mt, q, q, c - a, (a + c) / 2, y, z, 10, true);
    for (let x = a + 7; x < c; x += 14) { cx(b, dark, 3, 3, 0.8, x, 0, 0, 20); for (let k = 0; k < 4; k++) if (r() < 0.75) { const s = [[6, 0], [-6, 0], [0, 6], [0, -6]][k]; b.box(patches[Math.floor(r() * 5)], 3 + r() * 6, k < 2 ? 1.2 + r() : 2 + r() * 3, k < 2 ? 2 + r() * 4 : 1.2 + r(), V(x + (r() - 0.5) * 3, s[0], s[1])); } }
  }
  // Core through the wheels, with bearing collars.
  cx(b, white, 7, 7, 92, 92, 0, 0, 40); for (const x of [47, 57.4, 86.6, 97.4, 126.6, 137]) b.add(x === 47 || x === 137 ? tan : dark, sweep([[9.4, x - 1], [9.4, x + 1], [6.8, x + 1.4], [6.8, x - 1.4]], 0, TAU, 40));
  for (const x of [48, 136]) for (const y of [-7, 7]) for (const z of [-7, 7]) b.box(dark, 3, 2.4, 2.4, V(x, y, z));
  for (let i = 0; i < 8; i++) b.at(V(92, 0, 0), [i * TAU / 8, 0, 0], () => { b.box(i % 3 ? grey : copper, 7, 1, 2.4, V(0, 7.2, 0)); });

  // Docking node: a crossing of pressure hulls, with airlocks top and sides.
  cx(b, white, 8, 8, 22, 0, 0, 0, 48); for (const x of [-11, 11]) { b.add(dark, sweep([[8.6, x - 0.6], [8.6, x + 0.6], [6, x + Math.sign(x) * 3], [6, x - 0.6]], 0, TAU, 48)); for (const y of [-7, 7]) for (const z of [-7, 7]) b.bar(truss, V(x + Math.sign(x) * 3, y, z), V(x, y * 0.82, z * 0.82), 0.45, 8); }
  for (const x of [-7, -2.5, 2.5, 7]) hoop(b, metal, 8.05, 0.14, x);
  for (const s of [-1, 1]) { b.cyl(tan, 3.2, 3.6, 6, V(3, 0, s * 9.8), [s * PI / 2, 0, 0], 32); b.cyl(dark, 2.4, 3.2, 1.6, V(3, 0, s * 13.6), [s * PI / 2, 0, 0], 32); b.cyl(metal, 1.3, 1.3, 1.2, V(3, 0, s * 14.8), [s * PI / 2, 0, 0], 32); b.box(yellow, 1.2, 2.4, 0.2, V(-5, 0.4, s * 8.02)); }
  for (let i = 0; i < 16; i++) b.at(V(), [i * TAU / 16 + 0.2, 0, 0], () => { if (Math.cos(i * TAU / 16 + 0.2) < -0.75) return; b.box(patches[i % 5], 2.4, 0.5 + r() * 0.7, 2, V(-4.6 + (i % 3), 8.1, 0)); });
  port(b, group, lamps); const wins = { warm: [], cool: [], dark: [] };
  for (const x of [-9, -8, 5, 6, 9]) for (let i = 0; i < 14; i++) { const a = i * TAU / 14 + 0.1; if (Math.cos(a) < -0.6 || r() < 0.35) continue; wins[r() < 0.7 ? "warm" : "cool"].push(new THREE.Matrix4().makeRotationX(a).multiply(mat4(V(x, 8.06, 0), [-PI / 2, 0, 0], V(0.8, 1, 1)))); }
  for (let i = 0; i < 6; i++) for (let k = 0; k < 5; k++) if (r() < 0.8) wins.warm.push(new THREE.Matrix4().makeRotationX(i * TAU / 6 + 0.2).multiply(mat4(V(88 + k * 2, 7.05, 0), [-PI / 2, 0, 0], V(0.8, 1, 1))));
  // High-gain dish and mast farm on the back of the node.
  b.truss(truss, V(0, 7, 0), V(0, 34, 0), 3, 0.14, 3); b.sphere(dark, 1.7, V(0, 35, 0), [1, 1, 1], 20); b.at(V(0, 35, 0), [0.5, 0, -0.7], () => b.at(V(0, 5.8, 0), [0, 0, 0], () => { const pts = []; for (let i = 0; i <= 12; i++) pts.push([13 * i / 12, 4.2 * (i / 12) ** 2]); b.lathe(rad, pts, V(), [0, 0, 0], 48); b.torus(metal, 13, 0.18, V(0, 4.2, 0), [PI / 2, 0, 0], 48); for (let i = 0; i < 12; i++) b.at(V(), [0, i * TAU / 12, 0], () => { b.bar(truss, V(3, -0.4, 0), V(12.6, 3.7, 0), 0.12, 5); b.bar(truss, V(1.2, -3, 0), V(8, 1.4, 0), 0.1, 5); if (i % 4 === 0) b.bar(truss, V(9, 2, 0), V(0.5, 10, 0), 0.1, 5); }); b.cyl(dark, 1.2, 0.5, 1.4, V(0, 10, 0), [0, 0, 0], 16); b.cyl(white, 1.5, 2, 5, V(0, -3, 0), [0, 0, 0], 20); }));
  for (const [x, h, z] of [[-9, 16, 3], [8, 12, -4], [9, 20, 3]]) { b.bar(metal, V(x, 6, z), V(x, 6 + h, z), 0.1, 6); b.bar(metal, V(x - 1.5, 3 + h, z), V(x + 1.5, 3 + h, z), 0.06, 4); lamps.push({ pos: V(x, 6.3 + h, z), color: 0xff3020, blink: 2.4 }); b.sphere(M.lamp(0xff1a0c, 1.6), 0.25, V(x, 6.2 + h, z), [1, 1, 1], 8); }

  // Cargo: 18 bays, four racks round the spine, up to four deep.
  const frame = single((q) => { for (const z of [-6.8, -3.4, 0, 3.4, 6.8]) q.box(truss, 0.34, 14.2, 0.26, V(0, 14.4, z)); for (let k = 0; k <= 4; k++) q.box(truss, 0.4, 0.26, 13.8, V(0, 7.9 + k * 3.4, 0)); q.bar(truss, V(0, 7, -6.8), V(0, 21.4, 6.8), 0.13, 4); q.bar(truss, V(0, 7, 6.8), V(0, 21.4, -6.8), 0.13, 4); for (const z of [-6.8, 6.8]) for (const y of [7.9, 21.5]) q.box(truss, 14, 0.24, 0.24, V(7, y, z)); });
  const frames = [], boxes = [], tints = [], tanks = [], tankTints = [], palette = [0x8e3b2a, 0xa35f2c, 0x8a8f92, 0xc9c4b6, 0x3f5a6e, 0x55664a, 0xb3a079, 0x6b2f2a, 0x777f86, 0xd8d5cb];
  const swap = new THREE.Matrix4().makeRotationX(0);
  const load = (x, y, z, m = swap) => { const p = m.clone().multiply(mat4(V(x, y, z), [0, r() < 0.5 ? PI : 0, 0])); if (r() < 0.17) { tanks.push(p); tankTints.push([0xe9e6dc, 0xcfd2d4, 0xb58a4a][Math.floor(r() * 3)]); } else { boxes.push(p); tints.push(new THREE.Color(palette[Math.floor(r() ** 1.3 * 10)]).multiplyScalar(0.7 + r() * 0.5)); } };
  for (let bay = 0; bay < 18; bay++) for (let s = 0; s < 4; s++) {
    const m = new THREE.Matrix4().makeRotationX(s * PI / 2), x = 140 + bay * 14, fill = (bay * 7 + s * 5) % 23 === 0 ? 0 : (bay * 5 + s * 3) % 11 === 0 ? 0.35 : 0.93;
    frames.push(m.clone().multiply(mat4(V(x, 0, 0)))); if (bay === 17) frames.push(m.clone().multiply(mat4(V(x + 14, 0, 0), [0, PI, 0])));
    for (let c = 0; c < 4; c++) { const depth = fill === 0 ? 0 : 3 + (r() < 0.45 ? 1 : 0) - (r() > fill ? 2 : 0); for (let k = 0; k < depth; k++) load(x + 7, 9.6 + k * 3.4, -5.1 + c * 3.4, m); }
  }
  // Transfer rail from the racks past the wheels' core to the node, with boxes waiting on it.
  for (const z of [-1.4, 1.4]) b.box(metal, 32, 0.3, 0.3, V(31, -7.6, z)); for (const x of [20, 33.4]) load(x + 3, -9.3, 0);
  group.add(instances(frame, truss, frames), instances(skinned(), boxSkin(), boxes, tints));
  const tankBody = single((q) => { q.cyl(M.paint(0xffffff), 1.32, 1.32, 9.8, V(), ALONG, 16, true); for (const s of [-1, 1]) q.add(M.paint(0xffffff), new THREE.SphereGeometry(1.32, 16, 4, 0, TAU, 0, PI / 2), V(s * 4.9, 0, 0), [0, 0, -s * PI / 2], [1, 0.6, 1]); });
  const tankFrame = single((q) => { for (const y of [-1.38, 1.38]) for (const z of [-1.38, 1.38]) q.box(metal, 12, 0.16, 0.16, V(0, y, z)); for (const x of [-5.9, 5.9]) for (const s of [-1.38, 1.38]) { q.box(metal, 0.2, 2.9, 0.18, V(x, 0, s)); q.box(metal, 0.2, 0.18, 2.9, V(x, s, 0)); } });
  group.add(instances(tankBody, once("tankwhite", () => std({ ...{ color: 0xffffff }, metalness: 0.3, roughness: 0.45 })), tanks, tankTints), instances(tankFrame, metal, tanks));

  // Dust shield: dirty ice and regolith frozen on to a plate, cratered by a few centuries of grit.
  { const R = 47, X0 = 412, n = 96, m = 26, q = rng(5), pits = Array.from({ length: 70 }, () => { const a = q() * TAU, d = Math.sqrt(q()) * R * 0.96, s = 0.8 + q() ** 3 * 8; return [Math.cos(a) * d, Math.sin(a) * d, s]; });
    const noise = (y, z) => Math.sin(y * 0.21 + 1) * Math.cos(z * 0.17) * 1 + Math.sin(y * 0.53 + z * 0.41) * 0.5 + Math.sin(z * 0.9 - y * 0.7) * 0.28 + Math.sin(y * 1.7 + 2) * Math.sin(z * 1.9) * 0.16, P = [], U = [], I = [];
    for (let i = 0; i <= m; i++) for (let k = 0; k <= n; k++) { const f = Math.min(1, i / (m - 2)), a = (k % n) / n * TAU, rim = R * (1 + 0.022 * Math.sin(a * 7 + 1) + 0.015 * Math.sin(a * 17) + 0.01 * Math.sin(a * 31)), d = f * rim, y = Math.cos(a) * d, z = Math.sin(a) * d; let h = 13 * Math.sqrt(Math.max(0, 1 - (0.93 * f) ** 2)) + noise(y, z) * (1.1 - f * 0.4); for (const [u, w, s] of pits) { const e = Math.hypot(y - u, z - w) / s; if (e < 1.35) h += e < 1 ? -s * 0.34 * (1 - e * e) : s * 0.05 * (1.35 - e) / 0.35; } if (i === m - 1) h = 1.2; if (i === m) h = 0; P.push(X0 + Math.max(h, i < m - 1 ? 1.5 : 0), y * (i === m ? 0.96 : 1), z * (i === m ? 0.96 : 1)); U.push(y / 58, z / 58); }
    for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const a = i * (n + 1) + k, c = a + n + 1; if (i) I.push(a, c + 1, a + 1); I.push(a, c, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    b.add(iceMat(), g);
    cx(b, grey, 45, 45, 1.2, X0 - 0.6, 0, 0, 64); hoop(b, truss, 45, 0.7, X0 - 1.4, 0, 0, 64); hoop(b, truss, 26, 0.5, X0 - 1.6, 0, 0, 48);
    for (let i = 0; i < 16; i++) b.at(V(X0, 0, 0), [i * TAU / 16, 0, 0], () => { b.truss(truss, V(-2.4, 7, 0), V(-2.4, 44.5, 0), 1.8, 0.14, 3.6); if (i % 2 === 0) { b.bar(truss, V(-3.4, 40, 0), V(-26, 24.5 * (i % 4 ? 0.62 : 0.86), 0), 0.42, 8); b.bar(truss, V(-3.4, 25, 0), V(-14, 8.2, 0), 0.32, 8); } const p = []; b.box(metal, 1.6, 1.4, 1.2, V(0.6, 46.2, 0)); });
    for (const [a, d, w, h] of [[0.5, 30, 9, 7], [2.6, 36, 7, 7], [4.2, 22, 10, 5]]) b.at(V(X0, 0, 0), [a, 0, 0], () => b.box(patches[Math.floor(d) % 3], 0.5, h, w, V(-1.4, d, 0)));
    b.cyl(dark, 1, 1.4, 16, V(X0 + 9, 0, 0), ALONG, 16); b.cyl(metal, 0.25, 0.4, 14, V(X0 + 22, 0, 0), ALONG, 10); b.sphere(M.lamp(0xfff0d8, 7), 0.6, V(X0 + 29, 0, 0), [1, 1, 1], 10); lamps.push({ pos: V(X0 + 30, 0, 0), color: 0xffffff, blink: 2 });
    for (const s of [-1, 1]) { lamps.push({ pos: V(X0 - 2, 0, s * 47.6), color: s > 0 ? 0x40ff70 : 0xff3020 }); b.sphere(M.lamp(s > 0 ? 0x10ff48 : 0xff1a0c, 1.6), 0.7, V(X0 - 2, 0, s * 47.2), [1, 1, 1], 10); }
  }

  // Farm drums on the diagonals, glazed on the outboard side.
  for (let i = 0; i < 4; i++) b.at(V(), [PI / 4 + i * PI / 2, 0, 0], () => {
    const L = i === 2 ? 74 : 86, x = -30 - L / 2, skin = i === 2 ? tan : white; b.at(V(x, 27, 0), [0, 0, 0], () => {
      cx(b, skin, 10.5, 10.5, L, 0, 0, 0, 40, true); for (const s of [-1, 1]) { b.lathe(skin, [[10.5, 0], [9.8, 1.8], [7.6, 3.4], [4, 4.4], [2.2, 4.6]], V(s * L / 2, 0, 0), [0, 0, -s * PI / 2], 40); cx(b, dark, 2.4, 2.4, 2.4, s * (L / 2 + 5)); }
      for (let k = 0; k <= 6; k++) b.add(k % 6 ? grey : dark, sweep([[11, -0.4], [11, 0.4], [10.3, 0.4], [10.3, -0.4]], 0, TAU, 40), V((k - 3) * L / 6, 0, 0));
      const board = i === 0 ? 1 : i === 3 ? -1 : 0; if (board) b.add(white, sweep([[10.6, -34], [11.12, -34], [11.12, 34], [10.6, 34]], board * 0.98 - 0.36, board * 0.98 + 0.36, 8));
      for (const a of [-1.1, -0.36, 0.36, 1.1]) for (let k = 0; k < 6; k++) { if (a === board * 1.1) continue; if (i === 1 && k === 4 && a > 1) { b.at(V((k - 2.5) * L / 6, 0, 0), [a, 0, 0], () => b.box(copper, 11, 0.3, 4.4, V(0, 10.45, 0))); continue; } b.at(V((k - 2.5) * L / 6, 0, 0), [a, 0, 0], () => { b.box(dark, L / 6 - 1.6, 0.6, 4.6, V(0, 10.1, 0)); b.add(farmMat(), (() => { const g = new THREE.BoxGeometry(L / 6 - 2.2, 0.6, 4); const u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) * 1.5, u.getY(j) * 0.5); return g; })(), V(0, 10.24, 0)); }); }
      for (let k = 0; k < 10; k++) b.at(V((r() - 0.5) * L * 0.9, 0, 0), [1.7 + r() * 2.9, 0, 0], () => b.box(patches[Math.floor(r() * 5)], 2 + r() * 7, 0.3 + (r() < 0.4 ? 1.4 : 0), 2 + r() * 3, V(0, 10.5, 0)));
      for (const a of [2, 2.2, 4.2]) b.at(V(), [a, 0, 0], () => cx(b, metal, 0.3, 0.3, L, 0, 11, 0, 8, true));
      for (const k of [-0.36, 0, 0.36]) for (const z of [-5, 5]) { b.bar(truss, V(k * L, -9.2, z), V(k * L + 4, -18.5, z * 0.4), 0.38, 8); b.bar(truss, V(k * L, -9.2, z), V(k * L - 4, -18.5, z * 0.4), 0.38, 8); } b.cyl(grey, 1.6, 1.6, 9, V(0, -14.5, 0), [0, 0, 0], 16);
    });
  });
  // Low-temperature radiators for the people and the crops, out through the gaps on either beam.
  for (const s of [-1, 1]) { b.truss(truss, V(-76, 0, s * 7), V(-76, 0, s * 88), 3, 0.16, 3); for (let k = 0; k < 6; k++) for (const e of [-1, 1]) { if (s > 0 && k === 4 && e > 0) continue; b.box(k === 2 && s < 0 ? radOld : rad, 20, 0.2, 7, V(-76 + e * 12.4, 0, s * (45 + k * 7.6))); b.box(metal, 20, 0.5, 0.3, V(-76 + e * 12.4, 0, s * (41.4 + k * 7.6))); } for (const e of [-1, 1]) cx(b, metal, 0.5, 0.5, 1, -76, 0, 0, 8); lamps.push({ pos: V(-76, 0, s * 89), color: s > 0 ? 0x40ff70 : 0xff3020, blink: 3 }); b.sphere(M.lamp(s > 0 ? 0x10ff48 : 0xff1a0c, 1.6), 0.6, V(-76, 0, s * 88.6), [1, 1, 1], 10); }

  // Deuterium: twelve insulated spheres in three rings.
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) b.at(V(-152 - row * 46, 0, 0), [PI / 4 + i * PI / 2, 0, 0], () => {
    const k = row * 4 + i, skin = k === 6 ? tan : k === 9 ? grey : k === 3 ? grey : white, R = 19.6; b.at(V(0, 30, 0), [0, 0, 0], () => {
      b.at(V(), ALONG, () => b.sphere(skin, R, V(), [1, 1, 1], 48)); b.add(grey, sweep([[R + 0.5, -0.9], [R + 0.5, 0.9], [R - 0.4, 0.9], [R - 0.4, -0.9]], 0, TAU, 56)); hoop(b, metal, R + 0.7, 0.22, 1.6, 0, 0, 56);
      for (const s of [-1, 1]) { cx(b, dark, 3.2, 3.2, 1.6, s * (R - 0.2), 0, 0, 24); cx(b, metal, 1.5, 1.5, 1.6, s * (R + 0.8), 0, 0, 16); }
      for (let j = 0; j < 7; j++) { const a = r() * TAU, e = (r() - 0.5) * 1.8, d = V(Math.sin(e), Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a)); b.at(d.clone().multiplyScalar(R - 0.1), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), () => b.box(patches[Math.floor(r() * 5)], 2 + r() * 2.5, 0.7, 2 + r() * 2.5)); }
      for (const x of [-12, 12]) for (const z of [-7, 7]) b.bar(truss, V(x * 0.95, -13.3, z), V(x * 1.5, -21.6, z * 0.5), 0.5, 8); b.pipe(metal, [V(R + 1.6, 0, 0), V(R + 2.8, -3, 0), V(R + 2.8, -21, 2), V(R + 2.4, -26, 2)], 0.6, 20); ladder(b, truss, V(0, -0.5, R + 0.8), 4, 1);
    });
  });
  sign(b, "D₂", 8, 6, 19.75, [-152, -198, -244].flatMap((x) => [0, 1, 2, 3].map((i) => { const a = PI / 4 + i * PI / 2, s = Math.sign(Math.sin(a)); return [x, Math.cos(a) * 30, Math.sin(a) * 30, s * PI / 2 * 0.86, s < 0 ? PI : 0]; })), { color: "#2b2e34", ball: 9.5 });

  // High-temperature radiator wings, clipped to the cone the shadow shield protects.
  const cone = (x) => 14.5 * (x + 432) / 13; // half-width of the shadow at station x
  for (const s of [-1, 1]) {
    for (const x of [-372, -330, -288]) b.truss(truss, V(x, s * 5, 0), V(x, s * Math.min(117, cone(x) - 12), 0), 2.6, 0.2, 5.2);
    for (let k = 0; k < 11; k++) { const x = -381 + k * 9.8, top = Math.min(120, cone(x - 5)), rows = 5, h = (top - 15) / rows; if (h < 4) continue; for (let j = 0; j < rows; j++) { if (s > 0 && k === 7 && j === 3) continue; const mt = (k * 3 + j * 7 + (s > 0 ? 2 : 0)) % 17 === 0 ? radOld : (k * 5 + j + (s > 0 ? 0 : 4)) % 13 === 0 ? rad : radHot; b.box(mt, 9, h - 0.7, 0.35, V(x, s * (15 + h * (j + 0.5)), 1.7)); b.box(metal, 9.4, 0.35, 0.6, V(x, s * (15 + h * j), 1.7)); } b.box(dark, 9.2, 1.6, 1.6, V(x, s * 13.6, 1.7)); cx(b, metal, 0.3, 0.3, 0.6, x, s * 12, 1.7); b.bar(metal, V(x - 4.75, s * 15, 1.7), V(x - 4.75, s * (top - 0.5), 1.7), 0.17, 5); }
    for (const y of [40, 66, 92]) b.bar(truss, V(cone(-372) > y ? -376 : -432 + y * 13 / 14.5 + 17, s * y, 0.9), V(-281, s * y, 0.9), 0.3, 6);
    b.pipe(copper, [V(-395, s * 3, 2), V(-388, s * 11.4, 2.2), V(-330, s * 11.4, 2.2), V(-280, s * 11.4, 2.2)], 0.9, 24); lamps.push({ pos: V(-300, s * 119.5, 0), color: 0xff3020, blink: 2.4 }); b.sphere(M.lamp(0xff1a0c, 1.6), 0.7, V(-300, s * 119, 1), [1, 1, 1], 10);
  }
  // Tail boom, shadow shield and the fusion drive with its magnetic nozzle.
  b.truss(truss, V(-414, 0, 0), V(-292, 0, 0), 10, 0.4, 10); cx(b, dark, 1.6, 1.6, 122, -353, 0, 0, 16, true); for (const [y, z] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) cx(b, y > 0 ? copper : metal, 0.7, 0.7, 122, -353, y, z, 10, true);
  b.add(dark, sweep([[14.6, -418], [16, -414.4], [2, -414.4], [2, -418]], 0, TAU, 56)); b.add(tan, sweep([[13.2, -421.4], [14.2, -418.4], [2, -418.4], [2, -421.4]], 0, TAU, 56)); b.add(metal, sweep([[16.3, -414.4], [16.3, -413.8], [0.5, -413.8], [0.5, -414.4]], 0, TAU, 56));
  for (let i = 0; i < 12; i++) b.at(V(), [i * TAU / 12, 0, 0], () => { b.bar(truss, V(-413.8, 14, 0), V(-399, 7, 0), 0.25, 6); b.box(i % 3 ? grey : copper, 5, 2.2, 2.6, V(-407 - (i % 2) * 3, 8.6, 0)); });
  cx(b, white, 5.4, 7.6, 7, -425.4, 0, 0, 40); cx(b, dark, 7.8, 7.8, 5, -431.4, 0, 0, 40); cx(b, M.nozzle(), 6.6, 11, 9, -438, 0, 0, 48, true); cx(b, M.black(), 6.4, 6.4, 0.4, -434, 0, 0, 40);
  const coils = [[-432, 9.6, 1.5], [-439, 12.4, 1.5], [-447, 15.6, 1.35], [-456, 19.4, 1.2], [-466, 23.8, 1.05]];
  coils.forEach(([x, R, t], i) => { const s = t; b.add(i % 2 ? M.silver() : M.gold(), sweep([[R + s, x - s * 0.7], [R + s, x + s * 0.7], [R + s * 0.7, x + s], [R - s * 0.7, x + s], [R - s, x + s * 0.7], [R - s, x - s * 0.7], [R - s * 0.7, x - s], [R + s * 0.7, x - s]], 0, TAU, 64)); hoop(b, metal, R + s + 0.3, 0.22, x, 0, 0, 64);
    for (let k = 0; k < 12; k++) b.at(V(), [k * TAU / 12 + 0.13, 0, 0], () => { b.box(dark, s * 2.3, 0.5, 1.5, V(x, R + s + 0.1, 0)); b.box(dark, 0.4, s * 2.3, 1.5, V(x - s - 0.05, R, 0)); if (k % 4 === i % 4) { b.box(white, 2.6, 1.8, 2.8, V(x, R + s + 1.2, 0)); b.cyl(metal, 0.5, 0.5, 2.2, V(x, R + s + 2.4, 0), [PI / 2, 0, 0], 12); } if (i < 4) { const [X, Q, T] = coils[i + 1]; b.bar(truss, V(x, R + s * 0.9, 0), V(X, Q + T * 0.9, 0), 0.34, 8); if (k % 2) { const a = TAU / 12; b.bar(truss, V(x, R + s * 0.9, 0), V(X, (Q + T * 0.9) * Math.cos(a), (Q + T * 0.9) * Math.sin(a)), 0.2, 6); } } }); });
  for (let i = 0; i < 8; i++) b.at(V(), [i * TAU / 8 + 0.2, 0, 0], () => { b.pipe(metal, [V(-422, 6, 0), V(-425, 8.4, 0.6), V(-430, 11.4, 0.6), V(-438.5, 14.4, 0.6)], 0.28, 16); b.box(copper, 3, 1.6, 2, V(-425, 7.2, 1.4)); });
  // Drive power and attitude thrusters at the tail end of the tanks.
  for (let i = 0; i < 4; i++) b.at(V(-276, 0, 0), [i * PI / 2, 0, 0], () => { b.box(white, 9, 4, 8, V(0, 9.4, 0)); b.box(dark, 6, 1, 5, V(0, 11.8, 0)); for (const z of [-3, 3]) for (const x of [-1, 1]) b.cyl(M.nozzle(), 0.35, 0.9, 1.7, V(x * 4.6, 11, z), [0, 0, x * 1.2 + PI], 14, true); });

  // Names, repainted and faded in turns.
  { const q = 27 * Math.SQRT1_2; sign(b, "SIDEREUS NUNCIUS", 64, 6.4, 11.16, [[-73, q, q, PI / 4 + 0.98], [-73, q, -q, -PI / 4 - 0.98, PI]], { color: "#1f2329" }); }
  b.done(group);

  // Wheels.
  const { b: wb, wins: ww } = wheelParts(), proto = wb.done(), quad = new THREE.PlaneGeometry(1, 1), spin = [];
  for (const k of Object.keys(ww)) proto.add(instances(quad, windowMat(k), ww[k])); for (const k of ["warm", "cool"]) group.add(instances(quad, windowMat(k), wins[k]));
  proto.traverse((o) => { if (o.isInstancedMesh) o.castShadow = false; });
  for (const [x, phase] of [[72, 0.2], [112, 2.7]]) { const w = new THREE.Group(); for (const m of proto.children) w.add(m.clone()); w.position.x = x; w.rotation.x = phase; group.add(w); spin.push([w, phase]); }
  Object.assign(group.userData, { dock: V(0, -30, 0), dockDir: V(0, -1, 0), radius: 470, height: 240, lamps, engines: [{ pos: V(-467, 0, 0), r: 22, dir: V(-1, 0, 0) }], com: V(-60, 0, 0),
    update(t) { spin[0][0].rotation.x = (spin[0][1] + SPIN * t) % TAU; spin[1][0].rotation.x = (spin[1][1] - SPIN * t) % TAU; } });
  return group;
}

// ---- standard containers: 12 x 3 x 3 m, lying along X, bottom at y = 0 ----
// Corrugated wall in the XY plane facing +Z, centred.
function corrugated(w, h, depth = 0.06, pitch = 0.3) {
  const n = Math.round(w / pitch), p = w / n, pts = [[-w / 2, 0]]; for (let i = 0; i < n; i++) { const x = -w / 2 + i * p; pts.push([x + p * 0.35, 0], [x + p * 0.5, -depth], [x + p * 0.85, -depth], [x + p, 0]); }
  const P = [], U = []; for (let i = 0; i < pts.length - 1; i++) { const [a, c] = pts[i], [d, e] = pts[i + 1]; P.push(a, -h / 2, c, d, -h / 2, e, d, h / 2, e, a, -h / 2, c, d, h / 2, e, a, h / 2, c); U.push(a / 4, 0, d / 4, 0, d / 4, h / 4, a / 4, 0, d / 4, h / 4, a / 4, h / 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
function isoFrame(b, mat, full = true) { // corner posts, rails and castings
  for (const x of [-5.9, 5.9]) for (const z of [-1.4, 1.4]) { b.box(mat, 0.2, 2.9, 0.2, V(x, 1.5, z)); for (const y of [0.1, 2.9]) { b.box(mat, 0.26, 0.2, 0.26, V(x * 0.9955, y, z)); } }
  for (const z of [-1.4, 1.4]) for (const y of full ? [0.12, 2.88] : [0.12]) b.box(mat, 11.6, 0.16, 0.14, V(0, y, z)); for (const x of [-5.9, 5.9]) for (const y of [0.12, 2.88]) b.box(mat, 0.16, 0.16, 2.6, V(x, y, 0));
  for (let x = -5; x <= 5; x += 1.25) b.box(mat, 0.1, 0.14, 2.7, V(x, 0.13, 0));
}
const tankEnds = (b, mat, r, len, y = 1.5, k = 0.5) => { cx(b, mat, r, r, len, 0, y, 0, 40, true); for (const s of [-1, 1]) b.add(mat, new THREE.SphereGeometry(r, 40, 10, 0, TAU, 0, PI / 2), V(s * len / 2, y, 0), [0, 0, -s * PI / 2], [1, k, 1]); };
const sides = (b, text, w, h, x, y, z, opts) => { const m = decal(text, w, h, opts).material; m.side = THREE.FrontSide; for (const s of [-1, 1]) b.add(m, new THREE.PlaneGeometry(w, h), V(s * x, y, s * z), [0, s > 0 ? 0 : PI, 0]); };
export function container(kind = "amenities") {
  const b = new Builder(), metal = M.metal(), dark = M.dark(), frame = M.paint({ amenities: 0xd8d6cc, uranium: 0x565b61, metals: 0x7a3f2b, livestock: 0x5d6f78, propellant: 0xbfc2c4, crew: 0x6d7278 }[kind] ?? 0x888888);
  isoFrame(b, frame, kind !== "metals");
  if (kind === "amenities") {
    const skin = M.hull(0xd8d6cc), blue = M.paint(0x2f5f86);
    for (const s of [-1, 1]) { b.add(skin, corrugated(11.6, 2.62), V(0, 1.5, s * 1.42), [0, s > 0 ? 0 : PI, 0]); b.box(blue, 1.1, 2.6, 0.05, V(-4.9 * s, 1.5, s * 1.42)); }
    b.add(skin, corrugated(11.6, 2.66, 0.03), V(0, 2.92, 0), [-PI / 2, 0, 0]); b.box(dark, 11.6, 0.06, 2.7, V(0, 0.23, 0));
    for (const s of [-1, 1]) { b.box(skin, 0.08, 2.6, 1.28, V(5.9, 1.5, s * 0.66)); for (const z of [0.3, 0.95]) { b.bar(metal, V(5.98, 0.2, s * z), V(5.98, 2.8, s * z), 0.025, 8); for (const y of [0.35, 1.1, 2.65]) b.box(metal, 0.08, 0.07, 0.14, V(5.98, y, s * z)); b.box(metal, 0.05, 0.05, 0.42, V(6.02, 1.25, s * (z - 0.12))); } for (const y of [0.5, 1.2, 1.9, 2.6]) b.box(metal, 0.12, 0.16, 0.08, V(5.93, y, s * 1.3)); }
    b.box(skin, 0.1, 2.6, 2.6, V(-5.86, 1.5, 0)); b.box(dark, 0.14, 1.1, 1.9, V(-5.92, 2, 0)); for (const z of [-0.48, 0.48]) { b.torus(metal, 0.4, 0.03, V(-6, 2, z), FACE_X, 24); for (let k = 0; k < 3; k++) b.box(metal, 0.02, 0.78, 0.05, V(-6, 2, z), [k * PI / 3, 0, 0]); } b.box(metal, 0.1, 0.7, 1.6, V(-5.95, 0.85, 0));
    sides(b, "AMENITIES", 6.6, 1, 0.4, 1.65, 1.455, { color: "#2f5f86" });
  } else if (kind === "uranium") {
    const cask = M.paint(0xc9cac6), hot = M.paint(ACCENT); cx(b, cask, 0.98, 0.98, 7.2, 0, 1.52, 0, 48); for (let x = -2.7; x <= 2.71; x += 0.18) cx(b, metal, 1.13, 1.13, 0.045, x, 1.52, 0, 48);
    for (const s of [-1, 1]) { b.add(cask, sweep([[1.3, -0.95], [1.34, -0.8], [1.34, 0.6], [1.1, 0.95], [0.1, 0.95], [0.1, -0.95]], 0, TAU, 48), V(s * 4.4, 1.52, 0), [0, s > 0 ? 0 : PI, 0]); cx(b, hot, 1.36, 1.36, 0.24, s * 4.1, 1.52, 0, 48); for (let k = 0; k < 10; k++) b.at(V(s * 5.36, 1.52, 0), [k * TAU / 10, 0, 0], () => cx(b, metal, 0.05, 0.05, 0.08, 0, 0.85, 0, 6)); b.box(dark, 0.8, 0.75, 2.4, V(s * 3.05, 0.5, 0)); cx(b, metal, 1.07, 1.07, 0.3, s * 3.1, 1.52, 0, 48); for (const z of [-1, 1]) { b.cyl(metal, 0.2, 0.2, 0.36, V(s * 3.1, 1.52, z * 1.15), [PI / 2, 0, 0], 20); for (const x of [-1, 1]) b.bar(metal, V(s * 3.1, 1.6, z * 1.24), V(s * 3.1 + x * 0.9, 0.24, z * 1.38), 0.045, 8); } }
    const trefoil = once("trefoil", () => std({ roughness: 0.6, map: canvasTex(256, (g) => { g.fillStyle = "#e0ae1c"; g.fillRect(0, 0, 256, 256); g.strokeStyle = g.fillStyle = "#17181b"; g.lineWidth = 10; g.strokeRect(9, 9, 238, 238); g.translate(128, 112); for (let i = 0; i < 3; i++) { const a = -PI / 2 + PI + i * TAU / 3 - 0; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 76, a - PI / 6 + PI / 3, a + PI / 6 + PI / 3); g.fill(); } g.fillStyle = "#e0ae1c"; g.beginPath(); g.arc(0, 0, 24, 0, TAU); g.fill(); g.fillStyle = "#17181b"; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill(); g.font = "700 30px Arial"; g.textAlign = "center"; g.fillText("URANIUM", 0, 112); }, { repeat: false }) }));
    for (const s of [-1, 1]) for (const x of [-5.1, 5.1]) { b.box(dark, 1.1, 1.1, 0.04, V(x, 1.55, s * 1.42)); b.add(trefoil, new THREE.PlaneGeometry(1.05, 1.05), V(x, 1.55, s * 1.445), [0, s > 0 ? 0 : PI, 0]); }
  } else if (kind === "metals") {
    const ingot = [M.metal(0x9da2a8), M.metal(0xa9713f)], gg = new THREE.BoxGeometry(0.47, 0.34, 2.06).toNonIndexed(), q = gg.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) > 0) { q.setX(i, q.getX(i) * 0.8); q.setZ(i, q.getZ(i) * 0.95); } gg.computeVertexNormals(); b.box(dark, 11.6, 0.08, 2.7, V(0, 0.24, 0)); const r = rng(8);
    for (let s = 0; s < 5; s++) { const x0 = -4.55 + s * 2.27, mt = ingot[s === 1 || s === 4 ? 1 : 0], top = [6, 5, 6, 4, 5][s]; for (const z of [-0.8, 0, 0.8]) b.box(dark, 2, 0.12, 0.14, V(x0, 0.34, z)); for (let k = 0; k < top; k++) for (let j = 0; j < 4; j++) b.add(mt, gg, V(k % 2 ? x0 + (j - 1.5) * 0.5 : x0 + (r() - 0.5) * 0.02, 0.58 + k * 0.36, k % 2 ? 0 : (j - 1.5) * 0.52), k % 2 ? [0, 0, 0] : [0, PI / 2, 0]); for (const d of [-0.5, 0.5]) { const h = 0.42 + top * 0.36; b.box(frame, 0.09, 0.03, 2.3, V(x0 + d, h, 0)); for (const z of [-1, 1]) b.bar(frame, V(x0 + d, h, z * 1.15), V(x0 + d, 0.2, z * 1.32), 0.03, 4); } }
    for (const x of [-5.8, 5.8]) b.add(frame, corrugated(2.6, 2.6, 0.06), V(x, 1.5, 0), [0, x > 0 ? PI / 2 : -PI / 2, 0]), b.add(frame, corrugated(2.6, 2.6, 0.06), V(x, 1.5, 0), [0, x > 0 ? -PI / 2 : PI / 2, 0]); b.box(M.paint(0xe5e1d2), 3.2, 0.5, 0.05, V(0, 0.5, 1.45)); b.box(M.paint(0xe5e1d2), 3.2, 0.5, 0.05, V(0, 0.5, -1.45)); sides(b, "REFINED METALS", 3, 0.36, 0, 0.5, 1.48, { color: "#7a3f2b" });
  } else if (kind === "livestock") {
    const skin = M.hull(0xaebfc4), water = once("brine", () => std({ color: 0x0a1418, roughness: 0.1, metalness: 0.3, emissive: 0xffffff, emissiveIntensity: 1.1, emissiveMap: canvasTex(128, (g) => { const d = g.createRadialGradient(64, 30, 4, 64, 64, 72); d.addColorStop(0, "#7fd0d2"); d.addColorStop(0.5, "#1f6f80"); d.addColorStop(1, "#08222c"); g.fillStyle = d; g.fillRect(0, 0, 128, 128); g.fillStyle = "rgba(6,24,32,.85)"; for (const [x, y, k] of [[56, 74, 1], [88, 44, 0.5]]) { g.beginPath(); g.ellipse(x, y, 30 * k, 10 * k, 0.25, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x - 24 * k, y - 5 * k); g.lineTo(x - 48 * k, y - 24 * k); g.lineTo(x - 44 * k, y + 6 * k); g.fill(); } }, { repeat: false }) })); tankEnds(b, skin, 1.24, 9.2); for (const x of [-4.4, -1.5, 1.5, 4.4]) { cx(b, dark, 1.27, 1.27, 0.12, x, 1.5, 0, 40); }
    for (const s of [-1, 1]) for (const x of [-3.5, -2.45, -0.55, 0.55, 2.45, 3.5]) { b.cyl(metal, 0.36, 0.4, 0.16, V(x, 1.62, s * 1.26), [s * PI / 2, 0, 0], 28); b.add(water, new THREE.CircleGeometry(0.28, 28), V(x, 1.62, s * 1.352), [0, s > 0 ? 0 : PI, 0]); for (let k = 0; k < 8; k++) b.cyl(metal, 0.02, 0.02, 0.05, V(x + 0.33 * Math.cos(k * PI / 4), 1.62 + 0.33 * Math.sin(k * PI / 4), s * 1.345), [s * PI / 2, 0, 0], 6); }
    b.cyl(metal, 0.5, 0.55, 0.22, V(0, 2.78, 0), [0, 0, 0], 28); b.box(dark, 1.1, 0.5, 0.8, V(-2.9, 2.62, 0)); b.box(dark, 0.7, 1.5, 1.9, V(5.45, 1.3, 0)); b.cyl(metal, 0.3, 0.3, 0.9, V(-5.45, 0.75, 0.6), [PI / 2, 0, 0], 20); b.box(dark, 0.6, 0.6, 0.7, V(-5.45, 0.65, -0.5)); b.pipe(metal, [V(-5.45, 1, 0.6), V(-5.5, 2.6, 0.9), V(-4, 2.72, 0.6), V(0, 2.75, 0.62), V(4.8, 2.7, 0.6), V(5.45, 2, 0.6)], 0.07, 40); b.pipe(metal, [V(-5.45, 0.4, 0.8), V(-4, 0.38, 1.1), V(4.6, 0.38, 1.1), V(5.45, 0.7, 0.6)], 0.09, 30);
    sides(b, "LIVE ANIMALS   EUROPA BRINE, KEEP AT -2 C", 7.6, 0.42, 0, 0.42, 1.49, { color: "#17303a", bg: "#d9dccf" });
  } else if (kind === "propellant") {
    const skin = M.silver(), band = M.paint(0x3d6f8f); tankEnds(b, skin, 1.3, 9); for (const x of [-4.2, -2.1, 0, 2.1, 4.2]) cx(b, frame, 1.33, 1.33, 0.1, x, 1.5, 0, 40); cx(b, band, 1.325, 1.325, 0.5, 3.1, 1.5, 0, 40);
    for (const s of [-1, 1]) for (const z of [-1.3, 1.3]) { b.bar(metal, V(s * 5.8, 0.2, z), V(s * 4.6, 1.5, z * 0.96), 0.05, 8); b.bar(metal, V(s * 5.8, 2.8, z), V(s * 4.6, 1.5, z * 0.96), 0.05, 8); }
    b.box(dark, 0.45, 1, 1.5, V(5.6, 0.85, 0)); for (const z of [-0.45, 0, 0.45]) { cx(b, metal, 0.13, 0.16, 0.3, 5.9, 0.95, z, 18); cx(b, band, 0.06, 0.06, 0.34, 5.92, 0.95, z, 10); } b.cyl(metal, 0.42, 0.45, 0.2, V(-1, 2.82, 0), [0, 0, 0], 24); b.pipe(metal, [V(-0.6, 2.86, 0), V(1, 2.88, 0), V(4.6, 2.86, 0), V(5.6, 2.3, 0), V(5.6, 1.3, 0)], 0.06, 30); sides(b, "PROPELLANT", 5.2, 0.7, 0, 1.5, 1.42, { color: "#24506b", bg: "#dedacb" });
  } else { // crew
    const skin = M.hull(0xe8e6df), glow = M.lamp(0xffd9a0, 2), acc = M.paint(ACCENT); tankEnds(b, skin, 1.3, 8.8, 1.5, 0.45); for (const x of [-4.3, -2.2, 2.2, 4.3]) cx(b, dark, 1.34, 1.34, 0.14, x, 1.5, 0, 40);
    for (const s of [-1, 1]) { for (const x of [-3.7, -2.9, -1.5, 1.5, 2.9, 3.7]) { b.box(dark, 0.56, 0.62, 0.5, V(x, 1.85, s * 1.07)); b.box(glow, 0.38, 0.42, 0.04, V(x, 1.85, s * 1.32)); } b.box(dark, 1.05, 2, 0.9, V(0, 1.42, s * 0.91)); b.box(skin, 0.88, 1.8, 0.1, V(0, 1.42, s * 1.36)); b.cyl(glow, 0.15, 0.15, 0.03, V(0, 1.9, s * 1.42), [s * PI / 2, 0, 0], 18); b.box(acc, 0.34, 0.06, 0.08, V(0.16, 1.25, s * 1.44)); for (const x of [-0.72, 0.72]) b.bar(acc, V(x, 0.7, s * 1.42), V(x, 2.1, s * 1.42), 0.022, 8); cx(b, acc, 0.025, 0.025, 3, s * 2.7, 2.35, s * 1.2, 8); }
    cx(b, metal, 0.62, 0.8, 0.5, 5.2, 1.5, 0, 36); cx(b, metal, 0.72, 0.72, 0.12, 5.55, 1.5, 0, 36); cx(b, dark, 0.45, 0.45, 0.05, 5.62, 1.5, 0, 30); b.box(dark, 0.7, 1.3, 1.5, V(-5.4, 1.2, 0)); for (const z of [-0.6, 0.6]) cx(b, metal, 0.25, 0.25, 1.1, -5.3, 2.3, z, 16); b.box(skin, 6, 0.06, 1.5, V(0, 2.9, 0)); 
  }
  return b.done();
}

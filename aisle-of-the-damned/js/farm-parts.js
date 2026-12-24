// Aisle of the Damned: roots, crops, fruit and pantry things as real food, for the goods on a shelf and in a bag
// (js/farm-goods.js) and for what is cooked out of them (js/dish-models.js). Every part takes the kitchen `k` it is made in
// (materials, mesh(), painted()) and the group it goes `to`; it stands on y = 0 and is about 1 across unless it says so.
import * as THREE from 'three';
import { mix, rgba, grid } from './fish-models.js';

export const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// a group at a place, filled by fn(group)
export function put(k, to, p, rot, s, fn) { const o = new THREE.Group(); if (p) o.position.set(...p); if (rot) o.rotation.set(...rot); if (s) typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s); (to || k.g).add(o); fn(o); return o; }

// a painted skin. `paint(q, W, H)` draws over the base and the speckle; the texture runs round the thing (x) and top to foot (y)
const skins = new WeakMap();
export function skin(k, key, base, { spots = [], n = 500, R = 4, paint = null, rough = 0.5, coat = 0, glow = null, glowPaint = null, side } = {}) {
  let m = skins.get(k); if (!m) skins.set(k, m = new Map()); if (m.has(key)) return m.get(key);
  const map = k.painted(256, 256, (q, W, H) => { q.fillStyle = base; q.fillRect(0, 0, W, H); for (let i = 0; i < n; i++) { q.fillStyle = rgba(spots[Math.floor(k.r() * spots.length)] || base, 0.1 + k.r() * 0.3); q.beginPath(); q.arc(k.r() * W, k.r() * H, 0.5 + k.r() * R, 0, TAU); q.fill(); } paint?.(q, W, H); });
  const o = { map, roughness: rough, ...(side ? { side } : {}) }; if (glowPaint) { o.emissive = '#ffffff'; o.emissiveMap = k.painted(256, 256, (q, W, H) => { q.fillStyle = '#000'; q.fillRect(0, 0, W, H); glowPaint(q, W, H); }); o.emissiveIntensity = 1.5; } else if (glow) { o.emissive = glow[0]; o.emissiveIntensity = glow[1]; }
  if (coat && k.hi) { o.clearcoat = coat; o.clearcoatRoughness = 0.16; } const mt = new (coat && k.hi ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)(o); m.set(key, mt); return mt;
}
const fade = (q, W, H, stops) => { const g = q.createLinearGradient(0, 0, 0, H); for (const [t, c, a] of stops) g.addColorStop(t, rgba(c, a)); q.fillStyle = g; q.fillRect(0, 0, W, H); };
const streaks = (k, q, W, H, cols, n, a = 0.35, w = 2) => { for (let i = 0; i < n; i++) { q.strokeStyle = rgba(cols[i % cols.length], a * (0.4 + k.r() * 0.6)); q.lineWidth = 0.5 + k.r() * w; const x = k.r() * W; q.beginPath(); q.moveTo(x, 0); q.bezierCurveTo(x + k.r() * 14 - 7, H * 0.3, x + k.r() * 14 - 7, H * 0.7, x + k.r() * 10 - 5, H); q.stroke(); } };
const hoops = (k, q, W, H, cols, n, a = 0.4, w = 2) => { for (let i = 0; i < n; i++) { q.strokeStyle = rgba(cols[i % cols.length], a * (0.4 + k.r() * 0.6)); q.lineWidth = 0.6 + k.r() * w; const x = k.r() * W, y = k.r() * H, l = 20 + k.r() * 90; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + l / 2, y + k.r() * 8 - 4, x + l, y); q.stroke(); } };
const cracks = (k, q, W, H, col, n, w) => { q.strokeStyle = col; q.lineCap = 'round'; for (let i = 0; i < n; i++) { let x = k.r() * W, y = H * (0.12 + k.r() * 0.76), a = k.r() * TAU; for (let j = 0; j < 7; j++) { q.lineWidth = w * (1 - j / 8); q.beginPath(); q.moveTo(x, y); a += k.r() * 1.4 - 0.7; x += Math.cos(a) * 14; y += Math.sin(a) * 12; q.lineTo(x, y); q.stroke(); } } };

// a turned body: prof [[radius, height] ...] from the top down, with ribs, a bent spine and lumps
export function turned(k, to, prof, mat, { ribs = 0, rib = 0, bend = null, lump = 0, f = 3, p, rot, s, nu = 34, nv = 48 } = {}) {
  const cv = new THREE.SplineCurve(prof.map(a => new THREE.Vector2(...a))), q = k.r() * 9, tmp = new THREE.Vector2();
  return k.mesh(grid(k.seg(nu), Math.max(ribs * 4, k.seg(nv)), (u, v) => {
    cv.getPoint(u, tmp); const a = -v * TAU, y = tmp.y, w = Math.sin(Math.PI * Math.min(1, u * 1.04)); let R = Math.max(0, tmp.x);
    if (ribs) R *= 1 - rib * w * (1 - Math.pow(Math.abs(Math.cos(a * ribs / 2)), 0.55)); R *= 1 + lump * w * (Math.sin(a * 2 + y * f + q) * 0.6 + Math.sin(a * 3 - y * f * 1.7 + q * 2) * 0.4);
    const b = bend ? bend(u, y) : [0, 0]; return V(Math.cos(a) * R + b[0], y, Math.sin(a) * R + b[1]);
  }, (u, v) => [v, 1 - u]), mat, p, rot, s, to || k.g);
}
export function stalk(k, to, pts, r0, r1, col, sides = 8) {
  const c = new THREE.CatmullRomCurve3(pts.map(a => V(...a))), n = k.seg(pts.length * 5), fr = c.computeFrenetFrames(n, false);
  return k.mesh(grid(n, sides, (u, v) => { const i = Math.round(u * n), p = c.getPointAt(u), a = v * TAU, R = r0 + (r1 - r0) * u; return p.addScaledVector(fr.normals[i], Math.cos(a) * R).addScaledVector(fr.binormals[i], Math.sin(a) * R); }), typeof col === 'string' ? k.M(col, { roughness: 0.6, side: THREE.DoubleSide }) : col, null, null, null, to || k.g);
}
// a leaf growing along +y from its foot, face to +z
export function blade(k, to, len, w, p, rot, col, { curl = 0.3, fold = 0.35, teeth = 0, wave = 0.03, rib = true, shape = 0.75, glow = null } = {}) {
  const o = put(k, to, p, rot, 1, () => {}), at = (u, v) => { const q = (v - 0.5) * 2, wd = w * 0.5 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(u, shape))), 0.8) * (1 + teeth * Math.sin(u * 52)); return V(q * wd, u * len * (1 - curl * 0.25 * u), curl * len * u * u + Math.abs(q) * wd * fold + wave * w * Math.sin(u * 20 + q * 2) * Math.abs(q)); };
  const m = k.M(col, { roughness: 0.5, side: THREE.DoubleSide, ...(glow ? { emissive: glow, emissiveIntensity: 0.5 } : {}) }); k.mesh(grid(k.seg(18), k.hi ? 8 : 4, at), m, null, null, null, o); if (rib) stalk(k, o, [0.0, 0.3, 0.6, 0.94].map(u => at(u, 0.5).add(V(0, 0, 0.004)).toArray()), w * 0.04, w * 0.01, mix(col, '#f4ffd0', 0.4), 5); return o;
}
const tuft = (k, to, n, y, f) => { for (let i = 0; i < n; i++) { const a = i / n * TAU + k.r() * 0.5; f(a, i, put(k, to, [0, y, 0], [0, -a, 0], 1, () => {})); } };
const drops = (k, to, list, s = 0.04, col = '#6ac8f4') => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.75, depthWrite: false }), gg = new THREE.SphereGeometry(1, 12, 10); for (const [x, y, z, q = 1] of list) k.mesh(gg, m, [x, y, z], null, [s * q, s * q * 1.25, s * q], to); };
const frost = (k, to, n, at, s = 0.05) => { const m = k.M('#eefaff', { roughness: 0.2, emissive: '#7ac0f0', emissiveIntensity: 0.35, flatShading: true }), gg = new THREE.OctahedronGeometry(1, 0); for (let i = 0; i < n; i++) { const p = at(i / n, i); k.mesh(gg, m, p, [k.r() * 3, k.r() * 3, k.r() * 3], [s * 0.45, s * (0.8 + k.r() * 0.8), s * 0.45], to); } };

// ------------------------------------------------------------------ the fifteen things that grow. Each is one of it
export const GROWN = {
  lumpy_potato(k, to) {
    const m = skin(k, 'spud', '#c89a58', { spots: ['#8a5a26', '#e8c890', '#6a4218', '#dcb070'], n: 900, R: 4, rough: 0.78, paint: (q, W, H) => { for (let i = 0; i < 12; i++) { const x = k.r() * W, y = H * (0.2 + 0.6 * k.r()); q.fillStyle = 'rgba(70,38,14,.75)'; q.beginPath(); q.ellipse(x, y, 7, 3, 0, 0, TAU); q.fill(); q.strokeStyle = 'rgba(240,214,160,.7)'; q.lineWidth = 2; q.beginPath(); q.arc(x, y + 5, 9, 3.7, 5.7); q.stroke(); } } });
    turned(k, to, [[0, 0.58], [0.2, 0.57], [0.4, 0.44], [0.48, 0.27], [0.4, 0.1], [0.2, 0.01], [0, 0]], m, { lump: 0.2, f: 6, s: [1.1, 1, 0.82] }); for (const [x, y, z, s] of [[0.32, 0.46, 0.14, 0.17], [-0.36, 0.3, 0.2, 0.15], [0.02, 0.3, 0.36, 0.12]]) k.mesh(new THREE.SphereGeometry(s, k.seg(18), k.seg(14)), m, [x, y, z], [k.r() * 3, 0, 0], [1, 0.85, 0.9], to);
  },
  crooked_carrot(k, to, { tops = true, col = '#ff7a1c' } = {}) {      // stands on its point; its shoulders are at y = 1
    const m = skin(k, 'carrot', col, { spots: ['#ffa850', '#e05a10'], n: 200, R: 3, rough: 0.42, coat: 0.4, paint: (q, W, H) => hoops(k, q, W, H, ['#a83c08', '#ffc27a', '#c04a0c'], 90, 0.55, 2.4) });
    const bend = u => [0.17 * Math.sin(u * 5.2) * u, 0.05 * Math.sin(u * 7) * u]; turned(k, to, [[0, 1.0], [0.1, 1.02], [0.17, 0.97], [0.18, 0.86], [0.14, 0.62], [0.1, 0.38], [0.055, 0.16], [0.012, 0]], m, { bend, lump: 0.07, f: 14 }); stalk(k, to, [[0.09, 0.55, 0.02], [0.2, 0.42, 0.05], [0.24, 0.24, 0.06]], 0.07, 0.008, m, 12);
    if (tops) tuft(k, to, k.hi ? 7 : 5, 0.99, (a, i, o) => { const L = 0.42 + k.r() * 0.16, t = 0.1 + 0.1 * (i % 2); stalk(k, o, [[0, 0, 0], [t * 0.5, L * 0.55, 0], [t * 1.6, L, 0]], 0.016, 0.006, '#4f9a2a', 6); for (let j = k.hi ? 0 : 1; j < 5; j += k.hi ? 1 : 1.5) { const u = 0.4 + j * 0.14; for (const s of [-1, 1]) blade(k, o, 0.15 - j * 0.012, 0.08, [t * 1.6 * u * u, L * u, 0], [0, s * 0.5, -s * 0.95], i % 2 ? '#5cb02e' : '#47961f', { rib: false, curl: 0.4 }); } });
  },
  bruised_apple(k, to, { col = '#d8241c' } = {}) {
    const m = skin(k, 'apple' + col, col, { spots: ['#ff6a3c', '#a81010', '#ffc24a'], n: 260, R: 2, rough: 0.24, coat: 0.8, paint: (q, W, H) => { fade(q, W, H, [[0, '#c8c030', 0.9], [0.18, '#f0a028', 0.45], [0.42, col, 0]]); streaks(k, q, W, H, ['#ffb040', '#8a0c0c'], 60, 0.45); for (const [x, y, R] of [[62, 128, 30], [80, 146, 20]]) { const g = q.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(84,42,18,.95)'); g.addColorStop(0.7, 'rgba(104,52,24,.75)'); g.addColorStop(1, 'rgba(120,50,20,0)'); q.fillStyle = g; q.fillRect(x - R, y - R, R * 2, R * 2); } } });
    fruit(k, to, m, [[0, 0.7], [0.08, 0.72], [0.2, 0.84], [0.38, 0.82], [0.5, 0.58], [0.46, 0.3], [0.3, 0.07], [0.14, 0.0], [0, 0.06]], 0.7, '#4f9a2c', { ribs: 5, rib: 0.05 });
  },
  bog_onion(k, to) {
    const m = skin(k, 'onion', '#a86a8a', { spots: ['#c890a8', '#7a3a5e'], n: 100, R: 3, rough: 0.34, coat: 0.5, paint: (q, W, H) => { fade(q, W, H, [[0, '#a8c050', 1], [0.2, '#c0b070', 0.6], [0.45, '#a86a8a', 0], [1, '#5a2a48', 0.5]]); streaks(k, q, W, H, ['#f0c8d4', '#5a2444', '#e8d8a0'], 110, 0.6, 2); } });
    turned(k, to, [[0.03, 0.98], [0.06, 0.86], [0.1, 0.76], [0.3, 0.64], [0.47, 0.4], [0.42, 0.16], [0.18, 0.02], [0, 0.03]], m, { lump: 0.02 }); for (let i = 0; i < 4; i++) stalk(k, to, [[0, 0.82, 0], [Math.cos(i * 1.7) * 0.08, 1.05, Math.sin(i * 1.7) * 0.08], [Math.cos(i * 1.7) * 0.26, 1.24 - (i % 2) * 0.1, Math.sin(i * 1.7) * 0.2]], 0.045, 0.01, i % 2 ? '#7ab83a' : '#98c84e', 8); for (let i = 0; i < 9; i++) { const a = i * 0.7; stalk(k, to, [[0, 0.05, 0], [Math.cos(a) * 0.12, 0.0, Math.sin(a) * 0.12], [Math.cos(a) * 0.24, 0.02, Math.sin(a) * 0.24]], 0.012, 0.004, '#e8dcb8', 5); }
  },
  moss_cabbage(k, to) {
    // a tight head of wrapped leaves, each a patch of the ball with a white rib and a frilled lip, in a skirt of loose ones
    const leafy = (key, col, rib) => skin(k, key, col, { spots: [mix(col, '#1c3a08', 0.4), mix(col, '#f0ffc0', 0.4)], n: 200, R: 5, rough: 0.55, coat: 0.2, side: THREE.DoubleSide, paint: (q, W, H) => { q.strokeStyle = rgba(rib, 0.9); q.lineCap = 'round'; const vein = (x0, y0, x1, y1, w) => { q.lineWidth = w; q.beginPath(); q.moveTo(x0, y0); q.quadraticCurveTo((x0 + x1) / 2, y0 + (y1 - y0) * 0.3, x1, y1); q.stroke(); }; vein(W / 2, H, W / 2, H * 0.08, 9); for (let i = 1; i < 7; i++) for (const s of [-1, 1]) vein(W / 2, H * (1 - i * 0.13), W / 2 + s * W * 0.42, H * (0.78 - i * 0.13), 3.4); } });
    const patch = (a, R, span, top, flare, mat, y0 = 0) => k.mesh(grid(k.seg(20), k.seg(26), (u, v) => { const q = (v - 0.5) * 2, e = Math.pow(Math.max(0, Math.sin(Math.PI * (0.12 + u * 0.8))), 0.5), th = -1.25 + u * (top + 1.25), lip = Math.max(Math.pow(Math.abs(q), 5), Math.pow(u, 7)), r2 = R * (1 + flare * lip + 0.05 * lip * Math.sin(q * 11 + u * 19)) + 0.03 * Math.pow(q, 2), b = a - q * span * e; return V(Math.cos(b) * Math.cos(th) * r2, y0 + 0.42 + Math.sin(th) * r2, Math.sin(b) * Math.cos(th) * r2); }, (u, v) => [v, u]), mat, null, null, null, to);
    const A = leafy('cabA', '#a8d45c', '#f0fad0'), B = leafy('cabB', '#74ae40', '#dcf0b0'), C2 = leafy('cabC', '#4a8430', '#b8d888'); k.mesh(new THREE.SphereGeometry(0.36, k.seg(28), k.seg(20)), A, [0, 0.42, 0], null, null, to);
    for (let i = 0; i < 4; i++) patch(i * 1.6 + 0.9, 0.375 + i * 0.006, 1.05, 1.42, 0.06, A); for (let i = 0; i < 5; i++) patch(i * 1.257 + 0.2, 0.41 + (i % 2) * 0.01, 0.8, 0.95, 0.2, B); for (let i = 0; i < 7; i++) patch(i * 0.898, 0.45, 0.62, 0.34 + (i % 2) * 0.16, 0.36, C2, -0.03);
    const mg = new THREE.SphereGeometry(1, 8, 6); for (let i = 0; i < 34; i++) { const a = 1.1 + (i % 3) * 1.9 + k.r() * 0.7, th = 0.35 + k.r() * 0.75, R = 0.415; k.mesh(mg, k.M(i % 3 ? '#4a7a1c' : '#86b02c', { roughness: 0.95 }), [Math.cos(a) * Math.cos(th) * R, 0.42 + Math.sin(th) * R, Math.sin(a) * Math.cos(th) * R], null, [0.045, 0.03, 0.045], to); }
  },
  puddle_pear(k, to) {
    const m = skin(k, 'pear', '#9fc04a', { spots: ['#6a8a24', '#d8e07a', '#7a6a2a'], n: 520, R: 1.8, rough: 0.28, coat: 0.7, paint: (q, W, H) => { fade(q, W, H, [[0, '#d8d85a', 0.7], [0.4, '#9fc04a', 0], [0.52, '#5ab0a0', 0.5], [0.72, '#2a88b8', 0.95], [1, '#1c5a98', 1]]); } });
    fruit(k, to, m, [[0, 1.0], [0.1, 1.02], [0.17, 0.92], [0.2, 0.74], [0.31, 0.54], [0.45, 0.32], [0.4, 0.1], [0.2, 0.0], [0, 0.05]], 1.0, '#4f9a3c', { lump: 0.03, bend: u => [0.05 * (1 - u), 0] }); drops(k, to, [[0.18, 0.74, 0.16, 1], [-0.2, 0.55, 0.28, 1.3], [0.34, 0.42, 0.26, 1.1], [0.04, 0.36, 0.45, 1.5], [-0.36, 0.26, 0.26, 1]], 0.045);
  },
  grave_beet(k, to, { tops = true } = {}) {
    const m = skin(k, 'beet', '#6a1238', { spots: ['#8a1c4a', '#3a0a20', '#a83a5a'], n: 400, R: 3, rough: 0.5, coat: 0.25, paint: (q, W, H) => { hoops(k, q, W, H, ['#2c0818', '#a8486a'], 60, 0.5, 2); fade(q, W, H, [[0, '#4a2a20', 0.7], [0.25, '#6a1238', 0], [1, '#2a0a18', 0.7]]); } });
    turned(k, to, [[0, 0.86], [0.1, 0.87], [0.3, 0.78], [0.43, 0.56], [0.34, 0.32], [0.12, 0.16], [0.045, 0.06], [0.008, -0.1]], m, { lump: 0.05, bend: u => [0.1 * Math.max(0, u - 0.6), 0] });
    if (tops) tuft(k, to, 6, 0.84, (a, i, o) => { const L = 0.44 + 0.1 * (i % 2); stalk(k, o, [[0.02, 0, 0], [0.08, L * 0.55, 0], [0.18, L, 0]], 0.028, 0.014, '#e01c5a', 7); blade(k, o, 0.36, 0.24, [0.13, L * 0.66, 0], [0, Math.PI / 2, 0], i % 2 ? '#3a5a34' : '#4a7040', { curl: 0.5, wave: 0.12 }); });
  },
  pale_pumpkin(k, to) {
    const m = skin(k, 'pump', '#dcdcc8', { spots: ['#ffffff', '#b8bca8', '#c8c8a8'], n: 500, R: 4, rough: 0.5, coat: 0.25, paint: (q, W, H) => { for (let i = 0; i < 10; i++) { const x = (i + 0.5) / 10 * W, g = q.createLinearGradient(x - 9, 0, x + 9, 0); g.addColorStop(0, 'rgba(110,122,110,0)'); g.addColorStop(0.5, 'rgba(96,110,104,.75)'); g.addColorStop(1, 'rgba(110,122,110,0)'); q.fillStyle = g; q.fillRect(x - 9, 0, 18, H); } fade(q, W, H, [[0, '#8a9a80', 0.7], [0.25, '#dcdcc8', 0], [1, '#8a8a78', 0.6]]); } });
    turned(k, to, [[0, 0.52], [0.09, 0.54], [0.28, 0.67], [0.48, 0.58], [0.6, 0.34], [0.5, 0.1], [0.24, 0.0], [0, 0.04]], m, { ribs: 10, rib: 0.17, nu: 30 }); stalk(k, to, [[0, 0.5, 0], [0.01, 0.68, 0], [0.09, 0.82, 0.02], [0.18, 0.86, 0.02]], 0.075, 0.05, '#5a6a44', 7); stalk(k, to, [[0.04, 0.62, 0.05], [0.24, 0.72, 0.16], [0.3, 0.62, 0.28], [0.4, 0.66, 0.3], [0.42, 0.56, 0.38]], 0.014, 0.006, '#6a8a50', 6); blade(k, to, 0.4, 0.4, [-0.03, 0.62, 0.04], [0.9, 0, 1.1], '#5a7a4c', { wave: 0.12, shape: 0.55 });
  },
  coffin_plum(k, to) {
    const m = skin(k, 'plum', '#3a1a5a', { spots: ['#5a2a7a', '#1c0c30', '#8a5ab0'], n: 220, R: 4, rough: 0.34, coat: 0.55, paint: (q, W, H) => { fade(q, W, H, [[0, '#8a7ac0', 0.6], [0.35, '#3a1a5a', 0], [1, '#5a1440', 0.7]]); for (let i = 0; i < 40; i++) { const x = k.r() * W, y = k.r() * H, R = 10 + k.r() * 26, g = q.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(176,170,220,.2)'); g.addColorStop(1, 'rgba(176,170,220,0)'); q.fillStyle = g; q.fillRect(x - R, y - R, R * 2, R * 2); } q.fillStyle = 'rgba(12,4,24,.85)'; q.fillRect(W * 0.735, 0, 6, H); } });
    fruit(k, to, m, [[0, 0.82], [0.08, 0.84], [0.26, 0.82], [0.42, 0.6], [0.43, 0.34], [0.28, 0.08], [0.1, 0.0], [0, 0.02]], 0.82, '#5a7a4a', { ribs: 1, rib: 0 });
  },
  cinder_yam(k, to) {                                      // lies along x
    const crack = (q, W, H) => { const r = k.r; let j = 0; k.r = () => { j = (j * 16807 + 11) % 2147483647 || 77; return j / 2147483647; }; j = 4242; cracks(k, q, W, H, '#ff7a1c', 26, 5); j = 4242; cracks(k, q, W, H, '#ffd86a', 26, 2); k.r = r; };
    const m = skin(k, 'yam', '#4a2c26', { spots: ['#2a1816', '#6a3c30', '#1a1010', '#7a4a3a'], n: 800, R: 5, rough: 0.85, paint: crack, glowPaint: crack });
    put(k, to, [0, 0.24, 0], [0, 0, Math.PI / 2 - 0.1], 1, o => turned(k, o, [[0, 0.68], [0.05, 0.64], [0.16, 0.44], [0.25, 0.14], [0.24, -0.16], [0.14, -0.46], [0.04, -0.66], [0, -0.74]], m, { lump: 0.1, f: 9, bend: u => [0.1 * Math.sin(u * 3.1), 0.05 * Math.sin(u * 6)] }));
  },
  scorched_corn(k, to, { husk = true } = {}) {              // stands on its stem, 1.2 tall
    const kg = new THREE.SphereGeometry(1, k.hi ? 10 : 6, k.hi ? 8 : 4), cols = ['#ffc42c', '#ffd650', '#f0a01c', '#3a1c0e', '#8a4410'], rows = k.hi ? 22 : 15, around = k.hi ? 14 : 10; k.mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.95, k.seg(20)), k.M('#6a3a10'), [0, 0.68, 0], null, null, to);
    for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) { const u = i / (rows - 1), y = 0.22 + u * 0.95, R = 0.17 * Math.sqrt(Math.max(0.02, 1 - Math.pow(Math.max(0, u - 0.45) / 0.57, 2.4))), a = (j + (i % 2) * 0.5) / around * TAU, burn = Math.sin(a * 2 + u * 6) + k.r() * 1.2 - 0.6; k.mesh(kg, k.M(burn > 0.95 ? cols[3] : burn > 0.65 ? cols[4] : cols[Math.floor(k.r() * 3)], { roughness: 0.3, coat: 0.5 }), [Math.cos(a) * R, y, Math.sin(a) * R], [0, -a, 0], [0.036, 0.95 / rows * 0.58, R / around * 3.3], to); }
    if (husk) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.4; put(k, to, [Math.cos(a) * 0.06, 0.1, Math.sin(a) * 0.06], [0, Math.PI / 2 - a, 0], 1, o => blade(k, o, 0.72 + 0.14 * (i % 2), 0.36, null, [0.16, 0, 0], ['#8a9a3a', '#a8a04a', '#7a8a30'][i % 3], { curl: 0.5 + 0.14 * (i % 2), fold: 0.5, shape: 0.55 })); } k.mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.18, 10), k.M('#a8a860'), [0, 0.06, 0], null, null, to);
  },
  ember_cherry(k, to) {                                    // a pair on one stalk
    const m = skin(k, 'cherry', '#c80c14', { spots: ['#ff3a1c', '#7a0410'], n: 160, R: 5, rough: 0.16, coat: 1, glow: ['#c01804', 0.42], paint: (q, W, H) => fade(q, W, H, [[0, '#5a0410', 0.6], [0.4, '#d8141c', 0], [1, '#ff8a1c', 0.75]]) });
    for (const [x, z, s] of [[-0.3, 0.06, 1], [0.32, 0, 0.94]]) { turned(k, to, [[0, 0.52], [0.07, 0.53], [0.2, 0.57], [0.31, 0.42], [0.28, 0.16], [0.13, 0.01], [0, 0.0]], m, { p: [x, 0, z], s }); stalk(k, to, [[x, 0.5 * s, z], [x * 0.85, 0.8, z], [x * 0.3, 1.1, 0], [0.02, 1.2, 0]], 0.022, 0.026, '#6a8a2c', 7); } blade(k, to, 0.52, 0.28, [0.02, 1.18, 0], [0.5, 0.2, -1.25], '#5aa02c', { teeth: 0.04 }); blade(k, to, 0.4, 0.22, [0.02, 1.18, 0], [0.6, -0.3, 1.2], '#478a24', { teeth: 0.04 });
  },
  frost_radish(k, to, { tops = true } = {}) {
    const m = skin(k, 'radish', '#e8f4ff', { spots: ['#ffffff', '#b8d8f4', '#ffd0e4'], n: 300, R: 4, rough: 0.24, coat: 0.7, paint: (q, W, H) => { fade(q, W, H, [[0, '#e0407a', 1], [0.26, '#f07aa4', 0.85], [0.5, '#f4c8dc', 0.35], [0.7, '#cfe8ff', 0.2], [1, '#7ab8ec', 0.9]]); hoops(k, q, W, H, ['#ffffff', '#8ac0e8'], 34, 0.5, 1.6); } });
    turned(k, to, [[0, 0.9], [0.1, 0.91], [0.28, 0.82], [0.36, 0.62], [0.28, 0.36], [0.11, 0.16], [0.03, 0.02], [0.004, -0.14]], m, { lump: 0.03, bend: u => [-0.1 * Math.max(0, u - 0.6), 0] }); frost(k, to, k.hi ? 22 : 10, (t, i) => { const a = i * 2.4, y = 0.36 + 0.42 * ((i * 0.37) % 1), R = 0.36 - Math.abs(y - 0.62) * 0.34; return [Math.cos(a) * R, y, Math.sin(a) * R]; }, 0.05);
    if (tops) tuft(k, to, 6, 0.88, (a, i, o) => { stalk(k, o, [[0.02, 0, 0], [0.07, 0.2, 0], [0.14, 0.34, 0]], 0.022, 0.012, '#c8e8b0', 6); blade(k, o, 0.44, 0.26, [0.07, 0.17, 0], [0, Math.PI / 2, 0], i % 2 ? '#4aa88a' : '#6ac0a0', { curl: 0.45, wave: 0.12 }); });
  },
  snow_pea(k, to) {                                        // an open pod lying along x
    const pod = k.M('#9fdca0', { roughness: 0.35, coat: 0.5, side: THREE.DoubleSide }), bend = x => 0.16 * x * x;
    k.mesh(grid(k.seg(40), 14, (u, v) => { const x = (u - 0.5) * 1.5, w = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.6), a = 2.1 + v * 4.2; return V(x, 0.2 + bend(x) + Math.sin(a) * 0.2 * w, Math.cos(a) * 0.23 * w); }), pod, null, null, null, to);
    const pm = k.M('#f0fbff', { roughness: 0.22, coat: 0.8, emissive: '#8ac8f0', emissiveIntensity: 0.22 }), pg = new THREE.SphereGeometry(1, k.seg(22), k.seg(16)); [-0.5, -0.27, 0, 0.27, 0.5].forEach((x, i) => k.mesh(pg, pm, [x, 0.17 + bend(x), 0], null, [0.12, 0.13, 0.13, 0.12, 0.095][i] * 1.08, to)); stalk(k, to, [[-0.72, 0.28, 0], [-0.84, 0.36, 0], [-0.98, 0.34, 0.04]], 0.026, 0.018, '#6ab87a', 7); for (const s of [-1, 1]) blade(k, to, 0.2, 0.12, [-0.74, 0.3, 0], [s * 0.9, 0, -1.2], '#5aa86a', { rib: false }); stalk(k, to, [[0.72, 0.28, 0], [0.8, 0.33, 0]], 0.014, 0.003, '#6ab87a', 6);
  },
  glacier_peach(k, to) {
    const m = skin(k, 'peach', '#ffb88a', { spots: ['#ffd8b0', '#ff9a7a', '#ffffff'], n: 700, R: 2.4, rough: 0.6, coat: 0.15, paint: (q, W, H) => { fade(q, W, H, [[0, '#cfeaff', 0.95], [0.3, '#d8ecff', 0.55], [0.55, '#ffb88a', 0], [1, '#f07a6a', 0.6]]); const g = q.createRadialGradient(60, 130, 0, 60, 130, 80); g.addColorStop(0, 'rgba(240,80,96,.8)'); g.addColorStop(1, 'rgba(240,80,96,0)'); q.fillStyle = g; q.fillRect(0, 0, W, H); q.fillStyle = 'rgba(200,70,70,.7)'; q.fillRect(W * 0.735, 0, 5, H); } });
    fruit(k, to, m, [[0, 0.78], [0.07, 0.8], [0.24, 0.86], [0.44, 0.68], [0.48, 0.4], [0.32, 0.1], [0.1, 0.0], [0, 0.02]], 0.78, '#6ab89a', {}); frost(k, to, k.hi ? 20 : 9, (t, i) => { const a = i * 2.4, R = 0.1 + 0.3 * ((i * 0.41) % 1); return [Math.cos(a) * R, 0.86 - R * R * 1.1, Math.sin(a) * R]; }, 0.055);
  },
};
// a tree fruit: its body, its stalk in the dimple and one leaf
function fruit(k, to, mat, prof, top, leaf, o) { turned(k, to, prof, mat, o); stalk(k, to, [[0, top - 0.06, 0], [0.02, top + 0.12, 0], [0.09, top + 0.28, 0.01]], 0.022, 0.032, '#5a3a1c', 7); blade(k, to, 0.42, 0.24, [0.03, top + 0.12, 0], [0.45, 0.25, -1.05], leaf, { curl: 0.35 }); }

// ---- the colours of a tier's tree and herb, for saplings and packets
export const FRUIT_LOOK = { bruised_apple: ['#d8241c', '#5aa032', '#7a5230'], puddle_pear: ['#8ac05a', '#4f9a4c', '#6a5a3a'], coffin_plum: ['#5a2a8a', '#5a7a5a', '#4a3a3a'], ember_cherry: ['#f0281c', '#c86a28', '#3a2420'], glacier_peach: ['#ffb898', '#7ac8b8', '#a8b4bc'] };
export const HERB_LOOK = { cellar_thyme: ['#6fb444', '#c89aff', '#5a3a8a'], sporecap_sage: ['#9ab8a0', '#b05ad8', '#3a5a4a'], gravebloom: ['#5a7a6a', '#dcecff', '#2a3040'], emberleaf: ['#ff6a1c', '#ffd23c', '#6a1c10'], frostmint: ['#7ae0d8', '#ffffff', '#2a6a9a'] };
export { smooth, cracks, fade, streaks, hoops, frost, drops };

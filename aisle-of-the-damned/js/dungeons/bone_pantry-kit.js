// The Bone Pantry's parts (used only by bone_pantry-view.js): the bones from assets/blockout/dun_bone_pantry.glb
// (tools/art/dungeons/bone_pantry.py), the relief pictures of its walls and floors, its printed cloths and labels,
// and the small helpers that merge them into set pieces and stand them along the walls.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const url = p => new URL('../../assets/' + p, import.meta.url).href;
const pic = (n, srgb) => new THREE.TextureLoader().loadAsync(url('tex/bone_pantry_' + n + '.webp')).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; });
const [glb, giants, wallC, wallN, litC, litN] = await Promise.all([new GLTFLoader().loadAsync(url('blockout/dun_bone_pantry.glb')), new GLTFLoader().loadAsync(url('blockout/dun_bone_pantry_giants.glb')), pic('wall_c', true), pic('wall_n'), pic('litter_c', true), pic('litter_n')]);
export const TEX = { wallC, wallN, litC, litN };

// ---- parts: { mat, p, n, c, i }, plain arrays, so they can be merged with a matrix and a tint
export const PARTS = {};
export const C = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export function part(geo, mat, color = '#ffffff', shade = null) {
  const a = geo.attributes, n = a.position.count, q = { mat, p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: new Float32Array(n * 3), i: null, uv: a.uv ? a.uv.array : null }, k = C(color);
  for (let v = 0; v < n; v++) {
    q.p.set([a.position.getX(v), a.position.getY(v), a.position.getZ(v)], v * 3); q.n.set([a.normal.getX(v), a.normal.getY(v), a.normal.getZ(v)], v * 3);
    const s = shade ? shade(q.p[v * 3], q.p[v * 3 + 1], q.p[v * 3 + 2]) : 1; q.c.set(a.color ? [a.color.getX(v), a.color.getY(v), a.color.getZ(v)] : k.map(x => x * s), v * 3);
  }
  q.i = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, v) => v); return q;
}
for (const { scene } of [glb, giants]) for (const o of scene.children) { const q = []; o.traverse(m => { if (m.isMesh) q.push(part(m.geometry, m.material.name.replace(/^srfw_/, ''))); }); if (q.length) PARTS[o.name] = q; }      // (the giants' own great skull takes the place of the small one blown up)

// small shapes in code
export const box = (w, h, d, mat, color, y0 = 0.7) => part(new THREE.BoxGeometry(w, h, d), mat, color, (x, y) => y0 + (1 - y0) * (y / h + 0.5));
/** A round bone or rope through points, r(t) thick, flat < 1 presses it like a rib. */
export function tube(pts, r, mat = 'bone', c0 = '#d9c9a6', c1 = c0, { seg = 14, sides = 6, flat = 1 } = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), P = [], N = [], K = [], I = [], a = C(c0), b = C(c1), T = new THREE.Vector3(), U = new THREE.Vector3(), V = new THREE.Vector3(), q = new THREE.Vector3(); let last = null;
  for (let s = 0; s <= seg; s++) {
    const t = s / seg; cv.getPoint(t, q); cv.getTangent(t, T); if (!last) U.set(0, 1, 0).cross(T).lengthSq() < 0.01 ? U.set(1, 0, 0) : U.set(0, 1, 0); else U.copy(last); V.crossVectors(T, U).normalize(); U.crossVectors(V, T).normalize(); last = U.clone(); const R = typeof r === 'function' ? r(t) : r;
    for (let k = 0; k <= sides; k++) { const w = k / sides * Math.PI * 2, x = Math.cos(w), y = Math.sin(w); P.push(q.x + (U.x * x + V.x * y * flat) * R, q.y + (U.y * x + V.y * y * flat) * R, q.z + (U.z * x + V.z * y * flat) * R); const nx = U.x * x + V.x * y, ny = U.y * x + V.y * y, nz = U.z * x + V.z * y; N.push(nx, ny, nz); const m = 0.86 + 0.14 * Math.sin(t * 31 + w); K.push(...a.map((v, i) => (v + (b[i] - v) * t) * m)); }
    if (s) for (let k = 0; k < sides; k++) { const e = (s - 1) * (sides + 1) + k, f = e + sides + 1; I.push(e, e + 1, f, f, e + 1, f + 1); }
  }
  return { mat, p: Float32Array.from(P), n: Float32Array.from(N), c: Float32Array.from(K), i: I, uv: null };
}
{ // a jar of teeth: the teeth, the lid, and the glass apart (it is drawn see-through)
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const e = new THREE.Euler(), qn = new THREE.Quaternion(), tooth = part(new THREE.ConeGeometry(0.028, 0.062, 3, 1, true), 'bone', '#efe2bd'), join = [];
  for (let k = 0; k < 24; k++) { const a = R() * 6.28, q = Math.sqrt(R()) * 0.075, y = 0.03 + (k / 24) * 0.13; join.push([tooth, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q), qn.setFromEuler(e.set(R() * 6, R() * 6, R() * 6)), new THREE.Vector3(1, 1, 1)), 0.75 + R() * 0.4]); }
  PARTS.jar = [merge(join, 'bone'), part(new THREE.LatheGeometry([[0, 0.262], [0.082, 0.262], [0.09, 0.25], [0.088, 0.225]].map(p => new THREE.Vector2(...p)).reverse(), 10), 'leather', '#5b3a6e')];
  PARTS.glass = [part(new THREE.LatheGeometry([[0.0, 0.004], [0.088, 0.004], [0.104, 0.03], [0.104, 0.17], [0.086, 0.208], [0.08, 0.235]].map(p => new THREE.Vector2(...p)), 12), 'glass', '#cfe6d8')];
}
/** list: [[part, Matrix4, tint number or [r, g, b]]] -> one part */
export function merge(list, mat) {
  let nv = 0, ni = 0; for (const [q] of list) { nv += q.p.length; ni += q.i.length; }
  const o = { mat, p: new Float32Array(nv), n: new Float32Array(nv), c: new Float32Array(nv), i: new Uint32Array(ni), uv: list.some(([q]) => q.uv && mat === 'print') ? new Float32Array(nv / 3 * 2) : null }; let v = 0, w = 0;
  for (const [q, m, tint = 1] of list) {
    const e = m.elements, t = Array.isArray(tint) ? tint : [tint, tint, tint], base = v / 3, flip = m.determinant() < 0; if (o.uv) o.uv.set(q.uv, base * 2);
    for (let k = 0; k < q.p.length; k += 3) {
      const x = q.p[k], y = q.p[k + 1], z = q.p[k + 2], a = q.n[k], b = q.n[k + 1], c = q.n[k + 2]; o.p[v] = e[0] * x + e[4] * y + e[8] * z + e[12]; o.p[v + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; o.p[v + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c, l = Math.hypot(nx, ny, nz) || 1; o.n[v] = nx / l; o.n[v + 1] = ny / l; o.n[v + 2] = nz / l;
      o.c[v] = q.c[k] * t[0]; o.c[v + 1] = q.c[k + 1] * t[1]; o.c[v + 2] = q.c[k + 2] * t[2]; v += 3;
    }
    for (let k = 0; k < q.i.length; k += 3) { o.i[w++] = base + q.i[k]; o.i[w++] = base + q.i[k + (flip ? 2 : 1)]; o.i[w++] = base + q.i[k + (flip ? 1 : 2)]; }
  }
  return o;
}
/** Parts of several stuffs made into one, painted as they were: one draw less for each (small things only). */
export const fuse = (parts, mat = 'bone') => { const apart = parts.filter(q => q.mat === 'glass' || q.mat === 'print'), rest = parts.filter(q => !apart.includes(q)); return rest.length > 1 ? [merge(rest.map(q => [q, M()]), mat), ...apart] : parts; };
export const geometry = q => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q.n, 3)); g.setAttribute('color', new THREE.BufferAttribute(q.c, 3)); if (q.uv) g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(q.uv), 2)); g.setIndex(new THREE.BufferAttribute(q.i instanceof Uint32Array ? q.i : Uint32Array.from(q.i), 1)); return g; };

const M = () => new THREE.Matrix4(), E = new THREE.Euler(), Qn = new THREE.Quaternion(), Vp = new THREE.Vector3(), Vs = new THREE.Vector3();
/** A matrix from a place, turns (x, y, z order YXZ) and a size (number or [x, y, z]). */
export const mx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => M().compose(Vp.set(x, y, z), Qn.setFromEuler(E.set(rx, ry, rz, 'YXZ')), Array.isArray(s) ? Vs.set(...s) : Vs.set(s, s, s));
/** A bone laid from a to b (its +y end at b); thick = across, as a share of a 1 m bone. */
export function along(a, b, thick = 1, twist = 0) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length() || 1; return M().compose(Vp.set(...a), Qn.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), twist)), Vs.set(thick, L, thick)); }
/** Things put together: bag(root matrix).add('skull', matrix, tint) ... .parts() -> one part a material. */
export function bag(root = M()) {
  const by = new Map(), me = {
    add(name, m, tint) { for (const q of typeof name === 'string' ? PARTS[name] : [].concat(name)) { if (!by.has(q.mat)) by.set(q.mat, []); by.get(q.mat).push([q, M().multiplyMatrices(root, m), tint]); } return me; },
    parts: () => [...by].map(([mat, list]) => merge(list, mat)), get empty() { return !by.size; },
  }; return me;
}

// ---- the printed things: four banners (left to right, top half), two signs and the tins' label (bottom half)
export const UV = { banner: k => [k / 4, 0.5, 0.25, 0.5], sale: [0, 0.25, 0.5, 0.25], lane: [0.5, 0.3125, 0.5, 0.1875], tag: k => [0.5 + k / 8, 0.25, 0.125, 0.0625], label: [0, 0, 1, 0.25] };
let sheet = null;
export function printed() {
  if (sheet) return sheet; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); let s = 91; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const skull = (x, y, q, col, hole) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.fillRect(x - q * 0.52, y + q * 0.4, q * 1.04, q * 0.85); g.fillStyle = hole; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * q * 0.42, y + q * 0.12, q * 0.27, q * 0.3, 0, 0, 7); g.fill(); } g.beginPath(); g.moveTo(x, y + q * 0.4); g.lineTo(x - q * 0.13, y + q * 0.7); g.lineTo(x + q * 0.13, y + q * 0.7); g.fill(); for (let k = -2; k <= 2; k++) g.fillRect(x + k * q * 0.2 - 1, y + q * 0.88, 2.5, q * 0.4); };
  const text = (lines, x, y, size, col, gap = 1.05, most = 1e9) => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { const [t, k = 1] = [].concat(l); let s = size * k; do g.font = `900 ${s}px Georgia, serif`; while (g.measureText(t).width > most && --s > 8); g.fillText(t, x, y + i * size * gap); }); };      // (no line wider than most)
  const cloth = (x0, base, ink, draw) => {
    g.save(); g.beginPath(); g.moveTo(x0 + 10, 0); g.lineTo(x0 + 246, 0); let y = 0; for (y = 30; y < 420; y += 30) g.lineTo(x0 + 246 - R() * (R() < 0.2 ? 26 : 7), y); for (let x = 246; x > 10; x -= 18) g.lineTo(x0 + x, 420 + R() * 85); for (y = 400; y > 0; y -= 30) g.lineTo(x0 + 10 + R() * (R() < 0.2 ? 26 : 7), y); g.closePath(); g.clip();
    g.fillStyle = base; g.fillRect(x0, 0, 256, 512); for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(0,0,0,${0.05 + R() * 0.1})`; g.fillRect(x0 + R() * 250, 0, 6 + R() * 16, 512); } g.strokeStyle = ink; g.lineWidth = 7; g.strokeRect(x0 + 30, 22, 196, 380); draw(x0 + 128, ink); for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(20,10,25,${R() * 0.18})`; g.beginPath(); g.arc(x0 + R() * 256, R() * 512, 4 + R() * 30, 0, 7); g.fill(); }
    g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x0 + 40 + R() * 180, 190 + R() * 220, 5 + R() * 13, 9 + R() * 24, R(), 0, 7); g.fill(); } g.restore();
  };
  cloth(0, '#55307a', '#e8d6a0', (x, k) => { skull(x, 105, 44, k, '#55307a'); text([['THE', 0.62], 'BONE', ['PANTRY', 0.86]], x, 205, 58, k, 1.05, 156); text([['est. 1066', 1]], x, 372, 25, k); });
  cloth(256, '#b9ac90', '#43205c', (x, k) => { text(['BUY', 'ONE', ['BURY', 0.95], 'ONE'], x, 85, 66, k, 1.05, 156); skull(x, 335, 26, k, '#b9ac90'); });
  cloth(512, '#7a2430', '#ecd9a8', (x, k) => { text([['EVERYTHING', 0.52], ['MUST', 1.1], ['GO', 1.7], ['eventually', 0.55]], x, 90, 62, k, 1.12, 156); });
  cloth(768, '#2f3a63', '#d9dff0', (x, k) => { text([['10', 1.9], ['SOULS', 0.92], ['OR', 0.6], ['LESS', 0.92]], x, 100, 60, k, 1.08, 156); skull(x, 345, 27, k, '#2f3a63'); });
  const board = (x, y, w, h, base, draw) => { g.fillStyle = base; g.fillRect(x, y, w, h); for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(60,30,20,${R() * 0.12})`; g.fillRect(x + R() * w, y, 3 + R() * 9, h); } draw(x + w / 2, y + h / 2); };
  board(0, 512, 512, 256, '#d8c596', x => { g.strokeStyle = '#8d2430'; g.lineWidth = 12; g.strokeRect(16, 528, 480, 224); text([['FRESH HEADS', 0.7], ['2 for 1', 1.35]], x, 592, 72, '#8d2430', 1.35); });
  board(512, 512, 512, 192, '#251538', x => { text([['LANE', 0.6], ['13', 2]], x, 545, 62, '#d3a8ff', 1.15); });
  ['9 bones', '1 soul', '2 for 1', 'FRESH'].forEach((t, i) => { const x = 512 + i * 128, red = i > 1; g.fillStyle = red ? '#8d2430' : '#f1e6c4'; g.fillRect(x, 704, 128, 64); g.fillStyle = red ? '#f1e6c4' : '#8d2430'; g.fillRect(x + 4, 708, 120, 9); text([t], x + 64, 742, red ? 31 : 33, red ? '#f6ecd0' : '#2a1420'); });      // the price tags on the shelves
  board(0, 768, 1024, 256, '#e6dbbb', () => { g.fillStyle = '#ffffff'; g.fillRect(0, 768, 1024, 26); g.fillRect(0, 998, 1024, 26); for (const x of [256, 768]) { g.fillStyle = '#2a1838'; g.fillRect(x - 190, 806, 380, 180); skull(x - 118, 872, 42, '#e6dbbb', '#2a1838'); text([['SHELF', 1], ['STABLE', 0.86], ['dead since 1066', 0.36]], x + 52, 852, 56, '#e6dbbb', 1); } });
  sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 6; return sheet;
}
// Eight stones for the floors of the side rooms, 4 x 2 on a sheet, and a row of four paintings for those of the dens: how deep the letters are cut (white = cut)
let stones = null;
export function gravestones() {
  if (stones) return stones; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = g.strokeStyle = '#fff';
  [['HERE LIES', 'DEREK', 'BEST BEFORE', '1350'], ['IN LOVING', 'BULK', 'ONE DOZEN', 'AUNTS'], ['GONE TO', 'AISLE 9', 'NEVER', 'SEEN AGAIN'], ['BUY ONE', 'BURY', 'ONE', 'FREE'], ['OUR DEAR', 'NAN', 'SHE HAD', 'A COUPON'], ['SIR OSWIN', 'SLAIN', 'BY A WET', 'FLOOR'], ['STAFF', 'ONLY', 'KNOCK', 'TWICE'], ['HERE LIES', 'GWEN', 'NO REFUNDS', '1066']].forEach((t, i) => {
    const x = 128 + (i % 4) * 256, y = (i >> 2) * 384; g.lineWidth = 5; g.beginPath(); g.moveTo(x - 104, y + 362); g.lineTo(x - 104, y + 76); g.quadraticCurveTo(x - 100, y + 22, x, y + 20); g.quadraticCurveTo(x + 100, y + 22, x + 104, y + 76); g.lineTo(x + 104, y + 362); g.closePath(); g.stroke();
    g.beginPath(); g.arc(x, y + 66, 25, 0, 7); g.fill(); g.fillRect(x - 13, y + 80, 26, 20); g.fillStyle = '#000'; for (const s of [-1, 1]) { g.beginPath(); g.arc(x + s * 10, y + 68, 7, 0, 7); g.fill(); } g.fillStyle = '#fff'; t.forEach((l, j) => { let s = [36, 66, 36, 44][j]; do g.font = `900 ${s}px Georgia, serif`; while (g.measureText(l).width > 190 && s-- > 12); g.fillText(l, x, y + [136, 194, 256, 306][j]); }); });
  // and under them what is painted on the floors of the dens
  [['AISLE', '9'], ['AISLE', '6½'], ['FRESH', '2-4-1'], ['SALE', 'ends never']].forEach((t, i) => { const x = 128 + i * 256; t.forEach((l, j) => { let s = [58, i === 3 ? 40 : 150][j] * (i === 3 && !j ? 1.7 : 1); do g.font = `900 ${s}px Georgia, serif`; while (g.measureText(l).width > 205 && s-- > 12); g.fillText(l, x, 768 + (i === 3 ? [112, 178] : [66, 156])[j]); }); });
  stones = new THREE.CanvasTexture(c); stones.anisotropy = 6; stones.generateMipmaps = true; return stones;
}
/** A flat printed piece w x h (its middle at the top edge for cloths), uv from UV; nx columns so it can sway. */
export function print(w, h, [u, v, a, b], { nx = 1, ny = 1, hang = false } = {}) { const g = new THREE.PlaneGeometry(w, h, nx, ny); if (hang) g.translate(0, -h / 2, 0); const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, u + t.getX(i) * a, v + t.getY(i) * b); return g; }
{ const g = new THREE.CylinderGeometry(0.0905, 0.0905, 0.178, 10, 1, true); const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i), t.getY(i) * 0.25); g.translate(0, 0.105, 0); const make = P => { const tin = part(new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), 10), 'print', '#a59eae'); tin.uv = Float32Array.from({ length: tin.p.length / 3 * 2 }, (_, i) => i % 2 ? 0.2375 : 0.02); return [merge([[tin, M()], [part(g, 'print'), M()]], 'print')]; };
  PARTS.canLabel = make([[0.089, 0], [0.089, 0.21], [0.08, 0.207], [0.077, 0.197], [0, 0.198]]); PARTS.canShelf = make([[0.089, 0], [0.089, 0.21], [0, 0.207]]); PARTS.can = []; }      // (tin and label in one, a flat lid for the hundreds on shelves: the tin's paint is a white spot of the sheet)

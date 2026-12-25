// The stable that stands in every town and hub (js/horse-sites.js): a small open-fronted barn under a shingle roof with a
// checkout sign, hay, a trough, a lantern, a hitching rail and the horse you will ride. Built here in code; its geometry
// is made once and shared by all of them. Local axes as js/horse-paths.js has them: the open side looks along +z.
//
//   const s = makeStable(coat)     THREE.Group; s.userData.tick(dt, night 0..1, horseHome)   s.userData.free()
import * as THREE from 'three';
import { dress } from './surfaces.js';
import { makeHorse } from './horse-model.js';
import { HORSE_AT } from './horse-paths.js';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t;
let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, vary = a => 1 - a + 2 * a * r();
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

// boxes and tubes into one list of triangles per material, painted per corner: dirt below, wear on the edges
class Bits {
  constructor() { this.m = {}; }
  of(name) { return this.m[name] ||= { p: [], n: [], c: [], u: [], i: [] }; }
  // a box of half sizes h at c, turned by rot, chamfered by b; the grain runs along its longest side
  box(name, c, h, rot = [0, 0, 0], paint = [1, 1, 1], b = 0.02, taper = 1) {
    const M = this.of(name), e = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), v = new THREE.Vector3(), n = new THREE.Vector3(), off = [r() * 7, r() * 7], long = h.indexOf(Math.max(...h)); b = Math.min(b, ...h.map(x => x * 0.45));
    const vert = (q, m) => { v.set(q[0] * (q[1] > 0 ? taper : 1), q[1], q[2] * (q[1] > 0 ? taper : 1)); const a = (long + 1) % 3, d = (long + 2) % 3, side = Math.abs(m[a]) > Math.abs(m[d]) ? d : a; M.u.push(q[long] + off[0], q[side] + off[1]); v.applyQuaternion(e); n.set(...m).normalize().applyQuaternion(e); const y = c[1] + v.y, dirt = lerp(0.62, 1, Math.min(1, Math.max(0, y / 0.7))) * (n.y < -0.5 ? 0.6 : 1) * (0.94 + 0.12 * r()); M.p.push(c[0] + v.x, y, c[2] + v.z); M.n.push(n.x, n.y, n.z); M.c.push(paint[0] * dirt, paint[1] * dirt, paint[2] * dirt); return M.p.length / 3 - 1; };
    const face = (q, m) => { const k = q.map(x => vert(x, m)); M.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); };
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const u = (a + 1) % 3, w = (a + 2) % 3, at = (x, y) => { const q = [0, 0, 0]; q[a] = s * h[a]; q[u] = x * (h[u] - b); q[w] = y * (h[w] - b); return q; }, m = [0, 0, 0]; m[a] = s; const o = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]; face(s > 0 ? o : o.reverse(), m);
      // the worn edge between this face and the next one round
      for (const t of [-1, 1]) { const A = z => { const q = [0, 0, 0]; q[a] = s * h[a]; q[u] = t * (h[u] - b); q[w] = z * (h[w] - b); return q; }, B = z => { const q = [0, 0, 0]; q[a] = s * (h[a] - b); q[u] = t * h[u]; q[w] = z * (h[w] - b); return q; }, k = [0, 0, 0]; k[a] = s; k[u] = t; const o2 = [A(-1), B(-1), B(1), A(1)]; face(s * t > 0 ? o2 : o2.reverse(), k); }
    }
  }
  tube(name, pts, rad, paint, m = 7) {
    const M = this.of(name), P = pts.map(p => new THREE.Vector3(...p)), T = new THREE.Vector3(), S = new THREE.Vector3(), U = new THREE.Vector3(), rows = []; let len = 0;
    P.forEach((p, i) => { T.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(0, i - 1)]).normalize(); S.set(Math.abs(T.y) > 0.8 ? 1 : 0, Math.abs(T.y) > 0.8 ? 0 : 1, 0).cross(T).normalize(); U.crossVectors(T, S); if (i) len += p.distanceTo(P[i - 1]); const R = pts[i][3] ?? rad, row = []; for (let k = 0; k <= m; k++) { const a = k / m * TAU, x = Math.cos(a), y = Math.sin(a), n = S.clone().multiplyScalar(x).addScaledVector(U, y); M.p.push(p.x + n.x * R, p.y + n.y * R, p.z + n.z * R); M.n.push(n.x, n.y, n.z); M.u.push(len, a * R); const q = 0.75 + 0.3 * Math.max(0, n.y); M.c.push(paint[0] * q, paint[1] * q, paint[2] * q); row.push(M.p.length / 3 - 1); } rows.push(row); });
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < m; k++) M.i.push(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]);
    for (const [row, s] of [[rows[0], 1], [rows.at(-1), 0]]) for (let k = 1; k < m - 1; k++) M.i.push(row[0], row[s ? k + 1 : k], row[s ? k : k + 1]);
  }
  geo(name) { const M = this.m[name], g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', M.p, 3], ['normal', M.n, 3], ['color', M.c, 3], ['uv', M.u, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(M.i); g.computeBoundingSphere(); g.userData.shared = true; return g; }
}

const WOOD = col('#8b5f3a'), OLD = col('#a37c52'), BEAM = col('#64412a'), RED = col('#a5382c'), CREAM = col('#eadbb8'), STONE = col('#a39a8a'), HAY = col('#d6b25a'), IRON = col('#4a4845'), GOLD = col('#d8a640');
const k3 = (c, k) => c.map(v => v * k);
function build() {
  const B = new Bits();
  // stone footing, plank walls behind and at the sides, posts and beams
  for (let x = -3.15; x < 3.2; x += 0.42) B.box('srfw_stone_block', [x + 0.05, 0.22, -2.4], [0.2, 0.22 * vary(0.1), 0.14], [0, vary(0.05) - 1, 0], k3(STONE, vary(0.12)), 0.04);
  for (const s of [-1, 1]) for (let z = -2.2; z < 0.3; z += 0.42) B.box('srfw_stone_block', [s * 3.2, 0.22, z + 0.05], [0.14, 0.22 * vary(0.1), 0.2], [0, vary(0.05) - 1, 0], k3(STONE, vary(0.12)), 0.04);
  for (let x = -3.1; x < 3.15; x += 0.27) B.box('srf_planks', [x + 0.02, 1.4, -2.38], [0.128, 1.0, 0.035], [0, 0, (vary(0.01) - 1)], k3(WOOD, vary(0.16)));
  for (const s of [-1, 1]) for (let z = -2.2; z < 0.3; z += 0.27) { const top = 2.35 + (1 - Math.abs(z + 1.05) / 1.95) * 1.2; B.box('srf_planks', [s * 3.18, (0.42 + top) / 2, z + 0.06], [0.035, (top - 0.42) / 2, 0.128], [vary(0.01) - 1, 0, 0], k3(s > 0 ? WOOD : OLD, vary(0.16))); }
  for (const x of [-3.2, 0, 3.2]) { B.box('srf_timber', [x, 1.2, 0.36], [0.11, 1.2, 0.11], [0, 0, 0], BEAM, 0.03); B.box('srfw_stone_block', [x, 0.12, 0.36], [0.19, 0.13, 0.19], [0, 0, 0], STONE, 0.05); B.box('srf_timber', [x, 1.25, -2.36], [0.1, 1.25, 0.1], [0, 0, 0], BEAM, 0.03);
    for (const s of x ? [-Math.sign(x)] : [-1, 1]) B.box('srf_timber', [x + s * 0.32, 2.12, 0.36], [0.05, 0.4, 0.05], [0, 0, -s * 0.85], BEAM, 0.015); }
  B.box('srf_timber', [0, 2.42, 0.36], [3.42, 0.11, 0.12], [0, 0, 0], BEAM, 0.03); B.box('srf_timber', [0, 2.42, -2.36], [3.42, 0.1, 0.1], [0, 0, 0], BEAM, 0.03);
  // the two stalls: half doors with a cross brace, one ajar; a partition; hay inside
  const gate = (x, z, turn) => { const c = Math.cos(turn), s = Math.sin(turn), at = (u, y, v = 0) => [x + u * c + v * s, y, z - u * s + v * c]; for (let i = 0; i < 9; i++) B.box('srf_planks', at(0.16 + i * 0.3, 0.66), [0.14, 0.46 * vary(0.03), 0.03], [0, turn, 0], k3(RED, vary(0.13))); for (const y of [0.32, 1.0]) B.box('srf_planks', at(1.36, y, 0.05), [1.34, 0.065, 0.028], [0, turn, 0], CREAM); B.box('srf_planks', at(1.36, 0.66, 0.05), [1.36, 0.055, 0.024], [0, turn, 0.24], CREAM); };
  gate(-3.03, 0.36, 0); gate(0.17, 0.36, -0.0); for (let y = 0.35; y < 1.5; y += 0.3) B.box('srf_planks', [0, y, -1.0], [0.04, 0.14, 1.3], [0, 0, 0], k3(WOOD, vary(0.1)));
  // the roof: courses of shingles that never quite line up, moss at the back, the ridge boards
  const slope = Math.atan2(1.35, 2.05), L = Math.hypot(1.35, 2.05), tones = ['#7a5a42', '#8c6a4c', '#6c5244', '#94785a', '#7f6350'].map(col), moss = col('#6f7f45');
  for (const s of [1, -1]) { B.box('srf_planks', [0, 2.93, -1.05 + s * 1.0], [3.62, 0.035, L / 2], [s * slope, 0, 0], k3(BEAM, 0.8), 0.01);
    const rows = 10; for (let j = 0; j < rows; j++) { let x = -3.72 - r() * 0.12; const t = (j + 0.5) / rows; while (x < 3.66) { const w = 0.15 + r() * 0.1, e = r() * 0.05; const y = 2.33 + 1.35 * t + 0.095, z = -1.05 + s * (2.05 * (1 - t) + e); const mossy = s < 0 && r() < 0.4 - t * 0.35 || r() < 0.03; B.box('srf_shingle_wood', [Math.min(x + w, 3.72), y + r() * 0.012, z], [w - 0.008, 0.024, 0.185], [s * (slope - 0.1), (r() - 0.5) * 0.05, 0], k3(mossy ? moss : tones[(r() * 5) | 0], vary(0.13) * lerp(0.9, 1.12, t)), 0.012); x += w * 2; } } }
  for (let i = 0; i < 7; i++) B.box('srf_timber', [-3.2 + i * 1.066, 3.8 + r() * 0.015, -1.05], [0.545, 0.055, 0.13], [0, 0, (r() - 0.5) * 0.02], k3(BEAM, 1.15 * vary(0.1)), 0.03);
  for (const s of [-1, 1]) for (const t of [-1, 1]) B.box('srf_timber', [s * 3.72, 3.0, -1.05 + t * 1.02], [0.045, 0.1, L / 2 + 0.05], [t * slope, 0, 0], RED, 0.02);
  // the weather vane: a horse shoe on a trolley wheel
  B.tube('srfw_iron', [[-1.9, 3.8, -1.05], [-1.9, 4.6, -1.05]], 0.02, IRON); B.tube('srfw_iron', Array.from({ length: 12 }, (_, i) => { const a = -0.7 + i / 11 * (Math.PI + 1.4); return [-1.9 + Math.cos(a) * 0.17, 4.76 + Math.sin(a) * 0.2, -1.05, 0.03]; }), 0.03, GOLD); B.box('srfw_iron', [-1.9, 4.45, -1.05], [0.34, 0.015, 0.015], [0, 0.5, 0], IRON); B.box('srfw_iron', [-1.62, 4.45, -1.2], [0.07, 0.05, 0.01], [0, 0.5, 0], IRON);
  // the sign's posts, standing off the front beam, and its frame
  for (const x of [-1.25, 1.25]) B.box('srf_timber', [x, 2.95, 0.98], [0.05, 0.55, 0.05], [0, 0, 0], BEAM, 0.015);
  for (const y of [2.64, 3.44]) B.box('srf_timber', [0, y, 1.06], [1.62, 0.05, 0.06], [0, 0, 0], BEAM, 0.02); for (const x of [-1.6, 1.6]) B.box('srf_timber', [x, 3.04, 1.06], [0.05, 0.44, 0.06], [0, 0, 0], BEAM, 0.02);
  // bales, a trough with apples, a sack, a barrow's worth of carrots
  for (const [x, y, z, t] of [[-3.0, 0.23, 0.95, 0.1], [-2.95, 0.68, 0.92, -0.18], [-2.6, 1.0, -1.5, 0.3], [2.2, 0.24, -1.6, 0.1], [2.3, 0.7, -1.7, -0.2]]) { B.box('srf_thatch', [x, y, z], [0.46, 0.225, 0.3], [0, t, 0], k3(HAY, vary(0.08)), 0.06); for (const q of [-0.22, 0.22]) B.box('srfw_leather', [x + q * Math.cos(t), y, z - q * Math.sin(t)], [0.014, 0.232, 0.307], [0, t, 0], col('#7a3520'), 0.004); }
  for (const [x, z, a, w] of [[-0.85, 0.72, 0, 0.72], [-0.85, 1.14, 0, 0.72]]) B.box('srf_planks', [x, 0.36, z], [w, 0.2, 0.035], [z > 0.9 ? 0.16 : -0.16, 0, 0], k3(OLD, vary(0.1))); for (const x of [-1.55, -0.15]) B.box('srf_planks', [x, 0.36, 0.93], [0.035, 0.2, 0.24], [0, 0, 0], WOOD); for (const x of [-1.35, -0.35]) B.box('srf_timber', [x, 0.1, 0.93], [0.06, 0.1, 0.26], [0, 0, 0], BEAM);
  // the rail and its posts, a horseshoe nailed to each
  for (const z of [2.05, 3.25]) { B.box('srf_timber', [2.45, 0.6, z], [0.075, 0.62, 0.075], [0, 0.2, 0], OLD, 0.03); B.box('srf_timber', [2.45, 1.24, z], [0.1, 0.035, 0.1], [0, 0.2, 0], RED, 0.015); } B.tube('srf_timber', [[2.45, 0.98, 1.85], [2.46, 0.96, 2.65], [2.45, 0.99, 3.45]], 0.05, WOOD, 8);
  // lanterns: one on the left post's bracket, one on the rail
  for (const [x, y, z] of LAMPS) { B.box('srfw_iron', [x, y + 0.16, z], [0.1, 0.03, 0.1], [0, 0, 0], IRON, 0.02, 0.5); B.box('srfw_iron', [x, y - 0.15, z], [0.09, 0.022, 0.09], [0, 0, 0], IRON, 0.01); for (const a of [-1, 1]) for (const b of [-1, 1]) B.box('srfw_iron', [x + a * 0.075, y, z + b * 0.075], [0.009, 0.15, 0.009], [0, 0, 0], IRON, 0.002); B.tube('srfw_iron', [[x, y + 0.18, z], [x, y + 0.28, z]], 0.012, IRON, 5); }
  B.tube('srfw_iron', [[-3.2, 2.2, 0.45], [-3.2, 2.27, 0.75], [-3.2, 2.24, 1.02]], 0.022, IRON, 6);
  B.tube('srfw_iron', [[2.45, 1.25, 3.25], [2.45, 1.95, 3.25], [2.45, 2.02, 3.32], [2.45, 1.98, 3.4]], 0.022, IRON, 6);
  return B;
}
const LAMPS = [[-3.2, 1.94, 1.02], [2.45, 1.68, 3.4]];

// the flat things: trodden earth and straw underfoot, the light the lanterns throw
function ground() {
  const p = [], c = [], i = [], N = 30, R = 5, dirt = col('#8a6c44');
  for (let j = 0; j <= R; j++) for (let a = 0; a < N; a++) { const t = j / R, an = a / N * TAU, w = 1 + 0.09 * Math.sin(an * 3 + 1) + 0.06 * Math.sin(an * 7); p.push(Math.cos(an) * 4.0 * t * w, 0, 1.05 + Math.sin(an) * 2.75 * t * w); const q = 0.86 + 0.28 * r(); c.push(dirt[0] * q, dirt[1] * q, dirt[2] * q, t > 0.99 ? 0 : t > 0.7 ? 0.55 : 0.85); }
  for (let j = 0; j < R; j++) for (let a = 0; a < N; a++) { const b = (a + 1) % N, A = j * N + a, B = j * N + b; i.push(A, B, B + N, A, B + N, A + N); }
  for (let k = 0; k < 190; k++) { const an = r() * TAU, d = Math.sqrt(r()), x = Math.cos(an) * 3.5 * d, z = 0.9 + Math.sin(an) * 2.3 * d, t = r() * TAU, l = 0.08 + r() * 0.13, q = 0.8 + r() * 0.5, n = p.length / 3, dx = Math.cos(t) * l, dz = Math.sin(t) * l, w = 0.011; p.push(x - dx - dz * w / l, 0.012, z - dz + dx * w / l, x + dx, 0.03 * r() + 0.01, z + dz, x - dx + dz * w / l, 0.012, z - dz - dx * w / l); for (let m = 0; m < 3; m++) c.push(HAY[0] * q, HAY[1] * q, HAY[2] * q, 1); i.push(n, n + 1, n + 2, n, n + 2, n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => +(k % 3 === 1)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4)); g.setIndex(i); g.userData.shared = true; return g;
}
function signTexture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#1f5a49'; g.fillRect(0, 0, 768, 192); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(0, r() * 192, 768, 1 + r() * 4); }
  g.strokeStyle = '#e8cf8a'; g.lineWidth = 6; g.strokeRect(12, 12, 744, 168); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f8edc8'; g.shadowColor = '#0009'; g.shadowOffsetY = 4;
  g.font = '700 86px "Barlow Condensed", "Arial Narrow", Impact, sans-serif'; g.fillText('EXPRESS LANE', 384, 74); g.font = '700 42px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillStyle = '#ffd34a'; g.fillText('4 HOOVES OR FEWER', 384, 142);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let S = null;
function parts() {
  if (S) return S;
  const B = build(), share = m => { m.userData.shared = true; return m; }, solid = [];
  for (const name of Object.keys(B.m)) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); m.name = name; if (/iron/.test(name)) { m.roughness = 0.5; m.metalness = 0.35; } solid.push([B.geo(name), share(dress(m))]); }
  const pool = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, '#ffffff'); q.addColorStop(0.35, '#8a8a8a'); q.addColorStop(1, '#000000'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const plane = (w, h) => { const g = new THREE.PlaneGeometry(w, h); g.userData.shared = true; return g; }, bulb = new THREE.SphereGeometry(0.062, 10, 8); bulb.scale(1, 1.5, 1); bulb.userData.shared = true;
  return S = { solid, floor: ground(), floorM: share(new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), sign: plane(3.14, 0.785), signM: share(new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0 })),
    pool: plane(1, 1), poolM: share(new THREE.MeshBasicMaterial({ map: pool, color: '#ffb35a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, fog: false })), bulb, bulbM: share(new THREE.MeshStandardMaterial({ color: '#ffe2a8', emissive: '#ffa63c', emissiveIntensity: 1 })) };
}
export function makeStable(coat = 0) {
  const s = parts(), g = new THREE.Group(); g.name = 'stable'; s.signM.emissiveMap = s.signM.map;
  const put = (geo, m, x = 0, y = 0, z = 0, cast = false) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.castShadow = cast; k.receiveShadow = true; g.add(k); return k; };
  for (const [geo, m] of s.solid) put(geo, m, 0, 0, 0, true);
  put(s.floor, s.floorM, 0, 0.02, 0).renderOrder = 1; put(s.sign, s.signM, 0, 3.04, 1.1);
  for (const [x, y, z] of LAMPS) { put(s.bulb, s.bulbM, x, y - 0.03, z).receiveShadow = false; const p = put(s.pool, s.poolM, x * 0.82, 0.05, z + 0.5); p.rotation.x = -Math.PI / 2; p.scale.set(7.5, 6.5, 1); p.renderOrder = 2; p.receiveShadow = false; }
  const horse = makeHorse(coat); horse.position.set(HORSE_AT[0], 0, HORSE_AT[1]); g.add(horse);
  g.userData.horse = horse; g.userData.solid = s.solid.reduce((n, [q]) => n + q.index.count / 3, 0);
  g.userData.tick = (dt, night, home) => { horse.visible = home; if (home && dt) horse.userData.pose(dt, 0, 0); s.poolM.opacity = night * 0.42; s.bulbM.emissiveIntensity = 0.7 + night * 3; s.signM.emissiveIntensity = 0.24 + night * 0.14; };
  g.userData.free = () => horse.userData.free();
  return g;
}

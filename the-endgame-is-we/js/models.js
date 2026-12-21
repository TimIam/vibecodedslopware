// The Endgame is We: the models this game adds, built here rather than loaded, out of the 3D game's own materials so
// that every graphics style paints them its own way. The new hero classes are the first game's heroes wearing
// something new. dress() puts them all where the renderer looks for models; it runs again whenever files arrive.
import * as THREE from 'three';
import { models, toon } from '/the-endgame-is-3d/js/assets3d.js';
import { style, graphics } from '/the-endgame-is-3d/js/style3d.js';
import { SPECIALS } from './pair.js';

const TAU = Math.PI * 2;
// how far a style pulls a plain colour its own way
const PULL = { ashen: ['#33262c', 0.42], moonrise: ['#3d4c8c', 0.28], sugar: ['#ffd9f2', 0.34], storm: ['#e08a36', 0.12], choir: ['#4d4a3c', 0.42], brass: ['#96683f', 0.28], dust: ['#7d6540', 0.34], storybook: ['#ffe9b8', 0.06] }[style] || ['#ffffff', 0];
export const tone = (hex, k = 1) => new THREE.Color(hex).lerp(new THREE.Color(PULL[0]), PULL[1] * k);
const cache = new Map();
const mat = (hex, role = 'wood', k = 1) => { const key = hex + role + k; let m = cache.get(key); if (!m) { m = toon({ color: tone(hex, k), role }); m.name = role; m.userData.role = role + '_we'; cache.set(key, m); } return m; };
const glowMat = hex => { const key = 'g' + hex; let m = cache.get(key); if (!m) { m = toon({ color: hex, role: 'glow' }); if (m.emissive) { m.emissive.set(hex); m.emissiveIntensity = 0.7; } m.name = 'glow'; m.userData.role = 'glow_we'; cache.set(key, m); } return m; };
const heartShape = (() => { const s = new THREE.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-0.35, -0.6, -1.05, -0.2, -1, 0.32); s.bezierCurveTo(-0.95, 0.85, -0.25, 0.95, 0, 0.42); s.bezierCurveTo(0.25, 0.95, 0.95, 0.85, 1, 0.32); s.bezierCurveTo(1.05, -0.2, 0.35, -0.6, 0, -1); return s; })();

const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl: (a, b, h, n = 14, open = false) => new THREE.CylinderGeometry(a, b, h, n, 1, open),
  ball: (r, n = 12) => new THREE.SphereGeometry(r, n, Math.ceil(n * 0.7)), cone: (r, h, n = 14) => new THREE.ConeGeometry(r, h, n), tor: (r, t, n = 24, arc = TAU) => new THREE.TorusGeometry(r, t, 7, n, arc),
  rock: (r, s) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 0.9 + s) * Math.sin(y * 1.1 + s * 2) + 0.12 * Math.sin(z * 1.3 + s * 3 + x); p.setXYZ(i, x * k, y * k * 0.85, z * k); } g.computeVertexNormals(); return g; },
  heart: (r, d) => { const g = new THREE.ExtrudeGeometry(heartShape, { depth: d / r, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -d / r / 2); g.scale(r, r, r); return g; },
};
// a little builder: b.put(geometry, material, x, y, z, rx, ry, rz)
function build(f) {
  const g = new THREE.Group();
  const put = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  f(put, g); return g;
}
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

const WOOD = '#8f5f3c', DARK = '#5c3b27', WHITE = '#fbf3e8', PINK = '#f0709f', ROSE = '#c93a68', GOLD = '#e6b84a', STONE = '#a9a49b', STONE2 = '#837e78', IRON = '#565b66', RED = '#c8453b';
const flowers = (put, n, f, cols = ['#ff8fb8', '#ffd1e0', '#fff4e6', '#e0507f', '#ffcf70'], r = 1.1, seed = 5) => { const R = rng(seed); for (let i = 0; i < n; i++) { const [x, y, z] = f(i / n, R); put(G.ball(r * (0.7 + R() * 0.6), 7), mat(cols[i % cols.length], 'petal', 0.6), x + (R() - 0.5), y + (R() - 0.5), z + (R() - 0.5) * 1.6); if (i % 3 === 0) put(G.ball(r * 1.05, 6), mat('#6f9a4a', 'leaf'), x + (R() - 0.5) * 2, y - 0.4, z + (R() - 0.5) * 1.8); } };

const blossom = seed => build(put => {
  const R = rng(seed), trunk = mat('#6d4633'), c = ['#ffb3cf', '#ffc9de', '#ff9cc0', '#fff0f5'];
  put(G.cyl(0.9, 1.5, 8, 8), trunk, 0, 4, 0, 0, 0, 0.06); for (const [a, l] of [[0.5, 5], [2.6, 5.4], [4.5, 4.6]]) put(G.cyl(0.4, 0.7, l, 6), trunk, Math.cos(a) * 1.8, 8.6, Math.sin(a) * 1.8, Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
  for (let i = 0; i < 13; i++) { const a = i * 2.4 + seed, r = i ? 2.4 + R() * 2.6 : 0; put(G.ball(2.2 + R() * 1.3, 9), mat(c[i % 4], 'leaf_pink', 0.5), Math.cos(a) * r, 11.4 + R() * 4.4 - r * 0.35, Math.sin(a) * r).scale.y = 0.82; }
});
const stump = seed => build(put => { const R = rng(seed); put(G.cyl(1.2, 1.5, 1.6, 8), mat('#6d4633'), 0, 0.8); put(G.cyl(0.7, 1.1, 8, 8), mat('#6d4633'), 5, 1, 0, 0, 0.2, 1.5); for (let i = 0; i < 9; i++) put(G.ball(1.6 + R(), 8), mat(i % 2 ? '#ffb3cf' : '#ffd6e6', 'leaf_pink', 0.5), 8 + R() * 6, 1.2, (R() - 0.5) * 8).scale.y = 0.6; });
const PROPS = {
  we_table: () => build(put => {
    put(G.cyl(5.2, 6, 4.4, 18), mat('#f4ece0', 'cloth'), 0, 2.2); put(G.cyl(5.35, 5.35, 0.35, 18), mat(WHITE, 'cloth'), 0, 4.6); put(G.cyl(2, 5.3, 0.1, 18), mat('#f5a9c4', 'cloth'), 0, 4.83);
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.6; put(G.cyl(1.15, 0.9, 0.2, 10), mat('#ffffff', 'plaster'), Math.cos(a) * 3.6, 4.95, Math.sin(a) * 3.6); put(G.cyl(0.42, 0.2, 1.3, 7), mat('#f3d98a', 'gem'), Math.cos(a + 0.45) * 3.4, 5.5, Math.sin(a + 0.45) * 3.4); }
    put(G.cyl(0.8, 0.6, 1.6, 9), mat(PINK, 'plaster'), 0, 5.6); flowers(put, 7, (k, R) => [Math.cos(k * TAU) * 0.9, 7 + R(), Math.sin(k * TAU) * 0.9], undefined, 0.75);
  }),
  we_table__down: () => build(put => { put(G.cyl(5.2, 5.2, 0.4, 18), mat(WHITE, 'cloth'), 1, 2.4, 0, 0, 0, 1.0); put(G.cyl(6, 6.4, 0.5, 14), mat('#f4ece0', 'cloth'), -1, 0.3); flowers(put, 6, (k, R) => [R() * 8 - 4, 0.6, R() * 8 - 4], undefined, 0.6); for (let i = 0; i < 4; i++) put(G.cyl(1, 0.9, 0.15, 8), mat('#ffffff', 'plaster'), i * 2.6 - 4, 0.7, (i % 2) * 5 - 2.5, 0.3 * i, 0, 0.2); }),
  we_chair: () => build(put => { for (const x of [-1, 1]) for (const z of [-1, 1]) put(G.cyl(0.18, 0.18, 2.4, 5), mat(GOLD, 'gold'), x, 1.2, z); put(G.box(2.5, 0.35, 2.5), mat(WHITE, 'cloth'), 0, 2.5); put(G.box(0.25, 3, 2.3), mat(GOLD, 'gold'), -1.15, 4.1); put(G.ball(0.6, 7), mat(PINK, 'petal'), -1.3, 4.6); }),
  we_chair__down: () => build(put => { put(G.box(2.5, 0.35, 2.5), mat(WHITE, 'cloth'), 0, 1.1, 0, 0, 0, 1.3); put(G.box(3, 0.25, 2.3), mat(GOLD, 'gold'), 1.4, 0.3); }),
  we_pew: () => build(put => { put(G.box(21, 0.7, 3.2), mat(WOOD), 0, 2.6, 0.2); put(G.box(21, 3.8, 0.6), mat(WOOD), 0, 4.8, 1.8, 0.14); put(G.box(21.4, 0.5, 0.9), mat(DARK), 0, 6.8, 2.1); for (const x of [-10.5, 10.5]) { put(G.box(0.9, 6.6, 4), mat(DARK), x, 3.3, 0.6); put(G.ball(0.8, 8), mat(PINK, 'petal'), x, 7, 0.4); put(G.ball(0.55, 6), mat(WHITE, 'petal'), x, 6.4, 1.2); } }),
  we_pew__down: () => build(put => { put(G.box(11, 0.7, 3.2), mat(WOOD), -5, 0.8, 0, 0.1, 0.15); put(G.box(9, 0.6, 3.4), mat(WOOD), 6, 0.7, 1, -0.1, -0.3); put(G.box(0.9, 5, 4), mat(DARK), 1, 0.9, -1, 0, 0.4, 1.4); }),
  we_cake: () => build(put => { put(G.cyl(6.6, 6.6, 0.6, 24), mat('#dfe5ee', 'metal'), 0, 0.3); let y = 0.6; [[5.6, 6], [4.2, 5.4], [2.9, 4.6], [1.7, 3.6]].forEach(([r, h], i) => { put(G.cyl(r, r, h, 22), mat(i % 2 ? '#ffd3e2' : '#fff8f0', 'plaster', 0.4), 0, y + h / 2); y += h; const n = Math.round(r * 5); for (let j = 0; j < n; j++) { const a = j / n * TAU; put(G.ball(0.48, 6), mat(i % 2 ? '#ffffff' : PINK, 'petal', 0.4), Math.cos(a) * r, y - 0.1, Math.sin(a) * r); if (j % 2) put(G.ball(0.4, 5), mat(ROSE, 'fruit', 0.4), Math.cos(a) * (r + 0.1), y - h + 0.5, Math.sin(a) * (r + 0.1)); } }); put(G.heart(1.7, 0.7), mat('#ff5d95', 'gem', 0.3), 0, y + 1.8); }),
  we_cake__down: () => build(put => { put(G.cyl(6, 7.5, 1.2, 18), mat('#fff2ee', 'plaster', 0.4), 0, 0.6); put(G.ball(3.6, 10), mat('#ffd3e2', 'plaster', 0.4), 1.6, 1.2, 0.8); const R = rng(9); for (let i = 0; i < 18; i++) put(G.ball(0.5 + R() * 0.8, 6), mat(i % 2 ? PINK : '#fff8f0', 'petal', 0.4), (R() - 0.5) * 17, 0.5, (R() - 0.5) * 15); put(G.heart(1.7, 0.7), mat('#ff5d95', 'gem', 0.3), 5, 1, 4, -1.2); }),
  we_arch: () => build(put => { for (const x of [-10, 10]) { put(G.cyl(0.75, 0.9, 16, 9), mat(WHITE, 'wood'), x, 8); put(G.cyl(1.7, 2, 1.4, 10), mat(STONE, 'stone'), x, 0.7); } put(G.tor(10, 0.8, 22, Math.PI), mat(WHITE, 'wood'), 0, 16); flowers(put, 66, k => { const a = k * Math.PI; return [Math.cos(a) * 10, 16 + Math.sin(a) * 10, 0]; }, undefined, 1.4); flowers(put, 20, (k) => [k < 0.5 ? -10 : 10, 3 + (k % 0.5) * 24, 0], undefined, 1.1, 8); put(G.heart(2.8, 0.9), mat('#ff5d95', 'gem', 0.3), 0, 23.4, 0.8); }),
  we_arch__down: () => build(put => { put(G.cyl(0.7, 0.8, 15, 8), mat(WHITE, 'wood'), -3, 1, 1, 0, 0.3, 1.5); put(G.tor(8, 0.7, 16, 2), mat(WHITE, 'wood'), 3, 0.8, -1, 1.4); flowers(put, 24, (k, R) => [(R() - 0.5) * 24, 0.8, (R() - 0.5) * 9], undefined, 1.1); }),
  we_picnic: () => build(put => { for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) put(G.box(2.2, 0.16, 2.2), mat((i + j) % 2 ? '#f7efe4' : RED, 'cloth'), i * 2.2 - 5.5, 0.12, j * 2.2 - 3.3); put(G.box(3.4, 2, 2.4), mat('#c0894a', 'basket'), -2.6, 1.2, -0.8); put(G.tor(1.5, 0.2, 12, Math.PI), mat('#8d5c30', 'basket'), -2.6, 2.2, -0.8); put(G.cyl(0.55, 0.6, 2.4, 8), mat('#4d7a4a', 'gem'), 1.6, 1.4, -1.6); for (const [x, z] of [[2.8, 1.6], [0.4, 2]]) { put(G.cyl(1, 0.8, 0.2, 10), mat('#ffffff', 'plaster'), x, 0.35, z); put(G.ball(0.45, 6), mat('#d8453b', 'fruit'), x, 0.7, z); } put(G.heart(0.9, 0.3), mat(PINK, 'cloth'), 4.6, 0.4, -2.4, -1.57); }),
  we_picnic__down: () => build(put => { for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) put(G.box(2.2, 0.16, 2.2), mat((i + j) % 2 ? '#d9cfc0' : '#a83a33', 'cloth'), i * 2.4 - 5, 0.2 + ((i * j) % 3) * 0.3, j * 2.4 - 2.4, 0.2 * (i % 3 - 1), 0.3 * j, 0.15 * (j - 1)); }),
  we_snowman: () => build(put => { const s = mat('#f6faff', 'plaster', 0.35), c = mat('#2f2f38', 'stone'); put(G.ball(3), s, 0, 2.4); put(G.ball(2.2), s, 0, 6); put(G.ball(1.6), s, 0, 8.9); put(G.cone(0.35, 1.7, 7), mat('#ee8a35', 'fruit'), 0, 8.9, 2.1, Math.PI / 2); for (const x of [-0.55, 0.55]) put(G.ball(0.18, 6), c, x, 9.4, 1.45); for (const y of [5.4, 6.5]) put(G.ball(0.24, 6), c, 0, y, 2.15); put(G.cyl(1.9, 1.9, 0.25, 12), c, 0, 10.2); put(G.cyl(1.25, 1.25, 1.8, 12), c, 0, 11.2); put(G.cyl(1.28, 1.28, 0.4, 12), mat(PINK, 'cloth'), 0, 10.5); put(G.tor(1.75, 0.42, 14), mat(ROSE, 'cloth'), 0, 7.6, 0, Math.PI / 2); for (const k of [-1, 1]) put(G.cyl(0.14, 0.18, 4, 5), mat(DARK), k * 3.2, 6.8, 0, 0, 0, -k * 1.1); }),
  we_snowman__down: () => build(put => { const s = mat('#f6faff', 'plaster', 0.35); put(G.ball(3), s, 0, 0.6).scale.y = 0.5; put(G.ball(1.8), s, 2.6, 0.8, 1); put(G.ball(1.3), s, -2, 0.8, 1.8); put(G.cyl(1.25, 1.25, 1.8, 12), mat('#2f2f38', 'stone'), -3.4, 1, -1, 1.3, 0, 0.6); }),
  we_blossom_1: () => blossom(3), we_blossom_2: () => blossom(11),
  we_blossom_1__down: () => stump(5), we_blossom_2__down: () => stump(7),
  we_stone: () => build(put => { put(G.box(7, 21, 3.6), mat(STONE2, 'stone'), 0, 10, 0, 0.03, 0, 0.05); put(G.heart(1.9, 0.5), mat('#e9f2ff', 'stone'), 0, 14, 1.9); put(G.rock(3, 4), mat(STONE, 'stone'), 4, 0.6, 1.4); }),
  we_rock_1: () => build(put => { put(G.rock(7, 1), mat(STONE, 'stone'), 0, 3); put(G.rock(3.4, 4), mat(STONE2, 'stone'), 5, 1.4, 3); put(G.ball(1.6, 8), mat('#6d8a4a', 'moss'), -2, 8, 1).scale.y = 0.4; }),
  we_rock_2: () => build(put => { put(G.rock(6.4, 7), mat(STONE2, 'stone'), -1, 3.4).scale.set(1.1, 1.3, 0.9); put(G.rock(4.4, 2), mat(STONE, 'stone'), 4, 2, 2); }),
  we_column: () => build(put => { put(G.box(9, 1.6, 9), mat(STONE2, 'stone'), 0, 0.8); put(G.cyl(3.6, 4, 1.4, 16), mat(STONE, 'stone'), 0, 2.2); put(G.cyl(2.9, 3.3, 22, 12), mat('#cfcabd', 'stone'), 0, 13.6); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; put(G.cyl(0.42, 0.5, 21.5, 5), mat('#b8b2a5', 'stone'), Math.cos(a) * 3, 13.6, Math.sin(a) * 3); } put(G.cyl(4.3, 3.1, 1.8, 16), mat(STONE, 'stone'), 0, 25.4); put(G.box(8.4, 1.5, 8.4), mat('#cfcabd', 'stone'), 0, 27); flowers(put, 14, k => [Math.cos(k * TAU * 2) * 3.5, 5 + k * 18, Math.sin(k * TAU * 2) * 3.5], undefined, 0.8); }),
  we_column__down: () => build(put => { put(G.box(9, 1.6, 9), mat(STONE2, 'stone'), 0, 0.8); put(G.cyl(3.1, 3.3, 5, 12), mat('#cfcabd', 'stone'), 0, 3.8, 0, 0, 0, 0.1); put(G.cyl(3, 3, 9, 12), mat('#cfcabd', 'stone'), 9, 2.8, 2, 0, 0.3, 1.57); put(G.cyl(3, 3, 5, 12), mat('#cfcabd', 'stone'), 17, 2.6, -1, 0.3, 0.6, 1.57); put(G.rock(2, 3), mat(STONE, 'stone'), 5, 1, -4); }),
  we_banner: () => build(put => { put(G.cyl(0.35, 0.45, 17, 7), mat(DARK), 0, 8.5); put(G.ball(0.8, 8), mat(GOLD, 'gold'), 0, 17.4); put(G.cyl(0.25, 0.25, 6, 6), mat(DARK), 0, 15.4, 0.4, 0, 0, Math.PI / 2); put(G.box(5.2, 8.4, 0.25), mat(ROSE, 'cloth'), 0, 11, 0.8); put(G.cone(2.6, 2.4, 4), mat(ROSE, 'cloth'), 0, 5.7, 0.8, Math.PI, Math.PI / 4).scale.z = 0.08; put(G.heart(1.7, 0.3), mat('#ffe3ee', 'cloth', 0.5), 0, 11.4, 1.1); }),
  we_banner__down: () => build(put => { put(G.cyl(0.35, 0.45, 15, 7), mat(DARK), 4, 0.5, 0, 0, 0, 1.57); put(G.box(7, 0.25, 5), mat(ROSE, 'cloth'), 8, 0.3, 2, 0, 0.2); }),
  we_brazier: () => build(put => { put(G.cyl(3.4, 4.2, 1.6, 10), mat(STONE2, 'stone'), 0, 0.8); put(G.cyl(1.7, 2.2, 5, 10), mat(STONE, 'stone'), 0, 4); put(G.cyl(4, 2, 2.2, 14), mat(IRON, 'metal'), 0, 7.4); put(G.tor(4, 0.4, 18), mat(GOLD, 'gold'), 0, 8.5, 0, Math.PI / 2); for (let i = 0; i < 5; i++) put(G.cyl(0.5, 0.5, 4, 6), mat(DARK, 'wood'), Math.cos(i) * 1.2, 8.7, Math.sin(i) * 1.2, 1.3, i * 1.3); }),
  we_lighthouse: () => build(put => {
    put(G.rock(16, 5), mat(STONE2, 'stone'), 0, 1).scale.y = 0.42; put(G.cyl(14, 15.5, 4, 24), mat(STONE, 'stone'), 0, 5);
    for (let i = 0; i < 6; i++) { const a = 10.6 - i * 0.62, b = 11.2 - i * 0.62; put(G.cyl(a, b, 7.4, 26), mat(i % 2 ? '#e8576f' : WHITE, 'plaster'), 0, 10.7 + i * 7.4); }
    put(G.cyl(9.6, 8.4, 1.6, 26), mat(STONE2, 'stone'), 0, 52.4); put(G.tor(9.2, 0.35, 28), mat(IRON, 'metal'), 0, 56, 0, Math.PI / 2); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; put(G.cyl(0.2, 0.2, 3.2, 5), mat(IRON, 'metal'), Math.cos(a) * 9.2, 54.6, Math.sin(a) * 9.2); }
    put(G.cyl(4.6, 4.6, 7, 12), glowMat('#ffeaa8'), 0, 56.6); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; put(G.cyl(0.35, 0.35, 7.4, 5), mat(IRON, 'metal'), Math.cos(a) * 5.1, 56.6, Math.sin(a) * 5.1); }
    put(G.cone(7, 6, 18), mat('#c93a58', 'roof'), 0, 63); put(G.heart(2.1, 0.7), mat(GOLD, 'gold'), 0, 68.4);
    put(G.box(5, 8, 1), mat(DARK), 0, 10.4, 11.4); put(G.tor(2.5, 0.5, 12, Math.PI), mat(STONE, 'stone'), 0, 14.4, 11.6); for (const [y, z] of [[24, 10.2], [38, 9]]) put(G.box(2.4, 3.4, 0.6), glowMat('#ffd98a'), 0, y, z);
  }),
  we_gate: () => build(put => { for (const z of [-9.2, 9.2]) { put(G.box(4, 15, 2.2), mat(STONE, 'stone'), 0, 7.5, z); put(G.box(5, 1.4, 3), mat(STONE2, 'stone'), 0, 15.4, z); } for (let i = 0; i < 6; i++) { const z = -6.5 + i * 2.6; put(G.cyl(0.42, 0.42, 12.5, 6), mat(IRON, 'metal'), 0, 6.3, z); put(G.heart(0.95, 0.4), mat(PINK, 'gem', 0.5), 0, 13.4, z, 0, Math.PI / 2); } for (const y of [2.4, 10]) put(G.box(0.8, 0.8, 17), mat(IRON, 'metal'), 0, y, 0); put(G.heart(3.6, 1), mat('#ff5d95', 'gem', 0.3), 0.6, 6.6, 0, 0, Math.PI / 2); }),
  we_cage: () => build(put => { put(G.cyl(15.4, 15.8, 1, 28), mat(IRON, 'metal'), 0, 0.5); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; put(G.cyl(0.42, 0.42, 20, 6), mat(IRON, 'metal'), Math.cos(a) * 14.6, 10.5, Math.sin(a) * 14.6); } for (const y of [10, 20]) put(G.tor(14.6, 0.55, 36), mat(GOLD, 'gold'), 0, y, 0, Math.PI / 2); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI; put(G.tor(14.6, 0.36, 18, Math.PI), mat(IRON, 'metal'), 0, 20, 0, 0, a).scale.y = 0.55; } put(G.heart(2.2, 0.8), mat('#ff5d95', 'gem', 0.3), 0, 30.4); }),
};

// ------------------------------------------------------------------------------------------------ class gear

// what each new class wears, hung on the borrowed hero's bones. y runs up the bone; the hero looks along +x
const GEAR = {
  bard: { head: put => { put(G.cyl(2.3, 2.5, 0.35, 14), mat('#a0356b', 'hat'), 0, 2.5); put(G.ball(1.55, 10), mat('#c14a86', 'hat'), 0, 2.9).scale.y = 0.75; put(G.cone(0.42, 3.4, 6), mat('#ffe28a', 'feather'), -1.2, 4.6, 0.9, 0.3, 0, 0.7); },
    chest: put => { put(G.ball(1.25, 10), mat('#c98a4a'), -1.5, 0.5, 0).scale.set(0.5, 1.25, 1); put(G.cyl(0.24, 0.24, 3.4, 6), mat(DARK), -1.5, 2.6, 0.9, 0.5); put(G.cyl(0.42, 0.42, 0.1, 10), mat(DARK), -2.15, 0.7, 0, 0, 0, Math.PI / 2); } },
  duelist: { head: put => { put(G.cyl(2.6, 2.6, 0.28, 16), mat('#2c2a34', 'hat'), 0, 2.2, 0, 0, 0, 0.1); put(G.cyl(1.35, 1.5, 1.2, 12), mat('#2c2a34', 'hat'), 0, 2.8); put(G.cone(0.5, 3.6, 6), mat('#e23f4c', 'feather'), -1.5, 3.9, -0.8, -0.4, 0, 1); for (const k of [-1, 1]) put(G.cone(0.2, 1.3, 5), mat('#2c2a34', 'hair'), 1.6, 0.42, k * 0.6, k * 1.35); }, chest: put => put(G.box(0.3, 3.4, 3), mat('#c22f3c', 'cape'), -1.4, -0.3, 0, 0, 0, -0.2) },
  harpooner: { head: put => { put(G.cyl(2.2, 2.7, 0.5, 14), mat('#f0c530', 'hat'), -0.2, 2.1, 0, 0, 0, 0.12); put(G.ball(1.75, 10), mat('#f5d046', 'hat'), 0, 2.2).scale.y = 0.85; }, chest: put => { put(G.cyl(0.18, 0.18, 7.4, 6), mat(WOOD), -1.4, 1.2, 0, 0.7); put(G.cone(0.5, 1.4, 5), mat('#dfe6ee', 'metal'), -1.4, 4.4, 2.75, 0.7); put(G.tor(0.9, 0.3, 14), mat('#e0cfa4', 'rope'), -1.6, -0.1, -0.9, 0, 1.57); } },
  engineer: { head: put => { put(G.ball(1.8, 10), mat('#f0a030', 'hat'), 0, 2.05).scale.y = 0.72; put(G.cyl(2.3, 2.3, 0.22, 14), mat('#f0a030', 'hat'), 0.35, 1.95); for (const z of [-0.62, 0.62]) { put(G.cyl(0.62, 0.62, 0.4, 10), mat(GOLD, 'brass'), 1.6, 1.7, z, 0, 0, Math.PI / 2); put(G.cyl(0.44, 0.44, 0.44, 10), mat('#8fe0e8', 'gem'), 1.65, 1.7, z, 0, 0, Math.PI / 2); } }, chest: put => { put(G.box(1.6, 2.6, 2.6), mat(IRON, 'metal'), -1.8, 0.6); put(G.cyl(0.4, 0.4, 1.9, 8), mat(GOLD, 'brass'), -1.9, 2.5, 0.8); put(G.cyl(0.3, 0.3, 1.5, 8), mat(GOLD, 'brass'), -1.9, 2.3, -0.7); } },
  alchemist: { head: put => { put(G.cyl(2.1, 2.1, 0.25, 12), mat('#38502c', 'hat'), 0, 2.2); put(G.cone(1.4, 3.2, 10), mat('#466335', 'hat'), -0.2, 3.8, 0, 0, 0, 0.2); put(G.cone(0.36, 2.2, 7), mat('#c9b48a', 'leather'), 2.3, 0.7, 0, 0, 0, -1.75); }, chest: put => { put(G.ball(1.35, 10), mat('#a6e83c', 'gem', 0.3), -1.9, 0.4, 0); put(G.cyl(0.42, 0.5, 1.3, 8), mat('#e8f4ff', 'gem'), -1.9, 1.9); put(G.cyl(0.5, 0.5, 0.5, 8), mat(WOOD), -1.9, 2.7); } },
  chaperone: { head: put => { put(G.tor(1.75, 0.55, 14, Math.PI * 1.25), mat('#4b4560', 'hat'), -0.2, 1.7, 0, 0, Math.PI / 2, -0.4); put(G.ball(1.75, 10), mat('#5c5574', 'hat'), -0.35, 1.75).scale.y = 0.95; put(G.ball(0.7, 8), mat('#a9a4b8', 'hair'), -1.6, 2.9); for (const z of [-0.55, 0.55]) put(G.tor(0.45, 0.1, 12), mat(GOLD, 'gold'), 1.75, 0.95, z, 0, Math.PI / 2); }, chest: put => { put(G.box(0.3, 8, 1), mat('#e8c878'), -1.5, 1.6, 0, 0.6); for (let i = -3; i < 4; i++) put(G.box(0.36, 0.12, 0.6), mat(DARK), -1.5, 1.6 + i * 0.95 * 0.83, i * 0.95 * 0.56 + 0.1, 0.6); } },
  officiant: { head: put => { put(G.cyl(1.7, 1.55, 1.2, 14), mat(WHITE, 'cloth', 0.4), 0, 2.7); for (const s of [-1, 1]) put(G.cone(1.75, 4, 14), mat(WHITE, 'cloth', 0.4), s * 0.35, 5.1, 0).scale.x = 0.42; put(G.box(0.2, 3, 0.55), mat(GOLD, 'gold'), 0.95, 4.4, 0, 0, 0, 0.18); put(G.box(0.2, 0.55, 1.7), mat(GOLD, 'gold'), 1.1, 4, 0, 0, 0, 0.18); }, chest: put => { for (const z of [-0.75, 0.75]) put(G.box(0.24, 3.6, 0.7), mat('#8c2f6b', 'cloth'), 1.15, -0.5, z); put(G.heart(0.55, 0.3), mat('#ff5d95', 'gem', 0.3), 1.4, 0.9, 0, 0, Math.PI / 2); } },
};

const TURRET = () => build(put => { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; put(G.cyl(0.24, 0.3, 3, 6), mat(DARK), Math.cos(a) * 1.1, 1.2, Math.sin(a) * 1.1, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); } put(G.ball(1.3, 10), mat(GOLD, 'brass'), 0, 3); put(G.box(2.4, 1.6, 1.8), mat(IRON, 'metal'), 0.2, 3.9); for (const z of [-0.4, 0.4]) put(G.cyl(0.26, 0.3, 2.6, 8), mat('#3b3f49', 'metal'), 2, 4, z, 0, 0, Math.PI / 2); put(G.ball(0.35, 7), glowMat('#ff5a4a'), 0.5, 5.1); });

const made = new Map();
const prop = name => { if (!made.has(name)) { const scene = PROPS[name](); scene.name = name; made.set(name, { scene, clips: [], file: 'we' }); } return made.get(name); };
export function dress() {
  for (const n in PROPS) models.env[n] = prop(n);
  if (!made.has('turret')) made.set('turret', { scene: TURRET(), clips: [], file: 'we', prefix: 'turret' });
  models.pet.turret = made.get('turret');
  for (const cls in SPECIALS) {
    if (cls === 'turret') continue;
    const look = SPECIALS[cls].look, base = models.hero[look] || (look === 'king' ? models.hero.priest : models.heroBase);
    if (!base) continue;
    const key = 'hero:' + cls, had = made.get(key);
    if (had?.base !== base) {
      const holder = new THREE.Group(), body = base.scene.clone ? cloneSkinned(base.scene) : base.scene;
      holder.add(body);
      for (const bone in GEAR[cls] || {}) {
        const b = body.getObjectByName(bone);
        if (b) b.add(build(GEAR[cls][bone]));
      }
      if (SPECIALS[cls].big) body.scale.multiplyScalar(SPECIALS[cls].big);
      holder.updateMatrixWorld(true);
      made.set(key, { ...base, scene: holder, base });
    }
    models.hero[cls] = made.get(key);
  }
}
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
export const isReal = graphics() === 'real';

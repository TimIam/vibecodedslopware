// Aisle of the Damned: the bridges of a zone (js/water.js lays them out), built from boxes into one mesh.
// Roads cross on stone with a parapet; paths and footbridges are planks with a rail. The deck is level with the
// ground (bodies stand at y = 0). Blockout shapes: no model files.
import * as THREE from '../../the-endgame-is-3d/vendor/three/build/three.module.js';
import { rng } from './rng.js';

export function buildBridges(bridges, T, { simple = false } = {}) {
  if (!bridges?.length) return null;
  const pos = [], nor = [], col = [], idx = [], c = new THREE.Color();
  const stone = T.frozen ? '#9fb0c0' : T.rockColor || (T.cliffColor ? T.cliffColor[1] : '#8c8578'), wood = T.frozen ? '#8a7866' : '#7d5c3a', cap = T.frozen || T.snow ? '#eef4fa' : null;
  for (const [n, b] of bridges.entries()) {
    const r = rng(n * 977 + 13 + Math.round(b.x * 7)), built = b.kind === 'road';
    // a box in the bridge's own frame: s along the deck, q across it; turn tips it a little about y
    const box = (s, y, q, hs, hy, hq, color, shade = 1, turn = 0) => {
      const ux = b.ux * Math.cos(turn) - b.uz * Math.sin(turn), uz = b.uz * Math.cos(turn) + b.ux * Math.sin(turn), vx = -uz, vz = ux;
      const cx = b.x + b.ux * s - b.uz * q, cz = b.z + b.uz * s + b.ux * q;
      c.set(color).multiplyScalar(shade);
      for (const [ax, ay, az] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) {      // the underside is never seen
        const k = pos.length / 3, e = ax ? [[0, 1, 0], [0, 0, 1]] : ay ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]];
        for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const ls = (ax + e[0][0] * i + e[1][0] * j) * hs, ly = (ay + e[0][1] * i + e[1][1] * j) * hy, lq = (az + e[0][2] * i + e[1][2] * j) * hq;
          pos.push(cx + ux * ls + vx * lq, y + ly, cz + uz * ls + vz * lq); nor.push(ux * ax + vx * az, ay, uz * ax + vz * az); col.push(c.r, c.g, c.b);
        }
        // counter-clockwise seen from outside: (u, y, v) is a left-handed frame here, so the winding follows the normal
        const o = k * 3, P = i => [pos[o + i * 3], pos[o + i * 3 + 1], pos[o + i * 3 + 2]], [p0, p1, p2] = [P(0), P(1), P(2)];
        const a = p1.map((v, i) => v - p0[i]), d = p2.map((v, i) => v - p0[i]), nx = a[1] * d[2] - a[2] * d[1], ny = a[2] * d[0] - a[0] * d[2], nz = a[0] * d[1] - a[1] * d[0];
        if (nx * nor[o] + ny * nor[o + 1] + nz * nor[o + 2] > 0) idx.push(k, k + 1, k + 2, k, k + 2, k + 3); else idx.push(k, k + 2, k + 1, k, k + 3, k + 2);
      }
    };
    const L = b.len + 1.8, W = b.w;
    if (built) {
      box(0, -0.42, 0, L / 2, 0.42, W / 2 + 0.3, stone, 0.55);                       // the slab
      const rows = Math.round(W / 0.8), step = W / rows;                               // flagstones, laid like bricks
      for (let i = 0; i < rows; i++) for (let s = -L / 2 + (i % 2 ? 0.35 : 0); s < L / 2 - 0.1;) { const l = Math.min(0.7 + r() * 0.5, L / 2 - s); box(s + l / 2, 0.025, -W / 2 + (i + 0.5) * step, l / 2 - 0.025, 0.025 + r() * 0.012, step / 2 - 0.025, stone, 0.82 + r() * 0.3); s += l; }
      for (const e of [-1, 1]) {
        const q = e * (W / 2 + 0.28);
        for (let s = -L / 2 + 0.3; s < L / 2 - 0.35;) { const l = Math.min(0.75 + r() * 0.35, L / 2 - 0.3 - s); box(s + l / 2, 0.02, q, l / 2 - 0.015, 0.56, 0.22, stone, 0.78 + r() * 0.24); s += l; }
        box(0, 0.62, q, L / 2 - 0.3, 0.06, 0.29, cap || stone, cap ? 1 : 1.12);
        for (const s of [-L / 2 + 0.1, L / 2 - 0.1]) { box(s, 0.05, q, 0.32, 0.86, 0.34, stone, 0.92); box(s, 0.96, q, 0.38, 0.07, 0.4, cap || stone, cap ? 1 : 1.15); }
        for (const s of [-b.len / 6, b.len / 6]) box(s, -1.1, q - e * 0.1, 0.5, 0.9, 0.34, stone, 0.6);     // piers
      }
    } else {
      for (let s = -L / 2; s < L / 2 - 0.05;) { const l = 0.34 + r() * 0.14; box(s + l / 2, 0, (r() - 0.5) * 0.1, l / 2 - 0.02, 0.045 + r() * 0.012, W / 2 + 0.16 + r() * 0.1, wood, 0.78 + r() * 0.42, (r() - 0.5) * 0.03); s += l; }
      const bays = Math.max(2, Math.round(b.len / 2.2));
      for (const e of [-1, 1]) {
        const q = e * (W / 2 + 0.14);
        box(0, -0.2, q - e * 0.25, L / 2 - 0.1, 0.15, 0.13, wood, 0.6);
        for (let i = 0; i <= bays; i++) { const s = (i / bays - 0.5) * (L - 0.5), end = i === 0 || i === bays; box(s, end ? 0.3 : -0.35, q, 0.09, end ? 0.82 : 1.38, 0.09, wood, 0.85 + r() * 0.2, r() * 0.1); if (cap) box(s, end ? 1.15 : 1.06, q, 0.12, 0.035, 0.12, cap); }
        box(0, 0.94, q, L / 2 - 0.15, 0.055, 0.075, wood, 1.12); box(0, 0.5, q, L / 2 - 0.2, 0.045, 0.045, wood, 0.95);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, simple ? new THREE.MeshLambertMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }));
  m.castShadow = m.receiveShadow = true; m.name = 'bridges';
  return m;
}

// The rock of a cliff (docs/TERRAIN.md): a face of broken beds along the edges js/land.js gives, and a strip of the tile's own
// ground over its brow, which hides the ragged step the ground mesh makes there. Built a tile at a time, from the world alone,
// so two tiles agree where they meet. No model files.
import * as THREE from 'three';
import { fbm, hash2 } from './noise.js';
import { CHUNK } from './scale.js';
import { dress } from './surfaces.js';
import { seeThrough, chain } from './scenery-scatter.js';

// what stone a theme's cliffs are: pale beds, dark beds, the shade under a ledge, what grows down over the brow
const LOOK = {
  farm: { beds: ['#d9c69c', '#c2a876', '#cdb488', '#ab9166'], deep: '#7b6447', moss: '#7f8f45', bed: 1.8 },
};
const PLAIN = { beds: ['#b9b1a2', '#a1988a', '#ada595', '#8f877a'], deep: '#5f5a52', moss: '#6f7f4a', bed: 1.6 };
const CUT = [0, 0.09, 0.17, 0.5, 0.84, 0.97];      // where a bed is cut into rows, foot to lip
const FOOT = 0.95, BROW = 0.5, REACH = 1.2;      // the face runs from this far outside the edge to this far inside it; and stones stick out no farther than the wall lets anybody near
const look = theme => { const L = LOOK[theme] || PLAIN; return L.c ||= { beds: L.beds.map(c => new THREE.Color(c)), deep: new THREE.Color(L.deep), moss: new THREE.Color(L.moss), bed: L.bed }; };
let rock = null;
// (a thin facet far away is sampled beside itself: its colour must not run below black)
const material = () => rock ||= chain(seeThrough(dress(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), { name: 'srfw_stone_smooth' }))), 'cliff', s => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= clamp(vColor.rgb, 0.03, 1.0);'); });

// every mesa's outline as one run of columns, once a zone: { x, z, nx, nz, h, u }
const RUNS = new WeakMap();
function runs(land) {
  let R = RUNS.get(land); if (R) return R;
  R = new Map(); let u = 0;
  land.edges.forEach((e, k) => {
    const l = Math.hypot(e.bx - e.ax, e.bz - e.az), n = Math.max(1, Math.round(l / 0.62)), all = land.mesas[e.mesa], S = all.S, p = S[(e.i + 71) % 72], q = S[(e.i + 1) % 72];
    const col = [], a = [p.nx + e.nx, p.nz + e.nz], b = [q.nx + e.nx, q.nz + e.nz]; for (const v of [a, b]) { const m = Math.hypot(...v); v[0] /= m; v[1] /= m; }
    for (let i = 0; i <= n; i++) { const t = i / n, nx = a[0] + (b[0] - a[0]) * t, nz = a[1] + (b[1] - a[1]) * t, m = Math.hypot(nx, nz); col.push({ x: e.ax + (e.bx - e.ax) * t, z: e.az + (e.bz - e.az) * t, nx: nx / m, nz: nz / m, h: e.ha + (e.hb - e.ha) * t, u: u + l * t }); }
    u += l;
    const key = Math.floor((e.ax + e.bx) / 2 / CHUNK) + ',' + Math.floor((e.az + e.bz) / 2 / CHUNK); let g = R.get(key); if (!g) R.set(key, g = []);
    // a neighbour carries on the same run, so that the light does not break between them
    const last = g[g.length - 1], end = last && last[last.length - 1];
    if (end && Math.hypot(end.x - col[0].x, end.z - col[0].z) < 1e-6 && land.edges[k - 1]?.mesa === e.mesa) last.push(...col.slice(1)); else g.push(col);
  });
  RUNS.set(land, R); return R;
}
// beds of every thickness: where bed L begins, and which bed a height is in
const bedAt = (L, b) => (L + (hash2(L, 2, 41) - 0.5) * 0.84) * b, bedOf = (y, b) => { let L = Math.floor(y / b) - 1; while (bedAt(L + 1, b) <= y) L++; return L; };
// a cliff stands in buttresses 3 to 8 m wide, some forward, some back, each with its beds a little higher or lower than the next
const buttress = u => { const w = u / 9, i = Math.floor(w), e = hash2(i, 5, 42) * 0.66 - 0.33, k = w - i < 0.5 + e ? i * 2 : i * 2 + 1; return k; };
const h1 = (a, b, s) => hash2(a, b, s);
export function cliffMeshes(land, theme, t) {
  const list = runs(land).get(t.key); if (!list) return [];
  const C = look(theme), pos = [], col = [], idx = [], gp = [], gn = [], gu = [], gi = [], c = new THREE.Color();
  for (const cols of list) {
    // rows follow the beds, so that every ledge is a clean line: for each bed its shadowed foot, its face, its lip
    let lo = 1e9, hi = -1e9, k0 = false; const at = [];
    for (const p of cols) {
      const y0 = land.at(p.x + p.nx * 1.3, p.z + p.nz * 1.3), y1 = land.at(p.x - p.nx * 0.7, p.z - p.nz * 0.7), K = buttress(p.u), sag = (fbm(p.x * 0.05, p.z * 0.05, 11, 2) - 0.5) * 4.5 + (h1(K, 1, 43) - 0.5) * 2.2;      // the beds rise and dip along the hill
      at.push([y0, Math.max(y0, y1), sag, K, k0 && at[at.length - 1][3] !== K]); lo = Math.min(lo, bedOf(y0 + sag, C.bed)); hi = Math.max(hi, bedOf(y1 + sag, C.bed)); k0 = true;
    }
    const start = pos.length / 3, W = (hi - lo + 1) * CUT.length + 3;
    cols.forEach((p, k) => {
      const [y0, y1, sag, K, split] = at[k], stand = (h1(K, 2, 44) - 0.5) * 0.95 - (split ? 0.45 : 0), solid = h1(K, 3, 45), H = y1 - y0, fade = Math.min(1, H / 2);
      const put = (y, L, f, extra) => {
        const v = H > 0.01 ? Math.max(0, Math.min(1, (y - y0) / H)) : 0, long = 2.2 + 3 * h1(L, 3, 5), joint = p.u / long + h1(L, 9, 6) * 7, J = Math.floor(joint), g = joint - J, crack = Math.min(g, 1 - g) * long;      // the stones of a bed, and the gaps between them
        let out = FOOT - 0.15 - (BROW + FOOT) * (0.3 * v + 0.7 * v * v);
        out += fade * (stand + ((h1(J, L, 7) - 0.45) * 0.62 + (h1(L, K, 14) - 0.5) * 0.55 + (f < 0.1 ? -0.24 : f > 0.8 ? 0.08 : 0) - (crack < 0.32 ? 0.2 : 0)) * (0.25 + 1.05 * solid) + (fbm(p.x * 0.7 + y, p.z * 0.7 - y, 21, 3) - 0.5) * 0.62);
        out = extra ? extra : Math.max(-0.95, Math.min(REACH, out));
        pos.push(p.x + p.nx * out, y, p.z + p.nz * out);
        c.copy(C.beds[((L % 4) + 4) % 4]).lerp(C.beds[(((L >> 1) + J) % 4 + 4) % 4], 0.35);
        const dark = Math.max(f < 0.1 ? 0.15 + 0.65 * solid : 0, crack < 0.32 ? 0.4 * solid : 0, split ? 0.75 : 0, 0.5 * Math.max(0, 1 - (y - y0) / 0.9)); c.lerp(C.deep, dark * (0.6 + 0.4 * fade));
        const drip = fbm(p.x * 0.5, p.z * 0.5, 31, 2), green = Math.max(0, 1 - (y1 - y) / (0.3 + 2.4 * Math.max(0, drip - 0.4))); c.lerp(C.moss, Math.min(1, green) * 0.75);
        const tone = 0.86 + 0.28 * h1(J, L, 8); col.push(c.r * tone, c.g * tone, c.b * tone);
      };
      put(y0 - 0.7, lo, 0.5);
      for (let L = lo; L <= hi; L++) for (const f of CUT) put(Math.max(y0 - 0.1, Math.min(y1, bedAt(L, C.bed) * (1 - f) + bedAt(L + 1, C.bed) * f - sag)), L, f);
      put(y1, hi, 0.5, -BROW); put(y1 - 0.12, hi, 0.5, -BROW - 0.75);
      // the brow: the tile's own ground, from the edge back over the ragged step
      for (const [s, y] of [[BROW - 0.12, -0.16], [BROW + 0.25, 0.05], [1.5, 0.05], [2.4, 0.04], [3.3, -0.1]]) {
        const x = p.x - p.nx * s, z = p.z - p.nz * s, lift = Math.min(1, H / 0.6); gp.push(x, land.at(x, z, 0) + (y < 0 ? y : y * lift) - (H < 0.05 ? 0.1 : 0), z);
        const lean = s < 0.5 ? 0.6 : 0; const m = Math.hypot(1, lean); gn.push(p.nx * lean / m, 1 / m, p.nz * lean / m); gu.push((x - t.x0) / CHUNK, 1 - (z - t.z0) / CHUNK);
      }
    });
    for (let i = 0; i + 1 < cols.length; i++) for (let r = 0; r + 1 < W; r++) { const a = start + i * W + r, b = a + W; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const s2 = gp.length / 3 - cols.length * 5; for (let i = 0; i + 1 < cols.length; i++) for (let r = 0; r < 4; r++) { const a = s2 + i * 5 + r, b = a + 5; gi.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const geo = (p, i, more) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); for (const [k, a, n] of more) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(i); return g; };
  const face = new THREE.Mesh(hewn(geo(pos, idx, [['color', col, 3]])), material()); face.castShadow = face.receiveShadow = true; face.name = 'cliff';
  const brow = new THREE.Mesh(geo(gp, gi, [['normal', gn, 3], ['uv', gu, 2]]), t.mat); brow.receiveShadow = true; brow.name = 'brow';
  return [face, brow];
}
// broken stone: each facet shows, but softly
function hewn(smooth) {
  smooth.computeVertexNormals(); const g = smooth.toNonIndexed(), p = g.attributes.position.array, n = g.attributes.normal.array; smooth.dispose();
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = Math.hypot(x, y, z); if (m < 1e-6) continue; x /= m; y /= m; z /= m;
    for (let k = i; k < i + 9; k += 3) { const X = n[k] * 0.4 + x * 0.6, Y = n[k + 1] * 0.4 + y * 0.6, Z = n[k + 2] * 0.4 + z * 0.6, q = Math.hypot(X, Y, Z) || 1; n[k] = X / q; n[k + 1] = Y / q; n[k + 2] = Z / q; }
  }
  return g;
}
export const stoneOf = theme => '#' + look(theme).beds[0].getHexString();
/** Loose stones at the foot of the cliffs, a few: [{ x, z, rot, s }] by tile. */
export function scree(land, t) {
  const out = []; for (const cols of runs(land).get(t.key) || []) for (let i = 8; i < cols.length; i++) { const p = cols[i], r = h1(Math.floor(p.u / 7), 4, 12), at = Math.floor(r * 10); if (p.h > 2.5 && r < 0.62 && Math.floor(p.u / 0.7) % 10 === at && Math.floor(cols[i - 1].u / 0.7) % 10 !== at) out.push({ x: p.x + p.nx * 0.95, z: p.z + p.nz * 0.95, rot: r * 60, s: 0.42 + r * 0.5 }); }
  return out;
}

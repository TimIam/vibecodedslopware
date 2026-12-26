// Aisle of the Damned: the trees a lumberjack fells, one species a wood tier, sculpted and painted in code.
//
//   buildChopTree(tier, seed) -> THREE.Group, 4 to 6.5 m tall, standing on y = 0
//       userData.toward(x, z)   where the lumberjack stands (world): chips fly there, the tree falls the other way
//       userData.shake(k)       a hit: call with k from 1 (the blow) down to 0 (still again), about 0.35 s
//       userData.over(rise)     before it falls: rise(d) = how much higher the ground is d metres that way (null: level ground)
//       userData.fell(t, way)   0 standing .. 1 at rest on the ground (js/chop-time.js FELL.secs long); 1 .. 2 the log sinks into it. It leaves
//                               its own stump, the one buildStump(tier, seed) gives. way: which way it goes, if you would rather
//                               say (radians from the tree's own +z towards its +x)
//   buildStump(tier, seed)  -> the same foot of the same tree, with the rings to count
//   buildAxe()              -> held at the origin, haft up +y, edge to +z
//
//   1 Crate Pine     a plain pine with a good clear foot to its trunk: the one the crates are made from
//   2 Mossbark       an old lime, its bark green with moss
//   3 Bone-Ash       an ash with bark as pale as bone
//   4 Ember Oak      a broad oak, always in its autumn red
//   5 Lanternwood    a silver birch with golden leaves
// Plain trees, all of them (Tim, 2026-12-25): nothing hangs on them, glows in them or grows on them but moss and leaves.
//
// A tree is two draws (bark, leaves). Geometry is made once a
// species and shape, materials once a species; nothing here allocates once a tree is built.
import * as THREE from 'three';
import { rng } from './rng.js';
import { dress } from './surfaces.js';
import { leafSheet, CELL } from './scenery-foliage.js';
import { leafy, chain, uTime, uWind, uCalm, seeThrough } from './scenery-scatter.js';
import { FELL } from './chop-time.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const mixC = (a, b, t) => a.clone().lerp(b, clamp(t, 0, 1));
const wob = (a, s) => Math.sin(a * 2 + s) * 0.5 + Math.sin(a * 3 + s * 2.3) * 0.32 + Math.sin(a * 5 + s * 4.1) * 0.18;
export const CUT = 0.46;                       // how high the axe goes in (metres up the trunk)

// ------------------------------------------------------------------ geometry
// Positions, normals, paint, the leaf sheet's uv and how much a vertex glows, for one draw.
class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.g = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  vert(p, n, c, u = 0, v = 0, g = 0) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); this.uv.push(u, v); this.g.push(g); return this.p.length / 3 - 1; }
  // a surface at(u, v) -> position; col(u, v) -> colour; glow(u, v). wrap: u closes on itself
  surf(nu, nv, at, col, { wrap = true, glow, uv } = {}) {
    const P = [], cu = nv + 1, T = [], a = V(0, 0, 0), b = V(0, 0, 0);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) P.push(at(i / nu, j / nv));
    const N = P.map(() => V(0, 0, 0)), tri = (x, y, z) => { a.subVectors(P[y], P[x]); b.subVectors(P[z], P[x]); a.cross(b); if (a.lengthSq() < 1e-14) return; N[x].add(a); N[y].add(a); N[z].add(a); T.push(x, y, z); };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const k = i * cu + j, l = k + cu; tri(k, l, k + 1); tri(l, l + 1, k + 1); }
    if (wrap) for (let j = 0; j <= nv; j++) { const s = N[j].clone().add(N[nu * cu + j]); N[j].copy(s); N[nu * cu + j].copy(s); }
    for (const j of [0, nv]) if (P[j].distanceToSquared(P[cu * (nu >> 1) + j]) < 1e-9) { const s = V(0, 0, 0); for (let i = 0; i <= nu; i++) s.add(N[i * cu + j]); for (let i = 0; i <= nu; i++) N[i * cu + j].copy(s); }
    const o = this.p.length / 3;
    for (let i = 0, k = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k++) { const q = uv ? uv(i / nu, j / nv) : [0, 0]; this.vert(P[k], N[k].normalize(), col(i / nu, j / nv, P[k], N[k]), q[0], q[1], glow ? glow(i / nu, j / nv) : 0); }
    for (const t of T) this.i.push(o + t);
  }
  // a flat-sided box: half sizes along the axes of q; bend: how far its two ends (x) curl to +z
  box(at, hx, hy, hz, q, col, { glow = 0, bend = null, dark = 0.72 } = {}) {
    const n = bend ? 4 : 1, v = V(0, 0, 0), dn = col.clone().multiplyScalar(dark);
    const pt = (x, y, z) => { const e = x / hx, k = bend ? (e < 0 ? bend[0] : bend[1]) * e * e : 0; return v.set(x, y, z + k).applyQuaternion(q).add(at).clone(); };
    const quad = (A, B, D, E, nn, c0, c1) => { const m = nn.clone().applyQuaternion(q), a = this.vert(A, m, c0, 0, 0, glow), b = this.vert(B, m, c0, 0, 0, glow), d = this.vert(D, m, c1, 0, 0, glow), e = this.vert(E, m, c1, 0, 0, glow); this.i.push(a, b, d, a, d, e); };
    for (let i = 0; i < n; i++) {
      const x0 = lerp(-hx, hx, i / n), x1 = lerp(-hx, hx, (i + 1) / n);
      quad(pt(x0, -hy, hz), pt(x1, -hy, hz), pt(x1, hy, hz), pt(x0, hy, hz), V(0, 0, 1), mixC(dn, col, 0.6), col); quad(pt(x1, -hy, -hz), pt(x0, -hy, -hz), pt(x0, hy, -hz), pt(x1, hy, -hz), V(0, 0, -1), dn, dn);
      quad(pt(x0, hy, hz), pt(x1, hy, hz), pt(x1, hy, -hz), pt(x0, hy, -hz), UP, col, col); quad(pt(x0, -hy, -hz), pt(x1, -hy, -hz), pt(x1, -hy, hz), pt(x0, -hy, hz), V(0, -1, 0), dn, dn);
    }
    quad(pt(hx, -hy, hz), pt(hx, -hy, -hz), pt(hx, hy, -hz), pt(hx, hy, hz), V(1, 0, 0), dn, col); quad(pt(-hx, -hy, -hz), pt(-hx, -hy, hz), pt(-hx, hy, hz), pt(-hx, hy, -hz), V(-1, 0, 0), dn, col);
  }
  blob(at, rx, ry, rz, col, { seg = 8, rings = 5, seed = 1, rough = 0.16, glow, mass = false } = {}) {
    this.surf(seg, rings, (u, v) => { const a = u * TAU, t = v * Math.PI, k = 1 + rough * wob(a, seed + v * 2) * Math.sin(t); return V(Math.cos(a) * Math.sin(t) * rx * k, Math.cos(t) * ry, Math.sin(a) * Math.sin(t) * rz * k).add(at); }, col, { glow, uv: mass ? (u, v) => cellUv(CELL.mass, (u * 2) % 1.0001, v) : undefined });
  }
  geo(from = 0, to = this.i.length, base = null) {
    const g = new THREE.BufferGeometry();
    if (base) for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    else { g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.g, 1)); }
    g.setIndex(from || to < this.i.length ? this.i.slice(from, to) : this.i); g.userData.shared = true;
    if (base && base.boundingSphere) g.boundingSphere = base.boundingSphere; else g.computeBoundingSphere();
    return g;
  }
}
const cellUv = (cell, u, t) => [(cell % 4) / 4 + 0.004 + clamp(u, 0, 1) * 0.242, Math.floor(cell / 4) / 4 + 0.004 + clamp(t, 0, 1) * 0.242];

// A limb along points: frames that do not twist, radius(t, angle), and a way to find a spot on its skin again.
function limb(pts, radius) {
  const cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), ref = Math.abs(pts.at(-1).clone().sub(pts[0]).normalize().x) > 0.75 ? V(0, 0, 1) : V(1, 0, 0);
  const frame = t => { const c = cv.getPoint(t), d = cv.getTangent(t), x = ref.clone().addScaledVector(d, -ref.dot(d)).normalize(); return { c, d, x, y: d.clone().cross(x) }; };
  const seen = new Map(), at = t => { let F = seen.get(t); if (!F) seen.set(t, F = frame(t)); return F; };
  const on = (a, t, out = 0) => { const f = at(t), r = radius(t, a) + out; return f.c.clone().addScaledVector(f.x, Math.cos(a) * r).addScaledVector(f.y, Math.sin(a) * r); };
  const dir = (a, t) => { const f = at(t); return f.x.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.y, Math.sin(a)); };
  return { cv, at, on, dir, radius, skin(B, seg, n, col, { from = 0, to = 1 } = {}) { B.surf(seg, n, (u, v) => on(u * TAU, lerp(from, to, v)), (u, v, p, q) => col(u * TAU, lerp(from, to, v), p, q)); } };
}
// A clump of leaves: a dark heart, and cards from the leaf sheet all round it, lit as one round thing.
function clump(L, at, R, r, { cards = 24, cell = CELL.oak, dark, light, flat = 0.8, size = 1.05, core = 0.74, heart = L, glow, low = -0.45 }) {
  const seed = r() * 9;
  if (core) heart.blob(at, R * core, R * core * flat, R * core, (u, v) => mixC(dark, light, 0.25 - v * 0.35), { seg: 8, rings: 5, seed, rough: 0.3, mass: heart === L, glow });
  for (let i = 0; i < cards; i++) {
    const y = lerp(1, low, (i + 0.5) / cards), a = i * 2.39996 + seed, q = Math.sqrt(1 - y * y), d = V(Math.cos(a) * q, y, Math.sin(a) * q), o = d.clone().multiplyScalar(R * (0.72 + r() * 0.22)); o.y *= flat; o.add(at);
    const n = d.clone().add(V(r() - 0.5, r() * 0.5, r() - 0.5).multiplyScalar(0.9)).normalize(), s = R * size * (0.42 + r() * 0.18), x = V(0, 1, 0).cross(n); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize();
    const y1 = n.clone().cross(x), t = r() * TAU, ax = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y1, Math.sin(t)).multiplyScalar(s), ay = n.clone().cross(ax);
    const c = mixC(dark, light, 0.18 + 0.62 * (y * 0.5 + 0.5) + (r() - 0.5) * 0.36), sn = d.clone().multiplyScalar(0.8).addScaledVector(UP, 0.35).normalize(), k = [];
    for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) k.push(L.vert(o.clone().addScaledVector(ax, u * 2 - 1).addScaledVector(ay, 1 - v * 2), sn, c, ...cellUv(cell, u, v)));
    L.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  }
}
// One long card that hangs or reaches: a bough of needles (its foot at from), or a strand of moss (hung by its top).
function bough(L, pts, w, side, cell, c0, c1, { top = false, normal = UP } = {}) {
  const n = pts.length - 1; let a = null;
  pts.forEach((p, i) => {
    const t = i / n, c = mixC(c0, c1, t), v = top ? t : 1 - t;
    const k = [L.vert(p.clone().addScaledVector(side, -w), normal, c, ...cellUv(cell, 0, v)), L.vert(p.clone().addScaledVector(side, w), normal, c, ...cellUv(cell, 1, v))];
    if (a) L.i.push(a[0], a[1], k[1], a[0], k[1], k[0]); a = k;
  });
}
const quatZ = d => new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize());
const yaw = a => new THREE.Quaternion().setFromAxisAngle(UP, a);

// Roots: the foot of a trunk spreads and grips. k: how far, n: how many toes
const flare = (h, a, k, n, s) => k * Math.exp(-Math.max(0, h) * 4.2) * (0.55 + 0.75 * Math.max(0, Math.sin(a * n + s + Math.sin(a + s) * 0.6)));

// ------------------------------------------------------------------ the species
// make({ W bark, L leaves, r, v }) lays a tree of shape v and returns { trunk (a limb), H its length up
// the trunk, foot: rings below the cut, seg, col, sup how high the crown holds the log off the ground, top }
const SPECIES = [null,
  { name: 'crate_pine', shapes: 3, bark: 'srfw_bark', rings: ['#f0cf92', '#c08a4a', '#8a5a2c'], chip: '#e9c488', leaf: '#4f7a3c', bit: CELL.sprig, gust: 0.8,
    // Built as the pines of the scenery are (tools/art/nature.py pine): boughs in whorls, the low ones sagging with their tips
    // turned up, the top ones reaching for the sky, twigs in the shade inside, a bare leader over all.
    make({ W, L, r, v }) {
      const H = [5.7, 6.2, 5.1][v], R0 = [0.21, 0.2, 0.22][v], lean = (r() - 0.5) * 0.22, s = r() * 9, wide = [1.62, 1.45, 1.7][v], whorls = [[9, 9, 8, 8, 7, 6, 5, 4, 3], [8, 8, 8, 7, 7, 6, 6, 5, 4, 3], [9, 9, 9, 8, 7, 6, 4, 3]][v];
      const trunk = limb([V(0, 0, 0), V(lean * 0.1, H * 0.3, 0), V(lean * 0.4, H * 0.65, lean * 0.2), V(lean, H, lean * 0.4)], (t, a) => R0 * (1 - t * 0.93) * (1 + 0.06 * wob(a, s + t * 5)) + flare(t * H, a, 0.17, 5, s));
      const dark = C('#1b3a22'), mid = C('#3d6e38'), light = C('#94b45a'), dk = C('#4d3020'), md = C('#96643f'), col = (a, t) => mixC(mixC(dk, md, 0.45 + 0.42 * wob(a * 2, s + t * 11) + t * 0.5), mixC(dark, mid, 0.6), sstep(0.3, 0.55, t) * 0.8);
      const N = whorls.length, z0 = H * 0.2, z1 = H * 0.95; let ph = s;
      whorls.forEach((n, i) => {
        const t = i / (N - 1), y = lerp(z0, z1, Math.pow(t, 0.94)), R = wide * Math.pow(1 - t, 0.85) + 0.2, c = trunk.at(y / H).c; ph += 1.2;
        for (let k = 0; k < n; k++) {
          const a = ph + TAU * k / n + (r() - 0.5) * 0.4, o = V(Math.cos(a), 0, Math.sin(a)), sd = V(-o.z, 0, o.x), l = R * (0.8 + r() * 0.34), w = Math.min(1.4, l * 0.78 + 0.18) * (0.9 + r() * 0.2), rise = lerp(-0.2, 0.75, sstep(0.25, 1, t)) + (r() - 0.5) * 0.14;
          const zm = rise * 0.5 - 0.1 * (1 - t), ze = rise + 0.1 * (1 - t), roof = 0.3 - 0.12 * t, up = (r() - 0.5) * 0.14 * (1 - t), tone = (0.86 + r() * 0.26) * (0.8 + 0.3 * t), flip = r() < 0.5, row = [];
          for (let j = 0; j < 3; j++) for (let q = 0; q < 3; q++) {
            const f = j / 2, x = q - 1, p = c.clone().addScaledVector(o, 0.04 + l * f).addScaledVector(sd, x * w * 0.5); p.y += up + l * [0, zm, ze][j] - Math.abs(x) * roof * w * (0.6 + 0.4 * f);
            row.push(L.vert(p, V(0, 0.9, 0).addScaledVector(o, 0.25 + 0.45 * f).addScaledVector(sd, x * 0.45).normalize(), mixC(mixC(dark, mid, f / 0.55), light, Math.max(0, f - 0.5) * 1.25 + 0.22 * Math.abs(x) * f).multiplyScalar(tone * (0.5 + 0.55 * f)), ...cellUv(CELL.pine, flip ? 1 - q / 2 : q / 2, 1 - f)));
          }
          for (const g of [0, 1, 3, 4]) { const [A, B, D, E] = [row[g], row[g + 1], row[g + 4], row[g + 3]]; L.i.push(A, D, B, A, E, D); }
        }
        if (t < 0.8) for (let k = 0; k < 4; k++) {      // what hides the trunk
          const a = ph + TAU * (k + 0.5) / 4, o = V(Math.cos(a), 0, Math.sin(a)), h = (z1 - z0) / N * (1.75 - 0.3 * t), p = c.clone().addScaledVector(o, 0.1 + 0.2 * R); p.y += h * 0.32;
          bough(L, [p, p.clone().addScaledVector(o, h * 0.35).add(V(0, -h, 0))], 0.13 + 0.25 * R, V(-o.z, 0, o.x), CELL.pine, mixC(dark, mid, 0.3 * t).multiplyScalar(0.6 + 0.2 * t), mixC(dark, mid, 0.8 + 0.3 * t).multiplyScalar(0.9 + 0.2 * t), { normal: o.clone().add(V(0, 0.6, 0)).normalize() });
        }
      });
      for (let i = 0; i < 2; i++) { const a = i * TAU / 4 + 0.4, d = V(Math.cos(a), 0, Math.sin(a)), c = trunk.at(0.93).c; bough(L, [c.clone(), c.clone().add(V(0, H * 0.14, 0))], 0.15, V(-d.z, 0, d.x), CELL.pine, mid, light, { normal: d.clone().add(UP).normalize() }); }
      return { trunk, H, seg: 12, rows: 8, col, sup: 0.85, top: H * 1.07 };
    } },
  { name: 'mossbark', shapes: 3, bark: 'srfw_bark', rings: ['#d8c48a', '#9a8a4c', '#5f6a34'], chip: '#cdb878', leaf: '#6f9434', bit: CELL.round, gust: 1,
    make({ W, L, r, v }) {
      const H = [3.6, 4.1, 3.3][v], R0 = [0.4, 0.36, 0.43][v], s = r() * 9, b = [0.35, -0.4, 0.25][v], bk = C('#4a3a26'), lt = C('#7a6440'), moss = C('#4f6a22'), mossL = C('#86a03a'), dark = C('#2f4a1a'), light = C('#93b04a');
      const trunk = limb([V(0, 0, 0), V(b * 0.4, H * 0.35, 0.08), V(b * 0.3, H * 0.7, -0.1), V(b, H, 0)], (t, a) => R0 * (1 - t * 0.55) * (1 + 0.1 * wob(a, s + t * 3)) + flare(t * H, a, 0.32, 5, s));
      const col = (a, t, p, n) => { const up = n ? n.y : 0, m = sstep(0.05, 0.6, up + 0.38 * wob(a * 1.5, s + t * 7) + (t < 0.14 ? 0.35 : 0) + 0.12); return mixC(mixC(bk, lt, 0.4 + 0.5 * wob(a, s + t * 5)), mixC(moss, mossL, 0.4 + up), m); };
      const top = trunk.at(0.92).c;
      for (const [x, y, z, k] of [[0, 1.45, 0, 0.98], [1.15, 0.75, 0.35, 0.88], [-1.1, 0.8, 0.55, 0.88], [0.25, 0.7, -1.15, 0.86], [-0.7, 0.55, -0.95, 0.72], [0.35, 0.5, 1.2, 0.8]]) {
        const c = top.clone().add(V(x + (r() - 0.5) * 0.3, y * [1, 1.1, 0.88][v], z + (r() - 0.5) * 0.3));
        limb([trunk.at(0.8).c.clone(), top.clone().lerp(c, 0.5).add(V(0, -0.12, 0)), c.clone()], t => 0.17 * (1 - t * 0.6)).skin(W, 6, 4, col);
        clump(L, c, k, r, { cards: 26, cell: CELL.round, dark, light, flat: 0.76, size: 1, low: -0.6 });
      }
      return { trunk, H, seg: 14, rows: 10, col, sup: 0.8, top: H + 2.1 };
    } },
  { name: 'boneash', shapes: 3, bark: 'srfw_bark', rings: ['#f3ead6', '#cdbd9e', '#8a7862'], chip: '#f2ead8', leaf: '#8a9f58', bit: CELL.sprig, gust: 0.8,
    make({ W, L, r, v }) {
      const H = [4.7, 5.3, 4.3][v], R0 = [0.26, 0.24, 0.29][v], s = r() * 9, b = [0.25, -0.3, 0.15][v], dk = C('#8f8878'), lt = C('#e2dac6'), dark = C('#4c6230'), light = C('#a9bd6c');
      const trunk = limb([V(0, 0, 0), V(b * 0.3, H * 0.3, 0.06), V(-b * 0.2, H * 0.65, -0.06), V(b * 0.5, H, 0)], (t, a) => R0 * (1 - t * 0.68) * (1 + 0.07 * wob(a, s + t * 4)) + flare(t * H, a, 0.24, 5, s));
      const col = (a, t) => mixC(dk, lt, 0.55 + 0.4 * wob(a * 2, s + t * 9) - Math.max(0, 0.1 - t) * 3);
      const nB = [9, 10, 8][v];
      for (let i = 0; i < nB; i++) {      // boughs that climb, as an ash's do
        const q = i / (nB - 1), a = i * 2.39996 + s, c = trunk.at(lerp(0.42, 0.92, q)).c, d = V(Math.cos(a), 0, Math.sin(a)), l = lerp(1.5, 0.75, q) * (0.9 + r() * 0.25), e = c.clone().addScaledVector(d, l).add(V(0, l * 0.85, 0));
        limb([c.clone(), c.clone().addScaledVector(d, l * 0.55).add(V(0, l * 0.3, 0)), e.clone()], t => 0.1 * (1 - q * 0.35) * (1 - t * 0.7)).skin(W, 5, 4, col);
        clump(L, e, lerp(0.74, 0.55, q) * (0.92 + r() * 0.16), r, { cards: 19, cell: CELL.oak, dark, light, flat: 0.72, size: 1.1 });
      }
      clump(L, trunk.at(1).c.clone().add(V(0, 0.35, 0)), 0.72, r, { cards: 20, cell: CELL.oak, dark, light, flat: 0.85, size: 1.05 });
      return { trunk, H, seg: 13, rows: 9, col, sup: 0.8, top: H + 0.9 };
    } },
  { name: 'ember_oak', shapes: 3, bark: 'srfw_bark', rings: ['#d9a878', '#9c6038', '#5c3420'], chip: '#dba06a', leaf: '#b8481e', bit: CELL.oak, gust: 0.8,
    make({ W, L, r, v }) {
      const H = [2.7, 3.1, 2.4][v], R0 = [0.5, 0.46, 0.55][v], s = r() * 9, tw = [0.3, -0.35, 0.15][v];
      const trunk = limb([V(0, 0, 0), V(tw * 0.5, H * 0.35, 0.1), V(-tw * 0.3, H * 0.7, -0.08), V(tw * 0.3, H, 0)], (t, a) => R0 * (1 - 0.34 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)) * (1 + 0.13 * wob(a + t, s)) + flare(t * H, a, 0.42, 5, s));
      const coal = C('#38281f'), soot = C('#6e5340'), grey = C('#8a7a64'), col = (a, t, p, n) => mixC(mixC(coal, soot, 0.45 + 0.7 * wob(a * 1.7, s + t * 6)), grey, n ? sstep(0.35, 0.95, n.y) * 0.55 : 0);
      // limbs, and at the end of each a crown of its own
      const dark = C('#7a2a14'), light = C('#e0782c'), top = trunk.at(0.96).c, heads = [[0, 1.5, 0, 0.98], [1.35, 0.85, 0.35, 0.86], [-1.2, 0.95, 0.65, 0.84], [0.35, 0.8, -1.25, 0.82], [-0.75, 0.75, -1.0, 0.7], [0.45, 0.65, 1.3, 0.76]];
      heads.forEach(([x, y, z, k], i) => {
        const c = top.clone().add(V(x + (r() - 0.5) * 0.25, y * [1, 1.1, 0.85][v], z + (r() - 0.5) * 0.25)), l = limb([top.clone().add(V(0, -0.35, 0)), top.clone().lerp(c, 0.45).add(V(0, -0.12, 0)), c], t => 0.2 * (1 - t * 0.55) * (1 + 0.1 * Math.sin(t * 14)));
        l.skin(W, 6, 4, col);
        clump(L, c, k, r, { cards: 27, cell: CELL.oak, dark, light, flat: 0.74, size: 0.98, low: -0.6 });
      });
      return { trunk, H: H * 1.02, seg: 16, rows: 10, col, sup: 0.85, top: H + 2.4 };
    } },
  { name: 'lanternwood', shapes: 3, bark: 'srfw_bark_birch', rings: ['#f4e6c4', '#d2b078', '#8a6638'], chip: '#f2dfb8', leaf: '#e6b83c', bit: CELL.round, gust: 0.9,
    make({ W, L, r, v }) {
      const H = [5.2, 5.7, 4.8][v], R0 = [0.2, 0.18, 0.22][v], s = r() * 9, b = [0.22, -0.25, 0.15][v], white = C('#f2ece0'), grey = C('#c2b8a8'), black = C('#4c423a'), dark = C('#a8661a'), light = C('#f2c842');
      const trunk = limb([V(0, 0, 0), V(b * 0.5, H * 0.3, 0.05), V(-b * 0.2, H * 0.65, -0.05), V(b * 0.6, H, 0)], (t, a) => R0 * (1 - t * 0.75) * (1 + 0.05 * wob(a, s + t * 4)) + flare(t * H, a, 0.14, 5, s));
      const col = (a, t) => mixC(mixC(white, grey, 0.35 + 0.4 * wob(a, s + t * 6)), black, Math.max(sstep(0.12, 0.02, t) * 0.75, sstep(0.6, 0.95, Math.sin(t * 46 + s) * (0.55 + 0.45 * wob(a, s + Math.floor(t * 7.3) * 2))) * 0.6));
      const nB = [12, 13, 11][v];
      for (let i = 0; i < nB; i++) {      // thin boughs, tight to the stem and shorter towards the tip
        const q = i / (nB - 1), a = i * 2.39996 + s, c = trunk.at(lerp(0.4, 0.92, q)).c, d = V(Math.cos(a), 0, Math.sin(a)), l = lerp(1.05, 0.5, q) * (0.9 + r() * 0.25), e = c.clone().addScaledVector(d, l).add(V(0, l * 0.45, 0));
        limb([c.clone(), c.clone().addScaledVector(d, l * 0.5).add(V(0, l * 0.4, 0)), e.clone()], t => 0.055 * (1 - q * 0.4) * (1 - t * 0.6)).skin(W, 5, 3, col);
        clump(L, e, lerp(0.66, 0.46, q) * (0.92 + r() * 0.16), r, { cards: 16, cell: CELL.round, dark, light, flat: 0.88, size: 1.1 });
      }
      clump(L, trunk.at(1).c.clone().add(V(0, 0.15, 0)), 0.5, r, { cards: 16, cell: CELL.round, dark, light, flat: 1.15, size: 1.05 });
      return { trunk, H, seg: 12, rows: 13, col, sup: 0.7, top: H + 0.7 };
    } },

];

// ------------------------------------------------------------------ materials, once a species
// The wind as the scenery's own trees have it (js/scenery-scatter.js windPatch), for a tree that is not one of many:
// where it stands comes from its own matrix.
function sway(mat, drift = 0, gust = 1) {
  return chain(mat, `chopwind-${drift}-${gust}`, s => {
    s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.uniforms.uCalm = uCalm;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uCalm;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = modelMatrix[3].xyz; float hgt = max(0.0, transformed.y), w = uWind * uCalm * ${gust.toFixed(2)};
        float sw = sin(uTime * 1.05 - ip.x * 0.34 - ip.z * 0.21) * 0.55 + sin(uTime * 2.3 + ip.x * 0.83 - ip.z * 0.57) * 0.22 + 0.25, amt = (0.0040 * hgt + 0.0035 * hgt * hgt) * w * sw;
        transformed.x += amt; transformed.z += amt * 0.6;
        ${drift ? `float mp = ip.x * 1.7 + ip.z * 2.3 + dot(position, vec3(0.9, 1.3, 1.1)); transformed += vec3(sin(uTime * 1.6 + mp), sin(uTime * 2.1 + mp * 1.3) * 0.5, cos(uTime * 1.3 + mp)) * (${drift.toFixed(3)} * min(1.0, hgt) * w);` : ''} }`);
  });
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
const UNDER = [0.3, 1.2], mats = [], PAGE = typeof document !== 'undefined';      // (no pictures in a test)
function materials(tier) {
  if (mats[tier]) return mats[tier];
  const S = SPECIES[tier], m = {};
  const bark = std(); bark.name = S.bark; m.bark = seeThrough(dress(sway(bark, 0, S.gust), { projected: true }), UNDER);
  m.leaf = leafy({}); m.leaf.map = PAGE ? leafSheet() : null; sway(m.leaf, 0.05, S.gust); seeThrough(m.leaf, UNDER);
  const ring = PAGE ? rings(S) : {}; m.ring = std({ vertexColors: false, roughness: 0.8, bumpScale: 1.2, ...(PAGE ? { map: ring.map, bumpMap: ring.bump } : {}) }); seeThrough(m.ring);
  m.chip = std({ color: S.chip, vertexColors: false });
  return mats[tier] = m;
}
// the cut face: rings, rays, a check or two; bone has marrow, the oak is still alight in there
function rings(S) {
  const N = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, c = mk(), b = mk(), g = c.getContext('2d'), gb = b.getContext('2d'), r = rng(77), h = N / 2, [lt, md, dk] = S.rings;
  g.fillStyle = md; g.fillRect(0, 0, N, N); gb.fillStyle = '#808080'; gb.fillRect(0, 0, N, N);
  const loop = (q, R, k) => { q.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, rr = R * (1 + 0.035 * wob(a, 2 + R * 0.01)); q.lineTo(h + 4 + Math.cos(a) * rr, h - 3 + Math.sin(a) * rr); } q.closePath(); };
  loop(g, h * 0.9); g.fillStyle = lt; g.fill();
  for (let i = 9; i > 0; i--) { const R = h * 0.88 * Math.pow(i / 9, 0.85); loop(g, R); g.strokeStyle = md; g.lineWidth = 3 + r() * 3.5; g.stroke(); loop(gb, R); gb.strokeStyle = '#404040'; gb.lineWidth = 4; gb.stroke(); }
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(), l = h * (0.4 + r() * 0.45); for (const [q, s] of [[g, dk], [gb, '#101010']]) { q.strokeStyle = s; q.lineWidth = 3.5; q.beginPath(); q.moveTo(h, h); q.lineTo(h + Math.cos(a) * l, h + Math.sin(a) * l); q.stroke(); } }
  g.fillStyle = dk; g.beginPath(); g.arc(h + 4, h - 3, 9, 0, TAU); g.fill();
  const t = (k, s) => { const x = new THREE.CanvasTexture(k); if (s) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  return { map: t(c, true), bump: t(b) };
}
// ------------------------------------------------------------------ shapes, once a species and variant
const shapes = new Map();
export const variants = tier => SPECIES[tier].shapes;
const pick = seed => (Math.abs(Math.floor(seed)) >>> 0);
function shape(tier, v) {
  const key = tier * 10 + v; if (shapes.has(key)) return shapes.get(key);
  const S = SPECIES[tier], r = rng(9100 + tier * 131 + v * 17), W = new Build(), L = new Build(), F = new Build();
  const T = S.make({ W, L, r, v }), t1 = CUT / T.H, i0 = W.i.length;
  T.trunk.skin(W, T.seg, T.rows, T.col, { from: t1 }); const i1 = W.i.length;
  T.trunk.skin(W, T.seg + 6, 5, (a, t, p, n) => T.col(a, t, p, n).multiplyScalar(0.62 + 0.38 * sstep(0, 0.3, p.y)), { to: t1 });
  // the two cut faces
  const face = (dir) => { const f = T.trunk.at(t1), c = f.c.clone().addScaledVector(f.d, 0.004 * dir), n = f.d.clone().multiplyScalar(dir), k = F.i.length, o = F.vert(c, n, C('#fff'), 0.5, 0.5); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; F.vert(T.trunk.on(a, t1, 0).addScaledVector(f.d, 0.004 * dir), n, C('#fff'), 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49); } for (let i = 0; i < 24; i++) dir > 0 ? F.i.push(o, o + 1 + i, o + 2 + i) : F.i.push(o, o + 2 + i, o + 1 + i); return [k, F.i.length]; };
  const up = face(1), dn = face(-1), all = W.geo(), fg = F.geo(), f = T.trunk.at(t1);
  const q = { tier, whole: all, log: W.geo(0, i1, all), foot: W.geo(i1, W.i.length, all), leaf: L.geo(), up: F.geo(...up, fg), dn: F.geo(...dn, fg),
    cut: f.c.clone(), rc: T.trunk.radius(t1, 0), len: T.top - CUT, sup: T.sup, top: T.top, tris: W.tris + L.tris };
  shapes.set(key, q); return q;
}

// chips and leaves: one small instanced mesh a tree, hidden until the axe
const CHIPS = 9, LEAVES = 16, BITS = CHIPS + LEAVES;
let chipGeo = null;
const chipG = () => { if (!chipGeo) { chipGeo = new THREE.BoxGeometry(0.13, 0.035, 0.075); chipGeo.translate(0.02, 0, 0); chipGeo.userData.shared = true; } return chipGeo; };
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(), E3 = new THREE.Euler(), AX = new THREE.Vector3(), H3 = new THREE.Vector3(), COL = new THREE.Color();
const rnd = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

const tierOf = t => clamp(Math.round(t) || 1, 1, 5);
export function buildChopTree(tier, seed = 0) {
  tier = tierOf(tier); const S = SPECIES[tier], v = pick(seed) % S.shapes, q = shape(tier, v), m = materials(tier), g = new THREE.Group(), pivot = new THREE.Group(); g.name = 'chop_' + S.name; g.add(pivot);
  const add = (to, geo, mat, cast = true) => { const o = new THREE.Mesh(geo, mat); o.castShadow = cast; o.receiveShadow = true; to.add(o); return o; };
  const bark = add(pivot, q.whole, m.bark), foot = add(g, q.foot, m.bark), face = add(g, q.up, m.ring, false), butt = add(pivot, q.dn, m.ring, false);
  add(pivot, q.leaf, m.leaf); foot.visible = face.visible = butt.visible = false;
  g.userData.tris = q.tris;
  feller(g, pivot, q, { seed, tier, leaf: S.leaf, down: on => { foot.visible = face.visible = butt.visible = on; bark.geometry = on ? q.log : q.whole; } });
  return g;
}
export const ringMat = tier => materials(tierOf(tier)).ring;
// How any tree takes the axe and goes over: gives g its userData.toward, shake and fell. pivot is what falls, the rest of g
// stays; q { cut (where it is sawn), rc its radius there, len from there to the tip, sup how high the crown holds the log off
// the ground, top }; down(on): the cut is through, or whole again. The chips are the wood of tier, the leaves the colour leaf.
export function feller(g, pivot, q, { seed = 0, tier = 1, leaf = '#5f8f3c', down }) {
  const m = materials(tierOf(tier));
  const bits = new THREE.InstancedMesh(chipG(), m.chip, BITS); bits.visible = false; bits.castShadow = false; bits.frustumCulled = false; g.add(bits);
  for (let i = 0; i < BITS; i++) { bits.setMatrixAt(i, M4.makeScale(0, 0, 0)); bits.setColorAt(i, i < CHIPS ? COL.set('#ffffff').multiplyScalar(0.8 + rnd(i, 1) * 0.35) : COL.set(leaf).multiplyScalar(0.8 + rnd(i, 2) * 0.7)); }
  let ang = rnd(pick(seed) % 997, 3) * TAU, state = 0;                         // the way it falls, in the tree's own frame
  const lay = (angle, x, y) => {                                   // tip the tree over the far edge of its cut
    AX.set(Math.sin(ang), 0, -Math.cos(ang)); Q.setFromAxisAngle(AX, angle); H3.set(q.cut.x + Math.cos(ang) * q.rc * 0.9, q.cut.y, q.cut.z + Math.sin(ang) * q.rc * 0.9);
    pivot.quaternion.copy(Q); pivot.position.copy(H3).sub(P3.copy(H3).applyQuaternion(Q)); pivot.position.x += Math.cos(ang) * x; pivot.position.z += Math.sin(ang) * x; pivot.position.y += y;
  };
  // a bit in flight: from a point, thrown, falling, lying where it lands (i picks everything about it)
  const fly = (i, t, x, y, z, dx, dz, sp, up, G, s, ground = 0) => { const a = rnd(i, 5) * 6 - 3, ty = up + G * -0.5 * t, py = Math.max(0.03, y + ty * t), land = py <= 0.031 ? Math.max(0, (up + Math.sqrt(up * up + 2 * G * Math.max(0, y))) / G) : t, k = Math.min(t, land); E3.set(rnd(i, 6) * 6 + k * 9 * (rnd(i, 7) - 0.4), a + k * 5, py <= 0.031 ? 0 : k * 8 * (rnd(i, 8) - 0.5)); if (py <= 0.031) E3.x = 0; P3.set(x + dx * sp * k, py + ground, z + dz * sp * k); M4.compose(P3, Q.setFromEuler(E3), S3.setScalar(s)); bits.setMatrixAt(i, M4); };
  const none = i => bits.setMatrixAt(i, M4.makeScale(0, 0, 0));
  // the ground under the log: a straight line through what lies under its butt and under its crown (over a cliff it only dips so far)
  const BUTT = q.rc + 0.42; let butt = 0, slope = 0;
  g.userData.over = rise => { butt = slope = 0; if (!rise) return; butt = clamp(rise(BUTT), -0.6, 0.6); const far = q.len * 0.65; slope = clamp((rise(far) - butt) / (far - BUTT), -0.7, 0.7); };
  let sawn = false; g.userData.tier = tier; g.userData.top = q.top;
  g.userData.toward = (x, z) => { g.updateWorldMatrix(true, false); g.worldToLocal(P3.set(x, 0, z)); if (P3.x * P3.x + P3.z * P3.z > 1e-6) ang = Math.atan2(-P3.z, -P3.x); };
  g.userData.shake = k => {
    k = clamp(k || 0, 0, 1); if (state === 2) return;
    if (k === 0 || k === 1 && state === 0) { lay(0, 0, 0); } else lay(Math.sin((1 - k) * 21) * k * k * 0.034, 0, 0);
    bits.visible = k > 0 && k < 1; state = k > 0 ? 1 : 0; if (!bits.visible) return;
    const t = (1 - k) * 0.42, hx = q.cut.x - Math.cos(ang) * q.rc, hz = q.cut.z - Math.sin(ang) * q.rc, fade = sstep(0, 0.18, k);
    for (let i = 0; i < CHIPS; i++) { const a = ang + Math.PI + (rnd(i, 11) - 0.5) * 2.1; fly(i, t, hx, q.cut.y + 0.05, hz, Math.cos(a), Math.sin(a), 1.6 + rnd(i, 12) * 2, 1.6 + rnd(i, 13) * 2, 9, (0.75 + rnd(i, 14) * 0.8) * fade); }
    for (let i = CHIPS; i < BITS; i++) { if (i % 3) { none(i); continue; } const a = rnd(i, 15) * TAU, d = 0.5 + rnd(i, 16); fly(i, t, Math.cos(a) * d, q.top * 0.62, Math.sin(a) * d, Math.cos(a), Math.sin(a), 0.5, 0, 5, 0.9 * fade); }
    bits.instanceMatrix.needsUpdate = true;
  };
  g.userData.fell = (t, way) => {
    if (way != null) ang = Math.PI / 2 - way;
    t = clamp(t || 0, 0, 2); const on = t > 0; state = on ? 2 : 0;
    if (sawn !== on) down(sawn = on);
    if (!on) { bits.visible = false; pivot.visible = true; lay(0, 0, 0); return; }
    const hit = FELL.hit, lie = Math.atan(slope), a1 = Math.PI / 2 - lie + Math.atan((q.cut.y - q.sup) / q.len), a2 = Math.PI / 2 - lie - Math.atan((q.sup - q.rc) / q.len);
    if (t < hit) { const u = t / hit; lay(a1 * (0.045 * sstep(0, 0.2, u) + 0.955 * Math.pow(u, 3.3)), 0, 0); }      // it leans, thinks about it, and goes
    else {
      const b = clamp((t - hit) / (1 - hit), 0, 1), k = sstep(0.04, 0.42, b), hop = Math.abs(Math.sin(b * Math.PI * 2.4)) * Math.exp(-b * 4.2) * (1 - b);
      lay(lerp(a1, a2, k) - hop * 0.11, 0.42 * k, (butt - q.cut.y + 0.02) * k + hop * 0.16 * k - Math.max(0, t - 1) * 1.6);
    }
    pivot.visible = t < 1.98;
    const f = (t - hit) * FELL.secs; bits.visible = f > 0 && t < 1.9; if (!bits.visible) return;
    const cx = Math.cos(ang), cz = Math.sin(ang), fade = 1 - sstep(1.3, 1.9, t);
    for (let i = 0; i < BITS; i++) { const a = rnd(i, 21) * TAU, along = q.len * (i < CHIPS ? 0.1 + rnd(i, 22) * 0.5 : 0.55 + rnd(i, 22) * 0.45) + q.cut.x * cx, off = (rnd(i, 23) - 0.5) * 1.4; fly(i, f, cx * along - cz * off, 0.35, cz * along + cx * off, Math.cos(a), Math.sin(a), 0.8 + rnd(i, 24) * 1.7, 1.4 + rnd(i, 25) * 2.2, i < CHIPS ? 9 : 4.5, (0.9 + rnd(i, 26) * 0.8) * fade, butt + slope * (along - BUTT)); }
    bits.instanceMatrix.needsUpdate = true;
  };
  return bits;
}
export function buildStump(tier, seed = 0) {
  tier = tierOf(tier); const q = shape(tier, pick(seed) % SPECIES[tier].shapes), m = materials(tier), g = new THREE.Group(); g.name = 'stump_' + SPECIES[tier].name;
  for (const [geo, mat] of [[q.foot, m.bark], [q.up, m.ring]]) { const o = new THREE.Mesh(geo, mat); o.castShadow = mat === m.bark; o.receiveShadow = true; g.add(o); }
  return g;
}

// ------------------------------------------------------------------ the axe
// A haft with a belly and a knob, a bearded head with a bright edge, and the price still on it.
let axe = null;
export function buildAxe() {
  if (!axe) {
    const H = new Build(), K = new Build(), wood = C('#a9682e'), pale = C('#d9a05a'), L = 0.94, hf = limb([V(0, -0.1, 0.035), V(0, 0.1, 0), V(0, 0.45, 0.022), V(0, L, 0)], (t, a) => (t < 0.05 ? 0.034 : 0.022 + 0.006 * Math.pow(Math.abs(t - 0.45) * 2, 2)) * (1 + 0.28 * Math.sin(a) ** 2)); 
    hf.skin(H, 8, 12, (a, t) => t < 0.3 ? mixC(C('#8c2a22'), C('#c8402e'), 0.5 + 0.5 * Math.sin(t * 90)) : mixC(wood, pale, 0.5 + 0.4 * Math.sin(a * 2 + t * 9)));
    H.box(V(0, L - 0.015, 0), 0.02, 0.03, 0.03, yaw(0), pale);
    // the head: a section swept from the poll to the edge, thin there and flaring down into a beard
    const sec = [[-0.105, 0.05, 0.046, 0], [-0.05, 0.062, 0.05, 0], [0.045, 0.05, 0.046, 0], [0.13, 0.066, 0.03, -0.008], [0.2, 0.115, 0.014, -0.03], [0.245, 0.15, 0.002, -0.045]], steel = C('#5e6672'), bright = C('#eef4fa');
    K.surf(8, 5, (u, w) => { const [z, hh, th, dy] = sec[Math.round(w * 5)], a = -u * TAU, sq = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), bow = w === 1 ? 0.035 * Math.cos(Math.min(1.5, Math.abs(Math.sin(a) * sq) * 1.4)) : 0; return V(Math.cos(a) * sq * th, L - 0.09 + dy + Math.sin(a) * sq * hh, z + bow); }, (u, w) => w > 0.75 ? bright : mixC(steel, C('#8a94a2'), w));
    K.surf(8, 1, (u, w) => { const a = u * TAU, sq = w / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return V(Math.cos(a) * sq * 0.046, L - 0.09 + Math.sin(a) * sq * 0.05, -0.105); }, () => steel);
    H.box(V(0.032, 0.62, 0.045), 0.004, 0.05, 0.034, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.3, 0, 0)), C('#ffd84a'));
    const mh = std({ roughness: 0.6 }), mk = std({ roughness: 0.32, metalness: 0.45 }); mh.name = 'srfw_timber'; dress(mh, { projected: true }); axe = [[H.geo(), mh], [K.geo(), mk]];
  }
  const g = new THREE.Group(); g.name = 'axe'; for (const [geo, m] of axe) { const o = new THREE.Mesh(geo, m); o.castShadow = true; g.add(o); } return g;
}

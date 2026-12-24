// Aisle of the Damned: the trees a lumberjack fells, one species a wood tier, sculpted and painted in code.
//
//   buildChopTree(tier, seed) -> THREE.Group, 4 to 6.5 m tall, standing on y = 0
//       userData.toward(x, z)   where the lumberjack stands (world): chips fly there, the tree falls the other way
//       userData.shake(k)       a hit: call with k from 1 (the blow) down to 0 (still again), about 0.35 s
//       userData.fell(t, way)   0 standing .. 1 at rest on the ground (js/chop-time.js FELL.secs long); 1 .. 2 the log sinks into it. It leaves
//                               its own stump, the one buildStump(tier, seed) gives. way: which way it goes, if you would rather
//                               say (radians from the tree's own +z towards its +x)
//   buildStump(tier, seed)  -> the same foot of the same tree, with the rings to count
//   buildAxe()              -> held at the origin, haft up +y, edge to +z
//
//   1 Crate Pine     a square trunk whose bark has split into slats, and little crates where cones should be
//   2 Mossbark       leans like somebody waiting to be served; shelf fungus in rows, lit and stocked
//   3 Bone-Ash       a spine with ribs for branches, a tag on its toe
//   4 Ember Oak      charcoal, still lit inside
//   5 Lanternwood    frosted, and hung with paper lanterns that come on at night
//
// A tree is three draws (bark, what grows on it, leaves) and from tier 3 a few drifting specks. Geometry is made once a
// species and shape, materials once a species; nothing here allocates once a tree is built.
import * as THREE from 'three';
import { rng } from './rng.js';
import { dress } from './surfaces.js';
import { leafSheet, CELL } from './scenery-foliage.js';
import { leafy, chain, uTime, uWind, uCalm, seeThrough, glowMats } from './scenery-scatter.js';
import { FELL } from './chop-time.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c);
const mixC = (a, b, t) => a.clone().lerp(b, clamp(t, 0, 1));
const wob = (a, s) => Math.sin(a * 2 + s) * 0.5 + Math.sin(a * 3 + s * 2.3) * 0.32 + Math.sin(a * 5 + s * 4.1) * 0.18;
const CUT = 0.46;                       // how high the axe goes in (metres up the trunk)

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
// make({ W bark, X what grows on it, L leaves, r, v }) lays a tree of shape v and returns { trunk (a limb), H its length up
// the trunk, foot: rings below the cut, seg, col, sup how high the crown holds the log off the ground, top }
const SPECIES = [null,
  { name: 'crate_pine', shapes: 3, bark: 'srfw_bark', grows: 'srfw_timber', rings: ['#f0cf92', '#c08a4a', '#8a5a2c'], chip: '#e9c488', leaf: '#4f7a3c', bit: CELL.sprig, gust: 0.8,
    make({ W, X, L, r, v }) {
      const H = [5.7, 6.3, 5.2][v], R0 = [0.31, 0.29, 0.34][v], lean = (r() - 0.5) * 0.3, s = r() * 9;
      const sq = a => 1 / Math.pow(Math.pow(Math.abs(Math.cos(a)), 7) + Math.pow(Math.abs(Math.sin(a)), 7), 1 / 7) * 0.92;      // a trunk that is already nearly a crate
      const trunk = limb([V(0, 0, 0), V(lean * 0.1, H * 0.3, 0), V(lean * 0.4, H * 0.65, lean * 0.2), V(lean, H, lean * 0.4)], (t, a) => (R0 * (1 - t * 0.82) + flare(t * H, a, 0.17, 4, 0.8)) * sq(a));
      const dk = C('#4a2e1a'), md = C('#8a5a34'), col = (a, t) => mixC(dk, md, 0.25 + t * 1.2 + 0.25 * wob(a, s));
      // the slats: courses of them on all four faces, some sprung loose at one end
      const tan = [C('#d9a866'), C('#c8924e'), C('#e6bd80'), C('#b98246')], top = 2.35 / H;
      for (let f = 0; f < 4; f++) {
        const a = f * TAU / 4;
        for (let k = 0, h = 0.62; h < top * H; k++) {
          const hh = 0.085 + r() * 0.03, t = h / H, w = trunk.radius(t, a), d = trunk.dir(a, t), loose = r();
          if (loose > 0.1) X.box(trunk.on(a, t, 0.035).add(V(0, hh, 0)), w * (1.02 + r() * 0.16), hh, 0.026, quatZ(V(d.x, 0, d.z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), (r() - 0.5) * 0.09)), tan[(r() * 4) | 0], { bend: loose > 0.66 ? (r() < 0.5 ? [0.05 + r() * 0.22, 0] : [0, 0.05 + r() * 0.22]) : null, dark: 0.6 });
          h += hh * 2 + 0.035 + (k % 4 === 3 ? 0.12 : 0);
        }
        const ca = a + TAU / 8, q0 = trunk.on(ca, 0.66 / H, 0.02), q1 = trunk.on(ca, top * 0.98, 0.02), dv = q1.clone().sub(q0), ln = dv.length();      // the corner post it was all nailed to
        X.box(q0.add(q1).multiplyScalar(0.5), 0.045, ln / 2, 0.045, new THREE.Quaternion().setFromUnitVectors(UP, dv.normalize()).multiply(yaw(-ca)), C('#a87440'), { dark: 0.6 });
      }
      // boughs in square storeys with air between them, a crate or two set on the corners of each
      const n0 = C('#173a2c'), n1 = C('#5f9a4a'), tiers = [5, 6, 5][v];
      for (let k = 0; k < tiers; k++) {
        const q = k / (tiers - 1), y = lerp(H * 0.42, H * 0.93, q), len = lerp(1.62, 0.55, Math.pow(q, 0.85)) * [1, 0.92, 1.1][v], turn = 0.12 * k + s, n = q > 0.8 ? 8 : 12, c = trunk.at(y / H).c.clone();
        L.surf(4, 1, (u, w) => { const a = u * TAU + turn + TAU / 8; return V(Math.cos(a) * len * 0.62 * w, 0.24 - w * 0.5, Math.sin(a) * len * 0.62 * w).add(c); }, () => C('#143024'), { uv: (u, w) => cellUv(CELL.mass, u, w) });
        for (let i = 0; i < n; i++) {
          const a = turn + (i + (r() - 0.5) * 0.4) / n * TAU, sqr = Math.min(1.36, sq(a - turn + TAU / 8) / 0.92), l = len * sqr * (0.88 + r() * 0.2), d = V(Math.cos(a), 0, Math.sin(a)), droop = 0.16 + 0.2 * (1 - q) + r() * 0.1;
          bough(L, [c.clone().add(V(0, 0.16, 0)), c.clone().addScaledVector(d, l * 0.55).add(V(0, 0.1 - droop * 0.3, 0)), c.clone().addScaledVector(d, l).add(V(0, -droop, 0))], l * 0.36, V(-d.z, 0.1 * (r() - 0.5), d.x), CELL.pine, mixC(n0, n1, 0.25 + q * 0.2), mixC(n0, n1, 0.8 + r() * 0.35), { normal: d.clone().multiplyScalar(0.45).add(UP).normalize() });
        }
        if (k < tiers - 1) for (let i = 0; i < (k ? 2 : 3); i++) {
          const a = turn + TAU / 8 + ((i * 2 + k) % 4 + (r() - 0.5) * 0.3) * TAU / 4, z = 0.15 + r() * 0.045, p = c.clone().add(V(Math.cos(a) * len * 0.98, -0.02 - 0.1 * (1 - q), Math.sin(a) * len * 0.98));
          crate(X, p, z, yaw(a + r()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.35, 0, (r() - 0.5) * 0.35))), tan[(r() * 3) | 0]);
        }
      }
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + s, d = V(Math.cos(a), 0, Math.sin(a)), c = trunk.at(0.97).c; bough(L, [c.clone(), c.clone().addScaledVector(d, 0.16).add(V(0, 0.5, 0))], 0.2, V(-d.z, 0, d.x), CELL.pine, n0, n1, { normal: d.clone().add(UP).normalize() }); }
      return { trunk, H, seg: 16, rows: 7, col, sup: 0.9, top: H + 0.4 };
    } },
  { name: 'mossbark', shapes: 3, bark: 'srfw_bark', grows: 'srfw_mushroom_cap', rings: ['#d8c48a', '#9a8a4c', '#5f6a34'], chip: '#cdb878', leaf: '#8fa23a', bit: CELL.round, gust: 1, glow: 0.8,
    make({ W, X, L, r, v }) {
      const H = [4.3, 4.8, 3.9][v], R0 = [0.4, 0.37, 0.44][v], s = r() * 9, ln = [1.55, 1.9, 1.25][v], b = [0.25, -0.3, 0.45][v];
      const trunk = limb([V(0, 0, 0), V(ln * 0.12, H * 0.22, b * 0.2), V(ln * 0.52, H * 0.55, b), V(ln * 0.92, H * 0.82, b * 0.5), V(ln * 1.25, H, 0)], (t, a) => R0 * (1 - t * 0.62) * (1 + 0.1 * wob(a, s + t * 3)) + flare(t * H, a, 0.3, 5, s));
      const bk = C('#4a3a26'), lt = C('#7a6440'), moss = C('#5f7a22'), mossL = C('#93ad3a');
      const col = (a, t, p, n) => { const up = n ? n.y : 0, m = sstep(-0.02, 0.5, up + 0.32 * wob(a * 1.5, s + t * 7) + (t < 0.12 ? 0.3 : 0)); return mixC(mixC(bk, lt, 0.4 + 0.5 * wob(a, s + t * 5)), mixC(moss, mossL, 0.4 + up), m); };
      // pads of moss along its back
      for (let i = 0; i < 7; i++) { const t = 0.16 + i * 0.115, p = trunk.on(Math.PI + (r() - 0.5) * 1.1, t, -0.04), k = 0.2 + r() * 0.1; W.blob(p, k * 1.05, k * 0.55, k * 1.05, (u, w, q, n) => mixC(C('#55741c'), mossL, 0.3 + n.y * 0.7), { seg: 7, rings: 4, seed: i, rough: 0.35 }); }
      // the shelves: up both flanks, level as any shop's, lit from under the lip, with a price strip and a little stock
      const cap = [C('#d98a3a'), C('#f0ac58'), C('#ffd08a')], n = 8;
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1, t = 0.17 + i * 0.088 + r() * 0.02, a = side * (1.32 + r() * 0.45), d = trunk.dir(a, t); d.y = 0; d.normalize();
        const R = lerp(0.52, 0.32, i / n) * (0.9 + r() * 0.2), th = 0.085, c = trunk.on(a, t, -0.1), q = Math.atan2(d.z, d.x), arc = 2.5, P = (u, rr, y) => { const g = q + (u - 0.5) * arc * (rr < 0.99 ? 1.12 : 1); return V(Math.cos(g) * R * rr * (1 + 0.05 * wob(g, i)), y, Math.sin(g) * R * rr).add(c); };
        const prof = [[0.05, 0.05], [0.5, 0.045], [0.86, 0.02], [1, -0.035], [0.97, -th], [0.55, -th - 0.05], [0.05, -th - 0.13]], shade = [0.1, 0.35, 0.75, 1, 1, 0.7, 0.4], gl = [0, 0, 0.06, 0.65, 1, 0.85, 0.5];
        X.surf(9, prof.length - 1, (u, w) => { const k = Math.round(w * (prof.length - 1)); return P(u, prof[k][0], prof[k][1]); }, (u, w) => { const k = Math.round(w * 6); return k < 3 ? mixC(cap[0], cap[1], shade[k]).multiplyScalar(k === 1 ? 0.86 : 1) : mixC(cap[1], cap[2], shade[k]); }, { wrap: false, glow: (u, w) => gl[Math.round(w * 6)] });
        if (i < 6) for (let k = 0; k < 3; k++) {      // stock: button mushrooms, faced up
          const p = P(0.25 + k * 0.25, 0.62, 0.05), z = 0.055 + r() * 0.03; const cc = [C('#d8402c'), C('#f6e6c8'), C('#7a4a9a')][(i + k * (i % 3 ? 1 : 0)) % 3];
          X.blob(p.add(V(0, z * 1.35, 0)), z * 1.25, z, z * 1.25, (u, w) => w > 0.6 ? C('#f6e6c8') : cc, { seg: 6, rings: 4, rough: 0 }); X.surf(5, 1, (u, w) => V(Math.cos(-u * TAU) * z * 0.5, (w - 1) * z * 1.5, Math.sin(-u * TAU) * z * 0.5).add(p), () => C('#f0e0c0'));
        }
      }
      // crown: heavy cushions over the lean, moss hanging from them
      const top = trunk.at(1).c, dark = C('#3a4c14'), light = C('#a9b83e');
      for (const [x, y, z, k] of [[0.15, 0.3, 0, 1.02], [-0.75, 0.12, 0.72, 0.72], [-0.55, 0.05, -0.8, 0.76], [0.98, 0.02, 0.42, 0.74], [0.75, -0.05, -0.62, 0.66]]) {
        const c = top.clone().add(V(x, y, z)); clump(L, c, k, r, { cards: 22, cell: CELL.round, dark, light, flat: 0.6, size: 1.15 });
        for (let i = 0; i < 4; i++) { const a = r() * TAU, d = V(Math.cos(a), 0, Math.sin(a)), h = 0.75 + r() * 0.75, p = c.clone().addScaledVector(d, k * 0.78).add(V(0, -k * 0.12, 0)); bough(L, [p, p.clone().add(V(d.x * 0.05, -h * 0.5, d.z * 0.05)), p.clone().add(V(0, -h, 0))], 0.27, V(-d.z, 0, d.x), CELL.willow, mixC(dark, light, 0.55), light, { top: true, normal: d.clone().add(UP).normalize() }); }
        const w = limb([trunk.at(0.8).c.clone(), top.clone().lerp(c, 0.5).add(V(0, -0.15, 0)), c.clone()], t => 0.14 * (1 - t * 0.6)); w.skin(W, 5, 3, col);
      }
      return { trunk, H, seg: 14, rows: 11, col, sup: 0.6, top: H + 1 };
    } },
  { name: 'boneash', shapes: 3, bark: 'srfw_bone', grows: null, rings: ['#efe6d2', '#c9bba2', '#6e5a5c'], chip: '#f2ead8', leaf: '#b9b2c6', bit: CELL.oak, gust: 0.7, hollow: true, motes: ['#e8e4f0', 16, -0.22, 0.05, false],
    make({ W, X, L, r, v }) {
      const H = [4.9, 5.5, 4.4][v], R0 = 0.27, s = r() * 9, vert = [15, 17, 14][v], bow = [0.55, -0.45, 0.7][v], ivory = C('#f1e8d2'), ash = C('#a99f98'), shade = C('#6f6370');
      const trunk = limb([V(0, 0, 0), V(-bow * 0.35, H * 0.3, 0), V(bow * 0.1, H * 0.62, 0), V(bow, H, 0.05)], (t, a) => { const k = (t * vert) % 1; return R0 * (1 - t * 0.6) * (0.74 + 0.38 * Math.pow(Math.sin(k * Math.PI), 0.7) ) * (1 + 0.12 * Math.cos(a * 2)) + flare(t * H, a, 0.3, 4, s); });
      const col = (a, t) => { const k = (t * vert) % 1, m = Math.sin(k * Math.PI); return mixC(mixC(shade, ash, 0.5), ivory, m * 0.95 + 0.12 - Math.max(0, 0.16 - t) * 2.4); };
      // ribs, in pairs, wide at the heart and closing at the crown; knuckles where they join, a row of spines down its back
      const pairs = [7, 8, 6][v], tips = [];
      for (let i = 0; i < pairs; i++) {
        const q = i / (pairs - 1), t = lerp(0.36, 0.93, q), w = (0.55 + 0.95 * Math.sin(Math.PI * Math.pow(q, 0.75) * 0.86 + 0.32)) * [1, 0.95, 1.1][v], up = lerp(0.62, 0.95, q);
        for (const sd of [-1, 1]) {
          const c = trunk.at(t).c, sw = 0.14 + r() * 0.12, rib = limb([c.clone(), c.clone().add(V(-0.12, 0.12, sd * w * 0.55)), c.clone().add(V(0.12 + sw, up * 0.52, sd * w)), c.clone().add(V(0.5 + sw, up * 1.0, sd * w * 0.82)), c.clone().add(V(0.78 + sw, up * 1.32, sd * w * 0.42))], (k) => 0.092 * (1 - q * 0.3) * (1.1 - k * 0.82) * (1 + 0.25 * Math.exp(-Math.pow((k - 0.02) * 12, 2))));
          rib.skin(W, 5, 8, (a, k, p, n) => mixC(ash, ivory, 0.35 + (n ? n.y * 0.5 : 0) + k * 0.35)); tips.push([rib.at(1).c.clone(), rib.at(0.72).c.clone(), q, sd]);
        }
      }
      for (let i = 1; i < vert - 1; i++) { const t = (i + 0.5) / vert, p = trunk.on(Math.PI, t, -0.03), l = 0.2 * (1 - t * 0.5); limb([p, p.clone().add(V(-l * 0.8, l * 0.1, 0)), p.clone().add(V(-l * 1.25, -l * 0.35, 0))], k => 0.05 * (1.05 - k)).skin(W, 4, 2, (a, k) => mixC(ash, ivory, 0.4 + k * 0.6)); }
      // what foliage it has is the colour of a cold grate
      const dark = C('#6c6480'), light = C('#e4deea');
      for (const [p, m, q] of tips) { clump(L, p, 0.2 + 0.16 * q, r, { cards: 8, cell: CELL.oak, dark, light, flat: 0.8, size: 1.75, core: 0, low: -0.7 }); }
      clump(L, trunk.at(1).c.clone().add(V(0.1, 0.2, 0)), 0.5, r, { cards: 15, cell: CELL.oak, dark, light, size: 1.3, core: 0.5 });
      // a tag on its toe, two more where somebody lost count
      for (const [p, m, q, sd] of [tips[0], tips[5], tips[8]]) { const z = 0.13, c = m.clone().add(V(0, -0.36, 0)); X.box(c.clone().add(V(0, 0.24, 0)), 0.007, 0.12, 0.007, yaw(0), C('#7a3a30')); X.box(c, z * 0.72, z, 0.008, yaw(r() * 0.8 + 0.3), C('#e6c98c'), { dark: 0.9 }); X.box(c.clone().add(V(0, 0.02, 0)), z * 0.5, 0.018, 0.014, yaw(0.4), C('#a8362a')); }
      return { trunk, H, seg: 12, rows: vert * 2, col, sup: 1.05, top: H + 0.8 };
    } },
  { name: 'ember_oak', shapes: 3, bark: 'srfw_bark', grows: null, rings: ['#5a3a2a', '#2a1a18', '#ff7a1c'], chip: '#ff9a3c', leaf: '#5c2c24', bit: CELL.oak, gust: 0.8, glow: 1.5, hot: true, motes: ['#ff9a3a', 20, 0.42, 0.055, true],
    make({ W, X, L, r, v }) {
      const H = [2.7, 3.1, 2.4][v], R0 = [0.5, 0.46, 0.55][v], s = r() * 9, tw = [0.3, -0.35, 0.15][v];
      const trunk = limb([V(0, 0, 0), V(tw * 0.5, H * 0.35, 0.1), V(-tw * 0.3, H * 0.7, -0.08), V(tw * 0.3, H, 0)], (t, a) => R0 * (1 - 0.34 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)) * (1 + 0.13 * wob(a + t, s)) + flare(t * H, a, 0.42, 5, s));
      const coal = C('#1d1717'), soot = C('#4a3f3e'), grey = C('#8d8482'), col = (a, t, p, n) => mixC(mixC(coal, soot, 0.45 + 0.7 * wob(a * 1.7, s + t * 6)), grey, n ? sstep(0.35, 0.95, n.y) * 0.55 : 0);
      const hot = C('#ff5a10'), core = C('#ffc24a');
      // a crack: a jagged seam of light with a brighter vein in it, thick in the middle
      const crack = (lm, a0, t0, t1, w, n = 7) => { const pts = []; let a = a0; for (let i = 0; i <= n; i++) { pts.push([a, lerp(t0, t1, i / n)]); a += (r() - 0.5) * 0.55; } for (const [k, out, c, g] of [[1, 0.012, hot, 0.62], [0.42, 0.02, core, 1]]) { let last = null; pts.forEach(([q, t], i) => { const wd = w * k * Math.sin(Math.PI * (i + 0.35) / (n + 0.7)) / lm.radius(t, q), d = lm.dir(q, t), e = [X.vert(lm.on(q - wd, t, out), d, c, 0, 0, g), X.vert(lm.on(q + wd, t, out), d, c, 0, 0, g)]; if (last) X.i.push(last[0], e[1], last[1], last[0], e[0], e[1]); last = e; }); } };
      for (let i = 0; i < 11; i++) crack(trunk, i * 2.39996 + s, 0.04 + r() * 0.28, 0.55 + r() * 0.42, 0.055 + r() * 0.03);
      // limbs, and at the end of each a heap of coals: lit hearts showing between leaves burnt nearly black
      const dark = C('#2a1512'), light = C('#7c3722'), top = trunk.at(0.96).c, heads = [[0, 1.5, 0, 0.98], [1.35, 0.85, 0.35, 0.86], [-1.2, 0.95, 0.65, 0.84], [0.35, 0.8, -1.25, 0.82], [-0.75, 0.75, -1.0, 0.7], [0.45, 0.65, 1.3, 0.76]];
      heads.forEach(([x, y, z, k], i) => {
        const c = top.clone().add(V(x + (r() - 0.5) * 0.25, y * [1, 1.1, 0.85][v], z + (r() - 0.5) * 0.25)), l = limb([top.clone().add(V(0, -0.35, 0)), top.clone().lerp(c, 0.45).add(V(0, -0.12, 0)), c], t => 0.2 * (1 - t * 0.55) * (1 + 0.1 * Math.sin(t * 14)));
        l.skin(W, 6, 4, col); crack(l, r() * TAU, 0.2, 0.85, 0.035, 4); crack(l, 1.6 + r(), 0.15, 0.7, 0.035, 4);
        X.blob(c, k * 0.8, k * 0.62, k * 0.8, (u, w) => mixC(hot, core, 0.25 + 0.4 * wob(u * TAU * 2, i + w * 5)), { seg: 9, rings: 6, seed: i, rough: 0.32, glow: (u, w) => (0.34 + 0.3 * Math.max(0, wob(u * TAU * 1.5, i * 3 + w * 7))) * (w < 0.12 ? 0.6 : 1) });
        clump(L, c, k, r, { cards: 27, cell: CELL.oak, dark, light, flat: 0.74, size: 0.98, core: 0, low: -0.6 });
      });
      return { trunk, H: H * 1.02, seg: 16, rows: 10, col, sup: 0.85, top: H + 2.4 };
    } },
  { name: 'lanternwood', shapes: 3, bark: 'srfw_bark_birch', grows: 'srfw_paper', rings: ['#dcecf2', '#8fb4c8', '#ffb050'], chip: '#d6ecf4', leaf: '#cfeaf0', bit: CELL.round, gust: 0.9, glow: 0.95, motes: ['#dff6ff', 14, -0.12, 0.045, true],
    make({ W, X, L, r, v }) {
      const H = [4.7, 5.2, 4.2][v], R0 = [0.25, 0.23, 0.28][v], s = r() * 9, b = [0.35, -0.4, 0.2][v], ice = C('#e6f3f8'), blue = C('#6f93b4'), deep = C('#4a6488');
      const trunk = limb([V(0, 0, 0), V(b * 0.8, H * 0.26, 0.1), V(-b * 0.4, H * 0.6, -0.1), V(b * 0.3, H, 0.05)], (t, a) => R0 * (1 - t * 0.68) * (1 + 0.16 * Math.sin(a * 3 + t * 9)) + flare(t * H, a, 0.24, 5, s));
      const col = (a, t, p, n) => mixC(mixC(deep, blue, 0.5 + 0.5 * Math.sin(a * 3 + t * 9) + t * 0.3), ice, sstep(-0.1, 0.75, (n ? n.y : 0) + 0.35 * wob(a, s + t * 6) + t * 0.45));
      const dark = C('#5f93ac'), light = C('#f4fcff'), nB = [7, 7, 6][v];
      const paper = [C('#ff7a3c'), C('#ffb44a'), C('#ff5a4a')];
      for (let i = 0; i < nB; i++) {
        const q = i / nB, a = i * 2.39996 + s, t0 = 0.5 + 0.42 * q, d = V(Math.cos(a), 0, Math.sin(a)), l = lerp(1.95, 1.1, q) * (0.9 + r() * 0.2), c = trunk.at(t0).c, rise = 0.5 + r() * 0.25;
        const br = limb([c.clone(), c.clone().addScaledVector(d, l * 0.42).add(V(0, rise, 0)), c.clone().addScaledVector(d, l * 0.85).add(V(0, rise * 0.75, 0)), c.clone().addScaledVector(d, l * 1.12).add(V(0, rise * 0.05, 0))], t => 0.085 * (1 - t * 0.75)); br.skin(W, 5, 6, col);
        clump(L, br.at(0.52).c.clone().add(V(0, 0.06, 0)), 0.52 + r() * 0.12, r, { cards: 13, cell: CELL.round, dark, light, flat: 0.5, size: 1.2, core: 0.6 });
        for (let k = 0; k < 5; k++) { const p = br.at(0.35 + k * 0.14).c.clone(), h = 0.4 + r() * 0.35, e = V(-d.z, 0, d.x); bough(L, [p, p.clone().add(V(0, -h, 0))], 0.2, k % 2 ? e : d, CELL.willow, mixC(dark, light, 0.5), light, { top: true, normal: d.clone().add(UP).normalize() }); }
        lantern(X, br.at(1).c.clone(), 0.235 + r() * 0.06, paper[(i * 2 + v) % 3], 0.16 + r() * 0.18);
        if (i % 3 === 0) lantern(X, br.at(0.66).c.clone(), 0.17, paper[(i + 1) % 3], 0.5);
      }
      clump(L, trunk.at(1).c.clone().add(V(0, 0.12, 0)), 0.62, r, { cards: 20, cell: CELL.round, dark, light, flat: 0.66, size: 1.1 });
      return { trunk, H, seg: 12, rows: 13, col, sup: 0.7, top: H + 0.6 };
    } },
];

// a crate the size of a cone: slatted sides, a frame of pale battens
function crate(X, at, z, q, col) {
  const pale = mixC(col, C('#fff0cc'), 0.35), k = z * 0.17, p = (x, y, w) => V(x, y, w).applyQuaternion(q).add(at);
  X.box(at, z * 0.88, z * 0.88, z * 0.88, q, col.clone().multiplyScalar(0.52), { dark: 0.7 });
  for (const y of [-1, 1]) { for (const w of [-1, 1]) X.box(p(0, y * z * 0.86, w * z * 0.86), z, k, k, q, pale); for (const x of [-1, 1]) X.box(p(x * z * 0.86, y * z * 0.86, 0), k, k, z * 0.7, q, pale); }
  X.box(p(0, z * 0.9, 0), z * 0.72, k * 0.5, z * 0.24, q, col); 
  for (const [x, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) X.box(p(x * z * 0.86, 0, w * z * 0.86), k, z * 0.7, k, q, col);
}
// a paper lantern on its string: pleats, dark hoops top and bottom, a tassel
function lantern(X, at, R, col, drop) {
  const c = at.clone().add(V(0, -drop - R, 0)), hoop = C('#3a2a34'), pale = mixC(col, C('#ffd890'), 0.4), n = 6;
  X.box(at.clone().add(V(0, -drop / 2, 0)), 0.009, drop / 2 + 0.03, 0.009, yaw(0.4), hoop);
  X.surf(7, n, (u, w) => { const t = lerp(0.42, Math.PI - 0.42, w), k = 1 + (Math.round(w * n) % 2 ? 0.045 : -0.045); return V(Math.cos(u * TAU) * Math.sin(t) * R * k, Math.cos(t) * R * 0.98, Math.sin(u * TAU) * Math.sin(t) * R * k).add(c); },
    (u, w) => mixC(col, pale, 0.75 * Math.sin(w * Math.PI) * (Math.round(w * n) % 2 ? 1 : 0.55)), { glow: (u, w) => 0.35 + 0.65 * Math.sin(w * Math.PI) });
  for (const y of [-1, 1]) X.surf(6, 2, (u, w) => { const k = Math.round(w * 2), rr = y > 0 ? [0.46, 0.46, 0][k] : [0, 0.46, 0.46][k]; return V(Math.cos(-u * TAU) * R * rr, y * R * 0.9 + (y > 0 ? [-0.03, 0.05, 0.05] : [-0.05, -0.05, 0.03])[k], Math.sin(-u * TAU) * R * rr).add(c); }, () => hoop);
  X.box(c.clone().add(V(0, -R - 0.09, 0)), 0.022, 0.1, 0.022, yaw(0.6), C('#ffd27a'), { glow: 0.25 });
}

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
// paint that lights up where aGlow says so, in its own colour
function lit(mat, pulse) {
  return chain(mat, 'chopglow' + (pulse || ''), s => {
    s.uniforms.uTime = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying vec3 vGp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow; vGp = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGlow; varying vec3 vGp; ${s.fragmentShader.includes('uniform float uTime') ? '' : 'uniform float uTime;'}`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance *= vColor.rgb * vGlow${pulse ? ' * (0.78 + 0.3 * sin(uTime * 1.3 + vGp.x * 2.3 + vGp.y * 1.7) * sin(uTime * 0.7 + vGp.z * 2.9))' : ''};`);
  });
}
const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...o });
const UNDER = [0.3, 1.2], mats = [], PAGE = typeof document !== 'undefined';      // (no pictures in a test)
function materials(tier) {
  if (mats[tier]) return mats[tier];
  const S = SPECIES[tier], m = {};
  const bark = std(); bark.name = S.bark; m.bark = seeThrough(dress(sway(bark, 0, S.gust), { projected: true }), UNDER);
  const grow = std({ emissive: S.glow ? '#ffffff' : '#000000', emissiveIntensity: S.glow || 0, roughness: S.grows ? 0.7 : 0.85, side: tier === 2 || tier === 4 ? THREE.DoubleSide : THREE.FrontSide }); sway(grow, 0, S.gust); if (S.glow) lit(grow, S.hot);
  if (S.grows) { grow.name = S.grows; dress(grow, { projected: true }); }
  m.grow = seeThrough(grow, UNDER);
  if (S.glow) { grow.userData.base = S.glow; glowMats.set('glow_chop_' + S.name, grow); }                // scenery.js turns it up at night with the lamps
  m.leaf = leafy({}); m.leaf.map = PAGE ? leafSheet() : null; sway(m.leaf, 0.05, S.gust); seeThrough(m.leaf, UNDER);
  const ring = PAGE ? rings(S) : {}; m.ring = std({ vertexColors: false, roughness: 0.8, bumpScale: 1.2, ...(PAGE ? { map: ring.map, bumpMap: ring.bump } : {}) }); if (S.hot || S.hollow === undefined && tier === 5) { m.ring.emissive.set('#ffffff'); m.ring.emissiveMap = ring.glow; m.ring.emissiveIntensity = 1.6; } seeThrough(m.ring);
  m.chip = std({ color: S.chip, vertexColors: false, emissive: S.hot ? '#c03a08' : '#000000' });
  if (S.motes) m.motes = motes(S.motes);
  return mats[tier] = m;
}
// the cut face: rings, rays, a check or two; bone has marrow, the oak is still alight in there
function rings(S) {
  const N = 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }, c = mk(), b = mk(), e = mk(), g = c.getContext('2d'), gb = b.getContext('2d'), ge = e.getContext('2d'), r = rng(77), h = N / 2, [lt, md, dk] = S.rings;
  g.fillStyle = md; g.fillRect(0, 0, N, N); gb.fillStyle = '#808080'; gb.fillRect(0, 0, N, N); ge.fillStyle = '#000'; ge.fillRect(0, 0, N, N);
  const loop = (q, R, k) => { q.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, rr = R * (1 + 0.035 * wob(a, 2 + R * 0.01)); q.lineTo(h + 4 + Math.cos(a) * rr, h - 3 + Math.sin(a) * rr); } q.closePath(); };
  loop(g, h * 0.9); g.fillStyle = lt; g.fill();
  for (let i = 9; i > 0; i--) { const R = h * 0.88 * Math.pow(i / 9, 0.85); loop(g, R); g.strokeStyle = md; g.lineWidth = 3 + r() * 3.5; g.stroke(); loop(gb, R); gb.strokeStyle = '#404040'; gb.lineWidth = 4; gb.stroke(); if (S.hot && i % 2) { loop(ge, R); ge.strokeStyle = i > 5 ? '#a02c06' : '#ff7a1c'; ge.lineWidth = 5; ge.stroke(); } }
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(), l = h * (0.4 + r() * 0.45); for (const [q, s] of [[g, S.hot ? '#120a08' : dk], [gb, '#101010'], ...(S.hot ? [[ge, '#ffb040']] : [])]) { q.strokeStyle = s; q.lineWidth = 3.5; q.beginPath(); q.moveTo(h, h); q.lineTo(h + Math.cos(a) * l, h + Math.sin(a) * l); q.stroke(); } }
  g.fillStyle = dk; g.beginPath(); g.arc(h + 4, h - 3, S.hollow ? 34 : 9, 0, TAU); g.fill();
  if (S.name === 'lanternwood') { const q = ge.createRadialGradient(h, h, 0, h, h, 60); q.addColorStop(0, '#ffb050'); q.addColorStop(1, '#000'); ge.fillStyle = q; ge.fillRect(0, 0, N, N); }
  const t = (k, s) => { const x = new THREE.CanvasTexture(k); if (s) x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  return { map: t(c, true), bump: t(b), glow: t(e, true) };
}
// ash, embers, frost: a few specks drifting through the crown, moved by the shader
const moteH = { value: 1080 }, size2 = new THREE.Vector2();
function motes([color, , rise, size, add]) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTime, uH: moteH, uCol: { value: C(color) }, uSize: { value: size }, uRise: { value: rise } },
    vertexShader: `uniform float uTime, uH, uSize, uRise; attribute float aSeed; varying float vA; void main(){ float k = fract(aSeed * 7.31 + uTime * abs(uRise) * (0.35 + 0.3 * aSeed)); vec3 p = position; p.y += (uRise > 0.0 ? k : 1.0 - k) * 2.6; p.x += sin(uTime * 0.9 + aSeed * 40.0) * 0.3; p.z += cos(uTime * 0.7 + aSeed * 60.0) * 0.3;
      vA = sin(k * 3.1416) * (0.55 + 0.45 * sin(uTime * 3.0 + aSeed * 90.0)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, uSize * (0.7 + aSeed) * projectionMatrix[1][1] * uH / gl_Position.w); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uCol * 1.4, vA * smoothstep(1.0, 0.25, d)); }' });
}

// ------------------------------------------------------------------ shapes, once a species and variant
const shapes = new Map();
export const variants = tier => SPECIES[tier].shapes;
const pick = seed => (Math.abs(Math.floor(seed)) >>> 0);
function shape(tier, v) {
  const key = tier * 10 + v; if (shapes.has(key)) return shapes.get(key);
  const S = SPECIES[tier], r = rng(9100 + tier * 131 + v * 17), W = new Build(), X = new Build(), L = new Build(), F = new Build();
  const T = S.make({ W, X, L, r, v }), t1 = CUT / T.H, i0 = W.i.length;
  T.trunk.skin(W, T.seg, T.rows, T.col, { from: t1 }); const i1 = W.i.length;
  T.trunk.skin(W, T.seg + 6, 5, (a, t, p, n) => T.col(a, t, p, n).multiplyScalar(0.62 + 0.38 * sstep(0, 0.3, p.y)), { to: t1 });
  // the two cut faces
  const face = (dir) => { const f = T.trunk.at(t1), c = f.c.clone().addScaledVector(f.d, 0.004 * dir), n = f.d.clone().multiplyScalar(dir), k = F.i.length, o = F.vert(c, n, C('#fff'), 0.5, 0.5); for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; F.vert(T.trunk.on(a, t1, 0).addScaledVector(f.d, 0.004 * dir), n, C('#fff'), 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49); } for (let i = 0; i < 24; i++) dir > 0 ? F.i.push(o, o + 1 + i, o + 2 + i) : F.i.push(o, o + 2 + i, o + 1 + i); return [k, F.i.length]; };
  const up = face(1), dn = face(-1), all = W.geo(), fg = F.geo(), f = T.trunk.at(t1);
  const q = { tier, whole: all, log: W.geo(0, i1, all), foot: W.geo(i1, W.i.length, all), grow: X.i.length ? X.geo() : null, leaf: L.geo(), up: F.geo(...up, fg), dn: F.geo(...dn, fg),
    cut: f.c.clone(), rc: T.trunk.radius(t1, 0), len: T.top - CUT, sup: T.sup, top: T.top, tris: W.tris + X.tris + L.tris };
  if (S.motes) { const n = S.motes[1], P = [], A = []; for (let i = 0; i < n; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 1.7; P.push(Math.cos(a) * d + T.trunk.at(1).c.x * 0.6, T.top * 0.4 + r() * T.top * 0.3, Math.sin(a) * d); A.push(r()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(A, 1)); g.boundingSphere = new THREE.Sphere(V(0, T.top * 0.7, 0), 3.5); g.userData.shared = true; q.motes = g; }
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
  if (q.grow) add(pivot, q.grow, m.grow); add(pivot, q.leaf, m.leaf); foot.visible = face.visible = butt.visible = false;
  let specks = null;
  if (q.motes) { specks = new THREE.Points(q.motes, m.motes); specks.renderOrder = 6; specks.onBeforeRender = rd => { moteH.value = rd.getDrawingBufferSize(size2).y * 0.5; }; g.add(specks); }
  const bits = new THREE.InstancedMesh(chipG(), m.chip, BITS); bits.visible = false; bits.castShadow = false; bits.frustumCulled = false; g.add(bits);
  for (let i = 0; i < BITS; i++) { bits.setMatrixAt(i, M4.makeScale(0, 0, 0)); bits.setColorAt(i, i < CHIPS ? COL.set('#ffffff').multiplyScalar(0.8 + rnd(i, 1) * 0.35) : COL.set(S.leaf).multiplyScalar(S.hot ? 0.5 + rnd(i, 2) : 0.8 + rnd(i, 2) * 0.7)); }
  let ang = rnd(pick(seed) % 997, 3) * TAU, state = 0;                         // the way it falls, in the tree's own frame
  const lay = (angle, x, y) => {                                   // tip the tree over the far edge of its cut
    AX.set(Math.sin(ang), 0, -Math.cos(ang)); Q.setFromAxisAngle(AX, angle); H3.set(q.cut.x + Math.cos(ang) * q.rc * 0.9, q.cut.y, q.cut.z + Math.sin(ang) * q.rc * 0.9);
    pivot.quaternion.copy(Q); pivot.position.copy(H3).sub(P3.copy(H3).applyQuaternion(Q)); pivot.position.x += Math.cos(ang) * x; pivot.position.z += Math.sin(ang) * x; pivot.position.y += y;
  };
  // a bit in flight: from a point, thrown, falling, lying where it lands (i picks everything about it)
  const fly = (i, t, x, y, z, dx, dz, sp, up, G, s) => { const a = rnd(i, 5) * 6 - 3, ty = up + G * -0.5 * t, py = Math.max(0.03, y + ty * t), land = py <= 0.031 ? Math.max(0, (up + Math.sqrt(up * up + 2 * G * Math.max(0, y))) / G) : t, k = Math.min(t, land); E3.set(rnd(i, 6) * 6 + k * 9 * (rnd(i, 7) - 0.4), a + k * 5, py <= 0.031 ? 0 : k * 8 * (rnd(i, 8) - 0.5)); if (py <= 0.031) E3.x = 0; P3.set(x + dx * sp * k, py, z + dz * sp * k); M4.compose(P3, Q.setFromEuler(E3), S3.setScalar(s)); bits.setMatrixAt(i, M4); };
  const none = i => bits.setMatrixAt(i, M4.makeScale(0, 0, 0));
  g.userData.tier = tier; g.userData.top = q.top; g.userData.tris = q.tris;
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
    if (foot.visible !== on) { foot.visible = face.visible = butt.visible = on; bark.geometry = on ? q.log : q.whole; }
    if (!on) { bits.visible = false; pivot.visible = true; if (specks) specks.visible = true; lay(0, 0, 0); return; }
    const hit = FELL.hit, a1 = Math.PI / 2 + Math.atan((q.cut.y - q.sup) / q.len), a2 = Math.PI / 2 - Math.atan((q.sup - q.rc) / q.len);
    if (t < hit) { const u = t / hit; lay(a1 * (0.045 * sstep(0, 0.2, u) + 0.955 * Math.pow(u, 3.3)), 0, 0); }      // it leans, thinks about it, and goes
    else {
      const b = clamp((t - hit) / (1 - hit), 0, 1), k = sstep(0.04, 0.42, b), hop = Math.abs(Math.sin(b * Math.PI * 2.4)) * Math.exp(-b * 4.2) * (1 - b);
      lay(lerp(a1, a2, k) - hop * 0.11, 0.42 * k, -(q.cut.y - 0.02) * k + hop * 0.16 * k - Math.max(0, t - 1) * 1.6);
    }
    if (specks) specks.visible = t < hit; pivot.visible = t < 1.98;
    const f = (t - hit) * FELL.secs; bits.visible = f > 0 && t < 1.9; if (!bits.visible) return;
    const cx = Math.cos(ang), cz = Math.sin(ang), fade = 1 - sstep(1.3, 1.9, t);
    for (let i = 0; i < BITS; i++) { const a = rnd(i, 21) * TAU, along = q.len * (i < CHIPS ? 0.1 + rnd(i, 22) * 0.5 : 0.55 + rnd(i, 22) * 0.45) + q.cut.x * cx, off = (rnd(i, 23) - 0.5) * 1.4; fly(i, f, cx * along - cz * off, 0.35, cz * along + cx * off, Math.cos(a), Math.sin(a), 0.8 + rnd(i, 24) * 1.7, 1.4 + rnd(i, 25) * 2.2, i < CHIPS ? 9 : 4.5, (0.9 + rnd(i, 26) * 0.8) * fade); }
    bits.instanceMatrix.needsUpdate = true;
  };
  return g;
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

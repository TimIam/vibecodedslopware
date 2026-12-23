// Plant geometry: a small mesh writer, tubes along curves, leaf cards, and a branching skeleton grown by space
// colonisation (branches reach for free points inside the crown, as real trees reach for light). Owner: flora.
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, TAU } from '../core/util.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0), tmp = new THREE.Color();
export const C = hex => { tmp.set(hex); return [tmp.r, tmp.g, tmp.b]; }; // linear
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.w = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(p, n, u, v, c, w) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c[0], c[1], c[2]); this.w.push(w[0], w[1], w[2], w[3] || 0); return this.count - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const g = new THREE.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('color', this.c, 3); f('aWind', this.w, 4);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    g.userData.shared = true; return g;
  }
}

// pts: [{p, r}]. col(t, a, p) and win(t, p) per vertex; bump(t, a, p) scales the radius.
export function tube(G, pts, { sides = 7, uMul = 2, vMul = 1, col, win, bump, cap = false, v0 = 0 }) {
  const n = pts.length, tan = V(), side = V(), up = V(), q = V(), nn = V(); let prev = null, len = v0, first = G.count;
  const uk = Math.max(1, Math.round(pts[0].r * TAU * uMul));
  for (let i = 0; i < n; i++) {
    tan.subVectors(pts[Math.min(n - 1, i + 1)].p, pts[Math.max(0, i - 1)].p).normalize();
    if (!prev) { side.crossVectors(tan, Math.abs(tan.y) > 0.9 ? V(1, 0, 0) : UP).normalize(); } else side.copy(prev).addScaledVector(tan, -prev.dot(tan)).normalize();
    prev = side.clone(); up.crossVectors(tan, side);
    if (i) len += pts[i].p.distanceTo(pts[i - 1].p);
    const t = i / (n - 1), w = win(t, pts[i].p), slope = i < n - 1 ? (pts[i].r - pts[i + 1].r) / Math.max(1e-4, pts[i].p.distanceTo(pts[i + 1].p)) : 0;
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU, ca = Math.cos(a), sa = Math.sin(a), r = pts[i].r * (bump ? bump(t, a, pts[i].p) : 1);
      nn.set(0, 0, 0).addScaledVector(side, ca).addScaledVector(up, sa); q.copy(pts[i].p).addScaledVector(nn, r);
      nn.addScaledVector(tan, clamp(slope, -0.6, 0.6)).normalize();
      G.v(q, nn, k / sides * uk, len * vMul, col(t, a, q), w);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) { const a = first + i * (sides + 1) + k, b = a + sides + 1; G.quad(a, a + 1, b + 1, b); }
  if (cap) { const c = G.v(pts[n - 1].p, tan, 0.5, len * vMul, shade(col(1, 0, pts[n - 1].p), 0.7), win(1, pts[n - 1].p)), b = first + (n - 1) * (sides + 1); for (let k = 0; k < sides; k++) G.tri(b + k, b + k + 1, c); }
}

// A leaf card bent once along its length. dir: stem to tip. cell: [u0, v0, u1, v1]. sn: soft canopy normal.
const A = V(), B = V(), Q = V(), M = V();
export function card(G, p, dir, face, w, l, cell, sn, soft, col, win, bend = 0.18) {
  A.crossVectors(dir, face); if (A.lengthSq() < 1e-6) A.set(1, 0, 0); A.normalize(); B.crossVectors(A, dir).normalize();
  if (B.dot(sn) < 0) { B.negate(); A.negate(); }
  const s = G.count;
  for (let i = 0; i < 3; i++) for (let k = -1; k < 2; k += 2) {
    const t = i / 2;
    Q.copy(p).addScaledVector(dir, l * t).addScaledVector(A, k * w / 2).addScaledVector(B, -bend * l * t * t);
    M.copy(B).addScaledVector(dir, bend * 2 * t).multiplyScalar(1 - soft).addScaledVector(sn, soft).normalize();
    G.v(Q, M, k < 0 ? cell[0] : cell[2], lerp(cell[1], cell[3], t), shade(col, 0.86 + 0.18 * t), [win[0], win[1] * (0.35 + t), win[2] + t, 0]);
  }
  G.quad(s, s + 1, s + 3, s + 2); G.quad(s + 2, s + 3, s + 5, s + 4);
}
export const cell4 = k => { const x = (k & 1) * 0.5, y = (k >> 1) * 0.5, e = 0.004; return [x + e, y + e, x + 0.5 - e, y + 0.5 - e]; };

/* ---------- skeleton ---------- */
export function lobePoints(lobes, count, r, shell = 0.45) {
  const out = [], vol = lobes.map(l => l.r * l.r * l.r), sum = vol.reduce((a, b) => a + b, 0);
  lobes.forEach((l, i) => { for (let k = 0, m = Math.ceil(count * vol[i] / sum); k < m; k++) { const y = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - y * y), d = Math.pow(lerp(shell, 1, r()), 0.7) * l.r; out.push(V(l.x + Math.cos(a) * s * d, l.y + y * d * (l.sy ?? 0.75), l.z + Math.sin(a) * s * d)); } });
  return out;
}
export function grow({ trunks, points, step = 0.16, reach = 1.6, kill = 0.3, up = 0.12, jitter = 0.25, max = 1400, seed = 1, tip = 0.006, base = 0.12, e = 2.4 }) {
  const r = rng(seed), nodes = [];
  const add = (p, parent) => { const n = { p, parent, kids: [], id: nodes.length }; nodes.push(n); if (parent) parent.kids.push(n); return n; };
  const roots = trunks.map(tr => { let prev = null, first; for (const p of tr) { prev = add(p, prev); first ||= prev; } return first; });
  const pts = points.map(p => ({ p, near: null, d: 1e9 }));
  let from = 0, alive = pts;
  for (let it = 0; it < 90 && nodes.length < max && alive.length; it++) {
    for (const a of alive) for (let i = from; i < nodes.length; i++) { const d = a.p.distanceToSquared(nodes[i].p); if (d < a.d) { a.d = d; a.near = nodes[i]; } }
    from = nodes.length; alive = alive.filter(a => a.d > kill * kill);
    const pull = new Map();
    for (const a of alive) if (a.d < reach * reach || it < 6) { const q = pull.get(a.near) || V(); q.add(V().subVectors(a.p, a.near.p).normalize()); pull.set(a.near, q); }
    if (!pull.size) { reach *= 1.5; if (reach > 12) break; continue; }
    for (const [n, q] of pull) {
      if (n.kids.length > 3) continue;
      q.normalize(); if (n.parent) q.addScaledVector(V().subVectors(n.p, n.parent.p).normalize(), 0.55);
      q.y += up; q.x += (r() - 0.5) * jitter * 2; q.y += (r() - 0.5) * jitter * 2; q.z += (r() - 0.5) * jitter * 2;
      add(n.p.clone().addScaledVector(q.normalize(), step * (0.8 + r() * 0.4)), n);
    }
  }
  for (let k = 0; k < 2; k++) for (const n of nodes) if (n.parent && n.kids.length) { const c = V(); n.kids.forEach(q => c.add(q.p)); c.multiplyScalar(1 / n.kids.length); n.p.lerp(c.add(n.parent.p).multiplyScalar(0.5), 0.35); }
  for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; n.s = n.kids.length ? n.kids.reduce((s, q) => s + q.s, 0) : 1; }
  const S = Math.max(...roots.map(n => n.s)), pw = Math.log(base / tip) / Math.log(Math.max(2, S));
  for (const n of nodes) n.r = tip * Math.pow(n.s, Math.max(pw, 1 / e));
  nodes.forEach(n => { n.r *= n.s >= S * 0.98 ? lerp(1.12, 0.86, clamp(n.p.y / Math.max(0.1, trunks[0][trunks[0].length - 1].y))) : 1; });
  for (let k = 0; k < 5; k++) for (const n of nodes) if (n.parent && n.kids.length) { const m = Math.max(...n.kids.map(q => q.r)); n.r = n.r * 0.4 + (n.parent.r + m) * 0.3; }
  let far = 0; for (const n of nodes) { n.l = n.parent ? n.parent.l + n.p.distanceTo(n.parent.p) : 0; far = Math.max(far, n.l); }
  return { nodes, roots, far };
}
// chains of nodes, each following its thickest child
export function chains(sk) {
  const out = [], walk = (start, from) => { const c = from ? [{ p: from.p, r: Math.min(from.r, start.r * 1.25) }] : []; let n = start; for (;;) { c.push(n); if (!n.kids.length) break; const k = [...n.kids].sort((a, b) => b.r - a.r); for (const q of k.slice(1)) walk(q, n); n = k[0]; } if (c.length > 1) out.push(c); };
  sk.roots.forEach(r => walk(r, null)); return out;
}
export { rng, clamp, lerp, smooth, TAU, UP };

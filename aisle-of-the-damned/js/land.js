// The lie of the land: hills, raised ground and cliffs of a field zone (docs/TERRAIN.md). Pure: no DOM, no three.
//
// The game is still played on a flat map (x, z), here and on the server. Height is only drawn: whoever and whatever stands
// at (x, z) is lifted by landOf(zone).at(x, z) when the picture is made (js/land-view.js). What the rules do know is where a
// cliff is: walls() are boxes nobody walks, looks or shoots through, the same ones the server has (aotd.terrain_box,
// tools/gen-field-terrain.mjs generateLand()).
//
//   landOf(id) -> null (flat) or {
//     at(x, z, lip = 0)   metres above the plain. lip: how far inside its edge a cliff's step is taken (the ground mesh steps
//                         behind the rock face that hides it)
//     tilt(x, z)          [dh/dx, dh/dz], for things that lie flat on a slope
//     walls               [{ x, z, hw, hd, rot, cliff: true }]
//     lows                [{ x, z, hw, rot }]  the stretches of cliff a jump clears (js/leap.js), as lines along the walls' middle
//     edgeNear(x, z, r)   is a cliff that near
//     edges               the cliffs as they are drawn: [{ ax, az, bx, bz, ha, hb, nx, nz, mesa }]  (n points out, h: height of the step)
//   }
//
// The numbers are in js/land-data.js, made by tools/gen-land.mjs, which fits every cliff between what already stands in the
// zone. Nothing in a zone moves for its land. A zone is made of
//   grid    slow rolling ground: heights on a CELL lattice, smoothed (cubic B-spline). 0 at water, a city, exits, the border
//   mesas   raised ground: an outline round (x, z), radius r[i] every 5 degrees (written as the first, then the steps); h high. c[i] says how much of the edge is
//           cliff there: 9 all of it, 0 a slope w metres long that anybody walks up
//   pads    [x, z, r, y]: level ground under a building
//   roads   [half as wide as the road, x, z, y, x, z, y, ...]: where a road runs along a hillside it is cut level into it
import { LAND } from './land-data.js';
import { SIEGE_LAND } from './siege/land-data.js';      // the four siege zones, twice as wide (docs/SIEGE.md)
import { CLIMB } from './leap.js';

export const RAYS = 72, CELL = 24, WALL = 1.1;            // WALL: half as thick as a cliff's wall, metres
export const STEP = 0.25;                                 // a step lower than this stops nobody
const SIDE = 5.5;                                           // metres a road's cutting takes to run out into the hillside
const TAU = Math.PI * 2, DA = TAU / RAYS, B = 32;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const cm = v => Math.round(v * 100) / 100;

const made = new Map();
export function landOf(id) {
  if (!made.has(id)) { const D = LAND[id] || SIEGE_LAND[id]; made.set(id, D ? build(D) : null); }
  return made.get(id);
}

const radii = r => { if (typeof r !== 'string') return r; const [a, l] = r.split(' '), out = [+a]; for (const ch of l) out.push(out[out.length - 1] + parseInt(ch, 36) - 18); return out; };
export function build(D) {
  const G = D.grid ? { n: D.grid.n, o: -(D.grid.n - 1) / 2 * CELL, v: Float32Array.from(D.grid.v, ch => parseInt(ch, 36) * D.grid.top / 35) } : null;
  const mesas = D.mesas.map((m, id) => {
    const r = radii(m.r), c = Float32Array.from(m.c, ch => +ch / 9), P = [], S = [], K = new Float32Array(RAYS + 1);
    for (let i = 0; i < RAYS; i++) P.push([cm(m.x + Math.cos(i * DA) * r[i]), cm(m.z + Math.sin(i * DA) * r[i])]);
    for (let i = 0; i < RAYS; i++) {      // the straight edge from ray i to the next, as nx*dx + nz*dz = d
      const a = P[i], b = P[(i + 1) % RAYS], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
      S.push({ nx, nz, d: nx * (a[0] - m.x) + nz * (a[1] - m.z) });
    }
    for (let i = 0; i <= RAYS; i++) { const k = i % RAYS, p = S[(k + RAYS - 1) % RAYS], q = S[k], ux = Math.cos(k * DA), uz = Math.sin(k * DA); K[i] = (p.nx * ux + p.nz * uz + q.nx * ux + q.nz * uz) / 2; }
    return { id, x: m.x, z: m.z, h: m.h, w: m.w, r, c, P, S, K, R: Math.max(...r) + 4 };
  });
  const pads = (D.pads || []).map(([x, z, r, y]) => ({ x, z, r, y, R: r + 7 }));
  const index = list => { const g = new Map(); for (const o of list) for (let i = Math.floor((o.x - o.R) / B); i <= Math.floor((o.x + o.R) / B); i++) for (let j = Math.floor((o.z - o.R) / B); j <= Math.floor((o.z + o.R) / B); j++) { const k = i * 4096 + j; let a = g.get(k); if (!a) g.set(k, a = []); a.push(o); } return g; };
  const mg = index(mesas), pg = index(pads), cg = index((D.roads || []).flatMap(([hw, ...p]) => Array.from({ length: p.length / 3 - 1 }, (_, i) => { const [ax, az, ay, bx, bz, by] = p.slice(i * 3, i * 3 + 6), dx = bx - ax, dz = bz - az; return { hw, ax, az, ay, dx, dz, dy: by - ay, ll: dx * dx + dz * dz, x: ax + dx / 2, z: az + dz / 2, R: Math.hypot(dx, dz) / 2 + hw + SIDE }; })));

  const roll = (x, z) => {
    if (!G) return 0;
    const u = (x - G.o) / CELL, w = (z - G.o) / CELL, i = Math.floor(u), j = Math.floor(w), n = G.n;
    if (i < 1 || j < 1 || i > n - 3 || j > n - 3) return 0;
    const s = u - i, t = w - j, s1 = 1 - s, t1 = 1 - t, a0 = s1 * s1 * s1 / 6, a1 = (3 * s * s * s - 6 * s * s + 4) / 6, a3 = s * s * s / 6, a2 = 1 - a0 - a1 - a3;
    const b0 = t1 * t1 * t1 / 6, b1 = (3 * t * t * t - 6 * t * t + 4) / 6, b3 = t * t * t / 6, b2 = 1 - b0 - b1 - b3, v = G.v;
    let q = (j - 1) * n + i - 1; const row = () => { const y = a0 * v[q] + a1 * v[q + 1] + a2 * v[q + 2] + a3 * v[q + 3]; q += n; return y; };
    return b0 * row() + b1 * row() + b2 * row() + b3 * row();
  };
  const rise = (m, x, z, lip) => {
    const dx = x - m.x, dz = z - m.z, r2 = dx * dx + dz * dz; if (r2 >= m.R * m.R) return 0;
    const r = Math.sqrt(r2); if (r < 1e-3) return rise(m, x + 0.01, z, lip);
    let a = Math.atan2(dz, dx) / DA; if (a < 0) a += RAYS; let i = Math.floor(a); if (i >= RAYS) i = 0;
    const t = a - i, e = m.S[i], out = e.d / ((e.nx * dx + e.nz * dz) / r), s = (out - r) * (m.K[i] + (m.K[i + 1] - m.K[i]) * t);
    if (s <= 0) return 0;
    const c = m.c[i] + (m.c[(i + 1) % RAYS] - m.c[i]) * t;
    // near the middle every side has come up to the top, however the slopes round about differ
    const up = Math.max(smooth(s / m.w), smooth((0.55 - r / out) / 0.25));
    // the top is no table: it swells and dips a little, and so does the skyline of the cliff
    const swell = 1 + 0.13 * Math.sin(x * 0.19 + m.x) * Math.cos(z * 0.16 + m.z) + 0.06 * Math.sin((x - z) * 0.31 + m.x);
    return m.h * swell * ((s > lip ? c : 0) + (1 - c) * up);
  };
  const raw = (x, z, lip) => { let h = roll(x, z); const l = mg.get(Math.floor(x / B) * 4096 + Math.floor(z / B)); if (l) for (const m of l) h += rise(m, x, z, lip); return h; };
  const at = (x, z, lip = 0) => {
    let h = raw(x, z, lip);
    const l = pg.get(Math.floor(x / B) * 4096 + Math.floor(z / B));
    if (l) for (const p of l) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.R) h += (p.y - h) * (1 - smooth((d - p.r) / 7)); }
    const q = cg.get(Math.floor(x / B) * 4096 + Math.floor(z / B)); if (!q) return h;
    // a road's height counts in full on the road and less and less beside it; where two pieces are near they share, the nearer by far the most
    let top = 0, sum = 0, y = 0;
    for (const s of q) {
      const px = x - s.ax, pz = z - s.az, t = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) / s.ll)), d = Math.hypot(px - s.dx * t, pz - s.dz * t), u = (d - s.hw) / SIDE; if (u >= 1) continue;
      const k = u <= 0 ? 1 : 1 - (u + smooth(u)) / 2, w = k / (d * d + 0.3) ** 2; if (k > top) top = k; sum += w; y += w * (s.ay + s.dy * t);
    }
    return sum ? h + (y / sum - h) * top : h;
  };

  // the cliffs: every stretch of an outline that is a step. Where the cliff runs out into a slope the wall ends at STEP
  const edges = [], walls = [];
  for (const m of mesas) {
    const run = []; let first = null;
    const flush = () => { if (run.length) wallsOf(run.splice(0), walls); };
    const from = Math.max(0, m.c.findIndex((c, i) => c * m.h < STEP && m.c[(i + 1) % RAYS] * m.h >= STEP));
    for (let k = 0; k < RAYS; k++) {
      const i = (from + k) % RAYS, j = (i + 1) % RAYS, ha = m.c[i] * m.h, hb = m.c[j] * m.h, [ax, az] = m.P[i], [bx, bz] = m.P[j], { nx, nz } = m.S[i];
      if (Math.max(ha, hb) > 0.02) edges.push({ ax, az, bx, bz, ha, hb, nx, nz, mesa: m.id, i });
      if (Math.max(ha, hb) < STEP) { flush(); continue; }
      const cut = (p, q) => p >= STEP ? 0 : (STEP - p) / (q - p), t0 = cut(ha, hb), t1 = 1 - cut(hb, ha), a = [ax + (bx - ax) * t0, az + (bz - az) * t0], b = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      if (t0 > 0) flush();
      if (!run.length) run.push(a); run.push(b);
      if (t1 < 1) flush();
      first ||= a;
    }
    flush();
  }
  const tilt = (x, z) => { const d = 0.6, l = edgeNear(x, z) ? 0 : 1; return l ? [(at(x + d, z) - at(x - d, z)) / (2 * d), (at(x, z + d) - at(x, z - d)) / (2 * d)] : [0, 0]; };
  const eg = index(edges.map(e => ({ e, x: (e.ax + e.bx) / 2, z: (e.az + e.bz) / 2, R: Math.hypot(e.bx - e.ax, e.bz - e.az) / 2 + 3 })));
  const toEdge = (e, x, z) => { const dx = e.bx - e.ax, dz = e.bz - e.az, t = Math.max(0, Math.min(1, ((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - e.ax - dx * t, z - e.az - dz * t); };
  const edgeNear = (x, z, r = 1.2) => { const l = eg.get(Math.floor(x / B) * 4096 + Math.floor(z / B)); return !!l && l.some(q => toEdge(q.e, x, z) < r); };
  // where a jump clears the step (js/leap.js): asked every half metre along every edge with a wall. The server has the same (aotd.cliff_low)
  let lows = null;
  const lowsOf = () => {
    const out = []; let run = [], last = null; const flush = () => { if (run.length > 1) wallsOf(run, out, 0); run = []; };
    for (const e of edges) {
      const l = Math.hypot(e.bx - e.ax, e.bz - e.az), n = Math.max(1, Math.round(l / 0.5));
      if (Math.max(e.ha, e.hb) < STEP || !last || last.mesa !== e.mesa || last.bx !== e.ax || last.bz !== e.az) flush(); last = e; if (Math.max(e.ha, e.hb) < STEP) continue;
      for (let i = run.length ? 1 : 0; i <= n; i++) { const x = e.ax + (e.bx - e.ax) * i / n, z = e.az + (e.bz - e.az) * i / n; if (at(x - e.nx * 0.25, z - e.nz * 0.25) - at(x + e.nx * 0.25, z + e.nz * 0.25) <= CLIMB) run.push([x, z]); else flush(); }
    }
    flush(); return out.map(({ x, z, hw, rot }) => ({ x, z, hw, rot }));
  };
  return { get lows() { return lows ||= lowsOf(); }, at, raw, roll, tilt, walls, edges, edgeNear, mesas, pads, top: (G ? D.grid.top : 0) + mesas.reduce((a, m) => Math.max(a, m.h), 0) * 2.4 };
}

// a run of points as few boxes as follow it to within a hand's breadth, a little longer than they need be so that corners shut
function wallsOf(P, out, more = 0.35) {
  for (let i = 0; i + 1 < P.length;) {
    let j = i + 1;
    for (let k = i + 2; k < P.length; k++) {
      const [ax, az] = P[i], [bx, bz] = P[k], l = Math.hypot(bx - ax, bz - az); if (l > 40) break;
      let ok = true; for (let q = i + 1; q < k && ok; q++) ok = Math.abs((P[q][0] - ax) * (bz - az) - (P[q][1] - az) * (bx - ax)) / l < 0.3;
      if (!ok) break; j = k;
    }
    const [ax, az] = P[i], [bx, bz] = P[j], l = Math.hypot(bx - ax, bz - az);
    if (l > 0.05) out.push({ x: cm((ax + bx) / 2), z: cm((az + bz) / 2), hw: cm(l / 2 + (P.length > 2 ? more : 0)), hd: WALL, rot: Math.round(Math.atan2(-(bz - az), bx - ax) * 1e4) / 1e4, cliff: true });
    i = j;
  }
}

/** cliffLine(zone)(x0, z0, x1, z1): does a cliff stand between two points? null in a flat zone. */
export function cliffLine(zone) {
  const L = zone.land; if (!L) return null;
  return L.between ||= (() => {
    const g = new Map(); for (const w of L.walls) { const r = Math.hypot(w.hw, w.hd), c = Math.cos(w.rot), s = Math.sin(w.rot), q = { w, c, s }; for (let i = Math.floor((w.x - r) / B); i <= Math.floor((w.x + r) / B); i++) for (let j = Math.floor((w.z - r) / B); j <= Math.floor((w.z + r) / B); j++) { const k = i * 4096 + j; let a = g.get(k); if (!a) g.set(k, a = []); a.push(q); } }
    const cuts = ({ w, c, s }, x0, z0, x1, z1) => {      // the line in the wall's own frame, clipped to it
      const X = x0 - w.x, Z = z0 - w.z, U = x1 - x0, V = z1 - z0, p = [X * c - Z * s, X * s + Z * c], d = [U * c - V * s, U * s + V * c], h = [w.hw, w.hd]; let a = 0, b = 1;
      for (let i = 0; i < 2; i++) { if (Math.abs(d[i]) < 1e-9) { if (Math.abs(p[i]) > h[i]) return false; continue; } let t = (-h[i] - p[i]) / d[i], u = (h[i] - p[i]) / d[i]; if (t > u) [t, u] = [u, t]; a = Math.max(a, t); b = Math.min(b, u); if (a > b) return false; }
      return true;
    };
    return (x0, z0, x1, z1) => {
      for (let i = Math.floor(Math.min(x0, x1) / B); i <= Math.floor(Math.max(x0, x1) / B); i++) for (let j = Math.floor(Math.min(z0, z1) / B); j <= Math.floor(Math.max(z0, z1) / B); j++) for (const q of g.get(i * 4096 + j) || []) if (cuts(q, x0, z0, x1, z1)) return true;
      return false;
    };
  })();
}

/** The land of a zone, put into the zone once everything else stands in it (js/zone.js buildZone): its walls, and room kept clear along them. */
export function raise(zone) {
  const L = landOf(zone.id); zone.land = L; if (!L) return;
  zone.boxes.push(...L.walls);
  for (const e of L.edges) { const l = Math.hypot(e.bx - e.ax, e.bz - e.az), n = Math.ceil(l / 2); for (let i = 0; i <= n; i++) zone.keep.push({ x: e.ax + (e.bx - e.ax) * i / n, z: e.az + (e.bz - e.az) * i / n, r: 2.2 }); }
}

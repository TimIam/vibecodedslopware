// Aisle of the Damned: lakes, rivers and the bridges over them. Pure (no DOM, no three): js/zone.js lays the water
// out before anything grows or camps on the land, js/nav.js walks round it, the server's terrain copies it
// (tools/gen-field-terrain.mjs), and js/scenery-ground.js, js/bridges.js and js/audio.js draw and sound it.
//
//   layoutWater(o) -> { rivers: [{ pts: [[x, z, hw]] }], lakes: [{ x, z, r, seed }],
//                       bridges: [{ x, z, ux, uz, len, w, kind: 'road' | 'path' | 'foot' }], blockers, boxes } or null
//     o: { zoneId, half, innerR, roads (their points are straightened under a bridge), exits, pois, dungeons, npcs,
//          twoRocks, gate, moat (a keep's, digMoat), rng: k => a random stream }
//   waterField({ rivers, lakes }) -> depth(x, z): metres inside the waterline (negative on land), -99 when no water is near
//   fishingWater, castSpot: every water of a place and where a line lands in it (js/game.js Fishing)
//   lakeRadius(lake, angle), bridgeEnds(bridge) -> [[x, z], [x, z]] on dry ground
//
// Every blocker here is `low`: a body cannot cross it, an arrow can.
//
// A river is routed on a 10 m cost grid: random hills make it meander, places and road ends keep it away, and roads
// cost enough that it crosses them the short way. A layout is thrown away and tried again when a crossing is too
// slanted or the water runs too close to something.

// Per zone: how many rivers and lakes, and the river's half width. Left out: burnt, glassed or paved-over land.
export const ZONE_WATER = {
  furrowfield: [1, 1, 5], millbrook_downs: [2, 2, 5.5], scarecrow_ridge: [1, 0, 4], gillshade_glen: [1, 1, 5], puffcap_thicket: [1, 1, 4.5],
  mycelmere_bog: [2, 3, 6], tinker_terraces: [1, 1, 5], slagstep_pass: [1, 0, 4], whistling_shafts: [1, 0, 4], foothill_lots: [1, 0, 4],
  tuskgrass_plains: [1, 1, 6], truffle_barrows: [1, 1, 4.5], thornback_mesa: [1, 0, 4.5], dewdrop_isle: [1, 1, 5], moonpetal_isle: [1, 1, 5],
  tidewick_reef: [1, 2, 5.5], middling_wood: [1, 2, 5.5], greying_fields: [1, 1, 4.5], the_tollroad: [1, 1, 6], haggler_flats: [0, 1, 0],
  wilted_orchard: [1, 1, 4.5], rimefrost_hollows: [1, 2, 5], icebox_steppe: [1, 1, 5], coldstore_peaks: [1, 2, 4.5], dustmarket_ruins: [0, 1, 0],
  markdown_mire: [2, 3, 5.5], vanishing_quarter: [1, 0, 5],
};
// The siege zones (docs/SIEGE.md), four times as big; a fourth entry: how wide the lakes are, [from, how much more]. The first one's is lava.
// Apart from the others, for no fish of js/world-water.js live in them.
export const SIEGE_WATER = {
  siege_broiler: [2, 11, 6.5, [26, 42]], siege_greens: [3, 12, 7, [30, 46]], siege_bestby: [1, 4, 5, [22, 24]], siege_freezer: [2, 9, 7, [34, 48]],
};
export const SHORE = 0.3;                 // the walls stand this far outside the waterline
const DECK = { road: 5.4, path: 4.2, foot: 3.2 };
const FOOT_GAP = 230;                     // a river longer than this between two crossings gets a footbridge
const CELL = 10, STEP = 4.5, TRIES = 60;

export const lakeRadius = (l, a) => l.r * (1 + 0.12 * Math.sin(2 * a + l.seed) + 0.08 * Math.sin(3 * a + l.seed * 2.3) + 0.04 * Math.sin(5 * a + l.seed * 4.1));

export function waterField({ rivers = [], lakes = [] } = {}) {
  const cell = 16, reach = 8, grid = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  const put = (it, x0, z0, x1, z1) => { for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(z0 / cell); j <= Math.floor(z1 / cell); j++) { const k = key(i, j); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(it); } };
  for (const rv of rivers) for (let i = 1; i < rv.pts.length; i++) {
    const [ax, az, ah] = rv.pts[i - 1], [bx, bz, bh] = rv.pts[i], m = Math.max(ah, bh) + reach;
    put({ ax, az, ah, dx: bx - ax, dz: bz - az, dh: bh - ah, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1 }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
  }
  for (const l of lakes) { const m = l.r * 1.24 + reach; put({ lake: l }, l.x - m, l.z - m, l.x + m, l.z + m); }
  return (x, z) => {
    const a = grid.get(key(Math.floor(x / cell), Math.floor(z / cell)));
    let best = -99;
    if (a) for (const s of a) {
      let d;
      if (s.lake) { const dx = x - s.lake.x, dz = z - s.lake.z; d = lakeRadius(s.lake, Math.atan2(dz, dx)) - Math.hypot(dx, dz); }
      else { const t = Math.max(0, Math.min(1, ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.l2)); d = s.ah + s.dh * t - Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t); }
      if (d > best) best = d;
    }
    return best;
  };
}
export const bridgeEnds = b => { const d = b.len / 2 + 1.2; return [[b.x - b.ux * d, b.z - b.uz * d], [b.x + b.ux * d, b.z + b.uz * d]]; };
// How far (x, z) is from a bridge's deck and the ground just before it (0 on it).
export function deckDistance(b, x, z, apron = 0) {
  const dx = x - b.x, dz = z - b.z, t = Math.abs(dx * b.ux + dz * b.uz), s = Math.abs(dx * b.uz - dz * b.ux);
  return Math.hypot(Math.max(0, t - b.len / 2 - apron), Math.max(0, s - b.w / 2));
}

// The nearest water within 40 m: { x, z, d } (d: metres to its edge, 0 on the water), for the sound of it.
export function waterSource(w, x, z) {
  let best = null;
  const take = (px, pz, d) => { if (d < 40 && (!best || d < best.d)) best = { x: px, z: pz, d }; };
  for (const rv of w.rivers) for (const [px, pz, hw] of rv.pts) if (Math.abs(px - x) < 50 && Math.abs(pz - z) < 50) take(px, pz, Math.max(0, Math.hypot(px - x, pz - z) - hw));
  for (const l of w.lakes) take(l.x, l.z, Math.max(0, Math.hypot(l.x - x, l.z - z) - l.r));
  return best;
}

// ---------------------------------------------------------------- fishing (js/game.js G.waterNear)
// Every water of a place as one question. Ponds, bays and a city's river are drawn by js/scenery-ground.js alone, so
// their waterlines here are its height rules solved for the water level (WATER_Y): a pond reaches POND_LINE of its
// wobbly radius, a bay BAY_LINE of its own; a city's river is the box nobody can walk into.
//   fishingWater({ water, ponds, bays, basins }) -> { depth(x, z): metres inside the waterline (-99 far off), kind(x, z): 'river' | 'lake', bridges }
//   castSpot(field, x, z, reach) -> { x, z, d, water } or null: the nearest water whose edge is within `reach` metres
//     (d: 0 when you stand over it, on a bridge); (x, z) is where a bobber lands, CAST_IN metres in where it is that
//     wide, else the middle, and never under a bridge.
const POND_LINE = 0.92, BAY_LINE = 0.88, CAST_IN = 2;
export function fishingWater({ water = null, ponds = [], bays = [], basins = [] } = {}) {
  const rivers = water ? waterField({ rivers: water.rivers }) : () => -99, lakes = water ? waterField({ lakes: water.lakes }) : () => -99;
  const river = (x, z) => {
    let best = rivers(x, z);
    for (const w of basins) { const dx = x - w.x, dz = z - w.z, c = Math.cos(w.rot || 0), s = Math.sin(w.rot || 0); best = Math.max(best, Math.min(w.hw - Math.abs(c * dx - s * dz), w.hd - Math.abs(s * dx + c * dz))); }
    return best;
  };
  const still = (x, z) => {
    let best = lakes(x, z);
    for (const p of ponds) {
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < p.r * 1.25 + 10) { const a = Math.atan2(dz, dx); best = Math.max(best, POND_LINE * p.r * (1 + 0.16 * Math.sin(a * 3 + p.seed) + 0.09 * Math.sin(a * 5 + p.seed * 2.3)) - d); }
    }
    for (const b of bays) best = Math.max(best, BAY_LINE * b.r - Math.hypot(x - b.x, z - b.z));
    return best;
  };
  return { depth: (x, z) => Math.max(river(x, z), still(x, z)), kind: (x, z) => (river(x, z) >= still(x, z) ? 'river' : 'lake'), bridges: water?.bridges || [] };
}
export function castSpot(f, x, z, reach) {
  const d = Math.max(0, -f.depth(x, z));
  if (d > reach) return null;
  let shallow = null;                  // the deepest place met, for a pond or a stream too small for CAST_IN
  for (let r = 1.5; r <= d + 8; r += 0.75) {
    let best = null;
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, in_ = f.depth(px, pz);
      if (in_ < 1 || f.bridges.some(b => deckDistance(b, px, pz) < 1)) continue;
      if (in_ >= CAST_IN && (!best || in_ > best.in_)) best = { x: px, z: pz, in_ };
      if (!shallow || in_ > shallow.in_ + 0.05) shallow = { x: px, z: pz, in_ };
    }
    if (best) { shallow = best; break; }
  }
  return shallow && { x: shallow.x, z: shallow.z, d, water: f.kind(shallow.x, shallow.z) };
}

const segDist = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
// segment a-b against c-d: [t on ab, t on cd] or null
function cross(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
  return t >= 0 && t < 1 && u >= 0 && u < 1 ? [t, u] : null;
}
function smoothLine(ctrl, step) {
  const pts = [ctrl[0].slice()];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[i - 1] || ctrl[i], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[i + 2] || p2, k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let s = 1; s <= k; s++) { const t = s / k, t2 = t * t, t3 = t2 * t, f = j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3); pts.push([f(0), f(1)]); }
  }
  return pts;
}

export function layoutWater(o) { const it = waterSteps(o); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* waterSteps(o) {      // one try at a time (zone.js zoneAhead)
  const cfg = ZONE_WATER[o.zoneId] || SIEGE_WATER[o.zoneId];
  if (!cfg) return null;
  const roads = o.roads.filter(r => r.pts.length > 2);
  for (let k = 0; k < TRIES; k++) {
    if (k) yield;
    // the last tries ask for less: one river, then only the lakes
    const want = k < TRIES * 0.6 ? cfg : k < TRIES * 0.85 ? [Math.min(1, cfg[0]), o.moat ? cfg[1] : Math.min(1, cfg[1]), cfg[2], cfg[3]] : [0, o.moat ? 3 : 1, 0, cfg[3]];
    const w = yield* attempt(o, want, roads, o.rng('water' + k));
    if (w) { w.tries = k + 1; return w; }
  }
  return null;
}

function* attempt(o, [nRivers, nLakes, HW, wide = [20, 16]], roads, r) {
  const H = o.half, N = Math.floor(2 * H / CELL), at = i => -H + (i + 0.5) * CELL;
  yield;
  // ---- how near things water may come: [x, z, radius nothing wet may enter]
  const keep = [[0, 0, o.innerR + 58], ...o.exits.map(e => [e.x, e.z, 55]), ...o.pois.map(p => [p.x, p.z, p.r * 0.8 + 4]), ...o.dungeons.map(d => [d.x, d.z, 30]),
    ...o.npcs.map(n => [n.x, n.z, 14]), ...roads.flatMap(rd => [rd.pts[0], rd.pts.at(-1)]).map(p => [p[0], p[1], 24])];
  if (o.twoRocks) keep.push([o.twoRocks.center[0], o.twoRocks.center[1], o.twoRocks.radius + 24]);
  if (o.gate) keep.push([o.gate[0], o.gate[1], 70]);
  const clear = (x, z, m) => keep.every(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) >= kr + m);
  const roadGap = (x, z, cap) => { let b = cap; for (const rd of roads) { for (let i = 1; i < rd.pts.length; i++) { const p = rd.pts[i]; if (Math.abs(p[0] - x) > b + 8 || Math.abs(p[1] - z) > b + 8) continue; const d = segDist(x, z, rd.pts[i - 1][0], rd.pts[i - 1][1], p[0], p[1]) - rd.w / 2; if (d < b) b = d; } } return b; };

  yield;
  // ---- lakes: the roomiest of a few random spots
  const lakes = [];
  for (let n = 0; n < nLakes; n++) {
    let best = null, bs = -1;
    const R = wide[0] + r() * wide[1];
    for (let k = 0; k < 50; k++) {
      const x = (r() * 2 - 1) * (H - R * 1.3 - 24), z = (r() * 2 - 1) * (H - R * 1.3 - 24), m = R * 1.24;
      if (!clear(x, z, m + 4) || lakes.some(l => Math.hypot(l.x - x, l.z - z) < 200)) continue;
      const g = roadGap(x, z, m + 40) - m;
      if (g < 5) continue;
      const s = Math.min(g, 25) + r() * 12;
      if (s > bs) { bs = s; best = { x, z, r: R, seed: r() * 100 }; }
    }
    if (best) lakes.push(best);
  }
  if (nLakes && !lakes.length) return null;

  yield;
  // ---- the lie of the land, as a cost for the water: random hills, plus keep-outs and roads
  const cost = new Float32Array(N * N);
  if (nRivers) {
    const G = 24, hills = Array.from({ length: G * G }, () => r()), hs = 2 * H / (G - 1);
    const hill = (x, z) => { const u = (x + H) / hs, v = (z + H) / hs, i = Math.min(G - 2, Math.floor(u)), j = Math.min(G - 2, Math.floor(v)), a = u - i, b = v - j; return (hills[j * G + i] * (1 - a) + hills[j * G + i + 1] * a) * (1 - b) + (hills[(j + 1) * G + i] * (1 - a) + hills[(j + 1) * G + i + 1] * a) * b; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const h = hill(at(i), at(j)); const edge = H - Math.max(Math.abs(at(i)), Math.abs(at(j))); cost[j * N + i] = 1 + 7 * h * h + (edge < 130 ? 9 * (1 - edge / 130) : 0); }   // no river runs along the border
    const mark = (x, z, rad, fn) => { for (let j = Math.max(0, Math.floor((z - rad + H) / CELL)); j <= Math.min(N - 1, Math.floor((z + rad + H) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - rad + H) / CELL)); i <= Math.min(N - 1, Math.floor((x + rad + H) / CELL)); i++) { const d = Math.hypot(at(i) - x, at(j) - z); if (d < rad) cost[j * N + i] = fn(cost[j * N + i], d); } };
    for (const rd of roads) for (const [x, z] of rd.pts) mark(x, z, 26, (c, d) => Math.max(c, d < 14 ? 14 : 8));
    for (const [x, z, kr] of keep) mark(x, z, kr + HW + 22, (c, d) => d < kr + HW + 6 ? 1e6 : Math.max(c, 12));
  }
  // cheapest way between two spots over the cost grid (Dijkstra), as control points about 45 m apart
  const cellOf = v => Math.max(0, Math.min(N - 1, Math.floor((v + H) / CELL)));
  const flow = (a, b) => {
    const D = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), S = cellOf(a[1]) * N + cellOf(a[0]), E = cellOf(b[1]) * N + cellOf(b[0]);
    const heap = [[0, S]]; D[S] = 0;
    const push = n => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; for (let i = 0; ;) { let m = i, c = 2 * i + 1; if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (c + 1 < heap.length && heap[c + 1][0] < heap[m][0]) m = c + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    while (heap.length) {
      const [d, q] = pop(); if (d > D[q]) continue; if (q === E) break;
      const i = q % N, j = (q - i) / N;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ni = i + di, nj = j + dj; if ((!di && !dj) || ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
        const nq = nj * N + ni; if (cost[nq] > 1e5) continue;
        const c = d + (cost[q] + cost[nq]) / 2 * (di && dj ? 1.4142 : 1);
        if (c < D[nq]) { D[nq] = c; from[nq] = q; push([c, nq]); }
      }
    }
    if (!(D[E] < Infinity)) return null;
    const cells = []; for (let q = E; q >= 0; q = from[q]) cells.push([at(q % N), at(Math.floor(q / N))]);
    cells.reverse(); cells[0] = a; cells[cells.length - 1] = b;
    // average neighbours (the grid's eight directions show otherwise), then thin
    for (let s = 0; s < 3; s++) for (let i = 1; i < cells.length - 1; i++) cells[i] = [(cells[i - 1][0] + 2 * cells[i][0] + cells[i + 1][0]) / 4, (cells[i - 1][1] + 2 * cells[i][1] + cells[i + 1][1]) / 4];
    const ctrl = [cells[0]]; for (let i = 3; i < cells.length - 2; i += 3) ctrl.push(cells[i]); ctrl.push(cells.at(-1));
    return ctrl;
  };
  const edgeSpot = not => {      // where a river leaves the map: [x, z, out x, out z]
    for (let k = 0; k < 60; k++) {
      const s = Math.floor(r() * 4), t = (r() * 2 - 1) * (H - 90), p = s === 0 ? [H, t, 1, 0] : s === 1 ? [-H, t, -1, 0] : s === 2 ? [t, H, 0, 1] : [t, -H, 0, -1];
      if (s === not || !clear(p[0], p[1], HW + 30) || lakes.some(l => Math.hypot(l.x - p[0], l.z - p[1]) < l.r + 70) || roadGap(p[0], p[1], 60) < 40) continue;
      return [...p, s];
    }
    return null;
  };

  yield;
  // ---- rivers: the first runs from edge to edge by way of a lake; the next from another lake (or an edge) into it
  const rivers = [];
  for (let n = 0; n < nRivers; n++) {
    yield;
    const a = edgeSpot(-1); if (!a) return null;
    let ctrl;
    const run = (...stops) => { let c = [stops[0]]; for (let i = 1; i < stops.length; i++) { const leg = flow(stops[i - 1], stops[i]); if (!leg) return null; c = c.concat(leg.slice(1)); } return c; };
    const outside = (e, d) => [e[0] + e[2] * d, e[1] + e[3] * d];
    const A = [a[0] - a[2] * 4, a[1] - a[3] * 4];
    if (!n) {
      const b = edgeSpot(a[4]); if (!b) return null;
      const B = [b[0] - b[2] * 4, b[1] - b[3] * 4], via = lakes[0] ? [[lakes[0].x, lakes[0].z]] : [];
      ctrl = run(A, ...via, B); if (!ctrl) return null;
      ctrl = [outside(a, 95), outside(a, 45), ...ctrl, outside(b, 45), outside(b, 95)];
    } else {
      const main = rivers[0].pts.filter(p => Math.abs(p[0]) < H - 120 && Math.abs(p[1]) < H - 120 && lakes.every(l => Math.hypot(l.x - p[0], l.z - p[1]) > l.r + 60) && roadGap(p[0], p[1], 40) > 30);
      if (!main.length) return null;
      const src = lakes[n] ? [lakes[n].x, lakes[n].z] : A;
      const j = main.reduce((m, p) => Math.hypot(p[0] - src[0], p[1] - src[1]) < Math.hypot(m[0] - src[0], m[1] - src[1]) ? p : m);
      ctrl = run(src, [j[0], j[1]]); if (!ctrl) return null;
      if (!lakes[n]) ctrl = [outside(a, 95), outside(a, 45), ...ctrl];
    }
    const line = smoothLine(ctrl, STEP), p1 = r() * 6.28, p2 = r() * 6.28, k = n ? 0.75 : 1;
    let s = 0;
    rivers.push({ pts: line.map((p, i) => { if (i) s += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]); return [p[0], p[1], HW * k * (1 + 0.16 * Math.sin(s / 38 + p1) + 0.1 * Math.sin(s / 17 + p2))]; }) });
  }
  // a tributary may not brush along the river it runs into
  for (let n = 1; n < rivers.length; n++) { const P = rivers[n].pts; for (let i = 0; i < P.length - 9; i++) if (rivers[0].pts.some(q => Math.hypot(q[0] - P[i][0], q[1] - P[i][1]) < q[2] + P[i][2] + 6)) return null; }
  const inside = p => Math.abs(p[0]) < H && Math.abs(p[1]) < H;
  for (const rv of rivers) for (const p of rv.pts) if (inside(p) && !clear(p[0], p[1], p[2] + 2)) return null;
  // no bend tighter than the banks can take
  for (const rv of rivers) for (let i = 2; i < rv.pts.length - 2; i++) { const [a, b, c] = [rv.pts[i - 2], rv.pts[i], rv.pts[i + 2]], t = Math.abs(((Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])) + 9.4248) % 6.2832 - 3.1416); if (t > 2.4 * STEP / b[2]) return null; }

  yield;
  // ---- crossings: a bridge wherever a road meets a river
  const bridges = [], straight = []; let depth = waterField({ rivers, lakes });
  for (const rd of roads) {
    const hits = [];
    for (let i = 1; i < rd.pts.length; i++) for (const rv of rivers) for (let j = 1; j < rv.pts.length; j++) {
      const p = rv.pts[j - 1], q = rv.pts[j];
      if (Math.abs(p[0] - rd.pts[i][0]) > 12 || Math.abs(p[1] - rd.pts[i][1]) > 12) continue;
      const c = cross(rd.pts[i - 1], rd.pts[i], p, q);
      if (c) hits.push({ i, t: c[0], hw: p[2], rx: q[0] - p[0], rz: q[1] - p[1] });
    }
    const S = [0]; for (let i = 1; i < rd.pts.length; i++) S.push(S[i - 1] + Math.hypot(rd.pts[i][0] - rd.pts[i - 1][0], rd.pts[i][1] - rd.pts[i - 1][1]));
    const pAt = s => { let i = 1; while (i < S.length - 1 && S[i] < s) i++; const t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return [rd.pts[i - 1][0] + (rd.pts[i][0] - rd.pts[i - 1][0]) * t, rd.pts[i - 1][1] + (rd.pts[i][1] - rd.pts[i - 1][1]) * t]; };
    const cuts = [];
    for (const h of hits) {
      const s = S[h.i - 1] + (S[h.i] - S[h.i - 1]) * h.t, reach = h.hw * 1.5 + 6;
      if (s < reach + 4 || s > S.at(-1) - reach - 4) return null;
      const a = pAt(s - reach), b = pAt(s + reach), L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
      if (Math.abs(u[0] * h.rz - u[1] * h.rx) / Math.hypot(h.rx, h.rz) < 0.62) return null;           // too slanted
      cuts.push({ s0: s - reach, s1: s + reach, a, b });
      bridges.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, ux: u[0], uz: u[1], reach: L / 2, w: rd.kind === 'path' ? DECK.path : DECK.road, kind: rd.kind === 'path' ? 'path' : 'road' });
    }
    cuts.sort((a, b) => a.s0 - b.s0);
    for (let i = 1; i < cuts.length; i++) if (cuts[i].s0 < cuts[i - 1].s1 + 8) return null;
    if (cuts.length) {
      const pts = [];
      let c = 0;
      for (let i = 0; i < rd.pts.length; i++) {
        while (c < cuts.length && S[i] > cuts[c].s0) { const { a, b, s1 } = cuts[c], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4); for (let k = 0; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); while (i < rd.pts.length && S[i] <= s1) i++; c++; }
        if (i < rd.pts.length) pts.push(rd.pts[i]);
      }
      straight.push([rd, pts]);
    }
  }
  // footbridges, so no stretch of bank is a long walk from a way over
  for (const rv of rivers) {
    const S = [0]; for (let i = 1; i < rv.pts.length; i++) S.push(S[i - 1] + Math.hypot(rv.pts[i][0] - rv.pts[i - 1][0], rv.pts[i][1] - rv.pts[i - 1][1]));
    const ok = i => { const p = rv.pts[i]; return p && Math.abs(p[0]) < H - 30 && Math.abs(p[1]) < H - 30 && lakes.every(l => Math.hypot(l.x - p[0], l.z - p[1]) > l.r * 1.24 + 16) && rivers.every(q => q === rv || q.pts.every(t => Math.hypot(t[0] - p[0], t[1] - p[1]) > 26)) && roadGap(p[0], p[1], 40) > 16 && bridges.every(b => Math.hypot(b.x - p[0], b.z - p[1]) > 60); };
    const stops = [];
    rv.pts.forEach((p, i) => { if (bridges.some(b => Math.hypot(b.x - p[0], b.z - p[1]) < 10)) stops.push(S[i]); });
    const first = S[rv.pts.findIndex(inside)], last = S[rv.pts.findLastIndex(inside)], ends = [first - FOOT_GAP / 2, ...stops.sort((a, b) => a - b), last + FOOT_GAP / 2];
    for (let e = 1; e < ends.length; e++) {
      const n = Math.floor((ends[e] - ends[e - 1]) / FOOT_GAP);
      for (let q = 1; q <= n; q++) {
        const want = ends[e - 1] + (ends[e] - ends[e - 1]) * q / (n + 1);
        let best = -1, bd = 70;
        for (let i = 2; i < rv.pts.length - 2; i++) { const d = Math.abs(S[i] - want); if (d < bd && ok(i)) { bd = d; best = i; } }
        if (best < 0) continue;
        const a = rv.pts[best - 1], b = rv.pts[best + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = rv.pts[best];
        bridges.push({ x: p[0], z: p[1], ux: -(b[1] - a[1]) / l, uz: (b[0] - a[0]) / l, reach: p[2] * 1.5 + 6, w: DECK.foot, kind: 'foot' });
      }
    }
  }
  // each deck from bank to bank: as long as either of its edges is over water
  for (const b of bridges) {
    let t0 = 1e9, t1 = -1e9;
    for (let t = -b.reach; t <= b.reach; t += 0.25) for (const s of [-b.w / 2, 0, b.w / 2]) if (depth(b.x + b.ux * t - b.uz * s, b.z + b.uz * t + b.ux * s) > -0.9) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    if (t1 < t0 || t0 < 1.2 - b.reach || t1 > b.reach - 1.2) return null;
    b.x += b.ux * (t0 + t1) / 2; b.z += b.uz * (t0 + t1) / 2; b.len = t1 - t0; delete b.reach;
  }
  for (let i = 0; i < bridges.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(bridges[i].x - bridges[j].x, bridges[i].z - bridges[j].z) < (bridges[i].len + bridges[j].len) / 2 + 6) return null;
  // a road may touch water only on its bridge
  const line = new Map(straight);
  for (const rd of roads) for (const p of line.get(rd) || rd.pts) if (depth(p[0], p[1]) > -(rd.w / 2 + 1) && !bridges.some(b => deckDistance(b, p[0], p[1], 5) < 2)) return null;
  for (const [rd, pts] of straight) rd.pts = pts;
  if (o.moat) { digMoat(o.moat, rivers, bridges); depth = waterField({ rivers, lakes }); }
  return { rivers, lakes, bridges, ...walls(rivers, lakes, bridges, depth, H) };
}

// A keep's moat (js/siege/keep-plan.js): a river that runs in a ring, with the keep's own bridges. Everything else then treats it as a river.
function digMoat({ x, z, r0, r1, bridges: over }, rivers, bridges) {
  const m = (r0 + r1) / 2, n = Math.ceil(2 * Math.PI * m / STEP);
  rivers.push({ moat: true, pts: Array.from({ length: n + 1 }, (_, i) => { const a = (i % n) / n * 2 * Math.PI; return [x + Math.cos(a) * m, z + Math.sin(a) * m, (r1 - r0) / 2]; }) });
  for (const b of over) bridges.push({ x: b.x, z: b.z, ux: Math.sin(b.rot), uz: Math.cos(b.rot), len: b.len, w: b.w, kind: 'road', moat: true });
}

// ---- what stops a body: boxes along the rivers, strips beside each bridge, and for a lake a ring with circles inside
function walls(rivers, lakes, bridges, depth, H) {
  const boxes = [], blockers = [];
  const box = (x, z, ux, uz, hw, hd) => boxes.push({ x, z, hw, hd, rot: Math.atan2(-uz, ux), low: true });
  const reach = bridges.map(() => [0, 0]);          // how far each side of a deck its strips must go
  const inLake = (x, z) => { let b = -99; for (const l of lakes) b = Math.max(b, lakeRadius(l, Math.atan2(z - l.z, x - l.x)) - Math.hypot(x - l.x, z - l.z)); return b; };
  for (const rv of rivers) {
    let run = null;
    const flush = () => { if (!run) return; const { a, b, hw } = run, l = Math.hypot(b[0] - a[0], b[1] - a[1]); box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / l, (b[1] - a[1]) / l, l / 2 + 0.5, hw + SHORE); run = null; };
    for (let i = 1; i < rv.pts.length; i++) {
      const a = rv.pts[i - 1], b = rv.pts[i];
      if ([a, b].every(p => Math.abs(p[0]) > H + 8 || Math.abs(p[1]) > H + 8) || (inLake(a[0], a[1]) > a[2] + 1 && inLake(b[0], b[1]) > b[2] + 1)) { flush(); continue; }
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, hw = Math.max(a[2], b[2]);
      let cut = false;
      bridges.forEach((br, k) => {
        if (Math.hypot(br.x - a[0], br.z - a[1]) > br.len + 14) return;
        let on = false, lo = 0, hi = 0;
        for (let p = -0.5; p <= l + 0.5; p += 0.5) for (let q = -1; q <= 1; q += 0.1) {
          const x = a[0] + ux * p - uz * q * (hw + SHORE), z = a[1] + uz * p + ux * q * (hw + SHORE), dx = x - br.x, dz = z - br.z, s = -dx * br.uz + dz * br.ux;
          if (Math.abs(s) < br.w / 2 + 0.3 && Math.abs(dx * br.ux + dz * br.uz) < br.len / 2 + 3) on = true;
          lo = Math.min(lo, s); hi = Math.max(hi, s);
        }
        if (on) { cut = true; reach[k][0] = Math.max(reach[k][0], -lo); reach[k][1] = Math.max(reach[k][1], hi); }
      });
      if (cut) { flush(); continue; }
      if (run) {      // one long box while the river runs straight
        const d = run.mid.every(p => segDist(p[0], p[1], run.a[0], run.a[1], b[0], b[1]) < 0.3) && segDist(a[0], a[1], run.a[0], run.a[1], b[0], b[1]) < 0.3;
        if (d && Math.abs(hw - run.hw0) < 0.3 && Math.hypot(b[0] - run.a[0], b[1] - run.a[1]) < 24) { run.mid.push(a); run.b = b; run.hw = Math.max(run.hw, hw); continue; }
        flush();
      }
      run = { a, b, hw, hw0: hw, mid: [] };
    }
    flush();
  }
  const W = 1.2;
  bridges.forEach((b, k) => [-1, 1].forEach((side, e) => {
    for (let s = b.w / 2; s < reach[k][e]; s += W) {
      const ox = b.x - b.uz * (s + W / 2) * side, oz = b.z + b.ux * (s + W / 2) * side;
      const wet = t => depth(ox + b.ux * t, oz + b.uz * t) > -SHORE;
      let m = null; for (let t = 0; t < b.len + 8 && m === null; t += 0.25) { if (wet(t)) m = t; else if (wet(-t)) m = -t; }
      if (m === null) continue;
      let t0 = m, t1 = m; while (wet(t0 - 0.25) && t0 > -30) t0 -= 0.25; while (wet(t1 + 0.25) && t1 < 30) t1 += 0.25;
      box(ox + b.ux * (t0 + t1) / 2, oz + b.uz * (t0 + t1) / 2, b.ux, b.uz, (t1 - t0) / 2 + 0.12, W / 2);
    }
  }));
  for (const l of lakes) {
    const n = Math.ceil(2 * Math.PI * l.r / 4.5), P = a => { const R = lakeRadius(l, a) + SHORE; return [l.x + Math.cos(a) * R, l.z + Math.sin(a) * R]; };
    for (let i = 0; i < n; i++) { const a = P(i / n * 2 * Math.PI), b = P((i + 1) / n * 2 * Math.PI), d = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / d, uz = (b[1] - a[1]) / d; box((a[0] + b[0]) / 2 - uz * 1.5, (a[1] + b[1]) / 2 + ux * 1.5, ux, uz, d / 2 + 0.3, 1.5); }
    const wet = [], m = l.r * 1.24, dp = (x, z) => lakeRadius(l, Math.atan2(z - l.z, x - l.x)) - Math.hypot(x - l.x, z - l.z);
    for (let x = -m; x <= m; x += 2) for (let z = -m; z <= m; z += 2) { const d = dp(l.x + x, l.z + z); if (d > 2) wet.push([l.x + x, l.z + z, d]); }
    wet.sort((a, b) => b[2] - a[2]);
    const mine = [];
    for (const [x, z, d] of wet) if (!mine.some(c => Math.hypot(c.x - x, c.z - z) < c.r)) mine.push({ x, z, r: Math.min(12, d), low: true });
    blockers.push(...mine);
  }
  return { boxes, blockers };
}

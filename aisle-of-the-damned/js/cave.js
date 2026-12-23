// Aisle of the Damned: random dungeon layouts. Rooms of every shape and size, winding tunnels, pits with bridges,
// side rooms and loops, different for every seed and the same for everybody who has that seed (a group shares one).
// Pure: no DOM, no three, no Math.random. docs/DUNGEONS-2.md is the contract.
//
//   generateCave(seed, spec, plan) -> floor     spec: js/dungeons/<id>.js, plan: the rooms the game needs, in order
//
// The ground is not tiles but distance fields on a grid of CELL metres, read with bilinear sampling, so a wall can
// curve and a body of any size slides along it:
//   floor.rock   metres to the nearest rock wall (+ in the open, - inside the rock). Over a pit it is still +.
//   floor.pit    metres to the nearest pit edge (+ on the ground, - over the pit). Bridges do not count.
//   floor.walk   metres to the nearest thing that stops feet: rock, pit (except on a bridge), solid props.
//   floor.surf   + inside a patch of the dungeon's special ground (spec.surface: ice, slime ...), - outside.
import { rng } from './rng.js';

export const CELL = 0.5;
const FAR = 1e3, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); };

// ------------------------------------------------------------------ reading a field
export function sample(floor, f, x, z) {
  const u = (x - floor.ox) / CELL, v = (z - floor.oz) / CELL, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= floor.w - 1 || j >= floor.h - 1) return -FAR;
  const a = u - i, b = v - j, k = j * floor.w + i;
  return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + floor.w] * (1 - a) + f[k + floor.w + 1] * a) * b;
}
export const walkAt = (floor, x, z) => sample(floor, floor.walk, x, z);
export const rockAt = (floor, x, z) => sample(floor, floor.rock, x, z);
export const pitAt = (floor, x, z) => sample(floor, floor.pit, x, z);
/** The special ground under (x, z), or null: spec.surface.kind ('ice', 'slime' ...). Bridges are never special. */
export function surfaceAt(floor, x, z) { return floor.surface && sample(floor, floor.surf, x, z) > 0 ? floor.surface.kind : null; }
/** The way uphill on a field: a unit vector [x, z] pointing away from the nearest wall. */
export function gradient(floor, f, x, z, e = 0.35) {
  const gx = sample(floor, f, x + e, z) - sample(floor, f, x - e, z), gz = sample(floor, f, x, z + e) - sample(floor, f, x, z - e), l = Math.sqrt(gx * gx + gz * gz);
  return l > 1e-6 && l < 100 ? [gx / l, gz / l] : [0, 0];
}
/** The bridge under (x, z), or null: { a, b, w, kind: 'clear' | 'solid' }. */
export function bridgeAt(floor, x, z, extra = 0) { return floor.bridges.find(b => segDist(x, z, b.a, b.b) < b.w / 2 + extra) || null; }
/** The room (x, z) belongs to: the one whose middle is nearest for its size. */
/** Where one steps on and off a bridge: [[x, z], [x, z]] on firm ground at a's end and b's, or null if an end meets bare rock. */
export function landings(floor, b) {
  const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]), dx = (b.b[0] - b.a[0]) / L, dz = (b.b[1] - b.a[1]) / L, out = [];
  for (const s of [-1, 1]) { let p = null; for (let t = 0; t < L / 2 + 1.5 && !p; t += 0.2) { const x = b.a[0] + dx * (L / 2 + t * s), z = b.a[1] + dz * (L / 2 + t * s); if (rockAt(floor, x, z) < 0.45) return null; if (pitAt(floor, x, z) > 0.8 && walkAt(floor, x, z) >= 0.5) p = [x, z]; } if (!p) return null; out.push(p); }
  return out;
}
export function roomAt(floor, x, z) {
  let best = null, bd = Infinity;
  for (const r of floor.rooms) { const d = Math.hypot(x - r.cx, z - r.cz) / r.r; if (d < bd) { bd = d; best = r; } }
  return best;
}
/** Height of the rock overhead (seen from the third- and first-person cameras). */
export function ceilingAt(floor, x, z) {
  const d = Math.max(0, rockAt(floor, x, z)), r = roomAt(floor, x, z), near = clamp(1.25 - Math.hypot(x - r.cx, z - r.cz) / r.r, 0, 1);
  return floor.wallH + (0.8 + (r.tall - 0.8) * Math.min(1, near * 2)) * (1 - Math.exp(-d / 3.2));
}

// ------------------------------------------------------------------ walking (js/dungeon.js calls these for a cave)
export const canStand = (floor, x, z, rad = 0.4) => sample(floor, floor.walk, x, z) >= rad;
export function slide(floor, x, z, dx, dz, rad = 0.4) {
  const nx = x + dx, nz = z + dz;
  if (canStand(floor, nx, nz, rad)) return [nx, nz];
  if (!canStand(floor, x, z, rad)) {                             // already too close (pushed, or a prop came): any step that is not worse
    const [gx, gz] = gradient(floor, floor.walk, x, z), s = Math.hypot(dx, dz);
    if (walkAt(floor, nx, nz) >= walkAt(floor, x, z)) return [nx, nz];
    return [x + gx * s, z + gz * s];
  }
  // along the wall: take away the part of the step that goes into it, then lean off it if the curve is still in the way
  const [gx, gz] = gradient(floor, floor.walk, nx, nz), into = dx * gx + dz * gz;
  if (into < 0) {
    const tx = dx - gx * into, tz = dz - gz * into;
    for (const push of [0, 0.02, 0.06]) { const ax = x + tx + gx * push, az = z + tz + gz * push; if (canStand(floor, ax, az, rad)) return [ax, az]; }
    const hx = x + tx * 0.5, hz = z + tz * 0.5; if (canStand(floor, hx, hz, rad)) return [hx, hz];
  }
  if (canStand(floor, nx, z, rad)) return [nx, z];
  if (canStand(floor, x, nz, rad)) return [x, nz];
  return [x, z];
}
// Can a body walk the straight line? Steps as long as the field says is safe.
export function clearLine(floor, ax, az, bx, bz, rad = 0.35, f = floor.walk) {
  const d = Math.hypot(bx - ax, bz - az); if (d < 1e-6) return true;
  const ux = (bx - ax) / d, uz = (bz - az) / d;
  for (let t = Math.min(0.1, d); ;) {
    const s = sample(floor, f, ax + ux * t, az + uz * t) - rad;
    if (s < 0) return false;
    if (t >= d) return true;
    t = Math.min(d, t + Math.max(0.12, s * 0.9));
  }
}
/** Can one see from a to b? Pits and bridges do not block the eye, rock does. */
export const sight = (floor, ax, az, bx, bz) => clearLine(floor, ax, az, bx, bz, 0.05, floor.rock);

// A* on a 1 m lattice, keeping off the walls where there is room, then pulled straight. Way points, the last = the goal
// (or, when the goal is inside something, the nearest standable spot to it). A gap too narrow for that lattice is looked for
// again on a half metre one.
export function findPath(floor, ax, az, bx, bz, rad = 0.4) {
  if (clearLine(floor, ax, az, bx, bz, rad - 0.05)) return [[bx, bz]];
  if (!canStand(floor, bx, bz, rad)) { const n = nearest(floor, bx, bz, rad); if (n) [bx, bz] = n; }
  return latticePath(floor, ax, az, bx, bz, rad, 1) || latticePath(floor, ax, az, bx, bz, rad, CELL) || [[bx, bz]];
}
function latticePath(floor, ax, az, bx, bz, rad, st) {
  const W = Math.ceil(floor.w * CELL / st), H = Math.ceil(floor.h * CELL / st), at = (x, z) => clamp(Math.round((z - floor.oz) / st), 0, H - 1) * W + clamp(Math.round((x - floor.ox) / st), 0, W - 1);
  const px = k => floor.ox + k % W * st, pz = k => floor.oz + Math.floor(k / W) * st;
  const open = (floor._open ||= {})[st] ||= new Float32Array(W * H).fill(-1);
  const room = k => { if (open[k] === -1) open[k] = Math.max(0, walkAt(floor, px(k), pz(k))); return open[k]; };
  const from = (x, z) => { let best = -1, bd = Infinity; const c = at(x, z); for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { const k = c + dz * W + dx; if (k < 0 || k >= W * H || room(k) < rad) continue; const d = Math.hypot(px(k) - x, pz(k) - z) + (clearLine(floor, x, z, px(k), pz(k), rad - 0.1) ? 0 : 9); if (d < bd) { bd = d; best = k; } } return best; };
  const s = from(ax, az), g = from(bx, bz); if (s < 0 || g < 0) return null;
  // (Float64: rounded costs made the same step look shorter again and again, and the search never ended)
  const cost = new Float64Array(W * H).fill(Infinity), done = new Uint8Array(W * H), prev = new Int32Array(W * H).fill(-1), heap = [[0, s]]; cost[s] = 0;
  const gx = g % W, gz = Math.floor(g / W);
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
  const push = n => { let i = heap.length; heap.push(n); while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
  while (heap.length) {
    const [, k] = pop(); if (k === g) break;
    const x = k % W, z = Math.floor(k / W);
    if (done[k]) continue; done[k] = 1;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= W || Z >= H) continue;
      const n = Z * W + X, r = room(n); if (r < rad) continue;
      if (dx && dz && (room(z * W + X) < rad || room(Z * W + x) < rad)) continue;
      if (Math.min(r, room(k)) < 0.75 && !clearLine(floor, px(k), pz(k), px(n), pz(n), rad - 0.05)) continue;
      const c = cost[k] + (dx && dz ? 1.4142 : 1) * (1 + 0.5 * Math.max(0, 1.3 - r)); if (c >= cost[n]) continue;
      cost[n] = c; prev[n] = k; push([c + Math.hypot(X - gx, Z - gz), n]);
    }
  }
  if (g !== s && prev[g] < 0) return null;
  const pts = [[bx, bz]]; for (let k = g; k !== s; k = prev[k]) pts.unshift([px(k), pz(k)]);
  const out = []; let cur = [ax, az];
  for (let i = 0; i < pts.length;) { let j = Math.min(pts.length - 1, i + 40); while (j > i && !clearLine(floor, cur[0], cur[1], pts[j][0], pts[j][1], rad - 0.05)) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
  return out;
}
/** The nearest spot a body can stand, looking outward in rings. */
export function nearest(floor, x, z, rad = 0.4, max = 12) {
  if (canStand(floor, x, z, rad)) return [x, z];
  for (let r = 0.5; r <= max; r += 0.5) { const n = Math.ceil(r * 8); for (let i = 0; i < n; i++) { const a = i / n * TAU, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (canStand(floor, X, Z, rad)) return [X, Z]; } }
  return null;
}
// Everywhere feet can go from the entrance (1 = reachable), on the CELL grid.
export function reach(floor, rad = 0.45) {
  const { w, h, walk } = floor, seen = new Uint8Array(w * h), q = [Math.round((floor.start[1] - floor.oz) / CELL) * w + Math.round((floor.start[0] - floor.ox) / CELL)];
  seen[q[0]] = 1;
  while (q.length) { const k = q.pop(); for (const n of [k - 1, k + 1, k - w, k + w]) if (n >= 0 && n < w * h && !seen[n] && walk[n] >= rad) { seen[n] = 1; q.push(n); } }
  return seen;
}
export const reached = (floor, seen, x, z) => { const i = Math.round((x - floor.ox) / CELL), j = Math.round((z - floor.oz) / CELL); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (seen[(j + b) * floor.w + i + a]) return true; return false; };
export function connected(floor) { const s = reach(floor); return [...floor.rooms.map(r => [r.px ?? r.cx, r.pz ?? r.cz]), floor.exit, ...floor.chests.map(c => [c.x, c.z]), ...(floor.spots || []).map(c => [c.x, c.z])].every(p => reached(floor, s, ...p)); }

/** The furnished place as feet find it: every monster can be got at, every bridge walked from both sides, and no hall is so full that one
 *  goes round by another. A set piece now and then stands where it should not; the caller then lays the place out anew. */
export function passable(floor, spawns = []) {
  const s = reach(floor); if (!connected(floor) || !spawns.every(m => reached(floor, s, m.x, m.z))) return false;
  for (const b of floor.bridges) { const E = landings(floor, b); if (!E) return false;
    for (const [p, q] of [E, [E[1], E[0]]]) { let [x, z] = p, g = 9; for (let i = 0; i < 400 && (g = Math.hypot(q[0] - x, q[1] - z)) > 0.6; i++) [x, z] = slide(floor, x, z, (q[0] - x) / g * 0.1, (q[1] - z) / g * 0.1) || [x, z]; if (g > 0.6) return false; } }
  for (const l of floor.links) { const u = nearest(floor, ...l.pts[0], 0.45, 6), w = nearest(floor, ...l.pts.at(-1), 0.45, 6); if (!u || !w) return false;
    let len = 0, go = 0, at = u; const way = findPath(floor, ...u, ...w); if (way.length === 1 && !clearLine(floor, ...u, ...w, 0.35)) return false;
    l.pts.forEach((p, i) => { if (i) len += Math.hypot(p[0] - l.pts[i - 1][0], p[1] - l.pts[i - 1][1]); }); for (const n of way) { go += Math.hypot(n[0] - at[0], n[1] - at[1]); at = n; } if (go > len * 1.5 + 12) return false; }
  return true;
}

/** Something solid put down after the layout was made (a quest object). */
export function addSolid(floor, s) {
  (floor.solids ||= []).push(s); floor._open = null;
  const R = s.r + 3, i0 = Math.max(0, Math.floor((s.x - R - floor.ox) / CELL)), i1 = Math.min(floor.w - 1, Math.ceil((s.x + R - floor.ox) / CELL)), j0 = Math.max(0, Math.floor((s.z - R - floor.oz) / CELL)), j1 = Math.min(floor.h - 1, Math.ceil((s.z + R - floor.oz) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * floor.w + i, d = Math.hypot(floor.ox + i * CELL - s.x, floor.oz + j * CELL - s.z) - s.r; if (d < floor.walk[k]) floor.walk[k] = d; }
}

/** The mouth of a hall where it comes into a room: { x, z, rot (the way in), w, boss, room }, at its narrowest, or null. */
export function doorOf(floor, link, room) {
  const p = link.b === room.i ? link.pts : [...link.pts].reverse(); let best = null, bs = 1e9;
  for (let i = p.length - 1; i > 0; i--) { const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (let t = 0; t < L; t += 0.25) { const x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - room.cx, z - room.cz); if (d < room.r * 0.75 || d > room.r + 6 || pitAt(floor, x, z) < 2.4) continue; const s = rockAt(floor, x, z) + 0.14 * Math.abs(d - room.r - 0.5); if (s < bs) { bs = s; best = [x, z, dx, dz]; } } }
  if (!best) return null; let [x, z, dx, dz] = best, w = 99, got = null;
  for (let t = 0; t < 3; t++) {      // square to the hall: across from one wall to the other the shortest way
    let bw = 1e9, ba = 0, bm = 0; const a0 = Math.atan2(dx, dz); for (let q = -4; q <= 4; q++) { const a = a0 + q * 0.12, nx = Math.cos(a), nz = -Math.sin(a), go = s => { let u = 0; while (u < 6 && rockAt(floor, x + nx * u * s, z + nz * u * s) > 0) u += 0.1; return u; }, l = go(-1), g = go(1); if (l + g < bw) { bw = l + g; ba = a; bm = (g - l) / 2; } }
    x += Math.cos(ba) * bm; z -= Math.sin(ba) * bm; dx = Math.sin(ba); dz = Math.cos(ba); if (bw < w) { w = bw; got = [x, z, dx, dz]; }
  }
  [x, z, dx, dz] = got; return w > 2.2 && w < 9 ? { x, z, rot: Math.atan2(dx, dz), w, boss: room.type === 'boss', room } : null;
}

/** n places to put things (quest objects, packs, chests): standable, reachable, apart from each other and from what
 *  is there already. opts: { rooms: filter(room), clear (m of free ground, 1.2), apart (6), seed, off: keep off the middle (0..1 of r) }.
 *  Deterministic. Returns fewer only if the dungeon is full. Marks them busy. */
export function pickSpots(floor, n, { rooms = () => true, clear = 1.2, apart = 6, seed = 1, off = 0, busy = true } = {}) {
  const r = rng((floor.seed * 7919 + seed * 104729) | 0), pool = floor.rooms.filter(rooms), out = [], seen = floor._reach ||= reach(floor);
  if (!pool.length) return out;
  for (let gap = apart; out.length < n && gap >= 1; gap *= 0.7) for (let t = 0; t < 260 && out.length < n; t++) {
    const rm = pool[(out.length + (t % 7 === 6 ? r.int(0, pool.length - 1) : 0)) % pool.length], a = r() * TAU, d = Math.sqrt(lerp(off * off, 1, r())) * rm.r * 0.92, x = rm.cx + Math.cos(a) * d, z = rm.cz + Math.sin(a) * d;
    if (walkAt(floor, x, z) < clear || bridgeAt(floor, x, z, 1) || !reached(floor, seen, x, z)) continue;
    if (out.some(p => Math.hypot(p.x - x, p.z - z) < gap) || floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + clear)) continue;
    out.push({ x, z, room: rm.i });
  }
  if (busy) for (const p of out) floor.busy.push([p.x, p.z, clear]);
  return out;
}

// ------------------------------------------------------------------ making one
export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l, 0, 1) : 0;
  const u = x - a[0] - dx * t, v = z - a[1] - dz * t; return Math.sqrt(u * u + v * v);      // (sqrt is exact in every browser, hypot is not, and slow)
}
// Value noise on whole numbers only, so every browser agrees.
function noise(seed) {
  const g = new Float32Array(4096), r = rng(seed); for (let i = 0; i < 4096; i++) g[i] = r() * 2 - 1;
  const at = (i, j) => g[((i & 63) + (j & 63) * 64)];
  const one = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  return (x, z) => one(x, z) * 0.62 + one(x * 2.13 + 17.3, z * 2.13 + 5.1) * 0.28 + one(x * 4.31 + 3.7, z * 4.31 + 31.9) * 0.1;
}
// Turn any field with the right zero line into true distances (fast sweeping), keeping the zero line smooth.
export function redistance(f, w, h) {
  const d = new Float32Array(w * h).fill(FAR), fixed = new Uint8Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i, v = f[k], up = v >= 0;
    if (f[k - 1] >= 0 === up && f[k + 1] >= 0 === up && f[k - w] >= 0 === up && f[k + w] >= 0 === up) continue;
    let ix = FAR, iz = FAR;                                      // how far to the crossing along each axis
    for (const n of [k - 1, k + 1]) if ((f[n] >= 0) !== (v >= 0)) ix = Math.min(ix, Math.abs(v / (v - f[n])));
    for (const n of [k - w, k + w]) if ((f[n] >= 0) !== (v >= 0)) iz = Math.min(iz, Math.abs(v / (v - f[n])));
    d[k] = CELL * (ix < 1e-6 || iz < 1e-6 ? 0 : 1 / Math.sqrt(1 / (ix * ix) + 1 / (iz * iz))); fixed[k] = 1;
  }
  const relax = k => { if (fixed[k]) return; const l = d[k - 1], q = d[k + 1], u = d[k - w], o = d[k + w], a = l < q ? l : q, b = u < o ? u : o; if ((a < b ? a : b) >= d[k]) return;      /* (it can only come out further than the nearer neighbour) */ const t = Math.abs(a - b) >= CELL ? Math.min(a, b) + CELL : (a + b + Math.sqrt(2 * CELL * CELL - (a - b) * (a - b))) / 2; if (t < d[k]) d[k] = t; };
  for (let p = 0; p < 2; p++) {
    for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) relax(j * w + i);
    for (let j = 1; j < h - 1; j++) for (let i = w - 2; i > 0; i--) relax(j * w + i);
    for (let j = h - 2; j > 0; j--) for (let i = 1; i < w - 1; i++) relax(j * w + i);
    for (let j = h - 2; j > 0; j--) for (let i = w - 2; i > 0; i--) relax(j * w + i);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i, e = i === 0 || j === 0 || i === w - 1 || j === h - 1; if (e) d[k] = Math.abs(d[clamp(j, 1, h - 2) * w + clamp(i, 1, w - 2)]) + CELL; if (f[k] < 0) d[k] = -d[k]; }
  return d;
}

// A room's outline as a signed distance (- inside), around its own middle. Shapes a cave or a building would have.
const SHAPES = {
  blob(r, R) {
    const n = r.int(4, 6), a0 = r() * TAU, lobes = [[0, 0, R * 0.62]];
    for (let i = 0; i < n; i++) { const a = a0 + (i + (r() - 0.5) * 0.7) / n * TAU, q = R * (0.32 + r() * 0.2); lobes.push([Math.cos(a) * (R - q), Math.sin(a) * (R - q), q]); }
    return (x, z) => { let d = FAR; for (const [cx, cz, q] of lobes) d = smin(d, Math.hypot(x - cx, z - cz) - q, 1.8); return d; };
  },
  bean(r, R) { const a = r() * TAU, b = 0.7 + r() * 0.5, q = R * 0.52, p = [-1, 0, 1].map(k => { const t = a + k * b; return [Math.cos(t) * R * 0.75 - Math.cos(a) * R * 0.45, Math.sin(t) * R * 0.75 - Math.sin(a) * R * 0.45]; }); return (x, z) => smin(segDist(x, z, p[0], p[1]), segDist(x, z, p[1], p[2]), 1.5) - q; },
  arena(r, R) { const n = r.int(5, 8), a0 = r() * TAU, apse = Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU; return [Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, R * 0.24]; }); return (x, z) => { let d = Math.hypot(x, z) - R * 0.86; for (const [cx, cz, q] of apse) d = smin(d, Math.hypot(x - cx, z - cz) - q, 1.2); return d; }; },
  ngon(r, R, n = r.pick([5, 6, 8])) { const a0 = r() * TAU, ap = R * Math.cos(Math.PI / n); return (x, z) => { let d = -FAR; for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; d = Math.max(d, x * Math.cos(a) + z * Math.sin(a) - ap); } return d; }; },
  hall(r, R) { const a = r() * TAU, c = Math.cos(a), s = Math.sin(a), hx = R * (0.78 + r() * 0.12), hz = R * (0.5 + r() * 0.14), q = 1 + r() * 2, niches = r() < 0.6; return (x, z) => { const u = x * c + z * s, v = -x * s + z * c, dx = Math.abs(u) - hx + q, dz = Math.abs(v) - hz + q; let d = Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0) - q; if (niches) for (const k of [-0.5, 0.5]) d = Math.min(d, Math.hypot(u - k * hx, Math.abs(v) - hz) - R * 0.17); return d; }; },
  cross(r, R) { const a = r() * TAU, c = Math.cos(a), s = Math.sin(a), t = R * (0.36 + r() * 0.1), L = R * 0.92; const bar = (u, v) => Math.max(Math.abs(u) - L, Math.abs(v) - t); return (x, z) => { const u = x * c + z * s, v = -x * s + z * c; return Math.min(bar(u, v), bar(v, u), Math.hypot(u, v) - R * 0.6); }; },
};
const STYLE = { cave: { shapes: ['blob', 'blob', 'bean'], boss: 'arena', wobble: 1.15, k: 1.6 }, mixed: { shapes: ['blob', 'ngon', 'hall', 'bean'], boss: 'arena', wobble: 0.6, k: 1 }, built: { shapes: ['hall', 'ngon', 'cross'], boss: 'ngon', wobble: 0, k: 0 } };

// plan: [{ type: 'start' | 'den' | 'lair' | 'gulf' | 'boss', act }] in walking order, then { type: 'side', act } rooms that hang off
// rooms of the same act. Radii in metres; the boss room is always the biggest by a clear margin.
const RADIUS = { start: [7, 8], den: [6.5, 11.3], side: [5.2, 8.5], gulf: [12, 14], lair: [10, 11.5], boss: [16, 18] };
export function generateCave(seed = 1, spec = {}, plan = DEFAULT_PLAN) {
  for (let k = 0; k < 60; k++) { const f = attempt(seed, k, spec, plan); if (f) return f; }
  throw new Error('no dungeon for seed ' + seed);
}
export const DEFAULT_PLAN = [{ type: 'start', act: 0 }, { type: 'den', act: 0 }, { type: 'lair', act: 0 }, { type: 'den', act: 1 }, { type: 'lair', act: 1 }, { type: 'den', act: 2 }, { type: 'boss', act: 2 }, { type: 'side', act: 0 }, { type: 'side', act: 1 }, { type: 'side', act: 2 }];

function attempt(seed, k, spec, plan) {
  const r = rng((Math.imul(seed | 0, 2654435761) ^ (k * 7919 + 13)) | 0), st = { ...STYLE[spec.style || 'cave'], ...(spec.shape || {}) }, scale = spec.scale || 1;
  // ---- where the rooms go: a walk for the main way, side rooms off it
  const nodes = [], links = [], gap = spec.gap || [5, 12];
  const size = t => { const [a, b] = (spec.radius || {})[t] || RADIUS[t]; return (a + r() * (b - a)) * scale; };
  const fits = (x, z, R, skip) => nodes.every(n => n === skip || Math.hypot(n.cx - x, n.cz - z) > n.r + R + 4.2);
  let head = r() * TAU;
  const add = (p, from, straight) => {
    const R = size(p.type);
    if (!from) { nodes.push({ ...p, cx: 0, cz: 0, r: R, dir: head }); return nodes.at(-1); }
    for (let t = 0; t < 50; t++) {
      const wide = p.type === 'side' ? Math.PI : straight || p.type === 'gulf' ? 0.45 : 1.25 + t * 0.02, base = p.type === 'side' ? from.dir + Math.PI / 2 * (r() < 0.5 ? -1 : 1) : head;
      const a = base + (r() - 0.5) * 2 * (p.type === 'side' ? 0.9 : wide), d = from.r + R + gap[0] + r() * (gap[1] - gap[0]), x = from.cx + Math.cos(a) * d, z = from.cz + Math.sin(a) * d;
      if (from.type === 'gulf' && p.type === 'side') break;
      if (!fits(x, z, R, from)) continue;
      const n = { ...p, cx: x, cz: z, r: R, dir: a }; nodes.push(n); links.push({ a: from, b: n }); return n;
    }
    return null;
  };
  let prev = null;
  for (const p of plan.filter(p => p.type !== 'side')) { const n = add(p, prev, prev?.type === 'gulf'); if (!n) return null; prev = n; head = n.dir; }
  const main = [...nodes];
  for (const p of plan.filter(p => p.type === 'side')) {
    const hosts = main.filter(n => n.act === p.act && n.type !== 'boss' && n.type !== 'gulf').sort((a, b) => (a.kids || 0) - (b.kids || 0) || a.cx - b.cx); let n = null;
    for (const h of hosts) if ((n = add(p, h))) { h.kids = (h.kids || 0) + 1; break; }
    if (!n) return null;
  }
  // a loop or two: a second way between rooms of one act that lie close, never past a boss into the next act
  let loops = spec.loops ?? 2;
  for (const a of nodes) for (const b of nodes) {
    if (!loops || a === b || a.act !== b.act || a.type === 'boss' || b.type === 'boss' || a.type === 'gulf' || b.type === 'gulf' || links.some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a))) continue;
    const d = Math.hypot(a.cx - b.cx, a.cz - b.cz) - a.r - b.r; if (d > 26) continue;
    if (nodes.some(n => n !== a && n !== b && segDist(n.cx, n.cz, [a.cx, a.cz], [b.cx, b.cz]) < n.r + 3)) continue;
    links.push({ a, b, loop: true }); loops--;
  }
  // ---- the grid
  const M = 9, x0 = Math.min(...nodes.map(n => n.cx - n.r)) - M, z0 = Math.min(...nodes.map(n => n.cz - n.r)) - M, x1 = Math.max(...nodes.map(n => n.cx + n.r)) + M, z1 = Math.max(...nodes.map(n => n.cz + n.r)) + M;
  if (x1 - x0 > 260 || z1 - z0 > 260) return null;
  const sx = -Math.round((x0 + x1) / 2), sz = -Math.round((z0 + z1) / 2);       // the dungeon lies round (0, 0)
  for (const n of nodes) { n.cx += sx; n.cz += sz; }
  const ox = Math.floor(x0 + sx), oz = Math.floor(z0 + sz), w = Math.ceil((x1 - x0) / CELL) + 3, h = Math.ceil((z1 - z0) / CELL) + 3;
  const d = new Float32Array(w * h).fill(FAR), spine = new Float32Array(w * h).fill(FAR), pitRaw = new Float32Array(w * h).fill(FAR);
  const paint = (f, bx0, bz0, bx1, bz1, fn, k) => { const i0 = clamp(Math.floor((bx0 - ox) / CELL), 0, w - 1), i1 = clamp(Math.ceil((bx1 - ox) / CELL), 0, w - 1), j0 = clamp(Math.floor((bz0 - oz) / CELL), 0, h - 1), j1 = clamp(Math.ceil((bz1 - oz) / CELL), 0, h - 1); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * w + i; f[q] = smin(f[q], fn(ox + i * CELL, oz + j * CELL), k); } };
  for (const n of nodes) {
    const kind = n.type === 'boss' ? st.boss : n.type === 'gulf' ? (spec.style === 'built' ? 'ngon' : 'blob') : r.pick(st.shapes), fn = SHAPES[kind](r, n.r); n.shape = kind; n.tall = n.type === 'boss' ? 9 : n.type === 'gulf' ? 7 : 1.5 + n.r * 0.35;
    paint(d, n.cx - n.r - 5, n.cz - n.r - 5, n.cx + n.r + 5, n.cz + n.r + 5, (x, z) => fn(x - n.cx, z - n.cz), st.k);
    const core = n.r * (n.type === 'boss' ? 0.7 : 0.45); paint(spine, n.cx - core - 2, n.cz - core - 2, n.cx + core + 2, n.cz + core + 2, (x, z) => Math.hypot(x - n.cx, z - n.cz) - core, 0);
  }
  // tunnels: from port to port with a bend or two, wider here and narrower there
  const wide = spec.tunnel || [1.7, 2.9];
  const pitted = nodes.filter(n => n.type === 'gulf');
  const port = (n, to) => { if (n.type !== 'gulf') return [n.cx, n.cz]; const s = Math.sign((to.cx - n.cx) * Math.cos(n.dir) + (to.cz - n.cz) * Math.sin(n.dir)) || 1; return [n.cx + Math.cos(n.dir) * n.r * 0.74 * s, n.cz + Math.sin(n.dir) * n.r * 0.74 * s]; };
  for (const l of links) {
    const a = port(l.a, l.b), b = port(l.b, l.a), dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len, bend = spec.style === 'built' ? 0 : Math.min(5, len * 0.16), n = Math.max(2, Math.round(len / 6)), pts = [a];
    for (let i = 1; i < n; i++) { const t = i / n, off = (r() - 0.5) * 2 * bend * Math.sin(t * Math.PI); pts.push([a[0] + dx * t + nx * off, a[1] + dz * t + nz * off]); }
    pts.push(b); l.pts = pts; const rad = pts.map(() => wide[0] + r() * (wide[1] - wide[0]));
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], R = Math.max(rad[i], rad[i + 1]) + 4; const box = [Math.min(p[0], q[0]) - R, Math.min(p[1], q[1]) - R, Math.max(p[0], q[0]) + R, Math.max(p[1], q[1]) + R];
      const qx = q[0] - p[0], qz = q[1] - p[1], ql = qx * qx + qz * qz;
      paint(d, ...box, (x, z) => { const t = clamp(((x - p[0]) * qx + (z - p[1]) * qz) / ql, 0, 1); return Math.hypot(x - p[0] - qx * t, z - p[1] - qz * t) - lerp(rad[i], rad[i + 1], t); }, st.k * 0.7);
      paint(spine, ...box, (x, z) => segDist(x, z, p, q) - 1.55, 0); }
    l.w = Math.min(...rad) * 2;
  }
  // rough the walls up, but never so far that the way closes
  const nz = noise((seed * 31 + 7) | 0), wob = spec.wobble ?? st.wobble;
  const raw = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, x = ox + i * CELL, z = oz + j * CELL; let v = d[q]; if (wob && v < 6 && v > -6) v += nz(x / 7, z / 7) * wob * 1.5; raw[q] = -Math.min(v, spine[q]); }
  let rock = redistance(raw, w, h);
  // ---- pits: a gulf room is split across the way by one; other rooms may have pools off to a side
  const bridges = [], pools = [], pit = spec.pit;
  if (pit) {
    for (const n of pitted) {
      const c = Math.cos(n.dir), s = Math.sin(n.dir), half = (pit.width || [6, 9])[0] / 2 + r() * ((pit.width || [6, 9])[1] - (pit.width || [6, 9])[0]) / 2, L = n.r + 6; n.gulf = { half, dir: n.dir };
      paint(pitRaw, n.cx - L, n.cz - L, n.cx + L, n.cz + L, (x, z) => { const u = (x - n.cx) * c + (z - n.cz) * s, v = -(x - n.cx) * s + (z - n.cz) * c; return Math.abs(u + nz(v / 6 + n.cx, 4.2) * 1.8) - half - nz(x / 5, z / 5) * 0.8; }, 0);
      const kinds = pit.bridges || ['solid'], span = half + 2.6;
      kinds.forEach((kind, i) => { const v = kinds.length === 1 ? (r() - 0.5) * n.r * 0.5 : (i - (kinds.length - 1) / 2) * n.r * 0.85 + (r() - 0.5) * 1.5; const at = (u, t) => [n.cx + u * c - t * s, n.cz + u * s + t * c], skew = (r() - 0.5) * 2.5; bridges.push({ a: at(-span, v - skew), b: at(span, v + skew), w: kind === 'clear' ? 2.6 : 2.4, kind, room: n }); });
    }
    if (pit.pools) for (const n of nodes) {
      if (n.type === 'gulf' || n.type === 'start' || r() > pit.pools) continue;
      let a = r() * TAU; if (n.type === 'boss' && pit.away != null && Math.cos(a - pit.away) > -0.1) a += Math.PI; /* (pit.away: the side of the boss room that has none) */ const q = n.r * (0.16 + r() * 0.12), e = n.r * (n.type === 'boss' ? 0.72 : 0.62); pools.push({ x: n.cx + Math.cos(a) * e, z: n.cz + Math.sin(a) * e, r: q });
      const p = pools.at(-1); paint(pitRaw, p.x - q - 3, p.z - q - 3, p.x + q + 3, p.z + q + 3, (x, z) => Math.hypot(x - p.x, z - p.z) - q - nz(x / 3, z / 3) * 0.9, 1);
    }
    // a ring of it along the boss room's walls (pit.moat: how wide, in metres; the doors stay dry)
    if (pit.moat) for (const n of nodes) if (n.type === 'boss') { const R = n.r + 1.5; paint(pitRaw, n.cx - R, n.cz - R, n.cx + R, n.cz + R, (x, z) => Math.hypot(x - n.cx, z - n.cz) > R ? FAR : sample({ w, h, ox, oz }, rock, x, z) - pit.moat * (1 + nz(x / 6 + 40, z / 6) * 0.9), 0); }
  }
  // the way itself stays dry, except across a gulf
  if (pit) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i, x = ox + i * CELL, z = oz + j * CELL; if (pitRaw[q] > 3 || pitted.some(n => Math.hypot(x - n.cx, z - n.cz) < n.r + 2)) continue; for (const l of links) for (let m = 0; m < l.pts.length - 1; m++) pitRaw[q] = Math.max(pitRaw[q], 1.9 - segDist(x, z, l.pts[m], l.pts[m + 1])); }
  let any = false; for (let q = 0; q < w * h; q++) if (pitRaw[q] < 0) { any = true; break; }
  const pitF = any ? redistance(pitRaw, w, h) : new Float32Array(w * h).fill(FAR);
  const walk = new Float32Array(w * h);
  const remix = () => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; let v = pitF[q]; if (v < 4) for (const b of bridges) v = Math.max(v, b.w / 2 - segDist(ox + i * CELL, oz + j * CELL, b.a, b.b)); walk[q] = Math.min(rock[q], v); } };
  remix();
  const floor = { cave: true, seed, id: spec.id || null, cell: CELL, w, h, ox, oz, rock, pit: pitF, walk, surf: null, surface: null, pitKind: any ? pit.kind || 'chasm' : null, wallH: spec.wallH || 4.2, style: spec.style || 'cave', bridges, solids: [], busy: [], props: [], lights: [], spots: [], spawns: [], chests: [] };
  // ---- the rooms, the boss's last
  const order = [...nodes.filter(n => n.type !== 'boss'), ...nodes.filter(n => n.type === 'boss')];
  order.forEach((n, i) => { n.i = i; });
  floor.rooms = order.map(n => { const o = { i: n.i, type: n.type, act: n.act, cx: n.cx, cz: n.cz, r: n.r, shape: n.shape, tall: n.tall, dir: n.dir, area: 0 }; if (n.type === 'gulf') { [o.px, o.pz] = port(n, { cx: n.cx - Math.cos(n.dir), cz: n.cz - Math.sin(n.dir) }); o.gulf = n.gulf; } return o; });
  floor.links = links.map(l => ({ a: l.a.i, b: l.b.i, pts: l.pts, w: l.w, loop: !!l.loop }));
  for (const b of bridges) b.room = b.room.i;
  const S = floor.rooms[0]; floor.start = [S.cx, S.cz];
  // no pockets nobody can reach: they turn to rock
  const seen = reach(floor, 0.45); let changed = false;
  { const open = new Uint8Array(w * h), q = []; for (let i = 0; i < w * h; i++) if (seen[i]) { open[i] = 1; q.push(i); } while (q.length) { const c = q.pop(); for (const n of [c - 1, c + 1, c - w, c + w]) if (!open[n] && rock[n] > 0) { open[n] = 1; q.push(n); } } for (let i = 0; i < w * h; i++) if (rock[i] > 0 && !open[i]) { raw[i] = -0.5; changed = true; } }
  if (changed) { floor.rock = rock = redistance(raw, w, h); remix(); }
  // how big each room really is
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (rock[j * w + i] > 0) { const x = ox + i * CELL, z = oz + j * CELL; for (const n of floor.rooms) if (Math.hypot(x - n.cx, z - n.cz) < n.r + 1) { n.area += CELL * CELL; break; } }
  const boss = floor.rooms.at(-1); if (floor.rooms.some(n => n !== boss && n.area * 1.25 > boss.area)) return null;
  // the way out: at the back of the boss room, away from the door
  const door = links.find(l => l.b.i === boss.i), back = Math.atan2(boss.cz - door.a.cz, boss.cx - door.a.cx); floor.exit = null;
  for (let q = 0.8; q > 0 && !floor.exit; q -= 0.05) { const x = boss.cx + Math.cos(back) * boss.r * q, z = boss.cz + Math.sin(back) * boss.r * q; if (walkAt(floor, x, z) > 1.6) floor.exit = [x, z]; }
  if (!floor.exit) return null;
  floor.stairs = floor.exit; floor.face = Math.atan2(links[0].pts[1][0] - S.cx, links[0].pts[1][1] - S.cz);
  // the portal home stands behind you as you arrive
  { const a = floor.face + Math.PI; floor.portal = nearest(floor, S.cx + Math.sin(a) * 3.6, S.cz + Math.cos(a) * 3.6, 0.9) || [S.cx, S.cz]; }
  // ---- special ground: patches, never at the door or on a bridge
  if (spec.surface) {
    const sf = floor.surf = new Float32Array(w * h).fill(-FAR), n2 = noise((seed * 131 + 77) | 0), share = spec.surface.share ?? 0.3; floor.surface = { ...spec.surface };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = j * w + i; if (rock[q] <= -1) continue; const x = ox + i * CELL, z = oz + j * CELL; sf[q] = Math.min((n2(x / 11, z / 11) - lerp(0.42, -0.35, share)) * 9, Math.hypot(x - S.cx, z - S.cz) - 6, pitF[q] - 0.4, spec.surface.clear ? Math.hypot(x - boss.cx, z - boss.cz) - boss.r * spec.surface.clear : 40); }
  }
  // the feet of the two arches (js/cave-bits.js) stand in one's way
  { const foot = ([x, z], face, list) => { const c = Math.cos(face), n = Math.sin(face); for (const [u, v, q] of list) addSolid(floor, { x: x + c * u + n * v, z: z - n * u + c * v, r: q }); }; foot(floor.portal, floor.face, [[-1.42, 0, 0.3], [1.42, 0, 0.3]]); foot(floor.exit, Math.atan2(boss.cx - floor.exit[0], boss.cz - floor.exit[1]), [[-1.75, -0.35, 0.42], [1.75, -0.35, 0.42], [0, -1.9, 1]]); }
  floor.busy.push([...floor.start, 3], [...floor.portal, 1.6], [...floor.exit, 2.6]);
  for (const b of bridges) for (const e of [b.a, b.b]) floor.busy.push([e[0], e[1], 1.8]);
  // a bridge into bare rock, or a boss room that is not the greatest by far: another try
  if (floor.rooms.some(n => n !== boss && n.r * 1.2 > boss.r)) return null;
  if (!bridges.every(b => landings(floor, b))) return null;
  return connected(floor) ? floor : null;
}

/** Two props can stand so close that a corner behind them is shut off. Takes away the smallest one in the way, until no such corner of
 *  a square metre or more is left. What a camera or a story counts on (floor.screens, prop.key) stays where it is. */
function unseal(floor, before, bare) {
  const { w, h, walk } = floor, gone = new Set(), kept = new Set(floor.props.flatMap((p, i) => p.key || floor.screens?.some(q => q.x === p.x && q.z === p.z) ? [i] : []));
  const done = new Uint8Array(w * h);                                    // corners nothing could be done about
  for (let round = 0; round < 12; round++) {
    const now = reach(floor), seen = new Uint8Array(w * h); let corner = null;
    for (let k = 0; k < w * h && !corner; k++) {
      if (!before[k] || now[k] || seen[k] || done[k] || walk[k] <= 0.6) continue;
      const q = [k]; seen[k] = 1; for (let i = 0; i < q.length; i++) for (const n of [q[i] - 1, q[i] + 1, q[i] - w, q[i] + w]) if (n >= 0 && n < w * h && !seen[n] && !now[n] && walk[n] >= 0.45) { seen[n] = 1; q.push(n); }
      if (q.length * CELL * CELL >= 1) corner = q;
    }
    if (!corner) break;
    const inside = new Set(corner), best = new Map();                    // prop -> how much of a wall it is between the corner and the rest
    floor.solids.forEach((o, i) => {
      if (i < bare.solids || o.prop == null || kept.has(o.prop)) return;
      const R = Math.ceil((o.r + 1.6) / CELL), ci = Math.round((o.x - floor.ox) / CELL), cj = Math.round((o.z - floor.oz) / CELL); let a = 9, b = 9;
      for (let j = Math.max(0, cj - R); j <= Math.min(h - 1, cj + R); j++) for (let x = Math.max(0, ci - R); x <= Math.min(w - 1, ci + R); x++) {
        const k = j * w + x, d = Math.hypot(floor.ox + x * CELL - o.x, floor.oz + j * CELL - o.z) - o.r; if (inside.has(k)) a = Math.min(a, d); else if (now[k]) b = Math.min(b, d);
      }
      if (a < 9 && b < 9) { const c = a + b + o.r * 0.5; if (c < (best.get(o.prop) ?? 99)) best.set(o.prop, c); }
    });
    const out = [...best].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0];
    if (!out) { for (const k of corner) done[k] = 1; continue; }
    gone.add(out[0]);
    const again = floor.solids.splice(bare.solids).filter(o => o.prop !== out[0]); walk.set(bare.walk); for (const o of again) addSolid(floor, o);
  }
  if (gone.size) {
    const at = []; let n = 0; floor.props.forEach((p, i) => { at[i] = gone.has(i) ? -1 : n++; }); floor.props = floor.props.filter((p, i) => !gone.has(i));
    for (const o of floor.solids) if (o.prop != null) o.prop = at[o.prop];
  }
  floor._reach = null; floor._open = null; return gone.size;
}

// ------------------------------------------------------------------ dressing: props and lights, from the spec's tables
//   spec.props  [{ name, r, where, per, s: [min, max], rooms: ['den', ...], acts: [0, ...], cluster, face }]
//     r      what stops feet, in metres at scale 1 (0: walk through it)      per   how many on 100 m2 of floor
//     where  'wall' (its back to the rock), 'floor' (anywhere but the middle of the way), 'edge' (along a pit), 'tunnel'
//     cluster  how many stand together (default 1)      tries  look this hard, and until it stands (else 40 looks each, and a blocked spot counts)
//     row  the cluster is a straight line, this many metres apart; on the floor all rows of a room run its way (across: square to it)
//   spec.lights { every, y, out, colors: [..], name }     lamps along the walls, one each `every` metres
// Boss rooms keep their middle clear. Whatever would close the way is taken out again.
export function dressCave(floor, spec) {
  const r = rng((floor.seed * 17 + 23) | 0), boss = floor.rooms.at(-1), seenBefore = reach(floor), bare = { walk: floor.walk.slice(), solids: floor.solids.length };
  const free = (x, z, R) => { for (const b of floor.busy) { const u = b[0] - x, v = b[1] - z, q = b[2] + R; if (q > 0 && u * u + v * v < q * q) return false; } return true; };
  const L = spec.lights;
  if (L) {
    const at = [];
    for (let j = 2; j < floor.h - 2; j++) for (let i = 2; i < floor.w - 2; i++) { const v = floor.rock[j * floor.w + i]; if (v > 0.35 && v < 0.85) at.push(j * floor.w + i); }
    for (let n = at.length - 1; n > 0; n--) { const m = r.int(0, n);[at[n], at[m]] = [at[m], at[n]]; }
    const every = L.every || 9;
    for (const k of at) {
      const x = floor.ox + (k % floor.w) * CELL, z = floor.oz + Math.floor(k / floor.w) * CELL; if (pitAt(floor, x, z) < 0.8 || floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < every)) continue;
      const [gx, gz] = gradient(floor, floor.rock, x, z), d = rockAt(floor, x, z), wx = x - gx * d, wz = z - gz * d;
      floor.lights.push({ x: wx + gx * (L.out ?? 0.3), z: wz + gz * (L.out ?? 0.3), y: L.y ?? 2.2, nx: gx, nz: gz, rot: Math.atan2(gx, gz), color: r.pick(L.colors || ['#ffb060']), name: L.name || 'lamp', seed: Math.round(r() * 1000) });
      if ((L.r || 0) > 0) { const q = floor.lights.at(-1); addSolid(floor, { x: q.x, z: q.z, r: L.r, light: true }); floor.busy.push([q.x, q.z, L.r]); }
    }
  }
  // set pieces a dungeon stands in its own rooms before the table is dealt out (it may rename or recolour floor.lights too):
  // spec.place(floor, r, free, put): free(x, z, R) asks for room, and it stands them there with put(name, x, z, { r, rot, s, space })
  // or returns them as [{ name, x, z, rot, s, r, space }]. Called once: it may move the ground about.
  const put = (name, x, z, { r: R = 0, rot = 0, s = 1, space = 0 } = {}) => { floor.props.push({ name, x, z, rot, s, r: R * s, v: r.int(0, 999) }); if (R) addSolid(floor, { x, z, r: R * s, prop: floor.props.length - 1 }); if (R || space) floor.busy.push([x, z, Math.max(R * s, space)]); };
  const more = spec.place?.(floor, r, free, put) || []; if (floor.moved) Object.assign(bare, floor.moved);      // (place moved the ground: what unseal goes back to is the new one)
  for (const p of more) {
    floor.props.push({ rot: 0, s: 1, r: 0, v: 0, ...p }); if (p.r > 0) addSolid(floor, { x: p.x, z: p.z, r: p.r, prop: floor.props.length - 1 });
    floor.busy.push([p.x, p.z, p.space ?? p.r ?? 0.3]);
  }
  spec.dress?.(floor, { r, free });                                   // a dungeon's own set pieces, before the tables: it may addSolid and mark busy
  const typeOf = (x, z) => { const n = roomAt(floor, x, z); return Math.hypot(x - n.cx, z - n.cz) < n.r + 0.5 ? n : null; };
  spec.pieces?.(floor, r);      // what a table cannot say (js/dungeons/grand_closing.js): it adds props, solids and busy ground itself
  const area = floor.rooms.reduce((a, n) => a + n.area, 0);
  for (const P of spec.props || []) {
    let want = Math.round((P.per ?? 1) * area / 100);
    for (let t = 0; t < want * (P.tries || 40) && want > 0; t++) {
      const n0 = P.where === 'tunnel' ? null : r.pick(floor.rooms); let x, z;
      if (n0) { const a = r() * TAU, q = Math.sqrt(r()) * (n0.r + 1); x = n0.cx + Math.cos(a) * q; z = n0.cz + Math.sin(a) * q; }
      else { const l = r.pick(floor.links), m = r.int(0, l.pts.length - 2), u = r(), a = l.pts[m], b = l.pts[m + 1]; x = lerp(a[0], b[0], u) + (r() - 0.5) * l.w; z = lerp(a[1], b[1], u) + (r() - 0.5) * l.w; }
      const s = lerp(...(P.s || [0.85, 1.15]), r()), R = (P.r || 0) * s, inR = typeOf(x, z);
      if (P.rooms && !(inR && P.rooms.includes(inR.type))) continue;
      if (P.acts && !P.acts.includes(roomAt(floor, x, z).act)) continue;
      if (P.where === 'tunnel' && inR) continue;
      let rot = r() * TAU;
      const back = P.where === 'wall' ? (P.gap ?? Math.max(0.35, R * 0.9)) : 0;
      if (P.where === 'wall' || (P.where === 'tunnel' && P.r)) { const d = rockAt(floor, x, z); if (d < 0 || d > 5) continue; const [gx, gz] = gradient(floor, floor.rock, x, z); if (!gx && !gz) continue; const m = back || R + 0.15; x += gx * (m - d); z += gz * (m - d); if (Math.abs(rockAt(floor, x, z) - m) > 0.5) continue; rot = Math.atan2(gx, gz) + (P.face === false ? (r() - 0.5) * 6 : (r() - 0.5) * 0.4); }
      if (P.where === 'edge') { const d = pitAt(floor, x, z); if (d < 0 || d > 3.5) continue; const [gx, gz] = gradient(floor, floor.pit, x, z), m = R + 0.3; x += gx * (m - d); z += gz * (m - d); if (rockAt(floor, x, z) < 0.4) continue; rot = Math.atan2(-gx, -gz); }
      const had = floor.props.length;
      if (P.row && P.where === 'floor' && inR) rot = (inR.i ? -inR.dir : floor.face - Math.PI / 2) + (P.across ? Math.PI / 2 : 0);
      const mine = [];
      for (let c = 0; c < (P.cluster || 1); c++) {
        const u = P.row ? (c - ((P.cluster || 1) - 1) / 2) * P.row : 0, cx = P.row ? x + Math.cos(rot) * u : x + (c ? (r() - 0.5) * 2.4 : 0), cz = P.row ? z - Math.sin(rot) * u : z + (c ? (r() - 0.5) * 2.4 : 0), cs = c && !P.row ? s * (0.5 + r() * 0.4) : s, cR = (P.r || 0) * cs;
        if (P.row && (P.where === 'wall' ? Math.abs(rockAt(floor, cx, cz) - back) > 0.3 : rockAt(floor, cx, cz) < cR + 0.1)) continue;
        if (rockAt(floor, cx, cz) < (P.where === 'wall' ? 0.1 : 0.2) || pitAt(floor, cx, cz) < cR + 0.2 || !free(cx, cz, Math.max(0.25, cR))) continue;
        if (cR > 0 && inR === boss && Math.hypot(cx - boss.cx, cz - boss.cz) < boss.r * 0.62) continue;
        if (cR > 0 && P.where !== 'wall' && floor.links.some(l => l.pts.some((p, i) => i && segDist(cx, cz, l.pts[i - 1], p) < cR + 1.1))) continue;
        floor.props.push({ name: P.name, x: cx, z: cz, rot: c && !P.row ? r() * TAU : rot, s: cs, r: cR, v: r.int(0, 999) });
        if (cR > 0) { addSolid(floor, { x: cx, z: cz, r: cR, prop: floor.props.length - 1 }); }
        if (cR > 0 || P.space) (P.row ? mine : floor.busy).push([cx, cz, Math.max(cR, P.space || 0)]);
      }
      floor.busy.push(...mine);
      if (!P.tries || floor.props.length > had) want--;
    }
  }
  floor.busy = floor.busy.filter(b => !b[3]);      // [x, z, r, true]: kept free of props only, for what a quest puts there later (js/dungeons/ember_warehouse.js)
  // the test: everything that could be walked to before must still be (a square metre here or there behind a prop is fine)
  floor._reach = null; floor._open = null; unseal(floor, seenBefore, bare);
  const now = reach(floor), goals = [...floor.rooms.map(n => [n.px ?? n.cx, n.pz ?? n.cz]), floor.exit, floor.portal];
  let lost = 0, had = 0; for (let k = 0; k < now.length; k++) if (seenBefore[k]) { had++; if (!now[k] && floor.walk[k] > 0.6) lost++; }
  if (lost > had * 0.01 || goals.some(p => !reached(floor, now, ...p))) return false;
  return true;
}

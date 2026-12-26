// Aisle of the Damned: collision and click-to-move path finding for the open places (fields, the town, shop floors,
// cities). Dungeons are tile mazes and have their own (dungeon.js findPath).
//
// Out here the world is "anywhere canStand(x, z) says yes": circles around trees, rocks, fences, and oriented boxes
// around buildings. game.js used to walk the hero straight at the click and slide along whatever was in the way.
// That works around one round thing and wedges the hero for good in any concave corner (two buildings side by side,
// a house and its stall). The QA playtest found a hero standing in such a notch for 80 seconds.
//
// ---------------------------------------------------------------------------------------------------- the API
//
//   outdoorSurface(blockers, halfX, halfZ, radius = 0, opts = {})  ->  free(x, z) with free.clearLine and free.step
//     blockers: an array of
//       circles { x, z, r }                         (trees, rocks, posts; the old and still most common shape)
//       boxes   { x, z, hw, hd, rot = 0 }           (building footprints: half-width on the box's own x, half-depth on
//                                                    its own z, rot in radians, the same sense as three.js rotation.y:
//                                                    local (lx, lz) -> world (x + lx cos rot + lz sin rot,
//                                                                             z - lx sin rot + lz cos rot))
//       A blocker is a box when it has hw. Circles and boxes can be mixed in the one list.
//     A blocker marked low (water) or thin (a trunk, a crate: js/solids.js) stops a body, not sight or a shot:
//     free.seeLine ignores it.
//     free.step and free.clearLine take a last argument pass(blocker) -> true: this walker goes over it (js/perch.js).
//     opts.portals: [[[x, z], [x, z]], ...] narrow ways through (bridges, js/water.js): both ends standable, clear
//       between. The far search uses them, since its 4 m grid can miss a gap that narrow.
//     opts.boxes: more boxes, kept apart from the circle list (city code can pass its footprints here and leave the
//       zone's circle list alone). opts.cell: hash cell size (default 8 m).
//     radius: the walker's radius (0 for shots), added to every blocker (a box becomes a rounded rectangle).
//     The 4th argument may also be the opts object (radius then comes from opts.radius).
//   free(x, z)                      standable: inside the bounds and not within any blocker
//   free.clearLine(x, z, tx, tz)    the whole segment is clear (the field server's test, see below)
//   free.step(x, z, dx, dz)         move with a slide along whatever is hit: [nx, nz]
//   free.blockerAt(x, z, tx, tz)    the blocker the segment hits (the lowest index in the list), or undefined
//
//   All of them touch only the cells of an 8 m spatial hash the segment passes through, so the cost does not
//   grow with the number of blockers in the zone (10,000 trees and 300 buildings: see tools/perf-world.mjs).
//
// Tangency. The field server tests whole segments against circles (aotd.walk_clear). An authoritative starting
// point may already sit within rounding of a wall, so a hit needs the segment to be inside the wall by a slack:
// 1e-5 at the start point, half that elsewhere, as before. At 640 m one float32 step is 6e-5, larger than that, so
// the slack is now relative: max(1e-5, |largest coordinate| * 2.4e-7) (about 2.5 float32 steps at any size; it is
// exactly the old 1e-5 within 42 m of the origin). The server's walk_clear should use the same rule.
//
//   pathTo(canStand, x0, z0, x1, z1, range, cache)  ->  null when the straight line is clear (walk as before),
//                                               [] when unreachable, else [[x, z], ...] way points.
//                                               The last one is the nearest standable spot to (x1, z1).
// Pure. A search only runs when the straight line is blocked (game.js asks twice a second while walking).
// Near (under COARSE_MIN): A* on a 1 m grid, at most MAX_NODES cells, leaning hard on the heuristic.
// Far: A* on a 4 m grid first (every edge checked with clearLine, so each leg is walkable), string-pulled; the
// 1 m search takes over for the last stretch when the hero gets close. A 1 km click finds its way in a few ms.
// maxNodes: the 1 m search's cell budget (default MAX_NODES; the coarse one gets twice that). Monsters pass a small
// one (js/steer.js): a chase that needs more is not worth the frame.
// cache: navCache() (below), or a Map, kept for as long as canStand answers the same (game.js keeps one per world);
// leave it out where the floor changes (a shop's shelves). Keys work to +-1,000 km.
//
//   navCache(limit)  ->  a bounded Map-like cache (get / set / has / clear / size) that forgets what was not used
//                        lately (two generations: about the most recent `limit` to 2 * `limit` cells are kept).
const CELL = 1, MAX_NODES = 20000, REACH = 8, LOOK = 28;
const COARSE = 4, COARSE_MIN = 40, COARSE_NODES = 40000, COARSE_REACH = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const EPS = 1e-5, EPS_REL = 2.4e-7;
const HASH_PAD = 0.01;           // blockers go into every cell their bounds (plus this) touch: no edge cases on cell lines

export function slackAt(x, z, tx = x, tz = z) {
  const m = Math.max(Math.abs(x), Math.abs(z), Math.abs(tx), Math.abs(tz)) * EPS_REL;
  return m > EPS ? m : EPS;
}

export function outdoorSurface(blockers, halfX, halfZ, radius = 0, opts = {}) {
  if (radius && typeof radius === 'object') { opts = radius; radius = opts.radius || 0; }
  const cell = opts.cell || 8, inv = 1 / cell;
  const list = [...blockers, ...(opts.boxes || [])];
  // walls: circles { k: 0, x, z, r } (r includes the walker) and boxes { k: 1, x, z, c, s, hw, hd, r } (r: the walker)
  const walls = list.map((b, i) => b.hw != null
    ? { k: 1, i, src: b, x: b.x, z: b.z, c: Math.cos(b.rot || 0), s: Math.sin(b.rot || 0), hw: b.hw, hd: b.hd, r: radius, q: 0 }
    : { k: 0, i, src: b, x: b.x, z: b.z, r: b.r + radius, q: 0 });
  // the hash: integer cell (ix, iz) -> walls whose padded bounds touch it
  const grid = new Map(), tall = new Map();          // tall: only what stops a look too (a wood has fifty trunks to every rock)
  const ckey = key;
  for (const w of walls) {
    let ex, ez;
    if (w.k === 0) ex = ez = w.r;
    else { ex = Math.abs(w.c) * w.hw + Math.abs(w.s) * w.hd + w.r; ez = Math.abs(w.s) * w.hw + Math.abs(w.c) * w.hd + w.r; }
    const x0 = Math.floor((w.x - ex - HASH_PAD) * inv), x1 = Math.floor((w.x + ex + HASH_PAD) * inv);
    const z0 = Math.floor((w.z - ez - HASH_PAD) * inv), z1 = Math.floor((w.z + ez + HASH_PAD) * inv);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = ckey(ix, iz); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(w);
      if (!w.src.low && !w.src.thin) { a = tall.get(k); if (!a) tall.set(k, a = []); a.push(w); }
    }
  }
  let stamp = 0, pass = null;                         // pass(blocker): the walker is over it (js/perch.js)
  const inside = (x, z) => Math.abs(x) <= halfX - radius && Math.abs(z) <= halfZ - radius;
  // one wall against the segment (x, z) -> (tx, tz): inside it by more than the slack?
  const hits = (w, x, z, dx, dz, d2, slack) => {
    if (w.k === 0) {
      const bx = w.x - x, bz = w.z - z;
      const t = d2 ? Math.max(0, Math.min(1, (bx * dx + bz * dz) / d2)) : 0;
      const sl = t === 0 ? slack : slack / 2;
      return (bx - t * dx) ** 2 + (bz - t * dz) ** 2 < (w.r - sl) ** 2;
    }
    // a box: into its own frame, then the segment's distance to the rectangle [-hw, hw] x [-hd, hd]
    const px = x - w.x, pz = z - w.z;
    const ax = px * w.c - pz * w.s, az = px * w.s + pz * w.c;          // the start, local
    const ux = dx * w.c - dz * w.s, uz = dx * w.s + dz * w.c;          // the direction, local
    // the full slack when the nearest point of the segment is its start (as for circles), else half
    const d = segRectDist(ax, az, ux, uz, w.hw, w.hd);
    const d0 = Math.hypot(ax - clamp(ax, w.hw), az - clamp(az, w.hd));
    const m = w.r - (d0 <= d + 1e-12 ? slack : slack / 2);
    if (m > 0) return d < m;
    // a bare box (shots, radius 0): the segment has to get inside the box by the slack
    const hw = w.hw + m, hd = w.hd + m;
    return hw > 0 && hd > 0 && segRectDist(ax, az, ux, uz, hw, hd) === 0;
  };
  // walk the cells the segment passes through (Amanatides & Woo); stop at the first hit, or find the lowest index
  const hit = (x, z, tx, tz, first = true, over = false) => {
    const dx = tx - x, dz = tz - z, d2 = dx * dx + dz * dz;
    const slack = slackAt(x, z, tx, tz);
    const q = ++stamp;
    let best;
    let ix = Math.floor(x * inv), iz = Math.floor(z * inv);
    const ex = Math.floor(tx * inv), ez = Math.floor(tz * inv);
    const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0, sz = dz > 0 ? 1 : dz < 0 ? -1 : 0;
    const tdx = sx ? Math.abs(cell / dx) : Infinity, tdz = sz ? Math.abs(cell / dz) : Infinity;
    let tmx = sx ? ((sx > 0 ? (ix + 1) * cell : ix * cell) - x) / dx : Infinity;
    let tmz = sz ? ((sz > 0 ? (iz + 1) * cell : iz * cell) - z) / dz : Infinity;
    for (let n = 0; n < 1e6; n++) {
      const a = (over ? tall : grid).get(ckey(ix, iz));
      if (a) for (const w of a) {
        if (w.q === q) continue;
        w.q = q;
        if (over && free.under && free.under.includes(w.src)) continue;
        if (pass && pass(w.src)) continue;
        if (best && w.i > best.i) continue;
        if (hits(w, x, z, dx, dz, d2, slack)) { if (first) return w; best = w; }
      }
      if (ix === ex && iz === ez) break;
      if (tmx < tmz) { if (tmx > 1) break; ix += sx; tmx += tdx; }
      else { if (tmz > 1) break; iz += sz; tmz += tdz; }
    }
    return best;
  };
  // may a body stand here: one cell to look in, and most of a monster's questions
  const free = (x, z) => {
    if (!inside(x, z)) return false;
    const a = grid.get(ckey(Math.floor(x * inv), Math.floor(z * inv))); if (!a) return true;
    const slack = slackAt(x, z, x, z);
    for (let i = 0; i < a.length; i++) if (hits(a[i], x, z, 0, 0, 0, slack)) return false;
    return true;
  };
  const clear = (x, z, tx, tz) => inside(tx, tz) && !hit(x, z, tx, tz);
  const over = (p, f) => { if (!p) return f(); pass = p; try { return f(); } finally { pass = null; } };
  free.clearLine = (x, z, tx, tz, p = null) => inside(tx, tz) && !over(p, () => hit(x, z, tx, tz));
  free.seeLine = (x, z, tx, tz) => inside(tx, tz) && !hit(x, z, tx, tz, true, true);
  free.portals = opts.portals || null;
  free.bump = (x, z, tx, tz) => hit(x, z, tx, tz)?.src;          // the first thing in the way, or near enough
  free.blockerAt = (x, z, tx, tz) => hit(x, z, tx, tz, false)?.src;
  // the blockers a body at (x, z) is inside of; free.under: the ones the hero stands on (a look at him goes over them)
  free.within = (x, z) => { const slack = slackAt(x, z), out = []; for (const w of grid.get(ckey(Math.floor(x * inv), Math.floor(z * inv))) || []) if (hits(w, x, z, 0, 0, 0, slack)) out.push(w.src); return out; };
  free.under = null;
  free.step = (x, z, dx, dz, p = null) => over(p, () => step(x, z, dx, dz));
  const step = (x, z, dx, dz) => {
    const tx = Math.max(radius - halfX, Math.min(halfX - radius, x + dx));
    const tz = Math.max(radius - halfZ, Math.min(halfZ - radius, z + dz));
    const b = hit(x, z, tx, tz, false);
    if (!b) return [tx, tz];
    // Remove the component into the wall. A glancing keypress continues
    // around a round obstacle (or along a building's side), even when the other input axis is zero.
    const [nx, nz] = normalAt(b, x, z);
    const nn = nx * nx + nz * nz;
    if (nn > 1e-18) {
      const tangent = (nx * dz - nz * dx) / nn;
      const sx = x - nz * tangent, sz = z + nx * tangent;
      if (clear(x, z, sx, sz)) return [sx, sz];
    }
    if (dx && clear(x, z, tx, z)) return [tx, z];
    if (dz && clear(x, z, x, tz)) return [x, tz];
    return [x, z];
  };
  free.blockers = list.length;
  return free;
}
const clamp = (v, h) => v < -h ? -h : v > h ? h : v;
// the direction from a wall to a point outside it (not normalised)
function normalAt(w, x, z) {
  if (w.k === 0) return [x - w.x, z - w.z];
  const px = x - w.x, pz = z - w.z;
  const ax = px * w.c - pz * w.s, az = px * w.s + pz * w.c;
  let lx = ax - clamp(ax, w.hw), lz = az - clamp(az, w.hd);
  if (!lx && !lz) {   // inside the rectangle itself: out through the nearest side
    if (w.hw - Math.abs(ax) < w.hd - Math.abs(az)) lx = Math.sign(ax) || 1; else lz = Math.sign(az) || 1;
  }
  // back to the world: the inverse of (c, -s; s, c) is (c, s; -s, c)
  return [lx * w.c + lz * w.s, -lx * w.s + lz * w.c];
}
// distance from the segment a + t u (t in [0, 1]) to the rectangle [-hw, hw] x [-hd, hd] (0 when they meet)
function segRectDist(ax, az, ux, uz, hw, hd) {
  // do they meet? Liang-Barsky clip of the segment against the rectangle
  let t0 = 0, t1 = 1, meet = true;
  for (const [p, q] of [[-ux, ax + hw], [ux, hw - ax], [-uz, az + hd], [uz, hd - az]]) {
    if (p === 0) { if (q < 0) { meet = false; break; } }
    else { const r = q / p; if (p < 0) { if (r > t1) { meet = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { meet = false; break; } if (r < t1) t1 = r; } }
  }
  if (meet) return 0;
  // apart: the nearest pair has a corner of one of the two (two convex shapes in the plane)
  const pd = (px, pz) => Math.hypot(px - clamp(px, hw), pz - clamp(pz, hd));
  let d = Math.min(pd(ax, az), pd(ax + ux, az + uz));
  const uu = ux * ux + uz * uz;
  if (uu > 0) for (const [cx, cz] of [[hw, hd], [hw, -hd], [-hw, hd], [-hw, -hd]]) {
    const t = Math.max(0, Math.min(1, ((cx - ax) * ux + (cz - az) * uz) / uu));
    const e = Math.hypot(ax + t * ux - cx, az + t * uz - cz);
    if (e < d) d = e;
  }
  return d;
}

// A bounded cache with the Map calls pathTo uses. Two generations: lookups that hit the old one move the entry up.
export function navCache(limit = 200000) {
  let cur = new Map(), old = new Map();
  return {
    get(k) {
      let v = cur.get(k);
      if (v !== undefined) return v;
      v = old.get(k);
      if (v !== undefined) this.set(k, v);
      return v;
    },
    set(k, v) {
      cur.set(k, v);
      if (cur.size >= limit) { old = cur; cur = new Map(); }
      return this;
    },
    has(k) { return cur.has(k) || old.has(k); },
    clear() { cur = new Map(); old = new Map(); },
    get size() { return cur.size + old.size; },
    limit,
  };
}

export function clearLine(canStand, x0, z0, x1, z1, step = 0.35) {
  if (canStand.clearLine) return canStand.clearLine(x0, z0, x1, z1);
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / step));
  for (let i = 1; i <= n; i++) { const t = i / n; if (!canStand(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
  return true;
}

// Cell keys: small integers (V8 keeps them unboxed, and Maps hash them fast) for cells within +-8191 of the origin
// (8 km of 1 m cells), a string beyond that, so nothing ever collides however far out a world goes.
const LIM = 8192, SPAN = 16384;
function key(ix, iz) { return ix > -LIM && ix < LIM && iz > -LIM && iz < LIM ? (ix + LIM) * SPAN + (iz + LIM) : ix + ',' + iz; }
const coarseKey = (ix, iz) => { const k = key(ix, iz); return typeof k === 'number' ? -1 - k : 'c' + k; };   // coarse cells share the cache

// a binary heap of [f, ix, iz]
function heap() {
  const a = [];
  return {
    get length() { return a.length; },
    push(n) { let i = a.push(n) - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
    pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; },
  };
}

export function pathTo(canStand, x0, z0, x1, z1, range = 0.15, cache = null, maxNodes = MAX_NODES) {
  const d = Math.hypot(x1 - x0, z1 - z0);
  if (d <= range) return null;
  // straight there, as far as we mean to go (range short of the spot: a monster's reach, a door's step)
  const k = Math.max(0, d - range) / d;
  if (clearLine(canStand, x0, z0, x0 + (x1 - x0) * k, z0 + (z1 - z0) * k)) return null;
  const memo = cache || new Map();
  // (canStand.cliff, js/land.js: a cliff in between is long, and the way round it farther than the fine grid looks)
  if (d > COARSE_MIN || canStand.cliff?.(x0, z0, x1, z1)) {
    const far = coarsePath(canStand, x0, z0, x1, z1, memo, maxNodes * 2);
    if (far) return far;
  }
  return finePath(canStand, x0, z0, x1, z1, memo, maxNodes);
}

function finePath(canStand, x0, z0, x1, z1, memo, maxNodes = MAX_NODES) {
  // cells are asked about on a half-cell lattice: whole cells, and the middle of a diagonal step
  const at = (hx, hz) => { const kk = key(hx, hz); let v = memo.get(kk); if (v === undefined) { v = !!canStand(hx * CELL / 2, hz * CELL / 2); memo.set(kk, v); } return v; };
  const free = (ix, iz) => at(ix * 2, iz * 2);
  const sx = Math.round(x0 / CELL), sz = Math.round(z0 / CELL);
  // the goal: the standable cell nearest the spot (the spot itself is often inside something: a door, a rock a rat sits by)
  let gx = Math.round(x1 / CELL), gz = Math.round(z1 / CELL);
  if (!free(gx, gz)) {
    let best = null, bd = 1e9;
    for (let r = 1; r <= REACH && !best; r++) for (let ix = gx - r; ix <= gx + r; ix++) for (let iz = gz - r; iz <= gz + r; iz++) {
      if (Math.max(Math.abs(ix - gx), Math.abs(iz - gz)) !== r || !free(ix, iz)) continue;
      const dd = Math.hypot(ix * CELL - x1, iz * CELL - z1); if (dd < bd) { bd = dd; best = [ix, iz]; }
    }
    if (!best) return [];
    [gx, gz] = best;
  }
  if (gx === sx && gz === sz) return [[gx * CELL, gz * CELL]];
  // A* on the grid, eight ways, never cutting a corner
  const h = (ix, iz) => { const ax = Math.abs(ix - gx), az = Math.abs(iz - gz); return 1.6 * (Math.max(ax, az) + 0.4142 * Math.min(ax, az)); };
  const g = new Map([[key(sx, sz), 0]]), prev = new Map();
  const open = heap();
  open.push([h(sx, sz), sx, sz]);
  let found = false, n = 0;
  while (open.length && n++ < maxNodes) {
    const [, ix, iz] = open.pop();
    if (ix === gx && iz === gz) { found = true; break; }
    const gc = g.get(key(ix, iz));
    for (const [dx, dz] of DIRS) {
      const nx = ix + dx, nz = iz + dz;
      if (!free(nx, nz)) continue;
      if (dx && dz && (!free(ix + dx, iz) || !free(ix, iz + dz) || !at(ix * 2 + dx, iz * 2 + dz))) continue;
      const c = gc + (dx && dz ? 1.4142 : 1), kk = key(nx, nz);
      if (c >= (g.get(kk) ?? 1e9)) continue;
      const start = ix === sx && iz === sz;
      if (canStand.clearLine && !canStand.clearLine(start ? x0 : ix * CELL, start ? z0 : iz * CELL, nx * CELL, nz * CELL)) continue;
      g.set(kk, c); prev.set(kk, [ix, iz]); open.push([c + h(nx, nz), nx, nz]);
    }
  }
  if (!found) return [];
  const cells = [];
  for (let c = [gx, gz]; c && !(c[0] === sx && c[1] === sz); c = prev.get(key(c[0], c[1]))) cells.push([c[0] * CELL, c[1] * CELL]);
  cells.reverse();
  // the spot itself, when the last cell can see it
  if (canStand(x1, z1) && cells.length && clearLine(canStand, cells.at(-1)[0], cells.at(-1)[1], x1, z1)) cells.push([x1, z1]);
  // string-pull the first leg only: the farthest way point (within LOOK cells) the hero can walk straight to.
  // game.js asks again twice a second, so the legs after that are pulled when the hero gets to them.
  let j = Math.min(cells.length - 1, LOOK);
  while (j > 0 && !clearLine(canStand, x0, z0, cells[j][0], cells[j][1])) j--;
  return cells.slice(j);
}

// The far search: 4 m cells, an edge only where clearLine says the walk between the two cell centres is clear.
// The start and the goal join the grid through the free cells they can see (within COARSE_REACH cells).
// null: no coarse route (a gap narrower than the coarse grid, a hero in a notch): the caller falls back to 1 m.
function coarsePath(canStand, x0, z0, x1, z1, memo, maxNodes = COARSE_NODES) {
  const C = COARSE;
  const free = (ix, iz) => { const kk = coarseKey(ix, iz); let v = memo.get(kk); if (v === undefined) { v = !!canStand(ix * C, iz * C); memo.set(kk, v); } return v; };
  const near = (x, z, test) => {
    const cx = Math.round(x / C), cz = Math.round(z / C), out = [];
    for (let r = 0; r <= COARSE_REACH && !out.length; r++) for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
      if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r || !free(ix, iz) || !test(ix * C, iz * C)) continue;
      out.push([ix, iz, Math.hypot(ix * C - x, iz * C - z)]);
    }
    return out;
  };
  const starts = near(x0, z0, (cx, cz) => clearLine(canStand, x0, z0, cx, cz));
  if (!starts.length) return null;
  const goalStand = canStand(x1, z1);
  let goals = goalStand ? near(x1, z1, (cx, cz) => clearLine(canStand, cx, cz, x1, z1)) : [];
  const seesGoal = goals.length > 0;
  if (!seesGoal) goals = near(x1, z1, () => true);        // a spot inside something: the nearest free cell will do
  if (!goals.length) return null;
  const goalSet = new Map(goals.map(([ix, iz, dd]) => [key(ix, iz), dd]));
  const gx = Math.round(x1 / C), gz = Math.round(z1 / C);
  const h = (ix, iz) => { const ax = Math.abs(ix - gx), az = Math.abs(iz - gz); return 1.3 * C * (Math.max(ax, az) + 0.4142 * Math.min(ax, az)); };
  // bridges: from the cells that see one end to the cells that see the other, by way of both ends
  const doors = new Map();
  for (const [a, b] of canStand.portals || []) {
    const A = near(...a, (cx, cz) => clearLine(canStand, cx, cz, ...a)), B = near(...b, (cx, cz) => clearLine(canStand, cx, cz, ...b)), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const [from, to, p, q] of [[A, B, a, b], [B, A, b, a]]) for (const [ix, iz, d1] of from) { const k = key(ix, iz); let l = doors.get(k); if (!l) doors.set(k, l = []); for (const [jx, jz, d2] of to) l.push([jx, jz, d1 + L + d2, [p, q]]); }
  }
  const via = new Map();
  const g = new Map(), prev = new Map();
  const open = heap();
  for (const [ix, iz, dd] of starts) { const kk = key(ix, iz); if (dd < (g.get(kk) ?? 1e9)) { g.set(kk, dd); prev.set(kk, null); open.push([dd + h(ix, iz), ix, iz]); } }
  let end = null, n = 0;
  while (open.length && n++ < maxNodes) {
    const [f, ix, iz] = open.pop();
    const kc = key(ix, iz), gc = g.get(kc);
    if (f - h(ix, iz) > gc + 1e-9) continue;     // a stale entry
    if (goalSet.has(kc)) { end = [ix, iz]; break; }
    for (const [dx, dz] of DIRS) {
      const nx = ix + dx, nz = iz + dz;
      if (!free(nx, nz)) continue;
      const c = gc + (dx && dz ? 1.4142 : 1) * C, kk = key(nx, nz);
      if (c >= (g.get(kk) ?? 1e9)) continue;
      if (!clearLine(canStand, ix * C, iz * C, nx * C, nz * C)) continue;
      g.set(kk, c); prev.set(kk, [ix, iz]); via.delete(kk); open.push([c + h(nx, nz), nx, nz]);
    }
    for (const [nx, nz, cost, way] of doors.get(kc) || []) {
      const c = gc + cost, kk = key(nx, nz);
      if (c >= (g.get(kk) ?? 1e9)) continue;
      g.set(kk, c); prev.set(kk, [ix, iz]); via.set(kk, way); open.push([c + h(nx, nz), nx, nz]);
    }
  }
  if (!end) return null;
  const cells = [];
  for (let c = end; c; c = prev.get(key(c[0], c[1]))) { cells.push([c[0] * C, c[1] * C]); const v = via.get(key(c[0], c[1])); if (v) cells.push(v[1], v[0]); }
  cells.reverse();
  if (seesGoal) cells.push([x1, z1]);
  // string-pull the whole route (each pull is one clearLine): the hero walks long straight legs
  const out = [];
  let cx = x0, cz = z0, i = 0;
  while (i < cells.length) {
    let j = Math.min(cells.length - 1, i + 64);
    while (j > i && !clearLine(canStand, cx, cz, cells[j][0], cells[j][1])) j--;
    out.push(cells[j]); [cx, cz] = cells[j]; i = j + 1;
  }
  return out;
}

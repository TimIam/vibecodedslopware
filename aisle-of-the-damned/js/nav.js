// Aisle of the Damned: click-to-move path finding for the open places (fields, the town, shop floors).
// Dungeons are tile mazes and have their own (dungeon.js findPath).
//
// Out here the world is "anywhere canStand(x, z) says yes": circles around trees, rocks, fences and buildings.
// game.js used to walk the hero straight at the click (or at the monster being attacked) and slide along whatever
// was in the way. That works around one round thing and wedges the hero for good in any concave corner: two
// buildings side by side, a house and its stall, a fence post next to a tree. The QA playtest found a level 1
// hero standing in the notch between a house's two blockers for 80 seconds with a rat targeted on the far side.
//
//   pathTo(canStand, x0, z0, x1, z1, range, cache)  ->  null when the straight line is clear (walk as before),
//                                               [] when unreachable, else [[x, z], ...] way points.
//                                               The last one is the nearest standable spot to (x1, z1).
// Pure. A search only runs when the straight line is blocked (game.js asks twice a second while walking), on a
// 1 m grid, at most MAX_NODES cells, leaning hard on the heuristic (pulling the first leg straight tidies the
// result). cache: a Map the caller keeps for as long as canStand answers the same (a field, the town: game.js
// keeps one per world, so each cell is asked about once); leave it out where the floor changes (a shop's shelves).
// Around a house: about 1 ms. Corner to corner of a 120 m field with ninety blockers: 4 ms the first time, 2 ms after.
const CELL = 1, MAX_NODES = 6000, REACH = 8, LOOK = 28;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// The field server tests whole segments against circles, including the
// walker's radius. Use the same test for steering, A* and network bends.
export function outdoorSurface(blockers, halfX, halfZ, radius = 0) {
  const walls = blockers.map(({ x, z, r }) => ({ x, z, r: r + radius }));
  const inside = (x, z) => Math.abs(x) <= halfX - radius && Math.abs(z) <= halfZ - radius;
  const hit = (x, z, tx, tz) => {
    const dx = tx - x, dz = tz - z, d2 = dx * dx + dz * dz;
    for (const b of walls) {
      const bx = b.x - x, bz = b.z - z;
      const t = d2 ? Math.max(0, Math.min(1, (bx * dx + bz * dz) / d2)) : 0;
      // An authoritative float32 starting point may already be within
      // the server's tolerance. Reserve half for rounding the next point.
      const slack = t === 0 ? .00001 : .000005;
      if ((bx - t * dx) ** 2 + (bz - t * dz) ** 2 < (b.r - slack) ** 2) return b;
    }
  };
  const free = (x, z) => inside(x, z) && !hit(x, z, x, z);
  free.clearLine = (x, z, tx, tz) => inside(tx, tz) && !hit(x, z, tx, tz);
  free.step = (x, z, dx, dz) => {
    const tx = Math.max(radius - halfX, Math.min(halfX - radius, x + dx));
    const tz = Math.max(radius - halfZ, Math.min(halfZ - radius, z + dz));
    const b = hit(x, z, tx, tz);
    if (!b) return [tx, tz];
    // Remove the component into the wall. A glancing keypress continues
    // around a round obstacle, even when the other input axis is zero.
    const nx = x - b.x, nz = z - b.z;
    const tangent = (nx * dz - nz * dx) / (nx * nx + nz * nz);
    const sx = x - nz * tangent, sz = z + nx * tangent;
    if (free.clearLine(x, z, sx, sz)) return [sx, sz];
    if (dx && free.clearLine(x, z, tx, z)) return [tx, z];
    if (dz && free.clearLine(x, z, x, tz)) return [x, tz];
    return [x, z];
  };
  return free;
}

export function clearLine(canStand, x0, z0, x1, z1, step = 0.35) {
  if (canStand.clearLine) return canStand.clearLine(x0, z0, x1, z1);
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / step));
  for (let i = 1; i <= n; i++) { const t = i / n; if (!canStand(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false; }
  return true;
}

export function pathTo(canStand, x0, z0, x1, z1, range = 0.15, cache = null) {
  const d = Math.hypot(x1 - x0, z1 - z0);
  if (d <= range) return null;
  // straight there, as far as we mean to go (range short of the spot: a monster's reach, a door's step)
  const k = Math.max(0, d - range) / d;
  if (clearLine(canStand, x0, z0, x0 + (x1 - x0) * k, z0 + (z1 - z0) * k)) return null;
  const memo = cache || new Map();
  const key = (ix, iz) => (ix + 2048) * 4096 + (iz + 2048);
  // cells are asked about on a half-cell lattice: whole cells, and the middle of a diagonal step
  const at = (hx, hz) => { const kk = (hx + 4096) * 8192 + (hz + 4096); let v = memo.get(kk); if (v === undefined) { v = !!canStand(hx * CELL / 2, hz * CELL / 2); memo.set(kk, v); } return v; };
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
  const heap = [[h(sx, sz), sx, sz]];
  const push = n => { let i = heap.push(n) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  let found = false, n = 0;
  while (heap.length && n++ < MAX_NODES) {
    const [, ix, iz] = pop();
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
      g.set(kk, c); prev.set(kk, [ix, iz]); push([c + h(nx, nz), nx, nz]);
    }
  }
  if (!found) return [];
  const cells = [];
  for (let c = [gx, gz]; c && !(c[0] === sx && c[1] === sz); c = prev.get(key(c[0], c[1]))) cells.unshift([c[0] * CELL, c[1] * CELL]);
  // the spot itself, when the last cell can see it
  if (canStand(x1, z1) && cells.length && clearLine(canStand, cells.at(-1)[0], cells.at(-1)[1], x1, z1)) cells.push([x1, z1]);
  // string-pull the first leg only: the farthest way point (within LOOK cells) the hero can walk straight to.
  // game.js asks again twice a second, so the legs after that are pulled when the hero gets to them.
  let j = Math.min(cells.length - 1, LOOK);
  while (j > 0 && !clearLine(canStand, x0, z0, cells[j][0], cells[j][1])) j--;
  return cells.slice(j);
}

// Dungeon floor generator for the dun_ kit (4 m tiles). Pure: returns tiles, rooms, walls and spawns.
import * as Cave from './cave.js';
import { rng } from './rng.js';
import { ZONES, CHAMPION_AFFIXES } from './data.js';

export const TILE = 4;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function generateFloor(seed = 1, { zone = 'root_cellar', depth = 1, rooms: nRooms } = {}) {
  const r = rng(seed * 7919 + depth * 31);
  const want = nRooms ?? r.int(5, 7);
  const tiles = new Set(), rooms = [];
  const key = (x, z) => x + ',' + z;
  const free = (x, z, w, h, pad = 1) => {
    for (let i = -pad; i < w + pad; i++) for (let j = -pad; j < h + pad; j++) if (tiles.has(key(x + i, z + j))) return false;
    return true;
  };
  const carve = (x, z, w, h) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) tiles.add(key(x + i, z + j)); };

  let w = 3, h = 3;
  rooms.push({ x: 0, z: 0, w, h });
  carve(0, 0, w, h);
  let guard = 0;
  while (rooms.length < want && guard++ < 400) {
    const from = rooms[rooms.length - 1 - (r() < 0.25 && rooms.length > 2 ? 1 : 0)];
    const [dx, dz] = r.pick(DIRS);
    const last = rooms.length === want - 1;
    const nw = last ? 5 : r.int(3, 4), nh = last ? 4 : r.int(3, 4), len = r.int(1, 2);
    let nx, nz, cx, cz;
    if (dx) {
      cz = from.z + r.int(0, from.h - 1);
      nx = dx > 0 ? from.x + from.w + len : from.x - len - nw;
      nz = cz - r.int(0, nh - 1);
    } else {
      cx = from.x + r.int(0, from.w - 1);
      nz = dz > 0 ? from.z + from.h + len : from.z - len - nh;
      nx = cx - r.int(0, nw - 1);
    }
    if (!free(nx, nz, nw, nh)) continue;
    // corridor
    for (let k = 1; k <= len; k++) {
      if (dx) tiles.add(key(dx > 0 ? from.x + from.w - 1 + k : from.x - k, cz));
      else tiles.add(key(cx, dz > 0 ? from.z + from.h - 1 + k : from.z - k));
    }
    carve(nx, nz, nw, nh);
    rooms.push({ x: nx, z: nz, w: nw, h: nh });
  }
  // room roles
  rooms.forEach(rm => { rm.type = 'combat'; rm.cx = (rm.x + rm.w / 2) * TILE; rm.cz = (rm.z + rm.h / 2) * TILE; });
  rooms[0].type = 'entrance';
  rooms[rooms.length - 1].type = 'boss';
  if (rooms.length > 3) rooms[rooms.length - 2].type = 'elite';
  if (rooms.length > 4) rooms[1 + r.int(0, rooms.length - 5)].type = 'treasure';

  const Z = ZONES[zone];
  const spawns = [], chests = [];
  for (const rm of rooms) {
    if (rm.type === 'combat' || rm.type === 'elite') {
      const pack = rm.type === 'elite' ? [Z.elite, ...r.pick(Z.packs).slice(0, 2)] : r.pick(Z.packs);
      pack.forEach((type, i) => {
        const a = (i / pack.length) * Math.PI * 2 + r() * 0.5, rad = 1.6 + r() * 1.6;
        spawns.push({ type, x: rm.cx + Math.cos(a) * rad, z: rm.cz + Math.sin(a) * rad, champion: i === 0 ? r.pick(CHAMPION_AFFIXES) : null, room: rooms.indexOf(rm) });
      });
    }
    if (rm.type === 'treasure') chests.push({ x: rm.cx, z: rm.cz, opened: false, kind: 'chest' });
    if (rm.type === 'combat' && r() < 0.5) chests.push({ x: rm.cx + (r() - 0.5) * 4, z: rm.cz + (r() - 0.5) * 4, opened: false, kind: 'crate' });
  }
  const walls = [];
  for (const k of tiles) {
    const [x, z] = k.split(',').map(Number);
    DIRS.forEach(([dx, dz], d) => { if (!tiles.has(key(x + dx, z + dz))) walls.push({ x, z, d, torch: r() < 0.12 }); });
  }
  const last = rooms[rooms.length - 1];
  // the boss walks between two rocks along the long axis of the last room; stairs open behind it once it falls
  const bossDef = Z.boss ? { type: Z.boss, rocks: [[last.cx - (last.w * TILE) / 2 + 2.5, last.cz - 1], [last.cx + (last.w * TILE) / 2 - 2.5, last.cz - 1]] } : null;
  return {
    boss: bossDef,
    seed, zone, depth, tiles, rooms, walls, spawns, chests,
    start: [rooms[0].cx, rooms[0].cz], stairs: [last.cx, last.cz + (last.h * TILE) / 2 - 2],
  };
}

// A cave (js/cave.js: every real dungeon) answers from its distance fields; the tile version below is the old plain kind.
export function isFloor(floor, x, z) { if (floor.cave) return Cave.walkAt(floor, x, z) > 0; return floor.tiles.has(Math.floor(x / TILE) + ',' + Math.floor(z / TILE)); }
// Is a body of radius rad standing at (x, z) fully on the floor?
export function canStand(floor, x, z, rad = 0.4) {
  if (floor.cave) return Cave.canStand(floor, x, z, rad);
  if (floor.solids) for (const s of floor.solids) if (Math.hypot(x - s.x, z - s.z) < s.r + rad) return false;   // door jambs, barrels, shelves (zone.js dressFloor)
  return isFloor(floor, x - rad, z - rad) && isFloor(floor, x + rad, z - rad) && isFloor(floor, x - rad, z + rad) && isFloor(floor, x + rad, z + rad);
}
// Move toward (x+dx, z+dz), sliding along walls.
export function slide(floor, x, z, dx, dz, rad = 0.4) {
  if (floor.cave) return Cave.slide(floor, x, z, dx, dz, rad);
  if (canStand(floor, x + dx, z + dz, rad)) return [x + dx, z + dz];
  if (canStand(floor, x + dx, z, rad)) return [x + dx, z];
  if (canStand(floor, x, z + dz, rad)) return [x, z + dz];
  return [x, z];
}
// Is every room reachable from the entrance? (generator self-check, used by tests)
export function connected(floor) {
  if (floor.cave) return Cave.connected(floor);
  const [s] = [...floor.tiles];
  const seen = new Set([s]), q = [s];
  while (q.length) {
    const [x, z] = q.pop().split(',').map(Number);
    for (const [dx, dz] of DIRS) { const k = (x + dx) + ',' + (z + dz); if (floor.tiles.has(k) && !seen.has(k)) { seen.add(k); q.push(k); } }
  }
  return seen.size === floor.tiles.size;
}

// Line of walk: does the straight segment stay on floor tiles?
export function clearLine(floor, ax, az, bx, bz, rad = 0.35) {
  if (floor.cave) return Cave.clearLine(floor, ax, az, bx, bz, rad);
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
  for (let i = 1; i <= n; i++) { const t = i / n; if (!canStand(floor, ax + (bx - ax) * t, az + (bz - az) * t, rad)) return false; }
  return true;
}
// Tile BFS from (ax, az) to (bx, bz); returns world waypoints (tile centres, last = the exact goal), smoothed.
// canStand for the walkers (js/steer.js, js/nav.js): the plain question, with its line and sight tests attached.
export function walker(floor) {
  const f = (x, z) => canStand(floor, x, z);
  f.clearLine = (ax, az, bx, bz) => clearLine(floor, ax, az, bx, bz);
  if (floor.cave) f.sight = (ax, az, bx, bz) => Cave.sight(floor, ax, az, bx, bz);
  return f;
}
export function findPath(floor, ax, az, bx, bz) {
  if (floor.cave) return Cave.findPath(floor, ax, az, bx, bz);
  if (clearLine(floor, ax, az, bx, bz)) return [[bx, bz]];
  const key = (x, z) => x + ',' + z;
  const s = [Math.floor(ax / TILE), Math.floor(az / TILE)], g = [Math.floor(bx / TILE), Math.floor(bz / TILE)];
  const prev = new Map([[key(...s), null]]), q = [s];
  while (q.length) {
    const [x, z] = q.shift();
    if (x === g[0] && z === g[1]) break;
    for (const [dx, dz] of DIRS) { const k = key(x + dx, z + dz); if (floor.tiles.has(k) && !prev.has(k)) { prev.set(k, [x, z]); q.push([x + dx, z + dz]); } }
  }
  if (!prev.has(key(...g))) return [[bx, bz]];
  const tiles = [];
  for (let c = g; c; c = prev.get(key(...c))) tiles.unshift([c[0] * TILE + TILE / 2, c[1] * TILE + TILE / 2]);
  tiles[tiles.length - 1] = [bx, bz];
  // string-pull: skip waypoints we can walk straight past
  const out = [];
  let cur = [ax, az], i = 0;
  while (i < tiles.length) {
    let j = tiles.length - 1;
    while (j > i && !clearLine(floor, cur[0], cur[1], tiles[j][0], tiles[j][1])) j--;
    out.push(tiles[j]); cur = tiles[j]; i = j + 1;
  }
  return out;
}

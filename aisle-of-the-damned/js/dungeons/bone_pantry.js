// dun_bone_pantry: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A crypt that is a larder: halls and chapels with a little give in their walls, open graves, a grave trench under a spine.
import { addSolid, gradient, pitAt, rockAt, segDist } from '../cave.js';

const VIOLET = '#a678ff', CANDLE = '#ffae58';
// The set pieces (js/dungeons/bone_pantry-view.js draws them). floor.sets: [{ kind, room, x, z, rot, ... }]; rot turns +z to the front.
// Each one is made solid here with a few circles, so what is seen is what is bumped into.
function dress(floor, { r, free }) {
  const sets = floor.sets = [], TAU = Math.PI * 2, links = floor.links;
  const way = (x, z) => { let d = 99; for (const l of links) for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i])); return d; };
  const put = (kind, room, x, z, rot, solids, more) => {
    const c = Math.cos(rot), s = Math.sin(rot); sets.push({ kind, room, x, z, rot, seed: r.int(0, 9999), ...more });
    for (const [lx, lz, q] of solids) { const X = x + lx * c + lz * s, Z = z - lx * s + lz * c; addSolid(floor, { x: X, z: Z, r: q }); floor.busy.push([X, Z, q + 0.3]); }
  };
  // a place on a room's wall, best where the camera of the classic view sees it: [x, z] on the rock line and the way out of it
  const onWall = (n, half, want = -Math.PI * 0.75, keep = 0.5) => {
    let best = null, bs = -1e9;
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * TAU, dx = Math.cos(a), dz = Math.sin(a); let q = 1; while (q < n.r + 6 && rockAt(floor, n.cx + dx * q, n.cz + dz * q) > 0.05) q += 0.25;
      if (q > n.r + 5) continue; const x = n.cx + dx * q, z = n.cz + dz * q, [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); if (!gx && !gz) continue;
      const w = way(x, z), p = pitAt(floor, x + gx * 1.5, z + gz * 1.5), face = gx * 0.7071 + gz * 0.7071, look = Math.cos(a - want);
      const s = Math.min(w, half + 2.5) * 1.6 + look * 3 + face * 2.2 - (p < half + 0.5 ? 9 : 0) - (dx * gx + dz * gz + 1) * 6 - (floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + half * keep) ? 5 : 0) + r() * 0.3;
      if (s > bs) { bs = s; best = [x, z, gx, gz, w]; }
    }
    return best;
  };
  // a place on the open floor with R metres free round it and the way past it left open
  const onFloor = (n, R, lo = 0.2, hi = 0.75) => {
    let best = null, bs = -1e9;
    for (let i = 0; i < 90; i++) {
      const a = r() * TAU, d = n.r * (lo + (hi - lo) * r()), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d, w = way(x, z), k = rockAt(floor, x, z);
      if (w < R + 1 || k < R + 1.1 || pitAt(floor, x, z) < R + 0.9 || !free(x, z, R + 0.4)) continue; const s = Math.min(k, R + 2.5) + Math.min(w, R + 2) * 0.5; if (s > bs) { bs = s; best = [x, z]; }
    }
    return best;
  };
  let dens = 0, sides = 0;
  for (const n of floor.rooms) {
    if (n.type === 'start') { const [px, pz] = floor.portal, a = Math.atan2(n.cx - px, n.cz - pz); if (rockAt(floor, px, pz) > 0.85) put('gate', n.i, px - Math.sin(a) * 0.2, pz - Math.cos(a) * 0.2, a, [[-1.75, 0, 0.35], [1.75, 0, 0.35]]); }
    else if (n.type === 'boss') {
      const w = onWall(n, 6); if (!w) continue; const [x, z, nx, nz] = w, l = Math.hypot(n.cx - x, n.cz - z), ix = (n.cx - x) / l, iz = (n.cz - z) / l;
      const rot = Math.atan2(nx * 0.4 + ix * 0.6, nz * 0.4 + iz * 0.6); floor.nave = { x, z, rot };
      put('dragon', n.i, x, z, rot, [[-4.0, 1.9, 0.95], [4.0, 1.9, 0.95], [-4.0, 0.7, 0.8], [4.0, 0.7, 0.8], ...[-2.1, -1.4, -0.7, 0, 0.7, 1.4, 2.1].map(q => [q, 4.6, 0.62])]); floor.busy.push([x + ix * 2, z + iz * 2, 4.5]);
    } else if (n.type === 'lair') { const w = onWall(n, 2.4); if (w) put('titan', n.i, w[0], w[1], Math.atan2(w[2], w[3]), [[0, 0.5, 1.55], [-0.75, 0.9, 0.85], [0.75, 0.9, 0.85]]); }
    else if (n.type === 'den') { const k = dens++ % 3; const p = onFloor(n, k === 1 ? 1.4 : 1.25); if (p) put(['till', 'pyramid', 'till'][k], n.i, p[0], p[1], Math.PI / 4 + (r() - 0.5) * 0.9, k === 1 ? [[0, 0, 1.15]] : [[-0.62, 0, 0.55], [0, 0, 0.55], [0.62, 0, 0.55]]); }
    else if (n.type === 'side') { const p = onFloor(n, 1.7, 0.1, 0.7) || onFloor(n, 1.35, 0.1, 0.8); if (p) put('tomb_' + 'ab'[sides++ % 2], n.i, p[0], p[1], r() * TAU, [[-0.75, 0, 0.66], [0, 0, 0.66], [0.75, 0, 0.66]]); }
  }
  // along the walls: stocked shelves and standing coffins, where the wall is straight enough to stand them against
  const area = floor.rooms.reduce((a, n) => a + n.area, 0);
  const stand = (kind, half, deep, per, solids, rooms) => {
    let want = Math.round(per * area / 100);
    for (let t = 0; t < want * 60 && want > 0; t++) {
      const n = r.pick(floor.rooms); if (rooms && !rooms.includes(n.type)) continue; const a = r() * TAU, q = Math.sqrt(r()) * (n.r + 1); let x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q; const d = rockAt(floor, x, z); if (d < 0 || d > 4) continue;
      const [gx, gz] = gradient(floor, floor.rock, x, z, 0.8); if (!gx && !gz) continue; x -= gx * d; z -= gz * d; const ok = [-half, -half / 2, 0, half / 2, half].every(k => { const X = x - gz * k, Z = z + gx * k; return Math.abs(rockAt(floor, X + gx * 0.8, Z + gz * 0.8) - 0.8) < 0.14 && pitAt(floor, X + gx * 0.8, Z + gz * 0.8) > 1.2 && way(X, Z) > 2.2 && free(X, Z, 0.7) && !floor.lights.some(L => Math.hypot(L.x - X, L.z - Z) < 0.95); });
      if (!ok) continue; put(kind, n.i, x, z, Math.atan2(gx, gz), solids); want--;
    }
  };
  stand('shelf', 1.05, 0.55, 1.5, [[-0.72, 0.3, 0.36], [-0.24, 0.3, 0.36], [0.24, 0.3, 0.36], [0.72, 0.3, 0.36]]);
  stand('coffin', 0.5, 0.45, 0.9, [[-0.2, 0.25, 0.3], [0.2, 0.25, 0.3]]);
}

export default {
  style: 'mixed',
  shape: { shapes: ['hall', 'cross', 'arena', 'ngon', 'hall'], boss: 'arena', wobble: 0.3, k: 0.8 },
  radius: { start: [7, 8], den: [7, 11.5], side: [5.6, 8.5], gulf: [12, 14], lair: [10, 11.5], boss: [17, 18.5] },
  tunnel: [1.8, 2.7],
  gap: [6, 12],
  pit: { kind: 'grave', bridges: ['solid'], width: [6, 8.5], pools: 0.7 },
  surface: { kind: 'bones', share: 0.3 },
  lights: { name: 'soul', every: 7.5, y: 1.85, out: 0.3, colors: [CANDLE, CANDLE, VIOLET] },
  dress,
  props: [
    { name: 'tombstone', r: 0.42, where: 'edge', per: 1.3, s: [0.8, 1.1] },
    { name: 'heap', r: 0.62, where: 'wall', per: 1.5, s: [0.8, 1.25] },
    { name: 'cart', r: 0.5, where: 'floor', per: 0.35, s: [0.95, 1.1], rooms: ['start', 'den', 'lair', 'side'] },
    { name: 'jars', r: 0.3, where: 'wall', per: 0.9, s: [0.9, 1.2], cluster: 2 },
    { name: 'cans', r: 0.36, where: 'wall', per: 0.8, s: [0.9, 1.15] },
    { name: 'wax', r: 0.26, where: 'wall', per: 1.5, s: [0.8, 1.3], face: false },
    { name: 'tombstone', r: 0.42, where: 'floor', per: 0.35, s: [0.8, 1.05], rooms: ['lair', 'gulf', 'boss'] },
    { name: 'loose', r: 0, where: 'floor', per: 6, s: [0.7, 1.2], cluster: 2 },
    { name: 'loose', r: 0, where: 'tunnel', per: 1.4, s: [0.7, 1.1] },
    { name: 'skullet', r: 0, where: 'wall', per: 5, s: [0.8, 1.15], cluster: 2, face: false, gap: 0.3 },
  ],
};

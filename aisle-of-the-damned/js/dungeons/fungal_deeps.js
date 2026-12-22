// dun_fungal_deeps: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Wide wet halls that lean into each other, a spore gulf crossed on mushroom caps, giants against the walls.
import { rockAt, pitAt, gradient, addSolid, segDist } from '../cave.js';

// Every room owns two colours: a main one (its giant, its veins) and the one that answers it from the far side.
export const TEAL = '#18e8bc', CYAN = '#1fa8ff', VIOLET = '#8a4bff', HOT = '#ff5a3c', PINK = '#ff4fa0', AQUA = '#38f0e8';
const HUES = { start: [TEAL, HOT], side: [HOT, AQUA], gulf: [AQUA, PINK], lair: [VIOLET, HOT], boss: [CYAN, PINK] }, DENS = [[CYAN, HOT], [TEAL, PINK], [VIOLET, AQUA]];
export const hues = n => HUES[n.type] || DENS[n.act % 3];

// The best place against a wall that looks at the classic camera (south-east), so what stands there is never the thing cut down.
function against(floor, n, gap, R, free, far = 0) {
  let best = null, bs = -1e9;
  for (let a = 0; a < 96; a++) for (let q = 0.35; q < 1.35; q += 0.05) {
    const t = a / 96 * Math.PI * 2; let x = n.cx + Math.cos(t) * n.r * q, z = n.cz + Math.sin(t) * n.r * q; const d = rockAt(floor, x, z); if (d < 0.2 || d > gap + 1.2) continue;
    const [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); if (!gx && !gz) continue; x += gx * (gap - d); z += gz * (gap - d); if (Math.abs(rockAt(floor, x, z) - gap) > 0.45 || pitAt(floor, x, z) < R + 1.2 || !free(x, z, R + 0.4)) continue;
    let near = 99; for (const l of floor.links) for (let i = 0; i + 1 < l.pts.length; i++) { const p = l.pts[i], o = l.pts[i + 1]; for (let u = 0; u <= 1; u += 0.25) { const X = p[0] + (o[0] - p[0]) * u, Z = p[1] + (o[1] - p[1]) * u; if (Math.hypot(X - n.cx, Z - n.cz) > n.r * 0.55) near = Math.min(near, Math.hypot(X - x, Z - z)); } }
    if (near < R + 2.6) continue; const s = (gx + gz) * 0.7071 * 3 + Math.min(1, near / 9) + Math.min(1.5, Math.hypot(x - n.cx, z - n.cz) / n.r) * far; if (s > bs) { bs = s; best = { x, z, rot: Math.atan2(gx, gz), good: (gx + gz) * 0.7071 }; }
  }
  return best;
}
const put = (floor, name, at, r, space, more = {}) => { floor.props.push({ name, x: at.x, z: at.z, rot: at.rot, s: 1, r, v: 0, ...more }); addSolid(floor, { x: at.x, z: at.z, r, prop: floor.props.length - 1 }); floor.busy.push([at.x, at.z, space]); floor.lights = floor.lights.filter(l => Math.hypot(l.x - at.x, l.z - at.z) > r + 1.9); };

export default {
  style: 'cave',
  wobble: 1.35,
  tunnel: [1.9, 3.1],
  gap: [6, 13],
  pit: { kind: 'spore', bridges: ['solid', 'solid'], width: [6.5, 9], pools: 0.45 },
  surface: { kind: 'spores', share: 0.2 },
  // the lamps are lantern mushrooms that lean out of the wall
  lights: { name: 'lantern', every: 9.5, y: 2.1, out: 0.55, colors: [CYAN] },
  dress(floor, { r, free }) {
    const boss = floor.rooms.at(-1), m = against(floor, boss, 1.1, 1.9, (x, z, R) => free(x, z, R) && Math.hypot(x - floor.exit[0], z - floor.exit[1]) > 5, 0.6);
    if (m) put(floor, 'mother', m, 1.9, 2.6);
    // one giant a room is the lamp of the room; what answers it hangs on the far side
    for (const n of floor.rooms) {
      if (n.type !== 'side' && n.type !== 'boss' && n.type !== 'gulf') { const g = against(floor, n, 1.15, 0.66, (x, z, R) => free(x, z, R) && Math.hypot(x - floor.start[0], z - floor.start[1]) > 3); if (g) { put(floor, 'giant', g, 0.66, 2.2, { s: 1.32, key: true }); n.key = [g.x, g.z]; } }
      else if (n === boss && m) n.key = [m.x, m.z];
    }
    for (const n of floor.rooms) {
      const mine = floor.lights.filter(l => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 1.5), [a, b] = hues(n); if (!mine.length) continue; const k = n.key || [n.cx, n.cz - n.r];
      mine.sort((p, q) => Math.hypot(q.x - k[0], q.z - k[1]) - Math.hypot(p.x - k[0], p.z - k[1])); mine.forEach((l, i) => { l.color = i < Math.max(1, mine.length * 0.4) ? b : a; l.power = i ? 0.62 : 1.9; l.reach = i ? 7.5 : 11; l.mine = true; });
    }
    // the halls carry the colour of the room they lead to
    for (const l of floor.lights) if (!l.mine) { let to = floor.rooms[0], d = 1e9; for (const k of floor.links) for (let i = 0; i + 1 < k.pts.length; i++) { const e = segDist(l.x, l.z, k.pts[i], k.pts[i + 1]); if (e < d) { d = e; to = floor.rooms[k.b] || to; } } l.color = hues(to)[l.seed % 3 ? 0 : 1]; l.power = 1.15; l.reach = 8.5; }
  },
  props: [
    // one of each room's own big thing first, while there is room for it
    { name: 'desk', r: 1.15, where: 'wall', gap: 0.95, per: 0.035, tries: 900, rooms: ['start'], s: [1, 1] },
    { name: 'pillar', r: 0.95, where: 'floor', per: 0.064, tries: 1500, rooms: ['lair'], s: [0.95, 1.15], space: 2 },
    { name: 'giant', r: 0.5, where: 'wall', gap: 1.05, per: 0.7, rooms: ['start', 'den', 'lair', 'boss'], s: [0.7, 1.0], space: 1.9 },
    { name: 'umbrella', r: 0.42, where: 'floor', per: 0.24, rooms: ['den', 'lair', 'side'], s: [0.8, 1.1], space: 2.2 },
    { name: 'shelves', r: 0.5, where: 'wall', gap: 0.3, per: 0.9, s: [0.85, 1.15], space: 0.9 },
    { name: 'shelves', r: 0.45, where: 'tunnel', per: 0.3, s: [0.75, 1] },
    { name: 'coral', r: 0.42, where: 'wall', gap: 0.9, per: 0.75, rooms: ['side', 'lair', 'boss'], s: [0.8, 1.35] },
    { name: 'trio', r: 0.5, where: 'wall', gap: 0.75, per: 1.7, s: [0.75, 1.3] },
    { name: 'trio', r: 0.5, where: 'floor', per: 0.35, s: [0.7, 1.1] },
    { name: 'parcels', r: 0.8, where: 'wall', gap: 0.95, per: 0.7, s: [0.85, 1.15] },
    { name: 'puffs', r: 0.4, where: 'edge', per: 0.4, s: [0.7, 1.2] },
    { name: 'puffs', r: 0.4, where: 'wall', per: 0.6, s: [0.6, 1.1] },
  ],
};

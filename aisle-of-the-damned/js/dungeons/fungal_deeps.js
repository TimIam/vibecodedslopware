// dun_fungal_deeps: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Wide wet halls that lean into each other, a spore gulf crossed on mushroom caps, giants against the walls.
import { rockAt, pitAt, gradient, addSolid, segDist } from '../cave.js';

// Every room owns two colours: a main one (its giant, its veins) and the one that answers it from the far side.
export const TEAL = '#18e8bc', CYAN = '#1fa8ff', VIOLET = '#8a4bff', HOT = '#ff5a3c', PINK = '#ff4fa0', AQUA = '#38f0e8', AMBER = '#ff8a34';
const HUES = { start: [TEAL, HOT], side: [HOT, AQUA], gulf: [AQUA, PINK], lair: [VIOLET, HOT], boss: [CYAN, PINK] }, DENS = [[CYAN, HOT], [TEAL, PINK], [VIOLET, AMBER]];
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
// A spot out on the floor of a room, on the far side from the classic camera, so it stands behind the fight and never in front of it.
function openSpot(floor, n, R, q0, q1, free, lane = 1.2) {
  let best = null, bs = -1e9; const cx = n.cx, cz = n.cz;
  for (let a = 0; a < 48; a++) for (let q = q0; q <= q1; q += 0.5) {
    const t = a / 48 * Math.PI * 2, x = cx + Math.cos(t) * q, z = cz + Math.sin(t) * q; if (rockAt(floor, x, z) < R + 1.25 || pitAt(floor, x, z) < R + 1 || !free(x, z, R + 0.3)) continue;
    let way = 99; for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) way = Math.min(way, segDist(x, z, l.pts[i - 1], l.pts[i])); if (way < R + lane) continue;
    const s = -(Math.cos(t) + Math.sin(t)) * 0.7071 * 3 + Math.min(1, way / 5) - Math.abs(q - (q0 + q1) / 2) * 0.12; if (s > bs) { bs = s; best = { x, z, rot: Math.atan2(cx - x, cz - z) }; }
  }
  return best;
}
// more circles that stop feet, for what is longer than it is wide: [across, out from the wall, metres]
const more = (floor, at, list) => { const c = Math.cos(at.rot), s = Math.sin(at.rot), prop = floor.props.length - 1; for (const [u, v, r] of list) { const x = at.x + c * u + s * v, z = at.z - s * u + c * v; addSolid(floor, { x, z, r, prop }); floor.busy.push([x, z, r + 0.3]); } };
const fits = (floor, at, list, free) => { const c = Math.cos(at.rot), s = Math.sin(at.rot); return list.every(([u, v, r]) => { const x = at.x + c * u + s * v, z = at.z - s * u + c * v; return rockAt(floor, x, z) > r + 0.1 && pitAt(floor, x, z) > r + 0.6 && free(x, z, r + 0.2) && !floor.links.some(l => l.pts.some((p, i) => i && segDist(x, z, l.pts[i - 1], p) < r + 1.1)); }); };
// What a side room is about: one of these each. A toppled giant with its gills alight, a stair of shelves up the wall, a grove of coral.
const PIECES = {
  fallen: { gap: 1.0, r: 1.35, solids: [[0.05, 1.6, 0.6], [0.2, 2.4, 0.42], [0.42, 3.1, 0.5]] },
  stair: { gap: 0.5, r: 0.55, solids: [[-1.35, 0.12, 0.6], [1.35, 0.12, 0.6]] },
  grove: { gap: 1.25, r: 0.75, solids: [[-1.3, 0.1, 0.4], [1.25, 0.05, 0.4]] },
};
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
    const boss = floor.rooms.at(-1), away = (x, z, R) => free(x, z, R) && Math.hypot(x - floor.exit[0], z - floor.exit[1]) > 5;
    // she stands out on the floor behind the fight, near enough to be in every picture of it; only a cramped hall puts her back to the wall
    const m = openSpot(floor, boss, 1.9, 8.6, 10.6, away, 1.4) || against(floor, boss, 1.1, 1.9, away, -0.6);
    if (m) put(floor, 'mother', m, 1.9, 2.6);
    // one giant a room is the lamp of the room; what answers it hangs on the far side
    for (const n of floor.rooms) {
      if (n.type !== 'side' && n.type !== 'boss' && n.type !== 'gulf') { const g = against(floor, n, 1.15, 0.66, (x, z, R) => free(x, z, R) && Math.hypot(x - floor.start[0], z - floor.start[1]) > 3); if (g) { put(floor, 'giant', g, 0.66, 2.2, { s: 1.32, key: true }); n.key = [g.x, g.z]; } }
      else if (n === boss && m) n.key = [m.x, m.z];
    }
    // the gulf's bridge has a goal: a giant alight on the far bank, a little to the side of where one lands
    for (const n of floor.rooms) if (n.type === 'gulf') { const b = floor.bridges.find(b => b.room === n.i) || floor.bridges[0]; if (!b) continue; const L = Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) || 1, ux = (b.b[0] - b.a[0]) / L, uz = (b.b[1] - b.a[1]) / L; let best = null, bs = -1e9;
      for (const [wall, edge, room, path, far] of [[2.4, 1.9, 1.1, 2.5, 11], [3.4, 1.3, 0.9, 1.7, 14], [5, 1.1, 0.75, 1.3, 16]]) if (!best) for (let d = 1; d < far; d += 0.5) for (let s = -7; s <= 7; s += 0.5) { let x = b.b[0] + ux * d - uz * s, z = b.b[1] + uz * d + ux * s; const v = rockAt(floor, x, z); if (v < 1 || v > wall || pitAt(floor, x, z) < edge || !free(x, z, room) || floor.links.some(l => l.pts.some((p, i) => i && segDist(x, z, l.pts[i - 1], p) < path))) continue; const [gx, gz] = gradient(floor, floor.rock, x, z, 1.2), k = -(gx * ux + gz * uz) * 2 - Math.abs(Math.abs(s) - 2.6) * 0.5 - Math.abs(d - 4) * 0.12; if (k > bs) { bs = k; best = { x, z, rot: Math.atan2(gx, gz) }; } }
      if (best) { put(floor, 'giant', best, 0.66, 2.2, { s: 1.32, key: true }); n.key = [best.x, best.z]; } }
    // the lair's burning heart: always there. On the floor behind the fight, else at a wall, else only the knot of its roots
    for (const n of floor.rooms) if (n.type === 'lair') {
      let at = null, s = 1.1; for (; s > 0.6 && !at; s -= 0.15) at = openSpot(floor, n, 0.95 * s, 4.6, 7.4, free) || against(floor, n, 0.95 * s + 0.25, 0.95 * s, free); s += 0.15;
      if (at) put(floor, 'pillar', at, 0.95 * s, 2.2, { s }); else { const k = openSpot(floor, n, 0.2, 2.5, 7, () => true, 0) || { x: n.cx, z: n.cz - 2, rot: 0 }; floor.props.push({ name: 'knot', x: k.x, z: k.z, rot: k.rot, s: 1.2, r: 0, v: 0 }); }
      const u = openSpot(floor, n, 0.42, 6, n.r, (x, z, R) => free(x, z, R + 1.2)); if (u) put(floor, 'umbrella', u, 0.42, 2.2);
    }
    { let turn = r.int(0, 2); const all = Object.keys(PIECES);
      for (const n of floor.rooms) if (n.type === 'side') { let best = null; for (let k = 0; k < 3; k++) { const name = all[(turn + k) % 3], P = PIECES[name], at = against(floor, n, P.gap, P.r, (x, z, R) => { if (!free(x, z, R) || floor.chests.some(c => Math.hypot(c.x - x, c.z - z) < R + 1.6)) return false; const [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); return fits(floor, { x, z, rot: Math.atan2(gx, gz) }, P.solids, free); }); if (at && (!best || at.good > best.at.good + 0.3)) best = { name, P, at }; if (best && best.at.good > 0.35) break; }
        // (a wall that is cut down for the camera above would cut the piece down with it: the next one is tried first)
        if (best) { const { name, P, at } = best; put(floor, name, at, P.r, P.r + 0.5); more(floor, at, P.solids); n.key = [at.x, at.z]; n.piece = name; } turn++; } }
    for (const n of floor.rooms) {
      const mine = floor.lights.filter(l => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 1.5), [a, b] = hues(n); if (!mine.length) continue; const k = n.key || [n.cx, n.cz - n.r];
      mine.sort((p, q) => Math.hypot(q.x - k[0], q.z - k[1]) - Math.hypot(p.x - k[0], p.z - k[1])); mine.forEach((l, i) => { l.color = i < Math.max(1, mine.length * 0.4) ? b : a; const warm = l.color === b && n.type === 'den'; l.power = i ? (warm ? 1.05 : 0.62) : 2.0; l.reach = i ? (warm ? 9 : 7.5) : 11; l.mine = true; });
    }
    // the halls carry the colour of the room they lead to
    for (const l of floor.lights) if (!l.mine) { let to = floor.rooms[0], d = 1e9; for (const k of floor.links) for (let i = 0; i + 1 < k.pts.length; i++) { const e = segDist(l.x, l.z, k.pts[i], k.pts[i + 1]); if (e < d) { d = e; to = floor.rooms[k.b] || to; } } l.color = hues(to)[l.seed % 3 ? 0 : 1]; l.power = 1.95; l.reach = 8.5; }
    // the tables put puffballs on the lip of a pit: a bridge stays clear from end to end
    for (const b of floor.bridges) for (let i = 0; i <= 12; i++) floor.busy.push([b.a[0] + (b.b[0] - b.a[0]) * i / 12, b.a[1] + (b.b[1] - b.a[1]) * i / 12, b.w / 2]);
  },
  props: [
    // one of each room's own big thing first, while there is room for it
    { name: 'desk', r: 1.15, where: 'wall', gap: 0.95, per: 0.035, tries: 900, rooms: ['start'], s: [1, 1] },
    { name: 'giant', r: 0.5, where: 'wall', gap: 1.05, per: 0.7, rooms: ['start', 'den', 'lair', 'boss'], s: [0.7, 1.0], space: 1.9 },
    { name: 'umbrella', r: 0.42, where: 'floor', per: 0.24, rooms: ['den'], s: [0.8, 1.1], space: 2.2 },
    { name: 'shelves', r: 0.5, where: 'wall', gap: 0.3, per: 0.9, s: [0.85, 1.15], space: 0.9 },
    { name: 'shelves', r: 0.45, where: 'tunnel', per: 0.3, s: [0.75, 1] },
    { name: 'coral', r: 0.42, where: 'wall', gap: 0.9, per: 0.75, rooms: ['side', 'lair', 'boss'], s: [0.8, 1.35] },
    { name: 'coral', r: 0.42, where: 'wall', gap: 0.9, per: 0.5, rooms: ['den'], s: [0.9, 1.35] },
    { name: 'trio', r: 0.5, where: 'wall', gap: 0.75, per: 1.7, s: [0.75, 1.3] },
    { name: 'trio', r: 0.5, where: 'floor', per: 0.35, s: [0.7, 1.1] },
    { name: 'parcels', r: 0.8, where: 'wall', gap: 0.95, per: 0.7, s: [0.85, 1.15] },
    { name: 'puffs', r: 0.4, where: 'edge', per: 0.4, s: [0.7, 1.2] },
    { name: 'puffs', r: 0.4, where: 'wall', per: 0.6, s: [0.6, 1.1] },
  ],
};

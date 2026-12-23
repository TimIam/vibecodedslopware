// dun_lost_and_found: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Bits of rooms afloat in a starry nothing, walled in with heaps of what people lost. Halls are roomy, rooms are round and odd, holes are common.
import { sample, segDist } from '../cave.js';
const L = ['den', 'lair', 'side', 'start'], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const PLAZA = 0.66;                                  // the claims desk's round floor, in shares of the boss room's radius
export default {
  style: 'mixed',
  shape: { shapes: ['blob', 'ngon', 'bean', 'hall', 'blob'], boss: 'arena', wobble: 0.75, k: 1.4 },
  tunnel: [1.9, 3.1],
  gap: [6, 13],                                            // enough nothing between the islands to see that they are islands
  pit: { kind: 'void', bridges: ['solid', 'clear'], width: [7, 10], pools: 0.45 },
  surface: { kind: 'lint', share: 0.2 },
  lights: { name: 'lamp', every: 9.6, y: 1.95, out: 0.5, r: 0.22, colors: ['#ffab4a', '#ffab4a', '#ffb45e', '#ffa040', '#ffab4a', '#a78ae6'] },
  /** The boss's room is a stage: a round floor in the nothing, with a way to it, a way out, and the heaps on the far side of the gap. */
  place(floor, r) {
    const b = floor.rooms.at(-1), R = b.r * PLAZA, door = floor.links.find(l => l.b === b.i), p = door.pts.at(-2), axis = Math.atan2(b.cz - p[1], b.cx - p[0]), out = [], { w, h, ox, oz, cell, rock, pit, walk } = floor;
    // what stays firm: the halls, the way to the exit, and round everything that was put here before
    const ways = floor.links.filter(l => l.a === b.i || l.b === b.i).flatMap(l => l.pts.slice(1).map((q, i) => [l.pts[i], q])), busy = floor.busy.filter(q => Math.hypot(q[0] - b.cx, q[1] - b.cz) < b.r + 4 && !floor.lights.some(l => l.x === q[0] && l.z === q[1]));
    const firm = (x, z) => { let v = Math.max(3.4 - Math.hypot(x - floor.exit[0], z - floor.exit[1]), 2.4 - segDist(x, z, [b.cx, b.cz], floor.exit)); for (const q of ways) v = Math.max(v, 2.5 - segDist(x, z, ...q)); for (const q of busy) v = Math.max(v, q[2] + 0.9 - Math.hypot(x - q[0], z - q[1])); return v; };
    const a0 = r() * 6, edge = a => R + 0.6 + 0.16 * Math.sin(a * 11 + a0) + 0.12 * Math.sin(a * 23 + a0 * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ox + i * cell, z = oz + j * cell, d = Math.hypot(x - b.cx, z - b.cz), k = j * w + i; if (d > b.r + 3 || rock[k] < -4) continue;
      const v = Math.max(edge(Math.atan2(z - b.cz, x - b.cx)) - d, firm(x, z)); if (v < pit[k]) { pit[k] = v; if (v < walk[k]) walk[k] = v; if (floor.surf) floor.surf[k] = Math.min(floor.surf[k], v - 0.4); }
    }
    floor.pitKind ||= 'void'; floor._open = null; floor.plaza = { x: b.cx, z: b.cz, r: R };
    // the question hangs over the gap, beyond the boss as you come in, but on a side the camera above looks at
    let best = null; for (let i = 0; i < 25; i++) { const a = -Math.PI * 0.75 + (i - 12) * 0.095, x = b.cx + Math.cos(a) * (R + 2.1), z = b.cz + Math.sin(a) * (R + 2.1), s = 1.1 * Math.cos(a - axis) + 0.9 * Math.cos(a + Math.PI * 0.75) - (firm(x, z) > -1.3 ? 1.2 : 0); if (!best || s > best.s) best = { s, a, x, z }; }
    floor.ask = { x: best.x, z: best.z, a: best.a };
    // lamps that have lost their floor float on, as lanterns; the others here are turned low, so that there is one light in the room
    const gone = new Set(); for (const l of floor.lights) { if (Math.hypot(l.x - b.cx, l.z - b.cz) > b.r + 1.5) continue; l.power = 1.15; if (sample(floor, pit, l.x, l.z) < 0.7) { gone.add(l.x + ',' + l.z); l.name = 'afloat'; l.y = 1.5; l.x += l.nx * 0.7; l.z += l.nz * 0.7; l.power = 0.9; } }
    floor.solids = floor.solids.filter(s => !(s.light && gone.has(s.x + ',' + s.z)));
    // the claims desk: lengths of it round the rim, facing in, either side of the question
    for (const [k, a] of [-0.62, -0.42, 0.42, 0.62].entries()) { const t = best.a + a, x = b.cx + Math.cos(t) * (R - 0.35), z = b.cz + Math.sin(t) * (R - 0.35); if (firm(x, z) > -1 && busy.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + 1.4)) continue; if (ways.some(q => segDist(x, z, ...q) < 2.9) || Math.hypot(x - floor.exit[0], z - floor.exit[1]) < 3.6) continue; out.push({ name: 'claims_counter', x, z, rot: Math.atan2(b.cx - x, b.cz - z), r: 0.72, s: 1, v: k + clamp(Math.floor(r() * 3), 0, 2), space: 1 }); }
    return out;
  },
  props: [
    { name: 'claims_counter', r: 0.8, where: 'wall', per: 0.25, s: [1, 1], rooms: ['boss'], gap: 0.72 },
    { name: 'luggage_tower', r: 0.62, where: 'wall', per: 0.7, s: [0.85, 1.1] },
    { name: 'lone_door', r: 0.72, where: 'floor', per: 0.42, s: [0.95, 1.1], rooms: L },
    { name: 'tall_clock', r: 0.42, where: 'wall', per: 0.45, s: [0.95, 1.12] },
    { name: 'phone_booth', r: 0.72, where: 'wall', per: 0.2, s: [1, 1.05], rooms: ['den', 'lair', 'side'] },
    { name: 'balloon_trunk', r: 0.6, where: 'wall', per: 0.4 },
    { name: 'armchair', r: 0.6, where: 'floor', per: 0.4, rooms: L },
    { name: 'claim_post', r: 0.24, where: 'floor', per: 0.35, rooms: L },
    { name: 'rocking_horse', r: 0.55, where: 'floor', per: 0.18, rooms: ['den', 'side'] },
    { name: 'lost_teddy', r: 0.42, where: 'wall', per: 0.45, s: [0.9, 1.35] },
    { name: 'suitcases', r: 0.52, where: 'wall', per: 0.9 },
    { name: 'suitcases', r: 0.5, where: 'tunnel', per: 0.35 },
    { name: 'litter', r: 0, where: 'floor', per: 2.4, s: [0.75, 1.1], cluster: 2 },
    { name: 'litter', r: 0, where: 'wall', per: 4, s: [0.8, 1.2], gap: 0.6, face: false, cluster: 2 },
    { name: 'dust_bunny', r: 0, where: 'floor', per: 1.6, s: [0.7, 1.3], cluster: 3 },
  ],
};

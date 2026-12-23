// dun_ember_warehouse: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A warehouse that fell into a lava cavern: straight aisles and halls where the building still stands, a cave's bends
// where it does not. The look, and what stands inside the walls (racks, basalt, falls), is ember_warehouse-view.js.
import { gradient, pitAt, rockAt, segDist } from '../cave.js';

// What leads each room is stood here, before the tables deal out the rest: the bonfire of a den near its middle, the furnace of a
// side room on a wall one looks at, and a cold floodlight across from either. First of all the ways are roped off: nothing
// solid stands in the mouth of a hall, or on the last metres before the boss's gate.
function place(floor, r, free, put) {
  const boss = floor.rooms.at(-1), way = (x, z) => { let d = 99; for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i])); return d; };
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < L; d += 0.9) { const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L, mouth = [l.a, l.b].some(k => { const n = floor.rooms[k], q = Math.hypot(x - n.cx, z - n.cz) - n.r; return Math.abs(q) < 2.6 || (n === boss && q > 0 && q < 9); }); if (mouth) floor.busy.push([x, z, 1.6]); }
  }
  // the lamps between the rooms burn low: the halls are dark but for their pools (ember_warehouse-view.js hangs a lamp at every bend and before every gate)
  for (const l of floor.lights) if (!floor.rooms.some(n => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 0.5)) l.power = 0.75;
  const wallOf = n => { const out = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let q = 1; while (q < n.r + 5 && rockAt(floor, n.cx + dx * q, n.cz + dz * q) > 0.05) q += 0.2; if (q > n.r + 4) continue; const x = n.cx + dx * q, z = n.cz + dz * q, [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); if (gx || gz) out.push({ x, z, gx, gz }); } return out; };
  const onWall = (n, R, out, need, score) => { let best = null, bs = -1e9; for (const w of wallOf(n)) { const x = w.x + w.gx * out, z = w.z + w.gz * out; if (Math.abs(rockAt(floor, x, z) - out) > 0.35 || pitAt(floor, x, z) < R + 0.5 || way(x, z) < R + need || !free(x, z, R + 0.1)) continue; const s = score(w) + r() * 0.2; if (s > bs) { bs = s; best = { ...w, x, z, rot: Math.atan2(w.gx, w.gz) }; } } return best; };
  const seen = w => (w.gx + w.gz) * 0.7071;                       // 1: it looks straight at the classic camera
  for (const n of floor.rooms) {
    let hot = null;
    if (n.type === 'side') for (const [s, need] of [[1.28, 1.2], [1.12, 0.9], [1, 0.6]]) { const w = onWall(n, 1.08 * s, 1.14 * s, need, w => seen(w) * 3); if (!w) continue; put('kiln', w.x, w.z, { r: 1.08, rot: w.rot, s, space: 1.9 }); hot = w; for (const d of [2.2, 3.6, 5]) floor.busy.push([w.x + w.gx * d, w.z + w.gz * d, 1]); break; }
    else if (n.type === 'den') { let bs = 1e9; for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * n.r * 0.72, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 2.6 || pitAt(floor, x, z) < 2 || way(x, z) < 2.7 || !free(x, z, 1.6)) continue; const s = d - (Math.cos(a) + Math.sin(a)) * -1.2; if (s < bs) { bs = s; hot = { x, z }; } } if (hot) put('pyre', hot.x, hot.z, { r: 1.3, rot: r() * 6.28, s: 1.05, space: 2.4 }); }
    if (n.type !== 'side' && n.type !== 'den') continue;
    const at = hot || { x: n.cx, z: n.cz }, far = w => Math.hypot(w.x - at.x, w.z - at.z) / n.r + seen(w) * 0.35 - Math.max(0, 1 - Math.min(...floor.lights.map(l => Math.hypot(l.x - w.x, l.z - w.z))) / 2), w = onWall(n, 0.32, 0.55, 0.9, far) || onWall(n, 0.32, 0.5, 0.3, far); if (w) put('flood', w.x, w.z, { r: 0.32, rot: Math.atan2(at.x - w.x, at.z - w.z) * 0.5 + w.rot * 0.5 + (Math.abs(Math.atan2(at.x - w.x, at.z - w.z) - w.rot) > Math.PI ? Math.PI : 0), s: 1 });
  }
}

export default {
  place,
  style: 'built',
  shape: { shapes: ['hall', 'hall', 'ngon', 'cross', 'arena', 'bean'], boss: 'ngon', wobble: 0.28, k: 0.5 },
  tunnel: [1.9, 3.0],
  gap: [5, 11],
  pit: { kind: 'lava', bridges: ['solid', 'solid'], pools: 0.65, width: [7, 10], moat: 2.5 },
  surface: { kind: 'embers', share: 0.14, clear: 0.68 },      // clear: none this near the middle of the boss's room (in shares of its radius): his floor has to be read
  lights: { name: 'worklight', every: 11.5, y: 2.55, out: 0.32, colors: ['#8fc4ff', '#8fc4ff', '#ff9a4a'] },
  props: [
    // (the bonfires, the small furnaces and the floodlights: place, above.) The lair's: the crane pours into it
    { name: 'mould', r: 1.2, where: 'wall', per: 0.32, s: [1.0, 1.0], gap: 1.45, rooms: ['lair'], space: 6 },
    { name: 'forklift', r: 1.05, where: 'wall', per: 0.32, s: [0.95, 1.05], gap: 1.2, rooms: ['start', 'den', 'lair', 'side', 'gulf'] },
    { name: 'rack', r: 1.0, where: 'floor', per: 0.55, s: [0.95, 1.1], rooms: ['den', 'lair', 'side', 'gulf'] },
    { name: 'crucible', r: 0.85, where: 'wall', per: 0.28, s: [0.9, 1.15], gap: 0.95, rooms: ['lair', 'side', 'boss', 'gulf'] },
    { name: 'crates', r: 0.78, where: 'wall', per: 1.1, s: [0.85, 1.15], gap: 0.85 },
    { name: 'ingots', r: 0.62, where: 'wall', per: 0.35, s: [0.9, 1.15], gap: 0.75 },
    { name: 'slag', r: 0.62, where: 'wall', per: 0.9, s: [0.7, 1.5], gap: 0.55, face: false },
    { name: 'drum', r: 0.34, where: 'wall', per: 0.7, cluster: 3, s: [0.9, 1.1], gap: 0.5 },
    { name: 'girder', r: 0.4, where: 'floor', per: 0.22, s: [0.9, 1.1], rooms: ['den', 'lair', 'side'] },
    { name: 'bollard', r: 0.16, where: 'edge', per: 0.8, s: [0.95, 1.05], space: 1.3 },
    { name: 'cone', r: 0, where: 'floor', per: 0.5, s: [0.85, 1.1], space: 0.5 },
    { name: 'wetfloor', r: 0, where: 'floor', per: 0.18, s: [0.95, 1.05], space: 0.6 },
    { name: 'debris', r: 0, where: 'floor', per: 1.3, s: [0.8, 1.3] },
    { name: 'rubble', r: 0, where: 'wall', per: 3.2, s: [0.6, 1.3], gap: 0.3, face: false },
  ],
};

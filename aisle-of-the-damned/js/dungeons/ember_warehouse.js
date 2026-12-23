// dun_ember_warehouse: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A warehouse that fell into a lava cavern: straight aisles and halls where the building still stands, a cave's bends
// where it does not. The look, and what stands inside the walls (racks, basalt, falls), is ember_warehouse-view.js.
import { addSolid, gradient, pitAt, rockAt, segDist } from '../cave.js';

// What leads a room, and the light that goes with it (ember_warehouse-view.js): own: metres round it where nothing is in its fire's way,
// out: how far its middle stands from the wall, more: what else stops feet [along the wall, out from it, r]
export const LEADS = {
  pyre: { r: 1.3, own: 1.5 },
  spill: { r: 0.95, own: 2.4, out: 1.2, more: [[-1.45, -0.2, 0.8], [1.45, -0.1, 0.8]] },      // a rack that came down along its wall, burning, its goods in front of it
  ram: { r: 1.0, own: 2.6, out: 2.35, more: [[-0.72, -1.55, 0.72], [0.72, -1.55, 0.72]] },    // a forklift that went into a rack, in a burning puddle
  blaze: { r: 0.62, own: 0.9, out: 0.8, more: [] },                                           // where none of them fits: a drum somebody warms his hands on
  kiln: { r: 1.08, own: 1.3, out: 1.14, more: [] },
  mould: { r: 1.2, own: 1.5, out: 1.45, more: [] },                                           // the bed the crane pours into
};

// What leads each room is stood here, before the tables deal out the rest: a fire in every den (three kinds of it, never the same twice
// running), a small furnace in every side room, the casting bed in every lair, on a wall one looks at, and a cold floodlight across
// from it. First of all the ways are roped off: nothing solid stands in the mouth of a hall, or on the last metres before the boss's gate.
function place(floor, r, free, put) {
  const boss = floor.rooms.at(-1), way = (x, z) => { let d = 99; for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i])); return d; }, lanes = [];
  for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) {
    const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < L; d += 0.9) { const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L, mouth = [l.a, l.b].map(k => floor.rooms[k]).find(n => { const q = Math.hypot(x - n.cx, z - n.cz) - n.r; return (q > (n.r < 8 ? -1.2 : -2.6) && q < 2.6) || (n === boss && q > 0 && q < 9); }); if (mouth) floor.busy.push([x, z, mouth.r < 8 ? 1 : 1.6]); else if (floor.rooms.some(n => (n.type === 'den' || n.type === 'side') && Math.hypot(x - n.cx, z - n.cz) < n.r)) lanes.push([x, z, 0.4]); }
  }
  // the lamps between the rooms burn low: the halls are dark but for their pools (ember_warehouse-view.js hangs a lamp at every bend and before every gate)
  for (const l of floor.lights) if (!floor.rooms.some(n => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 0.5)) l.power = 0.75;
  // the coals keep to the sides of a lair: its middle is for the foreman and what the crane throws across it
  if (floor.surf) for (const n of floor.rooms) if (n.type === 'lair') { const R = n.r * 0.55, at = (v, o) => Math.round((v - o) * 2); for (let j = Math.max(0, at(n.cz - R - 8, floor.oz)); j < Math.min(floor.h, at(n.cz + R + 8, floor.oz)); j++) for (let i = Math.max(0, at(n.cx - R - 8, floor.ox)); i < Math.min(floor.w, at(n.cx + R + 8, floor.ox)); i++) { const k = j * floor.w + i, d = Math.hypot(floor.ox + i * 0.5 - n.cx, floor.oz + j * 0.5 - n.cz) - R; if (d < floor.surf[k]) floor.surf[k] = d; } }
  const walls = new Map(), wallOf = n => { if (!walls.has(n)) walls.set(n, looked(n)); return walls.get(n); };
  const looked = n => { const out = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); let q = 1; while (q < n.r + 5 && rockAt(floor, n.cx + dx * q, n.cz + dz * q) > 0.05) q += 0.2; if (q > n.r + 4) continue; const x = n.cx + dx * q, z = n.cz + dz * q, [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); if (gx || gz) out.push({ x, z, gx, gz }); }
    // (what one does not see from the middle has walls too)
    for (let z = n.cz - n.r - 1; z < n.cz + n.r + 1; z += 0.75) for (let x = n.cx - n.r - 1; x < n.cx + n.r + 1; x += 0.75) { const d = rockAt(floor, x, z); if (d < 0.1 || d > 0.9 || Math.hypot(x - n.cx, z - n.cz) > n.r + 1) continue; const [gx, gz] = gradient(floor, floor.rock, x, z, 1.2); if (gx || gz) out.push({ x: x - gx * d, z: z - gz * d, gx, gz }); } return out; };
  // the best place along a room's wall for something R across with its middle `out` from it; more: the rest of its feet
  const onWall = (n, R, out, need, score, more = []) => { let best = null, bs = -1e9; for (const w of wallOf(n)) { const x = w.x + w.gx * out, z = w.z + w.gz * out; if (Math.abs(rockAt(floor, x, z) - out) > 0.35 || pitAt(floor, x, z) < R + 0.5 || way(x, z) < R + need || !free(x, z, R + 0.1)) continue; if (more.some(([u, v, q]) => { const X = x + w.gz * u + w.gx * v, Z = z - w.gx * u + w.gz * v; return Math.abs(rockAt(floor, X, Z) - out - v) > 0.55 || pitAt(floor, X, Z) < q + 0.4 || way(X, Z) < q + need || !free(X, Z, q + 0.1); })) continue; const s = score(w) + r() * 0.2; if (s > bs) { bs = s; best = { ...w, x, z, rot: Math.atan2(w.gx, w.gz) }; } } return best; };
  const seen = w => (w.gx + w.gz) * 0.7071;                       // 1: it looks straight at the classic camera
  const stand = (n, name, s, need) => { const K = LEADS[name], more = K.more.map(q => q.map(v => v * s)), w = onWall(n, K.r * s, K.out * s, need, w => seen(w) * 3, more); if (!w) return null;
    put(name, w.x, w.z, { r: K.r, rot: w.rot, s, space: K.r * s + (n.r < 7.6 ? 0.1 : 0.6) }); const prop = floor.props.length - 1; floor.props[prop].key = true; for (const [u, v, q] of more) { const x = w.x + w.gz * u + w.gx * v, z = w.z - w.gx * u + w.gz * v; addSolid(floor, { x, z, r: q, prop }); floor.busy.push([x, z, q + 0.1]); }
    if (n.r > 7.6) for (const d of [1.8, 3]) floor.busy.push([w.x + w.gx * d, w.z + w.gz * d, 0.5]); return w; };      // (and nothing in front of it. key: js/cave.js leaves it where it is when it opens up a corner)
  const bonfire = (n, s, wide) => { let hot = null, bs = 1e9; for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * n.r * 0.72, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 1.3 * s + 1.25 || pitAt(floor, x, z) < 2 || way(x, z) < 1.3 * s + wide || !free(x, z, 1.6 * s)) continue; const q = d - (Math.cos(a) + Math.sin(a)) * -1.2; if (q < bs) { bs = q; hot = { x, z }; } } if (hot) put('pyre', hot.x, hot.z, { r: 1.3, rot: r() * 6.28, s, space: n.r < 7.6 ? 1.4 * s : 1.6 * s + 0.7 }), floor.props.at(-1).key = true; return hot; };
  const den = (n, name, ease) => name === 'pyre' ? bonfire(n, ease ? 0.85 : 1.05, ease ? 1.0 : 1.35) : ease ? stand(n, name, 1, 0.7) || stand(n, name, 0.86, 0.5) : stand(n, name, 1.08, 1.1);
  // a piece of floor by the fire that the tables leave alone, for what a quest will want to put there (js/cave.js lets go of it afterwards)
  const spare = (n, hot) => { hot ||= { x: n.cx, z: n.cz }; let best = null; for (const R of [2.7, 2.3, 1.95, 1.7]) { let bs = 1e9; for (let z = n.cz - n.r; z < n.cz + n.r; z += 0.5) for (let x = n.cx - n.r; x < n.cx + n.r; x += 0.5) { if (Math.hypot(x - n.cx, z - n.cz) > n.r * 0.88 || rockAt(floor, x, z) < R || pitAt(floor, x, z) < R || !free(x, z, R)) continue; const q = Math.abs(Math.hypot(x - hot.x, z - hot.z) - 4) - Math.min(2, way(x, z)) * 1.5; if (q < bs) { bs = q; best = [x, z, R - 0.1, true]; } } if (best) { floor.busy.push(best); break; } } };
  const kinds = ['pyre', 'spill', 'ram']; let turn = r.int(0, 2), last = '';
  for (const n of floor.rooms) {
    let hot = null;
    if (n.type === 'side') for (const [s, need] of [[1.28, 1.2], [1.12, 0.9], [1, 0.6], [0.88, 0.4]]) if ((s < 1.05 || n.r > 6.3) && (hot ||= stand(n, 'kiln', s, need))) break;
    if (n.type === 'lair') for (const [s, need] of [[1.12, 1.4], [1, 1], [0.88, 0.6]]) if (hot ||= stand(n, 'mould', s, need)) break;
    if (n.type === 'den') { const order = [0, 1, 2].map(i => kinds[(turn + i) % 3]).sort((a, b) => (a === last) - (b === last)); for (const ease of [0, 1]) for (const k of order) if (!hot && k !== last && (k !== 'ram' || n.r > 7.6 || ease) && (hot = den(n, k, ease))) { last = k; turn = kinds.indexOf(k) + 1; } }
    if (n.type === 'den' || n.type === 'side' || n.type === 'lair') for (const [s, need] of [[1, 0.8], [1, 0.45], [0.85, 0.25], [0.7, 0]]) if (!hot && (hot = stand(n, 'blaze', s, need))) last = 'blaze';
    if (n.type === 'side' || n.type === 'den') { spare(n, hot); spare(n, hot); }      // (one for the chest)
    if ((n.type !== 'side' && n.type !== 'den') || n.r < 6.4) continue;      // (a small room keeps its floor: its cold light hangs from a chain)
    const at = hot || { x: n.cx, z: n.cz }, far = w => Math.hypot(w.x - at.x, w.z - at.z) / n.r + seen(w) * 0.35 - Math.max(0, 1 - Math.min(...floor.lights.map(l => Math.hypot(l.x - w.x, l.z - w.z))) / 2), w = onWall(n, 0.32, 0.55, 0.9, far) || onWall(n, 0.32, 0.5, 0.3, far); if (w) put('flood', w.x, w.z, { r: 0.32, rot: Math.atan2(at.x - w.x, at.z - w.z) * 0.5 + w.rot * 0.5 + (Math.abs(Math.atan2(at.x - w.x, at.z - w.z) - w.rot) > Math.PI ? Math.PI : 0), s: 1 });
  }
  // what a quest or a chest stands on is not the middle of the way: it goes to the side, by the fire. Unless the room is too small to be choosy
  for (const n of floor.rooms) { if (n.type !== 'den' && n.type !== 'side') continue; const mine = lanes.filter(q => Math.hypot(q[0] - n.cx, q[1] - n.cz) < n.r); let room = 0; for (let z = n.cz - n.r; z < n.cz + n.r; z += 0.5) for (let x = n.cx - n.r; x < n.cx + n.r; x += 0.5) if (Math.hypot(x - n.cx, z - n.cz) < n.r * 0.9 && rockAt(floor, x, z) > 2 && pitAt(floor, x, z) > 2 && free(x, z, 2) && mine.every(q => Math.hypot(q[0] - x, q[1] - z) > 2.4)) room++; if (room > 60) floor.busy.push(...mine); }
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
    // (what leads the rooms, and the floodlights: place, above)
    { name: 'forklift', r: 1.05, where: 'wall', per: 0.24, s: [0.95, 1.05], gap: 1.2, rooms: ['start', 'lair', 'gulf'] },
    { name: 'rack', r: 1.0, where: 'floor', per: 0.36, s: [0.95, 1.1], rooms: ['lair', 'gulf'] },
    { name: 'crucible', r: 0.85, where: 'wall', per: 0.28, s: [0.9, 1.15], gap: 0.95, rooms: ['boss', 'gulf'] },
    { name: 'crates', r: 0.78, where: 'wall', per: 1.1, s: [0.85, 1.15], gap: 0.85 },
    { name: 'ingots', r: 0.62, where: 'wall', per: 0.35, s: [0.9, 1.15], gap: 0.75, rooms: ['start', 'den', 'lair', 'gulf', 'boss'] },
    { name: 'slag', r: 0.62, where: 'wall', per: 0.9, s: [0.7, 1.5], gap: 0.55, face: false, rooms: ['start', 'den', 'lair', 'gulf', 'boss'] },
    { name: 'drum', r: 0.34, where: 'wall', per: 0.7, cluster: 3, s: [0.9, 1.1], gap: 0.5 },
    { name: 'girder', r: 0.4, where: 'floor', per: 0.22, s: [0.9, 1.1], rooms: ['lair', 'gulf'] },
    { name: 'bollard', r: 0.16, where: 'edge', per: 0.8, s: [0.95, 1.05], space: 1.3 },
    { name: 'cone', r: 0, where: 'floor', per: 0.5, s: [0.85, 1.1], space: 0.5 },
    { name: 'wetfloor', r: 0, where: 'floor', per: 0.18, s: [0.95, 1.05], space: 0.6 },
    { name: 'debris', r: 0, where: 'floor', per: 1.3, s: [0.8, 1.3] },
    { name: 'rubble', r: 0, where: 'wall', per: 3.2, s: [0.6, 1.3], gap: 0.3, face: false },
  ],
};

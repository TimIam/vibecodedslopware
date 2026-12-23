// dun_lost_and_found: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// Bits of rooms afloat in a starry nothing, walled in with heaps of what people lost. Halls are roomy, rooms are round and odd, holes are common.
import { sample, gradient, segDist, addSolid } from '../cave.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// the set piece on a room's best wall, by its name in the view
const SETS = { start: ['arrivals'], den: ['clockWall', 'giantTeddy', 'sockLine'], side: ['reading', 'umbrellaTree'], lair: ['stairWell', 'doorStack'], gulf: ['umbrellaTree'], boss: ['lanternPeak'] };
// every kind of room has a second colour beside the gold of its lamps
const HUES = { start: ['#ffab4a', '#ffb45e', '#a78ae6'], den: ['#ffa83e', '#55c9c6'], lair: ['#ff86a6'], side: ['#ffa640', '#ac8cf0'], gulf: ['#ffab4a', '#7f9cff'], boss: ['#ffab4a'] };
const waysOf = (floor, i) => floor.links.filter(l => i == null || l.a === i || l.b === i).flatMap(l => l.pts.slice(1).map((q, k) => [l.pts[k], q]));

/** Each room's best wall: one the camera above looks at (it looks north-west), solid enough behind, with no hall through it. The boss's is behind the question. */
export function anchorsOf(floor) {
  const nearLink = (x, z) => floor.links.some(l => l.pts.some((q, i) => i && segDist(x, z, l.pts[i - 1], q) < l.w / 2 + 2.2));
  return floor.rooms.map(n => {
    let best = null; const ask = n.type === 'boss' && floor.ask;
    for (let i = 0; i < (ask ? 1 : 25); i++) {
      const a = ask ? ask.a : -Math.PI * 0.75 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.14, c = Math.cos(a), s = Math.sin(a); let d = n.r * 0.3; while (d < n.r + 5 && sample(floor, floor.rock, n.cx + c * d, n.cz + s * d) > 0) d += 0.2;
      const x = n.cx + c * d, z = n.cz + s * d, deep = -Math.max(sample(floor, floor.rock, x + c * 1.6, z + s * 1.6), sample(floor, floor.rock, x + c * 3, z + s * 3)), score = Math.min(deep, 1.8) * 2 - Math.abs(a + Math.PI * 0.75) - (nearLink(x, z) ? 5 : 0) - (sample(floor, floor.pit, x, z) < 1 ? 1.5 : 0);
      if (!best || score > best.score) { const g = ask ? [-c, -s] : gradient(floor, floor.rock, x, z, 1.2); best = { x, z, gx: g[0] || -c, gz: g[1] || -s, rot: Math.atan2(g[0] || -c, g[1] || -s), score }; }
    }
    return best;
  });
}
/** A hole of a few steps looks like a mistake: it is floor again. What stays is kept in floor.wells, and light comes up out of it. */
function mendHoles(floor) {
  const { w, h, ox, oz, cell, rock, pit } = floor, seen = new Uint8Array(w * h), gone = [], stay = []; floor.wells = [];
  for (let k = 0; k < w * h; k++) {
    if (seen[k] || pit[k] >= 0) continue; const q = [k]; seen[k] = 1; let area = 0, wide = 0, sx = 0, sz = 0, big = false;
    for (let i = 0; i < q.length; i++) { const c = q[i], x = ox + (c % w) * cell, z = oz + Math.floor(c / w) * cell; if (rock[c] > 0) { area += cell * cell; sx += x; sz += z; wide = Math.max(wide, 2 * Math.min(-pit[c], rock[c])); } for (const n of [c - 1, c + 1, c - w, c + w]) if (n >= 0 && n < w * h && !seen[n] && pit[n] < 0) { seen[n] = 1; q.push(n); } }
    const x = sx / (area / cell / cell || 1), z = sz / (area / cell / cell || 1); big = floor.rooms.some(n => (n.type === 'gulf' || n.type === 'boss') && Math.hypot(n.cx - x, n.cz - z) < n.r + 2);
    if (!big && (area < 12 || wide < 2.5)) gone.push(q); else { for (const c of q) if (pit[c] > -0.8) stay.push(c); if (!big) floor.wells.push({ x, z, r: wide / 2 }); }
  }
  for (const q of gone) { let i0 = w, i1 = 0, j0 = h, j1 = 0; for (const c of q) { const i = c % w, j = Math.floor(c / w); i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const R = 16, near = stay.filter(c => { const i = c % w, j = Math.floor(c / w); return i > i0 - 2 * R && i < i1 + 2 * R && j > j0 - 2 * R && j < j1 + 2 * R; });
    for (let j = Math.max(0, j0 - R); j <= Math.min(h - 1, j1 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(w - 1, i1 + R); i++) { const k = j * w + i; if (seen[k] && pit[k] < 0 && !q.includes(k)) continue; let d = 8; for (const c of near) d = Math.min(d, Math.hypot(c % w - i, Math.floor(c / w) - j) * cell + Math.min(0, pit[c]) + 0.0); if (d > pit[k] || pit[k] < 0) pit[k] = Math.max(d, 0.05); }
  }
}
/** Where feet may go, from the ground as it is now and what stands on it so far. */
function reground(floor) {
  const { w, h, ox, oz, cell, rock, pit, walk, solids, bridges } = floor; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; let v = pit[k]; if (v < 4) for (const b of bridges) v = Math.max(v, b.w / 2 - segDist(ox + i * cell, oz + j * cell, b.a, b.b)); walk[k] = Math.min(rock[k], v); }
  floor.solids = []; for (const s of solids) addSolid(floor, s); floor._open = null; floor.moved = { walk: walk.slice(), solids: floor.solids.length };      // (js/cave.js: if a prop has to go again, this is what it goes back to)
}
export const PLAZA = 0.66;                                  // the claims desk's round floor, in shares of the boss room's radius
export default {
  style: 'mixed',
  shape: { shapes: ['blob', 'ngon', 'bean', 'hall', 'blob'], boss: 'arena', wobble: 0.75, k: 1.4 },
  tunnel: [1.9, 3.1],
  gap: [6, 13],                                            // enough nothing between the islands to see that they are islands
  pit: { kind: 'void', bridges: ['solid', 'clear'], width: [7, 10], pools: 0.45 },
  surface: { kind: 'lint', share: 0.2 },
  lights: { name: 'lamp', every: 12.4, y: 1.95, out: 0.5, r: 0.22, colors: ['#ffab4a'] },
  /** The boss's room is a stage: a round floor in the nothing, with a way to it, a way out, and the heaps on the far side of the gap. */
  place(floor, r, free) {
    mendHoles(floor);
    const b = floor.rooms.at(-1), R = b.r * PLAZA, door = floor.links.find(l => l.b === b.i), p = door.pts.at(-2), axis = Math.atan2(b.cz - p[1], b.cx - p[0]), out = [], { w, h, ox, oz, cell, rock, pit } = floor;
    // what stays firm: the halls, the way to the exit, and round everything that was put here before
    const ways = floor.links.filter(l => l.a === b.i || l.b === b.i).flatMap(l => l.pts.slice(1).map((q, i) => [l.pts[i], q])), busy = floor.busy.filter(q => Math.hypot(q[0] - b.cx, q[1] - b.cz) < b.r + 4 && !floor.lights.some(l => l.x === q[0] && l.z === q[1]));
    const firm = (x, z) => { let v = Math.max(3.4 - Math.hypot(x - floor.exit[0], z - floor.exit[1]), 2.4 - segDist(x, z, [b.cx, b.cz], floor.exit)); for (const q of ways) v = Math.max(v, 2.5 - segDist(x, z, ...q)); for (const q of busy) v = Math.max(v, q[2] + 0.9 - Math.hypot(x - q[0], z - q[1])); return v; };
    const a0 = r() * 6, edge = a => R + 0.6 + 0.16 * Math.sin(a * 11 + a0) + 0.12 * Math.sin(a * 23 + a0 * 3);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = ox + i * cell, z = oz + j * cell, d = Math.hypot(x - b.cx, z - b.cz), k = j * w + i; if (d > b.r + 3 || rock[k] < -4) continue;
      const v = Math.max(edge(Math.atan2(z - b.cz, x - b.cx)) - d, firm(x, z)); if (v < pit[k]) { pit[k] = v; if (floor.surf) floor.surf[k] = Math.min(floor.surf[k], v - 0.4); }
    }
    floor.pitKind ||= 'void'; floor._open = null; floor.plaza = { x: b.cx, z: b.cz, r: R };
    // the question hangs over the gap, beyond the boss as you come in, but on a side the camera above looks at
    let best = null; for (let i = 0; i < 25; i++) { const a = -Math.PI * 0.75 + (i - 12) * 0.095, x = b.cx + Math.cos(a) * (R + 2.1), z = b.cz + Math.sin(a) * (R + 2.1), s = 1.1 * Math.cos(a - axis) + 0.9 * Math.cos(a + Math.PI * 0.75) - (firm(x, z) > -1.3 ? 1.2 : 0); if (!best || s > best.s) best = { s, a, x, z }; }
    floor.ask = { x: best.x, z: best.z, a: best.a };
    // lamps that have lost their floor float on as lanterns, out over the gap and well clear of every way through; one that finds no such place is gone
    const all = waysOf(floor), clear = (x, z) => sample(floor, pit, x, z) < -0.8 && sample(floor, rock, x, z) > 0.8 && Math.hypot(x - b.cx, z - b.cz) > R + 3.1 && all.every(q => segDist(x, z, ...q) > 2.7) && Math.hypot(x - best.x, z - best.z) > 4.5;
    const drop = new Set(), out0 = l => { drop.add(l.x + ',' + l.z); }; floor.lights = floor.lights.filter(l => {
      if (Math.hypot(l.x - b.cx, l.z - b.cz) > b.r + 1.5) return true; l.power = 1.15; if (sample(floor, pit, l.x, l.z) >= 0.7) return true; out0(l); l.name = 'afloat'; l.y = 1.5; l.power = 0.9;
      for (const d of [0.7, 1.3, 1.9, 2.5]) for (const t of [0, 1.2, -1.2, 2.4, -2.4]) { const x = l.x + l.nx * d - l.nz * t, z = l.z + l.nz * d + l.nx * t; if (clear(x, z)) { l.x = x; l.z = z; return true; } } return false; });
    // ---- one leading light a room: its set piece. Lamps near it are turned down, a lair keeps two, and each kind of room has its own second colour
    floor.anchors = anchorsOf(floor); const turn = {}; floor.sets = floor.rooms.map(n => { const S = SETS[n.type]; turn[n.type] ??= r.int(0, S.length - 1); return S[turn[n.type]++ % S.length]; });
    for (const n of floor.rooms) { if (n === b) continue; const A = floor.anchors[n.i]; let mine = floor.lights.filter(l => Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 1.5).sort((p, q) => Math.hypot(q.x - A.x, q.z - A.z) - Math.hypot(p.x - A.x, p.z - A.z));
      if (n.type === 'lair') { const cut = mine.slice(2); cut.forEach(out0); floor.lights = floor.lights.filter(l => !cut.includes(l)); mine = mine.slice(0, 2); }
      mine.forEach((l, i) => { l.color = HUES[n.type][i % HUES[n.type].length]; l.power = n.type === 'lair' ? 1.2 : Math.hypot(l.x - A.x, l.z - A.z) < 9 ? 1.25 : 2.2; }); }
    floor.solids = floor.solids.filter(s => !(s.light && drop.has(s.x + ',' + s.z))); floor.busy = floor.busy.filter(q => !drop.has(q[0] + ',' + q[1])); reground(floor);
    // the claims desk: lengths of it round the rim, facing in, either side of the question
    for (const [k, a] of [-0.62, -0.42, 0.42, 0.62].entries()) { const t = best.a + a, x = b.cx + Math.cos(t) * (R - 0.35), z = b.cz + Math.sin(t) * (R - 0.35); if (firm(x, z) > -1 && busy.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] + 1.4)) continue; if (ways.some(q => segDist(x, z, ...q) < 2.9) || Math.hypot(x - floor.exit[0], z - floor.exit[1]) < 3.6) continue; out.push({ name: 'claims_counter', x, z, rot: Math.atan2(b.cx - x, b.cz - z), r: 0.72, s: 1, v: k + clamp(Math.floor(r() * 3), 0, 2), space: 1 }); }
    // ---- what else belongs to one room and not to a table. fits: open ground, no hall through it, nothing there yet
    const fits = (x, z, R, way = 1.5) => sample(floor, rock, x, z) > R + 0.3 && sample(floor, pit, x, z) > R + 0.4 && free(x, z, R) && out.every(p => Math.hypot(p.x - x, p.z - z) > R + (p.space ?? p.r)) && all.every(q => segDist(x, z, ...q) > R + way);
    const stand = (name, x, z, o = {}) => { const p = { name, x, z, rot: 0, s: 1, r: 0, v: r.int(0, 999), ...o }; p.space ??= p.r; out.push(p); return p; }, look = (x, z, X, Z) => Math.atan2(X - x, Z - z);
    const wallSpot = (n, R, gap = R * 0.9) => { for (let t = 0; t < 60; t++) { const a = r() * TAU, q = n.r * (0.5 + r() * 0.6); let x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q; const d = sample(floor, rock, x, z); if (d < 0 || d > 4) continue; const [gx, gz] = gradient(floor, rock, x, z), A = floor.anchors[n.i]; x += gx * (gap - d); z += gz * (gap - d); if ((!gx && !gz) || Math.abs(sample(floor, rock, x, z) - gap) > 0.4 || sample(floor, pit, x, z) < R + 0.5 || Math.hypot(x - A.x, z - A.z) < R + 3.4 || !free(x, z, R) || out.some(p => Math.hypot(p.x - x, p.z - z) < R + (p.space ?? p.r)) || all.some(q => segDist(x, z, ...q) < R + 1.3)) continue; return { x, z, rot: Math.atan2(gx, gz) }; } return null; };
    // a lair's set piece has come down into the room: a stump of the spiral and a length of it on the floor, or a ring of doors, each with light in it. The middle stays clear
    for (const n of floor.rooms) { if (n.type !== 'lair') continue; const A = floor.anchors[n.i], to = Math.atan2(A.z - n.cz, A.x - n.cx), on = (a, d) => [n.cx + Math.cos(a) * d, n.cz + Math.sin(a) * d];
      const seat = (R, angles, dists) => { for (const d of dists) for (const a of angles) { const [x, z] = on(to + a, d); if (fits(x, z, R, 1.1)) return [x, z, to + a]; } return null; };
      if (floor.sets[n.i] === 'stairWell') {
        const p = seat(1.15, [0.12, -0.2, 0.45, -0.55, 0.8, -0.9], [6.2, 5.7, 6.8, 7.4]); if (p) { stand('stair_stump', p[0], p[1], { r: 1.1, rot: look(p[0], p[1], n.cx, n.cz), space: 1.3 }); n.stump = [p[0], p[1]]; }
        const f = seat(1.5, [-0.85, 0.95, -1.2, 1.3, -1.6, 1.7, -0.6], [5.9, 5.5, 6.6]); if (f) { const rot = f[2] + (r() < 0.5 ? 0.5 : -0.4), c = Math.cos(rot), q = Math.sin(rot); stand('stair_fallen', f[0], f[1], { r: 0.85, rot }); for (const k of [-0.95, 0.95]) stand('unseen', f[0] + c * k, f[1] - q * k, { r: 0.72 }); }
        for (let k = 0, t = 0; k < 5 && t < 60; t++) { const [x, z] = on(to + (r() - 0.5) * 2.6, 4 + r() * 3.6); if (fits(x, z, 0.35, 0.2)) { k++; stand('stair_tread', x, z, { rot: r() * TAU, space: 0.5 }); } }
      } else for (const a of [0.02, -0.72, 0.76, -1.45, 1.5]) { const p = seat(0.75, [a, a + 0.12, a - 0.14, a + 0.26, a - 0.3], [6.1, 5.6, 6.7, 7.3]); if (p) stand('lone_door', p[0], p[1], { r: 0.72, s: 0.98 + r() * 0.14, rot: look(p[0], p[1], n.cx, n.cz) + (r() - 0.5) * 0.35, space: 1.1 }); }
    }
    // a library has somewhere to read: a chair in a ring of books, and a candle on the highest pile
    for (const n of floor.rooms) { if (n.type !== 'side') continue; const A = floor.anchors[n.i]; for (let t = 0; t < 40; t++) { const a = Math.atan2(A.z - n.cz, A.x - n.cx) + (r() - 0.5) * 2.4, d = n.r * (0.25 + r() * 0.35), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (!fits(x, z, 1.7, 0.3)) continue; const rot = Math.PI / 4 + (r() - 0.5) * 0.8; n.nook = [x, z]; stand('armchair', x, z, { r: 0.6, rot, v: 5 });
      for (const [k, b2] of [[0, -1.15], [1, 1.2], [2, 2.6], [3, -2.5]]) { const X = x + Math.sin(rot + b2) * 1.32, Z = z + Math.cos(rot + b2) * 1.32; out.push({ name: 'book_pile', x: X, z: Z, rot: r() * TAU, s: 1, r: 0.3, v: k, space: 0.3 }); } break; } }
    // one telephone an act that nobody rings, and a teddy in every other room
    for (const act of [0, 1, 2]) for (const n of [...floor.rooms.filter(n => n.act === act && n.type === 'side'), ...floor.rooms.filter(n => n.act === act && n.type === 'den')]) { const p = wallSpot(n, 0.75); if (p) { stand('phone_booth', p.x, p.z, { rot: p.rot, r: 0.72 }); break; } }
    for (const n of floor.rooms) if (n.i % 2 && n.type !== 'boss') { const p = wallSpot(n, 0.5); if (p) stand('lost_teddy', p.x, p.z, { rot: p.rot, s: 1.1, r: 0.46 }); }
    // two quiet things: a child's chair before a door with nothing in it, and a row of single shoes, each with its tag
    const quiet = floor.rooms.filter(n => n.type === 'den' || n.type === 'side' || n.type === 'start').map(n => [r(), n]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
    for (const n of quiet) { let ok = false; for (let t = 0; t < 50 && !ok; t++) { const a = r() * TAU, d = n.r * (0.45 + r() * 0.35), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d, rot = Math.PI / 4 + (r() - 0.5) * 1.4; if (!fits(x, z, 1.6, 0.4)) continue; ok = true; floor.vigil = { x, z, rot }; stand('empty_frame', x - Math.sin(rot) * 0.85, z - Math.cos(rot) * 0.85, { r: 0.72, rot, space: 0.9 }); stand('small_chair', x + Math.sin(rot) * 0.95, z + Math.cos(rot) * 0.95, { r: 0.28, rot: rot + Math.PI, space: 0.5 }); } if (ok) break; }
    for (const n of [...quiet].reverse()) { const p = wallSpot(n, 0.45, 0.62); if (!p) continue; stand('shoe_row', p.x, p.z, { rot: p.rot, space: 1.3 }); break; }
    return out;
  },
  // every kind of room has lost its own kind of thing
  props: [
    { name: 'claims_counter', r: 0.8, where: 'wall', per: 0.25, s: [1, 1], rooms: ['boss'], gap: 0.72 },
    { name: 'luggage_tower', r: 0.62, where: 'wall', per: 0.42, s: [0.85, 1.1], rooms: ['start', 'boss', 'gulf'] },
    { name: 'hat_stand', r: 0.32, where: 'wall', per: 0.16, rooms: ['start'], gap: 0.5 },
    { name: 'tall_clock', r: 0.42, where: 'wall', per: 0.5, s: [0.95, 1.12], rooms: ['den'] },
    { name: 'clock_heap', r: 0.62, where: 'wall', per: 0.4, s: [0.9, 1.15], rooms: ['den'] },
    { name: 'book_pile', r: 0.34, where: 'wall', per: 0.55, s: [0.9, 1.25], rooms: ['side'], gap: 0.45 },
    { name: 'umbrella_stand', r: 0.36, where: 'wall', per: 0.4, rooms: ['gulf'], gap: 0.5 },
    { name: 'balloon_trunk', r: 0.6, where: 'wall', per: 0.28, rooms: ['gulf', 'start'] },
    { name: 'lone_door', r: 0.72, where: 'floor', per: 0.12, s: [0.95, 1.1], rooms: ['start', 'gulf'] },
    { name: 'armchair', r: 0.6, where: 'floor', per: 0.12, rooms: ['start', 'den'] },
    { name: 'claim_post', r: 0.24, where: 'floor', per: 0.24, rooms: ['den', 'side', 'start', 'gulf'] },
    { name: 'rocking_horse', r: 0.55, where: 'floor', per: 0.09, rooms: ['den', 'side'] },
    { name: 'suitcases', r: 0.52, where: 'wall', per: 0.5, rooms: ['start', 'lair', 'boss', 'gulf'] },
    { name: 'suitcases', r: 0.5, where: 'tunnel', per: 0.3 },
    { name: 'litter', r: 0, where: 'floor', per: 2.0, s: [0.75, 1.1], cluster: 2 },
    { name: 'litter', r: 0, where: 'wall', per: 4, s: [0.8, 1.2], gap: 0.6, face: false, cluster: 2 },
    { name: 'dust_bunny', r: 0, where: 'floor', per: 1.6, s: [0.7, 1.3], cluster: 3 },
  ],
};

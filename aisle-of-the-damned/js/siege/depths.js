// The Understock (docs/SIEGE.md): the great shared farming dungeon under the four keeps, laid out as one field zone of the
// shape js/zone.js buildZone returns. Pure and the same every time: no DOM, no clock, seeded by the zone's id.
//
// How it is built: ROOMS and LINKS below are the plan, by hand. Every room and every hall is a polygon on its wall line; the
// floor of the dungeon is all of them together. An edge gets a wall only where no other polygon covers it, so a mouth opens
// by itself wherever a hall runs into a room, and there is no gap anywhere else (walls are 2 m thick, centred on the line,
// and run 1 m past their ends). To move a room, change its numbers: halls, walls, camps and nodes follow.
// South (+z) is up: the way in is at the south end, Head Office at the north end, reached only through bone or astral.
//
// zone.siege here: portal, rooms, halls, links, walls (docs/SIEGE.md), and
//   rooms[i]: also pts (the wall line of every shape), text, depth (0 the wing's way in .. 1 its end), boss (which boss
//     room of its wing it is, 1.., or 0), pit: { x, z, r } or null (a hole nobody can stand in, a parapet round it)
//   halls[i].pts start and end just inside their rooms; w is the clear width between the walls
//   walls[i].low: a parapet or a ledge (h about 1.2), in zone.boxes as thin: it stops a body, not a shot or a look
//   lintels: [{ x, z, hw, hd, rot, y, h, wing }] the wall over a hall's mouth where the room is taller: from y, h tall. Only drawn.
import * as W from '../world.js';
import { rng, hashStr } from '../rng.js';
import { DEPTHS, WINGS, SIEGE_LEVEL } from './data.js';
import { SIEGE_NODES } from './loot.js';
import { SIEGE_NPCS } from './story.js';

const TAU = Math.PI * 2, T = 1;                  // T: half a wall's thickness
const PIECE = 23;                                // half the longest wall box: the server keeps boxes within hw² + hd² <= 576
const ENTRY_CLEAR = 48;                          // no monster this near the way in
const ARRIVE = [0, 806], PORTAL_AT = { x: 0, z: 830, rot: Math.PI };
const PACK_GAP = 19, WALL_GAP = 6.5, EYE = { room: 7.5, hall: 5 };    // between packs' middles, a pack's member and a wall, how near they let you come [m]

// ------------------------------------------------------------------ the plan
// [id, wing, name, shape, x, z, size, height, boss room (order in the wing), text]
// shapes: rect [hw, hd, rot] · nave (rect with side aisles behind columns) · round [r] · ring (round, a pit in the middle)
//   cavern [r] (an uneven outline) · cross [half length, half width of an arm] · terraces (round, with rings of ledges)
const ROOMS = [
  ['goods_in', 'dock', 'Goods In', 'rect', 0, 785, [62, 54], 34, 0, 'Everything enters the shop here. There is no sign for the way out because nobody has asked in writing.'],
  ['long_unloading', 'dock', 'The Long Unloading', 'nave', -230, 770, [78, 42, 0.05], 36, 0, 'The lorry has been backing in since the shop opened. It is still beeping.'],
  ['pallet_yard', 'dock', 'The Pallet Yard', 'cavern', 232, 765, [66], 34, 0, 'Pallets, stacked to a height the manual calls a matter for the family.'],
  ['turning_circle', 'dock', 'The Turning Circle', 'round', 0, 585, [58], 40, 0, 'No vehicle may stop here. Several have not, for years.'],
  ['cold_receiving', 'dock', 'Refused Deliveries', 'rect', -235, 585, [52, 62], 32, 1, 'Signed for by nobody. Opened by something.'],
  ['bay_nought', 'dock', 'Bay Nought', 'cross', 235, 585, [70, 34], 44, 2, 'The bays are numbered from one. This is the one before that.'],

  ['skylight', 'sun', 'The Skylight', 'round', 0, 330, [84], 60, 0, 'Daylight, four floors underground. Facilities has been told not to look into it, or at it.'],
  ['fresh_starts', 'sun', 'The Nave of Fresh Starts', 'nave', 0, 85, [44, 80], 56, 1, 'New range, new hope, new shelving. Please keep to the middle aisle and lower your voice.'],
  ['halo_display', 'sun', 'The Halo Display', 'ring', -200, 125, [58], 48, 0, 'A ring of flattering light round a hole. Customers are asked not to complete the metaphor.'],
  ['customer_ascension', 'sun', 'Customer Ascension', 'cross', 200, 125, [68, 30], 52, 2, 'Going up. The lift was removed; the service was not.'],
  ['cloud_storage', 'sun', 'Cloud Storage', 'terraces', 0, -125, [70], 58, 3, 'All of it is kept up here, on steps, in weather. Retrieval takes ten to fourteen working days.'],

  ['damp_patch', 'fungal', 'The Damp Patch', 'cavern', -410, 345, [68], 32, 0, 'Reported on a Monday. By Friday it had filed a report of its own.'],
  ['crisper_drawer', 'fungal', 'The Crisper Drawer', 'cavern', -660, 420, [80], 38, 1, 'Keeps greens fresh for as long as they consent to it.'],
  ['spore_rotunda', 'fungal', 'The Spore Rotunda', 'round', -630, 165, [62], 42, 2, 'Breathe normally. It prefers that.'],
  ['mulch_hole', 'fungal', 'The Mulch Hole', 'ring', -430, 120, [56], 34, 0, 'Returns to nature are accepted without a receipt.'],
  ['mother_of_mould', 'fungal', 'The Mother Culture', 'terraces', -815, 215, [66], 46, 3, 'One organism, eleven terraces, no best-before date. It remembers being yoghurt.'],

  ['departure_lounge', 'astral', 'The Departure Lounge', 'round', 410, 340, [64], 44, 0, 'All departures are on time. Time has been asked to comment.'],
  ['planetarium', 'astral', 'The Planet Aisle', 'cavern', 680, 400, [84], 56, 1, 'Nine planets, shelf life four billion years. The small one was discontinued.'],
  ['event_horizon', 'astral', 'The Spillage Horizon', 'ring', 705, 120, [72], 50, 0, 'Wet floor. The sign is still falling.'],
  ['long_night', 'astral', 'The Long Aisle of Night', 'nave', 665, -140, [86, 42, -0.08], 50, 2, 'Always open. Never lit. Trolleys drift.'],
  ['horoscopes', 'astral', 'Horoscopes and Seasonal', 'cross', 345, -135, [66, 30], 40, 0, 'You will meet a tall dark stranger. You will meet several, in packs.'],
  ['dead_star', 'astral', 'The Clearance Star', 'round', 440, -390, [76], 60, 3, 'Everything must go. It went. This is what was left of the light.'],

  ['returns_nave', 'bone', 'The Nave of Returns', 'nave', -335, -140, [74, 42], 46, 0, 'Goods returned, customers returned. The shelving makes no distinction.'],
  ['cross_stacks', 'bone', 'The Cross Stacks', 'cross', -610, -120, [72, 32], 44, 1, 'Sorted by size, then by department, then by whether anyone has asked after them.'],
  ['skull_carousel', 'bone', 'The Carousel', 'ring', -815, -160, [60], 40, 0, 'Please wait until your item comes round again.'],
  ['ossuary', 'bone', 'Loose Items', 'cavern', -735, -400, [78], 48, 2, 'Five for the price of four. Do not ask for the four.'],
  ['last_receipt', 'bone', 'The Last Receipt', 'terraces', -440, -390, [74], 54, 3, 'It runs down every step and out of sight. The total is at the bottom and it is you.'],

  ['reception', 'office', 'Reception', 'rect', 0, -400, [84, 46], 44, 0, 'Please take a seat. The seats have been taken. They would like you to know by whom.'],
  ['open_plan', 'office', 'The Open Plan', 'nave', -335, -650, [84, 58], 48, 1, 'Four thousand desks and no walls, so that everybody can hear it.'],
  ['quarterly_review', 'office', 'The Quarterly Review', 'round', 335, -650, [78], 52, 2, 'A round table, so nobody sits at the head. Something sits at the head.'],
  ['redundancy', 'office', 'The Redundancy Hall', 'cross', 0, -600, [78, 44], 54, 3, 'Your position has been removed. Kindly stand somewhere else.'],
  ['top_floor', 'office', 'The Top Floor', 'round', 0, -802, [80], 60, 4, 'It is at the bottom. Nobody has corrected the sign, and nobody will.'],
];
// The halls: [from, to, clear width, height, points on the way]. The wing is the deeper room's.
const LINKS = [
  ['goods_in', 'long_unloading', 20, 28], ['goods_in', 'pallet_yard', 20, 28], ['goods_in', 'turning_circle', 24, 30],
  ['long_unloading', 'cold_receiving', 18, 26], ['pallet_yard', 'bay_nought', 18, 28], ['turning_circle', 'cold_receiving', 18, 26], ['turning_circle', 'bay_nought', 20, 30],
  ['turning_circle', 'skylight', 26, 36],
  ['skylight', 'fresh_starts', 26, 44], ['skylight', 'halo_display', 20, 36], ['skylight', 'customer_ascension', 20, 36], ['fresh_starts', 'halo_display', 18, 34], ['fresh_starts', 'customer_ascension', 18, 34], ['fresh_starts', 'cloud_storage', 24, 44],
  ['skylight', 'damp_patch', 22, 28], ['damp_patch', 'crisper_drawer', 20, 28], ['damp_patch', 'mulch_hole', 18, 26], ['mulch_hole', 'spore_rotunda', 18, 28], ['crisper_drawer', 'spore_rotunda', 20, 30], ['crisper_drawer', 'mother_of_mould', 20, 30], ['spore_rotunda', 'mother_of_mould', 20, 32], ['halo_display', 'mulch_hole', 18, 28],
  ['skylight', 'departure_lounge', 22, 34], ['departure_lounge', 'planetarium', 22, 36], ['planetarium', 'event_horizon', 22, 38], ['departure_lounge', 'event_horizon', 18, 34], ['event_horizon', 'long_night', 22, 38], ['cloud_storage', 'horoscopes', 20, 34], ['horoscopes', 'long_night', 20, 34], ['long_night', 'dead_star', 22, 38],
  ['cloud_storage', 'returns_nave', 20, 34], ['returns_nave', 'cross_stacks', 20, 34], ['cross_stacks', 'skull_carousel', 18, 32], ['skull_carousel', 'ossuary', 20, 32], ['cross_stacks', 'ossuary', 18, 32, [[-622, -236]]], ['ossuary', 'last_receipt', 22, 36],
  ['last_receipt', 'reception', 26, 38], ['dead_star', 'reception', 26, 38], ['reception', 'open_plan', 24, 36], ['reception', 'quarterly_review', 24, 36], ['open_plan', 'redundancy', 24, 38], ['quarterly_review', 'redundancy', 24, 38], ['redundancy', 'top_floor', 26, 42],
];

// ------------------------------------------------------------------ geometry
const local = (o, lx, lz) => { const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
const bounds = pts => { const b = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return b; };
function inPoly(p, x, z) {
  const b = p.b; if (x < b[0] || z < b[1] || x > b[2] || z > b[3]) return false;
  let on = false; const v = p.pts;
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) if ((v[i][1] > z) !== (v[j][1] > z) && x < (v[j][0] - v[i][0]) * (z - v[i][1]) / (v[j][1] - v[i][1]) + v[i][0]) on = !on;
  return on;
}
// where segment a-b crosses segment c-d, as a share of a-b (or null)
function cross(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], k = rx * sz - rz * sx;
  if (Math.abs(k) < 1e-9) return null;
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / k;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}
const boxGap = (b, x, z) => {
  const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0), dx = x - b.x, dz = z - b.z;
  return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - b.hw), Math.max(0, Math.abs(s * dx + c * dz) - b.hd));
};
// What stands in the way near a point, from a grid of 16 m cells.
function solidGrid(cell = 16) {
  const m = new Map(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
  const each = (x, z, ex, ez, f) => { for (let i = Math.floor((x - ex) / cell); i <= Math.floor((x + ex) / cell); i++) for (let j = Math.floor((z - ez) / cell); j <= Math.floor((z + ez) / cell); j++) { const r = f(key(i, j)); if (r) return r; } return false; };
  return {
    add(b) {
      const c = Math.abs(Math.cos(b.rot || 0)), s = Math.abs(Math.sin(b.rot || 0)), ex = b.hw == null ? b.r : c * b.hw + s * b.hd, ez = b.hw == null ? b.r : s * b.hw + c * b.hd;
      each(b.x, b.z, ex, ez, k => { let a = m.get(k); if (!a) m.set(k, a = []); a.push(b); });
    },
    hit: (x, z, rad) => each(x, z, rad, rad, k => (m.get(k) || []).some(b => (b.hw == null ? Math.hypot(b.x - x, b.z - z) - b.r : boxGap(b, x, z)) < rad)),
  };
}

function makeRoom([id, wing, name, kind, x, z, size, h, boss, text]) {
  const r0 = rng(hashStr('depths:' + id)), [a, b = 0, rot = 0] = size;
  const room = { id, name, wing, shape: 'poly', kind, x, z, hw: a, hd: b || a, rot, r: a, pts: [], h, columns: [], ledges: [], pit: null, tier: WINGS[wing].tier, depth: 0, boss, text };
  const col = (lx, lz, r) => { const p = local(room, lx, lz); room.columns.push({ x: p[0], z: p[1], r }); };
  const ring = (n, rad, r, a0 = 0) => { for (let i = 0; i < n; i++) col(Math.cos(a0 + i / n * TAU) * rad, Math.sin(a0 + i / n * TAU) * rad, r); };
  if (kind === 'rect' || kind === 'nave') {
    room.shape = 'rect'; room.r = Math.min(a, b);
    room.pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => local(room, i * (a + T), k * (b + T)));
    const long = a >= b, L = long ? a : b, S = long ? b : a, put = (u, v, r) => long ? col(u, v, r) : col(v, u, r);
    if (kind === 'nave') { const n = Math.floor((L - 9) / 8); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) put(-(L - 9) + i * 2 * (L - 9) / n, s * S * 0.56, 1.7); }     // two rows: a wide nave, two aisles
    else for (const s of [-1, 1]) for (const k of [-1, 1]) { put(s * L * 0.62, k * S * 0.55, 2.4); put(s * L * 0.24, k * S * 0.55, 2.4); }
  } else if (kind === 'cross') {                 // two arms: a the half length, b the half width
    room.hd = a; room.r = b;
    const A = a + T, B = b + T;
    room.pts = [[-B, -A], [B, -A], [B, -B], [A, -B], [A, B], [B, B], [B, A], [-B, A], [-B, B], [-A, B], [-A, -B], [-B, -B]].map(([i, k]) => local(room, i, k));
    for (const s of [-1, 1]) for (const k of [-1, 1]) { col(s * (b - 5), k * (b - 5), 2.6); col(s * (b - 6), k * (a - 14), 1.6); col(s * (a - 14), k * (b - 6), 1.6); }
  } else {
    const n = kind === 'cavern' ? 26 : 32, p1 = r0() * TAU, p2 = r0() * TAU, k = 1 / Math.cos(Math.PI / 32);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n * TAU, R = kind === 'cavern' ? a * (1 + 0.13 * Math.sin(2 * t + p1) + 0.08 * Math.sin(5 * t + p2) + (r0() - 0.5) * 0.08) + T : (a + T) * k;
      room.pts.push([x + Math.cos(t) * R, z + Math.sin(t) * R]);
    }
    if (kind !== 'cavern') room.shape = 'round';
    else { const bb = bounds(room.pts); room.hw = (bb[2] - bb[0]) / 2 - T; room.hd = (bb[3] - bb[1]) / 2 - T; for (let i = 0; i < 7; i++) { const t = p1 + i * TAU / 7 + r0() * 0.5, d = a * (0.42 + r0() * 0.22); col(Math.cos(t) * d, Math.sin(t) * d, 1.8 + r0() * 1.8); } }
    if (kind === 'round') ring(a > 80 ? 16 : 12, a * 0.7, a > 74 ? 2.6 : 2, Math.PI / 12);
    if (kind === 'ring') {
      const pr = Math.round(a * 0.34); room.pit = { x, z, r: pr };
      for (let i = 0; i < 16; i++) { const t = i / 16 * TAU; room.ledges.push({ x: x + Math.cos(t) * pr, z: z + Math.sin(t) * pr, hw: Math.tan(Math.PI / 16) * (pr + 0.8) + 0.1, hd: 0.8, rot: -t - Math.PI / 2, h: 1.2 }); }
      ring(8, a * 0.72, 2, Math.PI / 8);
    }
    if (kind === 'terraces') for (const [f, a0] of [[0.5, Math.PI / 4], [0.76, 0]]) {       // broken rings of ledges, the ways through turned against each other
      const R = a * f;
      for (let q = 0; q < 4; q++) for (let i = -2; i <= 2; i++) { const st = 0.17, t = a0 + q * Math.PI / 2 + Math.PI / 4 + i * st; room.ledges.push({ x: x + Math.cos(t) * R, z: z + Math.sin(t) * R, hw: Math.tan(st / 2) * (R + 0.8) + 0.1, hd: 0.8, rot: -t - Math.PI / 2, h: 1.2 }); }
    }
  }
  room.b = bounds(room.pts);
  return room;
}
// A hall leaves a room where the line to the other room's middle leaves it, and starts as far back as both its corners need to be inside.
function mouth(room, to, half) {
  const dx = to[0] - room.x, dz = to[1] - room.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
  let out = 0; room.pts.forEach((p, i) => { const t = cross([room.x, room.z], to, p, room.pts[(i + 1) % room.pts.length]); if (t != null) out = Math.max(out, t * l); });
  // (the whole width of it, and 3 m on: an uneven wall must not poke into the way)
  const clear = d => [0, 3].every(e => [-1, -0.66, -0.33, 0, 0.33, 0.66, 1].every(s => inPoly(room, room.x + ux * (d - e) - uz * (half + 2) * s, room.z + uz * (d - e) + ux * (half + 2) * s)));
  for (let d = out - 1; d > 4; d -= 0.5) if (clear(d)) return [room.x + ux * (d - 0.5), room.z + uz * (d - 0.5)];
  return [room.x, room.z];
}
function makeHall([from, to, w, h, via = []], byId) {
  const A = byId[from], B = byId[to], half = w / 2 + T, wing = WINGS[B.wing].tier >= WINGS[A.wing].tier ? B.wing : A.wing;
  const pts = [mouth(A, via[0] || [B.x, B.z], half), ...via, mouth(B, via.at(-1) || [A.x, A.z], half)];
  const side = s => pts.map((p, i) => {          // the outline on one side, mitred at the bends
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dir = (m, n) => { const l = Math.hypot(n[0] - m[0], n[1] - m[1]); return [(n[0] - m[0]) / l, (n[1] - m[1]) / l]; };
    const u = i ? dir(a, p) : dir(p, b), v = i < pts.length - 1 ? dir(p, b) : u, nx = -(u[1] + v[1]) / 2, nz = (u[0] + v[0]) / 2, l2 = nx * nx + nz * nz;
    return [p[0] + nx / l2 * half * s, p[1] + nz / l2 * half * s];
  });
  const line = [...side(1), ...side(-1).reverse()];
  return { from, to, wing, pts, w, h: Math.min(h, A.h, B.h), tier: Math.max(A.tier, B.tier), poly: { pts: line, b: bounds(line) } };
}

// The walls: every edge of every polygon where no other polygon covers it.
function raiseWalls(rooms, halls) {
  const polys = [...rooms.map(o => ({ o, room: true, pts: o.pts, b: o.b })), ...halls.map(o => ({ o, room: false, pts: o.poly.pts, b: o.poly.b }))], walls = [], lintels = [];
  const boxes = (a, b, t0, t1, make, ends) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, s0 = t0 * L - ends, s1 = t1 * L + ends, n = Math.max(1, Math.ceil((s1 - s0) / 2 / PIECE)), hw = (s1 - s0) / 2 / n;
    for (let i = 0; i < n; i++) { const m = s0 + hw * (2 * i + 1); make({ x: a[0] + ux * m, z: a[1] + uz * m, hw, hd: T, rot: Math.atan2(-uz, ux) }); }
  };
  polys.forEach((p, pi) => p.pts.forEach((a, i) => {
    const b = p.pts[(i + 1) % p.pts.length], e = bounds([a, b]), ts = [0, 1];
    const near = polys.filter((q, qi) => qi !== pi && q.b[0] < e[2] + 0.1 && q.b[2] > e[0] - 0.1 && q.b[1] < e[3] + 0.1 && q.b[3] > e[1] - 0.1);
    for (const q of near) q.pts.forEach((c, k) => { const t = cross(a, b, c, q.pts[(k + 1) % q.pts.length]); if (t != null) ts.push(t); });
    ts.sort((x, y) => x - y);
    const spans = [];      // [from, to, the lowest thing that covers it or null]
    for (let k = 1; k < ts.length; k++) {
      if (ts[k] - ts[k - 1] < 1e-7) continue;
      const m = (ts[k] + ts[k - 1]) / 2, x = a[0] + (b[0] - a[0]) * m, z = a[1] + (b[1] - a[1]) * m, over = near.filter(q => inPoly(q, x, z)).sort((q, r) => r.o.h - q.o.h)[0] || null, last = spans.at(-1);
      if (last && last[2] === over) last[1] = ts[k]; else spans.push([ts[k - 1], ts[k], over]);
    }
    for (const [t0, t1, over] of spans) {
      if (!over) boxes(a, b, t0, t1, w => walls.push({ ...w, h: p.o.h, wing: p.o.wing, wall: true }), T);
      else if (p.room && over.o.h < p.o.h) boxes(a, b, t0, t1, w => lintels.push({ ...w, y: over.o.h, h: p.o.h - over.o.h, wing: p.o.wing }), 0);
    }
  }));
  for (const r of rooms) for (const l of r.ledges) walls.push({ x: l.x, z: l.z, hw: l.hw, hd: l.hd, rot: l.rot, h: l.h, wing: r.wing, wall: true, low: true });
  return { walls, lintels };
}

// ------------------------------------------------------------------ who lives here
// The monsters of a wing (js/siege/monsters.js, by way of W.MONSTER), its bosses in order and the end boss last.
export function wingCast(list, wing) {
  const mine = list.filter(m => m.zone === DEPTHS.id && m.wing === wing), rank = r => mine.filter(m => m.rank === r);
  const cast = { normal: rank('normal'), champion: rank('champion'), boss: rank('boss').sort((a, b) => !!a.endBoss - !!b.endBoss || (a.order || 0) - (b.order || 0)) };
  return cast;
}
// Which rooms hold a wing's bosses: the last one always the last room, fewer bosses than rooms leave the first rooms out.
function bossRooms(rooms, wing, n) {
  const own = rooms.filter(r => r.wing === wing && !r.pit), set = own.filter(r => r.boss).sort((a, b) => a.boss - b.boss);
  while (set.length < n && set.length < own.length) set.unshift(own.filter(r => !set.includes(r)).at(-1));
  return set.slice(Math.max(0, set.length - n));
}
// Fills rooms and halls with packs of three to six, and stands every boss alone in the middle of its room.
export function fillCamps(plan, list) {
  const { rooms, halls, solid } = plan, r = rng(hashStr(DEPTHS.id + ':camps')), camps = [], at = [], polys = halls.map(h => h.poly);
  const level = m => m.levels?.[1] ?? SIEGE_LEVEL;
  const far = (x, z, d) => at.every(p => Math.abs(p[0] - x) >= d + p[2] || Math.abs(p[1] - z) >= d + p[2] || Math.hypot(p[0] - x, p[1] - z) >= d + p[2]);
  const add = (id, x, z, members, more) => { camps.push({ id, x, z, members, ...more }); };
  const casts = Object.fromEntries(Object.keys(WINGS).map(w => [w, wingCast(list, w)]));
  let bid = 10000, cid = 0;
  for (const wing of Object.keys(WINGS)) {
    const bosses = casts[wing].boss, where = bossRooms(rooms, wing, bosses.length);
    bosses.slice(-where.length || bosses.length).forEach((def, i) => {
      const room = where[i]; if (!room) return;
      room.lair = def.id; at.push([room.x, room.z, 16]);
      add(bid++, room.x, room.z, [{ def: def.id, level: level(def), x: room.x, z: room.z }], { boss: true, wing, room: room.id });
    });
  }
  const pack = (cast, x, z, n, spin, spots, more, elite) => {
    const kinds = [r.pick(cast.normal), r.pick(cast.normal)], members = spots(n, spin).map(([mx, mz], k) => ({ def: kinds[k % 3 === 2 ? 1 : 0].id, level: level(kinds[k % 3 === 2 ? 1 : 0]), x: mx, z: mz }));
    if (elite && members.length) { const def = cast.champion.length ? r.pick(cast.champion) : null; members[0] = { ...members[0], ...(def ? { def: def.id, level: level(def) } : null), champion: true }; }
    add(cid++, x, z, members, elite ? { ...more, champion: true } : more);
  };
  for (const room of rooms) {
    const cast = casts[room.wing], b = room.b, tries = Math.round((b[2] - b[0]) * (b[3] - b[1]) / 9), mouths = halls.flatMap(h => [h.from === room.id && h.pts[0], h.to === room.id && h.pts.at(-1)].filter(Boolean));
    let mine = 0;
    for (let k = 0; k < tries; k++) {
      const x = b[0] + r() * (b[2] - b[0]), z = b[1] + r() * (b[3] - b[1]);
      if (!inPoly(room, x, z) || room.pit && Math.hypot(x - room.x, z - room.z) < room.pit.r + 6 || Math.hypot(x - ARRIVE[0], z - ARRIVE[1]) < ENTRY_CLEAR + 5 || !far(x, z, PACK_GAP) || mouths.some(m => Math.hypot(m[0] - x, m[1] - z) < 17)) continue;
      const n = Math.min(6, 3 + Math.floor(r() * (1.6 + room.tier * 0.5))), R = n > 4 ? 3.1 : 2.5, spin = r() * TAU;
      const spots = () => Array.from({ length: n }, (_, i) => [x + Math.cos(spin + i * TAU / n) * R, z + Math.sin(spin + i * TAU / n) * R]);
      if (!spots().every(([mx, mz]) => !plan.walls.hit(mx, mz, WALL_GAP) && !solid.hit(mx, mz, 1.4))) continue;
      at.push([x, z, 0]); mine++;
      pack(cast, x, z, n, spin, spots, { wing: room.wing, room: room.id, eye: EYE.room }, mine % 6 === 4);
    }
  }
  // halls: a pack every 34 m or so, now by one wall, now by the other, in a line along it: the middle stays free
  for (const h of halls) {
    let run = -8, side = r() < 0.5 ? -1 : 1;
    for (let i = 1; i < h.pts.length; i++) {
      const [ax, az] = h.pts[i - 1], [bx, bz] = h.pts[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let s = 0; s < L; s += 2) if ((run += 2) >= 34) {
        const off = side * (h.w / 2 - 2.8), x = ax + ux * s - uz * off, z = az + uz * s + ux * off, n = h.w >= 22 ? 4 : 3;
        const spots = () => Array.from({ length: n }, (_, k) => { const u = (k - (n - 1) / 2) * 2.4, v = (k % 2) * 1.1 * -side; return [x + ux * u - uz * v, z + uz * u + ux * v]; });
        if (s < 18 || s > L - 18 || !far(x, z, PACK_GAP) || Math.hypot(x - ARRIVE[0], z - ARRIVE[1]) < ENTRY_CLEAR + 5 || !spots().every(([mx, mz]) => !solid.hit(mx, mz, 1.2)) || rooms.some(q => inPoly(q, x, z)) || polys.some(q => q !== h.poly && inPoly(q, x, z))) continue;
        at.push([x, z, 0]); run = 0; side = -side;
        pack(casts[h.wing], x, z, n, 0, spots, { wing: h.wing, hall: h.from + ':' + h.to, eye: EYE.hall }, false);
      }
    }
  }
  return camps;
}

// ------------------------------------------------------------------ what grows on the shelves
// kinds: [{ kind, prof, tier, wing, mat?, name? }] (js/siege/loot.js SIEGE_NODES). By the walls, five or so to a room.
export function placeNodes(plan, camps, kinds) {
  const r = rng(hashStr(DEPTHS.id + ':nodes')), nodes = [], held = camps.flatMap(c => c.members);
  for (const room of plan.rooms) {
    const mine = kinds.filter(k => !k.wing || k.wing === room.wing || Array.isArray(k.wing) && k.wing.includes(room.wing)); if (!mine.length) continue;
    const b = room.b, want = Math.round((b[2] - b[0]) * (b[3] - b[1]) / 2600); let got = 0;
    for (let k = 0; k < 900 && got < want; k++) {
      const x = b[0] + r() * (b[2] - b[0]), z = b[1] + r() * (b[3] - b[1]);
      if (!inPoly(room, x, z) || room.pit && Math.hypot(x - room.x, z - room.z) < room.pit.r + 3 || plan.solid.hit(x, z, 2.4) || !plan.walls.hit(x, z, 7) && k < 700 || Math.hypot(x - ARRIVE[0], z - ARRIVE[1]) < 20
        || plan.halls.some(h => inPoly(h.poly, x, z)) || nodes.some(n => Math.hypot(n.x - x, n.z - z) < 16) || held.some(m => Math.abs(m.x - x) < 6 && Math.hypot(m.x - x, m.z - z) < 6)) continue;
      const kind = mine[Math.floor(r() * mine.length)], mat = kind.mat || kind.id || kind.kind;
      nodes.push({ id: 'node:' + nodes.length, kind: kind.kind, mat, tier: kind.tier || 5, x, z, name: kind.name || mat, prof: kind.prof, wing: room.wing }); got++;
    }
  }
  return nodes;
}

// ------------------------------------------------------------------ the zone
export function layDepths(list = Object.values(W.MONSTER), kinds = SIEGE_NODES) {
  const rooms = ROOMS.map(makeRoom), byId = Object.fromEntries(rooms.map(r => [r.id, r])), halls = LINKS.map(l => makeHall(l, byId));
  // how deep a room lies in its wing: halls from the wing's way in
  for (const wing of Object.keys(WINGS)) {
    const own = rooms.filter(r => r.wing === wing), step = new Map([[own[0].id, 0]]);
    for (let on = true; on;) { on = false; for (const h of halls) for (const [a, b] of [[h.from, h.to], [h.to, h.from]]) if (step.has(a) && byId[b].wing === wing && !(step.get(b) <= step.get(a) + 1)) { step.set(b, step.get(a) + 1); on = true; } }
    const most = Math.max(1, ...step.values()); for (const r of own) r.depth = (step.get(r.id) ?? most) / most;
  }
  const { walls, lintels } = raiseWalls(rooms, halls), blockers = rooms.flatMap(r => r.columns.map(c => ({ x: c.x, z: c.z, r: c.r })));
  // thin and not low: to js/nav.js and js/swim.js a low wall is water, and a swimmer would be over the parapet
  const boxes = walls.map(w => w.low ? { x: w.x, z: w.z, hw: w.hw, hd: w.hd, rot: w.rot, h: w.h, wing: w.wing, wall: true, thin: true } : w);
  const solid = solidGrid(), tall = solidGrid(); for (const w of boxes) { solid.add(w); if (!w.thin) tall.add(w); } for (const c of blockers) solid.add(c);
  const plan = { rooms, halls, solid, walls: tall };
  const camps = fillCamps(plan, list), nodes = placeNodes(plan, camps, kinds);
  const roomAt = (x, z) => rooms.find(r => inPoly(r, x, z)) || null, hallAt = (x, z) => halls.find(h => inPoly(h.poly, x, z)) || null;
  const pois = rooms.map(r => {
    let spot = null;
    for (let k = 0; k < 400 && !spot; k++) { const a = k * 2.4, d = (r.pit ? r.pit.r + 4 : r.lair ? 20 : 0) + k * 0.12, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; if (inPoly(r, x, z) && !solid.hit(x, z, 1)) spot = [x, z]; }
    return { id: 'us_' + r.id, name: r.name, kind: 'room', text: r.text, x: r.x, z: r.z, r: Math.max(r.r, Math.min(r.hw, r.hd)) * 0.9, level: [SIEGE_LEVEL, SIEGE_LEVEL], mons: [], dungeon: null, spot, wing: r.wing };
  });
  const portal = { ...PORTAL_AT };
  return {
    id: DEPTHS.id, name: DEPTHS.name, levels: DEPTHS.levels, region: DEPTHS.region, contested: false, biome: DEPTHS.biome, text: DEPTHS.text, ground: '#4a4844', theme: DEPTHS.theme,
    city: null, hub: null, half: DEPTHS.half, indoor: true, plaza: [...ARRIVE], arrive: [...ARRIVE], exits: [], dungeons: [], decor: [], twoRocks: null, roads: [], cityR: 0, cityLayout: null, cityGates: [],
    // the people, and Odile's desk beside her: she has the quests, it has the goods
    npcs: [...SIEGE_NPCS.filter(n => n.zone === DEPTHS.id).map(n => ({ id: n.id, kind: 'giver', name: n.name, role: n.role, x: n.x, z: n.z })), { id: 'siege_desk', kind: 'siege_merchant', name: 'The Lost Property Desk', role: 'Takes Lost Lanyards', x: 21, z: 809 }],
    camps, nodes, blockers, boxes, pois, ponds: [], props: [], landmarks: [], bays: [], coasts: null, water: null, land: null, worldBosses: [], rares: [],
    keep: [],
    siege: {
      portal, keep: null, raid: null, bosses: [], rooms, halls, links: halls.map((h, i) => ({ a: h.from, b: h.to, hall: i })), walls, lintels,
      roomAt, wingAt: (x, z) => (roomAt(x, z) || hallAt(x, z))?.wing || null,
      inside: (x, z) => { const r = roomAt(x, z); return r ? !(r.pit && Math.hypot(x - r.pit.x, z - r.pit.z) < r.pit.r) : !!hallAt(x, z); },
    },
  };
}

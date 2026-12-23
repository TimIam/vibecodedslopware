// raid_grand_closing: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data and arithmetic: no DOM, no three.
// A dead megastore: halls at every angle, a curved mall concourse here and there, dens packed with aisles, one atrium with skywalks.
import { sample, gradient, segDist, addSolid } from '../cave.js';

// Letters as strokes, 1 high. The neon is bent along them (grand_closing-models.js), and a fallen one stops feet along them.
export const GLYPH = {
  A: [[[0, 0], [0.31, 1], [0.62, 0]], [[0.1, 0.34], [0.52, 0.34]]], C: [[[0.6, 0.8], [0.44, 0.98], [0.18, 0.98], [0.01, 0.78], [0.01, 0.22], [0.18, 0.02], [0.44, 0.02], [0.6, 0.2]]], D: [[[0.02, 0], [0.02, 1], [0.34, 1], [0.6, 0.76], [0.6, 0.24], [0.34, 0], [0.02, 0]]], E: [[[0.56, 1], [0.02, 1], [0.02, 0], [0.56, 0]], [[0.02, 0.52], [0.46, 0.52]]],
  G: [[[0.6, 0.8], [0.44, 0.98], [0.18, 0.98], [0.01, 0.78], [0.01, 0.22], [0.18, 0.02], [0.44, 0.02], [0.61, 0.2], [0.61, 0.47], [0.36, 0.47]]], I: [[[0.12, 0], [0.12, 1]]], L: [[[0.02, 1], [0.02, 0], [0.54, 0]]], N: [[[0.02, 0], [0.02, 1], [0.6, 0], [0.6, 1]]], O: [[[0.31, 1], [0.1, 0.92], [0.01, 0.7], [0.01, 0.3], [0.1, 0.08], [0.31, 0], [0.52, 0.08], [0.61, 0.3], [0.61, 0.7], [0.52, 0.92], [0.31, 1]]],
  R: [[[0.02, 0], [0.02, 1], [0.4, 1], [0.58, 0.88], [0.58, 0.62], [0.4, 0.5], [0.02, 0.5]], [[0.3, 0.5], [0.6, 0]]], S: [[[0.57, 0.82], [0.42, 0.98], [0.17, 0.98], [0.02, 0.84], [0.04, 0.64], [0.2, 0.53], [0.42, 0.46], [0.59, 0.34], [0.59, 0.14], [0.43, 0.02], [0.16, 0.02], [0.0, 0.18]]], T: [[[0.31, 0], [0.31, 1]], [[0, 1], [0.62, 1]]], U: [[[0.02, 1], [0.02, 0.24], [0.17, 0.02], [0.45, 0.02], [0.6, 0.24], [0.6, 1]]],
  Y: [[[0, 1], [0.31, 0.48], [0.62, 1]], [[0.31, 0.48], [0.31, 0]]], X: [[[0, 0], [0.6, 1]], [[0, 1], [0.6, 0]]], '>': [[[0.35, 1.5], [0.35, 0.05]], [[-0.15, 0.55], [0.35, 0], [0.85, 0.55]], [[-0.35, 0.35], [0.35, -0.4], [1.05, 0.35]]], ' ': [],
};
export const LETTER = 3.1;      // metres: a letter off the great sign, lying on the arena floor

const TAU = Math.PI * 2, FACE = Math.SQRT1_2;      // the classic camera stands at (+, +)
/** Where on a room's wall a sign or a stage goes: a stretch that faces the classic camera, off the mouths of the halls, as near as can be to the way `want` points. */
function stageAt(floor, r, want, half, off) {
  const R = (x, z) => sample(floor, floor.rock, x, z), mouths = floor.links.filter(l => l.a === r.i || l.b === r.i).map(l => l.pts); let best = null;
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * TAU, ux = Math.cos(a), uz = Math.sin(a), face = -(ux + uz) * FACE; if (face < 0.3) continue;
    let D = r.r * 1.15; const ok = d => [-1, -0.5, 0, 0.5, 1].every(t => R(r.cx + ux * d - uz * half * t, r.cz + uz * d + ux * half * t) > off); while (D > r.r * 0.3 && !ok(D)) D -= 0.2;
    const x = r.cx + ux * D, z = r.cz + uz * D; let hall = 9; for (const p of mouths) for (let k = 1; k < p.length; k++) hall = Math.min(hall, segDist(x, z, p[k - 1], p[k]));
    const back = R(x + ux, z + uz) < off ? 0 : -0.5, s = D / r.r + face * 0.35 + back + (want ? (ux * want[0] + uz * want[1]) * 0.45 : 0) - Math.max(0, half + 1.8 - hall) * 0.5 - (floor.exit ? Math.max(0, half + 3.4 - Math.hypot(x - floor.exit[0], z - floor.exit[1])) * 0.16 : 0);      // (never hung in front of the way out)
    if (!best || s > best.s) best = { s, x, z, nx: -ux, nz: -uz, rot: Math.atan2(-ux, -uz) };
  }
  return best;
}

// What the tables cannot say: whole blocks of aisles, straight runs of wall shelving, one set piece for every lair, the ruins round the arena.
// Everything solid gets its circles here, so what is seen is what is bumped into.
function pieces(floor, r) {
  const rooms = floor.rooms, boss = rooms.at(-1), R = (x, z) => sample(floor, floor.rock, x, z), pit = (x, z) => sample(floor, floor.pit, x, z), mine = [], full = [];
  // metres to the middle of the nearest hall or the way through a room, on the grid (5 at most)
  const W = new Float32Array(floor.w * floor.h).fill(5); for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const p = l.pts[i - 1], q = l.pts[i], lo = (a, o, n) => Math.max(0, Math.min(n - 1, Math.round((a - o) * 2))), i0 = lo(Math.min(p[0], q[0]) - 5, floor.ox, floor.w), i1 = lo(Math.max(p[0], q[0]) + 5, floor.ox, floor.w), j0 = lo(Math.min(p[1], q[1]) - 5, floor.oz, floor.h), j1 = lo(Math.max(p[1], q[1]) + 5, floor.oz, floor.h); for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const d = segDist(floor.ox + k / 2, floor.oz + j / 2, p, q); if (d < W[j * floor.w + k]) W[j * floor.w + k] = d; } }
  const way = (x, z) => sample(floor, W, x, z);
  const at = (x, z, rot, u, v) => [x + Math.cos(rot) * u + Math.sin(rot) * v, z - Math.sin(rot) * u + Math.cos(rot) * v];      // u along the thing's x, v along its z
  // put(name, ..., circles [[u, v, r]], keep: how much ground round each stays free of other props)
  const put = (name, x, z, rot, circles, { s = 1, keep = 0.5, ...more } = {}) => { const p = { name, x, z, rot, s, r: 0, v: r.int(0, 999), ...more }; floor.props.push(p); full.push([x, z, Math.max(...circles.map(([u, v, q]) => Math.hypot(u, v) + q)) * s + keep * 0.6]); for (const [u, v, q] of circles) { const [a, b] = at(x, z, rot, u * s, v * s); addSolid(floor, { x: a, z: b, r: q * s, prop: floor.props.length - 1 }); mine.push([a, b, q * s + keep]); } return p; };
  const hit = (list, x, z, k, q) => { for (const b of list) { const u = b[0] - x, v = b[1] - z, e = b[2] * k + q; if (e > 0 && u * u + v * v < e * e) return true; } return false; };
  const open = (x, z, q, pad = 0) => R(x, z) > q && pit(x, z) > q + 0.4 && !hit(floor.busy, x, z, 0.7, q + pad) && !hit(mine, x, z, 1, q + pad);

  // ---- the signs first: the shelves keep off them
  const door = floor.links.find(l => !l.loop && l.b === boss.i), from = rooms[door.a], bl = Math.hypot(boss.cx - from.cx, boss.cz - from.cz), to = [(boss.cx - from.cx) / bl, (boss.cz - from.cz) / bl];
  const sign = { ...stageAt(floor, boss, to, 8.4, 0.5), y: 8.1, room: boss.i }, neon = [];
  for (const n of rooms) {
    if (n.type === 'lair') neon.push({ ...stageAt(floor, n, null, n.act % 2 ? 2.9 : 1.2, 0.36), y: 4.5, room: n.i, kind: n.act % 2 ? 'sale' : 'arrow', half: n.act % 2 ? 2.9 : 1.3 });
    if (n.type === 'start') neon.push({ ...stageAt(floor, n, null, 2.4, 0.36), y: 4.25, room: n.i, kind: 'open', half: 2.4 });
    if (n.type === 'side') neon.push({ ...stageAt(floor, n, null, 1.7, 0.34), y: 4.1, room: n.i, kind: n.act % 2 ? 'dead' : 'last', half: 1.8 });
  }
  floor.gc = { sign, neon, heart: [] };
  // no lamp behind a sign or the stage
  floor.lights = floor.lights.filter(l => Math.hypot(l.x - sign.x, l.z - sign.z) > 10.5 && !neon.some(n => Math.hypot(l.x - n.x, l.z - n.z) < n.half + 0.8));

  // ---- in the arena, a last word from the sale: a low marquee dragged to the ring's far edge, where every camera has it in the fight
  { const ring = boss.r * 0.5; let hung = false; for (const off of [-0.76, -0.66, -0.88, -0.56, 0.76, 0.66, 0.88, -1.05, 1.05, -0.4, 0.4, 1.2, -1.2, 1.4, -1.4]) { const a = Math.PI * 1.25 + off, d = ring + 0.5, x = boss.cx + Math.cos(a) * d, z = boss.cz + Math.sin(a) * d, rot = Math.PI / 4 + off * -0.45,      /* (straight up the picture its top would be out of it: up and to one side, and turned to the camera more than to the ring; left if it can be: the map and the quests lie on the right) */ cs = [-3.1, -2.45, -1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8, 2.45, 3.1].map(u => [u, 0, 0.42]);
    if (hung || !cs.every(([u, v, q]) => { const [X, Z] = at(x, z, rot, u, v); return R(X, Z) > 1.9 && way(X, Z) > q + 1.1 && Math.hypot(X - sign.x, Z - sign.z) > 4.5; })) continue; put('marquee', x, z, rot, cs, { keep: 0.8, s: 0.8 }); floor.gc.marquee = { x, z, rot, nx: Math.sin(rot), nz: Math.cos(rot) }; hung = true; } }

  // ---- every lair is a place: a drowned fountain, or an altar of televisions. Against the walls the classic camera sees.
  const heartAt = new Map();
  for (const n of rooms) if (n.type === 'lair') {
    const tv = n.act % 2 === 1; let done = false;
    for (const s of [1, 0.85, 0.7]) { for (let t = 0; t < 90 && !done; t++) { const a = Math.PI * 1.25 + (t < 60 ? (r() - 0.5) * (0.5 + t * 0.04) : r() * TAU), d = n.r * (0.36 + r() * (0.04 + t * 0.004)), q = (tv ? 2.1 : 3.0) * s, x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (R(x, z) < q + 1.5 || way(x, z) < q + 1.0 || !open(x, z, q)) continue;
      put(tv ? 'tvs' : 'fountain', x, z, tv ? Math.atan2(n.cx - x, n.cz - z) * 0.5 + Math.PI / 8 : 0, [[0, 0, q / s]], { s, keep: 1.3 }); { const H = { x, z, s, tv, q, room: n.i }; floor.gc.heart.push(H); heartAt.set(H, mine.length - 1); } done = true; } if (done) break; }
  }

  // round it, at the edge of the fight: those who came for the sale and never got up again, the rope that kept them in line, bins they emptied
  for (const H of floor.gc.heart) { const n = rooms[H.room], ok = (x, z, q, mid = 4.6) => Math.hypot(x - n.cx, z - n.cz) > mid && R(x, z) > q + 0.8 && way(x, z) > q + 0.8 && open(x, z, q, 0.15); const turn = r() * TAU;
    // (they kneel in a ring, shoulder to shoulder as far as the ways through the room allow, all turned to it)
    for (let k = 0, N = H.tv ? 9 : 13; k < N; k++) for (const d of [H.q + 0.78, H.q + 1.15, H.q + 1.7]) { const a = turn + (k + (r() - 0.5) * 0.22) / N * TAU, x = H.x + Math.cos(a) * d, z = H.z + Math.sin(a) * d; if (Math.hypot(x - n.cx, z - n.cz) < 3.6 || R(x, z) < 1.0 || way(x, z) < 1.0 || mine.some((b, i) => i !== heartAt.get(H) && Math.hypot(b[0] - x, b[1] - z) < b[2] + 0.4) || floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] * 0.7 + 0.4)) continue; put('kneeler', x, z, Math.atan2(H.x - x, H.z - z) + (r() - 0.5) * 0.16, [[0, 0, 0.34]], { keep: 0.35, s: 0.98 + r() * 0.1 }); break; }
    // and one great thing on the other side of the room, or all of it hangs on the heart alone
    { const back = Math.atan2(n.cz - H.z, n.cx - H.x); let done = false; for (let k = 0; k < 240 && !done; k++) { const a = back + (r() - 0.5) * (0.6 + k * 0.012), d = n.r * (0.5 + r() * 0.42), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d, rot = Math.PI / 4 + Math.PI / 2 + (r() - 0.5) * (1.0 + k * 0.01), cs = [[0, -1.0, 0.9], [0, 0, 0.95], [0, 1.0, 1.1]]; if (!cs.every(([u, v, q]) => { const [X, Z] = at(x, z, rot, u, v); return ok(X, Z, q, 4.9 + q); })) continue; put('kiosk', x, z, rot, cs, { keep: 0.7 }); done = true; } }
    for (let k = 0, m = 0; k < 90 && m < 3; k++) { const a = r() * TAU, d = n.r * (0.5 + r() * 0.35), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d, rot = Math.atan2(n.cx - x, n.cz - z) + (r() - 0.5) * 0.6, cs = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map(u => [u, 0, 0.2]); if (!cs.every(([u, v, q]) => { const [X, Z] = at(x, z, rot, u, v); return ok(X, Z, q, 5.6); })) continue; put('stanchion', x, z, rot, cs, { keep: 0.5 }); m++; }
    for (let k = 0, m = 0; k < 60 && m < 3; k++) { const a = r() * TAU, d = n.r * (0.55 + r() * 0.35), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (!ok(x, z, 0.75, 5.8)) continue; put('bin_down', x, z, r() * TAU, [[0, 0, 0.62]], { keep: 0.4 }); m++; }
    for (let k = 0, m = 0; k < 80 && m < 7; k++) { const a = r() * TAU, x = n.cx + Math.cos(a) * n.r * (0.6 + r() * 0.5), z = n.cz + Math.sin(a) * n.r * (0.6 + r() * 0.5); if (R(x, z) < 0.6 || R(x, z) > 3.4 || way(x, z) < 1) continue; floor.props.push({ name: 'tiles', x, z, rot: r() * TAU, s: 0.8 + r() * 0.4, r: 0, v: 0 }); m++; } }

  // ---- aisles: the way of running and the offset that gets the longest runs into the room
  const aisles = (n, rowsMax, lane) => {
    const fits = (x, z, rot) => { if (Math.hypot(x - n.cx, z - n.cz) > n.r + 1 || R(x, z) < 2) return false; for (const u of [-0.75, 0, 0.75]) { const [a, b] = at(x, z, rot, u, 0); if (R(a, b) < 1.95 || pit(a, b) < 1.5 || way(a, b) < 1.75 || !open(a, b, 0.45, -0.1)) return false; } return true; };
    let best = null;
    for (let k = 0; k < 8; k++) for (let o = 0; o < 4; o++) {
      const rot = k / 8 * Math.PI, rows = []; let score = 0;
      for (let v = -Math.ceil(n.r / lane) * lane + o / 4 * lane; v < n.r; v += lane) { let run = []; const cut = () => { if (run.length > 2) { rows.push({ v, run }); score += run.length ** 1.35; } run = []; }; for (let u = -Math.floor(n.r / 1.5) * 1.5; u <= n.r; u += 1.5) { const [x, z] = at(n.cx, n.cz, rot, u, v); if (fits(x, z, rot)) { run.push([x, z, u]); if (run.length === 9) cut(); } else cut(); } cut(); }
      score *= 1 + 0.22 * Math.abs(Math.cos(2 * rot)); if (!best || score > best.score) best = { score, rot, rows };      // (runs along x or z stand slantwise on the screen: both lane and shelves can be seen)
    }
    const rows = best.rows.sort((a, b) => b.run.length - a.run.length).slice(0, rowsMax), rot = best.rot, lanes = [];
    for (const { v, run } of rows) {
      for (const s of [-1, 1]) for (let u = run[0][2] - 2.4; u <= run.at(-1)[2] + 2.4; u += 1) { const [x, z] = at(n.cx, n.cz, rot, u, v + s * lane / 2); full.push([x, z, 0.6]); }      // (one gets down every lane and round the end of it)
      run.forEach(([x, z], i) => put((i * 7 + Math.round(v)) % 3 ? 'gondola' : 'gondola_b', x, z, rot + (r() < 0.5 ? Math.PI : 0), [[-0.375, 0, 0.53], [0.375, 0, 0.53]]));
      for (const [e, d] of [[run[0], -1], [run.at(-1), 1]]) { const [x, z] = at(e[0], e[1], rot, d * 1.02, 0); if (R(x, z) > 1.75 && way(x, z) > 1.6 && !floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] * 0.6 + 0.5)) put('endcap', x, z, rot + d * Math.PI / 2, [[0, -0.02, 0.45]]); }
      const m = run[run.length >> 1]; const a = run[0], b = run.at(-1); lanes.push([...at(m[0], m[1], rot, 0, lane / 2), rot, at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rot, 0, lane / 2), run.length * 1.5]);
    }
    (floor.gc.lanes ||= []).push(...lanes.map(([x, z, a, mid, long]) => ({ x, z, rot: a, room: n.i, mid, long })));
    // one run has gone over and leans on its neighbour
    for (const { run } of rows) { let done = false; for (const side of r() < 0.5 ? [1, -1] : [-1, 1]) { const on = run.map(([x, z]) => at(x, z, rot, 0, side * 2.32)).filter(([x, z]) => R(x, z) > 1.7 && way(x, z) > 1.9 && !floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] * 0.6 + 0.6) && mine.filter(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + 1.2).length === 0); if (on.length < 3) continue;
      for (const [x, z] of on.slice(0, 5)) put('gondola_lean', x, z, rot + (side > 0 ? Math.PI : 0), [[-0.375, 0, 0.53], [0.375, 0, 0.53], [0, 1.1, 0.7]]); done = true; break; } if (done) break; }
  };
  for (const n of rooms) if (n.type === 'den') aisles(n, 9, 4.3); else if (n.type === 'side') aisles(n, 2, 4.6);

  // ---- the arena: its middle is free, its rim is a wreck
  { const put1 = (name, q, lo, hi, circles, o = {}) => { for (let t = 0; t < 160; t++) { const a = o.back ? Math.PI * 1.25 + (r() - 0.5) * 2.6 : (o.a ?? 0) + (r() - 0.5) * (o.a == null ? TAU : 0.5 + t * 0.02), d = boss.r * (lo + r() * (hi - lo)), x = boss.cx + Math.cos(a) * d, z = boss.cz + Math.sin(a) * d, rot = o.rot ? o.rot(a) : r() * TAU; if (Math.hypot(x - sign.x, z - sign.z) < 9 + q) continue;
      if (circles.every(([u, v, c]) => { const [X, Z] = at(x, z, rot, u, v); return R(X, Z) > c + 0.9 && way(X, Z) > c + 1.2 && Math.hypot(X - boss.cx, Z - boss.cz) > 9.6 + c * 0.5 && open(X, Z, c, 0.75); })) return put(name, x, z, rot, circles, { keep: 0.9, ...o.more }); } return null; };
    const south = Math.PI / 4;      // the side nearest the classic camera, where one comes in or stands with one's back to the wall
    [...'SALE'].forEach((c, i) => { const w = c === 'L' ? 0.28 : 0.31, cs = []; for (const st of GLYPH[c]) for (let k = 1; k < st.length; k++) { const [a, b] = [st[k - 1], st[k]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) * LETTER / 0.55)); for (let j = k === 1 ? 0 : 1; j <= n; j++) cs.push([(a[0] + (b[0] - a[0]) * j / n - w) * LETTER, (0.5 - a[1] - (b[1] - a[1]) * j / n) * LETTER, 0.27]); }
      put1('letter_' + c, 1.7, 0.5, 0.74, cs, { a: south + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.05 + 0.2, rot: () => Math.PI / 4 + (r() - 0.5) * 1.0, more: { letter: c } }); });
    const door_ = Math.atan2(-to[1], -to[0]);      // (never on the side one comes in by: the camera behind the hero would stand in their cartons)
    for (let k = 0; k < 2; k++) { const q = put1('gondola_flat', 2.4, 0.58, 0.8, [[-0.4, 0, 0.6], [0.4, 0, 0.6], [-0.4, 1.1, 0.6], [0.4, 1.1, 0.6], [-0.4, 2.2, 0.6], [0.4, 2.2, 0.6], [-0.4, 3.3, 0.6], [0.4, 3.3, 0.6], [-0.4, 4.4, 0.6], [0.4, 4.4, 0.6], [0, 5.3, 0.65]], { a: door_ + (k ? -1.9 : 1.9), rot: a => -a + (r() - 0.5) * 0.5 }); if (q) for (let i = 1; i < 4; i++) floor.props.push({ ...q, x: at(q.x, q.z, q.rot, 0, i * 1.18)[0], z: at(q.x, q.z, q.rot, 0, i * 1.18)[1], v: q.v + i }); }
    put1('stub', 2.8, 0.6, 0.82, [[-2.6, 0, 0.75], [-1.7, 0, 0.75], [-0.8, 0, 0.75], [0.1, 0, 0.75], [1.0, 0, 0.75], [1.9, 0, 0.7]], { back: true, rot: a => -a + Math.PI / 2 + (r() - 0.5) * 0.4 });
    { const c = [[-2.7, 0, 0.8], [0, 0, 0.8], [2.7, 0, 0.8]].flatMap(([u]) => [[u, -0.65, 0.48], [u, 0, 0.48], [u, 0.65, 0.48]]), q = put1('checkout', 3.4, 0.6, 0.8, c, { rot: a => -a + Math.PI / 2 }); if (q) for (const u of [-2.7, 2.7]) floor.props.push({ ...q, x: at(q.x, q.z, q.rot, u, 0)[0], z: at(q.x, q.z, q.rot, u, 0)[1], v: q.v + u * 9 | 0 }); }
    for (let k = 0; k < 3; k++) put1('heap', 1.5, 0.6, 0.86, [[0, 0, 1.35]]);
  }

  // ---- shelving along the walls, only where the wall is straight: rooms and halls
  const B = 0.44, racks = floor.props.filter(p => /gondola|endcap/.test(p.name)); let want = 74;
  for (let t = 0; t < 1900 && want > 0; t++) {
    let x, z; if (t % 5 > 3 || (want > 50 && t % 2)) { const n = r.pick(rooms), a = r() * TAU; x = n.cx + Math.cos(a) * n.r * 0.8; z = n.cz + Math.sin(a) * n.r * 0.8; } else { const l = r.pick(floor.links), m = r.int(0, l.pts.length - 2), u = r(); x = l.pts[m][0] + (l.pts[m + 1][0] - l.pts[m][0]) * u + (r() - 0.5) * 3; z = l.pts[m][1] + (l.pts[m + 1][1] - l.pts[m][1]) * u + (r() - 0.5) * 3; }
    const d = R(x, z); if (d < 0 || d > 6) continue; if (want < 48 && rooms.some(n => (n.type === 'den' || n.type === 'side') && Math.hypot(n.cx - x, n.cz - z) < n.r + 1.5)) continue;      // (the last ones go to halls and great rooms: a den that is all shelves has corners nobody can get into)
    const [gx, gz] = gradient(floor, floor.rock, x, z); if (!gx && !gz) continue; x -= gx * (d - B); z -= gz * (d - B); const rot = Math.atan2(gx, gz), len = r.int(3, 6), run = [];
    for (let i = 0; i < len; i++) { const [a, b] = at(x, z, rot, (i - (len - 1) / 2) * 1.5, 0); if ([-0.75, 0, 0.75].every(u => { const [X, Z] = at(a, b, rot, u, 0); return Math.abs(R(X, Z) - B) < 0.09; }) && pit(a, b) > 1.2 && way(a, b) > 1.55 && open(a, b, 0.3, 0.1) && !floor.lights.some(l => Math.hypot(l.x - a, l.z - b) < 1.5) && !neon.some(n => Math.hypot(n.x - a, n.z - b) < n.half + 0.7) && Math.hypot(sign.x - a, sign.z - b) > 11 && !racks.some(p => Math.hypot(p.x - a, p.z - b) < 2.7)) run.push([a, b]); }      // (one still gets round the end of an aisle)
    if (run.length < 2) continue; for (const [a, b] of run) put('wallshelf', a, b, rot, [[-0.4, 0.05, 0.3], [0.4, 0.05, 0.3]], { keep: 0.45 }); want--;
  }
  // what stands like a wall to a camera behind the hero (js/main.js: RIG.clear): x, z, the way it faces, half its width and depth, its height
  floor.screens = floor.props.flatMap(p => { const h = { gondola: [0.76, 0.5, 3.9], gondola_b: [0.76, 0.5, 3.9], tvs: [2, 2, 3.6], fountain: [1.4, 1.4, 3.0], heap: [1.2, 1.2, 1.8], kiosk: [1.05, 1.8, 2.0] }[p.name]; return h ? [{ x: p.x, z: p.z, c: Math.cos(p.rot), s: Math.sin(p.rot), hx: h[0] * p.s, hz: h[1] * p.s, h: h[2] * p.s }] : []; });
  floor.busy.push(...full); for (const n of neon) floor.busy.push([n.x, n.z, 1.2]);
}

export default {
  style: 'built',
  scale: 1.25,
  wallH: 4.6,
  shape: { shapes: ['hall', 'ngon', 'cross', 'bean', 'hall', 'arena'], boss: 'arena', wobble: 0, k: 0.5 },
  radius: { start: [7.6, 8.6], den: [9.4, 11.5], side: [5.8, 8.2], gulf: [13, 14], lair: [10.4, 11.8], boss: [17, 18.5] },
  tunnel: [2.1, 3.3],
  gap: [6, 13],
  pit: { kind: 'atrium', bridges: ['solid', 'solid'], width: [9, 11.5], pools: 0 },
  surface: { kind: 'wax', share: 0.4 },
  lights: { name: 'lamp', every: 13, y: 2.9, out: 0.22, colors: ['#cfffe4', '#cfffe4', '#e6fff2', '#7fa8ff', '#ff2c1c'] },
  pieces,
  // big things first: they need the room. row: that many metres apart in a straight line (checkouts), all rows of a room side by side.
  props: [
    { name: 'checkout', r: 0.82, where: 'floor', per: 0.09, rooms: ['start'], s: [1, 1], cluster: 4, row: 2.7, across: true, space: 1.3 },
    { name: 'planter', r: 0.85, where: 'floor', per: 0.14, rooms: ['lair', 'gulf', 'start'], s: [0.9, 1.15], space: 1.6 },
    { name: 'pallet', r: 0.75, where: 'wall', per: 0.36, rooms: ['side', 'den', 'boss'], s: [0.9, 1.1] },
    { name: 'bin', r: 0.62, where: 'floor', per: 0.3, rooms: ['den', 'lair', 'side', 'gulf'], s: [0.95, 1.1], space: 1.2 },
    { name: 'cart', r: 0.5, where: 'floor', per: 0.34, rooms: ['start', 'den', 'side', 'lair', 'gulf'], s: [0.95, 1.05], space: 0.9 },
    { name: 'cart_down', r: 0.5, where: 'wall', per: 0.25, s: [0.95, 1.05], face: false, gap: 0.8 },
    { name: 'mannequin_a', r: 0.3, where: 'floor', per: 0.36, rooms: ['side', 'den', 'lair', 'gulf'], cluster: 3, s: [0.97, 1.05] },
    { name: 'mannequin_b', r: 0.3, where: 'wall', per: 0.42, cluster: 2, s: [0.97, 1.05], gap: 0.75 },
    { name: 'mannequin_c', r: 0.3, where: 'wall', per: 0.35, s: [0.97, 1.05], rooms: ['side', 'boss', 'lair', 'den'], gap: 0.8 },
    { name: 'aboard', r: 0.32, where: 'floor', per: 0.24, s: [0.95, 1.1], space: 1.2 },
    { name: 'spill', r: 0, where: 'floor', per: 0.9, s: [0.8, 1.2] },
    { name: 'boxes', r: 0.45, where: 'wall', per: 0.7, s: [0.8, 1.15], cluster: 2 },
  ],
};

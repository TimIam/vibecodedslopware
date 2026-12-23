// dun_freezer_aisle: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A glacier has swallowed a supermarket's frozen section. Every kind of room gets one set piece of its own from place(),
// always against a wall that faces the classic camera, so it is seen in every view; the tables below fill in the rest.
import { CELL, rockAt, pitAt, gradient, segDist, clearLine, doorOf, connected, redistance } from '../cave.js';

const CAMX = Math.SQRT1_2, CAMZ = Math.SQRT1_2;       // where the classic camera stands, seen from the hero
// The spot `d` metres off the rock, going out from (x, z) at angle a. Null when there is none, or a pit lies there.
function toWall(floor, x, z, a, d, far) {
  for (let t = 1; t < far; t += 0.2) { const X = x + Math.cos(a) * t, Z = z + Math.sin(a) * t; if (rockAt(floor, X, Z) <= d) return { x: X, z: Z, t }; }
  return null;
}
const facing = (floor, p) => { const [gx, gz] = gradient(floor, floor.rock, p.x, p.z, 0.8); return { gx, gz, see: gx * CAMX + gz * CAMZ, rot: Math.atan2(gx, gz) }; };
// The best wall of a room for a set piece: faces the camera, off the ways through, off the doors and the exit.
function stage(floor, n, r, d, { keep = 2.6, off = 3.4 } = {}) {
  let best = null; const a0 = r() * 6.283;
  for (let i = 0; i < 40; i++) {
    const p = toWall(floor, n.cx, n.cz, a0 + i / 40 * 6.283, d, n.r + 5); if (!p || pitAt(floor, p.x, p.z) < d + 0.4 || p.t < d + 2.6) continue;
    if (floor.links.some(l => l.pts.some((q, k) => k && segDist(p.x, p.z, l.pts[k - 1], q) < keep)) || floor.busy.some(b => Math.hypot(b[0] - p.x, b[1] - p.z) < b[2] + off - 1)) continue;
    const f = facing(floor, p), v = f.see + r() * 0.25 - Math.max(0, p.t - 6.5) * 0.12; if (!best || v > best.v) best = { ...p, ...f, v };
  }
  return best;
}
// Both ends of a bridge must come out on open ground, 2 m of it and joined to the way through the room: a bridge that does
// not is laid again somewhere along the chasm where it does (the clear one above all: nobody would find it in a corner).
function relay(floor, r) {
  const ok = (x, z, m) => Math.min(rockAt(floor, x, z), pitAt(floor, x, z)) >= m; let moved = false;
  for (const b of floor.bridges) {
    const n = floor.rooms[b.room]; if (!n?.gulf) continue; const c = Math.cos(n.gulf.dir), s = Math.sin(n.gulf.dir), at = (u, t) => [n.cx + u * c - t * s, n.cz + u * s + t * c], other = floor.bridges.find(q => q !== b && q.room === b.room);
    // from the middle of the chasm out along the way it runs to where the ground is again, and there is room to stand on it
    let slack = 0; const end = (t, k) => { let u = 0; while (u < 9 && pitAt(floor, ...at(u * k, t)) < 0.05) u += 0.1; const lip = at(u * k, t), e = at((u + 1.15) * k, t), st = at((u + 1.75) * k, t); return u < 9 && ok(...e, 0.95 - slack * 0.2) && ok(...st, 1.35 - slack * 0.4) ? { lip, e, st, u } : null; };
    const way = n.gulf && [-1, 1].map(k => at(n.r * 0.74 * k, 0)), v0 = (a => -(a[0] - n.cx) * s + (a[1] - n.cz) * c)([(b.a[0] + b.b[0]) / 2, (b.a[1] + b.b[1]) / 2]); let best = null;
    for (let i = 0; i < 240 && !(best && i > 90 && i % 80 === 0); i++) { slack = i < 80 ? 0 : i < 160 ? 1 : 2;
      const ta = i ? (r() - 0.5) * n.r * 1.7 : v0, tb = ta + (i ? (r() - 0.5) * 2.6 : 0), A = end(ta, -1), B = end(tb, 1); if (!A || !B) continue;
      if (other) { const o = [other.a, other.b]; if ([A.e, B.e].some(p => o.some(q => Math.hypot(p[0] - q[0], p[1] - q[1]) < 3.6 - slack * 0.5))) continue; }
      if (![[A, way[0]], [B, way[1]]].every(([q, w]) => clearLine(floor, ...q.st, ...w, 0.8 - slack * 0.15, floor.rock) && clearLine(floor, ...q.st, ...w, 0.8 - slack * 0.3, floor.pit))) continue;
      const run = [[A, -1], [B, 1]].reduce((k, [q, d]) => { let u = 0; while (u < 3 && Math.min(rockAt(floor, q.e[0] + c * d * u, q.e[1] + s * d * u), pitAt(floor, q.e[0] + c * d * u, q.e[1] + s * d * u)) > (u < 1.4 ? 0.75 : 0.5)) u += 0.3; return Math.min(k, u); }, 3);      // free ground straight on, for the feet and for the camera behind them
      const v = -Math.abs((ta + tb) / 2 - v0) - Math.abs(ta - tb) * 0.3 - (A.u + B.u) * 0.25 - (3 - run) * 1.6; if (!best || v > best.v) best = { v, A, B };
    }
    if (!best) continue; for (const [p, q] of [[b.a, best.A.e], [b.b, best.B.e]]) { const w = floor.busy.find(o => o[0] === p[0] && o[1] === p[1]); if (w) { w[0] = q[0]; w[1] = q[1]; } } b.a = best.A.e; b.b = best.B.e; moved = true;
  }
  if (moved) rewalk(floor);
}
function rewalk(floor) {
  for (let j = 0; j < floor.h; j++) for (let i = 0; i < floor.w; i++) { const q = j * floor.w + i; let v = floor.pit[q]; if (v < 4) for (const b of floor.bridges) v = Math.max(v, b.w / 2 - segDist(floor.ox + i * CELL, floor.oz + j * CELL, b.a, b.b)); floor.walk[q] = Math.min(floor.rock[q], v); }
  floor._open = floor._reach = null;
}
// One light leads in every room and the lamps give way to it: the cabinets in a den, the beast's glacier, the far side of a
// chasm, the throne. In a hall the lamps by its middle burn low, so what is bright is where one is going.
const LEAD = { start: 2.6, den: 1.15, lair: 1.2, gulf: 1.9, side: 1.7, boss: 1.7 };
function dim(floor) {
  for (const l of floor.lights) {
    const n = floor.rooms.reduce((b, q) => { const d = Math.hypot(l.x - q.cx, l.z - q.cz) - q.r; return !b || d < b.d ? { q, d } : b; }, null);
    l.power = n.d < 1.5 ? LEAD[n.q.type] ?? 2 : n.d < 5 ? 3.2 : 1.5;
  }
}
// Ice does not break along a ruler: each lip of a chasm wanders a metre or two, has two bites out of it and one shelf that juts out.
// The bridges are laid after it. Should a bank come out too narrow to walk, it is tried again gentler, and at last left as it was.
function fray(floor, r) {
  const gulfs = floor.rooms.filter(n => n.gulf); if (!gulfs.length) return relay(floor, r);
  const pit0 = floor.pit, walk0 = floor.walk, bridges = floor.bridges.map(b => [b.a, b.b]), busy = floor.busy.map(b => [...b]), smooth = t => t * t * (3 - 2 * t);
  const sides = gulfs.map(n => [0, 1].map(() => { const v = Array.from({ length: 40 }, r), line = t => { t += 16; const i = Math.floor(t), a = v[((i % 40) + 40) % 40], b = v[(((i + 1) % 40) + 40) % 40]; return a + (b - a) * smooth(t - i); }, spots = [-0.62, -0.05, 0.5].map(k => (k + (r() - 0.5) * 0.3) * n.r), jut = r() < 0.5 ? 0 : r() < 0.5 ? 1 : 2;
    return t => (line(t / 2.7) - 0.5) * 2.3 + (line(t / 1.1 + 7) - 0.5) * 0.7 + spots.reduce((a, c, i) => a + (i === jut ? -1.7 : 1.15) * Math.exp(-(((t - c) / (i === jut ? 1.5 : 0.85)) ** 4)), 0); }));      // how much further the hole reaches at t along the lip
  const doors = () => floor.links.filter(l => ['boss', 'lair'].includes(floor.rooms[l.b]?.type) && doorOf(floor, l, floor.rooms[l.b])).length, had = doors();
  for (const k of [1, 0.65, 0.35]) {
    const raw = pit0.slice();
    gulfs.forEach((n, g) => { const c = Math.cos(n.gulf.dir), s = Math.sin(n.gulf.dir); for (let j = 0; j < floor.h; j++) for (let i = 0; i < floor.w; i++) { const q = j * floor.w + i, x = floor.ox + i * CELL - n.cx, z = floor.oz + j * CELL - n.cz; if (raw[q] > 4 || Math.hypot(x, z) > n.r + 4) continue; const u = x * c + z * s, t = -x * s + z * c, off = sides[g][u < 0 ? 0 : 1](t) * k * Math.max(0, Math.min(1, (n.r + 2 - Math.hypot(x, z)) / 2.5));      // (nothing beyond the room: a neighbour's door stands there)
       if (Math.abs(u) > 1.6) raw[q] -= off; } });
    floor.pit = redistance(raw, floor.w, floor.h); floor.walk = new Float32Array(walk0.length); rewalk(floor); relay(floor, r);
    if (connected(floor) && doors() === had && floor.bridges.every(b => [b.a, b.b].every(e => pitAt(floor, ...e) > 0.5 && rockAt(floor, ...e) > 0.5))) return;
    floor.bridges.forEach((b, i) => { [b.a, b.b] = bridges[i]; }); floor.busy.forEach((b, i) => { b.splice(0, b.length, ...busy[i]); });
  }
  floor.pit = pit0; floor.walk = walk0; floor._open = floor._reach = null; relay(floor, r);
}
function place(floor, r, free, put) {
  fray(floor, r); dim(floor);
  const boss = floor.rooms.at(-1);
  // the boss fights on a frozen lake: black ice from the middle out, snow round the shore
  for (let j = 0; j < floor.h; j++) for (let i = 0; i < floor.w; i++) {
    const k = j * floor.w + i, x = floor.ox + i * CELL - boss.cx, z = floor.oz + j * CELL - boss.cz, d = Math.hypot(x, z); if (d > boss.r) continue;
    const a = Math.atan2(z, x); floor.surf[k] = Math.max(floor.surf[k], Math.min(boss.r * 0.66 + Math.sin(a * 3 + floor.seed) * 0.9 + Math.sin(a * 7 + 2) * 0.35 - d, floor.pit[k] - 0.4));
  }
  const throne = stage(floor, boss, r, 2.15, { keep: 3.8, off: 4.8 }); if (throne) { put('throne', throne.x, throne.z, { r: 2.1, rot: throne.rot }); for (const k of [-1, 1]) put('block', throne.x + Math.cos(throne.rot) * 2.3 * k, throne.z - Math.sin(throne.rot) * 2.3 * k, { r: 1.05 }); }
  // On the far shore, inside what the classic camera sees from the lake: five broad feet of ice that go up out of the picture
  const far = (x, z, R) => rockAt(floor, x, z) > R + 0.9 && pitAt(floor, x, z) > R + 0.4 && !(throne && Math.hypot(x - throne.x, z - throne.z) < 4 + R) && !floor.links.some(l => l.pts.some((q, k) => k && segDist(x, z, l.pts[k - 1], q) < 2.4 + R)) && !floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + R + 1);
  for (let i = 0; i < 6; i++) { const a = -2.356 + (i - 2.5) * 0.42 + (r() - 0.5) * 0.16; for (const k of [0.80, 0.87, 0.74]) { const x = boss.cx + Math.cos(a) * boss.r * k, z = boss.cz + Math.sin(a) * boss.r * k, s0 = 0.72 + r() * 0.34; if (far(x, z, 1.2 * s0)) { put('titan', x, z, { r: 1.2 * s0, rot: r() * 6.283, s: s0 }); break; } } }
  // the ring: titans in twos and threes, a great one with its young, their backs to the wall
  const clear = (x, z, R) => rockAt(floor, x, z) > 0.45 && pitAt(floor, x, z) > R + 0.4 && !(throne && Math.hypot(x - throne.x, z - throne.z) < 4.2 + R) && !floor.links.some(l => l.pts.some((q, k) => k && segDist(x, z, l.pts[k - 1], q) < 3 + R * 0.8)) && !floor.busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + R * 0.8);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283 + r() * 0.35, s0 = 0.8 + r() * 0.35, near = Math.cos(a - Math.PI / 4) > 0.45, p = toWall(floor, boss.cx, boss.cz, a, 1.2 * s0, boss.r + 5); if (!p || p.t < boss.r * 0.62 || !clear(p.x, p.z, 1.3 * s0)) continue;
    if (near) { put('shard', p.x, p.z, { r: 0.45, rot: r() * 6.283, s: 1.25 }); for (const k of [-1, 1]) put('boxes', p.x + k * (0.9 + r() * 0.5), p.z - k * (0.7 + r() * 0.5), { rot: r() * 6.283, s: 1.15 }); continue; }      // (on the camera's side a titan is only ever seen as its stump: there lies what was thrown out of the way)
    put('titan', p.x, p.z, { r: 1.3 * s0, rot: r() * 6.283, s: s0 });
    for (const k of r() < 0.6 ? [-1, 1] : [r() < 0.5 ? -1 : 1]) { const s1 = 0.36 + r() * 0.24, d = 1.25 * (s0 + s1) + 0.1, q = toWall(floor, boss.cx, boss.cz, Math.atan2(p.z - boss.cz, p.x - boss.cx) + k * d / Math.max(4, p.t), 1.15 * s1, boss.r + 5); if (q && clear(q.x, q.z, 1.2 * s1 * 0.7)) put('titan', q.x, q.z, { r: 1.2 * s1, rot: r() * 6.283, s: s1 }); }
  }
  for (const l of floor.links) for (const i of [l.a, l.b]) if (/boss|lair/.test(floor.rooms[i].type)) { const d = doorOf(floor, l, floor.rooms[i]); if (d) floor.busy.push([d.x, d.z, 2.6]); }      // nothing, and no hidden wall, right beside the great doors
  for (const n of floor.rooms) {
    if (n.type === 'start') { const p = stage(floor, n, r, 0.25, { keep: 2.2, off: 1.6 }); if (p) put('coldstore', p.x, p.z, { rot: p.rot, space: 1.6 }); }
    if (n.type === 'lair') { const p = stage(floor, n, r, 2.05); if (p) { put('monolith', p.x, p.z, { r: 1.75, rot: p.rot }); for (const k of [-1, 1]) put('block', p.x + Math.cos(p.rot) * 2.35 * k - Math.sin(p.rot) * 0.5, p.z - Math.sin(p.rot) * 2.35 * k - Math.cos(p.rot) * 0.5, { r: 1.1 }); } }
    if (n.type === 'side') { const p = stage(floor, n, r, 1.3, { keep: 2, off: 1.6 }); if (p) put('snowman', p.x, p.z, { r: 0.6, rot: p.rot }); }
    if (n.type === 'den') {                                    // what is left of the aisle: freezer cabinets in a row along the wall
      const p = stage(floor, n, r, 0.72, { keep: 2.2, off: 2 });
      let row = 0; if (p) for (const k of [0, 1, -1, 2]) { const a = Math.atan2(p.z - n.cz, p.x - n.cx) + k * 1.95 / Math.max(4, p.t), q = toWall(floor, n.cx, n.cz, a, 0.72, n.r + 5); if (!q || pitAt(floor, q.x, q.z) < 1.2 || floor.busy.some(o => Math.hypot(o[0] - q.x, o[1] - q.z) < o[2] + (o[2] === 1.1 ? 0.75 : 0.1)) || floor.links.some(l => l.pts.some((c, i) => i && segDist(q.x, q.z, l.pts[i - 1], c) < 1.9))) continue; put('cabinet', q.x, q.z, { s: row++ === 1 ? 1.002 : 1, r: 0.72, rot: facing(floor, q).rot, space: 0.6 }); }
    }
    if (n.type === 'gulf') {                                   // a frozen waterfall where the rock goes straight down into the chasm
      let best = null;
      for (let i = 0; i < 72; i++) { const p = toWall(floor, n.cx, n.cz, i / 72 * 6.283, 0.3, n.r + 5); if (!p || pitAt(floor, p.x, p.z) > -1.1) continue; const f = facing(floor, p), v = f.see; if (!best || v > best.v) best = { ...p, ...f, v }; }
      if (best) put('falls', best.x, best.z, { rot: best.rot });
    }
  }
}

export default {
  style: 'cave',
  pit: { kind: 'chasm', bridges: ['solid', 'clear'], pools: 0.25, width: [7, 9.5] },
  surface: { kind: 'ice', share: 0.4 },
  tunnel: [1.8, 3.1],
  wobble: 1.3,
  wide: 1.25,                                                 // white things on white ground: closer together they are one heap
  place,
  lights: { name: 'lamp', every: 10.5, y: 2.3, colors: ['#ffc48c', '#ffb878'] },
  props: [
    { name: 'giant', r: 1.05, where: 'wall', per: 0.42, s: [0.8, 1.15], gap: 0.95, space: 1.3 },
    { name: 'column', r: 0.62, where: 'wall', per: 0.5, s: [0.9, 1.45], gap: 0.8 },
    { name: 'spire', r: 0.6, where: 'floor', per: 0.16, s: [0.75, 1.15], rooms: ['den', 'lair', 'side', 'gulf'] },
    { name: 'stalagmite', r: 0.42, where: 'wall', per: 1.2, s: [0.6, 1.45], cluster: 3 },
    { name: 'stalagmite', r: 0.42, where: 'tunnel', per: 0.35, s: [0.6, 1.1] },
    { name: 'curtain', where: 'wall', per: 0.8, s: [0.85, 1.2], gap: 0.22, space: 0.9 },
    { name: 'cabinet', r: 0.72, where: 'wall', per: 0.16, s: [1, 1], gap: 0.72, rooms: ['side', 'lair', 'start'] },
    { name: 'chest', r: 0.78, where: 'wall', per: 0.22, s: [1, 1], gap: 0.85, rooms: ['den', 'side', 'gulf', 'lair'] },
    { name: 'frozen_shopper', r: 0.62, where: 'wall', per: 0.3, s: [0.95, 1.1], gap: 1, rooms: ['den', 'lair', 'side', 'gulf', 'boss'] },
    { name: 'frozen_cart', r: 0.7, where: 'wall', per: 0.24, s: [0.9, 1.05], gap: 1, face: false },
    { name: 'shard', r: 0.34, where: 'edge', per: 0.5, s: [0.7, 1.4], cluster: 2 },
    { name: 'shard', r: 0.34, where: 'wall', per: 0.5, s: [0.7, 1.7], cluster: 3 },
    { name: 'drift', where: 'wall', per: 1.7, s: [0.8, 1.6], gap: 0.5 },
    { name: 'boxes', where: 'wall', per: 1.1, s: [0.85, 1.15], gap: 0.95, face: false },
    { name: 'rubble', where: 'wall', per: 2.2, s: [0.6, 1.2], gap: 0.5, face: false },
  ],
};

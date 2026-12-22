// dun_freezer_aisle: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// A glacier has swallowed a supermarket's frozen section. Every kind of room gets one set piece of its own from place(),
// always against a wall that faces the classic camera, so it is seen in every view; the tables below fill in the rest.
import { CELL, rockAt, pitAt, gradient, segDist } from '../cave.js';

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
    const f = facing(floor, p), v = f.see + r() * 0.25; if (!best || v > best.v) best = { ...p, ...f, v };
  }
  return best;
}
function place(floor, r, put) {
  const boss = floor.rooms.at(-1);
  // the boss fights on a frozen lake: black ice from the middle out, snow round the shore
  for (let j = 0; j < floor.h; j++) for (let i = 0; i < floor.w; i++) {
    const k = j * floor.w + i, x = floor.ox + i * CELL - boss.cx, z = floor.oz + j * CELL - boss.cz, d = Math.hypot(x, z); if (d > boss.r) continue;
    const a = Math.atan2(z, x); floor.surf[k] = Math.max(floor.surf[k], Math.min(boss.r * 0.66 + Math.sin(a * 3 + floor.seed) * 0.9 + Math.sin(a * 7 + 2) * 0.35 - d, floor.pit[k] - 0.4));
  }
  const throne = stage(floor, boss, r, 1.9, { keep: 3.4, off: 4.6 }); if (throne) put('throne', throne.x, throne.z, { r: 1.75, rot: throne.rot });
  for (let i = 0; i < 12; i++) {
    const p = toWall(floor, boss.cx, boss.cz, i / 12 * 6.283 + r() * 0.3, 0.95, boss.r + 5); if (!p || pitAt(floor, p.x, p.z) < 1.4 || p.t < boss.r * 0.66) continue;
    if ((throne && Math.hypot(p.x - throne.x, p.z - throne.z) < 4) || floor.links.some(l => l.pts.some((q, k) => k && segDist(p.x, p.z, l.pts[k - 1], q) < 3)) || floor.busy.some(b => Math.hypot(b[0] - p.x, b[1] - p.z) < b[2] + 1.4)) continue;
    put('titan', p.x, p.z, { r: 0.85, rot: r() * 6.283, s: 0.85 + r() * 0.4 });
  }
  for (const n of floor.rooms) {
    if (n.type === 'start') { const p = stage(floor, n, r, 0.25, { keep: 2.2, off: 1.6 }); if (p) put('coldstore', p.x, p.z, { rot: p.rot, space: 1.6 }); }
    if (n.type === 'lair') { const p = stage(floor, n, r, 2.05); if (p) put('monolith', p.x, p.z, { r: 1.6, rot: p.rot }); }
    if (n.type === 'side') { const p = stage(floor, n, r, 1.3, { keep: 2, off: 1.6 }); if (p) put('snowman', p.x, p.z, { r: 0.6, rot: p.rot }); }
    if (n.type === 'den') {                                    // what is left of the aisle: freezer cabinets in a row along the wall
      const p = stage(floor, n, r, 0.72, { keep: 2.2, off: 2 });
      if (p) for (const k of [0, 1, -1, 2]) { const a = Math.atan2(p.z - n.cz, p.x - n.cx) + k * 1.95 / Math.max(4, p.t), q = toWall(floor, n.cx, n.cz, a, 0.72, n.r + 5); if (!q || pitAt(floor, q.x, q.z) < 1.2 || floor.links.some(l => l.pts.some((c, i) => i && segDist(q.x, q.z, l.pts[i - 1], c) < 1.9))) continue; put('cabinet', q.x, q.z, { r: 0.72, rot: facing(floor, q).rot, space: 0.6 }); }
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
  place,
  lights: { name: 'lamp', every: 12.5, y: 2.3, colors: ['#ffb060', '#ffa04c'] },
  props: [
    { name: 'column', r: 0.62, where: 'wall', per: 0.55, s: [0.85, 1.35], gap: 0.75 },
    { name: 'spire', r: 0.6, where: 'floor', per: 0.16, s: [0.75, 1.15], rooms: ['den', 'lair', 'side', 'gulf'] },
    { name: 'stalagmite', r: 0.42, where: 'wall', per: 1.5, s: [0.7, 1.5], cluster: 3 },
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

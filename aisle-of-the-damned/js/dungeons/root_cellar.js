// dun_root_cellar: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// The idea: a tidy brick cellar that comes apart. wildAt() says how far gone a place is (0 candles and coursed brick,
// 1 nothing but root and earth); the layout below and every picture in root_cellar-view.js read the same number.
import { sample, roomAt, rockAt, pitAt, gradient, segDist } from '../cave.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// how far gone each room is, by what it is and which act it stands in
const GONE = { start: [0], den: [0.1, 0.52, 0.84], lair: [0.3, 0.68, 1], side: [0.14, 0.6, 0.88], gulf: [0.45, 0.46, 0.7], boss: [1, 1, 1] };
export const goneOf = n => { const g = GONE[n.type] || GONE.den; return g[Math.min(n.act, g.length - 1)]; };
export function wildAt(floor, x, z) {
  let s = 0, w = 0;
  for (const n of floor.rooms) { const d = Math.max(0.25, Math.hypot(x - n.cx, z - n.cz) / n.r), k = 1 / d ** 4; s += goneOf(n) * k; w += k; }
  return s / w;
}

const CAM = [0.707, 0.707];                       // where the classic camera stands: set pieces turn their face to it
const doors = (floor, x, z) => { let d = 1e3; for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) d = Math.min(d, segDist(x, z, l.pts[i - 1], l.pts[i])); return d; };
// The best spot against a room's wall for something of radius R: seen from the camera, off the ways in, on dry ground.
function wallSpot(floor, r, free, n, R, { back = R * 0.8, like = null, away = R + 1.2 } = {}) {
  let best = null, bs = -1e9; const a0 = r() * 6.283;
  for (let i = 0; i < 48; i++) {
    const a = a0 + i / 48 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = 1; while (d < n.r + 3 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > back) d += 0.25;
    const x = n.cx + ux * d, z = n.cz + uz * d; if (d >= n.r + 3 || d < n.r * 0.45 || pitAt(floor, x, z) < R + 0.4 || !free(x, z, R) || doors(floor, x, z) < away) continue;
    const [gx, gz] = gradient(floor, floor.rock, x, z, 0.8); if (!gx && !gz) continue;
    const s = (gx * CAM[0] + gz * CAM[1]) * 1.6 + (like ? like(x, z) : 0) + r() * 0.5; if (s > bs) { bs = s; best = { x, z, rot: Math.atan2(gx, gz) }; }
  }
  return best;
}
// Out in a room, off the way through it.
function openSpot(floor, r, free, n, R) {
  let best = null, bs = -1e9;
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.283, q = Math.sqrt(r()) * n.r * 0.7, x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q;
    if (rockAt(floor, x, z) < R + 1.5 || pitAt(floor, x, z) < R + 1 || !free(x, z, R + 0.3) || doors(floor, x, z) < R + 1) continue;
    const s = -q / n.r + r() * 0.3; if (s > bs) { bs = s; best = { x, z, rot: Math.PI / 4 + (r() - 0.5) * 0.7 }; }
  }
  return best;
}

export default {
  style: 'mixed',
  shape: { shapes: ['blob', 'hall', 'ngon', 'bean'], boss: 'arena', wobble: 0.72, k: 1.3 },
  radius: { start: [7.6, 8.6], den: [8, 11.2], side: [5.6, 7.6], gulf: [12.5, 14.5], lair: [10.4, 11.8], boss: [17, 18.5] },
  tunnel: [1.75, 2.7],
  pit: { kind: 'brine', bridges: ['solid'], width: [7, 10], pools: 0.5 },
  surface: { kind: 'mud', share: 0.17 },
  lights: { name: 'candles', every: 9.5, y: 2.15, colors: ['#ff9c42', '#ffa64e', '#ff9238'] },
  place(floor, r, free) {
    const out = [], put = (name, p, R, more) => { if (!p) return null; const q = { name, r: R, space: R + 0.5, v: r.int(0, 999), ...p, ...more }; out.push(q); floor.busy.push([q.x, q.z, R + 0.5]); return q; };
    // the ways through stay clear of everything the table deals out: two barrels and a shelf can shut a tunnel
    for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const [a, b] = [l.pts[i - 1], l.pts[i]], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2); for (let k = 0; k <= m; k++) floor.busy.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m, 0.95]); }
    // the deeper you go the more of the light is brine caught in the roots
    for (const l of floor.lights) { const w = wildAt(floor, l.x, l.z); if (w > 0.3 && r() < w * 0.75) { l.name = 'brinelamp'; l.color = r.pick(['#b4d83a', '#a2cf34', '#c4da48']); l.y = 2.0; } }
    const wide = (p, off, R) => { for (const k of [-1, 1]) out.push({ name: 'solid', r: R, x: p.x + Math.cos(p.rot) * off * k, z: p.z - Math.sin(p.rot) * off * k }); };
    for (const n of floor.rooms) {
      const at = (R, o) => wallSpot(floor, r, free, n, R, o);
      if (n.type === 'start') { put('tun', at(1.5), 1.5); put('shelf', at(0.9, { back: 0.45 }), 0.9); }
      if (n.type === 'den') put(['press', 'column', 'mound'][Math.min(n.act, 2)], openSpot(floor, r, free, n, 1.3) || at(1.3), 1.3);
      if (n.type === 'den' && n.act === 0) { put('tun', at(1.5), 1.5); put('tun', at(1.5), 1.5); }
      if (n.type === 'lair' && n.act === 0) for (let i = 0; i < 3; i++) { const p = put('spudfall', at(1.7, { back: 1.15 }), 1.6); if (p) wide(p, 1.5, 0.8); }
      if (n.type === 'lair' && n.act > 0) { const p = put('vat', at(1.9, { back: 1.5 }), 1.7); put('tun', at(1.5), 1.5); }
      if (n.type === 'side') put('shrine', at(1.2, { back: 0.85, away: 2 }), 1.05);
      if (n.type === 'boss') {
        const far = Math.atan2(floor.exit[1] - n.cz, floor.exit[0] - n.cx), t = put('throne', at(2.6, { back: 1.9, away: 5, like: (x, z) => Math.cos(Math.atan2(z - n.cz, x - n.cx) - far) * 0.7 }), 2.1);
        if (t) wide(t, 1.9, 0.9);
        // the ribs of the root ball: great roots all the way round, none in a doorway
        const a0 = r() * 6.283;
        for (let i = 0; i < 15; i++) {
          const a = a0 + (i + (r() - 0.5) * 0.35) / 15 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = n.r * 0.5; while (d < n.r + 4 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > 0.15) d += 0.2;
          const x = n.cx + ux * d, z = n.cz + uz * d; if (doors(floor, x, z) < 3.1 || (t && Math.hypot(t.x - x, t.z - z) < 3.4) || Math.hypot(floor.exit[0] - x, floor.exit[1] - z) < 3.2) continue;
          out.push({ name: 'rib', x, z, r: 0.75, rot: a, space: 1.3, v: r.int(0, 999) });
        }
      }
    }
    return out;
  },
  props: [
    // the cellar that was
    { name: 'shelf', r: 0.9, where: 'wall', gap: 0.45, per: 1.15, s: [0.95, 1.08], acts: [0], space: 1.5 },
    { name: 'shelf', r: 0.9, where: 'wall', gap: 0.45, per: 0.4, s: [0.95, 1.05], acts: [1], space: 1.5 },
    { name: 'tun', r: 1.45, where: 'wall', gap: 1.2, per: 0.22, s: [0.85, 1], acts: [0, 1] },
    { name: 'barrel', r: 0.5, where: 'wall', per: 1.5, s: [0.85, 1.1], cluster: 3, acts: [0, 1] },
    { name: 'spudcrate', r: 0.55, where: 'wall', per: 0.8, s: [0.9, 1.1], cluster: 2, acts: [0, 1] },
    { name: 'sack', r: 0.45, where: 'wall', per: 0.7, s: [0.85, 1.15], cluster: 2 },
    { name: 'hamrack', r: 0, where: 'wall', gap: 0.22, per: 0.5, s: [1, 1], acts: [0], space: 1.4 },
    { name: 'candlefloor', r: 0, where: 'wall', gap: 0.5, per: 0.7, s: [0.9, 1.15] },
    { name: 'bricks', r: 0, where: 'wall', gap: 0.7, per: 1.8, s: [0.7, 1.3], cluster: 2, acts: [0, 1] },
    // what came through the wall
    { name: 'knee', r: 0.95, where: 'wall', gap: 0.75, per: 0.9, s: [0.8, 1.25], acts: [1, 2] },
    { name: 'spudheap', r: 0.8, where: 'wall', per: 0.7, s: [0.8, 1.25], acts: [1, 2] },
    { name: 'spudheap', r: 0.8, where: 'wall', per: 0.25, s: [0.7, 0.9], acts: [0] },
    { name: 'brokenjar', r: 0.6, where: 'wall', per: 0.45, s: [0.8, 1.2], acts: [1, 2] },
    { name: 'sprouts', r: 0, where: 'wall', gap: 0.75, per: 3.4, s: [0.7, 1.35], cluster: 2, acts: [1, 2] },
    { name: 'sprouts', r: 0, where: 'edge', per: 1.4, s: [0.6, 1.1], cluster: 2 },
    { name: 'stray', r: 0, where: 'floor', per: 1.5, s: [0.8, 1.2] },
  ],
};

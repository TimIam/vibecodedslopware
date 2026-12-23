// dun_root_cellar: how its random layouts are shaped and dressed (docs/DUNGEONS-2.md). Pure data: no DOM, no three.
// The idea: a tidy brick cellar that comes apart. wildAt() says how far gone a place is (0 candles and coursed brick,
// 1 nothing but root and earth); the layout below and every picture in root_cellar-view.js read the same number.
import { doorOf, sample, roomAt, rockAt, pitAt, gradient, segDist } from '../cave.js';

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
function wallSpot(floor, r, free, n, R, { back = R * 0.8, like = null, away = R + 1.2, tall = true, cam = 1.6, luck = 0.5 } = {}) {
  let best = null, bs = -1e9; const a0 = r() * 6.283;
  for (let i = 0; i < 48; i++) {
    const a = a0 + i / 48 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = 1; while (d < n.r + 3 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > back) d += 0.25;
    const x = n.cx + ux * d, z = n.cz + uz * d; if (d >= n.r + 3 || d < n.r * 0.45 || pitAt(floor, x, z) < R + 0.4 || !free(x, z, R) || doors(floor, x, z) < away) continue;
    const [gx, gz] = gradient(floor, floor.rock, x, z, 0.8); if (!gx && !gz) continue;
    const see = gx * CAM[0] + gz * CAM[1]; if (tall && see < -0.12) continue;            // (nothing tall with its back to the camera: from above it could only be shown cut off)
    const s = see * cam + (like ? like(x, z) : 0) + r() * luck; if (s > bs) { bs = s; best = { x, z, rot: Math.atan2(gx, gz) }; }
  }
  return best;
}
// Out in a room, off the way through it.
function openSpot(floor, r, free, n, R, slack = 0) {
  let best = null, bs = -1e9;
  for (let i = 0; i < 70; i++) {
    const a = r() * 6.283, q = Math.sqrt(r()) * n.r * 0.7, x = n.cx + Math.cos(a) * q, z = n.cz + Math.sin(a) * q;
    if (rockAt(floor, x, z) < R + 1.5 - slack || pitAt(floor, x, z) < R + 1 - slack || !free(x, z, R + 0.3 - slack * 0.4) || doors(floor, x, z) < R + 1 - slack * 0.6) continue;
    const s = -q / n.r + r() * 0.3; if (s > bs) { bs = s; best = { x, z, rot: Math.PI / 4 + (r() - 0.5) * 0.7 }; }
  }
  return best;
}
// A root as thick as a man that comes through the wall and dives into the floor of the room. Its way over the ground, or null:
// it starts at a wall the camera sees, stays off the ways through, and leaves room to go round its end.
function rootWay(floor, r, free, n, { from = null, len = [3.6, 6.2], by = null, away = 2, end = 1.9, turn = 1.1 } = {}) {
  let best = null, bs = -1e9;
  for (let i = 0; i < (from ? 16 : 90); i++) {
    let x, z, a; if (from) { x = from.x; z = from.z; a = from.a + (r() - 0.5) * 0.4; } else { const q = r() * 6.283, ux = Math.cos(q), uz = Math.sin(q); let d = 1; while (d < n.r + 3 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > 0.05) d += 0.2; if (d >= n.r + 3) continue; x = n.cx + ux * d; z = n.cz + uz * d; const [gx, gz] = gradient(floor, floor.rock, x, z, 0.8); if (gx * CAM[0] + gz * CAM[1] < 0.05) continue; a = Math.atan2(gz, gx) + (r() - 0.5) * 0.9; }
    const L = len[0] + r() * (len[1] - len[0]), w = (r() - 0.5) * turn, pts = [[x, z]]; let ok = true;
    for (let k = 1; k <= 9 && ok; k++) { const h = a + w * k / 9 + Math.sin(k * 1.15 + i) * 0.34; x += Math.cos(h) * L / 9; z += Math.sin(h) * L / 9; pts.push([x, z]); ok = rockAt(floor, x, z) > (k < 3 ? 0.02 : 0.7) && pitAt(floor, x, z) > 1.1 && free(x, z, from && k < 3 ? 0 : 0.7) && doors(floor, x, z) > away; }
    if (!ok || rockAt(floor, x, z) < end) continue; const s = L * 0.5 - (by ? Math.abs(Math.hypot(pts[5][0] - by.x, pts[5][1] - by.z) - 3.6) * 0.35 : 0) + r(); if (s > bs) { bs = s; best = pts; }
  }
  return best;
}

// The stretches of the halls that lie outside every room, as points half a metre apart: [[x, z, the way it runs x, z], ...]
function hallsOf(floor) {
  const out = [], inside = (x, z) => floor.rooms.some(n => Math.hypot(x - n.cx, z - n.cz) < n.r + 0.4);
  for (const l of floor.links) { let run = []; const end = () => { if (run.length > 5) out.push(run); run = []; }; for (let i = 1; i < l.pts.length; i++) { const [a, b] = [l.pts[i - 1], l.pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = Math.max(1, Math.round(L / 0.5)); for (let k = 0; k < m; k++) { const x = a[0] + (b[0] - a[0]) * k / m, z = a[1] + (b[1] - a[1]) * k / m; if (inside(x, z) || pitAt(floor, x, z) < 1) end(); else run.push([x, z, (b[0] - a[0]) / L, (b[1] - a[1]) / L]); } } end(); }
  return out;
}
// The wall beside a point, off to one side: where it is and which way it looks
function wallBy(floor, x, z, ux, uz) { let d = 0; while (d < 6 && rockAt(floor, x + ux * d, z + uz * d) > 0.04) d += 0.12; if (d >= 6) return null; const X = x + ux * d, Z = z + uz * d, [gx, gz] = gradient(floor, floor.rock, X, Z, 0.9); return gx || gz ? { x: X, z: Z, gx, gz, rot: Math.atan2(gx, gz) } : null; }
// No hall without something to see and a light to walk toward: a hollow in the wall for every seven metres or so (its frame leaves the way free), candles where it would still be dark.
function dressHalls(floor, r, out) {
  const gates = floor.links.flatMap(l => [l.a, l.b].map(i => floor.rooms[i] && doorOf(floor, l, floor.rooms[i])).filter(Boolean)), gate = (x, z) => gates.some(d => { const a = x - d.x, b = z - d.z, s = Math.sin(d.rot), c = Math.cos(d.rot); return Math.abs(a * s + b * c) < 1.9 && Math.abs(a * c - b * s) < d.w / 2 + 1.6; });      // (a stone doorway stands there)
  const nooks = [], order = [0, 1, 2, 3].sort(() => r() - 0.5); let turn = 0, deep = 0;
  for (const run of hallsOf(floor)) {
    const L = run.length * 0.5, want = L < 3.5 ? 0 : Math.max(1, Math.round(L / 7.5));
    for (let q = 0; q < want; q++) {
      let best = null, bs = -1e9; const mid = (q + 0.5) / want * run.length;
      for (let i = 2; i < run.length - 2; i++) for (const s of [-1, 1]) {
        const [x, z, dx, dz] = run[i], w = wallBy(floor, x, z, -dz * s, dx * s); if (!w || gate(w.x, w.z) || pitAt(floor, w.x, w.z) < 2 || nooks.some(o => Math.hypot(o.x - w.x, o.z - w.z) < 5)) continue;
        const rough = [-1.2, -0.6, 0.6, 1.2].reduce((a, k) => a + Math.abs(rockAt(floor, w.x + w.gz * k + w.gx * 0.5, w.z - w.gx * k + w.gz * 0.5) - 0.5), 0), behind = rockAt(floor, w.x - w.gx * 1.1, w.z - w.gz * 1.1); if (rough > 1.1 || behind > -0.75) continue;      // (a straight piece of wall, with rock enough behind it)
        const c = (w.gx * CAM[0] + w.gz * CAM[1]) * 2.2 - rough * 1.2 - Math.abs(i - mid) / run.length * want * 1.6 + r() * 0.4; if (c > bs) { bs = c; best = w; }
      }
      if (!best) continue; const wild = wildAt(floor, best.x, best.z), v = wild > 0.42 ? (deep++ % 3 === 2 ? 2 : 4 + deep % 2) : order[turn++ % 4];
      const p = { name: 'nook', x: best.x, z: best.z, rot: best.rot, r: 0, s: 1, v, space: 1.5 }; nooks.push(p); out.push(p); floor.busy.push([p.x + best.gx * 0.4, p.z + best.gz * 0.4, 1.5]);
      for (let i = floor.lights.length - 1; i >= 0; i--) if (Math.hypot(floor.lights[i].x - p.x, floor.lights[i].z - p.z) < 2.1) floor.lights.splice(i, 1);
    }
    for (let i = 1; i < run.length; i += 2) {
      const [x, z, dx, dz] = run[i]; if (nooks.some(l => Math.hypot(l.x - x, l.z - z) < 4.6) || floor.lights.some(l => Math.hypot(l.x - x, l.z - z) < 4.4)) continue;
      const w = [-1, 1].map(s => wallBy(floor, x, z, -dz * s, dx * s)).filter(Boolean).sort((a, b) => b.gx + b.gz - a.gx - a.gz)[0]; if (w) floor.lights.push({ x: w.x + w.gx * 0.3, z: w.z + w.gz * 0.3, y: 2.15, nx: w.gx, nz: w.gz, rot: w.rot, color: '#ffa64e', name: 'candles', seed: r.int(0, 999) });
    }
  }
}

export default {
  style: 'mixed',
  shape: { shapes: ['blob', 'hall', 'ngon', 'bean'], boss: 'arena', wobble: 0.72, k: 1.3 },
  radius: { start: [7.6, 8.6], den: [8, 11.2], side: [5.6, 7.6], gulf: [12.5, 14.5], lair: [10.4, 11.8], boss: [17, 18.5] },
  tunnel: [1.75, 2.7],
  pit: { kind: 'brine', bridges: ['solid'], width: [7, 10], pools: 0.5 },
  surface: { kind: 'mud', share: 0.17 },
  lights: { name: 'candles', every: 9.5, y: 2.15, colors: ['#ffa550', '#ffac5a', '#ff9e48'] },
  place(floor, r, free) {
    // (key: the layout may take a barrel away where it shuts off a corner, never a set piece)
    const out = [], put = (name, p, R, more) => { if (!p) return null; const q = { name, r: R, space: R + 0.5, v: r.int(0, 999), key: R >= 1.05, ...p, ...more }; out.push(q); floor.busy.push([q.x, q.z, R + 0.5]); return q; };
    // the ways through stay clear of everything the table deals out: two barrels and a shelf can shut a tunnel
    for (const l of floor.links) for (let i = 1; i < l.pts.length; i++) { const [a, b] = [l.pts[i - 1], l.pts[i]], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2); for (let k = 0; k <= m; k++) floor.busy.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m, 0.95]); }
    dressHalls(floor, r, out);
    // the deeper you go the more of the light is brine caught in the roots
    // and in a room that has a set piece the lamps stand back: they are of the other colour and dim, so one light leads
    const LEAD = { den: [null, 'candles', 'brinelamp'], lair: [null, 'candles', 'candles'], side: [null, 'candles', 'brinelamp'], boss: [null, null, 'brinelamp'] };
    for (const l of floor.lights) {
      const w = wildAt(floor, l.x, l.z), n = roomAt(floor, l.x, l.z), lead = n && Math.hypot(l.x - n.cx, l.z - n.cz) < n.r + 0.5 ? LEAD[n.type]?.[Math.min(n.act, 2)] : null, brine = lead ? lead === 'brinelamp' : w > 0.3 && r() < w * 0.75;
      if (brine) { l.name = 'brinelamp'; l.color = r.pick(['#8fdc44', '#86d23c', '#a4dc48']); l.y = 2.0; } if (lead) l.power = brine ? 0.55 : 0.9;
    }
    const wide = (p, off, R) => { for (const k of [-1, 1]) out.push({ name: 'solid', key: true, r: R, x: p.x + Math.cos(p.rot) * off * k, z: p.z - Math.sin(p.rot) * off * k }); };
    for (const n of floor.rooms) {
      const at = (R, o) => wallSpot(floor, r, free, n, R, o);
      const shelves = k => { for (let i = 0; i < k; i++) put(goneOf(n) > 0.5 ? 'shelfruin' : 'shelf', at(0.9, { back: 0.45, cam: 0.6, luck: 2, away: 1.9 }), 0.95); }, racks = k => { for (let i = 0; i < k; i++) put('hamrack', at(0.7, { back: 0.22, cam: 0.6, luck: 2, away: 1.4 }), 0.8, { r: 0 }); };
      if (n.type === 'start') { put('tun', at(1.5), 1.5); shelves(3); racks(1); }
      // the great root of a deep room: a chain of round feet under it, so what is seen is what is bumped into
      const greatRoot = (o, R0, R1, y0) => { const pts = rootWay(floor, r, free, n, o); if (!pts) return false; pts.forEach(([x, z], i) => { if (i % 2 && i < 9 && i > 1) return; const R = R0 + (R1 - R0) * i / 9, q = { name: 'solid', key: true, x, z, r: R * 0.92, space: R + 0.45 }; if (i === 4) Object.assign(q, { name: 'greatroot', pts, R0, R1, y0, v: r.int(0, 999) }); out.push(q); floor.busy.push([x, z, R + 0.45]); }); return true; };
      // or, where there is no way for it over the floor: one that arches along the wall, on the side where there is rock to hold its far end
      const wallRoot = p => { if (!p) return null; const c = Math.cos(p.rot), q = Math.sin(p.rot), in0 = (s, X, Z) => rockAt(floor, p.x - s * X * c + Z * q, p.z + s * X * q + Z * c) < -0.35, v = [1, -1].findIndex(s => in0(s, 2.4, -1.3) && in0(s, 3.1, -2.6)); return put('wallroot', p, 0.75, { v: v < 0 ? 2 : v }); };
      let lead = null;
      // the second room of the cellar: the biggest jar there was, held against the far wall, and across from it an arch that a root has pulled down, in cold light. Three colours, and both to be seen from anywhere
      if (n.type === 'den' && n.act === 1) {
        lead = put('column', at(1.5, { back: 1.65, cam: 2.6, away: 2.4, luck: 0.2 }) || at(1.35, { back: 1.5, cam: 2.6, away: 1.6 }) || at(1.15, { back: 1.4, cam: 2.6, away: 1.3 }), 1.3); if (lead) lead.rot = Math.PI / 4 + (r() - 0.5) * 0.4;
        const far = lead ? (x, z) => Math.min(1.5, Math.hypot(x - lead.x, z - lead.z) / 6) * 1.6 : null, p = at(1.75, { back: 0.95, away: 2.3, cam: 1.4, luck: 0.2, like: far }) || at(1.6, { back: 0.9, away: 1.7, like: far }) || at(1.45, { back: 0.85, away: 1.4, tall: false, like: far }) || at(1.2, { back: 0.8, away: 1.2, tall: false }); if (put('archfall', p, 0.8, { space: 1.9 })) { floor.busy.at(-1)[2] = 2.1; wide(p, 1.42, 0.5); }
      }
      if (n.type === 'den' && n.act < 2 && !lead) lead = put(['press', 'column'][n.act], openSpot(floor, r, free, n, 1.3) || openSpot(floor, r, free, n, 1.3, 0.8) || at(1.3), 1.3) || put(['press', 'column'][n.act], openSpot(floor, r, free, n, 0.95, 0.7) || at(0.95, { away: 0.5, tall: false }), 0.95, { s: 0.72 });
      // (the great potato is as big as a cart: where there is no room for it out in the open it has come up by the wall, or it is a smaller one)
      if (n.type === 'den' && n.act > 1) { const big = openSpot(floor, r, free, n, 1.75) || openSpot(floor, r, free, n, 1.75, 0.7) || at(1.75, { back: 1.9 }); lead = put('mound', big || openSpot(floor, r, free, n, 1.3, 0.8) || at(1.3), big ? 1.75 : 1.3, big ? null : { s: 0.75 }); if (lead) lead.rot = Math.PI / 4 + (r() - 0.5) * 0.5; }
      if (n.type === 'den' && n.act === 0) { put('tun', at(1.5), 1.5); put('tun', at(1.5), 1.5); shelves(3); racks(2); }
      if (n.type === 'lair' && n.act === 0) for (let i = 0; i < 3; i++) { const v = [1, 0, 2][i], p = put('spudfall', at(1.7, { back: 1.15 }), 1.6, { v, s: 0.92 + r() * 0.16 }); if (p) wide(p, v === 1 ? 1.75 : 1.5, 0.8); }
      if (n.type === 'lair' && n.act > 0) { lead = put('vat', at(1.9, { back: 1.5 }), 1.7); }
      if (n.type === 'side') { const name = ['shrine', 'crushed', 'nest'][Math.min(n.act, 2)], R = n.act ? 1.3 : 1.05; lead = put(name, at(1.2, { back: 0.85, away: 2 }) || at(1.2, { back: 0.85, away: 1.6, tall: false }) || at(1.1, { back: 0.85, away: 1.25, tall: false }) || openSpot(floor, r, free, n, 1.1, 0.8) || at(1, { back: 0.8, away: 0.95, tall: false }) || openSpot(floor, r, free, n, 1.05, 1.5) || at(0.9, { back: 0.7, away: 0.6, tall: false }), R); if (!lead) lead = put(name, at(0.75, { back: 0.6, away: 0.35, tall: false }) || openSpot(floor, r, free, n, 0.75, 1.9) || at(0.6, { back: 0.45, away: 0.1, tall: false }), 0.8, { s: 0.66 }); }
      if (n.act > 0 && /den|lair|side/.test(n.type)) greatRoot({ by: lead, len: n.type === 'side' ? [3.2, 5] : [4.6, 7.4] }, 0.56, 0.16, 2.7) || greatRoot({ by: lead, len: [2, 3.4], away: 1.6, end: 1.5 }, 0.5, 0.18, 2.5) || wallRoot(at(1, { back: 0.95, away: 1.5 }) || at(0.85, { back: 0.85, away: 1.1, tall: false }) || at(0.7, { back: 0.75, away: 0.8, tall: false }) || at(0.7, { back: 0.7, away: 0.45, tall: false }) || at(0.6, { back: 0.5, away: 0.1, tall: false }));
      if (n.type === 'lair' && n.act > 0) put(goneOf(n) > 0.5 ? 'tunruin' : 'tun', at(1.5), 1.5);
      if (n.type === 'lair' && n.act < 2) { shelves(2); racks(1); }
      if (n.type === 'side' && n.act < 2) shelves(n.act ? 1 : 2);
      if (n.act > 0 && n.type !== 'gulf' && n.type !== 'boss') for (let i = 0; i < 1; i++) put('knee', at(1.1, { back: 0.75, cam: 0.6, luck: 2 }), 0.95, { s: 0.85 + r() * 0.35 });
      if (n.type === 'boss') {
        // the throne faces the way in, straight across the hall; the way out moves to one side of it
        const far = Math.atan2(floor.exit[1] - n.cz, floor.exit[0] - n.cx), turn = (x, z, a) => { const d = Math.atan2(z - n.cz, x - n.cx) - a; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }, was = floor.exit, k = floor.busy.findIndex(b => b[0] === was[0] && b[1] === was[1]); if (k >= 0) floor.busy.splice(k, 1);
        let t = null, out2 = null; const like = (x, z) => -turn(x, z, far) * 1.7 - Math.max(0, -((x - n.cx) * CAM[0] + (z - n.cz) * CAM[1]) / Math.hypot(x - n.cx, z - n.cz) - 0.8) * 3;      // (not quite at the top of the picture: up in a corner of it there is room for all of it)
        for (const o of [{ back: 7.2, away: 6 }, { back: 6.9, away: 5 }, { back: 6.4, away: 5 }, { back: 5.1, away: 5 }, { back: 4.4, away: 3.9 }, { back: 4.6, away: 4.4, tall: false }, { back: 4.4, away: 3.9, tall: false }]) if ((t = put('throne', at(3, { cam: 1.5, luck: 0.1, like, ...o }), 3.1))) break;      // (never a throne hall without a throne)
        if (t) {
          { const l = Math.hypot(n.cx - t.x, n.cz - t.z), cx = (n.cx - t.x) / l, cz = (n.cz - t.z) / l, gx = Math.sin(t.rot), gz = Math.cos(t.rot); for (let q = 0; q <= 1; q += 0.1) { const x = cx + (gx - cx) * q, z = cz + (gz - cz) * q; t.rot = Math.atan2(x, z); if ((x * CAM[0] + z * CAM[1]) / Math.hypot(x, z) > 0.12) break; } }      // it looks into the hall, but never away from the camera: then only its steps could be shown
          wide(t, 3, 1.5); for (const q of [2.6, 4.4, 6, 7.5]) for (const s of [-1.6, 1.6]) if (q < 5 || rockAt(floor, t.x - Math.sin(t.rot) * q, t.z - Math.cos(t.rot) * q) > 0.3) out.push({ name: 'solid', key: true, r: 1.5, x: t.x - Math.sin(t.rot) * q + Math.cos(t.rot) * s, z: t.z - Math.cos(t.rot) * q - Math.sin(t.rot) * s });
          const at2 = Math.atan2(t.z - n.cz, t.x - n.cx); let bs = -9; for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = n.r * 0.4; while (d < n.r + 3 && Math.min(rockAt(floor, n.cx + ux * (d + 0.5), n.cz + uz * (d + 0.5)), pitAt(floor, n.cx + ux * d, n.cz + uz * d)) > 2) d += 0.25; const x = n.cx + ux * d, z = n.cz + uz * d; if (d < n.r * 0.55 || Math.hypot(x - t.x, z - t.z) < 7.5 || doors(floor, x, z) < 4 || pitAt(floor, x, z) < 1.8 || rockAt(floor, x, z) < 1.7 || rockAt(floor, x + ux * 2, z + uz * 2) > 0.4) continue; const s = -(ux * CAM[0] + uz * CAM[1]) * 0.8 - Math.abs(turn(x, z, at2) - 1.1); if (s > bs) { bs = s; out2 = [x, z]; } }
        }
        if (out2) floor.exit = floor.stairs = out2; else if (t && Math.hypot(was[0] - t.x, was[1] - t.z) < 6) { out.splice(out.indexOf(t)); floor.busy.pop(); }
        floor.busy.push([...floor.exit, 2.6]);
        // four roots as thick as trees come off the far walls and stand in the hall like the buttresses of a church: what one sees of the ball from above
        { const at0 = t ? Math.atan2(t.z - n.cz, t.x - n.cx) : 0, had = []; for (let i = 0; i < 90 && had.length < 5; i++) { const a = Math.PI * 1.25 + (i % 2 ? 1 : -1) * (0.25 + i / 90 * 1.75) + (r() - 0.5) * 0.12, ux = Math.cos(a), uz = Math.sin(a), d0 = n.r * (0.60 + r() * 0.05), x = n.cx + ux * d0, z = n.cz + uz * d0; let D = d0; while (D < n.r + 5 && rockAt(floor, n.cx + ux * D, n.cz + uz * D) > 0) D += 0.3; if (D - d0 < 3.4 || D > n.r + 4.5 || pitAt(floor, x, z) < 1.8 || rockAt(floor, x, z) < 2.4 || doors(floor, x, z) < 3 || !free(x, z, 1.1) || (t && (Math.abs(turn(x, z, at0)) < 0.62 || Math.hypot(x - t.x, z - t.z) < 5.6)) || Math.hypot(x - floor.exit[0], z - floor.exit[1]) < 4.4 || had.some(o => Math.abs(Math.atan2(Math.sin(o - a), Math.cos(o - a))) < 0.42)) continue; had.push(a); out.push({ name: 'buttress', key: true, x, z, rot: a, r: 0.85, d0, D, space: 1.5, v: r.int(0, 999) }); floor.busy.push([x, z, 1.5]); } }
        // the ribs of the root ball: great roots all the way round, none in a doorway
        // (the wall the camera looks at has the thick ones: from above they are the columns of the hall)
        const a0 = r() * 6.283, ribs = [];
        for (let i = 0; i < 15; i++) {
          const a = a0 + (i + (r() - 0.5) * 0.35) / 15 * 6.283, ux = Math.cos(a), uz = Math.sin(a); let d = n.r * 0.5; while (d < n.r + 4 && rockAt(floor, n.cx + ux * d, n.cz + uz * d) > 0.15) d += 0.2;
          const x = n.cx + ux * d, z = n.cz + uz * d; if (doors(floor, x, z) < 3.1 || (t && Math.hypot(t.x - x, t.z - z) < 4.6) || Math.hypot(floor.exit[0] - x, floor.exit[1] - z) < 3.6) continue;
          const big = Math.max(0, -(ux * CAM[0] + uz * CAM[1]) + 0.15) > 0.3 ? 1.6 : 1; ribs.push({ name: 'rib', x, z, r: 0.75 * (big > 1 ? 1.35 : 1), big, rot: a, space: 1.3 * big, v: r.int(0, 999) }); out.push(ribs.at(-1));
        }
        // from their feet great roots run in over the floor as far as the first terrace; the middle is for the fight
        let had = 0; for (const q of ribs.sort((a, b) => b.big - a.big || a.v - b.v)) { if (had >= 8) break; if (greatRoot({ from: { x: q.x, z: q.z, a: q.rot + Math.PI }, len: [n.r * 0.27, n.r * 0.36], away: 3, end: 3, turn: 1.3 }, 0.6 * Math.sqrt(q.big), 0.12, q.big > 1 ? 1.5 : 0.7)) had++; }
        // a runner from the door to the middle and on to the throne, with lights beside it in pairs
        if (t) {
          const l = floor.links.find(l => l.a === n.i || l.b === n.i); let door = null; if (l) { let bd = 1e3; for (const p of l.pts) { const d = Math.abs(Math.hypot(p[0] - n.cx, p[1] - n.cz) - n.r); if (d < bd) { bd = d; door = p; } } }
          floor.runner = { king: [t.x + Math.sin(t.rot) * 4, t.z + Math.cos(t.rot) * 4], door };
          const pair = (x, z, ux, uz, kinds) => { for (const s of [-1, 1]) { const X = x - uz * 1.75 * s, Z = z + ux * 1.75 * s; if (rockAt(floor, X, Z) < 0.7 || pitAt(floor, X, Z) < 0.8 || !free(X, Z, 0.3)) continue; const v = r.int(0, 1); out.push({ name: kinds, x: X, z: Z, rot: Math.atan2(ux, uz) + (r() - 0.5) * 0.5, r: v ? 0 : 0.35, s: 0.95 + r() * 0.2, space: 0.7, v }); floor.busy.push([X, Z, 0.7]); } };
          const go = (from, steps) => { const dx = n.cx - from[0], dz = n.cz - from[1], L = Math.hypot(dx, dz) || 1; for (const d of steps) if (L - d > n.r * 0.27) pair(from[0] + dx / L * d, from[1] + dz / L * d, dx / L, dz / L, 'avenue'); };
          // on the steps all round it lies what has been brought, off the runner and the ways in
          { const way = [floor.runner.king, door].filter(Boolean), off = (x, z) => Math.min(...way.map(p => segDist(x, z, p, [n.cx, n.cz]))); let had = 0; const a1 = r() * 6.283; for (let i = 0; i < 40 && had < 13; i++) { const a = a1 + i * 2.39996, d = n.r * (i % 3 ? 0.55 + r() * 0.1 : 0.76 + r() * 0.06), x = n.cx + Math.cos(a) * d, z = n.cz + Math.sin(a) * d; if (rockAt(floor, x, z) < 1.5 || pitAt(floor, x, z) < 1.4 || doors(floor, x, z) < 2.4 || off(x, z) < 2.7 || Math.hypot(x - t.x, z - t.z) < 6.5 || Math.hypot(x - floor.exit[0], z - floor.exit[1]) < 4 || !free(x, z, 0.8)) continue; out.push({ name: 'offering', x, z, rot: Math.PI / 4 + (r() - 0.5) * 1.6, r: had % 4 === 2 ? 0 : 0.36, s: 0.95 + r() * 0.25, space: 1.4, v: had++ /* (the potatoes, variant 2, are ankle high) */ }); floor.busy.push([x, z, 1.4]); } }
          go(floor.runner.king, [0.9, 2.7, 4.5]); if (door) go(door, [1.6, 3.6, 5.6]);
        }
      }
    }
    return out;
  },
  props: [
    // the cellar that was
    // (what stands taller than a man is put out by place(), above: only where the camera sees its face)
    { name: 'barrel', r: 0.5, where: 'wall', per: 1.5, s: [0.85, 1.1], cluster: 3, acts: [0, 1] },
    { name: 'spudcrate', r: 0.55, where: 'wall', per: 0.8, s: [0.9, 1.1], cluster: 2, acts: [0, 1] },
    { name: 'sack', r: 0.45, where: 'wall', per: 0.7, s: [0.85, 1.15], cluster: 2 },
    { name: 'candlefloor', r: 0, where: 'wall', gap: 0.5, per: 0.7, s: [0.9, 1.15] },
    { name: 'bricks', r: 0, where: 'wall', gap: 0.7, per: 1.8, s: [0.7, 1.3], cluster: 2, acts: [0, 1] },
    // what came through the wall
    { name: 'spudheap', r: 0.8, where: 'wall', per: 0.7, s: [0.8, 1.25], acts: [1, 2] },
    { name: 'spudheap', r: 0.8, where: 'wall', per: 0.25, s: [0.7, 0.9], acts: [0] },
    { name: 'brokenjar', r: 0.6, where: 'wall', per: 0.45, s: [0.8, 1.2], acts: [1, 2] },
    { name: 'sprouts', r: 0, where: 'wall', gap: 0.75, per: 3.4, s: [0.7, 1.35], cluster: 2, acts: [1, 2] },
    { name: 'sprouts', r: 0, where: 'edge', per: 1.4, s: [0.6, 1.1], cluster: 2 },
    { name: 'rubble', r: 0, where: 'wall', gap: 0.3, per: 7, s: [0.7, 1.4] },
    { name: 'straw', r: 0, where: 'floor', per: 1.6, s: [0.8, 1.5], cluster: 2, acts: [0, 1] },
    { name: 'stray', r: 0, where: 'floor', per: 1.5, s: [0.8, 1.2] },
  ],
};

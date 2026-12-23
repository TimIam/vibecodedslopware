// Walks the seven dungeons without a browser: 40 seeds of each (node tools/cave.test.mjs [--seeds 40] [--d freezer_aisle] [--v]).
// Everything can be reached, the boss has the biggest room, rooms differ, nothing solid stands in a hall, a bridge can be walked
// from both sides, the map uncovers what one walks past, and a dungeon is laid out quickly.
import assert from 'node:assert/strict';
import * as Cave from '../js/cave.js'; import { buildDungeon } from '../js/zone.js'; import * as W from '../js/world.js'; import { caveFog } from '../js/ui-cave-map.js'; import { LEADS } from '../js/dungeons/ember_warehouse.js';
const a = process.argv, opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, only = opt('d', ''), N = +opt('seeds', 40), v = a.includes('--v'); let failed = 0;
for (const D of W.DUNGEONS) {
  if (only && !D.id.endsWith(only)) continue; const bad = {}, seen = { ratio: 9, spread: 9, slow: 0, ms: 0, doors: 0, want: 0, bridges: 0 }, fail = (seed, what) => (bad[what] ||= []).push(seed);
  for (let q = 1; q <= N; q++) {
    const seed = q * 7919 % 100003, t0 = performance.now(); let inst; try { inst = buildDungeon(D.id, seed); } catch (e) { fail(seed, 'does not build: ' + e.message); continue; } const ms = performance.now() - t0, f = inst.floor; seen.ms += ms / N; seen.slow = Math.max(seen.slow, ms);
    // every room, chest, monster, quest thing and both doors on one piece of ground
    const s = Cave.reach(f), far = (x, z) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Cave.reached(f, s, x + i * 0.5, z + j * 0.5)) return false; return true; };
    // every prop is a thing with a name, a place and a size, and no straight line of them runs across the map (a set piece laid out twice)
    { const line = new Map(); for (const p of f.props) { if (typeof p.name !== 'string' || !/^[a-z]/i.test(p.name) || ![p.x, p.z, p.rot, p.s, p.r].every(Number.isFinite)) { fail(seed, 'a prop without a proper name or place: ' + JSON.stringify(p.name)); break; } const k = p.z.toFixed(3); line.set(k, (line.get(k) || 0) + 1); } if (Math.max(0, ...line.values()) > 30) fail(seed, 'a row of props across the map'); if (f.props.length > 1500) fail(seed, 'far too many props'); }
    // the burning warehouse: every den, side room and lair has the fire that leads it, and two dens in a row never the same one
    if (D.id.endsWith('ember_warehouse')) { let last = ''; for (const n of f.rooms) if (['den', 'side', 'lair'].includes(n.type)) { const p = f.props.find(p => LEADS[p.name] && Math.hypot(p.x - n.cx, p.z - n.cz) < n.r + 2); if (!p) fail(seed, 'no fire leads a ' + n.type); if (n.type === 'den') { if (p && p.name === last) fail(seed, 'the same fire in two dens in a row'); last = p?.name; } } }
    if (!Cave.connected(f)) fail(seed, 'connected() says no'); for (const m of inst.spawns) if (far(m.x, m.z)) fail(seed, 'a monster out of reach: ' + m.def); for (const c of f.chests) if (far(c.x, c.z)) fail(seed, 'a chest out of reach');
    for (const p of [f.start, f.portal, f.exit]) if (far(...p)) fail(seed, 'the way in or out is out of reach'); for (const o of inst.quests || []) if (o.x != null && far(o.x, o.z)) fail(seed, 'a quest spot out of reach');
    const c0 = process.cpuUsage(), path = Cave.findPath(f, ...f.start, ...f.exit), c1 = process.cpuUsage(c0); if (!path) fail(seed, 'no path to the exit'); if (c1.user + c1.system > 4e5) fail(seed, 'the way to the exit takes too long to find');      // it once never ended
    // sizes
    const area = f.rooms.map(n => n.r), boss = f.rooms.find(n => n.type === 'boss'), rest = f.rooms.filter(n => n !== boss).map(n => n.r), ratio = boss.r / Math.max(...rest), sd = Math.max(...rest) / Math.min(...rest); seen.ratio = Math.min(seen.ratio, ratio); seen.spread = Math.min(seen.spread, sd);
    if (ratio < 1.2) fail(seed, 'the boss room is not the biggest by 1.2'); if (sd < 1.35) fail(seed, 'the rooms are all of a size');
    // the middle of every hall is open: one gets along it without a detour
    for (const l of f.links) { const A = l.pts[0], B = l.pts.at(-1); let len = 0; for (let i = 1; i < l.pts.length; i++) len += Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]); const u = Cave.nearest(f, ...A, 0.45, 6), w = Cave.nearest(f, ...B, 0.45, 6), p = u && w && Cave.findPath(f, ...u, ...w); if (!p) { fail(seed, 'a hall is blocked'); continue; } let go = 0, at = u; for (const n of p) { go += Math.hypot(n[0] - at[0], n[1] - at[1]); at = n; } if (go > len * 1.6 + 14) fail(seed, 'a hall is blocked and one walks round'); }
    // bridges: both ends and the middle, by walking and not only by looking
    for (const b of f.bridges) { seen.bridges++; const ends = Cave.landings(f, b), [A, B] = ends || []; if (!ends) { fail(seed, 'a bridge ends nowhere'); continue; }
      for (const [p, sx] of [[A, 1], [B, -1]]) { let [x, z] = p; const goal = sx > 0 ? B : A; for (let i = 0; i < 900 && Math.hypot(goal[0] - x, goal[1] - z) > 0.7; i++) { const g = Math.hypot(goal[0] - x, goal[1] - z), m = Cave.slide(f, x, z, (goal[0] - x) / g * 0.1, (goal[1] - z) / g * 0.1); if (Array.isArray(m)) [x, z] = m; } if (Math.hypot(goal[0] - x, goal[1] - z) > 0.7) fail(seed, 'a bridge cannot be crossed from side ' + (sx > 0 ? 'a' : 'b')); } }
    // doors where the view puts them: open wide enough to walk through
    for (const l of f.links) { const n = f.rooms[l.b]; if (l.loop || !n || (n.type !== 'boss' && n.type !== 'lair')) continue; seen.want++; const d = Cave.doorOf(f, l, n); if (!d) continue; seen.doors++; const near = Cave.nearest(f, d.x, d.z, 0.45, 1.5); if (!near) fail(seed, 'a door is blocked'); }
    // the map: nothing known at first but the start, all of the main way known once it is walked
    if (path && q <= 6) { const fog = caveFog(f); fog.step(...f.start); if (fog.part > 0.4) fail(seed, 'the map shows too much at the start'); for (const p of path) fog.step(...p); for (const p of path) if (!fog.at(...p)) { fail(seed, 'the map misses ground one walked'); break; } if (fog.part > 0.995) fail(seed, 'the map shows rooms nobody entered'); }
  }
  const list = Object.entries(bad); failed += list.length; console.log(`${list.length ? 'BAD' : 'ok '} ${D.id}: boss x${seen.ratio.toFixed(2)} at least, rooms x${seen.spread.toFixed(2)}, ${seen.bridges} bridges, doors ${seen.doors}/${seen.want}, ${seen.ms.toFixed(0)} ms (worst ${seen.slow.toFixed(0)})`);
  for (const [k, s] of list) console.log(`    ${k}: ${s.length} (seeds ${s.slice(0, 6).join(' ')})`);
}
assert.equal(failed, 0, failed + ' kinds of trouble');

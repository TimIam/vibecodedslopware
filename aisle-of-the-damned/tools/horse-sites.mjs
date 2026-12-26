// Where the stables stand: one in Brindlemarket and one in each zone's town, on free ground near its middle, clear of
// roads, water, doors, people, merchants, guards, dungeon mouths, gathering nodes and everything solid.
//   node aisle-of-the-damned/tools/horse-sites.mjs            check js/horse-sites.js and the migration (exit 1 on a problem)
//   node aisle-of-the-damned/tools/horse-sites.mjs --write    look again and write both (after a town or its people changed)
// The spots are a table, not worked out in play, so the game and the server (20261225190000_aotd_horses.sql) always agree.
// tools/horses.test.mjs runs problems() below, so a new quest giver standing in a stable fails the tests.
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ZONES } from '../js/world.js';
import { buildZone } from '../js/zone.js';
import { outdoorSurface } from '../js/nav.js';
import { waterField } from '../js/water.js';
import { CITY, TOWN, standingIn } from '../js/game.js';
import { FLATS_DOOR } from '../js/home.js';
import { FOOT, HAND, toWorld } from '../js/horse-paths.js';

export const SITES_FILE = fileURLToPath(new URL('../js/horse-sites.js', import.meta.url));
export const MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261225190000_aotd_horses.sql', import.meta.url));
export const PLACES = ['town', ...ZONES.map(z => z.id)];
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// everything a stable has to keep off, once a place
const cache = new Map();
export function surroundings(id) {
  if (cache.has(id)) return cache.get(id);
  const zone = id === 'town' ? null : buildZone(id), city = zone ? zone.cityLayout : CITY;
  const canStand = zone ? outdoorSurface(zone.blockers, zone.half, zone.half, { radius: 0.4, boxes: zone.boxes }) : outdoorSurface(CITY.blockers, ...CITY.half, 0, { boxes: CITY.boxes });
  const people = standingIn(zone).filter(p => !p.stable && p.x != null);
  const roads = [...(zone?.roads || []).map(r => ({ w: r.w || 4.2, pts: r.pts })), ...(city?.streets || []).map(s => ({ w: s.w, pts: s.pts }))];
  const doors = [];
  for (const p of city?.plots || []) doors.push([p.door, 4], [p.exit, 3]);
  for (const c of city?.civic || []) if (c.door) doors.push([c.door, 4.5]);
  if (!zone) for (const s of TOWN.spots) doors.push([s.door, 4.5]);
  if (zone?.city) doors.push([FLATS_DOOR, 6]);
  for (const g of city?.gates || []) if (g.door) doors.push([g.door, 9]);
  for (const e of zone?.exits || []) doors.push([[e.x, e.z], 9]);
  for (const d of zone?.dungeons || []) doors.push([[d.x, d.z], 9]);
  for (const n of zone?.nodes || []) doors.push([[n.x, n.z], 2.5]);
  for (const c of zone?.camps || []) doors.push([[c.x, c.z], 30]);
  const mid = zone ? (zone.city ? [0, 4] : [0, 0]) : CITY.spawn;
  const o = { zone, city, canStand, people, roads, doors, mid, water: zone?.water ? waterField(zone.water) : null };
  cache.set(id, o); return o;
}
// what is wrong with a stable at [x, z, rot] (empty: nothing)
export function problems(id, [x, z, rot], first = false) {
  const S = surroundings(id), bad = [];
  const say = s => { bad.push(`${id}: ${s}`); };
  const pts = [];
  for (let u = -FOOT.w; u <= FOOT.w + 0.01; u += 0.6) for (let v = -FOOT.back; v <= FOOT.front + 0.01; v += 0.6) pts.push(toWorld([x, z, rot], u, v));
  for (const [px, pz] of pts) if (!S.canStand(px, pz)) { say(`something solid at ${px.toFixed(1)}, ${pz.toFixed(1)}`); break; }
  if (first && bad.length) return bad;
  const far = (px, pz) => { const s = Math.sin(rot), c = Math.cos(rot), dx = px - x, dz = pz - z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.hypot(Math.max(0, Math.abs(u) - FOOT.w), Math.max(0, -FOOT.back - v, v - FOOT.front)); };
  for (const p of S.people) if (far(p.x, p.z) < 1.8) { say(`${p.name || p.id || 'somebody'} stands ${far(p.x, p.z).toFixed(1)} m off`); break; }
  // nobody's stall where riders come and go
  for (const p of S.people) { const s = Math.sin(rot), c = Math.cos(rot), dx = p.x - x, dz = p.z - z, u = dx * c - dz * s, v = dx * s + dz * c; if (Math.abs(u) < 3.8 && v > 0 && v < 8.4) { say(`${p.name || p.trade || p.id || 'somebody'} stands in the way out`); break; } }
  for (const [d, r] of S.doors) if (far(d[0], d[1]) < r) { say(`a door, gate, node or camp at ${d.map(n => n.toFixed(1))}`); break; }
  if (first && bad.length) return bad;
  road: for (const r of S.roads) for (let i = 1; i < r.pts.length; i++) {
    const [a, b] = [r.pts[i - 1], r.pts[i]];
    if (segDist(x, z, a, b) > 14 + r.w / 2) continue;
    for (const p of pts) if (segDist(p[0], p[1], a, b) < r.w / 2 + 0.6) { say(`stands in a road (${r.w} m wide)`); break road; }
  }
  // the way out: the stablehand can be walked up to, and the horse can leave
  const [hx, hz] = toWorld([x, z, rot], HAND[0], HAND[1] + 1.6); if (!S.canStand(hx, hz)) say('no room before the stablehand');
  for (let v = FOOT.front; v < FOOT.front + 4; v += 0.8) if (!S.canStand(...toWorld([x, z, rot], 0, v))) { say('no way out in front'); break; }
  return bad;
}
export function findSite(id) {
  const { mid } = surroundings(id);
  let best = null;
  for (let r = id === 'town' ? 26 : 18; r <= 75 && !best; r += 1.5) for (let k = 0; k < 48; k++) {
    const a = k / 48 * Math.PI * 2, x = +(mid[0] + Math.cos(a) * r).toFixed(1), z = +(mid[1] + Math.sin(a) * r).toFixed(1);
    // the open front faces the middle of the place, in quarter turns of eighths; among equals the one the camera looks into (+x +z) wins
    const to = Math.atan2(mid[0] - x, mid[1] - z), rot = +(Math.round(to / (Math.PI / 8)) * Math.PI / 8).toFixed(4);
    if (problems(id, [x, z, rot], true).length) continue;
    const seen = Math.cos(rot - Math.PI / 4);
    if (!best || seen > best.seen) best = { at: [x, z, rot], seen, r };
  }
  return best;
}
const sql = SITES => Object.entries(SITES).map(([id, [x, z, rot]]) => { const h = toWorld([x, z, rot], ...HAND), a = arriveAt([x, z, rot]); return `  ('${id}', ${h[0]}, ${h[1]}, ${a[0]}, ${a[1]})`; }).join(',\n');
import { arriveAt } from '../js/horse-paths.js';
export const sqlBlock = SITES => `-- BEGIN GENERATED STABLES (tools/horse-sites.mjs)\n${sql(SITES)}\n-- END GENERATED STABLES`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let SITES;
  if (process.argv.includes('--write')) {
    SITES = {};
    for (const id of PLACES) { const b = findSite(id); if (!b) throw Error(`no room for a stable in ${id}`); SITES[id] = b.at; console.log(id.padEnd(20), b.at.join(', '), `${b.r} m from the middle`); }
    fs.writeFileSync(SITES_FILE, `// Where each place's stable stands: [x, z, turn], its open front toward +z before the turn.\n// Written by tools/horse-sites.mjs, which also writes the server's copy; do not edit by hand.\nexport const SITES = {\n${Object.entries(SITES).map(([k, v]) => `  ${k}: [${v.join(', ')}],`).join('\n')}\n};\n`);
    if (fs.existsSync(MIGRATION)) fs.writeFileSync(MIGRATION, fs.readFileSync(MIGRATION, 'utf8').replace(/-- BEGIN GENERATED STABLES[\s\S]*?-- END GENERATED STABLES/, () => sqlBlock(SITES)));
  } else ({ SITES } = await import('../js/horse-sites.js'));
  const bad = PLACES.flatMap(id => SITES[id] ? problems(id, SITES[id]) : [`${id}: no stable`]);
  if (fs.existsSync(MIGRATION) && !fs.readFileSync(MIGRATION, 'utf8').replace(/\r/g, '').includes(sqlBlock(SITES))) bad.push('the migration has other spots: run with --write');
  for (const b of bad) console.log('FAIL', b);
  console.log(bad.length ? `${bad.length} problems` : `${PLACES.length} stables, all on free ground`);
  process.exitCode = bad.length ? 1 : 0;
}

// Generates the server's copy of the world into supabase/migrations/20261221090100_aotd_world_data.sql (and its
// rivers and lakes, js/water.js, into 20261221190000_aotd_water.sql, which adds the "low" column they need; the walls of its cliffs, js/land.js, into 20261225230000_aotd_cliffs.sql; where those are low enough to jump up into 20261226060000_aotd_cliff_leaps.sql):
// terrain circles and oriented boxes, private-room doors (one per building), roads, spawns and city plots.
// Sources: js/scale.js (sizes), js/zone.js buildZone (fields), js/city.js buildCity (cities and their plots;
// until it exists, Brindlemarket falls back to game.js TOWN and its four house plots).
//   node aisle-of-the-damned/tools/gen-field-terrain.mjs --write    regenerate the block
//   node aisle-of-the-damned/tools/gen-field-terrain.mjs            check for drift (exit 1 if it differs)
// The collision rule (docs/MASSIVE-WORLD.md "Collision shapes") is implemented here too, as the reference the
// checks compare the SQL against (surface()).
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FIELD_HALF, TOWN_HALF, PLAZA_R } from '../js/scale.js';
import { ZONE, CITIES } from '../js/world.js';
import { buildZone, arrivalPoint } from '../js/zone.js';
import { outdoorSurface } from '../js/nav.js';
import { landOf } from '../js/land.js';

export const MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261221090100_aotd_world_data.sql', import.meta.url));
export const WATER_MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261221190000_aotd_water.sql', import.meta.url));
// The cliffs, a migration for every batch of zones. sent: it may be on the server already and is never written again (a zone in
// it whose land must change needs a new batch that names it again: the last one counts).
const sql = f => fileURLToPath(new URL('../../supabase/migrations/' + f, import.meta.url));
export const LAND_MIGRATIONS = [
  { file: sql('20261225230000_aotd_cliffs.sql'), zones: ['furrowfield'], sent: true },
  { file: sql('20261226010000_aotd_cliffs_home_regions.sql'), zones: ['millbrook_downs', 'scarecrow_ridge', 'gillshade_glen', 'puffcap_thicket', 'mycelmere_bog', 'tinker_terraces', 'slagstep_pass', 'whistling_shafts',
    'tuskgrass_plains', 'truffle_barrows', 'thornback_mesa', 'dewdrop_isle', 'moonpetal_isle', 'tidewick_reef', 'middling_wood'], sent: true },
  { file: sql('20261226020000_aotd_cliffs_far_regions.sql'), zones: ['foothill_lots', 'greying_fields', 'the_tollroad', 'haggler_flats', 'wilted_orchard', 'rimefrost_hollows', 'icebox_steppe', 'coldstore_peaks',
    'dustmarket_ruins', 'markdown_mire', 'ashen_outlet', 'vanishing_quarter', 'grimstock_crater', 'the_endcap'], sent: true },
];
// The stretches of those cliffs a jump clears (js/land.js lows), all zones: rows of aotd.cliff_low. Once sent, a change needs a new
// migration that deletes the changed zones' rows first (this one only adds).
export const LOWS_MIGRATION = { file: sql('20261226060000_aotd_cliff_leaps.sql'), sent: true };
export const CIRCLE_MAX = 12, BOX_MAX = 24, BODY_PAD = 0.4;
export const bounds = zone => zone === 'town' ? TOWN_HALF : ZONE[zone] ? [ZONE[zone].half || FIELD_HALF, ZONE[zone].half || FIELD_HALF] : null;
export const CITY_ZONE = Object.fromEntries(CITIES.map(c => [c.id, c.id === 'brindlemarket' ? 'town' : c.zone]));
const TIERS = { stall: [12, 10], small: [20, 16], medium: [28, 20], large: [36, 26], grand: [48, 34] };   // js/city.js TIERS grids

let cityMod = null;
try { cityMod = await import('../js/city.js'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

// Brindlemarket before js/city.js: the old town, its four houses as plots.
async function legacyTown() {
  const { TOWN } = await import('../js/game.js');
  const { TOWN_BLOCKERS } = await import('../js/zone.js');
  const blockers = [...TOWN_BLOCKERS, ...TOWN.spots.filter(s => s.r > 1).map(({ x, z, r }) => ({ x, z, r })),
    ...TOWN.houses.map(([x, z]) => ({ x, z, r: 3.6 }))];
  const plots = TOWN.houses.map(([x, z], i) => ({ id: 'brindle_' + String(i + 1).padStart(3, '0'), name: 'Old Town Lot ' + (i + 1),
    district: 'old_town', tier: 'small', price: 6000, rentDay: 60, grid: TIERS.small, x, z, door: [x, z + (z > 0 ? -5 : 5)] }));
  const civic = [['store', 'shop'], ['cellar', 'dungeon'], ['duel', 'duel']].map(([id, kind]) => {
    const s = TOWN.spots.find(t => t.id === id);
    const exit = id === 'store' ? [s.door[0], s.door[1] + 1.5] : id === 'cellar' ? [s.door[0], s.door[1] + 1.5] : null;
    return { id, kind, x: s.door[0], z: s.door[1], exit };
  });
  const gate = TOWN.spots.find(s => s.id === 'gate').door;
  return { blockers, boxes: [], plots, civic, gates: [{ to: 'middling_wood', x: gate[0], z: gate[1] }], spawn: [0, 2] };
}

const city = async id => {
  if (cityMod?.buildCity) return cityMod.buildCity(id);
  return id === 'brindlemarket' ? legacyTown() : null;
};

// Where a player stands after leaving a building: DOOR_OUT metres out of the door along the facing (sin rot, cos rot).
export const DOOR_OUT = 1;
export const doorExit = (door, rot = 0) => [+(door[0] + Math.sin(rot) * DOOR_OUT).toFixed(4), +(door[1] + Math.cos(rot) * DOOR_OUT).toFixed(4)];

// Boxes longer than BOX_MAX (half-diagonal) are cut into equal pieces along their long axis.
function splitBox(b) {
  const out = [];
  const long = b.hw >= b.hd ? 'hw' : 'hd';
  const other = long === 'hw' ? b.hd : b.hw;
  if (other > BOX_MAX * 0.99) throw Error(`box too thick to split at ${b.x},${b.z}`);
  const maxHalf = Math.sqrt(BOX_MAX * BOX_MAX * 0.999 - other * other);
  const n = Math.max(1, Math.ceil(b[long] / maxHalf));
  const half = b[long] / n, c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
  for (let i = 0; i < n; i++) {
    const off = -b[long] + half * (2 * i + 1);
    const [lx, lz] = long === 'hw' ? [off, 0] : [0, off];
    out.push({ x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c, hw: long === 'hw' ? half : b.hw, hd: long === 'hd' ? half : b.hd, rot: b.rot || 0 });
  }
  return out;
}

export async function worldRows() {
  const rocks = [], boxes = [], gates = [], roads = [], spawns = [], plots = [];
  const seen = new Set();
  const circle = (zone, b) => {
    if (![b.x, b.z, b.r].every(Number.isFinite) || b.r <= 0) throw Error('Invalid circle in ' + zone);
    if (b.r > CIRCLE_MAX) throw Error(`Circle r ${b.r} > ${CIRCLE_MAX} in ${zone} at ${b.x},${b.z}: use a box`);
    const key = [zone, b.x, b.z, b.r].join();
    if (!seen.has(key)) { seen.add(key); rocks.push([zone, b.x, b.z, b.r, !!b.low]); }
  };
  const box = (zone, b) => {
    if (![b.x, b.z, b.hw, b.hd].every(Number.isFinite) || b.hw <= 0 || b.hd <= 0) throw Error('Invalid box in ' + zone);
    for (const p of (Math.hypot(b.hw, b.hd) > BOX_MAX ? splitBox(b) : [{ ...b, rot: b.rot || 0 }])) {
      const key = [zone, p.x, p.z, p.hw, p.hd, p.rot].join();
      if (!seen.has(key)) { seen.add(key); boxes.push([zone, p.x, p.z, p.hw, p.hd, p.rot, !!b.low, !!b.cliff]); }
    }
  };
  const addCity = (cityId, zone, c) => {
    for (const b of c.blockers || []) circle(zone, b);
    for (const b of c.boxes || []) box(zone, b);
    for (const p of c.plots || []) {
      const [gw, gh] = p.grid || TIERS[p.tier];
      plots.push([p.id, cityId, zone, p.name, p.district ?? null, p.tier, p.price, p.rentDay, gw, gh, p.x, p.z, p.door[0], p.door[1]]);
      const [ex, ez] = p.exit || doorExit(p.door, p.rot);
      gates.push([zone, 'building', p.id, p.door[0], p.door[1], ex, ez]);
    }
    for (const v of c.civic || []) {
      const kind = v.kind === 'cellar' ? 'dungeon' : v.kind;
      if (!['shop', 'dungeon', 'duel', 'visit'].includes(kind)) continue;
      const door = v.door || [v.x, v.z];
      const exit = v.exit || (kind === 'duel' ? (c.spawn || [0, 2]) : v.rot !== undefined && v.w ? doorExit(door, v.rot) : door);
      gates.push([zone, kind, v.id, door[0], door[1], exit[0], exit[1]]);
    }
  };
  const fields = Object.keys(ZONE).filter(z => !ZONE[z].siege);      // the siege zones have their own migration (tools/gen-siege-sql.mjs)
  const built = Object.fromEntries(fields.map(z => [z, buildZone(z)]));
  const town = await city('brindlemarket');
  const townGate = (town.gates || []).find(g => g.to === 'middling_wood');
  if (!townGate) throw Error('Brindlemarket has no gate to the Middling Wood');
  const townArrival = town.arrival || (() => { const l = Math.hypot(townGate.x, townGate.z) || 1; return [townGate.x - townGate.x / l * 2, townGate.z - townGate.z / l * 2]; })();
  for (const zone of fields) {
    const f = built[zone];
    for (const b of f.blockers) circle(zone, b);
    for (const b of f.boxes || []) box(zone, b);
    for (const d of f.dungeons) gates.push([zone, 'dungeon', d.id, d.x, d.z, d.x + 2, d.z + 2]);
    for (const n of f.npcs.filter(n => n.kind === 'store')) gates.push([zone, 'shop', n.id || zone + '_store', n.x, n.z, n.x, n.z]);
    for (const e of f.exits) {
      const [x, z] = e.to === 'town' ? townArrival : arrivalPoint(built[e.to], zone);
      roads.push([zone, e.to, e.x, e.z, x, z]);
    }
    spawns.push([zone, ...(f.city ? [0, 4] : arrivalPoint(f, null))]);
  }
  addCity('brindlemarket', 'town', town);
  roads.push(['town', 'middling_wood', townGate.x, townGate.z, ...arrivalPoint(built.middling_wood, 'town')]);
  spawns.push(['town', ...(town.spawn || [0, 2])]);
  for (const c of CITIES.filter(c => c.id !== 'brindlemarket')) {
    const cc = await city(c.id);
    if (cc) addCity(c.id, c.zone, cc);
  }
  for (const [a, b] of [[gates, 'door'], [plots, 'plot']]) {
    const ids = new Set();
    for (const r of a) { const k = b === 'door' ? r[0] + ':' + r[2] : r[0]; if (ids.has(k)) throw Error(`duplicate ${b} id ${k}`); ids.add(k); }
  }
  return { rocks, boxes, gates, roads, spawns, plots, townArrival };
}

// ---- the collision rule: js/nav.js outdoorSurface, which the server's segment_clear copies -----------
// surface(rows, zone): { walk(x, z, tx, tz), shot(x, z, tx, tz), dry(x, z, tx, tz) } for one zone of the generated rows.
// walk: what the server lets a body do (it may swim: 20261225140000_aotd_swimming.sql); dry: the same with its feet dry.
export function surface(rows, zone) {
  const half = bounds(zone);
  if (!half) return { walk: () => false, shot: () => false, dry: () => false };
  const circles = rows.rocks.filter(r => r[0] === zone).map(([, x, z, r, low]) => ({ x, z, r, low }));
  const boxes = rows.boxes.filter(r => r[0] === zone).map(([, x, z, hw, hd, rot, low]) => ({ x, z, hw, hd, rot, low }));
  const high = l => l.filter(b => !b.low);      // water stops neither a body nor a shot
  const pad = zone === 'town' ? 0 : BODY_PAD, body = outdoorSurface(high(circles), half[0], half[1], pad, { boxes: high(boxes) });
  const land = outdoorSurface(circles, half[0], half[1], pad, { boxes });
  const bare = outdoorSurface(high(circles), half[0], half[1], 0, { boxes: high(boxes) });
  const line = f => (x, z, tx, tz) => f(x, z) && f.clearLine(x, z, tx, tz);
  return { walk: line(body), shot: line(bare), dry: line(land) };
}

// Every spawn, road arrival and door exit must be standable, or a player could be stuck there.
export function checkRows(rows) {
  const s = {}, at = zone => (s[zone] ||= surface(rows, zone));
  const bad = [];
  for (const [zone, x, z] of rows.spawns) if (!at(zone).dry(x, z, x, z)) bad.push(`spawn ${zone} ${x},${z}`);
  for (const [, to, , , x, z] of rows.roads) if (!at(to).dry(x, z, x, z)) bad.push(`road arrival ${to} ${x},${z}`);
  for (const [zone, kind, id, , , ex, ez] of rows.gates) if (!at(zone).dry(ex, ez, ex, ez)) bad.push(`${kind} door ${id} in ${zone} exits at ${ex},${ez}`);
  return bad;
}

const num = n => n == null ? 'null' : typeof n === 'boolean' ? String(n) : typeof n === 'string' ? "'" + n.replaceAll("'", "''") + "'" : String(+(+n).toFixed(8));
function inserts(head, rows, chunk = 4000) {
  if (!rows.length) return [];
  const out = [];
  for (let i = 0; i < rows.length; i += chunk)
    out.push(head + ' values\n' + rows.slice(i, i + chunk).map(r => '  (' + r.map(num).join(',') + ')').join(',\n') + ';');
  return out;
}

export async function generateWorld() {
  const rows = await worldRows();
  const dry = (l, n) => l.filter(r => !r[n] && !r[7]).map(r => r.slice(0, n)), rocks = dry(rows.rocks, 4), boxes = dry(rows.boxes, 6);
  return ['-- BEGIN GENERATED WORLD',
    `-- ${rocks.length} circles, ${boxes.length} boxes, ${rows.gates.length} doors, ${rows.roads.length} roads, ${rows.plots.length} plots`,
    'delete from aotd.terrain;', ...inserts('insert into aotd.terrain (zone,x,z,r)', rocks),
    'delete from aotd.terrain_box;', ...inserts('insert into aotd.terrain_box (zone,x,z,hw,hd,rot)', boxes),
    'delete from aotd.room_gates;', ...inserts('insert into aotd.room_gates (zone,kind,id,x,z,exit_x,exit_z)', rows.gates),
    'delete from aotd.field_roads;', ...inserts('insert into aotd.field_roads (origin,destination,door_x,door_z,x,z)', rows.roads),
    'delete from aotd.zone_spawns;', ...inserts('insert into aotd.zone_spawns (zone,x,z)', rows.spawns),
    'create temp table plots_new (like aotd.city_plots);',
    ...inserts('insert into pg_temp.plots_new (prop_id,city,zone,name,district,tier,price,rent_day,grid_w,grid_h,x,z,door_x,door_z)', rows.plots),
    '-- END GENERATED WORLD'].join('\n');
}

export async function generateWater() {
  const rows = await worldRows(), rocks = rows.rocks.filter(r => r[4]), boxes = rows.boxes.filter(r => r[6]).map(r => r.slice(0, 7));
  return ['-- BEGIN GENERATED WATER', `-- ${rocks.length} circles, ${boxes.length} boxes`,
    'delete from aotd.terrain where low;', ...inserts('insert into aotd.terrain (zone,x,z,r,low)', rocks),
    'delete from aotd.terrain_box where low;', ...inserts('insert into aotd.terrain_box (zone,x,z,hw,hd,rot,low)', boxes),
    '-- END GENERATED WATER'].join('\n');
}

// The walls of the cliffs (js/land.js), which came after both: rows of aotd.terrain_box marked cliff.
export async function generateLand(batch) {
  const boxes = (await worldRows()).boxes.filter(r => r[7] && batch.zones.includes(r[0])).map(r => [...r.slice(0, 6), true]), first = batch === LAND_MIGRATIONS[0];
  return ['-- BEGIN GENERATED CLIFFS', `-- ${boxes.length} boxes in ${new Set(boxes.map(r => r[0])).size} zones`,
    `delete from aotd.terrain_box where cliff${first ? '' : ` and zone in (${batch.zones.map(z => `'${z}'`).join(',')})`};`, ...inserts('insert into aotd.terrain_box (zone,x,z,hw,hd,rot,cliff)', boxes),
    '-- END GENERATED CLIFFS'].join('\n');
}

// [zone, x, z, hw, rot]; one longer than the server's range query reaches (hw over BOX_MAX) is cut into equal pieces.
export function lowRows() {
  const out = new Map();
  for (const zone of Object.keys(ZONE).filter(z => !ZONE[z].siege)) for (const l of landOf(zone)?.lows || []) {
    const n = Math.ceil(l.hw / BOX_MAX), hw = l.hw / n;
    if (![l.x, l.z, l.hw, l.rot].every(Number.isFinite) || !(l.hw > 0)) throw Error('Invalid low stretch in ' + zone);
    for (let i = 0; i < n; i++) { const off = hw * (2 * i + 1) - l.hw, r = [zone, l.x + off * Math.cos(l.rot), l.z - off * Math.sin(l.rot), hw, l.rot]; out.set(r.join(), r); }
  }
  return [...out.values()];
}
export function generateLows() {
  const rows = lowRows();
  return ['-- BEGIN GENERATED LOWS', `-- ${rows.length} stretches in ${new Set(rows.map(r => r[0])).size} zones`,
    ...inserts('insert into aotd.cliff_low (zone,x,z,hw,rot)', rows).map(s => s.replace(/;$/, '\non conflict do nothing;')), '-- END GENERATED LOWS'].join('\n');
}

export async function checkTerrain(write = false) {
  const wet = fs.readFileSync(WATER_MIGRATION, 'utf8').replaceAll('\r\n', '\n'), wetBlock = /-- BEGIN GENERATED WATER[\s\S]*?-- END GENERATED WATER/;
  if (!wetBlock.test(wet)) throw Error('Water block missing');
  const source = fs.readFileSync(MIGRATION, 'utf8').replaceAll('\r\n', '\n');
  const match = /-- BEGIN GENERATED WORLD[\s\S]*?-- END GENERATED WORLD/;
  if (!match.test(source)) throw Error('World data block missing');
  const rows = await worldRows();
  const bad = checkRows(rows);
  if (bad.length) throw Error('Unstandable points:\n  ' + bad.slice(0, 20).join('\n  ') + (bad.length > 20 ? `\n  ... ${bad.length} in all` : ''));
  const block = await generateWorld();
  const next = source.replace(match, () => block), water = await generateWater(), nextWet = wet.replace(wetBlock, () => water);
  const none = [...new Set(rows.boxes.filter(r => r[7]).map(r => r[0]))].filter(z => !LAND_MIGRATIONS.some(b => b.zones.includes(z))); if (none.length) throw Error('Cliffs in no migration: ' + none.join(', ') + ' (LAND_MIGRATIONS)');
  const land = [], last = z => LAND_MIGRATIONS.findLast(b => b.zones.includes(z));
  for (const b of LAND_MIGRATIONS) {
    if (b.sent && b.zones.some(z => last(z) !== b)) continue;      // overtaken by a later one
    const was = fs.readFileSync(b.file, 'utf8').replaceAll('\r\n', '\n'), block = await generateLand(b), now = was.replace(/-- BEGIN GENERATED CLIFFS[\s\S]*?-- END GENERATED CLIFFS/, () => block);
    if (was === now) continue; if (b.sent) throw Error(`The cliffs of ${b.zones} are not those of ${b.file}, which is on the server: they need a new batch in LAND_MIGRATIONS.`);
    land.push([b.file, now]);
  }
  {
    const was = fs.readFileSync(LOWS_MIGRATION.file, 'utf8').replaceAll('\r\n', '\n'), re = /-- BEGIN GENERATED LOWS[\s\S]*?-- END GENERATED LOWS/, block = generateLows(); if (!re.test(was)) throw Error('Low stretches block missing');
    const now = was.replace(re, () => block);
    if (was !== now) { if (LOWS_MIGRATION.sent) throw Error(`The low stretches of the cliffs are not those of ${LOWS_MIGRATION.file}, which is on the server: they need a new migration.`); land.push([LOWS_MIGRATION.file, now]); }
  }
  if (source === next && wet === nextWet && !land.length) return false;
  if (!write) throw Error('The world differs from the game: run node aisle-of-the-damned/tools/gen-field-terrain.mjs --write (a new migration once released).');
  if (source !== next) fs.writeFileSync(MIGRATION, next);
  if (wet !== nextWet) fs.writeFileSync(WATER_MIGRATION, nextWet);
  for (const [f, text] of land) fs.writeFileSync(f, text);
  return true;
}
// Old name, still imported by tools.
export const terrainRows = worldRows;

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const wrote = await checkTerrain(process.argv.includes('--write'));
  const r = await worldRows();
  console.log(`${wrote ? 'Wrote' : 'Matches'}: ${r.rocks.length} circles, ${r.boxes.length} boxes, ${r.gates.length} doors, ${r.roads.length} roads, ${r.spawns.length} spawns, ${r.plots.length} plots (city.js ${cityMod ? 'found' : 'missing: legacy town'}), plaza r ${PLAZA_R}`);
}

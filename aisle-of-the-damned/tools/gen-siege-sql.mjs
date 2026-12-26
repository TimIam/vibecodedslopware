#!/usr/bin/env node
// Writes the generated blocks of the siege endgame's migrations (docs/SIEGE.md) from the game's own modules:
//   20261227090000_aotd_siege.sql        config 'siege': js/siege/data.js RULES, js/siege/rules.js, the flag's lists
//   20261227090100_aotd_siege_world.sql  the four zones and the Understock: walls, water, cliffs and their low stretches, spawns,
//                                        portals and keeps (js/zone.js buildZone, js/land.js, js/siege/siege.js portalSpot). The doors of a keep are not in it.
//   20261227090200_aotd_siege_goods.sql  item_defs, recipes and quests marked siege (js/items.js, js/data.js, js/net.js questRows)
//                                        and what the merchant sells (js/siege/loot.js MERCHANT_STOCK)
//   node aisle-of-the-damned/tools/gen-siege-sql.mjs          rewrite what differs
//   node aisle-of-the-damned/tools/gen-siege-sql.mjs --check  exit 1 if anything differs
// Once these files are applied they are frozen: a change then needs a new migration. tools/gen-field-terrain.mjs,
// gen-backend-seed.mjs and gen-zone-quests.mjs leave everything here out (siege: true).
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import * as S from '../js/story.js';
import * as W from '../js/world.js';
import { GOODS } from '../js/data.js';
import { SIEGE_QUESTS } from '../js/siege/story.js';
import { questRows } from '../js/net.js';
import { buildZone } from '../js/zone.js';
import { landOf } from '../js/land.js';
import { outdoorSurface } from '../js/nav.js';
import { RULES, SIEGE_LEVEL, SIEGE_ZONE_IDS, DEPTHS, PORTAL, FLAG, DEFAULT_FLAG } from '../js/siege/data.js';
import { RAID_WAVES, RAID_KILLS_MAX } from '../js/siege/rules.js';
import { portalSpot, understockDoor } from '../js/siege/siege.js';
import * as Loot from '../js/siege/loot.js';
import { CIRCLE_MAX, BOX_MAX, BODY_PAD } from './gen-field-terrain.mjs';
import { isSiege } from './gen-backend-seed.mjs';

const file = f => fileURLToPath(new URL('../../supabase/migrations/' + f, import.meta.url));
export const SIEGE_MIGRATIONS = ['20261227090000_aotd_siege.sql', '20261227090100_aotd_siege_world.sql', '20261227090200_aotd_siege_goods.sql'];
export const ZONE_IDS = [...SIEGE_ZONE_IDS, DEPTHS.id];
// Lost lanyards by the clock (aotd.siege_purse): so many at once (the Founder's 60 and the four keeps' bonus fit twice), and so
// many a minute. Generous beside what a good group finds; it is there to stop a client that makes them up.
export const LANYARDS = { max: 200, perMin: 40 };

const num = n => n == null ? 'null' : typeof n === 'boolean' ? String(n) : typeof n === 'string' ? "'" + n.replaceAll("'", "''") + "'" : String(+(+n).toFixed(8));
const js = o => num(JSON.stringify(o)) + '::jsonb';
const arr = a => (a?.length ? `array[${a.map(num).join(',')}]::text[]` : `'{}'::text[]`);
function inserts(head, rows, tail = '', chunk = 4000) {
  const out = [];
  for (let i = 0; i < rows.length; i += chunk) out.push(`insert into ${head} values\n${rows.slice(i, i + chunk).map(r => `  (${r.join(',')})`).join(',\n')}${tail};`);
  return out;
}
const upsert = (table, cols, rows) => inserts(`aotd.${table} (${cols.join(', ')})`, rows, `\non conflict (${cols[0]}) do update set ${cols.slice(1).map(c => `${c} = excluded.${c}`).join(', ')}`);

export const siegeConfig = () => ({ ...RULES, level: SIEGE_LEVEL, raidWaves: RAID_WAVES, raidKillsMax: RAID_KILLS_MAX, defaultFlag: DEFAULT_FLAG,
  flag: { colors: FLAG.colors.length, patterns: FLAG.patterns.length, emblems: FLAG.emblems.length }, lanyardsMax: LANYARDS.max, lanyardsPerMin: LANYARDS.perMin });
const configBlock = () => `insert into aotd.config (key, value) values ('siege', ${js(siegeConfig())})\non conflict (key) do update set value = excluded.value;`;

// ---- the zones. Boxes longer than the server's range query reaches are cut, as in gen-field-terrain.mjs
function pieces(b) {
  const rot = b.rot || 0; if (Math.hypot(b.hw, b.hd) <= BOX_MAX) return [{ ...b, rot }];
  const wide = b.hw >= b.hd, long = wide ? b.hw : b.hd, other = wide ? b.hd : b.hw;
  if (other > BOX_MAX * 0.99) throw Error(`box too thick to split at ${b.x},${b.z}`);
  const n = Math.ceil(long / Math.sqrt(BOX_MAX ** 2 * 0.999 - other * other)), half = long / n, c = Math.cos(rot), s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => { const u = half * (2 * i + 1) - long, [lx, lz] = wide ? [u, 0] : [0, u]; return { ...b, x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c, hw: wide ? half : b.hw, hd: wide ? b.hd : half, rot }; });
}
export function siegeWorld() {
  const circles = new Map(), boxes = new Map(), lows = new Map(), gates = [], spawns = [], places = [], zones = {};
  for (const id of ZONE_IDS) {
    const z = zones[id] = buildZone(id); if (!z?.siege?.portal || !z.arrive) throw Error(`${id} is not built yet (js/zone.js): no portal or arrival`);
    for (const b of z.blockers) {
      if (![b.x, b.z, b.r].every(Number.isFinite) || !(b.r > 0 && b.r <= CIRCLE_MAX)) throw Error(`bad circle in ${id} at ${b.x},${b.z} r ${b.r}`);
      circles.set([id, b.x, b.z, b.r].join(), [id, b.x, b.z, b.r, !!b.low]);
    }
    for (const b of z.boxes || []) {
      if (![b.x, b.z, b.hw, b.hd].every(Number.isFinite) || !(b.hw > 0 && b.hd > 0)) throw Error(`bad box in ${id} at ${b.x},${b.z}`);
      // (thin ones, the ledges of the Understock, stop a body here like any wall; the server has no "sight only" row)
      for (const p of pieces(b)) boxes.set([id, p.x, p.z, p.hw, p.hd, p.rot].join(), [id, p.x, p.z, p.hw, p.hd, p.rot, !!b.low, !!b.cliff]);
    }
    for (const l of landOf(id)?.lows || []) {
      const n = Math.ceil(l.hw / BOX_MAX), hw = l.hw / n;
      for (let i = 0; i < n; i++) { const off = hw * (2 * i + 1) - l.hw, r = [id, l.x + off * Math.cos(l.rot), l.z - off * Math.sin(l.rot), hw, l.rot]; lows.set(r.join(), r); }
    }
    for (const d of z.dungeons || []) gates.push([id, 'dungeon', d.id, d.x, d.z, d.x + 2, d.z + 2]);
    for (const n of (z.npcs || []).filter(n => n.kind === 'store')) gates.push([id, 'shop', n.id || id + '_store', n.x, n.z, n.x, n.z]);
    const k = z.siege.keep, p = z.siege.portal;
    spawns.push([id, ...z.arrive]);
    places.push([id, p.x, p.z, ...z.arrive, k?.x ?? null, k?.z ?? null, k?.r ?? null, k?.flag.x ?? null, k?.flag.z ?? null]);
  }
  zones[PORTAL.zone] = buildZone(PORTAL.zone); const p = portalSpot(), d = understockDoor();
  places.push([PORTAL.zone, p.x, p.z, d.x, d.z, null, null, null, null, null]);
  return { circles: [...circles.values()], boxes: [...boxes.values()], lows: [...lows.values()], gates, spawns, places, zones };
}
// Wherever the server puts a body has to be free ground, or the player is stuck there.
export function badPlaces(w) {
  const bad = [];
  for (const [id, , , x, z] of w.places) {
    const b = w.zones[id], half = b.half || W.ZONE[id].half || 640, high = l => (l || []).filter(o => !o.low);
    const f = outdoorSurface(high(b.blockers), half, half, BODY_PAD, { boxes: high(b.boxes) });
    if (!f(x, z)) bad.push(`${id} ${x},${z}`);
  }
  return bad;
}
function worldBlock() {
  const w = siegeWorld(), bad = badPlaces(w); if (bad.length) throw Error('nobody can stand at ' + bad.join('; '));
  const mine = `zone in (${ZONE_IDS.map(num).join(',')})`, r = l => l.map(x => x.map(num));
  return [`-- ${w.circles.length} circles, ${w.boxes.length} boxes (${w.boxes.filter(b => b[6]).length} of water, ${w.boxes.filter(b => b[7]).length} of cliffs), ${w.lows.length} low stretches`,
    `delete from aotd.terrain where ${mine};`, ...inserts('aotd.terrain (zone,x,z,r,low)', r(w.circles)),
    `delete from aotd.terrain_box where ${mine};`, ...inserts('aotd.terrain_box (zone,x,z,hw,hd,rot,low,cliff)', r(w.boxes)),
    `delete from aotd.cliff_low where ${mine};`, ...inserts('aotd.cliff_low (zone,x,z,hw,rot)', r(w.lows), '\non conflict do nothing'),
    `delete from aotd.room_gates where ${mine};`, ...inserts('aotd.room_gates (zone,kind,id,x,z,exit_x,exit_z)', r(w.gates)),
    ...upsert('zone_spawns', ['zone', 'x', 'z'], r(w.spawns)),
    ...upsert('siege_places', ['zone', 'x', 'z', 'out_x', 'out_z', 'keep_x', 'keep_z', 'keep_r', 'flag_x', 'flag_z'], r(w.places))].join('\n');
}

// ---- the goods
const DEF = ['id', 'name', 'kind', 'fair', 'tier', 'source', 'use', 'effect', 'stat', 'potency_base', 'potency_per', 'max_qty'];
export function siegeDefs() {
  const out = Object.values(I.MATERIALS).filter(isSiege).map(m => [m.id, m.name, 'material', m.fair, m.tier ?? null, m.source, m.use ?? null, null, null, null, null, I.STACK_MAX.mat]);
  for (const [id, g] of Object.entries(GOODS)) if (isSiege(g)) out.push([id, g.name, 'goods', g.fair, null, g.source || 'drop', null, null, null, null, null, I.STACK_MAX.good]);
  for (const [id, c] of Object.entries(I.CONSUMABLES)) if (isSiege(c)) out.push([id, c.name, 'consumable', c.fair || 1, c.tier ?? null, 'craft', c.dish ? 'dish' : null, c.effect, c.stat || null, c.base, c.per, I.STACK_MAX.consumable]);
  return out;
}
export const siegeRecipes = () => I.RECIPES.filter(isSiege);
export const siegeQuests = () => { const ids = new Set(SIEGE_QUESTS.map(q => q.id)); return questRows(S, { ...W, QUESTS: SIEGE_QUESTS }).filter(r => ids.has(r.id)); };
export const siegeOffers = () => (Loot.MERCHANT_STOCK || []).map(o => {
  const { type, id, base, name, level, rarity, profile, stats, qty, potency, quality, crafter } = typeof o.item === 'function' ? o.item() : o.item;
  return { id: o.id, cost: o.cost, item: JSON.parse(JSON.stringify({ type, id: type === 'gear' ? undefined : id, base, name, level, rarity, profile, stats, qty, potency, quality, crafter })) };
});
function goodsBlock() {
  const recipes = siegeRecipes(), quests = siegeQuests(), offers = siegeOffers();
  return [`-- ${siegeDefs().length} item defs, ${recipes.length} recipes, ${quests.length} quests, ${offers.length} offers`,
    ...upsert('item_defs', DEF, siegeDefs().map(r => r.map(num))),
    ...upsert('recipes', ['id', 'profession', 'name', 'level', 'req_skill', 'output_kind', 'output_base', 'output_id', 'mats', 'yields', 'mat_cost', 'q_floor'],
      recipes.map(r => [num(r.id), num(r.profession), num(r.name), r.level, r.reqSkill, num(r.output.kind), num(r.output.base || null), num(r.output.id || null), js(r.mats), r.yields || 1, r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0), num(r.floor)])),
    ...upsert('quests', ['id', 'title', 'line_kind', 'min_level', 'race', 'class', 'prereqs', 'prereqs_any', 'gold', 'xp', 'xp_pct', 'reward_items', 'reward_goods', 'reward_title', 'repeat', 'min_secs'],
      quests.map(r => [num(r.id), num(r.title), num(r.line_kind), r.min_level, num(r.race), num(r.class), arr(r.prereqs), arr(r.prereqs_any), r.gold, r.xp, r.xp_pct, arr(r.reward_items), js(r.reward_goods), num(r.reward_title), num(r.repeat), r.min_secs])),
    ...upsert('siege_offers', ['id', 'cost', 'item'], offers.map(o => [num(o.id), o.cost, js(o.item)]))].join('\n');
}

export function generateSiege(write = false) {
  const stale = [];
  for (const [f, name, block] of [[SIEGE_MIGRATIONS[0], 'SIEGE CONFIG', configBlock], [SIEGE_MIGRATIONS[1], 'SIEGE WORLD', worldBlock], [SIEGE_MIGRATIONS[2], 'SIEGE GOODS', goodsBlock]]) {
    const src = fs.readFileSync(file(f), 'utf8').replaceAll('\r\n', '\n'), a = `-- BEGIN GENERATED ${name}`, b = `-- END GENERATED ${name}`, i = src.indexOf(a), j = src.indexOf(b);
    if (i < 0 || j < 0) throw Error(`the ${name} markers are missing from ${f}`);
    const next = `${src.slice(0, i + a.length)}\n${block()}\n${src.slice(j)}`;
    if (next !== src) { stale.push(f); if (write) fs.writeFileSync(file(f), next); }
  }
  return stale;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const check = process.argv.includes('--check'), stale = generateSiege(!check);
  console.log(stale.length ? `${check ? 'Stale' : 'Wrote'}: ${stale.join(', ')}` : 'All three match the game.');
  if (check && stale.length) process.exit(1);
}

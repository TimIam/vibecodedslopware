#!/usr/bin/env node
// Writes the data block of supabase/migrations/20261224180000_aotd_farming.sql from js/items.js and js/farming.js: wood
// (now Lumberjacking's), what grows and what animals give, the two new supplies, the ten dishes made of them and the wool
// blanket with their recipes, what can be planted (aotd.farm_plants), the supplier's two rows a rank and config 'farm'. tools/backend-farming.mjs fails
// when the block is stale. The older generators leave all of this out (isFarming): their migrations are applied.
//   node aisle-of-the-damned/tools/gen-farming.mjs          rewrite the block
//   node aisle-of-the-damned/tools/gen-farming.mjs --check  exit 1 if it differs
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import { FARM, PLANTS, growMs, regrowMs } from '../js/farming.js';
import { ZONES, ZONE } from '../js/world.js';
import { stock } from '../js/market.js';

export const FARMING_MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261224180000_aotd_farming.sql', import.meta.url));
const BEGIN = '-- BEGIN GENERATED FARMING', END = '-- END GENERATED FARMING';
const NEW_DISHES = ['roast', 'crumble'];
/** An item (material or dish) that came with the farming migration. Wood is older: only its source changed. */
export const isFarming = m => ['farming', 'livestock'].includes(m.source) || ['herbseed', 'feed', 'lead'].includes(m.use) || m.id === 'trade_wool_blanket' || NEW_DISHES.includes(m.dish);
export const isFarmingRecipe = r => !!r.output.id && isFarming(I.MATERIALS[r.output.id] || I.DISHES[r.output.id] || {});

const q = s => (s == null ? 'null' : typeof s === 'number' ? String(s) : `'${String(s).replace(/'/g, "''")}'`);
const row = r => `  (${r.join(', ')})`;
const DEF_COLS = ['id', 'name', 'kind', 'fair', 'tier', 'source', 'use', 'effect', 'stat', 'potency_base', 'potency_per', 'max_qty'];
const RECIPE_COLS = ['id', 'profession', 'name', 'level', 'req_skill', 'output_kind', 'output_base', 'output_id', 'mats', 'yields', 'mat_cost'];
const PLANT_COLS = ['item', 'crop', 'kind', 'tier', 'req', 'grow_secs', 'regrow_secs', 'yield_min', 'yield_max', 'seed_back'];
const update = cols => cols.slice(1).map(c => `${c} = excluded.${c}`).join(', ');

// The rows as the database holds them (tools/backend-farming.mjs compares them with PGlite's).
export function farmingRows() {
  const defs = Object.values(I.MATERIALS).filter(m => isFarming(m) || m.source === 'lumberjacking')
    .map(m => [m.id, m.was || m.name, 'material', m.fair, m.tier, m.source, m.use, null, null, null, null, I.STACK_MAX.mat]);
  for (const d of Object.values(I.DISHES).filter(isFarming)) defs.push([d.id, d.name, 'consumable', d.fair, d.tier, 'craft', 'dish', d.effect, d.stat || null, d.base, d.per, I.STACK_MAX.consumable]);
  const recipes = I.RECIPES.filter(isFarmingRecipe).map(r => [r.id, r.profession, r.name, r.level, r.reqSkill, r.output.kind, null, r.output.id,
    JSON.stringify(r.mats), r.yields || 1, r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0)]);
  const plants = Object.values(PLANTS).map(p => [p.item, p.crop, p.kind, p.tier, p.req, growMs(p) / 1000, p.kind === 'tree' ? regrowMs(p) / 1000 : null,
    ...FARM.yield[p.kind === 'tree' ? 'fruit' : p.kind], FARM.seedBack[p.kind] || 0]);
  const config = { water_cut: FARM.waterCut, compost_bonus: FARM.compostBonus, feed_secs: FARM.feedHours * 3600, compost_chance: FARM.compostChance,
    catch_secs: FARM.catchSecs, name_max: FARM.nameMax,
    animals: Object.fromEntries(Object.entries(FARM.animals).map(([k, a]) => [k, { name: a.name, makes: a.makes, secs: a.hours * 3600, min: a.qty[0], max: a.qty[1] }])) };
  return { defs, recipes, plants, config };
}
/** The supplier's hay and leads in every rank, spelled as tools/market-data.mjs spells its rows (tools/market.test.mjs compares). */
export function marketRows() {
  const ranks = new Map([ZONE.middling_wood, ...ZONES].map(z => [z.levels.join('-'), z.levels]));
  return [...ranks].flatMap(([rank, levels]) => stock('supplier', levels).filter(o => I.MATERIALS[o.item.id] && isFarming(I.MATERIALS[o.item.id])).map(({ key, price, item: { type, id, base, name, level, rarity, profile, stats, potency } }) =>
    `(${[q(rank), q('supplier'), q(key), price, q(JSON.stringify({ type, id, base, name, level, rarity, profile, stats, potency }))].join(',')})`));
}
export function farmingBlock() {
  const { defs, recipes, plants, config } = farmingRows();
  const table = (name, cols, rows, json) => [`insert into aotd.${name} (${cols.join(', ')}) values`,
    rows.map(r => row(r.map((v, i) => q(v) + (cols[i] === json ? '::jsonb' : '')))).join(',\n'), `on conflict (${cols[0]}) do update set ${update(cols)};`];
  return [BEGIN, ...table('item_defs', DEF_COLS, defs), ...table('recipes', RECIPE_COLS, recipes, 'mats'), ...table('farm_plants', PLANT_COLS, plants),
    'insert into aotd.market_goods (rank,trade,sku,price,item) values', marketRows().join(',\n'), 'on conflict (rank, trade, sku) do update set price = excluded.price, item = excluded.item;',
    `insert into aotd.config (key, value) values ('farm', ${q(JSON.stringify(config))}::jsonb)`, 'on conflict (key) do update set value = excluded.value;', END].join('\n');
}
export function checkFarming(write = false) {
  const src = fs.readFileSync(FARMING_MIGRATION, 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < 0) throw Error('farming markers missing');
  const next = src.slice(0, a) + farmingBlock() + src.slice(b + END.length);
  if (next === src) return false;
  if (!write) throw Error('The farming data in the migration differ from js/items.js and js/farming.js: run node aisle-of-the-damned/tools/gen-farming.mjs');
  fs.writeFileSync(FARMING_MIGRATION, next);
  return true;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const wrote = checkFarming(!process.argv.includes('--check'));
  const { defs, recipes, plants } = farmingRows();
  console.log(`${wrote ? 'Wrote' : 'Matches'}: ${defs.length} item defs, ${recipes.length} recipes, ${plants.length} plants, ${marketRows().length} market rows`);
}

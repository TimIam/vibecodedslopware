#!/usr/bin/env node
// Writes the data block of supabase/migrations/20261221200000_aotd_fishing_cooking.sql from js/items.js: the fish
// (source 'fishing'), the pantry goods suppliers sell (use 'pantry'), the dishes (use 'dish') at their own fair price,
// cooking's Trade Order crates, the cooking recipes, and the config the two professions read (one catch per
// fish_cast_secs, the odds of each class of catch, how a meal is used). tools/backend-fishing.mjs fails when the block
// is stale. The dishes made of farm things came later: tools/gen-farming.mjs.
//   node aisle-of-the-damned/tools/gen-fishing-cooking.mjs          rewrite the block
//   node aisle-of-the-damned/tools/gen-fishing-cooking.mjs --check  exit 1 if it differs
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import { isFarming, isFarmingRecipe } from './gen-farming.mjs';

export const FISHING_MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261221200000_aotd_fishing_cooking.sql', import.meta.url));
const BEGIN = '-- BEGIN GENERATED FISHING AND COOKING', END = '-- END GENERATED FISHING AND COOKING';
const q = s => (s == null ? 'null' : typeof s === 'number' ? String(s) : `'${String(s).replace(/'/g, "''")}'`);
const row = r => `  (${r.join(', ')})`;
const DEF_COLS = ['id', 'name', 'kind', 'fair', 'tier', 'source', 'use', 'effect', 'stat', 'potency_base', 'potency_per', 'max_qty'];
const RECIPE_COLS = ['id', 'profession', 'name', 'level', 'req_skill', 'output_kind', 'output_base', 'output_id', 'mats', 'yields', 'mat_cost'];
const update = cols => cols.slice(1).map(c => `${c} = excluded.${c}`).join(', ');

// The rows as the database holds them (tools/backend-fishing.mjs compares them with PGlite's).
export function fishingRows() {
  const mats = Object.values(I.MATERIALS).filter(m => m.source === 'fishing' || m.use === 'pantry' || m.id.startsWith('trade_cooking_'));
  const defs = mats.map(m => [m.id, m.name, 'material', m.fair, m.tier, m.source, m.use, null, null, null, null, I.STACK_MAX.mat]);
  for (const d of Object.values(I.DISHES).filter(d => !isFarming(d))) defs.push([d.id, d.name, 'consumable', d.fair, d.tier, 'craft', 'dish', d.effect, d.stat || null, d.base, d.per, I.STACK_MAX.consumable]);
  const recipes = I.RECIPES.filter(r => I.isCooking(r) && !isFarmingRecipe(r)).map(r => [r.id, r.profession, r.name, r.level, r.reqSkill, r.output.kind === 'dish' ? 'dish' : 'trade', null, r.output.id,
    JSON.stringify(r.mats), r.yields || 1, r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0)]);
  const config = { fish_cast_secs: I.FISHING.castSecs, fish_weights: Object.fromEntries(Object.entries(I.FISH_CLASSES).map(([id, c]) => [id, c.w])) };
  return { defs, recipes, config, meal: I.CONSUMABLE_USE.meal };
}
export function fishingBlock() {
  const { defs, recipes, config, meal } = fishingRows();
  return [BEGIN,
    `insert into aotd.item_defs (${DEF_COLS.join(', ')}) values`,
    defs.map(d => row(d.map(q))).join(',\n'),
    `on conflict (id) do update set ${update(DEF_COLS)};`,
    `insert into aotd.recipes (${RECIPE_COLS.join(', ')}) values`,
    recipes.map(r => row(r.map((v, i) => q(v) + (RECIPE_COLS[i] === 'mats' ? '::jsonb' : '')))).join(',\n'),
    `on conflict (id) do update set ${update(RECIPE_COLS)};`,
    'insert into aotd.config (key, value) values',
    Object.entries(config).map(([k, v]) => row([q(k), `${q(JSON.stringify(v))}::jsonb`])).join(',\n'),
    'on conflict (key) do update set value = excluded.value;',
    '-- one more rule beside the alchemist\'s, which stay as they are',
    `insert into aotd.config (key, value) values ('consumable_use', ${q(JSON.stringify({ meal }))}::jsonb)`,
    'on conflict (key) do update set value = aotd.config.value || excluded.value;',
    END].join('\n');
}
export function checkFishing(write = false) {
  const src = fs.readFileSync(FISHING_MIGRATION, 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < 0) throw Error('fishing and cooking markers missing');
  const next = src.slice(0, a) + fishingBlock() + src.slice(b + END.length);
  if (next === src) return false;
  if (!write) throw Error('The fishing and cooking data in the migration differ from js/items.js: run node aisle-of-the-damned/tools/gen-fishing-cooking.mjs');
  fs.writeFileSync(FISHING_MIGRATION, next);
  return true;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const wrote = checkFishing(!process.argv.includes('--check'));
  const { defs, recipes } = fishingRows();
  console.log(`${wrote ? 'Wrote' : 'Matches'}: ${defs.length} item defs, ${recipes.length} cooking recipes`);
}

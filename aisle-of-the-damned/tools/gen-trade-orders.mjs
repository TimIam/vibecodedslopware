#!/usr/bin/env node
// Writes the data block of supabase/migrations/20261221160000_aotd_trade_orders.sql from js/items.js: the Trade Stock
// suppliers sell (use 'stock'), the Trade Order crates (use 'trade') and their recipes, except cooking's, which came
// later (tools/gen-fishing-cooking.mjs), and the wool blanket (tools/gen-farming.mjs). tools/backend-trade.mjs fails
// when the block is stale.
//   node aisle-of-the-damned/tools/gen-trade-orders.mjs          rewrite the block
//   node aisle-of-the-damned/tools/gen-trade-orders.mjs --check  exit 1 if it differs
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import { isFarming, isFarmingRecipe } from './gen-farming.mjs';

export const TRADE_MIGRATION = fileURLToPath(new URL('../../supabase/migrations/20261221160000_aotd_trade_orders.sql', import.meta.url));
const BEGIN = '-- BEGIN GENERATED TRADE ORDERS', END = '-- END GENERATED TRADE ORDERS';
const q = s => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);

export function tradeRows() {
  const defs = Object.values(I.MATERIALS).filter(m => m.use === 'stock' || (m.use === 'trade' && !m.id.startsWith('trade_cooking_') && !isFarming(m)))
    .map(m => [m.id, m.name, 'material', m.fair, m.tier, m.source, m.use, I.STACK_MAX.mat]);
  const recipes = I.RECIPES.filter(r => r.trade && !I.isCooking(r) && !isFarmingRecipe(r)).map(r => [r.id, r.profession, r.name, r.level, r.reqSkill, 'trade', null, r.output.id,
    JSON.stringify(r.mats), r.yields || 1, r.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0)]);
  return { defs, recipes };
}
export function tradeBlock() {
  const { defs, recipes } = tradeRows();
  return [BEGIN,
    'insert into aotd.item_defs (id, name, kind, fair, tier, source, use, max_qty) values',
    defs.map(([id, n, k, f, t, s, u, mx]) => `  (${q(id)}, ${q(n)}, ${q(k)}, ${f}, ${t}, ${q(s)}, ${q(u)}, ${mx})`).join(',\n'),
    'on conflict (id) do update set name = excluded.name, kind = excluded.kind, fair = excluded.fair, tier = excluded.tier,',
    '  source = excluded.source, use = excluded.use, max_qty = excluded.max_qty;',
    'insert into aotd.recipes (id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost) values',
    recipes.map(([id, p, n, l, rs, k, b, o, m, y, c]) => `  (${q(id)}, ${q(p)}, ${q(n)}, ${l}, ${rs}, ${q(k)}, ${q(b)}, ${q(o)}, ${q(m)}::jsonb, ${y}, ${c})`).join(',\n'),
    'on conflict (id) do update set profession = excluded.profession, name = excluded.name, level = excluded.level, req_skill = excluded.req_skill,',
    '  output_kind = excluded.output_kind, output_base = excluded.output_base, output_id = excluded.output_id, mats = excluded.mats,',
    '  yields = excluded.yields, mat_cost = excluded.mat_cost;',
    END].join('\n');
}
export function checkTrade(write = false) {
  const src = fs.readFileSync(TRADE_MIGRATION, 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf(BEGIN), b = src.indexOf(END);
  if (a < 0 || b < 0) throw Error('trade-order markers missing');
  const next = src.slice(0, a) + tradeBlock() + src.slice(b + END.length);
  if (next === src) return false;
  if (!write) throw Error('The Trade Orders in the migration differ from js/items.js: run node aisle-of-the-damned/tools/gen-trade-orders.mjs');
  fs.writeFileSync(TRADE_MIGRATION, next);
  return true;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const wrote = checkTrade(!process.argv.includes('--check'));
  const { defs, recipes } = tradeRows();
  console.log(`${wrote ? 'Wrote' : 'Matches'}: ${defs.length} item defs, ${recipes.length} trade recipes`);
}

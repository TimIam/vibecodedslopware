// Trade Orders checks, run by tools/backend-check.mjs (section 9). Static: 20261221160000_aotd_trade_orders.sql's
// data block is js/items.js (tools/gen-trade-orders.mjs), its config is TRADE.secs, and the offline server (js/net.js)
// plays the same rules. With PGlite: every migration in order, then a weaponsmith buys Trade Stock and flux, fills an
// order, is held to one per trade_secs, and sells the crate to a vendor for a profit.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as I from '../js/items.js';
import * as N from '../js/net.js';
import { isFarming, isFarmingRecipe } from './gen-farming.mjs';
import { checkTrade, TRADE_MIGRATION } from './gen-trade-orders.mjs';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkTradeOrders({ ok, eq, PGlite }) {
  let stale = null; try { checkTrade(false); } catch (e) { stale = e.message; }
  eq(stale, null, 'the Trade Orders block is js/items.js (tools/gen-trade-orders.mjs)');
  const text = fs.readFileSync(TRADE_MIGRATION, 'utf8'), code = text.replace(/--[^\n]*/g, '');
  eq(Number(code.match(/\('trade_secs', '([^']*)'::jsonb\)/)?.[1]), I.TRADE.secs, 'config trade_secs is items.js TRADE.secs');
  eq(N.RULES.tradeSecs, I.TRADE.secs, 'js/net.js RULES.tradeSecs is items.js TRADE.secs');
  ok(!/create function /.test(code) && !/create table aotd\.(?!trade_clock)/.test(code.replace(/create table if not exists/g, '')), 'trade orders: create or replace / if not exists only');
  ok(/alter table aotd\.trade_clock enable row level security/.test(code) && /revoke all on aotd\.trade_clock/.test(code), 'trade_clock has RLS and no grants');
  const trade = I.RECIPES.filter(r => r.trade && !I.isCooking(r) && !isFarmingRecipe(r));   // cooking's: tools/backend-fishing.mjs, the wool blanket: backend-farming.mjs
  eq(trade.length, I.PRIMARY.length * I.RECIPE_LEVELS.length, 'a Trade Order for every primary profession at every recipe level');
  ok(trade.every(r => I.tradeProfit(r) >= 1 && r.mats.every(m => I.MATERIALS[m.id].source === 'vendor')), 'every Trade Order is all vendor stock and pays at least 1g over it');
  ok(trade.every(r => N.vendorValue({ kind: 'material', def: r.output.id, qty: 1 }) === I.MATERIALS[r.output.id].fair), 'offline: a crate sells to a vendor at its full price');
  ok(N.vendorValue({ kind: 'material', def: 'bargain_stock', qty: 10 }) < 10 * I.MATERIALS.bargain_stock.fair, 'offline: stock itself pawns at vendor_rate (no loop without crafting)');
  if (!PGlite) return;

  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) {
    await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
    if (f === path.basename(TRADE_MIGRATION)) await db.exec(text);     // safe to run again (before Cooking widens the output_kind check)
  }
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = 'e5555555-5555-5555-5555-555555555555';
  await db.query('insert into auth.users values ($1)', [U]);
  const as = async (q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(`select aotd.join_server('pve')`)).server.id;
  const A = (await as(`select aotd.create_character($1, 'Trader', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  await as(`select aotd.learn_profession($1, 'weaponsmith')`, [A]);
  await db.exec(`update aotd.characters set gold = 1000 where id = '${A}'`);
  const rec = I.RECIPE['weaponsmith:trade:1'], crate = I.MATERIALS[rec.output.id];
  for (const m of rec.mats) await as(`select aotd.buy_supplies($1, $2, $3)`, [A, m.id, m.qty * 2]);
  const g0 = Number(await one(`select gold from aotd.characters where id = $1`, [A]));
  eq(g0, 1000 - 2 * rec.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0), 'pg: suppliers sell Trade Stock and flux at fair price');
  const c1 = await as(`select aotd.craft_item($1, $2)`, [A, rec.id]);
  eq([c1.item?.def, c1.item?.qty], [crate.id, 1], 'pg: a Trade Order makes its crate');
  eq((await as(`select aotd.craft_item($1, $2)`, [A, rec.id])).code, 'PT429', 'pg: one order per trade_secs');
  const sold = await as(`select aotd.sell_to_vendor($1, $2)`, [A, c1.item.id]);
  eq(sold.paid, crate.fair, 'pg: a vendor pays a crate its full price');
  eq(sold.paid - rec.mats.reduce((s, m) => s + I.MATERIALS[m.id].fair * m.qty, 0), I.tradeProfit(rec), 'pg: ... which is items.js tradeProfit over its stock');
  const lint = await as(`select aotd.claim_loot($1, $2::jsonb)`, [A, JSON.stringify([{ kind: 'material', id: crate.id, qty: 1 }])]);
  eq(lint.items?.length, 0, 'pg: claim_loot will not mint a crate');
}

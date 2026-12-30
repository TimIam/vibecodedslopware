// Massive world and property checks, run by tools/backend-check.mjs (section 6). Static checks on the two
// massive-world migrations, then (with PGlite) every migration in order on a real Postgres, and the property
// RPCs played as players: buy, rent, settle, eviction, notice, tax, NPC income, sale, listings, repossession,
// moving a store, the old-size conversion, bounds at 640 and float8 precision.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIELD_HALF, TOWN_HALF, PLAZA_R, LEGACY } from '../js/scale.js';
import { PROPERTY, ECON } from '../js/economy.js';
import { worldRows, checkTerrain } from './gen-field-terrain.mjs';
import { TIERS, TIER_ORDER, floorFor, buildCity, CITY_IDS } from '../js/city.js';
import { MAX_FIXTURES, starterLayout, layoutShift } from '../js/shop.js';
import { FIXTURE_KINDS, NET_KIND } from '../js/net.js';
import { FIXTURES } from '../js/data.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const WORLD_MIGRATIONS = ['20261221090000_aotd_massive_world.sql', '20261221090100_aotd_world_data.sql', '20261221100000_aotd_bigger_interiors.sql',
  '20261221110000_aotd_price_floors_and_fixtures.sql', '20261221120000_aotd_shelf_slots.sql'];
// Migrations after the massive world, each with its own checks (Mycology: tools/backend-mycology.mjs).
export const LATER_MIGRATIONS = ['20261221130000_aotd_mycology.sql', '20261221140000_aotd_cart.sql', '20261221150000_aotd_xp_mult.sql', '20261221160000_aotd_trade_orders.sql', '20261221170000_aotd_corpse_run.sql', '20261221180000_aotd_starter_home.sql', '20261221190000_aotd_water.sql', '20261221200000_aotd_fishing_cooking.sql', '20261221210000_aotd_town_merchants.sql', '20261222165055_aotd_delete_character.sql', '20261222170714_aotd_field_stealth.sql', '20261222190000_aotd_social.sql', '20261224120000_aotd_delete_landlord.sql', '20261224180000_aotd_farming.sql', '20261225090000_aotd_quest_xp.sql', '20261225120000_aotd_buy_back.sql', '20261225130000_aotd_shoplifter_variants.sql', '20261225140000_aotd_swimming.sql', '20261225160000_aotd_destroy_item.sql', '20261225170000_aotd_zone_quests.sql', '20261225190000_aotd_horses.sql', '20261225200000_aotd_body_look.sql', '20261225210000_aotd_quest_xp_x10.sql', '20261225220000_aotd_sweet_dreams.sql', '20261225230000_aotd_cliffs.sql', '20261226010000_aotd_cliffs_home_regions.sql', '20261226020000_aotd_cliffs_far_regions.sql', '20261226030000_aotd_opening_trade.sql', '20261226040000_aotd_gather_xp.sql', '20261226050000_aotd_keep_drops.sql', '20261226060000_aotd_cliff_leaps.sql', '20261226070000_aotd_raise.sql', '20261227120000_aotd_agent_servers.sql', '20261227140000_aotd_trade.sql', '20261229120000_aotd_siege.sql', '20261229120100_aotd_siege_world.sql', '20261229120200_aotd_siege_goods.sql', '20261229170000_aotd_bag.sql', '20261229200000_aotd_bouncer_levels.sql',
  '20261229210000_aotd_commissions.sql', '20261230120000_aotd_raise_again.sql', '20261230150000_aotd_trade_dungeon.sql', '20261230200000_aotd_ghost_flight.sql'];
// What the server's open_store / fit_layout should do to a layout on a floor of [w, h] (js/shop.js layoutShift):
// the fixtures that stay (moved) and the ones that come down, with the gold they refund.
const dimsOf = f => { const k = FIXTURE_KINDS[f.kind], t = f.rot === 90 || f.rot === 270; return [t ? k.h : k.w, t ? k.w : k.h]; };
export function expectFit(fixtures, [w, h]) {
  const [dx, dy] = layoutShift(fixtures.map(f => { const [fw, fh] = dimsOf(f); return { x: f.x, z: f.y, w: fw, d: fh }; }), [w, h]);
  const kept = [], out = [];
  for (const f of fixtures) { const [fw, fh] = dimsOf(f), x = f.x + dx, y = f.y + dy; (x >= 0 && y >= 0 && x + fw <= w && y + fh <= h ? kept : out).push({ ...f, x, y }); }
  return { kept, out, refund: out.reduce((n, f) => n + FIXTURE_KINDS[f.kind].cost, 0), shift: [dx, dy] };
}
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkWorld({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = WORLD_MIGRATIONS.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const code = fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[0]), 'utf8').replace(/--[^\n]*/g, '');
  const later = LATER_MIGRATIONS.length ? allFiles().slice(-LATER_MIGRATIONS.length) : [];
  ok(allFiles().slice(-(WORLD_MIGRATIONS.length + LATER_MIGRATIONS.length), allFiles().length - LATER_MIGRATIONS.length).join() === WORLD_MIGRATIONS.join() && later.join() === LATER_MIGRATIONS.join(),
    'the massive-world migrations are the five before the later ones (' + LATER_MIGRATIONS.join(', ') + ')');
  const fns = [...code.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
    .map(m => ({ name: m[1], args: m[2], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
  ok(fns.length > 50, `massive world: ${fns.length} functions`);
  for (const f of fns) ok(/set search_path = ''/.test(f.head), `${f.name} pins search_path`);
  ok(fns.every(f => !/\breal\b/.test(f.args)), 'no function of the massive world takes a float4 position');
  const RPCS = ['list_properties', 'buy_property', 'sell_property', 'list_property_for_sale', 'buy_listed_property', 'set_property_mode',
    'rent_property', 'leave_property', 'give_notice', 'claim_starter_stall', 'settle_properties', 'settle_shop'];
  for (const r of RPCS) {
    const f = fns.find(x => x.name === 'aotd.' + r);
    ok(f && /security definer/.test(f.head), `${r} is security definer`);
    ok(f && (/aotd\.mine\(/.test(f.body) || /aotd\.on_server\(/.test(f.body) || /aotd\.settle_properties\(/.test(f.body)), `${r} checks the caller`);
  }
  const grants = [...code.matchAll(/grant execute on function([\s\S]*?)to authenticated/g)].map(m => [...m[1].matchAll(/aotd\.(\w+)\(/g)].map(x => x[1])).flat();
  eq(grants.sort(), [...RPCS, 'heartbeat', 'field_path', 'field_move', 'field_heartbeat'].sort(), 'massive world grants players exactly the property and movement RPCs');
  ok(/revoke execute on all functions in schema aotd from public, anon;/.test(code), 'massive world takes PUBLIC execute back');
  ok(!/to anon/.test(code.replace(/from public, anon/g, '')), 'massive world grants nothing to anon');
  for (const t of [...code.matchAll(/create table (aotd\.\w+)/g)].map(m => m[1]))
    ok(code.includes(`alter table ${t} enable row level security;`) && new RegExp(`revoke all on [^;]*${t.replace('.', '\\.')}[ ,;]`).test(code), `${t} has RLS and no direct grants`);
  ok(!/grant (insert|update|delete|select|all)[^;]*to authenticated/.test(code), 'massive world grants no table access');
  const body = n => fns.find(f => f.name === 'aotd.' + n)?.body || '';
  ok(/for update/.test(body('lock_props')) && /order by prop_id/.test(body('lock_props')) && /order by id for update/.test(body('lock_chars')),
    'buildings lock by prop_id, characters by id');
  for (const r of ['buy_property', 'sell_property', 'buy_listed_property', 'set_property_mode', 'rent_property', 'give_notice', 'list_property_for_sale'])
    ok(/aotd\.prop_begin\(/.test(body(r)), `${r} locks and settles the building first`);
  ok(/aotd\.lock_props\(/.test(body('prop_begin')) && /aotd\.lock_owners\(/.test(body('prop_begin')) && /aotd\.lock_props\(/.test(body('settle_properties')), 'prop_begin and settle_properties lock buildings, then houses and characters');
  ok(/v_c\.gold < v_price/.test(body('buy_property')) && /v_c\.gold < v_p\.asking_price/.test(body('buy_listed_property')) && /v_c\.gold < v_rent/.test(body('rent_property')), 'every purchase checks the gold first');
  ok(/p_price is distinct from v_p\.asking_price/.test(body('buy_listed_property')) && /p_rent <> v_rent/.test(body('rent_property')), 'a price or rent that changed is refused');
  ok(/property_id is not null for update/.test(body('my_house')) && /you have no store yet/.test(body('my_house')), 'my_house: only an open store, and a clear message');
  ok(!/insert into aotd\.houses/.test(body('create_character')), 'create_character makes no house');
  // sizes mirror js/scale.js
  eq(code.match(/when z = 'town' then array\[(\d+), (\d+)\]/)?.slice(1).map(Number), TOWN_HALF, 'zone_bounds(town) is scale.js TOWN_HALF');
  eq(Number(code.match(/when aotd\.is_field\(z\) then array\[(\d+), (\d+)\]/)?.[1]), FIELD_HALF, 'zone_bounds(field) is scale.js FIELD_HALF');
  eq(Number(code.match(/function aotd\.plaza_r\(\)[^$]*\$\$ select (\d+)::float8/)?.[1]), PLAZA_R, 'plaza_r is scale.js PLAZA_R');
  eq(Number(code.match(/function aotd\.legacy_field_half\(\)[\s\S]*?select (\d+)::float8/)?.[1]), LEGACY.fieldHalf, 'legacy_field_half is scale.js LEGACY.fieldHalf');
  ok(!/\b(abs\([a-z_.]+\)\s*[<>]=?\s*(30|60|26)\b|> 121|<=121)/.test(code), 'no old size literal (60, 30/26, 121) left in the massive-world SQL');
  const rules = JSON.parse(code.match(/values \('property',\s*'([^']+)'::jsonb\)/)[1]);
  eq([rules.shop_day, rules.tax, rules.npc_share, rules.sell_back, rules.evict_after, rules.notice_days, rules.max_owned],
    [ECON.daySecs, PROPERTY.tax, PROPERTY.npcRent, PROPERTY.sellBack, PROPERTY.evictDays, PROPERTY.noticeDays, PROPERTY.maxOwned], 'property rules are economy.js PROPERTY');
  // Property money settles per real day at three times the per-shop-day amounts, at most 7 days at once (lead, 2026-12-20).
  eq([rules.property_day, rules.day_mult, rules.max_catchup], [PROPERTY.realDaySecs ?? 86400, PROPERTY.dayMult ?? 3, PROPERTY.maxCatchupDays ?? 7], 'property days: 86,400 s, x3, at most 7 at once');
  let drift = null;
  try { await checkTerrain(); } catch (e) { drift = e.message; }
  eq(drift, null, 'the generated world block is current (tools/gen-field-terrain.mjs)');
  const rows = await worldRows();
  eq(rules.starter_days, PROPERTY.starterDays ?? 7, 'starter stall days are economy.js PROPERTY.starterDays');
  ok(/on conflict \(character_id\) do nothing/.test(body('claim_starter_stall')) && /for update of p skip locked/.test(body('claim_starter_stall')),
    'claim_starter_stall: the claim row guards once-only, the stall row is locked');
  ok(rows.plots.some(p => p[1] === 'brindlemarket' && p[4] === 'market' && p[5] === 'stall'), 'Brindlemarket has Market Square stalls');
  ok(rows.plots.every(p => { const t = PROPERTY.tiers[p[5]]; return t && p[6] > 0 && p[7] > 0; }), 'every plot has a known tier, a price and a rent');
  ok(text.includes('-- BEGIN GENERATED WORLD') && /select aotd\.massive_world_convert\(\);/.test(text), 'the data migration runs the one-time conversion after the plots');
  // bigger interiors (20261221100000): the fixture cap from shop.js (its floors by tier were replaced by 110000's)
  const bigger = fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[2]), 'utf8');
  // floors by price, the starter, fixture prices, layouts (20261221110000)
  const priced = fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[3]), 'utf8'), pricedCode = priced.replace(/--[^\n]*/g, '');
  const floorList = [...pricedCode.matchAll(/\('(stall|small|medium|large|grand)', (\d+), (\d+), (\d+)\)/g)].map(m => ({ tier: m[1], price: +m[2], grid: [+m[3], +m[4]] }));
  ok(floorList.length > 20 && floorList.every(f => f.grid.join() === floorFor(f.tier, f.price).join()), `price floors: the migration's ${floorList.length} floors are city.js floorFor`);
  const allPlots = CITY_IDS.flatMap(id => buildCity(id).plots);
  ok(allPlots.every(p => floorList.some(f => f.tier === p.tier && f.price === p.price)), 'price floors: the list covers every plot\'s tier and price');
  ok(rows.plots.every(p => [p[8], p[9]].join() === floorFor(p[5], p[6]).join()), 'price floors: every generated plot (aotd.city_plots data) has floorFor(tier, price)');
  const bySale = [...rows.plots].sort((a, b) => a[6] - b[6]);
  ok(bySale.every((p, i) => !i || p[6] === bySale[i - 1][6] || (p[8] >= bySale[i - 1][8] && p[9] >= bySale[i - 1][9] && p[8] * p[9] > bySale[i - 1][8] * bySale[i - 1][9])), 'price floors: a pricier building always has a bigger floor, never a smaller side');
  const kindCost = Object.fromEntries([...pricedCode.match(/update aotd\.fixture_kinds[\s\S]*?;/)[0].matchAll(/\('(\w+)', (\d+)\)/g)].map(m => [m[1], +m[2]]));
  eq(kindCost, Object.fromEntries(Object.entries(FIXTURE_KINDS).map(([k, v]) => [k, v.cost])), 'fixture prices: the migration\'s are js/net.js FIXTURE_KINDS');
  eq(Object.fromEntries(Object.entries(NET_KIND).map(([t, k]) => [t, kindCost[k]])), Object.fromEntries(Object.keys(NET_KIND).map(t => [t, FIXTURES[t].cost])), 'fixture prices: the server charges what js/data.js FIXTURES says (client == server)');
  const starterSql = pricedCode.match(/values \(v_h\.id, 'shelf', greatest\(1, v_k\.grid_w \/ 2 - (\d+)\), v_k\.grid_h - (\d+), 0\),\s*\(v_h\.id, 'checkout', least\(v_k\.grid_w - (\d+), v_k\.grid_w \/ 2 \+ (\d+)\), v_k\.grid_h - (\d+), 0\);/);
  ok(!!starterSql, 'starter: open_store makes exactly a shelf and a checkout');
  if (starterSql) {
    const [a, b, c, d, e] = starterSql.slice(1).map(Number);
    const sqlStarter = ([w, h]) => [{ type: 'fix_shelf', x: Math.max(1, Math.floor(w / 2) - a), z: h - b, rot: 0 }, { type: 'fix_checkout', x: Math.min(w - c, Math.floor(w / 2) + d), z: h - e, rot: 0 }];
    ok(allPlots.every(p => JSON.stringify(sqlStarter(p.grid)) === JSON.stringify(starterLayout(p.grid))), 'starter: the server puts them where js/shop.js starterLayout does, on every floor');
  }
  ok(/aotd\.fit_layout\(v_h\.id, v_w, v_d\)/.test(pricedCode) && /revoke all on function aotd\.fit_layout\(bigint, int, int\) from public, anon, authenticated;/.test(pricedCode), 'layouts: open_store moves layouts with fit_layout, which no player can call');
  ok(!/create function /.test(pricedCode) && /set search_path = ''/.test(pricedCode.match(/function aotd\.fit_layout[\s\S]*?\$\$/)[0]), 'price floors: create or replace only (safe to run again), search_path pinned');
  eq(Number(bigger.match(/from aotd\.fixtures where house_id = v_h\.id\) >= (\d+) then/)?.[1]), MAX_FIXTURES, 'bigger interiors: place_fixture caps a store at shop.js MAX_FIXTURES');
  ok(/function aotd\.place_fixture[^$]*security definer set search_path = ''/.test(bigger) && /aotd\.my_house\(p_character\)/.test(bigger) && /aotd\.mine\(p_character, true\)/.test(bigger), 'bigger interiors: place_fixture still checks the caller and pins search_path');
  ok(/between 8 and 64/.test(code) && !/grid_[wh] between 8 and 32/.test(code), 'bigger interiors: a fresh install takes grids up to 64');
  ok(TIER_ORDER.every(t => TIERS[t].grid[0] <= 64 && TIERS[t].grid[1] <= 64), 'bigger interiors: every floor is within the checks');
  if (!PGlite) return;

  // ---- real Postgres: every migration, then the property RPCs ---------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const nPlots = Number(await one('select count(*) from aotd.city_plots'));
  eq(nPlots, rows.plots.length, 'pg: every generated plot is in the catalog');
  const nServers = Number(await one('select count(*) from aotd.servers'));
  eq(Number(await one('select count(*) from aotd.properties')), nPlots * nServers, 'pg: every server has every plot');
  await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[1]), 'utf8'));
  eq([Number(await one('select count(*) from aotd.properties')), (await one('select aotd.massive_world_convert()')).skipped],
    [nPlots * nServers, true], 'pg: the data migration is safe to run again (the conversion runs once)');
  // sizes and precision
  eq(await one(`select array[aotd.open_field('furrowfield', $1, 0), aotd.open_field('furrowfield', $2, 0),
    aotd.open_field('furrowfield', $3, 0), aotd.open_field('furrowfield', $4, 0), aotd.open_field('middling_wood', $3, 0),
    aotd.open_field('millbrook_downs', 1, 0), aotd.in_bounds('town', $5, $6), aotd.in_bounds('town', $5, $7)]`,
    [FIELD_HALF - 0.5, FIELD_HALF + 0.5, PLAZA_R - 0.1, PLAZA_R + 0.1, TOWN_HALF[0], TOWN_HALF[1], TOWN_HALF[1] + 0.01]),
    [true, false, false, true, false, true, true, false], 'pg: open field to 640, safe plaza r 24 (capitals and the Middling Wood), town 300 x 240');
  eq(await one(`select string_agg(data_type, ',' order by column_name) from information_schema.columns
    where table_schema = 'aotd' and ((table_name in ('characters', 'corpses') and column_name like 'pos_%') or (table_name = 'field_motion' and column_name in ('x', 'z')))`),
    Array(8).fill('double precision').join(), 'pg: positions are double precision');

  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222', 'c3333333-3333-3333-3333-333333333333',
    'd4444444-4444-4444-4444-444444444444', 'e5555555-5555-5555-5555-555555555555'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const gold = async c => Number(await one('select gold from aotd.characters where id = $1', [c]));
  const setGold = (c, g) => db.query('update aotd.characters set gold = $2 where id = $1', [c, g]);
  const backdate = (prop, days) => db.query(`update aotd.properties set settled_at = settled_at - make_interval(secs => $2 * ${DAY}) where prop_id = $1`, [prop, days]);
  const prop = async (u, id) => (await as(u, 'select aotd.list_properties($1, null)', [srv])).properties.find(p => p.id === id);
  const j = await as(U[0], `select aotd.join_server('pvp')`);
  const srv = j.server.id;
  const DAY = rules.property_day, M = rules.day_mult;
  for (const u of U.slice(1, 4)) await as(u, `select aotd.join_server('pvp')`);
  const mk = async (u, name) => (await as(u, `select aotd.create_character($1, $2, 'hearthfolk', 'bouncer')`, [srv, name])).character.id;
  const A = await mk(U[0], 'Alice'), B = await mk(U[1], 'Bob'), C = await mk(U[2], 'Carol'), D = await mk(U[3], 'Dan');
  const L = await as(U[0], 'select aotd.load_character($1)', [A]);
  eq([L.house, L.property, L.properties], [null, null, []], 'pg: a new character has no house, no building');
  eq((await as(U[0], `select aotd.place_fixture($1, 'shelf', 0, 0, 0)`, [A])).ERR, 'you have no store yet', 'pg: store RPCs say "you have no store yet"');
  eq((await as(U[0], `select aotd.settle_shop($1, '{}')`, [A])).code, 'PT404', 'pg: settle_shop without a store is PT404');
  const s0 = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([s0.days, s0.tax, s0.evicted], [0, 0, []], 'pg: settle_properties works with no store');
  const listed = await as(U[0], `select aotd.list_properties($1, 'brindlemarket')`, [srv]);
  eq(listed.properties.length, rows.plots.filter(p => p[1] === 'brindlemarket').length, 'pg: list_properties returns every Brindlemarket building in one call');
  ok(listed.properties.every(p => p.mode === 'city' && p.for_sale && p.for_rent && p.owner_id === null && p.zone === 'town'), 'pg: every building starts with the city, for sale and to let');
  eq(listed.rules.max_owned, PROPERTY.maxOwned, 'pg: list_properties carries the rules');
  eq((await as(U[4], `select aotd.list_properties($1, null)`, [srv])).code, 'PT403', 'pg: list_properties needs the server');
  // pick buildings
  const plots = rows.plots.filter(p => p[1] === 'brindlemarket').map(p => ({ id: p[0], tier: p[5], price: p[6], rent: p[7], gw: p[8], gh: p[9] }));
  const small = plots.filter(p => p.tier === 'small').sort((a, b) => a.price - b.price);
  const stall = plots.filter(p => p.tier === 'stall').sort((a, b) => a.price - b.price);
  const [P, Q, R] = small, S = stall[0], X = small[3];
  const tax = p => Math.max(1, Math.round(p.price * PROPERTY.tax * M)), npc = p => Math.round(p.rent * PROPERTY.npcRent * M), rd = p => p.rent * M;

  // buying with too little gold, renting
  const g0 = await gold(A);
  eq((await as(U[0], 'select aotd.buy_property($1, $2)', [A, P.id])).code, 'PT402', 'pg: buying with too little gold fails');
  eq(await gold(A), g0, 'pg: and takes no gold');
  eq((await as(U[0], 'select aotd.buy_property($1, $2)', [A, 'brindle_nope'])).ERR, 'no such building', 'pg: unknown building');
  eq((await as(U[0], 'select aotd.rent_property($1, $2)', [A, P.id])).code, 'PT402', 'pg: renting with too little gold fails');
  const G1 = 10 * rd(P);
  await setGold(A, G1);
  eq((await as(U[0], 'select aotd.rent_property($1, $2, $3)', [A, P.id, P.rent + 1])).ERR, 'the rent changed', 'pg: a rent that changed is refused');
  const rent = await as(U[0], 'select aotd.rent_property($1, $2, $3)', [A, P.id, P.rent]);
  eq([rent.paid, rent.gold, rent.property.mine, rent.property.occupant, rent.store?.grid], [rd(P), G1 - rd(P), 'tenant', 'tenant', [P.gw, P.gh]], 'pg: rent from the city: the first real day (3 x rent_day) paid, the store opens at the building\'s grid');
  eq(rent.store.fixtures.map(f => [f.kind, f.x, f.y, f.rot]), starterLayout([P.gw, P.gh]).map(f => [NET_KIND[f.type], f.x, f.z, f.rot]), 'pg: a first store comes with one shelf and a checkout, by the door (shop.js starterLayout), nothing else');
  eq((await as(U[1], 'select aotd.rent_property($1, $2)', [B, P.id])).ERR, 'that building is not for rent', 'pg: a let building is not for rent');
  eq((await as(U[1], 'select aotd.buy_property($1, $2)', [B, P.id])).ERR, 'that building is not for sale', 'pg: nor for sale while a tenant is in');
  eq((await as(U[1], 'select aotd.buy_property($1, $2)', [A, P.id])).code, 'PT403', 'pg: nobody acts for another player\'s character');
  const sh = await as(U[0], `select aotd.settle_shop($1, '{}')`, [A]);
  ok(sh.property && sh.property.days === 0 && 'income' in sh, 'pg: settle_shop settles the building and the store');
  // rent: the first day is prepaid, then paid each shop day, three unpaid days evict
  await setGold(A, 2 * rd(P));
  await backdate(P.id, 1);
  eq([(await as(U[0], 'select aotd.settle_properties($1)', [A])).rent_paid, await gold(A)], [0, 2 * rd(P)], 'pg: the first day was paid up front');
  await backdate(P.id, 2);
  eq([(await as(U[0], 'select aotd.settle_properties($1)', [A])).rent_paid, await gold(A)], [2 * rd(P), 0], 'pg: two real days of rent at 3 x rent_day');
  await backdate(P.id, 2);
  eq((await prop(U[0], P.id)).unpaid_days, 0, 'pg: nothing is charged before a settle');
  const ev0 = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([ev0.rent_paid, (await prop(U[0], P.id)).unpaid_days, ev0.evicted], [0, 2, []], 'pg: two unpaid days are owed');
  await backdate(P.id, 1);
  const ev = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq(ev.evicted, [P.id], 'pg: the third unpaid day evicts the tenant');
  const La = await as(U[0], 'select aotd.load_character($1)', [A]);
  ok(La.house === null && La.closed_store?.fixtures.length === 2 && La.property === null, 'pg: an evicted store is closed, its fixtures kept');
  eq([La.closed_store.reason, La.closed_store.property_id, typeof La.closed_store.message, !!La.closed_store.at], ['evicted', P.id, 'string', true], 'pg: closed_store says why, where and when');
  const pP = await prop(U[1], P.id);
  ok(pP.for_rent && pP.for_sale && pP.occupant === null, 'pg: the building is the city\'s again');
  eq((await as(U[1], 'select aotd.list_shop($1)', [La.closed_store.id])).ERR, 'that store is closed', 'pg: a closed store cannot be visited');
  // buying: the closed store reopens in the building
  const G2 = 1000000;
  await setGold(A, G2);
  const buy = await as(U[0], 'select aotd.buy_property($1, $2)', [A, P.id]);
  eq([buy.property.mode, buy.property.mine, buy.store?.id, buy.gold], ['owner', 'owner', La.closed_store.id, G2 - P.price], 'pg: bought at its price; the closed store reopens there (mode owner)');
  eq((await as(U[1], 'select aotd.buy_property($1, $2)', [B, P.id])).ERR, 'that building is not for sale', 'pg: the second buyer of a building is refused');
  eq(await one('select count(*)::int from aotd.properties where prop_id = $1 and owner_id is not null', [P.id]), 1, 'pg: one owner');
  ok((await as(U[1], 'select aotd.list_houses($1)', [srv])).some(h => h.id === La.closed_store.id && h.property === P.id && h.door.length === 2), 'pg: list_houses shows the open store with its building');
  // tax
  await backdate(P.id, 3);
  const t3 = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([t3.tax, await gold(A)], [3 * tax(P), G2 - P.price - 3 * tax(P)], 'pg: property tax price × 0.002 × 3 per real day');
  // a second building, let to an NPC
  let gA = await gold(A);
  const b2 = await as(U[0], 'select aotd.buy_property($1, $2)', [A, Q.id]);
  eq([b2.property.mode, b2.gold], ['empty', gA - Q.price], 'pg: a second building stands empty (the store stays where it is)');
  eq((await as(U[0], `select aotd.set_property_mode($1, $2, 'npc')`, [A, P.id])).ERR, 'move your store out first', 'pg: the building your store is in cannot be let');
  const n1 = await as(U[0], `select aotd.set_property_mode($1, $2, 'npc')`, [A, Q.id]);
  ok(n1.property.mode === 'npc' && n1.property.npc_name && n1.property.occupant === 'npc', 'pg: an NPC merchant moves in');
  gA = await gold(A);
  await backdate(Q.id, 2);
  const n2 = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([n2.npc_income, n2.tax, await gold(A)], [2 * npc(Q), 2 * tax(Q), gA + 2 * npc(Q) - 2 * tax(Q)], 'pg: the NPC pays rent_day × 0.7 × 3 a real day, the owner pays the tax');
  // let to a player
  eq((await as(U[0], `select aotd.set_property_mode($1, $2, 'player_rent', 0)`, [A, Q.id])).code, 'PT400', 'pg: a rent must be positive');
  eq((await as(U[0], `select aotd.set_property_mode($1, $2, 'castle')`, [A, Q.id])).ERR, 'unknown mode', 'pg: unknown modes are refused');
  await as(U[0], `select aotd.set_property_mode($1, $2, 'player_rent', 40)`, [A, Q.id]);
  eq((await prop(U[1], Q.id)).rent, 40, 'pg: listed at its asking rent');
  gA = await gold(A);
  await setGold(B, 3 * 40 + 10);
  const br = await as(U[1], 'select aotd.rent_property($1, $2, 40)', [B, Q.id]);
  eq([br.paid, br.gold, await gold(A), br.property.occupant_name, br.property.rent_per_day], [120, 10, gA + 120, 'Bob', 120], 'pg: a player rents from a player; the first day goes to the owner');
  eq((await as(U[0], `select aotd.set_property_mode($1, $2, 'owner')`, [A, Q.id])).ERR, 'give your tenant notice first', 'pg: a sitting tenant needs notice first');
  eq((await as(U[0], `select aotd.set_property_mode($1, $2, 'player_rent', 90)`, [A, Q.id])).ERR, 'give your tenant notice first', 'pg: and so does a new rent');
  await backdate(Q.id, 2);
  gA = await gold(A);
  const r2 = await as(U[1], 'select aotd.settle_properties($1)', [B]);
  eq([r2.rent_paid, await gold(B), (await prop(U[1], Q.id)).unpaid_days, await gold(A)], [0, 10, 1, gA - 2 * tax(Q)],
    'pg: the tenant\'s settle also settles the owner (tax), and Bob cannot pay day two');
  await setGold(B, 300);
  await backdate(Q.id, 1);
  gA = await gold(A);
  const r3 = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([r3.rent_income, await gold(B), (await prop(U[1], Q.id)).unpaid_days], [120, 180, 0], 'pg: the owner\'s settle collects rent from an offline tenant');
  const gn = await as(U[0], 'select aotd.give_notice($1, $2)', [A, Q.id]);
  ok(gn.property.notice_at && gn.property.evict_at, 'pg: notice given');
  eq((await as(U[0], 'select aotd.give_notice($1, $2)', [A, Q.id])).ERR, 'your tenant already has notice', 'pg: once');
  eq((await as(U[1], 'select aotd.give_notice($1, $2)', [B, Q.id])).code, 'PT403', 'pg: only the owner gives notice');
  await db.query(`update aotd.properties set notice_at = notice_at - interval '${2 * DAY} seconds' where prop_id = $1`, [Q.id]);
  await backdate(Q.id, 2);   // two boundaries pass; the second is 24 h after the notice
  eq((await as(U[0], 'select aotd.settle_properties($1)', [A])).evicted, [Q.id], 'pg: notice evicts at the first real-day boundary 24 h after it');
  const Lb = await as(U[1], 'select aotd.load_character($1)', [B]);
  ok(Lb.house === null && Lb.closed_store?.reason === 'notice', 'pg: the tenant\'s store is closed (reason notice)');
  eq((await as(U[0], 'select aotd.give_notice($1, $2)', [A, Q.id])).ERR, 'there is no tenant to give notice to', 'pg: no tenant, no notice');
  // selling back to the city
  eq((await as(U[1], 'select aotd.sell_property($1, $2)', [B, Q.id])).ERR, 'you do not own that building', 'pg: only the owner sells');
  gA = await gold(A);
  const sold = await as(U[0], 'select aotd.sell_property($1, $2)', [A, Q.id]);
  eq([sold.refund, sold.gold, sold.property.mode, sold.property.owner_id], [Math.floor(Q.price * PROPERTY.sellBack), gA + Math.floor(Q.price * PROPERTY.sellBack), 'city', null], 'pg: sold to the city at 60%');
  // a player sale, at the posted price
  eq((await as(U[0], 'select aotd.list_property_for_sale($1, $2, 0)', [A, P.id])).code, 'PT400', 'pg: an asking price must be positive');
  await as(U[0], 'select aotd.list_property_for_sale($1, $2, 5000)', [A, P.id]);
  eq((await as(U[2], 'select aotd.buy_listed_property($1, $2, 5000)', [C, P.id])).code, 'PT402', 'pg: a player purchase needs the gold');
  await setGold(C, 20000);
  await as(U[0], 'select aotd.list_property_for_sale($1, $2, 6000)', [A, P.id]);
  eq((await as(U[2], 'select aotd.buy_listed_property($1, $2, 5000)', [C, P.id])).ERR, 'the price changed', 'pg: the seller raised the price: the old quote is refused');
  gA = await gold(A);
  const bl = await as(U[2], 'select aotd.buy_listed_property($1, $2, 6000)', [C, P.id]);
  eq([bl.paid, bl.gold, await gold(A), bl.property.owner_name, bl.property.mode, bl.property.occupant_name], [6000, 14000, gA + 6000, 'Carol', 'owner', 'Carol'],
    'pg: bought from a player: gold to the seller, the buyer moves in');
  const Ls = await as(U[0], 'select aotd.load_character($1)', [A]);
  ok(Ls.house === null && Ls.closed_store?.reason === 'sold', 'pg: the seller\'s own store closed (reason sold)');
  eq((await as(U[2], 'select aotd.buy_listed_property($1, $2, 6000)', [C, P.id])).ERR, 'that building is not for sale', 'pg: a sold listing is gone');
  // moving a store into a smaller building: fixtures that do not fit come down, stock to the bag, cost refunded
  {
    const Lc = await as(U[2], 'select aotd.load_character($1)', [C]);
    const gC = await gold(C);
    const fr = await as(U[2], `select aotd.place_fixture($1, 'fridge', $2, 1, 0)`, [C, P.gw - 1]);
    eq(await gold(C), gC - FIXTURE_KINDS.fridge.cost, 'pg: a fridge costs what js/data.js FIXTURES says');
    const jelly = Lc.items.find(i => i.def === 'slime_jelly');
    await as(U[2], 'select aotd.list_item($1, $2, $3, 0, 9)', [C, jelly.id, fr.id]);
    await setGold(C, 1000);
    const before = (await db.query('select id, kind, x, y, rot from aotd.fixtures where house_id = $1 order by id', [Lc.house.id])).rows;
    const want = expectFit(before, [S.gw, S.gh]);
    ok(want.out.some(f => f.kind === 'fridge') && want.kept.length, `pg: the test layout does not fit the stall whole (${want.out.map(f => f.kind)} come down)`);
    const mv = await as(U[2], 'select aotd.rent_property($1, $2)', [C, S.id]);
    eq([mv.store?.grid, mv.store?.fixtures.map(f => [f.id, f.kind, f.x, f.y]), mv.store?.listings.length], [[S.gw, S.gh], want.kept.map(f => [f.id, f.kind, f.x, f.y]), 0], 'pg: moving to a smaller stall: the layout moves as one toward the door (shop.js layoutShift), what lies outside comes down');
    eq(mv.gold, 1000 - rd(S) + want.refund, 'pg: and every fixture that came down is refunded in full');
    const Lc2 = await as(U[2], 'select aotd.load_character($1)', [C]);
    ok(Lc2.items.some(i => i.id === jelly.id && i.container === 'bag'), 'pg: the stock on it is back in the bag');
    eq([(await prop(U[2], P.id)).mode, Lc2.property.id, Lc2.properties.map(p => p.id)], ['empty', S.id, [P.id]], 'pg: the owned building is empty now; the store is in the stall');
    eq((await as(U[2], 'select aotd.leave_property($1)', [C])).property.occupant, null, 'pg: leave_property gives the stall up');
    eq((await as(U[2], 'select aotd.leave_property($1)', [C])).ERR, 'you have no store to leave', 'pg: and only once');
    const back = await as(U[2], `select aotd.set_property_mode($1, $2, 'owner')`, [C, P.id]);
    eq([back.property.mode, back.store?.grid], ['owner', [P.gw, P.gh]], 'pg: set_property_mode owner moves the store back in');
    eq((await as(U[2], 'select aotd.expand_house($1)', [C])).ERR, 'buy or rent a bigger building to grow your store', 'pg: a store grows by moving');
  }
  // Auntie Brindle's corner stall
  {
    const E = await mk(U[1], 'Evie');
    const stalls = rows.plots.filter(p => p[1] === 'brindlemarket' && p[4] === 'market' && p[5] === 'stall')
      .map(p => ({ id: p[0], price: p[6], rent: p[7] })).sort((a, b) => a.price - b.price || (a.id < b.id ? -1 : 1));
    eq((await as(U[1], 'select aotd.claim_starter_stall($1)', [E])).ERR, 'talk to Auntie Brindle first', 'pg: starter stall: not before Under the Floorboards');
    eq((await as(U[0], 'select aotd.claim_starter_stall($1)', [E])).code, 'PT403', 'pg: starter stall: not for another player\'s character');
    await db.query(`insert into aotd.quest_progress (character_id, quest_id, state) values ($1, 'main_a1_root_cellar', 'active')`, [E]);
    const gE = await gold(E);
    const st = await as(U[1], 'select aotd.claim_starter_stall($1)', [E]);
    const free = stalls.find(x => !Object.values(st).length || true);
    const stallGrid = (() => { const r = rows.plots.find(p => p[0] === stalls[0].id); return [r[8], r[9]]; })();
    eq([st.ok, st.paid, st.days, st.gold, st.property?.tier, st.property?.district, st.property?.mine, st.store?.grid],
      [true, 0, 7, gE, 'stall', 'market', 'tenant', stallGrid], 'pg: starter stall: a Market Square stall, nothing paid, seven days');
    eq(st.store?.fixtures.map(f => [f.kind, f.x, f.y]), starterLayout(stallGrid).map(f => [NET_KIND[f.type], f.x, f.z]), 'pg: starter stall: one shelf and the till by the door, nothing else');
    const vacantBefore = stalls.filter(x => x.id !== st.property.id);
    ok(stalls.findIndex(x => x.id === st.property.id) === 0 || vacantBefore.length, 'pg: starter stall: the cheapest free one (' + st.property.id + ')');
    void free;
    eq(st.property.id, stalls[0].id, 'pg: starter stall: the cheapest, lowest id');
    eq(st.property.rent_credit, 7, 'pg: starter stall: seven real days paid');
    eq((await as(U[1], 'select aotd.claim_starter_stall($1)', [E])).ERR, 'Auntie Brindle has already given you a stall', 'pg: starter stall: once');
    await backdate(st.property.id, 7);
    eq([(await as(U[1], 'select aotd.settle_properties($1)', [E])).rent_paid, await gold(E)], [0, gE], 'pg: starter stall: the first seven days cost nothing');
    await setGold(E, 1000);
    await backdate(st.property.id, 1);
    eq((await as(U[1], 'select aotd.settle_properties($1)', [E])).rent_paid, stalls[0].rent * M, 'pg: starter stall: then city rent, 3 x rent_day a day');
    await as(U[1], 'select aotd.leave_property($1)', [E]);
    const Le = await as(U[1], 'select aotd.load_character($1)', [E]);
    eq([Le.closed_store?.reason, Le.closed_store?.property_id, Le.starter_stall?.property_id], ['left', stalls[0].id, stalls[0].id], 'pg: leaving says so; load_character shows the claim');
    eq((await as(U[1], 'select aotd.claim_starter_stall($1)', [E])).ERR, 'Auntie Brindle has already given you a stall', 'pg: starter stall: once per character, ever');
    await db.query(`insert into aotd.quest_progress (character_id, quest_id, state) values ($1, 'main_a1_root_cellar', 'active') on conflict do nothing`, [C]);
    eq((await as(U[2], 'select aotd.claim_starter_stall($1)', [C])).ERR, 'you already have a store', 'pg: starter stall: not with a store');
    // every Market Square stall taken
    const F = await mk(U[3], 'Fern');
    await db.query(`insert into aotd.quest_progress (character_id, quest_id, state) values ($1, 'main_a1_root_cellar', 'done')`, [F]);
    await db.query(`update aotd.properties p set owner_id = $1, mode = 'empty' from aotd.city_plots k where k.prop_id = p.prop_id and p.server_id = $2
      and k.district = 'market' and k.tier = 'stall' and p.owner_id is null and p.occupant_id is null`, [D, srv]);
    eq((await as(U[3], 'select aotd.claim_starter_stall($1)', [F])).ERR, 'no market stall is free', 'pg: starter stall: none free');
    eq(await one('select count(*)::int from aotd.starter_claims where character_id = $1', [F]), 0, 'pg: a failed claim leaves no claim behind');
    await db.query(`update aotd.properties set owner_id = null, mode = 'city' where owner_id = $1`, [D]);
    ok((await as(U[3], 'select aotd.claim_starter_stall($1)', [F])).ok, 'pg: starter stall: with a stall free again, a finished line still claims');
  }
  // floors by price, moving between floors, the fixture cap (20261221100000, 20261221110000), then the live migration
  {
    const dbFloors = (await db.query('select prop_id, tier, price, grid_w, grid_h from aotd.city_plots order by price, prop_id')).rows;
    ok(dbFloors.length === nPlots && dbFloors.every(r => [r.grid_w, r.grid_h].join() === floorFor(r.tier, Number(r.price)).join()), 'pg: every building\'s floor is floorFor(tier, price) after every migration');
    ok(dbFloors.every((r, i) => !i || Number(r.price) === Number(dbFloors[i - 1].price) || (r.grid_w >= dbFloors[i - 1].grid_w && r.grid_h >= dbFloors[i - 1].grid_h && r.grid_w * r.grid_h > dbFloors[i - 1].grid_w * dbFloors[i - 1].grid_h)),
      'pg: the floors rise with the price: a pricier building never has a smaller floor (both sides) and always more cells');
    eq([[dbFloors[0].grid_w, dbFloors[0].grid_h], [dbFloors.at(-1).grid_w, dbFloors.at(-1).grid_h]], [[10, 9], [48, 34]], 'pg: from 10 x 9 (the cheapest stall) to 48 x 34 (the dearest grand house)');
    const kindCosts = () => Object.fromEntries(Object.entries(FIXTURE_KINDS).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, v.cost]));
    eq(Object.fromEntries((await db.query('select id, cost from aotd.fixture_kinds order by id')).rows.map(r => [r.id, Number(r.cost)])), kindCosts(), 'pg: aotd.fixture_kinds costs are js/net.js FIXTURE_KINDS (= data.js FIXTURES)');
    eq(Object.fromEntries((await db.query('select id, slots, accepts from aotd.fixture_kinds order by id')).rows.map(r => [r.id, [r.slots, r.accepts]])),
      Object.fromEntries(Object.entries(FIXTURE_KINDS).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, [v.slots, v.accepts]])), 'pg: aotd.fixture_kinds slots and accepts are js/net.js FIXTURE_KINDS');
    eq(Object.fromEntries(Object.entries(NET_KIND).map(([t, k]) => [t, FIXTURE_KINDS[k].slots])), Object.fromEntries(Object.keys(NET_KIND).map(t => [t, FIXTURES[t].slots])), 'a shelf, fridge, bin and rack hold as many items online as offline');
    eq((await db.query(`update aotd.city_plots set grid_w = 65 where prop_id = $1`, [P.id]).catch(e => e)).code, '23514', 'pg: a floor wider than 64 is refused');
    const fixOf = async h => (await db.query('select id, kind, x, y, rot from aotd.fixtures where house_id = $1 order by id', [h])).rows;
    const Lc = await as(U[2], 'select aotd.load_character($1)', [C]);
    const before = await fixOf(Lc.house.id);
    const Gd = plots.filter(p => p.tier === 'grand').sort((a, b) => b.price - a.price)[0];
    await setGold(C, 10 ** 7);
    const gUp = await gold(C);
    const toGrand = await as(U[2], 'select aotd.rent_property($1, $2)', [C, Gd.id]);
    const up = expectFit(before, [Gd.gw, Gd.gh]);
    eq([toGrand.store?.grid, await fixOf(Lc.house.id)], [[48, 34], up.kept], 'pg: moving up to the dearest grand house: 48 x 34, the whole layout moved toward the door (shop.js layoutShift)');
    ok(up.out.length === 0 && toGrand.gold === gUp - Gd.rent * M, 'pg: moving up takes nothing down and refunds nothing');
    const rel = fs_ => fs_.map(f => [f.kind, f.x - fs_[0].x, f.y - fs_[0].y]);
    eq(rel(await fixOf(Lc.house.id)), rel(before), 'pg: every fixture keeps its place against the others');
    eq(expectFit(await fixOf(Lc.house.id), [Gd.gw, Gd.gh]).shift, [0, 0], 'pg: the layout now stands where the rule puts it');
    const far = await as(U[2], `select aotd.place_fixture($1, 'fridge', $2, $3, 0)`, [C, Gd.gw - 2, Gd.gh - 4]);
    ok(far.id > 0, 'pg: a fixture goes down at the far end of the grand floor');
    // fill the floor to one short of the cap (1 x 1 bins in rows, clear of what stands), then the cap
    const taken = new Set((await fixOf(Lc.house.id)).flatMap(f => { const out = []; const k = FIXTURE_KINDS[f.kind]; for (let i = 0; i < k.w; i++) for (let j = 0; j < k.h; j++) out.push((f.x + i) + ',' + (f.y + j)); return out; }));
    const have = (await fixOf(Lc.house.id)).length, cells = [];
    for (let y = 2; y < 28 && cells.length < MAX_FIXTURES - 1 - have; y += 2) for (let x = 2; x < 44 && cells.length < MAX_FIXTURES - 1 - have; x++) if (!taken.has(x + ',' + y)) cells.push([x, y]);
    for (const [x, y] of cells) await db.query(`insert into aotd.fixtures (house_id, kind, x, y, rot) values ($1, 'bin', $2, $3, 0)`, [Lc.house.id, x, y]);
    eq((await fixOf(Lc.house.id)).length, MAX_FIXTURES - 1, `pg: the grand floor holds ${MAX_FIXTURES - 1} fixtures`);
    ok((await as(U[2], `select aotd.place_fixture($1, 'bin', 3, 31, 0)`, [C])).id > 0, `pg: the ${MAX_FIXTURES}th fixture goes down`);
    eq((await as(U[2], `select aotd.place_fixture($1, 'bin', 4, 31, 0)`, [C])).ERR, 'the store is full of fixtures', `pg: a store holds at most ${MAX_FIXTURES} fixtures (shop.js MAX_FIXTURES)`);
    // and back down to the cheapest stall: the whole layout moves (it is wider than the stall: its back-left corner
    // stays), what lies outside comes down, its full cost refunded
    const full = await fixOf(Lc.house.id);
    const st = await one(`select p.prop_id from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id where p.server_id = $1 and k.tier = 'stall'
      and p.owner_id is null and p.occupant_id is null order by k.price, p.prop_id limit 1`, [srv]);
    const stRow = rows.plots.find(p => p[0] === st), stRent = stRow[7] * M, down0 = expectFit(full, [stRow[8], stRow[9]]);
    await setGold(C, 10 ** 6);
    const down = await as(U[2], 'select aotd.rent_property($1, $2)', [C, st]);
    eq([down.store?.grid, await fixOf(Lc.house.id)], [[stRow[8], stRow[9]], down0.kept], `pg: down to a ${stRow[8]} x ${stRow[9]} stall: the layout moves by the rule, the ${down0.kept.length} fixtures inside stay`);
    eq(down.gold, 10 ** 6 - stRent + down0.refund, `pg: and the ${down0.out.length} that came down are refunded in full`);
    // back into the very building it was closed in, a store keeps the larger floor
    {
      const h0 = (await db.query('select grid_w, grid_h, property_id from aotd.houses where id = $1', [Lc.house.id])).rows[0];
      await db.query('update aotd.houses set grid_w = grid_w + 2, grid_h = grid_h + 1 where id = $1', [Lc.house.id]);
      await as(U[2], 'select aotd.leave_property($1)', [C]);
      await setGold(C, 10 ** 6);
      const again = await as(U[2], 'select aotd.rent_property($1, $2)', [C, h0.property_id]);
      eq(again.store?.grid, [h0.grid_w + 2, h0.grid_h + 1], 'pg: reopening in the building it was closed in keeps the larger floor');
      await db.query('update aotd.houses set grid_w = $2, grid_h = $3 where id = $1', [Lc.house.id, h0.grid_w, h0.grid_h]);
    }
    // the live migration, as live is before it: city plots and stores at the tier floors of 20261221100000, layouts
    // made in the back corner on the old small floors (fixtures kept their cells as the floors grew), a store whose
    // building now shrinks, a closed one; then 100000 again and 110000 twice
    const OLD = { stall: [12, 10], small: [20, 16], medium: [28, 20], large: [36, 26], grand: [48, 34] };
    const OLD_COST = { shelf: 40, fridge: 120, endcap: 60, bin: 30, produce_stand: 80, armor_rack: 90, weapon_rack: 90, display_case: 200, checkout: 150, decor: 20 };
    for (const [t, [w, h]] of Object.entries(OLD)) await db.query('update aotd.city_plots set grid_w = $2, grid_h = $3 where tier = $1', [t, w, h]);
    for (const [k, c] of Object.entries(OLD_COST)) await db.query('update aotd.fixture_kinds set cost = $2 where id = $1', [k, c]);
    await db.query(`update aotd.houses h set grid_w = k.grid_w, grid_h = k.grid_h from aotd.city_plots k where k.prop_id = coalesce(h.property_id, h.closed_property)`);
    // every store's layout back to a corner, as the old floors left them: fixtures at the old create_character cells
    for (const h of (await db.query('select id from aotd.houses order by id')).rows) {
      const fx = await fixOf(h.id);
      const [dx, dy] = [-Math.min(...fx.map(f => f.x)) + 1, -Math.min(...fx.map(f => f.y)) + 1];
      if (!fx.length) continue;
      for (const f of [...fx].sort((p, q) => (dx > 0 ? q.x - p.x : p.x - q.x) || p.id - q.id)) await db.query('update aotd.fixtures set x = x + $2 where id = $1', [f.id, dx]);
      for (const f of [...fx].sort((p, q) => (dy > 0 ? q.y - p.y : p.y - q.y) || p.id - q.id)) await db.query('update aotd.fixtures set y = y + $2 where id = $1', [f.id, dy]);
    }
    const stores = (await db.query(`select h.id, h.grid_w, h.grid_h, coalesce(h.property_id, h.closed_property) prop, k.tier, k.price, h.property_id is null closed
      from aotd.houses h join aotd.city_plots k on k.prop_id = coalesce(h.property_id, h.closed_property) order by h.id`)).rows;
    const shrinks = stores.filter(x => { const g = floorFor(x.tier, Number(x.price)); return g[0] < x.grid_w || g[1] < x.grid_h; });
    ok(stores.length >= 4 && stores.some(x => x.closed) && stores.some(x => !x.closed) && new Set(stores.map(x => x.tier)).size >= 2 && shrinks.length > 0,
      `pg: live-like stores: ${stores.length} (${stores.filter(x => x.closed).length} closed) in ${[...new Set(stores.map(x => x.tier))].join(', ')}, ${shrinks.length} in a building whose floor shrinks`);
    const fx0 = (await db.query('select id, house_id, kind, x, y, rot from aotd.fixtures order by id')).rows;
    const lst0 = (await db.query('select id, fixture_id, item_id from aotd.listings order by id')).rows;
    const gold0 = (await db.query('select id, gold from aotd.characters order by id')).rows;
    await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[2]), 'utf8'));
    const snap = async () => ({ plots: (await db.query('select prop_id, grid_w, grid_h from aotd.city_plots order by prop_id')).rows, houses: (await db.query('select id, grid_w, grid_h from aotd.houses order by id')).rows,
      fx: (await db.query('select id, house_id, kind, x, y, rot from aotd.fixtures order by id')).rows, kinds: (await db.query('select id, cost from aotd.fixture_kinds order by id')).rows });
    await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[3]), 'utf8'));
    const run1 = await snap();
    await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[3]), 'utf8'));
    eq(await snap(), run1, 'pg: the live migration run twice: the second run changes nothing');
    const byPlot = Object.fromEntries(run1.plots.map(r => [r.prop_id, [r.grid_w, r.grid_h]]));
    ok(dbFloors.every(r => byPlot[r.prop_id].join() === floorFor(r.tier, Number(r.price)).join()), 'pg: live: every building takes floorFor(tier, price)');
    const hs = Object.fromEntries(run1.houses.map(r => [r.id, [r.grid_w, r.grid_h]]));
    ok(stores.every(x => { const g = floorFor(x.tier, Number(x.price)), n = hs[x.id]; return n[0] === Math.max(x.grid_w, g[0]) && n[1] === Math.max(x.grid_h, g[1]); }),
      'pg: live: every store keeps a floor at least as big as it had and grows to its building\'s (floors only grow)');
    ok(shrinks.every(x => hs[x.id][0] >= x.grid_w && hs[x.id][1] >= x.grid_h), `pg: live: the ${shrinks.length} stores whose building shrank keep their floors`);
    eq([run1.fx.map(f => f.id), (await db.query('select id, fixture_id, item_id from aotd.listings order by id')).rows, (await db.query('select id, gold from aotd.characters order by id')).rows],
      [fx0.map(f => f.id), lst0, gold0], 'pg: live: no fixture comes down, no listing moves, no gold moves');
    const byHouse = fs_ => Object.groupBy(fs_, f => f.house_id);
    const h0 = byHouse(fx0), h1 = byHouse(run1.fx);
    ok(Object.keys(h0).every(id => JSON.stringify(rel(h1[id])) === JSON.stringify(rel(h0[id]))), 'pg: live: every layout keeps its fixtures\' places against each other');
    ok(Object.keys(h1).every(id => expectFit(h1[id], hs[id]).shift.join() === '0,0'), 'pg: live: every layout now stands by its door (shop.js layoutShift has nothing left to move)');
    ok(Object.keys(h0).some(id => JSON.stringify(h0[id]) !== JSON.stringify(h1[id])), 'pg: live: the corner layouts moved');
    eq(Object.fromEntries(run1.kinds.map(r => [r.id, Number(r.cost)])), kindCosts(), 'pg: live: the fixture prices are the new ones');
    eq((await as(U[2], 'select aotd.load_character($1)', [C])).house?.grid, hs[Lc.house.id], 'pg: the store loads at its floor after the migration');
    // a new store after the migration: only the starter
    const nu = await mk(U[3], 'Newt');
    await setGold(nu, 10 ** 5);
    const nr = await as(U[3], 'select aotd.rent_property($1, $2)', [nu, Q.id]);
    eq(nr.store?.fixtures.map(f => [f.kind, f.x, f.y]), starterLayout(floorFor('small', Q.price)).map(f => [NET_KIND[f.type], f.x, f.z]), 'pg: a store opened after the migration has only the shelf and the till');
    await as(U[3], 'select aotd.leave_property($1)', [nu]);
  }
  // repossession after three days of unpaid tax
  await setGold(D, R.price);
  await as(U[3], 'select aotd.buy_property($1, $2)', [D, R.id]);
  eq(await gold(D), 0, 'pg: Dan spent everything');
  await backdate(R.id, 3);
  const rp = await as(U[3], 'select aotd.settle_properties($1)', [D]);
  eq([rp.repossessed, (await prop(U[3], R.id)).mode, (await as(U[3], 'select aotd.load_character($1)', [D])).house], [[R.id], 'city', null], 'pg: three days of unpaid tax: the city takes the building back');
  eq((await as(U[3], 'select aotd.load_character($1)', [D])).closed_store?.reason, 'repossessed', 'pg: closed_store reason repossessed');
  // at most twelve buildings
  await db.query(`update aotd.properties set owner_id = $1, mode = 'empty' where server_id = $2 and prop_id in (
    select prop_id from aotd.properties where server_id = $2 and owner_id is null and occupant_id is null and prop_id <> $3 order by prop_id limit ${PROPERTY.maxOwned})`, [D, srv, X.id]);
  await setGold(D, 10 ** 9);
  eq((await as(U[3], 'select aotd.buy_property($1, $2)', [D, X.id])).ERR, 'you own as many buildings as one character can', 'pg: twelve buildings at most');
  // the long gap is charged at most max_catchup days
  await db.query(`update aotd.properties set owner_id = null, mode = 'city' where owner_id = $1`, [D]);
  await as(U[3], 'select aotd.buy_property($1, $2)', [D, X.id]);
  const gD = await gold(D);
  await backdate(X.id, 500);
  eq((await as(U[3], 'select aotd.settle_properties($1)', [D])).tax, 7 * tax(X), 'pg: a long absence is charged at most 7 real days of tax');
  eq(await gold(D), gD - 7 * tax(X), 'pg: exactly');
  // players cannot reach the tables or the internals
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U[1]]);
  await db.exec('set role authenticated');
  for (const q of ['select * from aotd.properties', 'select * from aotd.city_plots', `update aotd.properties set owner_id = '${B}'`,
    `select aotd.settle_property(${srv}, '${P.id}')`, `select aotd.open_store('${B}', ${srv}, '${P.id}')`, `select aotd.massive_world_convert()`,
    `select aotd.settle_store('${B}', '{}')`, `select aotd.vacate_property(${srv}, '${P.id}')`])
    await db.query(q).then(() => ok(false, `pg: a player ran: ${q}`), e => ok(e.code === '42501', `pg: refused (${e.code}): ${q}`));
  await db.exec('reset role');
  eq(await one(`select has_function_privilege('anon', 'aotd.list_properties(bigint, text)', 'execute')`), false, 'pg: anon cannot list properties');
  // spill-over servers get every plot
  await db.exec(`update aotd.servers set capacity = 4 where name = 'PvP-1'`);
  const j2 = await as(U[4], `select aotd.join_server('pvp')`);
  eq([j2.server.name, Number(await one('select count(*) from aotd.properties where server_id = $1', [j2.server.id]))], ['PvP-2', nPlots], 'pg: a spill-over server is born with every plot');
  // float8 positions keep full precision
  await as(U[1], `select aotd.join_server('pve')`);
  const pv = (await as(U[1], `select aotd.create_character($1, 'Precise', 'hearthfolk', 'bouncer')`, [(await one(`select id from aotd.servers where name = 'PvE-1'`))])).character.id;
  await as(U[1], `select aotd.heartbeat($1, 639.123456789012, 0, -639.987654321098, 'furrowfield')`, [pv]);
  eq((await as(U[1], 'select aotd.load_character($1)', [pv])).character.pos, [639.123456789012, 0, -639.987654321098], 'pg: a position at 640 m keeps every digit');
  await db.close();

  // ---- the one-time conversion of saves made at the old sizes ----------------------------------------
  const old = new PGlite();
  await old.exec(STUB);
  // the server as it was before the massive world: neither its migrations nor the later ones (they build on it)
  for (const f of allFiles().filter(f => !WORLD_MIGRATIONS.includes(f) && !LATER_MIGRATIONS.includes(f))) await old.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one2 = async (q, p = []) => Object.values((await old.query(q, p)).rows[0] || {})[0];
  for (const u of U.slice(0, 2)) await old.query('insert into auth.users values ($1)', [u]);
  const as2 = async (u, q, p = []) => { await old.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); return one2(q, p); };
  const jo = await as2(U[0], `select aotd.join_server('pve')`);
  await as2(U[1], `select aotd.join_server('pve')`);
  const oA = (await as2(U[0], `select aotd.create_character($1, 'Olda', 'hearthfolk', 'bouncer')`, [jo.server.id])).character.id;
  const oB = (await as2(U[1], `select aotd.create_character($1, 'Oldb', 'mosskin', 'hexer')`, [jo.server.id])).character.id;
  const oldHouse = await one2('select id from aotd.houses where character_id = $1', [oA]);
  await old.query(`update aotd.characters set zone = 'furrowfield', pos_x = 30, pos_z = -21 where id = $1`, [oA]);
  await old.query(`update aotd.characters set zone = 'town', pos_x = 5, pos_z = 5 where id = $1`, [oB]);
  for (const f of [...WORLD_MIGRATIONS, ...LATER_MIGRATIONS]) await old.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const k = FIELD_HALF / LEGACY.fieldHalf;
  const pa = (await old.query('select pos_x, pos_z, zone from aotd.characters where id = $1', [oA])).rows[0];
  const pb = (await old.query('select pos_x, pos_z from aotd.characters where id = $1', [oB])).rows[0];
  ok(Math.abs(pa.pos_x - 30 * k) < 1e-9 && Math.abs(pa.pos_z + 21 * k) < 1e-9, 'conversion: field positions scale by 640 / 60');
  eq([pb.pos_x, pb.pos_z], rows.townArrival, 'conversion: town positions go to the town arrival');
  const hp = (await old.query(`select h.grid_w, h.grid_h, h.property_id, p.occupant_id, p.mode, p.rent_credit, k.city,
    (select count(*)::int from aotd.fixtures f where f.house_id = h.id) fixtures
    from aotd.houses h join aotd.properties p on p.server_id = h.server_id and p.prop_id = h.property_id join aotd.city_plots k on k.prop_id = p.prop_id where h.id = $1`, [oldHouse])).rows[0];
  ok(hp && hp.city === 'brindlemarket' && hp.occupant_id === oA && hp.mode === 'city' && hp.grid_w >= 12 && hp.grid_h >= 10 && hp.fixtures === 2 && hp.rent_credit === 3,
    'conversion: an old house is a store in a Brindlemarket building rented from the city, fixtures kept, three days paid: ' + JSON.stringify(hp));
  eq(Number(await one2('select count(*) from aotd.houses where property_id is null')), 0, 'conversion: every old house found a building');
  await old.close();
}

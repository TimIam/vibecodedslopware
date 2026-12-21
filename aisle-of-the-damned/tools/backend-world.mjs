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
import { TIERS, TIER_ORDER } from '../js/city.js';
import { MAX_FIXTURES } from '../js/shop.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const WORLD_MIGRATIONS = ['20261221090000_aotd_massive_world.sql', '20261221090100_aotd_world_data.sql', '20261221100000_aotd_bigger_interiors.sql'];
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkWorld({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = WORLD_MIGRATIONS.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const code = fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[0]), 'utf8').replace(/--[^\n]*/g, '');
  ok(allFiles().slice(-WORLD_MIGRATIONS.length).join() === WORLD_MIGRATIONS.join(), 'the massive-world migrations are the newest three');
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
  // bigger interiors (20261221100000): grids from city.js TIERS, the fixture cap from shop.js
  const bigger = fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[2]), 'utf8');
  const tierGrid = Object.fromEntries(TIER_ORDER.map(t => [t, TIERS[t].grid]));
  eq(Object.fromEntries([...bigger.matchAll(/\('(stall|small|medium|large|grand)', (\d+), (\d+)\)/g)].map(m => [m[1], [+m[2], +m[3]]])), tierGrid, 'bigger interiors: the migration\'s floors are city.js TIERS');
  ok(rows.plots.every(p => p[8] === TIERS[p[5]].grid[0] && p[9] === TIERS[p[5]].grid[1]), 'bigger interiors: every generated plot has its tier\'s floor');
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
  eq(Number(await one('select count(*) from aotd.properties')), nPlots * 2, 'pg: both servers have every plot');
  await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[1]), 'utf8'));
  eq([Number(await one('select count(*) from aotd.properties')), (await one('select aotd.massive_world_convert()')).skipped],
    [nPlots * 2, true], 'pg: the data migration is safe to run again (the conversion runs once)');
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
  eq(rent.store.fixtures.map(f => f.kind), ['shelf', 'checkout'], 'pg: a first store comes with a shelf and a checkout');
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
    const fr = await as(U[2], `select aotd.place_fixture($1, 'fridge', $2, 1, 0)`, [C, P.gw - 1]);
    const jelly = Lc.items.find(i => i.def === 'slime_jelly');
    await as(U[2], 'select aotd.list_item($1, $2, $3, 0, 9)', [C, jelly.id, fr.id]);
    await setGold(C, 1000);
    const mv = await as(U[2], 'select aotd.rent_property($1, $2)', [C, S.id]);
    eq([mv.store?.grid, mv.store?.fixtures.map(f => f.kind), mv.store?.listings.length], [[S.gw, S.gh], ['shelf'], 0], 'pg: moving to a stall takes down what does not fit');
    eq(mv.gold, 1000 - rd(S) + 120 + 150, 'pg: and refunds the fridge and checkout in full');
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
    eq([st.ok, st.paid, st.days, st.gold, st.property?.tier, st.property?.district, st.property?.mine, st.store?.grid],
      [true, 0, 7, gE, 'stall', 'market', 'tenant', TIERS.stall.grid], 'pg: starter stall: a Market Square stall, nothing paid, seven days');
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
  // bigger interiors (20261221100000): floors by tier, moving between tiers, the fixture cap, live stores grown
  {
    const grids = (await db.query('select tier, min(grid_w) w0, max(grid_w) w1, min(grid_h) h0, max(grid_h) h1, count(*)::int n from aotd.city_plots group by tier')).rows;
    const byTier = rs => Object.fromEntries(TIER_ORDER.map(t => [t, rs[t]]));
    eq(byTier(Object.fromEntries(grids.map(r => [r.tier, [r.w0, r.h0, r.w1, r.h1]]))), Object.fromEntries(TIER_ORDER.map(t => [t, [...TIERS[t].grid, ...TIERS[t].grid]])), 'pg: every building\'s floor is its tier\'s (stall 12 x 10 up to grand 48 x 34)');
    eq((await db.query(`update aotd.city_plots set grid_w = 65 where prop_id = $1`, [P.id]).catch(e => e)).code, '23514', 'pg: a floor wider than 64 is refused');
    const fixOf = async h => (await db.query('select id, kind, x, y, rot from aotd.fixtures where house_id = $1 order by id', [h])).rows;
    const Lc = await as(U[2], 'select aotd.load_character($1)', [C]);
    const before = await fixOf(Lc.house.id);
    const Gd = plots.filter(p => p.tier === 'grand').sort((a, b) => a.price - b.price)[0];
    await setGold(C, 10 ** 7);
    const toGrand = await as(U[2], 'select aotd.rent_property($1, $2)', [C, Gd.id]);
    eq([toGrand.store?.grid, await fixOf(Lc.house.id)], [TIERS.grand.grid, before], 'pg: moving up to a grand house: the 48 x 34 floor, every fixture on the same cells');
    const far = await as(U[2], `select aotd.place_fixture($1, 'fridge', $2, $3, 0)`, [C, TIERS.grand.grid[0] - 2, TIERS.grand.grid[1] - 4]);
    ok(far.id > 0, 'pg: a fixture goes down at the far end of the grand floor');
    // fill the floor to one short of the cap (1 x 1 bins in rows), then the cap
    const have = (await fixOf(Lc.house.id)).length, cells = [];
    for (let y = 4; y < 30 && cells.length < MAX_FIXTURES - 1 - have; y += 2) for (let x = 3; x < 44 && cells.length < MAX_FIXTURES - 1 - have; x++) cells.push([x, y]);
    for (const [x, y] of cells) await db.query(`insert into aotd.fixtures (house_id, kind, x, y, rot) values ($1, 'bin', $2, $3, 0)`, [Lc.house.id, x, y]);
    eq((await fixOf(Lc.house.id)).length, MAX_FIXTURES - 1, `pg: the grand floor holds ${MAX_FIXTURES - 1} fixtures`);
    ok((await as(U[2], `select aotd.place_fixture($1, 'bin', 3, 31, 0)`, [C])).id > 0, `pg: the ${MAX_FIXTURES}th fixture goes down`);
    eq((await as(U[2], `select aotd.place_fixture($1, 'bin', 4, 31, 0)`, [C])).ERR, 'the store is full of fixtures', `pg: a store holds at most ${MAX_FIXTURES} fixtures (shop.js MAX_FIXTURES)`);
    // and back down to a stall: what lies outside 12 x 10 comes down, its full cost refunded
    const full = await fixOf(Lc.house.id), costs = Object.fromEntries((await db.query('select id, cost from aotd.fixture_kinds')).rows.map(r => [r.id, Number(r.cost)]));
    const dims = Object.fromEntries((await db.query('select id, w, h from aotd.fixture_kinds')).rows.map(r => [r.id, [r.w, r.h]]));
    const fits = f => f.x + dims[f.kind][0] <= TIERS.stall.grid[0] && f.y + dims[f.kind][1] <= TIERS.stall.grid[1];
    const st = await one(`select p.prop_id from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id where p.server_id = $1 and k.tier = 'stall'
      and p.owner_id is null and p.occupant_id is null order by k.price, p.prop_id limit 1`, [srv]);
    const stRent = rows.plots.find(p => p[0] === st)[7] * M;
    await setGold(C, 10 ** 6);
    const down = await as(U[2], 'select aotd.rent_property($1, $2)', [C, st]);
    eq([down.store?.grid, (await fixOf(Lc.house.id)).map(f => f.id)], [TIERS.stall.grid, full.filter(fits).map(f => f.id)], 'pg: back down to a stall: the fixtures inside 12 x 10 stay, the rest come down');
    eq(down.gold, 10 ** 6 - stRent + full.filter(f => !fits(f)).reduce((s, f) => s + costs[f.kind], 0), 'pg: and every one that came down is refunded in full');
    // the live migration: stores made at the old floors grow to the new ones, fixtures untouched, and it runs twice
    const OLD = { stall: [8, 8], small: [12, 10], medium: [16, 12], large: [22, 16], grand: [28, 22] };
    for (const [t, [w, h]] of Object.entries(OLD)) await db.query('update aotd.city_plots set grid_w = $2, grid_h = $3 where tier = $1', [t, w, h]);
    await db.query(`update aotd.houses h set grid_w = k.grid_w, grid_h = k.grid_h from aotd.city_plots k where k.prop_id = coalesce(h.property_id, h.closed_property)`);
    const stores = (await db.query(`select h.id, coalesce(h.property_id, h.closed_property) prop, k.tier, h.property_id is null closed from aotd.houses h join aotd.city_plots k on k.prop_id = coalesce(h.property_id, h.closed_property)`)).rows;
    ok(stores.length >= 4 && stores.some(s => s.closed) && stores.some(s => !s.closed) && new Set(stores.map(s => s.tier)).size >= 2, `pg: old-floor stores to grow: ${stores.length} (${stores.filter(s => s.closed).length} closed) in ${[...new Set(stores.map(s => s.tier))].join(', ')}`);
    const fx0 = (await db.query('select id, house_id, kind, x, y, rot from aotd.fixtures order by id')).rows;
    for (let run = 0; run < 2; run++) await db.exec(fs.readFileSync(path.join(dir, WORLD_MIGRATIONS[2]), 'utf8'));
    const grown = (await db.query(`select h.id, h.grid_w, h.grid_h, k.tier from aotd.houses h join aotd.city_plots k on k.prop_id = coalesce(h.property_id, h.closed_property)`)).rows;
    ok(grown.length === stores.length && grown.every(h => h.grid_w === TIERS[h.tier].grid[0] && h.grid_h === TIERS[h.tier].grid[1]), 'pg: the migration grows every store (open and closed) to its building\'s new floor');
    eq((await db.query('select id, house_id, kind, x, y, rot from aotd.fixtures order by id')).rows, fx0, 'pg: and moves no fixture');
    eq(byTier(Object.fromEntries((await db.query('select tier, min(grid_w) w, max(grid_h) h from aotd.city_plots group by tier')).rows.map(r => [r.tier, [r.w, r.h]]))), tierGrid, 'pg: every building takes its tier\'s new floor (run twice: the same)');
    eq((await as(U[2], 'select aotd.load_character($1)', [C])).house?.grid, TIERS.stall.grid, 'pg: the store loads at its building\'s floor after the migration');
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
  for (const f of allFiles().filter(f => !WORLD_MIGRATIONS.includes(f))) await old.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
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
  for (const f of WORLD_MIGRATIONS) await old.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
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

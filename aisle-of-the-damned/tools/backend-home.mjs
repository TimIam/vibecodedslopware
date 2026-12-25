// The studio flat and its bank chest on the server, run by tools/backend-check.mjs (section 11). Static checks on
// 20261221180000_aotd_starter_home.sql against js/home.js and js/net.js, then (with PGlite) every migration in order
// and the studio played as players: the claim (once, safe to repeat, the store opening in it), nobody else seeing it,
// never sold or let or taxed, the 8-fixture cap, the bank chest only at home and only its 28 slots, Auntie Brindle's
// stall moving the store out and "Move my store here" bringing it back trimmed to 8, and a second run of the file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from '../js/home.js';
import * as N from '../js/net.js';
import { TIERS } from '../js/city.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const HOME_MIGRATION = '20261221180000_aotd_starter_home.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkHome({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  const text = fs.readFileSync(path.join(dir, HOME_MIGRATION), 'utf8');
  const code = text.replace(/--[^\n]*/g, '');
  const fns = [...code.matchAll(/create (?:or replace )?function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)]
    .map(m => ({ name: m[1], head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));
  const body = n => fns.find(f => f.name === 'aotd.' + n)?.body || '';
  ok(!/create function /.test(code) && !/create table /.test(code), 'home: create or replace only (safe to run again)');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  ok(/aotd\.mine\(p_character/.test(body('claim_home')), 'claim_home checks the caller');
  ok(/grant execute on function aotd\.claim_home\(uuid\) to authenticated/.test(code), 'players may call claim_home');
  ok(/revoke all on function aotd\.home_id\(uuid\), aotd\.at_home\(aotd\.characters\), aotd\.studio_trim\(bigint\), aotd\.grant_home\(uuid\)/.test(code), 'the helpers are not RPCs');
  // the numbers are js/home.js's
  eq([TIERS.studio.grid, H.HOME.grid, H.HOME.maxFixtures, H.HOME.bankSlots, N.RULES.homeBankSlots, N.RULES.homeFixtures], [[8, 8], [8, 8], 8, 28, 28, 8], 'js/home.js: an 8 x 8 studio, 8 fixtures, 28 bank slots');
  ok(TIERS.studio.grid[0] * TIERS.studio.grid[1] < 10 * 9, 'the studio is smaller than the cheapest stall (10 x 9)');
  ok(body('grant_home').includes(`'studio', 1, 1, ${H.HOME.grid[0]}, ${H.HOME.grid[1]}, ${H.FLATS_DOOR[0]}, ${H.FLATS_DOOR[1]}, ${H.FLATS_DOOR[0]}, ${H.FLATS_DOOR[1]})`), 'grant_home: the studio row is js/home.js (8 x 8, the Studio Flats door)');
  ok(new RegExp(`\\(w\\.x - ${H.FLATS_DOOR[0]}\\)\\^2 \\+ \\(w\\.z \\+ ${-H.FLATS_DOOR[1]}\\)\\^2 <= ${H.HOME.range ** 2}`).test(body('at_home')), 'at_home: within HOME.range of the Studio Flats door');
  ok(/p_to = 'bank' and p_to_slot not between 0 and 27\)/.test(body('move_item')) && /not aotd\.at_home\(v_c\)/.test(body('move_item')), 'move_item: the bank only at home, 28 slots');
  ok(/>= 8 then\s+raise exception 'your studio has room for 8 fixtures'/.test(body('place_fixture')), 'place_fixture: 8 in a studio');
  ok(/limit 8\)/.test(body('studio_trim')) && /perform aotd\.studio_trim\(v_h\.id\)/.test(body('open_store')), 'open_store trims a studio to 8');
  const order = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'].map((r, k) => `when '${r}' then ${k}`).join(' ');
  ok(body('home_id').replace(/\s+/g, ' ').includes(order) && H.HOME_CITIES.join() === 'crumbton,mulch_halls,gearhold,snoutfall,wickhaven', 'home_id numbers the capitals as js/home.js');
  eq(H.studioId('hearthfolk', '5061e92f-bc26-423d-97a6-228b0d5ad203'), 'home0_5061e92fbc26423d97a6228b0d5ad203', 'js/home.js studioId is the server\'s home_id');
  ok(typeof N.offlineNet({ getItem: () => null, setItem() {} }).claimHome === 'function', 'js/net.js offers claimHome');
  if (!PGlite) return;

  // ---- real Postgres --------------------------------------------------------------------------------------
  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  await as(U[1], `select aotd.join_server('pve')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Lodger', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  const B = (await as(U[1], `select aotd.create_character($1, 'Neighbour', 'mosskin', 'bouncer')`, [srv])).character.id;
  const home = H.studioId('hearthfolk', A);
  eq((await as(U[0], 'select aotd.load_character($1)', [A])).home, null, 'pg: a brand-new character has not claimed a studio yet');
  const c1 = await as(U[0], 'select aotd.claim_home($1)', [A]);
  eq([c1.granted, c1.home?.id, c1.home?.tier, c1.home?.grid, c1.home?.mode, c1.home?.mine, c1.store?.grid], [true, home, 'studio', [8, 8], 'owner', 'owner', [8, 8]], 'pg: claim_home gives the studio, the store opens in it');
  eq(c1.store?.fixtures?.map(f => [f.kind, f.x, f.y]), [['shelf', 1, 4], ['checkout', 5, 5]], 'pg: one shelf and the till, by the door (shop.js starterLayout)');
  eq([c1.home?.city, c1.home?.zone, c1.home?.door], ['crumbton', 'furrowfield', H.FLATS_DOOR], 'pg: in Crumbton, at the Studio Flats door');
  const c2 = await as(U[0], 'select aotd.claim_home($1)', [A]);
  eq([c2.granted, c2.home?.id, await one('select count(*)::int from aotd.city_plots where tier = $1', ['studio'])], [false, home, 1], 'pg: claiming again changes nothing');
  eq((await as(U[0], 'select aotd.load_character($1)', [A])).home?.id, home, 'pg: load_character has the home');
  eq((await as(U[1], 'select aotd.claim_home($1)', [A])).code, 'PT403', 'pg: nobody claims for another player\'s character');
  const mineList = await as(U[0], `select aotd.list_properties($1, 'crumbton')`, [srv]), theirs = await as(U[1], `select aotd.list_properties($1, 'crumbton')`, [srv]);
  eq([mineList.properties.filter(p => p.tier === 'studio').map(p => p.id), theirs.properties.filter(p => p.tier === 'studio').length], [[home], 0], 'pg: a studio is listed to its own character only');
  // never sold, let or taxed
  for (const [q, what] of [['select aotd.sell_property($1, $2)', 'sold'], ['select aotd.list_property_for_sale($1, $2, 5)', 'listed'], [`select aotd.set_property_mode($1, $2, 'npc')`, 'let to an NPC'],
    [`select aotd.set_property_mode($1, $2, 'player_rent', 9)`, 'let to players']]) eq((await as(U[0], q, [A, home])).code, 'PT409', `pg: a studio is never ${what}`);
  eq((await as(U[1], 'select aotd.rent_property($1, $2)', [B, home])).code, 'PT409', 'pg: nor rented by anyone');
  eq((await as(U[1], 'select aotd.buy_property($1, $2)', [B, home])).code, 'PT409', 'pg: nor bought');
  await db.query(`update aotd.characters set gold = 5000 where id = $1`, [A]);
  await db.query(`update aotd.properties set settled_at = now() - interval '3 days 1 hour' where prop_id = $1`, [home]);
  const st = await as(U[0], 'select aotd.settle_properties($1)', [A]);
  eq([st.tax, st.gold, (await as(U[0], 'select aotd.load_character($1)', [A])).home?.mode], [0, 5000, 'owner'], 'pg: three days on, no tax and it is still theirs');
  // the 8-fixture cap
  for (const x of [0, 2, 3, 6, 7]) ok((await as(U[0], `select aotd.place_fixture($1, 'bin', $2, 0)`, [A, x])).id, `pg: a bin at ${x},0`);
  ok((await as(U[0], `select aotd.place_fixture($1, 'bin', 0, 2)`, [A])).id, 'pg: the eighth fixture');
  eq((await as(U[0], `select aotd.place_fixture($1, 'bin', 7, 2)`, [A])).ERR, 'your studio has room for 8 fixtures', 'pg: no ninth');
  // the bank chest
  const def = await one(`select id from aotd.item_defs where kind = 'goods' and source not in ('forage', 'mycology') order by id limit 1`);
  const put = async (owner, slot) => one(`insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', $1, 'Test Goods', 'common', 2, $2, 'bag', $3) returning id`, [def, owner, slot]);
  const i1 = await put(A, 20), i2 = await put(A, 21);
  await as(U[0], `select aotd.heartbeat($1, 120, 0, 140, 'furrowfield')`, [A]);
  eq((await as(U[0], `select aotd.move_item($1, 'bag', 20, 'bank', 0)`, [A])).ERR, 'your bank chest is at home: go up to your studio flat', 'pg: the chest is at home, not in the field');
  await as(U[0], `select aotd.heartbeat($1, 3.5, 0, -18.4, 'furrowfield')`, [A]);
  eq((await as(U[0], `select aotd.move_item($1, 'bag', 20, 'bank', 0)`, [A])).moved, i1, 'pg: by the Studio Flats door it opens: into the bank');
  eq((await as(U[0], `select aotd.move_item($1, 'bag', 21, 'bank', 27)`, [A])).moved, i2, 'pg: the 28th slot');
  eq((await as(U[0], `select aotd.move_item($1, 'bank', 27, 'bank', 28)`, [A])).ERR, 'no such slot', 'pg: no 29th');
  eq((await as(U[0], 'select aotd.load_character($1)', [A])).items.filter(i => i.container === 'bank').map(i => [i.id, i.slot]).sort(), [[i1, 0], [i2, 27]], 'pg: the bank comes back with load_character');
  await db.query(`update aotd.items set slot = 60 where id = $1`, [i2]);
  eq((await as(U[0], `select aotd.move_item($1, 'bank', 60, 'bag', 5)`, [A])).moved, i2, 'pg: what the server overflowed past 28 can still come out');
  await as(U[0], `select aotd.heartbeat($1, 3.5, 0, -18.4, 'gillshade_glen')`, [A]);
  eq((await as(U[0], `select aotd.move_item($1, 'bank', 0, 'bag', 6)`, [A])).code, 'PT409', 'pg: the same spot in another capital is not home');
  await as(U[0], `select aotd.heartbeat($1, 3.5, 0, -18.4, 'furrowfield')`, [A]);
  // Auntie Brindle's stall: the store leaves the studio, then comes back trimmed to 8
  await db.query(`insert into aotd.quest_progress (character_id, quest_id, state) values ($1, 'main_a1_root_cellar', 'active')`, [A]);
  const ss = await as(U[0], 'select aotd.claim_starter_stall($1)', [A]);
  ok(ss.ok && ss.store?.grid?.[0] > 8, 'pg: Auntie Brindle\'s stall takes a store that was in the studio');
  eq((await as(U[0], 'select aotd.load_character($1)', [A])).home?.mode, 'empty', 'pg: the studio stands empty, still theirs');
  const stall = ss.property.id, gw = ss.store.grid[0];
  await db.query(`update aotd.characters set gold = 5000 where id = $1`, [A]);
  for (let x = 0; x < 3; x++) await as(U[0], `select aotd.place_fixture($1, 'bin', $2, 2)`, [A, gw - 1 - x]);
  const n0 = await one('select count(*)::int from aotd.fixtures f join aotd.houses h on h.id = f.house_id where h.character_id = $1', [A]);
  ok(n0 > 8, `pg: ${n0} fixtures in the stall`);
  const mv = await as(U[0], `select aotd.set_property_mode($1, $2, 'owner')`, [A, home]);
  eq([mv.store?.grid, mv.store?.fixtures?.length, mv.store?.fixtures?.some(f => f.kind === 'checkout')], [[8, 8], 8, true], 'pg: "Move my store here": back in the studio with 8 fixtures, the till kept');
  ok(mv.gold > 5000 - 300, 'pg: the fixtures that came down were refunded');
  eq((await as(U[0], 'select aotd.list_properties($1, $2)', [srv, 'brindlemarket'])).properties.find(p => p.id === stall)?.occupant, null, 'pg: the stall is let go');
  // a new server never seeds anyone's studio; a second run of the file changes nothing
  await as(U[1], `select aotd.join_server('pvp')`);
  eq(await one(`select count(*)::int from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id where k.tier = 'studio'`), 1, 'pg: a new server seeds no studio');
  await db.exec(text);
  eq([await one(`select count(*)::int from aotd.properties p join aotd.city_plots k on k.prop_id = p.prop_id where k.tier = 'studio'`),
    (await as(U[0], 'select aotd.load_character($1)', [A])).home?.mode], [2, 'owner'], 'pg: safe to run again (A keeps theirs; the backfill gives B, who never claimed, one)');
  // the backfill gives every character one: B never claimed
  eq((await as(U[1], 'select aotd.load_character($1)', [B])).home?.id, H.studioId('mosskin', B), 'pg: the backfill gave the other character theirs');
  await db.close();
}

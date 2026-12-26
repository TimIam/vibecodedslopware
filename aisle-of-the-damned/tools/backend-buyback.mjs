// Buying back on the server, run by tools/backend-check.mjs (section 15; alone: node tools/backend-buyback.mjs).
// Static checks on 20261225120000_aotd_buy_back.sql, then (with PGlite) every migration in order and the shop counter
// used as a player: every kind of item sold and taken back whole, and what a cheater would try.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const BUYBACK_MIGRATION = '20261225120000_aotd_buy_back.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkBuyBack({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, BUYBACK_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b|\balter table aotd\.(?!buyback)/i.test(code), 'buy back: nothing is dropped and no other table is altered');
  for (const f of code.split(/create or replace function /).slice(1)) ok(/security definer set search_path = ''/.test(f), `${f.slice(0, f.indexOf('('))} pins search_path`);
  ok(/enable row level security/.test(code) && !/create policy/.test(code), 'the list is not a table players can read');
  if (!PGlite) return;

  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles().filter(f => f < BUYBACK_MIGRATION)) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const rows = async (q, p = []) => (await db.query(q, p)).rows, one = async (q, p = []) => Object.values((await rows(q, p))[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pvp')`)).server.id; await as(U[1], `select aotd.join_server('pvp')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Seller', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  const B = (await as(U[1], `select aotd.create_character($1, 'Other', 'hearthfolk', 'hexer')`, [srv])).character.id;
  await db.query(`delete from aotd.items where owner_id = $1`, [A]);
  const sell = (id, u = U[0], c = A) => as(u, `select aotd.sell_to_vendor($1, $2)`, [c, id]);
  const back = (id, u = U[0], c = A) => as(u, `select aotd.buy_back($1, $2)`, [c, id]);
  const list = async (u = U[0], c = A) => (await as(u, `select aotd.buyback_list($1)`, [c])).items;
  const gold = async (n, c = A) => n == null ? Number(await one(`select gold from aotd.characters where id = $1`, [c])) : db.query(`update aotd.characters set gold = $2 where id = $1`, [c, n]);
  let slot = 0;
  const put = async (o, c = A) => {
    const i = { kind: 'gear', def_id: null, base: 'mace', name: 'Test Mace', ilvl: 8, rarity: 'rare', qty: 1, stats: { str: 7, sta: 5 }, profile: 'bouncer', quality: null, crafter: null, potency: null, display: {}, slot: slot++ % 20, looted_by: null, ...o };
    const k = Object.keys(i);
    await db.exec(`select set_config('aotd.mycology', 'on', false)`);
    const id = await one(`insert into aotd.items (owner_id, container, ${k.join(',')}) values ($1, 'bag', ${k.map((_, n) => '$' + (n + 2)).join(',')}) returning id`, [c, ...k.map(x => i[x])]);
    await db.exec(`select set_config('aotd.mycology', '', false)`);
    return id;
  };
  const whole = id => one(`select to_jsonb(i) from aotd.items i where id = $1`, [id]);
  const state = async () => JSON.stringify([await one(`select jsonb_build_array(gold, xp, level) from aotd.characters where id = $1`, [A]), await rows(`select id, qty, slot from aotd.items where owner_id = $1 order by id`, [A]), await one(`select count(*)::int from aotd.sales`)]);
  const refused = async (label, code, f) => { const a = await state(), r = await f(), b = await state(); ok(r?.ERR && r.code === code && a === b, `${label} is refused and changes nothing`, JSON.stringify(r)); };

  // sold before the migration is there: as ever, and an old item is simply not on the list
  const early = await put({}); ok((await sell(early)).paid > 0, 'selling works without the migration');
  const oldPay = (await sell(await put({}))).paid;
  await db.exec(text); await db.exec(text); ok(true, 'the migration runs, and runs again');
  eq(await list(), [], 'the list starts empty');
  eq((await sell(await put({}))).paid, oldPay, 'the price paid is what it was');
  await db.query(`delete from aotd.buyback`);

  // every kind comes back the same row, for the same coins
  const trade = await one(`select id from aotd.item_defs where use = 'trade' order by id limit 1`), mat = await one(`select id from aotd.item_defs where kind = 'material' and use is distinct from 'trade' order by id limit 1`);
  const kinds = {
    'worn-in gear': { looted_by: B }, 'crafted gear': { name: "Someone's Fine Mace", quality: 98, crafter: 'Someone' },
    'a legendary': { name: 'Legend', rarity: 'legendary' }, 'a stack of materials': { kind: 'material', def_id: mat, base: null, name: 'Mats', rarity: 'common', qty: 17, stats: {}, ilvl: 1, profile: null },
    ...(trade ? { 'a trade crate': { kind: 'material', def_id: trade, base: null, name: 'Crate', rarity: 'common', qty: 1, stats: {}, ilvl: 1, profile: null } } : {}),
  };
  for (const [label, o] of Object.entries(kinds)) {
    const id = await put(o), was = await whole(id), a = await state(), g0 = await gold(), s = await sell(id);
    ok(s.paid >= 1 && s.gold === g0 + s.paid && s.buyback === true && !(await whole(id)), `${label}: sold`, JSON.stringify(s));
    const l = await list(); ok(l[0].price === s.paid && l[0].item.id === Number(id) && l[0].item.qty === (o.qty || 1), `${label}: on the list for what was paid`, JSON.stringify(l[0]));
    const r = await back(id);
    eq(await whole(id), was, `${label}: the very same item, in its slot`); eq(r.paid, s.paid, `${label}: for what was paid`); eq(await state(), a, `${label}: gold, XP, items and sales are as before`);
    await refused(`${label}: a second click`, 'PT404', () => back(id));
  }
  // an unidentified mushroom: comes back sealed, and nothing tells its kind
  const un = await one(`select id from aotd.item_defs where id like '%unident%' limit 1`), kind = await one(`select id from aotd.item_defs where kind = 'material' and id like '%mush%' and id not like '%unident%' limit 1`) || mat;
  if (un) {
    const id = await put({ kind: 'material', def_id: un, base: null, name: 'Unidentified', rarity: 'common', stats: {}, ilvl: 1, profile: null });
    await db.query(`insert into aotd.mushroom_secrets (item_id, def_id) values ($1, $2) on conflict (item_id) do update set def_id = excluded.def_id`, [id, kind]);
    await sell(id); eq(await one(`select count(*)::int from aotd.mushroom_secrets where item_id = $1`, [id]), 0, 'mushroom: sold');
    ok(!JSON.stringify(await list()).includes(kind), 'mushroom: the list does not say what it is');
    const r = await back(id); ok(!r.ERR && !JSON.stringify(r).includes(kind), 'mushroom: neither does buying it back', JSON.stringify(r));
    eq(await one(`select def_id from aotd.mushroom_secrets where item_id = $1`, [id]), kind, 'mushroom: the same kind is still inside');
    ok((await one(`select coalesce(current_setting('aotd.mycology', true), '')`)) !== 'on', 'mushroom: the guard is back');
  } else ok(false, 'mushroom: no unidentified kind in the seed');

  // round and round: nothing gained
  await db.query(`delete from aotd.items where owner_id = $1`, [A]);
  const loop = await put({}); let a = await state();
  for (let i = 0; i < 25; i++) { await sell(loop); await back(loop); }
  eq(await state(), a, '25 rounds make no gold, XP, items or sales rows');

  // refusals
  const x = await put({}), paid = (await sell(x)).paid;
  await refused('a stranger naming your character', 'PT403', () => back(x, U[1], A));
  await refused("someone else's sale", 'PT404', () => back(x, U[1], B));
  eq(await list(U[1], B), [], "nobody else's list shows it");
  await gold(paid - 1); await refused('one coin short', 'PT402', () => back(x)); await gold(paid);
  const size = await one(`select aotd.bag_slots($1)::int`, [A]);
  for (let s = 0; s < size; s++) if (!(await one(`select 1 from aotd.items where owner_id = $1 and container = 'bag' and slot = $2`, [A, s]))) await put({ slot: s });
  await refused('a full bag', 'PT409', () => back(x));
  await db.query(`delete from aotd.items where owner_id = $1 and slot = 3`, [A]);
  const r = await back(x); eq([r.item?.slot, r.gold], [3, 0], 'its old slot is taken: the free one; the last coin is enough');
  await db.query(`delete from aotd.items where owner_id = $1`, [A]);

  // a fight with a player
  await db.query(`insert into aotd.field_players (id, zone, entered_at, seen_at, hp, combat_at) select id, zone, now(), now(), 100, clock_timestamp() from aotd.characters where id = $1 on conflict (id) do update set zone = excluded.zone, combat_at = excluded.combat_at, hp = 100`, [A]);
  const f = await put({}), fs_ = await sell(f); ok(fs_.paid > 0 && fs_.buyback === false, 'sold in a fight: paid, not kept'); await refused('buying that back', 'PT404', () => back(f));
  await db.query(`update aotd.field_players set combat_at = null where id = $1`, [A]);
  const f2 = await put({}); await sell(f2); await db.query(`update aotd.field_players set combat_at = clock_timestamp() where id = $1`, [A]);
  await refused('buying back in a fight', 'PT409', () => back(f2));
  await db.query(`update aotd.field_players set combat_at = null, hp = 0 where id = $1`, [A]); await refused('buying back while down', 'PT409', () => back(f2));
  await db.query(`delete from aotd.field_players where id = $1`, [A]);

  // bounded: 12, newest first, 7 days
  await db.query(`delete from aotd.buyback`); const ids = [];
  for (let i = 0; i < 15; i++) { const id = await put({ name: 'No ' + i }); ids.push(Number(id)); await sell(id); }
  eq((await list()).map(l => l.item.id), ids.slice(3).reverse(), 'the last 12, newest first'); eq(await one(`select count(*)::int from aotd.buyback`), 12, 'and no more are stored');
  await refused('the 13th', 'PT404', () => back(ids[2]));
  await db.query(`update aotd.buyback set sold_at = now() - interval '8 days' where item_id = $1`, [ids[14]]);
  ok(!(await list()).some(l => l.item.id === ids[14]), 'after 7 days it is off the list'); await refused('after 7 days', 'PT404', () => back(ids[14]));
  await sell(await put({})); eq(await one(`select count(*)::int from aotd.buyback where item_id = $1`, [ids[14]]), 0, 'and gone with the next sale');

  // sold on to a player: only sales to a shopkeeper are listed, and a deleted looter does not block
  const l2 = await put({ looted_by: B }); await sell(l2); await db.query(`delete from aotd.characters where id = $1`, [B]);
  const lb = await back(l2); ok(!lb.ERR && (await whole(l2)).looted_by === null, 'the looter left the game: it still comes back', JSON.stringify(lb));

  // rights
  for (const role of ['anon', 'authenticated']) {
    for (const [fn, want] of [['sell_to_vendor(uuid,bigint)', role === 'authenticated'], ['buyback_list(uuid)', role === 'authenticated'], ['buy_back(uuid,bigint)', role === 'authenticated'], ['in_field_fight(aotd.characters)', false]]) eq(await one(`select has_function_privilege($1, 'aotd.' || $2, 'execute')`, [role, fn]), want, `${role} ${want ? 'may' : 'may not'} call ${fn}`);
    eq(await one(`select has_table_privilege($1, 'aotd.buyback', 'select, insert, update, delete')`, [role]), false, `${role} cannot touch the table`);
  }
  ok(await one(`select relrowsecurity from pg_class where oid = 'aotd.buyback'::regclass`), 'row level security is on');
  await db.query(`delete from aotd.characters where id = $1`, [A]); eq(await one(`select count(*)::int from aotd.buyback`), 0, 'a deleted character leaves nothing behind');
  await db.close?.();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pass = 0, failed = 0;
  const ok = (c, name, info = '') => { if (c) pass++; else { failed++; console.log('FAIL', name, info); } }, eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  const at = process.env.AOTD_PGLITE, PGlite = at && (await import(pathToFileURL(path.join(at, 'dist', 'index.js')).href)).PGlite;
  await checkBuyBack({ ok, eq, PGlite }); console.log(`${pass} passed, ${failed} failed${PGlite ? '' : ' (static only)'}`); process.exit(failed ? 1 : 0);
}

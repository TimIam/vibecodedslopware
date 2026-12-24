// Town merchants on the server, run by tools/backend-check.mjs (section 13). Static checks on
// 20261221210000_aotd_town_merchants.sql, then (with PGlite) every migration in order and the counters used as a
// player: every offer of the catalogue bought once, and what must be refused without a coin moving.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const MARKET_MIGRATION = '20261221210000_aotd_town_merchants.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkMarket({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, MARKET_MIGRATION), 'utf8');
  ok(/create or replace function aotd\.buy_market/.test(text) && !/create table aotd/.test(text), 'market: safe to run again');
  ok(/security definer set search_path = ''/.test(text) && /aotd\.mine\(p_character,\s*true\)/.test(text), 'buy_market pins search_path and checks (and locks) the caller');
  ok(/revoke all on aotd\.market_stands, aotd\.market_goods from public, anon, authenticated/.test(text), 'the catalogue is not a table players can read or write');
  if (!PGlite) return;

  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  const rows = async (q, p = []) => (await db.query(q, p)).rows, one = async (q, p = []) => Object.values((await rows(q, p))[0] || {})[0];
  const count = () => one(`select (select count(*) from aotd.market_stands)::int || '/' || (select count(*) from aotd.market_goods)::int`);
  const n = await count(); await db.exec(text); await db.exec(fs.readFileSync(path.join(dir, '20261224180000_aotd_farming.sql'), 'utf8'));      // it added the hay and the leads
  eq(await count(), n, 'market: a second run changes nothing');
  eq(await one(`select count(*)::int from aotd.market_stands s where not exists (select from aotd.market_goods g where g.rank = s.rank and g.trade = s.trade)`), 0, 'every counter has stock');
  eq((await rows(`select id from aotd.market_stands where aotd.in_bounds(zone, x, z) is not true limit 5`)).length, 0, 'every counter is inside its zone');

  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(U[0], `select aotd.join_server('pve')`)).server.id;
  await as(U[1], `select aotd.join_server('pve')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Shopper', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  const buy = (stand, sku, u = U[0]) => as(u, `select aotd.buy_market($1, $2, $3)`, [A, stand, sku]);
  const state = () => one(`select c.gold || ':' || (select count(*) || ':' || coalesce(sum(qty), 0) from aotd.items i where i.owner_id = c.id) from aotd.characters c where c.id = $1`, [A]);
  const stand = s => db.query(`update aotd.characters set zone = $2, pos_x = $3, pos_z = $4, gold = 100000 where id = $1`, [A, s.zone, s.x, s.z]);

  // one counter of every rank and trade: everything on it, once
  let bought = 0; const wrong = [];
  for (const s of await rows(`select distinct on (rank, trade) * from aotd.market_stands order by rank, trade, id`)) {
    for (const g of await rows(`select sku, price, item from aotd.market_goods where rank = $1 and trade = $2`, [s.rank, s.trade])) {
      await db.query(`delete from aotd.items where owner_id = $1`, [A]); await stand(s);
      const r = await buy(s.id, g.sku), it = (await rows(`select * from aotd.items where owner_id = $1`, [A])); bought++;
      const w = g.item, i = it[0], good = r?.paid === g.price && Number(r.gold) === 100000 - g.price && it.length === 1 && i.qty === 1 && i.container === 'bag'
        && (w.type === 'gear' ? i.base === w.base && i.name === w.name && i.ilvl === w.level && i.rarity === w.rarity && JSON.stringify(Object.entries(i.stats).sort()) === JSON.stringify(Object.entries(w.stats).sort())
          : i.def_id === w.id && (w.type !== 'consumable' || i.potency === w.potency));
      if (!good) wrong.push(`${s.rank} ${s.trade} ${g.sku}: ${JSON.stringify(r).slice(0, 120)}`);
    }
  }
  eq(wrong.slice(0, 5), [], `every offer sells as shown (${bought})`);
  eq(bought, await one(`select count(*)::int from aotd.market_goods`), 'every offer has a counter that sells it');

  const s = (await rows(`select * from aotd.market_stands where zone = 'town' and trade = 'weaponsmith' order by id limit 1`))[0];
  const far = (await rows(`select * from aotd.market_stands where zone <> 'town' and trade = 'weaponsmith' order by id limit 1`))[0];
  const sku = await one(`select sku from aotd.market_goods where rank = $1 and trade = 'weaponsmith' order by price limit 1`, [s.rank]);
  await db.query(`delete from aotd.items where owner_id = $1`, [A]); await stand(s);
  const refused = async (label, code, f) => { const a = await state(), r = await f(), b = await state(); ok(r?.ERR && r.code === code && a === b, `${label} is refused and costs nothing`, JSON.stringify(r)); };
  await refused('an offer of another trade', 'PT404', () => buy(s.id, 'thread'));
  await refused('a counter in another zone', 'PT409', () => buy(far.id, sku));
  await refused('a counter that does not exist', 'PT409', () => buy('market:town:nobody', sku));
  await refused('a stranger spending your gold', 'PT403', () => buy(s.id, sku, U[1]));
  await db.query(`update aotd.characters set pos_x = pos_x + 6 where id = $1`, [A]); await refused('six metres away', 'PT409', () => buy(s.id, sku));
  await stand(s); await db.query(`update aotd.characters set gold = 0 where id = $1`, [A]); await refused('an empty purse', 'PT402', () => buy(s.id, sku));
  await stand(s); let full = 0; while (full < 40 && !(await buy(s.id, sku)).ERR) full++;
  await refused(`a full bag (after ${full})`, 'PT409', () => buy(s.id, sku));
  await db.close?.();
}

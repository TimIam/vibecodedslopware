#!/usr/bin/env node
// A healer brings a fallen player back on the server (section 16 of tools/backend-check.mjs; alone: node tools/backend-raise.mjs).
// Static checks on 20261230120000_aotd_raise_again.sql, then (with PGlite) every migration in order and what a cheater would try.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const RAISE_MIGRATION = '20261230120000_aotd_raise_again.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkRaise({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, RAISE_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b/i.test(code), 'raise: nothing is dropped');
  for (const f of code.split(/create or replace function /).slice(1)) ok(/security definer set search_path = ''/.test(f), `${f.slice(0, f.indexOf('('))} pins search_path`);
  ok(/enable row level security/.test(code) && !/create policy/.test(code), 'the offers are not a table players can read');
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text); ok(true, 'the migration runs again');
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0], q = (s, p) => db.query(s, p);
  const U = ['a', 'b', 'c', 'd'].map((c, i) => `${c.repeat(8)}-${String(i + 1).repeat(4)}-1111-1111-111111111111`);
  for (const u of U) await q('insert into auth.users values ($1)', [u]);
  const as = async (u, s, p = []) => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(s, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const id = [];
  for (const [i, cls] of ['greeter', 'bouncer', 'mender', 'butcher'].entries()) {
    const srv = (await as(U[i], `select aotd.join_server('pvp')`)).server.id;
    id.push((await as(U[i], `select aotd.create_character($1, $2, 'hearthfolk', $3)`, [srv, 'Hero ' + 'abcd'[i], cls])).character.id);
    await as(U[i], `select aotd.heartbeat($1, 0, 0, 0, 'town')`, [id[i]]);
  }
  const put = (i, zone, x, z) => q(`insert into aotd.field_motion (id, zone, x, z, at_time, credit) values ($1, $2, $3, $4, clock_timestamp(), 3) on conflict (id) do update set zone = excluded.zone, x = excluded.x, z = excluded.z`, [id[i], zone, x, z]);
  const where = async i => (await q('select zone, x, z from aotd.field_motion where id = $1', [id[i]])).rows[0];
  const raise = (i, j) => as(U[i], `select aotd.raise_player($1, $2)`, [id[i], id[j]]), rise = (i, x, z, c = i) => as(U[i], `select aotd.rise($1, $2, $3)`, [id[c], x, z]);
  const Z = 'millbrook_downs'; await put(0, Z, 100, 50); await put(1, Z, 0, 0); await put(2, Z, 100, 50); await put(3, 'town', 0, 0);
  const no = (r, code, label) => ok(r?.ERR && r.code === code, 'raise: ' + label, JSON.stringify(r));
  no(await raise(0, 1), 'PT403', 'not below level 10');
  await q('update aotd.characters set level = 12');
  no(await raise(1, 3), 'PT403', 'not a bouncer'); no(await raise(0, 0), 'PT404', 'not yourself');
  no(await as(U[1], `select aotd.raise_player($1, $2)`, [id[0], id[1]]), 'PT403', 'not with somebody else\'s healer');
  no(await rise(1, 100, 50), 'PT409', 'nobody rises unasked');
  no(await raise(0, 3), 'PT409', 'not somebody in another zone');
  eq((await raise(0, 1)).raised, id[1], 'the greeter calls the bouncer');
  no(await raise(0, 1), 'PT409', 'not twice in one cast');
  await q(`update aotd.characters set level = 12, last_killed_at = clock_timestamp() where id = $1`, [id[3]]); await q(`update aotd.raise_offers set at_time = at_time - interval '6 seconds'`);
  eq((await raise(0, 3)).raised, id[3], 'six seconds on the greeter calls the next one'); await q(`update aotd.raise_offers set used = true where target = $1`, [id[3]]);
  no(await rise(3, 100, 50), 'PT409', 'the offer is to one player'); no(await rise(3, 100, 50, 1), 'PT403', 'who answers it themself');
  no(await rise(1, 130, 50), 'PT409', 'only near the healer'); no(await rise(1, null, 50), 'PT409', 'and somewhere');
  no(await rise(1, 'NaN', 50), 'PT409', 'not at no number');
  await q(`insert into aotd.field_players (id, zone, entered_at, seen_at, combat_at) select $1, $2, clock_timestamp(), clock_timestamp(), clock_timestamp()`, [id[1], Z]).catch(e => ok(false, 'fight row: ' + e.message));
  no(await rise(1, 110, 50), 'PT409', 'not out of a fight');
  await q('delete from aotd.field_players where id = $1', [id[1]]);
  eq((await rise(1, 110, 50)).zone, Z, 'the bouncer rises');
  eq(await where(1), { zone: Z, x: 110, z: 50 }, 'and the server has them there');
  no(await rise(1, 110, 50), 'PT409', 'once');
  await q('update aotd.characters set last_killed_at = clock_timestamp() - interval \'1 minute\' where id = $1', [id[3]]);
  eq((await raise(2, 3)).raised, id[3], 'the mender calls somebody killed by a player, who woke in town');
  eq((await rise(3, 101, 51)).zone, Z, 'who comes back to the field');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, what, more = '') => { n++; if (!c) { bad++; console.log('FAIL', what, more); } };
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist/index.js')) : '@electric-sql/pglite');
  await checkRaise({ ok, eq: (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, JSON.stringify(a)), PGlite });
  console.log(`raise: ${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
}

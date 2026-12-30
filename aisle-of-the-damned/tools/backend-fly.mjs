#!/usr/bin/env node
// Ghosts that fly on a PvP server (the last section of tools/backend-check.mjs; alone: AOTD_PGLITE=... node tools/backend-fly.mjs).
// 20261230200000_aotd_ghost_flight.sql after every other migration: what a ghost may do, and what a cheater would try.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FLY } from '../js/fly.js';
import { CLASSES } from '../js/classes.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const FLY_MIGRATION = '20261230200000_aotd_ghost_flight.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;

export async function checkFly({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, FLY_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b/i.test(code), 'fly: nothing is dropped');
  for (const f of code.split(/create or replace function /).slice(1)) ok(/security definer set search_path = ''/.test(f), `${f.slice(0, f.indexOf('('))} pins search_path`);
  const rate = +/least\(80, g\.credit \+ ([\d.]+)/.exec(code)[1], fastest = FLY.mult * Math.max(...Object.values(CLASSES).map(c => c.speed));
  ok(rate > fastest && rate < fastest * 1.2, `fly: the server allows ${rate} m/s, the fastest ghost flies ${fastest}`);
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text); ok(true, 'the migration runs again');
  const q = (s, p) => db.query(s, p), one = async (s, p = []) => Object.values((await q(s, p)).rows[0] || {})[0];
  const U = ['a', 'b'].map((c, i) => `${c.repeat(8)}-${String(i + 1).repeat(4)}-1111-1111-111111111111`); for (const u of U) await q('insert into auth.users values ($1)', [u]);
  const as = async (u, s, p = []) => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(s, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const id = []; for (const [i, rules] of ['pvp', 'pve'].entries()) {
    const srv = (await as(U[i], `select aotd.join_server($1)`, [rules])).server.id; id.push((await as(U[i], `select aotd.create_character($1, $2, 'hearthfolk', 'bouncer')`, [srv, 'Hero ' + 'ab'[i]])).character.id); await as(U[i], `select aotd.heartbeat($1, 0, 0, 0, 'town')`, [id[i]]);
  }
  const Z = 'millbrook_downs', fly = (x, z, zone = Z, i = 0, u = i) => as(U[u], 'select aotd.field_fly($1, $2, $3, $4)', [id[i], zone, x, z]);
  const walk = (x, z, warned = false) => as(U[0], `select aotd.field_path($1, $2, $3, $4, $5, null, '[]'::jsonb)`, [id[0], Z, x, z, warned]);
  const put = async (x, z) => { await q(`insert into aotd.field_motion (id, zone, x, z, at_time, credit) values ($1, $2, $3, $4, clock_timestamp(), 8) on conflict (id) do update set zone = excluded.zone, x = excluded.x, z = excluded.z, at_time = excluded.at_time, credit = 8, respawn_until = null`, [id[0], Z, x, z]); };
  const later = s => q(`update aotd.ghost_flights set at_time = at_time - make_interval(secs => $1)`, [s]);
  const no = (r, why, label) => ok(r?.ok === false && r.reason === why, 'fly: ' + label, JSON.stringify(r));
  await put(0, 4);
  eq((await fly(null, null, null)).flies, true, 'anybody may ask whether ghosts fly here');
  no(await fly(3, 4), 'alive', 'nobody flies who has not died');
  eq((await as(U[1], 'select aotd.field_fly($1, $2, 1, 1)', [id[0], Z])).code, 'PT403', 'nor with somebody else\'s character');
  await q('update aotd.characters set last_death_at = clock_timestamp() where id = $1', [id[0]]);
  const wall = (await q(`select x, z, r from aotd.terrain where zone = $1 and not low and r > 2 and abs(x) < 500 and abs(z) < 500 order by x * x + z * z limit 1`, [Z])).rows[0];
  await put(wall.x + wall.r + 3, wall.z);
  ok((await walk(wall.x, wall.z)).ok === false, 'a walker stops at a rock');
  ok((await fly(wall.x, wall.z)).ok === true, 'a ghost goes through it');
  await later(10); ok((await fly(wall.x + 60, wall.z)).ok, 'and on, 60 m after some seconds of silence');
  no(await fly(wall.x + 160, wall.z), 'speed', 'but not 100 m in a moment');
  await later(1); ok((await fly(wall.x + 60 + fastest, wall.z)).ok, 'a second at full speed is fine');
  for (let i = 0; i < 12; i++) await later(0.35), eq((await fly(wall.x + 60 + fastest - (i + 1) * 0.35 * fastest, wall.z)).ok, true, 'packet after packet');
  await later(60); no(await fly(0, 4, 'marrow_market'), 'road', 'another zone is reached by its road'); no(await fly(5000, 0), 'bounds', 'not out of the zone'); no(await fly('NaN', 0), 'bounds', 'nor to no number');
  eq(await one('select zone from aotd.field_players where id = $1', [id[0]]) ?? null, null, 'nobody can attack a ghost');
  await later(60); await fly(-50, -20); await later(60); await fly(0, 4); ok((await walk(1, 4, true)).eligible === true, 'alive again, in the open');
  await later(60); no(await fly(5, 4), 'alive', 'and no ghost any more');
  await q(`update aotd.field_players set combat_at = clock_timestamp() where id = $1`, [id[0]]); await q(`update aotd.characters set last_death_at = clock_timestamp() - interval '10 seconds' where id = $1`, [id[0]]); no(await fly(2, 4), 'warning', 'nobody flies out of a fight');
  await q(`update aotd.characters set last_death_at = clock_timestamp() - interval '40 minutes' where id = $1`, [id[0]]); no(await fly(2, 4), 'alive', 'a death long ago is over');
  await q(`update aotd.field_motion set respawn_until = clock_timestamp() + interval '30 seconds' where id = $1`, [id[0]]); await q('update aotd.field_players set zone = null where id = $1', [id[0]]);
  ok((await fly(2, 4)).ok, 'who died with an empty bag flies as well');
  ok((await fly(300, 300, Z, 1)).ok, 'a PvE server checks no way, as before');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, what, more = '') => { n++; if (!c) { bad++; console.log('FAIL', what, more); } };
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist/index.js')) : '@electric-sql/pglite');
  await checkFly({ ok, eq: (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, JSON.stringify(a)), PGlite });
  console.log(`fly: ${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
}

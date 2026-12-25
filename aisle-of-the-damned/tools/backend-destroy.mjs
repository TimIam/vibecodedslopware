// Destroying an item on the server, run by tools/backend-check.mjs (alone: AOTD_PGLITE=... node tools/backend-destroy.mjs).
// Every migration in order on PGlite, then what a player and a cheater would try.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const DESTROY_MIGRATION = '20261225160000_aotd_destroy_item.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;

export async function checkDestroy({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, DESTROY_MIGRATION), 'utf8'), code = text.replace(/--.*$/gm, '');
  ok(!/\bdrop\b|\btruncate\b|\balter\b/i.test(code) && /security definer set search_path = ''/.test(code), 'destroy: drops nothing, pins search_path');
  if (!PGlite) return;
  const db = new PGlite(); await db.exec(STUB);
  for (const f of fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text);                                                                       // and again
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = ['a1111111-1111-1111-1111-111111111111', 'b2222222-2222-2222-2222-222222222222'];
  for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const srv = (await as(U[0], `select aotd.join_server('pvp')`)).server.id; await as(U[1], `select aotd.join_server('pvp')`);
  const A = (await as(U[0], `select aotd.create_character($1, 'Tidy', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  const B = (await as(U[1], `select aotd.create_character($1, 'Other', 'hearthfolk', 'hexer')`, [srv])).character.id;
  await db.query(`delete from aotd.items where owner_id = $1`, [A]);
  let slot = 0;
  const put = (container = 'bag', c = A) => one(`insert into aotd.items (owner_id, container, slot, kind, base, name, ilvl, rarity, qty, stats, profile) values ($1, $2, $3, 'gear', 'mace', 'Test Mace', 8, 'rare', 1, '{"str":7}', 'bouncer') returning id`, [c, container, slot++]);
  const gone = (id, u = U[0], c = A) => as(u, `select aotd.destroy_item($1, $2)`, [c, id]);
  const there = id => one(`select count(*)::int from aotd.items where id = $1`, [id]);
  const state = () => one(`select jsonb_build_array(c.gold, c.xp, c.level, (select count(*) from aotd.sales), (select count(*) from aotd.buyback)) from aotd.characters c where id = $1`, [A]);
  const refused = async (label, code, id, ...by) => { const r = await gone(id, ...by); ok(r?.ERR && r.code === code && await there(id) === 1, `destroy: ${label} is refused and the item stays`, JSON.stringify(r)); };

  const x = await put(), keep = await put(), was = await state(), r = await gone(x);
  ok(r.destroyed === Number(x) && await there(x) === 0 && await there(keep) === 1, 'destroy: that item goes, the next one stays', JSON.stringify(r));
  eq(await state(), was, 'destroy: no gold, XP, sale or buy back');
  eq((await gone(x)).code, 'PT404', 'destroy: a second click finds nothing');
  await refused("another player's item", 'PT404', keep, U[1], B);
  const c = await gone(keep, U[1], A); ok(c.ERR && await there(keep) === 1, "destroy: nobody acts for another player's character", JSON.stringify(c));
  await refused('an item in the bank', 'PT404', await put('bank'));
  await db.query(`insert into aotd.field_players (id, zone, entered_at, seen_at, hp, combat_at) select id, zone, now(), now(), 100, clock_timestamp() from aotd.characters where id = $1 on conflict (id) do update set zone = excluded.zone, combat_at = excluded.combat_at, hp = 100`, [A]);
  await refused('in a fight with a player', 'PT409', keep);
  await db.query(`update aotd.field_players set combat_at = null, hp = 0 where id = $1`, [A]); await refused('while down', 'PT409', keep);
  await db.query(`update aotd.field_players set hp = 100 where id = $1`, [A]); ok(!(await gone(keep)).ERR, 'destroy: and after the fight it works');
  for (const [role, want] of [['anon', false], ['authenticated', true]]) eq(await one(`select has_function_privilege($1, 'aotd.destroy_item(uuid,bigint)', 'execute')`, [role]), want, `destroy: ${role} may ${want ? '' : 'not '}call it`);
  await db.close?.();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let pass = 0, failed = 0;
  const ok = (c, name, info = '') => { if (c) pass++; else { failed++; console.log('FAIL', name, info); } }, eq = (a, b, name) => ok(JSON.stringify(a) === JSON.stringify(b), name, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  const at = process.env.AOTD_PGLITE, PGlite = at && (await import(pathToFileURL(path.join(at, 'dist', 'index.js')).href)).PGlite;
  await checkDestroy({ ok, eq, PGlite }); console.log(`${pass} passed, ${failed} failed${PGlite ? '' : ' (static only)'}`); process.exit(failed ? 1 : 0);
}

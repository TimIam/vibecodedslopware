// XP checks, run by tools/backend-check.mjs (section 8). Tim, 2026-12-21: kill and quest XP 20% higher.
// Static: 20261221150000_aotd_xp_mult.sql sets config xp_mult to js/world.js XP_MULT and turn_in_quest pays x it.
// With PGlite: every migration in order, then a real turn-in pays js/world.js questPay of the quest row's XP,
// the same as js/net.js's offline turn_in_quest.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as WQ from '../js/world.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const XP_MIGRATION = '20261221150000_aotd_xp_mult.sql';
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();

export async function checkXp({ ok, eq, PGlite }) {
  const text = fs.readFileSync(path.join(dir, XP_MIGRATION), 'utf8');
  const code = text.replace(/--[^\n]*/g, '');
  eq(Number(code.match(/\('xp_mult', '([^']*)'::jsonb\)/)?.[1]), WQ.XP_MULT, 'config xp_mult is js/world.js XP_MULT');
  ok(/create or replace function aotd\.turn_in_quest/.test(code) && /set search_path = ''/.test(code) && /security definer/.test(code), 'turn_in_quest is replaced in place, search_path pinned');
  ok(/aotd\.mine\(p_character, true\)/.test(code) && /cfg\('xp_mult'\)/.test(code), 'turn_in_quest still checks the caller and pays x xp_mult');
  const last = allFiles().filter(f => /function aotd\.turn_in_quest/.test(fs.readFileSync(path.join(dir, f), 'utf8'))).at(-1);
  eq(last, XP_MIGRATION, 'the xp_mult migration has the newest turn_in_quest');
  if (!PGlite) return;

  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(text);     // safe to run again
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const U = 'd4444444-4444-4444-4444-444444444444';
  await db.query('insert into auth.users values ($1)', [U]);
  const as = async (q, p = []) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]);
    try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; }
  };
  const srv = (await as(`select aotd.join_server('pve')`)).server.id;
  const A = (await as(`select aotd.create_character($1, 'Xpcheck', 'hearthfolk', 'bouncer')`, [srv])).character.id;
  eq((await as(`select aotd.accept_quest($1, 'intro_hearthfolk')`, [A])).state, 'active', 'pg (all migrations): the intro is accepted');
  await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '1 hour'`);
  await db.exec(`update aotd.characters set level = 4, xp = ${WQ.totalXpTo(4)} where id = '${A}'`);
  const t = await as(`select aotd.turn_in_quest($1, 'intro_hearthfolk')`, [A]);
  eq([t.gold, t.xp], [25, WQ.questPay(Math.round(WQ.xpToLevel(4) * 0.08))], 'pg (all migrations): the intro pays 8% of level 4 x XP_MULT, as js/net.js does offline');
}

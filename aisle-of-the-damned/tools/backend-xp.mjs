// XP checks, run by tools/backend-check.mjs (section 8). Tim, 2026-12-21: kill and quest XP 20% higher.
// Static: 20261221150000_aotd_xp_mult.sql sets config xp_mult to js/world.js XP_MULT and turn_in_quest pays x it.
// With PGlite: every migration in order, then a real turn-in pays js/world.js questPay of the quest row's XP,
// the same as js/net.js's offline turn_in_quest. And gathering (Tim, 2026-12-26: x4): 20261226040000_aotd_gather_xp.sql is the
// claim_loot before it but for its XP budget (which every later one keeps), which is js/net.js lootBudget and takes every kind of gathering whole.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as WQ from '../js/world.js';
import * as N from '../js/net.js';
import { tierOf } from '../js/items.js';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
export const XP_MIGRATION = '20261221150000_aotd_xp_mult.sql';
export const GATHER_XP_MIGRATION = '20261226040000_aotd_gather_xp.sql';
export const QUEST_XP_MIGRATION = '20261225090000_aotd_quest_xp.sql';       // XP by the player's level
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
  eq(Number(fs.readFileSync(path.join(dir, '20261225210000_aotd_quest_xp_x10.sql'), 'utf8').match(/\('xp_mult', '([^']*)'::jsonb\)/)?.[1]), WQ.XP_MULT * WQ.QUEST_XP_MULT, 'and then x QUEST_XP_MULT');
  const last = allFiles().filter(f => /function aotd\.turn_in_quest/.test(fs.readFileSync(path.join(dir, f), 'utf8'))).at(-1);
  eq(last, QUEST_XP_MIGRATION, 'the quest XP migration has the newest turn_in_quest');
  const fnOf = f => fs.readFileSync(path.join(dir, f), 'utf8').match(/create (?:or replace )?function aotd\.claim_loot\([\s\S]*?\n\$\$;/)?.[0].split('\n');
  const claims = allFiles().filter(fnOf), now = fnOf(GATHER_XP_MIGRATION), was = fnOf(claims.filter(f => f < GATHER_XP_MIGRATION).at(-1));
  const budget = f => fnOf(f).filter(l => /^\s*v_max_xp :=/.test(l));
  eq([budget(claims.at(-1)).length, budget(claims.at(-1))], [1, budget(GATHER_XP_MIGRATION)], 'the newest claim_loot still has the gathering XP budget');
  eq([now.length, now.filter((l, i) => l !== was[i]).map(l => /^\s*v_max_xp :=/.test(l))], [was.length, [true]], 'and it is the one before, line for line, but for the XP budget');
  ok(!/^\s*(drop|delete|truncate|alter)\b/im.test(fs.readFileSync(path.join(dir, GATHER_XP_MIGRATION), 'utf8').replace(/--[^\n]*/g, '')), 'gathering XP: no DROP, no DELETE');
  // offline: a claim is granted by the same budget
  await N.loadQuestDefs();
  const net = N.offlineNet({ getItem: () => null, setItem() { } }); await net.signIn();
  const oA = (await net.createCharacter((await net.joinServer('pve')).server.id, 'Xpherb', 'hearthfolk', 'bouncer')).character.id, oC = net._world().chars[oA];
  // every kind of gathering at every level and tier a hero of it can work, 10 seconds after the last claim, as often as the game claims (from level 4
  // for tier 2, whose 60 skill nobody has sooner)
  const jobs = [];
  for (let L = 1; L < WQ.MAX_LEVEL; L++) for (let t = 1; t <= Math.min(5, tierOf(L) + (L < 4 ? 0 : 1)); t++) for (const k of WQ.GATHER_WORK) jobs.push({ k, L, t, xp: WQ.xpForWork(k, WQ.TIER_LEVEL(t), L) });
  const short = [];
  for (const j of jobs) {
    Object.assign(oC, { level: j.L, xp: WQ.totalXpTo(j.L), loot_claimed_at: Date.now() - 10000 });
    const r = await net.claimLoot(oA, [], 0, j.xp); if (r.xp !== j.xp || oC.xp !== WQ.totalXpTo(j.L) + j.xp) short.push({ ...j, got: r.xp });
  }
  eq(short, [], `offline: ${jobs.length} gathering jobs are paid in full`);
  if (!PGlite) return;

  const db = new PGlite();
  await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const f of [QUEST_XP_MIGRATION, GATHER_XP_MIGRATION]) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));     // safe to run again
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
  // every notice-board quest carries world.js's percent, and pays what the game says at every level
  const rows = (await db.query(`select id, xp, xp_pct::float8 as pct, min_level from aotd.quests where line_kind = 'leveling'`)).rows;
  const world = WQ.QUESTS.filter(q => !q.repeatable);
  eq(rows.length, world.length, 'pg: as many leveling quests as world.js has');
  ok(world.every(q => { const r = rows.find(x => x.id === q.id); return r && r.xp === 0 && r.pct === q.rewards.xpPct && r.min_level === q.minLevel; }), 'pg: each pays world.js its percent of a level');
  const bad = [], tried = [world.find(q => q.type === 'kill' && q.minLevel === 1), world.find(q => q.type === 'bounty'), world.find(q => q.type === 'gather' && q.minLevel > 4)];
  for (const q of tried) for (let L = q.minLevel; L <= WQ.MAX_LEVEL; L++) {
    await db.query(`delete from aotd.quest_progress where character_id = $1`, [A]); await db.query(`delete from aotd.items where owner_id = $1`, [A]);
    await db.query(`update aotd.characters set level = $2, xp = $3 where id = $1`, [A, L, WQ.totalXpTo(L)]);
    await as(`select aotd.accept_quest($1, $2)`, [A, q.id]); await db.exec(`update aotd.quest_progress set accepted_at = now() - interval '1 hour'`);
    const r = await as(`select aotd.turn_in_quest($1, $2)`, [A, q.id]), want = WQ.questPay(WQ.worldQuestXp(q, L));
    if (Number(r.xp) !== want && L < WQ.MAX_LEVEL) bad.push(`${q.id} at ${L}: ${r.ERR || r.xp}, not ${want}`);
  }
  eq(bad, [], 'pg: quests pay by the level of whoever hands them in, exactly as the game shows');
  // gathering: the server pays what xpForWork says for every kind. In one transaction, so the window is to the millisecond.
  const claim = async (L, secs, xp) => {
    await db.exec('begin');
    await db.query(`update aotd.characters set level = $2, xp = $3, loot_claimed_at = now() - make_interval(secs => $4) where id = $1`, [A, L, WQ.totalXpTo(L), secs]);
    const r = await one(`select aotd.claim_loot($1, '[]'::jsonb, 0, $2)`, [A, xp]);
    await db.exec('commit'); return r;
  };
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]);
  const less = [];
  for (const j of jobs) { const r = await claim(j.L, 10, j.xp); if (Number(r.xp) !== j.xp || Number(r.character.xp) !== WQ.totalXpTo(j.L) + j.xp || r.character.level !== WQ.levelForXp(WQ.totalXpTo(j.L) + j.xp)) less.push({ ...j, got: r.xp }); }
  eq(less, [], `pg: ${jobs.length} gathering jobs are paid in full, as offline`);
  const caps = [];
  for (const L of [1, 5, 10, 20, 24]) for (const secs of [0, 8, 60, 600, 5000]) { const r = await claim(L, secs, 1e9), want = N.lootBudget(L, secs, false).xp; if (Number(r.xp) !== want) caps.push([L, secs, r.xp, want]); }
  eq(caps, [], 'pg: a claim takes at most js/net.js lootBudget of XP');
}

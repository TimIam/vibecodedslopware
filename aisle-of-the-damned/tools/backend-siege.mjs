#!/usr/bin/env node
// The siege endgame on the server (section 17 of tools/backend-check.mjs; alone: node tools/backend-siege.mjs).
// Static checks on the three 20261227* migrations, then (with PGlite) every migration in order, two players on a PvE server and
// two syndicates on a PvP one: doors, lord, flag, lock, warbands, the Understock, its loot, the merchant, flags, and what a cheater tries.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RULES, SIEGE_HALF, DEPTHS_HALF, SIEGE_ZONE_IDS, DEPTHS, KEEP_IDS, PORTAL, DEFAULT_FLAG, CURRENCY } from '../js/siege/data.js';
import * as R from '../js/siege/rules.js';
import { siegeNet, stateFromServer } from '../js/siege/net.js';
import { SIEGE_MIGRATIONS, generateSiege, siegeConfig, siegeWorld, siegeDefs, siegeRecipes, siegeQuests, siegeOffers, LANYARDS } from './gen-siege-sql.mjs';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
const RPCS = ['siege_state', 'siege_travel', 'siege_hit', 'siege_take', 'siege_repair', 'siege_raid_kills', 'siege_buy', 'set_syndicate_flag'];

export async function checkSiege({ ok, eq, PGlite }) {
  const texts = SIEGE_MIGRATIONS.map(f => fs.readFileSync(path.join(dir, f), 'utf8')), code = texts[0].replace(/--.*$/gm, '');
  ok(texts.every(t => !/\b(drop|truncate)\b/i.test(t.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''"))), 'siege: nothing is dropped');
  ok([...texts[1].matchAll(/delete from[^;]*/g)].every(m => /where zone in \('siege_broiler','siege_greens','siege_bestby','siege_freezer','siege_depths'\)$/.test(m[0])), 'siege: the ground deletes only its own zones\' rows');
  const fns = code.split(/create or replace function /).slice(1);
  for (const f of fns) { const n = f.slice(0, f.indexOf('(')); ok(/set search_path = ''/.test(f.split('$$')[0]), `${n} pins search_path`); if (!/field_zones|zone_bounds|siege_zones/.test(n)) ok(/security definer/.test(f.split('$$')[0]), `${n} is security definer`); }
  for (const t of [...code.matchAll(/create table if not exists (aotd\.\w+)/g)].map(m => m[1])) ok(code.includes(`alter table ${t} enable row level security;`) && !/create policy/.test(code), `${t} has RLS and no policy`);
  eq([...code.slice(code.lastIndexOf('grant execute')).matchAll(/aotd\.(\w+)\(/g)].map(m => m[1]).sort(), [...RPCS].sort(), 'siege: players get exactly these calls');
  ok(!/to [^;]*\banon\b/.test(code.match(/grant[^;]*;/g).join('')), 'siege: nothing for anon');
  let stale = null; try { stale = generateSiege(false).join(); } catch (e) { stale = e.message; }
  eq(stale, '', 'siege: the generated blocks are current (tools/gen-siege-sql.mjs)');
  ok(Object.keys(R.REASON_TEXT).length > 10, 'siege: the reasons have words');
  if (!PGlite) return;

  const db = new PGlite(); await db.exec(STUB);
  for (const f of allFiles()) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const t of texts) await db.exec(t); ok(true, 'the three migrations run twice');
  const q = (s, p) => db.query(s, p), one = async (s, p = []) => Object.values((await q(s, p)).rows[0] || {})[0];
  const world = siegeWorld();
  eq([await one(`select count(*)::int from aotd.terrain where zone like 'siege%'`), await one(`select count(*)::int from aotd.terrain_box where zone like 'siege%'`), await one(`select count(*)::int from aotd.cliff_low where zone like 'siege%'`),
    await one('select count(*)::int from aotd.siege_places')], [world.circles.length, world.boxes.length, world.lows.length, 6], 'pg: the ground is there once');
  eq(await one('select count(*)::int from aotd.siege_offers'), siegeOffers().length, 'pg: the merchant\'s offers');
  for (const [t, ids] of [['item_defs', siegeDefs().map(r => r[0])], ['recipes', siegeRecipes().map(r => r.id)], ['quests', siegeQuests().map(r => r.id)]]) eq(await one(`select count(*)::int from aotd.${t} where id = any($1)`, [ids]), ids.length, `pg: every siege row of ${t}`);
  eq(await one(`select value from aotd.config where key = 'siege'`), JSON.parse(await one('select $1::jsonb::text', [JSON.stringify(siegeConfig())])), 'pg: the rules are data.js RULES');
  eq(await one(`select array[aotd.zone_bounds('siege_greens'), aotd.zone_bounds('siege_depths'), aotd.zone_bounds('furrowfield')]`), [[SIEGE_HALF, SIEGE_HALF], [DEPTHS_HALF, DEPTHS_HALF], [640, 640]], 'pg: sizes are data.js');
  eq(await one(`select aotd.siege_zones()`), SIEGE_ZONE_IDS, 'pg: the zones are data.js');
  eq(await one(`select array[aotd.is_field('siege_depths'), aotd.open_field('siege_greens', 1200, 0), aotd.open_field('siege_depths', 950, 0), aotd.open_field('town', 0, 0)]`), [true, true, false, false], 'pg: they are fields, within their bounds');
  for (const [zone, , , x, z] of world.places) ok(await one('select aotd.walk_clear($1,$2,$3,$2,$3)', [zone, x, z]), `pg: one can stand where the portal of ${zone} puts one`);
  for (const id of KEEP_IDS) { const k = world.zones[id].siege.keep; ok(await one('select aotd.walk_clear($1,$2,$3,$2,$3)', [id, k.flag.x, k.flag.z]), `pg: one can stand at the flag of ${id}`); }

  const U = [...'abcdef'].map((c, i) => `${c.repeat(8)}-${String(i + 1).repeat(4)}-1111-1111-111111111111`);
  for (const u of U) await q('insert into auth.users values ($1)', [u]);
  const as = async (u, s, p = []) => { await q(`select set_config('request.jwt.claim.sub', $1, false)`, [u]); try { return await one(s, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const id = [];
  for (let i = 0; i < 6; i++) {      // 0, 1: PvE. 2, 3: syndicate one, 4: syndicate two, 5: nobody's
    const srv = (await as(U[i], 'select aotd.join_server($1)', [i < 2 ? 'pve' : 'pvp'])).server.id;
    id.push((await as(U[i], `select aotd.create_character($1, $2, 'hearthfolk', 'bouncer')`, [srv, 'Hero ' + 'abcdef'[i]])).character.id);
    await as(U[i], `select aotd.heartbeat($1, 0, 0, 0, 'town')`, [id[i]]);
  }
  const rpc = (i, fn, ...a) => as(U[i], `select aotd.${fn}(${['$1', ...a.map((_, k) => '$' + (k + 2))].join(', ')})`, [id[i], ...a]);
  const place = Object.fromEntries(world.places.map(p => [p[0], p])), keepOf = z => world.zones[z].siege.keep;
  const put = async (i, zone, x, z) => { if (i < 2) return rpc(i, 'heartbeat', x, 0, z, zone);
    await q('update aotd.characters set zone = $2, pos_x = $3, pos_z = $4 where id = $1', [id[i], zone, x, z]);
    await q(`insert into aotd.field_motion (id, zone, x, z, at_time, credit) values ($1, $2, $3, $4, clock_timestamp(), 3) on conflict (id) do update set zone = excluded.zone, x = excluded.x, z = excluded.z, at_time = excluded.at_time, credit = 3`, [id[i], zone, x, z]); };
  const toPortal = (i, zone = PORTAL.zone) => put(i, zone, place[zone][3], place[zone][4]);
  const where = async i => (await q('select zone, pos_x x, pos_z z from aotd.characters where id = $1', [id[i]])).rows[0];
  const no = (r, codeOrReason, label) => ok(r && (r.ERR ? r.code === codeOrReason : r.ok === false && r.reason === codeOrReason), 'siege: ' + label, JSON.stringify(r)?.slice(0, 200));
  const yes = (r, label) => ok(r && !r.ERR && r.ok !== false, 'siege: ' + label, JSON.stringify(r)?.slice(0, 200));
  const back = (i, secs) => q(`update aotd.siege_reports set hit_at = hit_at - $2 * interval '1 second', kills_at = kills_at - $2 * interval '1 second', repair_at = repair_at - $2 * interval '1 second' where character_id = $1`, [id[i], secs]);
  const srvOf = async i => one('select server_id from aotd.characters where id = $1', [id[i]]);
  const S = [await srvOf(0), await srvOf(2)];
  const keepSet = (s, keep, set) => q(`update aotd.siege_keeps set ${set} where server_id = $1 and keep = $2`, [S[s], keep]);
  // the server's hours all move back: so much time has gone by
  const pass = (s, keep, secs) => q(`update aotd.siege_keeps set since = since - $3 * interval '1 second', lock_until = lock_until - $3 * interval '1 second', touched = touched - $3 * interval '1 second', lord_fell = lord_fell - $3 * interval '1 second',
    raid_at = raid_at - $3 * interval '1 second', raid_until = raid_until - $3 * interval '1 second', next_raid = next_raid - $3 * interval '1 second' where server_id = $1 and keep = $2`, [S[s], keep, secs]);
  const batter = async (i, keep, target, hp) => { let r; for (let n = Math.ceil(hp / RULES.hitMax); n-- > 0;) { await back(i, 5); r = await rpc(i, 'siege_hit', keep, target, 1e9); if (r.ERR || r.ok === false) return ['broken', 'dead'].includes(r.reason) ? { ok: true } : r; } return r; };
  const K = 'siege_greens', plan = keepOf(K);

  // ---- the portal
  let st = await rpc(0, 'siege_state');
  eq([st.ruleset, Object.keys(st.keeps).sort(), st.depths_open, st.inside, st.syndicate], ['pve', [...KEEP_IDS].sort(), false, false, null], 'siege: a server starts with four monster keeps');
  const fresh = R.newState('pve', 0), mine = stateFromServer(st, st.now);
  eq(Object.keys(mine.keeps[K]).sort(), Object.keys(fresh.keeps[K]).sort(), 'siege: a keep has the shape of rules.js');
  eq([mine.keeps[K].owner, mine.keeps[K].doors, mine.keeps[K].lord, mine.keeps[K].raid, mine.keeps[K].nextRaid, mine.keeps[K].lockUntil, mine.keeps[K].touched],
    [null, { gate: fresh.keeps[K].doors.gate, inner: fresh.keeps[K].doors.inner }, fresh.keeps[K].lord, null, null, 0, 0], 'siege: and the values of a new one');
  await toPortal(0); no(await rpc(0, 'siege_travel', K), 'PT403', 'the portal is not for level 1');
  await q('update aotd.characters set level = 25, gold = 1000');
  no(await rpc(0, 'siege_travel', 'town'), 'PT404', 'it does not lead just anywhere'); no(await rpc(0, 'siege_travel', null), 'PT404', 'nor nowhere');
  no(await as(U[1], 'select aotd.siege_travel($1, $2)', [id[0], K]), 'PT403', 'not somebody else\'s hero');
  no(await rpc(0, 'siege_travel', DEPTHS.id), 'shut', 'the way down is shut');
  await put(0, 'town', 0, 0); no(await rpc(0, 'siege_travel', K), 'PT409', 'only by the portal'); await toPortal(0);
  let r = await rpc(0, 'siege_travel', K); yes(r, 'through the portal'); eq([r.zone, r.x, r.z], [K, place[K][3], place[K][4]], 'siege: to the arrival'); eq((await where(0)).zone, K, 'siege: the server has them there');
  no(await rpc(1, 'siege_hit', K, 'gate', 100), 'PT409', 'not from another zone'); no(await rpc(0, 'siege_hit', 'town', 'gate', 100), 'PT404', 'no such keep');

  // ---- PvE: take a keep
  no(await rpc(0, 'siege_hit', K, 'inner', 100), 'gate', 'the gate first'); no(await rpc(0, 'siege_hit', K, 'lord', 100), 'gate', 'the lord is behind it'); no(await rpc(0, 'siege_hit', K, 'moat', 1), 'door', 'no such door');
  r = await rpc(0, 'siege_hit', K, 'gate', 1e12); eq([r.taken, r.state.keeps[K].doors.gate.hp], [RULES.hitMax, RULES.doorHp.gate - RULES.hitMax], 'siege: one report is capped');
  r = await rpc(0, 'siege_hit', K, 'gate', 1e12); ok(r.taken < RULES.hitMax * 0.7, 'siege: and the next by the clock', r.taken);
  for (const bad of [-500, 'NaN', 'Infinity', null]) { await back(0, 5); r = await rpc(0, 'siege_hit', K, 'gate', bad); ok(r.taken === 0, `siege: ${bad} is no hit`, JSON.stringify(r).slice(0, 120)); }
  no(await rpc(0, 'siege_take', K), 'gate', 'no taking it with the gate up');
  yes(await batter(0, K, 'gate', RULES.doorHp.gate), 'the gate falls'); no(await rpc(0, 'siege_hit', K, 'gate', 1), 'broken', 'it is broken');
  no(await rpc(0, 'siege_hit', K, 'lord', 1), 'inner', 'then the inner door'); yes(await batter(0, K, 'inner', RULES.doorHp.inner), 'the inner door falls');
  no(await rpc(0, 'siege_take', K), 'lord', 'the lord lives'); yes(await batter(0, K, 'lord', RULES.lordHp), 'the lord falls'); no(await rpc(0, 'siege_hit', K, 'lord', 1), 'dead', 'once');
  no(await rpc(0, 'siege_take', K), 'hold', 'not before the flag was held'); await pass(0, K, RULES.holdSecs);
  no(await rpc(0, 'siege_repair', K, 'gate'), 'notyours', 'no mending what is not yours');
  r = await rpc(0, 'siege_take', K); yes(r, 'the keep is taken');
  let k = stateFromServer(r.state, r.state.now).keeps[K]; const at = r.state.now, held = R.setOwner(R.newState('pve', at), K, { kind: 'players' }, at).state.keeps[K];
  eq([k.owner, k.doors, k.lord], [held.owner, held.doors, held.lord], 'siege: held as rules.js has it');
  ok(Math.abs(k.lockUntil - at - RULES.lockSecs * 1000) < 2000 && k.nextRaid - k.lockUntil >= RULES.raidEvery[0] * 1000 - 2 && k.nextRaid - k.lockUntil <= RULES.raidEvery[1] * 1000 + 2, 'siege: locked, and the first warband set after the lock');
  no(await rpc(0, 'siege_hit', K, 'gate', 1), 'held', 'the players do not attack their own'); no(await rpc(0, 'siege_take', K), 'held', 'nor take it twice');
  // repairs
  r = await rpc(0, 'siege_repair', K, 'gate'); eq([r.gold, r.state.keeps[K].doors.gate.hp], [1000 - RULES.repair.gold, Math.round(RULES.doorHp.gate * (RULES.rebuildPct + RULES.repair.pct))], 'siege: a repair costs gold');
  no(await rpc(0, 'siege_repair', K, 'gate'), 'slow', 'not two at once'); await back(0, 60); await q('update aotd.characters set gold = 3 where id = $1', [id[0]]);
  no(await rpc(0, 'siege_repair', K, 'gate'), 'gold', 'not for nothing'); await keepSet(0, K, `gate_hp = ${RULES.doorHp.gate}`); no(await rpc(0, 'siege_repair', K, 'gate'), 'whole', 'nothing to mend');
  // warbands
  no(await rpc(0, 'siege_raid_kills', K, 5), 'raid', 'no warband yet');
  await pass(0, K, RULES.lockSecs + RULES.raidEvery[1] - RULES.raidWarnSecs + 5);
  st = await rpc(0, 'siege_state'); k = st.keeps[K]; ok(k.raid && k.raid.wave === 0 && k.raid.at - st.now > (RULES.raidWarnSecs - 5) * 1000 && k.nextRaid === null, 'siege: a warband gives its full warning', JSON.stringify(k.raid));
  eq([k.raid.id, k.raid.strength, k.raid.until - k.raid.at], [`${K}:${k.raid.at}`, RULES.raidStrength, RULES.raidSecs * 1000], 'siege: the warband of rules.js');
  no(await rpc(0, 'siege_raid_kills', K, 5), 'raid', 'nobody to kill before it comes');
  await pass(0, K, RULES.raidWarnSecs + 1); eq((await rpc(0, 'siege_state')).keeps[K].raid.wave, 1, 'siege: it comes');
  r = await rpc(0, 'siege_raid_kills', K, 1000); ok(r.counted <= 3, 'siege: no more kills than seconds', r.counted); eq((await rpc(0, 'siege_raid_kills', K, -5)).counted, 0, 'siege: nobody comes back to life');
  await pass(0, K, 30);
  for (let n = 0; n < 9; n++) { await back(0, 30); r = await rpc(0, 'siege_raid_kills', K, 1000); if (r.won) break; ok(r.counted <= R.RAID_KILLS_MAX, 'siege: a report has a limit', r.counted); }
  ok(r.won && r.state.keeps[K].raid === null && r.state.keeps[K].nextRaid > r.state.now, 'siege: the warband is beaten, and another will come'); eq(r.state.keeps[K].owner, { kind: 'players' }, 'siege: the keep is still held');
  await pass(0, K, RULES.raidEvery[1]); await rpc(0, 'siege_state'); await pass(0, K, RULES.raidWarnSecs + RULES.raidSecs + 1);
  k = (await rpc(1, 'siege_state')).keeps[K]; eq([k.owner, k.doors.gate.hp, k.raid, k.nextRaid, k.lockUntil], [null, RULES.doorHp.gate, null, null, 0], 'siege: a warband left standing takes the keep back');
  // left alone it heals
  await batter(0, K, 'gate', RULES.hitMax); await pass(0, K, RULES.resetSecs - 5); ok((await rpc(0, 'siege_state')).keeps[K].doors.gate.hp < RULES.doorHp.gate, 'siege: not yet healed');
  await pass(0, K, 6); k = (await rpc(0, 'siege_state')).keeps[K]; eq([k.doors.gate.hp, k.touched], [RULES.doorHp.gate, 0], 'siege: a keep left alone is whole again');

  // ---- the Understock
  const drop = { kind: 'material', id: CURRENCY.id, qty: 5 }, bag = async i => Number(await one(`select coalesce(sum(qty), 0) from aotd.items where owner_id = $1 and def_id = $2 and container = 'bag'`, [id[i], CURRENCY.id]));
  drop.kind = await one('select kind from aotd.item_defs where id = $1', [CURRENCY.id]);
  const claim = (i, drops, secs = 600) => q(`update aotd.characters set loot_claimed_at = now() - $2 * interval '1 second' where id = $1`, [id[i], secs]).then(() => rpc(i, 'claim_loot', JSON.stringify(drops), 0, 0));
  r = await claim(0, [drop]); eq([r.items.length, r.refused[0]?.why], [0, 'that drops only in the Understock'], 'siege: no lanyards for whom the server did not let down');
  const seize = (s, set) => q(`update aotd.siege_keeps set ${set}, lock_until = now() + interval '10 minutes', next_raid = now() + interval '1 hour', raid_at = null, raid_until = null where server_id = $1`, [S[s]]);
  await seize(0, `owner_kind = 'players'`); await toPortal(0, K); eq((await rpc(0, 'siege_state')).depths_open, true, 'siege: four keeps held, the way is open'); eq((await rpc(2, 'siege_state')).depths_open, false, 'siege: on that server alone');
  await put(1, DEPTHS.id, 0, 700); ok((await where(1)).zone !== DEPTHS.id, 'siege: saying one is down there is not being there'); r = await claim(1, [drop]); eq(r.items.length, 0, 'siege: and drops nothing');
  yes(await rpc(0, 'siege_travel', DEPTHS.id), 'down'); eq((await where(0)).zone, DEPTHS.id, 'siege: the server has them in the Understock'); eq((await rpc(0, 'siege_state')).inside, true, 'siege: and says so');
  await put(0, K, 0, 0); await put(0, DEPTHS.id, 0, 700); eq((await where(0)).zone, DEPTHS.id, 'siege: a heartbeat from before the portal does no harm');
  r = await claim(0, [drop]); eq([r.items.length, await bag(0)], [1, 5], 'siege: lanyards drop there');
  r = await claim(0, [{ ...drop, qty: 84 }]); eq([r.items[0]?.qty, await bag(0)], [84, 89], 'siege: a boss\'s whole heap at once');
  r = await claim(0, Array(12).fill({ ...drop, qty: 20 })); ok(await bag(0) >= LANYARDS.max - 20 && await bag(0) <= LANYARDS.max + 20 && /budget for this window/.test(r.refused[0].why), 'siege: as many as the purse holds, the rest later', await bag(0));
  await q(`update aotd.siege_entry set paid_at = paid_at - interval '1 minute' where character_id = $1`, [id[0]]); const had = await bag(0); await claim(0, Array(12).fill({ ...drop, qty: 20 })); ok(await bag(0) > had && await bag(0) - had <= LANYARDS.perMin + 20, 'siege: and it fills by the clock', await bag(0) - had);
  const boss = n => Array(n).fill({ kind: 'gear', base: 'nothing', level: 25, rarity: 'epic', name: 'X' }); r = await claim(0, boss(1), 60); ok(!/budget/.test(r.refused[0].why), 'siege: a boss\'s epic is within the budget', r.refused[0].why);
  await keepSet(0, K, `owner_kind = null`); eq((await rpc(0, 'siege_state')).depths_open, false, 'siege: a keep falls'); await put(0, DEPTHS.id, 10, 700); eq((await where(0)).zone, DEPTHS.id, 'siege: whoever is inside may stay');
  await toPortal(1); no(await rpc(1, 'siege_travel', DEPTHS.id), 'shut', 'nobody else gets in');
  r = await rpc(0, 'report_death', DEPTHS.id, 10, 700); eq([r.zone, r.pos?.[0].toFixed(3), r.pos?.[2].toFixed(3)], [PORTAL.zone, place[PORTAL.zone][3].toFixed(3), place[PORTAL.zone][4].toFixed(3)], 'siege: the body lies outside by the portal, whatever is reported');
  yes(await rpc(0, 'siege_travel', 'home'), 'out from anywhere'); eq((await where(0)).zone, PORTAL.zone, 'siege: awake in the wood'); await put(0, DEPTHS.id, 10, 700); eq((await where(0)).zone, PORTAL.zone, 'siege: and out is out');
  r = await claim(0, [drop]); eq(r.items.length, 1, 'siege: the last loot still arrives'); await q(`update aotd.siege_entry set at = at - interval '1 hour', left_at = left_at - interval '4 minutes'`); r = await claim(0, [drop]); eq(r.items.length, 0, 'siege: but not for long');
  await q(`update aotd.characters set last_death_at = null where id = $1`, [id[0]]);
  await seize(0, `owner_kind = 'players'`); await rpc(0, 'siege_travel', DEPTHS.id); await q(`update aotd.siege_entry set at = at - interval '10 minutes' where character_id = $1`, [id[0]]);
  await put(0, 'town', 0, 0); await put(0, DEPTHS.id, 0, 700); eq((await where(0)).zone, 'town', 'siege: whoever walks out needs the portal again');

  // ---- the merchant
  const offers = siegeOffers(); await toPortal(0);
  await q(`delete from aotd.items where owner_id = $1`, [id[0]]);
  if (offers.length) {
    no(await rpc(0, 'siege_buy', 'no such thing'), 'PT404', 'the merchant sells what he sells'); no(await rpc(0, 'siege_buy', offers[0].id), 'PT402', 'and gives nothing away');
    const give = n => q(`select aotd.give_stack($1, $2, $3)`, [id[0], CURRENCY.id, n]), bad = [];
    for (const o of offers) { await q(`delete from aotd.items where owner_id = $1`, [id[0]]); await give(o.cost + 1); r = await rpc(0, 'siege_buy', o.id); if (r.ERR || r.paid !== o.cost || await bag(0) !== 1 || r.lanyards !== 1) bad.push([o.id, r.ERR || r, await bag(0)]); }
    eq(bad, [], `siege: all ${offers.length} offers, each at its price`);
    const gear = offers.find(o => o.item.type === 'gear');
    if (gear) {
      await q(`delete from aotd.items where owner_id = $1`, [id[0]]); await q(`update aotd.item_defs set max_qty = 1 where id = $1`, [CURRENCY.id]); await give((await q(`select aotd.bag_slots($1) n`, [id[0]])).rows[0].n); await q(`update aotd.item_defs set max_qty = 20 where id = $1`, [CURRENCY.id]);
      await q(`update aotd.items set qty = 20 where owner_id = $1`, [id[0]]); await q(`update aotd.siege_offers set cost = 10 where id = $1`, [gear.id]);
      const was = await bag(0); r = await rpc(0, 'siege_buy', gear.id); no(r, 'PT409', 'a full bag buys nothing'); eq(await bag(0), was, 'siege: and pays nothing'); await q(`update aotd.siege_offers set cost = $2 where id = $1`, [gear.id, gear.cost]);
    }
  } else ok(false, 'siege: the merchant has nothing to sell (js/siege/loot.js MERCHANT_STOCK)');

  // ---- crafting: never under the recipe's floor
  const rec = siegeRecipes().filter(x => x.output.kind === 'gear'), pick = [100, 101].map(f => rec.find(x => x.floor === f)).filter(Boolean); await q('delete from aotd.items where owner_id = $1', [id[0]]);
  for (const x of pick) {
    await q('delete from aotd.professions where character_id = $1', [id[0]]); await q('insert into aotd.professions (character_id, prof, skill) values ($1, $2, 500)', [id[0], x.profession]);
    let worst = 999; for (let n = 0; n < 6; n++) { for (const m of x.mats) await q('select aotd.give_stack($1, $2, $3)', [id[0], m.id, m.qty]); r = await rpc(0, 'craft_item', x.id, null); if (r.ERR) { worst = r.ERR; break; } worst = Math.min(worst, r.quality); }
    ok(worst >= x.floor, `siege: ${x.id} comes out at ${x.floor} or better`, worst);
  }

  // ---- PvP: syndicates
  const syn = {}; await q('update aotd.characters set gold = 5000');
  for (const [i, name, tag] of [[2, 'Hot Counter', 'HOT'], [4, 'Cold Chain', 'COLD']]) { r = await rpc(i, 'found_syndicate', name, tag); syn[i] = r.id ?? r.syndicate?.id; }
  await q('insert into aotd.syndicate_members (syndicate_id, character_id, rank) values ($1, $2, 1)', [syn[2], id[3]]);
  await toPortal(2); await toPortal(5); yes(await rpc(2, 'siege_travel', K), 'the portal on a PvP server');
  eq((await q('select zone, x, z from aotd.field_motion where id = $1', [id[2]])).rows[0], { zone: K, x: place[K][3], z: place[K][4] }, 'siege: the movement row went along');
  r = await rpc(2, 'field_path', K, place[K][3] + 0.5, place[K][4], true, null, '[]', null); ok(r.ok === true, 'siege: and the next step is accepted', JSON.stringify(r));
  no(await rpc(2, 'siege_hit', K, 'gate', 100), 'PT409', 'not from the other end of the zone');
  await put(2, K, plan.flag.x, plan.flag.z); for (const [t, hp] of [['gate', RULES.doorHp.gate], ['inner', RULES.doorHp.inner], ['lord', RULES.lordHp]]) yes(await batter(2, K, t, hp), `syndicate: ${t}`); await pass(1, K, RULES.holdSecs);
  await put(5, K, plan.flag.x, plan.flag.z); no(await rpc(5, 'siege_take', K), 'syndicate', 'one needs a syndicate');
  await put(2, K, plan.doors.gate.x, plan.doors.gate.z); no(await rpc(2, 'siege_take', K), 'flag', 'one has to be at the flag'); await put(2, K, plan.flag.x, plan.flag.z);
  r = await rpc(2, 'siege_take', K); yes(r, 'the first syndicate takes it'); eq([r.state.keeps[K].owner.id, r.state.keeps[K].owner.name, r.state.keeps[K].owner.tag, Object.keys(DEFAULT_FLAG).map(f => r.state.keeps[K].owner.flag[f])], [syn[2], 'Hot Counter', 'HOT', Object.values(DEFAULT_FLAG)], 'siege: its name is on the keep'); eq(r.state.keeps[K].nextRaid, null, 'siege: no warbands here');
  await put(3, K, plan.flag.x, plan.flag.z); no(await rpc(3, 'siege_hit', K, 'gate', 10), 'yours', 'a member does not attack it'); yes(await rpc(3, 'siege_repair', K, 'gate'), 'but mends it');
  await put(4, K, plan.flag.x, plan.flag.z); no(await rpc(4, 'siege_hit', K, 'gate', 10), 'locked', 'the lock holds'); no(await rpc(4, 'siege_repair', K, 'gate'), 'notyours', 'others do not mend it');
  await pass(1, K, RULES.lockSecs + 1);
  for (const [t, hp] of [['gate', RULES.doorHp.gate], ['inner', RULES.doorHp.inner], ['lord', RULES.lordHp]]) { let hit; for (let n = 0; n < 40; n++) { await back(4, 5); hit = await rpc(4, 'siege_hit', K, t, 1e9); if (hit.ok === false) break; } ok(['broken', 'dead'].includes(hit.reason), `siege: the second syndicate breaks the ${t}`, hit.reason || hit.ERR); }
  await pass(1, K, RULES.holdSecs); r = await rpc(4, 'siege_take', K); yes(r, 'and takes it'); eq(r.state.keeps[K].owner.id, syn[4], 'siege: it changed hands');
  // flags
  no(await rpc(3, 'set_syndicate_flag', 1, 2, 3, 4), 'PT403', 'only the Chair chooses the flag'); no(await rpc(5, 'set_syndicate_flag', 1, 2, 3, 4), 'PT409', 'and only in a syndicate'); no(await rpc(4, 'set_syndicate_flag', 1, 2, 99, 4), 'PT400', 'from the lists'); no(await rpc(4, 'set_syndicate_flag', null, 2, 1, 4), 'PT400', 'all of it');
  yes(await rpc(4, 'set_syndicate_flag', 1, 2, 3, 4), 'the Chair\'s flag'); st = await rpc(5, 'siege_state'); eq(st.keeps[K].owner.flag, { a: 1, b: 2, emblem: 4, pattern: 3 }, 'siege: everybody sees it on the keep'); eq((await rpc(4, 'siege_state')).syndicate.rank, 2, 'siege: and the client knows its rank');
  // the way down, the movement row, and the end of a syndicate
  await seize(1, `owner_kind = 'syndicate', syndicate_id = ${syn[4]}`); await toPortal(2); await toPortal(4);
  no(await rpc(2, 'siege_travel', DEPTHS.id), 'shut', 'not for the others');
  await q(`insert into aotd.field_players (id, zone, entered_at, seen_at, combat_at) values ($1, $2, clock_timestamp(), clock_timestamp(), clock_timestamp())`, [id[4], PORTAL.zone]); no(await rpc(4, 'siege_travel', DEPTHS.id), 'PT409', 'not out of a fight'); await q('delete from aotd.field_players where id = $1', [id[4]]);
  yes(await rpc(4, 'siege_travel', DEPTHS.id), 'down on a PvP server');
  const [, , , dx, dz] = place[DEPTHS.id]; r = await rpc(4, 'field_path', DEPTHS.id, dx, dz, true, null, '[]', null); ok(r.ok === true && r.eligible === true, 'siege: they walk there, and it is a field like others', JSON.stringify(r));
  r = await rpc(2, 'field_path', DEPTHS.id, dx, dz, true, null, '[]', null); eq([r.ok, r.zone], [false, PORTAL.zone], 'siege: nobody walks in');
  r = await q(`update aotd.field_motion set zone = $2 where id = $1`, [id[2], DEPTHS.id]).catch(e => e); eq(r.code, 'PT422', 'siege: nor is brought in some other way');
  await q(`update aotd.characters set last_killed_at = clock_timestamp() where id = $1`, [id[4]]); yes(await rpc(4, 'siege_travel', 'home'), 'whoever was killed there wakes outside'); await q('update aotd.characters set last_killed_at = null');
  await q('delete from aotd.syndicates where id = $1', [syn[4]]); st = await rpc(2, 'siege_state'); eq(Object.values(st.keeps).map(x => x.owner), [null, null, null, null], 'siege: a syndicate that is no more holds nothing');
  // the client's side
  const N = { _net: () => ({ mode: 'online', siegeState: async () => st, siegeHit: async () => ({ ok: false, reason: 'locked', state: st }), siegeTake: null }), selfId: () => 1, isOnline: () => true, horse: async () => ({ ok: false, error: '404 Could not find the function aotd.siege_take(p_character) in the schema cache' }) }, net = siegeNet(N);
  r = await net.state(); ok(r.ok && r.data.keeps[K].since > Date.now() - 1e7 && r.data.ruleset === 'pvp', 'siege: net.js moves the hours to this clock'); r = await net.hit(K, 'gate', 1); eq([r.ok, r.reason, r.error], [false, 'locked', R.REASON_TEXT.locked], 'siege: a refusal has its words'); ok((await net.take(K)).missing, 'siege: an old server is no error'); ok((await siegeNet({ _net: () => ({ mode: 'offline' }), selfId: () => 1 }).state()).offline, 'siege: offline says so');
  await db.close();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let n = 0, bad = 0; const ok = (c, what, more = '') => { n++; if (!c) { bad++; console.log('FAIL', what, more); } };
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist/index.js')) : '@electric-sql/pglite');
  await checkSiege({ ok, eq: (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what, `${JSON.stringify(a)} !== ${JSON.stringify(b)}`.slice(0, 500)), PGlite });
  console.log(`siege: ${n - bad} of ${n}`); process.exit(bad ? 1 : 0);
}

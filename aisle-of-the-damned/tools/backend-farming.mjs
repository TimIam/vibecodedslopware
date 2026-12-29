// Lumberjacking, Farming and the yard on the server, run by tools/backend-check.mjs (section 14). Static:
// 20261224180000_aotd_farming.sql's data block is js/items.js and js/farming.js (tools/gen-farming.mjs), the file is safe
// to run again and grants players the farm_* RPCs only, and what it replaces is otherwise the newest definition.
// Then one farmer's month is played twice with a moved clock, against js/net.js's offline world and (with PGlite) every
// migration in order: every answer, refusals included, must be the same. Then what only the database can show:
// yard_cap for every building, the odds, cheats, moves in one transaction, deletion, the wood of a tab still open, and
// what players can reach directly.
//   AOTD_PGLITE=<package folder> node tools/backend-farming.mjs     (also part of tools/backend-check.mjs)
import { RULES } from '../js/net.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as I from '../js/items.js';
import * as N from '../js/net.js';
import * as F from '../js/farming.js';
import { buildCity, CITY_IDS } from '../js/city.js';
import { checkFarming, farmingRows, FARMING_MIGRATION } from './gen-farming.mjs';

const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
const STUB = `create role anon; create role authenticated; create role service_role; create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`;
const allFiles = () => fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort();
const read = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
const RPCS = ['farm_state', 'farm_plant', 'farm_water', 'farm_compost', 'farm_harvest', 'farm_uproot', 'farm_catch', 'farm_house', 'farm_feed', 'farm_collect', 'farm_rename', 'farm_release'];
const MIN = 60e3, HOUR = 60 * MIN, gap = (t, now) => Math.round((t - now) / 1000) * 1000;      // to the second: the offline clock runs on inside a call
const BIG = CITY_IDS.flatMap(id => buildCity(id).plots || []).find(p => p.tier === 'medium');
const fnsOf = code => [...code.matchAll(/create or replace function (aotd\.\w+)\(([^)]*)\)[\s\S]*?\$\$([\s\S]*?)\$\$;/g)].map(m => ({ name: m[1].slice(5), head: m[0].slice(0, m[0].indexOf('$$')), body: m[3] }));

export async function checkFarm({ ok, eq, PGlite }) {
  // ---- static ----------------------------------------------------------------------------------------
  let stale = null; try { checkFarming(false); } catch (e) { stale = e.message; }
  eq(stale, null, 'the farming block is js/items.js and js/farming.js (tools/gen-farming.mjs)');
  const text = read(path.basename(FARMING_MIGRATION)), code = text.replace(/--[^\n]*/g, ''), fns = fnsOf(code), body = n => fns.find(f => f.name === n)?.body || '';
  ok(!/create function /.test(code) && !/create (unique index|table) (?!if not exists)/.test(code) && /drop trigger if exists properties_farm_moved/.test(code) && /drop constraint if exists professions_prof_check/.test(code), 'farming: safe to run again');
  for (const f of fns) ok(/set search_path = ''/.test(f.head) && /security definer/.test(f.head), `${f.name} pins search_path, security definer`);
  for (const f of [...RPCS, 'claim_loot', 'learn_profession']) ok(/aotd\.mine\(p_character/.test(body(f)), `${f} checks the caller`);
  for (const f of RPCS) ok(/aotd\.mine\(p_character, true\)/.test(body(f)) && /aotd\.farm_begin\(v_c\.id/.test(body(f)), `${f} locks the character and settles the yard`);
  const revoked = code.match(/revoke all on function([^;]*?)from public, anon, authenticated;/)?.[1] || '', granted = code.match(/grant execute on function([^;]*?)to authenticated;/)?.[1] || '';
  const names = s => [...s.matchAll(/aotd\.(\w+)\(/g)].map(m => m[1]).sort();
  eq(names(granted), [...RPCS].sort(), 'farming grants players exactly the twelve farm_* RPCs');
  eq(names(revoked), fns.map(f => f.name).filter(n => !['claim_loot', 'learn_profession'].includes(n)).sort(), 'farming takes PUBLIC execute back from every function it makes');
  for (const t of ['farm_plants', 'farm_plots', 'farm_animals', 'farm_clock']) ok(new RegExp(`alter table aotd\\.${t} enable row level security`).test(code), `${t} has RLS`);
  ok(!/create policy|grant (select|insert|update|delete|all)/.test(code), 'farming: no policy and no table grants');
  // what it replaces is the newest definition before it, line for line but for the lines about farming
  const older = allFiles().filter(f => f < path.basename(FARMING_MIGRATION)).flatMap(f => fnsOf(read(f).replace(/--[^\n]*/g, '')));
  for (const n of ['claim_loot', 'learn_profession']) {
    const was = older.filter(f => f.name === n).pop().body.split('\n').map(l => l.trim()), is = body(n).split('\n').map(l => l.trim());
    const gone = was.filter(l => l && !l.startsWith('--') && !is.includes(l));
    ok(gone.length <= 5 && gone.every(l => /skinning|cooking|v_req int|v_req := |v_def\.source\), -1\)/.test(l)), `${n} is otherwise the newest one: ${JSON.stringify(gone)}`);
  }
  // no loop: nothing here can be bought, worked and pawned at a profit without growing or milking
  const blanket = I.RECIPE['tailor:wool_blanket:4'];
  ok(blanket.trade && blanket.mats.some(m => I.MATERIALS[m.id].source === 'livestock'), 'the wool blanket needs wool, which no supplier sells');
  for (const id of ['hay_bale', 'livestock_lead']) ok(N.vendorValue({ kind: 'material', def: id, qty: 10 }, 'hearthfolk') < 10 * I.MATERIALS[id].fair, `${id} pawns below its price`);

  const a = await offlineWorld(), script = await play(a, { ok, eq });
  await offlineOnly({ ok, eq });
  if (!PGlite) return;
  const db = new PGlite();
  await db.exec(STUB);
  const farmFile = path.basename(FARMING_MIGRATION);
  for (const f of allFiles().filter(f => f < farmFile)) await db.exec(read(f));
  const b = await pgWorld(db);
  // characters from before the release: herbalism 140 and none
  const [OLD, NEW] = [await b.character('Woodsy', 'bouncer'), await b.character('Greenhorn', 'mender')];
  for (const [id, n] of [[OLD, 140]]) { await b.rpc('learn_profession', id, 'herbalism'); await db.query('update aotd.professions set skill = $2 where character_id = $1', [id, n]); }
  for (const f of allFiles().filter(f => f >= farmFile)) await db.exec(read(f));
  const profs = async id => (await db.query('select prof, skill, is_primary from aotd.professions where character_id = $1 order by prof', [id])).rows.map(r => [r.prof, r.skill, r.is_primary]);
  eq([await profs(OLD), await profs(NEW)], [[['herbalism', 140, false], ['lumberjacking', 140, false]], []], 'pg: a herbalist is a lumberjack of the same skill');
  await b.rpc('learn_profession', NEW, 'herbalism'); await db.query(`update aotd.professions set skill = 200 where prof = 'herbalism'`);
  const grace = await b.one(`select value from aotd.config where key = 'wood_grace_until'`);
  await db.exec(text);
  eq([(await profs(OLD)).find(p => p[0] === 'lumberjacking')[1], (await profs(NEW)).length, await b.one(`select value from aotd.config where key = 'wood_grace_until'`)], [140, 1, grace], 'pg: a second run raises nobody and does not move the deadline');
  await pgOnly({ ok, eq, db, w: b, OLD, NEW });

  // ---- the same month, on the database -----------------------------------------------------------------------
  const same = await play(b, { ok: (c, m) => ok(c, 'pg: ' + m), eq: (x, y, m) => eq(x, y, 'pg: ' + m) });
  eq(same.length, script.length, 'pg: the same play');
  const sorted = v => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])])) : v);      // jsonb keeps its own key order
  same.forEach((s, k) => eq(sorted(s), sorted(script[k]), `parity ${k} ${s[0]}`));
  await pgAfter({ ok, eq, db, w: b });
  await db.close();
}

// ---- the two worlds behind one handle: rpc(fn, ...) -> answer or { ERR, code }, wait(ms) moves the clock ------------------
async function offlineWorld() {
  await N.loadQuestDefs();
  let t = 0; const real = Date.now;
  const net = N.offlineNet({ getItem: () => null, setItem() { } }), W = () => net._world();
  const clock = f => { Date.now = () => real() + t; return Promise.resolve(f()).finally(() => { Date.now = real; }); };
  const camel = s => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
  await clock(() => net.signIn()); const srv = (await clock(() => net.joinServer('pve'))).server.id;
  return {
    rpc: (fn, ...a) => clock(async () => { try { return await net[camel(fn)](...a); } catch (e) { return { ERR: e.message, code: e.code }; } }),
    character: async (name, cls) => (await clock(() => net.createCharacter(srv, name, 'hearthfolk', cls))).character.id,
    wait: async (c, ms) => { t += ms; await clock(() => net.heartbeat(c, [0, 0, 0])); },
    away: c => { W().seat.at -= HOUR; return () => clock(() => net.heartbeat(c, [0, 0, 0])); },
    skill: (c, p, n) => { W().profs[c][p] = n; }, gold: (c, n) => { W().chars[c].gold = n; }, level: (c, n) => { W().chars[c].level = n; },
    bag: c => Object.values(W().items).filter(i => i.owner_id === c && i.container === 'bag').sort((a, b) => a.slot - b.slot).map(i => ({ id: i.id, def: i.def, qty: i.qty, slot: i.slot, by: i.looted_by || null })),
    wipe: c => { for (const i of Object.values(W().items)) if (i.owner_id === c && i.container === 'bag') delete W().items[i.id]; },
    put: (c, def, qty, slot) => { const id = ++W().seq; W().items[id] = { id, kind: 'material', def, name: I.MATERIALS[def].name, level: 1, rarity: 'common', qty, stats: {}, owner_id: c, container: 'bag', slot }; },
    bank: (c, def) => { const id = ++W().seq; W().items[id] = { id, kind: 'material', def, name: def, level: 1, rarity: 'common', qty: 1, stats: {}, owner_id: c, container: 'bank', slot: 0 }; },
  };
}
async function pgWorld(db) {
  const U = 'f1200000-0000-0000-0000-00000000000f';
  await db.query('insert into auth.users values ($1)', [U]);
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const as = async (q, p = []) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [U]); try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const srv = (await as(`select aotd.join_server('pve')`)).server.id;
  const rpc = (fn, ...a) => as(`select aotd.${fn}(${a.map((_, i) => '$' + (i + 1)).join(', ')})`, a.map(v => (v && typeof v === 'object' ? JSON.stringify(v) : v)));
  const beat = c => as(`select aotd.heartbeat($1, 0, 0, 0, 'furrowfield')`, [c]);
  return { one, as, U, srv, beat, rpc,
    character: async (name, cls) => (await as(`select aotd.create_character($1, $2, 'hearthfolk', $3)`, [srv, name, cls])).character.id,
    wait: async (c, ms) => {      // the clock is the database's own: everything on it goes back instead
      const ago = `interval '${ms} milliseconds'`;
      await db.query(`update aotd.farm_plots set planted_at = planted_at - ${ago}, ready_at = ready_at - ${ago}, rested_at = rested_at - ${ago} where character_id = $1`, [c]);
      await db.query(`update aotd.farm_animals set fed_until = fed_until - ${ago}, ready_at = ready_at - ${ago}, rested_at = rested_at - ${ago} where character_id = $1`, [c]);
      await db.query(`update aotd.farm_clock set caught_at = caught_at - ${ago} where character_id = $1`, [c]); await beat(c);
    },
    away: async c => { await db.query(`update aotd.presence set heartbeat_at = now() - interval '1 hour' where character_id = $1`, [c]); return () => beat(c); },
    skill: (c, p, n) => db.query('update aotd.professions set skill = $3 where character_id = $1 and prof = $2', [c, p, n]),
    gold: (c, n) => db.query('update aotd.characters set gold = $2 where id = $1', [c, n]), level: (c, n) => db.query('update aotd.characters set level = $2 where id = $1', [c, n]),
    bag: async c => (await db.query(`select id::int, def_id def, qty, slot, looted_by by from aotd.items where owner_id = $1 and container = 'bag' order by slot`, [c])).rows,
    wipe: c => db.query(`delete from aotd.items where owner_id = $1 and container = 'bag'`, [c]),
    put: (c, def, qty, slot) => db.query(`insert into aotd.items (kind, def_id, name, qty, owner_id, container, slot) values ('material', $2, $3, $4, $1, 'bag', $5)`, [c, def, I.MATERIALS[def].name, qty, slot]),
    bank: (c, def) => db.query(`insert into aotd.items (kind, def_id, name, qty, owner_id, container, slot) values ('material', $2, $2, 1, $1, 'bank', 0)`, [c, def]),
  };
}

// ---- the play. Returns what every farm call answered, times as minutes from its own now, ids and quantities left out ----
async function play(w, { ok, eq }) {
  const log = [], C = await w.character('Till', 'bouncer');
  const at = (t, now) => (t == null ? null : Math.round((t - now) / 30e3) / 2);
  const tidy = r => (r.ERR ? r : { yard: { ...r.yard, property: r.yard.property.startsWith('home') ? 'home' : r.yard.property }, took: r.took && { def: r.took.def, qty: r.took.qty, left: r.took.left }, keys: Object.keys(r).sort(),
    plots: r.plots.map(p => ({ ...p, planted_at: at(p.planted_at, r.now), ready_at: at(p.ready_at, r.now) })), animals: r.animals.map(({ id, ...a }) => ({ ...a, fed_until: at(a.fed_until, r.now), ready_at: at(a.ready_at, r.now) })) });
  const call = async (fn, ...a) => { const r = await w.rpc('farm_' + fn, C, ...a); log.push([fn, tidy(r)]); return r; };
  const no = async (code, reason, fn, ...a) => { const r = await call(fn, ...a); eq([r.code, r.ERR], ['PT' + code, reason], `${fn}(${a.join()}) refused`); };
  const fill = async (...stacks) => { await w.wipe(C); let s = 0; for (const [d, n] of stacks) await w.put(C, d, n, s++); };
  const count = async d => (await w.bag(C)).filter(i => i.def === d).reduce((n, i) => n + i.qty, 0);
  const plot = (r, kind, slot) => r.plots.find(p => p.kind === kind && p.slot === slot);
  const POT = 'crop_lumpy_potato', CARROT = 'seed_crooked_carrot', APPLE = 'sapling_bruised_apple';

  // who may farm
  const s0 = await call('state');
  eq([s0.yard?.grid, s0.yard?.beds, s0.yard?.trees, s0.yard?.animals, s0.plots, s0.animals], [[8, 8], 4, 1, 1, [], []], 'a new character has the studio\'s yard: ' + (s0.ERR || ''));
  await no(409, 'learn farming first', 'plant', 'bed', 0, POT);
  for (const p of ['farming', 'lumberjacking']) eq((await w.rpc('learn_profession', C, p)).professions?.find(x => x.prof === p && x.primary === false)?.skill, 0, `${p} is learned at 0, a secondary`);
  const back = await w.away(C);
  await no(409, 'join the server first', 'state'); await no(409, 'join the server first', 'harvest', 'bed', 0); await back();
  // planting
  await w.wipe(C); await w.bank(C, POT);
  await no(409, 'you need a Lumpy Potato in your bag', 'plant', 'bed', 0, POT);      // the bank is not the bag
  await fill([POT, 5], [POT, 2], [CARROT, 1], [APPLE, 1], ['seed_moss_cabbage', 1], ['farm_compost', 3]);
  await no(400, 'that does not grow', 'plant', 'bed', 0, 'tin_scrap'); await no(400, 'that does not grow', 'plant', 'bed', 0, 'crop_crooked_carrot'); await no(400, 'that does not grow', 'plant', 'bed', 0, null);
  await no(400, 'plants grow in a bed or a tree hole', 'plant', 'roof', 0, POT); await no(404, 'your yard has no such bed', 'plant', 'bed', 4, POT); await no(404, 'your yard has no such bed', 'plant', 'bed', -1, POT); await no(404, 'your yard has no such tree hole', 'plant', 'tree', 1, APPLE);
  await no(409, 'a sapling goes in a tree hole', 'plant', 'bed', 0, APPLE); await no(409, 'that goes in a bed', 'plant', 'tree', 0, POT); await no(409, 'needs farming 60', 'plant', 'bed', 0, 'seed_moss_cabbage');
  const p1 = await call('plant', 'bed', 0, POT);
  eq([p1.took?.left, await count(POT), gap(plot(p1, 'bed', 0)?.ready_at, p1.now)], [1, 6, 20 * MIN], 'one potato off the smallest stack, ripe in 20 minutes: ' + (p1.ERR || ''));
  await no(409, 'something is already growing there', 'plant', 'bed', 0, POT);
  await call('plant', 'bed', 1, CARROT); await call('plant', 'tree', 0, APPLE);
  eq([await count(CARROT), await count(APPLE)], [0, 0], 'the seed and the sapling are gone');
  // water and compost
  await w.wait(C, 10 * MIN);
  const wt = await call('water', 'bed', 1); eq(Math.round((plot(wt, 'bed', 1).ready_at - wt.now) / MIN), 15, '20 minutes left, watered: 15');
  await no(409, 'you have watered it already', 'water', 'bed', 1); await no(404, 'nothing grows there', 'water', 'bed', 2);
  await call('compost', 'bed', 1); await no(409, 'there is compost dug in already', 'compost', 'bed', 1); eq(await count('farm_compost'), 2, 'one sack of compost');
  await no(409, 'it is not ripe yet', 'harvest', 'bed', 0);
  await w.wait(C, 10 * MIN);
  await no(409, 'it is ripe: there is nothing left to water', 'water', 'bed', 0);
  // harvests, and the bag room asked for before the roll
  await w.wait(C, 6 * MIN); await w.wipe(C);
  const size = RULES.bagSlots, stuff = async n => { await w.wipe(C); for (let s = 0; s < n; s++) await w.put(C, POT, 1, s); };
  await stuff(size); await no(409, 'your bag is full', 'harvest', 'bed', 0); await stuff(size - 1); await no(409, 'you need 2 free bag slots', 'harvest', 'bed', 1);
  const h0 = await call('harvest', 'bed', 0), y = (r, d) => r.got?.find(g => g.def === d);
  ok(y(h0, POT)?.qty >= F.FARM.yield.root[0] && y(h0, POT)?.qty <= F.FARM.yield.root[1] && h0.got.length === 1 && !plot(h0, 'bed', 0), 'three to five potatoes, no seed, the bed cleared: ' + (h0.ERR || ''));
  eq([h0.skill, h0.skill_up], [1, true], 'at the requirement Farming goes up');
  await no(404, 'nothing grows there', 'harvest', 'bed', 0);
  await w.wipe(C); const h1 = await call('harvest', 'bed', 1), carrots = y(h1, 'crop_crooked_carrot');
  ok(carrots?.qty >= F.FARM.yield.crop[0] + F.FARM.compostBonus && carrots?.qty <= F.FARM.yield.crop[1] + F.FARM.compostBonus && h1.got.length <= 2 && (h1.got.length === 1 || y(h1, CARROT)?.qty === 1), 'composted carrots: a harvest and two more, perhaps a seed: ' + (h1.ERR || ''));
  const inBag = (await w.bag(C)).find(i => i.def === 'crop_crooked_carrot'); eq([inBag?.id, inBag?.qty, inBag?.by], [carrots?.item?.id, carrots?.item?.qty, C], 'got names the row it went into, the farmer\'s own loot');
  // a tree bears again and again
  await w.wait(C, 4 * HOUR); await w.wipe(C); const t1 = await call('harvest', 'tree', 0), tr = plot(t1, 'tree', 0);
  ok(y(t1, 'crop_bruised_apple')?.qty >= F.FARM.yield.fruit[0] && y(t1, 'crop_bruised_apple')?.qty <= F.FARM.yield.fruit[1] && t1.got.length === 1, 'apples and nothing else'); eq([tr?.grown, gap(tr?.ready_at, t1.now)], [true, 2 * HOUR], 'fruit again in two hours');
  await no(409, 'it is not ripe yet', 'harvest', 'tree', 0);
  await w.wait(C, 2 * HOUR); await call('harvest', 'tree', 0);
  // animals
  await w.wipe(C); await no(400, 'nobody keeps those', 'catch', 'dragon'); await no(409, 'you need a Livestock Lead in your bag', 'catch', 'cow');
  await w.gold(C, 1000); eq((await w.rpc('buy_supplies', C, 'livestock_lead', 3)).ERR, undefined, 'suppliers sell leads'); eq((await w.rpc('buy_supplies', C, 'hay_bale', 6)).ERR, undefined, '... and hay');
  ok((await w.rpc('buy_supplies', C, 'farm_milk', 1)).ERR, '... and no milk');
  const cow = (await call('catch', 'cow')).animals?.[0]; eq([cow?.state, cow?.slot, cow?.name, cow?.ready_at, await count('livestock_lead')], ['led', null, 'Dairy Cow', null, 2], 'a cow on the lead');
  await no(409, 'you already lead an animal', 'catch', 'sheep');
  await no(409, 'put Dairy Cow in your pasture first', 'collect', cow.id); await no(409, 'put Dairy Cow in your pasture first', 'feed', cow.id, 'hay_bale'); await no(404, 'you have no such animal', 'house', 999999, null);
  await no(400, 'names are 1 to 20 letters or numbers', 'house', cow.id, '<b>Moo</b>'); await no(400, 'names are 1 to 20 letters or numbers', 'house', cow.id, 'x'.repeat(21));
  const hs = await call('house', cow.id, ' Butter '); eq([hs.animals[0].name, hs.animals[0].slot, gap(hs.animals[0].fed_until, hs.now), gap(hs.animals[0].ready_at, hs.now)], ['Butter', 0, 24 * HOUR, 4 * HOUR], 'Butter is home, fed for a day');
  await no(409, 'Butter is not on your lead', 'house', cow.id, null);
  await no(429, 'the herd is still wary of you', 'catch', 'sheep'); await w.wait(C, 61e3);
  const sheep = (await call('catch', 'sheep')).animals.find(a => a.kind === 'sheep'); await no(409, 'your pasture is full', 'house', sheep.id, 'Shaun');
  await no(409, 'Butter has nothing for you yet', 'collect', cow.id); await w.wait(C, 4 * HOUR);
  await stuff(size - 1); await no(409, 'you need 2 free bag slots', 'collect', cow.id); await w.wipe(C);
  const m1 = await call('collect', cow.id); ok(y(m1, 'farm_milk')?.qty >= 1 && y(m1, 'farm_milk')?.qty <= 2 && (m1.got.length === 1 || y(m1, 'farm_compost')?.qty === 1), 'a bottle or two: ' + (m1.ERR || '')); eq(typeof m1.skill_up, 'boolean', 'and perhaps a skill-up');
  await no(409, 'Butter has nothing for you yet', 'collect', cow.id);
  await w.wait(C, 25 * HOUR); ok(!(await call('collect', cow.id)).ERR, 'milk that came while fed keeps'); await no(409, 'Butter is hungry', 'collect', cow.id);
  await fill(['hay_bale', 2], [POT, 1], ['tin_scrap', 1], ['crop_bruised_apple', 1]); await no(409, 'Butter will not eat that', 'feed', cow.id, 'tin_scrap'); await no(409, 'Butter will not eat that', 'feed', cow.id, 'crop_bruised_apple');
  await w.wait(C, 5 * HOUR); await no(409, 'Butter is hungry', 'collect', cow.id);
  const fd = await call('feed', cow.id, 'hay_bale'); eq(gap(fd.animals[0].ready_at, fd.now), 4 * HOUR, 'a hungry cow starts its wait again'); await w.wait(C, HOUR);
  const f2 = await call('feed', cow.id, POT); eq([gap(f2.animals[0].ready_at, f2.now), gap(f2.animals[0].fed_until, f2.now)], [3 * HOUR, 24 * HOUR].map(n => n), 'a content one keeps its clock (roots will do)') ;
  eq((await call('rename', cow.id, 'Daisy')).animals[0].name, 'Daisy', 'renamed'); eq((await call('rename', cow.id, '')).animals[0].name, 'Dairy Cow', 'no name: its kind\'s'); await no(400, 'names are 1 to 20 letters or numbers', 'rename', cow.id, 'a\nb');
  await call('rename', cow.id, 'Butter');

  // ---- a bigger yard, and moving back and forth ------------------------------------------------------------
  await w.gold(C, 9e8); await w.level(C, 25); await w.skill(C, 'farming', 300);
  const cap = F.yardCap(BIG.grid), rent = await w.rpc('buy_property', C, BIG.id), mv = await w.rpc('set_property_mode', C, BIG.id, 'owner');
  let s = await call('state'); eq([s.yard.property, s.yard.grid, s.yard.beds, s.yard.trees, s.yard.animals], [BIG.id, BIG.grid, cap.beds, cap.trees, cap.animals], `a shop has a bigger yard: ${rent.ERR || ''} ${mv.ERR || ''}`);
  await call('house', sheep.id, 'Shaun');
  await fill([POT, 10], ['seed_frostmint', 2], [I.matOf('sapling', 5), 1], ['farm_compost', 1], ['livestock_lead', 1], ['hay_bale', 5]);
  if (plot(s, 'bed', 0)) await call('uproot', 'bed', 0);
  await call('uproot', 'tree', 0);
  await call('plant', 'tree', 1, I.matOf('sapling', 5));      // 24 hours; tree 0 stays free
  for (const k of [0, 1, 2, 3, 5]) await call('plant', 'bed', k, POT); await call('plant', 'bed', 6, I.matOf('herbseed', 5));
  await w.wait(C, 10 * MIN);
  const left = await w.rpc('leave_property', C); s = await call('state');
  eq([s.yard.grid, plot(s, 'bed', 5)?.resting, plot(s, 'bed', 6)?.resting, plot(s, 'bed', 3)?.resting, plot(s, 'tree', 0)?.crop, plot(s, 'tree', 0)?.resting], [[8, 8], true, true, false, I.matOf('fruit', 5), false], 'back to the studio: two beds rest, the tree moved into the free hole: ' + (left.ERR || ''));
  eq(s.animals.map(a => [a.name, a.resting]), [['Butter', false], ['Shaun', true]], 'and the sheep waits');
  await w.wait(C, 3 * HOUR); s = await call('state');
  eq([Math.round((plot(s, 'bed', 5).ready_at - s.now) / MIN), Math.round((plot(s, 'bed', 6).ready_at - s.now) / MIN)], [10, 320], 'three hours in the studio: what rests has not grown');
  eq(Math.round((s.animals[1].fed_until - s.now) / HOUR * 60), Math.round((24 * HOUR - 10 * MIN) / HOUR * 60), 'nor has the sheep got hungry');
  await no(404, 'your yard has no such bed', 'harvest', 'bed', 5); await no(404, 'your yard has no such bed', 'water', 'bed', 6); await no(404, 'your yard has no such bed', 'uproot', 'bed', 6);
  for (const [fn, ...a] of [['collect'], ['feed', 'hay_bale']]) await no(409, 'Shaun is waiting until your yard has the room', fn, sheep.id, ...a);
  await w.wait(C, 12 * HOUR); await no(409, 'Shaun is waiting until your yard has the room', 'collect', sheep.id);
  // a place comes free: what waited moves in and goes on from where it stood
  s = await call('harvest', 'bed', 2); eq([plot(s, 'bed', 2)?.crop, plot(s, 'bed', 2)?.resting, Math.round((plot(s, 'bed', 2).ready_at - s.now) / MIN), plot(s, 'bed', 5)], [POT, false, 10, undefined], 'a harvested bed: the next in line moves in, ten minutes still to go');
  s = await call('release', cow.id); eq(s.animals.map(a => [a.name, a.slot, a.resting, Math.round((a.ready_at - s.now) / MIN)]), [['Shaun', 0, false, 350]], 'the sheep too, once the cow is let go');
  await no(404, 'you have no such animal', 'release', cow.id);
  // back and forth, ten times over: nothing gained, nothing lost
  const before = await call('state');
  for (let k = 0; k < 10; k++) { await w.rpc('set_property_mode', C, BIG.id, 'owner'); await w.rpc('leave_property', C); }
  s = await call('state'); eq(tidy(s), tidy(before), 'ten moves there and back change nothing');
  await w.wait(C, 5 * HOUR); await w.rpc('set_property_mode', C, BIG.id, 'owner'); s = await call('state');
  eq([Math.round((plot(s, 'bed', 6).ready_at - s.now) / MIN), plot(s, 'bed', 6).resting], [320, false], 'in the big yard again the herbs go on with 320 minutes to wait');
  await w.wait(C, 319 * MIN); await no(409, 'it is not ripe yet', 'harvest', 'bed', 6); await w.wait(C, 2 * MIN);
  await w.wipe(C); const hb = await call('harvest', 'bed', 6); ok(y(hb, I.matOf('herb', 5))?.qty >= 2, 'and are ripe on the minute: ' + (hb.ERR || '')); eq([hb.skill, hb.skill_up], [300, false], 'Farming stops at 300');
  w.farmer = C;
  // claim_loot: the five gathering sources, and nothing from the animals
  await w.wipe(C); await w.skill(C, 'farming', 0); await w.skill(C, 'lumberjacking', 60);
  await w.wait(C, 0); w.windowOpen && await w.windowOpen(C);
  return log;
}

async function offlineOnly({ ok, eq }) {
  const net = N.offlineNet({ getItem: () => null, setItem() { } }); await net.signIn();
  const srv = (await net.joinServer('pve')).server.id, C = (await net.createCharacter(srv, 'Chips', 'hearthfolk', 'bouncer')).character.id, W = net._world();
  W.chars[C].level = 10; W.chars[C].loot_claimed_at -= 6e5; W.profs[C] = { lumberjacking: 60, farming: 0 };
  await lootRules({ ok, eq, claim: async drops => { W.chars[C].loot_claimed_at = Date.now() - 6e5; W.profs[C].lumberjacking = 60; W.profs[C].farming = 0; return net.claimLoot(C, drops); }, skills: async () => W.profs[C] });
  // a saved offline world from before: its herbalists are lumberjacks, once
  const store = new Map(); W.profs[C] = { herbalism: 70 }; delete W.woodcut; const mem = { getItem: () => store.get(1) ?? JSON.stringify(W), setItem: (_, v) => store.set(1, v) };
  const again = N.offlineNet(mem); eq(again._world().profs[C], { herbalism: 70, lumberjacking: 70 }, 'offline: a herbalist of old is a lumberjack');
  delete again._world().profs[C].lumberjacking; await again.leaveServer(); eq(N.offlineNet(mem)._world().profs[C], { herbalism: 70 }, 'offline: ... once');
  eq(N.fromServer({ id: 1, kind: 'material', def: 'from_the_future', qty: 1 }), null, 'a material this client does not know is skipped, not thrown');
  // js/online.js against that world
  globalThis.localStorage ??= mem;
}
async function lootRules({ ok, eq, claim, skills }) {
  const mat = (id, qty = 2) => ({ kind: 'material', id, qty }), why = async d => { const r = await claim([d]); return r.refused?.[0]?.why || r.ERR || null; };
  eq(await why(mat('mossbark')), null, 'loot: tier 2 wood at Lumberjacking 60'); eq((await skills()).lumberjacking, 61, 'loot: ... and a skill-up');
  eq(await why(mat('crop_lumpy_potato')), null, 'loot: potatoes at Farming 0'); eq((await skills()).farming, 1, 'loot: ... and a skill-up');
  for (const id of ['seed_crooked_carrot', 'sapling_bruised_apple', 'crop_bruised_apple']) eq(await why(mat(id)), null, `loot: ${id}`);
  eq(await why(mat('boneash_wood')), 'needs lumberjacking 120', 'loot: tier 3 wood needs 120'); eq(await why(mat('crop_bog_onion')), 'needs farming 60', 'loot: tier 2 crops need 60'); eq(await why(mat('seed_cellar_thyme')), 'needs herbalism 0', 'loot: herb seeds are the herbalist\'s');
  for (const id of ['farm_milk', 'farm_wool', 'farm_compost']) eq(await why(mat(id)), 'that comes from the animals in your yard (farm_collect), not looted', `loot: no ${id}`);
  for (const id of ['hay_bale', 'livestock_lead', 'trade_wool_blanket']) eq(await why(mat(id)), 'that does not drop', `loot: no ${id}`);
}

async function pgOnly({ ok, eq, db, w, OLD, NEW }) {
  const { one, rpc } = w;
  // the rows are the rules
  const want = farmingRows();
  for (const [t, key, rows] of [['farm_plants', 'item', want.plants], ['item_defs', 'id', want.defs], ['recipes', 'id', want.recipes]]) {
    const cols = { farm_plants: 'item, crop, kind, tier, req, grow_secs, regrow_secs, yield_min, yield_max, seed_back::float8', item_defs: 'id, name, kind, fair::int, tier, source, use, effect, stat, potency_base::float8, potency_per::float8 pp, max_qty', recipes: 'id, profession, name, level, req_skill, output_kind, output_base, output_id, mats, yields, mat_cost::int' }[t];
    const got = (await db.query(`select ${cols} from aotd.${t} where ${key} = any($1)`, [rows.map(r => r[0])])).rows.map(r => Object.values(r).map(v => (Array.isArray(v) ? JSON.stringify(v.map(m => ({ id: m.id, qty: m.qty }))) : v)));
    eq(got.sort((a, b) => (a[0] < b[0] ? -1 : 1)), [...rows].sort((a, b) => (a[0] < b[0] ? -1 : 1)), `pg: ${t} are the rules' rows`);
  }
  eq(await one(`select count(*)::int from aotd.farm_plants`), Object.keys(F.PLANTS).length, 'pg: a row per plant');
  // everything the client can hold is a thing the server knows, worth the same
  const known = new Map((await db.query('select id, source, use, fair::int fair from aotd.item_defs')).rows.map(r => [r.id, r]));
  eq(Object.values(I.MATERIALS).filter(m => { const k = known.get(m.id); return !k || k.source !== m.source || k.fair !== m.fair || k.use !== m.use; }).map(m => m.id), [], 'pg: every material in js/items.js is an item_def with the same source, use and price');
  // yard_cap is yardCap, for every building there is and every size there could be
  const off = []; for (const { w: gw, h: gh, c } of (await db.query(`select w, h, to_jsonb(aotd.yard_cap(w, h)) c from generate_series(4, 60) w, generate_series(4, 40) h`)).rows) if (JSON.stringify(F.yardCap([gw, gh])) !== JSON.stringify({ beds: c.beds, trees: c.trees, animals: c.animals })) off.push([gw, gh, c]);
  eq(off, [], 'pg: aotd.yard_cap is js/farming.js yardCap for every floor from 4 x 4 to 60 x 40');
  const plots = CITY_IDS.flatMap(id => buildCity(id).plots || []), grids = Object.fromEntries((await db.query('select prop_id, grid_w, grid_h from aotd.city_plots')).rows.map(r => [r.prop_id, [r.grid_w, r.grid_h]]));
  eq(plots.filter(p => JSON.stringify(grids[p.id]) !== JSON.stringify(p.grid)).map(p => p.id), [], 'pg: the server has every building\'s grid');
  // wood of a tab opened before the release: gathered as Herbalism
  const wood = async id => { await db.query(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes', level = 10 where id = $1`, [id]); return rpc('claim_loot', id, [{ kind: 'material', id: 'mossbark', qty: 2 }], 0, 0); };
  await w.beat(NEW); await db.query(`update aotd.professions set skill = 60 where character_id = $1`, [NEW]);
  eq([(await wood(NEW)).items?.length, await one(`select skill from aotd.professions where character_id = $1 and prof = 'herbalism'`, [NEW])], [1, 61], 'pg: an old tab\'s wood is kept, on Herbalism, for a week');
  await db.query(`update aotd.config set value = to_jsonb(floor(extract(epoch from now()))::bigint - 1) where key = 'wood_grace_until'`);
  eq((await wood(NEW)).refused?.[0]?.why, 'needs lumberjacking 60', 'pg: ... and after that wood takes Lumberjacking');
  await db.query(`delete from aotd.config where key = 'wood_grace_until'`); eq((await wood(NEW)).refused?.[0]?.why, 'needs lumberjacking 60', 'pg: ... with no deadline set too');
  await w.beat(OLD); eq((await wood(OLD)).items?.length, 1, 'pg: a migrated lumberjack goes on chopping'); await w.beat(NEW);      // one seat an account
  await rpc('learn_profession', NEW, 'lumberjacking'); await rpc('learn_profession', NEW, 'farming');
  await lootRules({ ok: (c, m) => ok(c, 'pg: ' + m), eq: (a, b, m) => eq(a, b, 'pg: ' + m),
    claim: async drops => { await w.wipe(NEW); await db.query(`delete from aotd.professions where character_id = $1 and prof = 'herbalism'`, [NEW]); await w.skill(NEW, 'lumberjacking', 60); await w.skill(NEW, 'farming', 0); await db.query(`update aotd.characters set loot_claimed_at = now() - interval '10 minutes' where id = $1`, [NEW]); return rpc('claim_loot', NEW, drops, 0, 0); },
    skills: async () => Object.fromEntries((await db.query('select prof, skill from aotd.professions where character_id = $1', [NEW])).rows.map(r => [r.prof, r.skill])) });
  // the wool blanket: on the one trade clock, at its full price
  const blanket = I.RECIPE['tailor:wool_blanket:4']; await w.wipe(NEW); await rpc('learn_profession', NEW, 'tailor'); await w.skill(NEW, 'tailor', 500);
  await w.put(NEW, 'farm_wool', 9, 0); await w.put(NEW, 'thread', 3, 1);
  const b1 = await rpc('craft_item', NEW, blanket.id); eq([b1.item?.def, b1.item?.qty], ['trade_wool_blanket', 1], 'pg: three wool and a thread: ' + (b1.ERR || ''));
  eq((await rpc('craft_item', NEW, blanket.id)).code, 'PT429', 'pg: one order per trade_secs'); eq(Number((await rpc('sell_to_vendor', NEW, b1.item.id)).paid), I.MATERIALS.trade_wool_blanket.fair, 'pg: a vendor pays its full price, as for a crate');
}

async function pgAfter({ ok, eq, db, w }) {
  const { one, rpc } = w, C = w.farmer, V = 'e1200000-0000-0000-0000-00000000000e';
  await w.level(C, 25); await w.skill(C, 'farming', 300);
  // somebody else's farm
  await db.query('insert into auth.users values ($1)', [V]); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [V]);
  const args = { farm_state: [], farm_plant: ['bed', 0, 'crop_lumpy_potato'], farm_water: ['bed', 0], farm_compost: ['bed', 0], farm_harvest: ['bed', 0], farm_uproot: ['bed', 0], farm_catch: ['cow'], farm_house: [1, 'x'], farm_feed: [1, 'hay_bale'], farm_collect: [1], farm_rename: [1, 'x'], farm_release: [1] };
  const shut = async role => { const r = []; await db.exec('set role ' + role); for (const f of RPCS) r.push(await db.query(`select aotd.${f}(${['', ...args[f]].map((_, i) => '$' + (i + 1)).join(', ')})`, [C, ...args[f]]).then(() => 'in', e => e.code)); await db.exec('reset role'); return [...new Set(r)]; };
  eq(await shut('authenticated'), ['PT403'], 'pg: nobody works another player\'s farm'); eq(await shut('anon'), ['42501'], 'pg: nobody at all without signing in');
  const D = await w.character('Drover', 'mender'); await rpc('learn_profession', D, 'farming'); await w.beat(D);
  const theirs = Number(await one('select id from aotd.farm_animals where character_id = $1 limit 1', [C]));
  for (const f of ['farm_collect', 'farm_release']) eq((await rpc(f, D, theirs)).code, 'PT404', `pg: ${f} on another character's sheep`);
  await w.beat(C);
  // directly
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [w.U]); await db.exec('set role authenticated');
  for (const q of ['select * from aotd.farm_plots', 'select * from aotd.farm_animals', 'delete from aotd.farm_clock', 'select * from aotd.farm_plants', `update aotd.farm_plots set ready_at = now()`, `select aotd.farm_give('${C}', 'farm_wool', 10)`, `select aotd.farm_settle('${C}')`, `select aotd.farm_done('${C}', 0, '[]')`])
    await db.query(q).then(() => ok(false, 'pg: a player ran ' + q), e => ok(e.code === '42501', `pg: a player cannot run ${q}: ${e.message}`));
  await db.query('select aotd.farm_state($1)', [C]).then(() => ok(true, ''), e => ok(false, 'pg: a player looks at their own yard: ' + e.message)); await db.exec('reset role');
  // twice in one statement gives once
  await db.query(`delete from aotd.farm_plots where character_id = $1`, [C]); await w.wipe(C);
  const ripe = (crop, kind = 'bed', slot = 0) => db.query(`insert into aotd.farm_plots (character_id, kind, slot, crop, planted_at, ready_at) values ($1, $2, $3, $4, now() - interval '2 hours', now() - interval '1 hour')`, [C, kind, slot, crop]);
  await ripe('crop_lumpy_potato'); eq((await w.as(`select count(x) from generate_series(1, 3) g, lateral (select aotd.farm_harvest($1, case when g > 0 then 'bed' end, 0)) x`, [C])).code, 'PT404', 'pg: three harvests of one bed in one statement: refused');
  eq([await one('select count(*)::int from aotd.farm_plots where character_id = $1', [C]), (await w.bag(C)).length], [1, 0], 'pg: ... and nothing is kept');
  // the odds: every kind, many times
  for (const p of [F.PLANTS[I.matOf('root', 1)], F.PLANTS[I.matOf('seed', 2)], F.PLANTS[I.matOf('herbseed', 3)], F.PLANTS[I.matOf('sapling', 4)]]) {
    const n = 400, seen = {}, kind = F.plotKind(p), [lo, hi] = F.FARM.yield[p.kind === 'tree' ? 'fruit' : p.kind]; let seeds = 0;
    for (let k = 0; k < n; k++) { await db.query('delete from aotd.farm_plots where character_id = $1', [C]); await w.wipe(C); await ripe(p.crop, kind); const g = (await rpc('farm_harvest', C, kind, 0)).got || []; seen[g[0]?.qty] = (seen[g[0]?.qty] || 0) + 1; if (g[1]?.def === p.item) seeds++; }
    eq(Object.keys(seen).map(Number), Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), `pg: ${p.crop} gives ${lo} to ${hi}`);
    ok(Object.values(seen).every(c => Math.abs(c / n - 1 / (hi - lo + 1)) < 0.11) && Math.abs(seeds / n - (F.FARM.seedBack[p.kind] || 0)) < 0.11, `pg: ${p.crop}: even odds, and a seed as often as js/farming.js says: ${JSON.stringify(seen)} ${seeds}`);
  }
  // a move is judged where it ends: out of one big building and into another in one go, nothing rests or shuffles
  await db.query('delete from aotd.farm_plots where character_id = $1', [C]); for (const s of [0, 7, 9]) await ripe('crop_lumpy_potato', 'bed', s);
  const other = (await db.query(`select k.prop_id from aotd.city_plots k join aotd.properties p using (prop_id) where p.server_id = $1 and k.tier = 'medium' and k.prop_id <> $2 and p.occupant_id is null and p.owner_id is null limit 1`, [w.srv, BIG.id])).rows[0]?.prop_id || CITY_IDS.flatMap(id => buildCity(id).plots || []).filter(p => p.tier === 'medium')[1].id;
  await w.gold(C, 9e8); await rpc('buy_property', C, other); const go = await rpc('set_property_mode', C, other, 'owner');
  eq([go.ERR, (await rpc('farm_state', C)).yard.property, (await db.query('select slot, rested_at from aotd.farm_plots where character_id = $1 order by slot', [C])).rows], [undefined, other, [0, 7, 9].map(slot => ({ slot, rested_at: null }))], 'pg: from one shop to another: every bed where it was, none rested');
  // the trigger alone, with no farm call after the move
  await rpc('leave_property', C); const rested = (await db.query('select slot, rested_at is not null r from aotd.farm_plots where character_id = $1 order by slot', [C])).rows.map(r => [r.slot, r.r]);
  eq(rested, [[0, false], [1, false], [2, false]], 'pg: the move itself moves what fits into the studio\'s yard');
  // an eviction or a repossession is only an update of the row
  await rpc('set_property_mode', C, other, 'owner'); for (const s of [3, 4, 5]) await ripe('crop_lumpy_potato', 'bed', s);
  await db.query(`update aotd.properties set occupant_id = null where occupant_id = $1`, [C]);
  eq((await db.query('select slot from aotd.farm_plots where character_id = $1 and rested_at is not null order by slot', [C])).rows.map(r => r.slot), [4, 5], 'pg: turned out by anybody, by any path: the rest rests');
  // deletion: a landlord goes and the tenant's yard stays; then the tenant goes, farm and all
  await db.query(`update aotd.properties set occupant_id = null, owner_id = $2, mode = 'player_rent', asking_rent = 5 where prop_id = $1 and server_id = $3`, [other, D, w.srv]);
  const let_ = await rpc('rent_property', C, other, 5); await w.beat(C); eq([let_.ERR, (await rpc('farm_state', C)).yard?.property], [undefined, other], 'pg: rented from a player');
  await db.query('delete from aotd.presence where character_id = $1', [D]);
  eq((await rpc('delete_character', D, 'Drover')).ERR, undefined, 'pg: the landlord is deleted'); await w.beat(C);
  const st = await rpc('farm_state', C); eq([st.yard?.property, st.plots?.filter(p => p.resting).length, st.plots?.length], [other, 0, 6], 'pg: the tenant keeps the building and the yard');
  eq((await rpc('delete_character', C, 'Till')).ERR, undefined, 'pg: a farmer is deleted, farm and all');
  for (const t of ['farm_plots', 'farm_animals', 'farm_clock']) eq(await one(`select count(*)::int from aotd.${t} where character_id = $1`, [C]), 0, `pg: nothing left in ${t}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite').catch(() => ({}));
  let pass = 0, failed = 0;
  const ok = (c, m) => { if (c) pass++; else { failed++; console.error('FAIL', m); } };
  await checkFarm({ ok, eq: (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`), PGlite });
  console.log(`${pass} passed, ${failed} failed${PGlite ? '' : ' (no PGlite)'}`); process.exit(failed ? 1 : 0);
}

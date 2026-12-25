// Horse paths, the ride and the recall (docs/ROADS.md HORSES): the rules, the stables' ground, the offline game played
// with G.step, and the server on PGlite, also as a cheater would call it.
//   node --test aisle-of-the-damned/tools/horses.test.mjs       (the server part needs AOTD_PGLITE=<.../@electric-sql/pglite>)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as W from '../js/world.js';
import * as H from '../js/horse-paths.js';
import { SITES } from '../js/horse-sites.js';
import { createGame } from '../js/game.js';
import { stableOf, wayOut } from '../js/travel.js';
import { buildZone } from '../js/zone.js';
import { plotById, buildCity } from '../js/city.js';
import { problems, sqlBlock, MIGRATION } from './horse-sites.mjs';

const DT = 1 / 30, LONG = { timeout: 120000 };
const newGame = async (race = 'hearthfolk', name = 'Rider') => { const G = createGame({ seed: 77 }); await G.start({ name, race, cls: 'bouncer', ruleset: 'pve' }); G.popup = null; return G; };
const run = (G, secs, each) => { for (let t = 0; t < secs; t += DT) { G.step(DT); if (each?.() === false) return t; } return secs; };
const byStable = G => { const s = G.stableHere(); G.hero.x = s.out[0]; G.hero.z = s.out[1]; return s; };

test('rules: places, free towns, fares, the mark for your level', () => {
  assert.equal(H.PLACES.length, 31);
  assert.equal(H.HOME_TOWNS.length, 5);
  for (const a of H.PLACES) for (const b of H.PLACES) {
    const r = H.route(a, b);
    assert.ok(r, `${a} -> ${b} has a way`);
    for (let i = 1; i < r.length; i++) assert.ok(H.neighbors(r[i - 1]).includes(r[i]));
    const t = H.rideTime(r.length); assert.ok(t.all <= 45 + 1e-9 && t.each <= 10);
    if (H.FREE.has(b)) assert.equal(H.fare(r.length - 1, 25, b), 0, 'home towns and Brindlemarket are free');
    else if (a !== b) { const f = H.fare(r.length - 1, 25, b); assert.ok(f > 0 && f <= 150, `${a} -> ${b}: ${f}g at 25`); assert.ok(H.fare(r.length - 1, 1, b) < f); }
  }
  for (let lv = 1; lv <= W.MAX_LEVEL; lv++) {
    const none = H.board([], 'town', lv), all = H.board(H.PLACES, 'town', lv);
    assert.ok(all.some(r => r.right && r.known), `level ${lv}: some place is right`);
    assert.ok(all.every(r => !r.toward));
    const marks = none.filter(r => r.known && (r.right || r.toward)); assert.ok(marks.length, `level ${lv}: a newcomer is pointed somewhere`);
    const t = none.find(r => r.toward);
    if (t) { assert.ok(t.known && H.fits(t.toward.zone, lv)); for (const r of none) if (r.known) for (const q of none) if (q.right) assert.ok(H.hops(r.to, q.to) >= t.toward.roads, 'the nearest one'); }
  }
  assert.equal(H.placeAt('millbrook_downs', 200, 0, SITES.millbrook_downs), null);
  assert.equal(H.placeAt('millbrook_downs', 5, 5, SITES.millbrook_downs), 'millbrook_downs');
});

test('every stable stands on free ground, the same on the server', LONG, () => {
  for (const id of H.PLACES) { assert.ok(SITES[id], id); assert.deepEqual(problems(id, SITES[id]), []); }
  assert.ok(fs.readFileSync(MIGRATION, 'utf8').replace(/\r/g, '').includes(sqlBlock(SITES)), 'the migration has these spots (tools/horse-sites.mjs --write)');
  for (const c of W.CITIES) {      // a short walk from every home and shop to its city's stable
    const s = stableOf(c.id === 'brindlemarket' ? 'town' : c.zone);
    if (c.race) assert.ok(Math.hypot(3.2 - s.x, -18.8 - s.z) < 40, `${c.id}: the studio flats are near`);
    for (const p of buildCity(c.id).plots) assert.ok(Math.hypot(p.exit[0] - s.x, p.exit[1] - s.z) < (c.race ? 160 : 350), p.id);
  }
});

test('the way out of every place runs from its middle to its border', LONG, () => {
  for (const id of H.PLACES) for (const to of H.neighbors(id)) {
    const zone = id === 'town' ? null : buildZone(id), l = wayOut(zone, to);
    assert.ok(l?.length >= 2, `${id} -> ${to}`);
    const e = zone ? zone.exits.find(x => x.to === to) : { x: 0, z: 238 };
    assert.ok(Math.hypot(l.at(-1)[0] - e.x, l.at(-1)[1] - e.z) < 12, `${id} -> ${to} ends at its gate`);
    assert.ok(Math.hypot(...l[0]) < 45, `${id} -> ${to} starts in the middle, not at ${l[0]}`);
    for (let i = 1; i < l.length; i++) assert.ok(Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]) < 200, `${id} -> ${to}: no jump`);
  }
});

test('offline: walking into a hub finds it for good; stamped docks count', LONG, async () => {
  const G = await newGame();
  assert.ok(G.knowsPlace('town') && H.HOME_TOWNS.every(G.knowsPlace));
  assert.ok(!G.knowsPlace('millbrook_downs'));
  G.enter('field', { zone: 'millbrook_downs', at: [120, 0] }); run(G, 1);
  assert.ok(!G.knowsPlace('millbrook_downs'), 'the zone alone is not the hub');
  G.hero.x = 15; G.hero.z = 0; run(G, 1);
  assert.ok(G.knowsPlace('millbrook_downs')); assert.equal(G.travelState.found.place, 'millbrook_downs');
  const kept = JSON.parse(JSON.stringify(G.snapshot().quests));
  assert.deepEqual(kept.paths, ['millbrook_downs'], 'in the save');
  const O = await newGame('hearthfolk', 'Old'); O.char.quests.docks = ['town', 'the_tollroad']; delete O.char.quests.paths;
  assert.ok(O.knowsPlace('the_tollroad')); assert.ok(!O.knowsPlace('greying_fields'));
});

test('offline: a ride through several zones, unhurt, hands off, paid once, and skipped', LONG, async () => {
  const G = await newGame('hearthfolk'); G.char.quests.paths = ['the_tollroad'];
  G.enter('field', { zone: 'furrowfield' });
  G.hero.x = 90; G.hero.z = 0; assert.equal(G.rideTo('town').ok, false, 'far from the stable');
  const s = byStable(G); assert.ok(G.world.canStand(...s.out));
  assert.ok(G.interactables().some(o => o.id === s.id && o.kind === 'stable'));
  assert.ok(G.interact(s.id)); assert.equal(G.ui, 'stable');
  assert.equal(G.rideTo('greying_fields').ok, false, 'not found yet');
  assert.equal(G.rideTo('furrowfield').ok, false, 'here already');
  G.char.gold = 3; assert.match(G.rideTo('the_tollroad').reason, /fare/);
  G.char.gold = 100; G.hero.lastCombatAt = G.world.t; assert.match(G.rideTo('the_tollroad').reason, /fight/); G.hero.lastCombatAt = -99;
  const hops = H.hops('furrowfield', 'the_tollroad'), cost = H.fare(hops, 1, 'the_tollroad');
  assert.ok(G.rideTo('the_tollroad').ok); assert.equal(G.char.gold, 100 - cost);
  assert.equal(G.rideTo('town').ok, false, 'one horse at a time');
  const seen = new Set(), hp = G.hero.hp; let last = null, jumps = 0, moved = 0;
  const secs = run(G, 80, () => {
    if (!G.rideState()) return false;
    seen.add(G.zoneId); const h = G.hero;
    if (last && last.zone === G.zoneId) { const d = Math.hypot(h.x - last.x, h.z - last.z); if (d > 1.2) jumps++; else moved += d; }
    last = { zone: G.zoneId, x: h.x, z: h.z };
    G.input.dx = 1; G.cast(0); assert.equal(G.interact('npc:x'), false); assert.ok(h.hp >= hp - 1e-6);
    G.hero.calm && assert.equal(h.auras.filter(a => a.key === 'ride').length, 1);
  });
  G.input.dx = 0;
  assert.deepEqual([...seen], H.route('furrowfield', 'the_tollroad'));
  assert.ok(secs < 52, `${secs.toFixed(1)} s`); assert.ok(secs > 25, `${secs.toFixed(1)} s`);
  assert.ok(jumps <= hops + 2, `${jumps} cuts`); assert.ok(moved > 250, `${moved.toFixed(0)} m ridden`);
  const d = stableOf('the_tollroad'); assert.deepEqual([G.hero.x, G.hero.z], d.out);
  assert.ok(!G.hero.calm && !G.hero.auras.some(a => a.key === 'ride')); assert.equal(G.char.gold, 100 - cost, 'paid once');
  run(G, 0.5); assert.ok(G.rideTo('town').ok); run(G, 2); assert.ok(G.skipRide());
  assert.equal(G.mode, 'town'); assert.deepEqual([G.hero.x, G.hero.z], stableOf('town').out); assert.equal(G.skipRide(), false);
  assert.equal(G.char.gold, 100 - cost, 'Brindlemarket is free');
});

test('offline: monsters let a rider pass; a pet comes along', LONG, async () => {
  const G = await newGame(); G.enter('field', { zone: 'furrowfield' }); byStable(G); assert.ok(G.rideTo('town').ok);
  run(G, 5); const h = G.hero, m = G.world.ents.find(e => e.kind === 'monster' && !e.def?.livestock);
  let hit = false; run(G, 4, () => { if (m) { m.x = G.hero.x + 1; m.z = G.hero.z; m.home = [m.x, m.z]; } if (G.hero === h && h.stats.dmgTaken > 0) hit = true; return G.hero === h; });
  assert.ok(!hit); G.skipRide();
});

test('offline: from every place to every place (through the rules, skipping), always on free ground', LONG, async () => {
  const G = await newGame(); G.char.quests.paths = [...H.PLACES]; G.char.gold = 1e6; G.enter('town', {});
  for (const to of [...H.PLACES.slice(1), 'town']) { byStable(G); const r = G.rideTo(to); assert.ok(r.ok, `${to}: ${r.reason}`); run(G, 0.3); G.skipRide(); assert.equal(G.mode === 'town' ? 'town' : G.zoneId, to); assert.ok(G.world.canStand(G.hero.x, G.hero.z), to); }
});

test('offline: the recall', LONG, async () => {
  const G = await newGame('mosskin'); G.enter('field', { zone: 'millbrook_downs', at: [20, 0] }); G.input.dx = G.input.dz = 0; run(G, 0.2);
  assert.ok(G.recall().ok); run(G, 2); G.hero.x += 2; run(G, 0.1); assert.equal(G.recallState().casting, false, 'broken by moving'); assert.equal(G.zoneId, 'millbrook_downs'); assert.equal(G.recallLeft(), 0);
  assert.ok(G.recall().ok); run(G, 2); G.hero.stats.dmgTaken += 5; run(G, 0.1); assert.equal(G.recallState().casting, false, 'broken by a blow');
  G.hero.lastCombatAt = G.world.t; assert.equal(G.recall().ok, false, 'not in a fight'); G.hero.lastCombatAt = -99;
  assert.ok(G.recall().ok); run(G, 5.5); assert.equal(G.zoneId, 'millbrook_downs'); run(G, 1);
  const at = G.recallHome();
  if (at.place === 'town') assert.equal(G.mode, 'town'); else assert.equal(G.zoneId, at.place);
  assert.ok(Math.hypot(G.hero.x - at.x, G.hero.z - at.z) < 0.5); assert.ok(G.world.canStand(at.x, at.z));
  assert.ok(G.recallLeft() > 590 && G.recallLeft() <= 600); assert.equal(G.recall().ok, false, 'ten minutes');
  assert.ok(JSON.parse(JSON.stringify(G.snapshot().quests)).recallAt > Date.now(), 'the cooldown is in the save');
  // the door follows the store: a building in Brindlemarket, then the flat
  const pl = buildCity('brindlemarket').plots[3];
  G.store = { id: pl.id, tier: pl.tier }; assert.deepEqual([G.recallHome().place, G.recallHome().x], ['town', pl.exit[0]]);
  G.store = null; G.owned = []; assert.equal(G.recallHome().place, W.RACE.mosskin.startZone);
});

// ---- the server ------------------------------------------------------------------------------------------------------
let PGlite = null;
try { ({ PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite')); } catch { /* not installed */ }
test('the server: PGlite, honest riders and cheaters', { skip: !PGlite && 'no PGlite', timeout: 600000 }, async () => {
  const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url)), db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
  const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort(), sql = fs.readFileSync(MIGRATION, 'utf8');
  for (const f of files) await db.exec(fs.readFileSync(path.join(dir, f), 'utf8'));
  await db.exec(sql);                                                  // safe to run again
  const one = async (q, p = []) => Object.values((await db.query(q, p)).rows[0] || {})[0];
  const row = async (q, p = []) => (await db.query(q, p)).rows[0];
  const U = [1, 2, 3].map(i => `${i}1111111-1111-1111-1111-111111111111`); for (const u of U) await db.query('insert into auth.users values ($1)', [u]);
  const as = async (u, q, p = []) => { await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']); try { return await one(q, p); } catch (e) { return { ERR: e.message, code: e.code }; } };
  const no = (r, re, msg) => assert.ok(r?.ERR && re.test(r.ERR), `${msg}: ${JSON.stringify(r)}`);
  const make = async (u, rules, name, race) => { const s = await as(u, 'select aotd.join_server($1)', [rules]); assert.ok(!s.ERR, s.ERR); const c = await as(u, `select aotd.create_character($1, $2, $3, 'bouncer')`, [s.server.id, name, race]); assert.ok(!c.ERR, c.ERR); const id = c.id || c.character?.id; await as(u, 'select aotd.heartbeat($1, 0, 0, 0, null)', [id]); return id; };
  const beat = (u, c, zone, x, z) => as(u, 'select aotd.heartbeat($1, $2, 0, $3, $4)', [c, x, z, zone]);
  const book = (u, c) => as(u, 'select aotd.horse_book($1)', [c]), find = (u, c, p) => as(u, 'select aotd.discover_place($1, $2)', [c, p]);
  const ride = (u, c, a, b) => as(u, 'select aotd.ride_horse($1, $2, $3)', [c, a, b]);

  // the numbers are the game's
  for (const a of H.PLACES) { const rows = (await db.query(`select place, aotd.horse_roads($1, place) n, aotd.horse_fare(aotd.horse_roads($1, place), 13, place) f from aotd.stables`, [a])).rows; assert.equal(rows.length, 31); for (const r of rows) { assert.equal(r.n, H.hops(a, r.place), `${a} -> ${r.place}`); assert.equal(Number(r.f), H.fare(r.n, 13, r.place)); } }
  for (const [p, s] of (await db.query('select * from aotd.stables')).rows.map(r => [r.place, r])) { assert.ok(await one('select aotd.walk_clear($1, $2, $3, $2, $3)', [p, s.out_x, s.out_z]), `${p}: the arrival is walkable`); assert.equal(s.free, H.FREE.has(p)); }
  for (const c of H.HOME_TOWNS) assert.ok(await one('select aotd.walk_clear($1, 3.2, -18.8, 3.2, -18.8)', [c]), `${c}: the flats' step`);

  // grants: players may call five functions, anon none, the tables nobody
  const may = (r, f) => one(`select has_function_privilege($1, $2, 'execute')`, [r, f]);
  for (const f of ['aotd.horse_book(uuid)', 'aotd.discover_place(uuid,text)', 'aotd.ride_horse(uuid,text,text)', 'aotd.recall_begin(uuid)', 'aotd.recall_finish(uuid)']) { assert.ok(await may('authenticated', f), f); assert.ok(!await may('anon', f), f); }
  for (const f of ['aotd.horse_where(aotd.characters)', 'aotd.horse_fighting(uuid,timestamptz)', 'aotd.horse_rider(uuid)', 'aotd.horse_knows(uuid,text)', 'aotd.horse_roads(text,text)', 'aotd.horse_fare(int,int,text)', 'aotd.horse_put(aotd.characters,text,float8,float8)', 'aotd.recall_door(aotd.characters)']) assert.ok(!await may('authenticated', f), f + ' stays internal');
  for (const t of ['stables', 'horse_paths', 'recalls']) assert.ok(!await one(`select has_table_privilege('authenticated', 'aotd.${t}', 'select,insert,update,delete')`), t);

  // ---- PvE
  const a = await make(U[0], 'pve', 'Ada', 'hearthfolk'), s0 = stableOf('furrowfield');
  await db.query('update aotd.characters set gold = 100 where id = $1', [a]);
  assert.deepEqual((await book(U[0], a)).places, []);
  await beat(U[0], a, 'millbrook_downs', 200, 0);
  no(await find(U[0], a, 'millbrook_downs'), /not there/, 'found from afar'); no(await find(U[0], a, 'the_endcap'), /not there/, 'found from another zone'); no(await find(U[0], a, 'nowhere'), /no such place/, 'no such place');
  no(await ride(U[0], a, 'millbrook_downs', 'town'), /stand by the stable/, 'no stable near');
  await beat(U[0], a, 'millbrook_downs', 12, 3); assert.equal((await find(U[0], a, 'millbrook_downs')).place, 'millbrook_downs'); await find(U[0], a, 'millbrook_downs');
  assert.deepEqual((await book(U[0], a)).places, ['millbrook_downs']);
  await beat(U[0], a, 'furrowfield', ...s0.out);
  no(await ride(U[0], a, 'millbrook_downs', 'town'), /stand by the stable/, 'says it is somewhere else');
  no(await ride(U[0], a, 'furrowfield', 'the_endcap'), /not found/, 'not found yet'); no(await ride(U[0], a, 'furrowfield', 'furrowfield'), /no horse/, 'to itself');
  no(await ride(U[1], a, 'furrowfield', 'town'), /not your character|rejoin/, 'somebody else\'s character'); no(await ride(null, a, 'furrowfield', 'town'), /sign in/, 'signed out');
  let r = await ride(U[0], a, 'furrowfield', 'millbrook_downs'); assert.ok(!r.ERR, r.ERR);
  const fare = H.fare(1, 1, 'millbrook_downs'), out = stableOf('millbrook_downs').out;
  assert.deepEqual([r.zone, r.x, r.z, r.fare, r.gold], ['millbrook_downs', ...out, fare, 100 - fare]);
  let c = await row('select gold, zone, pos_x, pos_z from aotd.characters where id = $1', [a]); assert.deepEqual([Number(c.gold), c.zone, c.pos_x, c.pos_z], [100 - fare, 'millbrook_downs', ...out]);
  await db.query('update aotd.characters set gold = 0 where id = $1', [a]);
  await db.query(`insert into aotd.horse_paths (character_id, place) values ($1, 'middling_wood')`, [a]);
  no(await ride(U[0], a, 'millbrook_downs', 'middling_wood'), /fare is/, 'broke'); r = await ride(U[0], a, 'millbrook_downs', 'dewdrop_isle'); assert.equal(r.fare, 0, 'the home towns take the penniless');
  // recall
  await beat(U[0], a, 'millbrook_downs', 100, 50);
  no(await as(U[0], 'select aotd.recall_finish($1)', [a]), /start the recall/, 'finish without a start');
  const begin = () => as(U[0], 'select aotd.recall_begin($1)', [a]), finish = () => as(U[0], 'select aotd.recall_finish($1)', [a]), age = s => db.query(`update aotd.recalls set cast_at = cast_at - make_interval(secs => $2) where character_id = $1`, [a, s]);
  assert.equal((await begin()).cast, 6); no(await finish(), /not through/, 'no waiting'); await age(6); await beat(U[0], a, 'millbrook_downs', 104, 50); no(await finish(), /moved/, 'moved');
  await begin(); await age(50); no(await finish(), /run out/, 'kept for later');
  await begin(); await age(6); r = await finish(); assert.ok(!r.ERR, r.ERR); assert.deepEqual([r.zone, r.x, r.z], ['furrowfield', 3.2, -18.8]);
  no(await finish(), /start the recall/, 'twice'); no(await begin(), /again in/, 'ten minutes'); assert.ok((await book(U[0], a)).recall_left > 590);
  // a store of its own: its door
  const plot = await row(`select c.prop_id, c.zone, g.exit_x x, g.exit_z z from aotd.city_plots c join aotd.room_gates g on g.id = c.prop_id and g.zone = c.zone where c.city = 'brindlemarket' order by 1 limit 1`), srv = await one('select server_id from aotd.characters where id = $1', [a]);
  assert.deepEqual([plot.x, plot.z].map(n => +n.toFixed(1)), plotById(plot.prop_id).exit.map(n => +n.toFixed(1)), 'the same door as the game\'s');
  await db.query(`insert into aotd.properties (server_id, prop_id, owner_id, mode) values ($1, $2, $3, 'owner') on conflict (server_id, prop_id) do update set owner_id = excluded.owner_id`, [srv, plot.prop_id, a]).catch(e => { throw Error('property: ' + e.message); });
  await db.query('update aotd.houses set property_id = null where character_id = $1', [a]);
  await db.query(`update aotd.recalls set ready_at = now() - interval '1 second' where character_id = $1`, [a]); await begin(); await age(6); r = await finish(); assert.deepEqual([r.zone, r.x, r.z], ['town', plot.x, plot.z], JSON.stringify(r));

  // ---- PvP: the movement row rules, and the walk goes on from where the horse stopped
  const b = await make(U[1], 'pvp', 'Bex', 'mosskin'), pth = (zone, x, z) => as(U[1], `select aotd.field_path($1, $2, $3, $4, true, null, '[]')`, [b, zone, x, z]);
  await db.query('update aotd.characters set gold = 50 where id = $1', [b]);
  const at = async (zone, x, z) => { await db.query(`insert into aotd.field_motion (id, zone, x, z, at_time, credit) values ($1, $2, $3, $4, clock_timestamp(), 3) on conflict (id) do update set zone = $2, x = $3, z = $4, at_time = clock_timestamp(), credit = 3`, [b, zone, x, z]); };
  const g0 = stableOf('gillshade_glen'); await at('gillshade_glen', 80, 0);
  await beat(U[1], b, 'gillshade_glen', ...g0.out); no(await ride(U[1], b, 'gillshade_glen', 'town'), /stand by the stable/, 'a PvP heartbeat moves nobody');
  await beat(U[1], b, 'the_endcap', 0, 0); no(await find(U[1], b, 'the_endcap'), /not there/, 'nor finds anything');
  await at('gillshade_glen', ...g0.out);
  await db.query(`insert into aotd.field_players (id, zone, entered_at, seen_at, combat_at) values ($1, 'gillshade_glen', now(), now(), clock_timestamp()) on conflict (id) do update set zone = excluded.zone, combat_at = excluded.combat_at`, [b]);
  no(await ride(U[1], b, 'gillshade_glen', 'town'), /fight/, 'out of a fight'); no(await as(U[1], 'select aotd.recall_begin($1)', [b]), /fight/, 'recall out of a fight');
  await db.query(`update aotd.field_players set combat_at = clock_timestamp() - interval '13 seconds' where id = $1`, [b]);
  await db.query(`insert into aotd.horse_paths (character_id, place) values ($1, 'puffcap_thicket')`, [b]);
  r = await ride(U[1], b, 'gillshade_glen', 'puffcap_thicket'); assert.ok(!r.ERR, r.ERR);
  assert.equal(await one('select zone from aotd.field_players where id = $1', [b]), null, 'nobody can strike a rider');
  let w = await pth('gillshade_glen', ...g0.out); assert.equal(w.ok, false, 'no walking on from where it set off');
  w = await pth('puffcap_thicket', r.x, r.z); assert.equal(w.ok, true, JSON.stringify(w)); w = await pth('puffcap_thicket', r.x - 1, r.z); assert.equal(w.ok, true, JSON.stringify(w));
  w = await pth('puffcap_thicket', r.x - 40, r.z); assert.equal(w.ok, false, 'no free metres');
  assert.ok(!(await as(U[1], 'select aotd.recall_begin($1)', [b])).ERR); await db.query(`update aotd.recalls set cast_at = cast_at - interval '6 seconds' where character_id = $1`, [b]);
  await db.query(`update aotd.field_players set combat_at = (select cast_at + interval '1 second' from aotd.recalls where character_id = $1) where id = $1`, [b]);
  no(await as(U[1], 'select aotd.recall_finish($1)', [b]), /hit/, 'struck while casting');
  await db.query(`update aotd.field_players set combat_at = null where id = $1`, [b]);
  r = await as(U[1], 'select aotd.recall_finish($1)', [b]); assert.ok(!r.ERR, r.ERR); w = await pth(r.zone, r.x, r.z); assert.equal(w.ok, true, 'the step home is accepted: ' + JSON.stringify(w));
  // an empty seat rides nowhere
  await db.query(`update aotd.presence set heartbeat_at = now() - interval '3 minutes' where user_id = $1`, [U[1]]); no(await ride(U[1], b, r.zone, 'town'), /rejoin/, 'a stale seat');
  // a quest done for somebody who lives there: been there
  await db.query(`insert into aotd.quest_progress (character_id, quest_id, state, times_completed) values ($1, 'q_highwaymen', 'done', 1) on conflict do nothing`, [a]); await db.exec(sql);
  assert.ok((await book(U[0], a)).places.includes('the_tollroad'), 'granted by the migration'); assert.ok((await book(U[0], a)).recall_left > 500, 'a second run keeps cooldowns');
  await db.close?.();
});

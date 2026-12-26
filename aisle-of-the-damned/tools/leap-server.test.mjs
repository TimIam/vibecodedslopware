// The server's word on leaps over cliffs (supabase/migrations/20261226040000_aotd_cliff_leaps.sql; all migrations in a throwaway
// PostgreSQL): aotd.leap_clear says what js/leap.js crosses() and the world's own surface say, aotd.field_path takes a bend
// [x, z, 1] for a leap and nothing else, and a path without one is judged as before.
// AOTD_PGLITE points to @electric-sql/pglite.   node tools/leap-server.test.mjs [zone ...]   (the zones compared at random)
import { randomUUID } from 'node:crypto'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { landOf } from '../js/land.js'; import { crosses, crossings, low, FAR } from '../js/leap.js'; import { FIELD_HALF } from '../js/scale.js';
import { LOWS_MIGRATION, MIGRATION, lowRows, worldRows, surface, BOX_MAX } from './gen-field-terrain.mjs';

const { PGlite } = await import(process.env.AOTD_PGLITE ? pathToFileURL(path.join(process.env.AOTD_PGLITE, 'dist', 'index.js')).href : '@electric-sql/pglite');
const db = new PGlite(), dir = path.dirname(MIGRATION), all = async (sql, ...a) => (await db.query(sql, a)).rows, one = async (sql, ...a) => Object.values((await all(sql, ...a))[0] || {})[0];
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`);
const files = fs.readdirSync(dir).filter(f => /^\d+_aotd_.*\.sql$/.test(f)).sort(), text = f => fs.readFileSync(path.join(dir, f), 'utf8').replaceAll('\r\n', '\n'), LEAPS = path.basename(LOWS_MIGRATION.file);
const pathFn = `aotd.field_path(uuid,text,float8,float8,boolean,text,jsonb,text)`, def = f => one(`select pg_get_functiondef('${f}'::regprocedure)`), acl = () => all(`select proname, proacl::text acl, prosecdef from pg_proc p join pg_namespace n on n.oid=pronamespace where nspname='aotd' order by 1,2`);
let before, grants;
for (const f of files) { if (f === LEAPS) { before = await def(pathFn); grants = (await acl()).find(r => r.proname === 'field_path'); } await db.exec(text(f)); }
const PASS = (...a) => console.log('PASS', ...a);

// 1. the table, who may touch what, and twice is once
const state = async () => JSON.stringify([await all('select * from aotd.cliff_low order by zone,x,z,hw,rot'), await acl(), await def(pathFn), await def('aotd.leap_clear(text,float8,float8,float8,float8)'), await all(`select relacl::text, relrowsecurity from pg_class where oid in ('aotd.cliff_low'::regclass,'aotd.terrain_box'::regclass) order by relname`), await one('select count(*)::int from aotd.terrain_box')]);
{
  const lows = lowRows(), was = await state(); assert.equal(await one('select count(*)::int from aotd.cliff_low'), lows.length); assert.ok(lows.every(r => r[3] <= BOX_MAX));
  await db.exec(text(LEAPS)); assert.equal(await state(), was, 'twice is once');
  assert.deepEqual((await acl()).find(r => r.proname === 'field_path'), grants, 'who may call field_path');
  const [a, b] = await all(`select relacl::text, relrowsecurity from pg_class where oid in ('aotd.cliff_low'::regclass,'aotd.terrain_box'::regclass)`); assert.deepEqual(a, b, 'locked like terrain_box');
  for (const role of ['anon', 'authenticated']) { assert.equal(await one(`select has_function_privilege($1,'aotd.leap_clear(text,float8,float8,float8,float8)','execute')`, role), false); assert.equal(await one(`select has_table_privilege($1,'aotd.cliff_low','select,insert,update,delete')`, role), false); }
  PASS(lows.length, 'low stretches; locked; the migration twice changes nothing');
}

// 2. leap_clear against the game's rule
let R = 77; const rnd = () => (R = (R * 1103515245 + 12345) % 2147483648) / 2147483648;
const rows = await worldRows(), noCliffs = { ...rows, boxes: rows.boxes.filter(r => !r[7]) }, made = new Map();
const zoneOf = id => { if (!made.has(id)) made.set(id, { id, L: landOf(id), S: surface(rows, id), O: surface(noCliffs, id) }); return made.get(id); };
const stands = (z, p) => z.S.walk(...p, ...p), ends = (z, a, b) => stands(z, a) && stands(z, b), open = (z, a, b) => ends(z, a, b) && z.O.walk(...a, ...b), js = (z, a, b) => crosses(z.L, ...a, ...b) && open(z, a, b);
const sql = async (z, list) => list.length ? (await all(`select aotd.leap_clear($1,a,b,c,d) ok from unnest($2::float8[],$3::float8[],$4::float8[],$5::float8[]) with ordinality u(a,b,c,d,n) order by n`, z.id, ...[0, 1].map(i => list.map(q => q[0][i])), ...[0, 1].map(i => list.map(q => q[1][i])))).map(r => r.ok) : [];
// a way over wall w: past the point u along it, at an angle, l metres long, k of them behind it
const over = (w, u, turn, l, k) => { const t = Math.PI / 2 - w.rot + turn, dx = Math.cos(t), dz = Math.sin(t), x = w.x + u * Math.cos(w.rot), z = w.z - u * Math.sin(w.rot); return [[x - dx * k, z - dz * k], [x + dx * (l - k), z + dz * (l - k)]]; };
const someWay = L => { const w = L.walls[Math.floor(rnd() * L.walls.length)], u = rnd() < 0.5 ? (rnd() * 2 - 1) * (w.hw + 1) : (rnd() < 0.5 ? -1 : 1) * (w.hw - rnd() * 0.9), l = rnd() < 0.1 ? 5.8 + rnd() * 0.5 : 2 + rnd() * 4; return over(w, u, (rnd() < 0.5 ? 0 : Math.PI) + (rnd() - 0.5) * (rnd() < 0.7 ? 1.2 : 3.1), l, l * (0.15 + rnd() * 0.7)); };
const ZS = process.argv.slice(2).length ? process.argv.slice(2) : ['furrowfield', 'puffcap_thicket', 'coldstore_peaks', 'ashen_outlet', 'markdown_mire', 'thornback_mesa'];
for (const id of ZS) {
  const z = zoneOf(id), list = Array.from({ length: 5000 }, () => someWay(z.L)), want = list.map(q => js(z, ...q)), t = performance.now(), got = await sql(z, list), ms = performance.now() - t;
  list.forEach((q, i) => assert.equal(got[i], want[i], `${id} ${JSON.stringify(q)}`)); const yes = want.filter(Boolean).length, tall = list.filter((q, i) => !want[i] && open(z, ...q) && Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) <= FAR && crossings(z.L.walls, ...q[0], ...q[1]).length).length;
  assert.ok(yes > 300 && tall > 100); PASS(`${id}: ${list.length} ways, the same word on every one (${yes} may, ${tall} refused for the cliff alone), ${(ms / list.length).toFixed(2)} ms each`);
}

// 3. up a tall cliff nowhere, least of all at its ends and where two boxes meet
{
  let n = 0, corner = 0; for (const id of ZS) { const z = zoneOf(id), list = [];
    for (const w of z.L.walls) for (const s of [-1, 1]) for (const back of [0.01, 0.1, 0.2, 0.3, 0.349, 0.36, 0.5]) for (const turn of [-0.9, -0.45, 0, 0.45, 0.9]) { const q = over(w, s * (w.hw - back), turn, 5.9, 2.9), c = crossings(z.L.walls, ...q[0], ...q[1]);
      if (!open(z, ...q) || !c.some(k => k.up && !low(z.L.lows, k.x, k.z)) || c.some(k => !k.up && !k.end)) continue; list.push(q); if (c.some(k => !k.up)) corner++; }
    (await sql(z, list)).forEach((ok, i) => assert.equal(ok, false, id + JSON.stringify(list[i]))); n += list.length; }
  // one that went up 3.5 m through the overlap before an end stopped counting as down
  for (const [id, a, b] of [['puffcap_thicket', [-50.096, 63.141], [-49.954, 69.045]]]) { const z = zoneOf(id), c = crossings(z.L.walls, ...a, ...b); assert.ok(open(z, a, b) && c.some(q => !q.up) && z.L.at(...b) - z.L.at(...a) > 2, 'still such a place'); assert.deepEqual(await sql(z, [[a, b]]), [false]); }
  // and one in a notch, truly down one box and up the next: whatever js/leap.js says of it, the server says too
  { const z = zoneOf('markdown_mire'), q = [[-171.169, -400.245], [-165.209, -400.142]]; assert.deepEqual(await sql(z, [q]), [js(z, ...q)]); }
  assert.ok(n > 2000); PASS(n + 1, 'ways up tall cliffs at their ends and joints refused,', corner + 1, 'of them over the end of another box the other way');
}

// 4. what the player sends
const user = randomUUID(); await one('insert into auth.users values ($1)', user); await one("select set_config('request.jwt.claim.sub',$1,false)", user); await db.exec('set role authenticated');
const { server } = await one("select aotd.join_server('pvp')"), id = (await one('select aotd.create_character($1,$2,$3,$4)', server.id, 'Alice', 'hearthfolk', 'bouncer')).character.id; await one('select aotd.heartbeat($1,null,null,null,null)', id); await db.exec('reset role');
const put = async (zone, [x, z], credit = 8) => { await all('update aotd.characters set zone=$1,pos_x=$2,pos_z=$3 where id=$4', zone, x, z, id); await all('delete from aotd.field_motion where id=$1', id); await all('insert into aotd.field_motion(id,zone,x,z,at_time,credit) values ($1,$2,$3,$4,clock_timestamp(),$5)', id, zone, x, z, credit); };
const send = async (zone, [x, z], bends, fn = 'field_path') => { await db.exec('set role authenticated'); try { return await one(`select aotd.${fn}($1,$2,$3,$4,true,null,$5::jsonb)`, id, zone, x, z, JSON.stringify(bends)); } finally { await db.exec('reset role'); } };
const where = async () => (await all('select c.zone, c.pos_x x, c.pos_z z, m.zone mz, m.x mx, m.z mz2, m.credit from aotd.characters c join aotd.field_motion m using (id) where id=$1', id))[0];
const yes = async (zone, a, bends, at, note) => { await put(zone, a); const r = await send(zone, at, bends); assert.equal(r.ok, true, `${note} ${JSON.stringify([zone, a, bends, at, r])}`); const w = await where(); assert.deepEqual([w.x, w.z, w.mx, w.mz2], [...at, ...at]); return w; };
const no = async (zone, a, bends, at, note, reason = 'terrain', credit = 8) => { await put(zone, a, credit); const was = await where(), r = await send(zone, at, bends); assert.equal(r.ok, false, `${note} ${JSON.stringify([zone, a, bends, at])}`); assert.equal(r.reason, reason, note); assert.deepEqual([r.zone, r.x, r.z], [zone, ...a]); assert.deepEqual(await where(), was, note + ': he is where he was'); };
const find = (z, n, ok, way = () => someWay(z.L)) => { const out = []; for (let i = 0; i < 400000 && out.length < n; i++) { const q = way(); if (ok(...q, crossings(z.L.walls, ...q[0], ...q[1]))) out.push(q); } assert.equal(out.length, n, 'found enough'); return out; };
const z = zoneOf('furrowfield'), F = z.id, len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), isLow = q => low(z.L.lows, q.x, q.z), rise = (a, b) => z.L.at(...b) - z.L.at(...a);
const down = find(z, 25, (a, b, c) => js(z, a, b) && c.every(q => !q.up) && rise(a, b) < -3), up = find(z, 25, (a, b, c) => js(z, a, b) && c.every(q => q.up) && rise(a, b) > 0.4), tall = find(z, 25, (a, b, c) => open(z, a, b) && len(a, b) <= FAR && c.length && c.every(q => q.up && !isLow(q)) && rise(a, b) > 3);
{
  await put(F, down[0][0]); await send(F, down[0][0], []); await all('update aotd.field_players set hp=57 where id=$1', id);
  const body = async () => { const p = (await all('select * from aotd.field_players where id=$1', id))[0], c = (await all('select * from aotd.characters where id=$1', id))[0]; assert.equal(p.hp, 57); for (const k of ['seen_at', 'entered_at', 'zone']) delete p[k]; for (const k of ['pos_x', 'pos_z', 'zone', 'last_seen']) delete c[k]; return { p, c }; }, was = await body();
  for (const [a, b] of [...down, ...up]) { const w = await yes(F, a, [[...b, 1]], b, 'a leap'); assert.ok(w.credit <= 8.5 - len(a, b), 'its metres count'); assert.deepEqual(await body(), was, 'as well as before'); }
  PASS(down.length, 'leaps down tall cliffs and', up.length, 'up low ones taken; health and all else untouched');
  for (const [a, b] of [...down, ...up, ...tall]) { await no(F, a, [b], b, 'the same as a walk'); await no(F, a, [], b, 'or as the last stretch'); }
  for (const [a, b] of tall) await no(F, a, [[...b, 1]], b, 'up a tall one');
  for (const [a, b] of find(z, 10, (a, b, c) => open(z, a, b) && len(a, b) > FAR && len(a, b) < 6.4 && c.length && c.every(q => !q.up))) await no(F, a, [[...b, 1]], b, 'over 6 m');
  for (const [a, b] of find(z, 10, (a, b, c) => open(z, a, b) && !c.length && len(a, b) > 1)) { await no(F, a, [[...b, 1]], b, 'a leap over nothing'); if (z.S.walk(...a, ...b)) await yes(F, a, [b], b, 'which is a walk'); }
  for (const [a, b] of find(z, 10, (a, b, c) => stands(z, a) && !stands(z, b) && crosses(z.L, ...a, ...b) && z.O.walk(...b, ...b))) await no(F, a, [[...b, 1]], b, 'down inside a cliff');
  // (things keep off the cliffs, so a real one in the way is rare: looked for in every zone compared; one is put there below)
  let real = 0; for (const o of ZS.map(zoneOf)) for (let i = 0; i < 40000 && real < 20; i++) { const [a, b] = someWay(o.L); if (crosses(o.L, ...a, ...b) && stands(o, a) && !o.O.walk(...a, ...b)) { await no(o.id, a, [[...b, 1]], b, 'into or through a tree or a house'); real++; } }
  const [a, b] = down[0], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (const bad of [[...b, 0], [...b, 2], [...b, -1], [...b, 1.5], [...b, '1'], [...b, true], [...b, null], [...b, [1]], [...b, {}], [...b, 1, 1], [...b, 1, null], [...b, null, 1], [b[0], 1], [b[0], '1', 1], { 0: b[0], 1: b[1], 2: 1 }]) await no(F, a, [bad], b, 'malformed ' + JSON.stringify(bad));
  const wall = crossings(z.L.walls, ...a, ...b)[0]; await no(F, a, [[wall.x, wall.z, 1], [...b, 1]], b, 'in two halves by way of the wall'); await no(F, a, [[wall.x, wall.z], [...b, 1]], b, 'on foot into it, then over');
  await no(F, a, [[...b, 1]], a, 'over and back on foot'); await no(F, a, [[...b, 1], [...a, 1]], a, 'down a tall one and up again');
  await no(F, a, [[...b, 1]], b, 'too far for the time he had', 'speed', len(a, b) - 1.5); { const [p, q] = up.find(([p, q]) => js(z, q, p) && len(p, q) > 4.1); await no(F, p, [[...q, 1], [...p, 1]], p, 'there and back: twice the metres', 'speed'); }
  await yes('town', [0, 10], [[1, 10]], [1, 10], 'on foot in the town'); await no('town', [0, 10], [[1, 10, 1]], [1, 10], 'a leap in the town');
  // things put in the way of a leap that was good, and an edge of the world with a cliff on it
  const put2 = async (sql, bads, goods = []) => { await db.exec('begin'); await db.exec(sql); for (const q of goods) await yes(F, q[0], [[...q[1], 1]], q[1], sql); for (const q of bads) await no(F, q[0], [[...q[1], 1]], q[1], sql, q[2]); await db.exec('rollback'); };
  const box = (x, zz, hw, hd, flag) => `insert into aotd.terrain_box(zone,x,z,hw,hd,rot,low,cliff) values ('${F}',${x},${zz},${hw},${hd},0,${flag === 'low'},${flag === 'cliff'});`;
  await put2(`insert into aotd.terrain(zone,x,z,r) values ('${F}',${m[0]},${m[1]},0.3)`, [down[0]]); await put2(box(...m, 0.3, 0.3), [down[0]]); await put2(box(...b, 0.5, 0.5), [down[0]]); await put2(box(...b, 0.5, 0.5, 'cliff'), [down[0]]); await put2(box(...m, 0.3, 0.3, 'low'), [], [down[0]]);
  const H = FIELD_HALF; await put2(`delete from aotd.terrain where zone='${F}'; delete from aotd.terrain_box where zone='${F}'; ${box(300, H - 2, 23.9, 1.1, 'cliff')}`, [[[300, H - 5], [300, H - 0.3]], [[300, H - 5], [300, H + 0.5], 'bounds']], []);
  // the longest wall and the longest row the table takes, crossed at their very ends: the range queries reach that far
  const bare = `delete from aotd.terrain where zone='${F}'; delete from aotd.terrain_box where zone='${F}'; ${box(0, 300, 23.9, 1.1, 'cliff')}`;
  await put2(`${bare} insert into aotd.cliff_low values ('${F}',0,300,24,0)`, [[[24.2, 298], [24.2, 302]]], [[[23.8, 298], [23.8, 302]], [[-23.8, 298], [-23.8, 302]]]); await put2(`${bare} insert into aotd.cliff_low values ('${F}',-0.6,300,24,0)`, [[[23.8, 298], [23.8, 302]]], [[[23.6, 298], [23.6, 302]]]); await put2(bare, [[[0, 298], [0, 302]]], [[[0, 302], [0, 298]]]);
  await assert.rejects(all(`insert into aotd.cliff_low values ('${F}',0,300,24.1,0)`), /check/);
  PASS('refused, and he stays where he was: a walk over a cliff, tall ones up, over 6 m, over nothing, into and through things, out of bounds, malformed, in halves, too fast', `(${real} into or through what really stands there)`);
}

// 5. who sends no leap is judged as before: the function of the day before beside the new one
{
  assert.ok(before && before !== await def(pathFn)); await db.exec(before.replace('aotd.field_path(', 'aotd.field_path_before(')); await db.exec('grant execute on function aotd.field_path_before(uuid,text,float8,float8,boolean,text,jsonb,text) to authenticated');
  let n = 0, ok = 0; for (let i = 0; i < 400; i++) {
    const [a] = someWay(z.L); if (!stands(z, a)) continue; const P = [a]; for (let k = 0; k < 1 + i % 4; k++) { const t = rnd() * 7, l = rnd() * 2.6, p = P.at(-1); P.push([p[0] + Math.cos(t) * l, p[1] + Math.sin(t) * l]); }
    const at = P.at(-1), bends = i % 40 === 7 ? [[...at, 5]] : P.slice(1, -1), out = []; for (const fn of ['field_path', 'field_path_before']) { await put(F, a); const r = await send(F, at, bends, fn), w = await where(); out.push([r, w.x, w.z, w.mx, w.mz2]); } assert.deepEqual(out[0], out[1]); n++; if (out[0][0].ok) ok++;
  }
  assert.ok(ok > 50 && n - ok > 50); await db.exec('drop function aotd.field_path_before(uuid,text,float8,float8,boolean,text,jsonb,text)'); PASS(n, 'paths without a leap: the same answer as before,', ok, 'taken');
}

// 6. what it costs with the whole world loaded: no table read from end to end
{
  await db.exec('begin'); const scans = () => all(`select relname, seq_scan::int seq, idx_scan::int idx from pg_stat_xact_user_tables where schemaname='aotd' and relname in ('terrain','terrain_box','cliff_low') order by 1`), was = await scans(), timed = async (n, f) => { const t = performance.now(); for (let i = 0; i < n; i++) await f(i); return ((performance.now() - t) / n).toFixed(2); };
  const ways = [...down, ...up, ...tall], a = await timed(300, i => sql(z, [ways[i % ways.length]])); let spent = 0; await timed(150, async i => { const [p, q] = ways[i % 50]; await put(F, p); const t = performance.now(); await send(F, q, [[...q, 1]]); spent += performance.now() - t; });
  const now = await scans(); await db.exec('rollback'); for (const [i, r] of now.entries()) { assert.equal(r.seq, was[i]?.seq ?? 0, r.relname + ' read whole'); assert.ok(r.idx > (was[i]?.idx ?? 0)); }
  PASS(`leap_clear ${a} ms, field_path with a leap ${(spent / 150).toFixed(2)} ms a call; by index only:`, now.map((r, i) => `${r.relname} ${r.idx - (was[i]?.idx ?? 0)}`).join(', '));
}
await db.close(); process.exit(0);

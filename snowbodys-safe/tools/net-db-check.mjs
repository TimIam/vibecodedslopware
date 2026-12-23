// Checks the matchmaker (supabase/migrations/20261222200000_snowbodys_safe.sql) on a real in-memory Postgres.
// Run: node snowbodys-safe/tools/net-db-check.mjs
// Needs @electric-sql/pglite: from node_modules, or SNOW_PGLITE=<path to the package folder>.
// PGlite has one connection, so the lock is checked by looking for it in pg_locks and in the source; docs/NET.md
// says how the race between real connections was run. Never touches the live database.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SQL_FILE = path.join(here, '../../supabase/migrations/20261222200000_snowbodys_safe.sql');
export async function openDb() {
  const dir = process.env.SNOW_PGLITE;
  let mod;
  try { mod = await import(dir ? pathToFileURL(path.join(dir, 'dist/index.js')).href : '@electric-sql/pglite'); }
  catch (e) { console.error('Cannot load @electric-sql/pglite. Run npm install, or set SNOW_PGLITE to the package folder.\n' + e.message); process.exit(2); }
  const db = new mod.PGlite();
  // what a Supabase project already has: the roles, and functions in public open to them by default
  await db.exec(`create role anon; create role authenticated; create role service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
  await db.exec(fs.readFileSync(SQL_FILE, 'utf8'));
  return db;
}

async function main() {
  const db = await openDb();
  let n = 0, bad = 0;
  const ok = (c, what) => { n++; if (!c) { bad++; console.log('  FAILED  ' + what); } else console.log('  ok      ' + what); };
  // a clock we can push
  await db.exec(`create table public.skew (s float8); insert into public.skew values (0);
    create or replace function snow.clock() returns timestamptz language sql volatile set search_path = '' as $$ select clock_timestamp() + make_interval(secs => (select s from public.skew)) $$;`);
  const wait = s => db.query('update public.skew set s = s + $1', [s]);
  let addr = null;
  const from = async a => { addr = a; await db.query(`select set_config('request.headers', $1, false)`, [a ? JSON.stringify({ 'cf-connecting-ip': a, 'x-forwarded-for': '9.9.9.9' }) : '']); };
  const uid = () => crypto.randomUUID();
  const call = async (sql, args) => (await db.query(sql, args)).rows[0].j;
  const enter = (id, o = {}) => call('select public.snow_enter($1,$2,$3,$4,$5,$6,$7,$8) as j', [id, o.name ?? 'Tester', o.look ?? 'kid', o.proto === undefined ? 1 : o.proto, o.priv ?? false, o.code ?? null, o.avoid ?? null, o.back ?? null]);
  const beat = (id, lost = null) => call('select public.snow_beat($1,$2) as j', [id, lost]);
  const leave = id => call('select public.snow_leave($1) as j', [id]);
  const reset = async () => { await db.exec('delete from snow.players; delete from snow.rooms; delete from snow.calls; update public.skew set s = s + 1000;'); await from(null); };
  const one = async sql => Object.values((await db.query(sql)).rows[0])[0];
  const beatAll = async ids => { for (const i of ids) await beat(i); };

  console.log('One room');
  const a = uid(), b = uid(), c = uid();
  let A = await enter(a, { name: 'Ann' }), B = await enter(b, { name: 'Bob' }), C = await enter(c);
  ok(A.room && A.room.host === A.me && A.rooms === 1, 'the first player opens a room and hosts it');
  ok(B.room.id === A.room.id && C.room.id === A.room.id && B.room.host === A.me, 'the next ones join them');
  ok(C.roster.length === 3 && C.roster[0].name === 'Ann' && C.roster[1].id === B.me, 'the roster is in order of arrival');
  const all = JSON.stringify([A, B, C]);
  ok(![a, b, c].some(x => all.includes(x)), 'no secret id in any answer');
  const again = await enter(b, { name: 'Bobby' });
  ok(again.room.id === B.room.id && again.me === B.me && again.roster.length === 3 && again.roster[1].name === 'Bobby', 'entering twice changes nothing but the name');
  const other = await enter(uid(), { proto: 2 });
  ok(other.room.id !== A.room.id && other.rooms === 2, 'another protocol version gets another room');
  await leave(a); B = await beat(b);
  ok(B.room.host === B.me && B.room.term === 2 && B.roster.length === 2, 'the host leaves: the longest seated takes over at once');
  ok((await beat(a)).error === 'gone', 'a beat after leaving says gone');
  await leave(b); await leave(c);
  ok(await one('select count(*)::int from snow.rooms') === 1, 'an empty room is removed');

  console.log('Host migration');
  await reset();
  const g = Array.from({ length: 6 }, uid), G = [];
  for (const i of g) { G.push(await enter(i)); }
  const H = G[0].me;
  for (let k = 0; k < 12; k++) { await wait(1); await beat(g[0]); await beatAll(g.slice(2)); var one1 = await beat(g[1], H); }
  ok(one1.room.host === H, 'one player with a bad line cannot depose the host, however long they complain');
  await beat(g[1], H); let r2 = await beat(g[2], H);
  ok(r2.room.host === H, 'two of five others are not enough');
  r2 = await beat(g[3], H);
  ok(r2.room.host === G[1].me, 'three of five are: the longest seated becomes host');
  ok((await beat(g[0])).room.host === G[1].me && (await beat(g[0])).roster.length === 6, 'the old host keeps a seat and learns of the new one');
  await beat(g[0], H); await beat(g[2], H); r2 = await beat(g[3], H);
  ok(r2.room.host === G[1].me, 'late complaints about the old host do nothing');
  await leave(g[1]); r2 = await beat(g[4]);
  ok(r2.room.host === G[2].me, 'a deposed host goes to the back of the line');
  // silence
  await beatAll(g.filter((_, k) => k !== 1)); await wait(5);
  r2 = await beat(g[3]); ok(r2.room.host === G[2].me, 'a host silent for 5 s that nobody misses stays');
  r2 = await beat(g[3], G[2].me);
  ok(r2.room.host !== G[2].me, 'silent for 5 s and missed by one: replaced');
  await beatAll([g[0], g[3], g[4], g[5]]); const h3 = (await beat(g[3])).room.host, hi = G.findIndex(x => x.me === h3);
  for (let k = 0; k < 13; k++) { await wait(1); for (const j of [0, 3, 4, 5]) if (j !== hi) await beat(g[j]); }
  const alive = [0, 3, 4, 5].find(j => j !== hi);
  ok((await beat(g[alive])).room.host !== h3, 'silent for 12 s: replaced without a complaint');
  await wait(5); await beatAll(g.filter((_, k) => k !== hi && [0, 3, 4, 5].includes(k)));
  ok((await beat(g[alive])).roster.every(p => p.id !== h3), 'and loses the seat after 17 s');
  await reset();
  const p = uid(), q = uid(), P = await enter(p), Q = await enter(q);
  ok((await beat(q, P.me)).room.host === P.me, 'two in a room: the guest alone cannot depose a host that calls');
  await wait(5);
  ok((await beat(q, P.me)).room.host === Q.me, 'but can once the host is silent');
  const back = await beat(p); ok(back.room.host === Q.me, 'the old host comes back as a guest');
  await beat(q, Q.me); ok((await beat(p)).room.host === P.me, 'a host can hand the room on by naming itself');
  await leave(q); await beat(p, P.me); ok((await beat(p)).room.host === P.me, 'unless there is nobody to take it');

  console.log('Private rooms');
  await reset();
  const s = uid(), S = await enter(s, { priv: true });
  ok(/^[A-HJKMNP-Z2-9]{5}$/.test(S.room.code) && S.room.private, 'a private room has a five-letter code (' + S.room.code + ')');
  ok((await enter(uid())).room.id !== S.room.id, 'strangers are not put in it');
  const friend = uid();
  ok((await enter(friend, { code: ' ' + S.room.code.toLowerCase().slice(0, 3) + '-' + S.room.code.slice(3) + ' ' })).room.id === S.room.id, 'a friend with a sloppily typed code is');
  ok((await enter(uid(), { code: 'ZZZZZ' })).error === 'no_room' && (await enter(uid(), { code: 'nonsense' })).error === 'no_room', 'unknown and malformed codes: no_room');
  ok((await enter(uid(), { code: S.room.code, proto: 9 })).error === 'version', 'an old tab is told so');
  for (let k = 0; k < 14; k++) await enter(uid(), { code: S.room.code });
  ok((await enter(uid(), { code: S.room.code })).error === 'room_full', 'the seventeenth friend: room_full');
  ok(await one('select max(c)::int from (select count(*) c from snow.players group by room) x') === 16, 'no room over 16');
  await wait(40);
  const re = await enter(uid(), { priv: true, code: S.room.code });
  ok(re.room.code === S.room.code && re.room.id !== S.room.id, 'after everyone dropped out, the same code can be opened again');

  console.log('200 players, 10 rooms');
  await reset();
  const many = Array.from({ length: 200 }, uid), R = [], t0 = performance.now();
  for (const i of many) R.push(await enter(i));
  const ms = (performance.now() - t0) / 200;
  ok(R.slice(0, 160).every(x => x.room) && R.slice(160).every(x => !x.room), '160 seated, 40 in the queue');
  ok(await one('select count(*)::int from snow.rooms') === 10 && await one('select min(c)::int from (select count(*) c from snow.players where room is not null group by room) x') === 16, 'ten rooms of exactly sixteen');
  ok(R[160].queue === 1 && R[199].queue === 40 && R[199].waiting === 40, 'queue places 1 to 40');
  const t1 = performance.now(); for (const i of many) await beat(i); const mb = (performance.now() - t1) / 200;
  ok(mb < 15, `a beat takes ${mb.toFixed(1)} ms with a full house (enter ${ms.toFixed(1)} ms)`);
  await leave(many[37]); let X = await beat(many[160]);
  ok(X.room && X.room.id === R[37].room.id, 'a seat frees: number 1 gets it');
  ok((await beat(many[161])).queue === 1 && (await beat(many[199])).queue === 39, 'everyone else moves up one');
  await leave(many[170]); ok((await beat(many[199])).queue === 38, 'someone gives up: those behind move up');
  X = await enter(many[161]); ok(X.queue === 1, 'entering again while waiting keeps the place');
  // no line to the room: avoid it, keep the place
  X = await enter(many[160], { avoid: [R[37].room.id] });
  ok(!X.room && X.queue === 1, 'cannot reach the room: back to the head of the queue, not the end');
  ok((await beat(many[161])).room?.id === R[37].room.id, 'and the seat goes to the next in line');
  const freed = 50; await leave(many[freed]);
  ok((await beat(many[160])).room?.id === R[freed].room.id, 'who avoids one room still gets the next free seat elsewhere');
  // whole room leaves; a private wish waits its turn for a room
  const pr = uid(); X = await enter(pr, { priv: true }); ok(!X.room && X.queue > 0, 'no room free: a private room waits in the same queue');
  const before = X.queue; await leave(many[1]); X = await beat(pr);
  ok(!X.room && X.queue === before - 1, 'a free public seat does not go to them but to the next public player');
  const room9 = R[159].room.id, gone = many.filter((_, k) => R[k]?.room?.id === room9); for (const i of gone) await leave(i);
  ok(await one('select count(*)::int from snow.rooms') === 10, 'a whole room leaves: still ten rooms at most');
  const left = many.filter((_, k) => ![37, 170, 50, 1].includes(k) && !gone.includes(many[k]));
  for (const i of left.slice(0, 120)) await leave(i);
  X = await beat(pr); ok(X.room?.private, 'when rooms free up they get theirs');
  await db.exec('delete from snow.calls');
  await wait(18); await beat(uid()); const w = await enter(uid());
  ok(w.rooms === 1 && w.waiting === 0 && await one('select count(*)::int from snow.players') === 1, 'everyone stops calling: all is cleaned up by the next caller');

  console.log('Coming back');
  await reset();
  const u = uid(), v = uid(), U = await enter(u); await enter(v); await enter(uid(), { proto: 3 });
  await wait(10); await beat(v); await wait(10); await beat(v);
  ok((await beat(u)).error === 'gone', 'out of touch for 20 s: gone');
  ok((await enter(u, { back: U.room.id })).room.id === U.room.id, 'and straight back into the same room');
  await wait(60); ok((await enter(u, { back: U.room.id })).room.id === U.room.id, 'even when it had to be rebuilt');
  ok((await enter(v, { back: U.room.id, avoid: [U.room.id] })).room.id !== U.room.id, 'but not when avoiding it');

  console.log('Random play: 4000 calls by 260 players');
  await reset();
  let seed = 7; const rnd = k => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % k; };
  const crowd = Array.from({ length: 260 }, uid), seen = new Map(); let over = 0, hostless = 0, jump = 0, odd = 0;
  for (let k = 0; k < 4000; k++) {
    const i = crowd[rnd(260)], m = rnd(20); let j;
    if (m < 9) { const st = seen.get(i); j = await beat(i, m === 0 && st?.room ? st.room.host : null); if (j.error === 'gone') j = await enter(i, { back: st?.room?.id }); }
    else if (m < 15) j = await enter(i, { priv: rnd(12) === 0, avoid: rnd(6) === 0 && seen.get(i)?.room ? [seen.get(i).room.id] : null });
    else if (m === 15) { await leave(i); seen.delete(i); }
    else { await wait(rnd(10) / 20); continue; }
    if (j) { seen.set(i, j); if (j.error) odd++; }
    const z = (await db.query(`select (select count(*)::int from snow.rooms) rooms,
      coalesce((select max(c)::int from (select count(*) c from snow.players where room is not null group by room) x), 0) most,
      (select count(*)::int from snow.rooms r where not exists (select 1 from snow.players p where p.pub = r.host and p.room = r.id)) nohost,
      (select count(*)::int from snow.players q where q.room is null and not q.want_private and q.avoid = '{}' and q.last_beat > snow.clock() - interval '8 seconds'
         and (exists (select 1 from snow.rooms r where not r.private and (select count(*) from snow.players p where p.room = r.id) < 16) or (select count(*) from snow.rooms) < 10)) idle`)).rows[0];
    if (z.rooms > 10 || z.most > 16) over++; if (z.nohost) hostless++; if (z.idle) jump++;
  }
  ok(!over, 'never more than 10 rooms or 16 in one'); ok(!hostless, 'never a room without a host in it'); ok(!jump, 'never someone waiting while a seat they could use is free'); ok(!odd, 'no unexpected refusals');

  console.log('Abuse');
  await reset();
  const e1 = await enter(uid(), { name: '  <img src=x onerror=alert(1)>\u202e\u0007   ', look: '../../etc/passwd<script>' });
  ok(!/[<>&\u202e\u0007]/.test(e1.roster[0].name) && e1.roster[0].name.length <= 16 && /^[a-z0-9-]{0,16}$/.test(e1.roster[0].look), 'names and looks are cut and cleaned: ' + JSON.stringify(e1.roster[0]));
  ok((await enter(uid(), { name: 'x'.repeat(5e6) })).roster.at(-1).name.length === 16, 'a five-megabyte name');
  ok((await enter(uid(), { name: '\u200b \t' })).roster.at(-1).name === 'Snowbody', 'an empty name becomes Snowbody');
  ok((await enter(uid(), { name: 'Zoë 雪だるま' })).roster.at(-1).name === 'Zoë 雪だるま', 'other alphabets are fine');
  ok((await enter(uid(), { avoid: Array.from({ length: 5000 }, uid) })).room && await one('select max(cardinality(avoid))::int from snow.players') === 8, 'a long list of rooms to avoid is cut to 8');
  ok((await enter(null)).error === 'bad_request' && (await enter(uid(), { proto: null })).error === 'bad_request' && (await enter(uid(), { proto: -4 })).error === 'bad_request', 'nonsense: bad_request');
  const sp = uid(); await enter(sp); let sl = 0; for (let k = 0; k < 60; k++) if ((await beat(sp)).error === 'slow_down') sl++;
  ok(sl === 21, 'more than 40 calls in ten seconds: slow_down'); await wait(10.5); ok(!(await beat(sp)).error, 'and fine again ten seconds later');
  await reset(); await from('203.0.113.7');
  let priv = 0; for (let k = 0; k < 6; k++) if ((await enter(uid(), { priv: true })).room) priv++;
  ok(priv === 3, 'one address can hold three private rooms, not ten');
  let seats = 3; for (let k = 0; k < 60; k++) if (!(await enter(uid())).error) seats++;
  ok(seats === 40, 'one address can hold 40 seats'); await from('203.0.113.8'); ok((await enter(uid())).room, 'the next address is not affected');
  ok(!(await one(`select coalesce(string_agg(addr, ''), '') || (select string_agg(k, '') from snow.calls) from snow.players`)).includes('203.0'), 'addresses are stored as hashes only');
  await reset(); await from('2001:db8:1:2::1'); await enter(uid()); await from('2001:db8:1:2:ffff::9'); await enter(uid());
  ok(await one('select count(distinct addr)::int from snow.players') === 1, 'an IPv6 home counts as one address');
  await from('not an address'); ok((await enter(uid())).room, 'a strange header does no harm');

  console.log('Doors');
  await reset(); await db.exec('set role anon');
  const no = async sql => { try { await db.query(sql); return false; } catch (e) { return /permission denied/.test(e.message); } };
  ok(!(await enter(uid())).error, 'anon may call snow_enter');
  ok(await no('select * from snow.players') && await no('select * from snow.rooms') && await no('select snow.clock()') && await no(`select snow.tidy(now())`) && await no(`select nextval('snow.line')`), 'and reach nothing in schema snow');
  ok((await call('select public.snow_status() as j')).players === 1, 'snow_status counts');
  await db.exec('reset role; set role authenticated'); ok(await no(`select public.snow_status()`), 'other roles may not even call'); await db.exec('reset role');
  const fns = (await db.query(`select p.proname, n.nspname, p.prosecdef, p.proconfig::text cfg, prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'snow' or p.proname like 'snow\\_%'`)).rows;
  ok(fns.length >= 12 && fns.every(f => /search_path=/.test(f.cfg || '')), 'every function pins search_path');
  ok(fns.filter(f => f.prosecdef).map(f => f.proname).sort().join() === 'snow_beat,snow_enter,snow_leave,snow_status', 'only the four public ones are security definer');
  ok(['snow_enter', 'snow_beat', 'snow_leave'].every(k => /^\s*(declare[\s\S]*?)?begin\s+no := snow\.door\(p_id\);/.test(fns.find(f => f.proname === k).prosrc)), 'each of them starts at the door');
  ok(/begin\s+perform pg_advisory_xact_lock/.test(fns.find(f => f.proname === 'door').prosrc), 'where the lock comes first');
  await db.transaction(async tx => { await tx.query('select public.snow_beat($1)', [uid()]); ok((await tx.query(`select count(*)::int c from pg_locks where locktype = 'advisory' and granted`)).rows[0].c === 1, 'and is held to the end of the call'); });
  const rls = await one(`select bool_and(relrowsecurity) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'snow' and c.relkind = 'r'`); ok(rls, 'row level security on every table');
  await db.exec(fs.readFileSync(SQL_FILE, 'utf8')); ok(true, 'the migration can run twice');

  console.log(bad ? `\n${bad} of ${n} FAILED` : `\nAll ${n} checks passed.`);
  await db.close(); process.exit(bad ? 1 : 0);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

// Plays js/net.js in real Chrome pages: seats, lines, messages, host changes, bad lines, the queue.
//   node snowbodys-safe/tools/net-check.mjs            one browser profile, BroadcastChannel (needs the dev server on :3344)
//   ... --net     the real Supabase Realtime and STUN, but the matchmaker SQL in PGlite here (see net-db-check.mjs)
//   ... --live    everything real, matchmaker included (NET owner and lead only: it takes seats in the real rooms)
// SNOW_URL changes the address of the site.
import { chromium } from 'playwright-core';

const mode = process.argv.includes('--live') ? 'live' : process.argv.includes('--net') ? 'net' : 'local';
const SITE = process.env.SNOW_URL || 'http://localhost:3344', PAGE = SITE + '/snowbodys-safe/__net-check';
const launch = () => chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let n = 0, bad = 0;
const ok = (c, what) => { n++; if (!c) bad++; console.log((c ? '  ok      ' : '  FAILED  ') + what); };
const head = s => console.log(s);

let db = null, chain = Promise.resolve(), sigs = 0;
if (mode === 'net') db = await (await import('./net-db-check.mjs')).openDb();
async function sql(fn, a) {
  const keys = Object.keys(a);
  const q = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}${k === 'p_avoid' ? '::uuid[]' : ''}`).join(', ')}) as j`;
  const run = chain.then(() => db.query(q, keys.map(k => a[k]))); chain = run.catch(() => { });
  return (await run).rows[0].j;
}

async function context(browser) {
  const c = await browser.newContext();
  await c.route('**/__net-check', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>net</title>' }));
  if (mode !== 'local') await c.route('**/realtime/v1/api/broadcast', r => { sigs++; return r.continue(); });
  if (db) await c.route('**/rest/v1/rpc/*', async r => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    try { await r.fulfill({ json: await sql(r.request().url().split('/').pop(), r.request().postDataJSON()), headers: { 'access-control-allow-origin': '*' } }); }
    catch (e) { console.log('sql', e.message); await r.fulfill({ status: 400, body: e.message }).catch(() => { }); }
  });
  return c;
}
async function player(ctx, opts = {}, init) {
  const p = await ctx.newPage();
  p.on('pageerror', e => { bad++; console.log('  PAGE ERROR', e.message); });
  if (process.env.SNOW_LOG) p.on('console', m => console.log('   ', opts.name, m.text()));
  if (init) await p.addInitScript(init);
  await p.goto(PAGE);
  await p.evaluate(async o => {
    const m = await import('/snowbodys-safe/js/net.js');
    window.log = []; window.msgs = [];
    window.start = o => {
      const net = window.net = m.createNet(o);
      for (const k of ['state', 'queue', 'room', 'roster', 'host', 'open', 'close', 'error']) net.on(k, (...a) => log.push([Math.round(performance.now()), k, ...structuredClone(a)]));
      net.on('message', (id, ch, d) => msgs.push([id, ch, typeof d === 'string' ? d : [...new Uint8Array(d)]]));
    };
    window.ticker = m.ticker; start(o);
  }, { local: mode === 'local', look: 'kid', ...opts });
  return p;
}
const until = async (p, f, arg, ms = 15000) => { const t = Date.now(); try { await p.waitForFunction(f, arg, { timeout: ms, polling: 50 }); return Date.now() - t; } catch (e) { console.log('  waited', Date.now() - t, 'ms:', e.message.split('\n')[0], JSON.stringify(await p.evaluate(() => log.slice(-14)).catch(() => 'page closed'))); return Infinity; } };
const get = (p, f, arg) => p.evaluate(f, arg);
const online = p => until(p, () => net.state === 'online' && net.room);
const id = p => get(p, () => net.id);
// everyone in one room, one host, a line from each guest to it
async function whole(ps, ms = 15000) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    const v = await Promise.all(ps.map(p => get(p, () => ({ id: net.id, room: net.room?.id, host: net.hostId, st: net.state, links: net.links(), roster: net.roster.length }))));
    const h = v.find(x => x.id === x.host);
    if (h && v.every(x => x.room === h.room && x.host === h.id && x.st === 'online') && h.links.length === ps.length - 1 && v.every(x => x === h || (x.links.length === 1 && x.links[0] === h.id))) return Date.now() - t;
    await sleep(50);
  }
  console.log(JSON.stringify(await Promise.all(ps.map(p => get(p, () => [net.id, net.state, net.hostId, net.links(), log.slice(-6)])))));
  return Infinity;
}
const hostOf = async ps => { for (const p of ps) if (await get(p, () => net.isHost)) return p; };

const b1 = await launch(), c1 = await context(b1);
let b2 = b1, c2 = c1;
if (mode !== 'local') { b2 = await launch(); c2 = await context(b2); }      // a second computer, nearly
try {
  head(`Four players (${mode})`);
  const A = await player(c1, { name: 'Ann' }); await online(A);
  const t0 = Date.now(), B = await player(c1, { name: 'Bob' }), C = await player(c1, { name: 'Cat' }), D = await player(c2, { name: 'Dee', look: 'yeti' });
  const four = [A, B, C, D];
  ok(await whole(four) < 1e9, `one room, everyone has a line to the host (${Date.now() - t0} ms from opening three pages)`);
  ok(await until(A, () => net.isHost && net.roster.length === 4, null, 7000) < 1e9 && await until(D, () => net.roster.length === 4 && net.roster[3].look === 'yeti', null, 7000) < 1e9, 'roster of four');
  const seq = await get(B, () => log.map(e => e[1] === 'state' ? e[2] : e[1]));
  ok(seq.slice(0, 6).join() === 'room,roster,linking,host,online,open', 'events in order: ' + seq.join(' '));
  await get(B, () => { const u = new Uint8Array(60000).map((_, i) => i); net.sendTo(net.hostId, 'r', u); for (let i = 0; i < 200; i++) net.sendTo(net.hostId, 'r', 'n' + i); net.sendTo(net.hostId, 'u', new Uint8Array([7, 8, 9]).buffer); });
  ok(await until(A, () => msgs.length >= 202) < 1e9, 'a guest reaches the host');
  const bid = await id(B);
  ok(await get(A, bid => { const r = msgs.filter(m => m[1] === 'r'), u = msgs.filter(m => m[1] === 'u'); return r[0][2].length === 60000 && r[0][2][300] === 44 && r.slice(1).every((m, i) => m[2] === 'n' + i) && u[0][2].join() === '7,8,9' && msgs.every(m => m[0] === bid); }, bid), 'binary and text, in order, from the right player');
  const cid = await id(C); await get(A, x => net.broadcast('r', 'hello', x), cid); await sleep(400);
  ok(await get(B, () => msgs.some(m => m[2] === 'hello' && m[0] === net.hostId)) && await get(D, () => msgs.some(m => m[2] === 'hello')) && !await get(C, () => msgs.length), 'broadcast reaches all but the one left out');
  ok(await until(B, () => net.rtt(net.hostId) !== null) < 1e9, `round trip ${await get(B, () => net.rtt(net.hostId)?.toFixed(1))} ms`);

  head('Hidden tab');
  await A.bringToFront(); await B.bringToFront();
  const tick = await get(A, () => new Promise(r => { let k = 0; const t = performance.now(), stop = ticker(16, () => { if (++k === 120) { stop(); r({ hidden: document.hidden, ms: performance.now() - t }); } }); }));
  ok(tick.ms < 5000, `ticker keeps its pace (120 ticks of 16 ms in ${Math.round(tick.ms)} ms, hidden: ${tick.hidden})`);
  await get(A, () => { const t = performance.now(); while (performance.now() - t < 6000); }); await sleep(1500);
  ok(await get(A, () => net.isHost) && await get(B, () => net.state === 'online' && !log.some(e => e[1] === 'close')), 'a host stuck for 6 s loading a level is not dropped');

  head('The host leaves');
  let gone = await hostOf(four), rest = four.filter(p => p !== gone), t = Date.now();
  await get(gone, () => net.leave()); let ms = await whole(rest);
  ok(ms < 5000, `politely: everyone on the new host after ${Date.now() - t} ms`);
  ok(await get(rest[0], () => { const e = log.map(x => x[1]); return e.lastIndexOf('close') < e.lastIndexOf('host'); }), "'close' of the old host comes before the new 'host'");
  await get(gone, o => { log.length = 0; start(o); }, { local: mode === 'local', name: 'Ann2' }); ok(await whole(four) < 1e9, 'and comes back as a guest');
  gone = await hostOf(four); rest = four.filter(p => p !== gone); t = Date.now();
  await gone.close(); ok(await whole(rest) < 5000, `closing the tab: ${Date.now() - t} ms`);
  let three = rest;
  // resign
  const h1 = await hostOf(three); await get(h1, () => net.resign()); await until(h1, () => !net.isHost, null, 5000);
  ok(await whole(three) < 8000 && !await get(h1, () => net.isHost), 'a host can hand the room on');

  if (mode !== 'local') {
    head('The host computer dies');
    // make the one in the second browser host, then kill that browser
    for (let k = 0; k < 6 && !await get(D, () => net.isHost); k++) { const h = await hostOf(three); await get(h, () => net.resign()); await until(h, () => !net.isHost, null, 5000); await whole(three); }
    ok(await get(D, () => net.isHost), '(the player in the other browser hosts)');
    const { execSync } = await import('node:child_process');
    const kids = JSON.parse(execSync(`powershell -NoProfile -Command "@(Get-CimInstance Win32_Process -Filter \\"ParentProcessId=${process.pid} and Name='chrome.exe'\\" | Sort-Object CreationDate | ForEach-Object ProcessId) | ConvertTo-Json -Compress"`).toString() || '[]');
    const pid = [].concat(kids)[1];
    if (pid) {
      execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' }); t = Date.now(); three = three.filter(p => p !== D);
      const w = await whole(three); ok(w < 6500, `no goodbye at all: ${Date.now() - t} ms (${w} ms after the kill took effect)`);
    } else ok(false, 'could not find the second browser process');
  }

  head('Private rooms');
  const P = await player(c1, { name: 'Pia', private: true }); await online(P);
  const code = await get(P, () => net.room.code);
  ok(/^[A-Z2-9]{5}$/.test(code) && await get(P, () => net.isHost && net.room.private), 'opened: ' + code);
  const Q = await player(c1, { name: 'Quo', code: ' ' + code.toLowerCase() }); ok(await whole([P, Q]) < 1e9, 'a friend joins by code');
  const R = await player(c1, { name: 'Rob', code: 'ZZZZZ' });
  ok(await until(R, () => net.state === 'closed') < 1e9 && (await get(R, () => log.find(e => e[1] === 'error')[2])).code === 'no_room', 'a wrong code: no_room, and closed');
  await R.close();

  head('No line to the host');
  // a browser whose connection attempts lead nowhere: no addresses go out, none are taken in
  const broken = () => { const X = RTCPeerConnection.prototype, set = X.setRemoteDescription; X.addIceCandidate = async () => { }; X.setRemoteDescription = function (d) { return set.call(this, { type: d.type, sdp: d.sdp.replace(/^a=candidate.*\r\n/gm, '') }); };
    const lp = Object.getOwnPropertyDescriptor(X, 'localDescription'); Object.defineProperty(X, 'localDescription', { get() { const d = lp.get.call(this); return d && { type: d.type, sdp: d.sdp.replace(/^a=candidate.*\r\n/gm, '') }; } });
    X.addEventListener = function () { }; Object.defineProperty(X, 'onicecandidate', { set() { } }); };
  const N = await player(c1, { name: 'Nat' }, broken); const first = await until(N, () => net.room) && await get(N, () => net.room.id);
  t = Date.now(); const w = await until(N, f => net.state === 'online' && net.room.id !== f, first, 25000);
  ok(w > 8000 && w < 17000 && await get(N, () => net.isHost), `gives up after ${Math.round(w / 1000)} s and gets another room of its own`);
  ok(await get(await hostOf(three), () => net.isHost), 'the host it complained about still hosts');
  await N.close();
  const M = await player(c1, { name: 'Mo', code }, broken);
  ok(await until(M, () => net.state === 'closed', null, 40000) < 1e9 && await get(M, () => log.find(e => e[1] === 'error')[2].code) === 'no_line', "a friend's room: tries twice, then says no_line");
  await M.close();

  if (mode === 'local') {
    head('Out of touch');
    const G = await player(c1, { name: 'Gus' }); await whole([...three, G]);
    const before = await get(G, () => net.room.id);
    await get(G, () => navigator.locks.request('snow-net-local', () => { const d = JSON.parse(localStorage['snow-net-local']); d.players = d.players.filter(p => p.pub !== net.id); localStorage['snow-net-local'] = JSON.stringify(d); }));
    await sleep(6500);
    // He has a new id now. A line under the old one is worth nothing: the host has given that seat away.
    ok(await get(G, b => net.room?.id === b, before) && await whole([...three, G], 8000) < 1e9, 'the matchmaker forgot a player: same room, and a new line to the host under the new id');
    await G.close();

    head('Full house');
    for (const p of [...three, P, Q]) await get(p, () => net.leave());
    await get(P, () => { const d = { line: 9999, players: [], rooms: [] }, far = Date.now() + 1e8; for (let r = 0; r < 10; r++) { const id = crypto.randomUUID(); d.rooms.push({ id, code: null, private: false, proto: 1, host: `h${r}_0`, since: far, term: 1 }); for (let k = 0; k < 16; k++) d.players.push({ id: `x${r}_${k}`, pub: `h${r}_${k}`, name: 'x', look: 'kid', beat: far, room: id, proto: 1, queued: r * 16 + k, place: r * 16 + k, avoid: [] }); } localStorage['snow-net-local'] = JSON.stringify(d); });
    const X = await player(c1, { name: 'Xi' }); await until(X, () => net.queue); const Y = await player(c1, { name: 'Yo' });
    ok(await until(Y, () => net.queue?.place === 2) < 1e9 && await get(X, () => net.queue.place === 1 && net.queue.rooms === 10 && net.state === 'queue'), 'ten full rooms: queue places 1 and 2');
    await get(P, () => navigator.locks.request('snow-net-local', () => { const d = JSON.parse(localStorage['snow-net-local']); d.players = d.players.filter(p => p.room !== d.rooms[3].id); localStorage['snow-net-local'] = JSON.stringify(d); }));
    ok(await whole([X, Y]) < 12000, 'a room empties: both get in, and meet'); await X.close(); await Y.close();

    head('Sixteen, and the host closes the tab');
    await get(P, () => localStorage.removeItem('snow-net-local'));
    const all = []; for (let k = 0; k < 16; k++) all.push(await player(c1, { name: 'P' + k }));
    ok(await whole(all, 30000) < 1e9, 'fifteen lines to one host');
    const h = await hostOf(all); t = Date.now(); await h.close();
    ok(await whole(all.filter(p => p !== h), 20000) < 5500, `fourteen lines to the next one after ${Date.now() - t} ms`);
  } else console.log(`  (${sigs} signalling messages in all)`);
} catch (e) { bad++; console.log('  CRASHED', e); }
await Promise.race([Promise.all([b1.close(), b2 !== b1 && b2.close()]), sleep(5000)]).catch(() => { });
await db?.close();
console.log(bad ? `\n${bad} FAILED` : `\nAll ${n} checks passed.`);
process.exit(bad ? 1 : 0);

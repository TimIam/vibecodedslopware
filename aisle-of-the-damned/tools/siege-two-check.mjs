#!/usr/bin/env node
// Two players at one keep, in two browsers on the real migrations (docs/SIEGE.md): through the portal, the gate one breaks is open for
// the other, the database says who holds it, and the way down opens for the holders only.
//   [RULES=pvp] node tools/siege-two-check.mjs [--shots <dir>] [--headed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from './multiplayer-local.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2);
const shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const sim = await start(), errors = []; let ok = 0, bad = 0;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); };
// the graphics card by default: three pages drawn in software take minutes (--soft for a machine without one)
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed'), args: [...(args.includes('--soft') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
const t0 = Date.now(), rules = process.env.RULES || 'pve';
async function join(name, cls, race, flags = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  await sim.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(origin + '/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1' + flags, { waitUntil: 'domcontentloaded' });
  const broken = new Promise((_, no) => page.once('pageerror', e => no(Error(name + ' cannot start: ' + e.message)))); broken.catch(() => {});
  await Promise.race([broken, page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 })]);
  await page.evaluate(async s => { const A = window.__ad; await A.newChar({ ...s, ruleset: s.rules }); A.closeModals?.(); }, { name, cls, race, rules });
  const id = await page.evaluate(() => window.__ad.net.selfId());
  return { name, page, id };
}
const until = async (p, f, arg, what, ms = 30000) => { let r = true; try { await p.page.waitForFunction(f, arg, { timeout: ms, polling: 150 }); } catch { r = false; } check(r, what); if (!r) console.log('       ' + p.name + ' log:', await p.page.evaluate(() => window.__ad.G.log.slice(-6).map(l => l.msg))); return r; };
const shot = async (p, n) => { if (shots) { await p.page.waitForTimeout(1500); await p.page.screenshot({ path: path.join(shots, n + '.png') }); } };

const K = 'siege_greens', sql = (q, a = []) => sim.db.query(q, a), pvp = rules === 'pvp';
const keep = async (k = K) => (await sql('select * from aotd.siege_keeps where keep = $1', [k])).rows[0];
try {
  const A = await join('Ann Lee', 'bouncer', 'mosskin'), B = await join('Bob', 'butcher', 'hearthfolk');
  for (const p of [A, B]) { await sql('update aotd.characters set level = 25 where id = $1', [p.id]); await p.page.evaluate(() => window.__ad.setLevel(25)); }
  // put both somewhere, for the server and for the page: a test's shortcut for the walk
  const put = async (p, zone, x, z) => {
    for (let i = 0; pvp && i < 40 && !(await sql('select 1 from aotd.field_motion where id = $1', [p.id])).rows.length; i++) await p.page.waitForTimeout(250);
    if (pvp) await sql('update aotd.field_motion set zone = $2, x = $3, z = $4, at_time = clock_timestamp() where id = $1', [p.id, zone, x, z]);
    await sql('update aotd.characters set zone = $2, pos_x = $3, pos_z = $4 where id = $1', [p.id, zone, x, z]);
    await p.page.evaluate(({ zone, x, z }) => { const A = window.__ad, G = A.G; if (G.zoneId !== zone) A.teleport('field', { zone }); A.teleport({ x, z }); for (const e of G.world.ents) if (e.kind === 'monster' && !e.siegeDoor && !e.siegeLord) { e.alive = false; e.despawn = true; } if (G.stream) G.stream.update = () => {}; A.closeModals(); G.popup = null; }, { zone, x, z });
  };
  const door = await A.page.evaluate(async () => { const S = await import('./js/siege/siege.js'); return S.understockDoor(); });
  for (const p of [A, B]) { await put(p, door.zone, door.x, door.z); await p.page.waitForTimeout(1200); }
  check(await A.page.evaluate(() => window.__ad.net.isOnline()), 'both play online');
  const shut = await A.page.evaluate(async () => window.__ad.G.siege.travel('siege_depths')); check(!shut.ok, 'the way down is shut: ' + shut.reason);
  for (const p of [A, B]) { const r = await p.page.evaluate(async k => { const r = await window.__ad.G.siege.travel(k); return { ...r, zone: window.__ad.G.zoneId }; }, K); check(r.ok && r.zone === K, p.name + ' goes through the portal ' + JSON.stringify(r)); }
  const plan = await A.page.evaluate(() => { const k = window.__ad.G.siege.plan, d = k.doors.gate; return { gx: d.x + Math.sin(k.rot) * 2.6, gz: d.z + Math.cos(k.rot) * 2.6, bx: d.x + Math.sin(k.rot) * 6, bz: d.z + Math.cos(k.rot) * 6, fx: k.flag.x + 1, fz: k.flag.z }; });
  await put(A, K, plan.gx, plan.gz); await put(B, K, plan.bx, plan.bz);
  await until(A, id => window.__ad.G.others.some(q => q.id === id), B.id, 'they see each other before the gate');
  await until(A, () => !!window.__ad.G.siege.foes().gate, null, 'the gate is there');
  await A.page.evaluate(() => { const G = window.__ad.G; window.hit = setInterval(() => { G.hero.hp = G.hero.maxHp; if (!G.target?.siegeDoor) G.siege.attackDoor('gate'); }, 300); });
  let hp0 = (await keep())?.gate_hp ?? 120000; await A.page.waitForTimeout(6000); let k = await keep();
  check(k && k.gate_hp < 120000, 'the database counts the blows on the gate: ' + k?.gate_hp); check(k && 120000 - k.gate_hp <= 9000 * 9, 'and no more than it allows');
  await shot(A, 'two-gate');
  await sql('update aotd.siege_keeps set gate_hp = 60 where keep = $1', [K]);
  await until(B, k => window.__ad.G.siege.state.keeps[k].doors.gate.hp <= 0, K, 'the gate falls, and Bob, who never touched it, sees it down');
  await A.page.evaluate(() => { clearInterval(window.hit); window.__ad.G.target = null; });
  const early = await B.page.evaluate(async k => { const { siegeNet } = await import('./js/siege/net.js'); const r = await siegeNet(window.__ad.net).take(k); return { ok: r.ok, reason: r.reason || r.error }; }, K);
  check(!early.ok, 'Bob cannot claim it before the lord falls: ' + early.reason);
  await sql("update aotd.siege_keeps set inner_hp = 0, lord_hp = 0, lord_fell = now() - interval '1 minute', touched = now() where keep = $1", [K]);
  if (pvp) {
    const bare = await B.page.evaluate(async k => { const { siegeNet } = await import('./js/siege/net.js'); return (await siegeNet(window.__ad.net).take(k)).reason; }, K); check(bare === 'syndicate', 'nobody without a syndicate takes a keep: ' + bare);
    await sql('update aotd.characters set gold = 50000 where id = $1', [B.id]); await B.page.evaluate(async () => { const G = window.__ad.G; await G.syncServer(); await G.social.found('Night Crew', 'NITE'); });
    await until(B, () => !!window.__ad.G.social.syndicate, null, 'Bob founds a syndicate');
    const f = await B.page.evaluate(() => window.__ad.G.siege.setFlag({ a: 5, b: 4, pattern: 3, emblem: 10 })); check(f.ok, 'and draws its flag');
  }
  await until(B, k => window.__ad.G.siege.state.keeps[k].lord.hp <= 0, K, 'the lord is down for both');
  await put(B, K, plan.fx, plan.fz); await B.page.waitForTimeout(1500);
  await B.page.evaluate(() => { const G = window.__ad.G; window.calm = setInterval(() => { for (const e of G.world.ents) if (e.kind === 'monster' && e.alive) { e.alive = false; e.despawn = true; } }, 100); G.siege.take(); });
  if (pvp) {
    await until(A, k => window.__ad.G.siege.state.keeps[k].owner?.name === 'Night Crew', K, 'Bob holds the flag, and Ann sees whose keep it is', 25000);
    const seen = await A.page.evaluate(k => ({ flag: window.__ad.G.siege.state.keeps[k].owner.flag, bonus: window.__ad.G.siege.bonus().keeps }), K);
    check(seen.flag?.emblem === 10 && seen.flag.a === 5, 'under the flag Bob drew'); check(seen.bonus === 0, 'and she gets nothing from it'); check(await B.page.evaluate(() => window.__ad.G.siege.bonus().keeps) === 1, 'Bob does'); await shot(A, 'two-pvp');
    const late = await A.page.evaluate(async k => { const { siegeNet } = await import('./js/siege/net.js'); const r = await siegeNet(window.__ad.net).hit(k, 'gate', 500); return r.reason; }, K); check(late === 'locked', 'nobody can attack it yet: ' + late);
    await sql("update aotd.siege_keeps set lock_until = now() - interval '1 second' where keep = $1", [K]);
    const war = await A.page.evaluate(async k => { const { siegeNet } = await import('./js/siege/net.js'); const r = await siegeNet(window.__ad.net).hit(k, 'gate', 500); return { ok: r.ok, reason: r.reason || r.error }; }, K); check(war.ok, 'and when the lock is over she can ' + JSON.stringify(war));
  }
  if (!pvp) {
    await until(A, k => window.__ad.G.siege.state.keeps[k].owner?.kind === 'players', K, 'Bob holds the flag, and the keep is the players\' for Ann too', 25000);
    k = await keep(); check(k.owner_kind === 'players' && k.lock_until > new Date(), 'the database says so, and locks it');
    await until(A, () => window.__ad.G.siege.bonus().keeps === 1 && window.__ad.G.hero.auras.some(a => a.key === 'siege_bonus'), null, 'Ann has the bonus as well'); await shot(B, 'two-taken');
    await sql("insert into aotd.siege_keeps (server_id, keep, gate_hp, inner_hp, lord_hp) select $1, z, 1000, 1000, 1000 from unnest(aotd.siege_zones()) z on conflict do nothing", [k.server_id]);
    await sql("update aotd.siege_keeps set owner_kind = 'players', gate_hp = 60000, inner_hp = 60000, lord_hp = 1000, lock_until = now() + interval '10 minutes', raid_at = null, raid_until = null, next_raid = now() + interval '1 hour' where server_id = $1", [k.server_id]);
    const home = await A.page.evaluate(() => { const p = window.__ad.G.siege.portal(); return { x: p.x + Math.sin(p.rot || 0) * 5, z: p.z + Math.cos(p.rot || 0) * 5 }; });
    await put(A, K, home.x, home.z); await A.page.waitForTimeout(6500);
    const down = await A.page.evaluate(async () => { const r = await window.__ad.G.siege.travel('siege_depths'); return { ...r, zone: window.__ad.G.zoneId }; }); check(down.ok && down.zone === 'siege_depths', 'with all four held Ann goes down ' + JSON.stringify(down)); await shot(A, 'two-depths');
    check((await sql('select 1 from aotd.siege_entry where character_id = $1', [A.id])).rows.length === 1, 'and the database let her in');
    // a warband on the server
    await sql("update aotd.siege_keeps set raid_at = null, next_raid = now() where keep = $1", [K]);
    await until(B, k => !!window.__ad.G.siege.state.keeps[k].raid, K, 'a warband of the server\'s gathers against the keep Bob is in', 20000);
  }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log('siege two check: ' + ok + ' passed, ' + bad + ' failed');
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

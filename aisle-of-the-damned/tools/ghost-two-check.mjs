#!/usr/bin/env node
// Two players in two browsers on the real migrations, on a PvP server: one dies on open ground, and the ghost flies back to its body
// without the server pulling it anywhere, seen by the other as a ghost and out of reach, then comes alive and can be attacked again.
//   AOTD_PGLITE=... node tools/ghost-two-check.mjs [--shots <dir>] [--headed]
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
const t0 = Date.now(), rules = 'pvp';
async function join(name, cls, race, flags = '') {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  await sim.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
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

const Z = process.env.ZONE || 'millbrook_downs';
try {
  const A = await join('Ann Lee', 'mender', 'mosskin'), B = await join('Bob', 'butcher', 'hearthfolk');
  const at = await A.page.evaluate(z => { window.__ad.teleport('field', { zone: z }); const w = window.__ad.G.world; for (let d = 40; d < 90; d += 3) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (w.canStand.clearLine(0, 0, x, z)) return { x, z }; } }, Z);
  check(!!at, 'open ground with a straight way to it: ' + JSON.stringify(at));
  const into = async (p, dx) => {
    for (let i = 0; i < 40 && !(await sim.db.query('select 1 from aotd.field_motion where id = $1', [p.id])).rows.length; i++) await p.page.waitForTimeout(250);
    await sim.db.query("update aotd.field_motion set zone = $4, x = $2, z = $3, at_time = clock_timestamp() where id = $1", [p.id, at.x + dx, at.z, Z]);
    await sim.db.query("update aotd.characters set zone = $4, pos_x = $2, pos_z = $3 where id = $1", [p.id, at.x + dx, at.z, Z]);
    await p.page.evaluate(({ at, dx, Z }) => { const A = window.__ad, G = A.G; if (G.zoneId !== Z) A.teleport('field', { zone: Z }); A.teleport({ x: at.x + dx, z: at.z }); for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; if (G.stream) G.stream.update = () => {}; A.closeModals(); }, { at, dx, Z });
  };
  const row = async id => (await sim.db.query('select zone from aotd.field_players where id = $1', [id])).rows[0]?.zone ?? null;
  const seen = async (id, want, what) => { let z; for (let i = 0; i < 60; i++) { z = await row(id); if ((z === Z) === want) break; await A.page.waitForTimeout(250); } check((z === Z) === want, what); };
  await into(A, -1.5); await into(B, 1.5);
  await until(A, id => window.__ad.G.others.some(q => q.id === id && !q.ghost), B.id, 'Ann sees Bob, alive');
  await seen(B.id, true, 'the server has Bob in the open'); await shot(A, 'alive');
  await sim.db.query("insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', 'rat_tails', 'Rat Tails', 'common', 3, $1, 'bag', 9)", [B.id]);
  await B.page.evaluate(async () => { const G = window.__ad.G; await G.syncServer(); G.log.length = 0; G.giveUp(G.world.ents.find(e => e.kind === 'monster') || null); });
  const w = await B.page.evaluate(() => { const G = window.__ad.G; return { ghost: !!G.char.ghost, d: Math.hypot(G.hero.x, G.hero.z) }; });
  check(w.ghost && w.d < 5, 'Bob wakes as a ghost ' + JSON.stringify(w)); await shot(B, 'card');
  await B.page.evaluate(() => { window.__ad.closeModals(); window.__ad.G.deathReport = null; document.querySelector('#death').classList.add('hidden'); });
  await seen(B.id, false, 'the server has let him out of everybody\'s reach');
  await until(A, id => window.__ad.G.others.some(q => q.id === id && q.ghost), B.id, 'Ann sees a ghost');
  await until(B, () => window.__ad.G.flight.on, null, 'the server knows ghosts that fly, and he does');
  await B.page.keyboard.down('Space'); await until(B, () => window.__ad.G.flight.over > 9, null, 'the jump key takes him up'); await B.page.keyboard.up('Space');
  const y = await B.page.evaluate(() => window.__ad.G.flight.y); await until(A, ({ id, y }) => Math.abs((window.__ad.G.others.find(q => q.id === id)?.y ?? -99) - y) < 1.5, { id: B.id, y }, 'Ann is told how high he is');
  await B.page.evaluate(() => { const G = window.__ad.G, fly = G.fieldStep, w = window.__walls = { n: 0 }; G.fieldStep = (h, x, z, ...a) => { if (!G.world.canStand(x, z)) w.n++; return fly(h, x, z, ...a); }; });
  await B.page.evaluate(at => { window.__ad.G.moveTo = { x: at.x + 1.5, z: at.z, range: 1.2 }; }, at); await shot(B, 'flying');
  await until(A, id => { const o = window.__ad.G.others.find(q => q.id === id); return !!o?.ghost && o.y > 5 && Math.hypot(o.x, o.z) > 25; }, B.id, 'she sees him pass overhead'); await shot(A, 'overhead');
  await until(B, () => window.__ad.G.nearest()?.id === 'ghost:body', null, 'he flies back to his body', 60000);
  check(!(await B.page.evaluate(() => window.__ad.G.log.some(l => /Position restored/.test(l.msg)))), 'and is never pulled back');
  check(await row(B.id) !== Z, 'out of reach all the way'); await shot(A, 'ghost-seen'); await shot(B, 'at-the-body');
  await B.page.evaluate(() => window.__ad.G.interact('ghost:body'));
  const r = await B.page.evaluate(() => { const G = window.__ad.G; return { ghost: !!G.char.ghost, bodies: G.bodies().length, tails: G.char.bag.slots.some(i => i?.id === 'rat_tails') }; });
  check(!r.ghost && !r.bodies && r.tails, 'alive, with everything back ' + JSON.stringify(r));
  await seen(B.id, true, 'and in the open again');
  await until(A, id => window.__ad.G.others.some(q => q.id === id && !q.ghost), B.id, 'Ann sees him alive');
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log('ghost two check: ' + ok + ' passed, ' + bad + ' failed');
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

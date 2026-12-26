#!/usr/bin/env node
// A healer brings a fallen player back out in the field (js/raise.js), in two browsers on the real migrations.
//   AOTD_PGLITE=... [RULES=pve] [CLS=mender] node tools/raise-two-check.mjs [--shots <dir>] [--headed]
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
const t0 = Date.now(), rules = process.env.RULES || 'pvp';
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
  const A = await join('Ann Lee', process.env.CLS || 'greeter', 'mosskin'), B = await join('Bob', 'butcher', 'hearthfolk');
  await sim.db.query('update aotd.characters set level = 12 where id = $1', [A.id]);
  await A.page.evaluate(() => { const A = window.__ad; A.setLevel(12); });
  const at = await A.page.evaluate(z => { window.__ad.teleport('field', { zone: z }); const w = window.__ad.G.world; for (let d = 60; d < 110; d += 3) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.cos(a) * d, z = Math.sin(a) * d; if (w.canStand.clearLine(0, 0, x, z) && w.canStand.clearLine(x - 6, z, x + 6, z)) return { x, z }; } }, Z);
  const into = async (p, dx) => {
    for (let i = 0; rules === 'pvp' && i < 40 && !(await sim.db.query('select 1 from aotd.field_motion where id = $1', [p.id])).rows.length; i++) await p.page.waitForTimeout(250);
    if (rules === 'pvp') await sim.db.query("update aotd.field_motion set zone = $4, x = $2, z = $3, at_time = clock_timestamp() where id = $1", [p.id, at.x + dx, at.z, Z]);
    await sim.db.query("update aotd.characters set zone = $4, pos_x = $2, pos_z = $3 where id = $1", [p.id, at.x + dx, at.z, Z]);
    await p.page.evaluate(({ at, dx, Z }) => { const A = window.__ad, G = A.G; if (G.zoneId !== Z) A.teleport('field', { zone: Z }); A.teleport({ x: at.x + dx, z: at.z }); for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; if (G.stream) G.stream.update = () => {}; A.closeModals(); }, { at, dx, Z });
  };
  await into(A, -3); await into(B, 3);
  await until(A, id => window.__ad.G.others.some(q => q.id === id && !q.ghost), B.id, 'the healer sees Bob, alive');
  await A.page.waitForTimeout(2500);
  await sim.db.query("insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', 'rat_tails', 'Rat Tails', 'common', 3, $1, 'bag', 9)", [B.id]);
  await B.page.evaluate(async () => { const G = window.__ad.G; await G.syncServer(); G.log.length = 0; G.giveUp(G.world.ents.find(e => e.kind === 'monster') || null); });
  check(await B.page.evaluate(() => !!window.__ad.G.char.ghost), 'Bob is a ghost, far away');
  await until(A, id => window.__ad.G.others.some(q => q.id === id && q.ghost), B.id, 'the healer sees his ghost');
  const key = await A.page.evaluate(() => { const G = window.__ad.G, a = G.abilityList().find(a => a.resurrect); G.log.length = 0; return { id: a.id, key: a.key || 'skill' + (G.abilityList().indexOf(a) + 1), slots: document.querySelectorAll('#skillbar .slot').length }; });
  await A.page.keyboard.press(key.key === 'skill8' ? 'y' : key.key.slice(5));
  await until(A, () => !!window.__ad.G.hero.casting?.ab.resurrect, null, 'her key starts the cast ' + JSON.stringify(key));
  await A.page.waitForTimeout(3000); await shot(A, 'raise-cast');
  await until(B, () => !!window.__ad.G.raiseOffer && !document.querySelector('#confirm').classList.contains('hidden'), null, 'Bob is asked', 20000); await shot(B, 'raise-asked');
  await B.page.click('#confirm-yes');
  await until(B, () => !window.__ad.G.char.ghost, null, 'and comes back');
  await until(B, () => window.__ad.G.char.bag.slots.some(i => i?.id === 'rat_tails') && !window.__ad.G.bodies().length, null, 'with everything he had dropped');
  const r = await B.page.evaluate(at => { const G = window.__ad.G; return { off: Math.hypot(G.hero.x - at.x - 3, G.hero.z - at.z), hp: G.hero.hp / G.hero.maxHp }; }, at);
  check(r.off < 3 && r.hp > 0.3 && r.hp < 0.6, 'at his body, hurt ' + JSON.stringify(r));
  await until(A, id => window.__ad.G.others.some(q => q.id === id && !q.ghost), B.id, 'she sees him alive');
  await A.page.waitForTimeout(4000); await shot(A, 'raise-done'); await shot(B, 'raise-up');
  check(await B.page.evaluate(() => ['death', 'confirm'].every(i => document.getElementById(i).classList.contains('hidden'))), 'with no card left on the screen');
  check(!(await B.page.evaluate(() => window.__ad.G.log.some(l => /Position restored/.test(l.msg)))), 'and the server leaves him there');
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log('raise two check: ' + ok + ' passed, ' + bad + ' failed');
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

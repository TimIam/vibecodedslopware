#!/usr/bin/env node
// Two players in two browsers on the real migrations (tools/multiplayer-local.mjs) in one river: each sees the other swim, then one
// dies out in the water, the body floats there for both, and its owner swims back for it.
//   AOTD_PGLITE=... node tools/swim-two-check.mjs [--pvp] [--shots <dir>] [--headed]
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
const t0 = Date.now(), rules = args.includes('--pvp') ? 'pvp' : 'pve';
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

try {
  const A = await join('Ann Lee', 'mender', 'mosskin'), B = await join('Bob', 'butcher', 'hearthfolk');
  await until(A, () => window.__ad.net.players().length === 1, null, 'the two see each other on the server');
  // the middle of a river, well away from bridges and other water's edges
  const at = await A.page.evaluate(() => {
    window.__ad.teleport('field', { zone: 'furrowfield' }); const w = window.__ad.G.zone.water;
    for (const rv of w.rivers) for (let i = 8; i < rv.pts.length - 8; i++) { const [x, z] = rv.pts[i]; if (Math.max(Math.abs(x), Math.abs(z)) < 500 && w.depth(x, z) > 2 && !w.bridges.some(b => Math.hypot(b.x - x, b.z - z) < 45)) return { x, z }; }
  });
  check(!!at, 'deep water: ' + JSON.stringify(at));
  // on PvP the server holds everyone to the way they walk: there it is told first where they are
  const into = async (p, dx) => {
    if (rules === 'pvp') {
      const row = [p.id, at.x + dx, at.z];
      for (let i = 0; i < 40 && !(await sim.db.query('select 1 from aotd.field_motion where id = $1', [p.id])).rows.length; i++) await p.page.waitForTimeout(250);
      await sim.db.query("update aotd.field_motion set zone = 'furrowfield', x = $2, z = $3, at_time = clock_timestamp() where id = $1", row);
      await sim.db.query("update aotd.characters set zone = 'furrowfield', pos_x = $2, pos_z = $3 where id = $1", row);
    }
    await p.page.evaluate(() => { const A = window.__ad, G = A.G; if (G.mode !== 'field' || G.zoneId !== 'furrowfield') A.teleport('field', { zone: 'furrowfield' }); });
    await p.page.evaluate(({ at, dx }) => { const A = window.__ad, G = A.G; A.teleport({ x: at.x + dx, z: at.z }); for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; if (G.stream) G.stream.update = () => {}; A.closeModals(); }, { at, dx });
  };
  await into(A, -1.3); await into(B, 1.3);
  for (const [p, o] of [[A, B], [B, A]]) {
    await until(p, () => window.__ad.G.hero.swimming, null, p.name + ' swims');
    await until(p, id => { const x = window.__ad.G.others.find(q => q.id === id); return x?.zone === 'furrowfield' && x.swimming; }, o.id, p.name + ' sees ' + o.name + ' swimming');
  }
  await shot(A, 'together'); await shot(B, 'together-other');

  // something in the bag, on the server too, so that a body is left
  await sim.db.query("insert into aotd.items (kind, def_id, name, rarity, qty, owner_id, container, slot) values ('goods', 'rat_tails', 'Rat Tails', 'common', 3, $1, 'bag', 9)", [B.id]);
  const had = await B.page.evaluate(async () => { const G = window.__ad.G; await G.syncServer(); return G.char.bag.slots.filter(Boolean).map(i => (i.id || i.name) + ' x' + (i.qty || 1)); });
  console.log('  bag   ' + had.join(', '));
  await B.page.evaluate(() => { const G = window.__ad.G, foe = G.world.ents.find(e => e.kind === 'monster') || null; G.giveUp(foe); });
  await B.page.evaluate(() => window.__ad.G.deathBusy);
  const dead = await B.page.evaluate(() => { const G = window.__ad.G; return { alive: G.hero.alive, swimming: !!G.hero.swimming, bodies: G.bodies().map(b => ({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), n: b.items.length, pending: !!b.pending })), lost: G.deathReport?.lost?.length }; });
  console.log('  death ' + JSON.stringify(dead)); check(dead.alive && !dead.swimming, 'Bob wakes up on dry land'); await shot(B, 'death-card');
  if (check2(dead.bodies.length === 1 && Math.hypot(dead.bodies[0].x - at.x, dead.bodies[0].z - at.z) < 8, 'the body stayed out in the river')) {
    await A.page.evaluate(() => window.__ad.G.refreshBodies()); await until(A, n => window.__ad.G.bodiesShown().length === n, rules === 'pvp' ? 1 : 0, rules === 'pvp' ? 'Ann sees it there' : 'on PvE only its owner sees it'); await shot(A, 'body-in-water');
    await into(B, 1.3); await until(B, () => window.__ad.G.hero.swimming, null, 'Bob swims back out'); await shot(B, 'back-at-the-body');
    const r = await B.page.evaluate(async () => { const G = window.__ad.G; return G.recoverBody(G.bodies()[0].id); });
    check(r.ok && r.taken > 0 && !r.left, 'and gets everything back, afloat: ' + JSON.stringify(r));
    const n = await B.page.evaluate(() => window.__ad.G.char.bag.slots.filter(Boolean).map(i => (i.id || i.name) + ' x' + (i.qty || 1))); check(n.sort().join() === had.sort().join(), 'the bag is as it was: ' + n.join(', '));
  }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
function check2(c, what) { check(c, what); return c; }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log('swim two check: ' + ok + ' passed, ' + bad + ' failed');
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

#!/usr/bin/env node
// Pictures of the yard behind your building (js/yard-view.js): every size, every race, day and night, each camera, and
// the back door from inside. Serves the repo root itself and drives the game through window.__ad; headless only.
//   node aisle-of-the-damned/tools/yard-shots.mjs [--shots <dir>] [--only <part of a name>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'yard'))), only = opt('only', '');
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
// [name, race, size (a tier, or studio), hour (0.3 noon, 0.8 night), camera, yaw (0 looks at the far end, PI at the house), pitch, stand: [cells from the door x, z], zoom]
const RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'], LIST = [];
for (const s of ['studio', 'stall', 'small', 'medium', 'large', 'grand']) for (const [t, h] of [['day', 0.3], ['night', 0.8]]) LIST.push([`size-${s}-${t}`, 'hearthfolk', s, h, 'classic', 0, 0, [0, -3.5]]);
for (const r of RACES) { LIST.push([`race-${r}-day`, r, 'small', 0.3, 'classic', 0, 0, [0, -3]], [`race-${r}-house`, r, 'medium', 0.3, 'third', Math.PI, 0.22, [0, -9]], [`race-${r}-far`, r, 'medium', 0.3, 'third', 0.35, 0.3, [0, -2]], [`race-${r}-night`, r, 'medium', 0.8, 'third', Math.PI, 0.25, [1, -9]]); }
LIST.push(['cam-first-day', 'hearthfolk', 'medium', 0.3, 'first', 0, 0, [0, -1.6]], ['cam-first-house', 'hearthfolk', 'large', 0.3, 'first', Math.PI, 0, [0, -12]], ['cam-third-atdoor', 'hearthfolk', 'medium', 0.3, 'third', 0, 0.3, [0, -0.9]], ['cam-grand-third', 'hearthfolk', 'grand', 0.3, 'third', Math.PI, 0.3, [0, -16]]);
for (const s of ['studio', 'stall', 'medium', 'grand']) LIST.push([`door-shop-${s}`, 'hearthfolk', s, 0.3, 'shop']); LIST.push(['door-loft', 'hearthfolk', 'loft', 0.3, 'loft']);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
if (only) { const o = only.split(','), at = n => o.findIndex(k => n.includes(k)); LIST.sort((a, b) => at(a[0]) - at(b[0])); }      // in the order asked for
const errors = []; let code = 0, t0 = Date.now(); const lap = what => { console.log(`  ${what} ${((Date.now() - t0) / 1000).toFixed(1)} s`); t0 = Date.now(); };
setTimeout(async () => { console.error('stopped: three minutes are up'); await browser.close().catch(() => {}); process.exit(2); }, +opt('stop', 175) * 1000).unref();      // never a job that hangs on to the machine
try {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  for (const [name, race, size, hour, cam, yaw = 0, pitch = 0.3, at = [0, -3]] of LIST) {
    if (fs.existsSync(path.join(shots, name + '.png')) && opt('missing', '')) continue;
    if (only && !only.split(',').some(o => name.includes(o))) continue;
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text()) && !/favicon|ERR_/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('response', r => { if (r.status() >= 400 && !/favicon|api\/track/.test(r.url())) errors.push(r.status() + ' ' + r.url()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline&gfx=${opt('gfx', 'soft')}`, { waitUntil: 'load', timeout: 300000 });
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 420000 });
    await page.evaluate(() => window.__ad.newChar({ name: 'Tilly', race: 'hearthfolk', cls: 'hexer', ruleset: 'pve' }));
    await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 240000 });
    lap(name + ': game ready');
    const info = await page.evaluate(async ([race, size, hour, cam, yaw, pitch, at]) => {
      const A = window.__ad, G = A.G, City = await import('./js/city.js'), Home = await import('./js/home.js'), Shop = await import('./js/shop.js');
      A.closeModals(); G.char.race = race; if (G.mode !== 'field' && G.mode !== 'town') G.enter('field', { zone: G.zoneId });
      const city = Home.homeCityOf(race); window.__was ||= { store: G.store, shop: G.shop };
      if (size === 'studio' || size === 'loft') { G.store = size === 'loft' ? null : window.__was.store; G.shop = window.__was.shop; }
      else { const p = City.buildCity(city).plots.find(q => q.tier === size) || City.buildCity('brindlemarket').plots.find(q => q.tier === size); G.store = { ...window.__was.store, id: p.id, grid: p.grid, city: p.city || city, tier: size }; if (cam === 'shop') G.shop = Shop.newShop(7, 'Tilly', p.grid); }
      if (cam === 'shop' || cam === 'loft') { G.enter(cam); A.render(); return { mode: G.mode, size: [G.shop?.w, G.shop?.d] }; }
      G.enter('yard'); A.render(); A.env.setClock(hour); A.camMode(cam, cam === 'classic' ? undefined : yaw, pitch);
      const Y = G.yard; A.teleport({ x: Y.door[0] + at[0], z: Y.half[1] + at[1] }); A.render();
      return { mode: G.mode, grid: Y.grid, half: Y.half.map(v => +v.toFixed(1)) };
    }, [race, size, hour, cam, yaw, pitch, at]).catch(e => ({ err: String(e.message).slice(0, 400) }));
    lap(JSON.stringify(info)); console.log('  ' + JSON.stringify(await page.evaluate(() => { const i = (window.__ad.renderer || window.__ad.env.renderer)?.info; return i ? { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, programs: i.programs?.length } : null; })));
    for (let i = 0; i < 2; i++) { await page.waitForTimeout(500); await page.evaluate(() => { window.__ad.step(50); }); }
    lap('steps'); await page.evaluate(() => window.__ad.render()); lap('render');
    await page.screenshot({ path: path.join(shots, name + '.png'), timeout: 120000 }); console.log(name, JSON.stringify(info));
    await page.close();
  }
} catch (e) { console.error(e); code = 1; }
finally { await browser.close(); server.close(); }
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 12)); code = 1; }
process.exit(code);

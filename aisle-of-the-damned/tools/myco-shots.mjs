#!/usr/bin/env node
// Mycology screenshots: a patch of wild mushrooms, an Unidentified Mushroom as a non-mycologist sees it, a
// neighbour's shelf as a gamble and then through a mycologist's eye, the Identify list, and what one turned out to be.
// Serves the repo root itself and drives the game through window.__ad, like tools/smoke.mjs.
//   node aisle-of-the-damned/tools/myco-shots.mjs [--shots <dir>] [--headed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'mycology')));
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline`;
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => errors.push(String(e.message || e)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async name => { await ev(() => window.__ad.render()); await page.waitForTimeout(350); await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('shot', name); };
  const hoverSlot = async i => { await page.mouse.move(5, 5); await page.waitForTimeout(80); await page.hover(`#bag .islot[data-i="${i}"]`); await page.waitForTimeout(250); };
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await ev(() => window.__ad.newChar({ name: 'Morel', race: 'mosskin', cls: 'hexer', ruleset: 'pve' }));
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await ev(() => { window.__ad.closeModals(); window.__ad.teleport('field', { zone: 'gillshade_glen' }); window.__ad.closeModals(); });
  // 1. a patch in the field
  const n = await ev(() => { const A = window.__ad, G = A.G; const ns = G.zone.nodes.filter(x => x.kind === 'mushroom').sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)); const k = ns[0]; A.teleport({ x: k.x + 3.5, z: k.z + 2.5 }); A.step(200); return { id: k.id, near: G.nearest()?.label }; });
  console.log('nearest', n.near);
  await shot('01-wild-mushrooms');
  // 2. pick three; a non-mycologist's view
  await ev(id => { const A = window.__ad, G = A.G; G.gather(id); for (const k of G.zone.nodes.filter(x => x.kind === 'mushroom' && G.nodeReady(x)).slice(0, 2)) G.gather(k.id); A.panel('bag'); }, n.id);
  const u = await ev(() => window.__ad.G.char.bag.slots.findIndex(x => x?.id === 'unidentified_mushroom'));
  await hoverSlot(u);
  await shot('02-unidentified-non-mycologist');
  // 3. a neighbour's shelf: a gamble
  await ev(async () => { const A = window.__ad, G = A.G; A.panel('bag', false); G.enter('town', { from: 'field' }); await G.refreshNeighbors(); for (const x of G.neighbors) if (!x.shop) await A.net.loadNeighborShop(x.ownerId); const nb = G.neighbors.find(x => x.shop && x.shop.fixtures.some(f => f.slots.some(s => s.item?.id === 'unidentified_mushroom'))); if (!nb) throw new Error('no mushroom shelf: ' + JSON.stringify(G.neighbors.map(x => [x.name, x.npc, x.remote, !!x.shop, x.shop?.fixtures.flatMap(f => f.slots.map(s => s.item?.id)).filter(Boolean).length]))); G.enter('visit', { ownerId: nb.ownerId }); A.panel('visit'); });
  await shot('03-shelf-as-a-gamble');
  // 4. the same shelf through a mycologist's eye
  await ev(() => { const A = window.__ad, G = A.G; G.learnSecondary('mycology'); G.char.prof.secondary.mycology = 140; const w = A.net._net()?._world?.(); if (w) (w.profs[A.net.selfId()] ||= {}).mycology = 140; A.panel('visit'); });
  await page.waitForTimeout(400); await ev(() => window.__ad.panel('visit'));
  await shot('04-shelf-mycologists-eye');
  const row = await page.$('#visit tr:has(small.myco)');
  if (row) { await row.hover(); await page.waitForTimeout(250); await shot('05-listing-tooltip-mycologist'); }
  // 6. buy one, then the Identify list in the crafting window
  await ev(async () => { const A = window.__ad, G = A.G; const Shop = await import('./js/shop.js'); const l = Shop.listings(G.visit.shop).find(x => x.item.id === 'unidentified_mushroom' && G.mycoEye(x.item)?.known); G.char.gold += 500; if (l) await G.buy(l.listingId); G.enter('town', { from: 'visit' }); A.panel('visit', false); A.panel('craft'); });
  await shot('06-craft-identify-list');
  // 7. identify everything you can; what they turned out to be
  await ev(() => { const A = window.__ad, G = A.G; A.panel('craft', false); G.char.bag.slots.forEach((it, i) => { if (it?.id === 'unidentified_mushroom') G.identify(i); }); A.panel('bag'); });
  const k = await ev(() => window.__ad.G.char.bag.slots.findIndex(x => x?.id?.startsWith('myco_')));
  if (k >= 0) await hoverSlot(k);
  await shot('07-identified');
  const log = await ev(() => window.__ad.state().log);
  console.log(log.join('\n'));
} catch (e) { console.error(e); code = 1; }
finally { await browser.close(); server.close(); }
if (errors.length) { console.error('page errors:', errors); code = 1; }
process.exit(code);

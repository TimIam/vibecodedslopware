#!/usr/bin/env node
// Art review shots of the shop interior: empty, stocked, busy, a close-up and a neighbour's shop.
// Same harness as tools/smoke.mjs (serves the repo, headless Chrome, window.__ad). Exit code 1 on a page error.
//
//   node aisle-of-the-damned/tools/art/shop-shots.mjs [--out docs/art] [--only stocked,busy] [--hud]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art')));
const only = opt('only', null) ? String(opt('only')).split(',') : null;
fs.mkdirSync(out, { recursive: true });

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/${opt('page', '')}`;
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 600)));
  page.on('console', m => { const s = m.text(); if (/GPU stall|swiftshader|WebGL/i.test(s)) return; if (m.type() === 'error' && !/Failed to load resource: .*404/.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const ev = (fn, a) => page.evaluate(fn, a);
  const settle = async (ms = 900) => { await ev(() => { window.__ad.closeModals(); window.__ad.render(); }); await page.waitForTimeout(ms); await ev(() => window.__ad.render()); };
  const shot = async name => { if (only && !only.includes(name)) return; const f = path.join(out, `shop-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  const wheel = async n => { await page.mouse.move(640, 420); for (let i = 0; i < Math.abs(n); i++) await page.mouse.wheel(0, n > 0 ? -100 : 100); };

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await ev(() => window.__ad.newChar({ name: 'Smokey', cls: 'mender' }));
  await ev(() => { window.__ad.heal(); window.__ad.teleport('shop'); window.__ad.closeModals(); });
  if (!opt('hud', false)) await page.addStyleTag({ content: '#log, #quest-tracker, #tracker, #minimap, #zone-name { opacity: 0.0 !important; }' });
  await ev(() => window.__ad.step(500));
  await settle(1500);
  await shot('empty');

  // a full floor: shelves, fridges, bins, racks, a till; every kind of stock
  await ev(async () => {
    const A = window.__ad, G = A.G, Shop = await import('./js/shop.js'), D = await import('./js/data.js'), { rng } = await import('./js/rng.js');
    A.give('gold', 5000);
    for (const [t, x, z, r] of [['fix_shelf', 6, 3, 0], ['fix_shelf', 3, 6, 0], ['fix_fridge', 1, 2, 0], ['fix_fridge', 2, 2, 0], ['fix_bin', 9, 3, 0], ['fix_bin', 10, 3, 0], ['fix_armor_rack', 10, 6, 0], ['fix_armor_rack', 1, 5, 0], ['fix_shelf', 9, 8, 0]]) A.place(t, x, z, r);
    const r = rng(42), ids = Object.keys(D.GOODS);
    for (const f of G.shop.fixtures) f.slots.forEach((s, i) => {
      if (r() < 0.12) return;
      let item = null;
      if (f.type === 'fix_armor_rack' || (f.type === 'fix_shelf' && r() < 0.22)) item = D.makeGear(r, 4, 0.5);
      else { const ok = ids.filter(id => D.fixtureAccepts(f.type, D.makeGood(id))); item = D.makeGood(ok[Math.floor(r() * ok.length)], 1 + Math.floor(r() * 6)); }
      Shop.stockSlot(G.shop, f.id, i, item, Math.max(1, Math.round(D.fairPriceOf(item) * (0.8 + r() * 0.5))));
    });
  });
  await ev(() => window.__ad.step(300));
  await settle(1500);
  await shot('stocked');

  await ev(() => { const A = window.__ad; A.hire('pim'); A.open(true); A.teleport({ x: -1.5, z: 2.6 }); });
  for (let i = 0; i < 10; i++) { await ev(() => window.__ad.step(2600)); const n = await ev(() => window.__ad.state().shop.customers.length); if (n >= 5 && i > 3) break; }
  await settle(1200);
  await shot('busy');
  console.log('busy:', JSON.stringify(await ev(() => window.__ad.state().shop)));

  await wheel(7);
  await ev(() => window.__ad.teleport({ x: 0.5, z: -0.5 }));
  await settle(1200);
  await shot('close');
  await ev(() => window.__ad.teleport({ x: 3.5, z: 2.8 }));
  await settle(900);
  await shot('close-till');
  await wheel(-7);

  await ev(() => window.__ad.teleport('visit'));
  await ev(() => window.__ad.step(400));
  await ev(() => window.__ad.panel('visit', false));
  await settle(1500);
  await shot('neighbor');
} finally {
  await browser.close(); server.close();
}
if (errors.length) { console.log('ERRORS\n' + errors.join('\n')); process.exit(1); }
console.log('shop shots ok');

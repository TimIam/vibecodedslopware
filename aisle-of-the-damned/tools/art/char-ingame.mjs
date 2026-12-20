#!/usr/bin/env node
// In-game screenshots of the characters: the real game, zoomed in, in town, in a field fight and in a duel.
//
//   node aisle-of-the-damned/tools/art/char-ingame.mjs [class=bouncer] [race=hearthfolk] [outDir=docs/art]
// Writes characters-ingame.png (town), characters-ingame-fight.png, characters-ingame-duel.png. Exit 1 on a page error.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..');
const root = path.resolve(game, '..');
const cls = process.argv[2] || 'bouncer', race = process.argv[3] || 'hearthfolk';
const out = path.resolve(process.argv[4] || path.join(game, 'docs', 'art'));
fs.mkdirSync(out, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', e => { console.log('PAGEERROR', String(e.message || e).slice(0, 400)); code = 1; });
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) { console.log('CONSOLE', m.text().slice(0, 300)); code = 1; } });
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async name => { const f = path.join(out, name + '.png'); await page.screenshot({ path: f }); console.log('shot', f); };
  const zoomIn = async n => { await page.mouse.move(640, 400); for (let i = 0; i < n; i++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(30); } };
  const tidy = () => ev(() => { window.__ad.closeModals(); document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); });

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.click(`#races .card-opt:nth-child(${1 + ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'].indexOf(race)})`);
  await page.click(`#classes .card-opt[data-cls="${cls}"]`);
  await page.fill('#cname', 'Tester');
  await page.click('#join');
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  await tidy();
  await ev(() => { window.__ad.setLevel(12); });

  // ---- town: the hero among staff, customers and other players
  await ev(() => window.__ad.teleport('town'));
  await page.waitForTimeout(800);
  await ev(() => {
    const A = window.__ad, G = A.G;
    const npcs = G.interactables().filter(o => /^(staff|customer)_/.test(o.model || ''));
    const c = npcs.reduce((a, o) => ({ x: a.x + o.x / npcs.length, z: a.z + o.z / npcs.length }), { x: 0, z: 0 });
    const near = npcs.sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0] || { x: 0, z: 0 };
    A.teleport({ x: near.x + 1.6, z: near.z + 1.8 });
    G.hero.face = Math.PI * 0.25;
  });
  await tidy();
  await zoomIn(7);
  await ev(() => window.__ad.step(400));
  await page.waitForTimeout(900);
  await shot('characters-ingame');

  // ---- a field fight: mid-swing
  await ev(() => window.__ad.teleport('field'));
  await page.waitForTimeout(600);
  await tidy();
  for (let i = 0; i < 40; i++) {
    const st = await ev(() => { const A = window.__ad, h = A.G.hero; if (!A.G.target || !A.G.target.alive) A.attackNearest(); for (let k = 0; k < 6; k++) A.cast(k); if (h.hp < h.maxHp * 0.5) A.heal(); A.step(250); const t = A.G.target; return { d: t ? Math.hypot(t.x - h.x, t.z - h.z) : 99, swing: h.swing }; });
    if (st.d < 4 && st.swing > 0.2 && i > 6) break;
  }
  await page.waitForTimeout(140);
  await shot('characters-ingame-fight');

  // ---- a duel against another hero
  await ev(() => window.__ad.teleport('duel'));
  await page.waitForTimeout(500);
  await tidy();
  for (let i = 0; i < 14; i++) { await ev(() => { const A = window.__ad; A.heal(); for (let k = 0; k < 6; k++) A.cast(k); A.step(250); }); }
  await page.waitForTimeout(160);
  await shot('characters-ingame-duel');
} catch (e) { console.log('FAILED', e.message); code = 1; } finally { await browser.close(); server.close(); }
process.exit(code);

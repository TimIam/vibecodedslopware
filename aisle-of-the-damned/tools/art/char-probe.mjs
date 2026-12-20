#!/usr/bin/env node
// Open the character viewer headless and evaluate an expression in it (debugging the rig).
//   node aisle-of-the-damned/tools/art/char-probe.mjs "<query string>" "<js expression using window.__cv.items>" [shot.png] [w h]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..'), root = path.resolve(game, '..');
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, u);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const [query, expr, shot, w, h] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: +w || 1400, height: +h || 900 } })).newPage();
  page.on('pageerror', e => { console.log('PAGEERROR', String(e.message || e)); code = 1; });
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) { console.log('CONSOLE', m.text()); code = 1; } });
  await page.goto(`http://localhost:${server.address().port}/aisle-of-the-damned/tools/art/char-viewer.html?${query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__cv?.ready, null, { timeout: 60000 });
  await page.waitForTimeout(600);
  if (expr) console.log(JSON.stringify(await page.evaluate(expr), null, 1));
  if (shot) { await page.screenshot({ path: path.resolve(shot) }); console.log('shot', shot); }
} catch (e) { console.log('FAILED', e.message); code = 1; } finally { await browser.close(); server.close(); }
process.exit(code);

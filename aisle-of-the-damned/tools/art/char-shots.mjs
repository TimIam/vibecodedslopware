#!/usr/bin/env node
// Screenshots of the character viewer (tools/art/char-viewer.html): the real models.js + chars.js pipeline under
// the game's camera and lights.
//
//   node aisle-of-the-damned/tools/art/char-shots.mjs                       -> docs/art/characters-sheet.png (+ -game)
//   node aisle-of-the-damned/tools/art/char-shots.mjs anim hero_bouncer out.png [w h]
//   node aisle-of-the-damned/tools/art/char-shots.mjs turn hero_hexer out.png
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const game = path.resolve(here, '..', '..');
const root = path.resolve(game, '..');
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
const base = `http://localhost:${server.address().port}/aisle-of-the-damned/tools/art/char-viewer.html`;
const art = path.join(game, 'docs', 'art');
fs.mkdirSync(art, { recursive: true });

const GPU = process.argv.includes('--gpu');      // the machine's real GPU (ANGLE D3D11) instead of SwiftShader
const [mode, name, out, w, h] = process.argv.slice(2).filter(a => a !== '--gpu');
const jobs = mode
  ? [{ url: `${base}?mode=${mode}${name ? '&name=' + name : ''}${process.env.CV_Q || ''}`, out: path.resolve(out || path.join(art, `characters-${mode}-${name || 'all'}.png`)), w: +w || 1800, h: +h || 1150 }]
  : [{ url: base + '?mode=sheet', out: path.join(art, 'characters-sheet.png'), w: 2100, h: 1380 },
     { url: base + '?mode=game', out: path.join(art, 'characters-game-scale.png'), w: 1280, h: 800 },
     { url: base + '?mode=anim&name=hero_butcher', out: path.join(art, 'characters-anim-butcher.png'), w: 1800, h: 1150 },
     { url: base + '?mode=anim&name=hero_hexer', out: path.join(art, 'characters-anim-hexer.png'), w: 1800, h: 1150 },
     { url: base + '?mode=sheet&names=hero_bouncer,hero_butcher,hero_mender,hero_hexer,hero_greeter&tint=%238fb860', out: path.join(art, 'characters-race-skin.png'), w: 1700, h: 620 }];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: GPU ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let code = 0;
try {
  for (const j of jobs) {
    const page = await (await browser.newContext({ viewport: { width: j.w, height: j.h } })).newPage();
    page.on('pageerror', e => { console.log('PAGEERROR', String(e.message || e)); code = 1; });
    page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) { console.log('CONSOLE', m.text()); code = 1; } });
    page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) { console.log('HTTP', r.status(), r.url()); code = 1; } });
    await page.goto(j.url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__cv?.ready, null, { timeout: 60000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: j.out });
    console.log('shot', j.out);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
process.exit(code);

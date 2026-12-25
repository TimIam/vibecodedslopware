#!/usr/bin/env node
// Paints the world map's chart (tools/art/ui-map/paint.js) and stamps it with the geography it was painted from.
//   node tools/art/ui-map.mjs [--out some.webp]     writes assets/ui/map.webp and js/ui-map-stamp.js
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../', import.meta.url)), root = path.resolve(game, '..'), { chromium } = createRequire(import.meta.url)('playwright-core');
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const p = await b.newPage(); p.setDefaultTimeout(600000); p.on('pageerror', e => console.log('PAGE ERROR', String(e.stack || e).slice(0, 900))); p.on('console', m => console.log(m.text().slice(0, 500)));
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/tools/art/ui-map.html`); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const at = process.argv.indexOf('--out'), f = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(game, 'assets/ui/map.webp');
  fs.writeFileSync(f, Buffer.from((await p.evaluate(() => window.paintMap(2000, .74))).split(',')[1], 'base64')); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
  if (at < 0) { const stamp = await p.evaluate(async () => (await import('../../js/ui-map.js')).GEO.stamp()); fs.writeFileSync(path.join(game, 'js/ui-map-stamp.js'), `// Written by tools/art/ui-map.mjs: the geography assets/ui/map.webp was painted from. When js/world.js moves on,\n// js/ui-map.js draws its simpler chart until the tool is run again.\nexport const STAMP = ${stamp};\n`); }
} finally { await b.close(); server.close(); }

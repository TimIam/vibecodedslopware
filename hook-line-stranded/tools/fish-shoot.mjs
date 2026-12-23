// Shoot several fish studio pages in one browser (one queue slot), much quicker than shot.mjs per fish.
//   node tools/fish-shoot.mjs --out docs/shots/fish-mangrove- tarpon snook:head redfish:side:"yaw=0.4&span=0.5"
// Each item is id[:view[:extra query]] ; views are listed in tools/fish-view.html. Files: <out><id>-<view>.png
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { withSlot } from './slot.mjs';
const game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.resolve(game, '..'); let out = 'fish-', w = 1600, h = 900; const items = [];
const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (a[i] === '--out') out = a[++i]; else if (a[i] === '--w') w = +a[++i]; else if (a[i] === '--h') h = +a[++i]; else items.push(a[i]); }
const T = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!p.startsWith(root) || !fs.existsSync(p)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(p).pipe(r); });
await withSlot(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), kill = setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, 200e3), t0 = Date.now();
  const page = await b.newPage({ viewport: { width: w, height: h } }); page.on('console', m => { if (/^LOG/.test(m.text()) || (/error|warn/.test(m.type()) && !/404/.test(m.text()))) console.log(m.text().slice(0, 700)); }); page.on('pageerror', e => console.log('pageerror ' + e.message));
  for (const it of items) { const [id, view = 'sheet', ...x] = it.split(':'), f = `${out}${id.replace(/,/g, '+')}-${view}.png`; await page.goto(`http://127.0.0.1:${server.address().port}/hook-line-stranded/tools/fish-view.html?id=${id}&view=${view}&${x.join(':')}`); await page.waitForFunction(() => window.__ready === true, null, { timeout: 60e3 }).catch(() => console.log(it, 'never ready')); await page.waitForTimeout(150); await page.screenshot({ path: f }); console.log('saved', path.resolve(f)); }
  console.log('browser time', Date.now() - t0); clearTimeout(kill); await b.close(); server.close();
});

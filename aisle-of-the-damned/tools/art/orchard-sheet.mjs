#!/usr/bin/env node
// Contact sheets of js/orchard-models.js: node aisle-of-the-damned/tools/art/orchard-sheet.mjs --out dir --q "mode=stages" [--q ...]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let pw; for (const t of [root, path.resolve(root, '..', '..', '..'), process.env.PW_ROOT || '.']) try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const out = path.resolve(arg('out', path.join(root, 'aisle-of-the-damned/docs/shots/orchard'))); fs.mkdirSync(out, { recursive: true });
let b;
setTimeout(() => { console.error('stopped after 3 minutes'); b?.close().finally(() => process.exit(2)); }, 170000).unref();
b = await pw.chromium.launch({ channel: 'chrome', args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }); const qs = process.argv.flatMap((a, i) => (a === '--q' ? [process.argv[i + 1]] : []));
for (const q of qs) {
  const p = await b.newPage({ viewport: { width: 1600, height: 1600 } }); p.on('pageerror', e => console.error('ERR', e.stack)); p.on('console', m => ['error', 'warning'].includes(m.type()) && console.error(m.text().slice(0, 1500)));
  p.setDefaultTimeout(240000); await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/tools/art/orchard-sheet.html?${q}`); await p.waitForFunction(() => window.done, null, { timeout: 240000 }).catch(e => console.error(String(e)));
  await p.locator('canvas').screenshot({ path: path.join(out, q.replace(/[^a-z0-9]+/gi, '-') + '.png') }); console.log(q, JSON.stringify(await p.evaluate(() => window.info))); await p.close();
}
await b.close(); srv.close();

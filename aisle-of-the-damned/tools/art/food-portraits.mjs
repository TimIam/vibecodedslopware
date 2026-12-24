#!/usr/bin/env node
// Photographs js/fish-models.js, js/dish-models.js and js/farm-goods.js for the bag, the tooltips and the craft window.
//   node tools/art/food-portraits.mjs                    writes assets/food/fish.webp (5 across), dishes.webp (8) and farm.webp (8), 256 px
//   node tools/art/food-portraits.mjs --only dish farm    just those sheets
//   node tools/art/food-portraits.mjs --sheet out.png [fish|dish|farm] [id...]   a contact sheet to look at
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../', import.meta.url)), root = path.resolve(game, '..'), { chromium } = createRequire(import.meta.url)('playwright-core');
const I = await import('../../js/items.js'), { FARM_PICTURES } = await import('../../js/ui-icons-food.js');
const TY = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', String(e.stack || e).slice(0, 600))); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 400)));
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/tools/art/food-portraits.html`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  const sheet = async (kind, ids, S, bg, cols = 5) => p.evaluate(async ([kind, ids, S, bg, cols]) => {
    const c = document.createElement('canvas'), R = Math.ceil(ids.length / cols); c.width = cols * S; c.height = R * S; const g = c.getContext('2d');
    for (let i = 0; i < ids.length; i++) { const im = new Image(); im.src = window.shoot(kind, ids[i], S * 2); await im.decode(); const x = i % cols * S, y = Math.floor(i / cols) * S; if (bg) { const q = g.createRadialGradient(x + S / 2, y + S * 0.45, 0, x + S / 2, y + S / 2, S * 0.75); q.addColorStop(0, '#4a5a66'); q.addColorStop(1, '#161c22'); g.fillStyle = q; g.fillRect(x, y, S, S); } g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, S, S); if (bg) { g.fillStyle = '#ffe9b8'; g.font = `600 ${S * 0.055}px Arial`; g.textAlign = 'center'; g.fillText(ids[i].replace(/_/g, ' '), x + S / 2, y + S * 0.96); } }
    return c.toDataURL(bg ? 'image/png' : 'image/webp', 0.9);
  }, [kind, ids, S, bg, cols]);
  const save = (f, u) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); };
  const FISH = I.FISH.map(x => x.slice(5)), DISH = Object.keys(I.DISHES).map(x => x.slice(5)), FARM = FARM_PICTURES, at = process.argv.indexOf('--sheet'), only = process.argv.indexOf('--only') > 0 ? process.argv.slice(process.argv.indexOf('--only') + 1) : ['fish', 'dish', 'farm'];
  if (at > 0) { const [out, kind = 'fish', ...ids] = process.argv.slice(at + 1), list = ids.length ? ids : kind === 'fish' ? FISH : kind === 'farm' ? FARM : DISH; save(path.resolve(out), await sheet(kind, list, list.length > 6 ? 320 : 512, true, Math.min(list.length, kind === 'fish' ? 5 : 6))); }
  else { if (only.includes('fish')) save(path.join(game, 'assets/food/fish.webp'), await sheet('fish', FISH, 256, false)); if (only.includes('dish')) save(path.join(game, 'assets/food/dishes.webp'), await sheet('dish', DISH, 256, false, 8)); if (only.includes('farm')) save(path.join(game, 'assets/food/farm.webp'), await sheet('farm', FARM, 256, false, 8)); }
} finally { await b.close(); server.close(); }

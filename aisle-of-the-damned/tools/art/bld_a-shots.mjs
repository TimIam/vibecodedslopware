#!/usr/bin/env node
// Looks at building models inside the running game: stands them in rows on the market square of Brindlemarket, by day
// and by night, from the game's own camera.
//   node aisle-of-the-damned/tools/art/bld_a-shots.mjs --models a,b,c [--rots 0,180] [--gap 9] [--span 14] [--clock 0.3,0.95] [--out dir] [--name x] [--city zone@x,z,span;...]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art'))); fs.mkdirSync(out, { recursive: true });
async function pw() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found'); }
const { chromium } = await pw();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (over && /js.(surfaces|surface-list|models|scenery-tiles)\.js$|assets.tex/.test(f)) f = f.replace(root, path.resolve(over)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!(f.startsWith(root) || over) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); });
const over = opt('overlay', null);   // another worktree whose js/surfaces.js (and friends) to borrow while the library is not on this branch
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const [W, H] = String(opt('size', '1600x900')).split('x').map(Number), errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 400)));
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=high&seed=20261&frozen&offline&notutorial`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Mason', race: 'hearthfolk', cls: 'bouncer' }); A.closeModals(); A.teleport('town'); });
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, body > div:not(#view) { visibility: hidden !important; }' });
  const clocks = String(opt('clock', '0.3,0.95')).split(',').map(Number);
  const snap = async (name, x, z, span) => {
    for (const c of clocks) {
      await page.evaluate(({ c, x, z, span }) => { const A = window.__ad; A.closeModals(); A.freeze(true); A.env.setClock(c); A.overview(x, z, span); A.render(); }, { c, x, z, span });
      await page.waitForTimeout(over ? 3500 : 900);
      for (let t = Date.now(); Date.now() - t < 20000 && !(await page.evaluate(() => window.__ad.env.tiles?.idle() ?? true));) await page.waitForTimeout(150);
      await page.evaluate(() => { window.__ad.render(); window.__ad.render(); }); await page.waitForTimeout(250);
      const f = path.join(out, `${name}${clocks.length > 1 ? '-' + c : ''}.png`); await page.screenshot({ path: f }); console.log(f);
    }
  };
  const models = String(opt('models', '')).split(',').filter(Boolean);
  if (models.length) {
    const rots = String(opt('rots', '0')).split(',').map(Number), gap = +opt('gap', 9), rowGap = +opt('rowgap', gap * 1.2), span = +opt('span', 14), cx = 0, cz = 14;
    await page.evaluate(async ({ models, rots, gap, rowGap, cx, cz }) => {
      const { spawn } = await import('/aisle-of-the-damned/js/models.js'); const A = window.__ad, waits = [];
      rots.forEach((r, j) => models.forEach((n, i) => waits.push(new Promise(ok => { const o = spawn(n, { onLoad: ok }); o.position.set(cx + (i - (models.length - 1) / 2) * gap, 0, cz + (j - (rots.length - 1) / 2) * rowGap); o.rotation.y = r * Math.PI / 180; A.env.S.group.add(o); }))));
      await Promise.all(waits); A.teleport({ x: cx - gap * 0.5, z: cz + rowGap * (rots.length - 1) / 2 + 5 });
    }, { models, rots, gap, rowGap, cx, cz });
    await snap(opt('name', models[0]), cx, cz, span);
  }
  for (const s of String(opt('city', '')).split(';').filter(Boolean)) {
    const [zone, at] = s.split('@'), [x, z, span] = at.split(',').map(Number);
    await page.evaluate(({ zone, x, z }) => { const A = window.__ad; if (zone === 'town') A.teleport('town'); else A.teleport('field', { zone }); A.teleport({ x, z }); A.overview(null); A.render(); }, { zone, x, z });
    await page.waitForTimeout(2500);
    await snap(`${opt('name', 'city')}-${zone}-${x}_${z}`, x, z, span || 14);
  }
} finally { await browser.close(); server.close(); if (errors.length) console.log(errors.slice(0, 4).join('\n')); }

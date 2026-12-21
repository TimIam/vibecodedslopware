#!/usr/bin/env node
// Puts chosen props of the scatter atlas on the grass of a real zone, in rows, under the game's own camera and light,
// and saves a picture: the quickest way to judge a prop at the size a player sees it.
//
//   node aisle-of-the-damned/tools/art/prop-shots.mjs --names crate,barrel,fence [--out <dir>] [--name parade]
//        [--zone furrowfield] [--at x,z] [--clock 0.3 | --clocks 0.3,0.85] [--gap 3.2] [--per 6] [--zoom 1] [--rot 30] [--size 1600x900]
//   several sheets: --names a,b,c/d,e,f       spacing of one prop: name:4.5       turned by degrees: name@90
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const root = path.resolve(opt('root', path.resolve(here, '..', '..', '..')));   // --root: a copy of the site to look at instead
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art'))); fs.mkdirSync(out, { recursive: true });
const [W, H] = opt('size', '1600x900').split('x').map(Number), zoom = +opt('zoom', 1);
let pw; try { pw = await import('playwright-core'); } catch { for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { } } }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 500)));
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=high&seed=20261&frozen`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ad?.ready);
  await page.evaluate(() => window.__ad.newChar({ name: 'Artist', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, body > div:not(#view) { visibility: hidden !important; }' });
  if (zoom !== 1) { await page.evaluate(z => { const n = Math.round(Math.abs(Math.log(z)) / Math.log(1.1)); for (let i = 0; i < n; i++) (document.querySelector('#view') || window).dispatchEvent(new WheelEvent('wheel', { deltaY: z < 1 ? 100 : -100 })); }, zoom); await page.waitForTimeout(1200); }
  const zone = opt('zone', 'furrowfield'), [ax, az] = opt('at', '-108,-12').split(',').map(Number), sheets = opt('names', 'crate').split('/');
  await page.evaluate(({ zone, ax, az }) => { const a = window.__ad; a.setLevel(25); a.teleport('field', { zone }); a.teleport({ x: ax, z: az }); a.closeModals(); a.render(); }, { zone, ax, az });
  await page.waitForTimeout(1500);
  for (const [si, sheet] of sheets.entries()) {
    const info = await page.evaluate(async ({ sheet, ax, az, gap, per, rot }) => {
      const a = window.__ad, S = a.env.S, sc = await import('./js/scenery-scatter.js'); await sc.loadAtlas();
      if (window.__par) for (const g of window.__par) g.removeFromParent();
      window.__par = [];
      const hide = o => { if (/^(scatter|near|grass)/.test(o.name) && !o.userData.par) o.visible = false; else for (const c of [...o.children]) hide(c); };
      hide(S.group);
      const items = sheet.split(',').map(s => { const [q, r] = s.split('@'), [n, g] = q.split(':'); return { n, g: +(g || gap), r: +(r || 0) }; });
      const rows = []; for (let i = 0; i < items.length; i += per) rows.push(items.slice(i, i + per));
      rows.forEach((row, j) => {
        let u = -row.reduce((t, q) => t + q.g, 0) / 2; const v = (j - (rows.length - 1) / 2) * gap * 1.3, k = Math.SQRT1_2;   // the camera looks along (-1, -1): rows run across the screen
        for (const q of row) { u += q.g / 2; const x = ax + (u + v) * k, z = az + (v - u) * k, g = sc.scatter(q.n, [{ x, z, y: S.heightAt ? S.heightAt(x, z) : a.env.heightAt(x, z), rot: (q.r + rot) * Math.PI / 180, s: 1 }]); g.userData.par = true; S.group.add(g); window.__par.push(g); u += q.g / 2; }
      });
      a.freeze(true); a.teleport({ x: ax + (rows.length > 1 ? 0 : gap * 0.6), z: az + (rows.length > 1 ? 0 : gap * 0.6) });
      return rows.length;
    }, { sheet, ax, az, gap: +opt('gap', 3.2), per: +opt('per', 6), rot: +opt('rot', 30) });
    for (const clock of opt('clocks', opt('clock', '0.3')).split(',')) {
      await page.evaluate(c => { window.__ad.env.setClock(+c); window.__ad.closeModals(); }, clock);
      await page.waitForTimeout(900); await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(300);
      const f = path.join(out, `${opt('name', 'parade')}-${si}${+clock > 0.6 ? 'n' : ''}.png`); await page.screenshot({ path: f }); console.log('shot', f, info);
    }
  }
} catch (e) { errors.push(String(e.stack || e)); }
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }

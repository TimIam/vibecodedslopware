#!/usr/bin/env node
// The body left behind looks like the character who fell (js/main.js bodyFigure): real deaths in a real page, offline and headless.
//   node aisle-of-the-damned/tools/body-check.mjs [--out <dir>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'shots', 'body'))), only = opt('only', '').split(',').filter(Boolean), part = p => !only.length || only.includes(p);
fs.mkdirSync(out, { recursive: true });
const { chromium } = await import('playwright-core').catch(() => createRequire(path.join(root, 'package.json'))('playwright-core'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
let failed = 0; const errors = [];
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : info); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  page.setDefaultTimeout(120000);
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 500)));
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  const shot = async name => { await wait(1500); await page.screenshot({ path: path.join(out, name + '.png'), timeout: 120000 }); console.log('shot', path.join(out, name + '.png')); };
  const size = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await wait(400); };
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&frozen&gfx=soft`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 120000 });
  const start = (cls, level, name) => ev(async o => {
    const A = window.__ad, I = await import('./js/items.js'), { rng } = await import('./js/rng.js');
    await A.newChar({ name: o.name, cls: o.cls }); A.closeModals(); A.setLevel(o.level); A.closeModals();
    window.mk = (seed, spec) => I.makeItem(rng(seed), spec); window.I_ = I;
    A.G.char.gold = 640; A.teleport('town'); A.freeze(true);
  }, { cls, level, name });
  const classes = opt('cls', 'bouncer,mender,shoplifter,wrangler').split(',');
  for (const cls of classes) {
    await start(cls, 20, 'Fallen');
    const r = await ev(async cls => {
      const A = window.__ad, G = A.G;
      const slots = ['head', 'shoulders', 'chest', 'hands', 'legs', 'feet'];
      slots.forEach((s, i) => { G.char.equip[s] = { type: 'gear', base: 'armor', slot: s, level: 20, rarity: 'epic', name: s, uid: 'x' + i }; });
      A.teleport('field', { zone: 'furrowfield' });
      A.teleport({ x: G.hero.x + 90, z: G.hero.z + 40 }); const [sx, sz] = [G.hero.x, G.hero.z];
      // the server's own look and body are checked by backend-corpse.mjs: here the one you leave is kept on show
      const items = [{ type: 'good', id: 'rat_tails', name: 'Rat Tails', qty: 2 }], put = async (o = {}) => {
        const b = G.leaveBody({ zone: 'furrowfield', x: G.hero.x, z: G.hero.z }, items, { name: 'a test' });
        const keep = { ...b, ...o, id: 'shot' + Math.random(), pending: false, items: items.map(i => ({ ...i })) };
        await G.deathBusy; return keep;
      };
      const mine = await put(), theirs = await put({ owner: 'someone', x: sx - 3, z: sz + 0.5, face: 2, look: { cls: 'mender', race: 'mosskin', gear: null, bag: false } }), cart = await put({ kind: 'cart', x: sx + 3, z: sz - 1 });
      const b = mine, show = () => { G.char.bodies = [mine, cart]; G.otherBodies = [theirs]; }; G.bodyTick = show; G.refreshBodies = async () => { show(); return { ok: true }; }; show();
      A.closeModals(); document.querySelector('#death')?.classList.add('hidden'); G.deathReport = null;
      A.teleport({ x: sx + 0.5, z: sz + 3.4 });
      for (let i = 0; i < 25; i++) { show(); A.step?.(50); A.render(); await new Promise(r => setTimeout(r, 120)); }
      return { cls: b.look?.cls, race: b.look?.race, gear: Object.keys(b.look?.gear || {}).length, items: b.items.length, want: G.char.race, shown: G.bodiesShown().length };
    }, cls);
    check(cls + ': the body is that character, dressed', r.cls === cls && r.race === r.want && r.gear >= 6 && r.shown === 3, JSON.stringify(r));
    await shot('body-' + cls); await page.screenshot({ path: path.join(out, 'near-' + cls + '.png'), clip: { x: 340, y: 150, width: 600, height: 400 } });
  }
  check('no page errors', !errors.length, errors.slice(0, 3).join(' | '));
} finally { await browser.close(); server.close(); }
console.log(failed ? failed + ' FAILED' : 'all good'); process.exit(failed ? 1 : 0);

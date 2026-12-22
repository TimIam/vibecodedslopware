#!/usr/bin/env node
// Shots of shops of every size, people and state, straight from js/shop-view.js on a made-up store (no save needed).
//   node aisle-of-the-damned/tools/art/shop-shots2.mjs --out DIR [--only name,name] [--zoom 1.6] [--gfx high] [--gpu] [--time]   (--time: ms of a finished frame as [near-best, quarter, median]; use it with --gpu)
// Each shot: size[,race][,stocked|empty][,busy][,day][,loft][,at=x/z][,zoom=n][,neighbor]; without --only, a standard set. Prints draws and triangles.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', '.')); fs.mkdirSync(out, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { chromium = createRequire(path.join(t, 'package.json'))('playwright-core').chromium; break; } catch { } }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((q, res) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, r));
const gfx = opt('gfx', 'high');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(opt('gpu', false) ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: +opt('w', 1400), height: +opt('h', 860) } })).newPage();
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 700)));
  page.on('console', m => { if ((m.type() === 'error' || /THREE|shader/i.test(m.text())) && !/GPU stall|404|WebGL-/.test(m.text())) errors.push(m.text().slice(0, 900)); });
  await page.goto(`http://localhost:${server.address().port}/aisle-of-the-damned/?gfx=${gfx}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(async () => { await window.__ad.newChar({ name: 'Smokey', cls: 'mender' }); });
  await page.waitForTimeout(500); await page.evaluate(() => { window.__ad.teleport('shop'); window.__ad.closeModals(); });
  await page.addStyleTag({ content: 'body > *:not(canvas):not(#game):not(#app) { opacity: ' + (opt('hud', false) ? 1 : 0) + ' !important; } #view { opacity: 1 !important; }' });
  await page.waitForTimeout(1200);
  const list = opt('only', null) ? String(opt('only')).split(';') : ['studio,empty', 'studio,stocked,busy', 'loft', 'stall,stocked,busy', 'small,hearthfolk,stocked,busy', 'medium,mosskin,stocked,busy', 'large,brassborn,stocked,busy', 'grand,tuskling,stocked,busy', 'grand,glimmerfae,stocked,busy'];
  let n = 0;
  for (const spec of list) {
    const r = await page.evaluate(async spec => {
      const P = spec.split(','), has = k => P.includes(k), val = k => P.find(p => p.startsWith(k + '='))?.slice(k.length + 1);
      const A = window.__ad, G = A.G, Shop = await import('./js/shop.js'), D = await import('./js/data.js'), City = await import('./js/city.js'), Home = await import('./js/home.js'), { rng } = await import('./js/rng.js'), I = await import('./js/items.js');
      const grid = { studio: [8, 8], stall: [12, 10], small: [18, 14], medium: [27, 19], large: [35, 25], grand: [44, 31] }, size = Object.keys(grid).find(has) || 'studio', [w, d] = grid[size];
      A.closeModals();
      if (has('loft')) { G.char.home = G.char.home || {}; A.teleport('loft'); A.freeze(false); return 'loft ' + G.mode; }
      A.teleport('shop');
      const s = G.shop; s.w = w; s.d = d; s.door = Math.floor(w / 2); s.stairs = size === 'studio' ? [7, 0] : null; s.fixtures.length = 0; s.customers.length = 0; s.nextFix = 1;
      const put = (t, x, z, rot = 0) => { const f = Shop.placeFixture ? Shop.placeFixture(s, t, x, z, rot) : null; return f; };
      const add = (type, x, z, rot = 0) => { const fp = Shop.footprint(type, rot); if (x < 0 || z < 0 || x + fp.w > w || z + fp.d > d - 1) return; const occ = Shop.occupied(s); for (let i = 0; i < fp.w; i++) for (let j = 0; j < fp.d; j++) if (occ.has((x + i) + ',' + (z + j)) || Math.abs(x + i - s.door) < 1) return; s.fixtures.push({ id: 'f' + s.fixtures.length + '_' + spec, type, x, z, rot, slots: Array.from({ length: D.FIXTURES[type].slots }, () => ({ item: null, price: 0 })) }); };
      if (!has('empty') || size !== 'studio') {
        add('fix_checkout', s.door + 2, d - 3);
        if (size === 'studio') { add('fix_shelf', 1, 3); add('fix_shelf', 5, 3); add('fix_fridge', 0, 0); add('fix_fridge', 1, 0); add('fix_bin', 1, 5); add('fix_bin', 2, 5); }
        else {
          for (let z = 0, row = 0; z < d - 4; z += 3, row++) for (let x = 1; x < w - 2; x += 1) {
            const sec = Math.floor(x / 9) + Math.floor(z / 9) * 2, t = z === 0 ? (x < w * 0.3 ? 'fix_fridge' : 'fix_shelf') : ['fix_shelf', 'fix_bin', 'fix_shelf', 'fix_armor_rack', 'fix_shelf', 'fix_bin'][sec % 6];
            if (x % 9 > 6) continue; add(t, x, z);
          }
        }
      }
      const rr = rng(42), mats = Object.values(I.MATERIALS || {}), dishes = ['dish_lantern_cod_and_chips', 'dish_golden_guppy_platter'];
      if (has('stocked')) for (const f of s.fixtures) f.slots.forEach((sl, i) => {
        if (rr() < 0.07) return; let item, k = rr();
        if (f.type === 'fix_armor_rack' || (f.type === 'fix_shelf' && k < 0.08)) item = D.makeGear(rr, 4, 0.5);
        else if (k > 0.8 && mats.length) { const ok = mats.filter(m => D.fixtureAccepts(f.type, { type: 'mat', id: m.id })); if (ok.length) { const m = ok[Math.floor(rr() * ok.length)]; item = { uid: 'm' + rr(), type: 'mat', id: m.id, name: m.name, qty: 1 + Math.floor(rr() * 9), rarity: 'common' }; } }
        if (!item) { const ok = Object.keys(D.GOODS).filter(id => D.fixtureAccepts(f.type, D.makeGood(id))); item = D.makeGood(ok[Math.floor(rr() * ok.length)], 1 + Math.floor(rr() * 7)); }
        sl.item = item; sl.price = 3 + Math.floor(rr() * 90);
      });
      window.__shopSpec = { race: P.find(p => ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'].includes(p)) || null, day: has('day') ? 1 : 0, mine: !has('neighbor') };
      return JSON.stringify([size, s.fixtures.length]);
    }, spec);
    // rebuild through the module itself, with the race and hour of the shot
    const info = await page.evaluate(async spec => {
      const P = spec.split(','), val = (k, d) => P.find(p => p.startsWith(k + '='))?.slice(k.length + 1) ?? d, V = await import('./js/shop-view.js'), A = window.__ad, G = A.G, sp = window.__shopSpec;
      if (!P.includes('loft')) {
        const o = V.debugRoom();
        const z = o.zone, scene = z.parent; for (const c of [...z.children]) z.remove(c);
        V.buildRoom({ scene, zone: z, hemi: { intensity: 0 }, sun: { intensity: 0 }, renderer: A.env.post.renderer, shop: G.shop, mine: sp.mine, owner: sp.mine ? 'Smokey' : 'Old Marrow', race: sp.race, day: sp.day, weather: val('weather', null) === null ? undefined : +val('weather') });
        const at = val('at', null); const h = G.hero; if (at) { const [a, b] = at.split('/').map(Number); h.x = a; h.z = b; } else { h.x = 0.5; h.z = 1; }
        if (P.includes('busy')) G.shop.open = true;
      }
      A.freeze?.(false);
      return 1;
    }, spec);
    if (spec.includes('busy')) for (let i = 0; i < 6; i++) await page.evaluate(() => window.__ad.step(2400));
    const zoom = +(spec.match(/zoom=([\d.]+)/)?.[1] || 0);
    if (zoom) { await page.mouse.move(640, 420); for (let i = 0; i < zoom; i++) await page.mouse.wheel(0, -100); }
    await page.evaluate(() => window.__ad.closeModals()); await page.waitForTimeout(+opt('wait', 3500));
    const st = await page.evaluate(() => { const i = window.__ad.env.post.renderer.info; i.autoReset = false; i.reset(); window.__ad.render(); const r = { calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures }; i.autoReset = true; return r; });
    if (opt('time', false)) st.ms = await page.evaluate(() => { const A = window.__ad, gl = A.env.post.renderer.getContext(), px = new Uint8Array(4), T = []; for (let i = 0; i < 40; i++) { const t = performance.now(); A.step(16); A.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); T.push(performance.now() - t); } T.sort((a, b) => a - b); return [T[2], T[10], T[20]].map(v => +v.toFixed(1)); });   // near-best, quarter, median: other programs on the machine spoil the median first
    const f = path.join(out, `${opt('prefix', 'v')}-${String(n++).padStart(2, '0')}-${spec.replace(/[^a-z0-9.]+/gi, '-')}.png`); await page.screenshot({ path: f });
    if (zoom) for (let i = 0; i < zoom; i++) await page.mouse.wheel(0, 100);          // (put zoomed shots last: the wheel stops at its end)
    console.log(r, JSON.stringify(st), f);
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].slice(0, 12).join('\n')); process.exitCode = 1; }

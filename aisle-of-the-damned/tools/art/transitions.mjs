#!/usr/bin/env node
// Measure transition CPU cost, worst rAF gap and main-thread stalls (1280x800, frozen sim).
//   node aisle-of-the-damned/tools/art/transitions.mjs [--swiftshader] [--gfx high|medium|low]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found'); }
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const gfx = opt('gfx', null);
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/${gfx ? '?gfx=' + gfx : ''}`;
const sw = opt('swiftshader', false);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(sw ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(url + (gfx ? '&' : '?') + 'seed=7&frozen&offline', { waitUntil: 'load' });
await page.waitForFunction(() => window.__ad?.ready);
try {
  if (opt('loading', false)) {
    // Match the UI screenshot suite's forced loading checks, then simulate
    // ordinary travel and an offline character resuming in Brindlemarket.
    for (const first of [true, false]) {
      if (!first) { await page.reload(); await page.waitForFunction(() => window.__ad?.ready); }
      await page.evaluate(async first => {
        const A = window.__ad, loading = A.ui.UI.Loading;
        loading.force = true; loading.hold = 500;
        await A.newChar({ name: 'FadeQA' });
        if (!loading.visible()) throw Error('No loading screen on join');
        if (!first && A.G.mode !== 'town') throw Error('Town save resumed in ' + A.G.mode);
      }, first);
      await page.waitForFunction(() => !window.__ad.ui.UI.Loading.visible());
      console.log('Join shows and clears', await page.evaluate(() => window.__ad.G.mode));
      if (!first) break;
      await page.evaluate(() => window.__ad.teleport('field', { zone: 'gillshade_glen' }));
      if (!await page.evaluate(() => window.__ad.ui.UI.Loading.visible())) throw Error('Missing forced zone fade');
      await page.waitForFunction(() => !window.__ad.ui.UI.Loading.visible());
      await page.evaluate(async () => {
        const A = window.__ad, loading = A.ui.UI.Loading;
        loading.force = false;
        Object.defineProperty(loading, 'auto', { value: false });
        for (const m of ['town', 'shop', 'town']) {
          A.teleport(m);
          if (loading.visible()) throw Error('Unexpected overlay on ' + m);
        }
        await A.G.save();
      });
      console.log('Forced fade cleared, ordinary shop and town travel stayed visible');
    }
    if (errors.length) throw Error(errors.join(' | '));
  } else {
  const data = await page.evaluate(async () => {
    const A = window.__ad, now = () => performance.now();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let longTask = 0;
    new PerformanceObserver(batch => { for (const e of batch.getEntries()) longTask = Math.max(longTask, e.duration); })
      .observe({ type: 'longtask' });
    let mark, previous = now(), worst = 0, stalls = 0, build = 0, draw = 0;
    const frame = t => { const d = t - previous; previous = t; worst = Math.max(worst, d); if (d > 50) stalls++; requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    for (const name of ['field','town','dungeon','begin','render']) {
      const original = A.env[name];
      A.env[name] = (...args) => {
        const t = now(), v = original(...args);
        if (name === 'render') draw = Math.max(draw, now() - t); else build += now() - t;
        return v;
      };
    }
    const rows = [];
    const measure = async (scene, fn, settle = 900) => {
      await new Promise(requestAnimationFrame);
      longTask = worst = stalls = build = draw = 0;
      mark = now();
      await fn();
      const sync = now() - mark;
      await wait(settle);
      rows.push({ scene, longTask, sync: Math.round(sync), build: Math.round(build), worstDraw: Math.round(draw), worstGap: Math.round(worst), stalls });
    };
    await measure('new hero', () => A.newChar({ name: 'Shopper' }), 2000);
    A.closeModals();
    const enter = (mode, zone) => measure(zone || mode, () => A.teleport(mode, { zone }));
    await enter('town');
    const town = A.env.S.group, neighbors = A.G.neighbors;
    A.G.neighbors = [{ ownerId: 'fixture-1', name: 'Fixture' }];
    A.render();
    if (town !== A.env.S.group || town.userData.houses[0]?.userData.ownerId !== 'fixture-1') throw Error('Neighbor house update failed');
    A.G.neighbors = neighbors; A.render();
    if (town !== A.env.S.group || town.userData.houses[0]?.userData.ownerId !== neighbors[0]?.ownerId) throw Error('Neighbor house removal failed');
    await enter('shop');
    for (const [idx, model] of ['villager','adventurer','disguised','villager'].entries()) {
      await measure(model + idx, () => {
        const shop = A.G.shop;
        shop.customers.push({ id: shop.nextCust++, model: 'customer_' + model, state: 'enter', x: shop.door + 0.5, z: shop.d - 0.5 - idx, face: Math.PI, path: [] });
        A.render();
      }, 500);
    }
    await enter('town');
    await enter('shop');
    await enter('town');
    await enter('field', 'middling_wood');
    await enter('field', 'gillshade_glen');
    await enter('field', 'middling_wood');
    await enter('town');
    return { gpu: !A.env.state().software, quality: A.env.quality, missing: A.models.missing, rows };
  });
  console.log(JSON.stringify(data));
  if (data.missing.length || errors.length) throw Error(JSON.stringify({ missing: data.missing, errors }));
  }
} finally { await browser.close(); server.close(); }

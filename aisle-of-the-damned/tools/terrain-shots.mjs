#!/usr/bin/env node
// Terrain streaming shots for Aisle of the Damned. Serves the repo root, loads the game in headless Chrome
// (playwright-core, SwiftShader unless --gpu), puts the hero at fixed spots in a set of zones and saves a
// screenshot of each to docs/art/terrain/<label>-<zone>-<spot>.png (gitignored). It also walks the camera across
// tile seams (shots every few metres) and, with --walk, runs the hero straight across the zone while it records
// how long the terrain streamer held each frame (env.tiles.stats(): the per-frame pump time, the longest single
// step). Exit code 1 on any page error or console error, or when a frame's pump time goes over --budget ms.
//
//   node aisle-of-the-damned/tools/terrain-shots.mjs [--label after] [--half 640] [--gfx high] [--gpu]
//       [--zones middling_wood,tinker_terraces] [--walk] [--budget 8] [--seed 7]
//   --label   file name prefix (before / after), default "after"
//   --half    temporary terrain size override (?half=N, read by scenery.js only; the zone's content stays as zone.js made it)
//   --walk    also run the frame-time walk (needs the streamer; skipped when env.tiles is missing)
//   --city    give the town js/city.js buildCity('brindlemarket') (TOWN.city, the scenery.js hook) before entering it
//   --legacy  serve the scenery files as they are in git HEAD (the whole-zone ground before streaming), for the
//             "before" shots and timings against today's zones
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const label = String(opt('label', 'after')), half = Number(opt('half', 0)) || 0, gfx = opt('gfx', null), budget = Number(opt('budget', 8));
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'art', 'terrain')));
fs.mkdirSync(out, { recursive: true });
async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found (npm install in the repo root, or set NODE_PATH)'); }
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const legacy = !!opt('legacy', false);
const server = http.createServer((req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (legacy && /^\/aisle-of-the-damned\/js\/scenery[-a-z]*\.js$/.test(u)) { try { const body = execFileSync('git', ['show', 'HEAD:' + u.slice(1)], { cwd: root, maxBuffer: 1 << 24 }); res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(body); } catch { res.writeHead(404); return res.end('nf'); } }
  let f = path.join(root, u); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const q = new URLSearchParams({ offline: '', seed: String(opt('seed', 7)), frozen: '', notutorial: '' });
if (gfx) q.set('gfx', gfx);
if (half) q.set('half', String(half));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?` + q.toString().replace(/=(&|$)/g, '$1');
const gpu = !!opt('gpu', false);
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: [...(gpu ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), '--mute-audio'] });

// zone -> spots. At the old size (HALF 60) the tile seams of a 128 m CHUNK run along x = 0 and z = 0, right through
// the plaza; at --half 640 they run every 128 m, so the seam walk crosses x = 128.
const ZONES = String(opt('zones', 'middling_wood,tinker_terraces,dewdrop_isle,coldstore_peaks,haggler_flats,wilted_orchard,foothill_lots')).split(',');
// spots by the zone's real size (zone.js HALF, or --half): the plaza, the field, far out, the edge, past the corner
const spots = H => [['centre', 6, 8], ['field', 30, -22], ['far', Math.round(H * 0.6), Math.round(-H * 0.45)], ['edge', H - 6, Math.round(H * 0.5)], ['corner', H + 4, H + 4]];
// walks across tile seams (CHUNK 128): x = 128 (tiles 0 | 1) and z = -128 (tiles -2 | -1)
const SEAM = [[122, -90], [128, -90], [134, -90], [-70, -122], [-70, -128], [-70, -134]];
let code = 0;
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 500)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|Failed to load resource/i.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__ad.newChar({ cls: 'mender', race: 'mosskin' }));
  await page.evaluate(() => { const A = window.__ad; A.closeModals(); document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); const st = document.createElement('style'); st.textContent = '#banner,#labels,#hud,.toast,#toasts{display:none!important}'; document.head.appendChild(st); });
  // wait until the streamer has nothing queued and no paint in flight (or a fixed time before streaming existed)
  const settle = async (ms = 1500) => {
    const has = await page.evaluate(() => !!window.__ad.env.tiles);
    if (!has) { await page.waitForTimeout(ms); return; }
    const t0 = Date.now();
    while (Date.now() - t0 < 30000) { await page.waitForTimeout(120); if (await page.evaluate(() => window.__ad.env.tiles.idle())) break; }
    await page.waitForTimeout(150);
  };
  const at = async (x, z) => { await page.evaluate(([x, z]) => { const A = window.__ad; A.closeModals(); A.teleport({ x, z }); A.render(); }, [x, z]); };
  const shot = async name => { const f = path.join(out, `${label}-${name}.png`); await page.screenshot({ path: f }); return f; };
  const saved = [];
  for (const zone of opt('only-walk', false) ? [] : [...ZONES, 'town']) {
    if (zone === 'town' && opt('city', false)) await page.evaluate(async () => { const { TOWN } = await import('/aisle-of-the-damned/js/game.js'); const { buildCity } = await import('/aisle-of-the-damned/js/city.js'); TOWN.city = buildCity('brindlemarket'); });
    const ms = zone === 'town' ? await page.evaluate(() => { const A = window.__ad; A.closeModals(); const t0 = performance.now(); A.teleport('town'); return performance.now() - t0; })
      : await page.evaluate(z => { const A = window.__ad; A.closeModals(); const t0 = performance.now(); A.teleport('field', { zone: z }); return performance.now() - t0; }, zone);
    console.log(`enter ${zone}: ${ms.toFixed(0)} ms (zone build, first frame)`);
    await page.evaluate(() => window.__ad.env.setClock?.(0.3));
    await settle(2500);
    const H = await page.evaluate(() => { const G = window.__ad.G; return Array.isArray(G.zone?.half) ? G.zone.half[0] : (G.zone?.half || 60); });
    const hh = Math.max(H, half || 0);
    for (const [name, x, z] of zone === 'town' ? (opt('city', false) ? [['city-centre', 4, 10], ['city-avenue', 0, 120], ['city-plots', 150, -100], ['city-river', 258, 60], ['city-edge', 320, -200]] : [['centre', 2, 8], ['street', 0, 20], ['edge', 26, -20]]) : spots(hh)) {
      await at(x, z); await settle(900); saved.push(await shot(`${zone}-${name}`));
    }
    if (zone === ZONES[0]) for (const [x, z] of SEAM) { await at(x, z); await settle(600); saved.push(await shot(`${zone}-seam-${x}_${z}`)); }
  }
  // back to the first zone: its tiles come out of the cache (they must be put back on screen)
  if (!opt('only-walk', false)) {
    await page.evaluate(z => { const A = window.__ad; A.closeModals(); A.teleport('field', { zone: z }); A.teleport({ x: 30, z: -22 }); A.render(); }, ZONES[0]);
    await settle(1500); saved.push(await shot(`${ZONES[0]}-revisit-field`));
  }
  console.log(`saved ${saved.length} shots to ${out}`);
  // the frame-time walk: run straight across the first zone at 6 m/s, one 60 Hz frame at a time, and read what the
  // streamer cost each frame. Simulated: the hero is moved by hand so the walk is the same every run.
  if ((opt('walk', false) || opt('only-walk', false)) && await page.evaluate(() => !!window.__ad.env.tiles)) {
    await page.evaluate(z => { const A = window.__ad; A.closeModals(); A.teleport('field', { zone: z }); const G = A.G, H = Math.min(320, (Array.isArray(G.zone.half) ? G.zone.half[0] : G.zone.half) - 10); A.teleport({ x: -H, z: 40 }); A.render(); }, ZONES[0]);
    await settle(2500);
    const res = await page.evaluate(async () => {
      const A = window.__ad, T = A.env.tiles, G = A.G, H = Math.min(320, (Array.isArray(G.zone.half) ? G.zone.half[0] : G.zone.half) - 10);
      T.stats(true);
      const frame = () => new Promise(r => requestAnimationFrame(() => r()));
      const per = [], x0 = -H, x1 = H, z = 40, speed = 6 / 60 * 4;       // 4x running speed across up to 640 m: a hard case
      for (let x = x0; x <= x1; x += speed) { A.teleport({ x, z }); await frame(); const s = T.stats(); per.push(s.lastFrame); }
      const s = T.stats();
      per.sort((a, b) => a - b);
      return { frames: per.length, p50: per[per.length >> 1], p95: per[Math.floor(per.length * 0.95)], p99: per[Math.floor(per.length * 0.99)], max: per[per.length - 1], over8: per.filter(v => v > 8).length, slow: per.slice(-5).map(v => +v.toFixed(1)), step: s.maxStep, stepKind: s.maxKind, fallback: s.fallback || 0, sync: s.sync, built: s.built, evicted: s.evicted, live: s.live, lod0: s.lod0, worker: s.worker, workerMsPerJob: s.worker ? +(s.workerMs / s.worker).toFixed(1) : 0 };
    });
    console.log('walk:', JSON.stringify(res));
    if (res.max > budget) { console.log(`FAIL a frame held the streamer ${res.max.toFixed(2)} ms (budget ${budget})`); code = 1; }
  }
  // a rebuilt tile must be the same tile: fingerprint the tile under the hero, throw it away, let it rebuild, compare
  if (await page.evaluate(() => !!window.__ad.env.tiles?.signature)) {
    await page.evaluate(z => { const A = window.__ad; A.closeModals(); A.teleport('field', { zone: z }); A.teleport({ x: -70, z: -60 }); A.render(); }, ZONES[0]);
    await settle(2000);
    const key = await page.evaluate(() => Math.floor(window.__ad.G.hero.x / 128) + ',' + Math.floor(window.__ad.G.hero.z / 128));
    const a = await page.evaluate(k => window.__ad.env.tiles.signature(k), key);
    await page.evaluate(k => { const A = window.__ad; A.env.tiles.drop(k); A.teleport({ x: A.G.hero.x + 200, z: A.G.hero.z }); A.render(); }, key);   // build it elsewhere first: the rebuild comes from the worker this time
    await settle(1500);
    await page.evaluate(k => { const T = window.__ad.env.tiles; T.drop(k); }, key);
    await page.evaluate(() => { const A = window.__ad; A.teleport({ x: A.G.hero.x - 200, z: A.G.hero.z }); A.render(); });
    await settle(2000);
    const b = await page.evaluate(k => window.__ad.env.tiles.signature(k), key);
    const same = JSON.stringify(a) === JSON.stringify(b);
    console.log(`rebuild tile ${key}: ${same ? 'identical' : 'DIFFERENT'} (${a ? Object.keys(a.items).length : 0} instance sets, ${a?.verts} vertices)`);
    if (!same) { console.log(' before', JSON.stringify(a)); console.log(' after ', JSON.stringify(b)); code = 1; }
  }
  // the counters the leak check reads, for the record
  console.log('gpu:', JSON.stringify(await page.evaluate(() => { const i = window.__ad.env.post.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length, calls: i.render.calls, triangles: i.render.triangles }; })));
} finally { await browser.close(); server.close(); }
for (const e of errors) { console.log('ERROR', e); code = 1; }
if (!errors.length) console.log('ok   no page or console errors');
process.exit(code);

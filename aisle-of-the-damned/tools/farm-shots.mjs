#!/usr/bin/env node
// Farming screenshots (js/farm-view.js, js/ui-farm.js): every state of the card, the seed picker, a run through a grand
// yard, the Farming page, the toast and the tips, by day and by night, on a desk and on a phone. The farm behind it is
// tools/farm-fake.mjs. Until js/yard-view.js is there the yard is a lawn drawn here.
//   node aisle-of-the-damned/tools/farm-shots.mjs [--shots <dir>] [--with <game folder>,...] [--only card,yard,night,page,grand,tips,phone]
// Each part is its own small browser run; one part must be done in three minutes.
// --with: more game folders to look in for files this one has not got (the models, while others are making them)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'farm-play'))), others = opt('with', '').split(',').filter(Boolean).map(d => path.resolve(d));
const first = opt('first', '').split(',').filter(Boolean);      // --first <file>,...: files to take from the --with folders although they are here too
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (let t = root; path.dirname(t) !== t; t = path.dirname(t)) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  return createRequire('C:/Projects/vibecodedslopware/package.json')('playwright-core');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const YARD = fs.existsSync(path.join(here, '..', 'js', 'yard-view.js'));
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) || first.some(x => p.endsWith(x))) f = others.map(o => path.join(o, p.replace(/^\/aisle-of-the-damned\//, ''))).find(x => fs.existsSync(x)) || f;
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  if (!YARD && /aisle-of-the-damned[\\/]js[\\/]main\.js$/.test(f)) return res.end(fs.readFileSync(f, 'utf8').replace('env.begin(G.mode, zone);', "env.begin(G.mode === 'yard' ? 'field' : G.mode, zone); if (G.mode === 'yard') window.__lawn(zone, THREE);"));
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => { server.listen(0, '127.0.0.1', r); });
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&offline&fullflow&nointro=1&tips=1&gfx=${opt('gfx', 'medium')}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let code = 0;
const stop = setTimeout(async () => { console.error('stopped: three minutes are up'); await browser.close().catch(() => {}); process.exit(1); }, 180e3 * Math.max(1, opt('only', 'a,b,c,d,e,f').split(',').length));
async function session(tag, viewport, work) {
  const page = await (await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: viewport.width < 700, isMobile: viewport.width < 700 })).newPage(); page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(tag + ': ' + (e.stack || e.message || e))); page.on('console', m => { if (/farm/i.test(m.text()) && m.type() !== 'log') errors.push(tag + ': ' + m.text()); });
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async name => { await ev(() => { window.__ad.render(); window.__ad.render(); }); await page.waitForTimeout(450); await page.screenshot({ path: path.join(shots, `${tag}-${name}.png`), timeout: 60000 }); console.log('shot', tag, name); };
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    // software rendering is slow: once the world is up nothing is drawn but what a shot asks for
    const raf = window.requestAnimationFrame.bind(window), held = []; window.requestAnimationFrame = f => (window.__hold ? held.push(f) : raf(f));
    try { localStorage.setItem('aotd.tips.v1', JSON.stringify(Object.fromEntries(['move', 'camera', 'quest', 'target', 'skills', 'loot', 'bag', 'gear', 'gather', 'fishing', 'craft', 'map', 'homeless', 'cc'].map(k => [k, 1])))); } catch { }
    window.__lawn = (zone, THREE) => { const L = window.__ad.G.farmLayout(), m = new THREE.Mesh(new THREE.PlaneGeometry((L?.w || 30) + 14, (L?.d || 30) + 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5d7f3c', roughness: 1 })); m.position.set(0, -0.01, (L?.d || 30) / 2); m.receiveShadow = true; m.userData.own = true; zone.add(m); };
  });
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await ev(() => window.__ad.newChar({ name: 'Tull', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 40000 });
  await ev(async real => {
    const A = window.__ad, G = A.G, { createFake } = await import('./tools/farm-fake.mjs'); A.closeModals(); document.querySelectorAll('#intro, .intro').forEach(x => x.remove());
    window.__hold = true; window.S = createFake({ G, Net: A.net, grid: [18, 14], now: Date.now() }).plug(); window.__grid = real ? (await import('./js/yard.js')).yardGrid(G) : null; if (window.__grid) window.S.grid = [...window.__grid];
    window.toYard = async (kind = 'bed', slot = 0, clock = 0.3) => {
      await G.farmLoad(); if (G.mode !== 'yard') { if (real) { G.enter('yard'); for (let i = 0; i < 40 && G.mode !== 'yard'; i++) await new Promise(r => { setTimeout(r, 50); }); } else { G.mode = 'yard'; G.world.ents = G.world.ents.filter(e => e === G.hero); G.world.canStand = () => true; if (G.world.colliders) G.world.colliders = []; } }
      const all = G.farmLayout()[kind + 's'], p = all[slot % all.length]; G.hero.x = p.x + 0.3; G.hero.z = p.z + (kind === 'tree' ? 1.5 : 1.05); G.hero.face = Math.PI; A.env.setClock(clock); A.closeModals(); A.render();
    };
    window.settle = async (ms = 60) => { for (let i = 0; i < 6; i++) { await new Promise(r => { setTimeout(r, ms / 6); }); A.render(); } };
  }, YARD);
  try { await work({ page, ev, shot }); } finally { await page.context().close(); }
}
const fill = async grand => { const S = window.S, C = ['crop_lumpy_potato', 'crop_crooked_carrot', 'crop_moss_cabbage', 'crop_pale_pumpkin', 'crop_scorched_corn', 'crop_snow_pea', 'crop_bog_onion', 'crop_grave_beet', 'crop_cinder_yam', 'crop_frost_radish'], F = ['crop_bruised_apple', 'crop_puddle_pear', 'crop_coffin_plum', 'crop_ember_cherry', 'crop_glacier_peach'];
  S.grid = window.__grid ? [...window.__grid] : grand ? [48, 34] : [27, 19]; S.plots.length = 0; await window.__ad.G.farmLoad(); const L = [window.__ad.G.farm.yard.beds, window.__ad.G.farm.yard.trees];
  for (let i = 0; i < L[0]; i++) if (i % 9 !== 8) S.grow('bed', i, C[i % C.length], [0.1, 0.35, 0.6, 0.85, 1][(i * 3) % 5], { watered: i % 3 === 0, compost: i % 4 === 0 });
  for (let i = 0; i < L[1]; i++) if (i % 5 !== (grand ? 4 : L[1] < 3 ? 1 : 3)) S.grow('tree', i, F[i % 5], [1, 0.5, 0.75, 1][i % 4], { grown: i % 4 !== 1 }); };
try {
  const only = opt('only', '').split(',').filter(Boolean), DESK = { width: 960, height: 540 }, PHONE = { width: 390, height: 844 };
  const kit = async () => { window.S.learn(12); for (const [id, n] of [['crop_lumpy_potato', 7], ['seed_crooked_carrot', 3], ['crop_bog_onion', 2], ['sapling_bruised_apple', 1], ['farm_compost', 2]]) await window.S.give(id, n); };
  const PARTS = {
    card: [DESK, async ({ page, ev, shot }) => {
      await ev(kit); await ev(async () => { await window.toYard('bed', 1); await window.settle(200); }); await shot('1-empty-bed');
      await page.keyboard.press('e'); await ev(() => window.settle()); await shot('2-picker'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await ev(() => window.settle(300)); await shot('3-planted');
      console.log('planted by keys:', await ev(() => JSON.stringify(window.S.plots.map(p => [p.kind, p.slot, p.crop]))));
      await ev(async () => { const S = window.S, G = window.__ad.G; await G.farmAct('bed', 1); S.tick(12 * 60e3); await G.farmAct('bed', 1); await window.settle(600); }); await shot('4-watered-compost');
      await page.click('#farmcard [data-k="uproot"]'); await shot('5-uproot-confirm'); await ev(async () => { document.querySelector('#confirm').classList.add('hidden'); window.S.tick(60 * 60e3); await window.settle(600); }); await shot('6-ripe');
    }],
    yard: [DESK, async ({ page, ev, shot }) => {
      await ev(kit); await ev(fill, false); await ev(async () => { await window.toYard('bed', 6); await window.settle(700); }); await shot('1-day');
      await ev(async () => { await window.toYard('tree', 0); await window.settle(500); }); await shot('2-tree-ripe'); await ev(async () => { await window.toYard('tree', window.__grid ? 1 : 3); await window.settle(300); }); await page.keyboard.press('e'); await ev(() => window.settle()); await shot('3-tree-picker'); await page.keyboard.press('Escape');
    }],
    night: [DESK, async ({ ev, shot }) => { await ev(kit); await ev(fill, false); await ev(async () => { await window.toYard('bed', 6, 0.92); await new Promise(r => { setTimeout(r, 900); }); }); await shot('1-yard'); }],
    page: [DESK, async ({ page, ev, shot }) => {
      await ev(async () => { const A = window.__ad; await A.G.farmLoad(); A.craftPage('farming'); A.panel('craft'); }); await shot('1-not-learned'); await page.click('#craft .learnbox [data-sec="farming"]'); await page.click('#craft .learnbox [data-sec="lumberjacking"]');
      await ev(kit); await ev(fill, false); await ev(async () => { window.S.beast('cow'); window.S.beast('sheep', { ready_at: window.S.now - 1 }); await window.toYard('bed', 6); window.__ad.G.ui = 'farm'; await window.settle(); }); await shot('2-learned');
      await ev(async () => { const G = window.__ad.G; window.S.delay = 60; G.farmPause = 200; window.__p = G.farmAll('water'); await window.settle(900); }); await shot('3-running'); await ev(async () => { window.__ad.G.farmStop(); await window.__p; window.S.delay = 0; });
      await ev(async () => { const G = window.__ad.G; G.mode = 'field'; window.S.dead = true; await G.farmLoad(); G.ui = 'farm'; await window.settle(); }); await shot('4-no-word');
    }],
    grand: [DESK, async ({ ev, shot }) => {
      await ev(kit); await ev(fill, true); await ev(async () => { await window.toYard('bed', 22); const G = window.__ad.G; window.S.delay = 60; G.farmPause = 60; window.__p = G.farmAll('water'); await window.settle(500); }); await shot('1-run'); await ev(async () => { window.__ad.G.farmStop(); await window.__p; window.S.delay = 0; }); console.log('view', JSON.stringify(await ev(() => window.__ad.farmView())));
      await ev(async () => { const L = window.__ad.G.farmLayout(); window.__ad.overview(0, L.d / 2, L.d * 0.8); await window.settle(300); }); await shot('2-above');
    }],
    tips: [DESK, async ({ page, ev, shot }) => {
      await ev(async () => { const G = window.__ad.G; await window.toYard(); G.farmNews = { n: 3, names: ['Lumpy Potato', 'Crooked Carrot'], crop: 'crop_lumpy_potato', id: 99 }; const st = window.setTimeout; window.setTimeout = () => 0; window.__ad.render(); window.setTimeout = st; });      // held: it lives shorter than a shot takes here
      console.log('toast:', await ev(() => document.querySelector('.toast.t-farm')?.textContent || 'NONE')); await shot('1-toast');
      for (const id of ['wildcrop', 'seed', 'yard']) { await ev(id => { window.__ad.ui.UI.Tips.force?.(id); }, id); await page.waitForTimeout(300); await shot('2-' + id); }
    }],
    phone: [PHONE, async ({ page, ev, shot }) => {
      await ev(kit); await ev(fill, false); await ev(async () => { await window.toYard('bed', 8); await window.settle(500); }); await shot('1-empty-bed'); await page.click('#farmcard [data-k="do:plant"]'); await ev(() => window.settle()); await shot('2-picker');
      await page.click('#farmcard [data-k^="seed:"]'); await ev(() => window.settle(300)); await shot('3-planted'); console.log('planted by touch:', await ev(() => window.S.plots.find(p => p.slot === 8 && p.kind === 'bed')?.crop));
      await page.click('#farmcard [data-k="page"]'); await ev(() => window.settle()); await shot('4-page'); await ev(() => document.querySelector('#farm-animals')?.scrollIntoView()); await shot('5-page-below');
    }],
  };
  for (const [tag, [size, work]] of Object.entries(PARTS)) if (!only.length || only.includes(tag)) await session(tag, size, work);
} catch (e) { console.error(e); code = 1; } finally { clearTimeout(stop); await browser.close(); server.close(); }
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 12)); code = 1; }
process.exit(code);

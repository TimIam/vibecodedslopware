#!/usr/bin/env node
// The horses in the real page, headless: finding a hub, its stable by day and night, the window and the map, a ride through
// three zones, a ride skipped by key, the recall button and its cooldown, every race in the saddle; with pictures.
//   node aisle-of-the-damned/tools/horses-check.mjs [--shots <dir>] [--only a,b] (parts: look, find, ride, recall, races)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'horses'))), only = opt('only', '').split(',').filter(Boolean), want = p => !only.length || only.includes(p);
fs.mkdirSync(shots, { recursive: true });
let pw = null;
for (const t of [root, path.resolve(root, '..', '..', '..'), process.env.AOTD_MODULES, 'C:/Projects/vibecodedslopware']) if (t && !pw) try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { }
if (!pw) throw Error('playwright-core not found (npm install in the repo root)');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root)) return r.writeHead(403).end(); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, info); };
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 500))); page.on('console', m => { if (m.type() === 'error' && !/404|GPU stall|WebGL|swiftshader/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
  const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms), step = ms => ev(m => { window.__ad.step(m); }, ms);
  const shot = async (n, settle = 900) => { await ev(() => window.__ad.render()); await wait(settle); await ev(() => window.__ad.render()); await page.screenshot({ path: path.join(shots, n + '.png'), timeout: 120000 }); console.log('shot', n); };
  const tod = t => ev(t => window.__ad.env.setClock(t), t);
  const start = async (race, cls = 'bouncer', name = 'Rider') => {
    await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline`, { waitUntil: 'load', timeout: 90000 }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
    await ev(o => window.__ad.newChar(o), { name, race, cls, ruleset: 'pve' }); await page.waitForFunction(() => window.__ad.G.mode !== 'title', null, { timeout: 60000 });
    await ev(() => { const A = window.__ad; A.closeModals(); A.setLevel(6); A.closeModals(); }); await tod(0.3);
  };
  const go = (zone, at) => ev(([zone, at]) => { const A = window.__ad, G = A.G; if (zone === 'town') G.enter('town', at ? { at } : {}); else G.enter('field', { zone, ...(at ? { at } : {}) }); A.render(); A.closeModals(); }, [zone, at]);
  const toStable = async () => { await ev(() => { const G = window.__ad.G, s = G.stableHere(); G.hero.x = s.out[0]; G.hero.z = s.out[1]; G.hero.face = Math.atan2(s.x - G.hero.x, s.z - G.hero.z); }); await step(500); };
  await start('hearthfolk');

  if (want('look')) try {
    for (const [z, n] of [['millbrook_downs', 'downs'], ['town', 'town'], ['gillshade_glen', 'glen'], ['icebox_steppe', 'steppe']]) { await go(z); await step(600); await toStable(); await ev(() => { document.querySelector('#pathcard').style.visibility = 'hidden'; }); await wait(3500); await shot('look-' + n + '-day', 1500); if (n !== 'steppe') { await tod(0.85); await shot('look-' + n + '-night', 1500); await tod(0.3); } }
  } catch (e) { bad++; console.log('ERR', e.stack); }
  await ev(() => { document.querySelector('#pathcard').style.visibility = ''; });
  if (want('find')) try {
    await ev(() => { window.__ad.G.char.quests.paths = []; }); await go('millbrook_downs', [90, 0]); await step(600);
    check('the zone alone does not find the hub', !(await ev(() => window.__ad.G.knowsPlace('millbrook_downs'))));
    await ev(() => { const h = window.__ad.G.hero; h.x = 20; h.z = 0; }); await step(1000);
    check('walking in finds it', await ev(() => window.__ad.G.knowsPlace('millbrook_downs')));
    check('and says so on a card', await page.isVisible('#pathcard'), await page.textContent('#pathcard')); await shot('find-card');
    await ev(() => { window.__ad.G.char.quests.paths.push('the_tollroad', 'scarecrow_ridge'); window.__ad.G.char.gold = 60; });
    await toStable(); await ev(() => { const G = window.__ad.G, s = G.stableHere(), d = Math.hypot(G.hero.x - s.x, G.hero.z - s.z); G.hero.x = s.x + (G.hero.x - s.x) * 1.6 / d; G.hero.z = s.z + (G.hero.z - s.z) * 1.6 / d; }); await step(300); await page.keyboard.press('e'); await step(200); await wait(400);
    check('E at the stablehand opens the window', await page.isVisible('#panel-stable .st-row')); await wait(2000); await shot('window', 2500);
    await page.click('#panel-stable .st-map'); await wait(900); await ev(() => window.__ad.render()); check('the window makes way for the map', await ev(() => document.querySelector('#panel-stable').classList.contains('hidden'))); await page.mouse.move(640, 100); await wait(2500); await shot('map', 2500);
    check('the map says what a click does', /horseshoe/.test(await page.textContent('#map-note')));
    await page.click('#worldmap .z[data-z="scarecrow_ridge"] .hit', { force: true }); await wait(400);
    check('a click on the map rides there', (await ev(() => window.__ad.rideState()?.to)) === 'scarecrow_ridge');
    await step(2500); await page.keyboard.press('e'); await step(200);
    check('E skips to the end', await ev(() => !window.__ad.rideState() && window.__ad.G.zoneId === 'scarecrow_ridge')); await shot('skipped');
  } catch (e) { bad++; console.log('ERR', e.stack); }
  if (want('ride')) try {
    await go('furrowfield'); await ev(() => { const G = window.__ad.G; G.char.quests.paths = ['the_tollroad']; G.char.gold = 100; }); await toStable(); await wait(1500);
    const r = await ev(() => { const r = window.__ad.ride('the_tollroad'); return { ...r }; }); check('a ride is booked', r.ok, JSON.stringify(r));
    await step(700); await shot('ride-1-off'); await step(2300); await shot('ride-2-road');
    const zones = []; let n = 0, moved = 0, last = null;
    for (let t = 0; t < 70; t += 0.5) { await step(500); const s = await ev(() => { const A = window.__ad, G = A.G; return { z: G.zoneId, r: A.rideState(), x: G.hero.x, zz: G.hero.z, v: G.travelState.veil }; }); if (!s.r) break; if (zones.at(-1) !== s.z) { zones.push(s.z); n = 0; } if (last?.z === s.z) moved += Math.min(8, Math.hypot(s.x - last.x, s.zz - last.zz)); last = s; if (++n === 5) await shot('ride-3-' + s.z); }
    check('through every zone on the way', zones.length >= 3, zones.join(' > ')); check('and ridden, not jumped', moved > 200, moved.toFixed(0) + ' m');
    check('to the stable there', await ev(() => { const G = window.__ad.G, s = G.stableHere(); return G.zoneId === 'the_tollroad' && Math.hypot(G.hero.x - s.out[0], G.hero.z - s.out[1]) < 0.6; })); await shot('ride-4-there');
    await ev(() => { window.__ad.ride('town'); }); await step(4000); await tod(0.85); await shot('ride-5-night'); await ev(() => window.__ad.skipRide()); await tod(0.3); await step(300);
    check('Brindlemarket is free', (await ev(() => window.__ad.G.mode)) === 'town');
  } catch (e) { bad++; console.log('ERR', e.stack); }
  if (want('recall')) try {
    await go('millbrook_downs', [40, 10]); await step(400);
    for (const [w, h] of [[1920, 1080], [1280, 720]]) {
      await page.setViewportSize({ width: w, height: h }); await wait(500); await shot(`recall-${h}`);
      const hit = await ev(() => { const b = document.querySelector('#recall').getBoundingClientRect(), out = []; for (const id of ['actionbar', 'chat', 'objectives', 'topright', 'me', 'petbar', 'gold', 'castbar', 'prompt']) { const e = document.getElementById(id); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') continue; const r = e.getBoundingClientRect(); if (r.width > 2 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top) out.push(id); } for (const q of document.querySelectorAll('#menubar .micro button, #menubar .register')) { const r = q.getBoundingClientRect(); if (r.left < b.right - 0.5 && r.right > b.left + 0.5 && r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5) out.push('menu'); } return { out, on: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, b: [b.left, b.top, b.right, b.bottom].map(Math.round) }; });
      check(`the button is on the screen and covers nothing at ${w}x${h}`, hit.on && !hit.out.length, JSON.stringify(hit));
    }
    await page.keyboard.press('t'); await step(3000); check('T casts', await ev(() => window.__ad.G.recallState().casting)); await shot('recall-cast');
    await ev(() => { window.__ad.G.hero.x += 1.5; }); await step(100); check('a step breaks it', !(await ev(() => window.__ad.G.recallState().casting)));
    await page.click('#recall'); await step(6300); check('the button takes you to your door', await ev(() => { const G = window.__ad.G, a = G.recallHome(); return (G.mode === 'town' ? 'town' : G.zoneId) === a.place && Math.hypot(G.hero.x - a.x, G.hero.z - a.z) < 1; }));
    await wait(1500); await step(300); await shot('recall-home', 1500); check('and counts ten minutes', /^(9|10) min$/.test(await page.textContent('#recall span')), await page.textContent('#recall span'));
  } catch (e) { bad++; console.log('ERR', e.stack); }
  if (want('races')) for (const [race, cls] of [['hearthfolk', 'mender'], ['mosskin', 'hexer'], ['brassborn', 'shoplifter'], ['tuskling', 'bouncer'], ['glimmerfae', 'greeter']]) try {
    await start(race, cls).catch(e => check(race, false, e.message)); await go('millbrook_downs'); await toStable(); await wait(1500); await ev(() => { window.__ad.ride('town'); }); await step(3600); await wait(1500);
    await ev(() => { const r = window.__ad.rig; r.zoom = 2.2; }); await step(30); await shot('race-' + race); await step(33); await shot('race-' + race + '-b', 300);
  } catch (e) { bad++; console.log('ERR', e.stack); }
} catch (e) { bad++; console.log('ERR', e.stack); } finally { await browser.close(); server.close(); }
check('no errors in the page', !errors.length, errors.slice(0, 6).join('\n'));
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

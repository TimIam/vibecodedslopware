// The graphics settings on a real graphics card: every choice on the Graphics page changes what is drawn at once, goes
// back exactly, is kept over a reload, can be worked from the keyboard, and leaks nothing; Auto steps down when frames
// are slow, stays out of a player's own choice, and waits while loading or hidden; the frame rate limit holds.
//
//   node aisle-of-the-damned/tools/gfx-check.mjs [--shots <dir>]
//
// The settings' meaning is tested without a browser in tools/gfx.test.mjs.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const shots = process.argv.includes('--shots') ? path.resolve(process.argv[process.argv.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=7&frozen`, errors = []; let failed = 0;
const check = (name, ok, info = '') => { console.log(ok ? 'ok   ' : 'FAIL ', name, typeof info === 'string' ? info : JSON.stringify(info)); if (!ok) failed++; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(query = '', prefs = null) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  await page.addInitScript(p => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    if (p && !sessionStorage.__set) { sessionStorage.__set = 1; localStorage.setItem('aotd.prefs.v1', JSON.stringify(p)); }
    window.__burn = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(t => { const a = performance.now(); f(t); while (window.__burn && performance.now() - a < window.__burn); });      // __burn: every frame takes this many ms
  }, prefs);
  page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 400))); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  const load = async () => { await page.goto(url + query, { timeout: 90000 }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 }); await ev(async () => { const A = window.__ad; if (!A.G.char) { await A.newChar({ name: 'Gfx', race: 'hearthfolk', cls: 'bouncer' }); A.setLevel(12); } A.freeze(true); A.closeModals(); A.teleport('field', { zone: 'middling_wood' }); A.env.setClock(0.3); A.closeModals(); }); await calm(); };
  const calm = async () => { await sleep(400); await page.waitForFunction(() => window.__ad.env.tiles.idle(), null, { timeout: 60000 }); await sleep(300); };
  const panel = () => ev(() => { const A = window.__ad; A.closeModals(); if (document.querySelector('#panel-settings').classList.contains('hidden')) A.panel('settings'); document.querySelector('#settings [data-tab="graphics"]').click(); });
  const state = () => ev(() => { const s = window.__ad.ui.UI.Gfx.state(), r = window.__ad.env; return { ...s, canvas: document.querySelector('#view').width, saved: JSON.parse(localStorage.getItem('aotd.prefs.v1') || '{}') }; });
  const click = async g => { await page.locator(`#settings [data-gfx="${g}"]`).click(); await sleep(150); };
  await load(); return { ctx, page, ev, load, calm, panel, state, click };
}

try {
  // ---- a player's hands on the page
  const A = await open(), { page, ev } = A;
  await A.panel(); let s = await A.state();
  check('first visit: Auto, on a tier it names', s.pref === 'auto' && /Using (Low|Medium|High) now/.test(await page.locator('#settings .gfx-top small').textContent()), s.tier);
  // what the scene holds: everything a setting is supposed to change
  const drawn = () => ev(() => { const E = window.__ad.env, S = E.S, sc = S.group; let plants = 0; for (const t of S.ctx.tiles.values()) t.root.traverse(o => { if (o.isInstancedMesh && o.name !== 'contact') plants += o.count; }); const near = S.ctx.nearMeshes.map(m => m.geometry.instanceCount).join(); let sun = null, r = sc; while (r.parent) r = r.parent; r.traverse(o => { if (o.isDirectionalLight && o.shadow.mapSize.x && !sun) sun = o; }); return { w: document.querySelector('#view').width, cast: sun.castShadow, map: sun.shadow.mapSize.x, samples: E.post.samples, taps: E.post.taps, bloom: E.post.bloomOn, thin: E.post.thin, plants, near, fx: S.fx?.geometry.attributes.position.count, cells: S.ctx.spec.cells, tiles: S.ctx.tiles.size > 0 }; });
  await A.click('preset=high'); await A.calm(); const high = await drawn();
  await A.click('preset=custom'); s = await A.state(); check('Custom starts from what was on', s.pref === 'custom' && s.saved.gfxCustom.shadows === 'high' && JSON.stringify(await drawn()) === JSON.stringify(high));
  const each = [['shadows', 'off', d => !d.cast], ['shadows', 'low', d => d.map === 1024], ['shadows', 'medium', d => d.map === 1536], ['shadows', 'ultra', d => d.map === 4096], ['aa', '0', d => d.samples === 0], ['aa', '8', d => d.samples === 8], ['shade', 'off', d => d.taps === 0], ['bloom', 'off', d => !d.bloom],
    ['plants', 'off', d => d.plants < high.plants && d.near !== high.near], ['plants', 'ultra', d => d.plants > high.plants && d.near !== high.near], ['fx', 'low', d => d.thin < high.thin && !(d.fx >= high.fx)], ['fx', 'ultra', d => d.thin > high.thin && !(d.fx <= high.fx)], ['texture', 'low', d => d.cells === 128 && d.tiles]];
  for (const [k, v, ok] of each) {
    await A.click('preset=high'); await A.click(`${k}=${v}`); s = await A.state(); const now = await ev(() => window.__ad.env.gfx()); await A.calm(); const d = await drawn();
    check(`${k} ${v}: at once, and the preset turns to Custom`, s.pref === 'custom' && s.saved.gfxCustom[k] === v && ok(d), ok(d) ? '' : { d, high, now });
  }
  await A.click('preset=high'); await A.calm(); const back = await drawn(); check('High is exactly High again afterwards', JSON.stringify(back) === JSON.stringify(high), JSON.stringify(back) === JSON.stringify(high) ? '' : { back, high });
  const slider = page.locator('#settings [data-gres]'); await slider.focus(); for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft'); await sleep(200); s = await A.state();
  check('resolution by keyboard: ten steps down is half', s.pref === 'custom' && s.saved.gfxCustom.res === 50 && s.canvas === 640, [s.saved.gfxCustom.res, s.canvas]);
  check('the slider keeps the focus', await ev(() => document.activeElement?.matches('[data-gres]')));
  const at = await ev(() => { const h = window.__ad.G.hero; return [h.x, h.z]; });
  await page.locator('#settings [data-gfx="preset=low"]').focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await sleep(300); s = await A.state();
  check('arrows walk a row, Enter chooses, the focus stays, and the game hears none of it', s.pref === 'medium' && await ev(at => { const h = window.__ad.G.hero; return document.activeElement?.dataset.gfx === 'preset=medium' && !document.querySelector('#chat').classList.contains('active') && h.x === at[0] && h.z === at[1]; }, at), s.pref);
  const walk = new Set(); for (let i = 0; i < 60; i++) { await page.keyboard.press('Tab'); walk.add(await ev(() => document.activeElement?.dataset.gfx?.split('=')[0] || (document.activeElement?.matches('[data-gres]') ? 'res' : ''))); }
  check('Tab reaches every row', ['preset', 'res', 'shadows', 'aa', 'shade', 'bloom', 'plants', 'fx', 'texture', 'limit', 'counter', 'reset'].every(k => walk.has(k)), [...walk].join());
  await A.click('preset=custom'); s = await A.state(); check('the player\'s own mix is still there after trying presets', s.pref === 'custom' && s.saved.gfxCustom.res === 50);
  await A.click('counter=on'); await A.click('limit=30'); await sleep(2500); s = await A.state(); check('limit 30 draws 30', Math.abs(s.fps - 30) <= 3 && await page.locator('#fps').textContent() === s.fps + ' FPS', s.fps);
  await A.load(); s = await A.state(); check('everything is kept over a reload', s.pref === 'custom' && s.canvas === 640 && s.limit === 30 && s.shown, [s.pref, s.canvas, s.limit, s.shown]);
  await A.panel(); await A.click('reset=1'); await A.calm(); s = await A.state(); check('Reset graphics', s.pref === 'auto' && s.limit === 0 && !s.shown && s.canvas === 1280, [s.pref, s.canvas]);
  if (shots) await page.screenshot({ path: path.join(shots, 'graphics.png') });
  // indoors: the shop has a light of its own
  await ev(() => { window.__ad.closeModals(); window.__ad.teleport('shop'); }); await sleep(1500);
  const key = () => ev(() => { let k = null; window.__ad.env.S.group.traverse(o => { if (o.isDirectionalLight && o.userData.shadowFull) k = o; }); return k && [k.castShadow, k.shadow.mapSize.x, k.userData.shadowFull]; });
  const set = g => ev(async g => (await import('/aisle-of-the-damned/js/ui-prefs.js')).setAll(g), g);
  await set({ gfx: 'high' }); await sleep(200); const k0 = await key(); await set({ gfx: 'custom', gfxCustom: { shadows: 'off' } }); await sleep(200); const k1 = await key(); await set({ gfx: 'low' }); await sleep(200); const k2 = await key();
  check('shadows indoors follow too', k0 && k0[0] && k0[1] === k0[2] && !k1[0] && k2[0] && k2[1] === k0[2] / 2, [k0, k1, k2]);
  await ev(() => window.__ad.teleport('field', { zone: 'furrowfield' })); await A.calm(); s = await A.state(); check('and the next zone comes up in it', s.gfx.name === 'low' && await ev(() => window.__ad.env.S.ctx.spec.cells) === 128);
  // the debug menu's own choice holds until the player chooses
  await set({ gfx: 'auto' }); await ev(() => window.__ad.env.setQuality('low')); await A.panel(); s = await A.state(); const heldNote = await page.locator('#settings .gfx-top small').textContent();
  await A.click('preset=auto'); const s2 = await A.state(); check('the debug menu holds a preset until the player chooses again', s.gfx.name === 'low' && /debug/i.test(heldNote) && s2.gfx.name === s2.tier, [s.gfx.name, s2.gfx.name, s2.tier]);

  // ---- twenty changes of preset leave nothing behind
  const mem = async () => { await A.calm(); return ev(() => { const i = window.__ad.env.post.renderer.info.memory; return [i.geometries, i.textures]; }); };
  const lap = async () => { for (const t of ['low', 'ultra', 'medium', 'custom', 'high']) { await set(t === 'custom' ? { gfx: t, gfxCustom: { plants: 'off', texture: 'low', shadows: 'off', fx: 'ultra', aa: '8' } } : { gfx: t }); await sleep(120); } };
  await lap(); const m0 = await mem(); for (let i = 0; i < 4; i++) await lap(); const m1 = await mem();
  check('twenty changes of preset leak no geometry and no texture', m1[0] <= m0[0] + 4 && m1[1] <= m0[1] + 2, [m0, m1]);
  await A.ctx.close();

  // ---- Auto on a machine that cannot keep up
  const B = await open('', { gfx: 'auto', uiScale: 1.1, gfxAuto: null });
  await sleep(7000); s = await B.state(); const start = s.tier; check('an old save with Auto stays Auto and keeps the rest', s.pref === 'auto' && s.saved.uiScale === 1.1, start);
  await B.ev(() => { window.__burn = 45; }); await sleep(1500);
  await B.page.waitForFunction(t => window.__ad.ui.UI.Gfx.state().tier !== t, start, { timeout: 30000 }).catch(() => { }); s = await B.state();
  check('Auto steps down when frames are slow, says so and remembers it', s.tier !== start && s.gfx.name === s.tier && /slow/.test(s.why) && s.saved.gfxAuto.tier === s.tier && s.pref === 'auto', [start, s.tier, s.fps]);
  await B.ev(() => { window.__burn = 0; }); await B.load(); s = await B.state(); check('and starts there next time', s.pref === 'auto' && s.gfx.name === s.saved.gfxAuto.tier, s.gfx.name);
  await B.ctx.close();
  const C = await open('', { gfx: 'high' }); await C.ev(() => { window.__burn = 45; }); await sleep(26000); s = await C.state(); check('a player\'s own High is never touched', s.pref === 'high' && s.gfx.name === 'high' && s.fps < 26, [s.gfx.name, s.fps]); await C.ctx.close();
  const D = await open('&gfx=medium', { gfx: 'low' }); await D.panel(); s = await D.state();
  check('?gfx= wins, shows as locked and leaves the saved choice alone', s.gfx.name === 'medium' && s.saved.gfx === 'low' && await D.ev(() => [...document.querySelectorAll('#settings .gfx-top button, .gfx-rows button, .gfx-rows input')].every(b => b.disabled)) && /Fixed at Medium/.test(await D.page.locator('#settings .gfx-top small').textContent()));
  await D.ctx.close();
} catch (e) { check('ran to the end', false, String(e.stack || e)); }
check('no errors in the console', !errors.length, errors.slice(0, 5));
await browser.close(); server.close();
console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0);

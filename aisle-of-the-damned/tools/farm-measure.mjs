#!/usr/bin/env node
// A grand yard, empty and with every bed, tree hole and pasture place taken: what a frame costs.
//   node aisle-of-the-damned/tools/farm-measure.mjs [--gfx medium] [--shots <dir>] [--no-shots] [--spots beds] [--frames 7]
//   ... --night      one picture, nothing measured
// Draw calls and triangles are counted at the GL calls, shadows and passes included. The milliseconds are this machine's
// software renderer: compare them with each other only. 'script' is the same frame with the GL draws left out.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = args.includes('--no-shots') ? null : path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'farm-measure')));
if (shots) fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => { server.listen(0, '127.0.0.1', r); });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [], t0 = Date.now(); let bad = 0, n = 0, page = null;
const stop = setTimeout(async () => { console.error('stopped: three minutes are up'); await browser.close().catch(() => {}); process.exit(2); }, 180e3);
try {
  page = await (await browser.newContext({ viewport: { width: 960, height: 540 }, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(25000);
  page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    const D = Date.now.bind(Date); window.ahead = 0; Date.now = () => D() + window.ahead;
    const raf = window.requestAnimationFrame.bind(window), held = []; window.requestAnimationFrame = f => (window.still ? held.push(f) : raf(f));      // still: nothing is drawn but what is asked for
    window.gl_ = { draws: 0, tris: 0, off: false }; const P = WebGL2RenderingContext.prototype;
    for (const [k, at, inst] of [['drawElements', 1], ['drawArrays', 2], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) { const f = P[k]; P[k] = function (...a) { const c = window.gl_; c.draws++; if (a[0] === 4) c.tris += a[at] / 3 * (inst ? a[inst] : 1); if (!c.off) return f.apply(this, a); }; }
  });
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&nointro=1&offline&gfx=${opt('gfx', 'low')}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 120000 });
  await ev(async () => {
    const A = window.__ad, G = A.G; await A.newChar({ name: 'Tilly', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); window.still = true; A.closeModals(); document.querySelectorAll('#intro, .intro').forEach(x => x.remove());
    const { createFake } = await import('./tools/farm-fake.mjs'), City = await import('./js/city.js'), Farm = await import('./js/farming.js');
    const p = City.buildCity('brindlemarket').plots.find(q => q.tier === 'grand'); G.store = { ...G.store, id: p.id, grid: p.grid, city: 'brindlemarket', tier: 'grand' };
    const S = window.S = createFake({ G, Net: A.net, grid: p.grid, now: Date.now() }).plug(); S.learn(300); await S.sync(); await G.farmLoad(); G.enter('yard');
    const cap = window.cap = Farm.yardCap(p.grid), all = Object.values(Farm.PLANTS), beds = all.filter(w => w.kind !== 'tree').map(w => w.crop), trees = all.filter(w => w.kind === 'tree').map(w => w.crop);
    window.fill = async (t = i => [1, 0.5, 0.75, 1][i % 4]) => { S.plots.length = 0; S.animals.length = 0; for (let i = 0; i < cap.beds; i++) S.grow('bed', i, beds[i % beds.length], t(i)); for (let i = 0; i < cap.trees; i++) S.grow('tree', i, trees[i % trees.length], t(i), { grown: i % 4 !== 1 }); for (let i = 0; i < cap.animals; i++) S.beast(i % 5 < 2 ? 'cow' : 'sheep'); await G.farmLoad(); for (let i = 0; i < 30; i++) G.step(1 / 60); };
    window.settle = async n => { for (let i = 0; i < n; i++) { await new Promise(r => setTimeout(r, 30)); A.render(); } };
    window.stand = (x, z) => { G.hero.x = x; G.hero.z = z; G.step(1 / 60); };
    // the middle one of seven frames
    window.cost = async frames => {
      const c = window.gl_, px = new Uint8Array(4), gl = document.querySelector('canvas').getContext('webgl2') || null, once = off => { c.off = off; c.draws = c.tris = 0; const t = performance.now(); G.step(1 / 60); A.render(); if (!off && gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - t; c.off = false; return [ms, c.draws, Math.round(c.tris)]; };
      const mid = (off, n) => Array.from({ length: n }, () => once(off)).sort((a, b) => a[0] - b[0])[n >> 1]; await window.settle(frames > 3 ? 4 : 2); const f = mid(false, frames), s = mid(true, 15); return { draws: f[1], triangles: f[2], ms: +f[0].toFixed(1), script: +s[0].toFixed(1) };
    };
  });
  const cap = await ev(() => window.cap); console.log('grand yard:', JSON.stringify(cap), 'gfx', opt('gfx', 'low'));
  const spots = await ev(() => { const L = window.__ad.G.yard.layout, P = L.pasture, b = L.beds[L.beds.length >> 1], t = L.trees[L.trees.length >> 1]; return { beds: [b.x, b.z + 1.35], trees: [t.x, t.z + 1.6], pasture: [P.x, P.z + P.hd * 0.4] }; });
  if (!args.includes('--night')) {
    const out = {}; for (const full of [false, true]) { if (full) await ev(() => window.fill()); for (const [k, at] of Object.entries(spots).filter(([k]) => opt('spots', k).includes(k))) { await ev(([x, z]) => window.stand(x, z), at); out[k] = { ...out[k], [full ? 'full' : 'empty']: await ev(n => window.cost(n), +opt('frames', 7)) }; } }
    for (const [k, v] of Object.entries(out)) { console.log(k.padEnd(8), 'empty', JSON.stringify(v.empty)); console.log(''.padEnd(8), 'full ', JSON.stringify(v.full)); }
    if (shots) { await ev(at => window.stand(...at), spots.beds); await ev(() => window.settle(3)); await page.screenshot({ path: path.join(shots, 'full-day.png'), timeout: 60000 }); }
  } else {
    // Grave Beet, Gravebloom and the rest side by side: ripe, half grown, just up
    const at = await ev(async () => { await window.fill(); const S = window.S, L = window.__ad.G.yard.layout; S.plots.splice(0, S.plots.length, ...S.plots.filter(p => p.kind === 'tree')); const near = L.beds.map((b, i) => ({ i, b })).sort((a, b) => Math.hypot(a.b.x - L.beds[22].x, a.b.z - L.beds[22].z) - Math.hypot(b.b.x - L.beds[22].x, b.b.z - L.beds[22].z)); const C = ['crop_grave_beet', 'gravebloom', 'crop_lumpy_potato']; near.forEach((o, k) => S.grow('bed', o.i, C[k % 3], [1, 0.5, 0.75, 0.3][(k / 3 | 0) % 4])); await window.__ad.G.farmLoad(); const b = L.beds[22]; return [b.x, b.z + 1.35]; });
    await ev(async at => { window.stand(...at); await window.settle(1); window.__ad.env.setClock(0.8); await window.settle(6);      // the first picture builds the yard and sets its clock
     }, at); console.log('night', await ev(() => +window.__ad.env.S.dayNight.toFixed(2)), 'by the hero:', JSON.stringify(await ev(() => { const G = window.__ad.G, L = G.yard.layout; return S.plots.filter(p => p.kind === 'bed').map(p => ({ c: p.crop, x: +(L.beds[p.slot].x - G.hero.x).toFixed(1), z: +(L.beds[p.slot].z - G.hero.z).toFixed(1), t: +(1 - (p.ready_at - S.now) / Math.max(1, p.ready_at - p.planted_at)).toFixed(2) })).filter(o => Math.hypot(o.x, o.z) < 6); }))); n = 1;
    if (shots) await page.screenshot({ path: path.join(shots, 'planted-night.png'), timeout: 60000 });
  }
} catch (e) { bad++; console.error(String(e.stack || e).slice(0, 900)); }
finally { clearTimeout(stop); await browser.close().catch(() => {}); server.close(); }
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 8)); bad++; }
process.exit(bad ? 1 : 0);

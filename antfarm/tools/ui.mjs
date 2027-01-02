// The controls: node antfarm/tools/ui.mjs [outdir]   Watch card, wheel zoom, every food and tool, phone size, #embed, and one farm across two windows.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { chromium } from 'playwright-core';
const root = path.resolve(import.meta.dirname, '../..'), out = process.argv[2]; if (out) fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { const f = path.join(root, new URL(q.url, 'http://x').pathname); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, 'localhost', r)); const url = `http://localhost:${srv.address().port}/antfarm/farm.html`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0; const ok = (name, v, note = '') => { console.log((v ? 'ok   ' : 'FAIL ') + name + (note ? ': ' + note : '')); if (!v) bad++; };
const ready = (p) => p.waitForFunction(() => window.__af?.baked, null, { timeout: 25000 });
const run = (p, secs) => p.evaluate((n) => { const f = window.__af; f.act('seeds', f.home.x + f.antLen * 5, 20); f.act('sugar', f.home.x - f.antLen * 4, 20); for (let i = 0; i < n * 30; i++) f.sim(1 / 30); }, secs);
const shot = async (p, name) => { if (out) await p.screenshot({ path: path.join(out, name + '.png') }); };
const open = async (opts, hash = '', init) => { const c = await b.newContext(opts), p = await c.newPage(); p.setDefaultTimeout(8000); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); if (init) await p.addInitScript(init); await p.goto(url + hash); await ready(p); return p; };
async function desktop() {
  const p = await open({ viewport: { width: 1280, height: 720 } }); await run(p, 420);
  const at = await p.evaluate(() => { const f = window.__af, k = f.W / innerWidth, q = f.ants.find(a => a.q); return [q.x / k, q.y / k]; });
  await p.mouse.click(...at); await p.waitForTimeout(1500); const c = await p.evaluate(() => [document.getElementById('card').innerText, window.__af.cam.z]);
  ok('watch card', /Stop watching/.test(c[0]) && c[1] > 2, c[0].split('\n')[0] + ', zoom ' + c[1].toFixed(1)); await shot(p, 'ui-watch');
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200); ok('Esc stops watching', await p.evaluate(() => window.__af.cam.tz === 1 && document.getElementById('card').style.display === 'none'));
  await p.mouse.move(300, 400); for (let i = 0; i < 4; i++) await p.mouse.wheel(0, -240); await p.waitForTimeout(900); const z = await p.evaluate(() => window.__af.cam.z); ok('wheel zooms in', z > 1.4, z.toFixed(2));
  for (let i = 0; i < 9; i++) await p.mouse.wheel(0, 400); await p.waitForTimeout(900); ok('wheel zooms out', await p.evaluate(() => window.__af.cam.tz === 1));
  for (const t of ['sugar', 'seeds', 'honey', 'crumb', 'water']) { const n = await p.evaluate(() => window.__af.foods.length); await p.click(`[data-tool="${t}"]`); await p.mouse.click(900, 200); ok('drop ' + t, await p.evaluate(() => window.__af.foods.length) > n); }
  const open0 = () => p.evaluate(() => window.__af.sdAt(250 * window.__af.W / innerWidth, 560 * window.__af.W / innerWidth));
  await p.click('[data-tool="dig"]'); await p.mouse.click(250, 560); await p.waitForTimeout(500); ok('dig', await open0() > 0); await p.click('[data-tool="fill"]'); await p.mouse.click(250, 560); await p.waitForTimeout(500); ok('fill in', await open0() < 0);
  await p.click('[data-tool="tap"]'); await p.mouse.click(...at); ok('tap scatters', await p.evaluate(() => window.__af.ants.some(a => a.panic > 0)));
  await p.mouse.move(700, 300); await p.click('#menuBtn'); await p.waitForTimeout(500); await shot(p, 'ui-panel'); ok('no errors', !p.errs.length, p.errs[0]);
}
async function phone() { const p = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await run(p, 500); await p.waitForTimeout(1000); await shot(p, 'ui-phone'); const w = await p.evaluate(() => [document.documentElement.scrollWidth, document.getElementById('tools').getBoundingClientRect().right]); ok('fits a phone', w[0] <= 390 && w[1] <= 391, w.join(' ')); ok('phone: no errors', !p.errs.length, p.errs[0]); }
async function embed() { const p = await open({ viewport: { width: 860, height: 484 } }, '#embed'); await run(p, 400); await p.waitForTimeout(1000); await shot(p, 'ui-embed'); ok('embed hides the controls', await p.evaluate(() => { const t = document.getElementById('tools'); return !t.offsetParent || getComputedStyle(document.getElementById('hud')).display === 'none' || getComputedStyle(t).opacity === '0'; })); ok('embed: no errors', !p.errs.length, p.errs[0]); }
async function windows() {
  const p = await open({ viewport: { width: 960, height: 540 } }, '', () => { const s = (left) => ({ left, top: 0, width: 960, height: 540, availLeft: left, availTop: 0, availWidth: 960, availHeight: 540, devicePixelRatio: 1 }), a = s(0), z = s(960); window.getScreenDetails = async () => ({ screens: [a, z], currentScreen: a }); });
  await p.mouse.move(500, 300); await p.mouse.move(520, 300); await p.click('#menuBtn'); const btn = p.locator('#panel button', { hasText: 'Every monitor' }); await btn.click(); await p.waitForTimeout(600); await ready(p);
  const [q] = await Promise.all([p.waitForEvent('popup'), btn.click()]); q.errs = []; q.on('pageerror', e => q.errs.push(e.message)); await q.setViewportSize({ width: 960, height: 540 }); await ready(q); await run(p, 500);
  for (let i = 0; i < 300; i++) await p.evaluate(() => { const f = window.__af; f.sim(1 / 30); }); await q.click('#paneCard'); await p.waitForTimeout(2500); await p.mouse.move(300, 300); await p.click('#menuBtn'); await shot(p, 'ui-left'); await shot(q, 'ui-right');
  const n = await p.evaluate(() => [window.__af.W, window.__af.ants.length]); ok('one farm, two windows', n[0] === 1920 && n[1] > 10, n.join(' ')); ok('windows: no errors', !p.errs.length && !q.errs.length, p.errs[0] || q.errs[0]);
}
for (const r of await Promise.allSettled([desktop(), phone(), embed(), windows()])) if (r.status === 'rejected') ok('ran', false, String(r.reason).slice(0, 1500));
await b.close(); srv.close(); process.exit(bad ? 1 : 0);

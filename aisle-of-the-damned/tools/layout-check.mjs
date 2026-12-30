#!/usr/bin/env node
// Edit UI and the damage meter that can be dragged, in the real game: from the game menu, with the mouse, with and without the grid,
// kept after a reload, in another window size, the open chat, undo, reset, and a phone.      node tools/layout-check.mjs [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), val = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null), shots = val('--shots') && path.resolve(val('--shots')), only = null;
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let bad = 0; const check = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); return c; };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const TEAM = [['Marrow', 'butcher'], ['Pim', 'hexer'], ['Oona', 'greeter'], ['Bram', 'stocker'], ['Odalys', 'bouncer']];
async function open(name, cls, pals, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await p.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1&offline`, { waitUntil: 'domcontentloaded' }); await Promise.race([p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 }), new Promise((_, no) => p.on('pageerror', e => no(e)))]);
  await p.evaluate(async o => { const A = window.__ad, G = A.G; await A.newChar({ name: 'Ladle', cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); A.setLevel(20); A.ui.prefs.set('tips', false); o.pals.forEach(([name, cls], i) => G.invite({ id: 'k' + i, name, cls, level: 20 })); if (o.cls === 'wrangler') G.cast(0, true); }, { cls, pals });
  await p.waitForTimeout(cls === 'wrangler' ? 3600 : 800);
  return p;
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
const box = (p, s) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, s);
const st = p => p.evaluate(() => window.__ad.ui.UI.Layout.state());
const near = (a, b, d = 2) => Math.abs(a - b) <= d;
const drag = async (p, s, dx, dy, from) => { const r = await box(p, s), x = from ? r.l + from[0] : r.l + r.w / 2, y = from ? r.t + from[1] : r.t + r.h / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await p.mouse.move(x + dx, y + dy, { steps: 4 }); await p.mouse.up(); await p.waitForTimeout(150); };
const menu = async p => { await p.mouse.move(5, 300); await p.keyboard.press('Escape'); if (!await p.evaluate(() => window.__ad.ui.UI.Menu.sysOpen())) await p.keyboard.press('Escape'); await p.click('#sysmenu [data-sys="layout"]'); await p.waitForTimeout(400); };
const whole = p => p.evaluate(() => ['#me', '#party', '#topright', '#objectives', '#actionbar', '#petbar', '#menubar', '#chat', '#meter'].filter(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 2 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1); }));
const wide = async () => {
  const p = await open('wide', 'wrangler', TEAM, { viewport: { width: 1600, height: 900 } }); let a, b, s;
  // the meter, without Edit UI
  a = await box(p, '#meter'); await drag(p, '#meter', -300, -420, [120, 12]); b = await box(p, '#meter'); check(near(b.l, a.l - 300, 4) && near(b.t, a.t - 420, 4), 'the meter is dragged by its head: ' + [b.l - a.l, b.t - a.t].map(Math.round)); await p.waitForTimeout(1300); a = await box(p, '#meter'); check(near(a.l, b.l) && near(a.t, b.t), 'and stays there');
  await p.click('#meter [data-tab="healing"]'); check((await p.evaluate(() => window.__ad.ui.UI.Meter.state().tab)) === 'healing', 'its tabs still work'); await drag(p, '#meter [data-tab="damage"]', 60, 40); check((await p.evaluate(() => window.__ad.ui.UI.Meter.state().tab)) === 'healing', 'a drag that starts on a tab is no click'); await shot(p, 'meter');
  await p.click('#meter .mfold'); await p.waitForTimeout(200); check((await box(p, '#meter')).h < 30, 'it folds where it is'); await p.click('#meter .mfold'); await p.waitForTimeout(200);
  // Edit UI
  await menu(p); s = await st(p); check(s.editing && s.boxes.length === 13, 'Edit UI from the game menu: ' + s.boxes.join(' ')); await shot(p, 'edit');
  const was = await box(p, '#actionbar'), pet = await box(p, '#petbar'); await drag(p, '#uiedit [data-piece="bar"]', 217, -303, [30, 20]); a = await box(p, '#actionbar'); const ui = await p.evaluate(() => window.__ad.ui.prefs.ui.scale), on = (v, m) => { const k = (v / ui - m / ui / 2) / 20; return Math.abs(k - Math.round(k)) < 0.03; };
  check(near(a.l, was.l + 217, 11 * ui) && near(a.t, was.t - 303, 11 * ui) && [a.l, a.l + a.w / 2, a.r].some(x => on(x, 1600)) && [a.t, a.t + a.h / 2, a.b].some(y => on(y, 900)), 'the action bar goes along and snaps to the grid'); b = await box(p, '#petbar'); check(near(b.l - a.l, pet.l - was.l) && near(b.t - a.t, pet.t - was.t), 'the pet bar goes with it');
  await p.click('#uiedit [data-do="snap"]'); check(await p.evaluate(() => getComputedStyle(document.querySelector('.uegrid')).display === 'none'), 'the grid is off'); a = await box(p, '#chat'); await drag(p, '#uiedit [data-piece="chat"]', 333, -271, [200, 40]); b = await box(p, '#chat'); check(near(b.l, a.l + 333) && near(b.t, a.t - 271), 'without it the chat goes exactly where it is put');
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('Shift+ArrowUp'); a = await box(p, '#chat'); check(near(a.l, b.l + ui, 0.6) && near(a.t, b.t - 10 * ui, 0.6), 'arrow keys nudge it');
  await drag(p, '#uiedit [data-piece="map"]', 900, -500); check(!(await whole(p)).length, 'nothing goes off the screen'); await drag(p, '#uiedit [data-piece="map"]', -700, 200); await shot(p, 'edited'); await p.keyboard.press('KeyB'); check(await p.evaluate(() => document.querySelector('#panel-bag').classList.contains('hidden')), 'the game gets no keys meanwhile');
  await p.click('#uiedit [data-do="done"]'); s = await st(p); check(!s.editing && ['bar', 'chat', 'map', 'meter'].every(k => s.at[k]), 'done, and kept: ' + Object.keys(s.at)); await p.waitForTimeout(1200); await shot(p, 'played');
  const kept = await Promise.all(['#actionbar', '#chat', '#topright', '#meter'].map(q => box(p, q)));
  await p.keyboard.press('Enter'); await p.waitForTimeout(300); a = await box(p, '#chat'); check(a.t >= 0 && a.b <= 901 && a.r <= 1601 && a.h > 600, 'the open chat is whole: ' + [a.l, a.t, a.r, a.b].map(Math.round)); await shot(p, 'chat'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); a = await box(p, '#chat'); check(near(a.l, kept[1].l) && near(a.t, kept[1].t), 'closed it is back in its place');
  await p.evaluate(() => document.querySelector('#castbar').classList.remove('hidden')); 
  for (const [width, height] of [[1280, 720], [1100, 640], [1920, 1080], [1600, 900]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(1300); const w = await whole(p); check(!w.length, width + 'x' + height + ' all whole ' + w); }
  const again = await Promise.all(['#actionbar', '#chat', '#topright', '#meter'].map(q => box(p, q))); check(again.every((r, i) => near(r.l, kept[i].l, 3) && near(r.t, kept[i].t, 3)), 'the same window size, the same places');
  await menu(p); await p.click('#uiedit [data-do="reset"]'); await p.waitForTimeout(200); a = await box(p, '#actionbar'); check(near(a.t + a.h, was.t + was.h, 3), 'Reset all'); await p.click('#uiedit [data-do="cancel"]'); await p.waitForTimeout(200); a = await box(p, '#actionbar'); check(near(a.l, kept[0].l, 3) && near(a.t, kept[0].t, 3), 'and Cancel brings it back');
  await menu(p); await p.click('#uiedit [data-piece="chat"]', { button: 'right', position: { x: 200, y: 40 } }); check(!(await st(p)).at.chat, 'a right-click puts one back'); await p.keyboard.press('Escape'); check(!(await st(p)).editing, 'Esc ends it');
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 }); s = await st(p); check(s.at.bar && s.at.map && s.at.meter && !s.at.chat, 'and it is remembered'); await p.context().close();
};
const phone = async () => {
  const p = await open('phone', 'mender', TEAM.slice(0, 2), { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await p.evaluate(() => window.__ad.ui.UI.Layout.start()); await p.waitForTimeout(400); const s = await st(p); check(s.editing && !Object.keys(s.at).length && !(await p.isVisible('#uiedit [data-piece="pet"]')), 'a phone has its own layout: ' + s.boxes.join(' ')); await shot(p, 'phone'); const a = await box(p, '#uiedit .uebar'); check(a.l >= 0 && a.r <= 390, 'its window fits'); await p.context().close();
};
await Promise.all([wide, phone].map(f => f().catch(e => { bad++; console.log('  FAIL ' + String(e.stack).split('\n').slice(0, 3).join(' ')); })));
await browser.close(); server.close(); for (const e of errors) { bad++; console.log('  ERROR ' + e); } console.log(bad ? 'layout: ' + bad + ' WRONG' : 'layout: all ok'); process.exit(bad ? 1 : 0);

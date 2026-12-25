#!/usr/bin/env node
// Destroying items in a real page, offline and headless: the bin in the bag, a drop on the world, the question before it.
//   node aisle-of-the-damned/tools/destroy-check.mjs [--out <dir>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'shots', 'vendor'))), only = opt('only', '').split(',').filter(Boolean), part = p => !only.length || only.includes(p);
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
  // walk up to a counter of a trade and open it
  const counter = (trade, page_ = 'buy') => ev(([t, p]) => {
    const A = window.__ad, G = A.G; document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden'));
    const m = t === 'quill' ? A.interactables().find(o => o.kind === 'vendor') : G.market.find(o => o.trade === t);
    A.teleport({ x: m.x, z: m.z + 1 }); if (t === 'quill') A.teleport({ x: m.x, z: m.z }); const ok = A.interact(m.id); A.render(); A.ui.UI.Tips?.hide?.();
    document.querySelector(`#vendor [data-page="${p}"]`)?.click(); return ok;
  }, [trade, page_]);
  const hover = async sel => { await page.mouse.move(5, 300); const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await l.hover(); await wait(250); await ev(() => Promise.race([Promise.all(document.querySelector('#tooltip').getAnimations({ subtree: true }).map(a => a.finished.catch(() => { }))), new Promise(r => setTimeout(r, 3000))]).then(() => { })); };
  // what the tip looks like from outside
  const tip = sel => ev(s => {
    const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, t = document.querySelector('#tooltip'), row = document.querySelector(s);
    const cards = [...t.querySelectorAll('.cmp-card')], tops = cards.map(c => [...c.querySelectorAll('.cmp-row')].map(r => Math.round(r.getBoundingClientRect().top)));
    return { shown: !t.classList.contains('hidden'), box: R(t), row: row && R(row), cards: cards.length, lined: tops.every(x => x.join() === tops[0].join()), title: t.querySelector('.cmp-verdict b')?.textContent, text: t.innerText.replace(/\s+/g, ' ').slice(0, 420), cut: [...t.querySelectorAll('.cmp-row span')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent) };
  }, sel);
  const good = async (name, sel, want = {}) => {
    const t = await tip(sel), v = page.viewportSize(), b = t.box, r = t.row, apart = !r || b[2] <= r[0] || b[0] >= r[2] || b[3] <= r[1] || b[1] >= r[3];
    check(`${name}: on screen, clear of the row and its button, rows in line`, t.shown && b[0] >= 0 && b[1] >= 0 && b[2] <= v.width && b[3] <= v.height && apart && t.lined && !t.cut.length && (want.cards == null || t.cards === want.cards) && (!want.title || want.title.test(t.title)) && (!want.text || want.text.test(t.text)), JSON.stringify(t));
    return t;
  };

  await start('bouncer', 9, 'Marla');
  await ev(() => { const A = window.__ad, s = A.G.char.bag.slots, m = window.mk; s.fill(null); s[0] = m(21, { base: 'plate_chest', level: 9, rarity: 'uncommon', profile: 'bouncer' }); s[1] = m(22, { base: 'mace', level: 9, rarity: 'epic', profile: 'bouncer' }); A.give('slime_jelly', 6); A.give(m(23, { base: 'plate_legs', level: 7, rarity: 'common', profile: 'bouncer' })); });
  await page.keyboard.press('KeyB'); await wait(600);
  const names = () => ev(() => window.__ad.G.char.bag.slots.map(x => x && x.name)), box = () => ev(() => ({ open: !document.querySelector('#confirm').classList.contains('hidden'), title: document.querySelector('#confirm-title').textContent, body: document.querySelector('#confirm-body').textContent, off: document.querySelector('#confirm-yes').disabled }));
  const n0 = await names(); check('four things in the bag, bin shown', n0.filter(Boolean).length === 4 && await page.locator('#bag-bin').isVisible(), JSON.stringify(n0)); await shot('bag');
  const islot = i => page.locator('#bag .islot').nth(i), gold = await ev(() => window.__ad.G.char.gold);
  await islot(0).dragTo(page.locator('#bag-bin')); let b = await box(); check('dropping on the bin asks first', b.open && b.title.includes(n0[0]), JSON.stringify(b)); await shot('ask');
  await page.locator('#confirm-no').click(); check('No keeps it', JSON.stringify(await names()) === JSON.stringify(n0));
  await islot(0).dragTo(page.locator('#bag-bin')); await page.locator('#confirm-yes').click(); await wait(400); check('Destroy removes only that', (await names())[0] === null && (await names()).filter(Boolean).length === 3, JSON.stringify(await names()));
  await islot(1).dragTo(page.locator('#bag-bin')); b = await box(); check('an epic wants the word typed', b.open && b.off, JSON.stringify(b)); await shot('ask-epic');
  await page.keyboard.type('DESTROY'); await wait(200); check('typing it turns the button on', !(await box()).off); await page.locator('#confirm-yes').click(); await wait(400); check('and it goes', (await names())[1] === null);
  await islot(2).dragTo(page.locator('canvas').first(), { targetPosition: { x: 300, y: 300 } }); b = await box(); check('dropping a stack on the world asks too', b.open && /×6/.test(b.title), JSON.stringify(b)); await page.locator('#confirm-yes').click(); await wait(400);
  check('the stack goes', (await names())[2] === null); check('gold is unchanged', gold === await ev(() => window.__ad.G.char.gold)); await shot('after');
} catch (e) { failed++; console.error(e); } finally { await browser.close(); server.close(); }
console.log(failed ? `${failed} FAILED` : 'all good');
process.exit(failed ? 1 : 0);

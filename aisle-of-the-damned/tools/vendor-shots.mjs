#!/usr/bin/env node
// Shops in a real page, offline and headless: gear beside what you wear (js/ui-compare.js) at every counter, and
// buying back what you sold (js/buyback.js). Checks that the tip is on screen, clear of the row and its button, that
// its rows line up and that it does not blink; saves pictures.
//   node aisle-of-the-damned/tools/vendor-shots.mjs [--out <dir>] [--only compare,still,hands,buyback]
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
  const shot = async name => { await page.screenshot({ path: path.join(out, name + '.png'), timeout: 120000 }); console.log('shot', path.join(out, name + '.png')); };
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

  if (part('compare')) {
    await start('bouncer', 9, 'Marla');
    await ev(() => { const e = window.__ad.G.char.equip; for (const k in e) delete e[k]; const m = window.mk;
      e.main_hand = m(11, { base: 'mace', level: 6, rarity: 'uncommon', profile: 'bouncer' }); e.off_hand = m(12, { base: 'shield', level: 5, rarity: 'common', profile: 'bouncer' });
      e.chest = m(13, { base: 'plate_chest', level: 8, rarity: 'rare', profile: 'bouncer' }); e.ring_1 = m(14, { base: 'ring', level: 7, rarity: 'uncommon', profile: 'bouncer' }); e.ring_2 = m(15, { base: 'ring', level: 3, rarity: 'common', profile: 'bouncer' });
      window.__ad.G.rebuildHero();
      window.__ad.give(m(21, { base: 'plate_chest', level: 9, rarity: 'epic', profile: 'bouncer' })); window.__ad.give(m(22, { base: 'plate_legs', level: 7, rarity: 'uncommon', profile: 'bouncer' })); window.__ad.give('slime_jelly', 6); });
    check('a weaponsmith opens', await counter('weaponsmith'));
    const rowOf = base => ev(b => { const G = window.__ad.G, r = G.vendor.stock.filter(x => x.item.base === b).at(-1); return `#vendor [data-product="${r.key}"]`; }, base);
    for (const [w, h] of [[1280, 720], [1920, 1080]]) {
      await size(w, h);
      await counter('weaponsmith'); let s = await rowOf('mace'); await hover(s); await good(`weapon ${w}`, s, { cards: 2 }); await shot(`compare-weapon-${w}`);
      s = await rowOf('great_weapon'); await hover(s); await good(`other class ${w}`, s, { cards: 1, title: /Not for your class/ }); await shot(`compare-notclass-${w}`);
      await counter('jeweler'); s = await rowOf('ring'); await hover(s); await good(`two rings ${w}`, s, { cards: 3, text: /comes off.*stays on/i }); await shot(`compare-rings-${w}`);
      s = await rowOf('neck'); await hover(s); await good(`empty slot ${w}`, s, { cards: 1, title: /empty slot/ }); await shot(`compare-empty-${w}`);
      await counter('armorsmith'); s = await rowOf('plate_chest'); await hover(s); await good(`chest ${w}`, s, { cards: 2 }); await shot(`compare-chest-${w}`);
      await counter('alchemist'); s = '#vendor [data-product]'; await hover(s); await good(`a potion ${w}`, s, { cards: 0 });
      await counter('quill', 'sell'); s = '#vendor tr[data-i="0"]'; await hover('#vendor tr:has(.r-epic)'); await good(`sell row ${w}`, '#vendor tr:has(.r-epic)', { cards: 2 }); await shot(`compare-sell-${w}`);
      await hover('#bag .q-epic'); await good(`bag ${w}`, '#bag .q-epic', { cards: 2, text: /Double-click to wear/ }); await shot(`compare-bag-${w}`);
    }
    }
    if (part('compare') || part('still')) {
    if (!part('compare')) await start('bouncer', 9, 'Marla');
    const rowOf = base => ev(b => { const G = window.__ad.G, r = G.vendor.stock.filter(x => x.item.base === b).at(-1); return `#vendor [data-product="${r.key}"]`; }, base);
    // the pointer crossing a row, and the panel drawing itself again under it: the same tip, never gone
    await counter('weaponsmith'); const s = await rowOf('mace'); await hover(s);
    const blinks = await ev(async sel => {
      const t = document.querySelector('#tooltip'), r = document.querySelector(sel).getBoundingClientRect(); let n = 0; const mo = new MutationObserver(l => { for (const m of l) if (m.attributeName === 'class' && t.classList.contains('hidden')) n++; });
      mo.observe(t, { attributes: true }); const at = t.style.left + t.style.top;
      for (let x = r.left + 4; x < r.right - 4; x += 9) document.elementFromPoint(x, r.top + r.height / 2).dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: r.top + r.height / 2 }));
      await new Promise(f => setTimeout(f, 60)); mo.disconnect(); return { n, still: at === t.style.left + t.style.top };
    }, s);
    check('the tip stands still while the pointer crosses the row', !blinks.n && blinks.still, JSON.stringify(blinks));
    await ev(() => { window.__ad.G.char.gold += 5; window.__ad.render(); }); await wait(200);
    check('a list drawn again keeps the tip', (await tip(s)).shown);
    await ev(() => document.querySelector('#panel-vendor .x').click()); await wait(200); await ev(() => window.__ad.render()); await wait(100);
    { const t = await tip('#panel-vendor'); t.panel = await ev(() => document.querySelector('#panel-vendor').className); check('closing the window takes the tip with it', !t.shown, JSON.stringify(t)); }
    // the keyboard
    await counter('armorsmith'); await page.mouse.move(5, 300); await ev(() => document.querySelector('#vendor .market-tabs button').focus()); for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
    await wait(200); const k = await ev(() => ({ on: document.activeElement?.dataset?.purchase, by: document.activeElement?.getAttribute('aria-describedby') }));
    check('Tab to a Buy button shows its comparison', !!k.on && k.by === 'tooltip' && (await tip(`#vendor [data-product="${k.on}"]`)).shown, JSON.stringify(k));
    }
    if (part('compare')) {
    const rowOf = base => ev(b => { const G = window.__ad.G, r = G.vendor.stock.filter(x => x.item.base === b).at(-1); return `#vendor [data-product="${r.key}"]`; }, base);
    // another shop's shelves
    await ev(() => { const A = window.__ad, G = A.G; A.teleport('visit'); let n = 0; const m = window.mk; for (const f of G.visit.shop.fixtures) for (const sl of f.slots) { if (n >= 5) break; const it = [m(31, { base: 'plate_chest', level: 9, rarity: 'legendary', profile: 'bouncer' }), m(32, { base: 'shield', level: 12, rarity: 'rare', profile: 'bouncer' }), m(33, { base: 'ring', level: 8, rarity: 'epic', profile: 'bouncer' }), m(34, { base: 'cloth_head', level: 9, rarity: 'rare' }), null][n++]; if (it) { sl.item = it; sl.price = 120 + n * 7; } } A.panel('visit'); A.panel('bag'); });
    for (const [w, h] of [[1280, 720], [1920, 1080]]) { await size(w, h); await hover('#visit tr:has(.r-legendary)'); await good(`another shop ${w}`, '#visit tr:has(.r-legendary)', { cards: 2 }); await shot(`compare-visit-${w}`); }
    await hover('#visit tr:nth-child(2)'); await good('level too low', '#visit tr:nth-child(2)', { text: /You need level 12/ }); await shot('compare-level');
    }
    if (part('compare') || part('hands')) {
    const rowOf = base => ev(b => { const G = window.__ad.G, r = G.vendor.stock.filter(x => x.item.base === b).at(-1); return `#vendor [data-product="${r.key}"]`; }, base);
    // a caster: the staff takes the tome with it, a tome cannot join a staff
    await start('hexer', 12, 'Vesper');
    await ev(() => { const e = window.__ad.G.char.equip, m = window.mk; for (const k in e) delete e[k]; e.main_hand = m(41, { base: 'wand', level: 9, rarity: 'rare', profile: 'hexer' }); e.off_hand = m(42, { base: 'tome', level: 10, rarity: 'uncommon', profile: 'hexer' }); window.__ad.G.rebuildHero(); });
    for (const [w, h] of [[1280, 720], [1920, 1080]]) { await ev(() => document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden'))); await size(w, h); await wait(600); await counter('arcanist'); const q = await rowOf('staff');      // windows closed first: they are placed when they open
      await hover(q); await good(`staff for wand and tome ${w}`, q, { cards: 3, text: /both of these come off/ }); await shot(`compare-twohand-${w}`); }
    await ev(() => { const e = window.__ad.G.char.equip; delete e.off_hand; e.main_hand = window.mk(43, { base: 'staff', level: 9, rarity: 'rare', profile: 'hexer' }); window.__ad.G.rebuildHero(); });
    await counter('arcanist'); const q = await rowOf('tome'); await hover(q); await good('a tome against a staff', q, { cards: 2, text: /needs both hands/ });
    // a phone: a tap
    await ev(() => document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden'))); await size(390, 844); await wait(600); await counter('arcanist'); const p = await rowOf('wand'); await hover(p); await good('a phone', p, {}); await shot('compare-phone');
    await size(1280, 720);
  }
  if (part('buyback')) {
    await size(1280, 720); await start('bouncer', 9, 'Dorrit');
    await ev(() => { const A = window.__ad, m = window.mk, e = A.G.char.equip; e.chest = m(13, { base: 'plate_chest', level: 8, rarity: 'uncommon', profile: 'bouncer' }); A.G.rebuildHero();
      for (const [s, b, l, r] of [[21, 'plate_chest', 9, 'epic'], [22, 'plate_legs', 7, 'uncommon'], [24, 'ring', 8, 'rare']]) A.give(m(s, { base: b, level: l, rarity: r, profile: 'bouncer' })); A.give('slime_jelly', 6); });
    await counter('quill', 'sell');
    const book = () => ev(() => { const c = window.__ad.G.char; return JSON.stringify([c.gold, c.xp, c.bag.slots.filter(Boolean).map(i => [i.name, i.qty || 1, i.uid])]); }), before = await book();
    await shot('buyback-sell-tab');
    const n = await ev(() => document.querySelectorAll('#vendor tr[data-i] button').length);
    for (let i = 0; i < n; i++) { await page.locator('#vendor tr[data-i] button').first().click(); await wait(120); }
    await page.locator('#vendor [data-page="back"]').click(); await wait(150);
    check('everything sold is on the Buy back page, newest first', (await ev(() => document.querySelectorAll('#vendor [data-buyback]').length)) === n && /Loyalty/.test(await ev(() => document.querySelector('#vendor [data-buyback]').innerText)), String(n));
    for (const [w, h] of [[1280, 720], [1920, 1080]]) { await size(w, h); await hover('#vendor [data-buyback]:has(.r-epic)'); await wait(300); await good(`buy back ${w}`, '#vendor [data-buyback]:has(.r-epic)', { cards: 2, text: /Buy back for/i }); await shot(`buyback-${w}`); }
    await size(1280, 720);
    const tabs = await ev(() => [...document.querySelectorAll('#vendor .market-tabs button')].map(b => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height)); check('the four pages fit in one row', tabs.every(Boolean) && new Set(tabs).size === 1, JSON.stringify(tabs));
    // two quick clicks buy once
    await ev(() => { const b = document.querySelector('#vendor [data-buyback]:has(.r-epic) button'); b.click(); b.click(); }); await wait(200);
    check('a double click buys once', (await ev(() => window.__ad.G.char.bag.slots.filter(i => i?.rarity === 'epic').length)) === 1);
    const gold = await ev(() => { const g = window.__ad.G.char.gold; window.__ad.G.char.gold = 0; window.__ad.render(); return g; }); await wait(100); await page.mouse.move(5, 300);
    await ev(() => document.querySelector('#vendor [data-buyback] button').click()); await wait(200);
    check('no gold: it says so', /You need \d+g to buy that back/.test(await ev(() => window.__ad.G.log.at(-1).msg))); await shot('buyback-nogold');
    await ev(g => { window.__ad.G.char.gold = g; window.__ad.render(); }, gold);
    for (let i = 1; i < n; i++) { await page.locator('#vendor [data-buyback] button').first().click(); await wait(150); }
    check('all back: gold, XP, bag slots and items as before', (await book()) === before, before + ' / ' + (await book())); await page.mouse.move(5, 300); await wait(200); await shot('buyback-empty');
  }
  check('no page errors', !errors.length, errors.join('\n'));
} catch (e) { failed++; console.error(e); } finally { await browser.close(); server.close(); }
console.log(failed ? `${failed} FAILED` : 'all good');
process.exit(failed ? 1 : 0);

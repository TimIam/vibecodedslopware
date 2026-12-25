#!/usr/bin/env node
// UI gallery for Aisle of the Damned: drives the game through window.__ad and saves one screenshot per screen
// of the 2D interface (title, HUD, every window, tooltips, modals) to docs/art/ui-*.png, at 1280x800 and a few
// at 1920x1080. Same headless Chrome setup as tools/smoke.mjs. Exit code 1 on any page or console error.
//
//   node aisle-of-the-damned/tools/ui-shots.mjs [--out <dir>] [--only <name,name>] [--headed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'art')));
const only = opt('only', '') ? String(opt('only')).split(',') : null;
fs.mkdirSync(out, { recursive: true });

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/`;
const errors = [], shots = [];
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message || e).slice(0, 400)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const ev = (fn, a) => page.evaluate(fn, a);
  const settle = async (ms = 500) => { await ev(() => window.__ad.render()); await page.waitForTimeout(ms); };
  const shot = async name => { if (only && !only.includes(name)) return; const f = path.join(out, `ui-${name}.png`); await page.screenshot({ path: f }); shots.push(f); console.log('shot', path.basename(f)); };
  const size = (w, h) => page.setViewportSize({ width: w, height: h });
  const closeAll = () => ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); window.__ad.closeModals(); document.querySelector('#tooltip').classList.add('hidden'); });
  const away = () => page.mouse.move(640, 300);

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);

  // ---- title / character creation
  await page.click('#races .card-opt:nth-child(2)');
  await page.click('#classes .card-opt[data-cls="mender"]');
  await page.fill('#cname', 'Marrow');
  await page.check('input[value=pvp]');
  await page.check('#pvp-ok');
  await page.waitForTimeout(300);
  await shot('title');
  await size(1920, 1080); await page.waitForTimeout(300);
  await shot('title-1080p');
  await size(1280, 800);
  await page.click('#join');
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await ev(() => window.__ad.step(800)); await settle(700);
  await shot('story-popup');
  await ev(() => window.__ad.closeModals());

  // ---- a geared, mid-level character with a full bag
  await ev(async () => {
    const A = window.__ad, G = A.G; A.setLevel(12); A.give('gold', 1487);
    const I = await import('./js/items.js');
    const mk = (rarity, base) => { try { return I.makeItem(G.r, { base, level: 12, rarity, profile: G.char.cls }); } catch (e) { console.warn('makeItem', base, e.message); return null; } };
    for (const [r, b] of [['rare', 'mail_chest'], ['uncommon', 'mail_head'], ['epic', 'mail_shoulders'], ['uncommon', 'mail_legs'], ['common', 'mail_feet'], ['rare', 'mace'], ['uncommon', 'relic'], ['epic', 'ring'], ['legendary', 'neck'], ['rare', 'trinket'], ['poor', 'mail_hands']]) { const it = mk(r, b); if (it) A.give(it); }
    for (let i = 0; i < 25; i++) { const it = G.char.bag.slots[i]; if (it && it.type === 'gear' && !['mail_hands'].includes(it.base)) G.equip(i); }
    for (const [r, b] of [['legendary', 'staff'], ['epic', 'cloth_chest'], ['rare', 'bow'], ['uncommon', 'plate_head'], ['rare', 'lute'], ['poor', 'leather_feet']]) { const it = mk(r, b); if (it) A.give(it); }
    A.give('bat_wings', 12); A.give('slime_jelly', 6); A.give('dragon_pepper', 3); A.give('ecto_soda', 8); A.give('mimic_teeth', 2); A.give('golden_coupon', 1); A.give('honeycomb', 4);
    A.give('cellar_thyme', 9); A.give('tin_scrap', 14); A.give('fire_garnet', 2); A.give('velvet_scrap', 5); A.give('frostfur_hide', 3);
    for (const i of [0, 1, 6]) A.protect(i);
  });
  await ev(() => { window.__ad.panel('bag'); window.__ad.panel('char'); });
  await settle(400);
  const hoverItem = async sel => { const h = await page.$(sel); if (h) { const b = await h.boundingBox(); await page.mouse.move(b.x + 6, b.y + b.height - 8); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(250); } };
  await hoverItem('#bag .islot.q-legendary');
  await shot('bag-character-tooltip');
  await hoverItem('#charsheet .gs.q-epic');
  await shot('character-tooltip');
  await away(); await closeAll();

  // ---- HUD in a fight, an ability tooltip
  for (let i = 0; i < 14; i++) await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) A.attackNearest(); for (let k = 0; k < 6; k++) A.cast(k); if (A.G.hero.hp < A.G.hero.maxHp * 0.35) A.heal(); A.step(400); });
  await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) A.attackNearest(); A.G.hero.hp = A.G.hero.maxHp * 0.62; A.cast(0); A.cast(2); A.step(350); });
  await settle(300);
  await shot('hud-combat');
  await hoverItem('#skillbar .slot:nth-child(2)');
  await shot('ability-tooltip');
  await away();
  await size(1920, 1080); await ev(() => window.__ad.panel('bag')); await settle(500);
  await hoverItem('#bag .islot.q-epic');
  await shot('hud-1080p');
  await away(); await size(1280, 800); await closeAll();

  // ---- quests: a quest giver and the log
  await ev(() => { const A = window.__ad; A.accept('q_ticks_in_the_nursery'); for (const m of A.G.world.ents.filter(e => e.alive && e.monId === 'spore_tick').slice(0, 3)) A.hit(m.id, 1e6); A.step(300); A.talk('nurse_chanterelle'); A.panel('quests'); });
  await settle(400);
  await shot('quests');
  await closeAll();

  // ---- crafting, then the switch-profession confirm
  const craft = await ev(async () => { const A = window.__ad; const I = await import('./js/items.js'); for (let i = 10; i < 25; i++) if (!A.G.char.bag.protected.includes(i) && A.G.char.bag.slots[i]?.type !== 'good') A.G.char.bag.slots[i] = null; A.G.learnSecondary('herbalism'); A.G.learnSecondary('mining'); A.panel('craft'); A.clickPrimary('jeweler'); const rec = I.RECIPES.find(r => r.profession === 'jeweler' && r.level === 1); for (const m of rec.mats) A.give(m.id, m.qty * 2); A.selectRecipe(rec.id); const r = A.G.craft(rec.id); A.selectRecipe(rec.id); return r.ok; });
  await settle(400);
  await shot('crafting');
  await ev(() => window.__ad.clickPrimary('alchemist')); await settle(250);
  await shot('confirm');
  await ev(() => { document.querySelector('#confirm-no').click(); }); await closeAll();

  // ---- world map
  await ev(() => window.__ad.panel('map')); await settle(400);
  await shot('map');
  await closeAll();

  // ---- pawnbroker
  await ev(() => { const A = window.__ad, v = A.interactables().find(o => /pawn|vendor/i.test(o.label || o.id)); if (v) { A.teleport({ x: v.x + 1, z: v.z + 1 }); A.interact(v.id); } });
  await settle(500);
  await shot('vendor');
  await closeAll();

  // ---- boss encounter frame
  await ev(() => { const A = window.__ad; A.teleport('rocks', { grubbHp: 3000 }); A.step(1500); const g = A.G.grubb(); A.hit(g.id, 1e7); A.step(4000); A.G.target = g; });
  await settle(1000);
  await shot('boss-encounter');
  await ev(() => window.__ad.closeModals());

  // ---- your store: build palette, a shelf, the job board, the ledger
  await ev(() => { const A = window.__ad, G = A.G; A.takeRoad('town'); A.teleport('shop'); A.place('fix_fridge', 1, 2, 0); A.place('fix_bin', 9, 2, 0);
    const shelf = G.shop.fixtures.find(f => f.type === 'fix_shelf'); let si = 0;
    G.char.bag.slots.forEach((it, i) => { if (it && it.type === 'good' && !G.char.bag.protected.includes(i) && shelf && si < 5) A.stock(shelf.id, si++, i); });
    A.open(true); A.step(14000); A.panel('fixture'); });
  await settle(600);
  await shot('shop-shelf');
  await ev(() => { const A = window.__ad; document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); A.panel('hire'); });
  await settle(300);
  await shot('shop-jobboard');
  await ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); window.__ad.panel('ledger'); window.__ad.panel('help'); document.querySelector('#panel-help').style.top = '52%'; });
  await settle(300);
  await shot('ledger-keys');
  await ev(() => { document.querySelector('#panel-help').style.top = ''; }); await closeAll();

  // ---- a neighbour's shop
  await ev(() => { window.__ad.teleport('visit'); window.__ad.step(300); window.__ad.panel('visit'); });
  await settle(500);
  await shot('visit-shop');
  await closeAll();

  // ---- PvP death
  await ev(() => { const A = window.__ad; A.teleport('duel'); A.G.hero.hp = 5; A.G.hero.mitigation = 0; });
  for (let i = 0; i < 30; i++) { const m = await ev(() => window.__ad.step(500).mode); if (m !== 'duel') break; }
  await settle(500);
  await shot('pvp-death');
} catch (e) {
  errors.push('ui-shots: ' + (e.stack || e.message || e));
} finally {
  await browser.close();
  server.close();
}
for (const e of errors) console.log('ERROR', e);
console.log(JSON.stringify({ shots: shots.length, errors: errors.length }));
process.exit(errors.length ? 1 : 0);

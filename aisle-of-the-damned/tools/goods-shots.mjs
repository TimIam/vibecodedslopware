#!/usr/bin/env node
// Farm goods screenshots: the bag, tooltips, professions, cooking, the tailor's blanket, a supplier's counter, and a shop
// with every one of them on its shelves, by day and by night. Same server and flags as tools/myco-shots.mjs.
//   node aisle-of-the-damned/tools/goods-shots.mjs [--shots <dir>] [--only shelves] [--headed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'goods')));
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline`;
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: opt('only', '') === 'shelves' ? { width: 960, height: 540 } : { width: 1280, height: 800 } })).newPage();
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => errors.push(String(e.message || e)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async name => { await ev(() => window.__ad.render()); await page.waitForTimeout(350); await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('shot', name); };
  const hoverSlot = async i => { await page.mouse.move(5, 5); await page.waitForTimeout(80); await page.hover(`#bag .islot[data-i="${i}"]`); await page.waitForTimeout(250); };
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await ev(() => window.__ad.newChar({ name: 'Tilly', race: 'hearthfolk', cls: 'hexer', ruleset: 'pve' }));
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await ev(() => { window.__ad.closeModals(); window.__ad.teleport('field', { zone: 'furrowfield' }); window.__ad.closeModals(); });
  if (opt('only', '') !== 'shelves') {
  const fill = (from, n) => ev(async ([from, n]) => { const A = window.__ad, G = A.G, I = await import('./js/items.js'), F = await import('./js/farm-goods.js'); G.char.gold = 5000; G.char.level = 20;
    const all = [...F.FARM_GOODS.map(id => I.makeMat(id, 1 + id.length % 7)), ...Object.keys(I.MATERIALS).filter(id => I.MATERIALS[id].source === 'lumberjacking').map(id => I.makeMat(id, 5)), ...Object.keys(I.DISHES).filter(id => ['roast', 'crumble'].includes(I.DISHES[id].dish)).map(id => I.makeDish(id, 2))];
    const s = G.char.bag.slots; for (let i = 0; i < s.length; i++) s[i] = all.slice(from, from + n)[i] || null; A.panel('bag'); return [s.length, all.length]; }, [from, n]);
  const size = await fill(0, 99); console.log('bag slots, goods', size.join(', '));
  for (let from = 0, k = 1; from < size[1]; from += size[0], k++) { await fill(from, size[0]); await page.mouse.move(5, 5); await shot('0' + k + '-bag-' + k); }
  await fill(0, 99);
  for (const id of ['crop_lumpy_potato', 'seed_snow_pea', 'sapling_bruised_apple', 'farm_milk', 'hay_bale', 'livestock_lead', 'trade_wool_blanket', 'crate_pine']) {
    const i = await ev(async id => { const G = window.__ad.G, I = await import('./js/items.js'); G.char.bag.slots[2] = I.makeMat(id, 3); window.__ad.panel('bag'); return 2; }, id); await hoverSlot(i); await shot('10-tip-' + id); }
  await page.mouse.move(5, 5);
  await ev(async () => { const A = window.__ad, G = A.G; A.panel('bag', false); for (const p of ['cooking', 'farming', 'lumberjacking']) G.learnSecondary(p); G.char.prof.secondary.cooking = 300; G.choosePrimary('tailor'); A.panel('craft'); A.selectRecipe('tailor:wool_blanket:4'); });
  await shot('20-craft-tailor-blanket');
  await ev(async () => { const I = await import('./js/items.js'); const r = I.RECIPES.find(r => r.output.id === 'dish_bruised_apple_crumble') || I.RECIPES.find(r => r.output.kind === 'dish' && I.DISHES[r.output.id].dish === 'crumble'); window.__ad.selectRecipe(r.id); document.querySelector('#craft .recipe.sel')?.scrollIntoView({ block: 'center' }); });
  await shot('21-craft-cooking');
  await ev(() => { const s = document.querySelector('#craft .supgroup'); s?.scrollIntoView({ block: 'center' }); }); await shot('22-craft-supplies');
  await ev(() => { const A = window.__ad; A.panel('craft', false); A.teleport('town'); A.closeModals(); const m = A.G.market.find(p => p.trade === 'supplier'); if (!m) throw new Error('no supplier'); A.teleport({ x: m.x, z: m.z + 1.2 }); A.G.interact(m.id); A.step(400); A.panel('vendor'); [...document.querySelectorAll('#vendor .market-tabs button')].find(b => b.dataset.page === 'buy')?.click(); });
  await shot('30-supplier-counter');
  }
  // every one of them on the shelves of a small shop of your own
  await ev(async () => { const A = window.__ad, G = A.G, I = await import('./js/items.js'), D = await import('./js/data.js'), F = await import('./js/farm-goods.js'), Shop = await import('./js/shop.js'); A.panel('vendor', false); A.panel('bag', false); A.teleport('shop'); A.closeModals();
    const s = G.shop; s.w = 12; s.d = 10; s.door = 6; s.stairs = null; s.fixtures.length = 0; for (const [t, x, z] of [['fix_checkout', 8, 7], ['fix_fridge', 0, 0], ['fix_fridge', 1, 0], ['fix_shelf', 3, 0], ['fix_shelf', 5, 0], ['fix_shelf', 7, 0], ['fix_bin', 1, 3], ['fix_bin', 2, 3], ['fix_bin', 4, 3], ['fix_bin', 5, 3], ['fix_shelf', 9, 0], ['fix_bin', 1, 6], ['fix_bin', 2, 6]]) Shop.placeFixture(s, t, x, z, 0);
    const all = [...F.FARM_GOODS.map(id => I.makeMat(id, 3)), ...Object.keys(I.DISHES).filter(id => ['roast', 'crumble'].includes(I.DISHES[id].dish)).map(id => I.makeDish(id, 2)), ...['boneash_wood', 'ember_oak', 'lanternwood'].map(id => I.makeMat(id, 4))], left = []; all.sort((a, b) => (D.itemKind(b) === 'dry') - (D.itemKind(a) === 'dry'));
    const order = { fix_bin: 0, fix_fridge: 1, fix_shelf: 2 }, fix = s.fixtures.filter(f => f.slots.length).sort((a, b) => order[a.type] - order[b.type]);
    for (const it of all) { const sl = fix.filter(f => D.fixtureAccepts(f.type, it)).flatMap(f => f.slots).find(x => !x.item); if (sl) { sl.item = it; sl.price = Math.max(1, Math.round(D.fairPriceOf(it))); } else left.push(it.id); }
    const V = await import('./js/shop-view.js'); window.__room = day => { const z = V.debugRoom().zone, scene = z.parent; for (const c of [...z.children]) z.remove(c); V.buildRoom({ scene, zone: z, hemi: { intensity: 0 }, sun: { intensity: 0 }, renderer: A.env.post.renderer, shop: s, mine: true, owner: 'Tilly', race: 'hearthfolk', day }); };
    G.hero.x = 6; G.hero.z = 5; window.__left = left; });
  console.log('no room for', (await ev(() => window.__left)).join(', ') || 'none');
  for (const [name, day] of [['40-shelves-night', 0], ['41-shelves-day', 1]]) { await ev(d => { window.__room(d); window.__ad.freeze(false); }, day); await page.waitForTimeout(6000); await shot(name); }
  await page.mouse.move(640, 400); for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -100); await page.waitForTimeout(2500); await shot('42-shelves-close');
  await ev(() => { window.__ad.G.hero.x = 3; window.__ad.G.hero.z = 5; }); await page.waitForTimeout(2500); await shot('43-shelves-close-bins');
  const kept = await ev(() => { const s = window.__ad.G.shop; s.open = true; const n = () => s.fixtures.flatMap(f => f.slots).reduce((a, x) => a + (x.item?.qty || (x.item ? 1 : 0)), 0), a = n(); for (let i = 0; i < 20; i++) window.__ad.step(3000); return [a, n(), window.__ad.G.char.gold]; });
  console.log('stock before and after a minute of customers, gold:', kept.join(', ')); await shot('44-customers');
} catch (e) { console.error(e); code = 1; }
finally { await browser.close(); server.close(); }
if (errors.length) { console.error('page errors:', errors); code = 1; }
process.exit(code);

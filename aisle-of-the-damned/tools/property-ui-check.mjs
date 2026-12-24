#!/usr/bin/env node
// The property window, played with a real mouse and keyboard in a headless browser (js/ui-property.js).
//   node aisle-of-the-damned/tools/property-ui-check.mjs [--simulate] [--quick] [--shots <dir>]
// Offline by default. --simulate: two players on the disposable SQL backend of multiplayer-local.mjs (it needs
// @electric-sql/pglite, or AOTD_PGLITE=<package folder>), so refreshes, rents and notices come from the real RPCs.
// --quick: the town only, without the other places.
// It never talks to a real server. Exit code 1 on a failed check or a page error.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2), opt = k => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1] || true; };
const online = args.includes('--simulate'), shots = opt('shots');
if (shots) fs.mkdirSync(shots, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
let bad = 0; const errors = [];
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : info); return ok; };
const sim = online ? await (await import('./multiplayer-local.mjs')).start() : null;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });

async function player(name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  if (sim) await sim.install(ctx, origin);
  else await ctx.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  page.on('dialog', d => d.accept());
  await page.goto(`${origin}/aisle-of-the-damned/?seed=7&gfx=soft&nointro=1${sim ? '' : '&offline=1'}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 300000 });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(async n => { if (window.__ad.net._net) await window.__ad.net._net().signIn?.(); await window.__ad.newChar({ name: n }); }, name);
  await page.waitForFunction(() => window.__ad.G.home && window.__ad.G.store, null, { timeout: 300000 });
  await ev(() => { const A = window.__ad; A.closeModals(); A.ui.UI.Prefs.set('tips', false); });
  if (sim) await sim.db.query('update aotd.characters set gold = 200000 where name = $1', [name]);
  const P = { name, page, ev, ctx,
    wait: ms => page.waitForTimeout(ms),
    async gold() { await ev(async s => { const G = window.__ad.G; if (s) { await G.syncServer({ flush: false }); } G.char.gold = 200000; }, !!sim); },
    async go(where, o) { await ev(([w, o]) => { const A = window.__ad; A.closeModals(); A.teleport(w, o || {}); }, [where, o]); await ev(() => window.__ad.G.refreshProperty()); await P.wait(300); await ev(() => window.__ad.closeModals()); },
    // every window that shows a building: its title
    seen: () => ev(() => [...document.querySelectorAll('.prop-panel:not(.hidden)')].filter(p => p.querySelector('.prop-status')?.offsetParent).map(p => p.querySelector('h3').textContent)),
    vis: () => page.locator('.prop-panel:not(.hidden)'),
    btn: (act, id) => page.locator(`.prop-panel:not(.hidden) [data-act="${act}"]${id ? `[data-id="${id}"]` : ''}:visible`).first(),
    async open() { await ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); document.activeElement?.blur(); window.__ad.closeModals(); }); await page.keyboard.press('p'); await page.locator('#panel-properties:not(.hidden)').waitFor(); await P.wait(500); },
    async yes() { if (await page.locator('#confirm:not(.hidden)').count()) await page.click('#confirm-yes'); },
    async does(act, id) { await P.btn(act, id).click(); await P.wait(120); await P.yes(); await P.wait(250); await page.waitForFunction(() => !document.querySelector('.prop-panel.busy')); await P.wait(250); },
    prop: id => ev(i => window.__ad.G.prop(i), id),
    shot: async n => { if (shots) { await P.wait(300); await page.screenshot({ path: path.join(shots, `${sim ? 'online' : 'offline'}-${n}.png`) }); } } };
  await P.gold();
  return P;
}

try {
  const A = await player('Dawn'), { page, ev } = A;
  const cap = await ev(() => ({ zone: window.__ad.G.zoneId, home: window.__ad.G.home.id }));
  const until = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (await f()) return true; await A.wait(200); } return false; };
  const stays = async (what, name) => { await A.wait(1300); const s = await A.seen(); return check(what, s.includes(name), JSON.stringify(s)); };

  // ---- every place: the store's page and the first, a middle and the last building of the list
  await A.go('town');
  const mine = await ev(() => [...window.__ad.G.props.values()].filter(p => p.city === 'brindlemarket' && p.for_sale && !p.mine && p.tier !== 'studio').sort((a, b) => a.price - b.price)[3].id);
  await ev(id => window.__ad.G.property.buy(id), mine);
  check('bought a building to manage', (await A.prop(mine)).mine === 'owner');
  for (const [where, w, o] of [['town', 'town'], ['a capital', 'field', { zone: cap.zone }], ['the field', 'field', { zone: 'middling_wood' }], ['your shop', 'shop'], ['the loft', 'loft']].slice(0, args.includes('--quick') ? 1 : 5)) {
    await A.go(w, o); await A.open();
    if (where === 'town') await A.shot('list');
    const store = await ev(() => window.__ad.G.store);
    await A.does('show', store.id); await stays(`${where}: your store's page stays`, store.name);
    if (where === 'town') await A.shot('store');
    if (await A.btn('back').count()) await A.does('back'); else await A.open();
    await A.does('show', mine); await stays(`${where}: Manage stays`, (await A.prop(mine)).name);
    if (where === 'town') await A.shot('manage');
    const ids = await ev(() => { const l = [...document.querySelectorAll('#panel-properties [data-act="show"]')].map(b => b.dataset.id); return [l[2], l[l.length >> 1], l.at(-1)]; });
    for (const id of ids) {
      if (await A.btn('back').count()) await A.does('back'); else await A.open();
      const b = A.btn('show', id); await b.scrollIntoViewIfNeeded();
      const top = await ev(() => document.querySelector('#panel-properties').scrollTop);
      await A.does('show', id); await stays(`${where}: the page of ${id} stays`, (await A.prop(id)).name);
      if (where === 'town' && id === ids[1]) await A.shot('listing');
      if (await A.btn('back').count()) { await A.does('back'); const now = await ev(() => document.querySelector('#panel-properties').scrollTop); check(`${where}: Back returns to the same place in the list`, Math.abs(now - top) < 3, `${top} -> ${now}`); await A.does('show', id); }
      else check(`${where}: there is a way back`, false);
    }
  }

  // ---- filters
  await A.go('town'); await A.open();
  await page.selectOption('[data-filter="tier"]', 'stall'); await page.selectOption('[data-filter="want"]', 'rent'); await A.wait(200);
  const firstOf = () => ev(() => [...document.querySelectorAll('#panel-properties .prop-list')].at(-1).querySelector('[data-act="show"]').dataset.id);
  const stall = await firstOf();
  check('the filter shows market stalls', (await A.prop(stall)).tier === 'stall');
  await A.does('show', stall); await A.wait(800);
  if (check('a filtered building opens and stays', (await A.seen()).length === 1)) {
    await A.does('back');
    check('Back keeps the filter', await ev(() => document.querySelector('[data-filter="tier"]').value + document.querySelector('[data-filter="want"]').value) === 'stallrent' && await firstOf() === stall);
  }

  // ---- refreshes: gold coming in, the server's list coming in
  await A.open(); await A.does('show', mine); await A.wait(300);
  if (await page.locator('.prop-price:visible').count()) {
    await page.locator('.prop-price:visible').fill('77');
    await ev(async () => { for (let i = 0; i < 6; i++) { window.__ad.G.char.gold++; await window.__ad.G.refreshProperty(); await new Promise(r => setTimeout(r, 300)); } });
    check('a refresh keeps the page, what you typed and where the cursor is', (await A.seen()).length === 1 && await page.locator('.prop-price:visible').inputValue() === '77' && await ev(() => document.activeElement.matches('.prop-price')), JSON.stringify(await A.seen()));
  } else check('the manage page is there to type in', false);
  await A.open();
  { const b = A.btn('show', mine); await b.scrollIntoViewIfNeeded(); const r = await b.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
    await ev(async () => { const G = window.__ad.G; for (let i = 0; i < 3; i++) { G.char.gold += 5; G.props.get([...G.props.keys()][0]); await new Promise(r => setTimeout(r, 250)); } });
    await page.mouse.up(); await A.wait(900);
    check('a click counts when gold comes in between press and release', (await A.seen()).length === 1); }

  // ---- P held down, Escape
  await A.open(); await page.keyboard.down('p'); await page.keyboard.down('p'); await page.keyboard.up('p');
  check('holding P closes the window once', !await page.locator('#panel-properties:not(.hidden)').count());
  await A.open(); await page.keyboard.press('Escape'); await A.wait(200);
  check('Escape closes the window and not more', !await page.locator('.prop-panel:not(.hidden)').count() && !await ev(() => window.__ad.ui.UI.Menu.sysOpen()));
  await ev(() => window.__ad.ui.UI.Menu.toggleSys(false));

  // ---- at a door
  const door = async id => { await ev(i => { const p = window.__ad.G.props.get(i); document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden')); window.__ad.G.moveTo = null; window.__ad.teleport({ x: p.door[0], z: p.door[1] }); }, id); await A.wait(300); await page.keyboard.press('e'); await until(async () => (await A.seen()).length); };
  const free = await ev(() => { const l = [...window.__ad.G.props.values()].filter(p => p.city === 'brindlemarket' && p.mode === 'city' && p.for_rent && p.for_sale && !p.mine).sort((a, b) => a.price - b.price); return (l.find(p => !window.__ad.G.publicCounter(p.id)) || l[0]).id; });
  await door(free);
  check('E at a door opens that building', (await A.seen()).includes((await A.prop(free)).name), JSON.stringify(await A.seen())); await A.wait(1200);
  check('... and it stays while you stand there', (await A.seen()).length === 1); await A.shot('door');
  await ev(() => { window.__ad.G.hero.x += 0; window.__ad.teleport({ x: window.__ad.G.hero.x + 30, z: window.__ad.G.hero.z }); }); 
  check('... and closes when you walk away', await until(async () => !(await A.seen()).length));

  // ---- far from the door: said in the window, and the way there works
  await ev(async id => { const G = window.__ad.G; await G.property.rent(id); }, free);      // your store moves out of the building you own
  await A.go('town'); await A.open();
  const storeId = await ev(() => window.__ad.G.store.id);
  await A.does('show', storeId);
  check('far from your store the window says so and offers the way', await A.btn('walk').count() === 1 && await A.btn('enter').isDisabled()); await A.shot('far');
  if (await A.btn('walk').count()) {
    await A.does('walk');
    check('Walk there leaves the window open and you walking', (await A.seen()).length === 1 && await ev(() => !!window.__ad.G.moveTo));
    await ev(() => window.__ad.freeze()); await ev(() => { for (let i = 0; i < 240 && window.__ad.G.moveTo; i++) window.__ad.step(500); }); await ev(() => window.__ad.freeze(false));
    check('... and you arrive at the door', await until(() => A.btn('enter').isEnabled()), JSON.stringify(await ev(() => window.__ad.state().hero)));
    await A.does('enter'); check('Enter your store goes in', await ev(() => window.__ad.G.mode) === 'shop');
  }
  await A.open(); await A.does('show', storeId); check('inside it says you are inside', /inside/i.test(await page.locator('.prop-away:visible').textContent().catch(() => '')));
  await A.go('field', { zone: 'middling_wood' }); await A.open(); await A.does('show', storeId);
  check('from another zone it says where the building is and offers the map', /Brindlemarket/.test(await page.locator('.prop-away:visible').textContent().catch(() => '')) && await A.btn('map').count() === 1); await A.shot('other-zone');
  if (await A.btn('map').count()) { await A.does('map'); check('the map opens', await page.locator('#panel-map:not(.hidden)').count() === 1); }

  // ---- rent, let, sell and the rest, every step on the same page
  await A.go('town'); await A.gold();
  const on = async (what, ok) => check(`${what}, and the page stays`, ok && (await A.seen()).includes((await A.prop(mine)).name), JSON.stringify([await A.seen(), await A.prop(mine)]));
  await A.open(); await A.does('show', mine);
  await A.does('npc'); await on('let to a merchant', (await A.prop(mine)).mode === 'npc');
  await A.does('empty'); await on('left empty', (await A.prop(mine)).mode === 'empty');
  await page.locator('.prop-rent:visible').fill('42'); await A.does('player_rent'); await on('to let to players', (await A.prop(mine)).mode === 'player_rent' && (await A.prop(mine)).rent === 42);
  await page.locator('.prop-price:visible').fill('9000'); await A.does('list'); await on('put up for sale', (await A.prop(mine)).sale_price === 9000);
  await A.does('unlist'); await on('taken off the market', !(await A.prop(mine)).for_sale);
  check('the store is not said to move when it does not', !await ev(() => window.__ad.G.log.some(l => /has moved to .*Mart/.test(l.text || l.msg || JSON.stringify(l)))));
  await A.shot('let');
  if (sim) {
    const B = await player('Dusk');
    // the same server, and Dusk rents Dawn's building
    await B.go('town'); await B.open(); await B.ev(id => { const G = window.__ad.G; if (!G.props.get(id)) throw Error('not on this server'); }, mine);
    await B.ev(() => { const s = document.querySelector('[data-filter="want"]'); s.value = 'rent'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await B.wait(200);
    await B.does('show', mine); const purse = await B.ev(() => window.__ad.G.char.gold); await B.does('rent', mine);
    check('a second player rents it from the list', (await B.ev(() => window.__ad.G.store?.id)) === mine && (await B.seen()).length === 1);
    { const paid = purse - await B.ev(() => window.__ad.G.char.gold); check('... for the rent the window showed', paid === 42, `${paid}`); } await B.shot('tenant');
    await ev(() => window.__ad.G.refreshProperty()); await A.wait(900);
    await on('the tenant shows on the owner\'s page after a refresh', (await A.prop(mine)).occupant === 'tenant'); await A.shot('landlord');
    await A.does('notice'); await on('notice given', (await A.prop(mine)).notice_at != null);
    await B.ev(() => window.__ad.G.refreshProperty()); 
    check('the tenant sees the notice', await until(async () => /under notice: out at/.test(await B.vis().first().textContent())), await B.vis().first().textContent()); await A.shot('notice'); await B.shot('under-notice');
    await B.does('leave'); check('the tenant gives it up and keeps the page', (await B.ev(() => window.__ad.G.store?.id)) !== mine && (await B.seen()).length === 1);
    await B.ctx.close(); await ev(() => window.__ad.G.refreshProperty()); await A.wait(900);
  }
  await A.does('owner'); await on('the store moves in', (await ev(() => window.__ad.G.store.id)) === mine);
  await A.does('sell'); await on('sold to the city', (await A.prop(mine)).mine !== 'owner');
  check('without a store the window says what to do', /no store yet/i.test(await page.locator('.prop-panel:not(.hidden)').first().textContent()));
  await A.does('back'); await A.does('show', cap.home); await A.does('owner', cap.home); check('the store moves back into the studio', (await ev(() => window.__ad.G.store?.id)) === cap.home && (await A.seen()).length === 1); await A.shot('studio');
  await A.does('back'); const cheap = await ev(() => [...document.querySelectorAll('#panel-properties [data-sec="list"] [data-act="show"]')].map(b => window.__ad.G.props.get(b.dataset.id)).find(p => p.mode === 'city' && p.for_sale && p.for_rent).id); await A.does('show', cheap); await A.does('rent', cheap); check('rented from the list, and the page stays', (await ev(() => window.__ad.G.store.id)) === cheap && (await A.seen()).length === 1);
  await A.does('buy', cheap); check('a tenant buys the building, and the page stays', (await A.prop(cheap)).mine === 'owner' && (await A.seen()).length === 1);
  await A.does('back'); await A.shot('list-owned');
} catch (e) { bad++; console.log('FAIL stopped:', e.message.split('\n').slice(0, 6).join(' | ')); }
for (const e of errors) { bad++; console.log('FAIL page error', e); }
await browser.close(); await sim?.close(); server.close();
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);

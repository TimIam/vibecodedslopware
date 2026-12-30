#!/usr/bin/env node
// The agents' crafting orders in a browser, on the real migrations (tools/multiplayer-local.mjs) and offline on a phone: an order in chat,
// a click on it, taking it, making the thing, handing it over to the buyer and at a supplier, and the pay. About a minute.
//   AOTD_PGLITE=... node tools/commission-check.mjs [online] [phone] [--shots <dir>] [--headed] [--soft]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from './multiplayer-local.mjs';
import { RECIPE } from '../js/items.js';

const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2);
const shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
const parts = args.filter(a => ['online', 'phone'].includes(a)), does = p => !parts.length || parts.includes(p);
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, sim = does('online') ? await start() : null, errors = [], t0 = Date.now(); let ok = 0, bad = 0;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); return c; };
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed'), args: [...(args.includes('--soft') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
async function join(name, online, view) {
  const ctx = await browser.newContext({ ...view, serviceWorkers: 'block' }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); if (online) await sim.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(45000); page.on('pageerror', e => errors.push(name + ': ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(origin + '/aisle-of-the-damned/?gfx=low&seed=5&nointro=1' + (online ? '' : '&offline'), { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 120000 });
  await page.evaluate(async s => { const A = window.__ad; await A.newChar(s); A.closeModals?.(); A.teleport('town'); A.closeModals?.(); }, { name, cls: 'bouncer', race: 'hearthfolk', ruleset: 'pve', agents: true });
  return { name, page, phone: !!view.hasTouch, id: await page.evaluate(() => window.__ad.net.selfId()) };
}
const until = async (p, f, arg, what, ms = 45000) => { let r = true; try { await p.page.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); if (!r) console.log('       log:', await p.page.evaluate(() => window.__ad.G.log.slice(-7).map(l => l.msg))); return r; };
const shot = async (p, n) => { if (shots) await p.page.screenshot({ path: path.join(shots, n + '.png') }); };
const press = (p, l) => (p.phone ? l.tap() : l.click()), co = (p, key, what) => p.page.locator(`#craft [data-order-key="${key}"] [data-co="${what}"]`);
const stand = (p, x, z) => p.page.evaluate(([x, z]) => { const G = window.__ad.G; G.hero.x = x; G.hero.z = z; G.moveTo = null; }, [x, z]);

async function story(p, online) {
  const { page } = p;
  await until(p, () => window.__ad.G.agents.debug().shown > 3, null, 'agents are in town', 30000);
  // the profession for which somebody in town wants a beginner's work, so that one order can be handed over face to face
  const prof = await page.evaluate(() => { const G = window.__ad.G, o = G.commissions.all().find(o => o.slot < 3 && o.prof !== 'cooking' && G.agents.whereIs(o.who.id)); return o?.prof || 'weaponsmith'; });
  await page.evaluate(prof => window.__ad.G.choosePrimary(prof), prof); await until(p, () => !!window.__ad.G.commissions.board, null, 'the board has come', 30000);
  // two orders a beginner can fill: one whose buyer is about, if there is one, and any other
  const [a, b] = await page.evaluate(prof => { const G = window.__ad.G, C = G.commissions, l = C.list().filter(o => o.prof === prof && C.reach(o) === 'can').sort((x, y) => !!G.agents.whereIs(y.who.id) - !!G.agents.whereIs(x.who.id)); return l.slice(0, 2).map(o => ({ key: o.key, name: o.name, recipe: o.recipe, pay: o.pay, cls: o.cls, who: o.who.id, whoName: o.who.name })); }, prof);
  check(!!b, 'a beginner has work');
  // the materials
  const mats = [a, b].flatMap(o => RECIPE[o.recipe].mats);
  if (online) { let slot = 12; for (const m of mats) await sim.db.query(`insert into aotd.items (owner_id, container, slot, kind, def_id, name, qty) select $1, 'bag', $4, kind, id, name, $3 from aotd.item_defs where id = $2`, [p.id, m.id, m.qty, slot++]); await page.evaluate(() => window.__ad.G.syncServer()); }
  else await page.evaluate(async mats => { const I = await import('./js/items.js'), s = window.__ad.G.char.bag.slots; for (const m of mats) s[s.indexOf(null)] = { ...I.makeMat(m.id, m.qty), uid: 'm' + Math.random() }; }, mats);
  // one asks in trade chat (as js/agents-play.js speakUp does, without the wait), and the line opens the order
  const said = await page.evaluate(() => { const G = window.__ad.G; let j = null; for (let i = 0; i < 60 && !j; i++) j = G.commissions.chat(); G.agents.line(G.agents.get(j.id), j.text, 'trade'); return j.text; });
  await until(p, t => [...document.querySelectorAll('#log [data-job]')].some(e => e.textContent.includes(t)), said, 'somebody asks in trade chat: ' + said); await shot(p, p.name + '-1-chat');
  await press(p, page.locator('#log [data-job]').last()); await until(p, () => !document.querySelector('#panel-craft').classList.contains('hidden') && !!document.querySelector('#craft .co.sel'), null, 'a click on the line opens the order');
  await page.waitForTimeout(300); await shot(p, p.name + '-2-orders');
  const wide = await page.evaluate(() => { const e = document.querySelector('#panel-craft'), r = e.getBoundingClientRect(); return [r.left >= -1, r.right <= innerWidth + 1, [...e.querySelectorAll('.co, .co *, .ctabs button')].every(x => x.getBoundingClientRect().right <= r.right)]; }); check(wide.every(Boolean), 'the window fits the screen, and every order the window ' + wide);
  for (const o of [a, b]) { await press(p, co(p, o.key, 'take')); await until(p, k => !!window.__ad.G.commissions.job(k), o.key, `${o.name} is taken`); }
  await until(p, n => [...document.querySelectorAll('#tracker [data-pin^="job:"]')].length === n, 2, 'both are in the tracker');
  const before = await page.evaluate(() => window.__ad.G.char.gold); let gold = before; check(await co(p, a.key, 'give').count() === 0, 'nothing to hand over yet');
  for (const o of [a, b]) { await press(p, co(p, o.key, 'craft')); await until(p, k => { const C = window.__ad.G.commissions, j = C.job(k), x = j && C.pick(j); return x?.items.length && x.items.every(i => i.it.netId || window.__ad.net.isOnline?.() === false); }, o.key, `${o.name} is made`); }
  await shot(p, p.name + '-3-made'); const far = await page.evaluate(k => { const C = window.__ad.G.commissions; return C.place(C.job(k)); }, a.key); if (!far) check(await co(p, a.key, 'give').isDisabled(), 'and can only be handed over in the right place');
  // the arrow
  await press(p, co(p, a.key, 'pin')); await until(p, () => /Hand it to|Leave it with/.test(document.querySelector('#questarrow .qa-name')?.textContent), null, 'the arrow shows the way'); await shot(p, p.name + '-4-arrow');
  // to the buyer, if in town; the other to the smithy
  const at = await page.evaluate(id => { const G = window.__ad.G, q = G.agents.whereIs(id); if (!q) return null; G.agents.hold(id, true); G.hero.x = q.x + 2.5; G.hero.z = q.z; G.moveTo = null; return true; }, a.who), smithy = await page.evaluate(() => { const s = window.__ad.G.interactables().find(x => x.kind === 'smithy'); return [s.x, s.z]; });
  if (!at) { console.log('       (nobody who asked is in town: both go to the smithy)'); await stand(p, ...smithy); }
  for (const [o, buyer] of [[a, at], [b, false]]) {
    if (o === b) await stand(p, ...smithy);
    await until(p, ([k, w]) => { const C = window.__ad.G.commissions, j = C.job(k); return j && (w ? C.place(j) === 'buyer' : !!C.place(j)); }, [o.key, buyer], buyer ? `beside ${o.whoName}` : 'at the smithy');
    await until(p, k => { const e = document.querySelector(`#craft [data-order-key="${k}"] [data-co="give"]`); return e && !e.disabled; }, o.key, 'it can be handed over'); await shot(p, `${p.name}-5-${buyer ? 'buyer' : 'smithy'}`);
    await press(p, co(p, o.key, 'give')); await page.waitForSelector('#confirm:not(.hidden)'); if (o === a) { await shot(p, p.name + '-6-confirm'); await press(p, page.locator('#confirm-no')); check(await page.evaluate(k => window.__ad.G.commissions.pick(window.__ad.G.commissions.job(k)).items.length === 1, o.key), 'a no keeps it'); await press(p, co(p, o.key, 'give')); await page.waitForSelector('#confirm:not(.hidden)'); }
    await press(p, page.locator('#confirm-yes')); await until(p, t => window.__ad.G.log.some(l => l.msg.includes('Order filled: ' + t)), o.name, `${o.name}: filled`);
    await until(p, ([g, pay]) => window.__ad.G.char.gold >= g + pay, [gold, o.pay], `paid, at least ${o.pay}g`); gold = await page.evaluate(() => window.__ad.G.char.gold);
    if (buyer) await until(p, n => window.__ad.G.log.some(l => l.msg.startsWith(`[Say] ${n}:`)), o.whoName, `${o.whoName} says thanks`);
  }
  check(await page.evaluate(ks => ks.every(k => !window.__ad.G.commissions.list().some(o => o.key === k)) && !window.__ad.G.commissions.jobs().length, [a.key, b.key]), 'both are off the list'); check(await page.evaluate(() => !window.__ad.G.char.flags.questPin), 'and off the arrow'); await shot(p, p.name + '-7-after');
  // the menu of somebody who wants something
  const m = await page.evaluate(() => { const G = window.__ad.G, C = G.commissions, o = C.list().find(o => ['can', 'soon'].includes(C.reach(o))); return o && { id: o.who.id, name: o.who.name, key: o.key, thing: o.name }; });
  if (m && !p.phone) {
    await page.keyboard.press('Escape'); await page.evaluate(m => { const G = window.__ad.G; G.agents.line(G.agents.get(m.id), 'anyone?', 'trade'); }, m); await page.locator(`#log b[data-name="${m.name}"]`).last().click(); await page.waitForSelector('#pmenu:not([hidden])');
    const l = page.locator('#pmenu button', { hasText: m.thing }); check(await l.count() > 0, `${m.name}'s menu says what they want`); await shot(p, p.name + '-8-menu'); await l.first().click(); await until(p, k => document.querySelector('#craft .co.sel')?.dataset.orderKey === k, m.key, 'and opens it');
  }
  if (online) { const d = (await sim.db.query(`select count(*)::int n, sum(paid)::int paid from aotd.commissions where character_id = $1 and status = 'done'`, [p.id])).rows[0], g = (await sim.db.query('select gold::int g from aotd.characters where id = $1', [p.id])).rows[0].g; check(d.n === 2 && d.paid === gold - before && g === gold, `the server wrote down two orders and ${d.paid}g, and has the same purse (${g})`); }
}
try {
  if (does('online')) { console.log('online, on the real migrations'); await story(await join('Cy', true, { viewport: { width: 1280, height: 800 } }), true); }
  if (does('phone')) { console.log('offline, on a phone'); await story(await join('Dee', false, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), false); }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 5).join(' ')); if (shots) for (const c of browser.contexts()) for (const [i, q] of c.pages().entries()) await q.screenshot({ path: path.join(shots, `failed-${i}.png`) }).catch(() => {}); }
check(!errors.length, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''));
console.log(`${ok} ok, ${bad} failed`); await browser.close(); server.close(); process.exit(bad ? 1 : 0);

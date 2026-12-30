#!/usr/bin/env node
// Trading in browsers on the real migrations (tools/multiplayer-local.mjs): two players and their window, one phone,
// then an agent on an agent server, an agent offline, and a dungeon: an agent of your group in there with you (PvE and PvP),
// and two players who share one. About two minutes on a graphics card.
//   AOTD_PGLITE=... node tools/trade-check.mjs [players] [agent] [offline] [dungeon] [dungeonpvp] [dungeonpair] [--shots <dir>] [--headed] [--soft]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from './multiplayer-local.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2);
const shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
const parts = args.filter(a => ['players', 'agent', 'offline', 'dungeon', 'dungeonpvp', 'dungeonpair'].includes(a)), does = p => !parts.length || parts.includes(p);
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const sim = await start(), errors = []; let ok = 0, bad = 0; const t0 = Date.now();
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); return c; };
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed'), args: [...(args.includes('--soft') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
async function join(name, cls, { view = { viewport: { width: 1280, height: 800 } }, online = true, ...more } = {}) {
  const ctx = await browser.newContext({ ...view, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  if (online) await sim.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(origin + '/aisle-of-the-damned/?gfx=low&seed=5&nointro=1' + (online ? '' : '&offline'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(async s => { const A = window.__ad; await A.newChar({ ruleset: 'pve', ...s }); A.closeModals?.(); }, { name, cls, race: 'hearthfolk', ...more });
  await page.evaluate(() => { const A = window.__ad; A.teleport('town'); A.closeModals?.(); });
  return { name, page, phone: !!view.hasTouch, id: await page.evaluate(() => window.__ad.net.selfId()) };
}
const say = async (p, text) => { await p.page.evaluate(() => document.activeElement?.blur()); await p.page.keyboard.press('Enter'); await p.page.fill('#chatin', text); await p.page.keyboard.press('Enter'); await p.page.evaluate(() => document.activeElement?.blur()); };
const log = p => p.page.evaluate(() => window.__ad.G.log.map(l => l.msg));
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.page.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); if (!r) console.log('       ' + p.name + ' log:', (await log(p)).slice(-7)); return r; };
const said = (p, text, what, ms) => until(p, t => window.__ad.G.log.some(l => l.msg.includes(t)), text, what, ms);
const shot = async (p, n) => { if (shots) await p.page.screenshot({ path: path.join(shots, n + '.png') }); };
const stand = (p, x, z) => p.page.evaluate(([x, z]) => { const h = window.__ad.G.hero; h.x = x; h.z = z; window.__ad.G.moveTo = null; }, [x, z]);
const bagOf = p => p.page.evaluate(() => window.__ad.G.char.bag.slots.filter(Boolean).map(i => `${i.name} x${i.qty || 1}`).sort().join(', '));
const goldOf = p => p.page.evaluate(() => window.__ad.G.char.gold);
const press = (p, l) => (p.phone ? l.tap() : l.click()), click = (p, sel) => press(p, p.page.locator('#panel-trade ' + sel).first());
const tile = (p, name) => click(p, `.tr-bag .islot[aria-label*="${name}"]`);
const accept = async p => { await p.page.waitForFunction(() => { const b = document.querySelector('#panel-trade [data-do="accept"]'); return b && !b.disabled && b.textContent === 'Accept trade'; }); await click(p, '[data-do="accept"]'); };      // after a change the button can say "Take it back" for one more frame, and a press on that rightly does nothing
const isOpen = () => !document.querySelector('#panel-trade').classList.contains('hidden');
const give = (id, def, qty, slot) => sim.db.query(`insert into aotd.items (owner_id, container, slot, kind, def_id, name, qty) select $1, 'bag', $4, kind, id, name, $3 from aotd.item_defs where id = $2`, [id, def, qty, slot]);
const sword = (id, slot) => sim.db.query(`insert into aotd.items (owner_id, container, slot, kind, base, name, ilvl, rarity, stats, profile) values ($1, 'bag', $2, 'gear', 'mace', 'Mop Handle of Doom', 3, 'rare', '{"str":7}', 'bouncer')`, [id, slot]);
const load = p => p.page.evaluate(() => window.__ad.G.syncServer());

async function players() {
  console.log('two players');
  const [A, B] = await Promise.all([join('Ann Lee', 'mender'), join('Bob', 'butcher', { view: PHONE })]);
  await sim.db.query('update aotd.characters set gold = 200'); await sword(A.id, 20); await give(A.id, 'slime_jelly', 9, 21); await give(B.id, 'honeycomb', 5, 20); await Promise.all([load(A), load(B)]);
  const spot = await A.page.evaluate(() => { const h = window.__ad.G.hero; return [h.x, h.z]; }); await stand(B, spot[0] + 2, spot[1]);
  await until(A, () => window.__ad.G.others.some(o => o.name === 'Bob' && Math.hypot(o.x - window.__ad.G.hero.x, o.z - window.__ad.G.hero.z) < 5), null, 'Ann sees Bob beside her');
  await said(B, '', 'Bob is in'); await say(A, '/trade selling jelly'); await said(A, 'to talk in trade chat type /t selling jelly', '/trade and no name says so, and nothing is sent'); check(!(await log(B)).some(m => m.includes('selling jelly')), 'Bob heard nothing of it');
  await say(A, '/t selling jelly'); await said(B, '[Trade] Ann Lee: selling jelly', '/t is the trade chat');
  await say(A, '/trade bob'); await until(B, () => document.querySelector('#invites .inv')?.innerText.includes('wants to trade'), null, 'Bob gets a card'); await shot(B, 'phone-ask'); await shot(A, 'waiting');
  await press(B, B.page.locator('#invites button[data-yes]')); await until(A, isOpen, null, 'a window opens for Ann'); await until(B, isOpen, null, 'and for Bob');
  await tile(A, 'Mop Handle'); await until(B, () => document.querySelector('#panel-trade .theirs')?.innerText.includes('Mop Handle of Doom'), null, 'Bob sees her mace');
  await A.page.evaluate(() => { window.jelly = window.__ad.G.char.bag.slots.reduce((n, i) => n + (i?.id === 'slime_jelly' ? i.qty : 0), 0); }); await tile(A, 'Slime Jelly'); await A.page.locator('#panel-trade [data-n]').fill('4'); await A.page.keyboard.press('Enter'); await until(B, () => /Slime Jelly x4/.test(document.querySelector('#panel-trade .theirs')?.innerText), null, 'and four of her jellies');
  await B.page.locator('#panel-trade [data-k="gold"]').fill('75'); await B.page.keyboard.press('Enter'); await until(A, () => /75/.test(document.querySelector('#panel-trade .theirs .tr-gold')?.innerText), null, "Ann sees Bob's 75g");
  await A.page.locator('#panel-trade .tr-bag .islot').first().hover(); await shot(A, 'open-tip'); await B.page.waitForTimeout(1300); await shot(B, 'phone-open');
  await accept(A); await until(B, () => document.querySelector('#panel-trade .theirs')?.classList.contains('ok'), null, 'Ann accepts, and Bob sees it'); await shot(B, 'phone-accepted'); await click(B, '.theirs .tr-row'); await until(B, () => /Mop Handle/.test(document.querySelector('#tooltip:not(.hidden)')?.innerText), null, 'a tap on it shows its card'); await shot(B, 'phone-tip');
  await tile(B, 'Honeycomb'); await until(A, () => { const o = window.__ad.G.trade.on; return !o.mine.ok && o.theirs.items.length === 1; }, null, 'Bob adds something: her accept is gone'); await shot(A, 'changed');
  await accept(A); await accept(B); await said(A, 'Traded with Bob', 'done, says Ann'); await said(B, 'Traded with Ann Lee', 'and Bob');
  await until(A, () => window.__ad.G.char.gold === 275 && window.__ad.G.char.bag.slots.some(i => i?.id === 'honeycomb' && i.qty === 5) && window.__ad.G.char.bag.slots.reduce((n, i) => n + (i?.id === 'slime_jelly' ? i.qty : 0), 0) === window.jelly - 4, null, 'Ann has the gold, the honeycomb and four jellies fewer');
  await until(B, () => window.__ad.G.char.gold === 125 && window.__ad.G.char.bag.slots.some(i => i?.name === 'Mop Handle of Doom') && window.__ad.G.char.bag.slots.some(i => i?.id === 'slime_jelly' && i.qty === 4), null, 'Bob has the mace and four'); check(!(await A.page.evaluate(isOpen)) && !(await B.page.evaluate(isOpen)), 'both windows are shut');
  // by keyboard, from the menu, a present, and what ends it
  await A.page.evaluate(id => { window.__ad.G.picked = { id, name: 'Bob' }; }, B.id); await say(A, '/trade'); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, '/trade alone asks whoever is picked'); await say(B, '/accept'); await until(A, isOpen, null, '/accept opens it');
  await A.page.locator('#panel-trade .tr-bag .islot').first().focus(); await A.page.keyboard.press('Enter'); await until(A, () => window.__ad.G.trade.on.mine.items.length === 1, null, 'Enter on a bag slot offers it'); check(await A.page.evaluate(() => !!document.activeElement.closest('.tr-bag')), 'and the keyboard stays in the bag');
  await A.page.waitForTimeout(400); await accept(A); await A.page.waitForSelector('#confirm:not(.hidden)'); await A.page.waitForTimeout(150); check(await A.page.evaluate(() => document.activeElement.id) === 'confirm-no', 'giving something for nothing asks first, on Cancel'); await shot(A, 'gift'); await A.page.keyboard.press('Enter'); check(!(await A.page.evaluate(() => window.__ad.G.trade.on.mine.ok)), 'Enter there gives nothing');
  const before = [await bagOf(A), await goldOf(A), await bagOf(B), await goldOf(B)].join('|'); await stand(B, spot[0] + 40, spot[1]); await said(A, 'too far apart', 'Bob walks off: the trade is over for her', 12000); await until(B, () => !window.__ad.G.trade.on, null, 'and for him');
  await stand(B, spot[0] + 2, spot[1]); await A.page.waitForTimeout(700); await until(A, () => window.__ad.G.others.some(o => o.name === 'Bob' && Math.hypot(o.x - window.__ad.G.hero.x, o.z - window.__ad.G.hero.z) < 5), null, 'he comes back');
  await byMenu(A, { id: B.id, name: 'Bob' }, 'a player'); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'and Bob is asked'); await press(B, B.page.locator('#invites button:not([data-yes])').first()); await said(A, 'does not want to trade', 'he says no');
  await say(B, '/trade Ann Lee'); await until(A, () => !!document.querySelector('#invites .inv'), null, 'he asks her'); await A.page.locator('#invites button[data-yes]').click(); await until(B, isOpen, null, 'and it opens'); await A.page.keyboard.press('Escape'); await until(B, () => !window.__ad.G.trade.on, null, 'Esc closes it for both');
  check([await bagOf(A), await goldOf(A), await bagOf(B), await goldOf(B)].join('|') === before, 'and nothing moved'); const n = await sim.db.query(`select sum(gold)::int as g from aotd.characters`); check(n.rows[0].g === 400, 'the same gold as before: ' + n.rows[0].g);
  await Promise.all([A, B].map(p => p.page.context().close()));
}
async function meet(p) {      // an agent in town, brought to where you stand
  await until(p, () => window.__ad.G.agents.debug().shown > 3, null, 'agents are in town', 15000);
  return p.page.evaluate(() => { const G = window.__ad.G, q = G.agents.debug().recs.find(q => q.on && q.shown && q.place?.zone === 'town' && q.pos); G.agents.hold(q.a.id, true); G.hero.x = q.pos.x + 2.5; G.hero.z = q.pos.z; G.moveTo = null; return { id: q.a.id, name: q.a.name }; });
}
// where somebody is drawn, and where the name over them is
const seat = (p, id) => p.page.evaluate(id => { const A = window.__ad, G = A.G; A.render(); const o = G.agents.whereIs(id) || G.others.find(o => o.id === id), name = (G.agents.get(id)?.a || o).name, l = [...document.querySelectorAll('.lbl')].find(l => l._who && l.style.display !== 'none' && l.textContent.replace('▸ ', '').replace(/ L\d+$/, '').trim() === name), r = l?.getBoundingClientRect(), [x, y] = A.project(o.x, 0.9, o.z); return { x, y, nx: r && r.left + r.width / 2, ny: r && r.top + r.height / 2 }; }, id);
// once the camera has stopped gliding
async function still(p, id) { await p.page.evaluate(id => window.__ad.G.agents.hold(id, true), id); let a = await seat(p, id); for (let i = 0; i < 40; i++) { await p.page.waitForTimeout(150); const b = await seat(p, id); if (Math.hypot(a.x - b.x, a.y - b.y) < 0.8) return b; a = b; } return a; }
const menuShut = p => p.page.evaluate(() => document.querySelector('#pmenu').hidden);
// right click on the figure, then on the name; left click only selects; far off the menu says so
async function byMenu(p, a, who) {
  let s = await still(p, a.id);
  if (p.phone) await p.page.touchscreen.tap(s.x, s.y);
  else {
    await p.page.mouse.click(s.x, s.y); check(await menuShut(p) && await p.page.evaluate(id => window.__ad.G.picked?.id === id, a.id), `a left click only selects ${who}`);
    await p.page.mouse.click(s.x, s.y, { button: 'right' }); check(!(await menuShut(p)) && (await p.page.innerText('#pmenu')).includes(a.name), `a right click on ${who} opens the menu`); await shot(p, 'menu-' + who.replace(/ /g, '-')); check(await p.page.evaluate(() => !window.__ad.G.fightTarget() && !window.__ad.G.looking), 'and attacks nobody'); await p.page.keyboard.press('Escape');
    const was = await p.page.evaluate(() => { const h = window.__ad.G.hero; return [h.x, h.z]; }); let far = null;
    for (const [x, z] of [[9, 9], [-9, -9], [12, 0], [0, 12], [-12, 0], [0, -12]]) { await stand(p, was[0] + x, was[1] + z); far = await still(p, a.id); if (far.x > 320 && far.x < 990 && far.y > 130 && far.y < 580) break; }
    await p.page.mouse.click(far.x, far.y, { button: 'right' }); check(!(await menuShut(p)) && /m away: walk up/.test(await p.page.innerText('#pmenu')), 'from too far off the menu says so'); await shot(p, 'menu-far-' + who.replace(/ /g, '-')); await p.page.keyboard.press('Escape'); await stand(p, ...was);
    s = await still(p, a.id); if (check(!!s.nx, 'the name over the head is there')) { await p.page.mouse.click(s.nx, s.ny, { button: 'right' }); check(!(await menuShut(p)), 'a right click on the name opens it as well'); }
  }
  check(await p.page.locator('#pmenu button', { hasText: 'Trade' }).count() === 1, 'Trade is in it'); await press(p, p.page.locator('#pmenu button', { hasText: 'Trade' }));
}
async function withAgent(p, name, ready) {
  const a = await meet(p); check(!(await p.page.evaluate(id => window.__ad.G.party.some(q => q.id === id), a.id)), `${a.name} is not in your group`); await byMenu(p, a, 'an agent'); await until(p, isOpen, null, `${a.name} trades`); await until(p, n => window.__ad.G.log.some(l => l.msg.includes(`${n}: `)), a.name, 'and says so in chat'); await shot(p, name + '-open');
  const W = () => window.__ad.G.trade.on, was = await goldOf(p), stock = await p.page.evaluate(() => window.__ad.G.trade.on.terms.stock.map(s => ({ key: s.key, price: s.price, name: s.item.name, qty: s.item.qty || 1 }))), s = [...stock].sort((x, y) => x.price - y.price)[0];
  await click(p, `[data-key="${s.key}"]`); await until(p, () => window.__ad.G.trade.on.says?.code === 'short', null, 'asked for something, it names its price'); check(await p.page.locator('#panel-trade [data-do="accept"]').isDisabled(), 'and there is no deal yet'); await shot(p, name + '-short');
  await click(p, '[data-do="need"]'); await until(p, () => window.__ad.G.trade.on.says?.ok, null, 'for its price it agrees'); await shot(p, name + '-agreed'); await accept(p); await said(p, 'Traded with ' + a.name, 'and the deal is done');
  await until(p, ([g, s]) => window.__ad.G.char.gold === g - s.price && window.__ad.G.char.bag.slots.some(i => i?.name === s.name && (i.qty || 1) >= s.qty), [was, s], `${s.price}g paid, ${s.name} in the bag`); await until(p, k => window.__ad.G.trade.on.terms.stock.find(s => s.key === k).sold, s.key, 'and that one is gone for today');
  await tile(p, ready); await until(p, () => !!window.__ad.G.trade.on.says, null, 'offered something of yours, it answers'); const v = await p.page.evaluate(() => window.__ad.G.trade.on.says), g = await goldOf(p);
  if (check(v.ok && v.pay > 0, `it pays ${v.pay}g`)) { await accept(p); await until(p, w => window.__ad.G.char.gold === w && !window.__ad.G.char.bag.slots.some(i => i?.id === 'honeycomb'), g + v.pay, 'you have the gold and it has the honeycomb'); }
  await click(p, '[data-do="cancel"]'); check(!(await p.page.evaluate(isOpen)), 'Cancel closes it'); void W; return a;
}
async function agent() {
  console.log('an agent, on the live server'); const C = await join('Cy', 'bouncer', { agents: true }); await sim.db.query('update aotd.characters set gold = 300 where id = $1', [C.id]); await give(C.id, 'honeycomb', 3, 20); await load(C); const a = await withAgent(C, 'agent', 'Honeycomb');
  await C.page.evaluate(a => { const G = window.__ad.G, p = G.agents.whereIs(a.id); G.agents.hold(a.id, true); G.hero.x = p.x + 2; G.hero.z = p.z; G.trade.offerSoon(); }, a); await until(C, () => document.querySelector('#invites .inv')?.innerText.includes('agent'), null, 'an agent close by may ask you, too', 12000); await shot(C, 'agent-asks'); await C.page.locator('#invites button:not([data-yes])').click(); await until(C, () => !document.querySelector('#invites .inv'), null, 'and takes a no');
  const n = await sim.db.query('select count(*)::int as n from aotd.agent_deals'); check(n.rows[0].n === 2, 'the server wrote down two deals'); await C.page.context().close();
}
async function offline() {
  console.log('an agent, offline'); const D = await join('Dee', 'bouncer', { view: PHONE, online: false, agents: true });
  await D.page.evaluate(() => { const G = window.__ad.G; G.char.gold = 300; const b = G.char.bag.slots; b[b.indexOf(null)] = { type: 'good', id: 'honeycomb', name: 'Drippy Honeycomb', qty: 3, fair: 14, rarity: 'common', uid: 'x1' }; }); await withAgent(D, 'phone-agent', 'Honeycomb');
  await D.page.evaluate(() => { const G = window.__ad.G; G.picked = null; G.selectTarget(null); }); await say(D, '/trade'); await said(D, 'Trade with whom?', '/trade with nobody picked explains itself'); await D.page.context().close();
}
// An agent of your group in a dungeon stands beside you, and is a few metres off, not where it last was in town.
const calm = p => p.page.evaluate(() => { clearInterval(window.__calm); window.__calm = setInterval(() => { const G = window.__ad.G, h = G.hero; if (!h) return; h.hp = h.maxHp; h.lastCombatAt = -99; for (const e of G.world.ents) if (e.kind === 'monster') { e.ai = 'scripted'; e.autoTarget = null; } }, 100); });
const bring = async (p, door = async () => { }) => {
  await until(p, () => window.__ad.G.agents.debug().shown > 3, null, 'agents are about', 15000); await calm(p);
  const a = await p.page.evaluate(() => { const G = window.__ad.G, q = G.agents.debug().recs.find(q => q.on && !q.downUntil && Math.abs(q.a.level - G.char.level) <= 4); G.invite({ id: q.a.id, name: q.a.name, agent: true }); return { id: q.a.id, name: q.a.name }; });
  await until(p, id => window.__ad.G.party.some(m => m.id === id) && !!window.__ad.G.agents.whereIs(id), a.id, a.name + ' joins your group in town', 12000);
  await door(); await p.page.evaluate(() => { const G = window.__ad.G; G.enter('dungeon', { dungeon: 'dun_root_cellar' }); }); await until(p, id => window.__ad.G.mode === 'dungeon' && window.__ad.G.world.ents.some(e => e.kind === 'ally' && e.partyId === id), a.id, 'and comes into the dungeon'); return a;
};
async function dungeon() {
  console.log('an agent of your group, in a dungeon'); const E = await join('Eve', 'bouncer', { agents: true }); await sim.db.query('update aotd.characters set gold = 300 where id = $1', [E.id]); await give(E.id, 'honeycomb', 3, 20); await load(E); const a = await bring(E);
  const off = await E.page.evaluate(id => { const G = window.__ad.G, o = G.agents.whereIs(id); return o && Math.hypot(o.x - G.hero.x, o.z - G.hero.z); }, a.id); check(off != null && off < 10, `it stands ${off?.toFixed(1)} m from you`);
  await E.page.evaluate(id => { const G = window.__ad.G; window.__ad.closeModals?.(); G.picked = { id, name: G.agents.get(id).a.name }; G.selectTarget(G.world.ents.find(e => e.partyId === id)); }, a.id); await E.page.waitForTimeout(400);
  await E.page.locator('#targetframe').click(); check(!(await menuShut(E)), 'its frame opens the menu'); const words = await E.page.innerText('#pmenu'); check(/Trade/.test(words) && !/m away|not near/.test(words), 'Trade is in it, and it is not far away'); await shot(E, 'dungeon-menu'); await E.page.locator('#pmenu button', { hasText: 'Trade' }).click();
  await until(E, isOpen, null, `${a.name} trades in there`, 12000); await shot(E, 'dungeon-open'); await tile(E, 'Honeycomb'); await until(E, () => !!window.__ad.G.trade.on?.says, null, 'offered something, it answers'); const v = await E.page.evaluate(() => window.__ad.G.trade.on?.says), g = await goldOf(E);
  if (check(v?.ok && v.pay > 0, `it pays ${v?.pay}g`)) { await accept(E); await until(E, w => window.__ad.G.char.gold === w && !window.__ad.G.char.bag.slots.some(i => i?.id === 'honeycomb'), g + v.pay, 'you have the gold and it has the honeycomb'); }
  const rest = await bagOf(E); await E.page.waitForTimeout(6000); check(await E.page.evaluate(isOpen), 'and it stays open while you stand together'); check(await bagOf(E) === rest, 'nothing else left the bag');
  await E.page.evaluate(id => { const G = window.__ad.G; window.__far = setInterval(() => { const e = G.world.ents.find(e => e.partyId === id); if (e) { e.x = G.hero.x + 40; e.z = G.hero.z; } }, 30); }, a.id); await said(E, 'too far apart', 'really far apart it ends', 9000); await E.page.evaluate(() => clearInterval(window.__far));
  await E.page.evaluate(id => { const G = window.__ad.G, e = G.world.ents.find(e => e.partyId === id); e.x = G.hero.x + 1.5; e.z = G.hero.z; }, a.id); await say(E, '/trade'); await until(E, isOpen, null, '/trade opens it again', 12000);
  await E.page.evaluate(() => window.__ad.G.leaveDungeon()); await until(E, () => window.__ad.G.mode !== 'dungeon', null, 'you leave the dungeon'); check(await bagOf(E) === rest, 'the bag is the same outside'); await E.page.context().close();
}
async function dungeonpvp() {
  // that server follows every step, so it has to see her at the trapdoor first
  console.log('the same on a PvP server'); const F = await join('Fay', 'bouncer', { agents: true, ruleset: 'pvp' }), b = await bring(F, async () => { await sim.db.query(`update aotd.field_motion set zone = 'town', x = -20, z = 25.5, credit = 3, path = null, room_exit = null, at_time = clock_timestamp() where id = $1`, [F.id]); await F.page.evaluate(() => { const G = window.__ad.G; if (G.mode !== 'town') G.enter('town'); G.hero.x = -20; G.hero.z = 25.5; G.moveTo = null; }); });
  await F.page.waitForTimeout(2500); check(await F.page.evaluate(() => window.__ad.G.mode === 'dungeon'), 'and the server lets her stay in it'); await F.page.evaluate(b => window.__ad.G.trade.request({ ...b, agent: true }), b); await until(F, isOpen, null, b.name + ' trades in there', 12000); await shot(F, 'dungeon-pvp');
  const s = await F.page.evaluate(() => [...window.__ad.G.trade.on.terms.stock].map(s => ({ key: s.key, price: s.price, name: s.item.name })).sort((x, y) => x.price - y.price)[0]); await sim.db.query('update aotd.characters set gold = 300 where id = $1', [F.id]); await load(F);
  await click(F, `[data-key="${s.key}"]`); await until(F, () => window.__ad.G.trade.on.says?.code === 'short', null, 'it names its price'); await click(F, '[data-do="need"]'); await until(F, () => window.__ad.G.trade.on.says?.ok, null, 'and agrees to it'); await accept(F); await until(F, ([g, n]) => window.__ad.G.char.gold === g && window.__ad.G.char.bag.slots.some(i => i?.name === n), [300 - s.price, s.name], `${s.name} bought for ${s.price}g`); await F.page.context().close();
}
async function dungeonpair() {
  console.log('two players in one dungeon'); const [A, B] = await Promise.all([join('Gus Lee', 'bouncer'), join('Hal', 'mender')]); for (const p of [A, B]) { await calm(p); await until(p, () => window.__ad.G.social?.loaded, null, p.name + ' has the social list', 15000); }
  await A.page.evaluate(id => window.__ad.G.social.invite({ id, name: 'Hal' }), B.id); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'Hal gets the invite', 12000); await B.page.click('#invites .inv button[data-yes]');
  for (const p of [A, B]) await until(p, () => !!window.__ad.G.social.channel && window.__ad.G.social.members().length === 1, null, p.name + ' is in the group', 12000);
  await A.page.evaluate(() => window.__ad.G.enter('dungeon', { dungeon: 'dun_root_cellar' })); await until(B, () => /opened/.test(document.querySelector('#invites .inv')?.innerText || ''), null, 'Hal gets the card', 15000); await B.page.click('#invites .inv button[data-yes]');
  for (const p of [A, B]) await until(p, () => window.__ad.G.share.players.length === 2 && window.__ad.G.world.ents.some(e => e.real), null, p.name + ' sees the other', 20000);
  const near = await A.page.evaluate(id => window.__ad.G.trade.tooFar({ id, name: 'Hal' }), B.id); check(near === null, 'the menu has Hal beside her: ' + near);
  // the server has Hal somewhere else outdoors: he came by the card. That they share the run is what counts.
  await sim.db.query(`update aotd.characters set gold = 100, zone = case when id = $1 then 'furrowfield' else zone end`, [B.id]); await give(A.id, 'honeycomb', 3, 20); await Promise.all([load(A), load(B)]);
  await say(A, '/trade Hal'); await until(B, () => /wants to trade/.test(document.querySelector('#invites .inv')?.innerText || ''), null, 'Hal gets the card in there', 12000); await B.page.locator('#invites button[data-yes]').first().click(); await until(A, isOpen, null, 'a window opens for Gus'); await until(B, isOpen, null, 'and for Hal'); await shot(A, 'dungeon-pair');
  await tile(A, 'Honeycomb'); await until(B, () => /Honeycomb/.test(document.querySelector('#panel-trade .theirs')?.innerText), null, 'Hal sees the honeycomb'); await B.page.locator('#panel-trade [data-k="gold"]').fill('30'); await B.page.keyboard.press('Enter'); await until(A, () => /30/.test(document.querySelector('#panel-trade .theirs .tr-gold')?.innerText), null, 'Gus sees the 30g');
  await A.page.waitForTimeout(1300); await accept(A); await accept(B); await said(A, 'Traded with Hal', 'done'); await until(A, () => window.__ad.G.char.gold === 130 && !window.__ad.G.char.bag.slots.some(i => i?.id === 'honeycomb'), null, 'Gus has the gold'); await until(B, () => window.__ad.G.char.gold === 70 && window.__ad.G.char.bag.slots.some(i => i?.id === 'honeycomb' && i.qty === 3), null, 'Hal has the honeycomb');
  const rest = [await bagOf(A), await bagOf(B)].join('|'); await B.page.waitForTimeout(3200); await say(B, '/trade Gus Lee'); await until(A, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'Hal asks once more', 12000); await A.page.locator('#invites button[data-yes]').first().click(); await until(B, isOpen, null, 'and it opens');
  await B.page.evaluate(() => window.__ad.G.leaveDungeon()); await until(B, () => !window.__ad.G.trade.on, null, 'Hal leaves the dungeon: over for him', 9000); await until(A, () => !window.__ad.G.trade.on, null, 'and for Gus', 12000); check([await bagOf(A), await bagOf(B)].join('|') === rest, 'and nothing left either bag');
  await A.page.evaluate(id => window.__ad.G.trade.request({ id, name: 'Hal' }), B.id); await said(A, 'not in this dungeon', 'asked now, she is told he is not in there');
  await Promise.all([A, B].map(p => p.page.context().close()));
}
try { for (const [n, f] of Object.entries({ players, agent, offline, dungeon, dungeonpvp, dungeonpair })) if (does(n)) await f(); } catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 4).join(' ')); for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) if (shots) await p.screenshot({ path: path.join(shots, `failed-${browser.contexts().indexOf(c)}-${i}.png`) }).catch(() => {}); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log(`trade check: ${ok} passed, ${bad} failed`);
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

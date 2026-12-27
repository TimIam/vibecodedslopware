#!/usr/bin/env node
// Three players in three browsers on the real migrations (tools/multiplayer-local.mjs): invites, the group's frames and
// health, party chat, whispers nobody else gets, friends, the ignore list, a syndicate with ranks and a treasury.
//   AOTD_PGLITE=... node tools/social-check.mjs [--shots <dir>] [--headed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from './multiplayer-local.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2);
const shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null; if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html';
  if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const sim = await start(), errors = []; let ok = 0, bad = 0;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what + ' (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); };
// the graphics card by default: three pages drawn in software take minutes (--soft for a machine without one)
const browser = await chromium.launch({ channel: 'chrome', headless: !args.includes('--headed'), args: [...(args.includes('--soft') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
const t0 = Date.now();
async function join(name, cls, race, flags = '', more = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block' });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  await sim.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(name + ': ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(name + ': ' + m.text().slice(0, 200)); });
  await page.goto(origin + '/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1' + flags, { waitUntil: 'domcontentloaded' });
  const broken = new Promise((_, no) => page.once('pageerror', e => no(Error(name + ' cannot start: ' + e.message)))); broken.catch(() => {});
  await Promise.race([broken, page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 })]);
  await page.evaluate(async s => { const A = window.__ad; await A.newChar({ ...s, ruleset: 'pve' }); A.closeModals?.(); }, { name, cls, race, ...more });
  const id = await page.evaluate(() => window.__ad.net.selfId());
  return { name, page, id };
}
const say = async (p, text) => { await p.page.evaluate(() => { document.activeElement?.blur(); }); await p.page.keyboard.press('Enter'); await p.page.fill('#chatin', text); await p.page.keyboard.press('Enter'); await p.page.evaluate(() => document.activeElement?.blur()); };
const log = p => p.page.evaluate(() => window.__ad.G.log.map(l => l.msg));
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.page.waitForFunction(f, arg, { timeout: ms, polling: 150 }); } catch { r = false; } check(r, what); if (!r) console.log('       ' + p.name + ' log:', (await log(p)).slice(-6)); return r; };
const said = (p, text, what) => until(p, t => window.__ad.G.log.some(l => l.msg.includes(t)), text, what);
const shot = async (p, n) => { if (shots) await p.page.screenshot({ path: path.join(shots, n + '.png') }); };

try {
  const [A, B, C] = await Promise.all([join('Ann Lee', 'mender', 'mosskin'), join('Bob', 'butcher', 'hearthfolk'), join('Cy', 'hexer', 'hearthfolk', '&fullflow&nomenu=1&notutorial=1')]);
  await until(A, () => window.__ad.net.players().length === 2, null, 'three players see each other on the server');
  for (const p of [A, B, C]) await until(p, () => window.__ad.G.social?.loaded, null, p.name + ' has loaded the social list');

  console.log('invites');
  await say(A, '/invite bob');
  await until(B, () => document.querySelector('#invites .inv')?.innerText.includes('Ann Lee'), null, 'Bob gets a card from Ann Lee');
  await shot(B, 'invite-card');
  await B.page.click('#invites .inv button[data-yes]');
  await said(A, 'Bob joined your group', 'Ann is told that Bob joined'); await said(B, 'Ann Lee joined your group', 'Bob is told that Ann is with him');
  await until(B, () => !document.querySelector('#invites .inv'), null, 'the card goes away');
  await say(A, '/invite Cy'); await until(C, () => !!document.querySelector('#invites .inv'), null, 'Cy gets a card');
  await say(C, '/decline'); await said(A, 'declined', 'Ann is told that Cy declined');
  check((await C.page.evaluate(() => window.__ad.G.party.length)) === 1, 'Cy is still alone');

  console.log('group frames');
  await until(A, () => document.querySelectorAll('#party .frame.friend:not(.away)').length === 1, null, 'Ann sees a frame for Bob');
  await B.page.evaluate(() => { const h = window.__ad.G.hero; h.hp = Math.round(h.maxHp / 2); });
  await until(A, id => { const s = window.__ad.G.social, f = s.frame(s.members()[0]); return f.id === id && f.hp < f.max * 0.8; }, B.id, "Ann sees Bob's health go down");
  await shot(A, 'group-frames');

  console.log('chat');
  await say(A, '/p dungeon later?'); await said(B, '[Party] Ann Lee: dungeon later?', 'party chat arrives');
  await say(A, '/w Cy secret plan'); await said(C, '[Whisper] Ann Lee: secret plan', 'a whisper arrives');
  await say(C, '/r who is this'); await said(A, '[Whisper] Cy: who is this', '/r answers it');
  await say(C, '/w ann lee two words'); await said(A, '[Whisper] Cy: two words', 'a name with a space works');
  await say(C, '/t selling pickles'); await said(B, '[Trade] Cy: selling pickles', 'trade chat reaches the server');
  await say(A, '/w Nobody hi'); await A.page.waitForTimeout(800);
  const lb = await log(B), lc = await log(C);
  check(!lb.some(m => /secret plan|who is this|two words/.test(m)), 'Bob saw none of the whispers'); check(!lc.some(m => m.includes('dungeon later')), 'Cy saw none of the party chat');
  check((await log(A)).slice(-3).some(m => /nobody|not|no one|online/i.test(m) && !m.startsWith('[To]')), 'a whisper to nobody says so: ' + (await log(A)).at(-1));
  check((await A.page.textContent('#chatbar .chan')) === 'Say', 'and the next line is not for them');
  await shot(A, 'chat');

  console.log('in the world');
  await C.page.evaluate(() => { const A = window.__ad; A.teleport('field', { zone: 'furrowfield' }); A.closeModals?.(); });      // a new character begins in its own shop
  await until(B, () => window.__ad.G.others.some(o => o.real && o.name === 'Cy'), null, 'Cy comes outside');
  await say(C, '/s anyone selling bread?');
  await until(B, () => [...document.querySelectorAll('.lbl.bubble')].some(l => /selling bread/.test(l.textContent)), null, 'Bob sees a bubble over Cy'); await shot(B, 'bubble');
  const at = await B.page.evaluate(() => { const l = [...document.querySelectorAll('.lbl')].find(l => l.textContent.trim() === 'Cy'); const r = l?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.bottom + 45 }; });
  check(!!at, 'Cy has a name over the head'); if (at) { await B.page.mouse.click(at.x, at.y); check(!(await B.page.isVisible('#pmenu')), 'a left click on Cy only selects'); await B.page.mouse.click(at.x, at.y, { button: 'right' }); check(await B.page.locator('#pmenu').innerText().then(t => t.includes('Cy') && t.includes('Whisper')).catch(() => false) && await B.page.isVisible('#pmenu'), 'a right click opens the menu'); await shot(B, 'world-menu'); await B.page.keyboard.press('Escape'); }
  await C.page.evaluate(() => { const G = window.__ad.G; G._was = G.inCombat; G.inCombat = () => true; }); await C.page.waitForTimeout(500);
  await say(A, '/invite Cy'); await said(C, 'invites you to a group', 'an invite during a fight is told in the log'); await C.page.waitForTimeout(400);
  check((await C.page.locator('#invites .inv').count()) === 0 && (await C.page.locator('.cq.k-invite').count()) === 1, 'and waits as a small card'); await shot(C, 'fight-card');
  await C.page.evaluate(() => { const G = window.__ad.G; G.inCombat = G._was; }); await C.page.waitForTimeout(400);
  await C.page.click('.cq.k-invite'); await until(C, () => !!document.querySelector('#invites .inv'), null, 'a click brings it up'); await C.page.click('#invites .inv button:not([data-yes])');
  await until(C, () => !document.querySelector('.cq.k-invite') && !document.querySelector('#invites .inv'), null, 'and declining clears both');

  console.log('friends and ignoring');
  await say(A, '/friend Cy'); await until(A, () => window.__ad.G.social.data.friends.length === 1, null, 'Cy is a friend');
  await say(B, '/ignore Cy'); await until(B, () => window.__ad.G.social.data.ignored.length === 1, null, 'Bob ignores Cy');
  await say(C, '/t spam spam'); await said(A, 'spam spam', 'Ann hears Cy'); check(!(await log(B)).some(m => m.includes('spam spam')), 'Bob does not');
  await say(C, '/w Bob let me in'); await C.page.waitForTimeout(700); check(!(await log(B)).some(m => m.includes('let me in')), 'nor a whisper from Cy');

  console.log('syndicate');
  await sim.db.query('update aotd.characters set gold = 500'); await A.page.evaluate(() => window.__ad.G.syncServer());
  await A.page.keyboard.press('u'); await A.page.click('#partyboard [data-tab="syndicate"]'); await shot(A, 'syndicate-none');
  await A.page.fill('[data-k="sname"]', 'Salted Earth'); await A.page.fill('[data-k="stag"]', 'SALT'); await A.page.click('[data-do="found"]');
  await until(A, () => window.__ad.G.social.syndicate?.tag === 'SALT', null, 'Ann founds Salted Earth'); check((await A.page.evaluate(() => window.__ad.G.char.gold)) === 400, 'and pays 100g');
  await A.page.fill('[data-k="recruit"]', 'Bob'); await A.page.click('[data-do="recruit"]');
  await until(B, () => document.querySelector('#invites .inv')?.innerText.includes('Salted Earth'), null, 'Bob is asked to join'); await shot(B, 'syndicate-invite');
  await say(B, '/accept'); await said(A, 'Bob joined Salted Earth', 'Bob joined');
  await A.page.fill('[data-k="amount"]', '150'); await A.page.click('[data-do="pay"]');
  await until(A, () => window.__ad.G.social.syndicate.treasury === 150 && window.__ad.G.char.gold === 250, null, '150g in the treasury, 250g left');
  await A.page.fill('[data-k="notice"]', 'Raid on Friday'); await A.page.click('[data-do="notice"]'); await said(B, 'Notice: Raid on Friday', 'Bob reads the notice');
  await say(B, '/sy evening all'); await said(A, '[Syndicate] Bob: evening all', 'syndicate chat arrives'); check(!(await log(C)).some(m => m.includes('evening all')), 'Cy does not hear it');
  await A.page.click(`[data-do="rank"][data-id="${B.id}"]`); await said(B, 'You are now Partner', 'Bob is promoted');
  await shot(A, 'syndicate');
  for (const t of ['group', 'friends', 'online']) { await A.page.click(`#partyboard [data-tab="${t}"]`); await shot(A, 'tab-' + t); }
  await A.page.click(`#partyboard .pname[data-who="${B.id}"]`); check(await A.page.isVisible('#pmenu'), 'a click on a name opens the menu'); await shot(A, 'player-menu'); await A.page.keyboard.press('Escape');
  check(!(await A.page.isVisible('#pmenu')) && await A.page.isVisible('#panel-party'), 'Esc closes the menu, not the window');

  console.log('companions, and leaving');
  await A.page.click('#partyboard [data-tab="group"]'); await A.page.click('[data-inv="f1"]');
  check((await A.page.evaluate(() => window.__ad.G.party.map(p => p.id))).join() === ['me', B.id, 'f1'].join(), 'a computer companion fills a spot beside Bob');
  await until(A, () => window.__ad.G.world.ents.some(e => e.partyId === 'f1' && e.alive), null, 'and stands in the field with Ann at once'); await shot(A, 'companion');
  await B.page.reload({ waitUntil: 'domcontentloaded' }); await B.page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await B.page.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Bob', cls: 'butcher', race: 'hearthfolk', ruleset: 'pve' }); A.closeModals?.(); });
  await said(B, 'You are in a group with Ann Lee', 'after a reload Bob is still in the group'); await said(B, '<SALT> Raid on Friday', 'and reads the notice again');
  await A.page.keyboard.press('Escape'); await say(B, '/leave');
  await until(A, () => !window.__ad.G.social.group, null, 'Bob leaves, the group ends'); check((await A.page.evaluate(() => window.__ad.G.party.map(p => p.id))).join() === 'me,f1', 'the companion stays with Ann');
  const n = await sim.db.query('select sum(gold)::int + (select sum(treasury)::int from aotd.syndicates) as g from aotd.characters'); check(n.rows[0].g === 1400, 'no gold was made or lost: ' + n.rows[0].g);

  console.log('a server with agents (js/agents-play.js)');
  await Promise.all([A, B, C].map(p => p.page.context().close()));
  const [D, E] = await Promise.all([join('Dee', 'mender', 'hearthfolk', '', { agents: true }), join('Eli', 'butcher', 'hearthfolk', '', { agents: true })]);
  await until(D, () => window.__ad.net.players({ agents: false }).length === 1 && window.__ad.G.agents.count() === 126, null, 'two people and 126 agents'); await until(E, () => window.__ad.G.agents.count() === 126, null, 'on both sides');
  const S = await Promise.all([D, E].map(p => p.page.evaluate(() => { const G = window.__ad.G; return { server: G.server.name, live: G.server.online, who: G.agents.list().map(a => a.name + a.zone).sort().join() }; })));
  check(S[0].server === 'PvE-A1' && S[1].server === 'PvE-A1' && S[0].live, 'on the live PvE-A1: ' + JSON.stringify({ ...S[0], who: 0 })); check(S[0].who === S[1].who, 'both see the same agents in the same zones');
  const bot = await D.page.evaluate(() => window.__ad.G.agents.list()[0].name); await say(D, '/w ' + bot + ' are you a bot?'); await said(D, '[Whisper] ' + bot, 'an agent answers a whisper'); await say(D, '/w Eli hello'); await said(E, '[Whisper] Dee: hello', 'and people still whisper to people');
  await say(E, '/zone hello all'); await said(D, '[Zone] Eli: hello all', 'zone chat still reaches people');
  check(!(await log(E)).some(m => m.includes('are you a bot')), 'what you say to an agent goes to nobody else');
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log(`social check: ${ok} passed, ${bad} failed`);
await browser.close(); server.close(); await sim.close(); process.exit(bad ? 1 : 0);

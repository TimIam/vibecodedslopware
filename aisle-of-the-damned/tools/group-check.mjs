#!/usr/bin/env node
// The group on the screen, with real clicks and keys. Part "solo": an agent invited and removed from its frame, a companion
// removed in a dungeon in the middle of a fight, desktop, wide and phone. Part "two": three players on the real migrations
// (tools/multiplayer-local.mjs, nothing live): the leader removes one, a mixed group is left, the lead changes hands.
//   AOTD_PGLITE=... node tools/group-check.mjs [--only solo|two] [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), opt = k => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : null);
const shots = opt('shots') && path.resolve(opt('shots')), only = opt('only'); if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let ok = 0, bad = 0, sim = null;
const check = (c, what) => { if (c) ok++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + what); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
async function join(o, view = {}, install) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', ...view });
  await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); if (install) await install(ctx);
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.who = o.name;
  p.on('pageerror', e => errors.push(o.name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(o.name + ': ' + m.text().slice(0, 200)); });
  await p.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${o.flags || ''}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await p.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve', agents: !!o.agents }); A.closeModals(); if (o.level) { A.setLevel(o.level); A.heal(); } }, o);
  p.id = await p.evaluate(() => window.__ad.net.selfId()); return p;
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
const until = async (p, f, a, what, ms = 20000) => { let r = true; try { await p.waitForFunction(f, a, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); if (!r) console.log('       ' + p.who + ' log:', await p.evaluate(() => window.__ad.G.log.slice(-6).map(l => l.msg))); };
const said = (p, t, what) => until(p, t => window.__ad.G.log.some(l => l.msg.includes(t)), t, what);
const frame = (p, name) => p.locator('#party .frame.member', { hasText: name });
const pick = (p, word) => p.locator('#pmenu button', { hasText: word }).click();
const menuHas = p => p.locator('#pmenu button').allInnerTexts();
const confirmOn = async (p, what) => { await until(p, () => !document.querySelector('#confirm').classList.contains('hidden') && document.activeElement?.id === 'confirm-no', null, what + ': asked first, and the keyboard is on Cancel'); };
// what the group's part of the screen lies on
const overlaps = p => p.evaluate(() => { const R = s => [...document.querySelectorAll(s)].map(e => e.getBoundingClientRect()).filter(r => r.width > 2 && r.height > 2), out = []; for (const a of R('#party')) for (const s of ['#chat', '#actionbar', '#petbar', '#cards .cq', '#targetframe', '#questarrow', '#menubar', '#topright', '#me', '#shopbar']) for (const b of R(s)) if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) out.push(s); const r = document.querySelector('#party').getBoundingClientRect(); if (r.right > innerWidth || r.bottom > innerHeight) out.push('off the screen'); return out.join(); });
const clear = async (p, what) => { const o = await overlaps(p); check(!o, what + ' covers nothing' + (o ? ': ' + o : '')); };
const invite = (p, ...ids) => p.evaluate(ids => { const A = window.__ad; for (const id of ids) A.G.invite(A.net.companions().find(c => c.id === id)); }, ids);
const party = p => p.evaluate(() => window.__ad.G.party.map(q => q.id).join());

try {
  if (only !== 'two') {
    console.log('an agent, and companions');
    const p = await join({ name: 'Cleaver', cls: 'wrangler', level: 6, agents: true, flags: '&offline' });
    check(await p.isHidden('.ghead'), 'alone: no group controls'); 
    const a = await p.evaluate(() => { const A = window.__ad; A.teleport('field', { zone: 'middling_wood' }); A.closeModals(); const l = A.G.agents.list().filter(a => Math.abs(a.level - A.G.char.level) <= 3)[0]; A.G.invite(l); return l; });
    await until(p, id => window.__ad.G.party.some(q => q.id === id), a.id, `${a.name}, an agent, joins`); await until(p, n => document.querySelector('#party .frame.member .fname')?.textContent.includes(n), a.name, 'and has a frame');
    check((await p.innerText('.gcount')) === '2/6' && await p.isVisible('.ginvite') && await p.isVisible('.gleave'), 'a header: 2/6, Invite, Leave group'); await p.waitForTimeout(900); await shot(p, 'agent');
    await frame(p, a.name).locator('.fsel').click(); check(await p.evaluate(id => window.__ad.G.target?.partyId === id, a.id), 'a click selects'); await until(p, n => [...document.querySelectorAll('#party .frame.member')].some(f => f.textContent.includes(n) && f.querySelector('.fsel').getAttribute('aria-pressed') === 'true'), a.name, 'and the frame shows it');
    await frame(p, a.name).click({ button: 'right' }); const items = await menuHas(p); check(['Target', 'Whisper', 'Remove from group'].every(w => items.includes(w)) && !items.includes('Make leader') && !items.includes('Invite to group'), 'right-click: ' + items.join(', ')); await shot(p, 'agent-menu');
    await pick(p, 'Remove from group'); await until(p, () => window.__ad.G.party.length === 1 && !document.querySelector('#party .frame.member') && !window.__ad.G.world.ents.some(e => e.kind === 'ally'), null, 'removed without a question, nothing left behind'); check(await p.isHidden('.ghead') && await p.isHidden('#confirm'), 'and the controls go');
    await said(p, `${a.name} left your group.`, 'the chat says so'); await until(p, id => window.__ad.G.agents.list().some(q => q.id === id), a.id, 'the agent is back to its own day');
    // a member's pet
    const wr = await p.evaluate(() => { const A = window.__ad, c = A.net.companions().find(c => c.cls === 'wrangler'); if (c) A.G.invite(c); else A.G.invite({ id: 'wrtest', name: 'Odette', cls: 'wrangler', level: A.G.char.level }); return c?.id || 'wrtest'; });
    await until(p, () => document.querySelector('#party .fpet:not([hidden])'), null, "a Wrangler's pet has a bar under its owner");
    await p.evaluate(id => { const w = window.__ad.G.world, o = w.ents.find(e => e.partyId === id), t = w.ents.find(e => e.isPet && e.ownerId === o.id); t.hp = t.maxHp * 0.5; window.__pet = t.id; }, wr); await p.waitForTimeout(250);
    const pw = await p.evaluate(() => { const b = document.querySelector('#party .fpet:not([hidden])'), t = window.__ad.G.world.byId(window.__pet); return { text: b.textContent, w: parseFloat(b.firstChild.style.width), hp: 100 * t.hp / t.maxHp, name: t.name }; }); check(pw.text === pw.name && Math.abs(pw.w - pw.hp) < 4, `its name and health: ${pw.text} ${pw.w}%`);
    await p.locator('#party .fpet:not([hidden])').click(); check(await p.evaluate(() => window.__ad.G.target?.id === window.__pet), 'a click selects the pet, not the owner'); await p.waitForTimeout(300); await shot(p, 'member-pet');
    await p.evaluate(() => { const t = window.__ad.G.world.byId(window.__pet); t.hp = 0; t.alive = false; }); await until(p, () => ![...document.querySelectorAll('#party .fpet')].some(b => !b.hidden && b.getAttribute('aria-pressed') === 'true'), null, 'dead: its bar goes'); await p.click('.gleave'); await until(p, () => window.__ad.G.party.length === 1, null, 'and all go home');
    // full, with a pet, in every size
    await invite(p, 'f1', 'f2', 'f3', 'f4', 'f5'); await until(p, () => document.querySelectorAll('#party .frame.member').length === 5, null, 'a full group'); check(await p.isHidden('.ginvite'), 'no Invite when it is full');
    await p.evaluate(() => { const w = window.__ad.G.world.ents.filter(e => e.kind === 'ally'); w[0].hp *= 0.2; w[1].hp = 0; w[1].alive = false; }); await p.waitForTimeout(1500);
    for (const [w, h] of [[1280, 800], [1920, 1080], [1280, 620]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await shot(p, `full-${w}x${h}`); await clear(p, `a full group at ${w}x${h}`); }
    await p.setViewportSize({ width: 1280, height: 800 }); check(await p.locator('#party .st-dead').count() === 1, 'the dead one says so');
    // the keyboard alone
    await p.evaluate(() => document.querySelector('.gleave').focus()); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); check(await p.evaluate(() => window.__ad.G.target?.partyId) === 'f1', 'Tab and Enter: the first member selected');
    await p.evaluate(() => document.querySelector('#party .fmenu').focus()); await p.keyboard.press('Enter'); check(await p.evaluate(() => document.activeElement?.closest('#pmenu') != null), 'Enter on the button opens the menu and takes the keyboard'); await p.keyboard.press('Escape'); check(await p.isHidden('#pmenu'), 'Esc closes it');
    // the window
    await p.keyboard.press('u'); await shot(p, 'window'); check(await p.locator('[data-rm]', { hasText: 'Remove from group' }).count() === 5 && await p.locator('#partyboard [data-do="leave"]').innerText() === await p.locator('.gleave').innerText(), 'the window has the same words'); await p.keyboard.press('Escape');
    // a dungeon, in a fight
    await p.evaluate(() => { const A = window.__ad; A.teleport('dungeon', { dungeon: 'dun_root_cellar' }); A.closeModals(); }); await p.waitForFunction(() => window.__ad.G.mode === 'dungeon'); await p.waitForTimeout(600);
    await p.evaluate(() => { const G = window.__ad.G; G.hero.lastCombatAt = G.world.t; }); await frame(p, 'Hobb').locator('.fmenu').click(); await pick(p, 'Remove from group'); await p.waitForTimeout(300);
    check(await p.evaluate(() => !window.__ad.G.world.ents.some(e => e.partyId === 'f4')) && await frame(p, 'Hobb').count() === 0, 'removed in a dungeon in a fight: gone at once');
    await p.click('.gleave'); await until(p, () => window.__ad.G.party.length === 1 && !window.__ad.G.world.ents.some(e => e.kind === 'ally') && document.querySelector('.ghead').hidden, null, 'Leave group: only companions, so no question, and all go home'); await p.context().close();

    for (const [n, w, h] of [['phone', 390, 844], ['phone-flat', 844, 390]]) {
      const q = await join({ name: 'Cleaver', cls: 'wrangler', level: 6, flags: '&offline' }, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      await q.evaluate(() => { const A = window.__ad; A.teleport('field', { zone: 'middling_wood' }); A.closeModals(); }); await invite(q, 'f1', 'f2', 'f3', 'f4', 'f5'); await until(q, () => document.querySelectorAll('#party .frame.member').length === 5, null, n + ': a full group'); await q.waitForTimeout(1200);
      await shot(q, n); await clear(q, n); await frame(q, 'Brakk').locator('.fmenu').tap(); await until(q, () => !document.querySelector('#pmenu').hidden, null, n + ': the button opens the menu'); await shot(q, n + '-menu');
      check(await q.evaluate(() => { const r = document.querySelector('#pmenu').getBoundingClientRect(); return r.right <= innerWidth && r.bottom <= innerHeight && r.top >= 0; }), 'on the screen'); await q.locator('#pmenu button', { hasText: 'Remove from group' }).tap(); await until(q, () => window.__ad.G.party.length === 5, null, 'and works'); await q.context().close();
    }
  }
  if (only !== 'solo') {
    console.log('three players');
    const { start } = await import('./multiplayer-local.mjs'); sim = await start(); const inst = c => sim.install(c, origin);
    const [A, B, C] = await Promise.all([join({ name: 'Ann Lee', cls: 'mender' }, {}, inst), join({ name: 'Bob', cls: 'butcher' }, {}, inst), join({ name: 'Cy', cls: 'hexer' }, {}, inst)]);
    for (const p of [A, B, C]) { await until(p, () => window.__ad.G.social?.loaded && window.__ad.net.players().length === 2 && document.querySelector('#loading').classList.contains('hidden'), null, p.who + ' is in', 30000); await p.evaluate(() => { window.__ad.teleport('field', { zone: 'middling_wood' }); window.__ad.closeModals(); }); }
    const bring = async p => { await A.evaluate(id => window.__ad.G.social.invite(window.__ad.net.players().find(p => p.id === id)), p.id); await p.click('#invites .inv button[data-yes]'); await until(A, id => window.__ad.G.party.some(q => q.id === id), p.id, `Ann invites ${p.who}`); };
    await bring(B); await bring(C); await invite(A, 'f1', 'f2'); await until(B, () => document.querySelectorAll('#party .frame.friend:not(.away)').length === 2, null, 'Bob sees both of them'); await A.waitForTimeout(1500);
    check(await A.locator('#party .gcrown').count() === 0 && await frame(B, 'Ann Lee').locator('.gcrown').count() === 1, 'the crown is on Ann'); check(await frame(B, 'Ann Lee').locator('.bar.res').isVisible(), "Ann's mana shows"); await shot(A, 'mixed'); await clear(A, 'a mixed group');
    check(await B.isHidden('.ginvite') && await B.isVisible('.gleave'), 'Bob may leave, not invite'); await frame(B, 'Cy').click({ button: 'right' }); const bl = await menuHas(B); check(!bl.includes('Remove from group') && !bl.includes('Make leader') && bl.includes('Whisper'), 'Bob may not remove or promote: ' + bl.join(', ')); await B.keyboard.press('Escape');
    await C.evaluate(() => window.__ad.teleport('town')); await until(A, () => document.querySelector('#party .st-zone'), null, 'Cy in town: his frame says where'); await shot(A, 'elsewhere');
    await frame(A, 'Bob').click({ button: 'right' }); const al = await menuHas(A); check(['Target', 'Whisper', 'Make leader', 'Remove from group'].every(w => al.includes(w)), 'Ann may: ' + al.join(', ')); await shot(A, 'leader-menu');
    await pick(A, 'Remove from group'); await confirmOn(A, 'Remove Bob'); await shot(A, 'confirm'); await A.keyboard.press('Enter'); await A.waitForTimeout(400); check((await party(A)).includes(B.id) && await A.isHidden('#confirm'), 'Enter there keeps Bob');
    await frame(A, 'Bob').locator('.fmenu').click(); await pick(A, 'Remove from group'); await A.click('#confirm-yes'); await said(A, 'You removed Bob from your group.', 'Ann is told'); await said(B, 'Ann Lee removed you from the group.', 'Bob is told'); await said(C, 'Ann Lee removed Bob from your group.', 'Cy is told'); await shot(B, 'removed');
    await until(B, () => window.__ad.G.party.length === 1 && document.querySelector('.ghead').hidden, null, 'Bob is alone, with no frames left'); check((await party(A)) === ['me', C.id, 'f1', 'f2'].join(), 'the others stay');
    await bring(B);
    console.log('removed inside a dungeon you share, in a fight');
    await A.evaluate(() => { window.__ad.teleport('dungeon', { dungeon: 'dun_root_cellar' }); window.__ad.closeModals(); }); await B.locator('#invites .inv button[data-yes]').click(); const inside = n => window.__ad.G.mode === 'dungeon' && window.__ad.G.world.ents.filter(e => e.real).length === n;
    await until(A, inside, 1, 'Ann and Bob are in one dungeon'); await until(B, inside, 1, 'on both sides'); await A.waitForTimeout(600); await shot(A, 'dungeon');
    for (const p of [A, B]) await p.evaluate(() => { const G = window.__ad.G; G.hero.lastCombatAt = G.world.t; });
    await frame(A, 'Bob').locator('.fmenu').click(); await pick(A, 'Remove from group'); await A.click('#confirm-yes'); await until(A, inside, 0, 'Bob is gone from her dungeon'); await until(B, () => window.__ad.G.mode === 'dungeon' && !window.__ad.G.world.ents.some(e => e.real) && window.__ad.G.share.hosting && window.__ad.G.hero.alive && window.__ad.G.party.length === 1, null, 'and Bob goes on in his own, alone');
    for (const p of [A, B]) await p.evaluate(() => { window.__ad.teleport('field', { zone: 'middling_wood' }); window.__ad.closeModals(); }); await bring(B);
    await frame(A, 'Bob').locator('.fmenu').click(); await pick(A, 'Make leader'); await said(B, 'You lead the group now.', 'Bob leads'); await said(C, 'Bob leads the group now.', 'Cy is told'); await until(B, () => !document.querySelector('.ginvite').hidden && !document.querySelector('.ghead').hidden, null, 'and may invite'); 
    await C.evaluate(() => { const A = window.__ad; A.teleport('field', { zone: 'middling_wood' }); A.closeModals(); A.G.hero.x += 90; }); await until(B, () => /\d+ m away/.test(document.querySelector('#party .st-far .bar.hp span')?.textContent), null, 'Cy is far away, and his frame says how far'); await shot(B, 'far');
    await A.keyboard.press('u'); await A.click('#partyboard [data-tab="group"]'); await shot(A, 'window-member'); await B.keyboard.press('u'); await B.click('#partyboard [data-tab="group"]'); await shot(B, 'window-leader'); await A.click('#partyboard [data-do="leave"]'); await confirmOn(A, 'Leave from the window'); await shot(A, 'confirm-leave'); await A.click('#confirm-yes');
    await said(A, 'You left the group.', 'Ann left'); await until(A, () => window.__ad.G.party.length === 1 && !window.__ad.G.world.ents.some(e => e.kind === 'ally') && document.querySelector('.ghead').hidden, null, 'completely, with her companions'); await said(B, 'Ann Lee left your group.', 'Bob is told');
    await B.keyboard.press('Escape'); await B.click('.gleave'); await B.click('#confirm-yes'); await said(C, 'Bob left your group.', 'the leader leaves a pair: Cy is told'); await until(C, () => window.__ad.G.party.length === 1 && !window.__ad.G.social.group, null, 'and no group of one is left over'); check((await sim.db.query('select count(*)::int n from aotd.group_members')).rows[0].n === 0, 'nor in the database');
    console.log('the leader goes offline');
    await A.evaluate(id => window.__ad.G.social.invite(window.__ad.net.players().find(p => p.id === id)), B.id); await B.click('#invites .inv button[data-yes]'); await until(B, () => window.__ad.G.party.length === 2, null, 'Ann leads again'); await A.evaluate(() => window.sendLocal('aotd:server:' + window.__ad.G.server.id, 'leave')); await A.context().close();      // (the stand-in does not notice a page that closes)
    await sim.db.query("update aotd.presence set heartbeat_at = now() - interval '1 hour' where character_id = $1", [A.id]); await B.waitForTimeout(500); await B.evaluate(() => window.__ad.G.social.refresh());
    await until(B, () => document.querySelector('#party .st-offline') && !document.querySelector('.ginvite').hidden, null, 'her frame says Offline, and Bob may invite now'); await shot(B, 'offline');
    await frame(B, 'Ann Lee').click({ button: 'right' }); check(!(await menuHas(B)).some(t => /Whisper|Make leader/.test(t)), 'no whisper and no lead for somebody who is not there'); await pick(B, 'Remove from group'); await B.click('#confirm-yes'); await said(B, 'You removed Ann Lee from your group.', 'and he can remove her');
  }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 4).join(' ')); }
check(!errors.length, 'no page errors' + (errors.length ? ': ' + [...new Set(errors)].slice(0, 5).join(' | ') : ''));
console.log(`group check: ${ok} passed, ${bad} failed`); await browser.close(); server.close(); await sim?.close(); process.exit(bad ? 1 : 0);

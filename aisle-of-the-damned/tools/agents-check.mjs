#!/usr/bin/env node
// The servers with agents, in the browser (js/agents-play.js): the four cards of the server page, a character made on one with
// agents, who is about in town and in the fields, the player menu, the group, a whisper, a level 1 member who levels beside
// you and stays levelled after a door and a reload, a fight on the PvP one, and what they cost a frame. Uses the GPU: not while somebody plays on this PC.
//
//   node aisle-of-the-damned/tools/agents-check.mjs [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), at = process.argv.indexOf('--shots'), shots = at > 0 ? process.argv[at + 1] : null; if (shots) fs.mkdirSync(shots, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root)) { r.writeHead(403); return r.end(); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, r)); const base = `http://localhost:${server.address().port}/aisle-of-the-damned/?seed=7&frozen&nointro=1&gfx=high`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0; const errors = [], ok = (yes, what, more = '') => { console.log(yes ? 'ok  ' : 'BAD ', what, more); if (!yes) bad++; };
async function open(size = { width: 1280, height: 720 }, more = '') {
  const p = await (await b.newContext({ viewport: size })).newPage(); await p.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/error/.test(m.type()) && !/404|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.goto(base + more); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await p.evaluate(() => {      // the agents' clock runs with the game's here, so that a check does not wait for the wall clock
    const G = window.__ad.G; let t = 1.8e9; G.agents.now = () => t;
    window.run = async (secs, each, shown = 2) => { for (let i = 0; i < secs * 20; i++) { t += 0.05; if (each !== 0) G.hero.hp = G.hero.maxHp; G.step(0.05); each?.(); if (i % 20 < shown) { __ad.render(); await new Promise(r => setTimeout(r, 12)); } } };
    window.settle = async (n = 40) => { for (let i = 0; i < n; i++) { __ad.render(); await new Promise(r => setTimeout(r, 30)); } };
  });
  p.shot = async n => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); }; return p;
}
const start = (p, o) => p.evaluate(async o => { await __ad.newChar(o); __ad.closeModals(); __ad.setLevel(o.level); __ad.teleport(o.mode || 'field', { zone: o.zone }); __ad.closeModals(); await run(3); }, o);
const visit = p => p.evaluate(async () => {      // stand by one that is out hunting
  const G = __ad.G, A = G.agents; let q = null;
  for (let i = 0; i < 300 && !q; i++) { await run(2, null, 0); q = A.debug().recs.find(q => q.on && q.shown && q.line && q.place.zone === G.zoneId && q.place.part === 'roads' && q.pos?.hunt && !q.leaveAt && A.now() - q.start < 700 && Math.abs(q.a.level - G.char.level) <= 4 && Math.hypot(q.pos.x, q.pos.z) > 90); }
  if (!q) return null; [G.hero.x, G.hero.z] = [q.pos.x + 7, q.pos.z + 3]; await run(3); await settle(); return { id: q.a.id, name: q.a.name, level: q.a.level, fighter: !!q.ent, near: A.debug().fighters };
});

const parts = {
  async menu() {
    for (const [w, h, name] of [[1280, 720, 'servers'], [390, 844, 'servers-phone']]) {
      const p = await open({ width: w, height: h }, '&fullflow'); await p.click('.fe-menu [data-fe="play"]'); await p.waitForSelector('.srv[data-kind="pvp+"]', { timeout: 20000 }); await p.waitForTimeout(500);
      await p.click('.srv[data-kind="pve+"]'); await p.waitForTimeout(300); await p.shot(name);
      const s = await p.evaluate(() => { const box = q => document.querySelector(q).getBoundingClientRect(), pick = box('.fe-servers [data-fe="pick"]'), l = [...document.querySelectorAll('.srv')]; return { kinds: l.map(e => e.dataset.kind), sel: l.filter(e => e.classList.contains('sel')).map(e => e.dataset.kind), pick: pick.bottom <= innerHeight + 1, over: l.filter(e => e.scrollWidth > e.clientWidth + 1).length, wide: document.documentElement.scrollWidth <= innerWidth + 1 }; });
      ok(s.kinds.join() === 'pve,pvp,pve+,pvp+' && s.sel.join() === 'pve+' && !s.over && s.wide, `${name}: four servers`, JSON.stringify(s)); if (w > 1000) ok(s.pick, 'and the button is on the screen');
      if (w < 1000) { await p.close(); continue; }
      await p.click('.fe-servers [data-fe="pick"]'); if (await p.evaluate(() => __ad.ui.menu().screen) === 'chars') await p.click('.cslot.empty');
      await p.click('#races .card-opt:nth-child(1)'); await p.click('#classes .card-opt[data-cls="bouncer"]'); await p.fill('#cname', 'Marrow'); await p.click('#join'); await p.waitForFunction(() => __ad.G.char?.name === 'Marrow', null, { timeout: 40000 }); await p.waitForTimeout(500);
      const g = await p.evaluate(() => ({ s: __ad.G.server, on: __ad.G.agents.count(), kept: __ad.G.char.agents })); ok(g.s.agents && g.s.ruleset === 'pve' && g.on === 127 && g.kept, 'a character made there is on the PvE server with agents', JSON.stringify(g.s)); await p.close();
    }
  },
  async town() {
    const p = await open(); await start(p, { name: 'Tess', cls: 'mender', race: 'hearthfolk', ruleset: 'pve', agents: true, level: 5, mode: 'town' }); await p.evaluate(() => run(12)); await p.evaluate(() => settle()); await p.shot('town');
    const s = await p.evaluate(() => ({ d: __ad.G.agents.debug().shown, drawn: __ad.G.others.filter(o => __ad.objOf('o' + o.id)).length, others: __ad.G.others.length, real: __ad.G.others.filter(o => !o.agent).length })); ok(s.others >= 4 && s.drawn === s.others && !s.real, 'agents walk the capital', JSON.stringify(s));
    await p.keyboard.press('u'); await p.evaluate(() => settle(6)); await p.evaluate(() => { const t = [...document.querySelectorAll('.panel:not(.hidden) button, .panel:not(.hidden) [role=tab]')].find(e => /^players/i.test(e.innerText.trim())); t?.click(); }); await p.evaluate(() => settle(4)); await p.shot('social');
    const o = await p.evaluate(() => [...document.querySelectorAll('.panel:not(.hidden)')].map(e => e.innerText).join(' ')); ok(/Agents \(127\)/i.test(o) && /computer players/i.test(o), 'the social window lists them as agents', JSON.stringify(o.slice(0, 160))); await p.close();
  },
  async field() {
    const p = await open(); await start(p, { name: 'Tess', cls: 'butcher', race: 'mosskin', ruleset: 'pve', agents: true, level: 5, zone: 'furrowfield' }); const q = await visit(p); ok(q?.fighter, 'next to you one is a fighter', JSON.stringify(q)); await p.shot('field');
    const at = await p.evaluate(id => { const g = __ad.objOf('e' + __ad.G.agents.get(id).ent.id), l = [...document.querySelectorAll('.lbl, .label, .nm')].map(e => e.innerText).join(' '); return { drawn: !!g, named: document.body.innerText.includes(__ad.G.agents.get(id).a.name) }; }, q.id); ok(at.drawn && at.named, 'it is drawn and named', JSON.stringify(at));
    const same = await p.evaluate(async id => { const G = __ad.G, q = G.agents.get(id), was = __ad.objOf('e' + q.ent.id); G.hero.x += 125; await run(1.2); const now = __ad.objOf('o' + id); return { was: !!was, now: now === was, ent: !!q.ent }; }, q.id); ok(same.was && !same.ent, 'far off it is a figure on its rounds again', JSON.stringify(same));
    await visit(p); const talk = await p.evaluate(async () => { const G = __ad.G, q = G.agents.debug().recs.find(q => q.ent?.alive), log = []; const Chat = __ad.ui.UI.Chat; G.agents.whisper(q.a.name, 'are you a bot?'); await run(8); return { name: q.a.name, log: document.querySelector('#chat, #log, .chat')?.innerText.slice(-500) }; }); ok(talk.log?.includes(talk.name), 'it answers a whisper', JSON.stringify(talk.log?.slice(-220))); await p.shot('talk'); await p.close();
  },
  async level() {
    const p = await open(), who = { name: 'Tess', cls: 'butcher', race: 'hearthfolk', ruleset: 'pve', agents: true, level: 1, zone: 'furrowfield' }; await start(p, who);
    const q = await p.evaluate(async () => {      // a level 1 agent, a stocker if there is one
      const G = __ad.G, l = G.agents.debug().recs.filter(q => q.on && q.a.level === 1), q = l.find(q => q.a.cls === 'stocker') || l[0];
      for (let i = 0; i < 20 && !G.party.some(p => p.id === q.a.id); i++) { q.downUntil = 0; G.hero.lastCombatAt = -99; if (i % 5 === 0) G.invite({ id: q.a.id, name: q.a.name, agent: true }); await run(1); }
      await settle(20); return { id: q.a.id, name: q.a.name, cls: q.a.cls, in: G.party.some(p => p.id === q.a.id) };
    }); ok(q.in, 'a level 1 agent joins', JSON.stringify(q));
    const read = () => p.evaluate(id => { const G = __ad.G, e = G.world.ents.find(e => e.kind === 'ally' && e.partyId === id), name = G.agents.get(id).a.name; return { party: G.party.find(p => p.id === id)?.level ?? null, ent: e?.level, hp: e?.maxHp, hero: G.char.level, list: G.agents.list().find(a => a.id === id).level, frame: document.querySelector('#party .member .fname')?.lastChild.textContent || '', plate: [...document.querySelectorAll('.lbl')].map(l => l.innerText).find(t => t.includes(name)) || '' }; }, q.id);
    const was = await read(); await p.shot('level-before');
    const fought = await p.evaluate(async id => {      // real fights: from one monster to the next, until the member goes up twice
      const G = __ad.G, h = G.hero, start = G.growth.levelOf(id, 1), log = { kills: G.char.kills, secs: 0 }; let lit = false;
      for (; log.secs < 1500 && G.growth.levelOf(id, 1) < start + 2; log.secs += 1) {
        const m = G.world.ents.filter(e => e.kind === 'monster' && e.alive && !e.rare && !e.champion && !e.def.livestock && e.level <= 4).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
        if (m) { if (Math.hypot(m.x - h.x, m.z - h.z) > 2) [h.x, h.z] = [m.x + 1.5, m.z]; G.attack(m); } else { h.x += 30; if (Math.abs(h.x) > 250) h.x = -200; }
        await run(1, undefined, 0); if (!lit && G.growth.levelOf(id, 1) > start) { lit = true; break; }
      }
      log.kills = G.char.kills - log.kills; log.fx = G.fx.some(f => f.type === 'levelup'); return log;
    }, q.id);
    // the light goes up: look while it is there, with everything else out of the way
    await p.evaluate(async () => { for (const c of ['#cards', '.toast']) document.querySelector(c)?.remove(); for (let i = 0; i < 7; i++) { __ad.G.step(0.05); __ad.render(); await new Promise(r => setTimeout(r, 30)); } }); await p.shot('level-up');
    await p.evaluate(() => settle(20)); const now = await read(); ok(was.party === 1 && now.party === 2 && now.ent === 2 && now.list === 2 && now.hp > was.hp && /L2/.test(now.frame) && /L2/.test(now.plate) && fought.fx, `it levels from ${fought.kills} kills beside you`, JSON.stringify([was, now]));
    await p.evaluate(id => { __ad.G.selectTarget(__ad.G.world.ents.find(e => e.partyId === id)); __ad.render(); }, q.id); await p.evaluate(() => settle(10)); const target = await p.evaluate(() => document.querySelector('#targetframe').innerText); ok(/\b2\b/.test(target), 'the target frame says so', JSON.stringify(target)); await p.shot('level-target');
    await p.keyboard.press('u'); await p.evaluate(() => settle(6)); const win = await p.evaluate(n => [...document.querySelectorAll('#partyboard tr')].map(r => r.innerText).find(t => t.includes(n)), q.name); ok(/L2/.test(win || ''), 'and so does the group window', JSON.stringify(win)); await p.shot('level-window'); await p.keyboard.press('Escape');
    // theirs alone, on open ground: the picture to look at
    const theirs = await p.evaluate(async id => { const G = __ad.G, h = G.hero, e = G.world.ents.find(e => e.partyId === id); G.world.ents = G.world.ents.filter(e => e.kind !== 'monster'); G.selectTarget(null); [h.x, h.z] = [30, 34]; [e.x, e.z] = [33, 32]; await run(1); await settle(50); [e.x, e.z] = [h.x + 3, h.z - 1]; G.growth.share(L => (L === 2 ? 300 : 0)); for (let i = 0; i < 9; i++) { G.step(0.04); __ad.render(); await new Promise(r => setTimeout(r, 40)); } return { level: e.level, full: e.hp === e.maxHp, hero: G.char.level, fx: G.fx.filter(f => f.type === 'levelup').length }; }, q.id); await p.shot('level-theirs');
    ok(theirs.level > 2 && theirs.full && theirs.hero === 2 && theirs.fx === 2, 'a level of their own is seen over them', JSON.stringify(theirs)); const L = theirs.level;
    await p.evaluate(async () => { __ad.teleport('field', { zone: 'middling_wood' }); __ad.closeModals(); await run(2); await settle(10); }); const zone = await read(); ok(zone.party === L && zone.ent === L, 'after a change of zone it is still that level', JSON.stringify(zone));
    await p.reload(); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 }); await p.evaluate(async o => { await __ad.newChar(o); __ad.closeModals(); __ad.step(0.2); }, who);
    const back = await p.evaluate(async id => { const G = __ad.G; for (let i = 0; i < 9 && !G.party.some(p => p.id === id); i++) { const q = G.agents.get(id); q.downUntil = 0; G.hero.lastCombatAt = -99; if (i % 3 === 0) G.invite({ id, name: q.a.name, agent: true }); for (let k = 0; k < 15; k++) { G.step(0.1); await new Promise(r => setTimeout(r, 100)); } } return { alone: G.agents.list().find(a => a.id === id).level, party: G.party.find(p => p.id === id)?.level, ent: G.world.ents.find(e => e.partyId === id)?.level, hero: G.char.level }; }, q.id);
    ok(back.alone === L && back.party === L && back.ent === L, 'and after a reload, asked along again', JSON.stringify(back)); await p.close();
  },
  async pvp() {
    const p = await open(); await start(p, { name: 'Tilda', cls: 'bouncer', race: 'brassborn', ruleset: 'pvp', agents: true, level: 6, zone: 'furrowfield' }); const q = await visit(p); ok(q?.fighter, 'PvP: one is near', JSON.stringify(q));
    // a right click would attack it here, so its menu is behind its name
    const xy = await p.evaluate(async id => { const G = __ad.G, e = G.agents.get(id).ent; [G.hero.x, G.hero.z] = [e.x + 3, e.z + 2]; await settle(50); G.world.ents = G.world.ents.filter(e => e.kind !== 'monster'); G.hero.lastCombatAt = -99; __ad.render(); const l = [...document.querySelectorAll('#labels *')].find(e => !e.children.length && e.textContent.trim() === __ad.G.agents.get(id).a.name), r = l?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, q.id);
    if (xy) { await p.mouse.click(...xy); await p.evaluate(() => settle(3)); await p.shot('menu'); } const m = await p.evaluate(() => document.body.innerText.match(/Invite to group[\s\S]{0,60}/)?.[0]); ok(m && /Attack/.test(m), 'a click on its name opens the menu, with Attack', JSON.stringify([xy, m])); await p.keyboard.press('Escape');
    const frame = await p.evaluate(() => { const r = document.querySelector('#targetframe').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await p.mouse.click(...frame); ok(await p.evaluate(n => !document.querySelector('#pmenu').hidden && document.querySelector('#pmenu').innerText.includes(n), await p.evaluate(id => __ad.G.agents.get(id).a.name, q.id)), 'and so does a click on the target frame'); await p.keyboard.press('Escape');
    if (xy) { await p.mouse.click(xy[0], xy[1] + 50, { button: 'right' }); ok(await p.evaluate(id => __ad.G.agents.get(id).foe && document.querySelector('#pmenu').hidden, q.id), 'a right click on one you may attack attacks it'); }
    const s = await p.evaluate(async id => { const G = __ad.G, yes = G.agents.attack(id); await run(1.5); await settle(50); const e = G.agents.get(id).ent; return { yes, foe: G.agents.get(id).foe, target: G.target?.name, hp: e && e.hp < e.maxHp }; }, q.id); ok(s.yes && s.foe && s.hp, 'you can attack it', JSON.stringify(s)); await p.shot('pvp'); await p.close();
  },
  async cost() {      // the same place and the same seconds, with and without agents
    const out = {}; let spot = null;
    for (const agents of [true, false]) { const p = await open({ width: 1600, height: 900 }); await start(p, { name: 'Tess', cls: 'butcher', race: 'mosskin', ruleset: 'pve', agents, level: 4, zone: 'furrowfield' });
      if (agents) { await visit(p); spot = await p.evaluate(() => [__ad.G.hero.x, __ad.G.hero.z]); } else await p.evaluate(async s => { [__ad.G.hero.x, __ad.G.hero.z] = s; await run(3); await settle(); }, spot);
      out[agents] = await p.evaluate(async spot => { const G = __ad.G, h = G.hero, t = [], f = []; let most = 0, now = G.agents.now(); G.agents.now = () => now; for (let i = 0; i < 900; i++) { h.hp = h.maxHp; [h.x, h.z] = spot; now += 1 / 60; const a = performance.now(); G.step(1 / 60); t.push(performance.now() - a); if (i % 6 === 0) { const b = performance.now(); __ad.render(); f.push(performance.now() - b); await new Promise(r => setTimeout(r, 4)); } most = Math.max(most, G.agents.near().length); } const m = l => { l = l.slice(20).sort((a, b) => a - b); return { avg: +(l.reduce((s, x) => s + x, 0) / l.length).toFixed(3), p95: +l[Math.floor(l.length * 0.95)].toFixed(3) }; }; return { step: m(t), render: m(f), most }; }, spot); await p.close(); }
    console.log('     without', JSON.stringify(out.false)); console.log('     with   ', JSON.stringify(out.true)); ok(out.true.step.avg - out.false.step.avg < 1.5, 'the game step with agents costs less than 1.5 ms more');
  },
};
const only = process.argv.find(a => parts[a]), run = Object.entries(parts).filter(([k]) => !only || k === only);
for (const [k, f] of run) { console.log('--', k); try { await f(); } catch (e) { ok(false, k, String(e.message || e).slice(0, 400)); } }
ok(!errors.length, 'no errors', [...new Set(errors)].slice(0, 5).join(' | '));
await b.close(); server.close(); process.exit(bad ? 1 : 0);

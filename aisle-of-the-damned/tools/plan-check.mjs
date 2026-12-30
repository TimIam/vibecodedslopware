#!/usr/bin/env node
// The group's plan in the real game (js/group-plan.js): somebody idle is shown the way to a quest enemy, comes along, and the
// fight is started for them; does not come along; has no quest and is asked; is guarded at work; is taken to somebody in town; a phone; led past a
// camp, up to one across the only way, and attacked halfway.
//   node tools/plan-check.mjs [--shots <dir>] [--only led,stay,ask,work,town,dungeon,phone,past,across,halfway]      all of it at once: about a minute
// The game's own steps are run by hand, so nothing waits for the clock on the wall.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null, only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let bad = 0;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
async function open(name, cls, team, { agents = false, level = 5, mode = null, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await p.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1&offline&frozen`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await p.evaluate(async o => {
    const A = window.__ad, G = A.G; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve', agents: o.agents }); A.closeModals(); A.setLevel(o.level); if (o.mode) A.teleport(o.mode); A.closeModals();
    let clock = 1.8e9; G.agents.now = () => clock;
    // secs of the game, with a picture now and then; each() may say stop
    window.run = async (secs, each) => { for (let i = 0; i < secs * 30; i++) { clock += 1 / 30; G.hero.hp = Math.max(G.hero.hp, G.hero.maxHp * 0.9); G.step(1 / 30); if (each?.() === true) break; if (i % 90 === 0) { A.render(); await new Promise(f => setTimeout(f, 4)); } } A.closeModals(); A.render(); };
    window.still = async (n = 14) => { for (let i = 0; i < n; i++) { A.render(); await new Promise(f => setTimeout(f, 40)); } };
    window.toward = (x, z) => { G.moveTo = { x, z, range: 1 }; };
    window.noQuests = () => { const q = G.char.quests; q.active = {}; for (const id in q.story) q.story[id].done = true; };
    window.mates = () => G.world.ents.filter(e => e.kind === 'ally'); window.said = () => G.log.map(l => l.msg).filter(m => /^\[Party\]/.test(m));
    for (const [i, c] of o.team.entries()) G.party.length < 6 && !o.agents && G.invite({ id: 'k' + i, name: ['Marrow', 'Pim', 'Oona'][i], cls: c, level: o.level });
  }, { name, cls, team, agents, level, mode });
  p.shot = async n => { if (shots) { await p.evaluate(() => still()); await p.screenshot({ path: path.join(shots, n + '.png') }); } }; return p;
}
// a quest to kill something of this zone, and the hero put down some way from it
const quest = p => p.evaluate(async () => {
  const A = window.__ad, G = A.G, { QUESTS } = await import('/aisle-of-the-damned/js/world.js'), Q = await import('/aisle-of-the-damned/js/quests.js'); noQuests(); A.closeModals();
  const camps = G.zone.camps.filter(c => c.members.length && !c.champion && !c.elite && !c.herd && !c.water);
  for (const q of QUESTS.filter(q => q.objective.kill && q.zone === G.zoneId).sort((a, b) => a.level - b.level)) for (const c of camps.filter(c => c.members.every(m => m.def === q.objective.kill[0] && m.level <= G.char.level + 1))) for (let a = 0; a < 6.2; a += 0.4) {
    const x = c.x + Math.cos(a) * 42, z = c.z + Math.sin(a) * 42, f = G.world.canStand; if (!f(x, z) || !f.clearLine(x, z, c.x + Math.cos(a) * 8, c.z + Math.sin(a) * 8)) continue;
    if (camps.some(o => Math.hypot(o.x - x, o.z - z) < 24)) continue;
    G.char.level = Math.max(G.char.level, q.level); Q.accept(G.char.quests, q.id); G.hero.x = x; G.hero.z = z; for (const [i, e] of mates().entries()) { e.x = x + 1.5; e.z = z + i; } await run(1); return { title: q.title, mon: q.objective.kill[0], x: c.x, z: c.z };
  }
  return null;
});
// seventy clear metres of a zone, the hero at one end, a place to go to at the other, and these enemies on the way: [metres along, metres beside]
const stretch = (p, foes, gorge = false) => p.evaluate(async ({ foes, gorge }) => {
  const A = window.__ad, G = A.G, F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js'), visit = W.QUESTS.find(q => q.objective.visit), ok = G.world.canWalk, L = 70; noQuests(); A.closeModals(); G.stream = null; G.respawns = []; F.prune(G.world, e => e.kind !== 'monster');      // only the ones put here
  for (const r of G.zone.roads) for (let i = 0; i < r.pts.length; i += 3) for (let a = 0; a < 6.2; a += 0.5) {
    const [x, z] = r.pts[i]; if (Math.hypot(x, z) < 230) continue;      // (the guards of a town would do the work)
    const s = Math.sin(a), c = Math.cos(a), at = (u, v) => [x + s * u + c * v, z + c * u - s * v]; if (![0, 8, -8].every(v => ok(...at(0, v)) && ok(...at(L, v)) && ok.clearLine(...at(0, v), ...at(L, v)))) continue;
    G.hero.x = x; G.hero.z = z; for (const [k, e] of mates().entries()) [e.x, e.z] = at(-2, k * 1.5 - 1.5); const [gx, gz] = at(L, 0);
    if (gorge) G.furnish([-1, 1].map(k => { const [bx, bz] = at(35, k * 105); return { x: bx, z: bz, hw: 100, hd: 10, rot: a }; }));      // walls on both sides, ten metres apart
    G.plan.plug({ ctx: () => ({ level: 25, quests: { active: { [visit.id]: { count: 0 } }, done: {}, story: {}, storyItems: [] }, prof: null, counts: {}, zone: G.zoneId, x: G.hero.x, z: G.hero.z, npcs: [], mobs: [], nodes: [], exits: [], dungeons: [], store: null, pois: [{ id: visit.objective.visit, x: gx, z: gz }] }) });
    window.mobs = foes.map(([u, v]) => { const [mx, mz] = at(u, v); return F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: mx, z: mz, level: G.char.level, camp: 'test' }); }); window.goal = [gx, gz]; window.spot = at;
    window.along = (secs, f) => { let i = 0; return run(secs, () => { const l = G.plan.lead, e = l && mates().find(e => e.partyId === l.who); if (i++ % 8 === 0 && e && l.spot && l.phase !== 'out' && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 4) toward(e.x, e.z); return f?.() || Math.hypot(G.hero.x - gx, G.hero.z - gz) < 9; }); };
    await run(1); A.closeModals(); G.plan.choose({ id: 'quest' }); return true;
  }
  return false;
}, { foes, gorge });
const state = p => p.evaluate(() => { const G = window.__ad.G, L = G.plan.lead; return { phase: L?.phase || null, who: L?.who, goal: L?.goal.name, plan: G.plan.now.id, card: !!G.plan.card(), said: said(), far: mates().map(e => +Math.hypot(e.x - G.hero.x, e.z - G.hero.z).toFixed(1)), foes: G.world.ents.filter(e => e.kind === 'monster' && e.alive && e.autoTarget != null).length }; });

const parts = {
  async led(ok) {
    const p = await open('Tess', 'hexer', ['bouncer', 'mender']), q = await quest(p); ok(!!q, 'a quest: ' + q?.title); await p.evaluate(() => run(19)); let s = await state(p);
    ok(s.phase === 'wait' && s.who === 'k0' && s.said.length === 1 && s.said[0].includes(q.title), 'idle: one goes ahead and says so: ' + JSON.stringify(s)); ok(s.far[0] > 5 && s.far[0] > s.far[1] + 2 && s.far[1] < 4, 'only one: ' + s.far);
    ok(await p.evaluate(() => !!document.querySelector('#plan .planlead')), 'a small card with Not now'); await p.shot('led-1-waits');
    ok(await p.evaluate(() => { const G = window.__ad.G, e = mates()[0], [x, y] = window.__ad.project(e.x, 1, e.z); return x > 0 && x < innerWidth && y > 60 && y < innerHeight - 60; }), 'in the picture');
    await p.evaluate(q => { toward(q.x, q.z); return run(3); }, q); s = await state(p); ok(s.phase === 'lead', 'they come: it leads on ' + s.phase); await p.shot('led-2-leads');
    const f = await p.evaluate(async q => { const G = window.__ad.G; let by = null; await run(14, () => { const foe = G.world.ents.find(m => m.kind === 'monster' && m.alive && m.autoTarget != null); if (G.plan.target || foe) { G.moveTo = null; by = by || G.plan.target?.by; } return !!foe && mates().some(e => e.autoTarget === foe.id); }); const foe = G.world.ents.find(m => m.kind === 'monster' && m.alive && m.autoTarget != null); return { by, mon: foe?.monId, on: G.world.byId(foe?.autoTarget)?.classId, target: G.target?.id ?? null, auto: G.hero.autoTarget ?? null }; }, q);
    ok(f.by === 'k0' && f.mon === q.mon && f.target == null && f.auto == null, 'the tank starts it, without an order: ' + JSON.stringify(f)); await p.evaluate(() => run(1.5)); await p.shot('led-3-fight');
    const n = await p.evaluate(async () => { const G = window.__ad.G; await run(45, () => { G.hero.res.cur = G.hero.res.max; if (Math.round(G.time * 30) % 300 === 0) G.hero.x += 0.1; }); return Object.values(G.char.quests.active)[0]?.count ?? 'done'; }); ok(n === 'done' || n > 0, 'it counts for the quest, and they go on: ' + n);
    ok((await state(p)).said.length < 9, 'not too many words: ' + (await state(p)).said.slice(0, 9).join(' / ')); await p.context().close();
  },
  async stay(ok) {
    const p = await open('Ned', 'stocker', ['bouncer']), q = await quest(p); await p.evaluate(() => run(19)); ok((await state(p)).phase === 'wait', 'it waits'); await p.evaluate(() => run(16)); let s = await state(p); ok(!s.phase && s.far[0] < 4.5, 'not followed: it comes back ' + s.far);
    await p.evaluate(() => run(60)); s = await state(p); ok(!s.phase && s.said.length <= 2, 'and lets you be: ' + s.said.length); ok(!s.foes, 'nobody fights');
    await p.evaluate(() => { window.__ad.G.hero.x += 0.3; return run(29); }); s = await state(p); ok(!!s.phase, 'another try later'); await p.click('#plan [data-no]').catch(() => { }); ok(!(await state(p)).phase, 'Not now ends it at once');
    // elsewhere, and an order
    await p.evaluate(() => { const G = window.__ad.G; G.plan.choose({ id: 'quest' }); G.hero.x += 0.1; return run(9); }); ok(!!(await state(p)).phase, 'asked for, it is quicker'); await p.evaluate(() => window.__ad.G.orders.give('back')); ok(!(await state(p)).phase, 'an order ends it');
    void q; await p.context().close();
  },
  async ask(ok) {
    const p = await open('Ann', 'mender', ['butcher', 'stocker']); await quest(p); await p.evaluate(() => { noQuests(); return run(19); }); let s = await state(p); ok(s.card && s.said.length === 1, 'no quest: one asks ' + s.said);
    const box = await p.evaluate(() => { const r = document.querySelector('#plan .planask').getBoundingClientRect(); return { b: r.bottom, w: r.width, focus: document.activeElement === document.body, n: document.querySelectorAll('.planopts button').length, over: [...document.querySelectorAll('.planopts button')].some(b => b.scrollWidth > b.clientWidth + 1) }; }); ok(box.b < 380 && box.focus && box.n >= 4 && !box.over, 'the card is at the top and takes no keyboard: ' + JSON.stringify(box)); await p.shot('ask-1-card');
    await p.click('.planopts button >> nth=0'); s = await state(p); ok(s.plan === 'grind' && !s.card && s.said.length === 2, 'hunting: ' + s.said[1]); ok(await p.evaluate(() => document.activeElement === document.body), 'the keyboard is still the game\'s');
    const f = await p.evaluate(async () => { const G = window.__ad.G; let by = null; await run(40, () => { G.hero.res.cur = G.hero.res.max; if (G.plan.lead && !G.moveTo) toward(G.plan.lead.goal.x, G.plan.lead.goal.z); if (G.plan.target) { by = G.party.find(p => p.id === G.plan.target.by).cls; G.moveTo = null; } return G.world.ents.some(m => m.kind === 'monster' && m.autoTarget != null && mates().some(e => e.autoTarget === m.id)); }); return by; }); ok(f === 'butcher', 'you heal, the tank goes in: ' + f); await p.evaluate(() => run(1)); await p.shot('ask-2-fight');
    await p.evaluate(() => { const G = window.__ad.G; G.plan.open(); }); ok(!(await state(p)).card, 'no card in a fight');
    await p.evaluate(async () => { const G = window.__ad.G; window.__ad.setLevel(G.char.level + 1); for (const e of G.world.ents) if (e.kind === 'monster') { e.x += 400; e.home[0] += 400; } await run(1); await run(7); await run(6); }); s = await state(p); ok(s.plan === 'quest' && s.card, 'the level is there: said, and what next? ' + s.said.slice(-2).join(' / ')); await p.shot('ask-3-next');
    // the chat, the command, the window, the wheel
    await p.evaluate(() => window.__ad.ui.chat('/p just follow me')); ok((await state(p)).plan === 'follow', 'the chat does it'); await p.evaluate(() => window.__ad.ui.chat('/plan hunt 2')); ok((await state(p)).plan === 'grind', '/plan too');
    await p.keyboard.press('u'); await p.evaluate(() => still(4)); ok(!await p.isVisible('#partyboard .planopts button'), 'not on the Group tab'); await p.click('#partyboard [data-tab="plan"]'); ok(await p.isVisible('#partyboard .planopts button'), 'on a tab of its own'); await p.shot('ask-4-window'); await p.click('#partyboard .planopts button:last-child'); ok((await state(p)).plan === 'follow', 'which works'); await p.keyboard.press('u');
    await p.evaluate(() => { document.activeElement?.blur(); window.__ad.wheel.button(); }); await p.shot('ask-5-wheel'); const [x, y] = await p.evaluate(() => window.__ad.wheel.spot('plan')); await p.mouse.click(x, y); await p.evaluate(() => still(3)); ok((await state(p)).card, 'and the wheel'); await p.context().close();
  },
  async work(ok) {
    const p = await open('Hal', 'stocker', ['bouncer', 'hexer']); await quest(p);
    const r = await p.evaluate(async () => { const G = window.__ad.G; noQuests(); const c = G.char.prof; if (!c.known.includes('lumberjacking')) c.known.push('lumberjacking'); c.secondary.lumberjacking = 30; const ok = G.plan.choose({ id: 'gather', prof: 'lumberjacking' }); await run(12); const far = mates().map(e => Math.hypot(e.x - G.hero.x, e.z - G.hero.z)); return { ok, far, lead: !!G.plan.lead }; }); ok(r.ok && !r.lead && Math.max(...r.far) < 5.5, 'they stand round you: ' + JSON.stringify(r));
    await p.evaluate(() => window.__ad.ui.chat('/p next tree')); await p.evaluate(() => run(5)); let s = await state(p); ok(!!s.phase, 'the next tree: ' + s.goal); await p.shot('work-1-tree');
    const t = await p.evaluate(async () => { const G = window.__ad.G, g = G.plan.lead.goal; G.hero.x = g.x + 1.3; G.hero.z = g.z; await run(0.5); const res = G.gather(g.node.id); const m = (await import('/aisle-of-the-damned/js/fight.js')).makeMonster(G.world, (await import('/aisle-of-the-damned/js/world.js')).MONSTER.weevil_rat, { x: G.hero.x, z: G.hero.z, level: 5 }); m.x = G.hero.x + 7; m.z = G.hero.z + 1; m.home = [m.x, m.z]; m.autoTarget = G.hero.id; let took = false; await run(6, () => { took = mates().every(e => !e.alive || e.autoTarget === m.id); return took; }); await run(1.5); return { res: res.ok, took, on: G.world.byId(m.autoTarget)?.classId || null, alive: m.alive }; }); ok(t.res && t.took && (!t.alive || t.on !== 'stocker'), 'an enemy that comes is taken off you: ' + JSON.stringify(t)); await p.shot('work-2-guarded'); await p.context().close();
  },
  async town(ok) {
    const p = await open('Tess', 'mender', [], { agents: true, level: 5, mode: 'town' });
    const r = await p.evaluate(async () => { const A = window.__ad, G = A.G, { QUESTS, NPC } = await import('/aisle-of-the-damned/js/world.js'), Q = await import('/aisle-of-the-damned/js/quests.js'); noQuests(); const a = G.agents.list().find(a => Math.abs(a.level - 5) < 3); G.agents.invite(a); await run(6);
      const here = G.interactables().filter(o => o.npc), q = QUESTS.find(q => q.level <= 8 && q.objective.kill && here.some(o => o.npc === q.giver)); if (!q) return { err: 'no giver here' }; G.char.quests.active[q.id] = { count: q.objective.kill[1], at: 0 }; const o = here.find(o => o.npc === q.giver); let best = null; for (let i = 0; i < 40 && !best; i++) { const a = i * 0.5, x = o.x + Math.cos(a) * 26, z = o.z + Math.sin(a) * 26; if (G.world.canStand(x, z) && G.world.canStand.clearLine(x, z, o.x + Math.cos(a) * 14, o.z + Math.sin(a) * 14)) best = [x, z]; } if (best) [G.hero.x, G.hero.z] = best; await run(20); return { q: q.title, npc: o.label, x: o.x, z: o.z, name: a.name, phase: G.plan.lead?.phase, said: said() }; });
    ok(r.phase === 'wait' && r.said.at(-1).includes(r.q), 'in town, to whoever waits for the quest: ' + JSON.stringify(r)); await p.shot('town-1');
    const s = await p.evaluate(async r => { const G = window.__ad.G; toward(r.x, r.z); await run(9); return { d: Math.hypot(r.x - G.hero.x, r.z - G.hero.z), lead: G.plan.lead?.phase || null, said: said().at(-1), me: G.agents.walking().length }; }, r); ok(s.d < 4 && !s.lead && s.me === 1, 'and there it is done: ' + JSON.stringify(s)); await p.shot('town-2'); await p.context().close();
  },
  async dungeon(ok) {
    const p = await open('Tess', 'stocker', ['bouncer', 'mender', 'hexer'], { level: 5 });
    const r = await p.evaluate(async () => { const G = window.__ad.G; G.enter('dungeon', { dungeon: 'dun_root_cellar' }); await run(19); const L = G.plan.lead, a = { phase: L?.phase, goal: L?.goal.name, said: said().slice(-1) }; let near = 1e9, by = null, sec = 0; await run(40, () => { G.hero.res.cur = G.hero.res.max; sec += 1 / 30; const l = G.plan.lead; if (G.plan.target) { by ||= G.party.find(p => p.id === G.plan.target.by).cls; G.moveTo = null; } else if (l && !G.moveTo && !G.inCombat()) toward(l.goal.x, l.goal.z); for (const b of G.world.ents) if (b.boss && b.alive && b.autoTarget == null) for (const e of mates()) if (Math.hypot(e.x - G.hero.x, e.z - G.hero.z) > 6) near = Math.min(near, Math.hypot(e.x - b.x, e.z - b.z)); return by && sec > 25; }); return { ...a, by, near: Math.round(near), mode: G.mode }; });
    ok(r.phase === 'wait', 'a dungeon: this way ' + JSON.stringify(r)); ok(r.near > 12, 'and never ahead into a boss'); await p.shot('dungeon'); await p.context().close();
  },
  async past(ok) {
    const p = await open('Tess', 'hexer', ['bouncer', 'mender']); ok(await stretch(p, [[34, 3], [36, 5], [50, -7]]), 'a camp beside the way');
    const r = await p.evaluate(async () => { const G = window.__ad.G; let woke = 0, near = 1e9; await along(12, () => { near = Math.min(near, ...mobs.map(m => Math.hypot(m.x - G.hero.x, m.z - G.hero.z) - m.aggroR)); return near < 5; }); return { bent: G.plan.lead?.bent, near }; }); await p.shot('past-1');
    const s = await p.evaluate(async () => { const G = window.__ad.G; let who = null; await along(30, () => { const m = mobs.find(m => m.autoTarget != null); if (m && !who) { const e = G.world.byId(m.autoTarget); who = { on: e.classId, e: [e.x, e.z].map(Math.round), m: [m.x, m.z].map(Math.round), d: Math.hypot(e.x - m.x, e.z - m.z).toFixed(1), r: m.aggroR, lead: G.plan.lead?.phase || G.plan.over, at: Math.round(G.time) }; } }); return { who, d: Math.hypot(G.hero.x - goal[0], G.hero.z - goal[1]), }; }); ok(r.bent >= 1 && s.d < 10 && !s.who, 'round it, and nobody woke: ' + JSON.stringify({ ...r, ...s })); await p.context().close();
  },
  async across(ok) {
    const p = await open('Tess', 'hexer', ['bouncer', 'mender']); ok(await stretch(p, [[34, 0], [36, 2]], true), 'a camp across the only way');
    const r = await p.evaluate(async () => { const G = window.__ad.G; await along(16, () => !!G.plan.lead?.block?.asked); G.moveTo = null; return { asked: !!G.plan.lead?.block?.asked, woke: mobs.filter(m => m.autoTarget != null).length, said: said().at(-1), over: G.plan.over }; }); ok(r.asked && !r.woke, 'they stop short and ask: ' + JSON.stringify(r)); await p.evaluate(() => still(3)); ok(await p.isVisible('#plan .planway [data-way="1"]'), 'with two buttons'); await p.shot('across-1');
    await p.click('#plan [data-way="1"]'); const f = await p.evaluate(async () => { const G = window.__ad.G; let by = null; await run(6, () => { by ||= G.plan.target?.by; return mobs.some(m => m.autoTarget != null); }); await run(1); return { by, on: G.world.byId(mobs.find(m => m.autoTarget != null)?.autoTarget)?.classId }; }); ok(f.by === 'k0' && f.on === 'bouncer', 'yes: the tank starts it ' + JSON.stringify(f)); await p.shot('across-2');
    const s = await p.evaluate(async () => { const G = window.__ad.G; for (const m of mobs) m.hp = Math.min(m.hp, 40); await along(50, () => { G.hero.res.cur = G.hero.res.max; }); return { d: Math.hypot(G.hero.x - goal[0], G.hero.z - goal[1]), alive: mobs.filter(m => m.alive).length, lead: G.plan.lead?.phase || G.plan.over, said: said().slice(-3) }; }); ok(s.d < 10 && !s.alive, 'cleared, and on they lead: ' + JSON.stringify(s)); await p.context().close();
  },
  async halfway(ok) {
    const p = await open('Tess', 'hexer', ['bouncer', 'mender']); ok(await stretch(p, []), 'a quiet way');
    const r = await p.evaluate(async () => { const G = window.__ad.G, F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js'); await along(9); const led = G.plan.lead?.phase, m = F.makeMonster(G.world, W.MONSTER.weevil_rat, { x: G.hero.x + 5, z: G.hero.z + 2, level: G.char.level, hp: 1500 }); m.autoTarget = G.hero.id; mobs = [m]; await run(0.5); const ran = !!G.plan.lead?.spot; G.moveTo = null; await run(3); return { led, ran, alive: m.alive, hp: Math.round(m.hp), pals: mates().map(e => [e.classId, e.autoTarget === m.id, !!e.casting]), on: G.world.byId(m.autoTarget)?.classId, all: mates().filter(e => e.autoTarget === m.id).length >= 1 }; }); ok(r.led === 'lead' && !r.ran && r.on === 'bouncer' && r.all, 'attacked: they stop, and the tank takes it off you ' + JSON.stringify(r)); await p.shot('halfway');
    const s = await p.evaluate(async () => { const G = window.__ad.G; mobs[0].hp = 20; await along(45, () => { G.hero.res.cur = G.hero.res.max; }); return { d: Math.hypot(G.hero.x - goal[0], G.hero.z - goal[1]), alive: mobs[0].alive }; }); ok(s.d < 10 && !s.alive, 'and then they lead on: ' + JSON.stringify(s)); await p.context().close();
  },
  async phone(ok) {
    for (const [n, vp] of [['upright', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]]) {
      const p = await open('Thumb', 'butcher', ['bouncer', 'mender'], { viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await quest(p); await p.evaluate(() => run(19)); ok((await state(p)).phase === 'wait', n + ': shown the way'); await p.shot('phone-' + n + '-way');
      await p.evaluate(() => { noQuests(); window.__ad.G.plan.open(); return run(0.5); }); const b = await p.evaluate(() => { const r = document.querySelector('#plan .planask').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: Math.min(...[...document.querySelectorAll('.planopts button')].map(b => b.getBoundingClientRect().height)), over: [...document.querySelectorAll('.planopts button')].some(b => b.scrollWidth > b.clientWidth + 1) }; }); ok(b.l >= 0 && b.r <= vp.width && b.t >= 0 && b.b < vp.height * (vp.width > vp.height ? 0.75 : 0.5) && b.h >= 26 && !b.over, n + ': the card fits: ' + JSON.stringify(b)); await p.shot('phone-' + n + '-card');
      await p.tap('.planopts button >> nth=-1'); ok((await state(p)).plan === 'follow' && !await p.evaluate(() => !!window.__ad.G.moveTo), n + ': a tap answers, and goes no further'); await p.context().close();
    }
  },
};
// side by side, a few at a time: each has its own page and its own lines
const todo = Object.entries(parts).filter(([k]) => !only || only.includes(k)), out = new Map();
await Promise.all([0, 1, 2].map(async () => { for (let j; (j = todo.shift());) { const [k, f] = j, l = []; out.set(k, l); try { await f((c, t) => { if (!c) bad++; l.push((c ? '  ok   ' : '  FAIL ') + t); }); } catch (e) { bad++; l.push('  FAIL ' + e.stack.split('\n').slice(0, 4).join(' ')); } console.log(k + '\n' + l.join('\n')); } }));
if (errors.length) { bad++; console.log('  FAIL page errors: ' + errors.slice(0, 4).join(' | ')); } await browser.close(); server.close(); console.log(bad ? `plan check: ${bad} FAILED` : 'plan check ok'); process.exit(bad ? 1 : 0);

#!/usr/bin/env node
// Headless smoke test for Aisle of the Damned: serves the repo root itself, loads the game in Chrome
// (playwright-core, swiftshader GL like the Endgame tools), drives every mode through window.__ad and saves
// a screenshot of each to docs/shots/. Exit code 1 on any page error, console error or failed check.
//
//   node aisle-of-the-damned/tools/smoke.mjs [--headed] [--shots <dir>] [--port 3199] [--seed N] [--gfx soft]
//
// Deterministic: the page loads with ?seed=N&frozen (js/main.js), so the game seed is fixed and the real-time
// loop only renders; the sim advances by __ad.step() alone. Before this the wall clock seeded the game and the
// animation-frame loop stepped the sim between the script's own steps, so the same check saw a different moment
// of the fight on every run (and on a loaded machine). The real-time loop gets its own check at the end.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots')));
fs.mkdirSync(shots, { recursive: true });

// playwright-core from this checkout, or from the main checkout when this is a worktree without node_modules
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  const tries = [root, path.resolve(root, '..', '..', '..')];
  for (const t of tries) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(Number(opt('port', 0)), '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=${Number(opt('seed', 20261)) || 20261}&frozen` + (opt('gfx', false) ? `&gfx=${opt('gfx')}` : '');   // --gfx high|medium|low|soft (scenery.js quality; software GL defaults to soft)

const report = { url, errors: [], warnings: [], checks: [], shots: [] };
const check = (name, ok, info) => { report.checks.push({ name, ok: !!ok, info }); if (!ok) console.log('FAIL', name, info ?? ''); else console.log('ok  ', name, info ?? ''); };
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  // Keep automated runs out of the shared site's visit counts.
  await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  page.on('pageerror', e => report.errors.push('pageerror: ' + String(e.message || e).slice(0, 500)));
  page.on('console', m => { const t = m.type(), s = m.text(); if (/GPU stall|swiftshader|WebGL/i.test(s)) return; if (t === 'error') { if (/Failed to load resource: .*404/.test(s)) return; /* 404s are judged by the response handler */ report.errors.push('console: ' + s.slice(0, 500)); } else if (t === 'warning') report.warnings.push(s.slice(0, 300)); });
  // net.js and world.js are optional modules written by other work; until they exist the game runs without them
  const OPTIONAL = /\/js\/(net|world|classes|items|combat)\.js$/;
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) { if (OPTIONAL.test(r.url())) { report.warnings.push('optional module missing: ' + r.url()); } else report.errors.push(`HTTP ${r.status()} ${r.url()}`); } });
  const shot = async name => { const f = path.join(shots, name + '.png'); await page.screenshot({ path: f, timeout: 120000 }); report.shots.push(f); };
  const ev = (fn, a) => page.evaluate(fn, a);
  const settle = async (ms = 400) => { await ev(() => window.__ad.render()); await page.waitForTimeout(ms); };

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  report.modules = await ev(() => window.__ad.modules);
  // title: fill the real form (PvP needs the confirm box)
  await page.click('#races .card-opt:nth-child(2)');
  await page.click('#classes .card-opt[data-cls="mender"]');
  await page.fill('#cname', 'Smokey');
  await page.check('input[value=pvp]');
  check('join disabled until PvP cost confirmed', await page.isDisabled('#join'));
  await page.check('#pvp-ok');
  check('join enabled after confirm', !(await page.isDisabled('#join')));
  await shot('01-title');
  const joinAt = Date.now();                                    // building the first zone can take a minute on a busy computer
  await page.click('#join', { timeout: 180000 });
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 120000 });
  report.joinSeconds = Math.round((Date.now() - joinAt) / 1000);
  await page.waitForTimeout(1500);
  let s = await ev(() => window.__ad.state());
  check('joined a server', s.server?.name && s.server.cap === 128, `${s.server?.name} ${s.server?.pop}/${s.server?.cap}`);
  check('mosskin mender on pvp starts in Gillshade Glen', s.hero.cls === 'mender' && s.hero.race === 'mosskin' && s.zone === 'gillshade_glen', s.zone);
  check('race intro story shown', await page.isVisible('#popup') && /Nothing Comes Back/.test(await page.textContent('#popup-title')), await page.textContent('#popup-title'));
  await ev(() => window.__ad.step(800));
  await settle(800);
  await shot('02-start-zone-intro');
  await ev(() => window.__ad.closeModals());

  // a leveling quest: accept from a townsperson, kill, hand in (pays gold, a sliver of XP)
  await ev(() => { window.__ad.setLevel(4); window.__ad.talk('nurse_chanterelle'); });
  await settle(400);
  await shot('03-quest-giver');
  const qa = await ev(() => window.__ad.accept('q_ticks_in_the_nursery'));
  check('quest accepted', qa.ok);
  for (let round = 0; round < 6; round++) {
    const done = await ev(round => { const A = window.__ad; const c = A.G.zone.camps.filter(c => c.members.some(m => m.def === 'spore_tick')).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[round % 3]; if (c) { A.teleport({ x: c.x + 9, z: c.z }); A.step(600); } for (const m of A.G.world.ents.filter(e => e.alive && e.monId === 'spore_tick')) A.hit(m.id, 1e6); A.step(300); return A.G.questLog().quests.find(q => q.quest.id === 'q_ticks_in_the_nursery')?.done; }, round);
    if (done) break;
    await ev(() => { const A = window.__ad; A.teleport({ x: 0, z: 4 }); A.step(50000); });
  }
  await ev(() => window.__ad.teleport({ x: 0, z: 4 }));
  const g0 = (await ev(() => window.__ad.state())).gold;
  const ti = await ev(() => window.__ad.turnIn('q_ticks_in_the_nursery', 'nurse_chanterelle'));
  s = await ev(() => window.__ad.state());
  check('quest turn-in pays gold', ti.ok && s.gold > g0, `+${s.gold - g0}g, xp ${ti.xp}`);
  // the world quest went to the server too (net.js offline world): accept_quest knows world.js quests now
  const wq = await ev(async () => { await new Promise(r => setTimeout(r, 200)); const log = window.__ad.net.syncLog.filter(x => x.fn === 'acceptQuest'); return { has: window.__ad.net.hasServerCharacter(), log: log.map(x => x.ok ? 'ok' : x.error || x.skipped) }; });
  check('server accepted the world quest (offline net.js)', !wq.has || wq.log.includes('ok'), JSON.stringify(wq));

  // field combat with real skills (one engine: combat.js)
  await ev(() => { window.__ad.closeModals(); document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); window.__ad.setLevel(6); const A = window.__ad, c = A.G.zone.camps.filter(c => !c.champion).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; if (c) { A.teleport({ x: c.x + 9, z: c.z }); A.step(600); } });
  for (let i = 0; i < 24; i++) {
    await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) A.attackNearest(); for (let k = 0; k < 6; k++) A.cast(k); if (A.G.hero.hp < A.G.hero.maxHp * 0.4) A.heal(); A.step(500); });
  }
  await settle(500);
  await shot('04-field-fight');
  s = await ev(() => window.__ad.state());
  check('fought in the field', s.hero.xp > 0 || s.ground > 0, `xp ${s.hero.xp} ground ${s.ground}`);

  // real mouse clicks: left selects, right attacks; and the camera stays on you while a targeted monster runs home
  const spot = await ev(() => {
    const A = window.__ad, G = A.G, h = G.hero; A.closeModals(); A.heal(); G.selectTarget(null); h.autoTarget = null;
    const m = G.world.ents.filter(e => e.kind === 'monster' && e.alive && !e.grubb && !e.boss).sort((p, q) => Math.hypot(p.x - h.x, p.z - h.z) - Math.hypot(q.x - h.x, q.z - h.z))[0];
    for (const e of G.world.ents) if (e !== m && e.kind === 'monster' && Math.hypot(e.x - m.x, e.z - m.z) < 12) e.calmUntil = 1e9;
    window.__m = m; m.maxHp = m.hp = 1e6; m.x = h.x + 2.5; m.z = h.z - 2.5; m.home = [m.x, m.z]; m.autoTarget = null; m.aggroR = 0.01; A.freeze(true); A.render(); const [x, y] = A.project(m.x, 0.9 * (m.scale || 1), m.z); return { x, y };
  });
  const clicked = () => ev(() => { const G = window.__ad.G; return { target: G.target === window.__m, attacking: G.hero.autoTarget === window.__m.id }; });
  await page.mouse.click(spot.x, spot.y); const left = await clicked();
  await page.mouse.click(spot.x, spot.y, { button: 'right' }); const right = await clicked();
  check('left-click selects an enemy, right-click attacks it', left.target && !left.attacking && right.target && right.attacking, JSON.stringify({ spot, left, right }));
  const away = await ev(() => { const A = window.__ad, h = A.G.hero, m = window.__m; m.evading = true; m.x = h.x + 28; m.z = h.z + 20; A.render(); const c = A.camera(), y = c.points[0]; m.evading = false; m.despawn = true; A.G.selectTarget(null); A.freeze(false); return { zoom: c.fightZoom, dx: y.sx - innerWidth / 2, dy: y.sy - innerHeight / 2 }; });
  check('the camera stays on the hero while its target runs off', away.zoom === 1 && Math.abs(away.dx) < 5 && Math.abs(away.dy) < 80, JSON.stringify(away));

  // gathering: learn herbalism, walk to a node, pick it
  const gather = await ev(() => { const A = window.__ad, G = A.G; G.learnSecondary('herbalism'); const n = G.zone.nodes.find(x => x.kind === 'herb' && x.tier === 1 && G.nodeReady(x)); if (!n) return { ok: false, why: 'no node' }; A.teleport({ x: n.x + 0.8, z: n.z }); const before = JSON.stringify(G.counts()); const near = G.nearest(); const ok = near?.kind === 'node' && A.interact(near.id); return { ok, mat: n.mat, gained: (G.counts()[n.mat] || 0), before }; });
  await settle(400);
  await shot('05-gather');
  check('gathered from a herb node', gather.ok && gather.gained > 0, JSON.stringify(gather));

  // bag sync: claim the herbs, load_character, and the client's slots are the server's, so move_item moves them
  const sync = await ev(async () => {
    const A = window.__ad, G = A.G, net = A.net._net();
    if (!A.net.hasServerCharacter() || !net?._world) return { skipped: true };
    const Wd = net._world(), me = Object.values(Wd.chars).find(c => c.name === G.char.name && !c.bot);
    me.loot_claimed_at -= 600000;                     // a long enough loot window for the claim
    const r = await G.syncServer();
    const rows = () => Object.values(Wd.items).filter(i => i.owner_id === me.id && i.container === 'bag');
    const herbIdx = G.char.bag.slots.findIndex(x => x && x.netId && x.type === 'mat');
    if (herbIdx < 0) return { ok: false, why: 'no synced material', log: A.net.syncLog.slice(-5) };
    const it = G.char.bag.slots[herbIdx];
    const aligned = G.char.bag.slots.every((x, i) => !x?.netId || rows().find(rw => rw.id === x.netId)?.slot === i);
    const to = G.char.bag.slots.findIndex((x, i) => !x && !rows().some(rw => rw.slot === i));
    const mv = await G.moveBag(herbIdx, to);
    const row = rows().find(rw => rw.id === it.netId);
    return { ok: r.ok, aligned, moved: mv.ok, from: herbIdx, to, serverSlot: row?.slot, clientSlot: G.char.bag.slots.indexOf(it), name: it.name, netId: it.netId };
  });
  check('bag sync: client slots match the server after load_character', sync.skipped || (sync.ok && sync.aligned), JSON.stringify(sync));
  check('bag sync: move_item moves the same item on both sides', sync.skipped || (sync.moved && sync.serverSlot === sync.to && sync.clientSlot === sync.to), JSON.stringify(sync));

  // crafting: pick a primary, switch (confirm dialog), craft with a quality roll
  await ev(() => { window.__ad.panel('craft'); window.__ad.clickPrimary('tailor'); });
  const asked = await ev(() => window.__ad.clickPrimary('jeweler'));
  await settle(300);
  await shot('06-craft-switch-confirm');
  check('switching primary asks first', asked);
  await ev(() => window.__ad.confirmYes());
  const craft = await ev(async () => { const A = window.__ad, G = A.G; const I = await import('./js/items.js'); const rec = I.RECIPES.find(r => r.profession === 'jeweler' && r.level === 1); for (const m of rec.mats) A.give(m.id, m.qty); A.selectRecipe(rec.id); document.querySelector('#docraft').click(); return { primary: G.char.prof.primary, q: G.craftResult?.quality, name: G.craftResult?.item?.name, ok: G.craftResult?.ok }; });
  await settle(300);
  await shot('07-craft-quality');
  check('crafted with a quality roll 94-101', craft.ok && craft.primary === 'jeweler' && craft.q >= 94 && craft.q <= 101, JSON.stringify(craft));
  await ev(() => document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')));

  // zone travel: the map, then the road east to the Middling Wood
  await ev(() => window.__ad.panel('map'));
  await settle(300);
  await shot('08-world-map');
  const t1 = await ev(() => window.__ad.takeRoad('puffcap_thicket'));
  const t2 = await ev(() => window.__ad.takeRoad('middling_wood'));
  check('zone travel to neighbours', t1.ok && t1.zone === 'puffcap_thicket' && t2.ok && t2.zone === 'middling_wood', JSON.stringify([t1, t2]));
  await ev(() => document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')));

  // the Two Rocks: Grubb walks rock to rock beside Brindlemarket
  await ev(() => { window.__ad.closeModals(); window.__ad.teleport('rocks', { grubbHp: 3000 }); });
  const gr0 = (await ev(() => window.__ad.state())).grubb;
  await ev(() => window.__ad.step(6000));
  const gr1 = (await ev(() => window.__ad.state())).grubb;
  check('Grubb patrols rock to rock in the open world', gr1 && gr1.phase === 1 && Math.abs(gr1.x - gr0.x) > 4, `x ${gr0?.x} -> ${gr1?.x}, ${gr1?.state}, thought ${gr1?.thought}`);
  await settle(1500);
  let cam = await ev(() => window.__ad.camera());
  check('camera frames the Two Rocks on patrol (Grubb and both rocks on screen)', cam.kind === 'two_rocks' && cam.allOn, JSON.stringify({ z: cam.fightZoom, off: cam.points.filter(p => !p.on) }));
  await shot('09-grubb-patrol');
  const half = await ev(() => { const A = window.__ad, g = A.G.grubb(); A.hit(g.id, 1e7); return { hp: g.hp, max: g.maxHp }; });
  await ev(() => window.__ad.step(300));
  let gr = (await ev(() => window.__ad.state())).grubb;
  check('Grubb: phase 2 at 50%', half.hp === half.max * 0.5 && gr.phase === 2 && gr.repos >= 2 && gr.team === 1, `${half.hp}/${half.max} phase ${gr.phase} repos ${gr.repos}`);
  const undying = await ev(() => { const A = window.__ad, g = A.G.grubb(); return A.hit(g.id, 1e9); });
  check('Grubb cannot die', undying.alive && undying.hp >= 1, JSON.stringify(undying));
  await settle(200);
  let encS = (await ev(() => window.__ad.state())).encounter;
  check('encounter frame: a sliver of health reads "<1%", not 0%', encS.hpLabel === '<1%' && /Grubb <1%/.test(encS.text), encS.text);
  await ev(() => { const g = window.__ad.G.grubb(); g.hp = g.maxHp * 0.5; });   // back to where phase 2 really starts
  await ev(() => window.__ad.step(5000));
  gr = (await ev(() => window.__ad.state())).grubb;
  check('Repossessors chain and drag Other Rock', gr.dragged > 0 && gr.holding > 0, `dragged ${gr.dragged} holding ${gr.holding}`);
  // the holder nearest Grubb: the one its swat is on. Any damage breaks a mez, so Grubb must turn to another one
  const mez = await ev(() => { const A = window.__ad, g = A.G.grubb(), r = A.G.repossessors().filter(x => x.holding).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0]; const d = A.cc(r.id, 'mez', 6); A.step(100); const holding = r.holding; A.step(3000); return { d, holding, left: +((r.cc.mez?.until ?? 0) - A.G.world.t).toFixed(2), holdingLater: r.holding }; });
  check('a mezzed Repossessor drops its chain (2.5x on monsters)', mez.d === 15 && !mez.holding, JSON.stringify(mez));
  check('Grubb does not wake the mezzed Repossessor: still mezzed 3 s later', mez.left > 11.5 && !mez.holdingLater, JSON.stringify(mez));
  await settle(1200);
  encS = (await ev(() => window.__ad.state())).encounter;
  check('encounter frame in phase 2: real HP, Other Rock drag progress, Repossessors left', encS.phase === 2 && /Grubb 50%/.test(encS.text) && /Other Rock dragged \d/.test(encS.text) && /Repossessors left \d/.test(encS.text) && encS.dragPct > 0 && encS.reposLeft > 0, encS.text);
  cam = await ev(() => window.__ad.camera());
  check('camera frames phase 2: Grubb, both rocks, Other Rock\'s dent and every Repossessor on screen', cam.kind === 'two_rocks' && cam.allOn && cam.points.filter(p => /Repossessor/.test(p.name)).length >= 1 && cam.fightZoom < 1, JSON.stringify({ z: cam.fightZoom, n: cam.points.length, off: cam.points.filter(p => !p.on) }));
  await shot('10-grubb-phase2-repossessors');
  for (let i = 0; i < 40; i++) {
    const st = await ev(() => { const A = window.__ad; for (const r of A.G.repossessors()) A.hit(r.id, 1e6); A.heal(); A.step(1000); return A.state().grubb; });
    if (st.wins > 0) break;
  }
  gr = (await ev(() => window.__ad.state())).grubb;
  check('Grubb: Other Rock saved, Grubb heals and walks on', gr.wins === 1 && gr.phase === 1 && gr.hp === gr.maxHp, JSON.stringify(gr));
  await settle(800);
  await shot('11-grubb-won');
  await ev(() => window.__ad.closeModals());

  // Brindlemarket and the Root Cellar (its last boss is the Rotting Root King)
  await ev(() => window.__ad.takeRoad('town'));
  s = await ev(() => window.__ad.state());
  check('Brindlemarket is next door', s.mode === 'town');
  await settle(800);
  await shot('12-brindlemarket');
  await ev(() => { const A = window.__ad, c = A.G.interactables().find(o => o.id === 'cellar'); A.teleport({ x: c.x, z: c.z }); A.interact('cellar'); });
  s = await ev(() => window.__ad.state());
  check('Root Cellar ends with the Rotting Root King', s.mode === 'dungeon' && s.dungeon === 'dun_root_cellar' && s.monsters.some(m => m.name === 'The Rotting Root King') && !s.monsters.some(m => m.grubb), `${s.monsters.length} monsters`);
  for (let i = 0; i < 20; i++) {
    await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) A.attackNearest(); for (let k = 0; k < 6; k++) A.cast(k); if (A.G.hero.hp < A.G.hero.maxHp * 0.5) A.heal(); A.step(500); });
    if ((await ev(() => window.__ad.G.mode)) !== 'dungeon') break;
  }
  await settle(600);
  await shot('13-root-cellar');
  await ev(() => { window.__ad.teleport('boss'); const k = window.__ad.G.world.ents.filter(e => e.dungeonBoss).at(-1); window.__ad.teleport({ x: k.x + 2, z: k.z + 3 }); window.__ad.heal(); });
  await ev(() => window.__ad.step(400));
  await settle(1200);
  cam = await ev(() => window.__ad.camera());
  check('camera frames the dungeon boss fight', cam.kind === 'dungeon_boss' && cam.allOn, JSON.stringify({ boss: cam.boss, z: cam.fightZoom, off: cam.points.filter(p => !p.on) }));
  await shot('14-root-king');

  // property (docs/MASSIVE-WORLD.md section 5): a new character's store is in their studio flat (js/home.js); rent a
  // market stall, then buy a small shop and move the store into it
  const prop = await ev(async () => {
    const A = window.__ad, G = A.G; A.teleport('town');
    const studio = G.store?.tier === 'studio' && G.home?.id === G.store.id && G.shop.w === 8;
    const entered = (G.enter('shop'), G.mode === 'shop' && G.shop.maxFixtures === 8);
    A.teleport('town');
    const stall = [...G.props.values()].find(p => p.tier === 'stall' && p.mode === 'city' && p.for_rent);
    A.give('gold', 200);
    const r1 = await G.property.rent(stall.id);
    const inStall = G.store?.id === stall.id && G.shop.w === stall.grid[0];
    const small = [...G.props.values()].find(p => p.tier === 'small' && p.mode === 'city' && p.for_sale);
    A.give('gold', small.sale_price);
    const r2 = await G.property.buy(small.id), r3 = await G.property.moveHere(small.id);
    return { studio, entered, rented: r1.ok && inStall, bought: r2.ok && r3.ok && G.store?.id === small.id && G.shop.w === small.grid[0], fixtures: G.shop.fixtures.length, store: G.store?.id };
  });
  check('a new character\'s store is in their studio flat (room for 8 fixtures)', prop.studio && prop.entered, JSON.stringify(prop));
  check('rents a market stall, then buys a small shop and moves the store in', prop.rented && prop.bought && prop.fixtures >= 2, JSON.stringify(prop));
  await ev(() => { const A = window.__ad, d = A.G.interactables().find(o => o.id === 'store'); if (d) A.teleport({ x: d.x, z: d.z + 0 }); A.render(); });
  await settle(400);
  await shot('15a-your-store-door');
  // shop: build, stock, open, customers react, hire
  await ev(() => { window.__ad.heal(); window.__ad.teleport('shop'); });
  await ev(() => { const A = window.__ad; A.give('gold', 1000); A.place('fix_fridge', 1, 2, 0); A.place('fix_bin', 9, 2, 0); A.give('slime_jelly', 6); A.give('mushroom_caps', 5); A.give('ecto_soda', 4); A.give('bone_meal', 4); });
  await ev(() => { const A = window.__ad, G = A.G; const bag = G.char.bag.slots; const shelf = G.shop.fixtures.find(f => f.type === 'fix_shelf'), fridge = G.shop.fixtures.find(f => f.type === 'fix_fridge'), bin = G.shop.fixtures.find(f => f.type === 'fix_bin');
    let si = 0, fi = 0, bi = 0;
    bag.forEach((it, i) => { if (!it || G.char.bag.protected.includes(i)) return; if (it.type === 'good' && it.id === 'ecto_soda' || it.id === 'slime_jelly' && fi < 2) { if (fridge) A.stock(fridge.id, fi++, i, it.id === 'slime_jelly' ? 30 : 24); } else if (it.type === 'good' && it.id === 'mushroom_caps' && bin) A.stock(bin.id, bi++, i, 9); else if (it.type === 'good' && shelf && si < 8) A.stock(shelf.id, si++, i); });
    A.open(true); });
  await ev(() => window.__ad.step(16000));
  await ev(() => window.__ad.panel('fixture'));
  await settle(600);
  await shot('15-shop-open');
  s = await ev(() => window.__ad.state());
  check('customers came in and reacted', s.shop.customers.length > 0 || s.shop.ledger > 0, `customers ${s.shop.customers.length} ledger ${s.shop.ledger} sales ${s.shop.sales}`);
  await ev(() => { window.__ad.hire('pim'); window.__ad.teleport('town'); });
  await ev(() => window.__ad.step(45000));
  s = await ev(() => window.__ad.state());
  check('cashier sells while you are away', s.shop.sales > 0, `sales ${s.shop.sales} gold ${s.gold}`);

  // visit a neighbour and buy
  await ev(() => window.__ad.teleport('visit'));
  await ev(() => window.__ad.step(300));
  // the purse is read right before and right after: your own cashier goes on selling meanwhile, and one sale hides a cheap purchase
  const bought = await ev(async () => { const G = window.__ad.G; const { listings } = await import('./js/shop.js'); const l = listings(G.visit.shop).filter(x => x.price <= G.char.gold).sort((a, b) => a.price - b.price)[0]; if (!l) return { reason: 'nothing to buy' }; const had = G.char.gold, n = G.shop.sales.length, r = await window.__ad.buy(l.listingId); return { ok: r.ok, reason: r.reason, price: l.price, paid: had - G.char.gold, soldMeanwhile: G.shop.sales.length - n }; });
  check('bought from a neighbour shop', bought.ok && (bought.paid === bought.price || bought.soldMeanwhile > 0), JSON.stringify(bought));
  await settle(600);
  await shot('16-visit-neighbor');

  // PvP duel: lose on purpose (bag drops to the bot), then win one
  await ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); const A = window.__ad; A.closeModals(); for (let i = 0; i < 25; i++) if (A.G.char.bag.protected.includes(i) === false && A.G.char.bag.protected.length < 2) A.protect(i); A.give('dragon_pepper', 3); A.give('bat_wings', 2); A.teleport('duel'); });
  const before = await ev(() => window.__ad.state().bag);
  await ev(() => { const A = window.__ad; A.G.hero.hp = 5; A.G.hero.mitigation = 0; });
  for (let i = 0; i < 30; i++) { const m = await ev(() => window.__ad.step(500).mode); if (m !== 'duel') break; }
  s = await ev(() => window.__ad.state());
  check('PvP death: unprotected items lost, protected kept', s.death && s.death.pvp && s.bag.used <= before.protected.length, `lost ${s.death?.lost?.length} kept ${s.bag.used} protected ${before.protected}`);
  await settle(500);
  await shot('17-pvp-death');
  await ev(() => { window.__ad.closeModals(); window.__ad.teleport('duel'); });
  await ev(() => { const A = window.__ad, b = A.G.duel.bot; b.hp = 1; A.cc(b.id, 'stun', 20); A.G.target = b; A.G.hero.x = b.x - 1; A.G.hero.z = b.z; A.G.hero.autoTarget = b.id; });
  // swing at the stunned bot for a second, then finish it (the hero's own hit, so the kill and the loot are yours)
  await ev(() => window.__ad.step(1000));
  await ev(() => { const A = window.__ad, b = A.G.duel.bot; if (b.alive) A.hit(b.id, b.hp + 1); });
  for (let i = 0; i < 6; i++) { const st = await ev(() => window.__ad.step(500).duel); if (st?.over) break; }
  s = await ev(() => window.__ad.state());
  check('PvP win: took the bot\'s unprotected loot', s.duel?.over && s.death?.won, `took ${s.death?.taken} ${JSON.stringify(s.duel)} ${s.mode} ${s.log.join(' | ')}`);
  await settle(500);
  await shot('18-duel-won');
  report.net = await ev(() => { const log = window.__ad.net.syncLog; const by = {}; for (const x of log) { const k = x.fn + ':' + (x.ok ? 'ok' : x.skipped ? 'skipped' : 'refused'); by[k] = (by[k] || 0) + 1; } return { serverCharacter: window.__ad.net.hasServerCharacter(), calls: by, refusals: log.filter(x => x.error).slice(-4).map(x => x.fn + ': ' + x.error), skips: [...new Set(log.filter(x => x.skipped).map(x => x.fn + ': ' + x.skipped))] }; });
  check('server-backed calls go through online.js', report.net.serverCharacter ? Object.keys(report.net.calls).some(k => k.endsWith(':ok')) : true, JSON.stringify(report.net.calls));

  // the real-time loop (held until now by ?frozen): release it and the sim must advance by itself
  const t0 = await ev(() => { window.__ad.closeModals(); window.__ad.freeze(false); return window.__ad.G.time; });
  const ran = await page.waitForFunction(t => window.__ad.G.time > t + 0.25, t0, { timeout: 15000 }).then(() => true, () => false);
  check('real-time loop steps the sim once released', ran, `t ${t0.toFixed(2)} -> ${(await ev(() => window.__ad.G.time)).toFixed(2)}`);
  await ev(() => window.__ad.freeze(true));

  report.models = await ev(() => ({ loaded: window.__ad.models.loaded.length, missing: window.__ad.models.missing }));
  // Start clean so the previous PvP death and its cooldowns cannot affect these interactions.
  await page.reload();
  await page.waitForFunction(() => window.__ad?.ready);
  await ev(async () => {
    const A = window.__ad;
    await A.newChar({ name: 'ShopTest', cls: 'bouncer' });
    A.closeModals(); A.give('gold', 1000);
    await A.G.loadProps('brindlemarket');      // a new character has no store: rent a stall first
    await A.G.property.rent([...A.G.props.values()].find(p => p.city === 'brindlemarket' && p.tier === 'stall' && p.for_rent && p.mode === 'city').id);
    A.teleport('shop');
  });
  await settle();
  await page.click('#btn-hire');
  await page.click('#hire [data-id="marl"]');
  await page.click('#hire [data-returns]');
  check('the job board hires a guard and opens returns', await ev(() => {
    const s = window.__ad.G.shop;
    return s.returnsDesk && s.staff.some(x => x.role === 'guard');
  }));
  await shot('19-job-board');
  await page.click('#hire [data-id="marl"]');
  check('the job board dismisses the guard', await ev(() => !window.__ad.G.shop.staff.length));
  await page.keyboard.press('Escape');
  const cost = await ev(() => {
    const A = window.__ad, G = A.G;
    A.teleport('town');
    const vendor = A.interactables().find(x => x.kind === 'vendor');
    A.teleport({ x: vendor.x, z: vendor.z }); G.char.wear = 0.4; A.interact(vendor.id);
    return G.char.gold - G.repairCost();
  });
  await settle();
  await page.click('#vendor [data-repair]');
  check('vendor repair charges the quoted price', await ev(gold => window.__ad.G.char.gold === gold && !window.__ad.G.char.wear, cost));
  await page.keyboard.press('Escape');
  const tonic = await ev(() => {
    const G = window.__ad.G;
    G.give({ type: 'consumable', id: 'healing_tonic', name: 'Restock Tonic', effect: 'heal', potency: 10, qty: 2 });
    G.hero.hp -= 20;
    return G.char.bag.slots.findIndex(x => x?.id === 'healing_tonic');
  });
  await page.keyboard.press('b');
  await page.dragAndDrop('#bag [data-i="' + tonic + '"]', '#bag-quick [data-quick="1"]');
  check('bag drag assigns a quick slot', await ev(() => window.__ad.G.quickSlots()[1].id === 'healing_tonic'));
  await page.keyboard.press('7');
  check('quick key spends one dose', await ev(() => window.__ad.G.quickSlots()[1].count === 1));
  await settle();
  await shot('20-quick-items');
  await ev(async () => {
    const A = window.__ad, bag = A.G.char.bag;
    const Bag = await import('./js/bag.js');
    // Grant the late-game unlock to both sides of this offline fixture.
    const world = A.net._net()._world();
    const owner = Object.values(world.chars).find(c => c.name === A.G.char.name);
    ((world.unlocks ||= {})[owner.id] ||= []).push('leg_bag_holding_on');
    (A.G.char.flags.legendaries ||= []).push('leg_bag_holding_on');
    Bag.upgradeToHoldingOn(bag);
    for (const i of [5, 6, 7, 8, 9, 10, 26]) Bag.toggleProtect(bag, i);
    A.render();
  });
  await page.waitForSelector('#bag [data-i="26"].prot');
  await page.dragAndDrop('#bag [data-i="' + tonic + '"]', '#bag [data-i="26"]');
  check('the seventh lock warns when a potion would drop', await ev(() =>
    document.querySelector('#panel-bag .hint').textContent.includes('Item at risk') &&
    !document.querySelector('#bag [data-i="26"].prot') && document.querySelector('#bagnote').textContent.includes('6/7')));
  await page.dragAndDrop('#bag [data-i="0"]', '#bag [data-i="26"]');
  check('replacing the potion with goods restores the seventh lock', await ev(() =>
    document.querySelector('#bag [data-i="26"].prot') && document.querySelector('#bagnote').textContent.includes('7/7')));
  await shot('21-seventh-lock');
  check('the offline server also moved the stack into the expanded bag', await ev(() => {
    const A = window.__ad, item = A.G.char.bag.slots[26];
    return A.net._net()._world().items[item.netId]?.slot === 26;
  }));
  // general button styles once pushed the lit pet-bar icons out of their frames and shrank the autocast ring
  const pb = await ev(() => {
    const bar = document.querySelector('#petbar'), hid = bar.hidden, box = document.createElement('div');
    box.className = 'pslots'; box.innerHTML = ['on', 'auto'].map(c => `<button class="pslot ${c}"><span class="k">1</span><svg viewBox="0 0 1 1"></svg><div class="cd"></div><i class="ring"></i></button>`).join('');
    bar.hidden = false; bar.append(box);
    const [on, auto] = [...box.children].map(b => { const r = b.getBoundingClientRect(), i = b.querySelector('svg').getBoundingClientRect(), g = b.querySelector('.ring').getBoundingClientRect(); return { w: r.width, dx: i.x - r.x, dy: i.y - r.y, ring: g.width }; });
    box.remove(); bar.hidden = hid;
    return { on, auto };
  });
  check('pet bar: a lit icon stays in its frame and the autocast ring goes around the button', pb.on.w > 0 && Math.abs(pb.on.dx) < 1 && Math.abs(pb.on.dy) < 1 && pb.auto.ring > pb.auto.w, JSON.stringify(pb));
  // the Graphics page. Software GL keeps the basic picture, so its choices are locked here; tools/gfx-check.mjs uses them on a real card
  const gx = await ev(() => {
    const A = window.__ad, $$ = s => [...document.querySelectorAll('#settings ' + s)], click = s => document.querySelector('#settings ' + s).click();
    A.closeModals(); if (document.querySelector('#panel-settings').classList.contains('hidden')) A.panel('settings');
    click('[data-tab="graphics"]');
    const out = { presets: $$('[data-gfx^="preset="]').map(b => b.textContent), rows: $$('.gfx-rows .srow b').map(b => b.textContent), locked: $$('.gfx-rows button, .gfx-rows input, [data-gfx^="preset="]').every(b => b.disabled), note: document.querySelector('#settings .gfx-top small').textContent, look: A.env.quality };
    click('[data-gfx="counter=on"]'); click('[data-gfx="limit=60"]');
    const saved = JSON.parse(localStorage.getItem('aotd.prefs.v1'));
    out.counter = !!document.querySelector('#fps') && saved.fpsShow === true && saved.fpsLimit === 60;
    click('[data-gfx="reset=1"]'); out.reset = !document.querySelector('#fps') && document.querySelector('#settings [data-gfx="limit=0"]').classList.contains('on') && A.env.quality === out.look;
    A.closeModals(); A.panel('settings'); return out;
  });
  check('settings have a Graphics page, locked when the picture is fixed, with a counter and a limit that are saved', gx.presets.join() === 'Auto,Low,Medium,High,Ultra,Custom' && gx.rows.length === 8 && gx.locked && /^Fixed at /.test(gx.note) && gx.counter && gx.reset, JSON.stringify(gx));
  report.models.missing.push(...await ev(() => window.__ad.models.missing));
  check('every requested model loaded', report.models.missing.length === 0, JSON.stringify(report.models));
} catch (e) {
  report.errors.push('smoke: ' + (e.stack || e.message || e));
} finally {
  await browser.close();
  server.close();
}
for (const e of report.errors) console.log('ERROR', e);
if (report.errors.length || report.checks.some(c => !c.ok)) code = 1;
for (const w of report.warnings) console.log('WARN', w);
console.log(JSON.stringify({ modules: report.modules, models: report.models, net: report.net, errors: report.errors.length, warnings: report.warnings.length, failed: report.checks.filter(c => !c.ok).map(c => c.name), shots: report.shots.length }, null, 1));
process.exit(code);

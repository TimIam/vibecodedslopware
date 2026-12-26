#!/usr/bin/env node
// Round 3 UI gallery and checks for Aisle of the Damned: the first hour. Plays the real front-end flow with
// ?fullflow (automated runs otherwise skip it, see js/ui-events.js) and saves docs/art/r3-ui-*.png:
//   title -> server select -> character creation -> the opening fly-in -> story page -> handbook tips ->
//   toasts and the level-up card -> the Esc menu -> settings (shake / hit-pause sliders, key rebinding) ->
//   the handbook -> map zoom and pan -> nameplates clear of the HUD -> log out -> character list -> delete.
// Checks what a machine can check (each screen is reached, a taken name is refused, the opening holds the world
// and can be skipped, tips appear once and tick themselves off, a rebound key works and its old key does not,
// the sliders reach the effects, no nameplate touches a HUD frame, numbers are formatted, windows fade out) and
// that an automated run without ?fullflow still lands on character creation with none of this in the way.
// Exit code 1 on any page error, console error or failed check.
//
//   node aisle-of-the-damned/tools/ui-r3-shots.mjs [--out <dir>] [--only <part,part>] [--headed] [--gpu] [--hd]
//   parts: flow, intro, tips, toasts, menu, settings, handbook, map, plates, windows, chars, auto, hd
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
const part = name => !only || only.includes(name);
fs.mkdirSync(out, { recursive: true });

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root, or set NODE_PATH)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/`;
const FULL = base + '?fullflow&seed=11';
const errors = [], shots = [], checks = [];
const check = (name, ok, info) => { checks.push({ name, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', name, info ?? ''); if (!ok) errors.push('check: ' + name + ' ' + (info ?? '')); };
const gl = opt('gpu', false) ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: [...gl, '--mute-audio'] });
try {
  const viewport = opt('hd', false) ? { width: 1920, height: 1080 } : { width: 1280, height: 800 };
  const context = await browser.newContext({ viewport });
  await context.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  const page = await context.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 600)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const ev = (fn, a) => page.evaluate(fn, a);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async (name, clip) => { const f = path.join(out, `r3-ui-${name}.png`); await page.screenshot(clip ? { path: f, clip } : { path: f }); shots.push(f); console.log('shot', path.basename(f)); };
  const size = (w, h) => page.setViewportSize({ width: w, height: h });
  const menu = () => ev(() => window.__ad.ui.menu());
  const frames = async (n = 8, ms = 60) => { for (let i = 0; i < n; i++) { await ev(() => window.__ad.render()); await wait(ms); } };
  const quiet = () => ev(() => Promise.all(document.getAnimations().filter(a => a.effect?.target?.closest?.('.panel, .modal, #fe, .title-card, #tipcard, #levelcard, .toast') && isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished.catch(() => 0))));
  const boot = async (url = FULL) => {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
    await ev(() => document.fonts.ready);
  };
  const closeAll = () => ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); window.__ad.closeModals(); document.querySelector('#tooltip').classList.add('hidden'); });
  const hover = async sel => { const h = await page.$(sel); if (!h) return false; const b = await h.boundingBox(); if (!b) return false; await page.mouse.move(b.x + 3, b.y + b.height - 3); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await wait(250); return true; };
  // make a character through the real flow: title -> servers -> create -> enter. Leaves the opening running.
  const create = async ({ name = 'Marrow', cls = 'bouncer', race = 1, ruleset = 'pve' } = {}) => {
    if ((await menu()).screen === 'title') await page.click('.fe-menu [data-fe="play"]');
    if ((await menu()).screen === 'chars') await page.click('.fe-chars [data-fe="servers"]');
    await page.click(`.srv.${ruleset}`);
    await page.click('.fe-servers [data-fe="pick"]');
    if ((await menu()).screen === 'chars') await page.click('.cslot.empty');
    await page.click(`#races .card-opt:nth-child(${race})`);
    await page.click(`#classes .card-opt[data-cls="${cls}"]`);
    await page.fill('#cname', name);
    if (ruleset === 'pvp') await page.check('#pvp-ok');
  };
  const enterWorld = async () => { await page.click('#join'); await page.waitForFunction(() => window.__ad.G.mode === 'field' || window.__ad.G.mode === 'town', null, { timeout: 20000 }); };
  const skipIntro = async () => { await ev(() => window.__ad.ui.UI.Intro.skip()); await wait(900); await ev(() => window.__ad.closeModals()); };

  // ---------------------------------------------------------------- an automated run is left alone
  if (part('auto')) {
    await boot(base + '?seed=11');
    const a = await ev(() => ({ m: window.__ad.ui.menu(), form: !!document.querySelector('#races .card-opt')?.offsetParent, fe: !!document.querySelector('#fe'), tips: window.__ad.ui.tips().enabled, toasts: window.__ad.ui.toasts().enabled, auto: window.__ad.ui.UI.automated }));
    check('automated run lands on character creation, no menu flow', a.auto && !a.m.flow && a.m.screen === 'create' && a.form && !a.fe, JSON.stringify(a.m));
    check('automated run has tips and toasts off', !a.tips && !a.toasts);
    await page.click('#races .card-opt:nth-child(1)'); await page.click('#classes .card-opt[data-cls="butcher"]'); await page.fill('#cname', 'Robot');
    await enterWorld(); await wait(700);
    const b = await ev(() => ({ intro: window.__ad.ui.intro(), popup: !document.querySelector('#popup').classList.contains('hidden'), tip: window.__ad.ui.tips().current, cine: document.body.classList.contains('cine') }));
    check('automated run gets no opening, straight to the story page', !b.intro && !b.cine && b.popup && !b.tip, JSON.stringify(b));
    await ev(() => { localStorage.clear(); sessionStorage.clear(); });
  }

  // ---------------------------------------------------------------- the front end
  await boot();
  let m = await menu();
  check('a player starts on the title screen', m.flow && m.screen === 'title', JSON.stringify(m));
  if (part('flow')) {
    await quiet(); await shot('01-title');
    await page.keyboard.press('Enter'); await wait(500);        // Enter presses the big button
    m = await menu();
    check('Enter on the title goes to server select', m.screen === 'servers', m.screen);
    await page.waitForFunction(() => window.__ad.ui.menu().servers, null, { timeout: 8000 });
    await quiet();
    m = await menu();
    check('server select lists PvE and PvP servers with population', m.servers.some(s => s.ruleset === 'pve') && m.servers.some(s => s.ruleset === 'pvp') && m.servers.every(s => s.cap === 128 && s.pop >= 0), JSON.stringify(m.servers));
    await shot('02-servers');
    await page.keyboard.press('ArrowRight'); await wait(200);
    check('arrow keys move between server cards', (await menu()).ruleset === 'pvp');
    await shot('02-servers-pvp-keyboard');
    await page.keyboard.press('ArrowLeft'); await wait(150);
    await page.keyboard.press('Escape'); await wait(300);
    check('Esc goes back a screen', (await menu()).screen === 'title');
  }
  await create({ name: 'Marrow', cls: 'bouncer', race: 1 });
  m = await menu();
  check('no characters yet: server select leads straight to creation', m.screen === 'create', m.screen);
  if (part('flow')) { await quiet(); await shot('03-create'); }
  await enterWorld();
  // ---------------------------------------------------------------- the opening
  await wait(1700);
  let intro = await ev(() => window.__ad.ui.intro());
  check('a new character gets the opening', !!intro && await ev(() => document.body.classList.contains('cine')), JSON.stringify(intro));
  if (part('intro')) {
    const t0 = await ev(() => window.__ad.G.time);
    await page.waitForFunction(() => window.__ad.ui.intro()?.card === 0, null, { timeout: 6000 }); await wait(1300); await shot('04-intro-1-region');
    await page.waitForFunction(() => window.__ad.ui.intro()?.card === 1, null, { timeout: 8000 }); await wait(1300); await shot('04-intro-2-zone');
    await page.waitForFunction(() => window.__ad.ui.intro()?.card === 2, null, { timeout: 8000 }); await wait(1400); await shot('04-intro-3-hero');
    check('the world holds still during the opening', (await ev(() => window.__ad.G.time)) === t0);
    check('the story page waits for the opening', await ev(() => document.querySelector('#popup').classList.contains('hidden')));
    await page.waitForFunction(() => !window.__ad.ui.intro(), null, { timeout: 8000 });
    await wait(1100);
    check('the opening ends by itself and hands over to the story page', await ev(() => !document.body.classList.contains('cine') && !document.querySelector('#popup').classList.contains('hidden')));
    await shot('05-story-page');
    check('Enter turns the story page', await (async () => { await page.keyboard.press('Enter'); await wait(400); return ev(() => document.querySelector('#popup').classList.contains('hidden')); })());
  } else await skipIntro();

  // ---------------------------------------------------------------- handbook tips
  if (part('tips')) {
    await ev(() => window.__ad.closeModals());
    await page.waitForFunction(() => window.__ad.ui.tips().current === 'move', null, { timeout: 8000 });
    await frames(6); await quiet();
    await shot('06-tip-move');
    await shot('06-tip-move-crop', { x: 0, y: 380, width: 470, height: 420 });
    // walk: the tip ticks itself off
    await page.keyboard.down('d'); await wait(1800); await page.keyboard.up('d');
    await page.waitForFunction(() => window.__ad.ui.tips().seen.includes('move'), null, { timeout: 6000 });
    check('walking ticks the movement tip off', true);
    await wait(300); await shot('06-tip-done', { x: 0, y: 380, width: 470, height: 420 });
    // the next ones come when they matter: a quest giver in reach, then a monster, then loot
    const next = async (id, setup, ms = 9000) => { if (setup) await ev(setup); try { await page.waitForFunction(i => window.__ad.ui.tips().current === i, id, { timeout: ms }); return true; } catch { return false; } };
    check('a quest giver in reach brings the quest tip', await next('quest', () => { const A = window.__ad, g = A.G.interactables().find(i => /\[!\]/.test(i.label || '')); if (g) A.teleport({ x: g.x + 3, z: g.z + 2 }); }), await ev(() => JSON.stringify(window.__ad.ui.tips())));
    await frames(4); await shot('07-tip-quest');
    await page.click('#tipcard .tc-ok'); await wait(400);
    check('"Got it" dismisses a tip and it is remembered', await ev(() => window.__ad.ui.tips().seen.includes('quest') && JSON.parse(localStorage.getItem('aotd.tips.v1')).quest === 1));
    check('a monster in reach brings the targeting tip', await next('target', () => { const A = window.__ad, e = A.G.world.ents.filter(x => x.kind === 'monster' && x.alive && !x.grubb).sort((a, b) => a.level - b.level)[0]; A.teleport({ x: e.x + 9, z: e.z + 2 }); }));
    await frames(4); await shot('07-tip-target');
    await ev(() => window.__ad.attackNearest());
    check('taking a target moves on to the skills tip', await next('skills', null, 12000), await ev(() => JSON.stringify(window.__ad.ui.tips())));
    await frames(4); await shot('07-tip-skills');
    // fight it out (real time), then loot
    for (let i = 0; i < 40; i++) { const done = await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) return true; for (let k = 0; k < 6; k++) A.cast(k); A.heal(); return false; }); if (done) break; await wait(400); }
    check('a drop on the ground brings the loot tip', await next('loot', () => { const A = window.__ad, G = A.G; if (!G.ground.length) { for (const e of G.world.ents.filter(x => x.kind === 'monster' && x.alive && !x.grubb && Math.hypot(x.x - G.hero.x, x.z - G.hero.z) < 30).slice(0, 3)) A.hit(e.id, 1e6); } }, 14000), await ev(() => JSON.stringify({ t: window.__ad.ui.tips(), g: window.__ad.G.ground.length })));
    await frames(4); await shot('07-tip-loot');
    await ev(() => { const A = window.__ad, G = A.G; for (const g of [...G.ground]) { A.teleport({ x: g.x, z: g.z }); G.pickup?.(g.id); } });
    check('with something in the bag, the Bag of Saving tip explains the six locks', await next('bag', () => { const A = window.__ad; if (!A.state().bag.used) A.give('bat_wings', 3); }, 14000), await ev(() => JSON.stringify(window.__ad.ui.tips())));
    await frames(4); await shot('07-tip-bag');
    await ev(() => window.__ad.protect(0)); await wait(700);
    check('locking a slot ticks the bag tip off', await ev(() => window.__ad.ui.tips().seen.includes('bag')));
  }

  // from here on the tips are in the way of what is being shown: off, as the settings switch does it
  await ev(() => { const A = window.__ad; A.ui.prefs.set('tips', false); A.closeModals(); A.heal(); });
  const TOP = { x: 330, y: 0, width: 620, height: 330 };

  // ---------------------------------------------------------------- toasts and the level-up card
  if (part('toasts')) {
    // in a fight these wait as cards at the left (js/ui-cards.js, tools/cards.test.mjs): here they are wanted as toasts
    const calm = async () => { await ev(() => { window.__ad.G.hero.lastCombatAt = -999; }); await page.waitForFunction(() => { window.__ad.G.hero.lastCombatAt = -999; return !window.__ad.ui.UI.Cards.holding(); }, null, { timeout: 8000 }); };
    await closeAll(); await calm();
    // a kill quest from whoever offers one here
    const q = await ev(async () => {
      const A = window.__ad, G = A.G, Q = await import('./js/quests.js');
      for (const it of G.interactables().filter(i => i.npc)) { for (const o of G.npcBoard(it.npc).offers) { const ob = Q.objectiveOf(o); if (ob.type === 'kill' && !ob.bounty) { A.teleport({ x: it.x + 2, z: it.z + 2 }); return { id: o.id, npc: it.npc, mon: ob.target, n: ob.n, title: o.title, at: [it.x, it.z] }; } } }
      return null;
    });
    check('found a kill quest to play through', !!q, JSON.stringify(q));
    if (q) {
      await ev(id => window.__ad.accept(id), q.id); await wait(500);
      let t = await ev(() => [...document.querySelectorAll('#toasts .toast')].map(e => e.textContent));
      check('accepting a quest raises a toast', t.some(x => /Quest accepted/.test(x) && x.includes(q.title)), JSON.stringify(t));
      await frames(3); await shot('08-toast-quest-accepted', TOP);
      for (let round = 0; round < 8; round++) {
        const done = await ev(o => { const A = window.__ad, G = A.G; for (const m of G.world.ents.filter(e => e.alive && e.monId === o.mon)) A.hit(m.id, 1e6); A.step(300); return G.questLog().quests.find(x => x.quest.id === o.id)?.done; }, q);
        if (done) break;
        await ev(() => { const A = window.__ad; A.teleport({ x: 50, z: -50 }); A.heal(); A.step(50000); A.heal(); A.closeModals(); });
      }
      await ev(() => { const A = window.__ad; A.heal(); A.closeModals(); });
      await ev(o => window.__ad.teleport({ x: o.at[0] + 2, z: o.at[1] + 2 }), q); await wait(700);
      t = await ev(() => [...document.querySelectorAll('#toasts .toast, #cards .cq')].map(e => e.textContent));
      check('finishing the objective raises a toast, or a card while the fight lasts', t.some(x => /Objective complete/.test(x)), JSON.stringify(t));
      await wait(5200); await calm();
      await ev(o => window.__ad.turnIn(o.id, o.npc), q); await wait(500);
      t = await ev(() => [...document.querySelectorAll('#toasts .toast')].map(e => e.textContent));
      check('handing a quest in raises "Quest complete" with what it paid', t.some(x => /Quest complete/.test(x) && /gold/.test(x)), JSON.stringify(t));
      await frames(3); await shot('08-toast-quest-complete', TOP);
      await wait(6200);
      check('toasts leave by themselves', await ev(() => document.querySelectorAll('#toasts .toast').length === 0));
    }
    // level 2 -> 3: a new skill. The debug setter is not a level-up; changing the level the way a kill does is.
    await ev(() => { window.__ad.setLevel(2); }); await wait(700); await calm();
    await ev(() => { const G = window.__ad.G; G.char.level = 3; G.rebuildHero(); }); await wait(700);
    let lc = await ev(() => ({ s: window.__ad.ui.toasts(), text: document.querySelector('#levelcard').textContent, fresh: document.querySelectorAll('#skillbar .slot.fresh').length, toasts: [...document.querySelectorAll('#toasts .toast')].map(e => e.textContent) }));
    check('a level-up raises the card with the new skill and what grew', lc.s.card && /Level 3/.test(lc.text) && /New skill/.test(lc.text) && /Health/.test(lc.text), lc.text.slice(0, 200));
    check('the new skill is announced and its slot glints', lc.toasts.some(x => /New ability/.test(x)) && lc.fresh === 1, JSON.stringify(lc.toasts));
    await quiet(); await frames(3); await shot('09-levelup-skill');
    await page.click('#levelcard'); await wait(500);
    check('a click dismisses the level card', !(await ev(() => window.__ad.ui.toasts().card)));
    await ev(() => { window.__ad.setLevel(4); }); await wait(700); await calm();
    await ev(() => { const G = window.__ad.G; G.char.level = 5; G.rebuildHero(); }); await wait(700);
    lc = await ev(() => document.querySelector('#levelcard').textContent);
    check('level 5 says which dungeon opens', /Root Cellar/.test(lc), lc.slice(0, 240));
    await quiet(); await frames(3); await shot('09-levelup-opens');
    await page.click('#levelcard'); await wait(6500);
  }

  // ---------------------------------------------------------------- the Esc menu
  if (part('menu')) {
    await closeAll(); await ev(() => { window.__ad.G.target = null; });
    await page.keyboard.press('Escape'); await wait(350);
    check('Esc with nothing open brings up the game menu', (await menu()).sys);
    await quiet(); await shot('10-game-menu');
    await page.keyboard.press('ArrowDown'); await wait(120);
    check('arrow keys walk the game menu', await ev(() => document.activeElement?.dataset?.sys === 'settings'), await ev(() => document.activeElement?.outerHTML?.slice(0, 80)));
    await shot('10-game-menu-keyboard', { x: 420, y: 180, width: 440, height: 440 });
    await page.keyboard.press('1'); await wait(100);
    check('skills do not fire behind the game menu', await ev(() => window.__ad.ui.menu().sys));
    await page.keyboard.press('Escape'); await wait(300);
    check('Esc resumes', !(await menu()).sys);
    await page.keyboard.press('Escape'); await wait(300);
    await page.click('#sysmenu [data-sys="settings"]'); await wait(350);
    check('Settings opens from the game menu', await ev(() => 'settings' in window.__ad.ui.windows() && !window.__ad.ui.menu().sys));
  }

  // ---------------------------------------------------------------- settings: feel sliders, key bindings
  if (part('settings')) {
    await ev(() => { window.__ad.ui.UI.Settings.show('general'); window.__ad.panel('settings'); }); await wait(300); await quiet();
    await shot('11-settings');
    const setSlider = (k, v) => ev(([k, v]) => { const s = document.querySelector(`#settings input[data-k="${k}"]`); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
    await setSlider('shakeAmt', 40); await setSlider('hitstop', 0);
    let feel = await ev(() => window.__ad.fxFeel({}));
    check('the shake and hit-pause sliders reach the effects', Math.abs(feel.shake - 0.4) < 1e-6 && feel.hitstop === 0, JSON.stringify(feel));
    check('...and are saved', await ev(() => { const p = JSON.parse(localStorage.getItem('aotd.prefs.v1')); return p.shakeAmt === 0.4 && p.hitstop === 0; }));
    await setSlider('shakeAmt', 100); await setSlider('hitstop', 100);
    feel = await ev(() => window.__ad.fxFeel({}));
    check('100% is the tuned strength', feel.shake === 1 && feel.hitstop === 1, JSON.stringify(feel));
    // keys
    await page.click('#settings [data-tab="keys"]'); await wait(250);
    await shot('11-settings-keys');
    await page.click('#settings [data-kb="bag:0"]'); await wait(150);
    check('a key button waits for a key', await ev(() => document.querySelector('#settings [data-kb="bag:0"]').classList.contains('listening')));
    await shot('11-settings-keys-listening');
    await page.keyboard.press('g'); await wait(250);
    let kr = await ev(() => window.__ad.ui.keys());
    check('the key is rebound and saved', kr.binds.bag[0] === 'g' && /"bag"/.test(await ev(() => localStorage.getItem('aotd.keys.v1'))), JSON.stringify(kr.binds.bag));
    check('rebinding did not act on the game (the window is still open)', await ev(() => 'settings' in window.__ad.ui.windows()));
    // a conflict: C belongs to Character; give it to Bag
    await page.click('#settings [data-kb="bag:1"]'); await page.keyboard.press('c'); await wait(250);
    kr = await ev(() => window.__ad.ui.keys());
    const note = await ev(() => document.querySelector('#settings .kb-note').textContent);
    check('a key in use is taken from the other action, and the window says so', kr.binds.bag.includes('c') && !kr.binds.char.includes('c') && kr.dupes === 0 && /Character/.test(note), note);
    await shot('11-settings-keys-conflict');
    await page.click('#settings [data-kb="char:0"]'); await page.keyboard.press('Escape'); await wait(200);
    check('Esc cancels a rebind without closing the window', await ev(() => 'settings' in window.__ad.ui.windows() && !document.querySelector('#settings .listening')));
    await page.click('#settings [data-kb="char:0"]'); await page.keyboard.press('Enter'); await wait(200);
    check('reserved keys are refused', await ev(() => !window.__ad.ui.keys().binds.char.includes('enter') && /kept for/.test(document.querySelector('#settings .kb-note').textContent)), await ev(() => document.querySelector('#settings .kb-note').textContent));
    await closeAll();
    await page.keyboard.press('g'); await wait(250);
    check('the new key opens the bag', await ev(() => 'bag' in window.__ad.ui.windows()));
    check('the keycap on the micro menu follows', await ev(() => document.querySelector('#menubar [data-panel="bag"] kbd').textContent === 'G'));
    await page.keyboard.press('g'); await wait(250);
    await page.keyboard.press('b'); await wait(250);
    check('the old key does nothing', await ev(() => !('bag' in window.__ad.ui.windows())));
    await page.keyboard.press('c'); await wait(250);
    check('the taken key now opens the bag, not the character sheet', await ev(() => { const w = window.__ad.ui.windows(); return 'bag' in w && !('char' in w); }));
    await closeAll();
    // movement follows the table too
    await ev(() => window.__ad.ui.UI.Keys.set('up', 0, 't')); const z0 = (await ev(() => window.__ad.state())).hero;
    await page.keyboard.down('t'); await wait(900); await page.keyboard.up('t');
    const z1 = (await ev(() => window.__ad.state())).hero;
    check('a rebound walk key walks', Math.hypot(z1.x - z0.x, z1.z - z0.z) > 1.5, `${z0.x},${z0.z} -> ${z1.x},${z1.z}`);
    await ev(() => { window.__ad.ui.UI.Settings.show('keys'); window.__ad.panel('settings'); }); await wait(250);
    await page.click('#settings [data-act="keys"]'); await wait(250);
    kr = await ev(() => window.__ad.ui.keys());
    check('Reset keys puts everything back', kr.isDefault && kr.binds.bag[0] === 'b' && kr.binds.char[0] === 'c', JSON.stringify(kr.binds.bag));
    await ev(() => window.__ad.ui.UI.Settings.show('general')); await closeAll();
  }

  // ---------------------------------------------------------------- the handbook
  if (part('handbook')) {
    await page.keyboard.press('h'); await wait(350); await quiet();
    const hb = await ev(() => ({ open: 'help' in window.__ad.ui.windows(), title: document.querySelector('#panel-help h3').textContent, tips: document.querySelectorAll('#panel-help .cx-tip').length, seen: document.querySelectorAll('#panel-help .cx-tip.seen').length }));
    check('H opens the handbook with every tip, seen ones marked', hb.open && hb.title === 'Handbook' && hb.tips === 21 && hb.seen >= (part('tips') ? 5 : 0), JSON.stringify(hb));
    await shot('12-handbook');
    await page.click('#panel-help [data-cx="keys"]'); await wait(200); await shot('12-handbook-keys');
    await page.click('#panel-help [data-cx="rules"]'); await wait(200); await shot('12-handbook-rules');
    await page.click('#panel-help [data-cx="tips"]'); await wait(150);
    await closeAll();
  }

  // ---------------------------------------------------------------- map: zoom and pan
  if (part('map')) {
    await ev(() => window.__ad.panel('map')); await page.mouse.move(1240, 400); await wait(900); await quiet();
    const box = await (await page.$('#worldmap .mapwrap')).boundingBox();
    const cx = box.x + box.width * 0.42, cy = box.y + box.height * 0.5;
    await page.mouse.move(cx, cy); await page.mouse.wheel(0, -300); await wait(200); await page.mouse.wheel(0, -300); await wait(200); await page.mouse.wheel(0, -300); await wait(500);
    let v = await ev(() => window.__ad.ui.UI.Map.view());
    check('the wheel zooms the map', v.k > 1.8, JSON.stringify(v));
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 140, cy - 60, { steps: 6 }); await page.mouse.up(); await wait(300);
    const v2 = await ev(() => window.__ad.ui.UI.Map.view());
    const mapScale = box.width / v.w;
    check('dragging pans it', Math.abs((v2.x - v.x) * mapScale + 140) < 3 && Math.abs((v2.y - v.y) * mapScale + 60) < 3 && v2.k === v.k, `${JSON.stringify(v)} -> ${JSON.stringify(v2)}`);
    check('a drag is not a travel click (the map is still open)', await ev(() => 'map' in window.__ad.ui.windows()));
    await page.mouse.move(box.x + box.width - 60, box.y + box.height - 60); await wait(300);
    await shot('13-map-zoomed');
    await ev(() => window.__ad.ui.UI.Map.zoomTo(3.2, [0.5, 0.5])); await wait(500);
    await shot('13-map-zoomed-max', { x: Math.round(box.x), y: Math.round(box.y), width: Math.round(box.width), height: Math.round(box.height) });
    await page.click('#worldmap .mc-home'); await wait(300);
    check('1:1 shows the whole map again', (await ev(() => window.__ad.ui.UI.Map.view())).k === 1);
    check('map labels still do not overlap', await ev(() => { const r = window.__ad.ui.map(); return r.overlaps === 0 && r.onNodes === 0; }));
    await closeAll();
  }

  // ---------------------------------------------------------------- nameplates stay off the HUD
  if (part('plates')) {
    await ev(async () => {
      const A = window.__ad, G = A.G, F = await import('./js/fight.js'), W = await import('./js/world.js');
      A.setLevel(12); A.teleport('field', { zone: 'middling_wood', from: 'town' });
      const h = G.hero, w = G.world;
      for (const e of w.ents) if (e.kind === 'monster' && !e.grubb && Math.hypot(e.x - h.x, e.z - h.z) < 45) e.despawn = true;
      const defs = W.MONSTERS.filter(m => m.rank !== 'boss').slice(0, 30);
      // a grid over the whole view, so there is a monster under every frame of the HUD
      let k = 0; const made = [];
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { if (Math.abs(i) < 1 && Math.abs(j) < 1) continue; const m = F.makeMonster(w, defs[k++ % defs.length], { x: h.x + i * 3.1 + (j % 2) * 0.8, z: h.z + j * 3.1, level: 11 }); m.hp *= 0.6 + 0.4 * ((i * 7 + j * 3 + 20) % 5) / 5; made.push(m.id); }
      window.__grid = made; A.invite(); A.invite(G.others[1]);
      A.freeze(true); A.ui.prefs.set('plates', 'all'); A.render(); A.render();
    });
    await wait(3600);
    // target the monster nearest the top-centre frame, so the target frame is up too
    await ev(() => { const A = window.__ad, G = A.G; let best = null, bd = 1e9; for (const id of window.__grid) { const e = G.world.byId(id); const [sx, sy] = A.project(e.x, 1, e.z); const d = Math.hypot(sx - innerWidth / 2, sy - 120); if (d < bd) { bd = d; best = e; } } G.target = best; });
    await frames(14);
    let pl = await ev(() => window.__ad.ui.plates());
    check('no nameplate touches a HUD frame (every plate on, monsters under every frame)', pl.hudHits === 0 && pl.plates > 20 && pl.hudBoxes >= 8, JSON.stringify(pl));
    check('...and they still do not overlap each other', pl.collisions === 0, JSON.stringify(pl.pairs));
    await shot('14-plates-hud');
    await ev(() => window.__ad.ui.prefs.set('plates', 'smart')); await frames(14);
    pl = await ev(() => window.__ad.ui.plates());
    check('same in the default "smart" mode', pl.hudHits === 0 && pl.collisions === 0, JSON.stringify(pl));
    await shot('14-plates-hud-smart');
    await ev(() => { const A = window.__ad; for (const id of window.__grid) { const e = A.G.world.byId(id); if (e) e.despawn = true; } A.G.target = null; A.freeze(false); });
    await wait(300);
  }

  // ---------------------------------------------------------------- every window at 1280x800: nothing off screen, numbers formatted, a fade on the way out
  if (part('windows')) {
    await closeAll();
    await ev(async () => {
      const A = window.__ad, G = A.G; A.setLevel(14); A.heal(); A.freeze(true); A.give('gold', 123456);
      const I = await import('./js/items.js');
      const mk = (rarity, base, level = 14) => { try { return I.makeItem(G.r, { base, level, rarity, profile: G.char.cls }); } catch { return null; } };
      for (const [r, b] of [['rare', 'plate_chest'], ['epic', 'plate_shoulders'], ['uncommon', 'mace'], ['legendary', 'ring']]) { const it = mk(r, b); if (it) A.give(it); }
      A.give('bat_wings', 12); A.give('slime_jelly', 6); G.learnSecondary('herbalism'); G.choosePrimary('armorsmith');
    });
    await wait(400);
    const fmt = await ev(() => ({ purse: document.querySelector('#gold').textContent, tip: document.querySelector('.register').dataset.tip, UI: [window.__ad.ui.UI.short(1234), window.__ad.ui.UI.short(987654), window.__ad.ui.UI.num(1234567), window.__ad.ui.UI.pair(15000, 20400)] }));
    check('big numbers are compact, with the exact figure on hover', /^123k\s?g$/.test(fmt.purse) && /123,5\d\d gold/.test(fmt.tip) && fmt.UI.join('|') === '1.2k|987k|1,234,567|15k / 20.4k', JSON.stringify(fmt));
    const sets = [['bag-char', ['bag', 'char']], ['quests-craft', ['quests', 'craft']], ['party-ledger', ['party', 'ledger']]];
    for (const [name, list] of sets) {
      await closeAll(); await ev(l => { for (const p of l) window.__ad.panel(p); }, list); await wait(450); await quiet();
      const w = await ev(() => window.__ad.ui.windows());
      check(`${list.join(' + ')}: wholly on screen`, list.every(p => w[p] && w[p].x >= 0 && w[p].y >= 0 && w[p].x + w[p].w <= viewport.width && w[p].y + w[p].h <= viewport.height), JSON.stringify(w));
      await frames(6, 120); await shot('15-windows-' + name);
    }
    // closing: the class goes at once (the code sees it closed), the window fades
    await closeAll(); await ev(() => window.__ad.panel('bag')); await wait(400); await quiet();
    const fade = await ev(async () => {
      const p = document.querySelector('#panel-bag'); window.__ad.panel('bag', false);
      const hidden = p.classList.contains('hidden'), at0 = getComputedStyle(p).display, tr = getComputedStyle(p).transitionProperty;
      let ms = 0; while (getComputedStyle(p).display !== 'none' && ms < 4000) { await new Promise(r => requestAnimationFrame(r)); ms += 16; }   // (software GL frames are slow: wait for it, do not time it)
      return { hidden, at0, tr, end: getComputedStyle(p).display };
    });
    check('a closed window fades out instead of vanishing', fade.hidden && fade.at0 !== 'none' && /display/.test(fade.tr) && fade.end === 'none', JSON.stringify(fade));
    // Tab with no enemy in reach walks the front window; the ring shows where
    await ev(() => { const A = window.__ad; A.teleport('town'); A.panel('craft'); }); await wait(700); await quiet();
    await page.keyboard.press('Tab'); await wait(150); await page.keyboard.press('Tab'); await wait(150);
    const foc = await ev(() => { const a = document.activeElement; return { inPanel: !!a?.closest?.('#panel-craft'), ring: a ? getComputedStyle(a).outlineStyle : '' }; });
    check('Tab walks the front window when no enemy is in reach, with a visible focus ring', foc.inPanel && foc.ring === 'solid', JSON.stringify(foc));
    await frames(4, 100); await shot('15-windows-focus-ring');
    await closeAll();
    // your store: the build palette, a shelf, the job board (and its tips, with tips back on)
    await ev(() => { const A = window.__ad; A.teleport('shop'); A.panel('fixture'); A.panel('hire'); }); await wait(900); await quiet();
    await frames(6, 120); await shot('15-windows-store');
    await closeAll();
    // the pawnbroker with the bag beside him, a townsperson's work, a neighbour's shop
    await ev(() => { const A = window.__ad; A.teleport('town'); const v = A.interactables().find(i => i.kind === 'vendor'); A.teleport({ x: v.x, z: v.z }); A.interact(v.id); }); await wait(900); await quiet();
    await frames(6, 120); await shot('15-windows-vendor');
    await closeAll();
    await ev(() => { const A = window.__ad, n = A.interactables().find(i => i.npc && /\[!\]/.test(i.label || '')) || A.interactables().find(i => i.npc); if (n) { A.teleport({ x: n.x + 1, z: n.z + 1 }); A.talk(n.npc); } A.panel('quests'); }); await wait(700); await quiet();
    await frames(6, 120); await shot('15-windows-npc-quests');
    await closeAll();
    await ev(() => { window.__ad.teleport('visit'); }); await wait(900); await quiet(); await frames(6, 120); await shot('15-windows-visit');
    await closeAll(); await ev(() => { window.__ad.teleport('shop'); }); await wait(600);
    await ev(() => { const A = window.__ad; A.ui.prefs.set('tips', true); A.ui.UI.Tips.force('stock'); }); await wait(500); await frames(4, 100);
    await shot('15-store-tip');
    await ev(() => { const A = window.__ad; A.ui.UI.Tips.dismiss(); A.ui.prefs.set('tips', false); A.teleport('town'); A.freeze(false); });
    await wait(400);
  }

  // ---------------------------------------------------------------- 1920x1080
  if (part('hd')) {
    await closeAll(); await size(1920, 1080); await wait(500);
    await ev(() => { const A = window.__ad; A.teleport('field', { zone: 'furrowfield' }); A.heal(); A.freeze(true); }); await wait(3600);
    await ev(() => { const A = window.__ad, G = A.G; A.ui.prefs.set('tips', true); A.ui.UI.Tips.force('gear'); A.ui.UI.Toasts.toast({ kind: 'questdone', title: 'Quest complete', text: 'Weevils in the Rye', sub: '+1.2k gold, 3 Flour Sacks, +340 XP' }); A.attackNearest(); });
    await frames(10, 120); await quiet();
    await shot('16-hd-hud');
    await ev(() => { const A = window.__ad, G = A.G; A.ui.UI.Tips.dismiss(); A.ui.prefs.set('tips', false); G.target = null; A.setLevel(9); });
    await wait(700); await ev(() => { const G = window.__ad.G; G.char.level = 10; G.rebuildHero(); }); await wait(900); await quiet(); await frames(4, 100);
    await shot('16-hd-levelup');
    await page.click('#levelcard'); await wait(400);
    await page.keyboard.press('Escape'); await wait(200); if (!(await menu()).sys) { await page.keyboard.press('Escape'); await wait(300); }
    await quiet(); await shot('16-hd-game-menu');
    await page.click('#sysmenu [data-sys="keys"]'); await wait(400); await quiet(); await shot('16-hd-settings-keys');
    await ev(() => window.__ad.ui.UI.Settings.show('general')); await wait(200); await shot('16-hd-settings');
    await closeAll(); await ev(() => window.__ad.panel('help')); await wait(400); await quiet(); await shot('16-hd-handbook');
    await closeAll(); await ev(() => { const A = window.__ad; A.panel('map'); }); await wait(900); await ev(() => window.__ad.ui.UI.Map.zoomTo(2, [0.35, 0.45])); await page.mouse.move(1800, 900); await wait(600);
    await shot('16-hd-map-zoomed');
    await closeAll(); await ev(() => window.__ad.freeze(false)); await page.setViewportSize(viewport); await wait(400);
  }

  // ---------------------------------------------------------------- log out, the character list, a second character, delete
  if (part('chars')) {
    await closeAll(); await ev(() => { const A = window.__ad; A.heal(); A.teleport('town'); A.G.target = null; }); await wait(6000);   // out of combat
    await page.keyboard.press('Escape'); await wait(300); if (!(await menu()).sys) { await page.keyboard.press('Escape'); await wait(300); }
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 30000 }), page.click('#sysmenu [data-sys="logout"]')]);
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 }); await ev(() => document.fonts.ready); await wait(600);
    m = await menu();
    check('Log out saves and comes back to the character list', m.screen === 'chars' && m.characters.includes('Marrow') && m.selected === 'Marrow', JSON.stringify(m));
    const card = await ev(() => document.querySelector('.cslot.has')?.innerText.replace(/\s+/g, ' '));
    check('the character card shows level, class, where it is and its gold', /Marrow/.test(card) && /Level \d+ Hearthfolk Bouncer/i.test(card) && /Brindlemarket/.test(card) && /\d/.test(card), card);
    await quiet(); await shot('17-characters');
    // a second character: the name in use is refused
    await page.click('.cslot.empty'); await wait(400);
    await page.click('#races .card-opt:nth-child(5)'); await page.click('#classes .card-opt[data-cls="mender"]'); await page.fill('#cname', 'marrow'); await wait(200);
    check('a name already in use is refused, and says why', await page.isDisabled('#join') && /already have/.test(await page.textContent('#join-status')), await page.textContent('#join-status'));
    await shot('17-create-name-taken');
    await page.fill('#cname', 'Pip');
    check('a free name is accepted', !(await page.isDisabled('#join')));
    await enterWorld(); await wait(1500);
    check('the second character gets its own opening', !!(await ev(() => window.__ad.ui.intro())));
    await page.keyboard.press('Escape'); await wait(1000);
    check('Esc skips the opening', !(await ev(() => window.__ad.ui.intro())) && !(await ev(() => document.body.classList.contains('cine'))));
    await ev(() => window.__ad.closeModals()); await wait(5200);
    await page.keyboard.press('Escape'); await wait(300); if (!(await menu()).sys) { await page.keyboard.press('Escape'); await wait(300); }
    await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 30000 }), page.click('#sysmenu [data-sys="logout"]')]);
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 }); await ev(() => document.fonts.ready); await wait(600);
    m = await menu();
    check('both characters are listed, the one just played first', m.screen === 'chars' && m.characters.join() === 'Pip,Marrow', JSON.stringify(m.characters));
    await page.keyboard.press('ArrowRight'); await wait(200);
    await quiet(); await shot('17-characters-two');
    // delete, with a confirm that starts on Cancel
    await page.click('.cslot[data-name="Pip"] .cdel'); await wait(400); await quiet();
    check('Delete asks first', await ev(() => !document.querySelector('#confirm').classList.contains('hidden') && /Delete Pip/.test(document.querySelector('#confirm-title').textContent) && document.querySelector('#confirm-yes').textContent === 'Delete'));
    await shot('17-delete-confirm');
    await page.keyboard.press('Escape'); await wait(300);
    check('Esc cancels the delete', (await menu()).characters.includes('Pip') && await ev(() => document.querySelector('#confirm').classList.contains('hidden')));
    await page.click('.cslot[data-name="Pip"] .cdel'); await wait(300); await page.click('#confirm-yes'); await wait(400);
    m = await menu();
    check('confirming deletes the character and its save', m.characters.join() === 'Marrow' && !/Pip/.test(await ev(() => localStorage.getItem('aotd.save.v1'))), JSON.stringify(m.characters));
    // four is the most a server type holds
    const cap = await ev(() => { const all = JSON.parse(localStorage.getItem('aotd.save.v1')); for (const n of ['Aa', 'Bb', 'Cc']) all[n] = { ...all.Marrow, name: n }; localStorage.setItem('aotd.save.v1', JSON.stringify(all)); const M = window.__ad.ui.UI.Menu; M.go('chars'); return { n: M.characters('pve').length, empty: document.querySelectorAll('.cslot.empty').length, err: M.nameError('Zed', 'pve'), pvp: M.nameError('Zed', 'pvp') }; });
    check('four characters fill a server type; a fifth is refused there, not on the other', cap.n === 4 && cap.empty === 0 && /4 characters/.test(cap.err) && cap.pvp === '', JSON.stringify(cap));
    await quiet(); await shot('17-characters-full');
    await ev(() => { const all = JSON.parse(localStorage.getItem('aotd.save.v1')); for (const n of ['Aa', 'Bb', 'Cc']) delete all[n]; localStorage.setItem('aotd.save.v1', JSON.stringify(all)); window.__ad.ui.UI.Menu.go('title'); });
    await wait(400); await quiet();
    check('the title offers to continue as the last character', /Continue/.test(await page.textContent('.fe-menu')) && /Marrow/.test(await page.textContent('.fe-menu')));
    await shot('18-title-continue');
    const savedGold = await ev(() => JSON.parse(localStorage.getItem('aotd.save.v1')).Marrow.gold);
    await ev(() => { window.__originalServerList = window.__ad.net._net().serverList; });
    // the server list with a live backend (mocked here: this machine runs the local world)
    await ev(() => { const net = window.__ad.net._net(); window.__mode = net.mode; net.mode = 'online'; net.serverList = async () => ({ servers: [{ name: 'PvE-1', ruleset: 'pve', num: 1, population: 128, capacity: 128 }, { name: 'PvE-2', ruleset: 'pve', num: 2, population: 97, capacity: 128 }, { name: 'PvE-3', ruleset: 'pve', num: 3, population: 14, capacity: 128 }, { name: 'PvP-1', ruleset: 'pvp', num: 1, population: 61, capacity: 128 }] }); window.__ad.ui.UI.Menu.go('servers'); });
    await page.waitForFunction(() => window.__ad.ui.menu().live, null, { timeout: 8000 }); await wait(700); await quiet();
    m = await menu();
    check('with a backend the list is live and you join the first server with room', m.live && await ev(() => document.querySelector('.srv.pve .srv-row.join b').textContent === 'PvE-2' && document.querySelector('.srv.pve .srv-row.full b').textContent === 'PvE-1'));
    await shot('18-servers-live-mock');
    await size(1920, 1080); await wait(500); await shot('18-hd-servers-live-mock');
    await ev(() => window.__ad.ui.UI.Menu.go('chars')); await wait(400); await quiet(); await shot('18-hd-characters');
    await ev(() => window.__ad.ui.UI.Menu.go('title')); await wait(400); await quiet(); await shot('18-hd-title');
    await page.setViewportSize(viewport);
    // Restore local authority before loading a real save.
    await ev(() => { const net = window.__ad.net._net(); net.mode = window.__mode; net.serverList = window.__originalServerList; });
    // Continue enters the world with no opening and no story page (it has been there before)
    await page.click('.fe-menu [data-fe="continue"]');
    await page.waitForFunction(() => ['field', 'town'].includes(window.__ad.G.mode), null, { timeout: 20000 }); await wait(1500);
    const back = await ev(() => ({ s: window.__ad.state(), intro: window.__ad.ui.intro(), popup: !document.querySelector('#popup').classList.contains('hidden') }));
    check('Continue puts the character back where it logged out, without the opening', back.s.mode === 'town' && back.s.hero.cls === 'bouncer' && back.s.gold === savedGold && !back.intro && !back.popup, JSON.stringify({ mode: back.s.mode, gold: back.s.gold, savedGold, lvl: back.s.hero.level, intro: !!back.intro, popup: back.popup }));
  }
  console.log(JSON.stringify(await ev(() => ({ tips: window.__ad.ui.tips(), menu: window.__ad.ui.menu() }))));
} catch (e) {
  errors.push('ui-r3-shots: ' + (e.stack || e.message || e));
} finally {
  await browser.close();
  server.close();
}
for (const e of errors) console.log('ERROR', e);
console.log(JSON.stringify({ shots: shots.length, checks: checks.length, failed: checks.filter(c => !c.ok).length, errors: errors.length }));
process.exit(errors.length ? 1 : 0);

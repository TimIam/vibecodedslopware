#!/usr/bin/env node
// Round 2 UI gallery and checks for Aisle of the Damned. Drives the game through window.__ad and saves
// docs/art/r2-ui-*.png at 1280x800 and 1920x1080: nameplate declutter, buff/debuff rows, live portraits,
// draggable windows, chat and slash commands, compare tooltips, the world map, settings, the zone fade.
// Also checks what can be checked by machine (no overlapping nameplates or map labels, window positions
// survive a reload, slash commands answer, auras list crowd control with its DR state). Exit code 1 on any
// page error, console error or failed check.
//
//   node aisle-of-the-damned/tools/ui-r2-shots.mjs [--out <dir>] [--only <name,name>] [--headed] [--gpu]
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
fs.mkdirSync(out, { recursive: true });

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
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
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/`;
const errors = [], shots = [], checks = [];
const check = (name, ok, info) => { checks.push({ name, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', name, info ?? ''); if (!ok) errors.push('check: ' + name + ' ' + (info ?? '')); };
const gl = opt('gpu', false) ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: [...gl, '--mute-audio'] });
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 600)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  const ev = (fn, a) => page.evaluate(fn, a);
  const settle = async (ms = 500) => { await ev(() => window.__ad.render()); await page.waitForTimeout(ms); };
  const shot = async name => { if (only && !only.includes(name)) return; const f = path.join(out, `r2-ui-${name}.png`); await page.screenshot({ path: f }); shots.push(f); console.log('shot', path.basename(f)); };
  const size = (w, h) => page.setViewportSize({ width: w, height: h });
  const closeAll = () => ev(() => { document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden')); window.__ad.closeModals(); document.querySelector('#tooltip').classList.add('hidden'); });
  const away = () => page.mouse.move(640, 330);
  const hover = async sel => { const h = await page.$(sel); if (!h) return false; const b = await h.boundingBox(); if (!b) return false; await page.mouse.move(b.x + 3, b.y + b.height - 3); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(250); return true; };
  // let the live portraits catch up (software GL renders them a few times a second)
  const portraits = async (ms = 1600) => { for (let t = 0; t < ms; t += 200) { await ev(() => window.__ad.render()); await page.waitForTimeout(200); } };

  const start = async (cls = 'bouncer', race = 1, name = 'Marrow') => {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
    await page.evaluate(() => document.fonts.ready);
    await page.click(`#races .card-opt:nth-child(${race})`);
    await page.click(`#classes .card-opt[data-cls="${cls}"]`);
    await page.fill('#cname', name);
  };

  // ---------------------------------------------------------------- loading screen (forced on: automated runs skip it by default)
  await start('bouncer', 1);
  await ev(() => { window.__ad.ui.UI.Loading.force = true; window.__ad.ui.UI.Loading.hold = 2500; });
  await page.click('#join');
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await page.waitForTimeout(120);
  check('loading screen shows on join', await ev(() => window.__ad.ui.UI.Loading.visible()));
  await shot('loading');
  await page.waitForTimeout(4200);
  check('loading screen fades out', !(await ev(() => window.__ad.ui.UI.Loading.visible())));
  await ev(() => { window.__ad.ui.UI.Loading.force = false; window.__ad.ui.UI.Loading.hold = 0; window.__ad.closeModals(); });

  // ---------------------------------------------------------------- HUD: portraits, buffs, party
  await ev(async () => {
    const A = window.__ad, G = A.G; A.setLevel(20); A.give('gold', 1487);
    const I = await import('./js/items.js');
    const mk = (rarity, base, level = 14) => { try { return I.makeItem(G.r, { base, level, rarity, profile: G.char.cls }); } catch (e) { console.warn('makeItem', base, e.message); return null; } };
    for (const [r, b] of [['rare', 'plate_chest'], ['uncommon', 'plate_head'], ['epic', 'plate_shoulders'], ['uncommon', 'plate_legs'], ['common', 'plate_feet'], ['rare', 'mace'], ['uncommon', 'shield'], ['epic', 'ring'], ['rare', 'neck']]) { const it = mk(r, b); if (it) A.give(it); }
    for (let i = 0; i < 25; i++) { const it = G.char.bag.slots[i]; if (it && it.type === 'gear') G.equip(i); }
    for (const [r, b, l] of [['epic', 'plate_chest', 15], ['uncommon', 'mace', 12], ['legendary', 'ring', 14], ['rare', 'plate_head', 14], ['poor', 'plate_legs', 9]]) { const it = mk(r, b, l); if (it) A.give(it); }
    A.give('bat_wings', 12); A.give('slime_jelly', 6); A.give('tin_scrap', 14);
  });
  await ev(() => { const A = window.__ad; A.invite(); A.invite(A.G.others[1]); A.step(600); });
  // a fight: buffs on me, debuffs and crowd control on the target
  for (let i = 0; i < 6; i++) await ev(() => { const A = window.__ad; if (!A.G.target || !A.G.target.alive) A.attackNearest(); A.heal(); A.step(300); });
  const cc = await ev(() => {
    const A = window.__ad, G = A.G; A.attackNearest(); A.step(200);
    const t = G.target; if (!t) return null;
    t.hp = t.maxHp = 5000; G.hero.hp = G.hero.maxHp * 0.74;
    A.cc(t.id, 'stun', 4); A.step(700); A.cc(t.id, 'snare', 6); const r1 = A.cc(t.id, 'root', 3); window.__r1 = r1;
    for (let k = 0; k < 6; k++) A.cast(k);
    A.step(400);
    return { auras: A.ui.auras(t.id), mine: A.ui.auras() };
  });
  check('target aura row lists crowd control', cc && cc.auras.some(a => a.type === 'cc'), JSON.stringify(cc?.auras));
  await portraits();
  await settle(300);
  const ports = await ev(() => window.__ad.ui.portraits());
  check('live portraits rendered', ports.renders > 0 && ports.reads > 0 && !ports.dead, JSON.stringify(ports));
  console.log('info portraits', JSON.stringify(ports));
  check('unit frames show the live portrait', await ev(() => document.querySelector('#me .pic').classList.contains('live') && document.querySelector('#targetframe .pic').classList.contains('live')));
  check('aura icons drawn on the target frame', await ev(() => document.querySelectorAll('#target-auras .aura').length) > 0);
  await shot('hud-auras');
  if (!only || only.includes('frames')) { const f = path.join(out, 'r2-ui-frames.png'); await page.screenshot({ path: f, clip: { x: 0, y: 0, width: 820, height: 150 } }); shots.push(f); console.log('shot', path.basename(f)); }
  if (await hover('#target-auras .aura.cc')) await shot('aura-tooltip');
  await away();
  // DR: a second stun is half length and the icon carries the badge
  const dr = await ev(() => { const A = window.__ad, t = A.G.target; A.step(1000); const d2 = A.cc(t.id, 'root', 3); A.step(200); return { d1: window.__r1, d2, auras: A.ui.auras(t.id) }; });
  check('a second root is cut by diminishing returns and badged', dr.d2 > 0 && dr.d2 < dr.d1 && dr.auras.some(a => a.id === 'cc:root' && a.badge), JSON.stringify(dr));

  // ---------------------------------------------------------------- compare tooltip
  await ev(() => { window.__ad.panel('bag'); window.__ad.panel('char'); });
  await settle(400);
  if (await hover('#bag .islot.q-epic')) { check('compare lines in the gear tooltip', await ev(() => /If you swap out/.test(document.querySelector('#tooltip').textContent) && document.querySelectorAll('#tooltip .rc-row.up, #tooltip .rc-row.down').length > 0), await ev(() => document.querySelector('#tooltip').textContent.slice(0, 300))); await portraits(600); await shot('compare-tooltip'); }
  await away();

  // ---------------------------------------------------------------- windows: no overlap on open, drag, remembered, Esc
  await closeAll();
  const quiet = () => ev(() => Promise.all(document.getAnimations().filter(a => a.effect?.target?.classList?.contains('panel')).map(a => a.finished.catch(() => 0))));
  // (round 3: the Keys window became the tall Handbook, which cannot sit beside the character sheet at 1280x800; the small Ledger stands in for it here)
  await ev(() => { const A = window.__ad; A.panel('char'); A.panel('ledger'); });
  await settle(300); await quiet();
  const w1 = await ev(() => window.__ad.ui.windows());
  const ovl = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  check('a window opening on top of another moves aside', ovl(w1.char, w1.ledger) === 0, JSON.stringify(w1));
  await ev(() => { const A = window.__ad; A.panel('ledger', false); A.panel('quests'); A.panel('bag'); }); await settle(300); await quiet(); await portraits(500);
  await shot('windows');
  await ev(() => { const A = window.__ad; A.panel('quests', false); A.panel('bag', false); A.panel('ledger'); }); await settle(200); await quiet();
  const head = await (await page.$('#panel-char header')).boundingBox();
  await page.mouse.move(head.x + 60, head.y + 12); await page.mouse.down(); await page.mouse.move(head.x + 160, head.y + 90, { steps: 6 }); await page.mouse.up();
  const w2 = await ev(() => window.__ad.ui.windows());
  check('dragging a window moves it', Math.abs(w2.char.x - w1.char.x - 100) < 6 && Math.abs(w2.char.y - w1.char.y - 78) < 6 && w2.char.saved, `${w1.char.x},${w1.char.y} -> ${w2.char.x},${w2.char.y}`);
  { const pt = await ev(() => { const el = document.querySelector('#panel-ledger'), r = el.querySelector('header').getBoundingClientRect(); for (let x = r.left + 12; x < r.right - 40; x += 12) if (document.elementFromPoint(x, r.top + 12)?.closest('.panel') === el) return [x, r.top + 12]; return null; }); if (pt) await page.mouse.click(pt[0], pt[1]); else console.log('note: ledger title bar fully covered', JSON.stringify(await ev(() => window.__ad.ui.windows()))); }
  check('clicking a window brings it to the front', await ev(() => { const s = window.__ad.ui.windows(); return s.ledger.z > s.char.z; }));
  await page.keyboard.press('Escape');
  check('Esc closes the windows', await ev(() => Object.keys(window.__ad.ui.windows()).length === 0));
  await ev(() => window.__ad.panel('char')); await settle(200); await quiet();
  const w3 = await ev(() => window.__ad.ui.windows());
  check('a window reopens where it was left', Math.abs(w3.char.x - w2.char.x) < 3 && Math.abs(w3.char.y - w2.char.y) < 3, `${w3.char.x},${w3.char.y}`);
  const saved = await ev(() => localStorage.getItem('aotd.windows.v1'));
  check('window positions are stored', /char/.test(saved || ''), saved);
  await closeAll();
  await ev(() => { window.__ad.G.target = null; });
  await page.keyboard.press('Escape'); await settle(250);
  check('Esc with nothing open brings up the game menu', await ev(() => window.__ad.ui.menu().sys));   // round 3: Esc opens the game menu, Settings is one click in
  await page.click('#sysmenu [data-sys="settings"]'); await settle(300);
  check('Settings opens from the game menu', await ev(() => 'settings' in window.__ad.ui.windows()));
  await shot('settings');
  await page.click('#settings [data-set="plates=all"]');
  check('settings are stored', await ev(() => JSON.parse(localStorage.getItem('aotd.prefs.v1')).plates === 'all'));
  await page.click('#settings [data-set="plates=smart"]');
  await closeAll();

  // ---------------------------------------------------------------- chat and slash commands
  await page.keyboard.press('Enter');
  check('Enter focuses the chat line', await ev(() => document.activeElement?.id === 'chatin'));
  await page.keyboard.type('anyone selling bat wings?'); await page.keyboard.press('Enter');
  await page.keyboard.press('/'); await page.keyboard.type('who'); await page.keyboard.press('Enter');
  await page.keyboard.press('/'); await page.keyboard.type('p pull the big one first'); await page.keyboard.press('Enter');
  await page.keyboard.press('/'); await page.keyboard.type('roll 20'); await page.keyboard.press('Enter');
  await page.keyboard.press('/'); await page.keyboard.type('dance'); await page.keyboard.press('Enter');
  await ev(() => window.__ad.step(200)); await settle(200);
  const log = await ev(() => window.__ad.G.log.slice(-12).map(l => l.kind + '|' + l.msg));
  check('/say echoes locally', log.some(l => /^say\|\[Say\] Marrow: anyone selling/.test(l)), log.join(' || '));
  check('/who answers', log.some(l => /^sys\|.*players/.test(l)));
  check('/party reaches the group', log.some(l => /^party\|\[Party\] Marrow: pull/.test(l)));
  check('/roll rolls', log.some(l => /^emote\|Marrow rolls \d+ \(1-20\)/.test(l)));
  check('unknown commands say so', log.some(l => /Unknown command "\/dance"/.test(l)));
  check('typing in chat does not move or cast', await ev(() => !window.__ad.G.input.dx && !window.__ad.G.input.dz));
  await page.keyboard.press('/'); await page.keyboard.type('help'); await page.keyboard.press('Enter');
  await ev(() => window.__ad.step(100));
  await page.keyboard.press('Enter'); await page.keyboard.type('/p on my way'); await settle(250);
  await shot('chat');
  await page.keyboard.press('Escape');
  check('Esc leaves the chat line', await ev(() => document.activeElement?.id !== 'chatin'));

  // ---------------------------------------------------------------- world map
  await ev(() => { const A = window.__ad; A.accept?.('q_weevils_in_the_wheat'); A.panel('map'); });
  await page.mouse.move(1200, 500); await settle(900);
  const mp = await ev(() => window.__ad.ui.map());
  check('map labels do not overlap each other', mp.overlaps === 0, JSON.stringify(mp));
  check('map labels do not sit on zone markers', mp.onNodes === 0, mp.onNodes);
  check('map draws the player, quests and dungeons', await ev(() => !!document.querySelector('#worldmap .z.here .you') && document.querySelectorAll('#worldmap .z.go').length > 0 && document.querySelector('#worldmap .mp-top').innerHTML.includes('#ff9a40')));
  await shot('map');
  if (await hover('#worldmap .z[data-z="middling_wood"] .hit')) await shot('map-tooltip');
  await away(); await closeAll();

  // ---------------------------------------------------------------- nameplates: a crowd
  const crowd = await ev(async () => {
    const A = window.__ad, G = A.G, F = await import('./js/fight.js'), W = await import('./js/world.js');
    A.teleport('field', { zone: 'middling_wood', from: 'town' });
    const h = G.hero, w = G.world;
    for (const e of w.ents) if (e.kind === 'monster' && !e.grubb && Math.hypot(e.x - h.x, e.z - h.z) < 40) e.despawn = true;
    const defs = W.MONSTERS.filter(m => m.rank !== 'boss').slice(0, 40);
    const made = [];
    const add = (def, x, z, o = {}) => { const m = F.makeMonster(w, def, { x: h.x + x, z: h.z + z, level: 9, ...o }); made.push(m.id); return m; };
    // a tight pack right beside you, a second knot behind it, and stragglers out to the edge of plate range
    for (let i = 0; i < 9; i++) add(defs[i % defs.length], -6 + (i % 3) * 1.5, -7 + Math.floor(i / 3) * 1.4);
    for (let i = 0; i < 6; i++) add(defs[(i + 9) % defs.length], 4 + (i % 3) * 1.3, -9 + Math.floor(i / 3) * 1.3);
    for (let i = 0; i < 10; i++) add(defs[(i + 15) % defs.length], -24 + i * 5, -22 - (i % 3) * 3);
    add(defs[3], -3, -4, { champion: true });
    const b = W.MONSTERS.filter(m => m.rank === 'boss');
    for (let i = 0; i < Math.min(5, b.length); i++) add(b[i], -8 + i * 4, -13, { rank: 'boss' });
    G.target = w.byId(made[4]);
    w.byId(made[1]).hp *= 0.4; w.byId(made[18]).hp *= 0.5;
    A.freeze(true); A.render(); A.render();
    return made.length;
  });
  await page.waitForTimeout(3400);   // let the zone banner finish
  for (let i = 0; i < 12; i++) { await ev(() => window.__ad.render()); await page.waitForTimeout(60); }
  const pl = await ev(() => window.__ad.ui.plates());
  check('no two nameplates overlap in a crowd', pl.collisions === 0 && pl.plates > 6, JSON.stringify(pl));
  check('far trash is hidden or reduced to a bar', pl.hidden + pl.mini > 0, JSON.stringify(pl));
  await portraits(800);
  await shot('nameplates');
  await ev(() => window.__ad.ui.prefs.set('plates', 'all'));
  for (let i = 0; i < 12; i++) { await ev(() => window.__ad.render()); await page.waitForTimeout(60); }
  const pl2 = await ev(() => window.__ad.ui.plates());
  check('"all" nameplates still do not overlap', pl2.collisions === 0, JSON.stringify(pl2));
  await shot('nameplates-all');
  await ev(() => { window.__ad.ui.prefs.set('plates', 'smart'); });

  // ---------------------------------------------------------------- 1080p
  await size(1920, 1080); await page.waitForTimeout(300);
  for (let i = 0; i < 12; i++) { await ev(() => window.__ad.render()); await page.waitForTimeout(60); }
  const pl3 = await ev(() => window.__ad.ui.plates());
  check('no nameplate overlap at 1080p', pl3.collisions === 0, JSON.stringify(pl3));
  await portraits(600);
  await shot('nameplates-1080p');
  if (!only || only.includes('frames')) { const f = path.join(out, 'r2-ui-frames-1080p.png'); await page.screenshot({ path: f, clip: { x: 0, y: 0, width: 1240, height: 300 } }); shots.push(f); console.log('shot', path.basename(f)); }
  await ev(() => { window.__ad.panel('map'); }); await page.mouse.move(1850, 700); await settle(900);
  await shot('map-1080p');
  await closeAll();
  await ev(() => { const A = window.__ad; A.ui.UI.Win.resetAll(); A.panel('char'); A.panel('craft'); A.panel('quests'); }); await settle(400); await quiet();
  const w5 = await ev(() => window.__ad.ui.windows()), ids = Object.keys(w5);
  let cover = 0; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) cover += ovl(w5[ids[i]], w5[ids[j]]);
  check('big windows open side by side at 1080p', ids.length === 3 && ovl(w5.char, w5.craft) === 0, JSON.stringify(w5) + ' cover ' + cover);
  await ev(() => { window.__ad.panel('craft', false); window.__ad.panel('bag'); }); await settle(300); await quiet();
  await hover('#bag .islot.q-legendary');
  await portraits(600);
  await shot('windows-1080p');
  await away(); await closeAll();
  await size(1280, 800);
  await ev(() => window.__ad.freeze(false));
  // leave a window somewhere new, for the reload check at the end
  await ev(() => window.__ad.panel('char')); await settle(300); await quiet();
  const h2 = await (await page.$('#panel-char header')).boundingBox();
  await page.mouse.move(h2.x + 60, h2.y + 12); await page.mouse.down(); await page.mouse.move(h2.x + 180, h2.y + 60, { steps: 5 }); await page.mouse.up();
  const w6 = await ev(() => window.__ad.ui.windows());
  await closeAll();

  // ---------------------------------------------------------------- zone fade (forced on)
  await ev(() => { const A = window.__ad; A.ui.UI.Loading.force = true; A.ui.UI.Loading.hold = 2500; A.teleport('field', { zone: 'gillshade_glen' }); });
  await page.waitForTimeout(150);
  check('zone change fades through black', await ev(() => window.__ad.ui.UI.Loading.visible()));
  await shot('zone-fade');
  await page.waitForTimeout(4200);
  check('zone fade clears', !(await ev(() => window.__ad.ui.UI.Loading.visible())));

  // ---------------------------------------------------------------- positions and settings survive a reload
  await start('mender', 2, 'Reload');
  await page.click('#join');
  await page.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await ev(() => { window.__ad.closeModals(); window.__ad.panel('char'); }); await settle(250); await quiet();
  const w4 = await ev(() => window.__ad.ui.windows());
  check('window position survives a reload', Math.abs(w4.char.x - w6.char.x) < 3 && Math.abs(w4.char.y - w6.char.y) < 3, `${w4.char?.x},${w4.char?.y} vs ${w6.char.x},${w6.char.y}`);
} catch (e) {
  errors.push('ui-r2-shots: ' + (e.stack || e.message || e));
} finally {
  await browser.close();
  server.close();
}
for (const e of errors) console.log('ERROR', e);
console.log(JSON.stringify({ shots: shots.length, checks: checks.length, failed: checks.filter(c => !c.ok).length, errors: errors.length }));
process.exit(errors.length ? 1 : 0);

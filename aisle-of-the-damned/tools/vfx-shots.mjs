#!/usr/bin/env node
// VFX contact sheets for Aisle of the Damned. Serves the repo, plays every class's six skills against a few
// tough monsters with the effects clock stepped by hand (so a burst can be caught mid-flight), and saves one
// sheet per class plus sheets for crowd control, loot beams, level-up, death, the PvP corpse marker, skills
// that need a party member (allies), Grubb's fire breath frame by frame (breath) and thrown crowd control
// (cctime) to docs/art/<prefix>*.png. Exit code 1 on any page or console error.
//
//   node aisle-of-the-damned/tools/vfx-shots.mjs [--only butcher,hexer,cc,loot,misc,moments,pvp,allies,breath,cctime,dungeon] [--headed] [--zoom 1.5]
//       [--gpu]            run on the machine's real GPU (ANGLE D3D11) instead of SwiftShader: what players see
//       [--gfx high]       force a quality tier (?gfx=): high and medium turn bloom and shadows on
//       [--prefix r2-vfx-] file name prefix of the sheets (default vfx-)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'art')));
const raw = fs.mkdtempSync(path.join(os.tmpdir(), 'aotd-vfx-'));
fs.mkdirSync(out, { recursive: true });
const only = opt('only', '') ? String(opt('only', '')).split(',') : null;
const ZOOM = Number(opt('zoom', 1.45));
const PREFIX = String(opt('prefix', 'vfx-'));

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = u.startsWith('/__raw/') ? path.join(raw, u.slice(7)) : path.join(root, u);
  if (!f.startsWith(root) && !f.startsWith(raw)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
const url = base + '/aisle-of-the-damned/' + (opt('gfx', '') ? '?gfx=' + opt('gfx', '') : '');
const errors = [];
const WIDE = { w: 800, h: 560 };   // ranged classes stand 8.5 m off: a wider crop, scaled into the same cell
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: opt('gpu', false) ? ['--use-gl=angle', process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const W = 520, H = 400;

async function open(cls, o = {}) {
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`[${cls}] pageerror: ` + String(e.stack || e.message || e).slice(0, 600)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(s)) errors.push(`[${cls}] console: ` + s.slice(0, 400)); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(async o => { await window.__ad.newChar(o); }, { cls, name: 'Vee', race: o.race || 'hearthfolk', ruleset: o.ruleset || 'pve' });
  await page.waitForTimeout(1200);
  await page.evaluate(z => {
    const A = window.__ad; A.closeModals(); document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
    A.setLevel(25); A.heal(); A.freeze(true); window.__vfx.manual = true;
    const st = document.createElement('style'); st.textContent = '#banner{display:none!important}'; document.head.appendChild(st);   // the zone / level banner would sit over every shot
    document.querySelector('#view').dispatchEvent(new WheelEvent('wheel', { deltaY: -1 }));
    window.__zoomTo = z;
  }, ZOOM);
  // mouse-wheel zoom steps are x1.1 each
  const steps = Math.round(Math.log(ZOOM) / Math.log(1.1)) - 1;
  for (let i = 0; i < steps; i++) await page.evaluate(() => document.querySelector('#view').dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })));
  return page;
}
// advance the simulation and the effects together, n frames of 1/60 s
const frames = (page, n, o = {}) => page.evaluate(({ n, o }) => {
  const A = window.__ad, G = A.G;
  for (let i = 0; i < n; i++) { if (o.heal) { G.hero.hp = Math.max(G.hero.hp, G.hero.maxHp * (o.heal === true ? 1 : o.heal)); G.hero.res.cur = G.hero.res.max; } window.__vfx.advance(1 / 60); A.step(1000 / 60); }
  A.closeModals();
}, { n, o });
// effects only (the fight stands still)
const fxOnly = (page, n) => page.evaluate(n => { for (let i = 0; i < n; i++) { window.__vfx.advance(1 / 60); window.__ad.render(); } }, n);
let shotN = 0;
async function crop(page, label, o = {}) {
  const c = await page.evaluate(o => {
    const A = window.__ad, G = A.G, h = G.hero, cam = A.camera();
    const me = cam.points[0];
    let x = me.sx, y = me.sy;
    if (o.at) { const p = window.__vfx.screen(o.at.x, 1, o.at.z); x = p[0]; y = p[1] + 30; }
    else if (o.mid && G.target) { const p = window.__vfx.screen(G.target.x, 1, G.target.z), q = window.__vfx.screen(h.x, 1, h.z); x = (q[0] + p[0]) / 2; y = (q[1] + p[1]) / 2 + 30; }
    return { x, y };
  }, o);
  const w = o.w || W, h = o.h || H;
  const clip = { x: Math.max(0, Math.min(1280 - w, Math.round(c.x - w / 2 + (o.dx || 0)))), y: Math.max(0, Math.min(800 - h, Math.round(c.y - h / 2 - 30 + (o.dy || 0)))), width: w, height: h };
  const f = `s${String(shotN++).padStart(3, '0')}.png`;
  // headless swiftshader stalls now and then when the machine is busy: give it time, and one more go
  for (let k = 0; ; k++) { try { await page.screenshot({ path: path.join(raw, f), clip, timeout: 90000 }); break; } catch (e) { if (k >= 2) throw e; } }
  return { f, label };
}
async function sheet(name, title, cells, cols = 4, W = 520) {
  const page = await ctx.newPage();
  const html = `<body style="margin:0;background:#15131a;font:600 13px Segoe UI,Arial;color:#f4e7c6"><div style="padding:8px 10px;font-size:17px;color:#ffd36b">${title}</div>
  <div style="display:grid;grid-template-columns:repeat(${cols},${W}px);gap:4px;padding:0 6px 6px">${cells.map(c => `<div style="position:relative"><img src="${base}/__raw/${c.f}" style="display:block;width:${W}px"><div style="position:absolute;left:0;bottom:0;right:0;background:#000b;padding:3px 6px">${c.label}</div></div>`).join('')}</div></body>`;
  await page.setViewportSize({ width: cols * (W + 4) + 12, height: 600 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(150);
  const f = path.join(out, `${PREFIX}${name}.png`);
  await page.screenshot({ path: f, fullPage: true });
  await page.close();
  console.log('sheet', f);
}
// pull a few monsters in as punching bags at `dist` metres, facing the hero
const setup = (page, dist, n = 3) => page.evaluate(({ dist, n }) => {
  const A = window.__ad, G = A.G, h = G.hero;
  // monsters stream in a few steps after arriving: wait for the first ones
  for (let i = 0; i < 40 && !G.world.ents.some(e => e.kind === 'monster' && e.alive && !e.grubb); i++) A.step(100);
  const ms = G.world.ents.filter(e => e.kind === 'monster' && e.alive && !e.grubb).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z)).slice(0, n);
  ms.forEach((m, i) => { const a = -0.5 + i * 0.5; m.x = h.x + Math.cos(a) * dist + (i === 1 ? 0.6 : 0); m.z = h.z + Math.sin(a) * dist; m.home = [m.x, m.z]; m.maxHp = 60000; m.hp = 60000; m.basic.damage = Math.min(m.basic.damage, 12); m.speed = 0.01; m.autoTarget = h.id; });
  for (const e of G.world.ents) if (e.kind === 'monster' && !ms.includes(e) && !e.grubb) { e.x += 400; e.home = [e.x, e.z]; }
  G.target = ms[0]; h.autoTarget = ms[0].id; h.face = Math.atan2(ms[0].x - h.x, ms[0].z - h.z);
  return ms.map(m => m.name);
}, { dist, n });

// run the fight (no rendering) until a renderer event matches, then show it; returns the event or null
const until = (page, test, max = 2400, o = {}) => page.evaluate(({ test, max, o }) => {
  const A = window.__ad, G = A.G, f = new Function('ev', 'G', 'return ' + test);
  for (let i = 0; i < max; i++) {
    if (o.heal) { G.hero.hp = Math.max(G.hero.hp, G.hero.maxHp * o.heal); G.hero.res.cur = G.hero.res.max; }
    window.__vfx.advance(1 / 60); A.step(1000 / 60);
    const hit = G.world.fx.find(ev => f(ev, G));
    if (hit) return { type: hit.type, x: hit.x, z: hit.z, text: hit.text, i };
  }
  return null;
}, { test, max, o });

const CLASSES = ['bouncer', 'butcher', 'shift_lead', 'shoplifter', 'stocker', 'hexer', 'auditor', 'mender', 'greeter', 'wrangler'];
const MELEE = new Set(['bouncer', 'butcher', 'shift_lead', 'shoplifter']);
const want = k => !only || only.includes(k);

try {
  for (const cls of CLASSES) {
    if (!want(cls) && !want('classes')) continue;
    const page = await open(cls);
    const melee = MELEE.has(cls);
    await setup(page, melee ? 2.3 : 8.5);
    await frames(page, 30, { heal: true });
    const cells = [];
    const info = await page.evaluate(() => window.__ad.G.abilityList().map(a => ({ id: a.id, name: a.name, cast: a.cast || 0, target: a.target, heal: !!a.heal, dash: !!a.dash, min: a.minRange || 0, stealth: !!a.stealth, pet: a.requires === 'pet' || a.target === 'pet' })));
    // a basic attack first
    await frames(page, 150, { heal: true });
    for (let k = 0; k < 14; k++) { await frames(page, 4, { heal: true }); const hit = await page.evaluate(() => window.__vfx.stats().sprites > 6 || window.__vfx.stats().projectiles > 0); if (hit) break; }
    await frames(page, 3, { heal: true });
    const far = melee ? {} : WIDE;
    cells.push(await crop(page, `${cls}: basic attack`, { mid: true, ...far }));
    const order = cls === 'wrangler' ? [0, 1, 2, 3, 4, 5] : cls === 'shoplifter' ? [1, 2, 0, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
    for (const i of order) {
      const a = info[i];
      // set the scene for skills that need one
      await page.evaluate(({ a, melee }) => {
        const A = window.__ad, G = A.G, h = G.hero, w = G.world;
        for (const k of Object.keys(h.cooldowns)) h.cooldowns[k] = 0; h.gcdUntil = 0; h.res.cur = h.res.max; h.lockoutUntil = 0;
        const t = G.target && G.target.alive ? G.target : w.ents.find(e => e.kind === 'monster' && e.alive && Math.hypot(e.x - h.x, e.z - h.z) < 40);
        G.target = t; if (t) h.autoTarget = t.id;
        if (a.heal || a.target === 'ally') { h.hp = h.maxHp * 0.35; }
        if (a.dash || a.min) { h.x = t.x - 11; h.z = t.z; }
        if (a.stealth && a.id !== 'lost_in_the_crowd') { h.lastCombatAt = -99; for (const e of w.ents) if (e.kind === 'monster') { e.autoTarget = null; e.calmUntil = 1e9; } }
        if (a.target === 'pet' || a.pet) { const p = w.ents.find(e => e.isPet && e.ownerId === h.id && e.alive); if (p) p.hp = p.maxHp * 0.4; }
      }, { a, melee });
      if (a.dash || a.min) await frames(page, 2);
      const r = await page.evaluate(i => window.__ad.cast(i), i);
      if (!r.ok) { cells.push(await crop(page, `${a.name}: cast failed (${r.reason})`)); continue; }
      if (a.cast > 0) {
        await frames(page, Math.round(a.cast * 60 * 0.62), { heal: a.heal ? 0.3 : true });
        cells.push(await crop(page, `${a.name}: casting`, { mid: !melee, ...far }));
        await frames(page, Math.round(a.cast * 60 * 0.38) + 8, { heal: a.heal ? 0.3 : true });
        cells.push(await crop(page, `${a.name}: release +0.13s`, { mid: !melee, ...far }));
        await frames(page, 12, { heal: true });
        cells.push(await crop(page, `${a.name}: +0.33s`, { mid: !melee, ...far }));
      } else {
        await frames(page, 5, { heal: a.heal ? 0.3 : true });
        cells.push(await crop(page, `${a.name}: +0.08s`, { mid: !melee && a.target === 'enemy', ...far }));
        await frames(page, 10, { heal: a.heal ? 0.3 : true });
        cells.push(await crop(page, `${a.name}: +0.25s`, { mid: !melee && a.target === 'enemy', ...far }));
        if (a.target === 'self' || a.dash) { await frames(page, 24, { heal: true }); cells.push(await crop(page, `${a.name}: +0.65s`, far)); }
      }
      await frames(page, 70, { heal: true });
      await page.evaluate(d => { const A = window.__ad, h = A.G.hero, t = A.G.target; if (t && Math.hypot(t.x - h.x, t.z - h.z) > d + 2) { h.x = t.x - d; h.z = t.z; } }, melee ? 2.3 : 8.5);
      if (melee && (a.dash || a.min)) await page.evaluate(() => { const A = window.__ad, h = A.G.hero, t = A.G.target; if (t) { h.x = t.x - 2.3; h.z = t.z; } });
    }
    await sheet(cls, `${cls}: basic attack and the six skills (level 25, field)`, cells, 4);
    await page.close();
  }

  if (want('cc')) {
    const page = await open('auditor');
    await setup(page, 5, 3);
    await frames(page, 20, { heal: true });
    const cells = [];
    for (const kind of ['stun', 'root', 'snare', 'mez', 'silence', 'fear']) {
      await page.evaluate(kind => { const A = window.__ad, G = A.G; const ms = G.world.ents.filter(e => e.kind === 'monster' && e.alive && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 20); ms.forEach(m => { m.cc = {}; m.dr = {}; m.ccResist = {}; }); A.cc(ms[0].id, kind, 4); G.hero.autoTarget = null; G.target = ms[0]; }, kind);
      await frames(page, 5, { heal: true });
      const tg = () => page.evaluate(() => { const t = window.__ad.G.target; return { x: t.x, z: t.z }; });
      cells.push(await crop(page, `${kind}: applied +0.08s`, { at: await tg(), dy: -40 }));
      await frames(page, 50, { heal: true });
      cells.push(await crop(page, `${kind}: held`, { at: await tg(), dy: -40 }));
    }
    // every kind at once on three monsters, and on the hero
    await page.evaluate(() => { const A = window.__ad, G = A.G; const ms = G.world.ents.filter(e => e.kind === 'monster' && e.alive && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 20); ms.forEach(m => { m.cc = {}; m.dr = {}; }); A.cc(ms[0].id, 'stun', 6); A.cc(ms[0].id, 'snare', 6); A.cc(ms[1].id, 'root', 6); A.cc(ms[1].id, 'silence', 6); A.cc(ms[2].id, 'mez', 6); G.target = ms[1]; });
    await frames(page, 60, { heal: true });
    cells.push(await crop(page, 'stun + snare, root + silence, mez', { mid: true }));
    await page.evaluate(() => { const A = window.__ad, G = A.G, h = G.hero; const m = G.world.ents.find(e => e.kind === 'monster' && e.alive); for (const k of ['stun', 'snare']) window.__ad.G.world && (h.cc[k] = { until: G.world.t + 5, src: m.id, slow: 0.5, soaked: 0 }); });
    await frames(page, 30, { heal: true });
    cells.push(await crop(page, 'the hero stunned and snared (screen vignette)'));
    await sheet('cc', 'Crowd control: applied burst, then the held state', cells, 4);
    await page.screenshot({ path: path.join(out, PREFIX + 'cc-screen.png') });
    await page.close();
  }

  if (want('loot') || want('misc')) {
    const page = await open('butcher');
    await setup(page, 2.3, 3);
    const cells = [];
    // loot beams by rarity
    await page.evaluate(() => { const G = window.__ad.G, h = G.hero; ['poor', 'common', 'uncommon', 'rare', 'epic', 'legendary', 'masterwork'].forEach((r, i) => { const k = (i - 3) * 2.1; G.ground.push({ id: 'vx' + i, x: h.x + k * 0.707 - 1.2, z: h.z - k * 0.707 - 1.2, item: { type: 'gear', rarity: r, name: r + ' thing', uid: 'vx' + i } }); }); for (const e of G.world.ents) if (e.kind === 'monster') e.x += 300; G.target = null; h.autoTarget = null; });
    await frames(page, 2);
    await fxOnly(page, 5);
    cells.push(await crop(page, 'loot drops: +0.1s (poor, common, uncommon, rare, epic, legendary, masterwork)', { w: 1040, h: 460, dy: -40 }));
    await fxOnly(page, 70);
    cells.push(await crop(page, 'loot beams by rarity, settled', { w: 1040, h: 460, dy: -40 }));
    await sheet('loot', 'Loot beams coloured by rarity', cells, 1, 1040);
    await page.close();
  }

  if (want('misc')) {
    const page = await open('butcher');
    await setup(page, 2.3, 3);
    await frames(page, 30, { heal: true });
    const cells = [];
    // a kill, with the xp orbs and coins
    await page.evaluate(() => { const A = window.__ad, G = A.G; const m = G.target; m.noLoot = false; A.hit(m.id, 1e9); });
    await frames(page, 5, { heal: true });
    cells.push(await crop(page, 'monster death +0.07s'));
    await frames(page, 14, { heal: true });
    cells.push(await crop(page, 'monster death +0.3s (soul, coins, xp orbs)'));
    // level up
    await page.evaluate(() => { const A = window.__ad, G = A.G; A.setLevel(11); G.hero.lastCombatAt = G.world.t; });
    await frames(page, 2, { heal: true });
    await page.evaluate(() => { const G = window.__ad.G; G.hero.lastCombatAt = G.world.t; G.gainXp(G.xpToNext(G.char.level) - G.char.xp + 1); });
    await frames(page, 7, { heal: true });
    cells.push(await crop(page, 'level up +0.12s'));
    await frames(page, 26, { heal: true });
    cells.push(await crop(page, 'level up +0.55s'));
    // gathering
    const g = await page.evaluate(() => { const A = window.__ad, G = A.G; G.learnSecondary('herbalism'); G.learnSecondary?.('mining'); for (const e of G.world.ents) if (e.kind === 'monster') e.x += 300; const n = G.zone.nodes.find(x => G.nodeReady(x)); if (!n) return null; A.teleport({ x: n.x + 1.2, z: n.z + 0.6 }); return { id: n.id, kind: n.kind }; });
    await frames(page, 30); await fxOnly(page, 20);
    cells.push(await crop(page, `gathering node ready (${g?.kind}): glint`));
    if (g) { await page.evaluate(id => { const G = window.__ad.G; const n = G.zone.nodes.find(x => x.id === id); G.nodeCd[G.zoneId + n.id] = G.time + 60; }, g.id); await frames(page, 12); cells.push(await crop(page, 'gathered +0.1s')); }
    // hero takes a big hit, low health
    await page.evaluate(() => { const A = window.__ad, G = A.G, h = G.hero; const m = G.world.ents.find(e => e.kind === 'monster' && e.alive); m.x = h.x + 2; m.z = h.z; m.home = [m.x, m.z]; h.hp = h.maxHp * 0.42; m.autoTarget = h.id; m.basic.damage = 140; m.swingAt = 0; });
    for (let k = 0; k < 90; k++) { await frames(page, 1); if (await page.evaluate(() => window.__ad.G.hero.hp < window.__ad.G.hero.maxHp * 0.41)) break; }
    await frames(page, 3);
    cells.push(await crop(page, 'the hero takes a heavy hit at low health'));
    await page.screenshot({ path: path.join(out, PREFIX + 'hurt-screen.png') });
    await sheet('misc', 'Death, level up, gathering, taking a hit', cells, 4);
    await page.close();
  }

  if (want('moments')) {
    const cells = [];
    {   // melee basic swings, and a crit
      const page = await open('butcher');
      await setup(page, 2.3, 3);
      await until(page, "ev.type === 'dmg' && ev.ability === 'basic' && ev.src === G.hero.id", 400, { heal: 1 });
      await frames(page, 2, { heal: true });
      cells.push(await crop(page, 'butcher: cleaver swing +0.05s', { mid: true }));
      await frames(page, 5, { heal: true });
      cells.push(await crop(page, 'butcher: cleaver swing +0.13s', { mid: true }));
      await until(page, "ev.type === 'dmg' && ev.crit && ev.src === G.hero.id", 12000, { heal: 1 });
      await frames(page, 3, { heal: true });
      cells.push(await crop(page, 'a critical hit +0.07s', { mid: true }));
      await frames(page, 8, { heal: true });
      cells.push(await crop(page, 'a critical hit +0.2s', { mid: true }));
      // death and coming back
      await page.evaluate(() => { const G = window.__ad.G, h = G.hero; h.hp = 1; h.mitigation = 0; for (const e of G.world.ents) if (e.kind === 'monster') e.basic.damage = 400; });
      await until(page, "!!G.deathReport", 600);
      await page.evaluate(() => window.__ad.closeModals());
      await frames(page, 9);
      cells.push(await crop(page, 'back from the dead +0.15s'));
      await frames(page, 30);
      cells.push(await crop(page, 'back from the dead +0.65s'));
      await page.close();
    }
    {   // the pallet lands
      const page = await open('stocker');
      await setup(page, 8.5, 3);
      await frames(page, 20, { heal: true });
      const t = await page.evaluate(() => { const A = window.__ad, G = A.G, h = G.hero; h.res.cur = h.res.max; A.cast(4); return { x: G.target.x, z: G.target.z }; });
      await frames(page, 12, { heal: true });
      cells.push(await crop(page, 'Pallet Drop: falling +0.2s', { at: t }));
      await frames(page, 9, { heal: true });
      cells.push(await crop(page, 'Pallet Drop: impact +0.35s', { at: t }));
      await frames(page, 14, { heal: true });
      cells.push(await crop(page, 'Pallet Drop: +0.6s', { at: t }));
      await page.close();
    }
    {   // Grubb: fire breath, burning ground, roar
      const page = await open('bouncer');
      await page.evaluate(() => { const A = window.__ad; A.teleport('rocks', { grubbHp: 400000 }); A.closeModals(); const g = A.G.grubb(); A.G.hero.x = g.x + 3; A.G.hero.z = g.z + 2; A.G.target = g; A.G.hero.autoTarget = g.id; });
      await frames(page, 30, { heal: true });
      const pin = () => page.evaluate(() => { const A = window.__ad, g = A.G.grubb(), h = A.G.hero; h.x = g.x + Math.sin(g.face) * 5.5; h.z = g.z + Math.cos(g.face) * 5.5; A.G.target = g; h.autoTarget = g.id; A.hit(g.id, 40); });
      let ev = null;
      for (let k = 0; k < 60 && !ev; k++) { await pin(); ev = await until(page, "ev.type === 'arc' && ev.fire", 30, { heal: 1 }); }
      if (ev) {
        await frames(page, 7, { heal: true });
        cells.push(await crop(page, 'Grubb: fire breath +0.12s', { at: ev, w: 760, h: 520 }));
        await frames(page, 40, { heal: true });
        cells.push(await crop(page, 'Grubb: burning ground', { at: ev, w: 760, h: 520 }));
      }
      for (let k = 0; k < 60 && !(ev = await until(page, "ev.type === 'text' && /ROAR/.test(ev.text)", 30, { heal: 1 })); k++) await pin();
      if (ev) { await frames(page, 8, { heal: true }); cells.push(await crop(page, 'Grubb: roar +0.13s (feared)', { at: ev, w: 760, h: 520 })); await page.screenshot({ path: path.join(out, PREFIX + 'grubb-screen.png') }); }
      await page.close();
    }
    await sheet('moments', 'Moments: swings, crits, death and return, pallet drop, Grubb', cells, 4);
  }

  if (want('pvp')) {
    const page = await open('shoplifter', { ruleset: 'pvp' });
    const cells = [];
    await page.evaluate(() => { const A = window.__ad; A.teleport('duel'); A.closeModals(); });
    await frames(page, 30, { heal: true });
    await page.evaluate(() => { const A = window.__ad, b = A.G.duel.bot, h = A.G.hero; b.maxHp = 50000; b.hp = 50000; h.x = b.x - 2.2; h.z = b.z; A.G.target = b; h.autoTarget = b.id; });
    await frames(page, 100, { heal: true });
    cells.push(await crop(page, 'duel: trading blows in the dark', { mid: true }));
    await page.evaluate(() => { const A = window.__ad; A.cc(A.G.duel.bot.id, 'stun', 3); A.cast(0); });
    await frames(page, 6, { heal: true });
    cells.push(await crop(page, 'duel: Garrote on a stunned player', { mid: true }));
    await page.evaluate(() => { const A = window.__ad, b = A.G.duel.bot; A.hit(b.id, 1e9); });
    await frames(page, 8, { heal: true });
    cells.push(await crop(page, 'PvP kill +0.13s', { mid: true }));
    await frames(page, 60, { heal: true });
    await page.evaluate(() => window.__ad.closeModals());
    await fxOnly(page, 10);
    cells.push(await crop(page, 'PvP corpse marker: on the body where it lies', { at: await page.evaluate(() => { const b = window.__ad.G.duel.bot; return { x: b.x, z: b.z }; }) }));
    await sheet('pvp', 'PvP duel and the corpse marker', cells, 4);
    await page.close();
  }

  // Skills that need a party member: Mender's Second Shift (resurrect) and Bouncer's Escort Out (guard).
  if (want('allies')) {
    const cells = [];
    // enter the field with one party member, clear the monsters away, and stand the ally d metres off
    const party = (page, cls, d) => page.evaluate(({ cls, d }) => {
      const A = window.__ad, G = A.G;
      G.party.push({ id: 'p2', name: 'Bex', cls, level: 25 }); A.teleport('field'); A.closeModals(); A.heal();
      const h = G.hero, a = G.world.ents.find(e => e.kind === 'ally');
      for (const e of G.world.ents) if (e.kind === 'monster') { e.x += 500; e.home = [e.x, e.z]; }
      a.x = h.x + d; a.z = h.z + 0.8; a.speed = 0.001; h.face = Math.atan2(a.x - h.x, a.z - h.z);
      return a.id;
    }, { cls, d });
    const skill = (page, id) => page.evaluate(id => { const A = window.__ad, G = A.G, h = G.hero; for (const k of Object.keys(h.cooldowns)) h.cooldowns[k] = 0; h.gcdUntil = 0; h.res.cur = h.res.max; h.lockoutUntil = 0; const i = G.abilityList().findIndex(a => a.id === id); const r = A.cast(i); return { ...r, cast: G.abilityList()[i].cast || 0 }; }, id);
    {
      const page = await open('mender');
      const id = await party(page, 'butcher', 5.5);
      await frames(page, 30, { heal: true });
      const at = await page.evaluate(id => { const A = window.__ad, G = A.G, a = G.world.byId(id), h = G.hero; A.hit(id, 1e9); if (a.alive) { a.hp = 0; a.alive = false; a.diedAt = G.world.t; } return { x: (a.x + h.x) / 2, z: (a.z + h.z) / 2 }; }, id);
      const big = { at, w: 680, h: 520 };
      await frames(page, 100, { heal: true });
      cells.push(await crop(page, 'a fallen party member: the marker sits on the body', big));
      await page.evaluate(id => { const G = window.__ad.G; G.target = G.world.byId(id); }, id);   // a dead ally is targeted from the party frame
      const r = await skill(page, 'second_shift');
      if (!r.ok) cells.push(await crop(page, `Second Shift: cast failed (${r.reason})`, big));
      else {
        await frames(page, Math.round(r.cast * 60 * 0.25), { heal: true });
        cells.push(await crop(page, 'Second Shift: casting, 25%', big));
        await frames(page, Math.round(r.cast * 60 * 0.6), { heal: true });
        cells.push(await crop(page, 'Second Shift: casting, 85%', big));
        await frames(page, Math.round(r.cast * 60 * 0.15) + 6, { heal: true });
        cells.push(await crop(page, 'Second Shift: the ally rises +0.1s', big));
        await frames(page, 26, { heal: true });
        cells.push(await crop(page, 'Second Shift: +0.5s', big));
      }
      await page.close();
    }
    {
      const page = await open('bouncer');
      const id = await party(page, 'mender', 3.6);
      await frames(page, 30, { heal: true });
      await page.evaluate(id => { const A = window.__ad, G = A.G; G.target = G.world.byId(id); }, id);
      const r = await skill(page, 'escort_out');
      if (!r.ok) cells.push(await crop(page, `Escort Out: cast failed (${r.reason})`, { mid: true }));
      else {
        await frames(page, 5, { heal: true });
        cells.push(await crop(page, 'Escort Out: +0.08s', { mid: true }));
        await frames(page, 40, { heal: true });
        cells.push(await crop(page, 'Escort Out: the bond, held (inside 6 m)', { mid: true }));
        // a monster swings at the guarded ally until a hit is taken on the shield
        await page.evaluate(id => { const A = window.__ad, G = A.G, a = G.world.byId(id), m = G.world.ents.find(e => e.kind === 'monster' && e.alive && !e.grubb); m.x = a.x + 1.6; m.z = a.z + 1.2; m.home = [m.x, m.z]; m.maxHp = 60000; m.hp = 60000; m.basic.damage = Math.min(m.basic.damage, 8); m.speed = 0.01; m.autoTarget = a.id; m.aggro = { [a.id]: 1e6 }; m.threat = { [a.id]: 1e6 }; a.maxHp = 60000; a.hp = 60000; G.hero.autoTarget = null; }, id);
        const ev = await until(page, "ev.type === 'text' && ev.text === 'GUARDED'", 1500, { heal: 1 });
        await frames(page, 4, { heal: true });
        cells.push(await crop(page, ev ? 'Escort Out: a hit taken on your shield +0.07s' : 'Escort Out: no guarded hit seen in 25 s', { mid: true }));
        await page.evaluate(id => { const A = window.__ad, G = A.G, a = G.world.byId(id); for (const e of G.world.ents) if (e.kind === 'monster') { e.x += 500; e.home = [e.x, e.z]; } a.x = G.hero.x + 8.5; a.z = G.hero.z + 1; }, id);
        await frames(page, 30, { heal: true });
        cells.push(await crop(page, 'Escort Out: ally out of range (8.5 m), the bond goes slack', { mid: true }));
      }
      await page.close();
    }
    await sheet('allies', 'With a party member: Second Shift (Mender) and Escort Out (Bouncer)', cells, 4);
  }

  // Grubb's fire breath, frame by frame, and the ground it leaves burning.
  if (want('breath')) {
    const page = await open('bouncer');
    const cells = [], big = { w: 900, h: 600 };
    await page.evaluate(() => { const A = window.__ad; A.teleport('rocks', { grubbHp: 400000 }); A.closeModals(); const g = A.G.grubb(); A.G.hero.x = g.x + 3; A.G.hero.z = g.z + 2; A.G.target = g; A.G.hero.autoTarget = g.id; });
    await frames(page, 30, { heal: true });
    const pin = () => page.evaluate(() => { const A = window.__ad, g = A.G.grubb(), h = A.G.hero; h.x = g.x + Math.sin(g.face) * 5.5; h.z = g.z + Math.cos(g.face) * 5.5; A.G.target = g; h.autoTarget = g.id; A.hit(g.id, 40); });
    let ev = null;
    for (let k = 0; k < 60 && !ev; k++) { await pin(); ev = await until(page, "ev.type === 'arc' && ev.fire", 30, { heal: 1 }); }
    if (ev) {
      const at = await page.evaluate(() => { const g = window.__ad.G.grubb(); return { x: g.x + Math.sin(g.face) * 4, z: g.z + Math.cos(g.face) * 4 }; });
      let t = 0;
      for (const [n, label] of [[3, '+0.05s'], [6, '+0.15s'], [9, '+0.3s'], [12, '+0.5s'], [12, '+0.7s'], [12, '+0.9s (dying down)'], [24, '+1.3s (smoke, burning ground)'], [90, '+2.8s burning ground']]) {
        await frames(page, n, { heal: true }); t += n;
        cells.push(await crop(page, 'Grubb fire breath ' + label, { at, ...big }));
      }
    }
    await sheet('breath', "Grubb's fire breath: a stream of flame from the mouth, then the burning path", cells, 3, 700);
    await page.close();
  }

  // Thrown crowd control: the held look must wait for the projectile.
  if (want('cctime')) {
    const page = await open('greeter');
    await setup(page, 9, 3);
    await frames(page, 30, { heal: true });
    const cells = [];
    const i = await page.evaluate(() => { const A = window.__ad, G = A.G, h = G.hero; for (const k of Object.keys(h.cooldowns)) h.cooldowns[k] = 0; h.gcdUntil = 0; h.res.cur = h.res.max; for (const e of G.world.ents) if (e.kind === 'monster') { e.cc = {}; e.dr = {}; e.ccResist = {}; } const i = G.abilityList().findIndex(a => a.id === 'hold_music'); return { i, cast: G.abilityList()[i].cast || 0, r: A.cast(i) }; });
    const launch = await until(page, "ev.type === 'use' && ev.ability === 'hold_music'", 400, { heal: 1 });
    if (!launch) throw new Error('Hold Music did not launch: ' + JSON.stringify(i));
    const st = () => page.evaluate(() => { const G = window.__ad.G, t = G.target; return { mez: !!(t.cc.mez && t.cc.mez.until > G.world.t), flying: window.__vfx.stats().projectiles }; });
    await frames(page, 8, { heal: true });
    let q = await st();
    if (q.mez || !q.flying) throw new Error('Hold Music applied before arrival or its projectile was absent');
    const wide = { mid: true, w: 800, h: 460 };
    cells.push(await crop(page, 'Hold Music +0.15s, target still free', wide));
    await frames(page, 12, { heal: true });
    q = await st();
    cells.push(await crop(page, `+0.35s: still flying (${q.flying})`, wide));
    await frames(page, 16, { heal: true });
    q = await st();
    if (!q.mez) throw new Error('Hold Music did not mesmerize on impact');
    cells.push(await crop(page, `+0.6s: landed (${q.flying} in flight): burst`, wide));
    await frames(page, 30, { heal: true });
    cells.push(await crop(page, '+1.1s: the held look', wide));
    await sheet('cctime', 'Thrown crowd control: the held look starts when the projectile lands', cells, 4);
    await page.close();
  }

  if (want('dungeon')) {
    const page = await open('hexer');
    const cells = [];
    await page.evaluate(() => { const A = window.__ad; A.teleport('dungeon'); A.closeModals(); A.heal(); });
    await frames(page, 20, { heal: true });
    await setup(page, 7, 3);
    await frames(page, 40, { heal: true });
    for (const i of [0, 3, 5]) {
      const a = await page.evaluate(i => { const A = window.__ad, h = A.G.hero; for (const k of Object.keys(h.cooldowns)) h.cooldowns[k] = 0; h.gcdUntil = 0; h.res.cur = h.res.max; const ab = A.G.abilityList()[i]; A.cast(i); return { name: ab.name, cast: ab.cast || 0 }; }, i);
      await frames(page, Math.round(a.cast * 60 * 0.7) + 4, { heal: true });
      cells.push(await crop(page, `dungeon: ${a.name} ${a.cast ? 'casting' : '+0.07s'}`, { mid: true }));
      await frames(page, Math.round(a.cast * 60 * 0.3) + 8, { heal: true });
      cells.push(await crop(page, `dungeon: ${a.name} landing`, { mid: true }));
      await frames(page, 50, { heal: true });
    }
    await page.evaluate(() => { const G = window.__ad.G, h = G.hero; ['uncommon', 'rare', 'epic', 'legendary'].forEach((r, i) => G.ground.push({ id: 'vx' + i, x: h.x + 2 + i * 1.5, z: h.z + 2.5, item: { type: 'gear', rarity: r, name: r, uid: 'vx' + i } })); });
    await frames(page, 2); await fxOnly(page, 60);
    cells.push(await crop(page, 'dungeon: loot beams in the dark', { dx: 120, dy: 40 }));
    await page.screenshot({ path: path.join(out, PREFIX + 'dungeon-screen.png') });
    await sheet('dungeon', 'Dungeon (dark): hexer spells and loot beams', cells, 4);
    await page.close();
  }
} catch (e) {
  errors.push('vfx-shots: ' + (e.stack || e.message || e));
} finally {
  await browser.close();
  server.close();
  fs.rmSync(raw, { recursive: true, force: true });
}
for (const e of errors) console.log('ERROR', e);
console.log(errors.length ? `${errors.length} errors` : 'no page errors');
process.exit(errors.length ? 1 : 0);

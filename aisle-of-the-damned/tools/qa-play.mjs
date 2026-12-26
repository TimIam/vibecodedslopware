#!/usr/bin/env node
// QA playtest for Aisle of the Damned: plays the game the way a player does, in Chrome on the real GPU, with real
// mouse and keyboard input (Playwright's mouse / keyboard, not the __ad shortcuts), and reports a bug list and a
// frame-time table. window.__ad is only READ here (where is the hero, where on screen is that monster) plus a
// handful of set-up cheats that are marked CHEAT below (levels and gold for the late-game parts of the route).
//
//   node aisle-of-the-damned/tools/qa-play.mjs                       the whole route at ?gfx=high, then the perf table
//   node aisle-of-the-damned/tools/qa-play.mjs --gfx high,low        the route once per tier
//   node aisle-of-the-damned/tools/qa-play.mjs --only perf           just the perf table (p50/p95/p99 per scene, per tier, 1x and 4x CPU)
//   node aisle-of-the-damned/tools/qa-play.mjs --only load           just load time and asset bytes
//   node aisle-of-the-damned/tools/qa-play.mjs --only soak --soak 15 play laps for 15 minutes and watch memory
//   options: --headed  --shots <dir>  --json <file>  --throttle 4  --tiers high,medium,low  --frames 600  --seed N  --quiet
//
// What it plays (the route): the title form for five race/class pairs on PvE and PvP -> the intro -> WASD and
// click-to-walk -> Tab / click target, skills 1-6, kill, loot -> gather with E -> every window by its key (bag,
// character, quests, map, professions, keys, settings) with hover tooltips -> chat and a slash command -> the road
// to town -> the smithy (craft) -> your store (place a shelf, drag stock from the bag, open the doors, a sale)
// -> a neighbour's shop (buy) -> the guild hall (invite a group) -> the Root Cellar with the group -> die and wake
// up -> the world map (travel) -> on PvP: the duel post, and a death to a player with the loot report.
// After every step it audits the page: errors, HTTP failures, windows off screen, clipped text, HUD blocks that
// overlap, "undefined"/"NaN" on screen, tooltips off screen, a hero that does not move when told to.
// Exit code 1 when a bug of severity "high" was found (or a page error), 0 otherwise.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const quiet = !!opt('quiet', false);
const log = (...a) => { if (!quiet) console.log(...a); };
const shotsDir = path.resolve(String(opt('shots', path.join(os.tmpdir(), 'aotd-qa-shots'))));
fs.mkdirSync(shotsDir, { recursive: true });
const only = opt('only', null) ? String(opt('only')).split(',') : null;
const want = part => !only || only.includes(part);
const SEED = Number(opt('seed', 4242)) || 4242;
const TIERS = String(opt('tiers', 'high,medium,low')).split(',');
const THROTTLE = Number(opt('throttle', 4)) || 4;
const FRAMES = Number(opt('frames', 480)) || 480;

async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found (npm install in the repo root, or set NODE_PATH)'); }
const { chromium } = await loadPlaywright();

// ---------------------------------------------------------------- a static server that counts what it serves
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const served = [];       // { url, bytes, gz } since the last reset
const gzCache = new Map();
const gzSize = f => { const st = fs.statSync(f), k = f + st.mtimeMs; if (!gzCache.has(k)) gzCache.set(k, /\.(woff2|png|webp)$/.test(f) ? st.size : zlib.gzipSync(fs.readFileSync(f), { level: 6 }).length); return gzCache.get(k); };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  const st = fs.statSync(f);
  served.push({ url: u, bytes: st.size, gz: gzSize(f) });
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/`;

// ---------------------------------------------------------------- the report
const report = { bugs: [], steps: [], perf: [], load: null, soak: null, shots: shotsDir };
const seenBug = new Set();
function bug(sev, area, title, detail = '') {
  const key = area + '|' + title;
  if (seenBug.has(key)) return;
  seenBug.add(key);
  report.bugs.push({ sev, area, title, detail: String(detail).slice(0, 400) });
  log(`  BUG [${sev}] ${area}: ${title}${detail ? ' :: ' + String(detail).slice(0, 200) : ''}`);
}
const pct = (arr, p) => { if (!arr.length) return 0; const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- in the page: frame recorder and the audit
const INIT = () => {
  const q = window.__qa = { rec: false, dts: [], work: [], t0: performance.now(), firstRaf: 0, acc: 0 };
  const raf = window.requestAnimationFrame.bind(window);
  // every callback's own run time is added to this frame's "work" (JS on the main thread, draw calls included)
  window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); try { cb(t); } finally { q.acc += performance.now() - a; } });
  let last = 0;
  const tick = t => { if (!q.firstRaf) q.firstRaf = performance.now(); if (q.rec && last) { q.dts.push(t - last); q.work.push(q.acc); } q.acc = 0; last = t; raf(tick); };
  raf(tick);
  q.start = () => { q.dts = []; q.work = []; q.rec = true; };
  q.stop = () => { q.rec = false; return { dts: q.dts, work: q.work }; };
  // what a player would call broken, read off the page
  q.audit = () => {
    const out = [], W = innerWidth, H = innerHeight;
    const vis = e => { if (!e || !e.getClientRects().length) return false; const cs = getComputedStyle(e); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
    const R = e => e.getBoundingClientRect();
    const name = e => e.id ? '#' + e.id : (e.closest('[id]') ? '#' + e.closest('[id]').id + ' ' : '') + e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '');
    // 1. windows, modals, tooltip, HUD blocks fully on screen
    for (const e of document.querySelectorAll('.panel, .modal .card, #tooltip, #unitframes, #topcenter, #topright, #tracker, #chat, #actionbar, #menubar, #prompt, #castbar')) {
      if (!vis(e)) continue; const r = R(e); if (!r.width || !r.height) continue;
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push({ sev: 'med', area: 'ui', title: `${name(e)} is partly off screen`, detail: `rect ${r.left | 0},${r.top | 0} ${r.width | 0}x${r.height | 0} in ${W}x${H}` });
    }
    // 2. clipped text: an element that hides overflow and whose text is wider or taller than its box
    const clipped = new Map();
    for (const e of document.querySelectorAll('#hud *, .panel *, .modal *, #tooltip *, #title *')) {
      if (!vis(e) || !e.childNodes.length) continue;
      const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1); if (!own) continue;
      const cs = getComputedStyle(e);
      const clipX = cs.overflowX !== 'visible', clipY = cs.overflowY === 'hidden' || cs.overflowY === 'clip';
      if (clipX && cs.textOverflow !== 'ellipsis' && e.scrollWidth > e.clientWidth + 2 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll') clipped.set(name(e), `"${e.textContent.trim().slice(0, 50)}" is ${e.scrollWidth}px wide in a ${e.clientWidth}px box`);
      if (clipY && e.scrollHeight > e.clientHeight + 3) clipped.set(name(e), `"${e.textContent.trim().slice(0, 50)}" is ${e.scrollHeight}px tall in a ${e.clientHeight}px box`);
    }
    for (const [k, v] of clipped) out.push({ sev: 'low', area: 'ui', title: `text clipped in ${k}`, detail: v });
    // 2b. text that spills out of its window (wider than the panel that holds it)
    for (const p of document.querySelectorAll('.panel, .modal .card, #tooltip')) {
      if (!vis(p)) continue; const pr = R(p);
      for (const e of p.querySelectorAll('*')) { if (!vis(e)) continue; const r = R(e); if (r.width && (r.right > pr.right + 2 || r.left < pr.left - 2) && getComputedStyle(p).overflowX === 'visible' && !e.closest('.x')) { out.push({ sev: 'med', area: 'ui', title: `${name(e)} spills out of ${name(p)}`, detail: `${r.left | 0}..${r.right | 0} vs ${pr.left | 0}..${pr.right | 0}: "${e.textContent.trim().slice(0, 40)}"` }); break; } }
    }
    // 3. HUD blocks on top of each other
    const blocks = ['#me', '#party', '#shopbar', '#targetframe', '#encounter', '#tracker', '#topright', '#chat', '#actionbar', '#menubar', '#prompt', '#castbar'].map(s => document.querySelector(s)).filter(vis).map(e => ({ e, r: R(e) })).filter(b => b.r.width > 2 && b.r.height > 2);
    for (let i = 0; i < blocks.length; i++) for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i].r, b = blocks[j].r, w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 6 && h > 6) out.push({ sev: 'med', area: 'ui', title: `HUD overlap: ${name(blocks[i].e)} and ${name(blocks[j].e)}`, detail: `${w | 0}x${h | 0}px shared at ${W}x${H}` });
    }
    // 4. junk text
    const txt = (document.querySelector('#hud')?.innerText || '') + '\n' + [...document.querySelectorAll('.panel:not(.hidden), .modal:not(.hidden), #tooltip:not(.hidden), #labels')].map(e => e.innerText).join('\n');
    const junk = txt.match(/[^\n]*\b(undefined|NaN|\[object Object\]|Infinity)\b[^\n]*/);
    if (junk) out.push({ sev: 'med', area: 'ui', title: `junk text on screen: ${junk[1]}`, detail: junk[0].trim().slice(0, 160) });
    // 5. two windows exactly on top of each other
    const wins = [...document.querySelectorAll('.panel:not(.hidden)')].filter(vis).map(e => ({ e, r: R(e) }));
    for (let i = 0; i < wins.length; i++) for (let j = i + 1; j < wins.length; j++) { const a = wins[i].r, b = wins[j].r; const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 0 && h > 0 && w * h > 0.6 * Math.min(a.width * a.height, b.width * b.height)) out.push({ sev: 'low', area: 'ui', title: `windows cover each other: ${name(wins[i].e)} and ${name(wins[j].e)}`, detail: `${(w * h) | 0}px2 shared` }); }
    return out;
  };
};

// ---------------------------------------------------------------- launch
const GPU = [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-blink-features=AutomationControlled', '--autoplay-policy=no-user-gesture-required'];
async function launch({ uncapped = false } = {}) {
  return chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: [...GPU, ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []), '--mute-audio'] });
}
async function open(browser, { gfx = 'high', query = '', viewport = { width: 1600, height: 900 }, label = '' } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => { errs.push(String(e.message || e)); bug('high', 'error', `page error: ${String(e.message || e).slice(0, 120)}`, `${label} ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`); });
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/Failed to load resource/.test(s)) bug('high', 'error', `console error: ${s.slice(0, 120)}`, label); else if (m.type() === 'warning' && !/GPU stall|GL Driver|WebGL|powerPreference|willReadFrequently/i.test(s)) bug('low', 'warning', `console warning: ${s.slice(0, 120)}`, label); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) bug('high', 'error', `HTTP ${r.status()} ${new URL(r.url()).pathname}`, label); });
  await page.addInitScript(INIT);
  page.setDefaultTimeout(8000);
  const cdp = await ctx.newCDPSession(page);
  const url = `${BASE}?seed=${SEED}${gfx ? '&gfx=' + gfx : ''}${query}`;
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  return { ctx, page, cdp, errs, url, readyMs: Date.now() - t0 };
}

// ---------------------------------------------------------------- the player
class Player {
  constructor(s, tag) { Object.assign(this, s); this.tag = tag; this.n = 0; }
  ev(fn, a) { return this.page.evaluate(fn, a); }
  st() { return this.ev(() => window.__ad.state()); }
  async shot(name) { const f = path.join(shotsDir, `${this.tag}-${String(++this.n).padStart(2, '0')}-${name}.png`); await this.page.screenshot({ path: f }); return f; }
  // a short run of frames as the player sees them (for flicker / popping / camera): n screenshots, ms apart
  async frames(name, n = 6, ms = 120) { for (let i = 0; i < n; i++) { await this.page.screenshot({ path: path.join(shotsDir, `${this.tag}-${String(this.n + 1).padStart(2, '0')}-${name}-f${i}.png`) }); await sleep(ms); } this.n++; }
  async audit(step) {
    const found = await this.ev(() => window.__qa.audit());
    for (const b of found) bug(b.sev, b.area, b.title, `${b.detail} (at: ${this.tag} ${step})`);
    return found;
  }
  async step(name, fn) {
    const t = Date.now(); let ok = true, info = '';
    try { info = (await fn()) ?? ''; } catch (e) { ok = false; info = String(e.message || e).split('\n')[0]; bug('high', 'route', `step failed: ${name}`, `${this.tag}: ${info}`); }
    try { await this.audit(name); } catch { }
    try { await this.shot(name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()); } catch { }
    report.steps.push({ who: this.tag, name, ok, ms: Date.now() - t, info: String(info).slice(0, 200) });
    log(`${ok ? 'ok  ' : 'FAIL'} ${this.tag.padEnd(10)} ${name}${info ? ' - ' + String(info).slice(0, 140) : ''}`);
    return ok;
  }
  key(k, ms = 60) { return this.page.keyboard.press(k, { delay: ms }); }
  async hold(keys, ms) { for (const k of keys) await this.page.keyboard.down(k); await sleep(ms); for (const k of keys) await this.page.keyboard.up(k); }
  // A hero against a wall can receive W correctly without moving. Check the
  // input itself, then check displacement along an unobstructed direction.
  async checkWalkAfter(where) {
    const before = await this.st();
    const key = await this.ev(() => {
      const {hero, world} = window.__ad.G;
      return [['w',1,1], ['s',-1,-1], ['a',-1,1], ['d',1,-1]].find(([,x,z]) =>
        [0.2,0.4,0.6,0.8,1,1.2,1.4].every(t => !world.canStand || world.canStand(hero.x+x*t,hero.z+z*t)))?.[0];
    });
    if (!key) throw Error('No clear walking direction ' + where);
    await this.page.keyboard.down(key);
    let input;
    try {
      await sleep(500);
      input = await this.ev(() => ({ ...window.__ad.G.input }));
    } finally { await this.page.keyboard.up(key); }
    const after = await this.st();
    const distance = Math.hypot(after.hero.x-before.hero.x, after.hero.z-before.hero.z);
    if (!Math.hypot(input.dx, input.dz) || distance < 1) bug('high', 'input', 'Cannot walk ' + where, JSON.stringify({ key, input, distance }));
    await sleep(120);
  }
  // screen position of a world point, and whether a click there reaches the 3D view (not a HUD block or window)
  async at(x, z, y = 0.6) {
    return this.ev(([x, y, z]) => { const [sx, sy] = window.__ad.project(x, y, z); const e = sx >= 0 && sy >= 0 && sx < innerWidth && sy < innerHeight ? document.elementFromPoint(sx, sy) : null; return { sx, sy, free: !!e && e.id === 'view' }; }, [x, y, z]);
  }
  async clickWorld(x, z, { y = 0.6, button = 'left' } = {}) {
    const p = await this.at(x, z, y);
    if (!p.free) return false;
    await this.page.mouse.move(p.sx, p.sy); await this.page.mouse.click(p.sx, p.sy, { button });
    return true;
  }
  // what a left click at a ground point would do, in main.js's order: attack, use, pick up, or just walk
  hitAt(x, z) {
    return this.ev(([x, z]) => {
      const A = window.__ad, G = A.G, [cx, cy] = A.project(x, 0, z);
      const e = cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight ? document.elementFromPoint(cx, cy) : null;
      if (!e || e.id !== 'view') return 'hud';
      for (const o of G.world?.ents || []) { if (o === G.hero || o.dead) continue; const [sx, sy] = A.project(o.x, 0.9 * (o.scale || 1), o.z); if (Math.hypot(sx - cx, sy - cy) < 36) return 'entity'; }
      for (const o of A.interactables()) { const [sx, sy] = A.project(o.x, 0.6, o.z); if (Math.hypot(sx - cx, sy - cy) < 44) return 'use:' + o.id; }
      for (const o of G.ground) { const [sx, sy] = A.project(o.x, 0.6, o.z); if (Math.hypot(sx - cx, sy - cy) < 30) return 'loot'; }
      if (G.mode === 'town') for (const o of G.others) { const [sx, sy] = A.project(o.x, 0.6, o.z); if (Math.hypot(sx - cx, sy - cy) < 30) return 'player'; }
      return 'ground';
    }, [x, z]);
  }
  // Walk somewhere the way a player does: click the ground a few metres ahead, again and again; where a click
  // would hit something else (a monster, a door, the HUD) hold W A S D for that stretch instead.
  // keys: true walks on the keyboard only. Returns the distance left.
  async walkTo(x, z, { range = 1.2, timeout = 45000, why = '', keys = false } = {}) {
    const t0 = Date.now(); let lastD = 1e9, lastProg = Date.now(), nudges = 0; const trail = [];
    const here = () => this.ev(() => { const G = window.__ad.G, h = G.hero; return { x: h.x, z: h.z, alive: h.alive, mode: G.mode, zone: G.zoneId }; });
    const s0 = await here(); timeout = Math.max(timeout, Math.hypot(x - s0.x, z - s0.z) * 1000);      // a second a metre: a busy machine draws few pictures a second
    for (;;) {
      const s = await here();
      if (s.mode !== s0.mode || s.zone !== s0.zone) return 0;      // the walk took us through a door
      const d = Math.hypot(x - s.x, z - s.z);
      if (d <= range || !s.alive) return d;
      if (d < lastD - 0.25) { lastD = d; lastProg = Date.now(); }
      const fail = t => { bug('med', 'movement', t + (why ? ' (' + why + ')' : ''), `${this.tag}: ${s.mode}/${s.zone || ''} at ${s.x.toFixed(1)},${s.z.toFixed(1)} heading for ${x.toFixed(1)},${z.toFixed(1)}, ${d.toFixed(1)} m left; did: ${trail.slice(-8).join(' ')}`); return d; };
      if (Date.now() - t0 > timeout) return fail(`could not walk somewhere in ${Math.round(timeout / 1000)} s`);
      if (Date.now() - lastProg > 3000) {   // not getting closer: go round with the keys (fields have no path finding)
        nudges++; lastProg = Date.now(); lastD = 1e9;
        if (nudges > 8) return fail('the hero got stuck walking');
        const sg = nudges % 2 ? 1 : -1, side = await this.keysToward(-(z - s.z) * sg, (x - s.x) * sg);
        trail.push('sidestep:' + side.join('')); await this.hold(side.length ? side : ['a'], 500 + 250 * nudges);
        continue;
      }
      const reach = Math.min(d, 7), tx = s.x + (x - s.x) / d * reach, tz = s.z + (z - s.z) / d * reach;
      const hit = keys ? 'keys' : await this.hitAt(tx, tz);
      if (hit === 'ground') { trail.push('click'); await this.clickWorld(tx, tz, { y: 0 }); await sleep(Math.min(700, 150 + reach * 70)); }
      else { const k = await this.keysToward(x - s.x, z - s.z); trail.push(`${hit}>${k.join('')}`); await this.hold(k, Math.max(120, Math.min(450, d * 90))); }
    }
  }
  // which of W A S D point (most nearly) along a world direction
  async keysToward(dx, dz) {
    // main.js: dx = (sx + sy), dz = (-sx + sy)  =>  sx = (dx - dz) / 2, sy = (dx + dz) / 2
    const sx = (dx - dz) / 2, sy = (dx + dz) / 2, l = Math.hypot(sx, sy) || 1, k = [];
    if (sx / l > 0.38) k.push('d'); if (sx / l < -0.38) k.push('a'); if (sy / l > 0.38) k.push('s'); if (sy / l < -0.38) k.push('w');
    return k;
  }
  thing(id) { return this.ev(id => { const h = window.__ad.G.hero; return window.__ad.interactables().filter(o => o.id === id || o.kind === id).map(o => ({ ...o, d: Math.hypot(o.x - h.x, o.z - h.z) })).sort((a, b) => a.d - b.d)[0] || null; }, id); }
  // use something the keyboard way: walk up to it, read the E prompt, press E
  async useKey(id, { range = 1.1 } = {}) {
    const it = await this.thing(id);
    if (!it) throw new Error('nothing to use called ' + id);
    await this.walkTo(it.x, it.z, { range: Math.max(range, 2.4), why: 'to ' + it.label });
    await this.walkTo(it.x, it.z, { range, timeout: 45000, why: 'up to ' + it.label, keys: true });
    await sleep(250);
    const n = await this.ev(() => window.__ad.nearest()?.id);
    if (n !== it.id) throw new Error(`stood ${(await this.thing(it.id))?.d.toFixed(1)} m from "${it.label}" but the E prompt offers ${n || 'nothing'}`);
    const pr = await this.page.textContent('#prompt').catch(() => '');
    if (!(await this.page.isVisible('#prompt'))) bug('med', 'ui', 'no E prompt while standing at something usable', `${this.tag}: ${it.label}`);
    else if (!pr.includes(it.label.replace(/\s*\[[!?]\]/, '').slice(0, 12))) bug('med', 'ui', 'the E prompt names something else than what E will use', `${this.tag}: prompt "${pr}" for ${it.label}`);
    await this.key('e');
    return it;
  }
  // use something the mouse way: click it and let the game walk there
  async useClick(id, { timeout = 30000 } = {}) {
    const it = await this.thing(id);
    if (!it) throw new Error('nothing to click called ' + id);
    let p = await this.at(it.x, it.z, 0.6);
    if (!p.free) { await this.walkTo(it.x, it.z, { range: 8, why: 'toward ' + it.label }); p = await this.at(it.x, it.z, 0.6); }
    if (!p.free) throw new Error(`"${it.label}" is ${it.d.toFixed(1)} m away but not clickable on screen (${p.sx | 0},${p.sy | 0})`);
    const snap = () => this.ev(() => { const G = window.__ad.G; return { mode: G.mode, zone: G.zoneId, log: G.log.length, open: [...document.querySelectorAll('.panel:not(.hidden)')].map(e => e.id).join(), moving: !!G.moveTo }; });
    const before = await snap();
    await this.page.mouse.move(p.sx, p.sy); await this.page.mouse.click(p.sx, p.sy);
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      await sleep(250);
      const now = await snap();
      if (now.mode !== before.mode || now.zone !== before.zone || now.open !== before.open || now.log !== before.log) return it;
      if (!now.moving && Date.now() - t0 > 1500) break;
    }
    throw new Error(`clicked "${it.label}" and nothing happened`);
  }
  async closeWindows() {   // every open window by its X button (a real click on the frontmost one), and the game menu by Resume
    if (await this.page.isVisible('[data-sys="resume"]').catch(() => false)) { await this.page.click('[data-sys="resume"]', { timeout: 2000 }).catch(() => { }); await sleep(150); }
    for (let i = 0; i < 14; i++) {
      const pt = await this.ev(() => {
        const open = [...document.querySelectorAll('.panel:not(.hidden)')].filter(e => e.getClientRects().length);
        if (!open.length) return null;
        const top = open.sort((a, b) => (+getComputedStyle(b).zIndex || 0) - (+getComputedStyle(a).zIndex || 0))[0], x = top.querySelector('.x'); if (!x) return { id: top.id };
        const r = x.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, hit = document.elementFromPoint(cx, cy);
        return { id: top.id, cx, cy, ok: !!hit && (hit === x || x.contains(hit)), on: cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight };
      });
      if (!pt) return;
      if (pt.cx == null || !pt.on) { bug('med', 'ui', 'the close button of a window is off screen', pt.id); await this.ev(id => document.getElementById(id).classList.add('hidden'), pt.id); continue; }
      if (!pt.ok) bug('low', 'ui', 'the close button of the front window is covered by something', pt.id);
      await this.page.mouse.click(pt.cx, pt.cy); await sleep(120);
    }
    bug('med', 'ui', 'a window does not close by its X button', await this.ev(() => [...document.querySelectorAll('.panel:not(.hidden)')].map(e => e.id).join()));
  }
  async closeModals() {   // story pages and the death window, by their own button
    for (const id of ['#popup', '#death']) for (let i = 0; i < 4 && await this.page.isVisible(id + '-ok'); i++) {
      await this.page.click(id + '-ok', { timeout: 3000 }).catch(() => { });
      await this.page.waitForFunction(id => document.querySelector(id).classList.contains('hidden'), id, { timeout: 2500 }).catch(() => { });
      await sleep(200);
    }
  }
  async waitWorld(ms = 1200) { await sleep(ms); await this.page.waitForFunction(() => !document.querySelector('#loading') || document.querySelector('#loading').classList.contains('hidden'), null, { timeout: 15000 }).catch(() => bug('high', 'ui', 'the loading screen never went away', this.tag)); }
  async sample(label, ms, extra = {}) {
    await this.ev(() => window.__qa.start()); await sleep(ms);
    const r = await this.ev(() => window.__qa.stop());
    const row = { scene: label, ...extra, n: r.dts.length, p50: +pct(r.dts, 50).toFixed(2), p95: +pct(r.dts, 95).toFixed(2), p99: +pct(r.dts, 99).toFixed(2), max: +Math.max(0, ...r.dts).toFixed(1), work50: +pct(r.work, 50).toFixed(2), work99: +pct(r.work, 99).toFixed(2), hitches: r.dts.filter(d => d > 50).length };
    return row;
  }
  // fight whatever is nearest with real input: Tab, skill keys, and clicks on the monster
  async fight({ seconds = 25, until } = {}) {
    const t0 = Date.now(); let casts = 0, next = 0;
    for (;;) {
      const s = await this.ev(() => {
        const G = window.__ad.G, h = G.hero, t = G.world.t;
        const ms = G.world.ents.filter(e => e.alive && e.team !== h.team && e.kind !== 'npc' && !e.grubb)
          .map(e => ({ id: e.id, x: e.x, z: e.z, d: Math.hypot(e.x - h.x, e.z - h.z), scale: e.scale || 1 })).sort((a, b) => a.d - b.d);
        const ready = G.abilityList().map((a, i) => a.unlock <= G.char.level && (h.cooldowns[a.id] || 0) <= t &&
          (a.gcd === false || h.gcdUntil <= t) && (a.cost || 0) <= h.res.cur ? i : -1).filter(i => i >= 0);
        return { level: G.char.level, xp: G.char.xp, target: ms.find(m => m.id === G.target?.id), near: ms[0],
          ready, range: h.basic.range, busy: !!h.casting || !!G.moveTo?.follow, popup: !!G.popup || !!G.deathReport?.won,
          died: !h.alive || !!(G.deathReport && !G.deathReport.won) };
      });
      // The death window persists after the hero has already respawned at full health.
      if (s.died) { await this.ev(() => { window.__ad.G.comeAlive?.(); }); return { died: true, casts }; }      // (the ghost run has its own check: ghost.test.mjs)
      if (until && await until(s)) return { casts };
      if (Date.now() - t0 >= seconds * 1000) return { casts, timeout: true };
      if (s.popup) { await this.closeModals(); continue; }
      if (!s.near || s.near.d > 40) return { casts, clear: true };
      if (s.busy) { await sleep(180); continue; }
      if (!s.target && s.near.d < 25) { await this.key('Tab'); continue; }
      // A click on a moving enemy's old position walks into the pack and interrupts a spell.
      // Approach once, then let target lock maintain basic attacks between learned skills.
      const m = s.target || s.near;
      if (!s.target || m.d > s.range) {
        if (!await this.clickWorld(m.x, m.z, { y: 0.9 * m.scale }))
          await this.walkTo(m.x, m.z, { range: Math.min(20, s.range - 0.3), timeout: 12000, why: 'toward a monster' });
      } else if (s.ready.length) {
        const i = s.ready.find(i => i >= next) ?? s.ready[0];
        await this.key(String(i + 1), 30); casts++; next = i + 1;
      }
      await sleep(250);
    }
  }
}

// ---------------------------------------------------------------- the front end, by hand
// title -> Play -> server type -> an empty character slot -> the creation form -> Enter world -> the fly-in
// (skipped with its own button) -> the race's story page. Older builds open on the creation form: both work.
async function createCharacter(P, { race, cls, name, ruleset }) {
  const page = P.page;
  const ok = await P.step(`front end: ${race} ${cls} (${ruleset})`, async () => {
    const trail = [];
    const screen = () => P.ev(() => document.querySelector('#title')?.dataset.screen || 'create');
    await P.audit('title screen');
    if (await page.isVisible('#fe [data-fe="play"]').catch(() => false)) {
      await P.shot('title'); await page.click('#fe [data-fe="play"]'); await sleep(350); trail.push(await screen());
      if (await screen() === 'servers') {
        await P.audit('server select'); await P.shot('servers');
        await page.click(`#fe .srv[data-ruleset="${ruleset}"]`); await sleep(150);
        await page.click('#fe [data-fe="pick"]'); await sleep(350); trail.push(await screen());
      }
      if (await screen() === 'chars') {
        await P.audit('character list'); await P.shot('characters');
        await page.click('#fe .cslot.empty'); await sleep(350); trail.push(await screen());
      }
      if (await screen() !== 'create') throw new Error('the menu did not reach character creation: ' + trail.join(' > '));
    }
    await P.audit('creation form');
    const idx = { hearthfolk: 0, mosskin: 1, brassborn: 2, tuskling: 3, glimmerfae: 4 }[race];
    await page.click(`#races .card-opt:nth-child(${idx + 1})`);
    if (await page.isEnabled('#join')) bug('med', 'title', 'Enter world is enabled before a class and a name are chosen', '');
    await page.click(`#classes .card-opt[data-cls="${cls}"]`);
    await page.hover('#pick-detail .pd-abil span:nth-child(2)').catch(() => { });
    await page.click('#cname'); await page.keyboard.type(name, { delay: 25 });
    if (ruleset === 'pvp') {
      if (await page.isVisible('label.ruleset.pvp')) await page.click('label.ruleset.pvp');
      if (!(await page.isVisible('#pvp-confirm'))) bug('high', 'title', 'creating a PvP character never asks to confirm the full-loot rule', '');
      else { if (await page.isEnabled('#join')) bug('high', 'title', 'a PvP character can be made without ticking the full-loot confirmation', ''); await page.click('#pvp-confirm'); }
    }
    await sleep(150); await P.shot('creation-filled'); await P.audit('creation form filled');
    if (!(await page.isEnabled('#join'))) throw new Error('Enter world stays disabled with the form filled in: ' + (await page.textContent('#join-status').catch(() => '')));
    const t0 = Date.now();
    await page.click('#join');
    await page.waitForFunction(() => window.__ad.G.mode !== 'title' && window.__ad.G.hero, null, { timeout: 20000 });
    const joinMs = Date.now() - t0;
    await P.frames('arrive', 6, 220);   // the first moments in the world: loading fade, the fly-in, models arriving
    if (await page.isVisible('.cine-skip').catch(() => false)) { await P.audit('fly-in'); await page.click('.cine-skip').catch(() => { }); await sleep(900); trail.push('skipped the fly-in'); }
    await P.waitWorld(600);
    const s = await P.st();
    if (s.hero.cls !== cls || s.hero.race !== race) throw new Error(`asked for ${race} ${cls}, got ${s.hero.race} ${s.hero.cls}`);
    if (ruleset === 'pvp' && !/^PvP/.test(s.server?.name || '')) bug('high', 'title', 'picked PvP but joined a PvE server', JSON.stringify(s.server));
    const t1 = Date.now(); while (Date.now() - t1 < 6000 && !(await page.isVisible('#popup'))) await sleep(200);
    if (!(await page.isVisible('#popup'))) bug('med', 'onboarding', 'no intro story page for a new character', `${race} ${cls}`);
    return `${race} ${cls} in ${s.zone || s.mode}, join ${joinMs} ms${trail.length ? ' (' + trail.join(' > ') + ')' : ''}`;
  });
  if (!ok) throw new Error(`could not create the ${race} ${cls}`);
}

// ---------------------------------------------------------------- the route
// Four characters play four parts of the game (so every part starts from a real title form), then a roster of
// six more plays the first minutes of every other class. CHEAT marks the few places the script sets something up
// through __ad instead of playing for it (a level, gold, a teleport past a long walk already tested elsewhere).
const nearestMonster = P => P.ev(() => { const G = window.__ad.G, h = G.hero; return G.world.ents.filter(e => e.alive && e.team !== h.team && e.kind === 'monster' && !e.grubb).map(e => ({ id: e.id, name: e.name, x: e.x, z: e.z, d: Math.hypot(e.x - h.x, e.z - h.z) })).sort((a, b) => a.d - b.d)[0] || null; });

// ---- A: the first ten minutes in the home zone
async function segField(browser, gfx) {
  const P = new Player(await open(browser, { gfx, label: 'field ' + gfx }), `a-field-${gfx}`);
  const page = P.page;
  await createCharacter(P, { race: 'hearthfolk', cls: 'bouncer', name: 'Quality', ruleset: 'pve' });

  await P.step('intro popup: read it, close it with a click', async () => {
    const t = await page.textContent('#popup-title'); await P.audit('intro popup');
    await page.click('#popup-ok'); await sleep(300);
    if (await page.isVisible('#popup')) throw new Error('the popup stays open after Continue');
    return t;
  });

  await P.step('walk with W A S D', async () => {
    const a = await P.st(); const moved = [];
    for (const k of ['w', 'd', 's', 'a']) { const b = await P.st(); await P.hold([k], 700); const c = await P.st(); moved.push(Math.hypot(c.hero.x - b.hero.x, c.hero.z - b.hero.z)); }
    await P.hold(['w', 'd'], 600);
    if (moved.some(m => m < 1)) bug('high', 'input', 'a WASD key does not move the hero', `${P.tag}: moved ${moved.map(m => m.toFixed(1)).join(', ')} m for w,d,s,a from ${a.hero.x},${a.hero.z}`);
    const still = await P.ev(async () => { const h = window.__ad.G.hero, x = h.x, z = h.z; await new Promise(r => setTimeout(r, 500)); return Math.hypot(h.x - x, h.z - z); });
    if (still > 0.05) bug('high', 'input', 'the hero keeps walking after the keys are released', `${still.toFixed(2)} m in 0.5 s`);
    // a key held while the window loses focus must not stay down
    await page.keyboard.down('w'); await sleep(200); await P.ev(() => window.dispatchEvent(new Event('blur'))); await sleep(100); await page.keyboard.up('w');
    const drift = await P.ev(async () => { const h = window.__ad.G.hero, x = h.x, z = h.z; await new Promise(r => setTimeout(r, 400)); return Math.hypot(h.x - x, h.z - z); });
    if (drift > 0.05) bug('high', 'input', 'a key held when the window lost focus stays down', `${drift.toFixed(2)} m`);
    return `moved ${moved.map(m => m.toFixed(1)).join(' / ')} m`;
  });

  await P.step('click the ground to walk', async () => {
    const a = await P.st(); let best = null;
    for (const [dx, dz] of [[6, -5], [-6, 5], [5, 6], [-5, -6]]) if (await P.hitAt(a.hero.x + dx, a.hero.z + dz) === 'ground') { best = [a.hero.x + dx, a.hero.z + dz]; break; }
    if (!best) return 'no clear ground on screen';
    await P.clickWorld(best[0], best[1], { y: 0 }); await sleep(2600);
    const b = await P.st(), d = Math.hypot(b.hero.x - best[0], b.hero.z - best[1]);
    if (d > 1) bug('high', 'input', 'a click on open ground does not walk the hero there', `${d.toFixed(1)} m short after 2.6 s`);
    return `${d.toFixed(2)} m from the clicked spot`;
  });

  await P.step('mouse wheel zoom in and out', async () => {
    const z0 = await P.ev(() => window.__ad.rig.zoom);
    await page.mouse.move(800, 450);
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, -120); await sleep(60); } await sleep(500); const zin = await P.ev(() => window.__ad.rig.zoom);
    await P.shot('zoom-in'); await P.audit('zoomed in');
    for (let i = 0; i < 12; i++) { await page.mouse.wheel(0, 120); await sleep(60); } await sleep(700); const zout = await P.ev(() => window.__ad.rig.zoom);
    await P.shot('zoom-out'); await P.audit('zoomed out');
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -120); await sleep(40); } await sleep(500);
    if (!(zin > z0 && zout < z0)) bug('med', 'camera', 'the mouse wheel does not zoom both ways', `${z0} -> in ${zin} -> out ${zout}`);
    return `zoom ${z0.toFixed(2)} -> ${zin.toFixed(2)} -> ${zout.toFixed(2)}`;
  });

  await P.step('quest giver: walk up, E, accept, Esc', async () => {
    const it = await P.thing('giver'); if (!it) return 'no giver in this zone';
    await P.useKey(it.id); await sleep(400);
    if (!(await page.isVisible('#panel-npc'))) throw new Error('E on a quest giver opened nothing');
    await P.audit('npc window');
    const btn = await page.$('#npc [data-acc]'); if (btn) { await btn.click(); await sleep(200); }
    await P.shot('quest-accepted');
    await P.key('Escape'); await sleep(200);
    if (await page.isVisible('#panel-npc')) bug('med', 'input', 'Esc does not close the quest giver window', '');
    return `${it.label}: ${(await P.st()).quests.join('; ') || 'no quest taken'}`;
  });

  await P.step('story npc: click them (the game walks there and talks)', async () => {
    const it = await P.thing('story'); if (!it) return 'no story npc here';
    await P.useClick(it.id); await sleep(300);
    if (!(await page.isVisible('#panel-npc'))) throw new Error('clicking a story npc opened nothing');
    await P.audit('story npc'); await P.shot('story-npc');
    const s0 = (await P.st()).story.join();
    await P.hold(['s'], 2500); await sleep(300);
    if (await page.isVisible('#panel-npc')) bug('low', 'ui', 'a townsperson\'s window stays open after you walk away from them', it.label);
    await P.closeWindows();
    return `${it.label}: ${s0}`;
  });

  await P.step('fight: Tab, skills 1-6, click to attack', async () => {
    const before = await P.st();
    const r = await P.fight({ seconds: 80, until: async () => { const s = await P.st(); return s.hero.level > before.hero.level || s.hero.xp - before.hero.xp >= 25; } });
    const s = await P.st();
    if (r.died) return 'died in the first fight';
    if (s.hero.xp === before.hero.xp && s.hero.level === before.hero.level) bug('high', 'combat', '80 s of fighting with real input earned no XP', JSON.stringify({ casts: r.casts, target: s.target, monsters: s.monsters.length }));
    return `xp ${before.hero.xp} -> ${s.hero.xp} (level ${s.hero.level}), ${r.casts} key presses, hp ${s.hero.hp}/${s.hero.maxHp}`;
  });
  await P.frames('combat', 6, 100);

  await P.step('loot: click what dropped', async () => {
    let got = 0, tried = 0; const b0 = (await P.st()).bag.used;
    for (let i = 0; i < 5; i++) {
      const g = await P.ev(() => { const G = window.__ad.G, h = G.hero; return G.ground.map(g => ({ id: g.id, name: g.item.name, x: g.x, z: g.z, d: Math.hypot(g.x - h.x, g.z - h.z) })).sort((a, b) => a.d - b.d)[0]; });
      if (!g) break; tried++;
      await P.walkTo(g.x, g.z, { range: 5, timeout: 20000, why: 'toward loot' });
      const what = await P.hitAt(g.x, g.z);
      const p = await P.at(g.x, g.z, 0.6);
      if (!p.free) { await P.walkTo(g.x, g.z, { range: 0.8, timeout: 8000, keys: true }); continue; }
      await page.mouse.click(p.sx, p.sy); await sleep(2200);
      const still = await P.ev(id => window.__ad.G.ground.some(x => x.id === id), g.id);
      if (!still) got++;
      else { bug('med', 'loot', 'a click on loot lying on the ground does not pick it up', `${P.tag}: ${g.name} at ${g.x.toFixed(1)},${g.z.toFixed(1)}; the click resolves to "${what}"; log: ${(await P.st()).log.slice(-2).join(' | ')}`); await P.shot('loot-not-picked'); break; }
    }
    const s = await P.st(); return `picked up ${got}/${tried}; bag ${b0} -> ${s.bag.used}: ${s.bag.items.filter(Boolean).join(', ')}`;
  });

  await P.step('gather: learn the skills (K), then E on a node', async () => {
    await P.closeWindows();
    await P.key('k'); await sleep(300);
    if (!(await page.isVisible('#panel-craft'))) throw new Error('K does not open professions');
    await P.audit('professions window');
    for (const s of ['herbalism', 'mining', 'skinning']) { await page.click(`#craft [data-sec="${s}"]`).catch(() => { }); await sleep(120); }
    await P.shot('professions'); await P.key('k'); await sleep(200);
    const node = await P.thing('node'); if (!node) return 'no node in this zone';
    const bag0 = (await P.st()).bag.used;
    await P.ev(() => window.__ad.heal());   // CHEAT: the walk to the node is the test
    await P.useKey(node.id, { range: 1.3 }); await sleep(600);
    const s = await P.st();
    const corpse = await P.thing('skin'); let skin = '';
    if (corpse) { await P.useKey(corpse.id, { range: 1.3 }).catch(e => { skin = ' (skin: ' + e.message + ')'; }); await sleep(400); skin ||= '; skinned: ' + (await P.st()).log.at(-1); }
    return `${node.label}: bag ${bag0} -> ${s.bag.used}; ${s.log.at(-1)}${skin}`;
  });

  await P.step('windows: B C L M K H O each open, audit, close', async () => {
    const out = [];
    for (const [k, id] of [['b', 'bag'], ['c', 'char'], ['l', 'quests'], ['m', 'map'], ['k', 'craft'], ['h', 'help'], ['o', 'settings']]) {
      await P.key(k); await sleep(350);
      if (!(await page.isVisible('#panel-' + id))) { bug('high', 'input', `key ${k.toUpperCase()} does not open the ${id} window`, ''); continue; }
      await P.audit('window ' + id); await P.shot('window-' + id);
      await P.key(k); await sleep(200);
      if (await page.isVisible('#panel-' + id)) bug('med', 'input', `key ${k.toUpperCase()} does not close the ${id} window again`, '');
      out.push(id);
    }
    // the menu buttons do the same with the mouse
    for (const id of ['bag', 'char', 'quests', 'map', 'craft', 'help', 'settings']) { await page.click(`#menubar button[data-panel="${id}"]`); await sleep(120); if (!(await page.isVisible('#panel-' + id))) bug('high', 'input', `the ${id} menu button opens nothing`, ''); }
    await sleep(300); await P.audit('all seven windows open'); await P.shot('all-windows');
    // drag one by its title bar
    await P.closeWindows(); await P.key('b'); await sleep(300);
    const hb = await (await page.$('#panel-bag header')).boundingBox();
    await page.mouse.move(hb.x + 40, hb.y + hb.height / 2); await page.mouse.down(); await page.mouse.move(hb.x - 160, hb.y + 120, { steps: 8 }); await page.mouse.up(); await sleep(150);
    const hb2 = await (await page.$('#panel-bag header')).boundingBox();
    if (Math.abs(hb2.x - hb.x) < 50) bug('med', 'ui', 'a window does not move when dragged by its title bar', `bag header ${hb.x | 0} -> ${hb2.x | 0}`);
    await P.audit('window dragged'); await P.closeWindows();
    await P.key('o'); await sleep(200); await page.click('#settings [data-act="wins"]').catch(() => { }); await P.closeWindows();
    return out.join(' ');
  });

  await P.step('bag: tooltips, lock a slot, wear gear, tooltips at the screen edge', async () => {
    await P.ev(() => window.__ad.give('gear'));   // CHEAT: a piece of gear to wear, so the compare tooltip shows
    await P.key('b'); await sleep(300);
    const n = await page.$$eval('#bag .islot.has', l => l.length);
    let tips = 0;
    for (let i = 1; i <= Math.min(8, n); i++) { await page.hover(`#bag .islot.has >> nth=${i - 1}`); await sleep(120); if (await page.isVisible('#tooltip')) { tips++; await P.audit('bag tooltip'); } }
    await P.shot('bag-tooltip');
    if (n && tips < Math.min(8, n)) bug('med', 'ui', 'a bag item shows no tooltip on hover', `${tips}/${n}`);
    await page.click('#bag .islot.has >> nth=0', { button: 'right' }); await sleep(150);
    const prot = (await P.st()).bag.protected.length;
    if (n && !prot) bug('med', 'input', 'right-click on a bag slot does not lock it', '');
    const gi = await P.ev(() => window.__ad.G.char.bag.slots.findIndex(x => x && x.type === 'gear'));
    const worn0 = Object.keys((await P.st()).equip).length;
    if (gi >= 0) { await page.dblclick(`#bag .islot[data-i="${gi}"]`); await sleep(300); }
    if (await page.isVisible('#tooltip')) { const ok = await P.ev(() => { const t = document.querySelector('#tooltip').getBoundingClientRect(); const e = document.elementFromPoint(Math.max(0, t.left - 6), Math.max(0, t.top - 6)); return !!e; }); await P.shot('tooltip-after-equip'); void ok; }
    await page.mouse.move(800, 200); await sleep(200);
    if (await page.isVisible('#tooltip')) bug('med', 'ui', 'a tooltip stays up after the pointer left the bag (the item under it was worn)', '');
    await P.key('c'); await sleep(300); await P.audit('bag + character'); await P.shot('bag-and-character');
    const g = await page.$('#charsheet .gs[class*="q-"]'); if (g) { await g.hover(); await sleep(150); await P.audit('character tooltip'); await P.shot('char-tooltip'); }
    // tooltips against the right and bottom edges: drag the bag into the corner and hover its last filled slot
    const hb = await (await page.$('#panel-bag header')).boundingBox();
    await page.mouse.move(hb.x + 40, hb.y + 10); await page.mouse.down(); await page.mouse.move(1900, 1200, { steps: 6 }); await page.mouse.up(); await sleep(200);
    await P.audit('bag dragged into the corner');
    if (n) { await page.hover(`#bag .islot.has >> nth=${Math.max(0, n - 1)}`).catch(() => { }); await sleep(150); await P.audit('tooltip in the corner'); await P.shot('tooltip-corner'); }
    await P.key('Escape'); await sleep(200);
    if (await page.isVisible('#panel-bag') || await page.isVisible('#panel-char')) bug('med', 'input', 'Esc does not close the open windows', '');
    if (await page.isVisible('#tooltip')) bug('med', 'ui', 'a tooltip stays on screen after Esc closed its window', '');
    await P.key('o'); await sleep(200); await page.click('#settings [data-act="wins"]').catch(() => { }); await P.closeWindows();
    const s = await P.st(); return `${n} filled slots, ${tips} tooltips, locked ${prot}, wearing ${worn0} -> ${Object.keys(s.equip).length}`;
  });

  await P.step('skill bar: hover every skill, click a skill', async () => {
    const n = await page.$$eval('#skillbar .slot', l => l.length);
    for (let i = 1; i <= n; i++) { await page.hover(`#skillbar .slot:nth-child(${i})`); await sleep(100); if (!(await page.isVisible('#tooltip'))) bug('med', 'ui', `skill ${i} shows no tooltip`, ''); else await P.audit('skill tooltip ' + i); }
    await P.shot('skill-tooltip');
    await page.click('#skillbar .slot:nth-child(1)');
    await page.mouse.move(800, 300); await sleep(150);
    if (await page.isVisible('#tooltip')) bug('med', 'ui', 'the skill tooltip stays up after the pointer left the bar', '');
    for (const sel of ['#me', '#topright .mapring', '#gold', '#xpbar', '#tracker']) { await page.hover(sel).catch(() => { }); await sleep(100); await P.audit('hover ' + sel); }
    return `${n} skills`;
  });

  await P.step('chat: Enter, type, send; /help; hotkeys do not leak; nothing stuck', async () => {
    await P.key('Enter'); await sleep(150);
    const focused = await P.ev(() => document.activeElement?.id);
    if (focused !== 'chatin') throw new Error('Enter does not focus the chat box (focus on ' + focused + ')');
    const open0 = await P.ev(() => [...document.querySelectorAll('.panel:not(.hidden)')].map(e => e.id).join());
    const h0 = await P.st();
    await page.keyboard.type('hello block, wasd 123 bcklmo e', { delay: 15 }); await P.shot('chat-typing');
    const open1 = await P.ev(() => [...document.querySelectorAll('.panel:not(.hidden)')].map(e => e.id).join());
    const h1 = await P.st();
    if (open1 !== open0) bug('high', 'input', 'typing in chat opens windows (hotkeys leak through the chat box)', open1);
    if (Math.hypot(h1.hero.x - h0.hero.x, h1.hero.z - h0.hero.z) > 0.2) bug('high', 'input', 'typing in chat walks the hero', '');
    await P.key('Enter'); await sleep(250);
    await P.key('Enter'); await page.keyboard.type('/help', { delay: 15 }); await P.key('Enter'); await sleep(250);
    for (const c of ['/who', '/roll', '/loc', '/e waves', '/nonsense']) { await P.key('Enter'); await page.keyboard.type(c, { delay: 10 }); await P.key('Enter'); await sleep(120); }
    await P.audit('chat'); await P.shot('chat-help');
    const logTxt = await page.textContent('#log');
    if (!/hello block/.test(logTxt)) bug('med', 'chat', 'a sent chat line does not show in the log', logTxt.slice(-200));
    for (const f of ['loot', 'quest', 'warn', 'chat', 'all']) { await page.click(`#chat .tabs b[data-f="${f}"]`); await sleep(80); await P.audit('chat tab ' + f); }
    // walking while the chat box has focus: W must type, not walk; Esc gives the keys back
    await P.key('Enter'); await page.keyboard.down('w'); await sleep(300); await page.keyboard.up('w'); await P.key('Escape'); await sleep(100);
    await P.checkWalkAfter('after leaving chat with Esc');
    const moved = await P.ev(async () => { const h = window.__ad.G.hero, x = h.x, z = h.z; await new Promise(r => setTimeout(r, 300)); return Math.hypot(h.x - x, h.z - z); });
    if (moved > 0.05) bug('high', 'input', 'the hero walks by itself after chatting (a key stuck down)', `${moved.toFixed(2)} m`);
    return `log ends: ${logTxt.slice(-70)}`;
  });

  await P.step('settings: every graphics tier, nameplates, UI size 80-130%, toggles', async () => {
    await P.closeWindows(); await P.key('o'); await sleep(300); await P.audit('settings');
    const btns = await page.$$eval('#settings .seg button', l => l.map(b => b.dataset.set));
    for (const b of btns) { await page.click(`#settings .seg button[data-set="${b}"]`); await sleep(400); await P.audit('settings ' + b); }
    await P.shot('settings');
    for (const t of await page.$$eval('#settings .tog', l => l.map(b => b.dataset.set))) { await page.click(`#settings .tog[data-set="${t}"]`); await sleep(120); }
    await page.click('#settings [data-act="defaults"]').catch(() => { }); await sleep(200);
    await P.closeWindows();
    for (const v of ['130', '80', '100']) {
      await P.key('o'); await sleep(200);
      await page.$eval('#settings input[data-k="uiScale"]', (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
      await sleep(300); await P.closeWindows(); await sleep(150);
      await P.audit('HUD at UI size ' + v + '%'); await P.shot('ui-scale-' + v);
      if (v !== '100') { await P.key('b'); await P.key('c'); await sleep(300); await P.audit('windows at UI size ' + v + '%'); await P.shot('ui-scale-windows-' + v); await P.closeWindows(); }
    }
    return btns.join(' ');
  });

  await P.step('Esc with nothing open: the game menu; Resume; Esc closes it again', async () => {
    const menu = () => P.ev(() => !!window.__ad.ui.menu?.().sys || !document.querySelector('#panel-settings').classList.contains('hidden'));
    await P.closeWindows(); await P.key('Escape'); await sleep(300); if (!(await menu())) { await P.key('Escape'); await sleep(300); }   // the first Esc may only drop the target
    const open1 = await menu(); await P.audit('game menu'); await P.shot('game-menu');
    if (!open1) bug('med', 'input', 'Esc with nothing open does not bring up the game menu', '');
    const b0 = await P.st(); await P.hold(['w'], 400); const b1 = await P.st();
    const walked = Math.hypot(b1.hero.x - b0.hero.x, b1.hero.z - b0.hero.z) > 0.5;
    for (const sub of ['settings', 'keys', 'help']) { if (!(await page.isVisible(`[data-sys="${sub}"]`).catch(() => false))) continue; await page.click(`[data-sys="${sub}"]`); await sleep(300); await P.audit('game menu > ' + sub); await P.shot('menu-' + sub); await P.closeWindows(); await P.key('Escape'); await sleep(250); }
    if (!(await menu())) { await P.key('Escape'); await sleep(250); }
    await P.key('Escape'); await sleep(300);
    const open2 = await menu();
    if (open2) { bug('med', 'input', 'Esc does not close the game menu', ''); await page.click('[data-sys="resume"]').catch(() => { }); await P.closeWindows(); }
    await P.checkWalkAfter('after closing the game menu');
    return `menu ${open1} -> ${open2}${walked ? '; W walks the hero behind the open menu' : ''}`;
  });

  await P.step('world map: hover zones, travel by clicking a neighbour', async () => {
    await P.ev(() => window.__ad.heal());
    const t0 = Date.now(); while (await P.ev(() => window.__ad.G.inCombat()) && Date.now() - t0 < 15000) await sleep(500);
    await P.key('m'); await sleep(400); await P.audit('world map'); await P.shot('map');
    const opts = await P.ev(() => window.__ad.G.travelOptions());
    const s0 = await P.st();
    let tips = 0;
    for (const z of await page.$$eval('#worldmap g.z', l => l.slice(0, 40).map(g => g.dataset.z))) { const hit = await page.$(`#worldmap g.z[data-z="${z}"]`); const bb = hit && await hit.boundingBox(); if (!bb) continue; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(40); if (await page.isVisible('#tooltip')) { tips++; if (tips % 6 === 0) await P.audit('map tooltip ' + z); } }
    await P.shot('map-hover');
    if (!tips) bug('med', 'ui', 'no zone on the world map shows a tooltip on hover', '');
    const to = opts[0]?.to;
    const g = to && await page.$(`#worldmap g.z.go[data-z="${to}"]`);
    if (!g) { bug('med', 'travel', 'the map marks no neighbour as "travel there now"', JSON.stringify(opts)); return 'no go zone'; }
    const bb = await g.boundingBox(); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await P.waitWorld(900);
    const s1 = await P.st();
    if (s1.zone === s0.zone && s1.mode === s0.mode) bug('high', 'travel', 'clicking a neighbouring zone on the map does not travel', `${to}: ${s1.log.at(-1)}`);
    if (await page.isVisible('#tooltip')) bug('med', 'ui', 'the map tooltip stays up after travelling', '');
    await P.closeModals();
    return `${s0.zone || s0.mode} -> ${s1.zone || s1.mode}, ${tips} zone tooltips`;
  });
  await P.frames('after-travel', 4, 150);

  await P.step('take a road on foot: walk to the exit sign, E', async () => {
    const s = await P.st();
    const ex = await P.thing('exit'); if (!ex) return 'no exits here';
    await P.ev(() => { window.__ad.G.hero.maxHp = 1e5; window.__ad.heal(); });   // CHEAT: the walk is the test, not the monsters on the way
    const t0 = Date.now();
    await P.walkTo(ex.x, ex.z, { range: 3, timeout: 120000, why: 'the road out: ' + ex.label });
    await P.useKey(ex.id, { range: 1.4 }); await P.waitWorld(900);
    const s1 = await P.st();
    if (s1.zone === s.zone && s1.mode === s.mode) bug('high', 'travel', 'walking to an exit sign and pressing E does not leave the zone', `${ex.label}; ${s1.log.at(-1)}`);
    return `${ex.label} (${ex.d.toFixed(0)} m, ${((Date.now() - t0) / 1000).toFixed(0)} s) -> ${s1.zone || s1.mode}`;
  });
  await P.ctx.close();
}

// ---- B: the town and the shop
async function segTown(browser, gfx) {
  const P = new Player(await open(browser, { gfx, label: 'town ' + gfx }), `b-town-${gfx}`);
  const page = P.page;
  await createCharacter(P, { race: 'brassborn', cls: 'stocker', name: 'Tillkeeper', ruleset: 'pve' });
  await P.closeModals();
  await P.step('to Brindlemarket', async () => {
    await P.ev(() => { const A = window.__ad; A.closeModals(); A.setLevel(6); A.give('gold', 900); A.give('bat_wings', 4); A.heal(); A.teleport('town'); });   // CHEAT: level 6, 900g, the town
    await P.waitWorld(900); await P.closeModals();
    const s = await P.st(); if (s.mode !== 'town') throw new Error('not in town: ' + s.mode);
    await P.audit('town');
    return 'in town at level 6 with 900g (cheat)';
  });
  await P.frames('town', 4, 150);

  await P.step('town: walk a lap of the square (keys), nothing blocks the streets', async () => {
    const pts = [[0, 6], [-9, 6], [-18, 0], [-13, 14], [0, 14], [10, 12], [18, 0], [8, -6], [0, 2]];
    const t0 = Date.now(); let far = 0;
    for (const [x, z] of pts) far = Math.max(far, await P.walkTo(x, z, { range: 2, timeout: 25000, why: 'town lap' }));
    await P.audit('town lap');
    return `${pts.length} points in ${((Date.now() - t0) / 1000).toFixed(0)} s, worst miss ${far.toFixed(1)} m`;
  });

  await P.step('pawnbroker: E, hover, sell with a click, walk away closes it', async () => {
    await P.closeWindows();
    await P.useKey('vendor'); await sleep(400);
    if (!(await page.isVisible('#panel-vendor'))) throw new Error('E at the pawnbroker opens nothing');
    await P.audit('vendor'); await page.hover('#vendor tr[data-i]').catch(() => { }); await sleep(150); await P.audit('vendor tooltip'); await P.shot('vendor');
    const g0 = (await P.st()).gold; await page.click('#vendor button').catch(() => { }); await sleep(250);
    const g1 = (await P.st()).gold;
    if (g1 <= g0) bug('high', 'shop', 'Sell at the pawnbroker pays nothing', `${g0} -> ${g1}`);
    if (await page.isVisible('#tooltip')) { await page.mouse.move(800, 120); await sleep(150); if (await page.isVisible('#tooltip')) bug('med', 'ui', 'the vendor tooltip stays up after its row was sold', ''); }
    await P.hold(['s'], 1800); await sleep(300);
    if (await page.isVisible('#panel-vendor')) bug('low', 'ui', 'the vendor window stays open after walking away', '');
    await P.closeWindows();
    return `gold ${g0} -> ${g1}`;
  });

  await P.step('smithy: click the door, pick a craft, buy supplies, craft', async () => {
    await P.useClick('smithy'); await sleep(400);
    if (!(await page.isVisible('#panel-craft'))) throw new Error('clicking the smithy opens nothing');
    await page.click('#craft [data-prim="alchemist"]'); await sleep(250);
    await page.click('#craft [data-prim="tailor"]'); await sleep(250);
    if (!(await page.isVisible('#confirm'))) bug('med', 'craft', 'switching the primary craft asks for no confirmation', '');
    else { await P.audit('craft switch confirm'); await page.click('#confirm-yes'); await sleep(200); }
    await P.audit('craft with a primary');
    const n = await page.$$eval('#craft .recipe', l => l.length);
    let made = 'nothing craftable';
    for (let i = 0; i < Math.min(n, 5); i++) {
      await page.click(`#craft .recipe >> nth=${i}`); await sleep(150);
      for (let k = 0; k < 8 && await page.$('#craft .mats .miss'); k++) { const buys = await page.$$eval('#craft [data-buy]', l => l.length); for (let j = 0; j < buys; j++) { await page.click(`#craft [data-buy] >> nth=${j}`).catch(() => { }); await sleep(30); } }
      if (await page.isEnabled('#docraft').catch(() => false)) { await page.click('#docraft'); await sleep(300); await P.audit('crafted'); await page.hover('#craft .qroll .itag').catch(() => { }); await sleep(150); await P.audit('crafted tooltip'); await P.shot('crafted'); made = (await page.textContent('#craft .qroll').catch(() => 'crafted')); break; }
    }
    await P.shot('craft'); await P.closeWindows();
    return `${n} recipes; ${String(made).slice(0, 80)}`;
  });

  await P.step('your store: E at the door; place a shelf with the mouse; R rotates; right-click cancels', async () => {
    await P.useKey('store'); await P.waitWorld(900);
    let s = await P.st(); if (s.mode !== 'shop') throw new Error('E at the store door did not enter the shop: ' + s.mode);
    await P.audit('shop'); await P.shot('shop-empty');
    const f0 = s.shop.fixtures.length, g0 = s.gold;
    await page.click('#buildbtns button[data-type="fix_shelf"]'); await sleep(150);
    let placed = null;
    for (const [fx, fz] of [[2, 2], [6, 2], [10, 2], [3, 6], [9, 7], [12, 4], [5, 4], [1, 8]]) {
      const w = await P.ev(([x, z]) => { const SH = window.__ad.G.shop; return [x + 1 - SH.w / 2, z + 0.5 - SH.d / 2]; }, [fx, fz]);
      const p = await P.at(w[0], w[1], 0); if (!p.free) continue;
      await page.mouse.move(p.sx - 30, p.sy); await page.mouse.move(p.sx, p.sy, { steps: 3 }); await sleep(120);
      if (!placed) await P.shot('shop-ghost');
      await page.mouse.click(p.sx, p.sy); await sleep(200);
      if ((await P.st()).shop.fixtures.length > f0) { placed = [fx, fz]; break; }
    }
    if (!placed) bug('high', 'shop', 'could not place a shelf with the mouse anywhere on the shop floor', (await P.st()).log.slice(-2).join(' | '));
    await P.key('r'); await sleep(80); await page.mouse.move(700, 420); await sleep(100); await P.shot('shop-ghost-rotated');
    await page.mouse.click(700, 420, { button: 'right' }); await sleep(150);
    if (await P.ev(() => !!document.querySelector('#buildbtns button.on'))) bug('med', 'shop', 'right-click does not cancel placing a fixture', '');
    s = await P.st();
    await P.shot('shop-placed');
    return `fixtures ${f0} -> ${s.shop.fixtures.length} at ${placed}, gold ${g0} -> ${s.gold}`;
  });

  await P.step('your store: click a shelf, drag stock from the bag, set a price, open the doors, hire', async () => {
    let s = await P.st();
    const shelf = s.shop.fixtures.find(f => f.type !== 'fix_checkout');
    const fw = await P.ev(id => { const SH = window.__ad.G.shop, f = SH.fixtures.find(x => x.id === id); return [f.x + 0.5 - SH.w / 2, f.z + 0.5 - SH.d / 2]; }, shelf.id);
    await P.clickWorld(fw[0], fw[1], { y: 0.4 }); await sleep(400);
    if (!(await page.isVisible('#panel-fixture'))) { bug('high', 'shop', 'clicking a fixture does not open its window', JSON.stringify(shelf)); await P.ev(id => window.__ad.panel('fixture'), shelf.id); await sleep(200); }
    await P.audit('fixture + bag'); await P.shot('fixture');
    let stocked = 0;
    for (let k = 0; k < 4; k++) {
      const gi = await P.ev(() => window.__ad.G.char.bag.slots.findIndex(x => x && x.type === 'good'));
      const dst = await page.$('#fixture .fslot .emptyslot'); if (gi < 0 || !dst) break;
      const before = (await P.st()).shop.fixtures.reduce((a, f) => a + f.stocked, 0);
      await page.dragAndDrop(`#bag .islot[data-i="${gi}"]`, '#fixture .fslot .emptyslot'); await sleep(300);
      const after = (await P.st()).shop.fixtures.reduce((a, f) => a + f.stocked, 0);
      if (after > before) stocked++; else { bug('high', 'shop', 'dragging a good from the bag onto a shelf slot does not stock it', (await P.st()).log.slice(-2).join(' | ')); break; }
    }
    if (await page.isVisible('#tooltip')) bug('low', 'ui', 'a tooltip is left up after a drag from the bag', '');
    const price = await page.$('#fixture .pricelabel input');
    if (price) { await price.fill('3'); await price.press('Enter'); await sleep(150); const v = await P.ev(() => window.__ad.G.shop.fixtures.flatMap(f => f.slots).find(x => x.item)?.price); if (v !== 3) bug('med', 'shop', 'typing a price on the tag and pressing Enter does not set it', 'price is ' + v); }
    await P.audit('fixture stocked'); await P.shot('shop-stocked');
    // typing a number in the price box must not fire the skill keys / hotkeys
    await P.closeWindows();
    await page.click('#btn-open'); await sleep(300);
    await page.click('#btn-hire'); await sleep(250); await P.audit('hire'); await page.click('#hire button:not([disabled])').catch(() => { }); await sleep(150); await P.shot('hire'); await P.closeWindows();
    await page.click('#btn-ledger'); await sleep(250); await P.audit('ledger'); await P.closeWindows();
    s = await P.st(); if (!s.shop.open) bug('high', 'shop', 'Open doors does not open the shop', '');
    return `stocked ${stocked} slots, open ${s.shop.open}, cashier ${s.shop.cashier}`;
  });

  await P.step('your store: customers come, look, buy (up to 75 s)', async () => {
    const t0 = Date.now(); let s, peak = 0; const emotes = new Set();
    while (Date.now() - t0 < 75000) { await sleep(2500); s = await P.st(); peak = Math.max(peak, s.shop.customers.length); for (const c of s.shop.customers) if (c.emote) emotes.add(c.emote); if (s.shop.sales >= 2) break; if (peak && Date.now() - t0 > 20000 && emotes.size && s.shop.sales >= 1) break; }
    await P.frames('shop-open', 5, 200); await P.audit('shop open');
    if (!peak) bug('high', 'shop', 'no customer came into an open, stocked shop in 75 s', JSON.stringify(s.shop));
    else if (!s.shop.sales) bug('med', 'shop', 'customers came but nothing sold at 3g in 75 s', JSON.stringify(s.shop));
    await page.click('#btn-ledger'); await sleep(250); await P.audit('ledger with entries'); await P.shot('ledger'); await P.closeWindows();
    return `peak ${peak} customers, ${s.shop.sales} sales, emotes ${[...emotes].join('/') || 'none'}, gold ${s.gold}`;
  });

  await P.step('your store: sell a fixture back (right-click), close up, leave by the door', async () => {
    await page.click('#btn-open').catch(() => { }); await sleep(200);
    await P.useKey('exit', { range: 1.6 }); await P.waitWorld(900);
    const s = await P.st(); if (s.mode !== 'town') throw new Error('still in ' + s.mode);
    return s.mode;
  });

  await P.step('visit a neighbour: click the house, hover the list, buy, leave', async () => {
    const h = await P.thing('house'); if (!h) throw new Error('no neighbour houses in town');
    await P.walkTo(h.x, h.z, { range: 7, why: 'toward ' + h.label });
    await P.useClick(h.id); await P.waitWorld(900);
    let s = await P.st(); if (s.mode !== 'visit') throw new Error('clicking a neighbour\'s door did not enter their shop: ' + s.mode);
    await P.audit('visit'); await P.shot('visit');
    const g0 = s.gold, b0 = s.bag.used;
    await page.hover('#visit tr').catch(() => { }); await sleep(150); await P.audit('visit tooltip');
    const can = await page.$('#visit button:not([disabled])');
    if (can) { await can.click(); await sleep(500); }
    s = await P.st();
    if (can && s.gold >= g0) bug('high', 'shop', 'Buy in a neighbour shop takes no gold', s.log.slice(-2).join(' | '));
    if (can && s.bag.used <= b0 && !/stack|added/i.test(s.log.at(-1) || '')) bug('low', 'shop', 'a purchase did not add a bag slot (may have stacked)', s.log.at(-1));
    await P.closeWindows(); await sleep(100);
    await P.shot('visit-room');
    await P.useKey('exit', { range: 1.6 }); await P.waitWorld(900);
    const s2 = await P.st(); if (s2.mode !== 'town') bug('high', 'travel', 'cannot leave a neighbour shop by its door', s2.mode);
    return `${h.label}: gold ${g0} -> ${s.gold}, bag ${b0} -> ${s.bag.used}; back in ${s2.mode}`;
  });

  await P.step('town at night and every other townsperson: click each NPC', async () => {
    const list = await P.ev(() => window.__ad.interactables().filter(o => o.kind === 'giver' || o.kind === 'story').map(o => o.id));
    let ok = 0;
    for (const id of list) { await P.closeWindows(); try { await P.useKey(id); await sleep(300); if (await page.isVisible('#panel-npc')) { ok++; await P.audit('npc ' + id); } else bug('med', 'quests', 'E at a townsperson opens nothing', id); } catch (e) { bug('med', 'quests', 'could not reach a townsperson', `${id}: ${e.message}`); } }
    await P.shot('town-npc'); await P.closeWindows();
    return `${ok}/${list.length} townspeople talk`;
  });
  await P.ctx.close();
}

// ---- C: the group, the dungeon, dying, the gate and Grubb
async function segDungeon(browser, gfx) {
  const P = new Player(await open(browser, { gfx, label: 'dungeon ' + gfx }), `c-dung-${gfx}`);
  const page = P.page;
  await createCharacter(P, { race: 'tuskling', cls: 'butcher', name: 'Cleaver', ruleset: 'pve' });
  await P.closeModals();
  await P.step('to Brindlemarket at level 6', async () => {
    await P.ev(() => { const A = window.__ad; A.closeModals(); A.setLevel(6); A.dress('uncommon', 6); A.heal(); A.teleport('town'); });   // CHEAT
    await P.waitWorld(900); await P.closeModals();
    return (await P.st()).mode;
  });

  await P.step('guild hall: E, invite a full group with clicks, remove one, invite again', async () => {
    await P.useKey('guild'); await sleep(400);
    if (!(await page.isVisible('#panel-party'))) throw new Error('E at the guild hall opens nothing');
    for (let i = 0; i < 6; i++) { if (!(await page.$('#partyboard [data-inv]'))) break; await page.click('#partyboard [data-inv]'); await sleep(150); }
    await P.audit('party board'); await P.shot('party-board');
    const n1 = (await P.st()).party.length;
    await page.click('#partyboard [data-rm]').catch(() => { }); await sleep(150); const n2 = (await P.st()).party.length;
    if (n1 > 1 && n2 !== n1 - 1) bug('med', 'party', 'Remove on the party board does not remove', `${n1} -> ${n2}`);
    await page.click('#partyboard [data-inv]').catch(() => { }); await sleep(150);
    await P.closeWindows();
    const s = await P.st();
    if (s.party.length < 2) bug('high', 'party', 'nobody could be invited at the guild hall', '');
    return `party of ${s.party.length}: ${s.party.join(', ')}`;
  });

  await P.step('dungeon: the trapdoor (E), in with the group', async () => {
    await P.useKey('cellar'); await P.waitWorld(1200);
    const s = await P.st(); if (s.mode !== 'dungeon') throw new Error('E at the trapdoor did not enter the dungeon: ' + s.mode);
    await P.audit('dungeon'); await P.frames('dungeon-arrive', 4, 150);
    const allies = await P.ev(() => window.__ad.G.world.ents.filter(e => e.kind === 'ally').length);
    if (allies !== s.party.length - 1) bug('high', 'party', 'the group did not come into the dungeon', `${allies} allies for a party of ${s.party.length}`);
    const frames = await page.$$eval('#party > *', l => l.length);
    if (frames < allies) bug('med', 'ui', 'party frames missing for group members', `${frames} frames, ${allies} allies`);
    return `${s.dungeon}, ${allies} allies, ${frames} party frames, ${s.monsters.length} monsters`;
  });

  await P.step('dungeon: click-walk through doors (path finding), fight room to room with the group', async () => {
    const t0 = Date.now(); let died = false, casts = 0, kills0 = (await P.st()).monsters.length;
    while (Date.now() - t0 < 100000) {
      const m = await nearestMonster(P); if (!m) break;
      if (m.d > 12) await P.walkTo(m.x, m.z, { range: 9, timeout: 30000, why: 'through the dungeon to ' + m.name });
      const r = await P.fight({ seconds: 15 }); casts += r.casts || 0;
      if (r.died) { died = true; break; }
      if (kills0 - (await P.st()).monsters.length >= 6) break;
    }
    await P.frames('dungeon-fight', 5, 120); await P.audit('dungeon fight');
    const s = await P.st();
    if (!died && s.monsters.length >= kills0) bug('med', 'combat', 'a group killed nothing in the dungeon in 100 s', `${s.monsters.length} monsters, ${casts} presses`);
    return `${died ? 'died' : 'alive'} after ${((Date.now() - t0) / 1000).toFixed(0)} s, monsters ${kills0} -> ${s.monsters.length}, level ${s.hero.level}`;
  });

  await P.step('dungeon: heal an ally by clicking their party frame; pick up dungeon loot; open a chest', async () => {
    let s = await P.st(); if (s.mode !== 'dungeon') return 'not in the dungeon any more (' + s.mode + ')';
    const pf = await page.$('#party > *'); let tgt = '';
    if (pf) { await pf.click(); await sleep(150); tgt = (await P.st()).target || ''; if (!tgt) bug('low', 'ui', 'clicking a party frame does not target that ally', ''); }
    let got = 0;
    for (let i = 0; i < 4; i++) { const g = await P.ev(() => { const G = window.__ad.G, h = G.hero; return G.ground.map(g => ({ id: g.id, x: g.x, z: g.z, d: Math.hypot(g.x - h.x, g.z - h.z) })).sort((a, b) => a.d - b.d)[0]; }); if (!g) break; await P.walkTo(g.x, g.z, { range: 4, timeout: 15000, why: 'to dungeon loot' }); if (await P.clickWorld(g.x, g.z)) { await sleep(1800); if (!(await P.ev(id => window.__ad.G.ground.some(x => x.id === id), g.id))) got++; else break; } else break; }
    const ch = await P.thing('chest'); let chest = 'no chest';
    if (ch) { await P.ev(() => { window.__ad.G.hero.maxHp = 1e5; window.__ad.heal(); }); const d = await P.walkTo(ch.x, ch.z, { range: 2.2, timeout: 50000, why: 'to a chest' }); if (d <= 2.4) { await P.useKey(ch.id, { range: 1.4 }).then(() => { chest = 'opened'; }, e => { chest = e.message; }); await sleep(400); chest += ': ' + ((await P.st()).log.at(-1) || ''); } else chest = `could not reach it (${d.toFixed(1)} m)`; }   // CHEAT: hp for the walk
    await P.shot('chest');
    return `party frame target "${tgt}", loot ${got}, chest ${chest}`;
  });

  await P.step('dungeon: the boss room (framed camera, boss frame, mechanics on screen)', async () => {
    let s = await P.st(); if (s.mode !== 'dungeon') { await P.ev(() => window.__ad.teleport('dungeon', { dungeon: 'dun_root_cellar' })); await P.waitWorld(600); }
    await P.ev(() => { window.__ad.G.hero.maxHp = 3000; window.__ad.heal(); window.__ad.teleport('boss'); });   // CHEAT: stand at the boss door with a deep health pool
    await sleep(600);
    const r = await P.fight({ seconds: 35 });
    await P.frames('boss', 6, 120); await P.audit('boss fight');
    const cam = await P.ev(() => window.__ad.camera());
    if (cam.kind === 'dungeon_boss' && !cam.allOn) bug('med', 'camera', 'the boss fight is not all on screen', JSON.stringify(cam.points.filter(p => !p.on)));
    if (cam.kind !== 'dungeon_boss') bug('low', 'camera', 'the boss fight is not framed by the camera', JSON.stringify(cam).slice(0, 200));
    const tf = await page.isVisible('#targetframe') ? await page.$eval('#targetframe', e => e.className) : '';
    return `boss fight ${r.died ? 'lost' : 'going'}; camera ${cam.kind} view ${cam.view}; target frame "${tf}"`;
  });

  await P.step('die to a monster: the death window, Continue, walk on', async () => {
    let s = await P.st();
    if (!(await page.isVisible('#death'))) {
      // Use a fresh boss and no party. The group can kill the previous boss
      // or heal 5 HP to full before its next swing.
      await P.ev(() => {
        const A = window.__ad, G = A.G;
        for (const ally of G.party.filter(p => !p.me)) G.leaveParty(ally.id);
        A.teleport('dungeon', { dungeon: 'dun_root_cellar', seed: 5 });
        A.teleport('boss');
        G.hero.maxHp = 400; G.hero.hp = 5;
      });
    }
    const t0 = Date.now(); while (Date.now() - t0 < 40000 && !(await page.isVisible('#death'))) { await sleep(400); if ((await P.st()).mode !== 'dungeon') break; }
    if (!(await page.isVisible('#death'))) { bug('med', 'death', 'a 5 hp hero next to a dungeon boss was not killed in 40 s', JSON.stringify((await P.st()).hero)); return 'did not die'; }
    await P.audit('death window'); await P.frames('death', 3, 150);
    const title = await page.textContent('#death-title'), body = await page.textContent('#death-body');
    // while the window is up the keys must not open things behind it
    await P.key('b'); await sleep(150);
    const behind = await page.isVisible('#panel-bag'); if (behind) await P.key('b');
    await page.click('#death-ok'); await sleep(500);
    if (await page.isVisible('#death')) throw new Error('the death window does not close');
    s = await P.st();
    if (!(s.hero.hp > 0)) bug('high', 'death', 'the hero is still dead after Continue', JSON.stringify(s.hero));
    await P.checkWalkAfter('after waking up');
    if (/in town/.test(body) && s.mode !== 'town') bug('low', 'death', 'the death window says town but you wake elsewhere', s.mode);
    return `${title}: ${body.slice(0, 70)} -> ${s.mode}/${s.zone || s.dungeon || ''} hp ${s.hero.hp}/${s.hero.maxHp}${behind ? '; hotkeys work behind the death window' : ''}`;
  });

  await P.step('dungeon again: in by the trapdoor, out by the portal (E)', async () => {
    await P.closeModals(); await P.closeWindows();
    let s = await P.st(); if (s.mode !== 'town') { await P.ev(() => window.__ad.teleport('town')); await P.waitWorld(700); }
    await P.useClick('cellar'); await P.waitWorld(1000);
    s = await P.st(); if (s.mode !== 'dungeon') throw new Error('clicking the trapdoor did not enter: ' + s.mode);
    await P.useKey('portal', { range: 1.6 }); await P.waitWorld(900);
    const s1 = await P.st(); if (s1.mode === 'dungeon') bug('high', 'travel', 'E at the dungeon portal does not leave', (s1.log.at(-1) || ''));
    return s1.mode;
  });

  await P.step('the gate (E) to the Middling Wood, on to the Two Rocks and Grubb', async () => {
    let s = await P.st(); if (s.mode !== 'town') { await P.ev(() => window.__ad.teleport('town')); await P.waitWorld(700); }
    await P.closeModals();
    await P.useKey('gate', { range: 1.8 }); await P.waitWorld(1000);
    s = await P.st(); if (s.zone !== 'middling_wood') throw new Error('the gate led to ' + (s.zone || s.mode));
    await P.closeModals(); await P.audit('middling wood'); await P.frames('middling-wood', 4, 150);
    await P.ev(() => { window.__ad.G.hero.maxHp = 1e5; window.__ad.heal(); window.__ad.teleport('rocks'); }); await sleep(900);   // CHEAT: skip the walk, survive the look
    await P.frames('two-rocks', 5, 200); await P.audit('two rocks');
    const g0 = (await P.st()).grubb;
    const cam = await P.ev(() => window.__ad.camera());
    if (cam.kind === 'two_rocks' && !cam.allOn) bug('med', 'camera', 'the Two Rocks are not all on screen', JSON.stringify(cam.points.filter(p => !p.on)));
    // hit Grubb with real keys for a while
    const gp = await P.ev(() => { const g = window.__ad.G.grubb(); return g && { x: g.x, z: g.z, id: g.id }; });
    if (gp) { await P.clickWorld(gp.x, gp.z, { y: 2, button: 'right' }); for (let i = 0; i < 20; i++) { for (const k of ['1', '2', '3']) { await P.key(k, 30); await sleep(100); } } }
    await P.frames('grubb-fight', 5, 150); await P.audit('grubb fight');
    const g1 = (await P.st()).grubb;
    if (g0 && g1 && g1.hp >= g0.hp && g1.phase === g0.phase) bug('med', 'combat', 'clicking Grubb and pressing skills does no damage', `${g0.hp} -> ${g1.hp}`);
    return `Grubb ${g1?.state} hp ${g0?.hp} -> ${g1?.hp}/${g1?.maxHp}, phase ${g1?.phase}; "${g1?.thought || ''}"; camera ${cam.kind}`;
  });
  await P.ctx.close();
}

// ---- D: the PvP ruleset: the duel post, losing to a player, the loot report, the bag of saving
async function segPvp(browser, gfx) {
  const P = new Player(await open(browser, { gfx, label: 'pvp ' + gfx }), `d-pvp-${gfx}`);
  const page = P.page;
  await createCharacter(P, { race: 'mosskin', cls: 'mender', name: 'Lootbag', ruleset: 'pvp' });
  await P.closeModals();
  await P.step('pvp: the server line and the bag warning say what PvP costs', async () => {
    const srv = await page.textContent('#server'); await P.key('b'); await sleep(250); const note = await page.textContent('#bagnote'); await P.audit('pvp bag'); await P.shot('pvp-bag'); await P.key('b');
    if (!/PvP/.test(srv)) bug('med', 'ui', 'the HUD does not say this is a PvP server', srv);
    if (!/takes everything/.test(note)) bug('med', 'ui', 'the bag does not warn about full loot on PvP', note);
    return srv.replace(/\s+/g, ' ').trim();
  });
  await P.step('pvp: a healer fights and heals itself with real keys', async () => {
    const r = await P.fight({ seconds: 40, until: async s => s.level > 1 });
    const s = await P.st(); return `level ${s.hero.level} xp ${s.hero.xp}, ${r.casts} presses${r.died ? ', died' : ''}`;
  });
  await P.closeModals();
  await P.step('pvp: lock two slots, walk to the duel post, E', async () => {
    await P.ev(() => { const A = window.__ad; A.closeModals(); A.setLevel(10); A.dress('uncommon', 10); A.heal(); A.give('slime_jelly', 3); A.give('gear'); A.teleport('town'); });   // CHEAT: level 10 in town, with something to lose
    await P.waitWorld(900); await P.closeModals();
    await P.key('b'); await sleep(200); await page.click('#bag .islot.has >> nth=0', { button: 'right' }); await page.click('#bag .islot.has >> nth=1', { button: 'right' }); await sleep(150); await P.audit('pvp bag locked'); await P.shot('pvp-locked'); await P.key('b');
    await P.useKey('duel'); await P.waitWorld(900);
    const s = await P.st(); if (s.mode !== 'duel') throw new Error('E at the duel post did not start a duel: ' + s.mode);
    await P.audit('duel'); await P.frames('duel-start', 4, 150);
    return `vs ${s.duel.bot}, locked ${s.bag.protected.length}`;
  });
  await P.step('pvp: duel with real keys (up to 150 s)', async () => {
    const t0 = Date.now(); let s;
    while (Date.now() - t0 < 150000) {
      s = await P.st(); if (s.duel?.over || s.death || s.mode !== 'duel' || await page.isVisible('#death')) break;
      for (const k of ['1', '2', '3', '4', '5', '6']) { await P.key(k, 30); await sleep(110); }
      const b = await P.ev(() => { const b = window.__ad.G.duel?.bot; return b && { x: b.x, z: b.z }; }); if (b) await P.clickWorld(b.x, b.z, { y: 0.9, button: 'right' });
      await sleep(250);
    }
    await sleep(600); await P.frames('duel-end', 4, 150); await P.audit('duel end');
    const shown = await page.isVisible('#death');
    const title = shown ? await page.textContent('#death-title') : '(no window)', body = shown ? (await page.textContent('#death-body')).slice(0, 140) : '';
    if (!shown) { bug('med', 'pvp', 'a level 10 healer duel is still undecided after 150 s', JSON.stringify(s.duel)); return 'undecided'; }
    await page.click('#death-ok'); await sleep(400);
    s = await P.st();
    if (s.mode === 'duel') { if (!(await page.isVisible('#prompt'))) bug('med', 'ui', 'no prompt tells the winner how to leave the arena', ''); await P.key('e'); await P.waitWorld(800); }
    s = await P.st();
    if (s.mode === 'duel') bug('high', 'pvp', 'cannot leave the duel arena after the duel', JSON.stringify(s.duel));
    return `${title}: ${body} -> ${s.mode}, bag ${s.bag.used}, locked ${s.bag.protected.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`;
  });
  await P.step('pvp: killed by a player keeps the locked slots and the gear', async () => {
    await P.ev(() => { const A = window.__ad; A.closeModals(); A.heal(); for (let i = 0; i < 4; i++) A.give(['bone_meal', 'bat_wings', 'mushroom_caps', 'slime_jelly'][i], 2 + i); });   // CHEAT: things to lose
    const before = await P.st();
    await P.ev(() => window.__ad.teleport('duel', {})); await sleep(700);   // CHEAT: a second duel, to lose
    await P.ev(() => { const h = window.__ad.G.hero; h.hp = 1; h.res.cur = 0; });   // CHEAT: 1 hp, no mana
    const t0 = Date.now(); while (Date.now() - t0 < 40000 && !(await page.isVisible('#death'))) await sleep(400);
    if (!(await page.isVisible('#death'))) { bug('med', 'pvp', 'the duel bot does not finish a 1 hp player in 40 s', JSON.stringify((await P.st()).duel)); return 'not killed'; }
    await P.audit('pvp death'); await P.shot('pvp-death');
    const body = await page.textContent('#death-body'); await page.click('#death-ok'); await sleep(400);
    const s = await P.st();
    if (!/took everything|Bag of Saving/.test(body)) bug('med', 'pvp', 'the PvP death window does not explain the loot loss', body.slice(0, 200));
    const keptLocked = before.bag.protected.every(i => before.bag.items[i] == null || s.bag.items.includes(before.bag.items[i]));
    if (!keptLocked) bug('high', 'pvp', 'a locked bag slot was lost on a PvP death', `${JSON.stringify(before.bag)} -> ${JSON.stringify(s.bag)}`);
    if (Object.keys(s.equip).length < Object.keys(before.equip).length) bug('high', 'pvp', 'worn gear was lost on a PvP death', '');
    if (s.bag.used > before.bag.protected.length) bug('high', 'pvp', 'unlocked bag slots survived a PvP death', JSON.stringify(s.bag));
    return `${body.slice(0, 110)} -> ${s.mode}, bag ${before.bag.used} -> ${s.bag.used}, locked ${s.bag.protected.length}`;
  });
  await P.step('pvp: a contested zone, a PvP bot in the field', async () => {
    await P.ev(() => { const A = window.__ad; A.closeModals(); A.heal(); A.teleport('field', { zone: 'middling_wood' }); }); await P.waitWorld(700); await P.closeModals();
    await P.audit('contested zone'); await P.shot('contested');
    const z = await page.textContent('#zone');
    return z;
  });
  await P.ctx.close();
}

// ---- E: the other six classes on the other races: the form, the intro, first steps, first fight, odd window sizes
async function segRoster(browser, gfx) {
  for (const [race, cls, ruleset] of [['glimmerfae', 'hexer', 'pve'], ['hearthfolk', 'wrangler', 'pvp'], ['mosskin', 'greeter', 'pve'], ['tuskling', 'shoplifter', 'pvp'], ['brassborn', 'shift_lead', 'pve'], ['glimmerfae', 'auditor', 'pvp']]) {
    const P = new Player(await open(browser, { gfx, label: `${race} ${cls}` }), `e-${race.slice(0, 5)}-${cls.slice(0, 5)}`);
    await createCharacter(P, { race, cls, name: 'Qa' + race.slice(0, 6), ruleset });
    await P.closeModals();
    await P.step(`${race} ${cls}: first steps and first fight`, async () => {
      await P.hold(['w'], 500); await P.hold(['d'], 500);
      const r = await P.fight({ seconds: 45, until: s => s.xp > 0 || s.level > 1 });
      await P.frames('fight', 4, 120); await P.audit('first fight');
      const s = await P.st();
      const model = await P.ev(() => { const o = window.__ad.heroObj(); return o ? { fallback: !!o.userData.fallback, name: o.name, kids: o.children[0]?.children.length } : null; });
      if (!model || model.fallback || !model.kids) bug('high', 'art', `the ${race} ${cls} hero has no model`, JSON.stringify(model));
      const missing = await P.ev(() => window.__ad.models.missing);
      if (missing.length) bug('high', 'art', 'models failed to load', missing.join(', '));
      if (r.died || (s.hero.xp === 0 && s.hero.level === 1)) throw Error(`Level 1 ${cls} ${r.died ? 'died' : 'earned no XP'} in the first fight (${r.casts} presses, target ${s.target})`);
      return `${s.zone}: xp ${s.hero.xp}, hp ${s.hero.hp}/${s.hero.maxHp}, ${r.casts} presses${r.died ? ', died' : ''}`;
    });
    if (opt('first-only', false)) { await P.ctx.close(); continue; }
    await P.step(`${race} ${cls}: all six skills at level 20 (real keys)`, async () => {
      await P.ev(() => { const A = window.__ad; A.closeModals(); A.setLevel(20); A.dress('rare', 20); A.heal(); });   // CHEAT: level 20
      await P.closeModals();
      const r = await P.fight({ seconds: 25 });
      await P.frames('skills', 5, 140); await P.audit('level 20 fight');
      const used = await P.ev(() => { const A = window.__ad, G = A.G; return G.abilityList().map(a => a.name); });
      return `${used.length} skills, ${r.casts} presses${r.died ? ', died' : ''}`;
    });
    await P.step(`${race} ${cls}: small window (1024x640) and large (2560x1440)`, async () => {
      await P.closeModals();
      await P.page.setViewportSize({ width: 1024, height: 640 }); await sleep(400); await P.audit('1024x640');
      await P.key('b'); await P.key('c'); await P.key('l'); await sleep(350);
      await P.audit('1024x640 with windows'); await P.shot('small');
      await P.closeWindows(); await P.key('m'); await sleep(300); await P.audit('1024x640 map'); await P.closeWindows(); await P.key('k'); await sleep(300); await P.audit('1024x640 craft'); await P.closeWindows();
      await P.page.setViewportSize({ width: 2560, height: 1440 }); await sleep(500); await P.audit('2560x1440'); await P.shot('large');
      await P.page.setViewportSize({ width: 1600, height: 900 }); await sleep(300);
      return 'ok';
    });
    await P.ctx.close();
  }
}

// ---------------------------------------------------------------- load time and bytes
async function measureLoad(browser) {
  const out = {};
  for (const mode of ['cold', 'warm']) {
    served.length = 0;
    const ctx = out.ctx || await browser.newContext({ viewport: { width: 1600, height: 900 } });
    out.ctx = ctx;
    const page = await ctx.newPage(); await page.addInitScript(INIT);
    const t0 = Date.now();
    await page.goto(`${BASE}?seed=${SEED}&gfx=high`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
    const tReady = Date.now() - t0;
    const nav = await page.evaluate(() => { const p = performance.getEntriesByType('paint').find(e => e.name === 'first-contentful-paint'); const n = performance.getEntriesByType('navigation')[0]; return { fcp: p ? Math.round(p.startTime) : null, dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), firstRaf: Math.round(window.__qa.firstRaf) }; });
    const titleBytes = served.reduce((a, s) => a + s.bytes, 0), titleGz = served.reduce((a, s) => a + s.gz, 0), titleReq = served.length;
    await page.click('.fe-menu [data-fe="play"]');
    await page.click('.srv.pve');
    await page.click('.fe-servers [data-fe="pick"]');
    await page.locator('.cslot.empty, #races .card-opt').filter({ visible: true }).first().waitFor();
    if (await page.locator('.cslot.empty').first().isVisible()) await page.locator('.cslot.empty').first().click();
    await page.click('#races .card-opt:nth-child(1)'); await page.click('#classes .card-opt[data-cls="bouncer"]'); await page.fill('#cname', mode === 'cold' ? 'Loadcold' : 'Loadwarm');
    const tClick = Date.now();
    await page.click('#join');
    await page.waitForFunction(() => window.__ad.G.mode !== 'title' && window.__ad.G.hero, null, { timeout: 20000 });
    const tWorld = Date.now() - tClick;
    // "playable": the hero's model is in and the scene has drawn
    await page.waitForFunction(() => { const o = window.__ad.heroObj(); return o && o.children[0]?.children.length > 0; }, null, { timeout: 20000 });
    const tHero = Date.now() - tClick;
    // everything the first zone asks for has arrived
    let lastN = -1, stable = 0; const tA = Date.now();
    while (stable < 4 && Date.now() - tA < 20000) { await sleep(250); if (served.length === lastN) stable++; else { stable = 0; lastN = served.length; } }
    const tAll = Date.now() - tClick - 1000;
    const total = served.reduce((a, s) => a + s.bytes, 0), totalGz = served.reduce((a, s) => a + s.gz, 0);
    const by = {}; for (const s of served) { const k = path.extname(s.url) || 'html'; (by[k] ||= { n: 0, bytes: 0, gz: 0 }); by[k].n++; by[k].bytes += s.bytes; by[k].gz += s.gz; }
    const biggest = [...served].sort((a, b) => b.bytes - a.bytes).slice(0, 8).map(s => `${path.basename(s.url)} ${(s.bytes / 1024).toFixed(0)}K`);
    // Paint timing can arrive after the title becomes interactive.
    nav.fcp ??= await page.evaluate(() => {
      const p = performance.getEntriesByName('first-contentful-paint', 'paint')[0];
      return p ? Math.round(p.startTime) : null;
    });
    out[mode] = { readyMs: tReady, ...nav, titleReq, titleKB: Math.round(titleBytes / 1024), titleGzKB: Math.round(titleGz / 1024), joinToWorldMs: tWorld, joinToHeroMs: tHero, joinToAllAssetsMs: Math.max(tHero, tAll), requests: served.length, totalKB: Math.round(total / 1024), totalGzKB: Math.round(totalGz / 1024), by, biggest };
    await page.close();
  }
  await out.ctx.close(); delete out.ctx;
  return out;
}

// ---------------------------------------------------------------- perf table
// Every scene is measured in the game's own real-time loop while the player does what one does there (walks,
// fights, watches the shop). The browser runs without vsync, so a frame's interval is its real cost.
const SCENES = [
  ['title', async P => { }],
  ['field: walk', async P => { await P.hold(['w'], 900); P.page.keyboard.down('d'); return () => P.page.keyboard.up('d'); }],
  ['field: fight x4', async P => { await P.ev(() => { const A = window.__ad, G = A.G; A.heal(); const ms = G.world.ents.filter(e => e.alive && e.kind === 'monster' && !e.grubb).sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z)).slice(0, 4); ms.forEach((m, i) => { m.x = G.hero.x + 2 + i; m.z = G.hero.z + 1 + (i % 2); m.autoTarget = G.hero.id; }); A.attackNearest(); G.hero.maxHp = 1e6; G.hero.hp = 1e6; }); const t = setInterval(() => { for (const k of ['1', '2', '3']) P.page.keyboard.press(k).catch(() => { }); }, 400); return () => clearInterval(t); }],
  ['two rocks', async P => { await P.ev(() => { window.__ad.teleport('rocks'); }); await sleep(1500); }],
  ['town', async P => { await P.ev(() => window.__ad.teleport('town')); await sleep(1500); P.page.keyboard.down('a'); return () => P.page.keyboard.up('a'); }],
  ['shop: open', async P => { await P.ev(() => { const A = window.__ad; A.teleport('shop'); A.give('slime_jelly', 6); const f = A.G.shop.fixtures.find(f => f.slots.length); if (f) A.stock(f.id, 0, A.G.char.bag.slots.findIndex(x => x && x.type === 'good'), 2); A.open(true); }); await sleep(6000); }],
  ['dungeon: group fight', async P => { await P.ev(() => { const A = window.__ad, G = A.G; A.teleport('town'); for (const o of G.others.slice(0, 5)) A.invite(o); A.teleport('dungeon', { dungeon: 'dun_root_cellar', seed: 5 }); G.hero.maxHp = 1e6; G.hero.hp = 1e6; const ms = G.world.ents.filter(e => e.alive && e.kind === 'monster').sort((a, b) => Math.hypot(a.x - G.hero.x, a.z - G.hero.z) - Math.hypot(b.x - G.hero.x, b.z - G.hero.z)).slice(0, 6); ms.forEach(m => { m.autoTarget = G.hero.id; }); A.attackNearest(); }); await sleep(1500); const t = setInterval(() => { for (const k of ['1', '2', '3']) P.page.keyboard.press(k).catch(() => { }); }, 400); return () => clearInterval(t); }],
  ['dungeon: boss', async P => { await P.ev(() => { const A = window.__ad, G = A.G; A.teleport('boss'); G.hero.maxHp = 1e6; G.hero.hp = 1e6; A.attackNearest(); }); await sleep(1500); }],
  ['windows open', async P => { await P.ev(() => window.__ad.teleport('town')); await sleep(1200); for (const k of ['b', 'c', 'l', 'm']) await P.key(k); await sleep(400); return async () => { await P.key('Escape'); }; }],
];
async function measurePerf(browser, tiers) {
  for (const gfx of tiers) {
    for (const rate of [1, THROTTLE]) {
      const P = new Player(await open(browser, { gfx, query: '&nointro&notutorial', label: `perf ${gfx} x${rate}` }), `perf-${gfx}-x${rate}`);
      await P.cdp.send('Emulation.setCPUThrottlingRate', { rate });
      const ms = Math.max(2500, FRAMES / 60 * 1000) * (rate > 1 ? 1.5 : 1);
      for (const [name, setup] of SCENES) {
        try {
          if (name === 'field: walk') { await P.ev(() => window.__ad.newChar({ name: 'Perf', cls: 'bouncer' })); await P.ev(() => { window.__ad.closeModals(); window.__ad.setLevel(8); }); await sleep(2500); }
          const undo = await setup(P);
          await P.ev(() => window.__ad.closeModals());
          await sleep(600);
          const info = await P.ev(() => { const A = window.__ad, r = A.env.post.renderer; r.info.autoReset = false; r.info.reset(); return 1; }).catch(() => 0);
          const row = await P.sample(name, ms, { gfx, cpu: rate + 'x' });
          const ri = info ? await P.ev(() => { const A = window.__ad, r = A.env.post.renderer, i = r.info; const fr = Math.max(1, window.__qa.dts.length); const o = { calls: Math.round(i.render.calls / fr), tris: Math.round(i.render.triangles / fr), geos: i.memory.geometries, tex: i.memory.textures, q: A.env.quality }; i.autoReset = true; return o; }) : {};
          Object.assign(row, ri);
          report.perf.push(row);
          log(`perf ${gfx.padEnd(6)} cpu ${String(rate).padStart(1)}x  ${name.padEnd(22)} p50 ${String(row.p50).padStart(6)}  p95 ${String(row.p95).padStart(6)}  p99 ${String(row.p99).padStart(6)}  max ${String(row.max).padStart(6)}  js50 ${String(row.work50).padStart(5)}  js99 ${String(row.work99).padStart(6)}  calls ${row.calls ?? '-'}  tris ${row.tris ?? '-'}  hitches ${row.hitches}`);
          if (typeof undo === 'function') await undo();
        } catch (e) { bug('med', 'route', `perf scene failed: ${name}`, String(e.message).slice(0, 200)); }
      }
      await P.ctx.close();
    }
  }
}

// zone-change hitch: how long the frame that builds a zone takes (the player sees it as a freeze)
async function measureZoneBuild(browser, gfx) {
  const P = new Player(await open(browser, { gfx, query: '&nointro&notutorial', label: 'zone build' }), 'zonebuild');
  await P.ev(() => window.__ad.newChar({ name: 'Zoner', cls: 'bouncer' })); await P.ev(() => { window.__ad.closeModals(); window.__ad.setLevel(8); }); await sleep(2000);
  const out = [];
  for (const [label, where, o] of [['field (first visit)', 'field', { zone: 'middling_wood' }], ['town (first visit)', 'town', {}], ['dungeon (first visit)', 'dungeon', { dungeon: 'dun_root_cellar', seed: 5 }], ['shop (first visit)', 'shop', {}], ['field (again)', 'field', { zone: 'middling_wood' }], ['town (again)', 'town', {}], ['dungeon (again)', 'dungeon', { dungeon: 'dun_root_cellar', seed: 5 }]]) {
    await P.ev(() => window.__qa.start());
    await P.ev(([w, o]) => { const A = window.__ad; A.closeModals(); A.heal(); A.G.enter(w === 'field' ? 'field' : w, o); }, [where, o]);
    await sleep(2500);
    const r = await P.ev(() => window.__qa.stop());
    const worst = Math.max(...r.dts), over = r.dts.filter(d => d > 50);
    out.push({ scene: label, worstFrameMs: +worst.toFixed(0), framesOver50ms: over.length, stallMs: +over.reduce((a, b) => a + b, 0).toFixed(0) });
    log(`zone build ${label.padEnd(24)} worst frame ${worst.toFixed(0)} ms, ${over.length} frames over 50 ms (${over.reduce((a, b) => a + b, 0).toFixed(0)} ms)`);
  }
  await P.ctx.close();
  return out;
}

// ---------------------------------------------------------------- memory soak
async function soak(browser, minutes, gfx) {
  const P = new Player(await open(browser, { gfx, label: 'soak' }), 'soak');
  await createCharacter(P, { race: 'tuskling', cls: 'butcher', name: 'Soaker', ruleset: 'pve' });
  await P.closeModals();
  await P.ev(() => { const A = window.__ad; A.setLevel(8); A.give('gold', 500); });   // CHEAT
  const samples = [], t0 = Date.now();
  const snap = async label => {
    await P.cdp.send('HeapProfiler.collectGarbage').catch(() => { });
    const m = await P.ev(() => { const A = window.__ad, i = A.env.post.renderer.info; return { heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length, geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs?.length || 0, ents: A.G.world?.ents.length || 0, labels: document.querySelectorAll('#labels > *').length, fx: A.G.fx.length, log: A.G.log.length }; });
    const dom = await P.cdp.send('Performance.getMetrics').then(r => Object.fromEntries(r.metrics.map(x => [x.name, x.value]))).catch(() => ({}));
    const row = { min: +((Date.now() - t0) / 60000).toFixed(1), label, ...m, listeners: dom.JSEventListeners, nodes: dom.Nodes };
    samples.push(row);
    log(`soak ${String(row.min).padStart(5)} min  ${label.padEnd(10)} heap ${String(row.heapMB).padStart(6)} MB  dom ${row.dom}  nodes ${row.nodes}  listeners ${row.listeners}  geos ${row.geos}  tex ${row.tex}  progs ${row.progs}  ents ${row.ents}  log ${row.log}`);
  };
  await P.cdp.send('Performance.enable').catch(() => { });
  await snap('start');
  let lap = 0;
  const laps = [
    async () => { await P.fight({ seconds: 40 }); },
    async () => { await P.ev(() => { window.__ad.closeModals(); window.__ad.heal(); window.__ad.teleport('town'); }); await P.waitWorld(500); await P.hold(['a'], 1500); for (const k of ['b', 'c', 'l', 'm', 'k']) { await P.key(k); await sleep(250); } await P.key('Escape'); },
    async () => { await P.ev(() => { const A = window.__ad; A.teleport('shop'); A.give('slime_jelly', 4); const f = A.G.shop.fixtures.find(f => f.slots.length && f.slots.some(s => !s.item)); const bi = A.G.char.bag.slots.findIndex(x => x && x.type === 'good'); if (f && bi >= 0) A.stock(f.id, f.slots.findIndex(s => !s.item), bi, 2); A.open(true); }); await sleep(25000); await P.ev(() => window.__ad.open(false)); },
    async () => { await P.ev(() => { const A = window.__ad; A.teleport('town'); if (A.G.party.length < 4) for (const o of A.G.others.slice(0, 4)) A.invite(o); A.heal(); A.teleport('dungeon', { dungeon: 'dun_root_cellar' }); }); await P.waitWorld(500); await P.fight({ seconds: 40 }); await P.closeModals(); },
    async () => { await P.ev(() => { const A = window.__ad; A.closeModals(); A.heal(); A.teleport('field', { zone: ['middling_wood', 'tuskgrass_plains', 'truffle_barrows', 'gillshade_glen'][Math.floor(A.G.time) % 4] }); }); await P.waitWorld(500); await P.hold(['w', 'd'], 3000); await P.fight({ seconds: 30 }); await P.closeModals(); },
    async () => { await P.ev(() => { window.__ad.closeModals(); window.__ad.heal(); window.__ad.teleport('visit'); }); await sleep(8000); await P.ev(() => { window.__ad.teleport('rocks'); }); await sleep(12000); },
  ];
  while (Date.now() - t0 < minutes * 60000) {
    try { await laps[lap % laps.length](); } catch (e) { bug('med', 'soak', 'a soak lap threw', String(e.message).slice(0, 200)); }
    lap++;
    await P.ev(() => { window.__ad.closeModals(); window.__ad.heal(); });
    if (lap % laps.length === 0) { await snap('lap ' + lap / laps.length); await P.audit('soak'); }
  }
  await snap('end');
  // growth: least-squares slope of the heap over the laps after the first (which fills caches)
  const tail = samples.slice(2);
  const slope = k => { const n = tail.length; if (n < 3) return 0; const mx = tail.reduce((a, s) => a + s.min, 0) / n, my = tail.reduce((a, s) => a + s[k], 0) / n; return tail.reduce((a, s) => a + (s.min - mx) * (s[k] - my), 0) / Math.max(1e-9, tail.reduce((a, s) => a + (s.min - mx) ** 2, 0)); };
  const growth = { heapMBperMin: +slope('heapMB').toFixed(3), domPerMin: +slope('dom').toFixed(2), nodesPerMin: +slope('nodes').toFixed(1), listenersPerMin: +slope('listeners').toFixed(1), geosPerMin: +slope('geos').toFixed(2), texPerMin: +slope('tex').toFixed(2) };
  if (growth.heapMBperMin > 1.5) bug('high', 'memory', `the JS heap grows ${growth.heapMBperMin} MB a minute over ${minutes} minutes of play`, JSON.stringify(samples.map(s => s.heapMB)));
  if (growth.listenersPerMin > 20) bug('med', 'memory', `event listeners grow ${growth.listenersPerMin} a minute`, JSON.stringify(samples.map(s => s.listeners)));
  if (growth.nodesPerMin > 200) bug('med', 'memory', `DOM nodes grow ${growth.nodesPerMin} a minute`, JSON.stringify(samples.map(s => s.nodes)));
  if (growth.geosPerMin > 3 || growth.texPerMin > 3) bug('high', 'memory', 'GPU objects grow during play', JSON.stringify(growth));
  await P.ctx.close();
  return { minutes, laps: lap, samples, growth };
}

// ---------------------------------------------------------------- run
const t00 = Date.now();
let code = 0;
try {
  if (want('route')) {
    {
      const segs = { field: segField, town: segTown, dungeon: segDungeon, pvp: segPvp, roster: segRoster };
      const pick = opt('seg', false) ? String(opt('seg')).split(',') : Object.keys(segs).filter(k => k !== 'roster' || !opt('quick', false));
      for (const gfx of String(opt('gfx', 'high')).split(',')) {
        // each segment is its own browser window and its own character (tabs of one window would be throttled in the background)
        const run = async k => { const b = await launch(); try { await segs[k](b, gfx); } catch (e) { bug('high', 'route', 'segment ' + k + ' stopped', String(e.stack || e).split('\n').slice(0, 3).join(' | ').slice(0, 400)); } finally { await b.close().catch(() => { }); } };
        if (opt('serial', false)) for (const k of pick) await run(k);
        else await Promise.all(pick.map(run));
      }
    }
  }
  if (want('load')) { const b = await launch(); try { report.load = await measureLoad(b); log('load', JSON.stringify(report.load, null, 1)); } finally { await b.close(); } }
  if (want('perf')) { const b = await launch({ uncapped: true }); try { await measurePerf(b, TIERS); report.zoneBuild = await measureZoneBuild(b, 'high'); } finally { await b.close(); } }
  if (want('soak') && (only || opt('soak', false))) { const b = await launch(); try { report.soak = await soak(b, Number(opt('soak', 15)) || 15, String(opt('gfx', 'high')).split(',')[0]); } finally { await b.close(); } }
} catch (e) { bug('high', 'route', 'qa-play itself crashed', String(e.stack || e).slice(0, 400)); }
server.close();

// ---------------------------------------------------------------- the report
const order = { high: 0, med: 1, low: 2 };
report.bugs.sort((a, b) => order[a.sev] - order[b.sev]);
console.log(`\n=== QA playtest: ${report.steps.filter(s => s.ok).length}/${report.steps.length} steps ok, ${report.bugs.length} bugs (${report.bugs.filter(b => b.sev === 'high').length} high), ${((Date.now() - t00) / 1000).toFixed(0)} s, shots in ${shotsDir}`);
if (report.bugs.length) { console.log('\nBUGS'); for (const b of report.bugs) console.log(`  [${b.sev.padEnd(4)}] ${b.area.padEnd(9)} ${b.title}${b.detail ? '\n           ' + b.detail : ''}`); }
if (report.perf.length) {
  console.log('\nFRAME TIME, ms (no vsync; js = main-thread time inside the frame callbacks)');
  console.log('  tier   cpu  scene                    p50     p95     p99     max    js50    js99   calls     tris  >50ms');
  for (const r of report.perf) console.log(`  ${r.gfx.padEnd(6)} ${r.cpu.padEnd(4)} ${r.scene.padEnd(22)} ${String(r.p50).padStart(6)}  ${String(r.p95).padStart(6)}  ${String(r.p99).padStart(6)}  ${String(r.max).padStart(6)}  ${String(r.work50).padStart(6)}  ${String(r.work99).padStart(6)}  ${String(r.calls ?? '-').padStart(6)}  ${String(r.tris ?? '-').padStart(7)}  ${String(r.hitches).padStart(5)}`);
}
if (report.zoneBuild) { console.log('\nZONE CHANGE (the freeze while a zone is built)'); for (const r of report.zoneBuild) console.log(`  ${r.scene.padEnd(24)} worst frame ${String(r.worstFrameMs).padStart(5)} ms   frames >50 ms: ${r.framesOver50ms} (${r.stallMs} ms)`); }
if (report.load) { console.log('\nLOAD'); for (const [k, v] of Object.entries(report.load)) console.log(`  ${k}: title ready ${v.readyMs} ms (first paint ${v.fcp} ms, ${v.titleReq} requests, ${v.titleKB} KB / ${v.titleGzKB} KB gzip); Join -> in world ${v.joinToWorldMs} ms, hero model ${v.joinToHeroMs} ms, all first-zone assets ${v.joinToAllAssetsMs} ms; total ${v.requests} requests, ${v.totalKB} KB (${v.totalGzKB} KB gzip); biggest: ${v.biggest.join(', ')}`); }
if (report.soak) { console.log(`\nSOAK ${report.soak.minutes} min, ${report.soak.laps} laps: growth per minute ${JSON.stringify(report.soak.growth)}`); console.log('  heap MB: ' + report.soak.samples.map(s => s.heapMB).join(' ')); }
if (opt('json', false)) fs.writeFileSync(path.resolve(String(opt('json'))), JSON.stringify(report, null, 1));
if (report.bugs.some(b => b.sev === 'high')) code = 1;
process.exit(code);

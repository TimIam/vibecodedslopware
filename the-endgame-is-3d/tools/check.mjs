#!/usr/bin/env node
// Headless check for The Endgame is 3D: loads the page, starts a run, steps the game a few thousand frames with a
// simple bot (patrols rock to rock, swipes whoever is close, breathes fire, stomps, shakes the horse guy off), and
// reports page errors and, every so often, how many of each kind of thing the 3D view drew against how many there
// are in g. Ends by forcing the end of Level 1 to check the way on: the Hoard opens (with its 3D ability preview),
// and leaving it loads level 2.
//
//   PORT=3141 node tools/dev.mjs                      (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/check.mjs [--url http://localhost:3141/the-endgame-is-3d/] [--frames 6000]
//                                          [--shots <dir>] [--headed] [--level <n|id>]
//
// --level 2..8 (or forest, farms, village, wall, city, castle, fen; 8 = fen, the secret level) jumps to that level
// first (window.__bh3.jump) and plays it with a bot that suits its mode: it goes for whoever is near, else for the
// nearest thing to wreck, else along the way the level scrolls, using every ability it has. The Hoard check is
// skipped there.
//
// Exit code 1 on any page error, console error, or a kind of thing present in g but never drawn.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const url = opt('url', `http://localhost:${process.env.PORT || 3141}/the-endgame-is-3d/`);
const FRAMES = Number(opt('frames', 6000));
const shots = opt('shots', null);
const LEVEL_IDS = ['clearing', 'forest', 'farms', 'village', 'wall', 'city', 'castle', 'fen'];
const levelArg = opt('level', null);
const LEVEL = levelArg == null || levelArg === true ? 0 : (LEVEL_IDS.indexOf(String(levelArg)) + 1 || Number(levelArg) || 0);
if (shots) fs.mkdirSync(shots, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));

// the GLB list first, so every model that is on disk gets loaded
try { execFileSync(process.execPath, [path.join(here, 'manifest.mjs')], { stdio: 'inherit' }); } catch {}

const report = { url, level: LEVEL || 1, errors: [], warnings: [], samples: 0, mismatches: [], drawn: {}, present: {}, final: null, done: null, fps: null };
const browser = await chromium.launch({
  channel: 'chrome', headless: !opt('headed', false),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', e => report.errors.push('pageerror: ' + String(e.message || e).slice(0, 600)));
  page.on('console', m => {
    const t = m.type(), s = m.text();
    if (/GPU stall|PCFSoftShadowMap/.test(s)) return;
    if (t === 'error') report.errors.push('console: ' + s.slice(0, 600));
    else if (t === 'warning') report.warnings.push(s.slice(0, 300));
  });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) report.errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 30000 });
  await page.evaluate(() => window.__bh3.assetsReady);
  report.assets = await page.evaluate(() => window.__bh3.assetsReady);
  // (the whole game's shell now: a fresh run straight from the title, as New Game does)
  await page.evaluate(() => { window.__bh3.newRun(); window.__bh3.freeze(true); });
  // another level: jump there (and again after a death: the bot starts a new run rather than loading the save)
  const jump = async () => { if (LEVEL > 1) report.map = await page.evaluate(n => (window.__bh3.jump || window.__bh3.level)(n), LEVEL); };
  await jump();

  // the bot and the counting run in the page
  await page.evaluate(() => {
    const B = window.__bh3;
    // any level but the first: whoever is near, else the nearest thing to wreck, else the way the level scrolls
    const roam = i => {
      const g = B.g, b = g.boss, m = g.map;
      let near = null, nd = 1e9;
      for (const u of g.units) { if (u.dead || u.gone || u.state === 'climb') continue; const d = Math.hypot(u.x - b.x, u.y - b.y); if (d < nd) { nd = d; near = u; } }
      let prey = null, pd = 1e9;
      for (const p of g.props || []) { if (p.state !== 'up') continue; const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < pd) { pd = d; prey = p; } }
      for (const c of g.critters || []) { if (c.dead || c.gone) continue; const d = Math.hypot(c.x - b.x, c.y - b.y); if (d < pd) { pd = d; prey = c; } }
      const sx = m.scroll === 'y' ? 0 : 1, sy = m.scroll === 'y' || m.scroll === 'xy' ? -1 : 0;
      // (a slow weave, so it does not stand against one wall for ever; every so often it just pushes on)
      const push = (i % 900) > 600;
      const tgt = near && nd < 110 ? near : prey && pd < 140 && !push ? prey : { x: b.x + sx * 60 + Math.sin(i / 97) * 30, y: b.y + sy * 60 + Math.cos(i / 131) * 30 };
      const dx = tgt.x - b.x, dy = tgt.y - b.y, l = Math.hypot(dx, dy) || 1;
      const inp = { mx: tgt.x, my: tgt.y, ax: dx / l, ay: dy / l, press: {}, hold: {} };
      const d = l;
      if (d < 34) { inp.hold.slot0 = true; if (near === tgt) { inp.ax *= 0.3; inp.ay *= 0.3; } }
      if (d < 70 && i % 150 === 0) inp.press.slot1 = true;
      if (d < 36 && i % 100 === 50) inp.press.slot2 = true;
      if (i % 210 === 100) inp.press.slot3 = true;
      if (i % 260 === 130) inp.press.slot4 = true;
      if (g.units.some(u => u.role === 'rider' && u.state === 'climb')) { if (i % 12 === 0) inp.press.space = true; }
      else if (g.units.filter(u => !u.dead && Math.hypot(u.x - b.x, u.y - b.y) < 40).length >= 4 && i % 240 === 0) inp.press.space = true;
      return inp;
    };
    window.__bot = i => {
      const g = B.g, b = g.boss, m = g.map;
      if (m.mode !== 'patrol' || !m.A || !m.B) return roam(i);
      const dest = g.lastMark === 'A' ? m.B : m.A;
      let ax = Math.sign(dest.x - b.x) || 0, ay = Math.max(-1, Math.min(1, (dest.y - b.y) * 0.2));
      let near = null, nd = 1e9;
      for (const u of g.units) { if (u.dead || u.gone || u.state === 'climb') continue; const d = Math.hypot(u.x - b.x, u.y - b.y); if (d < nd) { nd = d; near = u; } }
      const inp = { mx: near ? near.x : b.x + 30 * ax, my: near ? near.y : b.y, ax, ay, press: {}, hold: {} };
      if (near && nd < 34) { inp.hold.slot0 = true; inp.ax *= 0.3; }
      if (near && nd < 70 && i % 150 === 0) inp.press.slot1 = true;
      if (near && nd < 36 && i % 100 === 50) inp.press.slot2 = true;
      if (g.units.some(u => u.role === 'rider' && u.state === 'climb')) { if (i % 12 === 0) inp.press.space = true; }
      else if (g.units.filter(u => !u.dead && Math.hypot(u.x - b.x, u.y - b.y) < 40).length >= 4 && i % 240 === 0) inp.press.space = true;
      return inp;
    };
    window.__present = () => {
      const g = B.g, c = {};
      const add = (k, n = 1) => { if (n) c[k] = (c[k] || 0) + n; };
      add('boss');
      for (const u of g.units) {
        if (u.gone) continue;
        if (u.role === 'rider') { add('rider'); if (u.horse) add('horse'); continue; }
        const pet = ['pet', 'voidwalker', 'imp'].includes(u.cls);
        add(pet ? 'pet' : 'hero'); add((pet ? 'pet:' : 'hero:') + u.cls);
      }
      add('horse', g.parts.filter(p => p.horse).length);
      add('part', g.parts.filter(p => !p.horse).length);
      add('corpse', g.corpses.filter(c => !c.critter).length);
      add('ghost', g.ghosts.length); add('loot', (g.loot || []).length); add('bolt', g.bolts.length); add('fire', g.fires.length);
      add('ring', g.rings.filter(r => r.col !== 'slash').length); add('slash', g.rings.filter(r => r.col === 'slash').length);
      add('drain', (g.drains || []).length); add('add', g.adds.length);
      // (recorded, and they must be drawn at all, but not counted one for one: world3d.js batches them its own way)
      add('critter', (g.critters || []).filter(c => !c.dead && !c.gone).length ? 1 : 0);
      add('prop', (g.props || []).some(p => p.state !== 'gone' && p.state !== 'carried') ? 1 : 0);
      if (g.boss.act && !g.boss.dead && !['shake', 'summon', 'ice', 'haste'].includes(g.boss.act.kind) && (!g.boss.act.fired || g.boss.act.kind === 'breath')) add('telegraph');
      return c;
    };
  });

  const CHUNK = 60;
  for (let i = 0; i < FRAMES; i += CHUNK) {
    const r = await page.evaluate(([i0, n]) => {
      const B = window.__bh3;
      if (B.mode !== 'play') {   // dead, or the level ended (the Hoard, the ending): a new run
        const m = B.mode;
        for (const id of ['store', 'over', 'won', 'leaveAsk']) document.getElementById(id).hidden = true;
        B.newRun(); B.freeze(true);
        return { respawned: m };
      }
      for (let k = 0; k < n; k++) { B.tick(window.__bot(i0 + k)); if (B.mode !== 'play') break; }
      const drawn = B.shot(), present = window.__present();
      return { drawn, present, t: B.g.t, mode: B.mode, score: Math.round(B.g.score), laps: B.g.lapsMap, hp: Math.round(B.g.boss.hp) };
    }, [i, CHUNK]);
    if (r.respawned) { report.respawns = (report.respawns || 0) + 1; await jump(); continue; }
    report.samples++;
    for (const k in r.present) {
      report.present[k] = Math.max(report.present[k] || 0, r.present[k]);
      // effects can come and go within a frame of each other; characters and corpses must match exactly
      const strict = /^(boss|hero|pet|rider|horse|corpse|ghost|loot|fire|drain|add)/.test(k) && !/^(critter|prop)/.test(k);
      if (strict && (r.drawn[k] || 0) !== r.present[k] && report.mismatches.length < 30) report.mismatches.push({ t: +r.t.toFixed(1), kind: k, present: r.present[k], drawn: r.drawn[k] || 0 });
    }
    for (const k in r.drawn) report.drawn[k] = Math.max(report.drawn[k] || 0, r.drawn[k]);
    report.final = r;
    if (shots && i % (LEVEL > 1 ? 300 : 1200) === 0) await page.screenshot({ path: path.join(shots, `check${LEVEL > 1 ? '-L' + LEVEL : ''}-${String(i).padStart(5, '0')}.png`) });
  }
  // kinds that were in g at some point but never drawn
  report.neverDrawn = Object.keys(report.present).filter(k => report.present[k] > 0 && !report.drawn[k]);

  // the end of Level 1: the Hoard opens, its preview is drawn in 3D, and leaving it loads level 2
  if (LEVEL <= 1) {
    report.done = await page.evaluate(async () => {
      const B = window.__bh3;
      if (B.mode !== 'play') B.newRun();
      B.freeze(false);
      B.g.events.push('store'); B.drain();
      // (software GL takes about 2 s to draw the first preview, more on a busy machine: wait for it, up to 8 s)
      const cv = document.getElementById('demo'), seen = new Set();
      for (let n = 0; n < 32 && seen.size < 8; n++) {
        await new Promise(r => setTimeout(r, 250));
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        seen.clear();
        for (let i = 0; i < d.length; i += 4 * 101) seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
      }
      return { mode: B.mode, card: !document.getElementById('store').hidden, saved: B.readSave()?.phase, previewColours: seen.size };
    });
    if (shots) await page.screenshot({ path: path.join(shots, 'check-hoard.png') });
    Object.assign(report.done, await page.evaluate(async () => {
      const B = window.__bh3;
      B.closeStore();
      for (let i = 0; i < 100 && B.waiting; i++) await new Promise(r => setTimeout(r, 100));
      await new Promise(r => setTimeout(r, 500));
      return { next: B.g.map.n, nextName: B.g.map.name, nextMode: B.mode, waiting: B.waiting };
    }));
    if (shots) await page.screenshot({ path: path.join(shots, 'check-level2.png') });
    if (report.done.mode !== 'store' || !report.done.card || report.done.previewColours < 8 || report.done.next !== 2 || report.done.nextMode !== 'play') report.errors.push('flow: ' + JSON.stringify(report.done));
  }
  if (LEVEL > 1) report.level3d = await page.evaluate(() => ({ map: window.__bh3.g.map.name, cam: window.__bh3.g.cam, built: window.__bh3.R.debug?.().levels }));

  // frame rate, live (software GL here, so this is a floor, not what a real GPU does)
  report.fps = await page.evaluate(lv => new Promise(res => {
    const B = window.__bh3; if (lv <= 1 || B.mode !== 'play') B.newRun(); B.freeze(false);
    let n = 0; const t0 = performance.now();
    (function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res(+(n / ((performance.now() - t0) / 1000)).toFixed(1)); })();
  }), LEVEL);
  report.stats = await page.evaluate(() => window.__bh3.stats());
} catch (e) {
  report.errors.push('check: ' + (e.stack || e));
} finally {
  await browser.close();
}
if (report.errors.length || report.neverDrawn?.length) code = 1;
console.log(JSON.stringify(report, null, 1));
process.exit(code);

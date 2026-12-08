#!/usr/bin/env node
// A whole-game play-test for The Endgame is 3D. It drives the real page: the title and its menus with real mouse
// clicks and keys, the fights through window.__bh3 (a bot that aims at heroes and uses every ability it owns), the
// Hoard through its own buttons. It takes a screenshot at every milestone, at the first cast of each ability on each
// level and every 20 s of play, and writes report.json (page errors, console warnings, soft locks, count mismatches
// between what the rules hold and what the 3D view drew, what was covered).
//
//   PORT=3170 node tools/dev.mjs                      (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/playthrough.mjs [--port 3170] [--out <dir>] [--w 1280 --h 720]
//                                                [--parts run1,ngplus,run2] [--levels 7] [--start n] [--headed]
//   node the-endgame-is-3d/tools/playthrough.mjs --parts tour --w 390 --h 844     (every screen once, at a window size)
//
// Run 1: title, Phenotype, New Game, levels 1 to 7 in order, the Hoard after each (buys, upgrades, Loadout, heal),
//        the win, the ending, the won card.
// ngplus: New Game+ from the won card, level 1, the Hoard, the arrival on level 2.
// Run 2: a fresh run that dies (nothing helps it), the game over card, the dead Loadout, respawn, Save and Quit, a
//        page reload, Continue; then the City Wall, twice round it, the Evil Cow, the secret level, the Minotaur,
//        and up into Level 6 wearing the cow skin.
//
// What the bot does NOT do for itself (each use is counted in the report as an assist): the boss's health is topped
// up when it runs low (except where it is meant to die), points are granted so the Hoard plan can be bought, a level's
// progress is pushed on after a while (laps, Chaos, a wall's health, the herd's wave count), the last of a 40-man
// is thinned once it has been fought for a while, and a prop that has the boss stuck is knocked over. Every level is
// still entered and left by the shell's own flow: the 'store' event, the Hoard's Next level, the walk-off, the cutscenes.
// --start n is a debug shortcut (jumps to level n with everything owned); a run that uses it is not a clean run.
//
// Exit code 1 on any page error, console error, soft lock or flow failure.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const PORT = opt('port', process.env.PORT || 3170);
const URL = opt('url', `http://localhost:${PORT}/the-endgame-is-3d/`);
const OUT = opt('out', 'playthrough-out');
const VW = +opt('w', 1280), VH = +opt('h', 720);
const PARTS = String(opt('parts', 'run1,ngplus,run2')).split(',');
const LAST = +opt('levels', 7);
const START = +opt('start', 1);
const here = path.dirname(fileURLToPath(import.meta.url));
fs.mkdirSync(OUT, { recursive: true });
try { execFileSync(process.execPath, [path.join(here, 'manifest.mjs')], { stdio: 'ignore' }); } catch {}

const report = { url: URL, viewport: [VW, VH], parts: PARTS, errors: [], warnings: [], flow: [], mismatches: [], assists: {}, levels: [], looks: [], used: {}, usedAtMax: {}, shots: 0, maxCalls: {}, ok: false };
const t00 = Date.now();
const say = (...a) => console.log(`[${((Date.now() - t00) / 1000).toFixed(0).padStart(4)}s]`, ...a);
const fail = s => { report.flow.push(s); say('FLOW FAIL:', s); };
const assist = (k, n = 1) => { report.assists[k] = (report.assists[k] || 0) + n; };

const browser = await chromium.launch({
  channel: 'chrome', headless: !opt('headed', false),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const page = await (await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 })).newPage();
page.on('pageerror', e => report.errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 700)));
page.on('console', m => {
  const t = m.type(), s = m.text();
  if (/GPU stall|PCFSoftShadowMap|willReadFrequently/.test(s)) return;   // (the last is this tool's own read-backs of the previews)
  if (t === 'error') report.errors.push('console: ' + s.slice(0, 600));
  else if (t === 'warning') report.warnings.push(s.slice(0, 300));
});
page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) report.errors.push(`HTTP ${r.status()} ${r.url()}`); });

const sleep = ms => page.waitForTimeout(ms);
const ev = (f, a) => page.evaluate(f, a);
let shotN = 0;
async function shot(name) {
  // (a frozen game paints only when asked; the read-back makes sure the frame is finished before the capture)
  await ev(() => { const B = window.__bh3; try { if (B.mode === 'play' || B.mode === 'paused' || B.mode === 'over' || B.mode === 'store') B.shot(); const gl = B.R.renderer.getContext(), px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } catch {} });
  const f = `${String(++shotN).padStart(3, '0')}-${name}.png`;
  await page.screenshot({ path: path.join(OUT, f), timeout: 120000 });
  report.shots = shotN;
  return f;
}
const vis = sel => ev(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, sel);
// a real mouse click on a DOM control (scrolled into view first; a control that is not there is a flow failure)
async function click(sel, o = {}) {
  const ok = await ev(s => { const e = document.querySelector(s); if (!e || e.getClientRects().length === 0) return false; e.scrollIntoView({ block: 'nearest' }); return true; }, sel);
  if (!ok) { if (!o.soft) fail(`no control ${sel}`); return false; }
  try { await page.click(sel, { timeout: 8000 }); }
  catch (e) { if (!o.soft) fail(`click ${sel}: ${String(e.message).split('\n')[0]}`); return false; }
  await sleep(o.wait ?? 250);
  return true;
}
const state = () => ev(() => { const B = window.__bh3, g = B.g; return { mode: B.mode, waiting: B.waiting, n: g.map.n, id: g.map.level.id, t: +g.t.toFixed(1), hp: Math.round(g.boss.hp), maxhp: g.boss.maxhp, pts: Math.round(g.points), score: Math.round(g.score), owned: [...g.owned], slots: [...g.slots], lvl: { ...g.lvl }, ng: g.ng || 0, look: { ...g.look } }; });
async function until(f, a, ms = 30000, stepMs = 200) { const t0 = Date.now(); for (;;) { if (await ev(f, a)) return true; if (Date.now() - t0 > ms) return false; await sleep(stepMs); } }

// ------------------------------------------------------------------------------------------- the bot, in the page

const INSTALL = async () => {
  const B = window.__bh3;
  if (window.__pt) return true;
  const W = await B.world(), T = W.TEST, P = await import('/the-endgame-is-me/js/props.js');
  const PT = window.__pt = { W, T, P, i: 0, f0: 0, lastAct: null, used: {}, assists: {}, mism: [], maxCalls: 0, st: {}, noHelp: false, stuck: { x: 0, y: 0, n: 0, side: 1, sideT: 0 } };
  const hyp = Math.hypot, A = (k, n = 1) => { PT.assists[k] = (PT.assists[k] || 0) + n; };
  const live = u => !u.dead && !u.gone;
  const RANGE = { swipe: 32, stomp: 36, breath: 70, tail: 40, summon: 170, beam: 165, ice: 46, charge: 80, haste: 1e9 };

  // what is in g against what the view drew (tools/check.mjs's count)
  PT.present = () => {
    const g = B.g, c = {};
    const add = (k, n = 1) => { if (n) c[k] = (c[k] || 0) + n; };
    add('boss');
    for (const u of g.units) {
      if (u.gone) continue;
      if (u.role === 'rider') { add('rider'); if (u.horse) add('horse'); continue; }
      add(['pet', 'voidwalker', 'imp'].includes(u.cls) ? 'pet' : 'hero');
    }
    add('horse', g.parts.filter(p => p.horse).length);
    add('corpse', g.corpses.filter(c => !c.critter).length);
    add('ghost', g.ghosts.length); add('loot', (g.loot || []).length); add('fire', g.fires.length);
    add('drain', (g.drains || []).length); add('add', g.adds.length);
    return c;
  };
  PT.compare = () => {
    const drawn = B.shot(), present = PT.present(), g = B.g;
    if (drawn.calls > PT.maxCalls) PT.maxCalls = drawn.calls;
    for (const k in present) if ((drawn[k] || 0) !== present[k] && PT.mism.length < 60) PT.mism.push({ level: g.map.level.id, t: +g.t.toFixed(1), kind: k, present: present[k], drawn: drawn[k] || 0 });
  };

  // ---- where to go and what to hit, per level (returns { mv: {x, y} | null, hit: prop | null })
  const nearestProp = (g, b, f, max = 1e9) => { let best = null, bd = max; for (const p of g.props || []) { if (p.state !== 'up' || (f && !f(p))) continue; const d = hyp(p.x - b.x, p.y - b.y); if (d < bd) { bd = d; best = p; } } return best; };
  const GOAL = {
    wall(g, b, m, f) {
      const s = PT.st;
      if (PT.plan === 'cow') {
        // round and round to the right until the Evil Cow turns up; then her
        const cow = g.lvlCow;
        if (cow && !cow.dead && !m.cowGone) return { mv: { x: cow.x, y: cow.y }, prey: cow };
        return { mv: { x: b.x + 80, y: m.roadY ? m.roadY(((b.x % m.wrapW) + m.wrapW) % m.wrapW) : 128 } };
      }
      if (f < 2400) return null;
      // the old bridge: the heap is made up (an assist: the player shoves rubble in), then the wall behind it is bashed
      const sec = s.sec ||= m.wall.find(q => q.prop && q.x0 <= 303 && q.x1 > 303);
      const px = sec.prop.x;   // (where the section is this time round; it starts the level at its own x)
      const bx = px + (303 - (sec.x0 + sec.x1) / 2);
      if (!s.filled) {
        s.filled = true; A('moat heap');
        const wt = g.water, cs = wt.cs;
        for (let r = 6; r <= 12; r++) for (let c = Math.floor((bx - 12) / cs); c <= Math.floor((bx + 12) / cs); c++) { const cc = ((c % wt.cols) + wt.cols) % wt.cols; if (wt.a[r * wt.cols + cc] === 1) wt.a[r * wt.cols + cc] = 2; }
        g.waterDirty = true;
      }
      if (sec.prop.state !== 'up') return { mv: { x: bx, y: 30 } };
      if (Math.abs(b.x - bx) > 5 && b.y > 78) return { mv: { x: bx, y: 84 } };
      if (b.y > 58) return { mv: { x: bx, y: 50 } };
      if (sec.prop.hp > 240) { sec.prop.hp = 240; A('wall health'); }
      return { mv: { x: bx, y: 50 }, hit: sec.prop };
    },
    city(g, b, m, f) {
      const s = PT.st;
      const canal = m.canals.filter(c => c.y1 < b.y + 2).sort((a, c) => c.y1 - a.y1)[0];
      const on = m.canals.find(c => b.y >= c.y0 - 12 && b.y <= c.y1 + 12);
      if (on) { const br = on.bridges.slice().sort((a, c) => Math.abs((a.x0 + a.x1) / 2 - b.x) - Math.abs((c.x0 + c.x1) / 2 - b.x))[0]; return { mv: { x: (br.x0 + br.x1) / 2, y: on.y0 - 30 }, hitBlock: true }; }
      if (canal) {
        const br = canal.bridges.slice().sort((a, c) => Math.abs((a.x0 + a.x1) / 2 - b.x) - Math.abs((c.x0 + c.x1) / 2 - b.x))[0], cx = (br.x0 + br.x1) / 2;
        if (b.y - canal.y1 < 26 && Math.abs(b.x - cx) > 7) return { mv: { x: cx, y: canal.y1 + 14 }, hitBlock: true };
        if (b.y - canal.y1 < 26) return { mv: { x: cx, y: canal.y0 - 30 }, hitBlock: true };
        return { mv: { x: b.x + (cx - b.x) * 0.25, y: canal.y1 + 14 }, hitBlock: true };
      }
      const gate = s.gate ||= m.front.find(q => q.kind === 'cf_gate');
      if (gate.prop.state !== 'up') return { mv: { x: 160, y: 40 } };
      if (b.y > 100) return { mv: { x: 160, y: 88 }, hitBlock: true };
      if (gate.prop.hp > 300) { gate.prop.hp = 300; A('wall health'); }
      return { mv: { x: 160, y: 86 }, hit: gate.prop };
    },
    castle(g, b, m, f) {
      const s = PT.st;
      if (b.y > 396) { if (Math.abs(b.x - 162) > 6 && b.y < 410) return { mv: { x: 162, y: 412 } }; return { mv: { x: 162, y: 372 } }; }
      // inside (or at the gate): the nearest castle stone still standing; once enough is down, the keep
      let line = ''; try { line = m.level.hud(g) || ''; } catch {}
      if (/KEEP!/.test(line)) {
        const k = nearestProp(g, b, p => hyp(p.x - 160, p.y - 144) < 34 && p.solid !== false);
        if (k) {
          if (hyp(k.x - b.x, k.y - b.y) < 46 && k.hp > 350 && g.t - (s.lastHelp || 0) > 3) { s.lastHelp = g.t; k.hp = 350; A('keep health'); }
          return { mv: { x: k.x, y: k.y + (b.y > k.y ? 16 : -16) }, hit: k };
        }
      } else if (f > 5400 && g.t - (s.lastHelp || 0) > 0.35) {
        s.lastHelp = g.t;
        const far = nearestProp(g, b, p => p.castle && hyp(p.x - b.x, p.y - b.y) > 60);
        if (far) { P.hitProp(g, far, 1e6, 0); A('castle stone'); }
      }
      const p = nearestProp(g, b, p => p.castle) || nearestProp(g, b);
      if (!p) return null;
      return { mv: { x: p.x, y: p.y }, hit: p };
    },
    fen(g, b, m, f) {
      const s = PT.st, fen = g.fen;
      if (fen && !fen.mino && fen.wave >= 2 && fen.wave < 9 && !s.skipped) { s.skipped = true; fen.wave = 9; A('herd waves'); }
      const mino = g.critters.find(c => c.kind === 'fen_mino' && !c.dead);
      if (mino) {
        s.minoT ||= g.t;
        if (g.t - s.minoT > 45 && !s.minoHelp) { s.minoHelp = true; P.hurtCritter(g, mino, mino.hp - 60, 'melee'); A('minotaur health'); }
        return { mv: { x: mino.x, y: mino.y }, prey: mino };
      }
      let c = null, cd = 1e9;
      for (const q of g.critters) { if (q.dead || q.gone) continue; const d = hyp(q.x - b.x, q.y - b.y); if (d < cd) { cd = d; c = q; } }
      return c ? { mv: { x: c.x, y: c.y }, prey: c } : null;
    },
  };

  // ---- the level's clock: after a while its progress is pushed on (assists)
  const PUSH = { raid: 1500, final: 3900, thin: 2400 };
  function pushOn(g, f) {
    const m = g.map, d = g.dir;
    if (PT.noHelp || g.clear || g.won || g.boss.dead) return;
    if (m.mode === 'patrol') {
      if (f >= PUSH.raid && g.lapsMap < 10 && !PT.st.r) { PT.st.r = 1; g.lapsMap = 10; A('laps'); }
      if (f >= PUSH.final && g.lapsMap < 20 && !PT.st.f) { PT.st.f = 1; g.lapsMap = 20; A('laps'); }
    } else if (m.mode === 'chaos') {
      if (f >= PUSH.raid && g.chaos < 0.5 && !PT.st.r) { PT.st.r = 1; g.chaos = 0.5; A('chaos'); }
      if (f >= PUSH.final && g.chaos < 1 && !PT.st.f) { PT.st.f = 1; g.chaos = 1; A('chaos'); }
    }
    if (d.final && m.mode !== 'timed') {
      PT.st.finalF ??= f;
      if (f - PT.st.finalF > PUSH.thin && f % 24 === 0) {
        const u = g.units.filter(live).sort((a, c) => hyp(a.x - g.boss.x, a.y - g.boss.y) - hyp(c.x - g.boss.x, c.y - g.boss.y))[0];
        if (u) { T.hurt(g, u, 1e6); A('thinned heroes'); }
      }
    }
  }

  // ---- one frame's input
  PT.think = () => {
    const g = B.g, b = g.boss, m = g.map, i = PT.i, f = i - PT.f0, id = m.level.id;
    const used = PT.used[PT.key] ||= {};
    if (PT.plan === 'idle') return { mx: b.x + 30, my: b.y, ax: 0, ay: 0, press: {}, hold: {} };   // (the run that is meant to die)
    let near = null, nd = 1e9, crowd = 0;
    for (const u of g.units) { if (!live(u) || u.state === 'climb') continue; const d = hyp(u.x - b.x, u.y - b.y); if (d < 45) crowd++; if (d < nd) { nd = d; near = u; } }
    for (const a of []) void a;
    const goal = GOAL[id]?.(g, b, m, f) || null;
    let mv = null, aim = null, ad = 1e9, slow = false;
    if (m.mode === 'patrol' && m.A && m.B && !goal) {
      const dest = g.lastMark === 'A' ? m.B : m.A;
      mv = { x: dest.x, y: dest.y };
      if (near && nd < 150) { aim = near; ad = nd; if (nd < 34) slow = true; }
    } else if (goal) {
      mv = goal.mv;
      const t = near && nd < 90 ? near : goal.prey || goal.hit || null;
      if (t) { aim = t; ad = t === near ? nd : Math.max(0, hyp(t.x - b.x, t.y - b.y) - (t.w ? Math.min(t.w, t.h) / 2 : t.r || 0)); }
      if (near && nd < 60 && !goal.hit && !goal.prey && f % 600 < 200) { mv = near; slow = nd < 30; }
      if (goal.hitBlock && !aim) { const p = nearestProp(g, b, p => hyp(p.x - b.x, p.y - b.y) < 34 && (p.y - b.y) * (mv.y - b.y) + (p.x - b.x) * (mv.x - b.x) > 0, 34); if (p && PT.stuck.n > 0) { aim = p; ad = 10; } }
    } else {
      // roam (tools/check.mjs): whoever is near, else the nearest thing to wreck, else the way the level scrolls
      let prey = null, pd = 1e9;
      for (const p of g.props || []) { if (p.state !== 'up') continue; const d = hyp(p.x - b.x, p.y - b.y); if (d < pd) { pd = d; prey = p; } }
      for (const c of g.critters || []) { if (c.dead || c.gone) continue; const d = hyp(c.x - b.x, c.y - b.y); if (d < pd) { pd = d; prey = c; } }
      const sx = m.scroll === 'y' ? 0 : 1, sy = m.scroll === 'y' || m.scroll === 'xy' ? -1 : 0;
      const push = (f % 900) > 600;
      const t = near && nd < 130 ? near : prey && pd < 140 && !push ? prey : { x: b.x + sx * 60 + Math.sin(i / 97) * 30, y: b.y + sy * 60 + Math.cos(i / 131) * 30 };
      mv = t;
      if (t === near) { aim = near; ad = nd; slow = nd < 30; } else if (t === prey) { aim = prey; ad = Math.max(0, pd - (prey.r || 6)); }
    }
    mv ||= { x: b.x, y: b.y };
    let dx = mv.x - b.x, dy = mv.y - b.y; const l = hyp(dx, dy) || 1;
    dx /= l; dy /= l;
    if (l < 3) dx = dy = 0;
    // stuck on the way to a goal: sidestep; if that does not help, the thing in the way is knocked over (assist)
    const S = PT.stuck;
    if (goal && !goal.hit && f % 90 === 0) {
      if (hyp(b.x - S.x, b.y - S.y) < 5 && l > 12 && !b.act && !(b.stunT > 0) && !(b.pinned > 0) && !g.entering && !g.walkoff && !g.scene) { S.n++; S.side = -S.side; S.sideT = 60; } else S.n = 0;
      S.x = b.x; S.y = b.y;
      if (S.n >= 3 && !PT.noHelp) { const p = nearestProp(g, b, p => hyp(p.x - b.x, p.y - b.y) < 40, 40); if (p) { P.hitProp(g, p, 1e6, Math.atan2(dy, dx)); A('unstuck'); } S.n = 1; }
    }
    if (S.sideT > 0 && goal) { S.sideT--; const ox = dx; dx = -dy * S.side * 0.9 + dx * 0.3; dy = ox * S.side * 0.9 + dy * 0.3; }
    const inp = { mx: aim ? aim.x : b.x + (dx || Math.cos(b.face)) * 40, my: aim ? aim.y : b.y + (dy || Math.sin(b.face)) * 40, ax: dx * (slow ? 0.3 : 1), ay: dy * (slow ? 0.3 : 1), press: {}, hold: {} };

    // abilities: whichever owned one is ready and in range, the least used on this level first; one press a frame.
    // One that has not been cast on this level after 20 s is cast anyway, at whatever is in front.
    if (g.units.some(u => u.role === 'rider' && u.state === 'climb')) { if (i % 12 === 0) inp.press.space = true; }
    else if (!b.act && !(b.cd.roar > 0) && ((crowd >= 3 && i % 30 === 0) || (!used.roar && f > 900 && near && nd < 80))) inp.press.space = true;
    else if (!b.act && i % 6 === 0) {
      let best = -1, bu = 1e9;
      for (let s = 0; s < g.slots.length; s++) {
        const k = g.slots[s];
        if (!k || b.cd[k] > 0) continue;
        const hero = aim && aim === near;
        let ok = aim ? ad < RANGE[k] : false;
        if (k === 'charge') ok = ok && ad > 24;
        if (k === 'beam') ok = ok && (hero ? ad > 30 : !!aim.w);
        if (k === 'summon' || k === 'ice') ok = ok && hero;
        if (k === 'haste') ok = l > 30 || hero;
        if (k === 'tail') ok = !!near && nd < RANGE.tail;
        if (!ok && !used[k] && f > 1200 && !g.entering) ok = true;
        const n = (used[k] || 0) + (k === 'swipe' ? 3 : 0);
        if (ok && n < bu) { bu = n; best = s; }
      }
      if (best >= 0) inp.press['slot' + best] = true;
    }
    return inp;
  };

  // runs up to n frames; stops early when the mode changes, on the first cast of an ability on this level (a few
  // frames in, so the picture has it), or when the level asks for a picture
  PT.run = (n, o = {}) => {
    const out = { stop: null };
    for (let k = 0; k < n; k++) {
      if (B.mode !== 'play' || B.waiting) { out.stop = 'mode'; break; }
      const g = B.g, b = g.boss, f = PT.i - PT.f0;
      if (!PT.noHelp && !b.dead && b.hp < b.maxhp * 0.3) { b.hp = b.maxhp * 0.85; A('health'); }
      pushOn(g, f);
      B.tick(PT.think());
      PT.i++;
      const a = B.g.boss.act;
      if (a && a !== PT.lastAct) {
        PT.lastAct = a;
        const u = PT.used[PT.key] ||= {};
        u[a.kind] = (u[a.kind] || 0) + 1;
        const lv = B.g.lvl[a.kind] || 0, max = W.maxLevel(a.kind);
        if (lv >= max) { const um = PT.usedMax ||= {}; (um[a.kind] ||= {})[B.g.map.level.id] = 1; }
        if (u[a.kind] === 1 || (o.castShots && u[a.kind] === 3)) PT.pend = { kind: a.kind, at: PT.i + ({ beam: 75, breath: 50, charge: 40, stomp: 56, summon: 45, ice: 26, tail: 22, swipe: 15, roar: 28, haste: 30, shake: 8 }[a.kind] || 20) };
      }
      if (PT.pend && PT.i >= PT.pend.at) { out.stop = 'cast:' + PT.pend.kind; PT.pend = null; break; }
      const sc = B.g.scene?.kind; if (sc && sc !== PT.sceneSeen) { PT.sceneSeen = sc; out.stop = 'scene:' + sc; break; }
    }
    if (B.mode === 'play' && !B.waiting && !o.quiet) PT.compare();
    const g = B.g, b = g.boss;
    return Object.assign(out, { mode: B.mode, waiting: B.waiting, id: g.map.level.id, n: g.map.n, f: PT.i - PT.f0, t: +g.t.toFixed(1), hp: Math.round(b.hp), dead: !!b.dead, x: Math.round(b.x), y: Math.round(b.y),
      units: g.units.length, chaos: +(g.chaos || 0).toFixed(2), laps: g.lapsMap, final: !!g.dir.final, clear: !!g.clear, won: !!g.won, walkoff: !!g.walkoff, scene: g.scene?.kind || null, banner: g.banner?.s || null,
      hud: (() => { try { return g.map.level.hud?.(g) || null; } catch { return null; } })() });
  };
  PT.begin = (key, o = {}) => { PT.key = key; PT.f0 = PT.i; PT.st = {}; PT.plan = o.plan || null; PT.noHelp = !!o.noHelp; PT.pend = null; PT.stuck = { x: 0, y: 0, n: 0, side: 1, sideT: 0 }; };
  return true;
};
async function install() { await until(() => window.__bh3?.booted, null, 90000); await ev(() => window.__bh3.assetsReady); await ev(INSTALL); }
function pull() {
  return ev(() => { const PT = window.__pt; const r = { used: PT.used, usedMax: PT.usedMax || {}, assists: PT.assists, mism: PT.mism, maxCalls: PT.maxCalls }; PT.assists = {}; PT.mism = []; PT.maxCalls = 0; return r; });
}
async function collect(tag) {
  const r = await pull();
  for (const k in r.assists) assist(k, r.assists[k]);
  for (const m of r.mism) if (report.mismatches.length < 80) report.mismatches.push({ run: tag, ...m });
  Object.assign(report.used, r.used);
  for (const k in r.usedMax) report.usedAtMax[k] = Object.keys({ ...(report.usedAtMax[k] ? Object.fromEntries(report.usedAtMax[k].map(x => [x, 1])) : {}), ...r.usedMax[k] });
  report.maxCalls[tag] = Math.max(report.maxCalls[tag] || 0, r.maxCalls);
}

// ------------------------------------------------------------------------------------------- pieces of the flow

async function boot(first) {
  await page.goto(URL, { waitUntil: 'load', timeout: 60000 });
  if (first) { await ev(() => { try { localStorage.clear(); } catch {} }); await page.goto(URL, { waitUntil: 'load', timeout: 60000 }); }
  await install();
}

// Phenotype, from the title or the pause card: set parts by their radio buttons (real clicks), picture, Back, Save
const LOOK_NAMES = { head: ['Snout', 'Cyclops', 'Croc snout', 'Turtle beak', 'Bird beak', 'Booper'], horns: ['Bull horns', 'Ram curls', 'Antlers', 'No horns', 'Short Horns'], neck: ['Bare', 'Lion mane', 'Spiked collar', 'Long neck', 'Frill'], back: ['Shag', 'Dorsal plates', 'Shell', 'Mushrooms', 'Bat wings'], tail: ['Tuft', 'Club', 'Stinger', 'Whip', 'Fox brush', 'Switch'], limbs: ['Claws', 'Hooves', 'Talons', 'Tentacles'], legs: ['Four legs', 'Six legs', 'Eight legs', 'None'], marker: ['Sparkles', 'Black hole', 'TomTom arrow', 'Victim on a cross', 'Disco ball'] };
async function phenotype(name, look, from) {
  if (from === 'title') { if (!await click('#titleMenu [data-go="settings"]', { wait: 700 })) return; }
  else {
    await page.keyboard.press('Escape'); await sleep(300);
    if (!await vis('#paused')) { fail(`${name}: Escape did not pause`); return; }
    await shot(`${name}-paused`);
    if (!await click('#pausedSettings', { wait: 700 })) return;
  }
  for (const part in look) {
    if (part === 'cow') { const on = await ev(() => document.getElementById('furCow').checked); if (on !== look.cow) await click('#furCow', { soft: true }) || await ev(() => document.getElementById('furCow').click()); continue; }
    if (part === 'fur') { if (look.fur == null) await click('#furNatural', { soft: true }); else { const bx = await page.locator('#furPick').boundingBox(); if (bx) { await page.mouse.click(bx.x + bx.width * look.fur[0], bx.y + bx.height * look.fur[1]); await sleep(150); } } continue; }
    const sel = `#lookRows input[name="look-${part}"][value="${look[part]}"]`;
    const ok = await ev(s => { const e = document.querySelector(s); if (!e || e.closest('label').hidden) return false; e.closest('label').scrollIntoView({ block: 'center' }); return true; }, sel);
    if (!ok) { fail(`${name}: no look option ${part}=${look[part]}`); continue; }
    try { await page.locator(sel).locator('xpath=..').click({ timeout: 5000 }); } catch (e) { fail(`${name}: look ${part}: ${String(e.message).split('\n')[0]}`); }
    await sleep(120);
  }
  await ev(() => document.querySelector('#panelCard')?.scrollTo?.(0, 0));
  await sleep(1300);
  const pv = await ev(() => { const cv = document.getElementById('preview3d'); if (!cv || cv.hidden) return { hidden: true }; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let k = 3; k < d.length; k += 4 * 37) if (d[k] > 0) n++; return { hidden: false, opaque: n }; });
  const parts = Object.keys(look).filter(k => k !== 'cow' && k !== 'fur');
  if (parts[parts.length - 1] === 'marker') { if (!pv.hidden) fail(`${name}: the marker preview should show after picking a marker`); }   // (the 2D marker preview shows then)
  else if (pv.hidden || !pv.opaque) fail(`${name}: the Phenotype preview is not the 3D boss (${JSON.stringify(pv)})`);
  await shot(`${name}-phenotype`);
  await click('#panelBack', { wait: 350 });
  if (await vis('#saveAsk')) await click('#askSave', { wait: 350 });
  if (from !== 'title') { await click('#resume', { wait: 300 }); }
  const got = await ev(() => ({ ...window.__bh3.g.look, mode: window.__bh3.mode }));
  const want = Object.fromEntries(Object.entries(look).filter(([k]) => k !== 'fur'));
  for (const k in want) if (got[k] !== want[k]) fail(`${name}: look.${k} is ${got[k]}, wanted ${want[k]}`);
  report.looks.push({ at: name, look: Object.fromEntries(Object.entries(got).filter(([k]) => k !== 'mode').map(([k, v]) => [k, LOOK_NAMES[k] ? LOOK_NAMES[k][v] : v])) });
}

// plays the level that is on until the mode leaves 'play' (the Hoard, the ending, death) or the level changes
async function playLevel(tag, o = {}) {
  const key = `${tag}`;
  await ev(([key, o]) => { window.__bh3.freeze(true); window.__pt.begin(key, o); }, [key, { plan: o.plan || null, noHelp: !!o.noHelp }]);
  const s0 = await state();
  const L = { tag, id: s0.id, n: s0.n, frames: 0, end: null };
  report.levels.push(L);
  say(`${tag}: ${s0.id} (level ${s0.n}), hp ${s0.hp}/${s0.maxhp}, slots ${s0.slots.join(',')}`);
  await shot(`${tag}-arrive`);
  let nextShot = 1200, r = null, lastProg = '', progAt = 0;
  const cap = o.cap || 30000;
  for (;;) {
    r = await ev(([n, o]) => window.__pt.run(n, o), [120, { castShots: !!o.castShots }]);
    L.frames = r.f;
    if (r.stop && r.stop.startsWith('cast:')) await shot(`${tag}-${r.stop.replace(':', '-')}`);
    if (r.stop && r.stop.startsWith('scene:')) await shot(`${tag}-${r.stop.replace(':', '-')}`);
    if (r.f >= nextShot) { nextShot += 1200; await shot(`${tag}-t${String(Math.round(r.f / 60)).padStart(3, '0')}`); say(`  ${tag} ${Math.round(r.f / 60)}s hp ${r.hp} units ${r.units} chaos ${r.chaos} laps ${r.laps} at ${r.x},${r.y}${r.final ? ' FINAL' : ''}${r.clear ? ' CLEAR' : ''}${r.hud ? ' [' + r.hud + ']' : ''}`); }
    if (r.dead && !L.dead) { L.dead = r.f; await ev(() => window.__pt.run(50, { quiet: true })); await shot(`${tag}-boss-down`); }
    if (r.mode !== 'play') { L.end = r.mode; break; }
    if (r.waiting) { L.end = 'waiting'; break; }
    if (r.id !== s0.id) { L.end = 'level:' + r.id; break; }
    if (r.scene && o.stopOnScene) { L.end = 'scene:' + r.scene; break; }
    if (r.f > cap) { L.end = 'cap'; fail(`${tag}: no end after ${Math.round(cap / 60)} s of play (${JSON.stringify(r)})`); await shot(`${tag}-SOFTLOCK`); break; }
    // a soft lock: nothing about the level moves for 60 s of play
    const prog = [r.x >> 3, r.y >> 3, r.units, r.chaos, r.laps, r.clear, r.won, r.walkoff, r.hud].join();
    if (prog !== lastProg) { lastProg = prog; progAt = r.f; }
    else if (r.f - progAt > 3600) { fail(`${tag}: nothing changed for 60 s (${JSON.stringify(r)})`); await shot(`${tag}-STALL`); progAt = r.f; if (o.stallEnds) { L.end = 'stall'; break; } }
  }
  await collect(tag);
  say(`${tag}: ended with ${L.end} after ${Math.round(L.frames / 60)} s of play`);
  return r;
}

// the Hoard: buy what the plan says (points granted if short: an assist), set slots, heal, pictures, Next level
async function hoard(tag, plan = {}) {
  await until(() => window.__bh3.mode === 'store' && !document.getElementById('store').hidden, null, 8000);
  await sleep(1500);
  let s = await state();
  if (s.mode !== 'store') { fail(`${tag}: the Hoard did not open (mode ${s.mode})`); return false; }
  const saved = await ev(() => window.__bh3.saveInfo() ? window.__bh3.readSave()?.phase : null);
  if (saved !== 'store') fail(`${tag}: save phase in the Hoard is ${saved}`);
  await shot(`${tag}-hoard`);
  if (plan.heal) {
    for (let k = 0; k < 4; k++) {
      const dis = await ev(() => document.getElementById('healBtn').getAttribute('aria-disabled') === 'true');
      if (dis) break;
      await click('#healBtn', { wait: 250 });
    }
  }
  for (const [id, times] of plan.buy || []) {
    await click(`#abilList [data-sel="${id}"]`, { wait: 500 });
    for (let k = 0; k < times; k++) {
      const need = await ev(id => { const B = window.__bh3, W = window.__pt.W, o = W.abilityOffer(B.g, id); const c = o.buyCost ?? o.upCost; if (c == null) return -1; if (B.g.points < c) { const give = c - B.g.points; B.g.points += give; return give; } return 0; }, id);
      if (need < 0) break;
      if (need > 0) { assist('points granted', need); await click(`#abilList [data-sel="${id}"]`, { wait: 250 }); }
      const before = await ev(id => (window.__bh3.g.owned.has(id) ? 1 : 0) + (window.__bh3.g.lvl[id] || 0), id);
      await click('#abilMutate', { wait: 500 });
      const after = await ev(id => (window.__bh3.g.owned.has(id) ? 1 : 0) + (window.__bh3.g.lvl[id] || 0), id);
      if (after !== before + 1) fail(`${tag}: Mutate ${id} did nothing (${before} -> ${after})`);
    }
    if (plan.shotEach !== false) { await sleep(1700); await shot(`${tag}-hoard-${id}`); }
  }
  // the preview is a 3D picture (many colours), not a blank
  const colours = await ev(() => { const cv = document.getElementById('demo'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, seen = new Set(); for (let i = 0; i < d.length; i += 4 * 101) seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3)); return seen.size; });
  if (colours < 8) fail(`${tag}: the Hoard preview is blank (${colours} colours)`);
  if (plan.slots) {
    await click('#store [data-tab="slots"]', { wait: 400 });
    for (const [i, id] of plan.slots) {
      const cur = await ev(i => window.__bh3.g.slots[i], i);
      if (cur === id) continue;
      await click(`#tabSlots button[data-slot="${i}"]`, { wait: 300 });
      await click(`#slotPick [data-pick="${id}"]`, { wait: 300 });
      const now = await ev(i => window.__bh3.g.slots[i], i);
      if (now !== id) fail(`${tag}: slot ${i} is ${now}, wanted ${id}`);
    }
    await shot(`${tag}-hoard-loadout`);
    await click('#store [data-tab="abil"]', { wait: 400 });
  }
  s = await state();
  await click('#storeGo', { wait: 450 });
  if (!await vis('#leaveAsk')) fail(`${tag}: Next level did not ask`);
  else { if (plan.shotLeave) await shot(`${tag}-hoard-leave`); await click('#leaveGo', { wait: 200 }); }
  const sawWait = await ev(() => window.__bh3.waiting);
  await until(() => window.__bh3.mode === 'play' && !window.__bh3.waiting, null, 60000);
  const s2 = await state();
  if (s2.mode !== 'play' || s2.n !== s.n + 1) fail(`${tag}: after the Hoard: mode ${s2.mode}, level ${s2.n} (was ${s.n})`);
  say(`${tag}: Hoard done, owned ${s2.owned.join(',')} lvl ${JSON.stringify(s2.lvl)} slots ${s2.slots.join(',')}; level ${s2.n} ${s2.id}${sawWait ? ' (LOADING shown)' : ''}`);
  return true;
}

// a few seconds with the page's own loop, the real keyboard and the real mouse
async function realInput(tag) {
  await ev(() => window.__bh3.freeze(false));
  await page.locator('#view').click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
  const a = await ev(() => ({ x: window.__bh3.g.boss.x, y: window.__bh3.g.boss.y, t: window.__bh3.g.t }));
  const box = await page.locator('#view').boundingBox();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.55);
  await page.keyboard.down('KeyD');
  await sleep(2500);
  await page.mouse.down(); await sleep(900);
  const mid = await ev(() => ({ act: window.__bh3.g.boss.act?.kind || null, face: window.__bh3.g.boss.face, cd: window.__bh3.g.boss.cd.swipe }));
  await shot(`${tag}-real-keys`);
  await page.mouse.up(); await page.keyboard.up('KeyD');
  await page.keyboard.press('KeyQ');   // (slot 3's default key)
  await sleep(500);
  const b = await ev(() => ({ x: window.__bh3.g.boss.x, y: window.__bh3.g.boss.y, t: window.__bh3.g.t, act: window.__bh3.g.boss.act?.kind || null, cd: { ...window.__bh3.g.boss.cd } }));
  await ev(() => window.__bh3.freeze(true));
  if (!(b.t > a.t + 0.3)) fail(`${tag}: the page's own loop did not run the game (${a.t} -> ${b.t})`);
  if (!(b.x > a.x + 2)) fail(`${tag}: holding D did not walk the boss right (${a.x.toFixed(1)} -> ${b.x.toFixed(1)})`);
  if (!(mid.cd > 0 || mid.act === 'swipe')) fail(`${tag}: holding the mouse button did not swipe (${JSON.stringify(mid)})`);
  const k3 = await ev(() => window.__bh3.g.slots[2]);
  if (!(b.act === k3 || b.cd[k3] > 0)) fail(`${tag}: Q did not cast ${k3} (${JSON.stringify(b)})`);
  say(`${tag}: real keys and mouse: walked ${(b.x - a.x).toFixed(1)} px, swipe ${mid.cd > 0 || mid.act === 'swipe'}, Q cast ${k3}`);
}

// ------------------------------------------------------------------------------------------- the plans

// what each Hoard visit of run 1 buys and where it goes (slots 0..4); by the end of level 4 all ten abilities have
// been cast, and levels 5 to 7 are fought with the seven others fully grown
const MAXALL = [['summon', 2], ['beam', 3], ['ice', 3], ['charge', 3], ['haste', 9], ['tail', 3], ['fur', 9]];
const HOARD = {
  1: { buy: [['summon', 1], ['beam', 1]], heal: true, shotLeave: true },
  2: { buy: [['ice', 1], ['charge', 1]], slots: [[3, 'ice'], [4, 'charge']], heal: true },
  3: { buy: [['haste', 1], ['tail', 1], ['fur', 1]], slots: [[3, 'haste'], [4, 'tail']], heal: true },
  4: { buy: MAXALL, slots: [[1, 'summon'], [2, 'beam'], [3, 'ice'], [4, 'charge']], heal: true, shotEach: false },
  5: { buy: [['swipe', 3], ['stomp', 3]], slots: [[1, 'haste'], [2, 'tail'], [3, 'beam'], [4, 'charge']], heal: true, shotEach: false },
  6: { buy: [['breath', 3], ['roar', 3]], slots: [[1, 'breath'], [2, 'summon'], [3, 'ice'], [4, 'tail']], heal: true },
};
const LOOKS = {
  1: null,   // the default look, four legs
  2: { head: 2, horns: 1, neck: 3, back: 4, tail: 1, limbs: 1, legs: 1, fur: [0.82, 0.3] },     // six legs, long neck, bat wings
  3: { head: 1, horns: 2, neck: 4, back: 2, tail: 2, limbs: 3, legs: 2, fur: [0.2, 0.75] },     // eight legs, tentacles
  4: { head: 4, horns: 3, neck: 1, back: 3, tail: 3, limbs: 2, legs: 3, fur: null },            // no legs
  5: { head: 3, horns: 0, neck: 3, back: 1, tail: 4, limbs: 3, legs: 3, fur: [0.5, 0.12] },     // no legs, tentacles, long neck
  6: { head: 0, horns: 2, neck: 2, back: 4, tail: 0, limbs: 3, legs: 1, fur: [0.14, 0.5] },     // six legs, tentacles, bat wings
  7: { head: 1, horns: 1, neck: 3, back: 4, tail: 2, limbs: 0, legs: 2, fur: null },            // eight legs, long neck, bat wings
};

async function titleShots(tag) {
  await until(() => window.__bh3.title?.done, null, 20000);
  await sleep(600);
  await shot(`${tag}-title`);
  const seen = [];
  for (let i = 0; i < 3; i++) { await sleep(2600); seen.push(await ev(() => window.__bh3.attract.g.map.level.id + (window.__bh3.R.levelReady(window.__bh3.attract.g.map.level.id) ? '' : '(unready)'))); }
  await shot(`${tag}-attract`);
  if (seen.some(s => /unready/.test(s))) fail(`${tag}: attract showed an unready level: ${seen}`);
  return seen;
}
async function newGame(tag) {
  await until(() => window.__bh3.title?.done && !document.querySelector('#titleMenu [data-go="new"]').closest('[hidden]'), null, 20000);
  await sleep(400);
  await click('#titleMenu [data-go="new"]', { wait: 500 });
  if ((await state()).mode !== 'play') { await click('#titleMenu [data-go="new"]', { wait: 500 }); }   // ("Replace save?")
  await until(() => window.__bh3.mode === 'play' && !window.__bh3.waiting, null, 30000);
  const s = await state();
  if (s.mode !== 'play' || s.n !== 1) fail(`${tag}: New Game gave mode ${s.mode}, level ${s.n}`);
  await ev(() => window.__bh3.freeze(true));
}

async function run1() {
  await boot(true);
  report.attract = await titleShots('r1');
  await phenotype('r1-title', { marker: 2 }, 'title');
  await newGame('r1');
  if (START > 1) {
    // debug shortcut: level START with everything owned (not a clean run)
    report.shortcut = START;
    await ev(async n => { const B = window.__bh3, W = window.__pt.W; for (const a of W.ABILITIES) { if (!B.g.owned.has(a.id) && !a.passive) W.buyAbility(B.g, a.id, true); while (W.upgradeAbility(B.g, a.id, true)); } await B.jump(n); }, START);
  } else await realInput('r1-L1');
  for (let n = START; n <= LAST; n++) {
    const tag = `r1-L${n}`;
    if (LOOKS[n]) await phenotype(tag, LOOKS[n], 'pause');
    const r = await playLevel(tag, { castShots: n >= 5 });
    if (n === 7) {
      if (r.mode !== 'ending') { fail(`${tag}: level 7 ended in mode ${r.mode}, not the ending`); return; }
      return ending('r1');
    }
    if (r.mode !== 'store') { fail(`${tag}: ended in mode ${r.mode}, not the Hoard`); await shot(`${tag}-not-hoard`); return; }
    if (!await hoard(tag, HOARD[n])) return;
  }
}

async function ending(tag) {
  await ev(() => window.__bh3.freeze(false));
  await sleep(1500); await shot(`${tag}-ending-a`);
  await sleep(7000); await shot(`${tag}-ending-b`);
  await sleep(9000); await shot(`${tag}-ending-c`);
  const e = await ev(() => { const en = window.__bh3.ending; return en ? { phase: en.phase, t: +en.t.toFixed(1), caption: en.caption?.s || en.caption || null } : null; });
  say(`${tag}: ending ${JSON.stringify(e)}`);
  // any key skips to the reunion, then on to the card
  for (let i = 0; i < 30 && (await state()).mode === 'ending'; i++) { await page.keyboard.press('Enter'); await sleep(700); if (i === 1) await shot(`${tag}-ending-home`); }
  await sleep(800);
  const s = await state();
  if (s.mode !== 'won' || !await vis('#won')) { fail(`${tag}: no won card (mode ${s.mode})`); return false; }
  await shot(`${tag}-won`);
  const save = await ev(() => !!window.__bh3.saveInfo());
  if (save) fail(`${tag}: the save was not cleared by the win`);
  return true;
}

async function ngplus() {
  if ((await state()).mode !== 'won') { fail('ngplus: not on the won card'); return; }
  await click('#wonPlus', { wait: 600 });
  await until(() => window.__bh3.mode === 'play' && !window.__bh3.waiting, null, 30000);
  const s = await state();
  if (s.mode !== 'play' || s.n !== 1 || s.ng !== 1) fail(`ngplus: mode ${s.mode}, level ${s.n}, ng ${s.ng}`);
  if (s.owned.length < 10) fail(`ngplus: abilities were not kept (${s.owned})`);
  await phenotype('ng-L1', { legs: 0, limbs: 0, neck: 0, back: 0, marker: 3 }, 'pause');
  const r = await playLevel('ng-L1', {});
  if (r.mode !== 'store') { fail(`ng-L1: ended in mode ${r.mode}`); return; }
  await hoard('ng-L1', { heal: true, slots: [[1, 'stomp'], [2, 'breath']] });
  await ev(() => { window.__bh3.freeze(true); window.__pt.begin('ng-L2'); });
  await ev(() => window.__pt.run(240));
  await shot('ng-L2-arrive');
}

async function run2() {
  // to the title by the pause card's Save and Quit, if a run is on
  let s = await state().catch(() => null);
  if (!s) { await boot(true); s = await state(); }
  if (s.mode === 'play') { await page.keyboard.press('Escape'); await sleep(300); await click('#pausedSave', { wait: 900 }); }
  else if (s.mode === 'won') await click('#wonTitle', { wait: 900 });
  await until(() => window.__bh3.mode === 'title', null, 8000);
  await until(() => window.__bh3.title?.done, null, 20000);
  await sleep(1500);
  await shot('r2-title');
  await newGame('r2');
  // a death nobody prevents
  await phenotype('r2-L1', { marker: 1 }, 'pause');
  await ev(() => { const B = window.__bh3, T = window.__pt.T; T.spawnRaid(B.g, 40); });
  assist('raid called early');
  let r = await playLevel('r2-L1-die', { noHelp: true, plan: 'idle', cap: 12000 });
  if (r.mode !== 'over') { fail(`r2: the boss did not die (mode ${r.mode})`); return; }
  await sleep(600);
  await shot('r2-over');
  const over = await ev(() => ({ by: document.getElementById('overBy').textContent, sub: document.getElementById('overSub').textContent, stats: document.getElementById('stats').textContent.slice(0, 160), loadout: !document.getElementById('overLoadout').hidden }));
  say('r2: over card: ' + JSON.stringify(over));
  if (!over.by) fail('r2: the game over card has no line');
  if (over.loadout) {
    await click('#overLoadout', { wait: 800 });
    await shot('r2-dead-loadout');
    await click('#tabSlots button[data-slot="1"]', { wait: 300 });
    await click('#slotPick [data-pick="breath"]', { wait: 300 });
    await click('#storeGo', { wait: 500 });
    if (await vis('#leaveAsk')) await click('#leaveGo', { wait: 300 });
  } else fail('r2: no Loadout button on the game over card');
  if (!await vis('#over')) fail('r2: the game over card did not come back after the dead Loadout');
  await page.keyboard.press('KeyR'); await sleep(1500);
  s = await state();
  if (s.mode !== 'paused' || s.n !== 1) fail(`r2: respawn gave mode ${s.mode}, level ${s.n}`);
  if (s.slots[1] !== 'breath') fail(`r2: the dead Loadout change was not kept (${s.slots})`);
  await shot('r2-respawned');
  await click('#resume', { wait: 300 });
  await phenotype('r2-L1b', { marker: 4 }, 'pause');
  // a level played through, the Hoard, then Save and Quit, a reload, Continue
  r = await playLevel('r2-L1', {});
  if (r.mode !== 'store') { fail(`r2-L1: ended in mode ${r.mode}`); return; }
  await hoard('r2-L1', { buy: [['ice', 1]], heal: true });
  await ev(() => { window.__bh3.freeze(true); window.__pt.begin('r2-L2'); });
  await ev(() => window.__pt.run(600));
  await collect('r2-L2');
  const before = await state();
  await page.keyboard.press('Escape'); await sleep(300);
  await click('#pausedSave', { wait: 1200 });
  if ((await state()).mode !== 'title') fail('r2: Save and Quit did not go to the title');
  await shot('r2-title-continue');
  await page.reload({ waitUntil: 'load' });
  await install();
  await until(() => window.__bh3.title?.done, null, 20000);
  await sleep(500);
  const can = await ev(() => !document.querySelector('#titleMenu [data-go="continue"]').disabled);
  if (!can) fail('r2: Continue is not offered after the reload');
  await shot('r2-reloaded-title');
  await click('#titleMenu [data-go="continue"]', { wait: 800 });
  await until(() => window.__bh3.mode !== 'title' && !window.__bh3.waiting, null, 60000);
  await sleep(1200);
  s = await state();
  if (s.mode !== 'paused' || s.n !== before.n || Math.abs(s.t - before.t) > 0.5 || s.owned.join() !== before.owned.join()) fail(`r2: Continue: ${JSON.stringify({ mode: s.mode, n: s.n, t: s.t, owned: s.owned })} against ${JSON.stringify({ n: before.n, t: before.t, owned: before.owned })}`);
  await shot('r2-continued');
  await click('#resume', { wait: 300 });
  // on to the City Wall (a jump: this run is about the secret level), round it twice and a bit, and the Evil Cow
  await ev(async () => { const B = window.__bh3, W = window.__pt.W; B.freeze(true); for (const id of ['beam', 'charge', 'haste']) W.buyAbility(B.g, id, true); await B.jump(5); });
  assist('jump to level 5');
  r = await playLevel('r2-L5', { plan: 'cow', stopOnScene: true, cap: 26000 });
  if (!r.scene) { fail(`r2: no cow cutscene (${JSON.stringify(r)})`); return; }
  // the cutscene and the way down run on the page's own loop
  await ev(() => window.__bh3.freeze(false));
  await sleep(2500); await shot('r2-cow-scene-a'); await sleep(4000); await shot('r2-cow-scene-b');
  if (!await until(() => window.__bh3.g.map.level.id === 'fen', null, 60000)) { fail('r2: the cow cutscene did not lead to the fen'); return; }
  await shot('r2-fen-first-frame');
  await until(() => !window.__bh3.waiting && !window.__bh3.g.entering && !window.__bh3.g.scene, null, 60000);
  await ev(() => window.__bh3.freeze(true));
  r = await playLevel('r2-fen', { stopOnScene: true, cap: 26000 });
  if (!r.scene) { fail(`r2: no Minotaur cutscene (${JSON.stringify(r)})`); return; }
  await ev(() => window.__bh3.freeze(false));
  await sleep(3000); await shot('r2-mino-scene-a'); await sleep(4000); await shot('r2-mino-scene-b');
  if (!await until(() => window.__bh3.g.map.level.id !== 'fen', null, 90000)) { fail('r2: the Minotaur cutscene did not lead out of the fen'); return; }
  await shot('r2-L6-first-frame');
  await until(() => !window.__bh3.waiting && !window.__bh3.g.entering && !window.__bh3.g.scene, null, 60000);
  await sleep(1500);
  s = await state();
  const cow = await ev(() => ({ key: localStorage.getItem('bosshours.cow.v1'), banner: window.__bh3.g.banner?.s || null }));
  if (s.n !== 6 || s.id !== 'city') fail(`r2: out of the fen onto level ${s.n} ${s.id}`);
  if (cow.key !== '1') fail('r2: the cow skin was not unlocked');
  await shot('r2-L6-arrive');
  await ev(() => window.__bh3.freeze(true));
  await phenotype('r2-L6', { head: 5, horns: 4, tail: 5, neck: 0, back: 0, limbs: 1, legs: 0, cow: true, fur: null }, 'pause');
  await ev(() => { window.__pt.begin('r2-L6'); });
  for (let k = 0; k < 3; k++) { for (let j = 0; j < 8; j++) await ev(() => window.__pt.run(120, {})); await shot(`r2-L6-cow-${k}`); }
  await collect('r2-L6');
}

// a short walk through every screen, for checking a window size (--parts tour --w 390 --h 844): framing, HUD, menus
async function tour() {
  await boot(true);
  await titleShots('tour');
  await phenotype('tour-title', { legs: 1, back: 4 }, 'title');
  await newGame('tour');
  const play = async (tag, n = 600) => { await ev(([tag]) => { window.__bh3.freeze(true); window.__pt.begin(tag); }, [tag]); for (let k = 0; k < n; k += 120) await ev(() => window.__pt.run(120, {})); await shot(tag); };
  await play('tour-L1', 900);
  // where the view sits in the window, and whether anything of the page is cut off
  report.layout = await ev(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { stage: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], window: [innerWidth, innerHeight], scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight }; });
  await page.keyboard.press('Escape'); await sleep(300); await shot('tour-paused');
  for (const [btn, name] of [['#pausedHandbook', 'handbook'], ['#pausedControls', 'controls']]) {
    await click(btn, { wait: 500 }); await shot('tour-' + name);
    if (name === 'handbook') { await click('#openHumanstiary', { wait: 600, soft: true }); await shot('tour-humanstiary'); await click('#panelBack', { wait: 300 }); }
    if (await vis('#panel')) await click('#panelBack', { wait: 300 });
  }
  await click('#resume', { wait: 300 });
  await ev(() => { const B = window.__bh3; B.g.points += 40000; B.g.events.push('store'); B.drain(); });
  await sleep(2500); await shot('tour-hoard');
  const fits = await ev(() => { const out = {}; for (const id of ['storeGo', 'healBtn', 'abilMutate', 'demo']) { const e = document.getElementById(id); if (!e) continue; const r = e.getBoundingClientRect(); out[id] = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; } out.window = [innerWidth, innerHeight]; const c = document.querySelector('#store .card') || document.getElementById('store'); out.scrolls = c.scrollHeight > c.clientHeight + 2; return out; });
  report.hoardLayout = fits;
  await click('#abilList [data-sel="beam"]', { wait: 1500 }); await click('#abilMutate', { wait: 800 }); await shot('tour-hoard-beam');
  await click('#store [data-tab="slots"]', { wait: 400 }); await click('#tabSlots button[data-slot="3"]', { wait: 300 }); await shot('tour-hoard-loadout');
  await click('#slotPick [data-pick="beam"]', { wait: 300 });
  await click('#store [data-tab="abil"]', { wait: 300 });
  await click('#storeGo', { wait: 450 }); await shot('tour-hoard-leave'); await click('#leaveGo', { wait: 300 });
  await until(() => window.__bh3.mode === 'play' && !window.__bh3.waiting, null, 60000);
  await play('tour-L2');
  for (const n of [3, 4, 5, 6, 7, 8]) { await ev(n => window.__bh3.jump(n), n); await play('tour-L' + n, n === 7 ? 360 : 600); }
  await ev(async () => { const B = window.__bh3; await B.jump(1); window.__pt.T.spawnRaid(B.g, 25); });
  await play('tour-raid', 480);
  await ev(() => { const B = window.__bh3, g = B.g; window.__pt.T.hurtBoss(g, 1e9, g.units.find(u => !u.dead)); B.freeze(false); });
  await until(() => window.__bh3.mode === 'over', null, 30000);
  await sleep(600); await shot('tour-over');
  await ev(() => { const B = window.__bh3; B.newRun(); B.freeze(false); B.win(); });
  await sleep(9000); await shot('tour-ending');
  for (let i = 0; i < 30 && (await state()).mode === 'ending'; i++) { await page.keyboard.press('Enter'); await sleep(700); }
  await sleep(600); await shot('tour-won');
  await collect('tour');
}

// ------------------------------------------------------------------------------------------- go

try {
  if (PARTS.includes('run1')) { say('RUN 1'); await run1(); }
  if (PARTS.includes('ngplus')) { say('NEW GAME+'); if (!PARTS.includes('run1')) { await boot(true); await newGame('ng0'); await ev(async () => { const B = window.__bh3, W = window.__pt.W; for (const a of W.ABILITIES) if (!B.g.owned.has(a.id) && !a.passive) W.buyAbility(B.g, a.id, true); await B.jump(7); B.freeze(false); B.win(); }); await ending('ng0'); } await ngplus(); }
  if (PARTS.includes('run2')) { say('RUN 2'); if (!PARTS.includes('run1') && !PARTS.includes('ngplus')) await boot(true); await run2(); }
  if (PARTS.includes('tour')) { say('TOUR'); await tour(); }
} catch (e) {
  report.errors.push('playthrough: ' + String(e.stack || e).slice(0, 900));
  try { await shot('CRASH'); } catch {}
}
try { report.final = await state(); } catch {}
await browser.close();

// what was covered
const ACTIVE = ['swipe', 'stomp', 'breath', 'roar', 'summon', 'beam', 'ice', 'charge', 'haste', 'tail'];
const usedAll = {};
for (const k in report.used) for (const a in report.used[k]) usedAll[a] = (usedAll[a] || 0) + report.used[k][a];
report.usedTotal = usedAll;
report.neverUsed = ACTIVE.filter(a => !usedAll[a]);
report.ok = !report.errors.length && !report.flow.length;
report.seconds = Math.round((Date.now() - t00) / 1000);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ ok: report.ok, errors: report.errors, warnings: report.warnings.slice(0, 20), flow: report.flow, assists: report.assists, levels: report.levels, usedTotal: report.usedTotal, neverUsed: report.neverUsed, usedAtMax: report.usedAtMax, mismatches: report.mismatches.length, maxCalls: report.maxCalls, shots: report.shots, seconds: report.seconds }, null, 1));
process.exit(report.ok ? 0 : 1);

#!/usr/bin/env node
// Effect screenshots for The Endgame is 3D: plays Level 1 with a bot until a party is fighting, then freezes the
// game and stages each effect (Fire Breath, Stomp, Swipe, Roar, burning ground, bolts, drains, ghosts, the marker…),
// stepping to the frame where it reads best and taking a game-camera shot and a close-up of each.
//
//   PORT=3143 node tools/dev.mjs                          (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/fxshots.mjs --out <dir> [--only breath,stomp] [--port 3143] [--headed]
//
// Prints a JSON line per shot (the counts the renderer drew) and any page errors.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const port = opt('port', process.env.PORT || 3143);
const url = opt('url', `http://localhost:${port}/the-endgame-is-3d/`);
const out = opt('out', 'fxshots');
const only = opt('only', '') ? String(opt('only')).split(',') : null;
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome', headless: !opt('headed', false),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 900)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 600)); });
  await page.goto(url + (url.includes('?') ? '&' : '?') + 'q=high', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 30000 });
  await page.evaluate(() => window.__bh3.assetsReady);
  await page.evaluate(() => {
    const B = window.__bh3;
    B.start(); B.freeze(true);
    // the bot: walks the path, closes on whoever is nearest
    window.__near = () => {
      const g = B.g, b = g.boss; let near = null, nd = 1e9;
      for (const u of g.units) { if (u.dead || u.gone || u.state === 'climb') continue; const d = Math.hypot(u.x - b.x, u.y - b.y); if (d < nd) { nd = d; near = u; } }
      return { near, nd };
    };
    window.__walk = (n, opts = {}) => {
      const g = B.g;
      for (let i = 0; i < n; i++) {
        const b = g.boss, m = g.map, dest = g.lastMark === 'A' ? m.B : m.A;
        const { near, nd } = window.__near();
        const inp = { mx: near ? near.x : b.x + 30, my: near ? near.y : b.y, ax: Math.sign(dest.x - b.x), ay: Math.max(-1, Math.min(1, (dest.y - b.y) * 0.2)), press: {}, hold: {} };
        if (opts.fight && near && nd < 30) { inp.ax = 0; inp.ay = 0; if (opts.swipe) inp.hold.slot0 = true; }
        if (g.units.some(u => u.role === 'rider' && u.state === 'climb') && i % 12 === 0) inp.press.space = true;
        B.tick(inp);
        if (B.mode !== 'play') { B.respawn(); B.freeze(true); }
        if (opts.until && opts.until()) return i;
      }
      return n;
    };
    // steps n frames standing still, aiming at (mx, my), with the given presses on the first frame
    window.__act = (n, press = {}, hold = {}, aimAt) => {
      const g = B.g;
      for (let i = 0; i < n; i++) {
        const { near } = window.__near(), b = g.boss;
        const a = aimAt || (near ? { x: near.x, y: near.y } : { x: b.x + 30, y: b.y });
        B.tick({ mx: a.x, my: a.y, ax: 0, ay: 0, press: i === 0 ? press : {}, hold });
      }
    };
  });

  const shot = async (name, cam) => {
    const stats = await page.evaluate(c => { window.__bh3.R.debugCam = c || null; return window.__bh3.shot(); }, cam || null);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log(JSON.stringify({ shot: name, stats }));
  };
  const closeOnBoss = (dist = 110, pitch = 0.75, dx = 0, dy = 10) => page.evaluate(([dist, pitch, dx, dy]) => { const b = window.__bh3.g.boss; return { x: b.x + dx, y: b.y + dy, dist, pitch, h: 4 }; }, [dist, pitch, dx, dy]);

  // a fresh fight: walk until a party is engaged and somebody is near
  const engage = async () => page.evaluate(() => {
    const B = window.__bh3, g = B.g;
    window.__walk(9000, { until: () => g.parties.some(p => p.engaged) && window.__near().nd < 40 });
    return { t: g.t, units: g.units.map(u => u.cls).join(',') };
  });

  const S = {
    async marker() {
      await shot('marker_game');
      const cam = await page.evaluate(() => { const B = window.__bh3, g = B.g, m = g.map, R = g.lastMark === 'A' ? m.B : m.A; return { x: R.x, y: R.y + 6, dist: 70, pitch: 0.6, h: 5 }; });
      await shot('marker_close', cam);
    },
    async swipe() {
      await engage();
      await page.evaluate(() => window.__act(8, {}, { slot0: true }));
      await shot('swipe_wind', await closeOnBoss());
      await page.evaluate(() => window.__act(7, {}, {}));
      await shot('swipe_slash', await closeOnBoss());
      await shot('swipe_slash_game');
    },
    async breath() {
      await engage();
      await page.evaluate(() => window.__act(18, { slot1: true }));
      await shot('breath_wind', await closeOnBoss(130, 0.8));
      await page.evaluate(() => window.__act(45, {}));
      await shot('breath_fire', await closeOnBoss(140, 0.7));
      await shot('breath_fire_low', await closeOnBoss(110, 0.32, 0, 30));
      await shot('breath_fire_game');
      await page.evaluate(() => window.__act(150, {}));
      await shot('fires_after', await closeOnBoss(140, 0.8, 30));
      await shot('fires_after_game');
      await page.evaluate(() => window.__act(420, {}));
      await shot('fires_ash', await closeOnBoss(140, 0.9, 30));
    },
    async stomp() {
      await engage();
      await page.evaluate(() => window.__act(30, { slot2: true }));
      await shot('stomp_wind', await closeOnBoss(130, 0.85));
      await page.evaluate(() => window.__act(23, {}));
      await shot('stomp_hit', await closeOnBoss(130, 0.85));
      await page.evaluate(() => window.__act(8, {}));
      await shot('stomp_ring', await closeOnBoss(130, 0.85));
      await shot('stomp_ring_game');
    },
    async roar() {
      await engage();
      await page.evaluate(() => window.__act(12, { space: true }));
      await shot('roar_wind', await closeOnBoss(150, 0.85));
      await page.evaluate(() => window.__act(19, {}));
      await shot('roar_ring', await closeOnBoss(220, 0.9));
      await shot('roar_ring_game');
      await page.evaluate(() => window.__act(40, {}));
      await shot('roar_fear_game');
    },
    async casters() {
      // find a fight with a mage or warlock in it and let them cast
      const r = await page.evaluate(() => {
        const B = window.__bh3, g = B.g;
        const has = () => g.bolts.length >= 2 || (g.drains || []).length;
        const n = window.__walk(20000, { fight: true, swipe: false, until: () => has() && g.units.some(u => (u.cls === 'mage' || u.cls === 'warlock' || u.cls === 'hunter') && !u.dead) });
        return { n, bolts: g.bolts.map(o => o.kind), drains: (g.drains || []).length };
      });
      console.log(JSON.stringify(r));
      await shot('casters_game');
      const cam = await page.evaluate(() => { const g = window.__bh3.g, o = g.bolts[0] || g.drains?.[0]?.u || g.boss; return { x: o.x, y: o.y + 8, dist: 90, pitch: 0.6, h: 4 }; });
      await shot('casters_close', cam);
      for (let i = 0; i < 3; i++) {
        await page.evaluate(() => window.__walk(400, { fight: true, until: () => (window.__bh3.g.drains || []).length > 0 }));
        const d = await page.evaluate(() => (window.__bh3.g.drains || []).length);
        if (d) { await shot('drain_game'); const c2 = await page.evaluate(() => { const g = window.__bh3.g, u = g.drains[0].u, b = g.boss; return { x: (u.x + b.x) / 2, y: (u.y + b.y) / 2 + 8, dist: 100, pitch: 0.6, h: 5 }; }); await shot('drain_close', c2); break; }
      }
    },
    async deaths() {
      await engage();
      await page.evaluate(() => {
        const g = window.__bh3.g;
        window.__walk(6000, { fight: true, swipe: true, until: () => g.ghosts.length >= 2 && g.parts.some(p => p.kind === 'blood') });
      });
      await shot('deaths_game');
      const cam = await page.evaluate(() => { const g = window.__bh3.g, o = g.ghosts[g.ghosts.length - 1] || g.boss; return { x: o.x, y: o.y + 6, dist: 80, pitch: 0.55, h: 5 }; });
      await shot('deaths_close', cam);
      await page.evaluate(() => window.__act(50, {}));
      await shot('ghosts_close', cam);
    },
    async loot() {
      const cam = await page.evaluate(() => {
        const g = window.__bh3.g;
        window.__walk(30000, { fight: true, swipe: true, until: () => (g.loot || []).filter(l => !(l.z > 0)).length >= 3 });
        const l = (g.loot || [])[0] || g.boss;
        return { x: l.x, y: l.y + 4, dist: 50, pitch: 0.7, h: 1 };
      });
      for (let i = 0; i < 4; i++) { await page.evaluate(() => window.__act(15, {})); await shot('loot_' + i, cam); }
    },
    // every kind of small effect side by side, placed by hand south of the boss (render only, the game is not stepped)
    async gallery() {
      const cam = await page.evaluate(() => {
        const g = window.__bh3.g, b = g.boss, cx = b.x - 10, cy = b.y + 42;
        const fake = { x: cx - 30, y: cy + 22, id: 99 };
        g.bolts.push({ x: cx - 22, y: cy - 3, vx: 100, vy: 0, kind: 'frost', t: 0.2 }, { x: cx - 22, y: cy + 7, vx: 100, vy: 0, kind: 'shadow', t: 0.2 }, { x: cx - 22, y: cy + 17, vx: 150, vy: 0, kind: 'arrow', t: 0.2 });
        g.ghosts.push({ x: cx + 8, y: cy - 2 - 7 * 0.3, t: 0.3, vx: 0 }, { x: cx + 16, y: cy - 2 - 7 * 1.2, t: 1.2, vx: 0 }, { x: cx + 24, y: cy - 2 - 7 * 2.4, t: 2.4, vx: 0 });
        const P = (x, y, vx, vy, t, life, kind) => g.parts.push({ x, y, vx, vy, t, life, kind });
        for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; P(cx + 40 + Math.cos(a) * 3, cy - 2 + Math.sin(a) * 3, Math.cos(a) * 9, Math.sin(a) * 9 - 5, 0.15 + i * 0.03, 0.6, 'heal'); }
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; P(cx + 40 + Math.cos(a) * 4, cy + 16 + Math.sin(a) * 4, 0, 0, 0.1 + i * 0.02, 0.35, 'blood'); }
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; P(cx + 52 + Math.cos(a) * 5, cy + 16 + Math.sin(a) * 5, 0, 0, 0.15, 0.4, 'fur'); }
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; P(cx + 52 + Math.cos(a) * 5, cy + 2 + Math.sin(a) * 5, 0, 0, 0.2, 0.6, 'frost'); }
        for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; P(cx + 64 + Math.cos(a) * 5, cy + 2 + Math.sin(a) * 5, 0, 0, 0.1 + i * 0.04, 0.5, 'dust'); }
        g.loot = g.loot || [];
        for (const [i, kind] of ['sword', 'helm', 'coin', 'shield'].entries()) g.loot.push({ x: cx + 66 + i * 6, y: cy + 18, z: 0, kind, seed: 0.0 + i * 0.13, rot: 0 });
        g.drains = g.drains || [];
        g.drains.push({ u: fake, t: 0.5, life: 1.5, seed: 1 });
        const u = g.units.find(u => !u.dead && u.role !== 'rider');
        if (u) { u.fear = 2; u.hit = 0.06; }
        return { x: cx + 22, y: cy + 14, dist: 120, pitch: 0.62, h: 3 };
      });
      await shot('gallery', cam);
      await shot('gallery_far', { ...cam, dist: 230, pitch: 0.9 });
      await shot('gallery_ghosts', { x: cam.x - 6, y: cam.y - 30, dist: 55, pitch: 0.35, h: 8 });
      await shot('gallery_bolts', { x: cam.x - 44, y: cam.y - 6, dist: 45, pitch: 0.55, h: 4 });
    },
    // the boss walking the path: dust kicked up under its feet (the frames are rendered as they go, as in play)
    async walk() {
      for (let i = 0; i < 24; i++) await page.evaluate(() => { const B = window.__bh3, g = B.g, m = g.map, d = g.lastMark === 'A' ? m.B : m.A; B.step(3, { mx: d.x, my: d.y, ax: Math.sign(d.x - g.boss.x) || 1, ay: 0 }); });
      await shot('walk_close', await closeOnBoss(90, 0.5));
    },
    async evade() {
      await page.evaluate(() => {
        const B = window.__bh3, g = B.g;
        for (let i = 0; i < 400 && !g.boss.evade; i++) B.tick({ mx: g.boss.x, my: g.boss.y - 50, ax: 0, ay: -1, press: {}, hold: {} });
        for (let i = 0; i < 20; i++) B.tick({ mx: g.boss.x, my: g.boss.y - 50, ax: 0, ay: -1, press: {}, hold: {} });
      });
      await shot('evade_game');
    },
  };
  for (const [k, f] of Object.entries(S)) {
    if (only && !only.includes(k)) continue;
    try { await f(); } catch (e) { errors.push(k + ': ' + (e.stack || e)); }
  }
} finally {
  await browser.close();
}
if (errors.length) console.log(JSON.stringify({ errors }, null, 1));

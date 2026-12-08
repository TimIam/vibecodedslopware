#!/usr/bin/env node
// Effect screenshots for The Endgame is 3D: plays Level 1 with a bot until a party is fighting, then freezes the
// game and stages each effect (Fire Breath, Stomp, Swipe, Roar, burning ground, bolts, drains, ghosts, the marker…),
// stepping to the frame where it reads best and taking a game-camera shot and a close-up of each.
//
// Sections (--only a,b): marker swipe breath stomp roar casters deaths loot gallery, then the rest of the game:
// tail double balls beam ice charge haste summon gallery2 ward scene dropin markers, then walk evade, and palette
// (which jumps to other levels, so it runs last). docs/fx.md says what each shot should show.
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
    // back in play, whatever happened (the boss died, the level was cleared and the Hoard opened, the game paused):
    // a new run. (__bh3.respawn() resumes the save on the pause menu these days, so it is no use here.)
    window.__alive = () => {
      if (B.mode === 'paused') B.resume?.();
      if (B.mode !== 'play') B.newRun();
      if (B.mode === 'paused') B.resume?.();
      B.freeze(true);
      return B.mode;
    };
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
        if (B.mode !== 'play') window.__alive();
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

  // helpers for the abilities past the first four (bought and upgraded through the store's own functions, for free)
  await page.evaluate(async () => {
    const B = window.__bh3, W = window.__W = await B.world();
    // owns ability id at exactly this level
    window.__own = (id, lvl = 0) => {
      const g = B.g;
      if (!g.owned.has(id)) W.buyAbility(g, id, true);
      for (let i = 0; i < 4 && (g.lvl[id] || 0) < lvl; i++) W.upgradeAbility(g, id, true);
      for (let i = 0; i < 4 && (g.lvl[id] || 0) > lvl; i++) W.unmutateAbility(g, id);
      return g.lvl[id] || 0;
    };
    // casts it now, whatever it was doing
    window.__cast = k => { const g = B.g, b = g.boss; b.act = null; b.cd[k] = 0; b.stunT = 0; return W.TEST.tryCast(g, k); };
    window.__face = (x, y) => { B.g.boss.face = Math.atan2(y, x); };
    // n steps standing still, aiming at the nearest hero (or along dir = { x, y }); render: paint every step, so the
    // effects that keep state (dust puffs) build up as they do in play
    window.__hold = (n, dir, render) => {
      const g = B.g;
      for (let i = 0; i < n; i++) {
        const b = g.boss, { near } = window.__near();
        const a = dir ? { x: b.x + dir.x * 60, y: b.y + dir.y * 60 } : near ? { x: near.x, y: near.y } : { x: b.x + Math.cos(b.face) * 60, y: b.y + Math.sin(b.face) * 60 };
        const inp = { mx: a.x, my: a.y, ax: 0, ay: 0, press: {}, hold: {} };
        if (render) B.step(1, inp); else B.tick(inp);
      }
    };
    // an empty field: nobody about and nobody coming (engage() lets them come again)
    window.__clear = () => {
      const g = B.g, b = g.boss;
      for (const u of g.units) u.gone = true;
      for (const p of g.parties) p.done = true;
      g.adds.length = 0; g.bolts.length = 0; g.fires.length = 0; g.ice.length = 0; g.balls.length = 0; g.rings.length = 0; g.parts.length = 0; g.corpses.length = 0; g.ghosts.length = 0;
      g.lull = true; b.act = null; b.haste = 0; b.evade = null; b.ward = 0;
      B.tick({ ax: 0, ay: 0 });
    };
  });

  const shot = async (name, cam) => {
    const stats = await page.evaluate(c => {
      const B = window.__bh3;
      B.R.debugCam = c || null;
      const st = B.shot();
      // (wait for the GPU to catch up: a section that paints every step leaves it a long queue on software GL, and the
      // screenshot would time out behind it)
      try { const gl = B.R.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); } catch { /* no context to wait for */ }
      return st;
    }, cam || null);
    await page.screenshot({ path: path.join(out, name + '.png') });
    console.log(JSON.stringify({ shot: name, stats }));
  };
  const closeOnBoss = (dist = 110, pitch = 0.75, dx = 0, dy = 10) => page.evaluate(([dist, pitch, dx, dy]) => { const b = window.__bh3.g.boss; return { x: b.x + dx, y: b.y + dy, dist, pitch, h: 4 }; }, [dist, pitch, dx, dy]);

  // a fresh fight: walk until a party is engaged and somebody is near
  const engage = async () => page.evaluate(() => {
    const B = window.__bh3;
    // (late in a run nobody comes any more: the level is cleared, or the next party is the 40-man. Start afresh.)
    window.__alive();
    if (B.g.clear || B.g.won || B.g.store || B.g.walkoff || B.g.boss.dead || (B.g.lapsMap || 0) >= 8) { B.newRun(); B.freeze(true); }
    const g = B.g;
    g.lull = false;
    const met = () => g.parties.some(p => p.engaged && !p.done) && window.__near().nd < 40;
    window.__walk(2400, { until: met });
    if (!met()) { window.__W.TEST.spawnDungeon(g); window.__walk(3000, { until: met }); }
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
    // ------------------------------------------------------------------------------------------ the rest of the game
    // (each of these learns the ability through the store's own functions, free, at the level it needs: __own(id, lvl);
    // casts it with TEST.tryCast: __cast(id); and steps to the frames that show it)

    // Tail Sweep: the cone behind, then the arcs: out, and back the other way (flip); level 3 strikes three times
    async tail() {
      await engage();
      await page.evaluate(() => { window.__own('tail', 0); window.__own('swipe', 0); window.__cast('tail'); window.__hold(12); });
      await shot('tail_wind', await closeOnBoss(150, 0.85));
      await page.evaluate(() => window.__hold(9));
      await shot('tail_slash', await closeOnBoss(150, 0.85));
      await shot('tail_slash_game');
      await page.evaluate(() => window.__hold(18));
      await shot('tail_flip', await closeOnBoss(150, 0.85));
      await page.evaluate(() => { window.__hold(40); window.__own('tail', 3); window.__own('swipe', 3); window.__cast('tail'); window.__hold(21 + 18 + 18); });
      await shot('tail3_third', await closeOnBoss(170, 0.9));
      await page.evaluate(() => { window.__own('tail', 0); window.__own('swipe', 0); });
    },
    // Swipe and Stomp at their last level strike twice
    async double() {
      await engage();
      await page.evaluate(() => { window.__own('swipe', 3); window.__cast('swipe'); window.__hold(13); });
      await shot('swipe2_first', await closeOnBoss(130, 0.8));
      await page.evaluate(() => window.__hold(8));
      await shot('swipe2_rewind', await closeOnBoss(130, 0.8));
      await page.evaluate(() => window.__hold(9));
      await shot('swipe2_second', await closeOnBoss(130, 0.8));
      await page.evaluate(() => { window.__hold(30); window.__own('swipe', 0); window.__own('stomp', 3); window.__cast('stomp'); window.__hold(30); });
      await shot('stomp2_wind', await closeOnBoss(170, 0.9));
      await page.evaluate(() => window.__hold(14));
      await shot('stomp2_first', await closeOnBoss(170, 0.9));
      await page.evaluate(() => window.__hold(30));
      await shot('stomp2_wind2', await closeOnBoss(170, 0.9));
      await page.evaluate(() => window.__hold(19));
      await shot('stomp2_second', await closeOnBoss(170, 0.9));
      await shot('stomp2_second_game');
      await page.evaluate(() => { window.__hold(40); window.__own('stomp', 0); });
    },
    // Fire Breath level 3: the five fireballs, rolling, their light, the burst at the end; and steam
    async balls() {
      await page.evaluate(() => { window.__clear(); window.__own('breath', 3); window.__face(1, 0.15); window.__cast('breath'); window.__hold(27 + 42, { x: 1, y: 0.15 }); });
      await shot('balls_breath', await closeOnBoss(170, 0.8, 40));
      await shot('balls_breath_game');
      await page.evaluate(() => window.__hold(70, { x: 1, y: 0.15 }));
      await shot('balls_roll_game');
      const cam = await page.evaluate(() => { const g = window.__bh3.g, o = g.balls[2] || g.balls[0] || g.boss; return { x: o.x, y: o.y + 4, dist: 60, pitch: 0.55, h: 2 }; });
      await shot('balls_close', cam);
      await page.evaluate(() => window.__hold(60));
      await shot('balls_rest', await page.evaluate(() => { const g = window.__bh3.g, o = g.balls[g.balls.length - 1] || g.boss; return { x: o.x - 6, y: o.y + 4, dist: 80, pitch: 0.6, h: 2 }; }));
      // (the first ball was spat at 0.45 s and lives 4 s: step to just past each one going out)
      const cam2 = await page.evaluate(() => { const g = window.__bh3.g; for (let i = 0; i < 400 && g.balls.length > 2; i++) window.__hold(1); window.__hold(3); const o = g.balls[0] || g.boss; return { x: o.x - 4, y: o.y + 4, dist: 80, pitch: 0.6, h: 2 }; });
      await shot('balls_burst', cam2);
      await page.evaluate(() => {
        const g = window.__bh3.g, b = g.boss;
        window.__hold(200); window.__own('breath', 0);
        g.steam.push({ x: b.x + 26, y: b.y + 18, t: 0.12, life: 2, seed: 5 }, { x: b.x + 42, y: b.y + 20, t: 0.7, life: 2, seed: 77 }, { x: b.x + 58, y: b.y + 18, t: 1.4, life: 2, seed: 31337 });
      });
      await shot('steam', await closeOnBoss(110, 0.6, 40, 22));
      await page.evaluate(() => { window.__bh3.g.steam.length = 0; });
    },
    // the Lightning Beam: the charge at the mouth, the beam, its fade; then the last level's side columns
    async beam() {
      await engage();
      await page.evaluate(() => { window.__own('beam', 0); window.__cast('beam'); window.__hold(20); });
      await shot('beam_charge_early', await closeOnBoss(110, 0.7));
      await page.evaluate(() => window.__hold(28));
      await shot('beam_charge', await closeOnBoss(110, 0.7));
      await shot('beam_charge_game');
      await page.evaluate(() => window.__hold(30));
      await shot('beam_fire_game');
      await shot('beam_fire', await closeOnBoss(170, 0.75, 30));
      await shot('beam_fire_low', await closeOnBoss(120, 0.35, 30, 30));
      await page.evaluate(() => window.__hold(54));
      await shot('beam_fade', await closeOnBoss(170, 0.75, 30));
      await page.evaluate(() => { window.__hold(60); window.__clear(); window.__own('beam', 3); window.__face(1, 0.1); window.__cast('beam'); window.__hold(40, { x: 1, y: 0.1 }); });
      await shot('beam3_charge_game');
      await page.evaluate(() => window.__hold(40, { x: 1, y: 0.1 }));
      await shot('beam3_side_game');
      await shot('beam3_side', await closeOnBoss(190, 0.8, 50));
      await shot('beam3_side_low', await closeOnBoss(110, 0.4, 40, 30));
      await page.evaluate(() => { window.__hold(120); window.__own('beam', 0); });
    },
    // Ice Floor: the ring and frost as it forms, the snowflake, its fade; then the last level with people in it,
    // shattered by a Stomp: chunks and their pools
    async ice() {
      await page.evaluate(() => { window.__clear(); window.__own('ice', 0); window.__cast('ice'); window.__hold(21); });
      await shot('ice_form', await closeOnBoss(150, 0.9));
      await page.evaluate(() => window.__hold(60));
      await shot('ice_patch', await closeOnBoss(150, 0.9));
      await shot('ice_patch_game');
      await shot('ice_patch_top', await closeOnBoss(150, 1.45, 0, 0));
      await page.evaluate(() => { const g = window.__bh3.g; for (let i = 0; i < 600 && g.ice[0] && g.ice[0].t < g.ice[0].life - 0.6; i++) window.__hold(1); });
      await shot('ice_fade', await closeOnBoss(150, 0.9));
      await page.evaluate(() => window.__hold(60));
      await engage();
      const r = await page.evaluate(() => {
        const g = window.__bh3.g;
        window.__own('ice', 3); window.__own('stomp', 1); window.__cast('ice'); window.__hold(24);
        const enc = g.units.filter(u => u.encase > 0).length;
        window.__cast('stomp'); window.__hold(51 + 6);
        return { enc, chunks: g.ice.map(i => (i.chunks || []).length) };
      });
      console.log(JSON.stringify({ ice3: r }));
      await shot('ice3_shatter', await closeOnBoss(150, 0.85));
      await page.evaluate(() => window.__hold(70));
      await shot('ice3_chunks', await closeOnBoss(120, 0.8));
      await shot('ice3_chunks_game');
      await page.evaluate(() => window.__hold(240));
      await shot('ice3_chunks_red', await closeOnBoss(120, 0.8));
      await page.evaluate(() => { window.__own('ice', 0); window.__own('stomp', 0); });
    },
    // Stun Charge: the lane, the run, people bowled over, the turn; the last level's trample and leap back
    async charge() {
      await engage();
      await page.evaluate(() => { window.__own('charge', 1); window.__cast('charge'); window.__hold(14); });
      await shot('charge_wind', await closeOnBoss(170, 0.85, 20));
      await page.evaluate(() => { window.__hold(7); window.__hold(8, null, true); });
      await shot('charge_run', await closeOnBoss(150, 0.7));
      await shot('charge_run_game');
      const n = await page.evaluate(() => { const g = window.__bh3.g; let i = 0; for (; i < 60 && g.boss.act && !g.boss.act.back; i++) window.__hold(1, null, true); window.__hold(3, null, true); return i; });
      await shot('charge_turn', await closeOnBoss(150, 0.7));
      await page.evaluate(() => window.__hold(14, null, true));
      await shot('charge_back', await closeOnBoss(150, 0.7));
      await page.evaluate(() => window.__hold(120));
      await engage();
      await page.evaluate(() => { window.__own('charge', 3); window.__cast('charge'); window.__hold(21); window.__hold(12, null, true); });
      await shot('charge3_trample', await closeOnBoss(150, 0.7));
      const z = await page.evaluate(() => { const g = window.__bh3.g; let i = 0; for (; i < 90 && g.boss.act && !(g.boss.act.z > 5); i++) window.__hold(1); return { i, z: g.boss.act?.z }; });
      console.log(JSON.stringify({ leap: z, steps: n }));
      await shot('charge3_leap', await closeOnBoss(150, 0.6));
      await shot('charge3_leap_game');
      await page.evaluate(() => { const g = window.__bh3.g; for (let i = 0; i < 90 && g.boss.act; i++) window.__hold(1); window.__hold(5); });
      await shot('charge3_land', await closeOnBoss(150, 0.8));
      await page.evaluate(() => { window.__hold(60); window.__own('charge', 0); });
    },
    // Zoomies: the gold afterimage, motes and dust; and somebody run over
    async haste() {
      await page.evaluate(() => { window.__clear(); window.__own('haste', 2); window.__cast('haste'); window.__hold(8); });
      await shot('haste_start', await closeOnBoss(120, 0.7));
      for (let i = 0; i < 16; i++) await page.evaluate(() => { const B = window.__bh3, g = B.g, m = g.map, d = g.lastMark === 'A' ? m.B : m.A; B.step(3, { mx: d.x, my: d.y, ax: Math.sign(d.x - g.boss.x) || 1, ay: 0 }); });
      await shot('haste_run', await closeOnBoss(110, 0.6));
      await shot('haste_run_game');
      await shot('haste_run_side', await closeOnBoss(90, 0.3, 0, 24));
      await engage();
      const r = await page.evaluate(() => {
        const B = window.__bh3, g = B.g, b = g.boss;
        window.__cast('haste'); window.__hold(8);
        let sq = 0;
        for (let i = 0; i < 400 && !sq; i++) {
          const { near } = window.__near(); if (!near) break;
          const dx = near.x - b.x, dy = near.y - b.y, l = Math.hypot(dx, dy) || 1;
          if (i % 3 === 0) B.step(1, { mx: near.x, my: near.y, ax: dx / l, ay: dy / l }); else B.tick({ mx: near.x, my: near.y, ax: dx / l, ay: dy / l });
          sq = g.corpses.filter(c => c.squish && c.t < 0.1).length + g.units.filter(u => (u.trampT || 0) - g.t > 0.7).length;
        }
        B.step(4, { ax: 0, ay: 0 });
        return { sq, texts: g.texts.map(t => t.s) };
      });
      console.log(JSON.stringify({ trample: r }));
      await shot('trample', await closeOnBoss(100, 0.7));
      await shot('trample_game');
    },
    // Call Adds: the call, the gnashers coming up; spitters, their spit and its splash; the necromancer
    async summon() {
      await engage();
      await page.evaluate(() => { window.__own('summon', 0); window.__cast('summon'); window.__hold(22); });
      await shot('summon_call', await closeOnBoss(120, 0.75));
      await shot('summon_call_game');
      await page.evaluate(() => window.__hold(12));
      await shot('summon_rise', await closeOnBoss(120, 0.75));
      await page.evaluate(() => { window.__hold(100); window.__own('summon', 1); window.__cast('summon'); window.__hold(34); });
      await shot('summon_spitters', await closeOnBoss(140, 0.8));
      const r = await page.evaluate(() => {
        const g = window.__bh3.g; let i = 0;
        for (; i < 600 && !g.bolts.some(o => o.kind === 'spit' && o.flown > 14); i++) window.__hold(1);
        const o = g.bolts.find(o => o.kind === 'spit');
        return o ? { x: o.x, y: o.y + 4, dist: 55, pitch: 0.55, h: 3 } : null;
      });
      if (r) await shot('spit_fly', r);
      const r2 = await page.evaluate(() => {
        const g = window.__bh3.g; let i = 0;
        for (; i < 600 && !g.rings.some(o => o.col === 'poison'); i++) window.__hold(1);
        window.__hold(5);
        const o = g.rings.find(o => o.col === 'poison');
        return o ? { x: o.x, y: o.y + 4, dist: 60, pitch: 0.6, h: 2 } : null;
      });
      if (r2) { await shot('poison_splash', r2); await page.evaluate(() => window.__hold(10)); await shot('poison_splash2', r2); await shot('poison_game'); }
      await page.evaluate(() => { const g = window.__bh3.g; g.adds.length = 0; window.__hold(60); window.__own('summon', 2); window.__cast('summon'); window.__hold(36); });
      await shot('summon_necro', await closeOnBoss(120, 0.75));
      // let him raise the dead and steal a soul, if the fight gives him the chance
      const r3 = await page.evaluate(() => {
        const g = window.__bh3.g; let i = 0, rose = 0;
        for (; i < 2400 && !g.bolts.some(o => o.kind === 'ghost'); i++) { window.__walk(1, { fight: true, swipe: i % 240 < 120 }); if (g.adds.some(a => /^skel/.test(a.kind) && a.t < 0.2)) rose = i; }
        const o = g.bolts.find(o => o.kind === 'ghost');
        return { i, rose, adds: g.adds.map(a => a.kind), cam: o ? { x: o.x, y: o.y + 4, dist: 60, pitch: 0.55, h: 3 } : null };
      });
      console.log(JSON.stringify({ necro: { i: r3.i, rose: r3.rose, adds: r3.adds } }));
      if (r3.cam) { await shot('soul_bolt', r3.cam); await shot('soul_bolt_game'); }
      await page.evaluate(() => { window.__bh3.g.adds.length = 0; window.__own('summon', 0); });
    },
    // the adds' own magic placed by hand (render only): a soul bolt and the stream it sends home, a bone caster's
    // shadow bolt, a spit, a poison splash, a skeleton rising, feathers
    async gallery2() {
      const cam = await page.evaluate(() => {
        window.__clear();
        const g = window.__bh3.g, b = g.boss, cx = b.x - 20, cy = b.y + 40, tgt = { x: cx + 200, y: cy };
        g.bolts.push({ x: cx, y: cy, vx: 100, vy: 0, kind: 'ghost', ally: true, tgt, t: 0.2 }, { x: cx, y: cy + 10, vx: 100, vy: 0, kind: 'shadow', ally: true, tgt, t: 0.2 },
          { x: cx, y: cy + 20, vx: 90, vy: 0, kind: 'spit', ally: true, free: true, flown: 30, fly: 95, t: 0.3 });
        const P = (x, y, vx, vy, t, life, kind, o) => g.parts.push({ x, y, vx, vy, t, life, kind, ...o });
        for (let i = 0; i < 5; i++) P(cx + 22 + i * 5, cy - 2 + Math.sin(i) * 1.5, 60, 4, 0.08 + i * 0.07, 0.45, 'ghost');
        for (let i = 0; i < 3; i++) P(cx + 52 + i * 2, cy - 2 - i * 2, 0, -12, 0.1 + i * 0.15, 0.6, 'heal');
        for (let i = 0; i < 14; i++) { const a = i * 2.4, r = (i % 5) * 2.4; P(cx + 30 + Math.cos(a) * r, cy + 24 + Math.sin(a) * r * 0.6 - 2 - i * 0.3, Math.cos(a) * 6, -6, 0.2 + (i % 4) * 0.1, 0.9, '#9ae03a'); }
        g.rings.push({ x: cx + 30, y: cy + 24, r: 2, max: 12, t: 0.16, col: 'poison' }, { x: cx + 62, y: cy + 22, r: 6, max: 20, t: 0.2, col: 'ice' });
        for (let i = 0; i < 12; i++) { const a = i * 0.52, r = Math.sqrt((i * 7 % 11) / 11); P(cx + 64 + Math.cos(a) * r * 5, cy + 4 + Math.sin(a) * r * 4, 0, 0, 0.6 + (i % 3) * 0.5, 3.6, i % 3 ? '#f2efe2' : '#c8c0ac', { float: true, seed: i, rx: 0, ry: 0, drop: (i % 4) * 0.9, fall: 3 }); }
        for (let i = 0; i < 8; i++) { const a = i * 0.8; P(cx + 82 + Math.cos(a) * 5, cy + 4 + Math.sin(a) * 4, 0, 0, 0.15, 0.5, ['leaf', 'needle', 'splinter', 'bone'][i % 4]); }
        return { x: cx + 40, y: cy + 16, dist: 110, pitch: 0.62, h: 3 };
      });
      await shot('gallery2', cam);
      await shot('gallery2_bolts', { x: cam.x - 36, y: cam.y - 6, dist: 48, pitch: 0.5, h: 4 });
      await shot('gallery2_poison', { x: cam.x - 8, y: cam.y + 8, dist: 48, pitch: 0.6, h: 2 });
      await page.evaluate(() => { const g = window.__bh3.g; g.bolts.length = 0; g.parts.length = 0; g.rings.length = 0; });
    },
    // the bone priests' ward: the bubble at half and full, and the flash when it soaks a hit
    async ward() {
      await page.evaluate(() => { window.__clear(); const b = window.__bh3.g.boss; b.ward = b.maxhp * 0.1 * 0.4; b.wardHit = 0; });
      await shot('ward_low', await closeOnBoss(110, 0.7));
      await page.evaluate(() => { const b = window.__bh3.g.boss; b.ward = b.maxhp * 0.1; });
      await shot('ward_full', await closeOnBoss(110, 0.7));
      await shot('ward_full_game');
      await shot('ward_full_low', await closeOnBoss(90, 0.3, 0, 24));
      await page.evaluate(() => { const b = window.__bh3.g.boss; b.wardHit = 0.15; });
      await shot('ward_hit', await closeOnBoss(110, 0.7));
      await page.evaluate(() => { const b = window.__bh3.g.boss; b.ward = 0; b.wardHit = 0; });
    },
    // the two cutscenes on the open field (the game steps them; they are cut short before they change the level)
    async scene() {
      for (const kind of ['cow', 'mino']) {
        const cam = await page.evaluate(kind => {
          window.__clear();
          const g = window.__bh3.g, b = g.boss;
          g.scene = { kind, t: 0, x: b.x + 34, y: b.y + 4, seed: 7 }; g.lull = true;
          window.__hold(kind === 'cow' ? 150 : 96);
          return { x: g.scene.x, y: g.scene.y + 8, dist: 120, pitch: 0.7, h: 4 };
        }, kind);
        await shot(`scene_${kind}_open`, cam);
        await page.evaluate(kind => window.__hold(kind === 'cow' ? 54 : 84), kind);
        await shot(`scene_${kind}_pit`, cam);
        await shot(`scene_${kind}_pit_game`);
        await page.evaluate(kind => { const g = window.__bh3.g; for (let i = 0; i < 300 && g.scene && g.scene.t < (kind === 'cow' ? 4.7 : 4.5); i++) window.__hold(1); }, kind);
        await shot(`scene_${kind}_pull`, cam);
        await page.evaluate(() => { const g = window.__bh3.g; g.scene = null; g.lull = false; g.boss.scale = 1; g.parts.length = 0; window.__hold(20); });
      }
    },
    // dropping in out of the sky, and the landing
    async dropin() {
      await page.evaluate(() => { window.__clear(); const g = window.__bh3.g; g.entering = { drop: true }; g.boss.z = 90; window.__hold(30); });
      await shot('dropin_fall', await closeOnBoss(190, 0.6, 0, -10));
      await shot('dropin_fall_game');
      await page.evaluate(() => window.__hold(24));
      await shot('dropin_land', await closeOnBoss(150, 0.8));
      await page.evaluate(() => window.__hold(12));
      await shot('dropin_ring', await closeOnBoss(150, 0.8));
      await page.evaluate(() => window.__hold(60));
    },
    // markers 1 to 4 (Phenotype): black hole, sat-nav arrow, victim on a cross, disco ball
    async markers() {
      for (const [n, name] of [[1, 'hole'], [2, 'arrow'], [3, 'cross'], [4, 'disco'], [0, 'sparkle']]) {
        const cam = await page.evaluate(n => { const B = window.__bh3, g = B.g, m = g.map, R = g.lastMark === 'A' ? m.B : m.A; g.look.marker = n; if (n === 3) g.t = Math.floor(g.t / 12) * 12 + 12.5; return { x: R.x, y: R.y + 6, dist: 95, pitch: 0.5, h: 12 }; }, n);
        await shot(`marker${n}_${name}`, cam);
        if (n) await shot(`marker${n}_${name}_game`);
      }
    },
    // the level's own dust and leaves: the same Stomp and Roar on the farms, the wall and in the fen
    async palette() {
      for (const [n, name] of [[3, 'farms'], [5, 'wall'], [8, 'fen']]) {
        await page.evaluate(async n => {
          const B = window.__bh3;
          await B.jump(n); B.freeze(true);
          const g = B.g; g.entering = null; g.boss.z = 0;
          window.__hold(30); window.__own('stomp', 0); window.__cast('stomp'); window.__hold(51 + 9);
        }, n);
        await shot(`pal_${name}_stomp`, await closeOnBoss(150, 0.85));
        await page.evaluate(() => { window.__hold(60); window.__cast('roar'); window.__hold(21 + 14); });
        await shot(`pal_${name}_roar`, await closeOnBoss(200, 0.9));
        await page.evaluate(() => { const B = window.__bh3, g = B.g; for (let i = 0; i < 30; i++) B.step(2, { ax: 1, ay: 0, mx: g.boss.x + 40, my: g.boss.y }); });
        await shot(`pal_${name}_walk`, await closeOnBoss(90, 0.5));
      }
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
  // (palette leaves Level 1, so it goes last)
  for (const k of Object.keys(S).filter(k => k !== 'palette').concat('palette')) {
    const f = S[k];
    if (only && !only.includes(k)) continue;
    try { await f(); } catch (e) { errors.push(k + ': ' + (e.stack || e)); }
  }
} finally {
  await browser.close();
}
if (errors.length) console.log(JSON.stringify({ errors }, null, 1));

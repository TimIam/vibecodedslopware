#!/usr/bin/env node
// Staged screenshots of The Endgame is 3D, for looking at the integration: each scene sets up a moment of Level 1
// through window.__bh3 (stepping the real game, spawning parties with world.js TEST helpers) and saves a PNG.
//
//   PORT=3142 node tools/dev.mjs                          (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/scenes.mjs --out <dir> [--only fight,raid40] [--port 3142] [--w 1280 --h 720]
//
// Scenes: title, start, fight (a 5-man engaged), swipe, breath, stomp, roar, rider (mounted), climb, corpses,
// raid25, raid40, close (debug camera close on the boss and a hero group), lineup. --close also saves
// <scene>_close.png with the camera close on the boss. Prints draw stats per scene as JSON.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const port = opt('port', process.env.PORT || 3142);
const out = opt('out', '.');
const only = opt('only', null)?.split(',');
const W = Number(opt('w', 1280)), H = Number(opt('h', 720));
const q = opt('q', null);
fs.mkdirSync(out, { recursive: true });

// each scene runs in the page; B = window.__bh3, T = world.js TEST helpers. Return an object to print, if any.
const SCENES = {
  title: `B.respawn(); B.freeze(true); B.g.t = 0;`,
  start: `B.step(30);`,
  fight: `T.spawnDungeon(B.g); for (let i = 0; i < 30; i++) { B.step(20, { ax: 0, ay: 0 }); const g = B.g; if (g.units.filter(u => !u.dead && Math.hypot(u.x-g.boss.x,u.y-g.boss.y) < 30).length >= 2) break; }
    const u = B.g.units.find(u => !u.dead); B.step(1, { mx: u.x, my: u.y });`,
  swipe: `T.spawnDungeon(B.g); for (let i = 0; i < 30; i++) { B.step(20); if (B.g.units.some(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 26)) break; }
    const u = B.g.units.find(u => !u.dead); B.step(1, { mx: u.x, my: u.y, press: { slot0: true } }); B.step(13, { mx: u.x, my: u.y });`,
  breath: `T.spawnDungeon(B.g); for (let i = 0; i < 30; i++) { B.step(20); if (B.g.units.some(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 50)) break; }
    const u = B.g.units.find(u => !u.dead); B.step(1, { mx: u.x, my: u.y, press: { slot1: true } }); B.step(50, { mx: u.x, my: u.y });`,
  stomp: `T.spawnDungeon(B.g); for (let i = 0; i < 30; i++) { B.step(20); if (B.g.units.some(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 30)) break; }
    B.step(1, { press: { slot2: true } }); B.step(40);`,
  roar: `T.spawnDungeon(B.g); for (let i = 0; i < 30; i++) { B.step(20); if (B.g.units.some(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 40)) break; }
    B.step(1, { press: { space: true } }); B.step(22);`,
  rider: `T.spawnRider(B.g); B.step(150);`,
  climb: `T.spawnRider(B.g); for (let i = 0; i < 80; i++) { B.step(10); const r = B.g.units.find(u => u.role === 'rider'); if (r && r.state === 'climb') break; } B.step(40);`,
  corpses: `T.spawnDungeon(B.g); for (let i = 0; i < 40; i++) { B.step(10); if (B.g.units.filter(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 40).length >= 3) break; }
    for (const u of B.g.units.slice(0, 5)) if (!u.dead) T.kill(B.g, u, 'melee'); B.step(90);`,
  raid25: `T.spawnRaid(B.g, 25); B.step(600);`,
  raid40: `T.spawnRaid(B.g, 40, true); B.step(700);`,
  close: `T.spawnDungeon(B.g); for (let i = 0; i < 40; i++) { B.step(20); if (B.g.units.filter(u => !u.dead && Math.hypot(u.x-B.g.boss.x,u.y-B.g.boss.y) < 40).length >= 4) break; }
    B.R.debugCam = { x: B.g.boss.x, y: B.g.boss.y, dist: 75, pitch: 0.5, h: 5 }; B.step(1);`,
  // the boss's abilities at their key frames, seen from its side, with a 5-man parked in front of it
  acts: `const g = B.g, b = g.boss; b.x = 150; b.y = 98; T.spawnDungeon(g);
    const park = () => g.units.forEach((u, i) => { if (u.role === 'rider') return; u.x = 172 + (i % 3) * 5; u.y = 90 + Math.floor(i / 3) * 7; u.state = 'afk'; u.afk = 99; });
    park(); B.step(1, { mx: 190, my: 98 });
    B.R.debugCam = { x: 156, y: 98, dist: 62, pitch: 0.32, h: 7, yaw: 0 };
    await S('walk'); 
    const at = { mx: 190, my: 98 };
    B.step(1, { ...at, press: { slot0: true } }); B.step(12, at); await S('swipe-hit');
    B.step(40, at); park(); B.step(1, { ...at, press: { slot2: true } }); B.step(30, at); await S('stomp-rear'); B.step(20, at); await S('stomp-hit');
    B.step(60, at); park(); B.step(1, { ...at, press: { slot1: true } }); B.step(20, at); await S('breath-early'); B.step(50, at); await S('breath-mid');
    B.step(120, at); park(); B.step(1, { ...at, press: { space: true } }); B.step(22, at); await S('roar');
    b.dead = true; b.deadT = 0; B.step(1); b.deadT = 2; for (let i = 0; i < 12; i++) B.step(10); await S('death');`,
  // the horse guy: riding, up on the back, stabbing, and thrown off
  riders: `const g = B.g, b = g.boss; b.x = 150; b.y = 98; T.spawnRider(g); const r = g.units.find(u => u.role === 'rider');
    r.x = r.horse.x = 175; r.y = r.horse.y = 110; B.step(20, { mx: 190, my: 98 });
    B.R.debugCam = { x: r.x, y: r.y, dist: 40, pitch: 0.35, h: 4 }; await S('ride');
    for (let i = 0; i < 120 && r.state !== 'climb'; i++) B.step(5, { mx: 190, my: 98 });
    B.R.debugCam = { x: b.x, y: b.y, dist: 55, pitch: 0.5, h: 9, yaw: 0.5 }; B.step(30, { mx: 190, my: 98 }); await S('climb');
    for (let i = 0; i < 120 && !(r.stab > 0); i++) B.step(2, { mx: 190, my: 98 }); await S('stab');
    B.step(1, { mx: 190, my: 98, press: { space: true } }); B.step(8, { mx: 190, my: 98 }); await S('shake');
    for (let i = 0; i < 12 && r.state === 'climb'; i++) { B.step(1, { mx: 190, my: 98, press: { space: true } }); B.step(20, { mx: 190, my: 98 }); }
    B.R.debugCam = { x: r.x, y: r.y, dist: 45, pitch: 0.45, h: 3 }; B.step(6); await S('flung'); B.step(60); B.R.debugCam = { x: r.x, y: r.y, dist: 45, pitch: 0.45, h: 3 }; await S('stun');`,
  lineup: `B.freeze(true); const g = B.g; g.boss.x = 160; g.boss.y = 12;
    const p = T.newParty(g, 'dungeon'); const cls = ['warrior','priest','druid','rogue','berserker','paladin','mage','warlock','hunter','pet','voidwalker','imp'];
    cls.forEach((c, i) => { const u = T.mkUnit(g, p, c, 118 + i * 7.5, 112); u.state = 'afk'; u.afk = 999; });
    B.R.debugCam = { x: 160, y: 108, dist: 70, pitch: 0.38, h: 4, yaw: Math.PI }; B.step(1);`,
};

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const report = {};
try {
  for (const [name, code] of Object.entries(SCENES)) {
    if (only && !only.includes(name)) continue;
    const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 400)));
    page.on('console', m => { if (/GPU stall/.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
    await page.goto(`http://localhost:${port}/the-endgame-is-3d/${q ? '?q=' + q : ''}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 30000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    // (a scene can save extra pictures on the way: await S('name'))
    await page.exposeFunction('__shotTo', async n => { await page.screenshot({ path: path.join(out, `${name}-${n}.png`) }); });
    const r = await page.evaluate(async ([name, code]) => {
      const B = window.__bh3, T = (await B.world()).TEST;
      const S = async n => { B.shot(); B.shot(); await window.__shotTo(n); };
      if (name !== 'title') { B.start(); B.freeze(true); B.step(1); }
      const extra = await (new Function('B', 'T', 'S', `return (async () => { ${code} })()`))(B, T, S);
      B.shot(); B.shot();
      return { extra, stats: B.stats(), mode: B.mode, units: B.g.units.length };
    }, [name, code]);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(out, `${name}.png`) });
    if (opt('close', false) && name !== 'title') {
      await page.evaluate(() => { const B = window.__bh3, b = B.g.boss; B.R.debugCam = { x: b.x, y: b.y + 4, dist: 70, pitch: 0.55, h: 5 }; B.shot(); B.shot(); });
      await page.waitForTimeout(100);
      await page.screenshot({ path: path.join(out, `${name}_close.png`) });
    }
    report[name] = { ...r, errors };
    await page.close();
  }
} finally { await browser.close(); }
console.log(JSON.stringify(report, null, 1));

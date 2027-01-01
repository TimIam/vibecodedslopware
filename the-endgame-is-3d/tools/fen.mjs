#!/usr/bin/env node
// The secret level from end to end, in real time: the Evil Cow on the City Wall, her cutscene, the fen, its last wave,
// the Minotaur, his death scene and the way up into the city. Prints each part's longest frames; exits 1 if the run
// stops moving (a hang) or a part is never reached.
//   PORT=3177 node tools/dev.mjs     then     node the-endgame-is-3d/tools/fen.mjs [--port 3177] [--look storybook] [--view iso]
import { chromium } from 'playwright-core';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
let bad = 0;
p.on('pageerror', e => { bad = 1; console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
p.on('console', m => { if (m.type() === 'error' || /\[endgame3d\]/.test(m.text())) console.log(m.text().slice(0, 300)); });
await p.goto(`http://localhost:${opt('port', 3177)}/the-endgame-is-3d/?graphics=${opt('look', 'storybook')}`);
await p.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
const out = await p.evaluate(async () => {
  const B = window.__bh3, W = await B.world(), P = await import('/the-endgame-is-me/js/props.js'), sl = ms => new Promise(r => setTimeout(r, ms)), rows = [];
  const gaps = []; let prev = performance.now();
  (function f() { const n = performance.now(); gaps.push(n - prev); prev = n; requestAnimationFrame(f); })();
  // waits for a part to be reached, the boss kept alive; says so if it never is
  const until = async (name, ok, max = 15000) => {
    const t0 = performance.now(), g0 = B.g.t; gaps.length = 0;
    while (!ok()) { if (performance.now() - t0 > max) { rows.push(`NEVER: ${name} (game clock ${g0.toFixed(1)} to ${B.g.t.toFixed(1)}, ${B.mode}, waiting ${B.waiting}, ${B.g.map.level?.id})`); return false; } B.g.boss.hp = B.g.boss.maxhp; await sl(30); }
    const top = gaps.slice().sort((a, c) => c - a).slice(0, 3).map(Math.round);
    rows.push(`ok ${name}: ${((performance.now() - t0) / 1000).toFixed(1)} s, longest frames ${top.join(', ')} ms`); return true;
  };
  const kill = c => { for (let i = 0; i < 50 && !c.dead; i++) P.hurtCritter(B.g, c, 1e6); };
  const play = s => { const t = performance.now(); return () => performance.now() - t > s * 1000; };
  B.newRun(); await until('a new run', () => !B.waiting);
  W.jumpToLevel(B.g, 5); await sl(50); if (!await until('the City Wall', () => !B.waiting && B.g.map.level.id !== 'fen')) return rows;
  B.g.map.laps = 2; B.g.map.dist = 1e5;
  if (!await until('the cow', () => B.g.lvlCow)) return rows;
  await until('the wall, played', play(2)); kill(B.g.lvlCow);
  if (!await until('her cutscene', () => B.g.scene)) return rows;
  if (!await until('the fen', () => B.g.map.level.id === 'fen')) return rows;
  await until('its LOADING card', () => !B.waiting);
  if (!await until('wave 1', () => B.g.fen.wave >= 1)) return rows;
  await until('wave 1, played', play(6));
  B.g.fen.wave = 9; B.g.fen.pause = true; B.g.fen.waveT = 0.1; for (const c of B.g.critters) kill(c);
  if (!await until('wave 10', () => B.g.fen.wave === 10)) return rows;
  await until('wave 10, played', play(5)); for (let i = 0; i < 20 && !B.g.fen.mino; i++) { for (const c of B.g.critters) if (c.kind === 'fen_steer') kill(c); await sl(200); }
  if (!await until('the Minotaur', () => B.g.critters.some(c => c.kind === 'fen_mino'))) return rows;
  await until('his fight', play(9)); kill(B.g.critters.find(c => c.kind === 'fen_mino'));
  if (!await until('his death scene', () => B.g.scene)) return rows;
  if (!await until('the way out', () => B.g.map.level.id !== 'fen')) return rows;
  await until('the city loaded', () => !B.waiting);
  const t = B.g.t; await until('the city, played', play(2)); rows.push(B.g.t > t + 1 ? 'ok the game goes on' : 'NEVER: the game goes on');
  return rows;
});
console.log(out.join('\n')); await b.close();
process.exit(bad || out.some(r => r.startsWith('NEVER')) ? 1 : 0);

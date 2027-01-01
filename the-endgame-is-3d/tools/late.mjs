#!/usr/bin/env node
// Shaders compiled after a level's LOADING card has gone: each is a stall in play (R.warm should have had it). Enters
// each level as the game does, steps a busy raid fast (the picture drawn every few steps) and lists what came late.
//   PORT=3177 node tools/dev.mjs     then     node the-endgame-is-3d/tools/late.mjs [--port 3177] [--look storybook] [--levels 1,2,..8]
import { chromium } from 'playwright-core';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } });
p.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)));
p.on('console', m => { if (m.type() === 'error' || /endgame3d/.test(m.text())) console.log(m.text().slice(0, 300)); });
await p.goto(`http://localhost:${opt('port', 3177)}/the-endgame-is-3d/?graphics=${opt('look', 'storybook')}`);
await p.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
for (const n of opt('levels', '1,2,3,4,5,6,7,8').split(',').map(Number)) console.log(await p.evaluate(async n => {
  const B = window.__bh3, W = await B.world(), sl = ms => new Promise(r => setTimeout(r, ms)), P = B.R.renderer.info.programs, t0 = performance.now();
  B.newRun(); while (B.waiting) await sl(20);
  if (n > 1) { W.jumpToLevel(B.g, n); B.drain(); while (B.waiting) await sl(20); }
  const card = Math.round(performance.now() - t0), out = []; let had = new Set(P.map(x => x.id)), worst = 0;
  B.freeze(true);
  const who = x => { const u = new Set(); B.R.scene.traverse(o => { for (const m of [].concat(o.material || [])) if (m.name === x.name && o.visible) { let q = o, s = []; while (q && s.length < 7) { if (q.name) s.push(q.name); q = q.parent; } u.add(s.join('<') + (m.transparent ? ' see-through' : '')); } }); return [...u].slice(0, 4).join(' | '); };
  for (let i = 0; i < 260; i++) {
    const g = B.g; g.boss.hp = g.boss.maxhp;
    for (let k = 0; k < 14; k++) B.tick({ ax: Math.sin(i / 20), ay: -1, press: k ? {} : { slot0: i % 2 === 0, slot1: i % 9 === 0, slot2: i % 14 === 0, slot3: i % 17 === 0, slot4: i % 23 === 0, space: i % 30 === 0 } });
    if (B.mode !== 'play') break;
    const a = performance.now(); B.shot(); B.R.renderer.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4)); const ms = performance.now() - a; if (i > 1) worst = Math.max(worst, ms);
    for (const x of P) if (!had.has(x.id)) { had.add(x.id); out.push(`   late at ${g.t.toFixed(0)} s, ${Math.round(ms)} ms: ${x.name || x.type} (${who(x)}) ${String(x.cacheKey).slice(-70).replace(/\s+/g, ' ')}`); }
    if (i % 20 === 0) await sl(0);
  }
  B.freeze(false);
  return `level ${n}: card ${card} ms, played ${B.g.t.toFixed(0)} s (${B.mode}), slowest picture ${Math.round(worst)} ms, late shaders ${out.length}\n${out.join('\n')}`;
}, n));
await b.close();

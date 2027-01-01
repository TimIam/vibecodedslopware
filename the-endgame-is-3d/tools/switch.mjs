#!/usr/bin/env node
// Switches through every toon look from the pause menu's own code, in the middle of the secret level (or --level n),
// twice round, in real time. Prints the longest frame of each switch and of the two seconds of play after it.
//   PORT=3177 node tools/dev.mjs     then     node the-endgame-is-3d/tools/switch.mjs [--port 3177] [--level 8] [--laps 2]
import { chromium } from 'playwright-core';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
let bad = 0;
p.on('pageerror', e => { bad = 1; console.log('PAGEERROR', String(e.stack || e).slice(0, 400)); });
p.on('console', m => { if (m.type() === 'error' || /\[endgame3d\]/.test(m.text())) console.log(m.text().slice(0, 300)); });
await p.goto(`http://localhost:${opt('port', 3177)}/the-endgame-is-3d/?graphics=storybook`);
await p.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
await p.evaluate(async n => {
  const B = window.__bh3, W = await B.world(), sl = ms => new Promise(r => setTimeout(r, ms)), gaps = window.__gaps = []; let prev = performance.now();
  (function f() { const t = performance.now(); gaps.push(t - prev); prev = t; requestAnimationFrame(f); })();
  B.newRun(); while (B.waiting) await sl(20); if (n > 1) { W.jumpToLevel(B.g, n); B.drain(); while (B.waiting) await sl(20); }
  setInterval(() => { B.g.boss.hp = B.g.boss.maxhp; }, 100); await sl(5000);
}, +opt('level', 8));
const names = await p.evaluate(async () => Object.keys((await import('/the-endgame-is-3d/js/style3d.js')).styles).filter(s => s !== 'real'));
for (let lap = 1; lap <= +opt('laps', 2); lap++) for (const s of [...names.slice(1), names[0]]) {
  const r = await Promise.race([p.evaluate(async s => {
    const B = window.__bh3, sl = ms => new Promise(r => setTimeout(r, ms)), G = window.__gaps, top = () => Math.round(Math.max(...G));
    B.pause(); await sl(150); G.length = 0; const t = performance.now(); await B.applyStyle(s); while (B.waiting) await sl(20); const ms = Math.round(performance.now() - t); await sl(300); const a = top();
    B.resume(); const g0 = B.g.t; G.length = 0; await sl(1500);
    return `${s}: ready in ${ms} ms, longest frame ${a} ms; then ${top()} ms in play${B.g.t > g0 + 0.8 ? '' : '   STUCK'}, ${B.R.renderer.info.programs.length} programs, heap ${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB, ${B.R.renderer.info.memory.textures} textures`;
  }, s), new Promise(r => setTimeout(r, 20000, `${s}: STUCK`))]);
  if (/STUCK/.test(r)) bad = 1;
  console.log(`lap ${lap} ${r}`); if (r === `${s}: STUCK`) process.exit(1);
}
await b.close(); process.exit(bad);

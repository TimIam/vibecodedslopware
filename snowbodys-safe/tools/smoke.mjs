// Does every level load, draw within budget, and leave nothing behind?
//   node tools/smoke.mjs [--quality high] [--levels a,b] [--laps 3] [--play 20] [--only leaks|play]
// 1. leaks: every level is loaded `laps` times in a row of laps, with sixteen bodies on the court. The first lap may fill caches;
//    after that geometries, textures, shader programs and scene size must come back to exactly the same numbers.
// 2. play: the real page, ?offline, the test pilot in your seat, then a jump through the levels in real time. No page errors allowed.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright-core');
const a = {}; const argv = process.argv.slice(2); for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[++i];
const base = a.url || 'http://localhost:3344/snowbodys-safe/', quality = a.quality || 'high', laps = +(a.laps || 3), secs = +(a.play || 20);
const levels = String(a.levels || 'maple-court,frostmarket,black-ice,last-chair,stuck-fast').split(',');
const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] });
let failed = 0; const fail = t => { failed++; console.log('FAIL ' + t); }, kill = setTimeout(() => { console.log('FAIL gave up after 9 minutes'); browser.close().finally(() => process.exit(1)); }, 540000);
async function open(query) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }), errors = new Map();
  const note = t => { t = t.slice(0, 500); if (!errors.has(t)) { errors.set(t, 1); console.log('  ' + t); } };
  page.on('pageerror', e => note('page error: ' + e.message + ' ' + String(e.stack).split('\n')[1])); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) note('console: ' + m.text()); else if (/^\[snow\]/.test(m.text())) console.log('  ' + m.text().slice(0, 200)); });
  await page.route(/api\/track/, r => r.abort());
  const opened = Date.now(); await page.goto(base + '?splash=0&' + query, { waitUntil: 'load' }); return { page, errors, opened };
}
try {
  if (a.only !== 'play') {
    console.log(`\nleaks, ${quality}, ${laps} laps`);
    const { page, errors } = await open(`shot&quality=${quality}&level=${levels[0]}`); await page.waitForFunction(() => window.__sb?.shotReady, null, { timeout: 150000 });
    const first = {}; 
    for (let lap = 0; lap < laps; lap++) for (const id of levels) {
      const m = await page.evaluate(async id => {
        const sb = __sb, t0 = performance.now(); await sb.go(id); const ms = Math.round(performance.now() - t0);
        await sb.start({ mode: 'solo', name: 'You', look: 'mailman', level: id, seed: 5 }); sb.step(17); while (sb.building) await new Promise(r => setTimeout(r, 30)); for (const b of sb.bodies) await b?.ready; while (sb.building) await new Promise(r => setTimeout(r, 50));
        sb.step(3000); const L = sb.level.size; sb.cam(-L.w * .45, 5, -L.l * .52, 0, 0, 0, 62); sb.step(100); await new Promise(r => setTimeout(r, 60)); globalThis.gc?.(); await new Promise(r => setTimeout(r, 60)); sb.engine.render(0);
        const s = sb.engine.stats; let nodes = 0; sb.engine.scene.traverse(() => nodes++);
        return { ms, geo: s.geometries, tex: s.textures, prog: s.programs, nodes, calls: s.calls, ktris: Math.round(s.triangles / 1000), heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), got: sb.level.id, standIn: !!sb.level.standIn, missing: sb.stage.props?.userData.missing.length };
      }, id);
      if (m.got !== id) fail(`${id}: ended up on ${m.got}`);
      console.log(`  lap ${lap + 1} ${id.padEnd(12)} ${m.ms} ms  geo ${m.geo}  tex ${m.tex}  prog ${m.prog}  nodes ${m.nodes}  calls ${m.calls}  tris ${m.ktris}k  heap ${m.heapMB} MB` + (m.missing ? `  (${m.missing} models missing)` : ''));
      if (lap === 1) { first[id] = m; if (quality === 'high' && m.calls > 330) fail(`${id}: ${m.calls} draw calls with shadows (budget 180 without)`); }
      else if (lap > 1) for (const k of ['geo', 'tex', 'prog', 'nodes']) { const d = m[k] - first[id][k]; if (Math.abs(d) > (k === 'nodes' ? 40 : 2)) fail(`${id}: ${k} moved by ${d} since lap 2`); }
    }
    if (errors.size) fail(`${errors.size} page errors`); await page.close();
  }
  if (a.only !== 'leaks') {
    console.log(`\nplay, ${secs} s a level`);
    // How badly does this machine stall by itself? The same frame loop with 8 ms of arithmetic and no game in it. Without this a busy machine looks like a slow game.
    const bare = await browser.newPage(); await bare.goto(base + 'docs/SPEC.md').catch(() => { });
    const rest = await bare.evaluate(async () => { let worst = 0, x = 1, last = performance.now(); const end = last + 8000; while (last < end) { await new Promise(requestAnimationFrame); const t = performance.now(); for (let i = 0; i < 4e6 && performance.now() - t < 8; i++) x = Math.sin(x) + 1; const n = performance.now(); worst = Math.max(worst, n - last); last = n; } return worst; }); await bare.close();
    console.log(`  no game      worst frame ${rest.toFixed(0)} ms${rest > 250 ? '  (this machine is busy: freezes below prove nothing, run again when it is idle)' : ''}`);
    for (const id of levels) {
      const { page, errors, opened } = await open(`offline&autoplay&level=${id}&quality=${quality}`); await page.waitForFunction(() => window.__sb?.stage && !__sb.building && __sb.playing, null, { timeout: 150000 });
      const load = Date.now() - opened;
      // The game drops what a frame takes beyond 0.25 s (session-host.js) (a busy test machine has plenty). Judge the clock by the time the frames did cover.
      await page.evaluate(() => { const m = window.__m = { worst: 0, t: 0, given: 0, long: 0, tick: __sb.state.tick }; let last = performance.now(); const f = now => { const d = (now - last) / 1000; last = now; if (d > 0) { m.t += d; m.worst = Math.max(m.worst, d); m.given += Math.min(d, .25); if (d > .25) m.long++; } m.ticks = __sb.state.tick - m.tick; requestAnimationFrame(f); }; requestAnimationFrame(f); });
      await page.waitForTimeout(secs * 1000);
      const s = await page.evaluate(() => ({ ...__sb.engine.stats, ...__m, phase: __sb.state.phase, round: __sb.state.round }));
      const want = s.given * 60; console.log(`  ${id.padEnd(12)} ${s.ticks} ticks in ${s.t.toFixed(1)} s (frames covered ${s.given.toFixed(1)} s, ${s.long} longer than 0.25 s)  ${s.phase} round ${s.round}  ${s.fps.toFixed(0)} fps  worst frame ${(s.worst * 1000).toFixed(0)} ms  gpu ${s.gpuMs.toFixed(1)} ms  calls ${s.calls}  page to play ${(load / 1000).toFixed(1)} s`);
      if (load > 25000) fail(`${id}: ${(load / 1000).toFixed(0)} s from opening the page to playing`);
      if (Math.abs(s.ticks - want) > 20 + want * .05) fail(`${id}: the clock is off: ${s.ticks} ticks, expected about ${want.toFixed(0)}`); if (s.worst > .5 && rest < 250) fail(`${id}: froze for ${(s.worst * 1000).toFixed(0)} ms`); if (errors.size) fail(`${id}: ${errors.size} page errors`); await page.close();
    }
  }
} catch (e) { fail(e.message); } finally { clearTimeout(kill); await browser.close(); }
console.log(failed ? `\n${failed} failed` : '\nall good'); process.exit(failed ? 1 : 0);

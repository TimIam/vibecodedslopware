#!/usr/bin/env node
// Finds stalled frames: the launch (studio splash on) and the secret level, on this machine's real GPU with a cold
// shader cache. Prints every gap between frames over --over ms, and the functions the time went to.
//
//   PORT=3177 node tools/dev.mjs                   (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/hitch.mjs [--port 3177] [--style storybook] [--secs 30] [--level 8] [--part both|splash|level]
//                                         [--scene looks|fight]   (switch looks in the level; or blow up every steer, then the Minotaur)
import { chromium } from 'playwright-core';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const style = opt('style', 'storybook'), OVER = Number(opt('over', 60)), part = opt('part', 'both');
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-gpu-shader-disk-cache'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
page.on('pageerror', e => console.log('PAGEERROR', String(e).slice(0, 300)));
page.on('console', m => { if (m.type() === 'error' || /endgame3d/.test(m.text())) console.log(m.type(), m.text().slice(0, 300)); });
await ctx.addInitScript(s => {
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });   // (the splash stays away from bots)
  try { localStorage.setItem('bosshours.style3d', s); } catch {}
  const G = window.__gaps = []; let was = performance.now();
  (function f() { const n = performance.now(); G.push([was, n - was]); was = n; requestAnimationFrame(f); })();
}, style);
// self time by function, over the whole profile and inside the gaps
const report = (prof, name) => {
  const self = new Map(), nodes = new Map(prof.nodes.map(n => [n.id, n])), parent = new Map(), incl = new Map();
  for (const n of prof.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const nm = n => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-1)[0]}:${n.callFrame.lineNumber + 1}`;
  prof.samples.forEach((id, i) => {
    const dt = (prof.timeDeltas[i + 1] || 0) / 1000; const n = nodes.get(id);
    if (/^\((idle|program)\)$/.test(n.callFrame.functionName)) return;
    self.set(nm(n), (self.get(nm(n)) || 0) + dt);
    const seen = new Set(); for (let k = id; k != null; k = parent.get(k)) { const s = nm(nodes.get(k)); if (!seen.has(s)) { seen.add(s); incl.set(s, (incl.get(s) || 0) + dt); } }
  });
  const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([s, v]) => `   ${v.toFixed(0).padStart(6)} ms  ${s}`).join('\n');
  console.log(`-- ${name}: self\n${top(self, 12)}\n-- ${name}: inclusive\n${top(incl, 30)}`);
};
const gaps = async name => {
  // the shader programs made since the last look: one made in play is a stall
  const late = await page.evaluate(() => {
    const P = window.__bh3.R.renderer.info.programs, seen = window.__progs ||= new Set(), out = [];
    for (const p of P) if (!seen.has(p.id)) { seen.add(p.id); out.push(p); }
    const users = p => { const u = new Set(); window.__bh3.R.scene.traverse(o => { for (const m of [].concat(o.material || [])) { try { if (window.__bh3.R.renderer.properties?.get(m)?.currentProgram === p) u.add(o.name || o.parent?.name || o.type); } catch {} } }); return [...u].slice(0, 3).join(','); };
    return out.map(p => `${p.name || p.type}#${p.id} ${users(p)} ${String(p.cacheKey).replace(/[\s\S]{400,}?(?=.{160}$)/, '…').slice(-160)}`);
  });
  console.log(`   ${late.length} new programs${late.length < 14 ? '\n      ' + late.join('\n      ') : ''}`);
  const r = await page.evaluate(o => { const g = window.__gaps.splice(0); return { n: g.length, bad: g.filter(x => x[1] > o).map(x => [Math.round(x[0]), Math.round(x[1])]), ms: g.map(x => x[1]).sort((a, b) => a - b) }; }, OVER);
  const q = p => r.ms[Math.floor((r.ms.length - 1) * p)]?.toFixed(1);
  console.log(`== ${name} [${style}]: ${r.n} frames, median ${q(0.5)} ms, 99% ${q(0.99)} ms, ${r.bad.length} gaps over ${OVER} ms (at, ms): ${r.bad.slice(0, 60).map(b => b.join('+')).join('  ')}`);
};
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
if (part !== 'level') await cdp.send('Profiler.start');
await page.goto(`http://localhost:${opt('port', 3177)}/${opt('path', 'the-endgame-is-3d')}/`, { waitUntil: 'load' });
if (part === 'level') await page.waitForTimeout(500);
await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
console.log('title after', await page.evaluate(() => Math.round(performance.now())), 'ms; GPU', await page.evaluate(() => window.__bh3.R.glInfo?.renderer || JSON.stringify(window.__bh3.R.glInfo)));
if (part !== 'level') { report((await cdp.send('Profiler.stop')).profile, 'launch'); }
await gaps('launch');
if (part !== 'splash') {
  // (as the game does it: the level comes in by its 'stage' event, behind the LOADING card)
  await page.evaluate(async n => {
    const B = window.__bh3, W = await B.world();
    B.newRun(); while (B.waiting) await new Promise(r => setTimeout(r, 30));
    window.__gaps.length = 0;
    W.jumpToLevel(B.g, n); B.drain(); const t = performance.now();
    while (B.waiting) await new Promise(r => setTimeout(r, 30));
    console.info('[endgame3d] behind the LOADING card for', Math.round(performance.now() - t), 'ms'); await new Promise(r => setTimeout(r, 600));
  }, Number(opt('level', 8)));
  await gaps('entering the level');
  const scene = opt('scene', '');
  if (scene) {
    await cdp.send('Profiler.start');
    if (scene === 'looks') {
      const names = await page.evaluate(async () => Object.keys((await import('/the-endgame-is-3d/js/style3d.js')).styles));
      for (const n of [...names, ...names]) { await page.evaluate(async n => (await import('/the-endgame-is-3d/js/style3d.js')).setStyle(n), n); await page.waitForTimeout(1200); await gaps('switched to ' + n); }
    } else {
      // the way in from the City Wall, then steers going off, then the Minotaur's end and the way out
      await page.evaluate(() => { const g = window.__bh3.g; g.boss.hp = g.boss.maxhp; });
      const kinds = () => page.evaluate(() => { const g = window.__bh3.g; return [g.t.toFixed(1), g.map.level.id, g.scene?.kind, g.critters.length, g.craters.length, g.fen?.mino].join(' '); });
      for (let i = 0; i < 44; i++) {
        await page.evaluate(() => {
          const g = window.__bh3.g; g.boss.hp = g.boss.maxhp; if (g.scene || !g.fen) return;
          const f = g.fen, mino = g.critters.find(c => c.kind === 'fen_mino' && !c.dead);
          if (mino) { if ((f.seen = (f.seen || 0) + 1) > 8) mino.hp = Math.min(mino.hp, 1); g.fen.booms.push({ x: mino.x + 3, y: mino.y, t: 0.12 }); }
          else for (const c of g.critters.filter(c => c.kind === 'fen_steer' && !c.dead).slice(0, 9)) g.fen.booms.push({ x: c.x, y: c.y, t: 0.12 });
        });
        await page.waitForTimeout(900);
        if (i % 6 === 5) { console.log(await kinds()); await gaps('fight ' + i); }
      }
    }
    report((await cdp.send('Profiler.stop')).profile, scene);
    await browser.close(); process.exit(0);
  }
  await cdp.send('Profiler.start');
  const end = Date.now() + Number(opt('secs', 30)) * 1000; let k = 0;
  while (Date.now() < end) {
    const key = ['d', 's', 'a', 'w'][k++ % 4]; await page.keyboard.down(key);
    for (let i = 0; i < 8; i++) { await page.mouse.click(600 + (i % 3) * 200, 300 + (i % 2) * 250); await page.evaluate(() => { const g = window.__bh3.g; g.boss.hp = g.boss.maxhp; }); await page.waitForTimeout(500); }
    await page.keyboard.up(key);
  }
  report((await cdp.send('Profiler.stop')).profile, 'level');
  await gaps('the level');
  console.log(JSON.stringify(await page.evaluate(() => ({ t: window.__bh3.g.t, lvl: window.__bh3.g.map.name, critters: window.__bh3.g.critters.length, heap: performance.memory?.usedJSHeapSize >> 20, q: window.__bh3.R.qualityInfo().tier }))));
}
await browser.close();

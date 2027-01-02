// Does the colony behave? node antfarm/tools/check.mjs [--file farm.html]   Runs four farms side by side, about a minute.
// Fails if ants float, sink into the sand, jam, pile up, or stop digging and feeding.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { chromium } from 'playwright-core';
const root = path.resolve(import.meta.dirname, '../..'), file = path.resolve(root, 'antfarm', process.argv.includes('--file') ? process.argv[process.argv.indexOf('--file') + 1] : 'farm.html');
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x').pathname, f = u === '/antfarm/farm.html' ? file : path.join(root, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, 'localhost', r)); const url = `http://localhost:${srv.address().port}/antfarm/farm.html`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const CASES = [['normal', 1280, 720, {}, 3000], ['crowded', 1280, 720, { colony: 150 }, 2400], ['big ants', 1280, 720, { size: 'macro', colony: 20 }, 3000], ['wide', 2560, 720, { colony: 90 }, 2400]];
let bad = 0;
await Promise.all(CASES.map(async ([name, w, h, set, secs], n) => {
  const c = await b.newContext({ viewport: { width: w, height: h } }), p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(({ set, n }) => { let s = 7 + n; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; if (!localStorage.getItem('antfarm.settings')) localStorage.setItem('antfarm.settings', JSON.stringify(set)); }, { set, n });
  await p.goto(url); await p.waitForFunction(() => window.__af?.baked, null, { timeout: 30000 });
  const t = { n: 0, air: 0, sand: 0, stuck: 0, pile: 0, ms: 0, steps: 0, first: 0, stuckMax: 0 };
  for (let s = 0; s < secs; s += 20) Object.assign(t, await p.evaluate(({ s, t }) => {
    const f = window.__af, A = f.antLen; if (s % 80 === 0) f.act(['sugar', 'seeds', 'honey', 'crumb'][(s / 80) % 4], f.home.x + ((s / 80) % 2 ? 1 : -1) * (3 + (s * 7) % 6) * A, 20);
    const t0 = performance.now(); for (let i = 0; i < 600; i++) { f.sim(1 / 30); if (i % 60) continue;
      for (const a of f.ants) { if (a.q) continue; t.n++; const d = f.sdAt(a.x, a.y), above = a.y < f.groundPx(a.x); if (above && d > A * .55) t.air++; if (d < A * .02) t.sand++;
        const going = a.task && !(a.work > 0) && !(a.greet > 0) && !(a.panic > 0); if (!going || Math.hypot(a.x - (a.cx ?? 1e9), a.y - (a.cy ?? 1e9)) > A * .5) { a.cx = a.x; a.cy = a.y; a.ct = 0; } else { a.ct = (a.ct || 0) + 2; if (a.ct >= 8) t.stuck++; t.stuckMax = Math.max(t.stuckMax, a.ct); }
        let near = 0; for (const b of f.ants) if (Math.hypot(a.x - b.x, a.y - b.y) < A * .6) near++; if (near > 7) t.pile++; } }
    t.ms += performance.now() - t0; t.steps += 600; if (!t.first && f.hatched) t.first = s + 20; return t; }, { s, t }));
  const e = await p.evaluate(() => { const f = window.__af; return { workers: f.ants.length - 1, rooms: f.chambers.length, kinds: f.chambers.map(c => c.kind).join(' '), open: f.openFrac(), deliveries: f.deliveries, holes: f.entrances().length, queen: f.ants.filter(a => a.q).length, full: f.S.colony }; });
  // save, reload, compare
  const before = await p.evaluate(() => { const f = window.__af, d = f.serializeColony(); localStorage.setItem('antfarm.colony', JSON.stringify(d)); return [f.chambers.length, f.ants.length, Math.round(f.openFrac() * 1000)]; });
  await p.reload(); await p.waitForFunction(() => window.__af?.baked, null, { timeout: 30000 }); const after = await p.evaluate(() => { const f = window.__af; return [f.chambers.length, f.ants.length, Math.round(f.openFrac() * 1000)]; });
  const pct = (k) => (t[k] / t.n * 100), fails = []; const need = (ok, m) => { if (!ok) fails.push(m); };
  need(!errs.length, 'errors: ' + errs[0]); need(pct('air') < .5, 'ants in the air'); need(pct('sand') < .5, 'ants inside the sand'); need(pct('stuck') < 1.5, 'stuck ants'); need(pct('pile') < 2, 'piles of ants'); need(e.workers === e.full, 'colony did not fill up'); need(e.rooms >= (name === 'big ants' ? 3 : 5), 'too few rooms'); need(e.deliveries > 30, 'little food brought home'); need(e.queen === 1, 'no queen'); need(t.first <= 80, 'first ant late'); need(t.ms / t.steps < 4, 'slow'); need(Math.abs(before[0] - after[0]) + Math.abs(before[1] - after[1]) < 1 && Math.abs(before[2] - after[2]) < 4, `save changed ${before} -> ${after}`);
  bad += fails.length; console.log(`${fails.length ? 'FAIL' : 'ok  '} ${name}: air ${pct('air').toFixed(2)}% sand ${pct('sand').toFixed(2)}% stuck ${pct('stuck').toFixed(2)}% (longest ${t.stuckMax}s) pile ${pct('pile').toFixed(2)}% | workers ${e.workers} rooms ${e.rooms} [${e.kinds}] dug ${(e.open * 100).toFixed(1)}% holes ${e.holes} deliveries ${e.deliveries} ${(t.ms / t.steps).toFixed(2)} ms/step${fails.length ? ' <- ' + fails.join(', ') : ''}`); await c.close();
}));
await b.close(); srv.close(); process.exit(bad ? 1 : 0);

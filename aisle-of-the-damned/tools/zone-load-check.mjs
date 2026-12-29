// Does a new zone freeze? Walks into zones never seen before in the real game, in Chrome, runs on into each for a while, and
// lists every frame that took longer than 60 ms once you can see and move: when, and what was going on.
//   node tools/zone-load-check.mjs [--only=a>b,c>d] [--gfx=high] [--secs=20] [--most=250] [--shots=dir] [--jump]
//   cover: how long the loading screen was up; froze: the longest frame you could see; lateModels, lateShaders: what came after it lifted
//   work: the most the game itself did in one frame in view (froze also counts what the rest of the machine was busy with)
//   --most: more work than this in one frame fails the check; --jump: arrive at once instead of on foot (a recall, a coach, dungeon:<id>)
import fs from 'node:fs'; import path from 'node:path';
import { open, sleep } from './cam-page.mjs';
const arg = k => process.argv.find(a => a.startsWith('--' + k + '='))?.split('=').slice(1).join('=') ?? null, jump = process.argv.includes('--jump');
const LEGS = [['furrowfield', 'millbrook_downs'], ['middling_wood', 'town'], ['middling_wood', 'puffcap_thicket']], only = arg('only')?.split(',').map(s => s.split('>'));
const secs = +(arg('secs') || 20), most = +(arg('most') || 250), shots = arg('shots'); let bad = 0; if (shots) fs.mkdirSync(shots, { recursive: true });
for (const [from, to] of only || LEGS) {
  const S = await open({ size: arg('size') || '1280x720', level: 12, gfx: arg('gfx') || 'high', cls: 'butcher', query: '&nolog' }), { p } = S;      // a page of its own: nothing is left over from the leg before
  await p.evaluate(async () => { const A = __ad, { Loading } = await import('/aisle-of-the-damned/js/ui-settings.js'); Object.defineProperty(Loading, 'auto', { value: false }); setInterval(() => { for (const e of A.G.world?.ents || []) if (e.kind === 'monster') e.aggroR = 0.01; if (A.G.hero) A.G.hero.hp = A.G.hero.maxHp; }, 100); });
  await S.go(from); await sleep(1500);
  await p.evaluate(async ({ from, to, jump }) => {
    const A = __ad, G = A.G, R = await import('/aisle-of-the-damned/js/crossing.js'), Warm = await import('/aisle-of-the-damned/js/warm.js'), ld = document.querySelector('#loading');
    const w = G.world, L = window.__zl = { f: [], scripts: [], at: 0 }; let last = performance.now();
    try { new PerformanceObserver(l => { for (const e of l.getEntries()) L.scripts.push({ t: e.startTime, d: e.duration, js: e.scripts.reduce((s, x) => s + x.duration, 0), by: e.scripts.map(s => `${s.sourceFunctionName || s.invoker}:${Math.round(s.duration)}`).slice(0, 3).join(' ') }); }).observe({ type: 'long-animation-frame' }); } catch { }
    const f = () => { const t = performance.now(); if (!L.at && G.world !== w) L.at = last; L.f.push({ t, d: t - last, cover: !ld.classList.contains('hidden') && !ld.classList.contains('out'), held: Warm.holding(), m: A.models.loaded.length, pr: A.renderer.info.programs.length, tx: A.renderer.info.memory.textures }); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
    A.freeze(false); A.closeModals(); G.moveTo = null;
    if (jump) { if (to === 'town') G.enter('town'); else if (to.startsWith('dungeon:')) G.enter('dungeon', { dungeon: to.slice(8), seed: 7 }); else G.enter('field', { zone: to }); return;      /* not A.teleport: that draws at once */ }
    const r = R.roadPoint(from, to), h = G.hero; h.x = r.x - r.out[0] * 45; h.z = r.z - r.out[1] * 45; h.face = Math.atan2(...r.out); A.camMode('classic'); A.forward.toggle();
  }, { from, to, jump });
  await p.waitForFunction(() => window.__zl.at, null, { timeout: 60000 }).catch(() => {});
  if (shots) { await sleep(700); await p.screenshot({ path: path.join(shots, `${to.replace(':', '-')}-cover.png`) }); }
  // on into the zone, from one camp to the next
  await p.evaluate(async () => { const A = __ad, G = A.G, ld = document.querySelector('#loading'); while (!ld.classList.contains('hidden') && !ld.classList.contains('out')) await new Promise(r => setTimeout(r, 50));
    window.__zl.open = performance.now(); A.closeModals(); A.forward.stop?.(); let i = 0; const spots = G.mode === 'town' ? [[0, 0], [30, 20], [-30, -20], [0, 40]] : G.mode === 'dungeon' ? [] : G.zone.camps.map(c => [c.x, c.z]).sort((a, b) => Math.hypot(a[0] - G.hero.x, a[1] - G.hero.z) - Math.hypot(b[0] - G.hero.x, b[1] - G.hero.z)).filter((_, k) => k % 3 === 0);
    setInterval(() => { if (!G.moveTo && spots.length) { const [x, z] = spots[i++ % spots.length]; G.moveTo = { x, z }; } }, 300); });
  // --profile: which functions the long frames spent their time in
  const cdp = process.argv.includes('--profile') ? await p.context().newCDPSession(p) : null; if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 2000 }); await cdp.send('Profiler.start'); }
  await p.evaluate(() => { const A = __ad, have = new Set(A.renderer.info.programs); window.__zl.progs = []; setInterval(() => { for (const g of A.renderer.info.programs) if (!have.has(g)) { have.add(g); window.__zl.progs.push(`${((performance.now() - window.__zl.at) / 1000).toFixed(1)}s ${g.name} ${g.cacheKey.length} ${g.cacheKey.slice(0, 90)}`); } }, 50); });
  await sleep(secs * 1000);
  if (cdp) {
    const { profile: P } = await cdp.send('Profiler.stop'), by = new Map(P.nodes.map(n => [n.id, n])), up = new Map(); for (const n of P.nodes) for (const c of n.children || []) up.set(c, n.id);
    // busy stretches of 100 ms and more between idle samples
    let t = P.startTime, run = null; const runs = []; P.samples.forEach((id, i) => { t += P.timeDeltas[i]; const idle = by.get(id).callFrame.functionName === '(idle)'; if (!idle) { run ||= { from: t, n: [] }; run.n.push([id, P.timeDeltas[i]]); run.to = t; } else if (run) { runs.push(run); run = null; } });
    for (const r of runs.filter(r => r.to - r.from > 100e3).sort((a, b) => b.to - b.from - a.to + a.from).slice(0, 5)) {
      const self = new Map(), all = new Map(); for (const [id, d] of r.n) { const nm = q => { const c = by.get(q).callFrame; return `${c.functionName || '?'}@${c.url.split('/').pop()}:${c.lineNumber + 1}`; }; self.set(nm(id), (self.get(nm(id)) || 0) + d); const seen = new Set(); for (let q = id; q; q = up.get(q)) { const k = nm(q); if (!seen.has(k)) { seen.add(k); all.set(k, (all.get(k) || 0) + d); } } }
      const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, d]) => `${k} ${Math.round(d / 1000)}`).join(', '); console.log(`  busy ${Math.round((r.to - r.from) / 1000)}ms  self: ${top(self, 6)}\n      in: ${top(all, 16)}`);
    }
  }
  if (shots) await p.screenshot({ path: path.join(shots, `${to.replace(':', '-')}-in.png`) });
  const r = await p.evaluate(({ to }) => {
    const L = window.__zl, G = __ad.G, at = L.at, open = L.f.find(f => f.t > at && !f.cover)?.t ?? 0, vis = L.f.filter(f => f.t > at && !f.cover), lag = vis.filter(f => f.d > 60);
    const what = f => { const i = L.f.indexOf(f), b = L.f[i - 1] || f, s = L.scripts.filter(s => s.t < f.t && s.t + s.d > f.t - f.d).map(s => s.by).join(' | '); return `${((f.t - at) / 1000).toFixed(1)}s ${Math.round(f.d)}ms +${f.m - b.m} models +${f.pr - b.pr} shaders +${f.tx - b.tx} textures${f.held ? ' held' : ''} ${s}`; };
    const work = Math.round(Math.max(0, ...L.scripts.filter(s => s.t > open).map(s => s.js))); return { work, progs: L.progs, done: JSON.stringify(__ad.cover.stats), there: (to.startsWith('dungeon') ? G.mode === 'dungeon' : (G.mode === 'town' ? 'town' : G.zoneId) === to), cover: Math.round(L.f.filter(f => f.t > at && f.cover).reduce((s, f) => s + f.d, 0)), froze: Math.round(Math.max(0, ...vis.map(f => f.d))), stood: Math.round(vis.filter(f => f.held).reduce((s, f) => s + f.d, 0)), over60: lag.length, over100: lag.filter(f => f.d > 100).length, lateShaders: (vis.at(-1)?.pr ?? 0) - (vis[0]?.pr ?? 0), frames: vis.length, lateModels: (vis.at(-1)?.m ?? 0) - (vis[0]?.m ?? 0), walked: Math.round(Math.hypot(G.hero.x, G.hero.z)), list: lag.sort((a, b) => b.d - a.d).slice(0, 12).map(what) };
  }, { to });
  const ok = r.there && r.work <= most && !S.bad(); if (!ok) bad++;
  const { list, progs, ...sum } = r; console.log(ok ? 'ok  ' : 'FAIL', from, '->', to, jump ? 'at once' : 'on foot', JSON.stringify(sum)); for (const l of progs) console.log('        shader', l); for (const l of list) console.log('       ', l.slice(0, 260));
  await S.close();
}
console.log(bad ? `zone load check: ${bad} FAILED` : 'zone load check ok'); process.exit(bad ? 1 : 0);

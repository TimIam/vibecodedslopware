// Where a frame goes, with the game running as it does for a player (not frozen): the page's own work by file and function, garbage,
// what each pass costs the graphics card, and how many draws there really are once a batch is taken apart (Windows does that: D3D11 has no multi-draw).
//   node tools/frame-cost.mjs [--at town,middling_wood] [--mode third] [--gfx high] [--size 1920x1080] [--secs 8] [--laps 0]
//   --redraw: what stands still drawn into the shadow map every frame again (js/shadow-still.js off), to compare
//   --laps n: n rounds through three zones; frame time, heap after a collection and what is on the card, each time in the same spot
import { open } from './cam-page.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, secs = +opt('secs', 8), laps = +opt('laps', 0), mode = opt('mode', 'third');
const S = await open({ gfx: opt('gfx', 'high'), size: opt('size', '1920x1080') }), { p } = S, cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
const view = () => p.evaluate(({ m, on }) => { const A = window.__ad; A.camMode(m, 0.785, m === 'third' ? 0.12 : 0); A.freeze(false); A.closeModals(); A.heal(); A.shadows?.(on); }, { m: mode, on: !a.includes('--redraw') });
const live = ms => p.evaluate(ms => new Promise(res => { const ts = []; let last = performance.now(); const t0 = last; const f = t => { const n = performance.now(); ts.push(n - last); last = n; n - t0 < ms ? requestAnimationFrame(f) : (ts.sort((x, y) => x - y), res({ frames: ts.length, mid: +ts[ts.length >> 1].toFixed(1), p95: +ts[Math.floor(ts.length * 0.95)].toFixed(1), max: +ts.at(-1).toFixed(1) })); }; requestAnimationFrame(f); }), ms);
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return +((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1); };
if (laps) {
  await S.go('town');
  for (let i = 1; i <= laps; i++) { for (const z of ['middling_wood', 'coldstore_peaks', 'town']) { await S.go(z); await view(); await p.waitForTimeout(1500); } const l = await live(3000), h = await heap(); console.log(`lap ${i}`, JSON.stringify({ ...l, heapMB: h, ...await p.evaluate(() => { const A = window.__ad, m = A.renderer.info.memory; let n = 0; A.scene.traverse(() => n++); return { objects: n, ents: A.G.world.ents.length, dom: document.querySelectorAll('*').length, geometries: m.geometries, textures: m.textures, programs: A.renderer.info.programs.length, mats: A.scene.children.length }; }) })); }
} else for (const at of opt('at', 'town,middling_wood').split(',')) {
  await S.go(at); await view(); await p.waitForTimeout(3000);
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); const h0 = (await cdp.send('Runtime.getHeapUsage')).usedSize, l = await live(secs * 1000), { profile } = await cdp.send('Profiler.stop');
  const by = new Map(), file = new Map(), kids = new Map(profile.nodes.map(n => [n.id, n])), self = new Map(); profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + profile.timeDeltas[i] / 1000));
  for (const [id, ms] of self) { const c = kids.get(id).callFrame, f = c.url.split('/').pop() || '(browser)', k = `${c.functionName || '(anonymous)'} ${f}:${c.lineNumber + 1}`; by.set(k, (by.get(k) || 0) + ms); file.set(c.url ? f : c.functionName, (file.get(c.url ? f : c.functionName) || 0) + ms); }
  // whole branches: what a function costs with all it calls
  const total = new Map(), sum = n => { let t = self.get(n.id) || 0; for (const k of n.children || []) t += sum(kids.get(k)); n.t = t; return t; }; sum(profile.nodes[0]); const walk = (n, on) => { const k = n.callFrame.functionName + ' ' + (n.callFrame.url.split('/').pop() || ''), top = !on.has(k); if (top) total.set(k, (total.get(k) || 0) + n.t); const s = top ? new Set(on).add(k) : on; for (const c of n.children || []) walk(kids.get(c), s); }; walk(profile.nodes[0], new Set());
  const f = l.frames, top = (m, n) => [...m].filter(([k]) => !/^\((idle|program|root)\)/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `   ${(v / f).toFixed(2)} ms  ${k}`).join('\n');
  console.log(`\n== ${at} ${mode}: ${JSON.stringify(l)}; idle ${((file.get('(idle)') || 0) / f).toFixed(2)} ms a frame, garbage ${((file.get('(garbage collector)') || 0) / f).toFixed(2)} ms a frame`); console.log(' own time by file\n' + top(file, 12)); console.log(' own time by function\n' + top(by, 18)); console.log(' with all it calls\n' + top(total, 34));
  console.log(' passes', JSON.stringify(await p.evaluate(async () => {
    const A = window.__ad, R = A.renderer, gl = R.getContext(), E = A.env, P = E.post, px = new Uint8Array(4), out = {}; A.freeze(true);
    const time = async n => { const ts = []; for (let i = 0; i < 24; i++) { const t = performance.now(); A.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push((performance.now() - t) / 2); if (i % 6 === 5) await new Promise(requestAnimationFrame); } ts.sort((x, y) => x - y); out[n] = +ts[6].toFixed(2); };
    await time('all'); const g = { ...E.gfx() }, with_ = async (n, o) => { E.applyGfx({ ...g, ...o }); A.render(); A.render(); await time(n); };
    await with_('no shadows', { shadow: 0 }); await with_('no contact shade', { shade: 0 }); await with_('no bloom', { bloom: false }); await with_('no antialiasing', { samples: 0 }); await with_('half the pixels', { res: 70 }); await with_('all again', {});
    let calls = 0, parts = 0; const wrap = (o, k, add) => { const f = o[k]; o[k] = function (...a) { add(a); return f.apply(this, a); }; return () => { o[k] = f; }; }, un = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'].map(k => wrap(gl, k, () => { calls++; }));
    const md = gl.getExtension('WEBGL_multi_draw'); if (md) for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) un.push(wrap(md, k, a => { calls++; parts += a.at(-1); })); A.render(); for (const f of un) f(); out.draws = calls / 2; out.partsOfBatches = parts / 2; A.freeze(false); return out;
  })));
}
console.log(S.bad() ? S.bad() + ' problems' : 'no errors'); await S.close(); process.exit(0);

// Simpler shapes for what is far away (js/lod.js, js/lod-models.js, js/lod-batch.js), in a real browser on a graphics card:
// the levels change with size, zoom and lens; nothing jumps on a slow walk; fellings and settings work with it; nothing leaks.
//   node aisle-of-the-damned/tools/lod-check.mjs [--shots <dir>] [--only levels,walk,leak]
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, shots = opt('shots', null), only = opt('only', 'levels,walk,leak').split(','); if (shots) fs.mkdirSync(shots, { recursive: true });
let failed = 0; const check = (name, ok, info = '') => { console.log(ok ? 'ok   ' : 'FAIL ', name, typeof info === 'string' ? info : JSON.stringify(info)); if (!ok) failed++; };
const S = await open({ gfx: 'high', query: '&frozen' }), { p } = S; await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
await p.evaluate(() => {
  const A = window.__ad, wait = ms => new Promise(r => setTimeout(r, ms));
  window.calm = async (max = 9000) => { for (let i = 0, t0 = performance.now(); performance.now() - t0 < max; i++) { A.render(); await wait(12); const s = A.lod(); if (i > 30 && !s.waiting && !s.fading && A.env.tiles.idle()) return true; } return false; };
  window.tris = () => { const i = A.renderer.info; i.autoReset = false; i.reset(); A.render(); const r = [i.render.triangles / 2, i.render.calls / 2]; i.autoReset = true; return r; };
  // the picture as small grey squares, to compare
  window.look = () => { A.env.S.time = 100; A.render(); const c = window.__small ||= Object.assign(document.createElement('canvas'), { width: 160, height: 90 }), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(A.renderer.domElement, 0, 0, 160, 90); const d = g.getImageData(0, 0, 160, 90).data, out = new Float32Array(160 * 90); for (let i = 0; i < out.length; i++) out[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; return out; };
  window.apart = (x, y) => { let s = 0, m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i] - y[i]); s += v; m = Math.max(m, v); } return [+(s / x.length).toFixed(3), +m.toFixed(1)]; };
});
await S.go('town');
if (only.includes('levels')) {
  await S.go('middling_wood');
  const r = await p.evaluate(async () => {
    const A = window.__ad, out = {}; A.env.setClock(0.3);
    A.camMode('classic'); A.lod(null); await window.calm(); out.high = A.lod().drawn; out.highTris = window.tris();
    A.camMode('third', 0.785, 0.12); out.ready = await window.calm(); out.low = A.lod().drawn; out.pool0 = A.lod().inPools; out.lowTris = window.tris(); const some = window.look();
    A.lod(0); await window.calm(); out.wholeTris = window.tris(); const all = window.look(); out.diff = window.apart(some, all); out.gone = !A.scene.children.some(c => c.name === 'lod');
    A.lod(null); await window.calm(); out.pool1 = A.lod().inPools; out.trisAgain = window.tris(); out.again = window.apart(some, window.look());
    // a tree that is felled leaves the wood at every level, and comes back
    const { hide } = await import('/aisle-of-the-damned/js/forest-view.js'), sum = () => A.lod().drawn.reduce((q, v) => q + v, 0), h = A.G.hero;
    const tree = A.G.forest().near(h.x - 30, h.z - 30, 14).map(n => n.tree).find(t => t.shown?.[0]?.[0].layers.mask === 0); const n0 = sum(); if (tree) { hide(tree, true); A.render(); A.render(); const n1 = sum(); hide(tree, false); A.render(); A.render(); out.fell = [n0, n1, sum()]; }
    A.env.setQuality('ultra'); await window.calm(); out.ultra = A.lod().root; out.ultraTol = A.env.gfx().lod; A.env.setQuality('low'); await window.calm(12000); out.lowDrawn = A.lod().drawn; A.env.setQuality('high'); await window.calm(12000); out.back = A.lod().drawn;
    return out;
  });
  check('from above at the usual zoom the trees near you are whole', r.high[1] + r.high[2] <= 2 || r.high[0] > r.high[2], r.high);
  check('from the ground the far ones are simpler', r.ready && r.low[2] > r.low[0], r.low);
  check('a third fewer triangles and draws than whole', r.lowTris[0] < r.wholeTris[0] * 0.67 && r.lowTris[1] < r.wholeTris[1] * 0.75, [r.lowTris, r.wholeTris].flat().map(Math.round));
  check('the same picture (people breathe and the hero turns in between)', r.diff[0] < 2.2, r.diff); check('and the same again after switching off and on', r.again[0] < 1.1, r.again);
  check('and nothing is drawn twice', r.pool1 === r.pool0 && Math.abs(r.trisAgain[0] / r.lowTris[0] - 1) < 0.02, [r.pool0, r.pool1, r.lowTris[0], r.trisAgain[0]]);
  check('a tree felled far away is gone from the wood, and comes back', r.fell && r.fell[1] === r.fell[0] - 1 && r.fell[2] === r.fell[0], r.fell || 'no tree');
  check('switched off, nothing of it is in the scene', r.gone); check('Ultra draws everything as it was made', r.ultraTol === 0, r.ultra);
  check('Low goes further than High, and High comes back as it was', r.lowDrawn[2] >= r.low[2] && JSON.stringify(r.back) === JSON.stringify(r.low), [r.lowDrawn, r.back]);
}
if (only.includes('walk')) {
  // slowly toward a wood and back. The change from one step to the next with the simpler shapes, against the same step with everything whole
  for (const [zone, mode] of [['middling_wood', 'third'], ['town', 'first']]) {
    await S.go(zone);
    const r = await p.evaluate(async ({ mode }) => {
      const A = window.__ad, h = A.G.hero, x0 = h.x, z0 = h.z, N = 44, wait = ms => new Promise(r => setTimeout(r, ms)), run = async tol => {
        h.x = x0; h.z = z0; A.camMode(mode, 0.785, mode === 'first' ? 0 : 0.12); A.lod(tol); await window.calm(); const steps = [], pics = []; let last = null, ms = 0;
        for (let i = 0; i < N; i++) { const k = i < N / 2 ? i : N - i; h.x = x0 - Math.sin(0.785) * k * 0.4; h.z = z0 - Math.cos(0.785) * k * 0.4; for (let f = 0; f < 3; f++) { A.render(); await wait(14); } const v = window.look(); ms = Math.max(ms, A.lod().ms); if (last) steps.push(window.apart(v, last)); last = v; pics.push(v); } h.x = x0; h.z = z0; return { steps, pics, ms };
      };
      const whole = await run(0), simple = await run(null), extra = simple.steps.map((s, i) => +(s[0] - whole.steps[i][0]).toFixed(2));
      return { extra: Math.max(...extra), mean: extra.reduce((q, v) => q + v, 0) / extra.length, off: Math.max(...simple.pics.map((v, i) => window.apart(v, whole.pics[i])[0])), step: Math.max(...whole.steps.map(s => s[0])), ms: simple.ms };
    }, { mode });
    check(`${zone}, ${mode}: a slow walk there and back does not jump`, r.extra < Math.max(1, r.step * 0.35), r);
  }
}
if (only.includes('leak')) {
  const lap = async () => { for (const z of ['middling_wood', 'coldstore_peaks', 'town']) { await S.go(z); await p.evaluate(async () => { window.__ad.camMode('third', 0.785, 0.12); await window.calm(5000); }); } return p.evaluate(() => { const A = window.__ad, m = A.renderer.info.memory, l = A.lod(); return { geometries: m.geometries, textures: m.textures, stretches: l.stretches, pools: l.pools, root: l.root, shapes: l.shapes, towns: l.town.towns }; }); };
  const first = await lap(), second = await lap(), third = await lap();
  const most = k => Math.max(first[k], second[k]);      // (how much of a zone is still cached varies a little from lap to lap)
  check('three laps through a wood, the peaks and the town leave nothing behind', third.geometries <= most('geometries') + 6 && third.textures <= most('textures') + 3 && third.towns <= most('towns') && third.root <= most('root') + 20, [first, second, third]);
}
check('no errors on the page', !S.bad(), S.log.slice(0, 5)); await S.close(); console.log(failed ? failed + ' failed' : 'all passed'); process.exit(failed ? 1 : 0);

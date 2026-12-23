// The graphics settings without a browser: presets, a player's own mix, old saves, where Auto starts, when it steps,
// and the frame rate limit.   node --test aisle-of-the-damned/tools/gfx.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/gfx.js';

const view = { w: 1920, h: 1080, dpr: 1 }, hidpi = { w: 1280, h: 720, dpr: 2 };

test('every preset sets every option to a level that exists', () => {
  for (const [name, p] of Object.entries(G.PRESETS)) for (const [k, levels] of Object.entries(G.OPTIONS)) assert.ok(p[k] in levels, `${name}.${k} = ${p[k]}`);
});
test('High is what High always was', () => {
  const h = G.resolve(G.PRESETS.high, 'high');
  assert.deepEqual([h.shadow, h.half, h.samples, h.bloom, h.shade, h.grass, h.clutter, h.border, h.fx, h.cells, h.paint, h.surface, h.stream], [2048, false, 4, true, 8, 1, 1, 1, 1, 176, 2048, 'high', 'high']);
  assert.equal(G.ratioOf(h, { w: 1000, h: 600, dpr: 1 }), 1); assert.equal(G.ratioOf(h, { w: 1000, h: 600, dpr: 1.5 }), 1.5); assert.equal(G.ratioOf(h, { w: 1000, h: 600, dpr: 3 }), 2);
});
test('each preset asks for at least as much as the one under it, and for more of something', () => {
  const cost = t => { const r = G.resolve(G.PRESETS[t], t); return [G.ratioOf(r, view), G.ratioOf(r, hidpi), r.shadow * (r.half ? 0.5 : 1), r.samples, +r.bloom, r.shade, r.grass, r.clutter, r.border, r.fx, r.paint, r.cells]; };
  for (let i = 1; i < G.TIERS.length; i++) { const a = cost(G.TIERS[i - 1]), b = cost(G.TIERS[i]); a.forEach((v, j) => assert.ok(b[j] >= v, `${G.TIERS[i]} column ${j}: ${b[j]} < ${v}`)); assert.ok(b.some((v, j) => v > a[j])); }
});
test('soft (software GL) keeps its bare look', () => {
  const s = G.resolve(G.preset('soft'), 'soft');
  assert.deepEqual([s.soft, s.shadow, s.samples, s.bloom, s.grass, s.border, s.fx, s.cells, s.paint, s.surface, G.ratioOf(s, hidpi)], [true, 0, 0, false, 0, 0.3, 0.4, 80, 1024, 'off', 1]);
});
test('Ultra draws more pixels than the screen has, within bounds', () => {
  const u = G.resolve(G.PRESETS.ultra, 'ultra');
  assert.equal(G.ratioOf(u, view), 1.5); assert.equal(G.ratioOf(u, hidpi), 2);
  const r = G.ratioOf(u, { w: 3840, h: 2160, dpr: 1 }); assert.ok(r > 1 && r * r * 3840 * 2160 <= 14.01e6, String(r));
  assert.equal(G.ratioOf(u, { w: 7680, h: 4320, dpr: 1 }), 1);          // never fewer than High
});
test('resolution is a percentage of the full picture', () => {
  const at = (res, v) => G.ratioOf(G.resolve({ ...G.toChoice('high', v), res }), v);
  assert.equal(at(50, view), 0.5); assert.equal(at(100, hidpi), 2); assert.equal(at(75, hidpi), 1.5); assert.equal(at(100, { w: 800, h: 600, dpr: 3 }), 2);
  for (let r = 50; r < 150; r += 5) assert.ok(at(r + 5, { w: 2560, h: 1440, dpr: 1.25 }) >= at(r, { w: 2560, h: 1440, dpr: 1.25 }));
});
test('a custom choice taken from a preset draws the same as the preset', () => {
  for (const t of G.TIERS) for (const v of [view, hidpi]) {
    const { dpr, over, res, stream, ...a } = G.resolve(G.PRESETS[t], t), { dpr: d, over: o, res: r, stream: s, ...b } = G.resolve(G.toChoice(t, v));
    assert.deepEqual(a, b); assert.ok(Math.abs(G.ratioOf(G.resolve(G.PRESETS[t], t), v) - G.ratioOf(G.resolve(G.toChoice(t, v)), v)) < 0.06);
  }
});
test('a saved custom choice with rubbish in it is put right', () => {
  assert.equal(G.clean(null), null); assert.equal(G.clean('high'), null);
  assert.deepEqual(G.clean({ res: 9999, shadows: 'enormous', aa: 2, junk: 1, bloom: 'off' }), { ...G.toChoice('high', view), res: 150, aa: '2', bloom: 'off' });
  assert.equal(G.clean({ res: 'x' }).res, 100); assert.equal(G.clean({ res: null }).res, 100); assert.equal(G.clean({ res: 63 }).res, 65);
  assert.equal(G.clean({ shadows: 'toString' }).shadows, 'high');
});
test('old saves keep their choice', () => {
  for (const gfx of ['auto', 'low', 'medium', 'high']) { const p = G.migrate({ gfx, uiScale: 1.2, fpsLimit: 0, fpsShow: false }); assert.equal(p.gfx, gfx); assert.equal(p.uiScale, 1.2); assert.equal(p.gfxCustom, null); }
  assert.equal(G.migrate({ gfx: 'soft' }).gfx, 'auto'); assert.equal(G.migrate({ gfx: 'custom' }).gfx, 'auto');
  assert.equal(G.migrate({ gfx: 'custom', gfxCustom: { shadows: 'off' } }).gfxCustom.shadows, 'off');
  const p = G.migrate({ gfx: 'ultra', fpsLimit: 75, fpsShow: 'yes', gfxAuto: { tier: 'ultra' } }); assert.deepEqual([p.gfx, p.fpsLimit, p.fpsShow, p.gfxAuto], ['ultra', 0, false, null]);
});
test('Auto starts where the machine belongs', () => {
  const g = (gpu, o = {}) => G.guessTier({ gpu, cores: 8, pixels: 2e6, ...o }), A = s => `ANGLE (${s} Direct3D11 vs_5_0 ps_5_0, D3D11)`;
  assert.equal(g(A('NVIDIA, NVIDIA GeForce RTX 5070 (0x00002F04)')), 'high');
  assert.equal(g(A('NVIDIA, NVIDIA GeForce GTX 1060 6GB')), 'high');
  assert.equal(g(A('NVIDIA, NVIDIA GeForce MX150')), 'medium');
  assert.equal(g(A('Intel, Intel(R) UHD Graphics 620 (0x00005917)')), 'low');
  assert.equal(g(A('Intel, Intel(R) Iris(R) Xe Graphics')), 'medium'); assert.equal(g(A('Intel, Intel(R) Iris(R) Xe Graphics'), { pixels: 8.3e6 }), 'low');
  assert.equal(g(A('Intel, Intel(R) Arc(TM) A770 Graphics')), 'high');
  assert.equal(g(A('AMD, AMD Radeon RX 6700 XT')), 'high'); assert.equal(g(A('AMD, AMD Radeon(TM) Graphics')), 'medium'); assert.equal(g(A('AMD, AMD Radeon 780M Graphics')), 'medium');
  assert.equal(g('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'), 'high');
  assert.equal(g('Apple GPU', { touch: true }), 'medium'); assert.equal(g('Mali-G52', { touch: true }), 'low');
  assert.equal(g('', {}), 'high');                                       // unknown: as before, and it steps down if that was wrong
  assert.equal(g('', { cores: 2 }), 'low'); assert.equal(G.guessTier(), 'high');
});

// feed `s` seconds at `fps`; returns what it said
const run = (a, fps, s, target = 60) => { const said = []; for (let t = 0; t < s * 1000;) { const ms = 1000 / (typeof fps === 'function' ? fps() : fps), r = a.frame(ms, target); t += ms; if (r) said.push([r, Math.round(t / 1000)]); } return said; };
test('Auto: smooth stays, slow steps down one tier at a time and stops at Low', () => {
  let a = new G.Auto('high'); assert.deepEqual(run(a, 60, 600), []); assert.equal(a.tier, 'high');
  a = new G.Auto('high'); const said = run(a, 31, 120); assert.deepEqual(said.map(x => x[0]), ['down', 'down']); assert.equal(a.tier, 'low');
  assert.ok(said[0][1] >= 11 && said[0][1] <= 13, `first after ${said[0][1]} s`); assert.ok(said[1][1] - said[0][1] >= 17, 'time to settle between two');
  a = new G.Auto('high'); assert.ok(run(a, 20, 10)[0][1] <= 9, 'awful is not waited out for as long');
});
test('Auto: one bad moment changes nothing', () => {
  const a = new G.Auto('high');
  for (let i = 0; i < 20; i++) { run(a, 60, 12); for (let k = 0; k < 6; k++) a.frame(120, 60); }
  assert.equal(a.tier, 'high');
  const b = new G.Auto('high'); run(b, 40, 8.2); run(b, 60, 8); run(b, 40, 8.2); assert.equal(b.tier, 'high');
});
test('Auto: nothing counts while it settles, and pauses are not slow frames', () => {
  const a = new G.Auto('high'); for (let i = 0; i < 30; i++) { a.settle(); run(a, 12, 5.5); } assert.equal(a.tier, 'high');
  const b = new G.Auto('high'); for (let i = 0; i < 100; i++) b.frame(5000, 60); assert.equal(b.tier, 'high');
});
test('Auto: goes up only after a good minute, only when told, and never to Ultra', () => {
  const a = new G.Auto('low'); assert.deepEqual(run(a, 60, 55), []);
  assert.equal(run(a, 60, 12)[0][0], 'up'); assert.equal(a.tier, 'low', 'waits for the zone change'); assert.deepEqual(run(a, 60, 300), [], 'says it once');
  assert.equal(a.climb(), 'up'); assert.equal(a.tier, 'medium'); assert.equal(a.climb(), null);
  run(a, 60, 80); a.climb(); assert.equal(a.tier, 'high'); run(a, 60, 600); assert.equal(a.climb(), null); assert.equal(a.tier, 'high');
  const b = new G.Auto('low'); run(b, 60, 70); run(b, 40, 9); assert.equal(b.climb(), null, 'the offer is gone when frames get slow');
});
test('Auto does not flap: a tier that keeps failing is tried less, then not at all', () => {
  const a = new G.Auto('high'); let changes = 0, ups = [];
  // a machine that does Medium well and High badly, a zone change every 30 s for four hours
  for (let z = 0; z < 480; z++) { if (a.climb()) { changes++; ups.push(z * 30); } a.settle(); changes += run(a, () => a.tier === 'high' ? 38 : 60, 30).filter(x => x[0] === 'down').length; }
  assert.equal(a.tier, 'medium'); assert.ok(changes <= 3, `${changes} changes`); assert.ok(ups[0] >= 240, `tried again after ${ups[0]} s`);
});
test('Auto remembers from the last visit what was too much, but not for ever', () => {
  const a = new G.Auto('medium', { high: 2 }); run(a, 60, 200); assert.equal(a.climb(), null); run(a, 60, 60); assert.equal(a.climb(), 'up');
  assert.equal(new G.Auto('medium', null).tier, 'medium');
});
test('Auto measures against the limit the player set', () => {
  const a = new G.Auto('high'); assert.deepEqual(run(a, 30, 200, 30), []); assert.equal(a.tier, 'high');
});

const drawn = (hz, limit, s = 10, jitter = 0) => { const l = new G.Limiter(); let n = 0, seed = 1; for (let i = 0; i < hz * s; i++) { seed = seed * 16807 % 2147483647; if (l.due(1000 + i * 1000 / hz + (seed / 2147483647 - 0.5) * jitter, limit)) n++; } return n / s; };
test('the limit holds on any screen, and costs a screen no faster than it nothing', () => {
  for (const hz of [60, 75, 120, 144, 165, 240]) for (const limit of [30, 60, 120]) for (const j of [0, 1]) { const want = Math.min(hz, limit), got = drawn(hz, limit, 10, j); assert.ok(Math.abs(got - want) <= want * 0.04, `${limit} on ${hz} Hz (jitter ${j}): ${got}`); }
  assert.equal(drawn(59.94, 60, 100), 59.94); assert.equal(drawn(144, 0), 144);
});
test('the limit does not rush frames after a pause', () => {
  const l = new G.Limiter(); for (let t = 0; t < 1000; t += 7) l.due(t, 60); let n = 0; for (let t = 60000; t < 61000; t += 7) if (l.due(t, 60)) n++; assert.ok(n <= 62, String(n));
});
test('the counter shows frames a second', () => { const m = new G.Meter(); for (let i = 0; i < 120; i++) m.frame(1000 / 60); assert.equal(m.fps, 60); m.frame(5000); for (let i = 0; i < 40; i++) m.frame(40); assert.equal(m.fps, 25); });

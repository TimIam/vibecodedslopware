// The three cameras in the real game, with a real mouse and keyboard.
//   node tools/camera-check.mjs [--at town,furrowfield,dungeon,shop] [--perf]
// In the town, a field, a dungeon and a shop, in classic, third and first person: no page errors, the hero in the picture (in
// first person its hands), a live portrait, the pointer finds the ground it is over, Alt turns the camera and the hero
// walks the way it looks; V goes round the modes; a right click attacks what is under it, in every lens. --perf: also the time of a frame.
import { open, sleep } from './cam-page.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const S = await open({ size: '1280x720' }), { p } = S; let bad = 0, n = 0; const ok = (c, name, more = '') => { n++; if (!c) { bad++; console.log('FAIL', name, more); } };
const turnBy = async px => { const y0 = await p.evaluate(() => __ad.rig.yaw); await p.mouse.move(560, 300); await p.keyboard.down('Alt'); await p.mouse.move(560 + px / 2, 300); await p.mouse.move(560 + px, 300); await p.keyboard.up('Alt'); return p.evaluate(y0 => Math.atan2(Math.sin(__ad.rig.yaw - y0), Math.cos(__ad.rig.yaw - y0)), y0); };
for (const where of opt('at', 'town,furrowfield,dungeon,shop').split(',')) {
  await S.go(where === 'dungeon' ? 'dungeon:dun_root_cellar' : where); const perf = {};
  for (const m of ['classic', 'third', 'first']) {
    const at = `${where} ${m}:`, inside = where === 'shop'; perf[m] = (await S.shot(m, m === 'classic' ? null : 0.785, undefined, 0.3)).ms;
    const r = await p.evaluate(async inside => {
      const A = __ad, h = A.G.hero, [sx, sy, on] = A.project(h.x, 1, h.z), ho = A.heroObj(), out = { lens: A.rig.lens, sx, sy, on, hands: A.fp.on && A.fp.count(), hiding: A.fp.hiding };
      // the ground under three points of the picture, and back
      out.trip = 0; for (const [x, y] of [[640, 520], [420, 480], [860, 560]]) { const g = A.groundAt(x, y); if (!g) { out.trip = 99; continue; } const [bx, by] = A.project(g.x, 0, g.z); out.trip = Math.max(out.trip, Math.hypot(bx - x, by - y)); }
      // the portrait: is there a face in it?
      const c = document.querySelector('#me .portrait canvas'); if (c) { const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set(); let solid = 0; for (let i = 0; i < x.length; i += 64) { if (x[i + 3] > 200) solid++; seen.add((x[i] >> 4) + ',' + (x[i + 1] >> 4) + ',' + (x[i + 2] >> 4)); } out.face = [solid, seen.size]; }
      return out;
    }, inside);
    ok(r.lens === (inside ? 'classic' : m), at, 'lens is ' + r.lens); if (r.lens === 'first') ok(r.hands > 0, at, 'no hands'); else ok(r.on && r.sx > 200 && r.sx < 1080 && r.sy > 100 && r.sy < 700, at, `hero at ${r.sx | 0}, ${r.sy | 0}`);
    ok(r.trip < 1, at, 'ground round trip off by ' + r.trip + ' px'); ok(r.face && r.face[1] > 12, at, 'portrait blank ' + r.face);
    const t = await turnBy(160); if (inside) ok(Math.abs(t) < 1e-6, at, 'a shop turned'); else { ok(t < -0.4, at, 'Alt turned it by ' + t);
      const w = await p.evaluate(async () => { const A = __ad, h = A.G.hero; A.render(); A.freeze(false); const x = h.x, z = h.z; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' })); await new Promise(r => setTimeout(r, 450)); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW' })); A.freeze(true); const [fx, fz] = A.rig.heading, l = Math.hypot(h.x - x, h.z - z); return [l, l ? ((h.x - x) * fx + (h.z - z) * fz) / l : 0]; });
      ok(w[0] < 0.2 || w[1] > 0.6, at, `W went ${w}`); }
  }
  if (opt('perf', false)) console.log(where, JSON.stringify(perf), 'third x' + (perf.third / perf.classic).toFixed(2), 'first x' + (perf.first / perf.classic).toFixed(2));
  if (where === 'town') {
    // V, with the real key: round once
    const seen = []; for (let i = 0; i < 3; i++) { await p.keyboard.press('v'); await sleep(60); seen.push(await p.evaluate(() => { __ad.render(); return __ad.rig.mode; })); } ok(seen.join() === 'third,first,classic', 'V', seen.join());
    // the wheel: from behind into the eyes and out
    await p.evaluate(() => __ad.camMode('third', 0.785)); await p.mouse.move(640, 300); for (let i = 0; i < 12; i++) await p.mouse.wheel(0, -100); ok(await p.evaluate(() => __ad.rig.mode) === 'first', 'wheel in'); await p.mouse.wheel(0, 100); await sleep(50); ok(await p.evaluate(() => __ad.rig.mode) === 'third', 'wheel out');
  }
  if (where === 'furrowfield') for (const m of ['classic', 'third', 'first']) {
    const e = await p.evaluate(m => { const A = __ad, h = A.G.hero; A.heal(); A.G.selectTarget(null); h.autoTarget = null; let e = null, bd = 1e9; for (const o of A.G.world.ents) { if (!o.alive || o.team === h.team || o.kind !== 'monster') continue; const d = Math.hypot(o.x - h.x, o.z - h.z); if (d < bd) { bd = d; e = o; } } h.x = e.x; h.z = e.z + 6; A.camMode(m, m === 'classic' ? undefined : 0, 0.1); A.render(); const [x, y] = A.project(e.x, 0.6 * (e.scale || 1), e.z); return { id: e.id, x, y }; }, m);
    const got = () => p.evaluate(() => ({ t: __ad.G.target?.id ?? null, a: __ad.G.hero.autoTarget ?? null })); await p.mouse.move(e.x, e.y);
    await p.mouse.click(e.x, e.y); let g = await got(); ok(g.t === e.id && g.a == null, m, `left click selects: ${JSON.stringify(g)} for ${e.id}`); await p.evaluate(() => __ad.G.selectTarget(null));
    await p.mouse.click(e.x, e.y, { button: 'right' }); await sleep(30); g = await got(); ok(g.t === e.id, m, `right click attacks: ${JSON.stringify(g)} for ${e.id}`);
    if (m === 'classic') continue;
    await p.evaluate(() => { __ad.G.selectTarget(null); __ad.render(); }); const y0 = await p.evaluate(() => __ad.rig.yaw); await p.mouse.move(e.x, e.y); await p.mouse.down({ button: 'right' }); await p.mouse.move(e.x + 40, e.y); await p.mouse.move(e.x + 90, e.y); await p.mouse.up({ button: 'right' }); g = await got(); ok(g.t === null, m, 'a right drag attacked'); ok(await p.evaluate(y => Math.abs(__ad.rig.yaw - y) > 0.2, y0), m, 'a right drag did not turn');
  }
}
ok(S.bad() === 0, 'page errors', S.log.slice(0, 3).join(' | ').slice(0, 600)); console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks passed`); await S.close(); process.exit(bad ? 1 : 0);

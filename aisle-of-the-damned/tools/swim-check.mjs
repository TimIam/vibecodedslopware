// The hero swims across a river in the real game, headless (docs/SWIMMING.md): in the classic camera by a click (moveTo), in the
// third-person camera with the W key held. No page errors; wet and swimming in the middle, dry on the far bank; a bridge walked over.
//   node tools/swim-check.mjs [--out <folder for the pictures>]
import path from 'node:path'; import fs from 'node:fs';
import { open, sleep } from './cam-page.mjs';
const i = process.argv.indexOf('--out'), out = i > 0 ? process.argv[i + 1] : null; if (out) fs.mkdirSync(out, { recursive: true });
let bad = 0; const ok = (c, name, more = '') => { console.log(c ? 'ok  ' : 'FAIL', name, more); if (!c) bad++; };
const S = await open({ size: '1280x720' }), { p } = S, shot = async n => { if (out) await p.screenshot({ path: path.join(out, n + '.png') }); };
await S.go('furrowfield');
const way = await p.evaluate(() => {      // straight over a river with nothing in the way, far from the bridges
  const G = __ad.G, w = G.zone.water, walk = G.world.canWalk, solid = G.world.canStand;
  for (const rv of w.rivers) for (let i = 6; i < rv.pts.length - 6; i++) {
    const [x, z, hw] = rv.pts[i], [px, pz] = rv.pts[i - 1], l = Math.hypot(x - px, z - pz) || 1, d = hw + 3, ux = -(z - pz) / l * d, uz = (x - px) / l * d, a = [x + ux, z + uz], b = [x - ux, z - uz];
    if (Math.max(Math.abs(x), Math.abs(z)) < 560 && w.depth(x, z) > 2 && !w.bridges.some(q => Math.hypot(q.x - x, q.z - z) < 45) && walk(...a) && walk(...b) && solid.clearLine(...a, ...b)) return { a, b, bridge: w.bridges[0] };
  }
});
ok(!!way, 'a river to cross'); console.log(JSON.stringify(way));
for (const cam of ['classic', 'third']) {
  await S.go('furrowfield', way.a.join(','));
  await p.evaluate(({ cam, a, b }) => { const A = __ad, G = A.G; for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; if (G.stream) G.stream.update = () => {}; A.camMode(cam, Math.atan2(b[0] - a[0], b[1] - a[1]), 0.3); G.moveTo = null; A.freeze(false); }, { cam, ...way });
  await sleep(600);
  const far = () => p.evaluate(b => { const h = __ad.G.hero; return { d: Math.hypot(h.x - b[0], h.z - b[1]), wet: +(h.wet || 0).toFixed(2), swimming: !!h.swimming, x: +h.x.toFixed(1), z: +h.z.toFixed(1) }; }, way.b);
  if (cam === 'classic') await p.evaluate(b => { __ad.G.moveTo = { x: b[0], z: b[1] }; }, way.b); else await p.keyboard.down('w');
  let mid = null, s, t = Date.now(), best = Infinity;
  while (Date.now() - t < 60000) { s = await far(); best = Math.min(best, s.d); if (s.swimming && s.wet > 1.4 && !mid) { mid = s; await shot(cam + '-swimming'); } if (s.d < 1.6 || s.d > best + 1.5) break; await sleep(60); }
  await p.keyboard.up('w'); await sleep(400); s = await far(); await shot(cam + '-far-bank');
  ok(!!mid, cam + ': swimming in the middle', JSON.stringify(mid)); ok(s.wet < 0.3 && !s.swimming && s.d < 4, cam + ': out on the other side', JSON.stringify(s));
}
{ const b = way.bridge, at = k => [b.x + b.ux * k, b.z + b.uz * k], from = at(-(b.len / 2 + 2)), to = at(b.len / 2 + 2);
  await S.go('furrowfield', from.join(','));
  await p.evaluate(to => { const A = __ad, G = A.G; for (const e of G.world.ents) if (e.kind === 'monster') e.alive = false; A.freeze(false); G.moveTo = { x: to[0], z: to[1] }; }, to);
  let deck = false, wet = 0; const t = Date.now(); let s;
  while (Date.now() - t < 40000) { s = await p.evaluate(to => { const h = __ad.G.hero; return { d: Math.hypot(h.x - to[0], h.z - to[1]), wet: h.wet, deck: !!h.deck }; }, to); if (s.deck && !deck) { deck = true; await sleep(300); await shot('bridge'); } wet = Math.max(wet, s.wet); if (s.d < 0.6) break; await sleep(80); }
  ok(deck && wet === 0 && s.d < 1, 'over the bridge with dry feet', JSON.stringify(s)); }
ok(S.bad() === 0, 'no page errors', S.log.slice(0, 3).join(' | '));
await S.close(); console.log(bad ? bad + ' FAILED' : 'swim-check passed'); process.exit(bad ? 1 : 0);

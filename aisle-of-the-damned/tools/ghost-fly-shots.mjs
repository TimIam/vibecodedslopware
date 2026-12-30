// A ghost flying in the real game (js/fly.js, js/ghost-flight.js), as pictures and in numbers.
//   node tools/ghost-fly-shots.mjs --out <dir> [--zone millbrook_downs] [--only hover,fly,bank,top,near,enter,classic] [--gfx high]
// Dies in the zone, then flies by the real keys' way (G.input) in steps of a sixtieth, so the pictures do not depend on the machine.
// Prints the ceiling, speeds, the time of a frame on foot, low and at the ceiling, and whether the camera stays on the ghost.
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const out = path.resolve(opt('out', 'ghost-fly')), zone = opt('zone', 'millbrook_downs'), only = opt('only', 'hover,fly,bank,top,near,enter,classic').split(','); fs.mkdirSync(out, { recursive: true });
const S = await open({ size: opt('size', '1280x720'), gfx: opt('gfx', null) }), { p } = S; let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + t); };
try {
  if (zone.startsWith('dungeon:')) {      // no ghosts in there: one dies, wakes outside, alive
    await S.go(zone); const r = await p.evaluate(() => { const A = window.__ad, G = A.G; G.giveUp(null); G.deathReport = null; A.closeModals(); A.render(); return { mode: G.mode, ghost: !!G.char.ghost, flies: G.flight.on, y: A.G.hero.alive }; });
    say(!r.ghost && !r.flies && r.y, 'a death in a dungeon makes no ghost: ' + JSON.stringify(r)); await S.settle(6000); await p.screenshot({ path: path.join(out, 'after-dungeon.png') });
  } else {
    await S.go(zone);
    await p.evaluate(() => {
      const A = window.__ad, G = A.G, h = G.hero, L = G.zone.land; let at = null, best = -1;      // fall on a slope of the zone's higher ground, 60 to 140 m out
      for (let i = 0; i < 900; i++) { const q = i * 2.399, r = 60 + i * 0.09, x = Math.cos(q) * r, z = Math.sin(q) * r, y = L?.at(x, z) || 0; if (G.world.canStand(x, z) && G.world.canStand(x + 2, z) && y > best) { best = y; at = [x, z]; } }
      h.x = at[0]; h.z = at[1]; G.giveUp(null); G.deathReport = null; A.closeModals(); document.querySelector('#death')?.classList.add('hidden');
      window.go = (secs, keys = {}, yaw = null, pitch = 0.3) => { if (yaw != null) A.camMode('third', yaw, pitch); for (let i = 0, n = Math.round(secs * 60); i < n; i++) { Object.assign(G.input, { dx: 0, dz: 0, up: 0, pitch: null }, typeof keys === 'function' ? keys(i / 60) : keys); A.frame(1 / 60); } };
      window.toBody = () => { const g = G.char.ghost, d = Math.hypot(g.x - G.hero.x, g.z - G.hero.z); return [(g.x - G.hero.x) / d, (g.z - G.hero.z) / d, d]; };
      A.camMode('third', 0.6, 0.3); A.render();
    });
    await S.settle(6000);
    const shot = async n => { await S.settle(3500); await p.evaluate(() => { window.__ad.closeModals(); document.querySelector('#death')?.classList.add('hidden'); window.go(0.8, window.held || {}); }); await p.screenshot({ path: path.join(out, `${zone}-${n}.png`) }); };
    const ms = () => p.evaluate(() => { const A = window.__ad, gl = A.renderer.getContext(), px = new Uint8Array(4), ts = []; for (let i = 0; i < 24; i++) { const t = performance.now(); A.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push((performance.now() - t) / 2); } return +ts.sort((x, y) => x - y)[8].toFixed(1); });
    const info = await p.evaluate(() => { const G = window.__ad.G; return { top: +(G.flight.ceiling).toFixed(1), y: +G.flight.y.toFixed(1), speed: G.flight.speed, walk: G.hero.speed, d: Math.round(window.toBody()[2]) }; }); console.log(zone, JSON.stringify(info));
    say(Math.abs(info.speed - 2 * info.walk) < 1e-6, `flies ${info.speed} m/s, walks ${info.walk}`);
    // everything on the way: the camera on the ghost, and yaw so that it looks from behind at the way to the body
    const yaw = () => p.evaluate(() => { const [x, z] = window.toBody(); return Math.atan2(-x, -z); });
    const low = await ms();
    if (only.includes('hover')) { await p.evaluate(y => { window.go(1.5, {}, y, 0.22); }, await yaw()); await shot('hover'); }
    if (only.includes('fly')) { const y = await yaw(); await p.evaluate(y => { const [x, z] = window.toBody(); window.held = { dx: x, dz: z }; window.go(0.5, { up: 1 }, y, 0.25); window.go(1.2, window.held, y, 0.25); }, y); await shot('fly'); }
    if (only.includes('bank')) { const y = await yaw(); await p.evaluate(y => { const [x, z] = window.toBody(), turn = t => { const a = Math.min(1.3, t * 2.2), c = Math.cos(a), s = Math.sin(a); return { dx: x * c + z * s, dz: z * c - x * s }; }; window.go(0.62, turn, y - 0.6, 0.35); }, y); await p.screenshot({ path: path.join(out, `${zone}-bank.png`) }); }
    if (only.includes('top')) {
      const y = await yaw(); await p.evaluate(y => { window.held = {}; window.go(9, { up: 1 }, y, 0.3); }, y); const r = await p.evaluate(() => { const G = window.__ad.G; return { y: G.flight.y, over: G.flight.over }; }); say(info.top - r.y < 0.2, `at the ceiling: ${r.y.toFixed(1)} of ${info.top} m, ${r.over.toFixed(1)} over the ground`);
      await shot('top'); await p.evaluate(y => { window.__ad.camMode('third', y, 0.75); }, y); await shot('top-down'); await p.evaluate(() => { window.__ad.camMode('third', Math.PI / 4, 0.12); }); await shot('top-far');
      const high = await ms(); console.log(`  frame: ${low} ms by the ground, ${high} ms at the ceiling`);
      if (only.includes('classic')) { await p.evaluate(() => { window.__ad.camMode('classic'); window.held = {}; window.go(0.7, { dx: 1 }); }); await shot('top-classic'); await p.evaluate(() => { window.__ad.camMode('third', 0.6, 0.3); }); }
    }
    if (only.includes('near')) { await p.evaluate(() => { const G = window.__ad.G, [x, z, d] = window.toBody(); G.hero.x += x * Math.max(0, d - 24); G.hero.z += z * Math.max(0, d - 24); window.go(0.05); window.held = {}; const y = Math.atan2(-x, -z); G.moveTo = { x: G.char.ghost.x, z: G.char.ghost.z, range: 5, auto: true }; window.go(9, {}, y + 0.5, 0.35); }); await shot('near'); }
    if (only.includes('enter')) {
      await p.evaluate(async () => { const A = window.__ad; await A.G.interact('ghost:body'); });
      for (const [i, s] of [0.12, 0.16, 0.14, 0.1].entries()) { await p.evaluate(s => { for (let i = 0; i < Math.round(s * 60); i++) window.__ad.frame(1 / 60); }, s); await p.screenshot({ path: path.join(out, `${zone}-enter${i + 1}.png`), clip: { x: 390, y: 120, width: 500, height: 480 } }); }
      const r = await p.evaluate(() => { const G = window.__ad.G; for (let i = 0; i < 90; i++) window.__ad.frame(1 / 60); return { alive: !G.char.ghost && !G.flight.on, free: G.world.canStand(G.hero.x, G.hero.z) }; }); say(r.alive && r.free, 'alive, on the ground: ' + JSON.stringify(r)); await S.settle(2500); await p.screenshot({ path: path.join(out, `${zone}-alive.png`) });
    }
  }
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 4).join(' ')); }
if (S.bad()) { bad++; console.log('  FAIL page errors'); }
await S.close(); console.log(bad ? bad + ' failed' : 'ok'); process.exit(bad ? 1 : 0);

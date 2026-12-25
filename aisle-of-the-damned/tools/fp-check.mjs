// First person arms, in the camera's own frame: for every race, class and pose the elbow is below the wrist and on its own side, the
// forearm runs on out of the picture, the wrist is not folded, and nothing is lost on the way (js/fp-body.js, js/fp-hands.js).
//   node tools/fp-check.mjs [--race glimmerfae] [--cls butcher] [--say]
import { open } from './cam-page.mjs'; import { RACES, CLASSES, STATES, pose } from './fp-poses.mjs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const races = opt('race', RACES.join()).split(','), classes = opt('cls', CLASSES.join()).split(','), S = await open({ cls: classes[0], race: races[0] }), { p } = S; let bad = 0, n = 0, first = true, worst = { drop: 9, bend: 0, ms: 0 };
const ok = (c, name, more = '') => { n++; if (!c) { bad++; console.log('FAIL', name, more); } }; const errors = []; p.on('pageerror', e => errors.push(e.message));
await S.go('furrowfield');
for (const cls of classes) for (const race of races) {
  if (!first) { await p.evaluate(async o => { await __ad.newChar({ name: 'Cleaver', cls: o.cls, race: o.race, ruleset: 'pve' }); __ad.teleport('field', { zone: 'furrowfield' }); __ad.freeze(true); __ad.closeModals(); __ad.render(); }, { cls, race }); for (let i = 0; i < 20; i++) if (await p.evaluate(() => { __ad.render(); return !!__ad.heroObj()?.userData.char?.hips && !__ad.models.pending; })) break; else await new Promise(r => setTimeout(r, 200)); } first = false;
  for (const [name, state] of Object.entries(STATES)) {
    await p.evaluate(pose, { state });
    // the pose itself, and the way through it: a whole swing, or a second and a half of walking and breathing
    const r = await p.evaluate(({ state }) => {
      const A = __ad, o = A.heroObj(), c = o.userData.char, look = [A.rig.yaw, A.rig.pitch], out = { frames: 0, up: [], in: [], seen: [], bend: [], nan: 0, drop: 9, most: 0, hands: 0 }, asp = innerWidth / innerHeight, tan = Math.tan(37 * Math.PI / 180); let t = 0;
      const sub = (a, b) => a.map((v, i) => v - b[i]), len = v => Math.hypot(...v), swing = state.atk != null;
      for (let i = 0; i < (swing ? 40 : 45); i++) {
        c.force = swing ? { ...state, atk: Math.min(1, i / 32) } : { ...state, phase: state.phase == null ? undefined : state.phase + i * 0.3 }; const t0 = performance.now(); c.update(1 / 30, true); const t1 = performance.now(); A.fp.update(1 / 30, o, { gone: true, show: true, moving: state.speed > 0, look }); t += performance.now() - t1; out.frames++;
        for (const h of A.fp.arms) {
          const s = h.side === 'L' ? -1 : 1, d = sub(h.elbow, h.wrist), l = len(d), at = i + h.side; if (![...h.hand, ...h.wrist, ...h.elbow].every(Number.isFinite)) { out.nan++; continue; }
          out.drop = Math.min(out.drop, -d[1] / l); if (-d[1] / l < 0.25) out.up.push(at); if (h.elbow[0] * s < h.wrist[0] * s - 0.02) out.in.push(at);
          const b = Math.acos(Math.max(-1, Math.min(1, sub(h.wrist, h.hand).reduce((q, v, k) => q + v * d[k], 0) / l / len(sub(h.wrist, h.hand))))) * 180 / Math.PI; out.most = Math.max(out.most, b); if (b > 72) out.bend.push(at + ':' + b.toFixed(0));
          const e = h.elbow.map((v, k) => v + d[k] / l * 0.9); if (e[2] < 0 && -e[1] / -e[2] < tan && Math.abs(e[0]) / -e[2] < tan * asp) out.seen.push(at);      // (the far end of the sleeve)
        }
      }
      out.hands = A.fp.count(); out.ms = t / out.frames; return out;
    }, { state });
    const at = `${cls} ${race} ${name}:`; ok(!r.nan, at, r.nan + ' points are not numbers'); ok(r.hands > 0, at, 'no arms'); ok(!r.up.length, at, 'the elbow is not below the wrist: ' + r.up.slice(0, 5)); ok(!r.in.length, at, 'the elbow is inside the wrist: ' + r.in.slice(0, 5)); ok(!r.seen.length, at, 'the end of the sleeve is in the picture: ' + r.seen.slice(0, 5)); ok(!r.bend.length, at, 'the wrist is folded: ' + r.bend.slice(0, 5));
    worst.drop = Math.min(worst.drop, r.drop); worst.bend = Math.max(worst.bend, r.most); worst.ms = Math.max(worst.ms, r.ms); if (opt('say', false)) console.log(at, JSON.stringify(r));
  }
}
ok(!errors.length, 'page errors', errors.slice(0, 3).join(' | '));
console.log(`least fall of the forearm ${(Math.asin(worst.drop) * 180 / Math.PI).toFixed(0)} degrees, most bent wrist ${worst.bend.toFixed(0)}, slowest update ${worst.ms.toFixed(2)} ms`); console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} checks passed`); await S.close(); process.exit(bad ? 1 : 0);

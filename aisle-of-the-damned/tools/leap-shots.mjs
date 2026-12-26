// Pictures of a jump over the edge of a cliff (js/leap.js, js/leap-view.js), and the numbers behind them.
//   node tools/leap-shots.mjs --out <dir> [--only down,up,...] [--zone furrowfield] [--gfx high] [--fps 60]
// down: a tall cliff from above, third: the same from behind, first: through his eyes, up: a low edge, peer: another player goes down (and up), beast: a monster is pushed over, and is then put back up there at once.
// Every frame is measured: a pop in the height of the hero, the other player, a name plate or the camera, a camera inside the hill. Exit code 1 if there is one.
// While the game has no leap of its own (G.leap, js/game.js) one is made by hand here, by the same rule and the same flight.
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const out = path.resolve(opt('out', 'leap-shots')); fs.mkdirSync(out, { recursive: true }); const only = opt('only', 'down,third,first,up,upthird,peer,peerup,beast').split(','), zone = opt('zone', 'furrowfield'), fps = +opt('fps', 60);
const S = await open({ size: '1280x720', gfx: opt('gfx', null), cls: opt('cls', 'bouncer') }), { p } = S; let bad = 0, n = 0; const ok = (c, name, more = '') => { n++; if (!c) bad++; console.log(c ? 'ok' : 'FAIL', name, more); };
await S.go(zone); await p.addStyleTag({ content: 'body > *:not(#view):not(canvas):not(#labels) { opacity: 0 !important }' });
await p.evaluate(async () => {
  const A = __ad, G = A.G, { Leap, landing, CLIMB, G: grav } = await import('/aisle-of-the-damned/js/leap.js'), Jump = await import('/aisle-of-the-damned/js/jump.js');
  G.world.ents = G.world.ents.filter(e => e.team === G.hero.team); const own = 'leap' in G;
  window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 200));      // no frames but the ones made here
  window.__way = [0, 0];
  if (!own) {      // the stand-in
    const L = G.leap = new Leap(), step = G.step;
    G.step = dt => {
      const h = G.hero; if (L.live) G.input.dx = G.input.dz = 0; step(dt);
      if (!L.live && G.hop.air && (__way[0] || __way[1])) { const free = G.world.canStand, land = G.zone.land, y = land.at(h.x, h.z) + G.hop.y, to = landing(land, free, h.x, h.z, y, ...__way); if (to) { G.perch.clear(); L.start(land, h.x, h.z, y, Jump.rising(G.hop.t, G.hop.high), to, 6); L.held = G.hop.t; } return; }
      if (L.live) { G.perch.clear(); L.step(dt); h.x = L.x; h.z = L.z; h.moving = true; h.move = { x: __way[0], y: __way[1] }; h.face = Math.atan2(...__way); if (!L.down) G.hop.t = Math.min(G.hop.t, Jump.DOWN - 1e-3); else if (G.hop.live && G.hop.t < Jump.DOWN) G.hop.t = Jump.DOWN; }
    };
  }
  // a place to leap from: { x, z, dx, dz, h }, h how much lower (or higher) the other side is
  window.__spot = (lo, hi, up) => { const L = G.zone.land, free = G.world.canStand; let best = null; for (const e of L.edges) { const mx = (e.ax + e.bx) / 2, mz = (e.az + e.bz) / 2, s = up ? -1 : 1, dx = e.nx * s, dz = e.nz * s, x = mx - dx * 1.7, z = mz - dz * 1.7, X = mx + dx * 2.4, Z = mz + dz * 2.4; if (![0, 1, 2, 3].every(k => free(x - dx * k, z - dz * k) && free(X + dx * k, Z + dz * k))) continue; const h = Math.abs(L.at(mx - e.nx * 0.3, mz - e.nz * 0.3) - L.at(mx + e.nx * 0.3, mz + e.nz * 0.3)); if (h < lo || h > hi) continue; if (!landing(L, free, x, z, L.at(x, z) + 0.6, dx, dz)) continue; if (!best || h > best.h && !up) best = { x: x - dx * 1.5, z: z - dz * 1.5, dx, dz, h }; } return best; };
  window.__put = (s, mode, back = 0) => { __way = [0, 0]; G.input.dx = G.input.dz = 0; G.leap?.clear?.(); G.hop.stop(); G.perch.clear(); G.hero.x = s.x; G.hero.z = s.z; G.hero.face = Math.atan2(s.dx, s.dz); A.camMode(mode, mode === 'classic' ? undefined : Math.atan2(-s.dx, -s.dz), mode === 'third' ? 0.32 : mode === 'first' ? 0.35 : undefined); for (let i = 0; i < 12; i++) A.render(); for (let i = 0; i < 30; i++) A.frame(1 / 60); window.__s = s; window.__t = -1; };
  const inside = () => { const c = A.cam.position; return A.rig.lens !== 'classic' && c.y < A.landAt(c.x, c.z); };
  window.__go = (dt, key = 'e' + G.hero.id) => {      // one frame; returns what was drawn
    const s = __s, h = G.hero; if (key[0] === 'e') { __way = [s.dx, s.dz]; if (!G.leap?.live) { G.input.dx = s.dx; G.input.dz = s.dz; } const d = (h.x - s.x) * s.dx + (h.z - s.z) * s.dz; if (!G.hop.live && __t < 0 && d > 0.6) { G.jump(); __t = 0; } if (__t >= 0) __t += dt; if (d > 5.5) { __way = [0, 0]; G.input.dx = G.input.dz = 0; } }
    A.frame(dt); const o = A.objOf(key), c = o?.userData.char; if (!o) return null;
    const lab = A.ui.labels.get('os' + key.slice(1)) || A.ui.labels.get(key), g = A.landAt(o.position.x, o.position.z), k = A.cam.position;
    return { t: __t, x: o.position.x, z: o.position.z, g, y: g + c.lift, lift: c.lift, vy: o.userData.air?.vy || 0, fall: c.jump.fall, hop: o.userData.hop?.t ?? null, blob: +c.blob.material.opacity.toFixed(2), cy: k.y, cx: k.x, cz: k.z, inside: inside(), tag: lab ? lab._y : null };
  };
});
const strip = async (name, pics, cols, k) => { const url = await p.evaluate(async ({ pics, k, cols }) => { const im = await Promise.all(pics.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; }))), w = Math.round(im[0].width * k), h = Math.round(im[0].height * k), cv = document.createElement('canvas'); cv.width = w * cols; cv.height = h * Math.ceil(im.length / cols); const x = cv.getContext('2d'); im.forEach((i, n) => x.drawImage(i, (n % cols) * w, Math.floor(n / cols) * h, w, h)); return cv.toDataURL('image/png'); }, { pics, k, cols }); const f = path.join(out, name + '.png'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f); };
const snap = clip => p.screenshot({ timeout: 120000, clip }).then(b => b.toString('base64'));
// how rough a line of numbers is: the most its speed changes from one frame to the next, m/s
const judge = (name, R, dt, tall) => {
  let pop = 0, cam = 0, jerk = 0, was = null, v0 = null; for (const q of R) { if (was) { pop = Math.max(pop, Math.abs(q.y - was.y)); const v = Math.hypot(q.cx - was.cx, q.cy - was.cy, q.cz - was.cz); cam = Math.max(cam, v); if (v0 != null) jerk = Math.max(jerk, Math.abs(v - v0)); v0 = v; } was = q; }
  const most = (Math.sqrt(2 * 20.81 * (tall + 1.3)) + 1) * dt + 0.06; ok(pop < most, `${name}: no pop in his height`, `${pop.toFixed(3)} m in a frame at most, ${most.toFixed(3)} allowed`);
  ok(R.some(q => q.lift > 0.3) && Math.abs(R.at(-1).lift) < 0.02, `${name}: he was in the air and is down again`); ok(!R.some(q => q.inside), `${name}: the camera is never in the hill`); return { cam, jerk };
};
async function run(name, spot, mode, every, count, cols, clip, k) {
  const s = await p.evaluate(([lo, hi, up]) => __spot(lo, hi, up), spot); if (!s) return ok(false, name, 'no such cliff here'); console.log(`${name}: ${s.h.toFixed(2)} m at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  await p.evaluate(([s, m]) => __put(s, m), [s, mode]); const dt = 1 / fps, R = [], pics = [];
  for (let i = 0; i < fps * 2.6; i++) { const q = await p.evaluate(dt => __go(dt), dt); R.push(q); if (q.t >= 0 && pics.length < count && q.t >= pics.length * every) pics.push(await snap(clip)); }
  await strip(name, pics, cols, k); const j = judge(name, R, dt, s.h); ok(j.cam < (mode === 'classic' ? 0.45 : 0.75) * 60 / fps, `${name}: the camera goes smoothly`, `${j.cam.toFixed(3)} m in a frame, its speed changes by ${j.jerk.toFixed(3)} at most`);
  if (a.includes('--trace')) for (const q of R) if (q.t < 1.8) console.log(q.t.toFixed(3), 'x', ((q.x - s.x) * s.dx + (q.z - s.z) * s.dz).toFixed(2), 'g', q.g.toFixed(2), 'y', q.y.toFixed(2), 'vy', q.vy.toFixed(1), 'hop', q.hop?.toFixed(2), 'fall', q.fall.toFixed(2), 'blob', q.blob, 'cam', q.cy.toFixed(2), 'back', Math.hypot(q.cx - q.x, q.cz - q.z).toFixed(2));
}
const mid = { x: 340, y: 60, width: 600, height: 620 }, all = { x: 0, y: 0, width: 1280, height: 720 };
if (only.includes('down')) await run('down', [3, 99, false], 'classic', 0.12, 12, 4, mid, 0.6);
if (only.includes('third')) await run('third', [3, 99, false], 'third', 0.12, 12, 4, all, 0.36);
if (only.includes('first')) await run('first', [3, 99, false], 'first', 0.12, 12, 4, all, 0.36);
if (only.includes('up')) await run('up', [0.5, 1.15, true], 'classic', 0.08, 12, 4, mid, 0.6);
if (only.includes('upthird')) await run('upthird', [0.5, 1.15, true], 'third', 0.08, 12, 4, all, 0.36);
// another player, as the wire has him: where he is five times a second, and the number of his jump
for (const up of [false, true]) if (only.includes(up ? 'peerup' : 'peer')) {
  const s = await p.evaluate(up => { const s = __spot(up ? 0.5 : 3, up ? 1.15 : 99, up); if (!s) return null; const A = __ad, G = A.G, k = up ? -3.5 : 15, q = up ? 1.5 : -3.5; __put({ ...s, x: s.x + s.dx * k + s.dz * q, z: s.z + s.dz * k - s.dx * q }, 'third'); A.camMode('third', up ? Math.atan2(-s.dx, -s.dz) : Math.atan2(s.dx, s.dz), up ? 0.25 : -0.16); for (let i = 0; i < 30; i++) A.frame(1 / 60); window.__s = s; return s; }, up); if (!s) { ok(false, 'peer', 'no cliff'); continue; }
  const R = await p.evaluate(async ({ s, fps, up }) => {      // (told in real time: the wire's clock is Date.now)
    const A = __ad, G = A.G, id = 'leaper', bc = new BroadcastChannel('aotd:server:' + G.server.id), say = (d, j) => bc.postMessage({ ev: 'pos', c: id, p: { c: id, x: s.x + s.dx * d, y: 0, z: s.z + s.dz * d, f: Math.atan2(s.dx, s.dz), a: G.zoneId, n: 'Leaper', cls: 'mender', race: 'tuskling', ...(j ? { j } : {}) } }), R = [], cv = [];
    say(-1); await new Promise(r => setTimeout(r, 60)); for (let i = 0; i < 80; i++) { A.frame(1 / 60); await new Promise(r => setTimeout(r, 16)); if (i % 12 === 0) say(-1); }
    const gl = A.renderer.domElement, t0 = performance.now(); let sent = 0, last = t0;
    while (performance.now() - t0 < 2600) { await new Promise(r => setTimeout(r, 1000 / fps - 2)); const now = performance.now(), t = (now - t0) / 1000; if (t >= sent * 0.2) { sent++; say(Math.min(6, -1 + t * 6), t > 0.25 && t < 1.2 ? up ? 8 : 7 : 0); await new Promise(r => setTimeout(r, 0)); } const q = __go(Math.min(0.1, (now - last) / 1000), 'o' + id); if (q) R.push({ ...q, t, dt: (now - last) / 1000 }); last = now; if (cv.length < 12 && t > (up ? 0.2 : 0.7) + cv.length * (up ? 0.09 : 0.11)) cv.push(gl.toDataURL('image/png').split(',')[1]); }
    bc.close(); return { R, cv };
  }, { s, fps, up }); const name = up ? 'peerup' : 'peer'; await strip(name, R.cv, 4, 0.36); let pop = 0, far = 0, tag = 0; for (let i = 1; i < R.R.length; i++) { const a = R.R[i - 1], b = R.R[i], v = Math.abs(b.y - a.y) / Math.max(b.dt, 0.004); if (Math.abs(b.y - a.y) > 0.3) pop = Math.max(pop, v); far = Math.max(far, b.lift); if (a.tag != null && b.tag != null) tag = Math.max(tag, Math.abs(b.tag - a.tag) / b.dt); }
  ok(R.R.length > 60 && pop < Math.sqrt(2 * 20.81 * (s.h + 1.3)) + 4, `${name}: seen to ${up ? 'go up' : 'fall'}, never moved in height at once`, `${R.R.length} frames, ${pop.toFixed(1)} m/s at most, ${far.toFixed(2)} m off the ground, his name ${tag.toFixed(0)} px/s, ${s.h.toFixed(2)} m`); ok(Math.abs(R.R.at(-1).lift) < 0.02, `${name}: down again`);
}
if (only.includes('beast')) {
  const r = await p.evaluate(async () => {
    const A = __ad, G = A.G, s = __spot(3, 99, false), at = d => [s.x + s.dx * d, s.z + s.dz * d], F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js'), e = F.makeMonster(G.world, W.creature(G.zone.camps[0].members[0].def), { x: at(0)[0], z: at(0)[1], level: 5 }); e.puppet = true; if (!G.world.ents.includes(e)) G.world.ents.push(e);
    __put({ ...s, x: at(10)[0], z: at(10)[1] }, 'classic'); const key = 'e' + e.id, y = []; for (let i = 0; i < 200 && !A.objOf(key)?.userData.blob; i++) { A.frame(1 / 60); await new Promise(r => setTimeout(r, 30)); }
    const read = () => { const o = A.objOf(key); return A.landAt(o.position.x, o.position.z) + (o.userData.over || 0); }; for (let i = 0; i < 110; i++) { [e.x, e.z] = at(Math.min(6, i * 0.1)); A.frame(1 / 60); y.push(read()); }
    [e.x, e.z] = at(0); const back = []; for (let i = 0; i < 30; i++) { A.frame(1 / 60); back.push(A.objOf(key).userData.over || 0); } return { h: s.h, pop: Math.max(...y.slice(1).map((v, i) => Math.abs(v - y[i]))), from: y[0], to: y.at(-1), back: Math.max(...back.map(Math.abs)) };
  }).catch(e => ({ error: String(e).slice(0, 300) })); ok(r.pop < 0.45 && r.from - r.to > 3 && r.back === 0, 'beast: falls, and put back up there it does not', JSON.stringify(r));
}
bad += S.bad(); console.log(`${n} checks, ${bad ? bad + ' problems' : 'all good'}`); await S.close(); process.exit(bad ? 1 : 0);

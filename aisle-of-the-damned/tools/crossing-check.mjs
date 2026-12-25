// Walks over borders in the real game, in Chrome, and says how long each change took. With --shots it also saves a strip of
// pictures of each (docs/shots/crossing/).   node tools/crossing-check.mjs [--shots] [--only=a>b,c>d] [--gfx=high] [--cold]
//   swap: ms of script at the change; picture: ms from the last picture of the old zone to the first of the new;
//   gap: the longest time between two frames within 2 s of it; before: the same while the next zone was got ready
// (&nolog, as players have it: main.js checkShaderErrors)
// --cold: walk straight from ten metres off, with nothing ready.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { open, sleep } from './cam-page.mjs';
const arg = k => process.argv.find(a => a.startsWith('--' + k))?.split('=').slice(1).join('=') ?? null, has = k => process.argv.includes('--' + k);
const out = arg('out') || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/shots/crossing'), shots = has('shots'), cold = has('cold'), DAY = 0.3, NIGHT = 0.8;
//        from, to, camera, time of day, how: run (the forward key), click, keys (W held down)
const ALL = [['furrowfield', 'millbrook_downs', 'classic', DAY, 'run'], ['millbrook_downs', 'middling_wood', 'third', DAY, 'keys'], ['middling_wood', 'town', 'classic', DAY, 'run'], ['town', 'middling_wood', 'classic', DAY, 'click'],
  ['middling_wood', 'town', 'third', NIGHT, 'keys'], ['town', 'middling_wood', 'third', NIGHT, 'keys'], ['middling_wood', 'puffcap_thicket', 'classic', NIGHT, 'run'], ['puffcap_thicket', 'gillshade_glen', 'first', DAY, 'keys'], ['gillshade_glen', 'puffcap_thicket', 'classic', DAY, 'click']];
const only = arg('only')?.split(','), list = ALL.filter(r => !only || only.includes(r[0] + '>' + r[1] + (only.some(o => o.includes(':')) ? ':' + r[2] : '')));
const S = await open({ size: '1280x720', level: 12, gfx: arg('gfx') || 'high', cls: 'wrangler', query: '&nolog' }), { p } = S; if (shots) fs.mkdirSync(out, { recursive: true });
await p.evaluate(() => { const A = __ad; setInterval(() => { for (const e of A.G.world?.ents || []) if (e.kind === 'monster') e.aggroR = 0.01; if (A.G.hero) A.G.hero.hp = A.G.hero.maxHp; }, 100); });
const cdp = await p.context().newCDPSession(p); let frames = [], bad = 0;
cdp.on('Page.screencastFrame', f => { frames.push({ t: f.metadata.timestamp, data: f.data }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
for (const [from, to, cam, clock, how] of list) {
  if (await p.evaluate(() => __ad.G.mode === 'town' ? 'town' : __ad.G.zoneId) !== from) await S.go(from);
  const prep = await p.evaluate(async ({ from, to, cam, clock, cold }) => {
    const A = __ad, G = A.G, R = await import("/aisle-of-the-damned/js/crossing.js"), SC = await import("/aisle-of-the-damned/js/scenery.js"), r = R.roadPoint(from, to), h = G.hero, k = cold ? 10 : 24; A.freeze(false); A.closeModals(); G.moveTo = null;
    h.x = r.x - r.out[0] * k; h.z = r.z - r.out[1] * k; h.face = Math.atan2(...r.out); A.env.S.time = (clock - 0.16 /* scenery.js DAY_START */) * SC.DAY_LENGTH; if (A.env.clock !== -1) A.env.setClock(null); A.camMode(cam, cam === 'classic' ? undefined : h.face + Math.PI);
    const pet = () => G.pet(); if (!pet()) G.cast(0, true);
    if (cold) return null;
    const t0 = performance.now(); let last = t0, gap = 0, over = 0; while (performance.now() - t0 < 40000) { await new Promise(requestAnimationFrame); const t = performance.now(); if (t - t0 > 1500) { gap = Math.max(gap, t - last); if (t - last > 50) over++; } last = t; if (A.crossing.ready && t - t0 > 5000) break; }
    return { ready: A.crossing.ready, s: +((performance.now() - t0) / 1000).toFixed(1), gap: Math.round(gap), over50: over };
  }, { from, to, cam, clock, cold });
  frames = []; if (shots) await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, everyNthFrame: 1 });
  await p.evaluate(({ from, to, how }) => {
    const A = __ad, G = A.G, w = G.world, log = window.__walk = { t: [], at: 0, wall: 0, done: false }; let end = Infinity;
    const f = () => { const t = performance.now(); log.t.push(t); if (!log.at && G.world !== w) { log.at = t; log.wall = Date.now() / 1000; end = t + 2600; } if (t < end) requestAnimationFrame(f); else log.done = true; }; requestAnimationFrame(f);
    if (how === 'run') A.forward.toggle(); else if (how === 'click') { const e = G.interactables().find(i => i.kind === 'gate' || (i.kind === 'exit' && i.to === to)); G.moveTo = { x: e.x, z: e.z, range: 0.3 }; if (G.mode !== 'town') { const l = Math.hypot(e.x, e.z); G.moveTo.x += e.x / l * 3; G.moveTo.z += e.z / l * 3; } else G.moveTo.z += 3; }
  }, { from, to, how });
  if (how === 'keys') await p.keyboard.down('w');
  await p.waitForFunction(() => window.__walk.done, null, { timeout: 60000 }).catch(() => {}); if (how === 'keys') await p.keyboard.up('w'); if (shots) await cdp.send('Page.stopScreencast');
  const r = await p.evaluate(() => { const L = window.__walk, G = __ad.G, i = L.t.findIndex(t => t >= L.at), g = L.t.slice(1).map((t, k) => t - L.t[k]), s = __ad.crossing.stats; __ad.forward.stop?.(); return { at: G.mode === 'town' ? 'town' : G.zoneId, wall: L.wall, swap: Math.round(s.swap), picture: Math.round(s.shown), prepared: s.prepared, gap: Math.round(Math.max(...g.slice(Math.max(0, i - 2)))), over50: g.slice(Math.max(0, i - 2)).filter(x => x > 50).map(Math.round), walked: +Math.hypot(G.hero.x - G.crossing.last?.x, G.hero.z - G.crossing.last?.z).toFixed(1), pet: !!G.pet() }; });
  const ok = r.at === to && (cold || r.pet); if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'FAIL', from, '->', to, cam, how, JSON.stringify({ ...r, wall: undefined, prep }));
  if (shots && frames.length) {
    // (time 0: the first picture after the change)
    const want = [-1.2, -0.3, -0.05, 0.05, 0.15, 0.3, 0.55, 1, 2.2], pick = want.map(w => frames.reduce((a, b) => Math.abs(b.t - r.wall - w) < Math.abs(a.t - r.wall - w) ? b : a)), name = `${from}-${to}-${cam}${clock === NIGHT ? '-night' : ''}`;
    const url = await p.evaluate(async ({ pick, want }) => { const c = document.createElement('canvas'); c.width = 640 * 3; c.height = 360 * 3; const g = c.getContext('2d'); g.font = '15px sans-serif'; for (let i = 0; i < pick.length; i++) { const m = new Image(); m.src = 'data:image/jpeg;base64,' + pick[i]; await m.decode(); const x = i % 3 * 640, y = (i / 3 | 0) * 360; g.drawImage(m, x, y, 640, 360); g.fillStyle = '#000a'; g.fillRect(x, y, 66, 22); g.fillStyle = '#fff'; g.fillText(want[i].toFixed(2) + ' s', x + 6, y + 16); } return c.toDataURL('image/jpeg', 0.92); }, { pick: pick.map(f => f.data), want });
    fs.writeFileSync(path.join(out, name + '.jpg'), Buffer.from(url.split(',')[1], 'base64')); for (const i of [2, 4, 7]) fs.writeFileSync(path.join(out, `${name}-${i}.jpg`), Buffer.from(pick[i].data, 'base64'));
  }
  await sleep(300);
}
console.log(bad ? bad + ' failed' : 'all crossed', '| page errors', S.bad()); await S.close(); process.exit(bad || S.bad() ? 1 : 0);

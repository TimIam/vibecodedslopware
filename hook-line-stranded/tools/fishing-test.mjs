// Plays the real game with real input: cast, wait, strike, fight, land, keep; then snaps a line, slips a hook, cancels.
//   node hook-line-stranded/tools/fishing-test.mjs [--shots]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core'; import { withSlot } from './slot.mjs';
const game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.resolve(game, '..'), shots = process.argv.includes('--shots');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, s) => { let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (p.startsWith(root) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); if (!p.startsWith(root) || !fs.existsSync(p)) return s.writeHead(404).end(); s.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(s); });
let bad = 0; const check = (name, ok, extra = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, extra); if (!ok) bad++; };
await withSlot(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const br = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const kill = setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, 280e3);
  try {
    const page = await br.newPage({ viewport: { width: shots ? 1280 : 480, height: shots ? 720 : 270 } }), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && !/404|Failed to load/.test(m.text()) && errs.push(m.text()));
    await page.goto(`http://127.0.0.1:${srv.address().port}/hook-line-stranded/?autostart&nosave&manual&island=castaway`);
    await page.waitForFunction(() => window.__hls?.ready, null, { timeout: 90e3 });
    const snap = async n => { if (shots) await page.screenshot({ path: path.join(game, 'docs/shots', `fishing-${n}.png`) }); };
    await page.evaluate(() => {
      const c = window.__hls, log = window.__log = [], I = c.input;
      for (const e of ['cast', 'splash', 'nibble', 'bite', 'hooked', 'jump', 'lost', 'landed']) c.events.on('fishing:' + e, d => log.push([e, d?.reason || d?.catch?.id || '']));
      // the end of the dock, facing the sea
      const d = [...c.world.current.decks].sort((a, b) => (b.z + b.l / 2) - (a.z + a.l / 2))[0]; c.player.teleport(d.x, d.z + d.l / 2 - 0.6, Math.PI); c.step(30);
      const F = () => c.fishing.debug;
      window.H = {
        until(fn, max = 60, each) { let n = 0; while (!fn() && n++ < max * 60) { each?.(); c.step(1); } return n / 60; },
        charge(n = 55) { I.setMouse(0, true); c.step(n); }, release() { I.setMouse(0, false); c.step(1); },
        click() { I.setMouse(0, true); c.step(1); I.setMouse(0, false); c.step(1); },
        // plays the fight the way the hints say to
        play() { const f = F().fight; if (!f) return I.setMouse(0, false); const ease = f.phase === 'jump' || (f.phase === 'run' && f.load > 0.33) || f.tension > 0.84; I.setMouse(0, !ease); I.setKey('KeyA', f.dir > 0); I.setKey('KeyD', f.dir < 0); },
        off() { I.setMouse(0, false); I.setKey('KeyA', false); I.setKey('KeyD', false); },
      };
    });
    const st = () => page.evaluate(() => ({ s: __hls.fishing.debug.state, hud: { ...__hls.fishing.hud }, mode: __hls.mode, log: __log.map(x => x.join(':')), cooler: __hls.state.data.cooler.length, stats: __hls.state.data.stats }));
    // 1. the whole loop with a click-only player
    await page.evaluate(() => { H.charge(58); }); let s = await st(); check('charging', s.s === 'charging' && s.hud.power > 0.8, `power ${s.hud.power.toFixed(2)} ${s.hud.distance.toFixed(1)} m`); await snap('charge');
    await page.evaluate(() => { H.release(); __hls.step(20); }); s = await st(); check('flying in fish mode', s.s === 'flying' && s.mode === 'fish'); await snap('cast');
    await page.evaluate(() => H.until(() => __hls.fishing.debug.state !== 'flying', 5)); s = await st(); check('lands in the water', s.s === 'waiting' && s.log.some(l => l.startsWith('splash'))); await page.evaluate(() => __hls.step(90)); await snap('wait');
    const w = await page.evaluate(() => H.until(() => ['bite', 'nibble'].includes(__hls.fishing.debug.state), 40)); await snap('nibble');
    await page.evaluate(() => H.until(() => __hls.fishing.debug.state === 'bite', 20)); s = await st(); check('bite', s.s === 'bite', `after ${w.toFixed(1)} s`); await snap('bite');
    await page.evaluate(() => { __hls.step(8); H.click(); }); s = await st(); check('hooked', s.s === 'fight', s.log.at(-1) + (s.hud.perfect ? ' perfect' : ''));
    const ft = await page.evaluate(() => { const t = H.until(() => __hls.fishing.debug.state !== 'fight', 150, H.play); H.off(); return t; }); s = await st(); check('landed', s.s === 'landed' && s.mode === 'catch', `fight ${ft.toFixed(1)} s`);
    await page.evaluate(() => __hls.step(120)); s = await st(); check('fishing:landed emitted', s.log.some(l => l.startsWith('landed'))); await snap('landed');
    await page.evaluate(() => { __hls.events.emit('catch:resolve', { action: 'keep' }); __hls.step(40); }); s = await st(); check('kept, walking again', s.cooler === 1 && s.mode === 'walk' && s.s === 'idle', `cooler ${s.cooler}`);
    // 2. brute force snaps the line
    let r = await page.evaluate(() => { __hls.fishing.debug.hook('triggerfish', 0.6); __hls.input.setMouse(0, true); const t = H.until(() => __hls.fishing.debug.state !== 'fight', 60); H.off(); return [t, __log.at(-1).join(':')]; }); check('holding the reel snaps it', r[1] === 'lost:snapped', r.join(' ')); await snap('snapped');
    await page.evaluate(() => __hls.step(90)); s = await st(); check('back to walking', s.mode === 'walk' && s.s === 'idle');
    // 3. never reeling lets the hook slip
    r = await page.evaluate(() => { __hls.fishing.debug.hook('yellowtail_snapper', 0.4); const t = H.until(() => __hls.fishing.debug.state !== 'fight', 120); return [t, __log.at(-1).join(':')]; }); check('slack slips the hook', r[1] === 'lost:slipped', r.join(' ')); await page.evaluate(() => __hls.step(90));
    // 4. too early spooks, too late misses, Q reels in
    r = await page.evaluate(() => { let tries = 0; do { H.charge(40); H.release(); H.until(() => ['nibble', 'bite'].includes(__hls.fishing.debug.state), 40); if (__hls.fishing.debug.state === 'nibble') break; H.until(() => __hls.fishing.debug.state === 'waiting', 10); __hls.input.setKey('KeyQ', true); __hls.step(2); __hls.input.setKey('KeyQ', false); __hls.step(60); } while (++tries < 6); H.click(); return __log.filter(l => l[0] === 'lost').at(-1).join(':'); }); check('clicking on a nibble spooks it', r === 'lost:spooked', r);
    r = await page.evaluate(() => { H.until(() => __hls.fishing.debug.state === 'bite', 60); H.until(() => __hls.fishing.debug.state !== 'bite', 5); return __log.at(-1).join(':'); }); check('sleeping through a bite misses it', r === 'lost:missed', r);
    r = await page.evaluate(() => { __hls.input.setKey('KeyQ', true); __hls.step(1); __hls.input.setKey('KeyQ', false); __hls.step(50); return [__hls.mode, __hls.fishing.debug.state]; }); check('Q reels in', r.join() === 'walk,idle', r.join());
    // 5. a jumper in the air, junk, release, salvage target
    r = await page.evaluate(() => { __hls.state.data.owned.push('carbon', 'baitcaster'); __hls.state.equip('carbon'); __hls.state.equip('baitcaster'); let top = -9, n = 0; for (let k = 0; k < 6 && top < 0.4; k++) { __hls.fishing.debug.hook('tarpon', 0.3); H.until(() => { const h = __hls.fishing.debug.hooked; if (h) top = Math.max(top, h.pos.y); const f = __hls.fishing.debug.fight; return !f || (f.phase === 'jump' && Math.abs(f.phaseT / f.jumpLen - 0.5) < 0.05); }, 90, H.play); n++; } return top; }); check('the tarpon really leaves the water', r > 0.4, `top ${r.toFixed(2)} m`); await snap('jump');
    await page.evaluate(() => { H.off(); __hls.step(20); }); await snap('fight'); await page.evaluate(() => { __hls.fishing.cancel(); __hls.step(5); });
    for (const id of ['boot', 'barracuda', 'sardine']) { await page.evaluate(i => { __hls.fishing.debug.force(i); __hls.step(110); }, id); s = await st(); check('force ' + id, s.s === 'landed' && s.log.at(-1) === 'landed:' + id, s.log.at(-1)); await snap('catch-' + id); await page.evaluate(() => { __hls.events.emit('catch:resolve', { action: 'release' }); __hls.step(46); }); if (id === 'barracuda') await snap('release'); await page.evaluate(() => __hls.step(50)); }
    s = await st(); check('released, cooler unchanged', s.cooler === 1 && s.mode === 'walk');
    r = await page.evaluate(() => { const c = __hls, p = c.player.pos.clone(); p.z += 12; p.y = 0; let got = 0; c.events.emit('fishing:target', { id: 't1', pos: p, radius: 50, onReel() { got++; } }); H.charge(45); H.release(); H.until(() => c.fishing.debug.state === 'haul', 4); c.input.setMouse(0, true); H.until(() => got, 20); H.off(); c.step(60); return [got, c.mode]; }); check('salvage target hauled in', r.join() === '1,walk', r.join());
    // 6. menu mid-wait, then resume; travel resets
    r = await page.evaluate(() => { const c = __hls; H.charge(45); H.release(); c.step(120); c.setMode('menu'); c.step(120); const s1 = c.fishing.debug.state; c.setMode('fish'); c.step(5); return [s1, c.fishing.debug.state]; }); check('a menu pauses the wait', r[0] === r[1], r.join());
    await page.evaluate(async () => { await __hls.world.load('castaway'); __hls.world.spawn(); __hls.setMode('walk'); __hls.step(5); }); s = await st(); check('travel resets', s.s === 'idle');
    const ce = await page.evaluate(() => __hls.errors.map(e => e.slice(0, 400))); check('no errors', !ce.length && !errs.length, [...new Set([...ce, ...errs])].join('\n').slice(0, 1500));
  } finally { clearTimeout(kill); await br.close(); srv.close(); }
});
console.log(bad ? `${bad} FAILED` : 'all good'); process.exitCode = bad ? 1 : 0;

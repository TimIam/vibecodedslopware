#!/usr/bin/env node
// Performance numbers for The Endgame is 3D: every level at its busiest realistic moment (a 40-man raid on the
// boss, called adds, fires, the level's own props and critters), measured in the page over a few hundred frames.
//
//   PORT=3169 node tools/dev.mjs                       (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/perf.mjs [--port 3169] [--only 1,6,7] [--frames 300] [--q high|low|0..4]
//                                         [--out <dir>] [--json <file>] [--load]
//
// Per level: draw calls and triangles of a frame (all passes) and of its shadow pass alone, skinned meshes on show,
// instanced batches, the median ms of each part of the renderer's own sync code (R.prof), GLB bytes fetched on
// entry. --load measures what a first visit downloads instead (boot, then each level entered in turn).
// Headless Chrome draws with SwiftShader, so the *draw* ms here is a software rasteriser's: compare counts and the
// sync ms (this machine's CPU), not the frame rate.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const port = opt('port', process.env.PORT || 3169);
const only = opt('only', null) ? String(opt('only')).split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7, 8];
const FRAMES = Number(opt('frames', 300));
const q = opt('q', null);
const out = opt('out', null), jsonFile = opt('json', null);
if (out) fs.mkdirSync(out, { recursive: true });
const url = `http://localhost:${port}/${opt('path', 'the-endgame-is-3d')}/${q ? '?q=' + q : ''}`;   // (--path: another copy of the page, to compare)

// --gpu: this machine's real GPU (ANGLE on D3D11) instead of SwiftShader; --live <level> then measures real frames
const GPU = !!opt('gpu', false);
const browser = await chromium.launch({
  channel: 'chrome', headless: !opt('headed', false),
  args: GPU ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync']
    : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'],
});
const rows = [];
const errors = [];
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: Number(opt('w', 1280)), height: Number(opt('h', 720)) }, deviceScaleFactor: Number(opt('dpr', 1)) });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message || e).slice(0, 400)));
  page.on('console', m => { if (m.type() === 'error' && !/GPU stall/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  const net = [];
  page.on('response', async r => {
    const u = r.url();
    if (!/\.(glb|js|json|html|css|png|woff2?|ogg|mp3|wav)(\?|$)/.test(u)) return;
    let n = 0; try { n = (await r.body()).length; } catch {}
    net.push({ u: u.replace(/^https?:\/\/[^/]+/, ''), n });
  });
  return { page, net, ctx };
};

try {
  if (opt('load', false)) {
    // ---- what a first visit downloads: boot to the title, New Game (level 1), then each level entered in turn
    const { page, net } = await open();
    const mark = () => net.length;
    const sum = (from, re) => net.slice(from).filter(x => re.test(x.u)).reduce((a, x) => a + x.n, 0);
    const names = (from, re) => net.slice(from).filter(x => re.test(x.u)).map(x => x.u.split('/').pop());
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    const load = { boot: { glb: sum(0, /\.glb/), js: sum(0, /\.js/), other: sum(0, /\.(json|html|css|png|woff2?)/), audio: sum(0, /\.(ogg|mp3|wav)/), files: names(0, /\.glb/) } };
    // the title, left alone for a while (attract mode plays): what arrives behind it
    let m = mark();
    await page.waitForTimeout(Number(opt('idle', 12000)));
    load.title = { glb: sum(m, /\.glb/), files: names(m, /\.glb/) };
    m = mark();
    await page.evaluate(async () => { const B = window.__bh3; B.newRun(); for (let i = 0; i < 200 && B.waiting; i++) await new Promise(r => setTimeout(r, 50)); });
    load.level1 = { glb: sum(m, /\.glb/), files: names(m, /\.glb/) };
    load.levels = {};
    for (let n = 2; n <= 8; n++) {
      // the Hoard is open (the next level's files start to come), then the level is entered
      m = mark();
      const r = await page.evaluate(async n => {
        const B = window.__bh3;
        const t0 = performance.now();
        B.R.preloadLevel?.(B.R.levelIdOf?.(n));
        await B.jump(n);
        for (let i = 0; i < 400 && B.waiting; i++) await new Promise(r => setTimeout(r, 50));
        return { id: B.g.map.level.id, ms: Math.round(performance.now() - t0) };
      }, n);
      await page.waitForTimeout(700);   // (the bodies of the last responses are still being read)
      load.levels[n + ' ' + r.id] = { glb: sum(m, /\.glb/), files: names(m, /\.glb/), ms: r.ms };
    }
    console.log(JSON.stringify(load, null, 1));
    if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(load, null, 1));
  } else if (opt('break', false)) {
    // ---- where one level's draws and triangles go (--break <level> [--tier n]): by kind of thing, in the camera's
    // view (three's own frustum test, redone here) and as shadow casters
    const n = Number(opt('break')) || 1;
    const { page } = await open();
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    const r = await page.evaluate(async ([n, tier]) => {
      const B = window.__bh3, R = B.R, W = await B.world(), T = W.TEST, THREE = await import('three');
      B.newRun(); B.start(W.createGame(20261208, B.g.look)); B.freeze(true);
      if (n > 1) await B.jump(n);
      for (let i = 0; i < 400 && B.waiting; i++) await new Promise(r => setTimeout(r, 50));
      for (let i = 0; i < (n === 1 ? 100 : 500); i++) { B.g.boss.hp = B.g.boss.maxhp; B.tick({ ax: B.g.map.scroll === 'y' ? 0 : 1, ay: B.g.map.scroll === 'y' ? -1 : 0 }); }
      T.spawnRaid(B.g, 40, true);
      for (let i = 0; i < 700; i++) { B.g.boss.hp = B.g.boss.maxhp; B.tick({}); if (B.g.units.filter(u => !u.dead && Math.hypot(u.x - B.g.boss.x, u.y - B.g.boss.y) < 80).length > 20) break; }
      if (tier != null && R.setQuality) R.setQuality(tier);
      B.shot(); B.shot(); const st = B.shot();
      const cam = R.camera, fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const by = {};
      const walk = (o, vis, path) => {
        vis = vis && o.visible; if (!vis) return;
        if (o.isMesh || o.isPoints) {
          const g = o.geometry, tri = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
          let inView = o.layers.test(cam.layers);
          if (inView && o.frustumCulled) { if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); inView = fr.intersectsSphere(o.boundingSphere.clone().applyMatrix4(o.matrixWorld)); } else inView = fr.intersectsObject(o); }
          const top = path[3] || path[2] || '';
          const kind = o.isSkinnedMesh ? (o.userData.outline ? 'skinned outline' : 'skinned body') : o.isInstancedMesh ? (path.some(p => /^chunk/.test(p)) ? 'level scenery (instanced)' : /^bodies:/.test(o.name) ? 'frozen bodies' : /^batch:/.test(o.name) ? 'props (world3d batches)' : 'other instanced') : o.isPoints ? 'points (fx, glow)' : 'other meshes';
          const e = by[kind] ||= { draws: 0, tris: 0, culled: 0, casters: 0 };
          if (inView && (!o.isInstancedMesh || o.count)) { e.draws++; e.tris += Math.round(tri); } else e.culled++;
          if (o.castShadow && (!o.isInstancedMesh || o.count)) e.casters++;
        }
        for (const c of o.children) walk(c, vis, [...path, o.name || o.type]);
      };
      walk(R.scene, true, []);
      return { level: B.g.map.level.id, calls: st.calls, tris: st.tris, units: B.g.units.filter(u => !u.gone).length, corpses: B.g.corpses.length, by };
    }, [n, opt('tier', null) != null ? Number(opt('tier')) : null]);
    console.log(JSON.stringify({ level: r.level, calls: r.calls, tris: r.tris, units: r.units, corpses: r.corpses }));
    for (const [k, v] of Object.entries(r.by).sort((a, b) => b[1].draws - a[1].draws)) console.log(k.padEnd(28), 'draws', String(v.draws).padStart(4), ' tris', String(v.tris).padStart(8), ' out of view', String(v.culled).padStart(4), ' shadow casters', v.casters);
  } else if (opt('live', false)) {
    // ---- real frames (--gpu): the busy moment of one level played live at every tier, frames counted over 3 s each
    // (vsync off, so the number is what the machine can do, not the screen's rate). --throttle n slows the CPU n times.
    const n = Number(opt('live')) || 1;
    const { page, ctx } = await open();
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    const gl = await page.evaluate(async n => {
      const B = window.__bh3, R = B.R, W = await B.world(), T = W.TEST;
      B.newRun(); B.start(W.createGame(20261208, B.g.look)); B.freeze(true);
      if (n > 1) await B.jump(n);
      for (let i = 0; i < 400 && B.waiting; i++) await new Promise(r => setTimeout(r, 50));
      for (let i = 0; i < (n === 1 ? 100 : 500); i++) { B.g.boss.hp = B.g.boss.maxhp; B.tick({ ax: B.g.map.scroll === 'y' ? 0 : 1, ay: B.g.map.scroll === 'y' ? -1 : 0 }); }
      T.spawnRaid(B.g, 40, true);
      for (let i = 0; i < 700; i++) { B.g.boss.hp = B.g.boss.maxhp; B.tick({}); if (B.g.units.filter(u => !u.dead && Math.hypot(u.x - B.g.boss.x, u.y - B.g.boss.y) < 80).length > 20) break; }
      B.shot();
      return R.glInfo;
    }, n);
    console.log('GL:', gl);
    const thr = Number(opt('throttle', 1));
    if (thr > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr }); }
    const live = [];
    for (const t of [4, 3, 2, 1, 0]) {
      const r = await page.evaluate(t => new Promise(res => {
        const B = window.__bh3, R = B.R;
        R.setQuality(t); B.freeze(false);
        let nf = 0, worst = 0, prev = performance.now(); const t0 = prev, ms = [];
        const P = R.prof = {};
        const sync = [], draw = [];
        (function f() {
          const now = performance.now(); nf++; ms.push(now - prev); worst = Math.max(worst, now - prev); prev = now;
          B.g.boss.hp = B.g.boss.maxhp; for (const u of B.g.units) if (!u.dead) u.hp = u.maxhp;
          if (P.sync != null) { sync.push(P.sync); draw.push(P.draw); }
          if (now - t0 < 3000) requestAnimationFrame(f);
          else { R.prof = null; B.freeze(true); ms.sort((a, b) => a - b); sync.sort((a, b) => a - b); draw.sort((a, b) => a - b); const st = B.stats(), q = R.qualityInfo();
            res({ tier: t, name: q.name, fps: +(nf / ((now - t0) / 1000)).toFixed(1), medMs: +ms[ms.length >> 1].toFixed(2), p95Ms: +ms[Math.floor(ms.length * 0.95)].toFixed(2), syncMs: +(sync[sync.length >> 1] || 0).toFixed(2), drawMs: +(draw[draw.length >> 1] || 0).toFixed(2), calls: st.calls, tris: st.tris, buffer: R.renderer.domElement.width + 'x' + R.renderer.domElement.height, units: B.g.units.filter(u => !u.gone).length }); }
        })();
      }), t);
      live.push(r); console.log(JSON.stringify(r));
    }
    if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify({ gl, throttle: thr, live }, null, 1));
  } else if (opt('tiers', false)) {
    // ---- every quality tier on one busy level (--tiers <level>): what each one draws; then the governor driven
    // through the real renderer with made-up frame times (R.feedFrame)
    const n = Number(opt('tiers')) || 1;
    const { page } = await open();
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    const res = await page.evaluate(async n => {
      const B = window.__bh3, R = B.R, T = (await B.world()).TEST;
      B.newRun(); B.freeze(true);
      if (n > 1) await B.jump(n);
      T.spawnRaid(B.g, 40, true);
      for (let i = 0; i < 500; i++) { B.g.boss.hp = B.g.boss.maxhp; B.tick({}); }
      const rows = [];
      const grass = () => { let k = 0; R.scene.traverse(o => { if (o.isInstancedMesh && o.userData.full && o.parent?.parent?.visible !== false) k += o.count; }); return k; };
      for (let t = R.tiers.length - 1; t >= 0; t--) {
        const q = R.setQuality(t);
        B.shot(); B.shot(); const a = B.shot(), b = B.shot();
        const cv = R.renderer.domElement;
        let outlines = 0, shadows = 0;
        const cam = R.camera;
        const walk = (o, vis) => { vis = vis && o.visible; if (!vis) return; if (o.isSkinnedMesh) { if (o.userData.outline) { if (o.layers.test(cam.layers)) outlines++; } else if (o.castShadow) shadows++; } for (const c of o.children) walk(c, vis); };
        walk(R.scene, true);
        rows.push({ tier: t, name: q.name, pixelRatio: q.pixelRatio, buffer: cv.width + 'x' + cv.height, shadowMap: q.shadowMap, shadowEvery: q.shadowEvery, calls: [a.calls, b.calls], tris: [a.tris, b.tris], grass: grass(), skinnedOutlines: outlines, skinnedCasters: shadows, units: B.g.units.filter(u => !u.gone).length });
      }
      // the governor through the renderer: a pretend GPU that makes its frames only at tier 1 and below
      R.setQuality('auto'); R.setQuality(4); R.setQuality('auto');
      const trace = [];
      let t = 0;
      const feed = (sec, cost) => { const end = t + sec * 1000; while (t < end) { const ms = cost(R.qualityInfo().tier); t += ms; const to = R.feedFrame(ms); if (to != null) trace.push([+(t / 1000).toFixed(1), to, R.renderer.getPixelRatio(), R.qualityInfo().shadowMap]); } };
      feed(40, tier => tier >= 2 ? 26 : 16.7);
      const settled = R.qualityInfo().tier;
      feed(200, () => 8.3);
      const back = R.qualityInfo().tier;
      B.shot();
      return { rows, trace, settled, back, info: R.qualityInfo() };
    }, n);
    for (const r of res.rows) console.log(JSON.stringify(r));
    console.log('governor: settled at', res.settled, 'then back to', res.back, JSON.stringify(res.trace));
    if (out) for (const t of [4, 2, 1, 0]) {
      await page.evaluate(t => { const B = window.__bh3; B.R.setQuality(t); for (let i = 0; i < 3; i++) B.shot(); }, t);
      await page.screenshot({ path: path.join(out, `tier${t}-L${n}.png`), timeout: 120000 }).catch(() => console.log('(no picture)'));
    }
    if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(res, null, 1));
  } else {
    for (const n of only) {
      const { page, net, ctx } = await open();
      await page.goto(url, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
      await page.evaluate(() => window.__bh3.assetsReady);
      const row = await page.evaluate(async ([n, FRAMES]) => {
        const B = window.__bh3, R = B.R, WORLD = await B.world(), T = WORLD.TEST;
        // (the same game every time: the rules are deterministic from the seed, and the renderer never writes to
        // g, so two builds of the renderer are measured on exactly the same fight)
        B.newRun(); B.start(WORLD.createGame(20261208, B.g.look)); B.freeze(true);
        if (n > 1) await B.jump(n);
        for (let i = 0; i < 400 && B.waiting; i++) await new Promise(r => setTimeout(r, 50));
        const g = () => B.g;
        const alive = () => g().units.filter(u => !u.dead && !u.gone);
        const keep = () => { const b = g().boss; b.hp = b.maxhp; };
        // the bot of check.mjs, shortened: whoever is near, else the nearest thing to wreck, else along the scroll
        const bot = i => {
          const G = g(), b = G.boss, m = G.map;
          let near = null, nd = 1e9;
          for (const u of G.units) { if (u.dead || u.gone || u.state === 'climb') continue; const d = Math.hypot(u.x - b.x, u.y - b.y); if (d < nd) { nd = d; near = u; } }
          let prey = null, pd = 1e9;
          for (const p of G.props || []) { if (p.state !== 'up') continue; const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < pd) { pd = d; prey = p; } }
          const sx = m.scroll === 'y' ? 0 : 1, sy = m.scroll === 'y' || m.scroll === 'xy' ? -1 : 0;
          const tgt = near && nd < 110 ? near : prey && pd < 140 ? prey : { x: b.x + sx * 60, y: b.y + sy * 60 };
          const dx = tgt.x - b.x, dy = tgt.y - b.y, l = Math.hypot(dx, dy) || 1;
          const inp = { mx: tgt.x, my: tgt.y, ax: dx / l, ay: dy / l, press: {}, hold: {} };
          if (l < 34) { inp.hold.slot0 = true; if (near === tgt) { inp.ax *= 0.3; inp.ay *= 0.3; } }
          if (l < 70 && i % 110 === 0) inp.press.slot1 = true;
          if (l < 36 && i % 100 === 50) inp.press.slot2 = true;
          if (i % 210 === 100) inp.press.slot3 = true;
          if (i % 260 === 130) inp.press.slot4 = true;
          return inp;
        };
        let i = 0;
        const run = k => { for (let j = 0; j < k && B.mode === 'play'; j++) { keep(); B.tick(bot(i++)); } };
        // into the level: things get wrecked and set alight on the way
        run(n === 1 ? 200 : 700);
        // the raid (the last one of a level is 40 strong), and what the boss has called up
        T.spawnRaid(g(), 40, true);
        for (let k = 0; k < 40 && B.mode === 'play'; k++) { run(30); if (alive().filter(u => Math.hypot(u.x - g().boss.x, u.y - g().boss.y) < 90).length >= 22) break; }
        if (n >= 3) { g().lvl.summon = 1; for (let k = 0; k < 2; k++) T.summon(g()); }
        run(40);
        B.shot(); B.shot();
        // ---- measure
        const prof = R.prof = {};
        const keys = ['pre', 'under', 'boss', 'units', 'world', 'rest', 'over', 'fx', 'sync', 'draw'];
        const acc = Object.fromEntries(keys.map(k => [k, []]));
        const calls = [], tris = [], unitsN = [];
        const med = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
        for (let f = 0; f < FRAMES && B.mode === 'play'; f++) {
          keep(); B.tick(bot(i++));
          const st = B.shot();
          for (const k of keys) acc[k].push(prof[k] || 0);
          calls.push(st.calls); tris.push(st.tris); unitsN.push(alive().length);
        }
        const G = g();
        // what is on show
        const count = { skinned: 0, skinnedOutline: 0, instanced: 0, instances: 0, meshes: 0, shadowCasters: 0, points: 0 };
        const walk = (o, vis) => {
          vis = vis && o.visible;
          if (!vis) return;
          if (o.isSkinnedMesh) { if (o.userData.outline) count.skinnedOutline++; else count.skinned++; }
          else if (o.isInstancedMesh) { if (o.count) { count.instanced++; count.instances += o.count; } }
          else if (o.isPoints) count.points++;
          else if (o.isMesh) count.meshes++;
          if ((o.isMesh) && o.castShadow && (!o.isInstancedMesh || o.count)) count.shadowCasters++;
          for (const c of o.children) walk(c, vis);
        };
        walk(R.scene, true);
        const full = B.shot();
        // the shadow pass alone: one frame drawn with the shadow map left as it is
        const sm = R.renderer.shadowMap;
        const was = sm.autoUpdate;
        sm.autoUpdate = false; sm.needsUpdate = false;
        const noShadowDraw = [];
        let ns = null;
        for (let f = 0; f < 12; f++) { ns = B.shot(); noShadowDraw.push(prof.draw); }
        sm.autoUpdate = was; sm.needsUpdate = true;
        const withDraw = [];
        for (let f = 0; f < 12; f++) { B.shot(); withDraw.push(prof.draw); }
        R.prof = null;
        const mem = R.renderer.info.memory, programs = R.renderer.info.programs?.length;
        const r1 = x => Math.round(x * 100) / 100;
        return {
          level: n, id: G.map.level?.id, map: G.map.name, mode: B.mode, quality: R.qualityInfo?.() || R.quality,
          units: med(unitsN), unitsNear: alive().filter(u => Math.hypot(u.x - G.boss.x, u.y - G.boss.y) < 120).length,
          adds: G.adds.length, corpses: G.corpses.length, props: (G.props || []).length, burning: (G.props || []).filter(p => p.state === 'burning' || p.fire > 0).length,
          critters: (G.critters || []).filter(c => !c.dead && !c.gone).length, fires: G.fires.length,
          calls: med(calls), callsMax: Math.max(...calls), tris: med(tris),
          shadowCalls: full.calls - ns.calls, shadowTris: full.tris - ns.tris,
          drawMs: r1(med(withDraw)), drawNoShadowMs: r1(med(noShadowDraw)),
          ...count,
          ms: Object.fromEntries(keys.map(k => [k, r1(med(acc[k]))])),
          geometries: mem.geometries, textures: mem.textures, programs,
          built: R.debug().levels.find(l => l.key.startsWith(G.map.level?.id)) || null,
          views: R.debug().views,
        };
      }, [n, FRAMES]);
      row.glb = net.filter(x => /\.glb/.test(x.u)).reduce((a, x) => a + x.n, 0);
      rows.push(row);
      console.log(JSON.stringify(row));
      if (out) try { await page.screenshot({ path: path.join(out, `perf-L${n}.png`), timeout: 90000 }); } catch (e) { console.log('(no picture)'); }
      await ctx.close();
    }
    if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify(rows, null, 1));
    // a short table
    const pad = (s, w) => String(s).padStart(w);
    console.log('\nlevel            units adds crit  calls (shadow)    tris  (shadow)  skinned inst   sync ms  units world   fx  boss  draw(sw)');
    for (const r of rows) console.log(`${String(r.level + ' ' + r.id).padEnd(16)}${pad(r.units, 5)}${pad(r.adds, 5)}${pad(r.critters, 5)}${pad(r.calls, 7)}${pad('(' + r.shadowCalls + ')', 8)}${pad(Math.round(r.tris / 1000) + 'k', 8)}${pad('(' + Math.round(r.shadowTris / 1000) + 'k)', 9)}${pad(r.skinned + '+' + r.skinnedOutline, 9)}${pad(r.instanced, 5)}${pad(r.ms.sync, 9)}${pad(r.ms.units, 7)}${pad(r.ms.world, 6)}${pad(r.ms.fx, 6)}${pad(r.ms.boss, 6)}${pad(r.drawMs, 8)}`);
  }
} finally {
  await browser.close();
}
if (errors.length) { console.log('ERRORS', errors.slice(0, 10)); process.exit(1); }

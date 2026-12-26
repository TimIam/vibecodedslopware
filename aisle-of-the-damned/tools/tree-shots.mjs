#!/usr/bin/env node
// The trees of js/tree-models.js, looked at: a contact sheet of every species and shape from the game's angle, by day and by
// night, with stumps, the fall and the axe; then the real game, each tier in a zone it grows in, and the axe at work.
//   node aisle-of-the-damned/tools/tree-shots.mjs [--out dir] [--only sheet|game|act|perf] [--tiers 1,2] [--gpu]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'shots', 'trees'))), only = opt('only', ''), tiers = String(opt('tiers', '1,2,3,4,5')).split(',').map(Number); fs.mkdirSync(out, { recursive: true });
async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found (npm install in the repo root)'); }
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const SHEET = `<!doctype html><body style="margin:0;background:#789"><script type="importmap">{"imports":{"three":"/the-endgame-is-3d/vendor/three/build/three.module.js","three/addons/":"/the-endgame-is-3d/vendor/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import * as T from './js/tree-models.js'; import { preloadSurfaces } from './js/surfaces.js'; import { glowMats } from './js/scenery-scatter.js'; import * as M from './js/models.js'; import { HITS } from './js/chop-time.js'; import { classLook } from './js/chars.js';
const W = innerWidth, H = innerHeight, r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W, H); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(r.domElement);
window.sheet = async ({ night = false, tall = 14, what = 'trees', tiers = [1,2,3,4,5], tier = 1, az = 0, who = [], at = 0.45, cols = 10, gap = 2.4 }) => {
  const s = new THREE.Scene(); s.background = new THREE.Color(night ? '#18223a' : '#6f8f58'); const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: night ? '#5a7a4a' : '#6f9a50', roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; s.add(g);
  s.add(new THREE.HemisphereLight(night ? '#5a70b0' : '#dcecff', night ? '#1a2030' : '#7a7050', night ? 0.9 : 1.7)); const d = new THREE.DirectionalLight(night ? '#8aa4e0' : '#fff0d0', night ? 0.7 : 2.8); d.position.set(-14, 24, 12); d.castShadow = true; d.shadow.mapSize.set(2048, 2048); Object.assign(d.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20 }); s.add(d);
  const cw = tall * W / H, cam = new THREE.OrthographicCamera(-cw / 2, cw / 2, tall / 2, -tall / 2, 0.1, 200), p = 38 * Math.PI / 180; cam.position.set(0, Math.sin(p) * 60, Math.cos(p) * 60); cam.lookAt(0, 0, 0);
  const put = (o, x, z) => { o.position.set(x, 0, z); s.add(o); return o; }, info = [];
  if (what === 'trees') tiers.forEach((t, i) => { for (let v = 0; v < T.variants(t); v++) { const o = put(T.buildChopTree(t, v), (i - (tiers.length - 1) / 2) * tall * 0.34, (v - 1) * tall * 0.56 + 3); o.rotation.y = az; info.push([t, v, o.userData.tris, +o.userData.top.toFixed(2)]); } });
  if (what === 'fall') [0, 0.35, 0.5, 0.6, 0.7, 0.8, 1].forEach((t, i) => { const o = put(T.buildChopTree(tier, 0), (i % 4 - 1.7) * 8, i < 4 ? -3 : 9); o.userData.toward(o.position.x - 3, o.position.z + 0.5); o.userData.fell(t); });
  if (what === 'small') { tiers.forEach((t, i) => { put(T.buildStump(t, 0), (i - 2) * 1.9, 1.2); const o = put(T.buildChopTree(t, 0), (i - 2) * 1.9, -1.2); o.userData.toward(o.position.x, o.position.z + 3); o.userData.shake(0.7); o.children[0].visible = false; o.children[1].visible = true; }); const a = T.buildAxe(); a.position.set(-0.6, 0.6, 2.7); a.rotation.set(0, Math.PI / 2, 0.5); s.add(a); const b = T.buildAxe(); b.position.set(1.4, 0.4, 2.7); b.rotation.set(-0.7, 0.2, 0); s.add(b); }
  if (what === 'act') {      // who: [class, race] a column (a row each ten); at: seconds into it; from: 0 the game's view .. an angle
    const names = who.map(([c, ra]) => M.heroFile('hero_' + c, ra)); await M.preload(names); await new Promise(r => setTimeout(r, 300));
    const them = who.map(([c, ra], i) => put(M.spawn('hero_' + c, { race: ra }), (i % cols - (cols - 1) / 2) * gap, Math.floor(i / cols) * 3.6 - (Math.ceil(who.length / cols) - 1) * 1.8)); await new Promise(r => setTimeout(r, 900));
    who.forEach(([c, ra, t = at], i) => {
      const o = them[i]; const ch = o.userData.char; o.rotation.y = az;
      if (!ch) { info.push(['no char', c, ra]); return; }
      o.userData.look = classLook(c, 1 + i % 5, i); const e = o.userData.ent = { swing: 0, hp: 1, maxHp: 1, chopping: null };
      for (let k = 0; k < 40; k++) ch.update(1 / 60, true);
      const T0 = Math.min(t, 2.5); for (let q = 1 / 60; q <= T0 + 1e-6; q += 1 / 60) { e.chopping = { t: q, hits: HITS }; ch.update(1 / 60, true); }
      if (t > 2.5) { e.chopping = null; for (let q = 2.5; q < t; q += 1 / 60) ch.update(1 / 60, true); }
      const vis = Object.entries(ch.parts).filter(([k, p]) => /prop_/.test(k) && p.some(m => m.visible)).map(([k]) => k); info.push([c, ra, +t.toFixed(2), 'axe ' + !!ch.chopAct?.axe?.visible, vis.join('+')]);
    });
  }
  for (const m of glowMats.values()) if (m.userData.base) m.emissiveIntensity = m.userData.base * (0.75 + (night ? 0.9 : 0));
  r.render(s, cam); await preloadSurfaces(); r.render(s, cam); const n = r.info.render; return { info, calls: n.calls, tris: n.triangles };
};
window.ready = true;</script>`;
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (u.endsWith('/__trees.html')) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(SHEET); }
  let f = path.join(root, u); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(opt('gpu', false) ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let code = 0; setTimeout(() => { console.error('stopped at three minutes'); browser.close(); setTimeout(() => process.exit(1), 2000); }, 180000).unref();
const open = async (w, h) => { const p = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage(); p.setDefaultTimeout(150000); await p.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); p.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 600))); p.on('console', m => { const s = m.text(); if (/THREE|shader|surface/i.test(s) && /error|fail|warn/i.test(s) && !/GPU stall/.test(s)) errors.push(s.slice(0, 900)); }); return p; };
try {
  if (!only || only === 'sheet') {
    const p = await open(960, 540); await p.goto(base + '__trees.html', { timeout: 150000 }); await p.waitForFunction(() => window.ready, null, { timeout: 150000 });
    const shot = async (name, o) => { const i = await p.evaluate(o => window.sheet(o), o); await p.screenshot({ path: path.join(out, name + '.png') }); console.log(name, JSON.stringify(i)); };
    await shot('sheet-day', { tall: 22, tiers }); await shot('sheet-night', { tall: 22, tiers, night: true }); await shot('small', { what: 'small', tall: 6 });
    for (const t of tiers) { await shot('close-' + t, { tall: 11, tiers: [t, t, t], az: 0.8 }); await shot('fall-' + t, { what: 'fall', tier: t, tall: 24 }); }
  }
  if (!only || only === 'act') {
    const p = await open(960, 540); await p.goto(base + '__trees.html', { timeout: 150000 }); await p.waitForFunction(() => window.ready, null, { timeout: 150000 });
    const shot = async (name, o) => { const i = await p.evaluate(o => window.sheet(o), o); await p.screenshot({ path: path.join(out, name + '.png') }); console.log(name, JSON.stringify(i.info)); };
    const beats = [0.1, 0.25, 0.36, 0.42, 0.45, 0.52, 0.65, 0.98], cls = ['bouncer', 'butcher', 'shift_lead', 'shoplifter', 'stocker', 'greeter', 'mender', 'wrangler', 'hexer', 'auditor'], races = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
    await shot('act-beats', { what: 'act', tall: 6.8, cols: 8, gap: 1.5, az: 0.6, who: [['bouncer', 'hearthfolk'], ['mender', 'glimmerfae']].flatMap(c => beats.map(t => [...c, t])) });
    for (const [n, t] of [['wound', 0.3], ['bite', 0.46], ['after', 3.4]]) await shot('act-all-' + n, { what: 'act', tall: 6.8, cols: 5, gap: 2.4, az: 0.9, at: t, who: cls.map((c, i) => [c, races[(i + (i > 4 ? 2 : 0)) % 5]]) });
  }
  if (!only || only === 'game') {
    const zones = { 1: 'furrowfield', 2: 'puffcap_thicket', 3: 'greying_fields', 4: 'ashen_outlet', 5: 'icebox_steppe' };
    const p = await open(960, 540), ev = (f, a) => p.evaluate(f, a);
    await p.goto(base + '?seed=4242&frozen&notutorial&offline', { waitUntil: 'load', timeout: 150000 }); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 150000 });
    await ev(() => window.__ad.newChar({ name: 'Alder', race: 'tuskling', cls: 'butcher', ruleset: 'pve' })); await p.waitForFunction(() => window.__ad.G.mode === 'field', null, { timeout: 150000 });
    for (const t of tiers) {
      const spot = await ev(async ([t, zone]) => {
        const A = window.__ad, G = A.G; A.closeModals(); A.teleport('field', { zone }); A.closeModals(); await A.env.tiles?.idle?.();
        const T = await import('./js/tree-models.js'), Z = G.zone, trees = Z.decor.filter(d => /tree/.test(d.type) && Math.hypot(d.x, d.z) < 400), solid = (x, z) => A.walled?.(x, z) || false;
        // somewhere with a few of the zone's own trees round it and room in the middle
        let best = null, bs = -1; for (const d of trees) for (const [ox, oz] of [[5, 2], [-5, 2], [0, 6], [4, -4]]) { const x = d.x + ox, z = d.z + oz; let n = 0, near = 9; for (const q of Z.decor) { const r = Math.hypot(q.x - x, q.z - z); if (r < 9 && /tree/.test(q.type)) n++; near = Math.min(near, r); } if (near < 2.6 || solid(x, z)) continue; if (n > bs) { bs = n; best = [x, z]; } }
        const go = best || [0, 0]; A.teleport({ x: go[0], z: go[1] }); A.step(100); A.render(); const { x, z } = G.hero; A.closeModals(); for (const m of [...G.mobs || []]) if (Math.hypot(m.x - x, m.z - z) < 14) m.alive = false;
        for (const o of window.mine || []) o.removeFromParent();
        const put = (o, dx, dz, r = 0.7) => { o.position.set(x + dx, A.env.heightAt?.(x + dx, z + dz) || 0, z + dz); o.rotation.y = r; A.scene.add(o); return o; };
        window.mine = [put(T.buildChopTree(t, 0), 1.15, -1.15), put(T.buildChopTree(t, 1), -3.6, 1.2, 2), put(T.buildChopTree(t, 2), 0.4, -5.6, 4), put(T.buildStump(t, 1), 2.2, 2.2)];
        G.hero.face = Math.PI * 0.75; A.step(100); return { x, z, go, inScene: window.mine.every(o => o.parent), d: Z.decor.filter(q => Math.hypot(q.x - x, q.z - z) < 12).length, n: bs, kinds: [...new Set(trees.map(q => q.type))].slice(0, 6) };
      }, [t, zones[t]]);
      await p.waitForTimeout(2500);
      const snap = async n => { await ev(() => { window.__ad.closeModals(); window.__ad.render(); window.__ad.render(); }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, n + '.png') }); };
      const chop = at => ev(async at => { const A = window.__ad, h = A.G.hero, { HITS } = await import('./js/chop-time.js'); const ch = A.heroObj().userData.char; h.face = Math.PI * 0.75; for (let q = Math.max(0.02, at - 0.4); q <= at; q += 1 / 60) { h.chopping = { t: q, hits: HITS, swing: 0 }; ch.update(1 / 60, true); } }, at);
      await ev(() => window.__ad.env.setClock(0.3)); await chop(0.47); await ev(() => { const h = window.__ad.G.hero; window.mine[0].userData.toward(h.x, h.z); window.mine[0].userData.shake(0.72); }); await snap('game-' + t + '-day-bite');
      await ev(() => { window.__ad.G.hero.chopping = null; const f = window.mine[0].userData; f.shake(0); f.fell(0.8); window.__ad.env.setClock(0.8); }); await snap('game-' + t + '-night-felled'); await ev(() => window.mine[0].userData.fell(0)); await snap('game-' + t + '-night');
      console.log('game', t, zones[t], JSON.stringify(spot));
    }
  }
} catch (e) { console.error(e); code = 1; } finally { await browser.close(); server.close(); }
if (errors.length) { console.error('errors:', [...new Set(errors)].slice(0, 8).join('\n')); code = 1; }
process.exit(code);

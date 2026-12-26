#!/usr/bin/env node
// Pictures of the outdoors for whoever works on it: a line-up of named props round the hero in the game's own light,
// and walks to the thickest stand of trees (or the most rocks) in a zone, with true draw and triangle counts.
//
//   node aisle-of-the-damned/tools/art/nature-shots.mjs --out <dir> --lineup 'tree_oak,tree_pine;bush,fern' [--ground zone] [--gap 5] [--cols 5]
//   node aisle-of-the-damned/tools/art/nature-shots.mjs --out <dir> --groves 'middling_wood;furrowfield@12,30' [--of ^scatter:tree_]
//        [--clock 0.3] [--px 1600x900] [--gfx high] [--tag x] [--span metres: a wider or closer view] [--time] [--root <another copy of the repo>]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', 'nature-shots')); fs.mkdirSync(out, { recursive: true });
const [W, H] = String(opt('px', '1600x900')).split('x').map(Number), tag = opt('tag', '');
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..'), process.cwd()]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const site = path.resolve(opt('root', root));             // another copy of the repo, to compare with
const server = http.createServer((req, res) => {
  let f = path.join(site, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(site)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e).slice(0, 700)));
  page.on('console', m => { if ((m.type() === 'error' || /shader|surface|scenery/i.test(m.text())) && !/404/.test(m.text())) errors.push(m.type() + ': ' + m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=${opt('gfx', 'high')}&seed=20261&frozen`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(async () => { await window.__ad.newChar({ name: 'Artist' }); window.__ad.setLevel(25); window.__ad.closeModals(); });
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, #skillbar, #log, #minimap, #me, #target, #server, #zone, #tracker, #menu, #encounter, #castbar, #hint, #xpbar, #gold, body > div:not(#view) { visibility: hidden !important; }' });
  const span = Number(opt('span', 0));
  const snap = async (name, mid = null) => {
    await page.evaluate(({ clock, span, mid }) => { const a = window.__ad, h = a.G.hero; a.closeModals(); a.freeze(true); a.env.setClock(clock); a.heal(); a.overview(mid?.x ?? h.x, mid?.z ?? h.z, span || 0); }, { clock: Number(opt('clock', 0.3)), span, mid });
    await page.waitForTimeout(1900);
    await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(300);
    const f = path.join(out, `${tag}${name}.png`); await page.screenshot({ path: f });
    const st = await page.evaluate(timed => { const a = window.__ad, r = a.env.post.renderer, gl = r.getContext(); let ms; if (timed) { const t = []; for (let k = 0; k < 9; k++) { const t0 = performance.now(); for (let i = 0; i < 25; i++) { a.env.render(0.016, a.G.hero); gl.finish(); } t.push((performance.now() - t0) / 25); } ms = +t.sort((x, y) => x - y)[2].toFixed(2); } r.info.autoReset = false; r.info.reset(); a.env.render(0.016, a.G.hero); const i = { calls: r.info.render.calls, ktris: Math.round(r.info.render.triangles / 1000) }; r.info.autoReset = true; if (timed) i.ms = ms; return i; }, !!opt('time', false));
    console.log('shot', f, JSON.stringify(st));
  };
  if (opt('sheet', false)) {                 // the leaf sheet on grey
    await page.evaluate(async () => { const { leafSheet } = await import('./js/scenery-foliage.js'); const t = leafSheet().image, c = document.createElement('canvas'); c.id = 'sheet'; c.width = c.height = t.width; const o = document.createElement('canvas'); o.width = o.height = t.width; o.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(t.data), t.width, t.height), 0, 0); const g = c.getContext('2d'); g.fillStyle = '#4a5a66'; g.fillRect(0, 0, t.width, t.width); g.drawImage(o, 0, 0); window.__sheet = c.toDataURL(); });
    fs.writeFileSync(path.join(out, 'sheet.png'), Buffer.from((await page.evaluate(() => window.__sheet)).split(',')[1], 'base64'));
  }
  for (const [n, set] of String(opt('lineup', '')).split(';').filter(Boolean).entries()) {
    const names = set.split(','), gap = Number(opt('gap', 5)), cols = Number(opt('cols', 5));
    await page.evaluate(zone => window.__ad.teleport('field', { zone }), opt('ground', 'furrowfield'));
    const at = opt('at', null); if (at) { const [x, z] = String(at).split(',').map(Number); await page.evaluate(p => window.__ad.teleport(p), { x, z }); }
    await page.waitForTimeout(900);
    const miss = await page.evaluate(async ({ names, gap, cols, singles }) => {
      const a = window.__ad, M = await import('./js/scenery-scatter.js'), T = await import('three'); await M.loadAtlas();
      const S = a.env.S, q = a.G.hero, up = new T.Vector3(-1, 0, -1).normalize(), right = new T.Vector3(-up.z, 0, up.x), rows = Math.ceil(names.length / cols);
      const g = new T.Group(); g.name = 'lineup'; S.group.getObjectByName('lineup')?.removeFromParent();
      S.group.traverse(o => { if (/^scatter|^near/.test(o.name)) o.visible = false; }); S.group.add(g); const miss = [];
      const { GLTFLoader } = singles ? await import('three/addons/loaders/GLTFLoader.js') : {}, { dressScene } = await import('./js/surfaces.js');
      for (const [i, n] of names.entries()) {
        const inRow = Math.min(cols, names.length - Math.floor(i / cols) * cols), c = i % cols - (inRow - 1) / 2, r = Math.floor(i / cols) - (rows - 1) / 2, x = q.x + right.x * c * gap - up.x * r * gap * 1.5, z = q.z + right.z * c * gap - up.z * r * gap * 1.5;
        if (/^(node_|rock_[ab]$)/.test(n)) { const s = dressScene((await new GLTFLoader().loadAsync(`./assets/blockout/${n}.glb`)).scene); s.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); s.position.set(x, 0, z); s.scale.setScalar({ node_herb: 1.7, node_ore: 1.25 }[n] || 1); g.add(s); continue; }
        if (!M.hasProp(n)) { miss.push(n); continue; }
        g.add(M.scatter(n, [{ x, z, y: 0, rot: 0.5, s: 1, color: /flowers/.test(n) ? '#ff8fb0' : null }]));
      }
      return 'missing: ' + miss.join();
    }, { names, gap, cols, singles: /node_|rock_[ab]\b/.test(set) });
    console.log('lineup', n, miss); await snap('lineup' + (opt('name', '') || n));
  }
  for (const spec of String(opt('groves', '')).split(/[;\s]+/).filter(Boolean)) {
    const [zone, at] = spec.split('@'); await page.evaluate(z => window.__ad.teleport('field', { zone: z }), zone); await page.waitForTimeout(700);
    let spot = null; const home = await page.evaluate(() => ({ x: window.__ad.G.hero.x, z: window.__ad.G.hero.z }));
    // the world streams in round the hero: walk out until there is a thick stand
    for (const [dx, dz] of at ? [[0, 0]] : [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70], [120, 60], [-120, -60], [60, -120], [-60, 120]]) {
      if (!at) { await page.evaluate(p => window.__ad.teleport(p), { x: home.x + dx, z: home.z + dz }); await page.evaluate(() => { for (let i = 0; i < 40; i++) window.__ad.render(); }); await page.waitForTimeout(500); }
      const got = await page.evaluate(({ of, at }) => {
        if (at) { const [x, z] = at.split(',').map(Number); window.__ad.teleport({ x, z }); return { x, z, n: 99 }; }
        const pts = [], rx = new RegExp(of);
        window.__ad.env.S.group.traverse(o => { if (!rx.test(o.name)) return; const seen = new Set(); for (const c of o.children) if (c.isInstancedMesh) { const m = c.instanceMatrix.array; for (let i = 0; i < c.count; i++) { const k = m[i * 16 + 12].toFixed(2) + m[i * 16 + 14].toFixed(2); if (!seen.has(k)) { seen.add(k); pts.push([m[i * 16 + 12], m[i * 16 + 14]]); } } } });
        const h = window.__ad.G.hero; let best = null; for (let k = 0; k < pts.length; k += Math.ceil(pts.length / 260)) { const [x, z] = pts[k]; if (Math.hypot(x - h.x, z - h.z) > 45) continue; let n = 0; for (const q of pts) if (Math.hypot(q[0] - x, q[1] - z) < 9) n++; if (!best || n > best.n) best = { x, z, n }; } return best;
      }, { of: opt('of', '^scatter:tree_'), at });
      if (got && (!spot || got.n > spot.n)) spot = got;
      if (spot?.n >= Number(opt('thick', 5))) break;
    }
    if (spot && !at) await page.evaluate(p => window.__ad.teleport(p), { x: spot.x + 5.5, z: spot.z + 5 });
    console.log(zone, JSON.stringify(spot)); await snap(zone + (at ? '-' + at.replace(/[,.]/g, '_') : ''));
  }
} catch (e) { errors.push('tool: ' + (e.stack || e)); code = 1; }
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].slice(0, 12).join('\n')); code = 1; }
process.exit(code);

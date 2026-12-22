#!/usr/bin/env node
// Did a rebuild change what players see? Renders every building as it is on disk against the same file in an older
// commit: same place, view, clock and light, textures fully loaded, the model's own shadow switched off so that only the
// building itself is compared. Writes one contact sheet per page of models and prints how much of each picture changed.
//   node aisle-of-the-damned/tools/art/bld-parity.mjs --ref <commit> [--models a,b | all bld_ files that differ] [--out dir] [--clock 0.3] [--max 2]
// Views: the game camera with the door as the towns turn it, the game camera square on, a low look at the front, the
// back. A model passes when no view has more than --max percent of its building pixels changed. Sheet: old, new, change.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const ref = opt('ref', 'HEAD~1'), clock = +opt('clock', 0.3), max = +opt('max', 2), out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art'))); fs.mkdirSync(out, { recursive: true });
const DIR = 'aisle-of-the-damned/assets/blockout/', git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 1 << 28 });
const models = opt('models') ? opt('models').split(',') : git('diff', '--name-only', ref, '--', DIR).toString().split('\n').map(f => path.basename(f, '.glb')).filter(n => n.startsWith('bld_'));
const old = new Map(models.map(m => [m, git('show', `${ref}:${DIR}${m}.glb`)]));
let pw; try { pw = await import('playwright-core'); } catch { for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { } } }
if (!pw) throw new Error('playwright-core not found');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const serve = async past => { const s = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = past && f.endsWith('.glb') && old.get(path.basename(f, '.glb'));
  if (b) { r.writeHead(200, { 'content-type': TYPES['.glb'] }); return r.end(b); }
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
}); await new Promise(r => s.listen(0, '127.0.0.1', r)); return s; };
const W = 640, H = 560, AT = [0, 24], VIEWS = [['game', 0], ['square', 45], ['low', 45], ['back', 180]];
const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const shots = [{}, {}], frame = {}, servers = []; let bad = 0;
try {
  for (const past of [1, 0]) {
    const server = await serve(past); servers.push(server);
    const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage(); page.on('pageerror', e => { console.log('page error', String(e).slice(0, 300)); bad++; });
    await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=high&seed=20261&frozen&offline&notutorial`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
    await page.evaluate(() => window.__ad.newChar({ name: 'Artist', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
    await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, body > div:not(#view) { visibility: hidden !important; }' });
    await page.evaluate(async ({ x, z, clock }) => {
      const A = window.__ad; A.closeModals(); A.freeze(true); A.teleport('town'); A.teleport({ x: x + 14, z: z - 14 }); A.env.setClock(clock);
      const M = await import('./js/models.js'), F = await import('./js/surfaces.js'), T = await import('three'), O = T.Object3D.prototype, look = O.lookAt;
      const E = new T.Mesh(new T.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#7f8a94', roughness: 1 })); E.position.y = 0.02;
      let low = 0; O.lookAt = function (a, b, c) { if (low && this.isOrthographicCamera && this.far === 4000) { this.position.set(a + 680, 160, c + 680); return look.call(this, a, low, c); } return look.call(this, a, b, c); };
      window.__par = async (m, view, rot, only, fr) => {
        const S = A.env.S; (window.__o ||= new T.Group()).clear(); __o.add(E);
        for (const k of S.group.children) if (k !== __o) k.visible = false;
        await M.preload([m]); const o = M.spawn(m); for (let k = 0; k < 100 && new T.Box3().setFromObject(o).isEmpty(); k++) await new Promise(r => setTimeout(r, 20)); o.traverse(q => { q.castShadow = false; }); o.position.set(x, 0, z); o.rotation.y = rot * Math.PI / 180; if (!only) __o.add(o); S.group.add(__o);
        const bb = new T.Box3().setFromObject(o); if (bb.isEmpty()) throw new Error('nothing loaded for ' + m); fr ||= [Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z), bb.max.y]; const [r, h] = fr; low = view === 'low' ? h * 0.45 : 0;
        const up = view === 'low' ? 0 : h * 0.33; A.overview(x - up, z - up, Math.max(r * 1.02, h * 1.2) + 0.8);
        A.render(); for (let t = Date.now(); Date.now() - t < 20000;) { const s = F.surfaceState(); if (!s.waiting && !s.failed?.length) break; await new Promise(r => setTimeout(r, 100)); A.render(); }
        A.render(); return fr;
      };
    }, { x: AT[0], z: AT[1], clock });
    for (const m of models) for (const [v, rot] of VIEWS) {
      const go = only => page.evaluate(a => window.__par(...a), [m, v, rot, only, frame[m + v]]);              // both versions are framed by the old one's size
      const f = await go(false); frame[m + v] ||= f; if (v === 'game') { await page.waitForTimeout(400); await go(false); }
      shots[past][m + v] = (await page.screenshot()).toString('base64');
      if (!past) { await go(true); shots.bg = { ...shots.bg, [m + v]: (await page.screenshot()).toString('base64') }; }
    }
    const miss = await page.evaluate(() => window.__ad.models.missing); if (miss.length) { console.log('missing', miss); bad++; }
    await page.close();
  }
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), rows = [];
  for (const m of models) {
    const r = await page.evaluate(async ([o, n, g]) => {
      const px = async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
      const res = []; for (let k = 0; k < o.length; k++) {
        const [a, b, e] = [await px(o[k]), await px(n[k]), await px(g[k])], D = new ImageData(a.width, a.height); let body = 0, ch = 0;
        const far = (p, q, i) => Math.max(Math.abs(p.data[i] - q.data[i]), Math.abs(p.data[i + 1] - q.data[i + 1]), Math.abs(p.data[i + 2] - q.data[i + 2]));
        for (let i = 0; i < a.data.length; i += 4) { const on = far(b, e, i) > 10 || far(a, e, i) > 10, d = far(a, b, i), c = on && d > 28; body += on; ch += c; const l = (a.data[i] + a.data[i + 1] + a.data[i + 2]) / 6; D.data.set(c ? [255, 40, 40, 255] : [l, l, l, 255], i); }
        const c = document.createElement('canvas'); c.width = a.width; c.height = a.height; c.getContext('2d').putImageData(D, 0, 0); if (body < 5000) throw new Error('the building is not in the picture'); res.push({ pct: 100 * ch / Math.max(1, body), diff: c.toDataURL('image/jpeg', 0.8).split(',')[1] });
      } return res;
    }, [VIEWS.map(v => shots[1][m + v[0]]), VIEWS.map(v => shots[0][m + v[0]]), VIEWS.map(v => shots.bg[m + v[0]])]);
    const worst = Math.max(...r.map(x => x.pct)); rows.push({ m, r, worst });
    console.log(`${worst > max ? 'DIFF' : 'same'} ${m.padEnd(26)} ` + r.map((x, i) => `${VIEWS[i][0]} ${x.pct.toFixed(1)}%`).join('  ')); if (worst > max) bad++;
  }
  for (let p = 0; p * 4 < rows.length; p++) {
    const html = rows.slice(p * 4, p * 4 + 4).map(({ m, r }) => `<h2>${m}</h2><div class=r>${r.map((x, i) => `<div><b>${VIEWS[i][0]}: old, new, change ${x.pct.toFixed(1)}%</b><br>` + [`png;base64,${shots[1][m + VIEWS[i][0]]}`, `png;base64,${shots[0][m + VIEWS[i][0]]}`, `jpeg;base64,${x.diff}`].map(s => `<img src="data:image/${s}">`).join('') + '</div>').join('')}</div>`).join('');
    await page.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:13px sans-serif}h2{margin:4px 0;font-size:16px}.r{display:grid;grid-template-columns:1fr 1fr;gap:6px}img{width:312px;vertical-align:top}</style>` + html);
    const f = path.join(out, `${opt('prefix', 'parity-')}${p + 1}.png`); await page.screenshot({ path: f, fullPage: true }); console.log(f);
  }
} finally { await browser.close(); servers.forEach(s => s.close()); }
process.exit(bad ? 1 : 0);

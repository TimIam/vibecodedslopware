// Screenshot the game (or any page of this folder) in real Chrome on the real GPU. Serves the repo itself; no dev
// server needed. Queues on tools/slot.mjs.
//   node tools/shot.mjs --out a.png [--url "?autostart&nosave&island=castaway"] [--w 1600 --h 900]
//        [--eval "__hls.player.teleport(0,20,Math.PI)"] [--wait 1500] [--then "js" --out2 b.png] [--fps]
//   --url may also be a path under hook-line-stranded/, e.g. "tools/fishview.html?id=tarpon"
// --eval runs after the game is ready (await allowed). Console errors and ctx.errors are printed.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { withSlot } from './slot.mjs';

const game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.resolve(game, '..');
const argv = process.argv.slice(2), opt = { w: 1600, h: 900, wait: 1500, url: '?autostart&nosave', out: 'shot.png' }, evals = [];
for (let i = 0; i < argv.length; i++) {
  const k = argv[i].replace(/^--/, '');
  if (k === 'fps') { opt.fps = true; continue; }
  const v = argv[++i];
  if (k === 'eval') evals.push({ js: v }); else if (k === 'then') evals.push({ js: v, then: true });
  else if (k === 'out2') evals[evals.length - 1].out = v; else opt[k] = v;
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});

await withSlot(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/hook-line-stranded/`;
  const url = base + (opt.url.startsWith('?') ? opt.url : opt.url.replace(/^\//, ''));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const kill = setTimeout(() => { console.error('TIMEOUT'); process.exit(2); }, 150e3);
  try {
    const page = await browser.newPage({ viewport: { width: +opt.w, height: +opt.h } });
    const logs = [];
    page.on('console', m => { if (/error|warn/.test(m.type()) || /^LOG/.test(m.text())) logs.push(`${m.type()}: ${m.text().slice(0, 600)}`); });
    page.on('pageerror', e => logs.push('pageerror: ' + e.message));
    page.on('response', r => { if (r.status() >= 400 && !/favicon|site-nav|track\.js/.test(r.url())) logs.push(`${r.status()} ${r.url()}`); });
    await page.goto(url);
    const isGame = url.includes(base + '?') || url === base || url.includes('index.html');
    if (isGame) await page.waitForFunction(() => window.__hls?.ready, null, { timeout: 60e3 }).catch(() => logs.push('game never became ready'));
    else await page.waitForFunction(() => window.__ready !== false, null, { timeout: 60e3 }).catch(() => {});
    const run = async js => { const r = await page.evaluate(`(async()=>{ ${/;|^return /.test(js.trim()) ? js : 'return ' + js} })()`); if (r !== undefined && r !== null) console.log('eval ->', JSON.stringify(r).slice(0, 3000)); };
    let shot = false;
    for (const e of evals.filter(e => !e.then)) await run(e.js);
    await page.waitForTimeout(+opt.wait);
    await page.screenshot({ path: opt.out }); shot = true;
    console.log('saved', path.resolve(opt.out));
    for (const e of evals.filter(e => e.then)) { await run(e.js); await page.waitForTimeout(+opt.wait); if (e.out) { await page.screenshot({ path: e.out }); console.log('saved', path.resolve(e.out)); } }
    if (opt.fps) console.log('fps', await page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { if (++n < 90) requestAnimationFrame(f); else r(Math.round(90000 / (performance.now() - t0))); }; requestAnimationFrame(f); })), await page.evaluate(() => window.__hls && { calls: __hls.renderer.info.render.calls, tris: __hls.renderer.info.render.triangles }));
    const errs = await page.evaluate(() => window.__hls?.errors || []);
    for (const l of [...new Set([...errs, ...logs])].slice(0, 30)) console.log(l);
  } finally { clearTimeout(kill); await browser.close(); server.close(); }
});

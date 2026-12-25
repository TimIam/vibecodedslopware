#!/usr/bin/env node
// Frame cost of the scenery: ms per frame in a few scenes, on the GPU or (--swiftshader) the software renderer.
//   node aisle-of-the-damned/tools/art/perf.mjs [--swiftshader] [--gfx high|medium|low] [--zones a,b] [--frames 30]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found'); }
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, u); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, r));
const gfx = opt('gfx', null);
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/${gfx ? '?gfx=' + gfx : ''}`;
const sw = opt('swiftshader', false);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(sw ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']), '--mute-audio'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
page.on('pageerror', e => console.log('pageerror', String(e.message).slice(0, 300)));
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => window.__ad?.ready);
await page.evaluate(() => window.__ad.newChar({}));
const frames = Number(opt('frames', 30));
const measure = async label => {
  await page.evaluate(() => { window.__ad.closeModals(); window.__ad.freeze(true); });
  await page.waitForTimeout(sw ? 4000 : 2000);
  const r = await page.evaluate(async n => {
    const ad = window.__ad, gl = document.querySelector('#view').getContext('webgl2');
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { ad.env.render(0.016, ad.G.hero); gl.finish(); }
    const ms = (performance.now() - t0) / n;
    // frames actually presented per second over one second of the game's own loop
    ad.freeze(false);
    const f = await new Promise(res => { let c = 0; const t = performance.now(); const tick = () => { c++; if (performance.now() - t > 1500) res(c / 1.5); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const info = ad.env.post.renderer.info;
    return { ms: +ms.toFixed(2), raf: +f.toFixed(1), calls: info.render.calls, tris: info.render.triangles, q: ad.env.state().quality };
  }, frames);
  console.log(label.padEnd(26), JSON.stringify(r));
};
const t0 = Date.now();
await measure('start zone');
for (const z of String(opt('zones', 'middling_wood,tuskgrass_plains')).split(',')) { const t = Date.now(); await page.evaluate(zz => window.__ad.teleport('field', { zone: zz }), z); console.log('  build ms', z, Date.now() - t); await measure(z); }
await page.evaluate(() => window.__ad.teleport('town')); await measure('town');
await page.evaluate(() => window.__ad.teleport('dungeon', { dungeon: 'dun_root_cellar', seed: 5 })); await measure('dungeon');
console.log('total s', ((Date.now() - t0) / 1000).toFixed(1));
await browser.close(); server.close();

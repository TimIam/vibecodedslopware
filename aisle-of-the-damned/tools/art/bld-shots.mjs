#!/usr/bin/env node
// Building review in the real game: stands models in a row in a zone (or the town), under the game's own light and
// camera, and saves one PNG per clock. The hero stands in front for scale.
//   node aisle-of-the-damned/tools/art/bld-shots.mjs --models bld_house_mosskin,bld_store_mosskin --zone gillshade_glen
//     [--rots 0,90,180,270 | --rot 0] [--at x,z] [--gap 7] [--span 14] [--clocks 0.4,0.95] [--out dir] [--prefix p-] [--size 1600x900]
//     [--scale sx,sy,sz] [--gfx high]     (--rots repeats every model at each turn; degrees, 0 = door toward +z)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const nums = s => String(s).split(',').map(Number);
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art'))); fs.mkdirSync(out, { recursive: true });
const [W, H] = String(opt('size', '1600x900')).split('x').map(Number);
let pw; try { pw = await import('playwright-core'); } catch { for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { } } }
if (!pw) throw new Error('playwright-core not found');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (f.startsWith(root) && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push(String(e.stack || e).slice(0, 500)));
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=${opt('gfx', 'high')}&seed=20261&frozen&offline&notutorial`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(() => window.__ad.newChar({ name: 'Artist', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, body > div:not(#view) { visibility: hidden !important; }' });
  const zone = opt('zone', 'gillshade_glen'), [x, z] = nums(opt('at', '0,0'));
  await page.evaluate(({ zone, x, z }) => { const A = window.__ad; A.closeModals(); A.freeze(true); if (zone === 'town') A.teleport('town'); else A.teleport('field', { zone }); A.teleport({ x, z }); }, { zone, x, z });
  const models = String(opt('models', '')).split(',').filter(Boolean), rots = nums(opt('rots', opt('rot', 0))), scale = opt('scale', null);
  const gap = Number(opt('gap', 7)), list = models.flatMap(m => rots.map(r => ({ m, r }))), cols = Number(opt('cols', list.length));
  await page.evaluate(async ({ list, x, z, gap, scale, cols }) => {
    const A = window.__ad, { spawn } = await import('./js/models.js'), g = A.env.S.group;
    list.forEach(({ m, r }, i) => { const o = spawn(m), k = (i % cols - (cols - 1) / 2) * gap, rw = Math.floor(i / cols) * gap * 1.5; o.position.set(x + k * 0.7071 - rw * 0.7071, 0, z - k * 0.7071 - rw * 0.7071); o.rotation.y = r * Math.PI / 180; if (scale) o.scale.set(...scale); g.add(o); });
    A.teleport({ x: x + 0.7071 * gap * 0.62 + 1.2, z: z + 0.7071 * gap * 0.62 + 1.2 });
  }, { list, x, z, gap, scale: scale && nums(scale), cols });
  for (const c of String(opt('clocks', '0.4')).split(',')) {
    await page.evaluate(({ x, z, span, c }) => { const A = window.__ad; A.env.setClock(+c); A.overview(x, z, span); A.closeModals(); }, { x: x - Number(opt('up', 1.6)), z: z - Number(opt('up', 1.6)), span: Number(opt('span', 14)), c });
    for (let k = 0; k < 4; k++) { await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(500); }
    for (let t0 = Date.now(); Date.now() - t0 < 20000 && !(await page.evaluate(() => window.__ad.env.tiles?.idle() ?? true));) await page.waitForTimeout(150);
    await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(200);
    const f = path.join(out, opt('prefix', 'bld-') + 'c' + c + '.png'); await page.screenshot({ path: f }); console.log(f, JSON.stringify(await page.evaluate(() => ({ miss: window.__ad.models.missing, night: window.__ad.env.state().night }))));
  }
} finally { await browser.close(); server.close(); }
if (errors.length) { console.log('page errors:\n' + errors.slice(0, 4).join('\n')); process.exit(1); }

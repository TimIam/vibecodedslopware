#!/usr/bin/env node
// Screenshots of the world art: serves the repo root, opens the game in Chrome (playwright-core), makes a
// character and visits zones, the town and dungeons through window.__ad, saving a PNG of each.
//
//   node aisle-of-the-damned/tools/art/world-shots.mjs [--out <dir>] [--zones 'a;b;c'] [--dungeons id,id] [--town]
//        [--at x,z] [--clock 0.3] [--zoom 1] [--nohud] [--gfx high] [--prefix world-] [--swiftshader] [--size 1600x900]
//   --all-fields checks props, detailed ground and sky in every zone (or a --zones subset).
//   zone names may carry a spot: furrowfield@12,-20   (default: the zone's arrival point)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const allFields = opt('all-fields', false);
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art')));
fs.mkdirSync(out, { recursive: true });
const prefix = opt('prefix', 'world-');
const [W, H] = String(opt('size', '1600x900')).split('x').map(Number);

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=${opt('gfx', 'high')}&seed=20261&frozen`;
const gl = opt('swiftshader', false) ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...gl, '--mute-audio'] });
const errors = [];
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 600)));
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__ad.newChar({ name: 'Artist', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  await page.evaluate(() => { window.__ad.setLevel(25); window.__ad.closeModals(); });
  if (opt('nohud', false)) await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, #skillbar, #log, #minimap, #me, #target, #server, #zone, #tracker, #menu, #encounter, #castbar, #hint, #xpbar, #gold, body > div:not(#view) { visibility: hidden !important; }' });
  const clock = opt('clock', null), zoom = Number(opt('zoom', 1));
  const snap = async (name, settle = 1800) => {
    await page.evaluate(({ clock }) => { window.__ad.closeModals(); window.__ad.freeze(true); if (clock != null) window.__ad.env.setClock(+clock); window.__ad.heal(); }, { clock });
    await page.waitForTimeout(settle);
    await page.evaluate(() => { window.__ad.render(); });
    await page.waitForTimeout(350);
    const f = path.join(out, prefix + name + '.png');
    await page.screenshot({ path: f });
    const st = await page.evaluate(() => ({ env: window.__ad.env.state(), missing: window.__ad.models.missing }));
    console.log('shot', f, JSON.stringify(st));
  };
  if (zoom !== 1) { await page.evaluate(z => { const n = Math.round(Math.abs(Math.log(z)) / Math.log(1.1)) || 6; for (let i = 0; i < n; i++) (document.querySelector('#view') || window).dispatchEvent(new WheelEvent('wheel', { deltaY: z < 1 ? 100 : -100 })); }, zoom); await page.waitForTimeout(1200); }   // the camera rig listens on the canvas and eases
  if (opt('town', false)) { await page.evaluate(() => window.__ad.teleport('town')); const at = opt('at', null); if (at) { const [x, z] = String(at).split(',').map(Number); await page.evaluate(p => window.__ad.teleport(p), { x, z }); } await snap('town'); }
  const zones = opt('zones', allFields ? Object.keys((await import('../../js/zone.js')).ZONE_LAYOUT).join(';') : '');
  for (const spec of String(zones).split(/[;\s]+/).filter(Boolean)) {
    const [zone, at] = spec.split('@');
    await page.evaluate(z => window.__ad.teleport('field', { zone: z }), zone);
    if (at) { const [x, z] = at.split(',').map(Number); await page.evaluate(p => window.__ad.teleport(p), { x, z }); }
    if (allFields) {
      await page.evaluate(async (zone) => {
        const a = window.__ad;
        await (await import('./js/scenery-scatter.js')).loadAtlas();
        const { S } = a.env, state = a.env.state();
        const placed = S.theme.dressing.map(name => S.group.getObjectByName('scatter:' + name)?.children[0]);
        if (placed.some(o => !o?.count)) throw Error(zone + ' has missing props: ' + S.theme.dressing.filter((_, i) => !placed[i]));
        if (state.quality !== 'soft' && (!state.sky || !S.group.getObjectByName('near:pebbles') || !S.group.getObjectByName('terrain')?.userData.groundMat)) throw Error(zone + ' has missing outdoor layers');
        const matrix = placed[0].instanceMatrix.array;
        a.teleport({ x: matrix[12] + 1.7, z: matrix[14] + 1.7 });
      }, zone);
    }
    await snap(zone + (at ? '-' + at.replace(/[,.]/g, '_') : ''), allFields ? 450 : 1800);
  }
  for (const spec of String(opt('dungeons', '')).split(/[;\s]+/).filter(Boolean)) {
    const [id, where] = spec.split('@');
    await page.evaluate(d => window.__ad.teleport('dungeon', { dungeon: d, seed: 5 }), id);
    if (where === 'boss') await page.evaluate(() => window.__ad.teleport('boss'));
    await snap(id + (where ? '-' + where : ''));
  }
} catch (e) { errors.push('tool: ' + (e.stack || e)); code = 1; }
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); code = 1; }
process.exit(code);

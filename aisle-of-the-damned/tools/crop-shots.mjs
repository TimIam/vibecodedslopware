#!/usr/bin/env node
// Contact sheets of js/crop-models.js in the game's own renderer and light: beds, every crop at every stage, wild patches
// in their zones' grass, harvested pieces and seed packets.
//   node aisle-of-the-damned/tools/crop-shots.mjs --out <dir> [--only name,name] [--night] (day and night) [--gfx high] [--px 960x540]
// Names: beds, stages-0..4 (three crops each), play-<crop> (default zoom), close-<crop>, wild, wild-close, produce, packets
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', 'crop-shots')), only = opt('only', null)?.split(','), [W, H] = String(opt('px', '960x540')).split('x').map(Number), night = !!opt('night', false); fs.mkdirSync(out, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let code = 0; setTimeout(() => { console.log('ERRORS: out of time'); browser.close().finally(() => process.exit(1)); }, 175e3).unref();      // never hold the machine
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e).slice(0, 700)));
  page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 1500)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=${opt('gfx', 'high')}&seed=20261&frozen&offline&notutorial`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  const ids = await page.evaluate(async () => { await window.__ad.newChar({ name: 'Artist' }); window.__ad.setLevel(25); window.__ad.closeModals(); return (await import('./js/crop-models.js')).CROP_IDS; });
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, #skillbar, #log, #minimap, #me, #target, #server, #zone, #tracker, #menu, #encounter, #castbar, #hint, #xpbar, #gold, body > div:not(#view) { visibility: hidden !important; }' });
  // items: [{ f: 'bed'|'crop'|'wild'|'one'|'packet', id, stage, seed, bed }] laid out in rows on the screen, dx x dy metres apart
  const sheet = async (name, items, { cols = 1, dx = 0, dy = 0, span, zone = 'furrowfield', grass = false, spin = 0, scale = 1, views = [['', 0, 0, span]] }) => {
    if (only && !only.includes(name)) return;
    await page.evaluate(([z, x, y]) => { window.__ad.teleport('field', { zone: z }); window.__ad.teleport({ x, z: y }); }, [zone, ...String(opt('at', '-250,-200')).split(',').map(Number)]); await page.waitForTimeout(1200);
    const info = await page.evaluate(async ({ items, cols, dx, dy, grass, clock, span, spin, scale }) => {
      const a = window.__ad, T = await import('three'), C = await import('./js/crop-models.js'), S = a.env.S, q = { x: a.G.hero.x, z: a.G.hero.z }, up = new T.Vector3(-1, 0, -1).normalize(), right = new T.Vector3(-up.z, 0, up.x), rows = Math.ceil(items.length / cols), g = new T.Group(), tris = [];
      S.group.getObjectByName('lineup')?.removeFromParent(); g.name = 'lineup'; if (!grass) S.group.traverse(o => { if (/^scatter|^near/.test(o.name)) o.visible = false; }); a.G.world?.mobs && (a.G.world.mobs.length = 0); S.group.add(g);
      items.forEach((t, i) => {
        const c = i % cols - (Math.min(cols, items.length) - 1) / 2, r = Math.floor(i / cols) - (rows - 1) / 2, h = new T.Group(); const X = t.at ? t.at[0] : c * dx, Y = t.at ? t.at[1] : -r * dy; h.position.set(q.x + right.x * X + up.x * Y, 0, q.z + right.z * X + up.z * Y); h.position.y = a.env.heightAt?.(h.position.x, h.position.z) || 0; h.rotation.y = t.spin ?? spin; h.scale.setScalar(t.scale || scale);
        if (t.bed) h.add(C.buildBed(t.bed)); const o = t.f === 'crop' ? C.buildCrop(t.id, t.stage, t.seed || 0) : t.f === 'wild' ? C.buildWildCrop(t.id, t.seed || 0) : t.f === 'one' ? C.buildProduce(t.id) : t.f === 'packet' ? C.buildSeedPacket(t.id) : null;
        if (o) { h.add(o); let n = 0; o.traverse(m => { if (m.isMesh) n += m.geometry.index.count / 3; }); tris.push(Math.round(n)); } g.add(h);
      });
      a.closeModals(); a.freeze(true); a.env.setClock(clock); a.heal(); a.G.hero.x += right.x * (span < 5 ? 40 : 7.4); a.G.hero.z += right.z * (span < 5 ? 40 : 7.4); window.__view = ([x, y, sp]) => a.overview(q.x + right.x * x + up.x * y, q.z + right.z * x + up.z * y, sp); return tris.join(' ');
    }, { items, cols, dx, dy, grass, clock: 0.3, span: views[0][3], spin, scale });
    for (const dark of night && /^(play|wild|stages|produce|all)/.test(name) ? [false, true] : [false]) {
      await page.evaluate(c => window.__ad.env.setClock(c), dark ? 0.75 : 0.3);
      for (const [tag, x, y, sp] of views) {
        await page.evaluate(v => window.__view(v), [x, y, sp]); await page.waitForTimeout(900); await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(200);
        const f = path.join(out, name + tag + (dark ? '-night' : '') + '.png'); await page.screenshot({ path: f }); if (!dark) console.log(name + tag, 'tris:', info, f);
      }
    }
  };
  // everything on one field, looked at from several places: one short run
  const seeds = await page.evaluate(async () => Object.values((await import('./js/farming.js')).PLANTS).map(p => p.item).filter(i => /^seed_/.test(i)));
  const late = ids.slice(6), row = (n, w) => i => (i % n - (n - 1) / 2) * w;
  await sheet('all', [
    ...late.flatMap((id, i) => [2, 3, 4].map(stage => ({ f: 'crop', id, stage, bed: {}, at: [(i % 3 - 1) * 10 + (stage - 3) * 3.1, 4.6 - Math.floor(i / 3) * 4.6] }))),
    ...ids.map((id, i) => ({ f: 'wild', id, seed: i, at: [row(5, 2.1)(i), -13 - Math.floor(i / 5) * 2.9] })),
    ...ids.map((id, i) => ({ f: 'one', id, spin: 0.785, at: [16 + row(5, 0.8)(i), -13 - Math.floor(i / 5) * 0.95] })), ...seeds.map((id, i) => ({ f: 'packet', id, spin: 0.785, at: [16 + row(10, 0.42)(i), -16] })),
  ], { span: 9, views: [['-left', -10, 0, 9.5], ['-mid', 0, 0, 9.5], ['-right', 10, 0, 9.5], ['-wild', 0, -15.9, 7.5], ['-goods', 16, -14.4, 2.9]] });
  const bed = st => ({ watered: st % 2 === 1, compost: st === 3 }), run = (id, seed = 0) => [0, 1, 2, 3, 4].map(stage => ({ f: 'crop', id, stage, seed, bed: bed(stage) }));
  await sheet('beds', [{ bed: {} }, { bed: { watered: true } }, { bed: { compost: true } }, { bed: { watered: true, compost: true } }], { cols: 4, dx: 3.2, dy: 3, span: 7 });
  for (let i = 0; i < 5; i++) await sheet('stages-' + i, ids.slice(i * 3, i * 3 + 3).flatMap(id => run(id)), { cols: 5, dx: 3.1, dy: 4.4, span: 9 });
  await sheet('play', ids.map(id => ({ f: 'crop', id, stage: 4, bed: {} })), { cols: 5, dx: 3.6, dy: 5.4, span: 14 });
  await sheet('play3', ids.map(id => ({ f: 'crop', id, stage: 3, bed: {} })), { cols: 5, dx: 3.6, dy: 5.4, span: 14 });
  for (const id of ids) await sheet('close-' + id.replace('crop_', ''), [{ f: 'crop', id, stage: 4, bed: {} }, { f: 'wild', id, seed: 1 }], { cols: 2, dx: 2.6, dy: 3, span: 3.2 });
  await sheet('wild', ids.map((id, i) => ({ f: 'wild', id, seed: i })), { cols: 5, dx: 3.6, dy: 5, span: 14, grass: true });
  await sheet('produce', ids.map(id => ({ f: 'one', id })), { cols: 5, dx: 0.85, dy: 1, span: 2.6, spin: 0.785 });
  await sheet('packets', seeds.map(id => ({ f: 'packet', id })), { cols: 5, dx: 0.6, dy: 1.1, span: 2, spin: 0.785 });
} catch (e) { errors.push('tool: ' + (e.stack || e)); code = 1; }
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].slice(0, 8).join('\n')); code = 1; }
process.exit(code);

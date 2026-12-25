#!/usr/bin/env node
// GPU leak check for Aisle of the Damned: hops between zones, the town, a dungeon, the shop and a neighbour's
// shop for several laps and reads three's own counters (renderer.info.memory: live geometries and textures;
// renderer.info.programs) after every lap. The first lap fills the caches (models, kit pieces, atlases); after
// that a lap must end where the lap before it ended. Exit code 1 when a counter keeps growing.
//
//   node aisle-of-the-damned/tools/leak-check.mjs [--laps 8] [--gfx soft|low|medium|high] [--gpu] [--slack 4] [--verbose]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
async function loadPlaywright() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found (npm install in the repo root, or set NODE_PATH)'); }
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, u); if (!f.startsWith(root)) { res.writeHead(403); return res.end(); } if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => server.listen(0, r));
const gfx = opt('gfx', null), laps = Number(opt('laps', 8)), slack = Number(opt('slack', 4)), verbose = !!opt('verbose', false);
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/?seed=7&frozen${gfx ? '&gfx=' + gfx : ''}`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(opt('gpu', false) ? [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), '--mute-audio'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__ad.newChar({ cls: 'mender', race: 'mosskin' }));
  await page.evaluate(() => { window.__ad.closeModals(); window.__ad.setLevel(8); });
  // one hop: go there, let the models load, fight a little so effects, corpses and loot get made, draw some frames
  const hop = async (label, where, opts) => {
    await page.evaluate(([w, o]) => { const A = window.__ad; A.closeModals(); A.heal(); A.teleport(w, o); }, [where, opts || {}]);
    await page.waitForTimeout(350);     // GLBs of this scene arrive (cached after the first lap)
    // the ground streams in tiles (js/scenery-tiles.js): measure once the view's tiles are all built, so every lap
    // ends on the same set of tiles
    for (let t0 = Date.now(); Date.now() - t0 < 20000 && !(await page.evaluate(() => window.__ad.env.tiles?.idle() ?? true));) await page.waitForTimeout(100);
    return page.evaluate(label => {
      const A = window.__ad, G = A.G;
      for (let i = 0; i < 6; i++) { if (G.mode === 'field' || G.mode === 'dungeon') { A.attackNearest(); for (const m of G.world.ents.filter(e => e.alive && e.kind === 'monster' && !e.grubb).slice(0, 3)) A.hit(m.id, 1e6); } A.heal(); A.step(500); }
      A.render();
      const info = A.env.post.renderer.info;
      return { label, mode: G.mode, zone: G.zoneId, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0 };
    }, label);
  };
  const route = [
    ['field A', 'field', { zone: 'gillshade_glen' }], ['field B', 'field', { zone: 'middling_wood' }], ['two rocks', 'rocks', {}], ['town', 'town', {}],
    ['dungeon', 'dungeon', { dungeon: 'dun_root_cellar', seed: 5 }], ['shop', 'shop', {}], ['visit', 'visit', {}],
    // Kill XP changes the hero's level and therefore the default opponent class.
    // Reuse one opponent so the shared GLB cache sees the same meshes every lap.
    ['duel', 'duel', { botClass: 'butcher' }], ['field C', 'field', { zone: 'puffcap_thicket' }],
  ];
  const ends = [];
  for (let lap = 1; lap <= laps; lap++) {
    let last = null;
    for (const [label, where, o] of route) { last = await hop(label, where, o); if (verbose) console.log(`  lap ${lap} ${label.padEnd(10)} geometries ${String(last.geometries).padStart(5)} textures ${String(last.textures).padStart(5)} programs ${last.programs}`); }
    ends.push(last);
    console.log(`lap ${lap}: geometries ${last.geometries}  textures ${last.textures}  programs ${last.programs}`);
  }
  // lap 1 fills the caches; lap 2 may still add a late one. From lap 2 on nothing may grow by more than --slack a lap.
  const a = ends[Math.min(1, ends.length - 1)], b = ends.at(-1), n = Math.max(1, ends.length - 2);
  const per = { geometries: (b.geometries - a.geometries) / n, textures: (b.textures - a.textures) / n, programs: (b.programs - a.programs) / n };
  console.log('growth per lap after warm-up:', JSON.stringify(per), `(${route.length} scene changes a lap)`);
  for (const [k, v] of Object.entries(per)) if (v > slack) { console.log(`FAIL ${k} grows ${v.toFixed(1)} a lap`); code = 1; }
  for (const e of errors) { console.log('ERROR', e); code = 1; }
  if (!code) console.log('ok   counters stay flat');
} finally { await browser.close(); server.close(); }
process.exit(code);

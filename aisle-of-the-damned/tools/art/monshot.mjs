#!/usr/bin/env node
// In-game screenshots of the monster models: serves the repo, starts a character, spawns the named models
// round the hero in a field zone and saves what the real game camera shows.
//
//   node aisle-of-the-damned/tools/art/monshot.mjs --mons mon_rat,mon_slime,boss_lich --out docs/art/monsters-ingame.png
//       [--zone furrowfield] [--zoom 1.6] [--fight] [--wait 2500] [--frames 3 --every 250] [--ring 5] [--tint] [--kill] [--headed]
//       [--circle]             surround the hero instead of an arc in front
//       [--rows 8 --gap 2.4]   line them up in rows up-screen of the hero, facing the camera (--ring = how far up)
//       [--gfx high]           force a quality tier (?gfx=): high and medium turn bloom and shadows on
//       [--gpu]                run on the machine's real GPU (ANGLE D3D11) instead of SwiftShader: what players see
//       [--clip x,y,w,h]       save only that rectangle of the page (close-ups)
//       [--night]              set the clock to night (glows against the dark); --clock 0.62 = any time (0.3 noon, 0.8 night)
//       [--dungeon [id]]       stand them inside a dungeon instead of a field zone (default dun_root_cellar): the dark
//                              rooms are where glows have to read. --seed n picks the layout, --room n stands the hero in the
//                              middle of room n (the last is the boss room; the list is printed), --at x,z anywhere
//
// --fight lets them attack (the hero is kept alive); without it they stand and idle. --kill kills them first
// (death clips). --tint spawns the plain model and one of each world.js tint of it, all at scale 1.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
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
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/aisle-of-the-damned/${opt('gfx', '') ? '?gfx=' + opt('gfx', '') : ''}`;
const out = path.resolve(opt('out', path.join(here, '..', '..', 'docs', 'art', 'monsters-ingame.png')));
fs.mkdirSync(path.dirname(out), { recursive: true });
const errors = [];
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: opt('gpu', false) ? ['--use-gl=angle', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio']
  : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: Number(opt('w', 1280)), height: Number(opt('h', 800)) } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message || e).slice(0, 400)));
  page.on('console', m => { const s = m.text(); if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(s)) errors.push('console: ' + s.slice(0, 400)); });
  page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  const info = await page.evaluate(async o => {
    const A = window.__ad, G = A.G;
    await A.newChar({ name: 'Artcheck', cls: o.cls });
    A.closeModals(); A.setLevel(25);
    if (o.dungeon) A.teleport('dungeon', { dungeon: o.dungeon, seed: o.seed }); else A.teleport('field', { zone: o.zone });
    if (o.dungeon && o.room != null && G.floor?.rooms) { const rm = G.floor.rooms.at(o.room); A.teleport({ x: rm.cx, z: rm.cz }); }
    if (o.at) A.teleport({ x: o.at[0], z: o.at[1] });
    A.closeModals();
    document.querySelectorAll('.panel').forEach(p => p.classList.add('hidden'));
    const F = await import('/aisle-of-the-damned/js/fight.js'), W = await import('/aisle-of-the-damned/js/world.js');
    // clear the neighbourhood, then stand the requested models in an arc in front of the camera
    for (const e of G.world.ents) if (e.kind === 'monster' && Math.hypot(e.x - G.hero.x, e.z - G.hero.z) < 40) e.despawn = true;
    F.prune(G.world, e => !e.despawn);
    const names = o.mons, list = [];
    for (const n of names) {
      const defs = W.MONSTERS.filter(m => m.id === n || (m.model === n && !F.BLOCKOUT_MODELS.has(m.id)));
      // --tint: the plain model, then one of each tint world.js gives it, all at scale 1 (a colour line-up)
      const seen = new Set();
      const pick = o.tint ? [...defs.filter(d => !d.tint).slice(0, 1), ...defs.filter(d => d.tint && !seen.has(d.tint) && seen.add(d.tint))].map(d => ({ ...d, scale: 1, rank: undefined }))
        : defs.filter(d => !d.tint && (d.scale || 1) === 1).slice(0, 1);
      for (const d of (pick.length ? pick : defs.slice(0, 1))) list.push(d);
      if (!defs.length) list.push({ id: 'x_' + n, name: n, family: 'beast', model: n, levels: [5, 5], abilities: [] });
    }
    const made = [];
    list.forEach((d, i) => {
      // up-screen is toward -x-z (the camera sits at +x+y+z), screen-right is +x-z
      const cx = -Math.SQRT1_2, cz = -Math.SQRT1_2, sx = Math.SQRT1_2, sz = -Math.SQRT1_2;
      let x, z;
      if (o.rows) {     // rows up-screen of the hero, o.rows per row, o.gap apart: a line-up facing the camera
        const n = Math.min(o.rows, list.length), col = i % o.rows, row = Math.floor(i / o.rows), nr = Math.ceil(list.length / o.rows);
        const u = (col - (n - 1) / 2) * o.gap, v = (row - (nr - 1) / 2) * o.gap * 1.5 + o.ring;
        x = G.hero.x + sx * u + cx * v; z = G.hero.z + sz * u + cz * v;
      } else {
        const k = list.length, R = o.ring + Math.max(0, k - 8) * 0.35;
        const a = o.circle ? Math.PI * 2 * (i + 0.5) / k : k === 1 ? 0 : -Math.PI * 0.75 + (Math.PI * 1.5) * (i / (k - 1));
        x = G.hero.x + (cx * Math.cos(a) * 0.55 + sx * Math.sin(a)) * R; z = G.hero.z + (cz * Math.cos(a) * 0.55 + sz * Math.sin(a)) * R;
      }
      const m = F.makeMonster(G.world, d, { x, z, level: d.levels?.[0] ?? 5, rank: d.rank });
      m.face = o.rows ? Math.PI / 4 : Math.atan2(G.hero.x - x, G.hero.z - z);
      if (d.id === 'x_' + d.model) m.model = d.model;      // a GLB that is no monster's model (a test build): show the file itself
      if (!o.fight) { m.aggroR = 0; m.ai = 'scripted'; m.speed = 0; }
      made.push({ id: m.id, model: m.model, name: m.name, scale: m.scale, tint: m.tint });
    });
    A.render();
    return { made, zone: G.zoneId, rooms: o.dungeon ? (G.floor?.rooms || []).map((r, i) => `${i}:${r.type} ${r.w}x${r.h} at ${r.cx},${r.cz}`) : null };
  }, { mons: String(opt('mons', 'mon_rat,mon_slime,mon_mimic')).split(','), zone: opt('zone', 'furrowfield'), fight: !!opt('fight', false), tint: !!opt('tint', false), ring: Number(opt('ring', 5)), rows: Number(opt('rows', 0)), circle: !!opt('circle', false), gap: Number(opt('gap', 2.4)), cls: opt('cls', 'bouncer'),
    dungeon: opt('dungeon', false) === true ? 'dun_root_cellar' : opt('dungeon', false), seed: opt('seed', false) ? Number(opt('seed')) : undefined, room: opt('room', false) !== false ? Number(opt('room')) : null, at: opt('at', false) ? String(opt('at')).split(',').map(Number) : null });
  if (!opt('dungeon', false) && (opt('night', false) || opt('clock', false)))      // (the flag was documented in round 2 but never wired up)
    await page.evaluate(c => window.__ad.env.setClock(c), opt('clock', false) ? Number(opt('clock')) : 0.8);
  const zoom = Number(opt('zoom', 1));
  if (zoom !== 1) { const n = Math.round(Math.log(zoom) / Math.log(zoom > 1 ? 1.1 : 0.9)); for (let i = 0; i < n; i++) await page.dispatchEvent('#view', 'wheel', { deltaY: zoom > 1 ? -100 : 100 }); }
  if (opt('kill', false)) await page.evaluate(ids => { const A = window.__ad; for (const id of ids) A.hit(id, 1e7); }, info.made.map(m => m.id));
  const keep = () => page.evaluate(f => { const A = window.__ad; A.heal(); if (f && (!A.G.target || !A.G.target.alive)) A.attackNearest(); }, !!opt('fight', false));
  const wait = Number(opt('wait', 2500));
  for (let t = 0; t < wait; t += 250) { await keep(); await page.waitForTimeout(250); }
  const frames = Number(opt('frames', 1)), every = Number(opt('every', 250));
  for (let i = 0; i < frames; i++) {
    const f = frames === 1 ? out : out.replace(/\.png$/, `-${i + 1}.png`);
    const cl = opt('clip', '') ? String(opt('clip', '')).split(',').map(Number) : null;
    await page.screenshot(cl ? { path: f, clip: { x: cl[0], y: cl[1], width: cl[2], height: cl[3] } } : { path: f });
    console.log('shot', f);
    if (i < frames - 1) { await keep(); await page.waitForTimeout(every); }
  }
  const st = await page.evaluate(() => { const c = document.createElement('canvas').getContext('webgl2'), e = c && c.getExtension('WEBGL_debug_renderer_info');
    return { missing: window.__ad.models.missing, loaded: window.__ad.models.loaded.length, gl: e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', scene: window.__ad.env?.state?.() }; });
  console.log('renderer', st.gl, JSON.stringify(st.scene || {}));
  if (info.rooms) console.log('rooms', info.rooms.join(' | '));
  console.log('spawned', info.made.map(m => `${m.model}${m.scale !== 1 ? '@' + m.scale : ''}${m.tint || ''}`).join(' '));
  console.log('models loaded', st.loaded, 'missing', JSON.stringify(st.missing));
  if (errors.length) { code = 1; console.log('ERRORS\n' + [...new Set(errors)].join('\n')); } else console.log('0 errors');
} catch (e) { code = 1; console.log('FAILED', e.message); if (errors.length) console.log([...new Set(errors)].join('\n')); }
await browser.close(); server.close();
process.exit(code);

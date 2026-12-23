#!/usr/bin/env node
// Contact sheets of a boss in its own dungeon, at the game's own camera and light, with a hero beside it: each tile holds
// one clip at one moment, so an attack or a death can be judged frame by frame.
//
//   node aisle-of-the-damned/tools/art/boss-shots.mjs --boss boss_lich --out sheet.png
//       [--poses idle:0.1,attack:0.3,attack:0.5,death:1]   clip:moment (0..1 of the clip)
//       [--zoom 1.7]     camera zoom (1.7 = the game's default)      [--turn 0,60,180]   extra turns of the boss, degrees
//       [--tile 900x800] size of a tile in screen pixels             [--cols 3]          tiles per row
//       [--dungeon id]   another dungeon                             [--gfx high]        quality tier
//       [--first 3.2]    through the hero's own eyes, from that many metres in front of it
//       [--hero 2.4,3.2] where the hero stands from the boss (x,z)   [--scale 0.6]       sheet scale
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const HOME = { boss_root_king: 'dun_root_cellar', boss_mother_mycel: 'dun_fungal_deeps', boss_lich: 'dun_bone_pantry', boss_freezerburn: 'dun_freezer_aisle', boss_lost_and_found: 'dun_lost_and_found', boss_forklift_wyrm: 'dun_ember_warehouse', boss_doorbuster: 'raid_grand_closing', boss_loss_leader: 'raid_grand_closing', boss_liquidator: 'raid_grand_closing', boss_shelf_sentinel: 'dun_bone_pantry', boss_gristle: 'dun_bone_pantry', boss_kindling_foreman: 'dun_ember_warehouse', boss_pallet_colossus: 'dun_ember_warehouse', boss_rimejaw: 'dun_freezer_aisle', boss_sister_slush: 'dun_freezer_aisle' };
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.stack || e.message || e).slice(0, 500)));
  page.on('console', m => { if (m.type() === 'error' && !/404|GPU stall/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?gfx=${opt('gfx', 'high')}&seed=20261&frozen`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 30000 });
  await page.evaluate(() => window.__ad.newChar({ name: 'Artist', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  await page.addStyleTag({ content: '#hud, #labels, .panel, #popup, body > div:not(#view) { visibility: hidden !important; }' });
  const boss = String(opt('boss', 'boss_root_king')), dungeon = opt('dungeon', HOME[boss]);
  const poses = String(opt('poses', 'idle:0.1,move:0.3,attack:0.28,attack:0.5,hit:0.3,death:1')).split(',').map(s => { const [c, t] = s.split(':'); return { clip: c, t: Number(t) }; });
  const turns = String(opt('turn', '0')).split(',').map(Number);
  const first = Number(opt('first', 0)), [hx, hz] = first ? [first * Math.SQRT1_2, first * Math.SQRT1_2] : String(opt('hero', '2.4,3.2')).split(',').map(Number);
  const [tw, th] = String(opt('tile', '900x800')).split('x').map(Number);
  const info = await page.evaluate(async ({ boss, dungeon, hx, hz }) => {
    const A = window.__ad, G = A.G, F = await import('./js/fight.js'), W = await import('./js/world.js');
    A.setLevel(25); A.closeModals();
    A.teleport('dungeon', { dungeon, seed: 5 });
    const rm = G.floor.rooms.at(-1);
    for (const e of G.world.ents) if (e.kind === 'monster') e.despawn = true;
    F.prune(G.world, e => !e.despawn);
    const def = W.MONSTERS.find(m => m.id === boss) || W.MONSTERS.find(m => m.model === boss);
    const m = F.makeMonster(G.world, def, { x: rm.cx, z: rm.cz - 1, level: 25, rank: 'boss' });
    m.model = boss; m.scale = def.model === boss && def.scale || 1; m.ai = 'scripted'; m.aggroR = 0; m.speed = 0; m.face = Math.atan2(1, 1);
    A.teleport({ x: m.x + hx, z: m.z + hz }); G.hero.face = Math.atan2(-hx, -hz);
    A.freeze(true); A.closeModals(); A.heal(); A.render();
    window.__boss = { id: m.id, x: m.x, z: m.z };
    return window.__boss;
  }, { boss, dungeon, hx, hz });
  if (first) await page.evaluate(() => { window.__ad.camMode('first', Math.PI * 0.25, 0.1); });
  const zoom = Number(opt('zoom', 1.7));
  if (Math.abs(zoom - 1.7) > 0.01) { await page.evaluate(z => { const n = Math.round(Math.abs(Math.log(z / 1.7)) / Math.log(1.1)); for (let i = 0; i < n; i++) document.querySelector('#view').dispatchEvent(new WheelEvent('wheel', { deltaY: z < 1.7 ? 100 : -100 })); }, zoom); }
  await page.waitForTimeout(2500);
  const tiles = [];
  for (const turn of turns) for (const p of poses) {
    await page.evaluate(({ boss, p, turn }) => {
      const A = window.__ad, e = A.G.world.byId(window.__boss.id);
      e.face = Math.PI / 4 + turn * Math.PI / 180;
      const scene = A.env.S.group.parent;
      let o = null; scene.traverse(n => { if (n.name === boss && n.userData.clips) o = n; });
      if (!o) throw Error('the boss is not in the scene');
      o.rotation.y = e.face;
      const cl = o.userData.clips, a = cl[p.clip];
      if (!a) throw Error('no clip ' + p.clip);
      for (const k in cl) cl[k].stop();
      a.reset().setEffectiveWeight(1); a.timeScale = 0; a.play(); a.time = p.t * a.getClip().duration * 0.9999;
      o.userData.update(0);
      A.heal(); A.closeModals();
    }, { boss, p, turn });
    await page.waitForTimeout(350);
    const at = await page.evaluate(({ b }) => {     // the boss on the screen
      const A = window.__ad; A.render();
      let cam = null; A.env.S.group.parent.traverse(n => { if (n.isOrthographicCamera && !cam) cam = n; });
      const f = A.camera(); return { f };
    }, { b: info });
    void at;
    await page.waitForTimeout(200);
    const cx = first ? 960 : 960 - 60, cy = first ? 540 : 540 - 90;
    const x = Math.max(0, Math.min(1920 - tw, cx - tw / 2 + Number(opt('dx', 0)))), y = Math.max(0, Math.min(1080 - th, cy - th / 2 + Number(opt('dy', 0))));
    tiles.push({ label: `${p.clip} ${p.t}${turn ? ' turn ' + turn : ''}`, png: (await page.screenshot({ clip: { x, y, width: tw, height: th } })).toString('base64') });
  }
  const cols = Number(opt('cols', Math.min(3, tiles.length))), sc = Number(opt('scale', 0.6));
  const sheet = await (await browser.newContext({ viewport: { width: Math.round(cols * tw * sc), height: Math.round(Math.ceil(tiles.length / cols) * th * sc) } })).newPage();
  await sheet.setContent(`<body style="margin:0;background:#111;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols},1fr)">${tiles.map(t => `<div style="position:relative;line-height:0"><img style="width:100%" src="data:image/png;base64,${t.png}"><b style="position:absolute;left:6px;top:14px;text-shadow:0 0 4px #000">${t.label}</b></div>`).join('')}</div>`);
  await sheet.waitForTimeout(300);
  const out = path.resolve(String(opt('out', boss + '.png')));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sheet.screenshot({ path: out });
  console.log('shot', out);
} catch (e) { errors.push('tool: ' + (e.stack || e)); }
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); code = 1; }
process.exit(code);

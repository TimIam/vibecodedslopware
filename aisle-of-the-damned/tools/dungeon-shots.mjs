// Pictures of the dungeons in the real game, from all three cameras. For whoever builds their look (docs/DUNGEONS-2.md).
//   node tools/dungeon-shots.mjs --d freezer_aisle --out <dir> [--seed 7] [--modes classic,third,first] [--rooms start,den,gulf,boss]
//        [--yaw 0.8] [--clean] (no interface) [--gfx high] [--empty] (no monsters) [--size 1280x720] [--at x,z] [--js "code run in the page before each picture"]
// Prints page errors and, for each place, draw calls, triangles and the time of a frame. --rooms also takes lair, side, tunnel, door (the boss's), lairdoor and exit (open).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), out = path.resolve(opt('out', 'dungeon-shots')); fs.mkdirSync(out, { recursive: true });
const id = d => /^(dun_|raid_)/.test(d) ? d : d === 'grand_closing' ? 'raid_grand_closing' : 'dun_' + d;
const list = opt('d', 'freezer_aisle').split(','), seeds = String(opt('seed', '7')).split(','), modes = opt('modes', 'classic,third,first').split(','), rooms = opt('rooms', 'start,den,gulf,boss').split(','), [W, H] = opt('size', '1280x720').split('x').map(Number);
const { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: W, height: H } }); let bad = 0;
p.on('pageerror', e => { bad++; console.log('ERROR', e.message); }); p.on('console', m => { const t = m.text(); if (/error|warn/.test(m.type()) && !/404/.test(t)) { bad++; console.log(m.type(), t.slice(0, 1800)); } });
await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
await p.evaluate(async o => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: o.cls, race: o.race, ruleset: 'pve' }); A.closeModals(); A.setLevel(30); A.heal(); if (o.gfx) A.env.setQuality?.(o.gfx); }, { cls: opt('cls', 'butcher'), race: opt('race', 'tuskling'), gfx: opt('gfx', '') });
if (opt('clean', false)) await p.addStyleTag({ content: 'body > *:not(#view):not(canvas) { opacity: 0 !important }' });
for (const d of list) for (const seed of seeds) {
  await p.evaluate(({ d, seed, empty }) => { const A = window.__ad; A.camMode('classic'); A.teleport('dungeon', { dungeon: d, seed }); A.freeze(true); if (empty) A.G.world.ents = A.G.world.ents.filter(e => e.team === A.G.hero.team); A.closeModals(); A.render(); }, { d: id(d), seed: +seed, empty: !!opt('empty', false) });
  await p.evaluate(async () => { const A = window.__ad; await A.env.S.caveReady; const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; i < 80; i++) { A.render(); await new Promise(r => setTimeout(r, 150)); if (i > 8 && !surfaceState().waiting && !A.models.pending) break; } });
  console.log(d, seed, 'build ms', JSON.stringify(await p.evaluate(() => window.__ad.env.S.cave?.ms)));
  for (const place of opt('at', null) ? ['at'] : rooms) {
    const found = await p.evaluate(({ place, at }) => {
      const A = window.__ad, f = A.G.floor; let x, z, yaw = null;
      if (place === 'at') [x, z] = at.split(',').map(Number);
      else if (place === 'tunnel') { const l = f.links.find(l => !l.loop && l.pts.length > 4) || f.links[0], m = Math.floor(l.pts.length / 2); [x, z] = l.pts[m]; const n = l.pts[m + 1] || l.pts[m - 1]; yaw = Math.atan2(x - n[0], z - n[1]); }
      else if (place === 'door' || place === 'lairdoor') { const d = A.env.S.cave.gates.doors.find(d => d.boss === (place === 'door')); if (!d) return null; [x, z] = [d.x - Math.sin(d.rot) * 7, d.z - Math.cos(d.rot) * 7]; yaw = d.rot + Math.PI; }
      else if (place === 'exit') { const b = f.rooms.at(-1), a = Math.atan2(b.cx - f.exit[0], b.cz - f.exit[1]); [x, z] = [f.exit[0] + Math.sin(a) * 6, f.exit[1] + Math.cos(a) * 6]; yaw = a; A.G.dungeonCleared = true; }
      else { const r = f.rooms.find(r => r.type === place); if (!r) return null; [x, z] = [r.cx, r.cz]; if (r.type === 'gulf' && f.bridges.length) { const b = f.bridges.find(b => b.room === r.i) || f.bridges[0]; [x, z] = [b.a[0] + (b.b[0] - b.a[0]) * 0.2, b.a[1] + (b.b[1] - b.a[1]) * 0.2]; yaw = Math.atan2(b.a[0] - b.b[0], b.a[1] - b.b[1]); } else if (r.type === 'boss') { z += r.r * 0.55; yaw = 0; } }
      if (!A.G.world.canStand(x, z)) { const s = f.spots?.[0]; for (let q = 0.5; q < 8; q += 0.5) { let ok = false; for (let k = 0; k < 12 && !ok; k++) { const X = x + Math.cos(k) * q, Z = z + Math.sin(k) * q; if (A.G.world.canStand(X, Z)) { x = X; z = Z; ok = true; } } if (ok) break; } }
      A.G.hero.x = x; A.G.hero.z = z; A.heal(); return { yaw };
    }, { place, at: opt('at', '') });
    if (!found) { console.log(d, seed, place, 'not in this layout'); continue; }
    for (const m of modes) {
      const yaw = opt('yaw', null) != null ? +opt('yaw') : m === 'classic' ? null : found.yaw ?? 0.8;
      const s = await p.evaluate(({ m, yaw, js }) => { const A = window.__ad; A.camMode(m, yaw); if (js) (0, eval)(js); A.render(); A.closeModals(); const r = A.env.renderer || A.renderer, i = r?.info?.render; const t = performance.now(); for (let k = 0; k < 8; k++) A.env.render(1 / 60, A.G.hero); return { ms: +((performance.now() - t) / 8).toFixed(1), calls: i?.calls, tris: i?.triangles }; }, { m, yaw, js: opt('js', '') });
      await p.waitForTimeout(500); await p.evaluate(() => window.__ad.render());
      const f = `${d}-${seed}-${place}-${m}.png`; await p.screenshot({ path: path.join(out, f) }); console.log(f, JSON.stringify(s));
    }
  }
}
await b.close(); server.close(); console.log(bad ? bad + ' problems' : 'no errors'); process.exit(0);

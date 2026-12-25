// What a frame costs in the dungeons, on this machine's graphics card, with the monsters in: the game's step and the drawing, waited for (one pixel is
// read back after each frame), and the true number of draw calls and triangles of the frame, shadows and all. Run it on a quiet machine.
//   node tools/dungeon-perf.mjs [--d all] [--seed 7,53] [--gfx high,low] [--modes classic,third,first] [--rooms den,gulf,lair,boss] [--size 1920x1080] [--n 40] [--gpu high|low]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const a = process.argv, opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const ALL = ['dun_root_cellar', 'dun_fungal_deeps', 'dun_bone_pantry', 'dun_ember_warehouse', 'dun_freezer_aisle', 'dun_lost_and_found', 'raid_grand_closing'], want = opt('d', 'all');
const list = want === 'all' ? ALL : want.split(',').map(d => ALL.find(x => x.endsWith(d))), seeds = opt('seed', '7,53').split(',').map(Number), tiers = opt('gfx', 'high,low').split(','), modes = opt('modes', 'classic,third,first').split(','), rooms = opt('rooms', 'den,gulf,lair,boss').split(','), [W, H] = opt('size', '1920x1080').split('x').map(Number), N = +opt('n', 40);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', opt('gpu', 'high') === 'high' ? '--force_high_performance_gpu' : '--force_low_power_gpu'] }), p = await b.newPage({ viewport: { width: W, height: H } });
p.on('pageerror', e => console.log('ERROR', e.message));
await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
await p.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: 'butcher', race: 'tuskling', ruleset: 'pve' }); A.closeModals(); A.setLevel(30); A.heal(); });
console.log(await p.evaluate(() => { const c = document.querySelector('#view canvas') || document.querySelector('canvas'), gl = c.getContext('webgl2'), e = gl.getExtension('WEBGL_debug_renderer_info'); window.__gl = gl; const C = window.__cnt = { calls: 0, tris: 0 };
  for (const [k, count, inst] of [['drawElements', 1, 0], ['drawArrays', 2, 0], ['drawElementsInstanced', 1, 4], ['drawArraysInstanced', 2, 3]]) { const f = gl[k].bind(gl); gl[k] = (...q) => { C.calls++; if (q[0] === 4) C.tris += q[count] / 3 * (inst ? q[inst] : 1); return f(...q); }; }
  return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown card'; }), `${W}x${H}`);
const sum = {}, q = (v, k) => v.toSorted((x, y) => x - y)[Math.min(v.length - 1, Math.floor(v.length * k))];
for (const gfx of tiers) for (const d of list) for (const seed of seeds) {
  await p.evaluate(({ d, seed, gfx }) => { const A = window.__ad; A.env.setQuality(gfx); A.camMode('classic'); A.teleport('dungeon', { dungeon: d, seed }); A.freeze(true); A.closeModals(); A.render(); }, { d, seed, gfx });
  await p.evaluate(async () => { const A = window.__ad; await A.env.S.caveReady; const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; i < 80; i++) { A.render(); await new Promise(r => setTimeout(r, 120)); if (i > 8 && !surfaceState().waiting && !A.models.pending?.()) break; } });
  for (const room of rooms) for (const mode of modes) {
    const r = await p.evaluate(({ room, mode, N }) => { const A = window.__ad, f = A.G.floor, h = A.G.hero, n = room === 'boss' ? f.rooms.at(-1) : f.rooms.find(n => n.type === room) || null; let x, z;
      if (room === 'gulf' && !n) { const br = f.bridges[0]; if (!br) return null; x = (br.a[0] + br.b[0]) / 2; z = (br.a[1] + br.b[1]) / 2; } else if (!n) return null; else { x = n.px ?? n.cx; z = (n.pz ?? n.cz) + (room === 'boss' || room === 'lair' ? 4 : 0); }
      h.x = x; h.z = z; h.hp = h.maxHp; A.camMode(mode, mode === 'classic' ? null : 0.6, mode === 'classic' ? undefined : 0.3); const px = new Uint8Array(4), gl = window.__gl, C = window.__cnt, t = []; const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let i = 0; i < 25; i++) { h.hp = h.maxHp; A.step(17); A.render(); } sync(); C.calls = C.tris = 0;
      for (let i = 0; i < N; i++) { h.x = x; h.z = z; h.hp = h.maxHp; const t0 = performance.now(); A.step(17); sync(); t.push(performance.now() - t0); }
      return { t, calls: Math.round(C.calls / N), tris: Math.round(C.tris / N) }; }, { room, mode, N });
    if (!r) continue; const k = gfx + ' ' + d, s = sum[k] ||= { t: [], calls: 0, tris: 0, worst: [0, ''] }, m = q(r.t, 0.5); s.t.push(...r.t); if (r.calls > s.calls) s.calls = r.calls; if (r.tris > s.tris) { s.tris = r.tris; s.heavy = `${room} ${mode} seed ${seed}`; } if (m > s.worst[0]) s.worst = [m, `${room} ${mode} seed ${seed}`];
  }
}
for (const [k, s] of Object.entries(sum)) console.log(k.padEnd(26), `frame ${q(s.t, 0.5).toFixed(1)} ms usual, ${q(s.t, 0.95).toFixed(1)} ms slow ones | worst place ${s.worst[0].toFixed(1)} ms (${s.worst[1]}) | most: ${s.calls} calls, ${Math.round(s.tris / 1000)}k triangles (${s.heavy})`);
await b.close(); server.close();

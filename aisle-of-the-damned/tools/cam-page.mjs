// The real game in a browser, for tools/camera-shots.mjs and tools/camera-check.mjs: a small file server, Chrome, a character.
// (glGetProgramiv: three asks whether a shader is ready that a change of zone has already thrown away.)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), { chromium } = createRequire(path.join(root, 'package.json'))('playwright-core');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
export async function open({ size = '1280x720', cls = 'butcher', race = 'hearthfolk', gfx = null, query = '', level = 30 } = {}) {
  const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
  const [width, height] = size.split('x').map(Number), p = await b.newPage({ viewport: { width, height } }), log = []; let bad = 0;
  p.on('pageerror', e => { bad++; log.push(e.message); console.log('ERROR', e.message, (e.stack || '').split('\n')[1] || ''); }); p.on('console', m => { const t = m.text(); if (/error|warn/.test(m.type()) && !/404|willReadFrequently|glGetProgramiv/.test(t)) { bad++; if (log.includes(t)) return; log.push(t); console.log(m.type(), t.slice(0, 900)); } });
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=5&nointro=1${query}`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 240000 });
  await p.evaluate(async o => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: o.cls, race: o.race, ruleset: 'pve' }); A.closeModals(); A.setLevel(o.level); A.heal(); if (o.gfx) A.env.setQuality?.(o.gfx); }, { cls, race, gfx, level });
  const settle = max => p.evaluate(async max => { const A = window.__ad, t0 = performance.now(); await A.env.S.caveReady; const { surfaceState } = await import('/aisle-of-the-damned/js/surfaces.js'); for (let i = 0; performance.now() - t0 < max; i++) { A.render(); await new Promise(r => setTimeout(r, 90)); if (i > 8 && !surfaceState().waiting && !A.models.pending && A.env.S.dressing !== false && performance.now() - t0 > 1800) break; } }, max);
  return {
    p, log, bad: () => bad, settle,
    // place: town, shop, dungeon:<id>, or the id of a field zone
    async go(place, xz = null) {
      await p.evaluate(({ place, xz }) => {
        const A = window.__ad; if (place === 'town' || place === 'shop') A.teleport(place); else if (place.startsWith('dungeon:')) A.teleport('dungeon', { dungeon: place.slice(8), seed: 7 }); else A.teleport('field', { zone: place });
        A.freeze(true); A.closeModals(); if (xz) { const [x, z] = xz.split(',').map(Number); A.G.hero.x = x; A.G.hero.z = z; } A.render();
      }, { place, xz: xz === true ? null : xz });
      await settle(9000);
    },
    shot: (m, yaw, pitch, phase, js) => p.evaluate(async ({ m, yaw, pitch, phase, js }) => {
      const A = window.__ad; A.camMode(m, yaw ?? undefined, pitch); if (A.env.S.clock !== -1) A.env.setClock?.(phase); A.render(); if (js) await (0, eval)(js); A.render(); A.closeModals();
      for (let i = 0; i < 25; i++) { A.render(); await new Promise(r => setTimeout(r, 30)); }
      const gl = A.renderer.getContext(), px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); done();
      // the time of a frame with the machine at its quietest: others are drawing on it too (A.render draws twice)
      const R = A.renderer.info, ts = []; for (let k = 0; k < 12; k++) { const t = performance.now(); A.render(); done(); ts.push((performance.now() - t) / 2); } ts.sort((a, b) => a - b);
      const t = performance.now(); A.render(); const cpu = (performance.now() - t) / 2; done(); R.autoReset = false; R.reset(); A.render(); const i = R.render, r = { ms: +ts[2].toFixed(1), cpu: +cpu.toFixed(1), calls: i.calls >> 1, tris: Math.round(i.triangles / 2000) + 'k' }; R.autoReset = true; return r;
    }, { m, yaw, pitch, phase, js }),
    async close() { await b.close(); server.close(); },
  };
}

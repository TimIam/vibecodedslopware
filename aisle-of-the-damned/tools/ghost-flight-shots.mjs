// Contact sheets of how a ghost flies (js/ghost-flight.js), to look at: headless Chrome, one blank page, no game.
//   node tools/ghost-flight-shots.mjs --out <dir> [--only hover,full] [--calm]
//   node tools/ghost-flight-shots.mjs --hdr [--only ...]     no pictures: count bad pixels as the game's HDR target would hold them
// One PNG a motion: the top row from behind and above through a lens, the next from the side, one from straight behind wherever it heads, the last from the game's own
// steep view without a lens. Each frame is labelled with its time.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const args = process.argv.slice(2), opt = n => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
const out = path.resolve(opt('--out') || 'ghost-flight-shots'), only = opt('--only')?.split(','), calm = args.includes('--calm'), check = args.includes('--hdr');
fs.mkdirSync(out, { recursive: true });

const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222">
<script type="importmap">{"imports":{"three":"/the-endgame-is-3d/vendor/three/build/three.module.js","three/addons/":"/the-endgame-is-3d/vendor/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { ghostFigure } from '/aisle-of-the-damned/js/ghost-view.js';
import { createGhostFlight } from '/aisle-of-the-damned/js/ghost-flight.js';
const W = 300, H = 250, HZ = 60;
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setPixelRatio(1); gl.setSize(W, H);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#5b5573');
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#34492f' }));
scene.add(ground); const grid = new THREE.GridHelper(600, 300, '#4a6342', '#3f5638'); grid.position.y = 0.01; scene.add(grid);
const marker = new THREE.Group(); { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.2, 4, 10).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8a3b2e' })); m.position.y = 0.22; marker.add(m); } scene.add(marker);

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// a motion: vel(t) -> [vx, vy, vz]; face follows the velocity unless given
const M = {
  hover:  { y: 1.2, at: [0.3, 1.1, 1.9, 2.7, 3.5, 4.3], vel: () => [0, 0, 0], zoom: 0.8 },
  start:  { y: 1.2, at: [0.5, 0.65, 0.8, 1.0, 1.25, 1.8], vel: t => [0, 0, 12.8 * ss(0.5, 1.1, t)] },
  full:   { y: 1.2, at: [2, 2.12, 2.24, 2.36, 2.48, 2.6], vel: () => [0, 0, 12.8] },
  half:   { y: 1.2, at: [2, 2.15, 2.3, 2.45, 2.6, 2.75], vel: () => [0, 0, 5] },
  turn:   { y: 1.2, at: [1.0, 1.15, 1.35, 1.6, 2.0, 2.4], vel: t => { const a = 2.4 * clamp(t - 1, 0, 1.3); return [10 * Math.sin(a), 0, 10 * Math.cos(a)]; } },
  scurve: { y: 1.2, at: [1.0, 1.35, 1.7, 2.05, 2.4, 2.75], vel: t => { const a = 0.9 * Math.sin((t - 1) * 3); return [11 * Math.sin(a), 0, 11 * Math.cos(a)]; } },
  climb:  { y: 1, at: [0.6, 0.8, 1.0, 1.2, 1.4, 1.6], vel: t => [0, 11 * ss(0.4, 0.9, t), 2 * ss(0.4, 0.9, t)] },
  dive:   { y: 26, at: [0.6, 0.8, 1.0, 1.2, 1.4, 1.6], vel: t => [0, -10 * ss(0.4, 0.9, t), 6 * ss(0.4, 0.9, t)] },
  brake:  { y: 1.2, at: [1.5, 1.66, 1.78, 1.92, 2.15, 2.6], vel: t => [0, 0, 12.8 * (1 - ss(1.5, 1.8, t))] },
  strafe: { y: 1.2, at: [1.0, 1.6], vel: () => [9, 0, 0], face: () => 0 },
  back:   { y: 1.2, at: [1.0, 1.6], vel: () => [0, 0, -8], face: () => 0 },
  approach: { y: 1.2, body: [0, 0, 14], at: [0.5, 0.9, 1.3, 1.7, 2.2, 3.0], vel: (t, p) => { const d = 13.3 - p.z; return [0, 0, clamp(d * 1.7, 0, 9)]; } },
  enter:  { y: 1.2, body: [0, 0, 1.5], enter: 1, at: [1.02, 1.12, 1.22, 1.32, 1.42, 1.52], vel: () => [0, 0, 0], zoom: 1.15 },
};
const lens = new THREE.PerspectiveCamera(36, W / H, 0.1, 500), flat = new THREE.OrthographicCamera(-W / 90, W / 90, H / 90, -H / 90, 0.1, 500);
const VIEWS = {
  behind: (p, z) => { lens.position.set(p.x - 1.6 * z, p.y + 0.8 + 2.6 * z, p.z - 6.2 * z); lens.lookAt(p.x, p.y + 0.55, p.z - 0.3); return lens; },
  side:   (p, z) => { lens.position.set(p.x - 7.4 * z, p.y + 1.5, p.z - 0.5); lens.lookAt(p.x, p.y + 0.6, p.z - 0.5); return lens; },
  chase:  (p, z, face) => { lens.position.set(p.x - 5.5 * Math.sin(face) * z, p.y + 2.4 * z, p.z - 5.5 * Math.cos(face) * z); lens.lookAt(p.x, p.y + 0.7, p.z); return lens; },
  above:  (p, z) => { flat.zoom = 0.9 / z; flat.updateProjectionMatrix(); flat.position.set(p.x - 9, p.y + 0.8 + 13, p.z - 8); flat.lookAt(p.x, p.y + 0.6, p.z); return flat; },
};
// one motion seen through one camera; frame(camera, t) is called after every step until it returns false
function play(name, calm, view, frame) {
  const m = M[name];
  let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const fig = ghostFigure(); scene.add(fig);
  const fl = createGhostFlight(fig, { scene, calm: () => calm }), p = new THREE.Vector3(0, m.y, 0);
  const body = m.body ? { x: m.body[0], y: m.body[1], z: m.body[2] } : null; marker.visible = !!body; if (body) marker.position.set(body.x, body.y, body.z);
  let face = 0, entered = null, from = null;
  for (let f = 0; ; f++) {
    const t = f / HZ, dt = 1 / HZ, [vx, vy, vz] = m.vel(t, p);
    if (m.enter && t >= m.enter && !entered) { entered = t; from = p.clone(); fl.enter(from, body, 0.55); }
    if (entered !== null) { const k = ss(0, 0.6, (t - entered) / 0.55); p.set(from.x + (body.x - from.x) * k, from.y + (body.y - from.y) * k, from.z + (body.z - from.z) * k); }
    else { p.x += vx * dt; p.y += vy * dt; p.z += vz * dt; }
    if (m.face) face = m.face(t); else if (Math.hypot(vx, vz) > 0.5) face = Math.atan2(vx, vz);
    fig.position.copy(p); fig.rotation.y = face;
    fl.update(dt, { x: p.x, y: p.y, z: p.z, vx, vy, vz, face, floor: 0, body });
    if (frame(VIEWS[view](p, m.zoom || 1, face), t) === false) break;
  }
  fl.dispose(); scene.remove(fig);
}
window.sheet = (name, calm) => {
  const m = M[name], views = Object.keys(VIEWS), sheet = document.createElement('canvas'); sheet.width = W * m.at.length; sheet.height = H * views.length;
  const g = sheet.getContext('2d');
  views.forEach((view, row) => {
    let i = 0;
    play(name, calm, view, (cam, t) => {
      if (t < m.at[i] - 1e-6) return;
      gl.render(scene, cam); g.drawImage(gl.domElement, i * W, row * H);
      g.fillStyle = '#fff'; g.font = '13px monospace'; g.fillText(name + ' ' + view + ' t=' + t.toFixed(2), i * W + 6, row * H + 16);
      g.strokeStyle = '#000'; g.strokeRect(i * W + 0.5, row * H + 0.5, W, H); return ++i < m.at.length;
    });
  });
  return sheet.toDataURL('image/png');
};
// The game draws into a half float target with multisampling and then blooms it, so one pixel that is not a number becomes a
// glowing blob. Draw every third frame of a motion the same way and count the values that are not finite or are absurd.
const hdrTarget = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 }), hdrPixels = new Uint16Array(W * H * 16);
window.hdr = (name, calm) => {
  const end = M[name].at.at(-1) + 0.6; let bad = 0, frames = 0;
  for (const view of Object.keys(VIEWS)) { let f = 0; play(name, calm, view, (cam, t) => {
    if (f++ % 3) return t < end;
    gl.setRenderTarget(hdrTarget); gl.render(scene, cam); gl.readRenderTargetPixels(hdrTarget, 0, 0, W * 2, H * 2, hdrPixels); gl.setRenderTarget(null); frames++;
    for (const h of hdrPixels) if ((h & 0x7c00) === 0x7c00 || THREE.DataUtils.fromHalfFloat(h) > 4) bad++;
    return t < end;
  }); }
  return { bad, frames };
};
window.cost = () => {
  const figs = [...Array(30)].map(() => { const f = ghostFigure(); scene.add(f); return [f, createGhostFlight(f, { scene })]; });
  const run = (n, o) => { const t0 = performance.now(); for (let k = 0; k < n; k++) figs.forEach(([f, fl], i) => { const z = k * 0.2; f.position.set(i, 1, z); fl.update(1 / 60, { x: i, y: 1, z, face: 0, floor: 0, ...o }); }); return (performance.now() - t0) * 1000 / (n * figs.length); };
  run(200, { vz: 12 });
  const r = { flying: run(1000, { vz: 12 }), near: run(1000, { vz: 12, body: { x: 0, y: 0, z: 205 } }), hover: run(1000, {}) };
  figs.forEach(([f, fl]) => { fl.dispose(); scene.remove(f); });
  return r;
};
window.names = Object.keys(M); window.ready = true;
</script>`;

const types = { '.js': 'text/javascript' };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (p === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  const f = path.join(root, p); if (!f.startsWith(root + path.sep) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', e => { failed = true; console.log('ERROR', e.message); }); page.on('console', m => { if (/error|warn/.test(m.type()) && !/404/.test(m.text())) console.log(m.type(), m.text().slice(0, 900)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  let total = 0;
  for (const n of await page.evaluate(() => window.names)) {
    if (only && !only.includes(n)) continue;
    if (check) { const r = await page.evaluate(([n, c]) => window.hdr(n, c), [n, calm]); total += r.bad; console.log(`${n}: ${r.bad} bad values in ${r.frames} frames`); continue; }
    const url = await page.evaluate(([n, c]) => window.sheet(n, c), [n, calm]);
    const file = path.join(out, n + (calm ? '-calm' : '') + '.png'); fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64')); console.log(file);
  }
  if (check) { console.log('bad values (not finite or > 4) in all: ' + total); if (total) failed = true; }
  else { const c = await page.evaluate(() => window.cost()); console.log('microseconds per update: ' + Object.entries(c).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', ')); }
} finally { await browser.close(); server.close(); }
if (failed) process.exitCode = 1;

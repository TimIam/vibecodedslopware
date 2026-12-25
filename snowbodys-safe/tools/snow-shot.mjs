// Photographs the ground on its own: real engine, real level layout, grey blocks for cover, a field of test prints.
//   node tools/snow-shot.mjs [level|test] [out folder] [--q=high] [--cam=over,prints,ice,wide,low,line,far,storm,top] [--size=1600x900] [--fps] [--check] [--at=x,y,z,tx,ty,tz] [--base=url]
// Prints console errors, draw statistics and any shader failure. Exit code 1 if something went wrong.
import { chromium } from 'playwright-core';
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2), flag = n => args.find(a => a.startsWith(`--${n}=`))?.split('=').slice(1).join('='), plain = args.filter(a => !a.startsWith('--'));
const level = plain[0] || 'test', out = path.resolve(plain[1] || 'snow-shots'), q = flag('q') || 'high', [W, H] = (flag('size') || '1600x900').split('x').map(Number);
const cams = (flag('cam') || 'over,prints,ice,wide').split(','), base = flag('base') || 'http://localhost:3344/snowbodys-safe/';
fs.mkdirSync(out, { recursive: true });

const page_html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#000}canvas{width:100vw;height:100vh;display:block}</style>
<script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/examples/jsm/"}}</script><canvas id=c></canvas>
<script type="module">
import * as THREE from 'three';
import { createEngine } from './js/render/engine.js';
import { createSnow } from './js/render/snow.js';
import { surfacesReady, setStoreQuality } from './js/render/surface-store.js';
const id = ${JSON.stringify(level)}, q = ${JSON.stringify(q)};
// a made-up yard with every kind of ground in it
const test = { id: 'test', name: 'Test', size: { w: 34, l: 50 }, seed: 1,
  height: (x, z) => 0.35 * Math.sin(x * 0.13) * Math.cos(z * 0.11) + Math.max(0, Math.hypot(x, z) - 36) ** 2 * 0.004,
  surface: (x, z) => Math.hypot(x + 6, (z - 8) * 1.4) < 6 ? 'ice' : x > 8 && x < 14 ? 'road' : x > 0 && x < 5 && z > 12 && z < 20 ? 'deck' : 'snow',
  snow: (x, z) => { const s = test.surface(x, z); return s === 'snow' ? 0.18 : s === 'ice' ? 0 : 0.012; },
  colliders: [{ id: 'a', t: 'box', x: 3, y: 0.5, z: 5, hx: 1.2, hy: 0.6, hz: 0.5, ry: 0.4 }, { id: 'b', t: 'cyl', x: -4, y: -0.3, z: -3, r: 0.7, h: 1.6 }],
  wind: { x: 2, z: 0.7, gust: 1, turb: 0.5 }, light: 'golden' };
const level = id === 'test' ? test : (await import('./js/shared/levels/' + id + '.js')).default;
const engine = createEngine(document.getElementById('c'), q); engine.setMood?.(level.light); engine.setArea?.(level.size); setStoreQuality(q);
const t0 = performance.now(), snow = createSnow(engine, level); const built = Math.round(performance.now() - t0);
engine.scene.add(snow.mesh);
const grey = new THREE.MeshStandardMaterial({ color: 0x8a5a48, roughness: 0.7 });
for (const c of level.colliders) { const m = new THREE.Mesh(c.t === 'box' ? new THREE.BoxGeometry(c.hx * 2, c.hy * 2, c.hz * 2) : new THREE.CylinderGeometry(c.r, c.r, c.h, 24), grey);
  m.position.set(c.x, c.t === 'box' ? c.y : c.y + c.h / 2, c.z); m.rotation.y = c.ry || 0; m.castShadow = m.receiveShadow = true; if (Math.max(c.hx || 0, c.hz || 0) < 14) engine.scene.add(m); }
// A stand-in player, so sizes can be judged.
const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 1.2, 6, 16), new THREE.MeshStandardMaterial({ color: 0x2f5f9a, roughness: 0.6 })); man.castShadow = true; engine.scene.add(man);
function walk(x, z, a, n, step = 0.72) { const dx = Math.sin(a), dz = Math.cos(a); for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; snow.stamp(x + dx * i * step - dz * s * 0.13, z + dz * i * step + dx * s * 0.13, 0.11, 0.055, dx, dz, 'boot'); } }
function roll(x, z, a, n) { const dx = Math.sin(a), dz = Math.cos(a); for (let i = 0; i < n; i++) snow.stamp(x + dx * i * 0.15, z + dz * i * 0.15, 0.3, 0.07, dx, dz, 'furrow'); }
function prints(x, z) { walk(x - 1.2, z - 4, 0.12, 12); walk(x + 3, z - 3, -0.7, 14); roll(x - 2.6, z - 1, 0.5, 22); for (const [a, b, r] of [[0.6, 0.4, 0.17], [1.5, 1.6, 0.13], [-0.4, 2.2, 0.2], [2.2, -0.6, 0.15]]) snow.stamp(x + a, z + b, r, 0.06, 0, 0, 'crater'); snow.stamp(x + 1.9, z + 3.2, 0.9, 0.075, 0.4, 1, 'angel'); snow.stamp(x - 3.4, z + 2.6, 0.9, 0.07, 1, 0.3, 'body'); }
window.go = async (name) => {
  snow.clear(); let ix = 0, iz = 0, best = 1e9; for (let x = -15; x < 16; x += 0.5) for (let z = 2; z < 22; z += 0.5) if (level.surface(x, z) === 'ice' && level.surface(x + 2, z) === 'ice' && level.surface(x - 2, z) === 'ice' && Math.hypot(x, z - 9) < best) { best = Math.hypot(x, z - 9); ix = x; iz = z; }
  let sx = 0, sz = 10, far = -1; for (let x = -12; x < 13; x++) for (let z = 4; z < 21; z++) { let d = level.surface(x, z) === 'snow' && level.surface(x + 2, z) === 'snow' && level.surface(x - 2, z) === 'snow' ? 6 : 0; for (const c of level.colliders) d = Math.min(d, Math.hypot(x - c.x, z - c.z) - (c.r || Math.max(c.hx, c.hz))); if (d > far) { far = d; sx = x; sz = z; } }
  const onIce = name === 'ice', x = onIce ? ix : sx, z = onIce ? iz : sz, y = snow.heightAt(x, z), at = {
    over: [[x + 0.7, 2.0, z - 5.2], [x, 0.9, z + 3]], prints: [[x + 0.4, 1.7, z - 2.6], [x + 0.2, 0, z + 0.8]], close: [[x - 0.6, 0.9, z - 2.8], [x - 0.9, 0, z - 1.6]], ice: [[x, 1.7, z - 3.4], [x, 0, z + 0.6]], low: [[x + 1, 0.5, z - 4], [x, 0.2, z + 2]],
    wide: [[-20, 9, -26], [0, 0, 2]], line: [[2.5, 2.0, -4.5], [-1, 0, 2]], far: [[0, 1.8, -24], [0, 1, 20]], storm: [[x + 0.7, 2.0, z - 5.2], [x, 0.9, z + 3]], top: [[x, 9, z - 1], [x, 0, z]], at: [[0, 0, 0], [0, 0, 0]] }[name];
  prints(x, z); walk(-3, -4, 0.3, 12); const cam = engine.camera, g = ['wide', 'far', 'line'].includes(name) ? snow.heightAt(at[0][0], at[0][2]) : y;
  man.position.set(x - 0.6, snow.heightAt(x - 0.6, z + 4) + 0.83, z + 4); cam.fov = 62; cam.position.set(at[0][0], g + at[0][1], at[0][2]); cam.lookAt(at[1][0], y + at[1][1], at[1][2]); const e = ${JSON.stringify((flag('at') || '').split(',').map(Number))}; if (name === 'at') { cam.position.set(e[0], e[1], e[2]); cam.lookAt(e[3], e[4], e[5]); }
  cam.updateProjectionMatrix();
  const storm = name === 'storm' ? 0.8 : 0; if (engine.fx) engine.fx.storm = storm;
  for (let i = 0; i < 40; i++) { snow.update(storm ? 0.4 : 0.03, cam, storm); if (i > 30) { engine.render(0.03); await new Promise(requestAnimationFrame); } }
  return { ...snow.stats(), calls: engine.stats?.calls, built };
};
// GPU cost of the ground: frames finished with readPixels, with and without it
window.cost = async () => { const gl = engine.renderer.getContext(), b = new Uint8Array(4), run = n => { const t = performance.now(); for (let i = 0; i < n; i++) { snow.update(0.016, engine.camera, 0); engine.render(0.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); } return (performance.now() - t) / n; };
  run(20); const a = run(60); snow.mesh.visible = false; run(5); const c = run(60); snow.mesh.visible = true; return { withGround: +a.toFixed(2), without: +c.toFixed(2), gpu: engine.gpu }; };
// Holes, leaks and errors: the ground alone over pure magenta from 60 places, then hard use of the whole interface
window.check = async () => { const r = engine.renderer, bad = [], gl = r.getContext(), rt = new THREE.WebGLRenderTarget(640, 360), px = new Uint8Array(640 * 360 * 4), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(65, 16 / 9, 0.1, 400);
  sc.background = new THREE.Color(1, 0, 1); sc.add(new THREE.HemisphereLight(0xffffff, 0xffffff, 2)); sc.add(snow.mesh); let holes = 0;
  prints(0, 10); for (let i = 0; i < 60; i++) { const a = i * 2.4, d = 2 + i * 0.4, x = Math.sin(a) * d, z = Math.cos(a) * d; cam.position.set(x, snow.heightAt(x, z) + 1 + (i % 7) * 1.5, z); cam.lookAt(x + Math.sin(a * 3) * 5, snow.heightAt(x, z) - 4, z + Math.cos(a * 3) * 5); cam.updateMatrixWorld();
    snow.update(0.016, cam, 0); r.setRenderTarget(rt); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, 640, 360, px); r.setRenderTarget(null); const m = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), v = new THREE.Vector3();
    for (let k = 0; k < 360 * 640; k++) if (px[k * 4] > 200 && px[k * 4 + 1] < 20 && px[k * 4 + 2] > 200) { v.set((k % 640) / 320 - 1, Math.floor(k / 640) / 180 - 1, 0.5).unproject(cam).sub(cam.position).normalize(); if (v.y < -0.35) holes++; } }
  if (holes) bad.push(holes + ' hole pixels');
  let low = 1e9, high = -1e9; for (let x = -17; x < 17; x += 0.25) for (let z = -25; z < 25; z += 0.25) { const d = snow.heightAt(x, z) - level.height(x, z); low = Math.min(low, d); high = Math.max(high, d); }
  for (let i = 0; i < 5000; i++) snow.stamp(Math.sin(i) * 16, Math.cos(i * 1.7) * 24, 0.05 + (i % 9) * 0.1, 0.05, Math.sin(i), Math.cos(i)); snow.stamp(NaN, 0, 1, 1); snow.stamp(900, 0, 1, 1); snow.stamp(0, 0, 0.1, 0.05, 1, 0, 'nonsense');
  for (const n of ['low', 'ultra', 'medium', 'high']) { engine.setQuality(n); for (let i = 0; i < 4; i++) { snow.update(0.05, engine.camera, 1); engine.render(0.05); } if (snow.stats().quality !== n) bad.push('quality ' + n); }
  const err = gl.getError(); if (err) bad.push('gl error ' + err); const before = r.info.memory.textures; const again = createSnow(engine, level); again.update(0.1, engine.camera); again.dispose(); if (r.info.memory.textures > before) bad.push('textures leak ' + before + ' to ' + r.info.memory.textures);
  const t = performance.now(); for (let i = 0; i < 300; i++) { for (let k = 0; k < 8; k++) snow.stamp(k, i * 0.05, 0.11, 0.05, 0, 1); snow.update(0.016, engine.camera, 0); } return { bad, snowAboveFeet: [low, high].map(v => +v.toFixed(3)), updateCpuMs: +((performance.now() - t) / 300).toFixed(3) }; };
window.snow = snow; window.engine = engine; window.THREE = THREE; engine.resize?.(); await surfacesReady(); window.ready = true;
</script>`;

const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || /THREE|ERROR|warning X/i.test(t)) { if (m.type() === 'error') bad++; console.log(m.type() + ':', t.slice(0, 1800)); } });
  page.on('pageerror', e => { bad++; console.log('pageerror:', e.message); });
  await page.route('**/__snow.html', r => r.fulfill({ contentType: 'text/html', body: page_html }));
  await page.goto(base + '__snow.html'); await page.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const c of cams) {
    console.log(c, JSON.stringify(await page.evaluate(n => window.go(n), c)));
    const f = path.join(out, `${level}-${c}-${q}.png`); await page.screenshot({ path: f }); console.log(f);
  }
  if (args.includes('--fps')) console.log('ms a frame', JSON.stringify(await page.evaluate(() => window.cost())));
  if (args.includes('--check')) { const r = await page.evaluate(() => window.check()); console.log('check', JSON.stringify(r)); bad += r.bad.length; }
} catch (e) { bad++; console.log(String(e)); }
await browser.close(); process.exit(bad ? 1 : 0);

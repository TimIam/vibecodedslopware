// A sheet of every surface: a ball, a cube and a hanging cloth (or a skinned arm) of each, in three lights, as PNGs.
//   node tools/surface-sheet.mjs [out folder] [only,these,surfaces] [golden,night,overcast] [low|medium|high|ultra] [close]
// Needs the dev server on 3344. `close` puts the camera half a metre from one sample at a time. Prints how long painting took,
// how many shaders were made and any shader or console error; exit 1 if there was one.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const [out = 'surface-sheet', only = '', lights = 'golden,night,overcast', quality = 'high', close = ''] = process.argv.slice(2), HERE = 'http://localhost:3344/snowbodys-safe/';
fs.mkdirSync(out, { recursive: true });
const page$ = `<!doctype html><style>body{margin:0;background:#000}canvas{display:block}</style><script type="importmap">{"imports":{"three":"${HERE}vendor/three/build/three.module.js"}}</script><canvas id=c></canvas>`;

async function scene({ HERE, only, quality }) {
  const THREE = await import('three'), S = await import(HERE + 'js/render/surfaces.js'), { NAMES } = await import(HERE + 'js/render/surface-list.js');
  S.setSurfaceQuality(quality); const names = (only ? only.split(',') : [...NAMES, 'team', 'team2', 'team_knit', 'glass', 'glow_ffb050']), COLS = Math.min(7, names.length), ROWS = Math.ceil(names.length / COLS);
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true }); r.setSize(1680, 1050); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
  r.debug.onShaderError = (gl, p, v, f) => console.error('SHADER ' + gl.getShaderInfoLog(f) + gl.getShaderInfoLog(v) + gl.getProgramInfoLog(p));
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(36, 1.6, 0.05, 200), sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(), lamp = new THREE.PointLight(0xffa550, 0, 12, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, far: 60 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sc.add(sun, sun.target, hemi, lamp); sc.fog = new THREE.Fog(0xffffff, 20, 90);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial()); ground.receiveShadow = true; sc.add(ground);
  ground.material.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;'); S.snowShade(sh, { pos: 'vW' }); };
  // things shaded the way the modellers will: grey hollows in the vertex colours, no colour of their own
  const shade = (g, f) => { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = f(p.getX(i), p.getY(i), p.getZ(i)); a.fill(k, i * 3, i * 3 + 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const round = () => { const g = new THREE.BoxGeometry(0.62, 0.62, 0.62, 12, 12, 12), p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); q.copy(v).clampScalar(-0.27, 0.27); v.sub(q).normalize().multiplyScalar(0.04).add(q); p.setXYZ(i, v.x, v.y, v.z); g.attributes.normal.setXYZ(i, ...v.sub(q).normalize().toArray()); } return g; };
  const drape = () => { const g = new THREE.PlaneGeometry(0.7, 0.95, 60, 60), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 17 + y * 1.5) * 0.045 * (0.6 - y) + Math.sin(x * 7 - 1) * 0.03); } const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7, (1 - uv.getY(i)) * 0.95); g.computeVertexNormals(); return g; };
  const ballG = shade(new THREE.SphereGeometry(0.42, 64, 40), (x, y) => 0.72 + 0.28 * Math.min(1, (y + 0.42) / 0.5)), boxG = shade(round(), (x, y) => 0.7 + 0.3 * Math.min(1, (y + 0.31) / 0.4)), clothG = shade(drape(), () => 1), spots = [];
  names.forEach((n, i) => { const X = (i % COLS - (COLS - 1) / 2) * 2.05, Z = -Math.floor(i / COLS) * 2.3, pre = /^(team|glow|glass$)/.test(n) ? '' : 'srfw_';
    const add = (geo, nm, x, y, z, ry) => { const m = new THREE.Mesh(geo.clone(), new THREE.MeshStandardMaterial({ name: nm, vertexColors: true, side: geo === clothG ? 2 : 0 })); m.position.set(X + x, y, Z + z); m.rotation.y = ry; m.userData.i = i; m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); S.dress(g, { team: i % 2 }); sc.add(g); return m; };
    add(ballG, pre + n, -0.5, 0.42, 0.25, 0); add(boxG, pre + n, 0.42, 0.31, 0.2, 0.5); add(clothG, pre && pre !== '' ? 'srf_' + n : n, 0.05, 1.05, -0.55, 0.12); spots.push([X, Z]); });
  // proof of instancing with instance colours, and of a skinned sleeve
  const L = {
    golden: () => { sun.position.set(-18, 9, 12); sun.color.set('#ffb46b'); sun.intensity = 5; hemi.color.set('#8fb4ee'); hemi.groundColor.set('#a58f8a'); hemi.intensity = 1.5; lamp.intensity = 0; sc.background = new THREE.Color('#c9b7b4'); r.toneMappingExposure = 0.8; },
    night: () => { sun.position.set(10, 16, -8); sun.color.set('#9dbdff'); sun.intensity = 1.1; hemi.color.set('#3a5590'); hemi.groundColor.set('#1c2238'); hemi.intensity = 1.1; lamp.position.set(-1, 3, 1.5); lamp.intensity = 40; sc.background = new THREE.Color('#0b1428'); r.toneMappingExposure = 1; },
    overcast: () => { sun.position.set(3, 20, 6); sun.color.set('#e8eef6'); sun.intensity = 0.9; hemi.color.set('#cfdcec'); hemi.groundColor.set('#9aa3ae'); hemi.intensity = 3; lamp.intensity = 0; sc.background = new THREE.Color('#c2cddb'); r.toneMappingExposure = 0.85; },
  };
  await S.surfacesReady(); const wide = () => { const d = (ROWS * 2.3 + 6.2) * Math.max(0.55, COLS / 7); cam.position.set(0, d * 0.62, d * 0.95 - ROWS * 0.9); cam.lookAt(0, 0.25, -(ROWS - 1) * 1.12); };
  window.shot = (light, i, dx = 0) => { L[light](); sc.fog.color.copy(sc.background); sc.traverse(o => { if (o.userData.i !== undefined) o.visible = i == null || o.userData.i === i; }); if (i == null) wide(); else { const [x, z] = spots[i]; cam.position.set(x + 0.1 + dx, 1.0, z + 2.3); cam.lookAt(x, 0.68, z); } r.render(sc, cam); r.render(sc, cam); return { info: S.surfaceInfo(), programs: r.info.programs.length, calls: r.info.render.calls }; };
  return names;
}
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 1680, height: 1050 } }); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { bad++; console.log(m.type(), m.text().slice(0, 1500)); } }); p.on('pageerror', e => { bad++; console.log('pageerror', e.message); });
  await p.route('**/surface-sheet.html', r => r.fulfill({ contentType: 'text/html', body: page$ })); await p.goto(HERE + 'surface-sheet.html');
  const names = await p.evaluate(scene, { HERE, only, quality });
  for (const l of lights.split(',')) for (const i of close ? names.keys() : [null]) { const info = await p.evaluate(([l, i]) => window.shot(l, i), [l, i]); const f = path.join(out, `${i == null ? 'sheet' : names[i]}-${l}${quality === 'high' ? '' : '-' + quality}.png`); await p.screenshot({ path: f }); if (i == null || !i) console.log(f, JSON.stringify(info)); }
} finally { await b.close(); }
process.exit(bad ? 1 : 0);

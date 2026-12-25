#!/usr/bin/env node
// Does a surface stay put on something that moves? A real monster, in the same stride and the same light, is drawn at
// several spots with the camera moved along; every picture must match the first. The same for a plain mesh it carries.
//   node tools/art/surfaces-walk.mjs [model.glb] [out.png]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../', import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright-core');
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const page = '<script type="importmap">{"imports":{"three":"/the-endgame-is-3d/vendor/three/build/three.module.js","three/addons/":"/the-endgame-is-3d/vendor/three/examples/jsm/"}}</script>';
const sv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, u); if (u === '/t.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page); } if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => sv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }); let bad = 0;
try {
  const p = await b.newPage(); p.on('pageerror', e => { bad++; console.log('PAGE', String(e.stack || e).slice(0, 600)); }); p.on('console', m => { if (/SHADER/.test(m.text())) { bad++; console.log(m.text().slice(0, 900)); } });
  await p.goto(`http://127.0.0.1:${sv.address().port}/t.html`);
  const res = await p.evaluate(async url => {
    const THREE = await import('three'), L = await import('/aisle-of-the-damned/js/surfaces.js'), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const r = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), N = 384; r.setSize(N, N); r.debug.onShaderError = (gl, q, v, f) => console.error('SHADER ' + gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f));
    const g = await new GLTFLoader().loadAsync(url), scene = new THREE.Scene(), who = new THREE.Group(); let skins = 0; who.add(g.scene); scene.add(who);
    g.scene.traverse(o => { if (!o.isMesh) return; if (o.isSkinnedMesh) skins++; o.frustumCulled = false; const m = new THREE.MeshStandardMaterial({ color: '#8a7a66', roughness: 1 }); m.name = 'srfw_hide'; o.material = L.dress(m, { projected: true }); });
    const held = new THREE.MeshStandardMaterial({ color: '#8a7a66' }); held.name = 'srfw_timber'; const box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()).length(), mid = box.getCenter(new THREE.Vector3());
    const club = new THREE.Mesh(new THREE.BoxGeometry(size * 0.12, size * 0.7, size * 0.12), L.dress(held)); club.position.set(mid.x + size * 0.45, mid.y, mid.z); who.add(club);
    scene.add(new THREE.AmbientLight('#fff', 1.4)); const sun = new THREE.DirectionalLight('#fff', 2); sun.position.set(2, 5, 3); scene.add(sun);
    const mix = new THREE.AnimationMixer(g.scene), clip = g.animations.find(a => /walk|run|move/i.test(a.name)) || g.animations[0]; if (clip) { mix.clipAction(clip).play(); mix.setTime(clip.duration * 0.3); }
    await L.preloadSurfaces(['hide', 'timber']); const s = size * 0.62, cam = new THREE.OrthographicCamera(-s, s, s, -s, 0.1, 200), px = [], shots = [];
    for (const [x, z] of [[0, 0], [3, 0], [0, 4.5], [-37, 61]]) { who.position.set(x, 0, z); cam.position.set(x + mid.x + 6, mid.y + 7, z + mid.z + 9); cam.lookAt(x + mid.x, mid.y, z + mid.z); r.setClearColor('#445', 1); r.render(scene, cam); const c = document.createElement('canvas'); c.width = c.height = N; const k = c.getContext('2d'); k.drawImage(r.domElement, 0, 0); px.push(k.getImageData(0, 0, N, N).data); shots.push(c); }
    const all = document.createElement('canvas'); all.width = N * shots.length; all.height = N; shots.forEach((c, i) => all.getContext('2d').drawImage(c, i * N, 0));
    const diff = px.slice(1).map(d => { let sum = 0, n = 0, m = [0, 0]; for (let i = 0; i < d.length; i += 4) { const e = Math.abs(d[i] - px[0][i]) + Math.abs(d[i + 1] - px[0][i + 1]) + Math.abs(d[i + 2] - px[0][i + 2]); if (d[i] === 68 && d[i + 1] === 68 && d[i + 2] === 85) continue; n++; sum += e / 3; m[0] += d[i + 1]; m[1] += px[0][i + 1]; } return { pixels: n, meanDiff: +(sum / n).toFixed(2), tone: +(m[0] / m[1]).toFixed(3) }; });
    return { clip: clip?.name, skins, diff, png: all.toDataURL('image/png') };
  }, '/aisle-of-the-damned/' + (process.argv[2] || 'assets/blockout/mon_wolf.glb'));
  console.log('clip', res.clip, 'skinned meshes', res.skins); if (!res.skins) { bad++; console.log('FAIL no skinned mesh in this model'); }
  for (const d of res.diff) { const ok = d.pixels > 3000 && d.meanDiff < 1.5; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', JSON.stringify(d)); }
  if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(res.png.split(',')[1], 'base64'));
} finally { await b.close(); sv.close(); }
process.exit(bad ? 1 : 0);

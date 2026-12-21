#!/usr/bin/env node
// Does the library hold in every setting a model meets? Draws one surface plain, instanced, instanced + tinted, skinned,
// with the see-through window before and after dressing, with the wind patch, cloned, transparent, double-sided and
// at every quality, reads pixels back, and fails on any shader error, blank draw, or a mean tone that moves.
//   node tools/art/surfaces-check.mjs [surface]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../../', import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright-core');
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }, sv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (q.url === '/t.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<script type="importmap">{"imports":{"three":"/the-endgame-is-3d/vendor/three/build/three.module.js","three/addons/":"/the-endgame-is-3d/vendor/three/examples/jsm/"}}</script>'); } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => sv.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] }); let bad = 0;
try {
  const p = await b.newPage(); p.on('pageerror', e => { bad++; console.log('PAGE', String(e.stack || e).slice(0, 700)); }); p.on('console', m => { if (/SHADER|surface/.test(m.text())) { bad++; console.log(m.text().slice(0, 1200)); } });
  await p.goto(`http://127.0.0.1:${sv.address().port}/t.html`);
  const res = await p.evaluate(async only => {
    const THREE = await import('three'), L = await import('/aisle-of-the-damned/js/surfaces.js'), { SURFACES } = await import('/aisle-of-the-damned/js/surface-list.js'), F = await import('/aisle-of-the-damned/js/scenery-scatter.js');
    const r = new THREE.WebGLRenderer({ antialias: false }); r.setSize(256, 256); r.shadowMap.enabled = true; r.debug.onShaderError = (gl, q, v, f) => console.error('SHADER ' + gl.getProgramInfoLog(q) + gl.getShaderInfoLog(v) + gl.getShaderInfoLog(f));
    const rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.FloatType }), cam = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 50), px = new Float32Array(256 * 256 * 4); cam.position.set(0, 0, 10);
    const geo = () => { const g = new THREE.PlaneGeometry(7.2, 7.2), n = g.attributes.position.count, u = g.attributes.uv; for (let i = 0; i < n; i++) u.setXY(i, u.getX(i) * 7.2, u.getY(i) * 7.2); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.4), 3)); return g; };
    const mat = (n, o) => Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, ...o }), { name: n });
    const shot = mesh => { const s = new THREE.Scene(); s.add(new THREE.AmbientLight('#fff', Math.PI)); const l = new THREE.DirectionalLight('#fff', 0.0001); l.castShadow = true; s.add(l); mesh.castShadow = mesh.receiveShadow = true; s.add(mesh); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(s, cam); r.readRenderTargetPixels(rt, 0, 0, 256, 256, px); let m = [0, 0, 0], v = 0, n = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0.5) { n++; for (let c = 0; c < 3; c++) m[c] += px[i + c]; v += px[i + 1] ** 2; } m = m.map(x => x / n / 0.4); return { mean: m.map(x => +x.toFixed(3)), sd: +(Math.sqrt(Math.max(0, v / n / 0.16 - m[1] ** 2))).toFixed(3), n }; };
    const inst = (m, tint) => { const im = new THREE.InstancedMesh(geo(), m, 1); im.setMatrixAt(0, new THREE.Matrix4()); if (tint) im.setColorAt(0, new THREE.Color(1, 1, 1)); return im; };
    const skin = m => { const g = geo(), n = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); const w = new Float32Array(n * 4); for (let i = 0; i < n; i++) w[i * 4] = 1; g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); const s = new THREE.SkinnedMesh(g, m), bone = new THREE.Bone(); s.add(bone); s.bind(new THREE.Skeleton([bone])); return s; };
    await L.preloadSurfaces(Object.keys(SURFACES)); const out = {}, n = only || 'brick';
    for (const k of ['srf_', 'srfw_']) {
      const N = k + n; out[k + 'plain'] = shot(new THREE.Mesh(geo(), L.dress(mat(N)))); out[k + 'instanced'] = shot(inst(L.dress(mat(N)))); out[k + 'instanced tinted'] = shot(inst(L.dress(mat(N)), true)); out[k + 'skinned'] = shot(skin(L.dress(mat(N))));
      out[k + 'then see-through'] = shot(inst(F.seeThrough(L.dress(mat(N))))); out[k + 'after see-through'] = shot(inst(L.dress(F.seeThrough(mat(N))))); out[k + 'clone'] = shot(new THREE.Mesh(geo(), L.dress(mat(N)).clone())); out[k + 'double'] = shot(new THREE.Mesh(geo(), L.dress(mat(N, { side: THREE.DoubleSide, flatShading: true }))));
      for (const q of ['off', 'low', 'high']) { L.setSurfaceQuality(q); out[k + q] = shot(new THREE.Mesh(geo(), L.dress(mat(N)))); }
    }
    const tone = {}; for (const s of Object.keys(SURFACES)) if (!SURFACES[s].metal) tone[s] = shot(new THREE.Mesh(geo(), L.dress(mat('srf_' + s)))); return { out, tone, state: L.surfaceState() };
  }, process.argv[2]);
  for (const [k, v] of Object.entries(res.out)) { const off = /off$/.test(k), ok = v.n > 60000 && (off ? v.sd < 0.01 : v.sd > 0.05); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', k.padEnd(26), JSON.stringify(v)); }
  for (const [k, v] of Object.entries(res.tone)) { const ok = v.mean.every(m => m > 0.78 && m < 1.22); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', 'tone', k.padEnd(16), JSON.stringify(v)); }
  console.log(JSON.stringify(res.state));
} finally { await b.close(); sv.close(); }
process.exit(bad ? 1 : 0);

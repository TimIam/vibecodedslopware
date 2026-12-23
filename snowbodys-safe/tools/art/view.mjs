#!/usr/bin/env node
// Photograph props in the real game look (js/render/engine.js + surfaces.js) beside a 1.74 m stand-in person.
//   node tools/art/view.mjs <name...> [--mood golden|night-market|aurora|dawn|moonlit] [--out x.png] [--angles 30,150,270] [--dist 1] [--pitch 14]
//                           [--row]  every name side by side in one scene     [--close]  a detail shot last     [--team 1]  [--plain] no surfaces.js
// Goes through the job queue by itself. Needs the dev server on :3344. Prints the PNG's path.
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), GAME = path.join(HERE, '..', '..'), SLOT = 'C:/Users/twill/AppData/Local/Temp/claude/s/695927813862/scratchpad/slot.mjs';
const argv = process.argv.slice(2), take = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; }, flag = k => { const i = argv.indexOf('--' + k); if (i < 0) return false; argv.splice(i, 1); return true; };
if (!process.env.KIT_SLOT && fs.existsSync(SLOT)) { const r = spawnSync(process.execPath, [SLOT, process.execPath, fileURLToPath(import.meta.url), ...argv], { stdio: 'inherit', env: { ...process.env, KIT_SLOT: '1' } }); process.exit(r.status ?? 1); }
const opt = { mood: take('mood', 'golden'), dist: +take('dist', 1), pitch: +take('pitch', 13), team: +take('team', 0), angles: take('angles', '28,152,270').split(',').map(Number), row: flag('row'), close: flag('close'), plain: flag('plain') };
const dir = path.join(os.tmpdir(), 'snowbody-art'); let out = take('out', null); const names = argv.map(n => path.basename(n, '.glb'));
if (!names.length) { console.log('usage: node tools/art/view.mjs <name...> [--mood dawn] [--row] [--close] [--out x.png]'); process.exit(2); }
out ||= path.join(dir, `${names.join('+').slice(0, 60)}.${opt.mood}.png`); fs.mkdirSync(path.dirname(out), { recursive: true });
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const base = 'http://localhost:3344/snowbodys-safe/', page = await browser.newPage({ viewport: { width: 1200, height: 900 } }), errs = [];
  page.on('console', m => { if (m.type() === 'error' || /\[snow\]/.test(m.text())) errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  await page.route('**/__view.html', r => r.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/examples/jsm/"}}</script><body style="margin:0;background:#000"><div style="width:800px;height:800px"><canvas id="c" style="width:800px;height:800px;display:block"></canvas></div><canvas id="sheet"></canvas>` }));
  // props straight from disk, so KIT_OUT and files newer than the server's cache both work
  await page.route('**/assets/props/*.glb*', r => { const f = path.join(process.env.KIT_OUT || path.join(GAME, 'assets', 'props'), path.basename(new URL(r.request().url()).pathname)); fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: 'model/gltf-binary' }) : r.fulfill({ status: 404 }); });
  if (opt.plain) await page.route('**/render/surfaces.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'export function dress(){}' }));
  await page.goto(base + '__view.html');
  const info = await page.evaluate(async ({ names, opt, W, H }) => {
    const THREE = await import('three'), { createEngine } = await import('./js/render/engine.js'), assets = await import('./js/render/assets.js');
    const surf = await import('./js/render/surfaces.js').catch(() => null);
    const c = document.getElementById('c'), box = c.parentElement; Object.assign(box.style, { width: W + 'px', height: H + 'px' }); Object.assign(c.style, { width: W + 'px', height: H + 'px' });
    const e = createEngine(c, 'high'); e.setMood(opt.mood); e.setQuality?.('high'); e.resize?.(true);
    const night = !/golden|dawn/.test(opt.mood), { scene, camera } = e;
    // a plain winter backdrop: dome, snowfield, person
    const top = new THREE.Color(night ? 0x0a1430 : 0x6f9be0), low = new THREE.Color(e.mood?.fog ?? (night ? 0x1b2747 : 0xf0c7a6));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: low }, b: { value: top } }, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform vec3 a, b; varying vec3 p; void main(){ gl_FragColor = vec4(mix(a, b, smoothstep(-.02, .55, p.y)) * .9, 1.); }' })); scene.add(dome);
    const snow = new THREE.MeshStandardMaterial({ color: 0xf2f6fc, roughness: .8 }); snow.name = 'srfw_snow';
    const gg = new THREE.CircleGeometry(170, 64).rotateX(-Math.PI / 2); gg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 3).fill(.96), 3)); snow.vertexColors = true;
    const ground = new THREE.Mesh(gg, snow); ground.receiveShadow = true; const gr = new THREE.Group(); gr.add(ground); scene.add(gr); if (!opt.plain && surf?.dress) try { surf.dress(gr, {}); } catch { }
    const man = new THREE.Group(), mm = new THREE.MeshStandardMaterial({ color: 0xc8553a, roughness: .8 }), dk = new THREE.MeshStandardMaterial({ color: 0x2c3a52, roughness: .8 }), sk = new THREE.MeshStandardMaterial({ color: 0xd9a184, roughness: .7 });
    const put = (g, m, x, y, z, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.z = rz; o.castShadow = o.receiveShadow = true; man.add(o); };
    put(new THREE.CapsuleGeometry(.2, .34, 8, 20), mm, 0, 1.13, 0); put(new THREE.SphereGeometry(.125, 24, 18), sk, 0, 1.6, 0);
    for (const s of [-1, 1]) { put(new THREE.CapsuleGeometry(.085, .62, 6, 14), dk, s * .11, .42, 0); put(new THREE.CapsuleGeometry(.065, .46, 6, 14), mm, s * .3, 1.06, 0, s * .16); }
    scene.add(man);
    const sets = opt.row ? [names] : names.map(n => [n]), sheet = document.getElementById('sheet'), shots = opt.angles.length + (opt.close ? 1 : 0), info = [];
    sheet.width = W * shots; sheet.height = H * sets.length; const g2 = sheet.getContext('2d');
    for (const [row, set] of sets.entries()) {
      const g = new THREE.Group(); let x = 0; const b = new THREE.Box3();
      for (const n of set) { const o = await assets.loadProp(n, { team: opt.team }); o.updateMatrixWorld(true); const q = new THREE.Box3().setFromObject(o), w = q.max.x - q.min.x; if (set.length > 1) { o.position.x = x + w / 2 - (q.min.x + q.max.x) / 2; x += w + .7; } g.add(o); let t = 0; o.traverse(m => { if (m.isMesh) t += m.geometry.index.count / 3; }); info.push(`${n}: ${t} tris${o.userData.standIn ? ' MISSING, a box stands in' : ''}`); }
      scene.add(g); g.updateMatrixWorld(true); b.setFromObject(g); if (set.length > 1) { g.position.x = -(b.min.x + b.max.x) / 2; g.updateMatrixWorld(true); b.setFromObject(g); }
      const s = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3()); man.position.set(b.max.x + .55, 0, Math.max(0, b.max.z * .4)); const hgt = Math.max(s.y, 1.85);
      e.setArea?.({ w: Math.max(12, s.x * 2.4), l: Math.max(12, s.z * 2.4) });
      const wide = Math.max(Math.hypot(s.x, s.z) + 1.3, hgt * 1.02);
      for (let k = 0; k < shots; k++) {
        const close = k >= opt.angles.length, a = (close ? opt.angles[0] + 14 : opt.angles[k]) * Math.PI / 180, p = (close ? opt.pitch + 6 : opt.pitch) * Math.PI / 180;
        camera.fov = 32; camera.aspect = W / H; camera.near = .1; camera.far = 400; camera.updateProjectionMatrix();
        const look = new THREE.Vector3(mid.x + (close ? 0 : .3), close ? b.min.y + s.y * .72 : hgt * .5, mid.z), D = (close ? .42 : 1) * wide * opt.dist / 2 / Math.tan(16 * Math.PI / 180) * 1.08 + (close ? Math.min(s.x, s.z) * .3 : 0);
        camera.position.set(look.x + Math.sin(a) * Math.cos(p) * D, Math.max(.35, look.y + Math.sin(p) * D), look.z + Math.cos(a) * Math.cos(p) * D); camera.lookAt(look); camera.updateMatrixWorld(true);
        if (!k) { await e.prewarm?.(); await surf?.surfacesReady?.(); }
        for (let i = 0; i < 6; i++) { e.snapShadow = true; e.render(1 / 60); }
        await new Promise(r => setTimeout(r, k || row ? 60 : 700)); e.snapShadow = true; e.render(1 / 60);     // textures are painted in a worker
        g2.drawImage(c, W * k, H * row, W, H);
      }
      scene.remove(g);
    }
    const u = sheet.toDataURL('image/png'); return { u, info, surf: !!surf };
  }, { names, opt, W: opt.row ? 1500 : 760, H: opt.row ? 820 : 760 });
  fs.writeFileSync(out, Buffer.from(info.u.split(',')[1], 'base64'));
  for (const l of info.info) console.log(l); if (!info.surf) console.log('surfaces.js missing: plain vertex colour');
  for (const e of [...new Set(errs)].slice(0, 8)) console.log('page:', e); console.log(out.replaceAll('\\', '/'));
} finally { await browser.close(); }

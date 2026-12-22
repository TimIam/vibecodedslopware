#!/usr/bin/env node
// Contact sheets of the shop's models, drawn by the game's own loader, surfaces and labels under a shop-like light.
//   node aisle-of-the-damned/tools/art/shop-sheet.mjs --out DIR [--match fix_|--names a,b] [--cols 5] [--cell 2.4] [--px 1600] [--front] [--name sheet] [--tint "#hex"]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const pw = await (async () => { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw Error('playwright-core not found'); })();
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const names = opt('names', null) ? String(opt('names')).split(',') : fs.readdirSync(path.join(here, '../../assets/blockout')).filter(f => f.endsWith('.glb') && new RegExp(opt('match', '^fix_')).test(f)).map(f => f.slice(0, -4));
const index = fs.readFileSync(path.join(root, 'aisle-of-the-damned/index.html'), 'utf8'), map = index.match(/<script type="importmap">[\s\S]*?<\/script>/)[0], fonts = (index.match(/<link[^>]+(?:fonts|stylesheet)[^>]*>/g) || []).join('');
const page0 = `<!doctype html>${map}${fonts}<style>body{margin:0;background:#201a26}</style><script type="module">
import * as THREE from 'three'; import { preload } from './js/models.js'; import { dressAll } from './js/shop-labels.js'; import { preloadSurfaces } from './js/surfaces.js';
const names=${JSON.stringify(names)}, cols=${+opt('cols', 5)}, cell=${+opt('cell', 2.4)}, W=${+opt('px', 1600)}, front=${!!opt('front', false)}, tint=${JSON.stringify(opt('tint', '#c87a50'))};
const R=await dressAll(names); await document.fonts.ready; await preloadSurfaces(); await new Promise(r=>setTimeout(r,600));
const s=new THREE.Scene(); s.background=new THREE.Color('#3a2f3a'); s.add(new THREE.HemisphereLight(0xb0a6e0,0x4a3840,2.0));
const k=new THREE.DirectionalLight(0xffdfb4,2.7); k.position.set(-5,14,9); k.castShadow=true; k.shadow.mapSize.set(4096,4096); const c=k.shadow.camera; c.left=c.bottom=-14;c.right=c.top=14;c.near=1;c.far=60;k.shadow.bias=-0.001;k.shadow.normalBias=0.02; s.add(k);
const rm=new THREE.DirectionalLight(0x8fa6ff,1.2); rm.position.set(9,7,-6); s.add(rm);
const rows=Math.ceil(names.length/cols), dir=front?new THREE.Vector3(0.25,0.35,1).normalize():new THREE.Vector3(1,1.36,1).normalize(), cam=new THREE.OrthographicCamera(-1,1,1,-1,0.1,200); cam.position.copy(dir).multiplyScalar(60); cam.lookAt(0,0,0); cam.updateMatrixWorld();
const right=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,0), up=new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld,1), gu=new THREE.Vector3(up.x,0,up.z).normalize(), fy=up.dot(gu);
const fl=new THREE.Mesh(new THREE.PlaneGeometry(80,80),new THREE.MeshStandardMaterial({color:'#5a4238',roughness:.9})); fl.rotation.x=-Math.PI/2; fl.receiveShadow=true; s.add(fl);
const rowH=${+opt('row', 0)}||cell*1.05;
R.forEach((r,i)=>{ if(!r.ok){console.error('missing '+names[i]);return;} const o=r.scene.clone(true); o.traverse(m=>{ if(m.isMesh){ m.castShadow=m.receiveShadow=true; if(/^tint/.test(m.material.name)){m.material=m.material.clone();m.material.color.set(m.material.name==='tint'?tint:'#b9c2d0');} } });
 const x=(i%cols-(cols-1)/2)*cell, y=-(Math.floor(i/cols)-(rows-1)/2)*rowH; o.position.copy(right).multiplyScalar(x).addScaledVector(gu,y/fy); const b=new THREE.Box3().setFromObject(o); o.position.addScaledVector(gu,-((b.max.y)*up.y*0.5)/fy); s.add(o); });
const w=cols*cell, h=rows*rowH, H=Math.round(W*h/w); cam.left=-w/2;cam.right=w/2;cam.top=h/2;cam.bottom=-h/2;cam.updateProjectionMatrix();
const g=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}); g.setSize(W,H); g.shadowMap.enabled=true; g.shadowMap.type=THREE.PCFShadowMap; g.toneMapping=THREE.ACESFilmicToneMapping; g.toneMappingExposure=1.05; document.body.append(g.domElement); g.render(s,cam); g.render(s,cam); window.done=H;
</script>`;
const srv = http.createServer((q, r) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (u === '/aisle-of-the-damned/__sheet.html') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page0); } const f = path.join(root, u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, r));
const b = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const p = await (await b.newContext({ viewport: { width: +opt('px', 1600), height: 900 } })).newPage();
  p.on('pageerror', e => console.log('ERR', String(e.stack || e).slice(0, 800))); p.on('console', m => { if (m.type() === 'error' || /surface|THREE/.test(m.text())) console.log(m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${srv.address().port}/aisle-of-the-damned/__sheet.html`); await p.waitForFunction(() => window.done, null, { timeout: 90000 });
  fs.mkdirSync(String(opt('out', '.')), { recursive: true }); const f = path.join(String(opt('out', '.')), opt('name', 'sheet') + '.png'); fs.writeFileSync(f, Buffer.from((await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))).split(',')[1], 'base64')); console.log('SHEET', f, names.length);
} finally { await b.close(); srv.close(); }

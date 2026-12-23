// Contact sheets of characters: every action as a strip of frames, plus numbers for sliding feet and bent-wrong joints.
//   node tools/anim-sheet.mjs                                   every sheet of `kid`
//   node tools/anim-sheet.mjs --look goth --sheet turn,face     just the model, for character artists (turn, face, tpose, fp)
//   options: --look a,b  --team 0|1  --out <folder>  --cell 260  --list  --perf (time 16 people)
// The dev server on :3344 must be running. Run it through the slot queue (docs/SPEC.md, Working rules).
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : (process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]); };
const base = arg('base', 'http://localhost:3344/snowbodys-safe/'), looks = String(arg('look', 'kid')).split(','), team = +arg('team', 0), cell = +arg('cell', 260), out = path.resolve(String(arg('out', path.join(os.tmpdir(), 'snow-sheets'))));

// Each sheet: rows of { t: [times], cam: [yaw, height, distance, lookY, fov], view(t) -> view fields }. Runs inside the page.
const HTML = `<!doctype html><meta charset=utf8><style>body{margin:0;background:#222}canvas{display:block}</style><script type="importmap">{"imports":{"three":"./vendor/three/build/three.module.js","three/addons/":"./vendor/three/examples/jsm/"}}</script>
<script type=module>
import * as THREE from 'three'; import { createCharacter } from './js/render/rig.js'; import { ROLL, THROW } from './js/shared/tune.js';
const surf = await import('./js/render/surfaces.js').catch(() => null);
const canvas = document.body.appendChild(document.createElement('canvas')), R = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.autoClear = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xa9bfd8);
const sun = new THREE.DirectionalLight(0xffe0bc, 3.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: .5, far: 14 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .015; scene.add(sun, sun.target, new THREE.HemisphereLight(0xb9d2ff, 0xdfe6f2, 1.5));
const rim = new THREE.DirectionalLight(0x9fc4ff, 1.1); scene.add(rim, rim.target);
const pm = new THREE.PMREMGenerator(R), es = new THREE.Scene(); es.background = new THREE.Color(0x8fa9cc); { const g = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ color: 0xffffff })); g.position.set(-3, 5, 5); g.lookAt(0, 0, 0); es.add(g); const f = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8eef8 })); f.position.y = -4; es.add(f); } scene.environment = pm.fromScene(es).texture; scene.environmentIntensity = .45;
{ const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#eef3fa'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#b4c3d8'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256); g.lineWidth = 1; g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(400, 400); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.receiveShadow = true; scene.add(m); }
await surf?.surfacesReady?.();
const cam = new THREE.PerspectiveCamera(30, 1, .04, 60), base = { x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, act: 'free', actT: 0, charge: 0, crouch: 0, rollX: 0, rollZ: 1, alive: true, surface: 'snow', emote: 0, hit: null, ammoQ: null };
const seq = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
const F34 = [.62, 1.15, 5.4, .92], SIDE = [Math.PI / 2, 1.0, 5.4, .9], BACK = [Math.PI - .5, 1.5, 5.4, .95], FRONT = [0, 1.05, 5.4, .92];
const throwAt = (t, pitch = 0, crouch = 0) => t < 0 ? {} : t < .8 ? { act: 'windup', actT: t, charge: Math.min(1, t / .75), pitch, ammoQ: .5, crouch } : t < .9 ? { act: 'release', actT: t - .8, charge: 1, pitch, ammoQ: .5 } : t < 1.24 ? { act: 'follow', actT: t - .9, charge: 1, pitch } : { pitch };
const rollAt = (t, a) => { const x = Math.sin(a), z = Math.cos(a), r = { rollX: x, rollZ: z }; if (t < 0) return r; if (t < ROLL.time) { const v = ROLL.speed * (ROLL.burst + (2 - 2 * ROLL.burst) * t / ROLL.time); return { ...r, act: 'roll', actT: t, vx: x * v, vz: z * v }; } if (t < ROLL.time + ROLL.recover) return { ...r, act: 'recover', actT: t - ROLL.time, vx: x * 2.5, vz: z * 2.5 }; return r; };
const run = (v, a, more) => () => ({ vx: Math.sin(a) * v, vz: Math.cos(a) * v, ...more });
const hitAt = (t, h) => t < 0 ? {} : { alive: false, act: 'out', actT: t, hit: t < .02 ? h : null };
const still = v => () => v;
const SHEETS = {
  turn: { h: 1.5, rows: [0, 1].map(k => ({ t: seq(1, 1.7, 4), cams: seq(0, 1, 4).map((_, i) => [(i + k * 4) / 8 * Math.PI * 2, 1.25, 5.2, .95]), view: still({ ammoQ: k ? .5 : null }) })) },
  face: { rows: [{ t: [1, 1.2, 1.4, 1.6, 1.8], cams: [[0, 1.60, 1.9, 1.59], [.6, 1.62, 1.9, 1.59], [1.45, 1.6, 1.9, 1.59], [-.5, 1.35, 1.9, 1.59], [Math.PI * .8, 1.7, 2.0, 1.6]], view: still({}) }], fov: 17 },
  tpose: { tpose: true, rows: [{ t: [1, 1, 1, 1], cams: [[0, 1, 5.4, .95], [Math.PI / 2, 1, 5.4, .95], [Math.PI, 1, 5.4, .95], [.5, 3, 5, .95]], view: still({}) }] },
  idle: { rows: [{ t: seq(1, 9, 8), cam: F34, view: still({}) }, { t: seq(1, 9, 8), cam: F34, view: still({ ammoQ: .5 }) }, { t: seq(1, 9, 8), cam: SIDE, view: still({ crouch: 1, ammoQ: .5 }) }] },
  run: { rows: [{ t: seq(1.5, 1.98, 10), cam: SIDE, view: run(5.2, 0) }, { t: seq(1.5, 1.98, 10), cam: FRONT, view: run(5.2, 0, { ammoQ: .5 }) }, { t: seq(1.5, 1.93, 10), cam: SIDE, view: run(6.7, 0) }, { t: seq(1.5, 2.1, 10), cam: SIDE, view: run(2.3, 0, { crouch: 1 }) }, { t: seq(1.5, 2.2, 10), cam: SIDE, view: run(1.3, 0) }] },
  eight: { rows: [1, 2, 3, 4, 5, 6, 7].map(i => ({ t: seq(1.5, 1.95, 8), cam: F34, view: run(5.2, i * Math.PI / 4, { ammoQ: .5 }) })) },
  start: { rows: [{ t: seq(.9, 1.5, 10), cam: SIDE, view: t => t < 1 ? {} : { vz: Math.min(5.2, (t - 1) * 38) } }, { t: seq(.95, 1.55, 10), cam: SIDE, view: t => t < 1 ? { vz: 5.2 } : { vz: Math.max(0, 5.2 - (t - 1) * 30) } }, { t: seq(1, 2, 10), cam: FRONT, view: t => ({ yaw: Math.max(0, t - 1) * 3 }) }] },
  ice: { rows: [{ t: seq(1, 2.6, 10), cam: F34, view: run(5, 0, { surface: 'ice' }) }, { t: seq(1, 2.6, 10), cam: SIDE, view: t => ({ surface: 'ice', vz: Math.max(0, 5 - t * 1.8) }) }] },
  throw: { rows: [F34, SIDE, BACK, [-Math.PI / 2, 1, 5.4, .9]].map(c => ({ t: [1.05, 1.2, 1.5, 1.79, 1.85, 1.9, 1.95, 2.0, 2.1, 2.2, 2.4], cam: c, view: t => throwAt(t - 1) })) },
  cock: { cell: 1.3, rows: [[[Math.PI + .25, 1.75, 4.6, 1.0], 0], [F34, 0], [[-Math.PI / 2, 1, 4.6, .95], 0], [[Math.PI + .25, 1.75, 4.6, .8], 1]].map(([c, k]) => ({ t: [1.12, 1.4, 1.79, 1.85, 1.9], cam: c, view: t => throwAt(t - 1, 0, k) })) },
  aim: { rows: [-.6, .5, .9].map(p => ({ t: [1.2, 1.5, 1.79, 1.85, 1.9, 1.95, 2.0, 2.1], cam: SIDE, view: t => throwAt(t - 1, p) })).concat([{ t: [1, 1.2, 1.5, 1.79, 1.85, 1.9, 1.95, 2.0], cam: F34, view: t => throwAt(t - 1, 0, 1) }, { t: [1.2, 1.5, 1.79, 1.85, 1.9, 1.95, 2.0, 2.1], cam: F34, view: t => ({ ...throwAt(t - 1), view: 2, ...(t < 1 ? { ammoQ: .5 } : {}) }) }]) },
  roll: { rows: [0, Math.PI / 2, Math.PI, -Math.PI / 4].map((a, i) => ({ t: seq(1.0, 1.85, 11), cam: i === 1 ? FRONT : SIDE, view: t => rollAt(t - 1, a) })).concat([{ t: seq(1.0, 1.85, 11), cam: F34, view: t => ({ ...(t < 1 || t > 1.72 ? { vz: 5.2 } : {}), ...rollAt(t - 1, 0) }) }]) },
  pack: { rows: [F34, SIDE].map(c => ({ t: [1.05, 1.1, 1.15, 1.2, 1.3, 1.4, 1.6, 1.9, 2.3, 2.9, 3.1], cam: c, view: t => t < 1 || t > 3 ? {} : { act: 'pack', actT: t - 1 } })) },
  build: { rows: [F34, SIDE].map(c => ({ t: seq(1.05, 2.9, 11), cam: c, view: t => t < 1 || t > 2.8 ? {} : { act: 'build', actT: t - 1 } })) },
  hit: { rows: [[0, -1, 'chest', SIDE], [0, 1, 'head', SIDE], [1, 0, 'body', FRONT], [0, -1, 'legs', SIDE]].map(([x, z, part, c]) => ({ t: [1.02, 1.1, 1.2, 1.35, 1.55, 1.8, 2.1, 2.25, 2.5, 2.8, 3.4], cam: [c[0], c[1], 7, .7], view: t => hitAt(t - 1, { vx: x * 19, vy: -1, vz: z * 19, part }) })) },
  sulk: { rows: [{ t: seq(4, 5.2, 9), cam: F34, view: t => t < 1 ? {} : t < 3.6 ? hitAt(t - 1, { vx: 0, vy: 0, vz: -18, part: 'chest' }) : { alive: false, act: 'out', vz: 1.2 } }, { t: seq(4.9, 12, 9), cam: F34, view: t => t < 1 ? {} : { ...hitAt(t - 1, { vx: 0, vy: 0, vz: -18, part: 'chest' }), bench: { x: 9, y: 0, z: 9, ry: 0 }, slot: 3 } }, { t: seq(5, 12, 9), cam: F34, view: t => t < 1 ? {} : { ...hitAt(t - 1, { vx: 0, vy: 0, vz: -18, part: 'chest' }), bench: { x: 9, y: 0, z: 9, ry: 0 }, slot: 3, seat: true } }] },
  emotes: { rows: [1, 2, 3, 4, 5].map(e => ({ t: seq(1.1, [0, 3.3, 3.8, 6.2, 6.6, 4.2][e], 11), cam: e === 4 ? [.62, 2.8, 5.4, .6] : F34, view: t => ({ emote: t < 1 ? 0 : e }) })) },
  fp: { fp: true, cell: 1.5, rows: [{ t: [1.1, 1.5, 2, 2.5, 3], view: t => ({ ammoQ: .5, pitch: [0, 0, .6, -.6, -1.1][Math.max(0, Math.min(4, Math.floor((t - .9) * 2)))] }) }, { t: [1.1, 1.3, 1.79, 1.86, 1.9], view: t => throwAt(t - 1) }, { t: [1.5, 1.6, 1.7, 1.8, 1.9], view: run(5.2, 0, { ammoQ: .5 }) }, { t: [1.1, 1.3, 1.7, 2.3, 3.1], view: t => t < 1 ? {} : { act: 'pack', actT: t - 1, pitch: -.3 } }, { t: [1.3, 1.5, 1.8, 2.2, 2.6], view: t => t < 1 ? {} : { act: 'build', actT: t - 1, pitch: -.3 } }] },
};
window.sheets = Object.keys(SHEETS);
window.sheet = async (name, look, team, size) => {
  const S = SHEETS[name], cols = Math.max(...S.rows.map(r => r.t.length)), w = Math.round(size * (S.cell || 1)), h = Math.round(w * (S.fp ? .62 : S.h || 1.15)); canvas.width = cols * w; canvas.height = S.rows.length * h; R.setPixelRatio(1); R.setSize(cols * w, S.rows.length * h, false); R.setScissorTest(true); const notes = [];
  for (let r = 0; r < S.rows.length; r++) {
    const row = S.rows[r], c = createCharacter(look, team); await c.ready; scene.add(c.group); c.setFirstPerson(!!S.fp); const p = { x: 0, z: 0 }; let t = 0, k = 0, slide = 0, drift = [0, 0], prev = [null, null]; const v3 = new THREE.Vector3(), at = new THREE.Vector3();
    while (k < row.t.length) {
      const v = { ...base, ...row.view(t) }; p.x += v.vx / 60; p.z += v.vz / 60; v.x = p.x; v.z = p.z; if (S.fp) v.view = 1; c.update(1 / 60, v); t += 1 / 60;
      // does a planted sole stay where it is? measured on the solved bones, not on the plan
      const an = c.anim; for (let i = 0; i < 2; i++) { const l = i ? 18 : 14, f = an.feet[i], s = Math.sin(an.yaw), co = Math.cos(an.yaw), q = an.WQ.subarray(l * 4, l * 4 + 4), u = new THREE.Vector3(0, -.03, 0).applyQuaternion(new THREE.Quaternion(...q)), bx = an.WP[l * 3] + u.x, bz = an.WP[l * 3 + 2] + u.z, wx = an.x + bx * co + bz * s, wz = an.z - bx * s + bz * co; if (f.down && prev[i]) drift[i] = Math.max(drift[i], Math.hypot(wx - prev[i][0], wz - prev[i][1])); prev[i] = f.down ? prev[i] || [wx, wz] : null; }
      if (t + 1e-6 < row.t[k]) continue;
      if (S.tpose) { const a = an; for (let i = 0; i < a.n; i++) { a.WQ.set([0, 0, 0, 1], i * 4); } const sk = c.group.children[0].skeleton; a.WP.set(sk.rest.flat()); a.SC.fill(1); a.SC.fill(0, 27, 33); sk.write(); }
      at.set(c.group.position.x, c.group.position.y, c.group.position.z); sun.position.set(at.x - 2.6, 5.2, at.z + 3.4); sun.target.position.set(at.x, .7, at.z); rim.position.set(at.x + 3, 3, at.z - 4); rim.target.position.copy(at);
      if (S.fp) { c.headWorld(v3); cam.fov = 70; cam.position.copy(v3); const y = v.yaw, q = v.pitch; cam.lookAt(v3.x + Math.sin(y) * Math.cos(q), v3.y + Math.sin(q), v3.z + Math.cos(y) * Math.cos(q)); }
      else { const [a, hh, d, ly] = row.cams ? row.cams[k] : row.cam; cam.fov = S.fov || 26; cam.position.set(at.x + Math.sin(a) * d, hh, at.z + Math.cos(a) * d); cam.lookAt(at.x, ly, at.z); }
      cam.aspect = w / h; cam.updateProjectionMatrix(); const X = k * w, Y = canvas.height - (r + 1) * h; R.setViewport(X, Y, w, h); R.setScissor(X, Y, w, h); R.clear(); R.render(scene, cam); k++;
    }
    notes.push({ row: r, slideCm: drift.map(d => +(d * 100).toFixed(1)) }); c.group.removeFromParent(); c.dispose();
  }
  return { notes, png: canvas.toDataURL('image/png') };
};
window.perf = async look => {
  const cs = []; for (let i = 0; i < 16; i++) { const c = createCharacter(look, i & 1); await c.ready; scene.add(c.group); cs.push(c); } R.setSize(1280, 720, false); R.setScissorTest(false); R.setViewport(0, 0, 1280, 720); cam.fov = 60; cam.aspect = 16 / 9; cam.updateProjectionMatrix(); cam.position.set(0, 4, -9); cam.lookAt(0, 0, 4);
  const acts = ['free', 'windup', 'roll', 'pack']; let n = 0, sum = 0, worst = 0; const gl = [];
  for (let f = 0; f < 600; f++) { const a = performance.now(); cs.forEach((c, i) => { const act = acts[(i + (f / 40 | 0)) % 4]; c.update(1 / 60, { ...base, x: (i % 8) * 1.5 - 5, z: (i / 8 | 0) * 3, vz: act === 'free' ? 5 : 0, act, actT: (f % 40) / 60, ammoQ: .5 }); }); const d = performance.now() - a; if (f > 60) { sum += d; n++; worst = Math.max(worst, d); } if (f % 20 === 0) { R.clear(); R.render(scene, cam); gl.push(R.info.render.calls); } }
  const r = { avgMs: +(sum / n).toFixed(3), worstMs: +worst.toFixed(2), drawCallsWithShadows: gl.at(-1), triangles: R.info.render.triangles }; cs.forEach(c => c.dispose()); return r;
};
window.ok = true;
</script>`;
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } }); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('  page:', m.text().slice(0, 400)); }); page.on('pageerror', e => { bad++; console.log('  page error:', e.message, e.stack?.slice(0, 500)); });
  await page.route('**/__sheet.html', r => r.fulfill({ contentType: 'text/html', body: HTML })); await page.goto(base + '__sheet.html'); await page.waitForFunction('window.ok', null, { timeout: 60000 });
  const all = await page.evaluate('window.sheets'); if (arg('list')) console.log(all.join(' '));
  else {
    const want = arg('sheet') ? String(arg('sheet')).split(',') : arg('perf') ? [] : all; fs.mkdirSync(out, { recursive: true });
    for (const look of looks) {
      for (const s of want) { const r = await page.evaluate(([s, l, t, c]) => window.sheet(s, l, t, c), [s, look, team, cell]); const f = path.join(out, `${look}-${s}.png`); fs.writeFileSync(f, Buffer.from(r.png.split(',')[1], 'base64')); console.log(f, 'planted-foot drift cm:', r.notes.map(n => n.slideCm.join('/')).join('  ')); }
      if (arg('perf')) console.log(look, 'x16:', JSON.stringify(await page.evaluate(l => window.perf(l), look)));
    }
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);

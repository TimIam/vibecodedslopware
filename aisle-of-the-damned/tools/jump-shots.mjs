// Contact sheets of the jump (js/jump.js, js/chars.js): the moments of it from left to right, a character a row.
//   node tools/jump-shots.mjs --out <dir> [--sheets stand,run,guard,races,racesrun,act] [--rows cls:race:how,...] [--game classic,third,first] [--gfx high] [--turn 60]
// how: stand, run, walk, guard (in the combat stance), guardrun, attack, cast. --rows makes one sheet of your own ("rows.png").
// --game: the real game in each camera, a real press of the jump key, hero cut out of a town and a field.
// Also measures, for every row, how far the lower sole is from the ground while the feet should be on it (sink / float, cm) and whether it slides.
import { open } from './cam-page.mjs'; import fs from 'node:fs'; import path from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[i + 1]; };
const out = path.resolve(opt('out', 'jump-shots')); fs.mkdirSync(out, { recursive: true });
const CLS = ['bouncer', 'hexer', 'stocker', 'mender', 'butcher', 'shift_lead', 'shoplifter', 'auditor', 'greeter', 'wrangler'], RACES = ['hearthfolk', 'mosskin', 'brassborn', 'tuskling', 'glimmerfae'];
const all = how => CLS.map((c, i) => `${c}:${RACES[i % 5]}:${how}`), folk = (how, k) => RACES.map((r, i) => `${CLS[(i * 3 + k) % 10]}:${r}:${how}`);
const SHEETS = { stand: all('stand'), run: all('run'), guard: all('guard'), guardrun: all('guardrun'), races: folk('stand', 1), racesrun: folk('run', 4), act: ['bouncer:tuskling:attack', 'butcher:hearthfolk:attack', 'shoplifter:mosskin:attack', 'hexer:brassborn:cast', 'mender:glimmerfae:cast'] };
const TS = [-1, 0.04, 0.08, 0.14, 0.24, 0.39, 0.52, 0.62, 0.68, 0.7, 0.75, 0.83, 1.02];
const S = await open({ size: '1280x720', cls: opt('cls', 'bouncer'), race: opt('race', 'hearthfolk'), gfx: opt('gfx', null) }), { p } = S; let bad = 0;
async function sheet(name, rows) {
  const r = await p.evaluate(async ({ rows, TS, turn }) => {
    const THREE = await import('three'), { spawn } = await import('/aisle-of-the-damned/js/models.js'), A = window.__ad; A.freeze(true);
    const W = 150, H = 214, R = window.__R ||= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), cv = R.domElement; R.setSize(W * TS.length, H * rows.length, false); R.setScissorTest(true); R.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(); sc.background = new THREE.Color('#8fa3a0'); sc.add(new THREE.HemisphereLight('#ffffff', '#7a6a58', 2.2)); const sun = new THREE.DirectionalLight('#fff2dc', 2.6); sun.position.set(2, 5, 4); sc.add(sun);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshLambertMaterial({ color: '#71806a' })); floor.rotation.x = -Math.PI / 2; sc.add(floor); const grid = new THREE.GridHelper(20, 40, '#4c5a48', '#5d6b57'); grid.position.y = 0.004; sc.add(grid);
    const cam = new THREE.OrthographicCamera(-1.12, 1.12, 1.72, -1.48, 0.1, 40), report = [];
    const made = rows.map(q => { const [cls, race, how] = q.split(':'), o = spawn('hero_' + cls, { race }); return { q, how, o }; });
    for (let i = 0; i < 300 && made.some(m => !m.o.userData.char); i++) await new Promise(r => setTimeout(r, 100));
    for (let i = 0; i < 60 && (i < 15 || A.models.pending); i++) { A.render(); await new Promise(r => setTimeout(r, 100)); }
    for (const [y, m] of made.entries()) {
      const { o, how } = m, c = o.userData.char; if (!c) { report.push(m.q + ' has no model'); continue; }
      sc.add(o); o.position.set(0, 0, 0); o.rotation.y = turn * Math.PI / 180; const speed = /run/.test(how) ? 6 : how === 'walk' ? 2 : 0, f = c.force = { speed, guard: /guard|attack/.test(how), hop: null };
      const feet = () => { o.updateMatrixWorld(true); let low = 9; const at = []; for (const s of ['L', 'R']) { const b = o.getObjectByName('foot_' + s); let l = 9, z = 0; for (const q of c.solePts[s] || []) { const v = q.clone().applyMatrix4(b.matrixWorld); if (v.y < l) { l = v.y; z = v.z; } } low = Math.min(low, l); } return low; };
      for (let i = 0; i < 100; i++) c.update(1 / 60, true); c.sole(c.P); const base = []; for (let i = 0; i < 30; i++) { c.update(1 / 60, true); base.push(feet()); }
      const n = 1 + Math.floor(Math.random() * 900); let t = 0, col = 0, worst = [0, 0], air = 0, jolt = 0, was = null, joltAt = 0;
      const draw = () => { const X = col * W, Y = (rows.length - 1 - y) * H; col++; cam.position.set(0, 1.35 + 1.6, 8); cam.lookAt(0, 1.35, 0); R.setViewport(X, Y, W, H); R.setScissor(X, Y, W, H); R.render(sc, cam); };
      draw(); while (col < TS.length) {
        f.hop = { n, t, high: 1 }; if (how === 'attack') f.atk = Math.min(1, Math.max(0, (t - 0.2) / 0.5)); if (how === 'cast') f.cast = true; c.update(1 / 120, true);
        const low = feet(), hip = o.getObjectByName('hips').getWorldPosition(new THREE.Vector3()).y; if (was != null && Math.abs(hip - was) > jolt) { jolt = Math.abs(hip - was); joltAt = t; } was = hip;
        if (t > 0.7 || t < 0.08) { worst[0] = Math.min(worst[0], low - Math.min(...base)); worst[1] = Math.max(worst[1], low - Math.max(...base)); } else air = Math.max(air, low);
        if (t >= TS[col] - 1e-4) draw(); t += 1 / 120;
      }
      report.push(`${m.q}: soles ${(Math.min(...base) * 100).toFixed(1)}..${(Math.max(...base) * 100).toFixed(1)} cm before; on the ground in the jump ${(worst[0] * 100).toFixed(1)}..+${(worst[1] * 100).toFixed(1)} cm of that; top ${(air * 100).toFixed(0)} cm; fastest the hips go ${(jolt * 120).toFixed(1)} m/s at ${joltAt.toFixed(2)} s`); sc.remove(o);
    }
    const url = cv.toDataURL('image/png'); return { url, report };
  }, { rows, TS, turn: +opt('turn', 62) });
  const f = path.join(out, name + '.png'); fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); console.log(f); for (const l of r.report) { console.log('  ' + l); if (/no model/.test(l)) bad++; }
}
if (opt('rows', null)) await sheet('rows', String(opt('rows')).split(','));
else if (opt('sheets', null) !== 'none') for (const n of String(opt('sheets', 'stand,run,guard,races,racesrun,act')).split(',')) await sheet(n, SHEETS[n]);
if (opt('game', null)) {
  const modes = String(opt('game') === true ? 'classic,third,first' : opt('game')).split(','), T2 = [0.02, 0.06, 0.16, 0.38, 0.62, 0.72, 0.78, 1.0], cut = { classic: [440, 120, 400, 420], third: [340, 60, 600, 620], first: [0, 0, 1280, 720] };
  await p.addStyleTag({ content: 'body > *:not(#view):not(canvas):not(#labels) { opacity: 0 !important }' });
  for (const place of String(opt('at', 'furrowfield')).split(',')) {
    await S.go(place, opt('xz', null));
    for (const m of modes) for (const run of [false, true]) {
      await S.shot(m, m === 'classic' ? null : 0.785, undefined, 0.3); const pics = [], c = cut[m];
      await p.evaluate(run => { const A = window.__ad; A.freeze(true); A.G.hop.stop(); const [x, z] = A.rig.step(0, -1); window.__go = run ? [x, z] : [0, 0]; window.__tick = n => { for (let i = 0; i < n; i++) { A.G.input.dx = __go[0]; A.G.input.dz = __go[1]; A.G.step(1 / 60); A.render(); } }; __tick(run ? 40 : 5); window.__drawn = A.render; }, run);
      await p.keyboard.press('Space');
      let done = 0; for (const t of T2) { const n = Math.round(t * 60) - done; done += n; await p.evaluate(n => __tick(n), n); const png = await p.screenshot({ timeout: 120000, clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }); pics.push(png.toString('base64')); }
      const url = await p.evaluate(async ({ pics, k }) => { const im = await Promise.all(pics.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; }))), w = Math.round(im[0].width * k), h = Math.round(im[0].height * k), cv = document.createElement('canvas'); cv.width = w * 4; cv.height = h * Math.ceil(im.length / 4); const x = cv.getContext('2d'); im.forEach((i, n) => x.drawImage(i, (n % 4) * w, Math.floor(n / 4) * h, w, h)); return cv.toDataURL('image/png'); }, { pics, k: m === 'classic' ? 1 : m === 'third' ? 0.7 : 0.36 });
      const f = path.join(out, `game-${place.replace(':', '-')}-${m}-${run ? 'run' : 'stand'}.png`); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f);
    }
  }
}
bad += S.bad(); console.log(bad ? bad + ' problems' : 'no errors'); await S.close(); process.exit(bad ? 1 : 0);

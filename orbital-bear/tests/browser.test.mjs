// End to end, in real Chrome: a fake webcam plays stills of a (computer-made) streamer in known poses, a
// fake mic says "aah", and a second page plays the part of OBS. Run: node --test orbital-bear/tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = fileURLToPath(new URL('.', import.meta.url)), APP = process.env.ORBITAL_BEAR_APP || join(HERE, '../app'), PORT = Number(process.env.ORBITAL_BEAR_TEST_PORT) || 4891, SITE = `http://localhost:${PORT}`;
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright-core')); } catch {}
const skip = chromium ? false : 'playwright-core is not installed';
const CLIP = [['neutral', 75], ['turn', 40], ['neutral', 20], ['wink', 40], ['neutral', 20], ['wave', 45], ['neutral', 20], ['down', 40], ['neutral', 20], ['blink', 24], ['neutral', 26]];
let dir, server, browser, context, errors = [];

before(async () => {
  if (skip) return;
  dir = mkdtempSync(join(tmpdir(), 'orbital-'));
  const jpg = {}; for (const [n] of CLIP) jpg[n] ||= readFileSync(join(HERE, 'fixtures', n + '.jpg'));
  writeFileSync(join(dir, 'cam.mjpeg'), Buffer.concat(CLIP.flatMap(([n, k]) => Array(k).fill(jpg[n]))));
  // "aah": a 120 Hz buzz through the formants of an open vowel, one second on, one second off
  const rate = 48000, pcm = Buffer.alloc(rate * 2 * 2); for (let i = 0; i < rate; i++) { let v = 0; for (let h = 1; h < 40; h++) { const f = h * 120; v += Math.sin(2 * Math.PI * f * i / rate) / h * (Math.exp(-(((f - 750) / 160) ** 2)) + 0.6 * Math.exp(-(((f - 1200) / 180) ** 2)) + 0.05); } pcm.writeInt16LE(Math.max(-32000, Math.min(32000, v * 26000)), i * 2); }
  const head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
  writeFileSync(join(dir, 'mic.wav'), Buffer.concat([head, pcm]));
  server = spawn(process.execPath, [join(APP, 'server.cjs')], { env: { ...process.env, PORT: String(PORT), ORBITAL_BEAR_DATA: dir }, stdio: 'pipe' });
  await new Promise((r) => server.stdout.once('data', r));
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${join(dir, 'cam.mjpeg')}`, `--use-file-for-fake-audio-capture=${join(dir, 'mic.wav')}`] });
  context = await browser.newContext({ viewport: { width: 1280, height: 760 }, permissions: ['camera', 'microphone'] });
}, { timeout: 30000 });
after(async () => { await browser?.close(); server?.kill(); if (dir) rmSync(dir, { recursive: true, force: true }); });

async function open(path) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('INFO:')) errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(SITE) && !/^(data|blob):/.test(r.url())) errors.push('went outside: ' + r.url()); });
  await page.goto(SITE + path); return page;
}

test('a streamer goes live and OBS shows the same bear', { skip, timeout: 60000 }, async () => {
  await fetch(SITE + '/api/model?id=3d', { method: 'POST' });
  const obs = await open('/overlay'), studio = await open('/');
  await studio.waitForFunction(() => window.__studio?.stage.id); await obs.waitForFunction(() => window.__overlay?.stage.id);
  await studio.click('#go');
  await studio.waitForFunction(() => window.__studio.motion.calibrated && window.__studio.voice.running, null, { timeout: 25000 });
  // watch a whole loop of the clip from the OBS side
  const seen = await obs.evaluate(async () => { const t = window.__overlay.stage.target, out = []; const end = performance.now() + 13500; while (performance.now() < end) { out.push({ ...t }); await new Promise((r) => setTimeout(r, 40)); } return out; });
  const live = seen.filter((s) => s.live); assert.ok(live.length > seen.length * 0.95, `live ${live.length} of ${seen.length}`);
  const any = (what, f, least = 8) => { const n = live.filter(f).length; assert.ok(n >= least, `${what}: seen ${n} times`); };
  any('turning to his own left turns the bear to screen left, like a mirror', (s) => s.yaw < -0.45);
  assert.equal(live.filter((s) => s.yaw > 0.3).length, 0, 'never turned the wrong way');
  any('his right eye winks on screen right', (s) => s.blinkR > 0.8 && s.blinkL < 0.2);
  assert.equal(live.filter((s) => s.blinkL > 0.8 && s.blinkR < 0.2).length, 0, 'never winked the wrong eye');
  any('mouth opens wide', (s) => s.mouth > 0.9); any('both eyes blink', (s) => s.blinkL > 0.8 && s.blinkR > 0.8, 5);
  any('looks down', (s) => s.pitch > 0.2);
  any('his left arm goes up on screen left', (s) => s.limbs?.RightForeArm?.[1] > 0.6); assert.equal(live.filter((s) => s.limbs?.LeftForeArm?.[1] > 0.6).length, 0, 'never raised the wrong arm');
  // steady when he is steady
  const rest = live.filter((s) => Math.abs(s.yaw) < 0.05 && s.mouth < 0.1 && Math.abs(s.pitch) < 0.05); assert.ok(rest.length > 40, `rest ${rest.length}`);
  assert.ok(Math.max(...rest.map((s) => Math.abs(s.yaw))) < 0.05);

  // swapping avatars must not touch the camera, and OBS must follow
  const before = await studio.evaluate(() => window.__studio.tracker.label && document.getElementById('cam').srcObject.id);
  for (const name of ['Painted Bear', 'Layered Cub', 'Toon Bear', 'Paper Bear', 'Amanita', 'Amanita 2', 'Signal', 'Fizz', 'Biscuit', 'Ember', 'Puddle', 'Chum', 'Boggs', 'Aggie', 'Dill', 'Kirk', 'Tuber', 'Orbital Bear 3D']) {
    await studio.click(`#models button:text-is("${name}"), #models button:has(span:text-is("${name}"))`); const id = await studio.evaluate(() => window.__studio.opt.model);
    await obs.waitForFunction((want) => window.__overlay.stage.id === want, id, { timeout: 8000 });
  }
  assert.equal(await studio.evaluate(() => document.getElementById('cam').srcObject.id), before, 'same camera session');
  assert.ok(await studio.evaluate(() => window.__studio.state.live), 'still live');
  // a Stream Deck button, pressed while the studio is in the background
  assert.equal((await fetch(SITE + '/do/angry')).status, 200); await obs.waitForFunction(() => window.__overlay.stage.target.expr === 2);
  assert.equal((await fetch(SITE + '/do/none')).status, 200);
  // chat emotes: only offered to those who do them, by button, key and Stream Deck; the rest make the nearest plain face
  const pulls = (n) => obs.waitForFunction((want) => window.__overlay.stage.target.expr === want, n, { timeout: 5000 }), offered = () => studio.evaluate(() => [...document.querySelectorAll('#reactions button')].filter((b) => b.offsetParent).length);
  assert.equal(await offered(), 5); await fetch(SITE + '/do/pog'); await pulls(3); await fetch(SITE + '/do/none');
  await studio.click('#models button:has-text("Boggs")'); await obs.waitForFunction(() => window.__overlay.stage.id === 'boggs'); assert.equal(await offered(), 12);
  for (const [name, n] of [['pog', 6], ['laugh', 7], ['cry', 8], ['nervous', 9], ['dance', 10], ['love', 11], ['sleepy', 12]]) { assert.equal((await fetch(SITE + '/do/' + name)).status, 200); await pulls(n); }
  await studio.click('#reactions button:has-text("Pog")'); await pulls(6); await studio.evaluate(() => document.activeElement.blur()); await studio.keyboard.press('d'); await pulls(10);
  await studio.click('#models button:has-text("Orbital Bear 3D")'); await obs.waitForFunction(() => window.__overlay.stage.id === '3d' && window.__overlay.stage.target.expr <= 5);
  // dress-up: a named button, the menu and a key all reach OBS; the bear himself wears none of it
  const wears = (f, v) => obs.waitForFunction(([k, n]) => window.__overlay.stage.target[k] === n, [f, v], { timeout: 5000 });
  await studio.click('#models button:has-text("Signal")'); await fetch(SITE + '/do/outlaw'); await wears('hat', 2); await fetch(SITE + '/do/outlaw'); await wears('hat', 0);
  await studio.selectOption('#wear', '4'); await wears('wear', 4); await studio.focus('#go').catch(() => {}); await studio.evaluate(() => document.activeElement.blur()); await studio.keyboard.press('g'); await wears('prop', 1); await studio.keyboard.press('h'); await wears('helmet', 1); await studio.keyboard.press('h');
  await studio.click('#models button:has-text("Orbital Bear 3D")'); await wears('wear', 0); await fetch(SITE + '/do/bare');
  // Santa hats reach OBS on a realistic avatar and on a cartoon, and come off again
  const hatted = () => obs.waitForFunction(() => { const c = document.querySelector('canvas.santa'); return c && c.style.display !== 'none' && c.nextElementSibling?.className === 'fx'; }, null, { timeout: 8000 });
  await fetch(SITE + '/do/santa'); await wears('santa', 1); await hatted(); await studio.click('#models button:has(span:text-is("Layered Cub"))'); await obs.waitForFunction(() => window.__overlay.stage.id === 'cub'); await hatted();
  await studio.selectOption('#santa', '3'); await wears('santa', 3); await studio.evaluate(() => document.activeElement.blur()); await studio.keyboard.press('x'); await wears('santa', 0); await obs.waitForFunction(() => document.querySelector('canvas.santa')?.style.display === 'none');
  await studio.close(); await obs.waitForFunction(() => window.__overlay.stage.target.live === 0, null, { timeout: 5000 }); // idles, not frozen
  await obs.close(); assert.deepEqual(errors, []);
});

test('OBS never cuts the top of a head off, wears the gear, and the preview has its shape', { skip, timeout: 60000 }, async () => {
  errors = []; const obs = await open('/overlay'), studio = await open('/'); await obs.setViewportSize({ width: 1600, height: 900 }); await studio.waitForFunction(() => window.__studio?.stage.id);
  await studio.waitForFunction(() => { const r = document.getElementById('stage').getBoundingClientRect(); return Math.abs(r.width / r.height - 16 / 9) < 0.02; }); assert.ok(await studio.evaluate(() => document.getElementById('stale').hidden)); await studio.close();
  const cut = await obs.evaluate(async () => {
    const st = window.__overlay.stage, t = document.createElement('canvas'), g = t.getContext('2d', { willReadFrequently: true }), bad = []; t.width = 320; t.height = 180;
    const top = () => { g.clearRect(0, 0, 320, 180); g.drawImage(document.querySelector('#stage canvas'), 0, 0, 320, 180); const d = g.getImageData(0, 0, 320, 180).data; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) return Math.floor(i / 1280); return 180; };
    for (const id of ['3d', 'amanita', 'amanita2', 'cub', 'cutout', 'fizz', 'puppet', 'signal', 'toon', 'biscuit', 'ember', 'puddle', 'chum', 'boggs', 'aggie', 'dill', 'kirk', 'tuber']) { await st.load(id);
      for (const frame of [0, 1, 2]) for (const hat of ['fizz', 'signal', 'biscuit', 'ember', 'puddle', 'chum', 'boggs', 'aggie', 'dill', 'tuber'].includes(id) ? [0, 5] : [0]) { const calm = { frame, hat, prop: 0, wear: 0, santa: 0, helmet: 0, live: 1, yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, mouth: 0 };
        st.set(calm); st.advance(1); for (let i = 0; i < 90; i++) st.advance(1 / 60); const rest = top(); if (rest < 6) bad.push(`${id} ${frame} hat ${hat} at rest ${rest}`);
        st.set({ pitch: -0.5, y: 0.05, z: 0.07, mouth: 1 }); let least = 180; for (let i = 0; i < 24; i++) { st.advance(1 / 60); least = Math.min(least, top()); } if (least < 1) bad.push(`${id} ${frame} hat ${hat} jumping`); } }
    return bad; });
  assert.deepEqual(cut, []); await obs.close(); assert.deepEqual(errors, []);
});

test('nothing pokes through a hat, and no hat is painted across a face', { skip, timeout: 90000 }, async () => {
  errors = []; const poke = readFileSync(join(HERE, 'poke.js'), 'utf8').replace('export function', 'window.poke = function'), all = ['signal', 'fizz', 'biscuit', 'ember', 'puddle', 'chum', 'boggs', 'aggie', 'dill', 'tuber'];
  const look = async (ids) => { const page = await open('/overlay'); await page.setViewportSize({ width: 240, height: 240 }); await page.waitForFunction(() => window.__overlay?.stage.id); await page.addScriptTag({ content: poke });
    const bad = await page.evaluate(async (ids) => {
      const st = window.__overlay.stage, bad = [], calm = { frame: 1, hat: 0, prop: 0, wear: 0, santa: 0, helmet: 0, live: 1, expr: 0, brow: 0, yaw: 0, pitch: 0, roll: 0, mouth: 0 }, run = (n) => { for (let i = 0; i < n; i++) st.advance(1 / 60); };
      const poses = { rest: {}, pog: { expr: 6 }, shocked: { expr: 3, brow: 1 }, nervous: { expr: 9 }, happy: { expr: 1 }, dance: { expr: 10 }, angry: { expr: 2 }, 'leaning back': { pitch: -0.5, mouth: 1 }, nodding: { pitch: 0.45 }, turned: { yaw: 0.7, roll: 0.3 } };
      for (const id of ids) { await st.load(id); calm.helmet = id === 'dill' ? 1 : 0; // bareheaded: his button takes the helmet off
        for (let hat = 1; hat <= 6; hat++) { st.set({ ...calm, hat }); run(60); for (const [name, x] of Object.entries(poses)) { st.set({ ...calm, hat, ...x }); for (const n of [8, 40]) { run(n); const [worst] = window.poke(st.avatar.parts); if (worst) bad.push(`${id} hat ${hat} ${name}: ${worst}`); } } }
        // a Santa hat: when the head leans back, the far side of the fur stays behind it
        st.set({ ...calm, santa: 1 }); st.advance(1 / 60); for (let i = 0; i < 100 && !document.querySelector('canvas.santa'); i++) { st.advance(1 / 60); await new Promise((r) => setTimeout(r, 50)); }
        const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = 240;
        const hang = () => { g.clearRect(0, 0, 240, 240); g.drawImage(document.querySelector('canvas.santa'), 0, 0, 240, 240); const d = g.getImageData(0, 0, 240, 240).data; let low = -1; for (let i = 3; i < d.length; i += 4) if (d[i] > 120) low = Math.floor(i / 960); const s = st.shown ?? st.state ?? st.target, at = st.avatar.crown({ ...s, helmet: calm.helmet, afk: 0, hat: 0 }, 240, 240); return (low - at.y) / (at.r * 2); };
        st.set({ ...calm, santa: 1 }); run(90); st.set({ pitch: -0.5 }); run(60); const h = hang(); if (!(h < 0.17 && h > -0.4)) bad.push(`${id} Santa hat hangs ${h.toFixed(2)} hat widths over the face`); }
      return bad; }, ids);
    await page.close(); return bad; };
  assert.deepEqual((await Promise.all([0, 1, 2, 3].map((i) => look(all.filter((_, j) => j % 4 === i))))).flat(), []); assert.deepEqual(errors, []);
});

test('the voice alone moves his mouth, and stops when it stops', { skip, timeout: 40000 }, async () => {
  errors = []; const page = await open('/'); await page.waitForFunction(() => window.__studio?.stage.id); await page.click('#micBtn'); await page.waitForFunction(() => window.__studio.voice.running);
  const m = await page.evaluate(async () => { const out = []; for (let i = 0; i < 120; i++) { out.push(window.__studio.state.mouth); await new Promise((r) => setTimeout(r, 40)); } return out; });
  assert.ok(m.filter((v) => v > 0.35).length > 25, 'opens: ' + Math.max(...m)); assert.ok(m.filter((v) => v < 0.05).length > 25, 'closes'); await page.close(); assert.deepEqual(errors, []);
});

test('a second studio window takes over cleanly', { skip, timeout: 40000 }, async () => {
  errors = []; const one = await open('/'); await one.waitForFunction(() => window.__studio?.stage.id); const two = await open('/'); await two.waitForFunction(() => window.__studio?.stage.id);
  await one.waitForFunction(() => document.getElementById('go').textContent === 'Use this window instead'); await one.click('#go');
  await two.waitForFunction(() => document.getElementById('go').textContent === 'Use this window instead'); await one.waitForFunction(() => document.getElementById('go').textContent === 'Start camera and mic');
  await one.close(); await two.close(); assert.deepEqual(errors, []);
});

test('Kirk turns his head at the neck, and stays in the picture', { skip, timeout: 30000 }, async () => {
  errors = []; const page = await open('/overlay?model=kirk');
  try {
    await page.waitForFunction(() => window.__overlay?.stage.id === 'kirk');
    const r = await page.evaluate(() => { const st = window.__overlay.stage, calm = { frame: 1, live: 1, yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, mouth: 0, santa: 0 }, out = {};
      for (const [name, x] of Object.entries({ rest: {}, left: { roll: .5 }, right: { roll: -.5 }, back: { pitch: -.5 }, down: { pitch: .5 } })) { st.set({ ...calm, ...x }); for (let i = 0; i < 120; i++) st.advance(1 / 60); const p = st.avatar.pivot(); out[name] = [p.neck, p.skull]; }
      return out; });
    for (const k of ['left', 'right', 'back', 'down']) assert.ok(Math.hypot(r[k][0][0] - r.rest[0][0], r[k][0][1] - r.rest[0][1]) < 60, `${k}: neck stays near the collar`);
    assert.ok(Math.abs(r.left[1][0] - r.left[0][0]) > 40 && Math.sign(r.left[1][0] - r.left[0][0]) === -Math.sign(r.right[1][0] - r.right[0][0]), 'the skull swings over the neck');
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test('Kirk starts green, sends skin color to OBS, remembers it and resets', { skip, timeout: 30000 }, async () => {
  errors = [];
  const obs = await open('/overlay'), studio = await open('/?model=kirk');
  try {
    await studio.waitForSelector('#skin:visible');
    await obs.waitForFunction(() => window.__overlay.stage.id === 'kirk');
    assert.equal(await studio.inputValue('#skin'), '#b4da55');
    for (const rgb of ['#000000', '#ffffff', '#7755ee']) {
      await studio.fill('#skin', rgb);
      await obs.waitForFunction(n => window.__overlay.stage.pose.skin === n, parseInt(rgb.slice(1),16), {timeout:3500});
    }
    await studio.reload();
    await studio.waitForSelector('#skin:visible');
    assert.equal(await studio.inputValue('#skin'), '#7755ee');
    await studio.click('#skinReset');
    await obs.waitForFunction(() => window.__overlay.stage.pose.skin === 0xb4da55);
    // settings from 2.7.0, when he was called Sprig and started a paler green
    await studio.evaluate(() => { const s = JSON.parse(localStorage.orbitalBear2); localStorage.orbitalBear2 = JSON.stringify({ ...s, model: 'sprig', skin: 0xbaca62 }); });
    await studio.goto(SITE + '/?model=sprig'); await studio.waitForSelector('#skin:visible');
    assert.equal(await studio.inputValue('#skin'), '#b4da55'); assert.equal(await studio.evaluate(() => window.__studio.stage.wanted), 'kirk');
    assert.equal(await (await fetch(SITE + '/do/sprig')).text(), 'ok: kirk');
    assert.deepEqual(errors, []);
  } finally { await studio.close(); await obs.close(); }
});

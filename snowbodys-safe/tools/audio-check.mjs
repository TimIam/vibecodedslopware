// Renders every sound without a sound card: numbers for each, spectrogram sheets to look at, and the real mixer under load.
//   node tools/audio-check.mjs [--out <folder>] [--only <text>] [--wav] [--browser]
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import os from 'node:os';
import { BOOK, renderClip } from '../js/audio-book.js'; import { loudness } from '../js/audio-dsp.js'; import { PLACES } from '../js/audio-amb.js';
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : (process.argv[i + 1] || ''); }, has = n => process.argv.includes('--' + n);
const OUT = path.resolve(arg('out') || path.join(os.tmpdir(), 'snowbody-audio')); fs.mkdirSync(OUT, { recursive: true });

/* ---------- pictures ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function png(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8); o.writeUInt32BE(d.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(b)); return Buffer.concat([o.subarray(0, 4), b, c]); };
  const H = Buffer.alloc(13); H.writeUInt32BE(w); H.writeUInt32BE(h, 4); H[8] = 8; H[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', H), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const FONT = {}; '0:757557 1:262227 2:717477 3:717177 4:557117 5:747177 6:747577 7:711222 8:757577 9:757177 a:075735 b:465556 c:034443 d:135553 e:025743 f:346444 g:035316 h:465555 i:202222 j:101116 k:455655 l:622227 m:057755 n:065555 o:025552 p:065644 q:035311 r:056444 s:034216 t:272221 u:055553 v:055552 w:055775 x:055255 y:055316 z:071247 -:007000 .:000002 #:575750'.split(' ').forEach(s => { FONT[s[0]] = [...s.slice(2)].map(Number); });
const text = (img, W, x, y, s, c = [230, 230, 230]) => { for (const ch of s.toLowerCase()) { const g = FONT[ch]; if (g) g.forEach((r, j) => { for (let i = 0; i < 3; i++) if (r & (4 >> i)) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const o = ((y + j * 2 + a) * W + x + i * 2 + b) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; } }); x += 8; } };
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]];[im[i], im[j]] = [im[j], im[i]]; } } for (let L = 2; L <= n; L <<= 1) { const a = -2 * Math.PI / L; for (let i = 0; i < n; i += L) for (let k = 0; k < L / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + L / 2, xr = re[q] * c - im[q] * s, xi = re[q] * s + im[q] * c; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } }
const heat = v => { v = Math.max(0, Math.min(1, v)); return [255 * Math.min(1, Math.max(0, v * 2.2 - 0.5)), 255 * Math.max(0, v * 1.7 - 0.75), 255 * Math.min(1, v < 0.5 ? v * 1.5 : Math.max(0.2, 1.4 - v * 1.3))]; };
// One cell: log-frequency spectrogram 60 Hz to 16 kHz with the waveform under it
function cell(img, W, X, Y, w, h, x, sr, label) {
  const N = 1024, wave = 18, H = h - wave - 14, spec = [];
  for (let c = 0; c < w; c++) { const re = new Float64Array(N), im = new Float64Array(N), o = Math.floor((x.length) * c / w) - N / 2; for (let i = 0; i < N; i++) re[i] = (x[o + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fft(re, im); spec.push(Float64Array.from({ length: N / 2 }, (_, i) => 20 * Math.log10(Math.hypot(re[i], im[i]) / (N / 4) + 1e-9))); }
  for (let c = 0; c < w; c++) for (let y = 0; y < H; y++) { const f = 60 * Math.pow(16000 / 60, 1 - y / H), b = f * N / sr; let v = -120; if (b < N / 2 - 1) { const i = Math.floor(b), q = b - i; v = spec[c][i] * (1 - q) + spec[c][i + 1] * q; } const [r, g, bl] = heat((v + 84) / 72), o = ((Y + 14 + y) * W + X + c) * 3; img[o] = r; img[o + 1] = g; img[o + 2] = bl; }
  for (let c = 0; c < w; c++) { let p = 0; for (let i = Math.floor(x.length * c / w), e = Math.floor(x.length * (c + 1) / w); i < e; i++) p = Math.max(p, Math.abs(x[i])); const n = Math.round(p * wave / 2); for (let y = -n; y <= n; y++) { const o = ((Y + h - wave / 2 + y - 1) * W + X + c) * 3; img[o] = 120; img[o + 1] = 200; img[o + 2] = 255; } }
  text(img, W, X + 2, Y, label);
}
export function sheet(file, items, cols = 6, w = 200, h = 150) { const rows = Math.ceil(items.length / cols), W = cols * (w + 8), Hh = rows * (h + 8), img = Buffer.alloc(W * Hh * 3, 14); items.forEach((it, i) => cell(img, W, (i % cols) * (w + 8) + 4, Math.floor(i / cols) * (h + 8) + 4, w, h, it.x, it.sr, it.label)); png(file, W, Hh, img); }
export function wav(file, chans, sr) { const n = chans[0].length, c = chans.length, b = Buffer.alloc(44 + n * c * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * c * 2, 40); for (let i = 0; i < n; i++) for (let j = 0; j < c; j++) b.writeInt16LE(Math.max(-1, Math.min(1, chans[j][i])) * 32767, 44 + (i * c + j) * 2); fs.writeFileSync(file, b); }

/* ---------- every clip ---------- */
let bad = 0; const fail = m => { bad++; console.log('FAIL', m); };
const only = arg('only'), names = Object.keys(BOOK).filter(n => !only || n.includes(only)), items = [], rows = []; let ms = 0, bytes = 0;
for (const name of names) for (let v = 0; v < BOOK[name].n; v++) {
  const t0 = performance.now(), c = renderClip(name, v), dt = performance.now() - t0; ms += dt; const x = c.chans[0]; bytes += x.length * c.chans.length * 4;
  let peak = 0, dc = 0, nan = 0, cf = 0, e = 0; for (const ch of c.chans) for (let i = 0; i < ch.length; i++) { const a = ch[i]; if (!Number.isFinite(a)) nan++; peak = Math.max(peak, Math.abs(a)); }
  for (let i = 0; i < x.length; i++) { dc += x[i]; if (i) { const d = x[i] - x[i - 1]; cf += d * d; } e += x[i] * x[i]; }
  const L = loudness(c.chans, c.sr), bright = Math.sqrt(cf / (e || 1)) * c.sr / (2 * Math.PI), s = BOOK[name];
  if (nan) fail(`${name}#${v} has ${nan} bad samples`); if (peak > 0.9) fail(`${name}#${v} peak ${peak}`); if (peak < 0.05) fail(`${name}#${v} is silent`); if (Math.abs(dc / x.length) > 0.01) fail(`${name}#${v} dc`);
  if (!s.loop && Math.abs(x[x.length - 1]) > 0.01) fail(`${name}#${v} ends with a click`);
  if (s.loop) for (const ch of c.chans) { let d = 0; for (let i = 1; i < ch.length; i++) d = Math.max(d, Math.abs(ch[i] - ch[i - 1])); if (Math.abs(ch[0] - ch[ch.length - 1]) > d * 1.05) fail(`${name}#${v} seam`); }
  rows.push({ name, v, sec: +(x.length / c.sr).toFixed(2), peak: +peak.toFixed(2), loud: +L.toFixed(1), mixed: +(L + s.mix).toFixed(1), bright: Math.round(bright), ms: Math.round(dt) }); items.push({ x, sr: c.sr, label: name + '#' + v, name, v });
  if (has('wav')) wav(path.join(OUT, `${name}-${v}.wav`), c.chans, c.sr);
}
for (const id of Object.keys(PLACES)) { const c = renderClip('echo:' + id); if (c.chans.some(a => a.some(z => !Number.isFinite(z)))) fail('echo ' + id); items.push({ x: c.chans[0], sr: c.sr, label: 'echo-' + id, name: 'echo', v: 0 }); }
// Variants must really differ
const by = {}; for (const it of items) (by[it.name] ||= []).push(it.x); for (const n in by) if (n !== 'echo') for (let i = 1; i < by[n].length; i++) { let s = 0, a = 0, b = 0; const p = by[n][0], q = by[n][i]; for (let j = 0; j < Math.min(p.length, q.length); j++) { s += p[j] * q[j]; a += p[j] ** 2; b += q[j] ** 2; } if (Math.abs(s) / Math.sqrt(a * b) > 0.97 && !['victory'].includes(n)) fail(`${n} variants 0 and ${i} are the same`); }
fs.writeFileSync(path.join(OUT, 'numbers.json'), JSON.stringify(rows, null, 1));
const show = has('all') ? rows : rows.filter(r => r.v === 0); console.log('name                       sec  peak  loud  mixed bright ms'); for (const r of show) console.log(r.name.padEnd(26), String(r.sec).padStart(4), String(r.peak).padStart(5), String(r.loud).padStart(6), String(r.mixed).padStart(6), String(r.bright).padStart(6), String(r.ms).padStart(4));
const firsts = items.filter(i => i.v === 0), pages = Math.ceil(firsts.length / 48); for (let p = 0; p < pages; p++) sheet(path.join(OUT, `sheet-${p + 1}.png`), firsts.slice(p * 48, p * 48 + 48), 8);
console.log(`${rows.length} clips, ${(ms / 1000).toFixed(1)} s to render, ${(bytes / 1048576).toFixed(0)} MB, ${pages} sheets in ${OUT}`);

/* ---------- the real mixer, in Chrome, offline ---------- */
if (has('browser')) {
  const { chromium } = await import('playwright-core'), base = 'http://localhost:3344/snowbodys-safe/';
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio'] });
  try {
    const page = await b.newPage(), errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text()); });
    await page.route('**/audio-check-blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="height:100vh">x</body>' })); await page.goto(base + 'audio-check-blank');
    // Chrome can wait forever if an offline render is the first thing to need its HRTF data, so have it loaded first
    await page.evaluate(async () => { const w = new OfflineAudioContext(2, 128, 48000), q = w.createPanner(); q.panningModel = 'HRTF'; q.connect(w.destination); window.warm = q; await new Promise(r => setTimeout(r, 600)); });
    const scene = async (name, sec, setup) => {
      const late = new Promise((_, no) => setTimeout(() => no(new Error(name + ' took over 150 s')), 150000).unref()); const o = await Promise.race([late, page.evaluate(async ([sec, src]) => {
        const { createAudio } = await import('./js/audio.js'); let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const ctx = new OfflineAudioContext(2, sec * 48000, 48000), a = createAudio({ context: ctx, random }); for (const v of ['master', 'effects', 'music', 'voices']) a.setVolume(v, 1);
        const each = await (0, eval)('(' + src + ')')(a, random, ctx), log = { max: 0, hrtf: 0, seen: {}, red: 0, reds: [] };
        // The clock only moves while rendering, so stop it 30 times a second and run the game loop there
        if (each) for (let i = 1; i < sec * 30; i++) ctx.suspend(i / 30).then(() => { try { each(1 / 30, i / 30); } catch (e) { console.error('scene ' + e.stack); } const s = a.stats(); log.max = Math.max(log.max, s.voices); log.hrtf = Math.max(log.hrtf, s.hrtf); log.reds.push(s.reduction); if (i > 15) log.red = Math.min(log.red, s.reduction); for (const n of s.playing) log.seen[n] = 1; ctx.resume(); });
        else log.max = a.stats().voices;
        const t0 = performance.now(), r = await ctx.startRendering(), pack = f => { const u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
        return { l: pack(r.getChannelData(0).slice()), r: pack(r.getChannelData(1).slice()), log, cost: (performance.now() - t0) / 1000 / sec, unknown: a.stats().unknown };
      }, [sec, setup.toString()])]);
      const f = s => { const u = Buffer.from(s, 'base64'); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); }, ch = [f(o.l), f(o.r)];
      let peak = 0, hot = 0, nan = 0, e = 0; for (const c of ch) for (const x of c) { const y = Math.abs(x); if (!(y >= 0)) nan++; if (y > peak) peak = y; if (y > 0.9) hot++; e += x * x; }
      if (nan) fail(`${name}: bad samples`); if (peak >= 0.98) fail(`${name}: clips at ${peak}`); if (peak < 0.02) fail(`${name}: silent`); if (hot > ch[0].length * 2 * 0.002) fail(`${name}: limiter leaning, ${hot} hot samples`); if (o.log.max > 41) fail(`${name}: ${o.log.max} voices`); if (o.unknown.length) fail(`${name}: unknown ${o.unknown}`);
      if (has('verbose')) console.log(Object.keys(o.log.seen).join(' ')); console.log(`${name.padEnd(16)} peak ${peak.toFixed(2)}  loudest ${loudness(ch, 48000).toFixed(1)} dB  average ${(10 * Math.log10(e / ch[0].length / 2)).toFixed(1)} dB  over 0.9: ${hot}  voices ${o.log.max}  hrtf ${o.log.hrtf}  squeeze ${o.log.red.toFixed(1)} dB  cpu ${(o.cost * 100).toFixed(0)}%`);
      wav(path.join(OUT, `scene-${name}.wav`), ch, 48000); scenes.push({ x: ch[0], sr: 48000, label: name }); return o;
    }, scenes = [];
    await scene('forty-at-once', 3, async (a, rnd) => { const all = a.names().filter(n => !/^(bed|storm|howl|hum|organ|lift|v-|ring|siren)/.test(n)); await a.ready(all); for (let i = 0; i < 60; i++) a.play(all[Math.floor(rnd() * all.length)], { x: rnd() * 12 - 6, y: 1, z: rnd() * 12 - 6 }); });
    await scene('forty-splats', 2, async (a, rnd) => { const all = a.names().filter(n => /^(splat|wall-down|throw|hit-me|victory)/.test(n)); await a.ready(all); for (let i = 0; i < 80; i++) a.play(all[i % all.length], { x: rnd() * 4 - 2, y: 1, z: rnd() * 4 - 2, gain: 1.5 }); });
    await scene('packing', 3, async a => { await a.ready(['pack-0', 'pack-1', 'pack-2', 'pack-3', 'pack-4', 'pack-grade', 'pack-done-ice']); const v = { x: 0, y: 0, z: 3, alive: true, act: 'free', vx: 0, vz: 0, look: 'kid' }, app = { me: 0, playing: true, views: [v], state: { tick: 0, phase: 'fight', phaseEnd: 1e6, players: [v], storm: 0 } }; return (dt, t) => { app.state.tick += 2; v.act = t > 0.1 && t < 2.4 ? 'pack' : 'free'; a.update(dt, app); if (t > 2.38 && !app.done) { app.done = 1; a.event({ type: 'packed', slot: 0, q: 1 }, app); } }; });
    await scene('walking', 7, async a => { await a.ready(['step-powder', 'step-packed', 'step-ice', 'step-wood', 'step-road', 'roll-snow', 'throw-hard', 'windup', 'scuff']); const v = { x: 0, y: 0, z: 3, alive: true, act: 'free', vx: 5.2, vz: 0, look: 'kid', charge: 1 }, app = { me: 0, playing: true, views: [v], state: { tick: 0, phase: 'fight', phaseEnd: 1e6, players: [v], storm: 0 } }; return (dt, t) => { app.state.tick += 2; v.surface = ['snow', 'ice', 'wood', 'road'][Math.floor(t)] || 'snow'; v.act = t > 4 && t < 4.56 ? 'roll' : t > 5 && t < 5.7 ? 'windup' : t >= 5.7 && t < 5.8 ? 'release' : t >= 5.8 && t < 6.1 ? 'follow' : 'free'; a.update(dt, app); }; });
    await scene('ball-past-ear', 2, async a => { await a.ready(['flyby', 'whistle']); const v = { x: 0, y: 0, z: 0, alive: true, act: 'free', vx: 0, vz: 0 }, app = { me: 0, playing: true, views: [v], state: { tick: 0, phase: 'fight', phaseEnd: 1e6, players: [v], storm: 0, balls: [{ id: 1, owner: 9, x: 0.8, y: 1.6, z: 14, vx: 0, vy: 0, vz: -22 }, { id: 2, owner: 9, x: -0.9, y: 1.6, z: 24, vx: 0, vy: 0, vz: -20 }] } }; a.listener({ matrixWorld: { elements: [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 1.6, -1, 1] } }); return dt => { for (const b of app.state.balls) b.z += b.vz * dt; a.update(dt, app); }; });
    await scene('you-are-hit', 4, async (a, rnd) => { await a.ready(['hit-me', 'ring', 'splat-packed-person', 'v-grandma-oof', 'splat-packed-snow', 'storm']); const v = { x: 0, y: 0, z: 0, alive: true, look: 'grandma', team: 0 }, c = { me: 0, state: { players: [v] }, view: () => v }; let done = 0; return (dt, t) => { if (Math.random() < 0.2) a.play('splat-packed-snow', { x: rnd() * 10 - 5, y: 1, z: 5 }); if (t > 1 && !done) { done = 1; a.event({ type: 'hit', slot: 0, by: 9, q: .5, x: 0, y: 1, z: 0 }, c); } }; });
    // The real sim with real bots, if they are written: a whole round on each level, sped along by starting near the fight
    for (const id of Object.keys(PLACES)) await scene('match-' + id, 34, new Function('a', 'rnd', 'ctx', `return (async () => {
      const get = p => import(p).catch(e => null), S = await get('./js/shared/sim.js'), B = await get('./js/shared/bots.js'), L = (await get('./js/shared/levels/${id}.js'))?.default;
      a.ambience(L || '${id}'); await a.ready(); await a.ready(a.names().filter(n => !/^(bed|organ|lift)/.test(n))); if (!S || !L) { console.log('no sim'); return (dt, t) => a.update(dt, { me: 0, playing: true, level: { id: '${id}' }, state: { tick: t * 60, phase: 'whiteout', phaseEnd: 9e9, players: [], storm: Math.min(1, t / 12) } }); }
      const sim = S.createSim({ seed: 11, levelId: '${id}', roster: [] }), bots = B?.createBots?.(sim, 5) || { think() {         // no bots yet: everybody runs about, packs and throws at the nearest enemy
        const st = sim.state; st.players.forEach((p, i) => { const k = (st.tick + i * 37) % 300, foe = st.players.filter(q => q.team !== p.team && q.alive).sort((m, n) => Math.hypot(m.x - p.x, m.z - p.z) - Math.hypot(n.x - p.x, n.z - p.z))[0]; if (!foe) return;
          const yaw = Math.atan2(foe.x - p.x, foe.z - p.z) + (rnd() - .5) * .03; sim.setInput(i, { seq: st.tick, mx: Math.sin(k / 20 + i), mz: Math.cos(k / 33 + i), yaw, pitch: 0.05, btn: k < 60 ? 32 : k > 90 && k < 145 ? 1 : k === 200 ? 4 : st.phase === 'prep' && k > 205 ? 64 : 0 }); }); } }; const run = f => { if (bots) bots.think(); sim.step(); for (const e of sim.drain()) if (f) a.event(e, app); };
      const app = { me: 2, playing: true, level: sim.level || L, get state() { return sim.state; }, views: sim.state.players, session: { balls: () => sim.state.balls } };
      while (!(sim.state.phase === 'prep' && sim.state.phaseEnd - sim.state.tick < 60 * 9) && sim.state.tick < 9000) run(false);
      return (dt, t) => { run(true); run(true); const p = sim.state.players[2], s = Math.sin(p.yaw), c = Math.cos(p.yaw); a.listener({ matrixWorld: { elements: [-c, 0, s, 0, 0, 1, 0, 0, -s, 0, -c, 0, p.x - s * 3, p.y + 2, p.z - c * 3, 1] } }); a.update(dt, app); };
    })()`));
    await scene('last-one-standing', 16, async a => { a.ambience('black-ice'); await a.ready(['siren', 'storm', 'howl', 'heartbeat', 'count', 'whistle-long', 'round-win', 'victory', 'cheer-big', 'groan', 'v-goth-woohoo', 'bed-ice', 'echo:black-ice']); const P = Array.from({ length: 16 }, (_, i) => ({ slot: i, team: i < 8 ? 0 : 1, alive: i === 0 || i > 12, look: 'goth', act: 'free', x: i - 8, y: 0, z: i < 8 ? -8 : 8, vx: 0, vz: 0 })), app = { me: 0, playing: true, level: { id: 'black-ice' }, views: P, state: { tick: 0, matchNo: 1, phase: 'whiteout', phaseEnd: 720, players: P, storm: 0 } }; a.event({ type: 'phase', phase: 'whiteout' }, app); return (dt, t) => { const s = app.state; s.tick += 2; s.storm = Math.min(1, t / 8); a.update(dt, app); if (t > 12 && !app.over) { app.over = 1; s.phase = 'roundEnd'; s.phaseEnd = 1e6; a.event({ type: 'roundWon', team: 0 }, app); a.event({ type: 'matchWon', team: 0 }, app); } }; });
    sheet(path.join(OUT, 'scenes.png'), scenes, 2, 760, 190);
    // And live: silent until a click, running after it, clips made in the worker
    const live = await b.newPage(); live.on('pageerror', e => errs.push(String(e))); live.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push(m.text()); });
    await live.route('**/audio-check-blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="height:100vh">x</body>' })); await live.goto(base + 'audio-check-blank');
    const before = await live.evaluate(async () => { window.A = (await import('./js/audio.js')).audio; A.play('click'); A.update(0.016, {}); return { ctx: !!A.context, playing: A.stats().voices }; }); if (before.ctx || before.playing) fail('sound before a click');
    const t0 = Date.now(); await live.evaluate(() => A.ready()); const took = Date.now() - t0; await live.mouse.click(50, 50);
    const after = await live.evaluate(async () => { await new Promise(r => setTimeout(r, 300)); A.setVolume('music', 0.33); A.play('UI_click'); A.play('nonsense-name').stop(); A.play('whistle', { x: 3, y: 1, z: 2 }).set({ gain: 0.5 }).stop(); const h = A.play('siren', { x: 1, y: 1, z: 1 }); await new Promise(r => setTimeout(r, 200)); const s = A.stats(); h.stop(); A.ambience('black-ice'); A.ambience(null); await new Promise(r => setTimeout(r, 400)); return { ...s, state: A.context.state, left: A.stats().voices, saved: localStorage.getItem('sbs.audio'), names: undefined }; });
    if (after.state !== 'running' || !after.voices || !after.worker || after.left) fail('live: ' + JSON.stringify(after)); if (!/"music":0.33/.test(after.saved)) fail('volume not saved');
    console.log(`live: ${after.clips} clips ready in ${took} ms, worker ${after.worker}, context ${after.state}, saved ${after.saved}`); if (errs.length) fail('page errors: ' + [...new Set(errs)].slice(0, 6).join(' | '));
  } finally { await b.close(); }
}
console.log(bad ? `${bad} PROBLEMS` : 'ALL GOOD'); process.exit(bad ? 1 : 0);

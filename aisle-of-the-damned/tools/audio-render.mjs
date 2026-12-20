#!/usr/bin/env node
// Audio levels check for Aisle of the Damned. Serves the repo root, opens tools/audio-preview.html in headless
// Chrome (playwright-core) and renders its standard set through the game's own engine and mixer with an
// OfflineAudioContext: a few sound-effect reels, the main themes with their combat / night / phase layers, one
// absurdly large fight. Writes each as a WAV (24 kHz mono, 16 bit) plus levels.json to docs/audio/ and prints
// peak / RMS. Exit code 1 if anything clips, comes out silent, or the page logs an error.
//
//   node aisle-of-the-damned/tools/audio-render.mjs [--out <dir>] [--only <name,name>] [--live] [--headed]
//
// --live also loads the real game with ?audio, lets it make sound (in real time, muted), walks it through the
// title, town, a field, a fight, the shop and a dungeon, and checks the score and the cues followed.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.resolve(opt('out', path.join(here, '..', 'docs', 'audio')));
fs.mkdirSync(out, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, u);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/`;
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], fails = [];
const check = (name, ok, info = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, info); if (!ok) fails.push(name); };
const watch = page => { page.on('pageerror', e => errors.push('pageerror: ' + String(e.message || e).slice(0, 400))); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|swiftshader|WebGL|404/i.test(m.text())) errors.push('console: ' + m.text().slice(0, 400)); }); };
let code = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage(); watch(page);
  await page.goto(base + 'tools/audio-preview.html');
  await page.waitForFunction(() => window.audioSets && window.audioRender);
  let names = await page.evaluate(() => window.audioSets);
  if (typeof opt('only', false) === 'string') names = names.filter(n => opt('only').split(',').some(o => n.includes(o)));
  const levels = {};
  console.log('render'.padEnd(34), 'len', ' peak dB', ' RMS dB', ' loudest', 'clip', 'played/dropped/stolen/missed');
  for (const name of names) {
    const r = await page.evaluate(n => window.audioRender(n), name);
    fs.writeFileSync(path.join(out, name + '.wav'), Buffer.from(r.wav, 'base64'));
    levels[name] = { seconds: r.dur, peakDb: r.peakDb, rmsDb: r.rmsDb, loudest300msDb: r.loudestDb, clippedSamples: r.clipped, ...r.stats };
    console.log(name.padEnd(34), String(r.dur).padStart(3), String(r.peakDb).padStart(8), String(r.rmsDb).padStart(7), String(r.loudestDb).padStart(8), String(r.clipped).padStart(4), `${r.stats.played}/${r.stats.dropped}/${r.stats.stolen}/${r.stats.missed}`);
    check(name + ': no clipping', r.clipped === 0 && r.peak < 0.999, `peak ${r.peakDb} dBFS`);
    check(name + ': audible', r.rmsDb > -45, `RMS ${r.rmsDb} dBFS`);
    check(name + ': every sample was ready', r.stats.missed === 0, `missed ${r.stats.missed}`);
  }
  fs.writeFileSync(path.join(out, 'levels.json'), JSON.stringify({ note: 'Offline renders through the game mixer at default volumes (tools/audio-render.mjs). dBFS; loudest300ms is the loudest 0.3 s window (RMS).', levels }, null, 1) + '\n');
  await page.close();

  if (opt('live', false)) {
    const p = await (await browser.newContext({ viewport: { width: 800, height: 500 } })).newPage(); watch(p);
    await p.goto(base + '?seed=20261&audio&gfx=soft');
    await p.waitForFunction(() => window.__ad && window.__ad.ready && window.__aud);
    const ev = (fn, a) => p.evaluate(fn, a), wait = ms => p.waitForTimeout(ms);
    const st = () => ev(() => { const s = window.__aud.state(); return { running: s.running, ctx: s.context, music: s.music.playing, want: s.music.want, mix: s.music.mix, amb: s.ambience.key, beds: Object.keys(s.ambience.beds), voices: s.voices, played: s.played, missed: s.missed, dead: s.dead, samples: s.samples, cues: s.cues }; });
    await ev(async () => {
      window.__aud.start(); await window.__aud.warm;
      const E = window.__aud.E, an = E.ctx.createAnalyser(); an.fftSize = 2048; E.out.connect(an);
      const d = new Float32Array(2048); window.__peak = 0; window.__sum = 0; window.__n = 0;
      setInterval(() => { an.getFloatTimeDomainData(d); for (const x of d) { const a = Math.abs(x); if (a > window.__peak) window.__peak = a; window.__sum += x * x; window.__n++; } }, 20);
    });
    // Sample generation can take several seconds on software GL. Wait for the
    // requested theme and enough game frames to arm the loot and till listeners.
    const theme = async id => {
      await p.waitForFunction(id => window.__aud.state().music.playing?.startsWith(id), id, { timeout: 60000 });
      await ev(() => new Promise(r => { let n = 0; const frame = () => ++n === 10 ? r() : requestAnimationFrame(frame); requestAnimationFrame(frame); }));
      await wait(700);
    };
    await theme('title');
    let s = await st();
    check('live: the context runs and the title theme plays', s.running && s.music === 'title', JSON.stringify({ ctx: s.ctx, music: s.music, want: s.want }));
    await ev(() => window.__ad.newChar({ name: 'Earwig', cls: 'butcher', race: 'hearthfolk' })); await theme('cap:crumbton');
    s = await st(); check('live: Hearthfolk start in Crumbton', s.music === 'cap:crumbton' && s.amb === 'farm', JSON.stringify({ music: s.music, amb: s.amb }));
    await ev(() => window.__ad.teleport('town')); await theme('town');
    s = await st(); check('live: Brindlemarket has its theme and its market air', s.music === 'town' && s.amb === 'town' && s.beds.includes('amb_market'), JSON.stringify({ music: s.music, amb: s.amb, beds: s.beds }));
    await ev(() => { window.__ad.teleport('field', { zone: 'furrowfield' }); window.__ad.G.hero.x = 40; window.__ad.G.hero.z = 30; }); await theme('vale');
    s = await st(); check('live: Furrowfield plays the Vale theme over farm ambience', s.music === 'vale' && s.amb === 'farm', JSON.stringify({ music: s.music, amb: s.amb, beds: s.beds }));
    await ev(() => { window.__ad.G.hero.x = 2; window.__ad.G.hero.z = 3; }); await theme('cap:crumbton');
    s = await st(); check('live: walking into the capital changes to its theme', s.music === 'cap:crumbton', JSON.stringify({ music: s.music, want: s.want }));
    // Drive the real UI observer, drop scanner and pickup log with an offline item.
    const baseline = s.cues;
    await ev(async () => {
      const a = window.__ad, { makeGood } = await import('./js/data.js');
      a.panel('bag');
      a.G.ground.push({ id: 'audio-test', item: makeGood('bone_meal'), x: a.G.hero.x + 2, z: a.G.hero.z });
    });
    await wait(650);
    await ev(() => { const a = window.__ad; a.panel('bag', false); a.G.pickup('audio-test'); });
    await wait(650); s = await st();
    for (const id of ['ui_open', 'ui_close', 'loot_drop', 'loot_pickup']) check('live: ' + id, s.cues[id] > (baseline[id] || 0));
    // a fight: walk to the nearest monster and hit it until something dies
    const before = s.cues;
    await ev(() => { const A = window.__ad, G = A.G; A.setLevel(8); let e = null, bd = 1e9; for (const o of G.world.ents) if (o.kind === 'monster' && o.alive && !o.grubb) { const d = Math.hypot(o.x - G.hero.x, o.z - G.hero.z); if (d < bd) { bd = d; e = o; } } G.hero.x = e.x + 1.5; G.hero.z = e.z; G.attack(e); window.__foe = e.id; });
    for (let i = 0; i < 16; i++) { await ev(() => { const A = window.__ad; A.heal(); A.attackNearest(); A.cast(0); A.cast(1); }); await wait(500); }
    s = await st();
    const got = k => (s.cues[k] || 0) - (before[k] || 0), hits = Object.keys(s.cues).filter(k => /^hit_/.test(k)).reduce((n, k) => n + got(k), 0), swings = Object.keys(s.cues).filter(k => /^swing_/.test(k)).reduce((n, k) => n + got(k), 0);
    check('live: a fight makes swings, impacts and voices', hits > 3 && swings > 3 && Object.keys(s.cues).some(k => /^voc_|^die_/.test(k)), JSON.stringify({ hits, swings, voc: Object.keys(s.cues).filter(k => /^voc_|^die_/.test(k)) }));
    check('live: the combat layer came in', s.mix.combat > 0.5, JSON.stringify(s.mix));
    await ev(() => { const A = window.__ad; for (let i = 0; i < 40; i++) { A.G.hero.x += 0.5; A.G.hero.z += 0.2; } });
    await ev(() => window.__ad.teleport('shop')); await theme('shop');
    s = await st(); check('live: the shop plays its muzak over the hum', s.music === 'shop' && s.amb === 'shop' && (s.cues.door || 0) > 0, JSON.stringify({ music: s.music, amb: s.amb, door: s.cues.door }));
    const salesBefore = s.cues.sale || 0;
    await ev(async () => {
      const shop = window.__ad.G.shop, api = await import('./js/shop.js'), data = await import('./js/data.js');
      const shelf = shop.fixtures.find(f => f.type === 'fix_shelf');
      if (!api.listings(shop).length) api.stockSlot(shop, shelf.id, 0, data.makeGood('bone_meal'), 3);
      const item = api.listings(shop)[0];
      if (!item || !api.buyListing(shop, item.listingId, item.price).ok) throw Error('Offline test sale failed');
    });
    await wait(650); s = await st(); check('live: the till rings on a visitor purchase', s.cues.sale > salesBefore);
    await ev(() => window.__ad.teleport('dungeon')); await theme('dun:');
    s = await st(); check('live: the dungeon has its own theme and cave air', /^dun:/.test(s.music || '') && s.amb === 'dungeon' && (s.cues.portal || 0) > 0, JSON.stringify({ music: s.music, amb: s.amb }));
    await ev(() => window.__ad.teleport('rocks')); await theme('grubb');
    s = await st(); check('live: Grubb has his theme at the Two Rocks', s.music === 'grubb', JSON.stringify({ music: s.music, want: s.want }));
    const lv = await ev(() => ({ peak: window.__peak, rms: Math.sqrt(window.__sum / Math.max(1, window.__n)) }));
    check('live: real-time output never reached full scale', lv.peak < 0.999 && lv.peak > 0.02, `peak ${(20 * Math.log10(lv.peak)).toFixed(1)} dBFS, RMS ${(20 * Math.log10(lv.rms)).toFixed(1)} dBFS`);
    check('live: the audio never switched itself off', !s.dead && s.running, JSON.stringify({ played: s.played, missed: s.missed, samples: s.samples }));
    await p.close();
  }
  check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
  if (fails.length) code = 1;
} catch (e) { console.error(e); code = 1; }
await browser.close(); server.close();
console.log(code ? `FAILED: ${fails.join('; ')}` : `audio renders ok -> ${out}`);
process.exit(code);

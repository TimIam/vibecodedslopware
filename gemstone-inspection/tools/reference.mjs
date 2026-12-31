// Draws the reference pictures of the handbook and the notebook from the game's own stones: two for every sign, from two kinds of stone where two kinds show it.
//   PORT=3391 node tools/dev.mjs   then   node gemstone-inspection/tools/reference.mjs [http://localhost:3391] [species or cuts[,...] [key[,...]]]
// Things inside are tried on several stones, each drawn with and without the thing; the stones where it shows best are kept. Writes pics/ and pics.js.
// Heavy on the graphics card: not on Tim's PC while they play. On a Mac: ANGLE=metal. Gems can be drawn at the same time, one process each.
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(path.dirname(fileURLToPath(import.meta.url))), base = process.argv[2] || 'http://localhost:3391', only = (process.argv[3] || '').split(',').filter(Boolean), keys = (process.argv[4] || '').split(',').filter(Boolean);
const list = path.join(here, 'pics.js'), read = async () => fs.existsSync(list) ? (await import('../pics.js?' + Date.now())).default : {}, PICS = {};
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=' + (process.env.ANGLE || 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] });
async function maker() {
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 1200 } })).newPage(); page.on('pageerror', e => console.log('page:', e.message));
  await page.goto(base + '/gemstone-inspection/style.css');
  await page.evaluate(async () => {
    document.body.innerHTML = '<canvas id="c" style="width:452px;height:452px;display:block"></canvas>';
    const [{ loadRules }, { Eyepiece }, dials] = await Promise.all(['rules', 'eyepiece', 'dials'].map(f => import(`/gemstone-inspection/${f}.js`)));
    const g = await loadRules(), T = g.statics(), eye = new Eyepiece(document.getElementById('c')); await eye.build(); let views = 0;
    const W = 320, frame = () => new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0); });
    // a finished picture of what the instrument shows now; the middle of the field
    const draw = async (size, samples, side = 0.7) => { const k = 0.7 / side, c = document.getElementById('c').style; c.width = c.height = 452 * k + 'px'; size = Math.round(size * Math.min(k, 2)); eye.full = size; eye.reset(); const v = ++views; while (eye.samples < samples) { eye.frame(v, String(v), g.scene, g.exposure(), performance.now()); await frame(); } };
    const out = document.createElement('canvas'), cut = (from, side, w = W, h = W) => { out.width = w; out.height = h; const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h); const a = from.width * side, b = from.height * side * (h / w) * (from.width / from.height); x.drawImage(from, (from.width - a) / 2, (from.height - b) / 2, a, b, 0, 0, w, h); return out; };
    const file = async c => { const b = await new Promise(r => c.toBlob(r, 'image/webp', 0.82)); return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer()))); };
    const pixels = () => { const n = 72, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }), k = document.getElementById('c'), a = k.width * 0.7; x.drawImage(k, (k.width - a) / 2, (k.height - a) / 2, a, a, 0, 0, n, n); return x.getImageData(0, 0, n, n).data; };
    const find = (cls, o, seeds, from = 11) => { const l = []; for (let s = from; s < from + 400 && l.length < seeds; s++) { g.startPractice(cls, s); if (g.shows(o)) l.push(s); } return l; };
    const whole = () => { g.zoom(0.74, 0, 0); };      // room for the stone in the square
    window.sign = async (sp, o, pick, show8) => {
      const i = T.obs[o], t = i.tool, kinds = i.in[sp].kinds.slice(0, 4);
      const many = t === 0 ? 5 : 6; let could = kinds.map(k => ({ k, seeds: find(k, o, many) })).filter(c => c.seeds.length); if (!could.length) return null;
      if (t === 9 || t === 10 || t === 11) {      // drawn instruments
        const { k, seeds } = could[0], c = document.createElement('canvas'), l = []; g.startPractice(k, seeds[0]); g.tool(t);
        if (t === 11) { c.width = 640; c.height = 128; dials.spectrum(c, g); const band = await file(c); dials.graph(c, g); return { cls: [k, [k, 'the same light as a graph']], files: [band, await file(c)] }; }
        // the refractometer as the instrument draws it: the same scale, zoom and order of numbers. The two pictures show how far apart readings under one sign can be:
        // the lowest and the highest of many stones, turned until the edges are fully apart. Where every stone reads the same: apart, and turned until they meet.
        if (t === 9) {
          const read = ([k, s]) => { g.startPractice(k, s); g.tool(t); g.gemTurn(Math.PI / 2); const e = g.edges(); return e.any ? (e.fixed + e.moving) / 2 : 0; }, all = kinds.flatMap(k => find(k, o, 60).map(s => [k, s])).sort((a, b) => read(a) - read(b)), low = all[0], high = all.at(-1), one = read(high) - read(low) < 0.002;
          const mid = one ? read(low) : (read(low) + read(high)) / 2, near = read(high) - read(low) < 0.02;      // the same part of the scale in both, where it fits
          for (const n of [0, 1]) {
            const [k, s] = one || !n ? low : high, own = read([k, s]); g.gemTurn(one && n ? 0 : Math.PI / 2); c.width = c.height = 480; dials.refractometer(c, g, Math.round((near ? mid : own) * 200) / 200);
            const e = g.edges(), v = [e.moving, e.fixed].sort().map(x => x.toFixed(3)); l.push([[k, !e.any ? 'dark up to 1.81' : e.smear ? (n ? 'turned: still blurred' : 'one blurred edge') : v[0] === v[1] ? (e.two ? `turned until the edges meet at ${v[0]}` : one && n ? `turned: still one edge at ${v[0]}` : `one edge at ${v[0]}`) : `${v[0]} and ${v[1]}`], await file(c)]);
          }
          return { cls: l.map(x => x[0]), files: l.map(x => x[1]) };
        }
        const two = (k, s) => { g.startPractice(k, s); g.tool(t); }, last = could.at(-1), pair = [[k, seeds[0]], last.k !== k ? [last.k, last.seeds[0]] : [k, seeds.at(-1)]];
        for (const turn of [0, 1]) { const one = pair[turn]; two(...one); g.dichro(turn ? 0.5 : 0); c.width = c.height = 480; dials.dichroscope(c, g); l.push([one[0], await file(c)]); }
        return { cls: l.map(x => x[0]), files: l.map(x => x[1]) };
      }
      const show = (k, s) => { g.startPractice(k, s); g.showMe(o); if (t === 4) { g.lamp(4); g.tick(i.key === 'glow_brief' ? 0.4 : 1.2); } if (t > 0 && t !== 12) whole(); else if (t === 12) whole(); };
      const tried = []; if (pick) { const files = []; for (const [c, s, side = 0.7] of pick) { show([c].flat()[0], s); if (i.key === 'deep_striations') { g.turn(0, 1.05, 0); g.zoom(1.25, 0, 0); }      // from the side the layers are straight lines
        await draw(512, 170, side); files.push(await file(cut(document.getElementById('c'), side))); } return { cls: pick.map(p => p[0]), files }; }
      const test = async (k, s) => {
        let score = i.key === 'no_filler' ? 1 : 1 / (1 + tried.length), reach = 1;
        if (t === 0 && i.key !== 'no_filler') { show(k, s); g.hide(-1); await draw(208, 20); const a = pixels(); g.hide(o); await draw(208, 20); const b = pixels(); g.hide(-1); let n = 0, sum = 0, edge = 0; const far = [], D = []; for (let p = 0; p < a.length; p += 4) { const d = Math.max(Math.abs(a[p] - b[p]), Math.abs(a[p + 1] - b[p + 1]), Math.abs(a[p + 2] - b[p + 2])); D.push(d); if (d > 14) { n++; sum += Math.min(d, 90); const j = p / 4; far.push(Math.hypot(j % 72 - 35.5, Math.floor(j / 72) - 35.5) / 36); } } far.sort((x, y) => x - y); reach = far[Math.floor(far.length * 0.85)] ?? 1; const area = n / (a.length / 4); for (let j = 73; j < D.length; j++) edge += Math.abs(D[j] - D[j - 1]) + Math.abs(D[j] - D[j - 72]); score = Math.min(area, 0.35) * (sum / Math.max(1, n)) * Math.min(1, 0.2 + 1.6 * edge / Math.max(1, sum * 2)); }
        tried.push({ k, s, score, side: t === 0 && i.kind === 0 ? Math.max(0.3, Math.min(0.7, 0.7 * reach * 1.5)) : 0.7, cut: (g.startPractice(k, s), g.state().cutKey) });
      };
      for (const { k, seeds } of could) for (const s of seeds) await test(k, s);
      const best = () => tried.sort((a, b) => b.score - a.score)[1]?.score ?? 0;
      // small things need more stones before two show them well
      for (let more = 0; t === 0 && i.key !== 'no_filler' && best() < 2.5 && more < 3; more++) for (const { k, seeds } of could.slice(0, 2)) for (const s of find(k, o, 8, Math.max(...tried.filter(x => x.k === k).map(x => x.s)) + 1)) await test(k, s);
      best(); if (show8) { const files = [], l = tried.slice(0, 10); for (const x of l) { show(x.k, x.s); await draw(512, 60, x.side); files.push(await file(cut(document.getElementById('c'), x.side))); } return { all: l.map(x => [x.k, x.s, +x.side.toFixed(2)]), files }; }
      const first = tried[0];
      // the second from another kind of stone, unless the sign shows much worse there
      const second = (t > 0 && (tried.find(x => x.k !== first.k && x.cut !== first.cut) || tried.find(x => x.cut !== first.cut))) || tried.find(x => x.k !== first.k && x.score > first.score * 0.35) || tried.find(x => x !== first) || first;
      const files = [], names = [], pair = [first, second].sort((a, b) => kinds.indexOf(a.k) - kinds.indexOf(b.k));      // the kind that shows it most comes first
      for (const [n, x] of pair.entries()) {
        const later = n === 1 && t === 4 && i.key !== 'glow_none'; show(x.k, x.s); if (later) g.tick(i.key === 'glow_brief' ? 1.3 : i.key === 'glow_shift' ? 38 : 6); if (n === 1 && second === first) g.turn(0, 0, 1.2);
        // next to no strain comes and goes: turned to where it glows most, so that it does not look like a stone that stays dark
        if (i.key === 'strain_none') { let most = [-1, 0]; for (let a = 0; a < Math.PI / 2; a += Math.PI / 16) { g.polar(a); await draw(208, 20); const sum = pixels().reduce((s, v, j) => j % 4 < 3 ? s + v : s, 0); if (sum > most[0]) most = [sum, a]; } g.polar(most[1]); }
        await draw(512, 170, x.side); files.push(await file(cut(document.getElementById('c'), x.side))); names.push(i.key === 'strain_none' ? [x.k, 'where it glows most as it turns'] : i.key === 'polar_dark' ? [x.k, 'black however it is turned'] : t === 4 && i.key !== 'glow_none' ? [x.k, `after ${i.key === 'glow_brief' ? later ? 'nearly 2 seconds' : 'half a second' : later ? i.key === 'glow_shift' ? '40 seconds' : '7 seconds' : '1 second'}`] : x.k);
      }
      return { cls: names, files, score: [first.score, second.score].map(v => +v.toFixed(1)) };
    };
    window.shape = async key => {
      let best = null; for (const cls of key === 'rough' ? [11] : [0, 1, 6, 14, 20, 3, 21, 7]) { for (let s = 11; s < 500; s++) { g.startPractice(cls, s); if (g.state().cutKey === key) { best = [cls, s]; break; } } if (best) break; }
      if (!best) return null; const files = [];
      for (const side of [0, 1]) { g.startPractice(...best); g.showOff(); g.straighten(); g.showOff(); if (side) { g.straighten(); g.turn(0, 0.8, 0); g.zoom(0.8, 0, 0); g.light(3); } await draw(512, 170); files.push(await file(cut(document.getElementById('c'), side ? 0.7 : 0.7))); }
      return { cls: [best[0], best[0]], files };
    };
    window.T = T;
  });
  return page;
}
// Chosen by eye where the measure picks a poor view: [kind of stone, seed, width of the view]. SHOW=1 with one gem and a few signs puts the ten best in tools/out/best and prints them.
const PICK = {
  'ruby/flat_bubble': [[8, 11], [8, 15]], 'ruby/platinum': [[10, 57, 0.52], [10, 97]], 'diamond/strain_mosaic': [[0, 20], [1, 21]], 'diamond/parallel_needles': [[4, 38, 0.5], [4, 36]],
  'diamond/deep_striations': [[[3, 'as grown'], 27], [[3, 'after heat and pressure'], 24], [[3, 'after heat and pressure'], 20], [[3, 'after heat and pressure'], 30]],
  'diamond/sulphide_rosette': [[0, 17, 0.39], [0, 104, 0.3]], 'emerald/flat_bubble': [[15, 24], [15, 32]],
};
const pages = await Promise.all([maker(), maker()]), T = await pages[0].evaluate(() => T), jobs = [];
for (const [s, sp] of T.species.entries()) if (!only.length || only.includes(sp.key)) T.obs.forEach((o, i) => { if (o.in[s] && [0, 2, 3, 4, 9, 10, 11, 12].includes(o.tool) && (!keys.length || keys.includes(o.key))) jobs.push([sp.key, o.key, `sign(${s},${i},${JSON.stringify(PICK[sp.key + '/' + o.key])},${!!process.env.SHOW})`]); });
if (!only.length || only.includes('cuts')) for (const c of T.cuts) if (!keys.length || keys.includes(c.key)) jobs.push(['cuts', c.key, `shape('${c.key}')`]);
const start = Date.now(); let n = 0;
await Promise.all(pages.map(async p => { for (let j; (j = jobs.shift());) {
  const [dir, key, call] = j, r = await p.evaluate(call); if (!r) { console.log('NOTHING for', dir, key); continue; }
  if (r.all) { const to = path.join(here, 'tools/out/best'); fs.mkdirSync(to, { recursive: true }); r.files.forEach((f, i) => fs.writeFileSync(path.join(to, `${dir}-${key}-${i}.webp`), Buffer.from(f, 'base64'))); console.log(dir, key, JSON.stringify(r.all)); continue; }
  fs.mkdirSync(path.join(here, 'pics', dir), { recursive: true }); r.files.forEach((f, i) => fs.writeFileSync(path.join(here, 'pics', dir, `${key}-${i + 1}.webp`), Buffer.from(f, 'base64')));
  (PICS[dir] ??= {})[key] = r.cls; n++; if (r.score && T.obs.find(o => o.key === key).tool === 0 && r.score[1] < 1.2) console.log('faint', dir, key, r.score.join(' '), r.cls.map(c => T.classes[c].key).join(' '));
} }));
// others may have drawn other gems meanwhile: keep theirs
const all = await read(); for (const d in PICS) all[d] = keys.length ? { ...all[d], ...PICS[d] } : PICS[d];
if (process.env.SHOW) { await browser.close(); process.exit(0); }
const sorted = Object.fromEntries(Object.keys(all).sort().map(d => [d, Object.fromEntries(Object.keys(all[d]).sort().map(k => [k, all[d][k]]))]));
fs.writeFileSync(list, '// Written by tools/reference.mjs: which reference pictures there are in pics/, and the kind of stone in each.\nexport default ' + JSON.stringify(sorted).replace(/("(?:diamond|ruby|emerald|sapphire|cuts)":)/g, '\n$1') + ';\n');
await Promise.all(pages.map(p => p.close()));
console.log(`${n} signs drawn in ${((Date.now() - start) / 1000).toFixed(0)} s`); await browser.close();

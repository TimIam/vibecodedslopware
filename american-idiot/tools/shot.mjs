// Headless test and screenshot tool. Serves the repo on a free port, opens the game in headless
// Chrome (playwright-core), runs it in manual mode and writes 2x PNGs of the 256x224 screen.
//
//   node american-idiot/tools/shot.mjs --stage idiot --bot --frames 3600 --every 600 --out <dir>
//   node american-idiot/tools/shot.mjs --cine open --out <dir>          (taps A through a cinema)
//   node american-idiot/tools/shot.mjs --title --frames 240 --every 60 --out <dir>
//
// Flags: --stage id | --cine id | --seq n | --title
//        --bot            let the stage's auto() play (stages only)
//        --frames n       frames to run after the stage starts (default 1800 = 30 s)
//        --every n        screenshot every n frames (default: only the last frame)
//        --at a,b,c       also screenshot at these frames
//        --hold "btn@from-to,btn@from-to"   hold buttons over frame ranges (no bot)
//        --attempts n     with --bot, retry failed runs up to n times and report each
//        --out dir        where PNGs go (default: ./shots); files are <name>-<frame>.png
//        --name s         file prefix (default: the stage or cine id)
// Prints a JSON report: final scene, phase, result {win, score, lines}, console errors.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d = null) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const stage = opt('stage'), cine = opt('cine'), seq = opt('seq'), title = opt('title');
const bot = !!opt('bot'), frames = +opt('frames', 1800), every = +opt('every', 0), attempts = +opt('attempts', 1);
const at = new Set(String(opt('at', '') || '').split(',').filter(Boolean).map(Number));
const holds = String(opt('hold', '') || '').split(',').filter(Boolean).map(s => { const [b, r] = s.split('@'); const [a, z] = r.split('-').map(Number); return { b, a, z: z ?? a + 2 }; });
const out = path.resolve(opt('out', 'shots'));
const name = opt('name', stage || cine || (seq != null ? 'seq' + seq : 'title'));
fs.mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  let p = path.join(root, decodeURIComponent(u.pathname));
  if (!p.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 600, height: 560 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const q = stage ? `?stage=${stage}` : cine ? `?cine=${cine}` : seq != null ? `?seq=${seq}` : '';
await page.goto(`http://127.0.0.1:${port}/american-idiot/${q}`);
await page.waitForFunction(() => window.__ai && window.__ai.scene && window.__ai.scene() !== '', null, { timeout: 15000 });
await page.evaluate(() => { __ai.manual(true); });

const shoot = async (tag) => {
  const url = await page.evaluate(() => {
    const k = 2, c = document.createElement('canvas'); c.width = 256 * k; c.height = 224 * k;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(__ai.src, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  });
  const f = path.join(out, `${name}-${tag}.png`);
  fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64'));
  return f;
};
const step = n => page.evaluate(n => __ai.step(n), n);
const files = [];
const report = { url: q, runs: [] };

try {
  if (stage) {
    // Boot routes straight to the stage; wait for its title card, press A, wait for play.
    for (let i = 0; i < 200 && !(await page.evaluate(() => __ai.scene())).startsWith('stage:'); i++) await step(5);
    files.push(await shoot('card'));
    for (let run = 0; run < attempts; run++) {
      for (let i = 0; i < 300 && (await page.evaluate(() => __ai.cur().phase)) !== 'play'; i++) {
        await page.evaluate(() => { const s = __ai.cur(); if (s.phase === 'card' || s.phase === 'result') __ai.tap('a'); });
        await step(4);
      }
      if (bot) await page.evaluate(() => { __ai.bot = true; });
      let f = 0, ended = null;
      while (f < frames && !ended) {
        // Step in slices that end exactly on every hold edge, --at frame and --every frame.
        let n = 15;
        for (const h of holds) for (const edge of [h.a, h.z]) if (edge > f) n = Math.min(n, edge - f);
        for (const a of at) if (a > f) n = Math.min(n, a - f);
        if (every) n = Math.min(n, every - (f % every));
        n = Math.max(1, Math.min(n, frames - f));
        for (const h of holds) await page.evaluate(([b, on]) => __ai.key(b, on), [h.b, f >= h.a && f < h.z]);
        await step(n); f += n;
        if (at.has(f)) files.push(await shoot(String(f)));
        if (every && f % every === 0) files.push(await shoot(String(f)));
        const ph = await page.evaluate(() => __ai.cur().phase);
        if (ph === 'end' || ph === 'result') ended = ph;
      }
      for (const h of holds) await page.evaluate(b => __ai.key(b, false), h.b);
      // Let the CLEAR/FAILED stamp and result panel show, then grab the result.
      await page.evaluate(() => { __ai.bot = false; });
      for (let i = 0; i < 60 && (await page.evaluate(() => __ai.cur().phase)) !== 'result'; i++) await step(5);
      const r = await page.evaluate(() => { const s = __ai.cur(); const res = s.inst && s.inst.result; return { phase: s.phase, scene: __ai.scene(), result: res ? { win: res.win, score: res.score, lines: res.lines } : null }; });
      r.frames = f;
      files.push(await shoot('end' + (attempts > 1 ? run : '')));
      report.runs.push(r);
      if (r.result && r.result.win) break;
      // Retry from the result panel: RETRY is the first option on a failure.
      await step(30); await page.evaluate(() => __ai.tap('a')); await step(4);
    }
  } else if (cine) {
    for (let i = 0; i < 100 && !(await page.evaluate(() => __ai.scene())).startsWith('cine:'); i++) await step(5);
    let k = 0;
    for (let i = 0; i < 80 && (await page.evaluate(() => __ai.scene())).startsWith('cine:'); i++) {
      await step(150); files.push(await shoot(String(k++).padStart(2, '0')));
      await page.evaluate(() => __ai.tap('a'));
    }
  } else {
    let f = 0;
    while (f < frames) { const n = every || frames; await step(n); f += n; files.push(await shoot(String(f))); }
    report.scene = await page.evaluate(() => __ai.scene());
  }
} catch (e) { errors.push('tool: ' + e.message); }

report.errors = errors; report.files = files;
console.log(JSON.stringify(report, null, 1));
await browser.close(); server.close();
process.exit(errors.length ? 2 : 0);

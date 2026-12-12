// Capture one gameplay scene per graphics style. Compose the four Steam capsules
// using the in-game logo and the Stormvale cover. Run with playwright-core and Chrome.
//   PORT=3160 node tools/dev.mjs            (from the repository root, in another terminal)
//   node the-endgame-is-me-desktop/steam/dlc/art.mjs [--port 3160] [--only shots|capsules] [--software]
//
// Writes out/ beside this file (not committed): NN-name.png screenshots, and header_capsule 920x430,
// small_capsule 462x174, main_capsule 1232x706, vertical_capsule 748x896.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(here, '..', '..', '..');
const require = createRequire(path.join(repo, 'the-endgame-is-3d', 'tools', 'x.js'));
const { chromium } = require('playwright-core');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const port = opt('port', process.env.PORT || 3160), only = opt('only', null), out = path.join(here, 'out');
fs.mkdirSync(out, { recursive: true });
const base = `http://localhost:${port}`;

// each runs in the page with B = window.__bh3 and T = world.js TEST, after a new run has started and been frozen
const breath = `{ const g = B.g, b = g.boss; b.hp = b.maxhp; const u = g.units.filter(u => !u.dead).sort((p, q) => Math.hypot(p.x-b.x,p.y-b.y) - Math.hypot(q.x-b.x,q.y-b.y))[0];
  if (u) { B.step(1, { mx: u.x, my: u.y, press: { slot1: true } }); B.step(46, { mx: u.x, my: u.y }); } }`;
const level = (n, ax, ay, walk = 10) => `await B.jump(${n}); B.freeze(true);
  const go = k => { for (let i = 0; i < k; i += 20) { const b = B.g.boss; b.hp = b.maxhp; B.step(20, { ax: ${ax}, ay: ${ay}, mx: b.x + ${ax} * 40, my: b.y + ${ay} * 40 }); } };
  for (let i = 0; i < 8; i++) go(40);
  try { T.spawnDungeon(B.g); } catch {}
  for (let i = 0; i < ${walk}; i++) go(60);
  ${breath}`;
const SHOTS = [
  ['01-clearing-raid', `T.spawnRaid(B.g, 40, true); for (let i = 0; i < 60; i++) { B.step(30); const g = B.g, b = g.boss; b.hp = b.maxhp; if (g.units.filter(u => !u.dead && Math.hypot(u.x-b.x,u.y-b.y) < 55).length >= 10) break; } ${breath}`, 'storm', 'third'],
  ['02-low-wood', level(2, 1, 0), 'storybook', 'overhead'],
  ['03-farms', level(3, 1, 0), 'sugar', 'third'],
  ['04-villages', level(4, 1, 0), 'dust', 'first'],
  ['05-city-wall', level(5, 1, 0), 'choir', 'third'],
  ['06-city', level(6, 0, -1), 'moonrise', 'overhead'],
  ['07-castle', level(7, 0, -1, 7), 'ashen', 'third'],
];

const gpu = args.includes('--software') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11', '--enable-gpu'];
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-gl=angle', ...gpu, '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  if (only !== 'capsules') for (const [name, code, style, camera] of SHOTS) {
    const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e.message || e).slice(0, 300)));
    await page.goto(`${base}/the-endgame-is-3d/?q=high&graphics=${style}&camera=${camera}`, { waitUntil: 'load', timeout: 60000 });
    // no website bar: the page sizes the game by whether the bar exists, so it is taken out, not just hidden
    await page.addStyleTag({ content: 'main,.overlay,#nogl,.askWrap,#soundGate{inset:0!important}' });
    await page.evaluate(() => { document.querySelector('.site-topbar')?.remove(); window.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
    await page.evaluate(() => window.__bh3.assetsReady);
    const info = await page.evaluate(async code => {
      const B = window.__bh3, T = (await B.world()).TEST;
      B.start(); B.freeze(true); B.step(1);
      await (new Function('B', 'T', `return (async () => { ${code} })()`))(B, T);
      B.shot(); B.shot();
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return { gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null, quality: typeof B.R.quality === 'object' ? B.R.quality?.tier ?? null : null, units: B.g.units.length };
    }, code);
    await page.waitForTimeout(600);
    await page.evaluate(() => { window.__bh3.shot(); });
    await page.screenshot({ path: path.join(out, name + '.png'), timeout: 120000 });
    console.log(name, JSON.stringify(info), errors.length ? errors : '');
    await page.close();
  }

  if (only !== 'shots') {
    const bg = 'data:image/webp;base64,' + fs.readFileSync(path.join(repo, 'the-endgame-is-3d', 'assets', 'storm', 'cover.webp')).toString('base64');
    const font = fs.readFileSync(path.join(here, '..', '..', 'node_modules', '@fontsource', 'silkscreen', 'files', 'silkscreen-latin-700-normal.woff2')).toString('base64');
    const page = await (await browser.newContext({ viewport: { width: 1300, height: 950 } })).newPage();
    await page.goto(`${base}/site-nav.css`);   // any page of the dev server: the logo is baked by the 2D game's own title.js
    const made = await page.evaluate(async ({ bg, font }) => {
      const f = new FontFace('Silk', `url(data:font/woff2;base64,${font})`, { weight: '700' }); await f.load(); document.fonts.add(f);
      const T = await import('/the-endgame-is-me/js/title.js');
      // the finished logo, alone: the title drawn once it has landed, on a clear 320x180 canvas, cut to its own pixels
      const t = T.createTitle({ instant: true }); t.skip?.(); for (let i = 0; i < 600; i++) t.update(1 / 60);
      const lc = document.createElement('canvas'); lc.width = 320; lc.height = 180; t.draw(lc.getContext('2d'));
      const top = lc.getContext('2d').getImageData(0, 0, 320, 100);   // (the chat panel lives lower down)
      let x0 = 320, y0 = 100, x1 = -1, y1 = -1;
      for (let y = 0; y < 100; y++) for (let x = 0; x < 320; x++) if (top.data[(y * 320 + x) * 4 + 3] > 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const lw = x1 - x0 + 1, lh = y1 - y0 + 1;
      const img = new Image(); img.src = bg; await img.decode();
      const make = (w, h) => {
        // Wide capsules leave the boss visible on the right. The portrait puts the logo below the face.
        const vert = h > w, center = vert ? w / 2 : w * .29;
        const logoW = vert ? .91 : .51, logoY = vert ? .64 : (w / h > 2.4 ? .19 : .27), word = vert ? .55 : .63;
        const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
        const s = Math.max(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s;
        g.imageSmoothingQuality = 'high'; g.drawImage(img, (w - dw) * (vert ? .887 : .55), (h - dh) * .18, dw, dh);
        const sh = g.createLinearGradient(0, vert ? h : 0, vert ? 0 : w, 0); sh.addColorStop(0, 'rgba(8,10,6,.80)'); sh.addColorStop(.55, 'rgba(8,10,6,.12)'); sh.addColorStop(1, 'rgba(8,10,6,.02)');
        g.fillStyle = sh; g.fillRect(0, 0, w, h);
        // Use the original proportions at each Steam aspect ratio.
        const k = w * logoW / lw, LW = lw * k, LH = lh * k, lx = Math.round(center - LW / 2), ly = Math.round(h * logoY);
        g.imageSmoothingEnabled = true; g.drawImage(lc, x0, y0, lw, lh, lx, ly, LW, LH);
        // REMASTERED, in the game's own face, on a dark plate
        const size = Math.round(LW * 0.085 * (word / 0.5));
        g.font = `700 ${size}px Silk`; g.textAlign = 'center'; g.textBaseline = 'middle';
        const tw = g.measureText('REMASTERED').width, ty = ly + LH + size * 0.95, pad = size * 0.38;
        g.fillStyle = 'rgba(20,16,12,.88)'; g.fillRect(Math.round(center - tw / 2 - pad), Math.round(ty - size * 0.62), Math.round(tw + pad * 2), Math.round(size * 1.24));
        g.fillStyle = '#633b25'; g.fillRect(Math.round(center - tw / 2 - pad), Math.round(ty + size * 0.62) - Math.max(2, Math.round(size * .07)), Math.round(tw + pad * 2), Math.max(2, Math.round(size * .07)));
        g.fillStyle = '#ffd75a'; g.fillText('REMASTERED', center, ty + size * 0.04);
        return c.toDataURL('image/png');
      };
      return {
        header_capsule: make(920, 430),
        small_capsule: make(462, 174),
        main_capsule: make(1232, 706),
        vertical_capsule: make(748, 896),
        logo: [lw, lh],
      };
    }, { bg, font });
    for (const [k, v] of Object.entries(made)) { if (typeof v !== 'string') { console.log(k, v); continue; } fs.writeFileSync(path.join(out, k + '.png'), Buffer.from(v.split(',')[1], 'base64')); console.log('wrote', k); }
    await page.close();
  }
} finally { await browser.close(); }

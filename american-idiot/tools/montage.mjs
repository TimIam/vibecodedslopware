// Contact sheet: tiles PNGs into one image so a whole run can be looked at in one go.
//   node american-idiot/tools/montage.mjs --out sheet.png --cols 3 --scale 0.5 a.png b.png ...
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); if (i < 0) return d; const v = args[i + 1]; args.splice(i, 2); return v; };
const out = path.resolve(opt('out', 'sheet.png')), cols = +opt('cols', 3), scale = +opt('scale', 0.5);
const files = args.filter(f => f.endsWith('.png'));
const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const url = await page.evaluate(async ({ imgs, cols, scale, names }) => {
  const els = await Promise.all(imgs.map(src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; })));
  const w = Math.round(els[0].width * scale), h = Math.round(els[0].height * scale), rows = Math.ceil(els.length / cols);
  const c = document.createElement('canvas'); c.width = cols * (w + 4); c.height = rows * (h + 16);
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#333'; g.fillRect(0, 0, c.width, c.height);
  g.font = '11px monospace'; g.fillStyle = '#fff';
  els.forEach((im, i) => { const x = (i % cols) * (w + 4), y = Math.floor(i / cols) * (h + 16); g.drawImage(im, x, y + 14, w, h); g.fillText(names[i], x + 2, y + 11); });
  return c.toDataURL('image/png');
}, { imgs, cols, scale, names: files.map(f => path.basename(f)) });
fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
console.log(out);

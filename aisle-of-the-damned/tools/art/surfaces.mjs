#!/usr/bin/env node
// Paints the surface tiles (surfaces.paint.js) and writes assets/tex/<name>.webp for js/surfaces.js.
//   node tools/art/surfaces.mjs [name ...]            all of them, or just these
//   node tools/art/surfaces.mjs --sheet out.png [name ...]   only a lit contact sheet (each tile laid 2 x 2)
// One picture holds one surface, 2304 x 512:  | colour | normal x | normal y | mask | roughness over cavity (256) |
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const Q = 512, W = Q * 4 + 256;
const srgb = v => { v = Math.max(0, Math.min(1, v)); return (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255; };
if (!isMainThread) {
  const { paintSurface } = await import('./surfaces.paint.js');
  for (const name of workerData.names) {
    const t0 = Date.now(), p = paintSurface(name), strip = Buffer.alloc(W * Q * 4, 255), lit = Buffer.alloc(Q * Q * 4, 255);
    const put = (x, y, r, g, b) => { const i = (y * W + x) * 4; strip[i] = r; strip[i + 1] = g; strip[i + 2] = b; };
    let hot = 0, maxS = 0; const under = m => workerData.under[name] ? m : 0;
    for (let y = 0, o = 0; y < Q; y++) for (let x = 0; x < Q; x++, o++) {
      const [r, g, b] = [0, 1, 2].map(c => srgb(p.rgb[o * 3 + c] * 0.25)); put(x, y, r, g, b); if (p.rgb[o * 3 + 1] > 3.9) hot++;
      const l = Math.hypot(p.nx[o], p.ny[o], 1), nx = p.nx[o] / l, ny = p.ny[o] / l; maxS = Math.max(maxS, Math.hypot(p.nx[o], p.ny[o]));
      const gx = nx * 127.5 + 128, gy = ny * 127.5 + 128, m = p.mask[o] * 255; put(Q + x, y, gx, gx, gx); put(Q * 2 + x, y, gy, gy, gy); put(Q * 3 + x, y, m, m, m);
      const nz = 1 / l, d = Math.max(0, nx * -0.42 + ny * -0.5 + nz * 0.76), hx = -0.28, hy = -0.34, hz = 0.9, sp = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 40) * (1 - p.rough[o]) * 0.5;
      const un = workerData.under[name] || workerData.base[name]; for (let c = 0; c < 3; c++) lit[(y * Q + x) * 4 + c] = srgb((workerData.base[name][c] * p.rgb[o * 3 + c] * (1 - under(p.mask[o])) + un[c] * (0.55 + 0.45 * p.rgb[o * 3 + c]) * under(p.mask[o])) * (0.35 * p.cav[o] + d * 0.95) + sp);
    }
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { let r = 0, c = 0; for (const q of [0, 1, Q, Q + 1]) { const o = y * 2 * Q + x * 2 + q; r += p.rough[o] / 4; c += p.cav[o] / 4; } r *= 255; c *= 255; put(Q * 4 + x, y, r, r, r); put(Q * 4 + x, y + 256, c, c, c); }
    parentPort.postMessage({ name, strip, lit, info: `${Date.now() - t0} ms, steepest ${maxS.toFixed(2)}, clipped ${hot}` });
  }
} else {
  const { chromium } = createRequire(import.meta.url)('playwright-core'), { NAMES } = await import('./surfaces.paint.js');
  const args = process.argv.slice(2), at = args.indexOf('--sheet'), sheet = at >= 0 ? path.resolve(args.splice(at, 2)[1]) : null, names = args.length ? args : NAMES, out = fileURLToPath(new URL('../../assets/tex/', import.meta.url));
  const BASE = { stone: '#8f897c', cobble: '#94866e', brick: '#a5553c', plaster: '#d8c9a8', timber: '#7c5836', planks: '#a37a4c', bark: '#6d5640', bark_birch: '#cfc6b4', leaf: '#5c8a38', moss: '#6b8a3a', thatch: '#c29a52', shingle_wood: '#8a6a4a', shingle_slate: '#5f7080', tile: '#b8583a', copper: '#b0704a', iron: '#6d7278', brass: '#c09a48', gold: '#e0b040', rust: '#94542c', cloth: '#a04848', canvas: '#cbb68c', leather: '#7e4f2e', hide: '#8a6a52', fur: '#8a6038', scales: '#4f8a68', feather: '#7a6a9a', bone: '#d8ccac', chitin: '#5a4468', skin: '#d8a27c', meat: '#a8262a', mushroom_cap: '#b84a40', mushroom_gill: '#d8c4a0', crystal: '#7ab8d8', ice: '#a8d0e4', snow: '#e8eef4', paper: '#e4d8b8', glass: '#88b8b0', wax: '#e8d4a0', paint: '#3f7f96', rubber: '#3c3a3a', _drift: '#909090' };
  const GND = { gnd_grass: '#6c9a50', gnd_meadow: '#7ca850', gnd_moss: '#56734a', gnd_soil: '#a88a62', gnd_earth: '#a88460', gnd_gravel: '#a49c8c', gnd_sand: '#d8cc98', gnd_snow: '#dfe8f2', gnd_asphalt: '#63646a', gnd_rock: '#8c8578', gnd_litter: '#8a6a40', pave_cobble: '#94866e', pave_flag: '#958b78', pave_plank: '#9a7248', pave_band: '#8a8170' };
  const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  const base = Object.fromEntries(names.map(n => [n, lin(BASE[n] || GND[n] || BASE[n.split('_')[0]] || '#909090')]));
  const { SURFACES } = await import('../../js/surface-list.js'), under = Object.fromEntries(names.map(n => [n, SURFACES[n]?.under ? lin(SURFACES[n].under[0]) : null]));
  fs.mkdirSync(out, { recursive: true });
  const n = Math.min(names.length, Math.max(1, Math.min(6, os.cpus().length >> 1))), done = [];
  await Promise.all(Array.from({ length: n }, (_, k) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { names: names.filter((_, i) => i % n === k), base, under } }); w.on('message', m => { done.push(m); console.log(m.name.padEnd(16), m.info); }); w.on('error', rej); w.on('exit', res); })));
  done.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const p = await b.newPage(); await p.setContent('<canvas></canvas>');
    const enc = (buf, w, h, type, q) => p.evaluate(async ([s, w, h, type, q]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const bin = atob(s), a = new Uint8ClampedArray(bin.length); for (let i = 0; i < a.length; i++) a[i] = bin.charCodeAt(i); c.getContext('2d').putImageData(new ImageData(a, w, h), 0, 0); return c.toDataURL(type, q); }, [Buffer.from(buf).toString('base64'), w, h, type, q]);
    if (sheet) {
      const C = Math.min(5, names.length), T = names.length <= 4 ? 700 : 440;
      const imgs = []; for (const d of done) imgs.push([d.name, await enc(d.lit, Q, Q, 'image/png')]);
      const url = await p.evaluate(async ([imgs, C, T]) => { const c = document.createElement('canvas'); c.width = C * T; c.height = Math.ceil(imgs.length / C) * T; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; for (let i = 0; i < imgs.length; i++) { const im = new Image(); im.src = imgs[i][1]; await im.decode(); const x = i % C * T, y = Math.floor(i / C) * T, h = T / 2 - 2; for (const [a, b2] of [[0, 0], [h, 0], [0, h], [h, h]]) g.drawImage(im, x + a, y + b2, h, h); g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x, y, 170, 22); g.fillStyle = '#fff'; g.font = '15px Arial'; g.fillText(imgs[i][0], x + 6, y + 16); } return c.toDataURL('image/png'); }, [imgs, C, T]);
      fs.mkdirSync(path.dirname(sheet), { recursive: true }); fs.writeFileSync(sheet, Buffer.from(url.split(',')[1], 'base64')); console.log(sheet);
    } else {
      let total = 0; for (const d of done) { const u = await enc(d.strip, W, Q, 'image/webp', /^(gnd_(grass|meadow|moss|gravel)|_drift|fur|leaf|moss)/.test(d.name) ? 0.34 : /^gnd_/.test(d.name) ? 0.48 : 0.56), f = path.join(out, d.name.replace(/^_/, '') + '.webp'); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); total += fs.statSync(f).size; }
      console.log(done.length, 'surfaces,', (total / 1024).toFixed(0), 'KB; assets/tex holds', (fs.readdirSync(out).reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1024).toFixed(0), 'KB');
    }
  } finally { await b.close(); }
}

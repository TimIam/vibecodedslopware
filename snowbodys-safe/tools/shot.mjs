// A picture of the game from anywhere.
//   node tools/shot.mjs --level maple-court --cam x,y,z,tx,ty,tz[,fov] --out file.png
//     [--quality high] [--wait n]      n: seconds of game time to run before the picture (default 0.5)
//     [--size 1600x900] [--storm 0..1] [--frost 0..1] [--grey 0..1]
//     [--play]                         put sixteen bodies on the court and let the sim run for the --wait time
//     [--look id]                      (with --play) you wear this
//     [--eval "js"]                    run in the page before the picture; `sb` is window.__sb; its value is printed
//     [--query "a=b&c"]  [--ui]        extra url switches; --ui: the real page with menu and HUD, in real time, no free camera unless --cam
//     [--no snow.js,sky.js]            leave these files out, to look at one thing alone (or when somebody's file is broken right now)
//     [--cams "x,y,z,tx,ty,tz;x,y,..."] several views from one load: file.png becomes file-1.png, file-2.png
// Prints missing modules and page errors. Exit code 1 if the page broke.
import { createRequire } from 'node:module'; import path from 'node:path'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const a = {}; const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); a[k] = argv[i + 1] === undefined || /^--[a-z]/.test(argv[i + 1]) ? true : argv[++i]; }
const [w, h] = String(a.size || '1600x900').split('x').map(Number), wait = +(a.wait ?? 0.5), out = path.resolve(a.out || 'shot.png');
const base = a.url || 'http://localhost:3344/snowbodys-safe/';
const url = base + '?' + [a.ui ? 'offline' : 'shot', `level=${a.level || 'maple-court'}`, a.quality || !a.ui ? `quality=${a.quality || 'high'}` : '', a.look ? `look=${a.look}` : '', 'splash=0', a.query || ''].filter(Boolean).join('&');
fs.mkdirSync(path.dirname(out), { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0; const kill = setTimeout(() => { console.error('shot: gave up after 180 s'); browser.close().finally(() => process.exit(1)); }, 180000);
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const said = new Set(), say = t => { if (!said.has(t) && said.size < 40) { said.add(t); console.log(t); } };
  page.on('pageerror', e => { bad++; say('PAGE ERROR ' + e.message + '\n' + String(e.stack).split('\n').slice(1, 4).join('\n')); });
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/Failed to load resource/.test(t)) say('error: ' + t.slice(0, 900)); else if (/^\[snow\]|THREE\./.test(t)) say(t.slice(0, 400)); });
  await page.route(/fonts\.g|api\/track/, r => /api\/track/.test(r.request().url()) ? r.abort() : r.continue());
  if (a.no) for (const f of String(a.no).split(',')) await page.route(u => u.pathname.endsWith('/' + f), r => r.abort());
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(ui => window.__sb && (ui ? __sb.stage && !__sb.building : __sb.shotReady) || document.querySelector('#sorry:not([hidden])'), !!a.ui, { timeout: 150000, polling: 200 });
  const sorry = await page.evaluate(() => { const s = document.querySelector('#sorry'); return s.hidden ? '' : s.innerText; }); if (sorry) { console.error(sorry); bad++; }
  await page.evaluate(async ({ a, wait }) => {
    const sb = __sb;
    if (a.play && !a.ui) { await sb.start({ mode: 'solo', name: 'You', look: a.look || 'mailman', level: a.level }); sb.step(17); while (sb.building) await new Promise(r => setTimeout(r, 30)); for (const b of sb.bodies) await b?.ready; }
    for (const k of ['storm', 'frost', 'grey']) if (a[k] !== undefined) { const f = +a[k]; Object.defineProperty(sb.engine.fx, k, { get: () => f, set() { }, configurable: true, enumerable: true }); }
  }, { a, wait });
  const cams = a.cams ? String(a.cams).split(';') : [a.cam === true || !a.cam ? '' : a.cam];
  for (let i = 0; i < cams.length; i++) {
    const cam = cams[i] ? cams[i].split(',').map(Number) : null; if (cam && (cam.length < 6 || cam.some(Number.isNaN))) throw new Error('--cam wants x,y,z,tx,ty,tz');
    if (cam || !a.ui) await page.evaluate(c => __sb.cam(...c), cam || [-15, 5.5, -30, 2, 0.5, 2, 55]);
    if (a.ui) await page.waitForTimeout(wait * 1000);
    else for (let left = i ? 0.1 : wait; left > 1e-6; left -= 0.5) await page.evaluate(ms => __sb.step(ms), Math.min(left, 0.5) * 1000);
    if (a.eval && !i) console.log('eval:', JSON.stringify(await page.evaluate(js => { const sb = __sb; return (0, eval)(`(async sb => { ${/\breturn\b/.test(js) ? js : 'return ' + js} })`)(sb); }, a.eval)));
    if (!a.ui) await page.evaluate(ease => { if (ease) for (let i = 0; i < 14; i++) __sb.engine.render(0.1); __sb.engine.snapShadow = true; __sb.engine.render(1 / 60); }, a.frost !== undefined || a.grey !== undefined);      // these fade in
    const file = cams.length > 1 ? out.replace(/(\.\w+)$/, `-${i + 1}$1`) : out; await page.screenshot({ path: file, timeout: 60000 }); console.log(file);
  }
  const s = await page.evaluate(() => ({ ...__sb.engine.stats, quality: __sb.engine.quality, missing: [...__sb.missing] }));
  console.log(`${s.quality} ${s.width}x${s.height}  calls ${s.calls}  tris ${(s.triangles / 1000).toFixed(0)}k  geo ${s.geometries}  tex ${s.textures}  prog ${s.programs}  gpu ${s.gpuMs.toFixed(1)} ms (${(/(NVIDIA|AMD|Intel|SwiftShader)[^(,]*/.exec(s.gpu) || [s.gpu])[0]})` + (s.missing.length ? `  missing: ${s.missing.join(' ')}` : ''));
} catch (e) { bad++; console.error(e.message); } finally { clearTimeout(kill); await browser.close(); }
process.exit(bad ? 1 : 0);

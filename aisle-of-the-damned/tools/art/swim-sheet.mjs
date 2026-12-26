#!/usr/bin/env node
// Contact sheets of the swim clips (tools/art/swim-sheet.html): the game's camera and the side, with the waterline drawn.
//   node aisle-of-the-damned/tools/art/swim-sheet.mjs --out sheet.png --mons mon_wolf,mon_rat [--frames 6 --cell 230 --clip swim --views game,left,side --cols 2 --line 0.5]
//   Without --mons: every model that has the clip.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { DIR, readGlb } from './swimclip.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..', '..'), args = process.argv.slice(2), opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '1';
const chromium = await (async () => { for (const t of [root, 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core').chromium; } catch { } } throw new Error('playwright-core not found'); })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const { out = 'swim-sheet.png', ...rest } = opt, browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
try {
  rest.mons ||= fs.readdirSync(DIR).filter(f => /^mon_.*\.glb$/.test(f) && readGlb(path.join(DIR, f)).json.animations?.some(a => a.name === (rest.clip || 'swim'))).map(f => f.slice(0, -4)).join(',');
  const page = await browser.newPage(); page.on('pageerror', e => { code = 1; console.log('pageerror', e.message); }); page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/tools/art/swim-sheet.html?${new URLSearchParams(rest)}`); await page.waitForFunction(() => window.__done, null, { timeout: 400000 });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, Buffer.from((await page.evaluate(() => document.getElementById('out').toDataURL('image/png'))).split(',')[1], 'base64'));
  console.log(out, JSON.stringify(await page.evaluate(() => window.__done)));
} catch (e) { code = 1; console.log('FAILED', e.message); }
await browser.close(); server.close(); process.exit(code);

#!/usr/bin/env node
// Pictures of the swimming clips with the waterline drawn on them:
//   node aisle-of-the-damned/tools/art/swim_folk_sheet.mjs --out file.png [--q "models=mon_bandit&clips=swim,swim_attack&views=game,side&frames=6"]
// Without --q: every model of tools/art/swim_folk.mjs from the game's camera angle.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { CLIPS } from './swim_folk.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let pw; for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { }
const T = { '.html': 'text/html', '.js': 'text/javascript' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const b = await pw.chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1200, height: 800 } });
let bad = 0; p.on('pageerror', e => { bad = 1; console.error('ERR', e.stack); }); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && console.error(m.text()));
const q = arg('q', `models=${Object.keys(CLIPS).join(',')}&frames=6&cell=230&views=game`);
await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/tools/art/swim_folk_sheet.html?${q}`);
await p.waitForFunction(() => window.done, null, { timeout: 240000 }).catch(e => { bad = 1; console.error(String(e)); });
const out = path.resolve(arg('out', path.join(root, 'aisle-of-the-damned/docs/shots/swim-folk.png'))); fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, Buffer.from((await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png'))).split(',')[1], 'base64')); console.log(out);
await b.close(); srv.close(); process.exit(bad);

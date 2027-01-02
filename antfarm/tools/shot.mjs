// Pictures of the farm: node antfarm/tools/shot.mjs <outdir> [--file farm.html] [--secs 1500] [--colony 48] [--size 1920x1080]
//   [--set species=red,soil=loam,light=moon,size=macro] [--crop x,y,w,h] [--zoom 2] [--name shot] [--at 0,300,1500]
//   [--cam 3,0,0]  zoom, then how far right and down of the queen, in ant lengths; --cam 4,ant,5 follows the fifth ant; --hud keeps the controls
// Random numbers are seeded (--seed 7), so two versions can be compared. --at takes one picture at each simulated second.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { chromium } from 'playwright-core';
const root = path.resolve(import.meta.dirname, '../..'), argv = process.argv.slice(2), out = argv[0];
const opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const file = path.resolve(root, 'antfarm', opt('file', 'farm.html')), [w, h] = opt('size', '1920x1080').split('x').map(Number);
const at = opt('at', opt('secs', '1500')).split(',').map(Number), name = opt('name', 'shot'), colony = +opt('colony', 48), crop = opt('crop', '');
const set = Object.fromEntries(opt('set', '').split(',').filter(Boolean).map(s => s.split('=')));
fs.mkdirSync(out, { recursive: true });
const srv = http.createServer((q, r) => { const u = new URL(q.url, 'http://x').pathname; let f = u === '/antfarm/farm.html' ? file : path.join(root, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); r.end(fs.readFileSync(f)); });
await new Promise(r => srv.listen(0, 'localhost', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('console:', m.text()); }); p.on('pageerror', e => { console.log('PAGE ERROR', e.message.slice(0, 600), e.stack.split('\n').slice(-5).join('\n')); process.exit(1); });
await p.addInitScript(({ set, colony, seed }) => { let s = seed; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; localStorage.setItem('antfarm.settings', JSON.stringify({ colony, ...set })); }, { set, colony, seed: +opt('seed', 7) });
await p.goto(`http://localhost:${srv.address().port}/antfarm/farm.html`);
await p.waitForFunction(() => window.__af?.baked, null, { timeout: 25000 });
await p.addStyleTag({ content: '#hud,.site-topbar{display:' + (argv.includes('--hud') ? 'block' : 'none') + '!important}' });
let done = 0;
for (const t of at) {
  while (done < t) { const n = Math.min(30, t - done); await p.evaluate(({ n, done }) => { const f = window.__af; if (done % 90 === 0) f.act(['sugar', 'seeds', 'honey', 'crumb'][(done / 90) % 4], f.home.x + ((done / 90) % 2 ? 1 : -1) * (200 + (done * 7) % 380), 20); for (let i = 0; i < n * 30; i++) f.sim(1 / 30); }, { n, done }); done += n; }
  if (opt('cam', '')) await p.evaluate((c) => { const f = window.__af, [z, x, y] = c.split(','); const a = x === 'ant' ? f.ants[+y] : null; const cx = a ? a.x : f.home.x + x * f.antLen, cy = a ? a.y : f.home.y + y * f.antLen; f.cam.tz = f.cam.z = +z; f.cam.tx = f.cam.x = cx - f.W / z / 2; f.cam.ty = f.cam.y = cy - f.H / z / 2; if (a) f.cam.ant = a; }, opt('cam', ''));
  await p.waitForTimeout(1500);
  const o = path.join(out, `${name}-${t}.png`);
  await p.screenshot({ path: o, ...(crop ? { clip: Object.fromEntries(crop.split(',').map((v, i) => [['x', 'y', 'width', 'height'][i], +v])) } : {}) });
  console.log(o, await p.evaluate(() => { const f = window.__af; return `workers ${f.ants.length - 1} brood ${f.brood.length} store ${f.store | 0} rooms ${f.chambers?.length} fps ${f.fps | 0}`; }));
}
await b.close(); srv.close();

#!/usr/bin/env node
// The orchard in the real game, set down beside the hero at the default zoom, by day and by night:
//   node aisle-of-the-damned/tools/art/orchard-ingame.mjs [--out dir] [--gfx high]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let pw; for (const t of [root, path.resolve(root, '..', '..', '..')]) try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const out = path.resolve(arg('out', path.join(root, 'aisle-of-the-damned/docs/shots/orchard'))); fs.mkdirSync(out, { recursive: true });
let b;
setTimeout(() => { console.error('stopped after 3 minutes'); b?.close().finally(() => process.exit(2)); }, 170000).unref();
b = await pw.chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }); const p = await b.newPage({ viewport: { width: 960, height: 540 } }), errors = []; p.setDefaultTimeout(240000);
p.on('pageerror', e => errors.push(e.stack || String(e))); p.on('console', m => /shader|THREE|WebGL/i.test(m.text()) && ['error', 'warning'].includes(m.type()) && errors.push(m.text().slice(0, 900)));
await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline&gfx=${arg('gfx', 'high')}`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 240000 });
await p.evaluate(() => window.__ad.newChar({ name: 'Pip', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' })); await p.waitForFunction(() => window.__ad.G.mode === 'field'); await p.addStyleTag({ content: '#zone-title,.zone-title,#banner{display:none!important}' });
const set = (what, day) => p.evaluate(async ([what, day]) => {
  const A = window.__ad, G = A.G, O = await import('./js/orchard-models.js'), ids = Object.keys(O.ORCHARD); A.closeModals(); G.hero.hp = G.hero.maxHp;
  if (!window.spot) { const free = (x, z) => G.zone.blockers.every(c => Math.hypot(c.x - x, c.z - z) > (c.r || 1) + 2); let best = null; for (let i = 0; i < 6000; i++) { const x = (Math.random() - 0.5) * 160, z = (Math.random() - 0.5) * 160; let n = 0; for (let a = -10; a <= 10; a += 2.5) for (let c = -7; c <= 4; c += 2.5) n += free(x + a, z + c) ? 1 : 0; if (!best || n > best[0]) best = [n, x, z]; } window.spot = best.slice(1); }
  const [x, z] = window.spot; A.teleport({ x, z }); for (const e of G.world.ents) if (e.kind === 'monster') { e.x += 400; } A.step(600); A.env.setClock(day);
  let scene = A.heroObj(); while (scene.parent) scene = scene.parent; window.set?.removeFromParent(); const { Group } = await import('three'), g = window.set = new Group(); scene.add(g);
  const put = (o, dx, dz) => { o.position.set(x + dx, A.env.heightAt?.(x + dx, z + dz) || 0, z + dz); g.add(o); };
  if (what === 'ripe') ids.forEach((id, i) => put(O.buildFruitTree(id, 4, { fruit: 1 }, i), -8.4 + i * 4.2, -3)); if (what === 'wild') ids.forEach((id, i) => put(O.buildWildFruitTree(id, i), -10.4 + i * 5.2, -3));
  if (what === 'grow') ids.forEach((id, i) => { for (let s = 0; s < 4; s++) put(O.buildFruitTree(id, s, {}, i), -8.4 + i * 4.2 + (s % 2) * 1.6, [2.6, 1.2, -1.6, -5.4][s]); });
  A.step(100); A.render(); return [x, z];
}, [what, day]);
const S = arg('only', 'ripe,wild,grow').split(','); for (const w of S) for (const [t, d] of [['day', arg('day', 0.3)], ['night', arg('night', 0.8)]]) { await set(w, +d); await p.waitForTimeout(1500); await set(w, +d); await p.waitForTimeout(200); await p.screenshot({ timeout: 120000, path: path.join(out, `game-${w}-${t}.png`) }); console.log(w, t); }
if (errors.length) console.error('ERRORS', errors); await b.close(); srv.close(); process.exit(errors.length ? 1 : 0);

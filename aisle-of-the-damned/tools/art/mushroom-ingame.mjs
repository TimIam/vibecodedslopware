#!/usr/bin/env node
// Wild mushroom patches in the real game, one per species in a zone of its tier, plus dropped ones:
//   node aisle-of-the-damned/tools/art/mushroom-ingame.mjs [--out dir] [--only id,id]     (?offline: never the live server)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
let pw; for (const t of [root, path.resolve(root, '..', '..', '..')]) try { pw = createRequire(path.join(t, 'package.json'))('playwright-core'); break; } catch { }
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const out = path.resolve(arg('out', path.join(root, 'aisle-of-the-damned/docs/shots/mycology'))), only = arg('only', '')?.split(',').filter(Boolean); fs.mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = [];
p.on('pageerror', e => errors.push(e.stack || String(e)));
await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline&gfx=high`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
await p.evaluate(() => window.__ad.newChar({ name: 'Morel', race: 'mosskin', cls: 'hexer', ruleset: 'pve' })); await p.waitForFunction(() => window.__ad.G.mode === 'field');
const Z = { 1: ['gillshade_glen', 'furrowfield'], 2: ['puffcap_thicket', 'millbrook_downs'], 3: ['mycelmere_bog', 'greying_fields'], 4: ['rimefrost_hollows', 'markdown_mire', 'ashen_outlet'], 5: ['grimstock_crater', 'coldstore_peaks', 'vanishing_quarter'] };
const ids = await p.evaluate(async () => { const { WILD } = await import('./js/mushroom-models.js'); return Object.entries(WILD).map(([k, v]) => [k, v.tier]); }), seen = {};
for (const [id, tier] of ids) {
  if (only.length && !only.includes(id)) continue; const zones = Z[tier], k0 = seen[tier] = (seen[tier] ?? -1) + 1; let ok = 0, zone;
  for (let t = 0; t < zones.length && !ok; t++) { zone = zones[(k0 + t) % zones.length];
  ok = await p.evaluate(async ([id, tier, zone]) => { const A = window.__ad, G = A.G, { wildSpecies } = await import('./js/mushroom-models.js'), { hashStr } = await import('./js/rng.js'); A.closeModals(); A.setLevel(25); G.world && 0; if (G.zoneId !== zone) A.teleport('field', { zone }); A.closeModals(); G.hero.hp = G.hero.maxHp; const n = G.zone.nodes.find(n => n.kind === 'mushroom' && n.tier === tier && wildSpecies(tier, hashStr(zone + n.id)) === id); if (!n) return 0; A.teleport({ x: n.x + 3.1, z: n.z + 0.4 }); A.step(400); return n.id; }, [id, tier, zone]); }
  if (!ok) { console.log('no patch', id, zone); continue; }
  await p.waitForTimeout(1200); await p.addStyleTag({ content: '#zone-title,.zone-title,#banner{display:none!important}' }); await p.evaluate(() => { const A = window.__ad; A.closeModals(); A.step(100); A.render(); }); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(out, `wild-${tier}-${id}.png`), clip: { x: 330, y: 190, width: 480, height: 360 } }); console.log(id, zone, ok);
}
if (!only.length) { await p.evaluate(async () => { const A = window.__ad, G = A.G, I = await import('./js/items.js'); A.teleport('field', { zone: 'furrowfield' }); A.closeModals(); const o = G.zone.nodes.find(n => n.kind === 'mushroom'); A.teleport({ x: o.x + 5, z: o.z + 3 }); A.step(200); const h = G.hero; [I.UNIDENTIFIED, I.MUSHROOMS[0], I.MUSHROOMS[12], I.MUSHROOMS[24]].forEach((id, i) => G.ground.push({ id: 'gm' + i, x: h.x - 3 + i * 2, z: h.z + 2.6, looted: true, item: { ...I.makeMat(id, 1), uid: 'x' + i } })); A.step(50); A.render(); }); await p.waitForTimeout(2000); await p.evaluate(() => window.__ad.render()); await p.screenshot({ path: path.join(out, 'dropped-mushrooms.png'), clip: { x: 340, y: 190, width: 600, height: 420 } }); }
if (errors.length) console.error('ERRORS', errors); await b.close(); srv.close(); process.exit(errors.length ? 1 : 0);

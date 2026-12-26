#!/usr/bin/env node
// Does anything the scenery planted stand in a person? Visits every zone and Brindlemarket, and tests the triangles of
// every scattered or batched prop against the space each standing person takes up (and, sampled, each walker).
//   node tools/people-clearance.mjs [--zones a,b] [--json out.json] [--shots dir] [--root <url>]      exit 1 when somebody is stood in
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { ZONES } from '../js/world.js';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
async function pw() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found'); }
const { chromium } = await pw();
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const url = (opt('root') || `http://127.0.0.1:${srv.address().port}`) + '/aisle-of-the-damned/?offline&gfx=high&seed=20261';
const places = opt('zones') ? opt('zones').split(',') : ['town', ...ZONES.map(z => z.id)];
const shots = opt('shots'); if (shots) fs.mkdirSync(shots, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const out = {};
async function worker(list) {
  const p = await (await b.newContext({ viewport: { width: 1000, height: 640 } })).newPage();
  p.on('pageerror', e => console.log('pageerror', String(e).slice(0, 200)));
  await p.goto(url); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await p.evaluate(() => window.__ad.newChar({ name: 'Clearer', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }));
  for (let place; (place = list.shift());) {
    out[place] = await p.evaluate(async place => {
      const A = window.__ad, G = A.G, wait = ms => new Promise(r => setTimeout(r, ms));
      A.freeze(false); if (place === 'town') A.teleport('town'); else A.teleport('field', { zone: place }); A.closeModals(); await wait(700);
      const people = new Map(), add = (id, x, z, kind) => { if (x != null) people.set(id, { id, x, z, kind }); };
      const counters = []; for (const m of G.market) { add(m.id, m.x, m.z, m.kind); if (m.trade) for (const u of [-0.6, 0.6]) { const s = Math.sin(m.rot), c = Math.cos(m.rot), q = { id: m.id + ' counter' + u, x: m.x + u * c + 0.76 * s, z: m.z - u * s + 0.76 * c, kind: 'counter' }; people.set(q.id, q); counters.push(q); } }
      for (const i of G.interactables()) if (i.model) add(String(i.id), i.x, i.z, i.kind);
      if (G.zone) for (const n of G.zone.npcs) add(n.id, n.x, n.z, n.kind);
      for (const g of G.folk?.plan.posts || []) add('guard ' + g.gate + g.x, g.x, g.z, 'guard');
      const walkers = [], todo = [...people.values()], hits = new Map(), wh = new Map(); let sampled = 0;
      const tri = (pos, i, m, o, s) => { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), e = m; o[s] = e[0] * x + e[4] * y + e[8] * z + e[12]; o[s + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; o[s + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
      // nearest the triangle comes to the person's axis between knee and hat, by sampling its slice at five heights
      const LV = [0.35, 0.7, 1.05, 1.4, 1.75], t = new Float64Array(9);
      const reach = (px, py, pz, top) => { let best = 9; for (const h of LV) { if (h > top) break; const y = py + h, P = []; for (let a = 0; a < 3; a++) { const i = a * 3, j = ((a + 1) % 3) * 3, y0 = t[i + 1], y1 = t[j + 1]; if ((y0 - y) * (y1 - y) < 0) { const k = (y - y0) / (y1 - y0); P.push(t[i] + (t[j] - t[i]) * k - px, t[i + 2] + (t[j + 2] - t[i + 2]) * k - pz); } } if (P.length === 4) { const dx = P[2] - P[0], dz = P[3] - P[1], l = dx * dx + dz * dz || 1e-9, k = Math.max(0, Math.min(1, -(P[0] * dx + P[1] * dz) / l)); best = Math.min(best, Math.hypot(P[0] + dx * k, P[1] + dz * k)); } } return best; };
      const test = (list, R, into) => {
        const roots = [A.env.S.group, A.env.S.group?.parent?.getObjectByName?.('city')].filter(Boolean), near = new Set(A.env.S.ctx?.nearMeshes || []), seen = new Set();
        for (const r of roots) r.traverse(o => {
          if (seen.has(o) || near.has(o) || !(o.isInstancedMesh || o.isBatchedMesh) || !o.geometry?.index || o.material?.isShaderMaterial) return; seen.add(o);
          const geo = o.geometry, pos = geo.attributes.position, idx = geo.index, n = o.isInstancedMesh ? o.count : o.instanceCount ?? o._instanceInfo.length, M = o.matrix.clone(), W = o.matrixWorld;
          for (let i = 0; i < n; i++) {
            let s0 = 0, s1 = idx.count, bs;
            geo.boundingSphere || geo.computeBoundingSphere(); if (o.isBatchedMesh) { if (!o._instanceInfo[i]?.active || !o._instanceInfo[i].visible) continue; const gi = o.getGeometryIdAt(i), g = o.getGeometryRangeAt(gi); s0 = g.start; s1 = g.start + g.count; bs = o.getBoundingSphereAt(gi, new geo.boundingSphere.constructor()); } else { bs = geo.boundingSphere.clone(); }
            o.getMatrixAt(i, M); M.premultiply(W); bs.applyMatrix4(M); if (bs.radius > 30) continue;
            for (const q of list) {
              if (Math.hypot(bs.center.x - q.x, bs.center.z - q.z) > bs.radius + R) continue;
              const gy = A.env.heightAt(q.x, q.z) || 0; let d = 9; const e = M.elements;
              for (let k = s0; k < s1 && d > 0.03; k += 3) { tri(pos, idx.getX(k), e, t, 0); tri(pos, idx.getX(k + 1), e, t, 3); tri(pos, idx.getX(k + 2), e, t, 6); d = Math.min(d, reach(q.x, gy, q.z, q.kind === 'counter' ? 1.1 : 9)); }
              if (d < R) { const key = q.id, old = into.get(key); if (!old || d < old.d) into.set(key, { ...q, d: +d.toFixed(2), at: [+e[12].toFixed(1), +e[14].toFixed(1)], mat: (o.parent?.name || o.name || '?') + '>' + (o.material?.name || o.type) }); }
            }
          }
        });
      };
      while (todo.length) {
        const c = todo[0], here = todo.filter(q => Math.hypot(q.x - c.x, q.z - c.z) < 45); for (const q of here) todo.splice(todo.indexOf(q), 1);
        G.hero.x = c.x; G.hero.z = c.z + 1.2; G.hero.hp = G.hero.maxHp; await wait(250);
        for (let k = 0; k < 40 && !A.env.tiles.idle(); k++) await wait(60);
        test(here, 0.26, hits);
        const w = (G.folk?.walkers || []).filter(f => !f.gone && Math.hypot(f.x - c.x, f.z - c.z) < 40).map((f, i) => { const v = window.__ad.folkAt?.(f.id); return { id: f.id + '@' + sampled + i, x: v ? v[0] : f.x, z: v ? v[1] : f.z, kind: 'walker' }; }); sampled += w.length; test(w, 0.2, wh); for (const f of w) if (counters.some(q => Math.hypot(q.x - f.x, q.z - f.z) < 0.5)) wh.set(f.id, { ...f, d: 0, mat: 'counter' });
      }
      return { people: people.size, hits: [...hits.values()], walkers: sampled, walkerHits: [...wh.values()] };
    }, place);
    if (shots) for (const h of out[place].hits.slice(0, 2)) { await p.evaluate(async h => { const A = window.__ad; A.G.hero.x = h.x + 1.6; A.G.hero.z = h.z + 1.6; A.closeModals(); await new Promise(r => setTimeout(r, 900)); A.closeModals(); }, h); await p.screenshot({ path: `${shots}/${place}-${h.id.replace(/\W+/g, '_')}.png` }); }
  }
}
const queue = [...places]; await Promise.all(Array.from({ length: Math.min(4, places.length) }, () => worker(queue)));
await b.close(); srv.close();
let bad = 0, n = 0, wb = 0, wn = 0;
for (const k of places) { const o = out[k]; if (!o) { console.log('FAIL', k, 'not measured'); bad++; continue; } bad += o.hits.length; n += o.people; wb += o.walkerHits.length; wn += o.walkers; console.log(`${o.hits.length ? 'FAIL' : 'ok  '} ${k}: ${o.hits.length} of ${o.people} people and counters have scenery in them; ${o.walkerHits.length} of ${o.walkers} walkers seen`); }
console.log(`${bad} of ${n} people and counters, ${wb} of ${wn} walkers (${(100 * wb / Math.max(1, wn)).toFixed(1)}%)`);
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(out, null, 1));
process.exit(bad || (wn > 100 && wb > wn * 0.01) ? 1 : 0);      // walkers go round things (townsfolk.js avoid); a blade of grass is all they may brush

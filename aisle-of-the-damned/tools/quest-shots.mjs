#!/usr/bin/env node
// Looks at the quests in the real page, headless: a hub's two boards with work waiting, the quest log, the arrow to a
// place and to the next zone, and the second giver of every hub. Plays a visit and the way on through the game itself.
//   node aisle-of-the-damned/tools/quest-shots.mjs [--shots <dir>] [--people]      exit 1 on a failed check or a page error
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { GIVERS } from '../js/quest-lines.js';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const dir = path.resolve(args.includes('--shots') ? args[args.indexOf('--shots') + 1] : path.join(here, '..', 'docs', 'shots', 'quests')); fs.mkdirSync(dir, { recursive: true });
async function pw() { try { return await import('playwright-core'); } catch { } for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } } throw new Error('playwright-core not found'); }
const { chromium } = await pw();
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, info); };
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.setDefaultTimeout(240000);
  await p.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
  p.on('pageerror', e => check('page error', false, String(e).slice(0, 300)));
  await p.goto(`http://127.0.0.1:${srv.address().port}/aisle-of-the-damned/?offline&seed=20261&frozen&gfx=soft`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 240000 });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { await ev(() => __ad.render()); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(dir, n + '.png'), timeout: 240000 }); console.log('     ' + path.join(dir, n + '.png')); };
  await ev(async () => { const A = __ad; await A.newChar({ name: 'Errand', race: 'hearthfolk', cls: 'bouncer', ruleset: 'pve' }); A.setLevel(10); A.teleport('field', { zone: 'scarecrow_ridge' }); A.closeModals(); A.step(500); });
  const near = id => ev(id => { const A = __ad, G = A.G, n = G.zone.npcs.find(n => n.id === id), l = Math.hypot(n.x, n.z); A.closeModals(); G.hero.x = n.x * (1 - 2 / l); G.hero.z = n.z * (1 - 2 / l); A.step(200); }, id);
  await near('reeve_marrowby');
  let o = await ev(() => __ad.talk('reeve_marrowby').offers.map(q => q.title)); check('the first giver has work waiting', o.length >= 4, o.join(', ')); await shot('board-first');
  await near('widow_tansy');
  o = await ev(() => __ad.talk('widow_tansy').offers.map(q => q.id)); check('the second giver has work waiting', o.length >= 1, o.join(', ')); await shot('board-second');
  // take everything, half do some of it
  const n = await ev(() => { const A = __ad; for (const g of ['reeve_marrowby', 'widow_tansy']) for (const q of A.talk(g).offers) A.accept(q.id); A.closeModals(); const a = A.G.char.quests.active; if (a.q_hollow_eyes) a.q_hollow_eyes.count = 10; if (a.q_the_murder_on_the_ridge) a.q_the_murder_on_the_ridge.count = 4; A.panel('quests'); return Object.keys(a).length; });
  check('several quests under way', n >= 5, n); await shot('quest-log');
  // a visit, by walking up to the place
  const v = await ev(() => { const A = __ad, G = A.G; A.closeModals(); A.panel('quests', false); const p = G.zone.pois.find(p => p.id === 'sr_stuffing_sheds'); G.char.flags.questPin = 'q_straw_is_dear'; const was = G.char.quests.active.q_straw_is_dear?.count; A.teleport({ x: p.spot ? p.spot[0] : p.x, z: (p.spot ? p.spot[1] : p.z) + 26 }); A.step(700); return { was, half: G.char.quests.active.q_straw_is_dear?.count }; });
  await shot('visit-arrow');
  const v2 = await ev(() => { const A = __ad, G = A.G, p = G.zone.pois.find(p => p.id === 'sr_stuffing_sheds'); A.teleport({ x: p.spot ? p.spot[0] : p.x, z: p.spot ? p.spot[1] : p.z }); A.step(700); return G.char.quests.active.q_straw_is_dear?.count; });
  check('walking up to a place counts', v.was === 0 && v2 === 1, JSON.stringify([v, v2]));
  // the way on: offered at the top of the zone, the arrow leads to the road, the next hub pays
  await ev(() => { const A = __ad; delete A.G.char.flags.questPin; A.setLevel(12); }); await near('reeve_marrowby');
  const r = await ev(() => { const A = __ad; const b = A.talk('reeve_marrowby'); return b.offers.map(q => q.id); });
  check('the hub sends you on at its top level', r.includes('q_where_the_color_went'), r.join(', ')); await shot('board-way-on');
  await ev(() => { const A = __ad, G = A.G; A.accept('q_where_the_color_went'); G.char.flags.questPin = 'q_where_the_color_went'; A.closeModals(); document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden')); G.ui = null; A.step(300); });
  await shot('way-on-arrow'); const arrow = await p.textContent('#questarrow'); check('the arrow names who and which road', /Maud/.test(arrow) && /Greying Fields|road to/i.test(arrow), arrow.replace(/\s+/g, ' '));
  await ev(() => __ad.teleport('field', { zone: 'greying_fields' })); await near('last_color_maud');
  const paid = await ev(() => { const A = __ad, G = A.G; const x0 = G.char.xp, b = A.talk('last_color_maud'), a = b.active.find(a => a.quest.id === 'q_where_the_color_went'); return { ready: a?.ready, x0, offers: b.offers.length }; });
  await shot('way-on-handin'); check('the next hub takes it', paid.ready, JSON.stringify(paid));
  const xp = await ev(() => { const G = __ad.G, r = __ad.turnIn('q_where_the_color_went', 'last_color_maud'); return r.ok && r.xp; }); check('and pays XP', xp > 0, xp);
  if (args.includes('--people')) for (const g of GIVERS) {
    const twin = await ev(async g => { const A = __ad, G = A.G; document.querySelectorAll('.panel').forEach(x => x.classList.add('hidden')); G.ui = null; A.teleport('field', { zone: g.zone }); A.closeModals(); const n = G.zone.npcs.find(n => n.id === g.id); G.hero.x = n.x + 1.4; G.hero.z = n.z + 1.4; A.step(1500); return G.nearest()?.npc || null; }, g);
    check(`${g.name} can be spoken to`, twin === g.id, twin || 'nobody'); await shot('person-' + g.id);
  }
} finally { await b.close(); srv.close(); }
console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);

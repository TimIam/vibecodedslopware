#!/usr/bin/env node
// Livestock screenshots: the catch, a cow and a sheep on the lead in a field and in town, the pasture by day and by night,
// milking, shearing, the shorn sheep, the name box, a card. Headless; the farm is tools/livestock-fake.mjs.
//   node aisle-of-the-damned/tools/livestock-shots.mjs --only <name,name> [--shots <dir>] [--gfx low] [--size 960x540] [--overlay <dir>]
// One place a run (the names after the first may build on it), the page is held between pictures, and it stops itself after 3 minutes.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '..', '..'), args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const shots = path.resolve(opt('shots', path.join(here, '..', 'docs', 'shots', 'livestock'))), only = opt('only', '').split(',').filter(Boolean), over = opt('overlay', null);
if (!only.length) { console.error('name what to draw: --only 07,09'); process.exit(1); }
fs.mkdirSync(shots, { recursive: true });
async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..'), 'C:/Projects/vibecodedslopware']) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); let f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (over && fs.existsSync(path.join(over, p)) && fs.statSync(path.join(over, p)).isFile()) f = path.join(over, p);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = []; let code = 0; const [width, height] = opt('size', '960x540').split('x').map(Number);
const stop = setTimeout(async () => { console.error('3 minutes: stopped'); await browser.close().catch(() => {}); process.exit(2); }, 180000);
try {
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1' });
    const raf = window.requestAnimationFrame.bind(window), held = []; let hold = false;      // hold(true): nothing draws by itself
    window.requestAnimationFrame = f => (hold ? held.push(f) : raf(f)); window.hold = on => { hold = on; if (!on) held.splice(0).forEach(raf); };
  });
  page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?seed=4242&frozen&notutorial&offline&gfx=${opt('gfx', 'low')}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 180000 });
  await page.evaluate(async () => {
    const A = window.__ad, G = A.G; await A.newChar({ name: 'Tilly', race: 'hearthfolk', cls: 'hexer', ruleset: 'pve' });
    const { fakeFarm } = await import('./tools/livestock-fake.mjs'), I = await import('./js/items.js'); G.char.prof.secondary.farming = 1;
    window.F = fakeFarm(G, { grid: [8, 8] }); window.give = id => { const s = G.char.bag.slots; s[s.indexOf(null)] = I.makeMat(id, 3); };
    window.hold(true); window.lead = kind => { F.animals = F.animals.filter(a => a.state !== 'led'); if (kind) F.animals.push({ id: 'led' + kind, kind, name: null, state: 'led', slot: null, fed_until: 0, ready_at: null }); F.publish(); };
    window.go = (dx, dz, s) => { const h = G.hero; for (let i = 0; i < s * 60; i++) { const x = h.x + dx * 6 / 60, z = h.z + dz * 6 / 60; h.face = Math.atan2(dx, dz); if (G.world.canStand(x, z)) { h.x = x; h.z = z; } G.step(1 / 60); } };
  });
  const settle = async (n = 8, ms = 50) => { for (let i = 0; i < n; i++) { await page.waitForTimeout(120); await page.evaluate(ms => { window.__ad.step(ms); window.__ad.render(); }, ms); } };
  const shot = async (name, fn, arg, { n = 9, ms = 50, clip } = {}) => {
    if (!only.some(o => name.includes(o))) return;
    const info = await page.evaluate(fn, arg).catch(e => ({ err: String(e.message).slice(0, 300) })); await settle(n, ms);
    await page.screenshot({ path: path.join(shots, name + '.png'), timeout: 180000, ...(clip ? { clip } : {}) }); console.log(name, JSON.stringify(info));
  };
  const herd = async ([zone, kind, hour]) => {      // beside a herd of that kind
    const A = window.__ad, G = A.G; A.closeModals(); lead(null); A.teleport('field', { zone }); A.closeModals(); A.env.setClock(hour);
    const c = G.zone.camps.find(c => c.herd && c.members[0].def === kind), m = c.members[0]; A.teleport({ x: m.x + 2, z: m.z + 1.4 }); G.step(1 / 60);
    return { near: G.nearest?.()?.label || null, at: [m.x, m.z] };
  };
  await shot('01-catch-prompt', async a => { const h = new Function('return ' + a[0])(); give('livestock_lead'); return h(a[1]); }, [herd.toString(), ['furrowfield', 'cow', 0.3]]);
  await shot('02-cow-on-lead-field', () => { lead('cow'); const G = window.__ad.G; G.step(1 / 60); go(1, 0.2, 2); for (let i = 0; i < 240; i++) G.step(1 / 60); const f = G.herd.led; return { d: Math.hypot(f.x - G.hero.x, f.z - G.hero.z).toFixed(1), graze: f.graze }; });
  await shot('03-cow-running', () => { go(0.7, 0.7, 1.5); return window.__ad.G.herd.led.gait; }, null, { n: 1, ms: 16 });
  await shot('04-sheep-on-lead-field', async a => { const h = new Function('return ' + a[0])(); await h(a[1]); lead('sheep'); window.__ad.G.step(1 / 60); go(0.3, 1, 1.6); }, [herd.toString(), ['furrowfield', 'sheep', 0.2]]);
  await shot('05-cow-in-town', () => { const A = window.__ad; lead('cow'); A.G.enter('town', { from: 'field' }); A.closeModals(); A.env.setClock(0.3); A.G.step(1 / 60); go(1, 0, 1.6); }, null, { n: 14 });
  await shot('06-sheep-town-night', () => { const A = window.__ad; lead('sheep'); A.env.setClock(0.8); A.G.step(1 / 60); go(0, -1, 1.2); });
  const yard = async ([size, hour, fill, at]) => {
    const A = window.__ad, G = A.G, City = await import('./js/city.js'); A.closeModals(); lead(null); window.was ||= G.store;
    if (size === 'studio') G.store = was; else { const p = City.CITY_IDS.flatMap(c => City.buildCity(c).plots).find(q => q.tier === size || q.grid?.[0] === size); G.store = { ...was, id: p.id, grid: p.grid, city: p.city || 'brindlemarket', tier: p.tier }; }
    if (G.mode === 'yard') G.enter('town'); G.enter('yard'); F.grid = G.yard.grid; F.animals = []; F.publish(); const cap = G.yard.cap.animals;
    if (fill) for (let i = 0; i < cap; i++) F.house(i % 5 < 2 ? 'cow' : 'sheep', ['Marge', 'Gouda', 'Lint', 'Ramsay', 'Coupon', 'Colby', 'Skim', 'Cardigan', 'Receipt', 'Woolma', 'Clover', 'Pat', 'Dolly Two'][i]);
    F.animals.forEach((a, i) => { const now = G.farmNow(); if (i % 4 === 1) a.ready_at = now - 1; if (i % 4 === 2) { a.fed_until = now - 1; a.ready_at = now + 9e6; } }); F.publish(); A.render(); A.env.setClock(hour);
    const P = G.yard.layout.pasture; A.teleport({ x: P.x + at[0] * P.hw, z: P.z + at[1] * P.hd }); G.herd.night = hour > 0.6 ? 1 : 0; for (let i = 0; i < 60 * (hour > 0.6 ? 45 : 8); i++) G.step(1 / 60);
    return { cap, n: G.herd.pen?.agents.length, night: +A.env.S.dayNight.toFixed(2), states: G.herd.pen?.agents.map(a => a.state + (a.graze ? 'g' : '')).join() };
  };
  const Y = (name, a, o) => shot(name, async a => new Function('return ' + a[0])()(a[1]), [yard.toString(), a], o);
  await Y('07-pasture-day-grand', [48, 0.3, true, [-0.1, 0.35]], { n: 14 });
  await Y('08-pasture-night-grand', [48, 0.8, true, [-0.1, 0.35]]);
  await shot('09-shorn-close', () => { const G = window.__ad.G; window.__ad.env.setClock(0.3); G.herd.night = 0; for (const a of F.animals) if (a.kind === 'sheep') { a.fed_until = G.farmNow() + 7e7; a.ready_at = G.farmNow() + (a.slot % 2 ? 2.1e7 : 1e3); } F.publish(); const s = G.herd.pen.agents.filter(a => a.kind === 'sheep'); const me = s.find(a => G.herd.isShorn(a.data)); window.__ad.teleport({ x: me.x + 1.2, z: me.z + 0.6 }); window.__ad.camMode('third', 0.6, 0.35); return s.map(a => G.herd.isShorn(a.data)); }, null, { n: 12 });
  await shot('10-milking', () => { const A = window.__ad, G = A.G; A.camMode('classic'); const c = G.herd.pen.agents.find(a => a.kind === 'cow'), d = F.animals.find(a => a.id === c.id); d.ready_at = G.farmNow() - 1; F.publish(); A.teleport({ x: c.x + Math.cos(c.face), z: c.z - Math.sin(c.face) }); G.step(1 / 60); return G.herd.begin(c.id, 'collect'); }, null, { n: 5, ms: 200 });
  await shot('11-shearing', async () => { const A = window.__ad, G = A.G; for (let i = 0; i < 200; i++) G.step(1 / 60); await new Promise(r => setTimeout(r, 20)); const c = G.herd.pen.agents.find(a => a.kind === 'sheep'), d = F.animals.find(a => a.id === c.id); d.ready_at = G.farmNow() - 1; d.fed_until = G.farmNow() + 7e7; F.publish(); A.teleport({ x: c.x + 0.9 * Math.cos(c.face), z: c.z - 0.9 * Math.sin(c.face) }); G.step(1 / 60); return G.herd.begin(c.id, 'collect'); }, null, { n: 20, ms: 50 });
  await shot('11b-shorn', () => new Promise(r => { const G = window.__ad.G; for (let i = 0; i < 70; i++) G.step(1 / 60); setTimeout(() => r(G.herd.pen.agents.filter(a => G.herd.isShorn(a.data)).length), 20); }));
  await Y('12-pasture-studio', ['studio', 0.35, true, [-1.6, 0.4]]);
  await shot('13-home-at-the-gate', () => { const G = window.__ad.G; F.animals = []; lead('cow'); const [x, z] = G.yard.layout.gate; window.__ad.teleport({ x: x - 1.6, z }); for (let i = 0; i < 90; i++) G.step(1 / 60); return G.nearest()?.label; });
  await shot('14-name-box', () => { window.__ad.G.interact('stock:gate'); });
  if (only.includes('15')) await page.evaluate(async a => new Function('return ' + a[0])()(a[1]), [yard.toString(), ['studio', 0.35, true, [-1.6, 0.4]]]);
  await shot('15-card', async () => { const G = window.__ad.G; for (let i = 0; i < 60; i++) G.step(1 / 60); const a = G.farm.animals[0]; G.herd.card(a); return [a.name, a.state, G.herd.pen.agents[0]?.entering]; });
} catch (e) { console.error(e); code = 1; }
finally { clearTimeout(stop); await browser.close(); server.close(); }
if (errors.length) { console.error('page errors:', [...new Set(errors)].slice(0, 12)); code = 1; }
process.exit(code);

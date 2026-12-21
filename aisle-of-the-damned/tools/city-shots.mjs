#!/usr/bin/env node
// City review captures for Aisle of the Damned (docs/MASSIVE-WORLD.md section 4). Writes into docs/art/city/
// (gitignored):
//   plan-<city>.png      a drawn plan of every city from js/city.js: streets, squares, the river, walls, gates,
//                        every building coloured by tier with its id, civic buildings
//   town-*.png           the running game in Brindlemarket (?offline&seed&frozen&notutorial): from above over the
//                        square, Merchant Row, the docks and Lantern Hill, and at street level
//   capital-<city>.png   each race capital's streets from above
//
//   node aisle-of-the-damned/tools/city-shots.mjs [--plan-only] [--no-plan] [--headed] [--gfx soft] [--port 0]
// Set NODE_PATH or run from a checkout with playwright-core (the worktree falls back to the main checkout).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildCity, CITY_IDS, TIERS, validateCity } from '../js/city.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const out = path.join(here, '..', 'docs', 'art', 'city');
fs.mkdirSync(out, { recursive: true });

async function loadPlaywright() {
  try { return await import('playwright-core'); } catch { }
  for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { return createRequire(path.join(t, 'package.json'))('playwright-core'); } catch { } }
  throw new Error('playwright-core not found (npm install in the repo root)');
}
const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ channel: 'chrome', headless: !opt('headed', false), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const written = [];

// ---------------------------------------------------------------- plans
const TIER_COLOR = { stall: '#e8b04a', small: '#d98a5a', medium: '#b8664a', large: '#8a5a8a', grand: '#4a6ab8' };
const CIVIC_COLOR = { bank: '#c8a020', guild: '#5a9a5a', smithy: '#6a6a6a', inn: '#a0522d' };
function planSvg(c) {
  const [hx, hz] = c.kind === 'trade' ? c.half : [c.r + 10, c.r + 10], S = c.kind === 'trade' ? 2.4 : 4, W = hx * 2 * S, H = hz * 2 * S;
  const X = x => ((x + hx) * S).toFixed(1), Z = z => ((z + hz) * S).toFixed(1);
  const box = (b, fill, stroke = '#222', sw = 1) => {
    const deg = -(b.rot || 0) * 180 / Math.PI;
    return `<rect x="${(-b.hw * S).toFixed(1)}" y="${(-b.hd * S).toFixed(1)}" width="${(b.hw * 2 * S).toFixed(1)}" height="${(b.hd * 2 * S).toFixed(1)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" transform="translate(${X(b.x)} ${Z(b.z)}) rotate(${deg.toFixed(2)})"/>`;
  };
  const parts = [`<rect width="${W}" height="${H}" fill="#7a9a5a"/>`];
  if (c.kind === 'capital') parts.push(`<circle cx="${X(0)}" cy="${Z(0)}" r="${c.r * S}" fill="#8aa868"/>`);
  for (const w of c.water) parts.push(box(w, '#4a7ab0', 'none'));
  for (const sq of c.squares) parts.push(sq.r != null ? `<circle cx="${X(sq.x)}" cy="${Z(sq.z)}" r="${sq.r * S}" fill="#c8b890"/>` : box({ ...sq, rot: 0 }, '#c8b890', 'none'));
  for (const st of c.streets) parts.push(`<polyline points="${st.pts.map(([x, z]) => X(x) + ',' + Z(z)).join(' ')}" fill="none" stroke="${st.kind === 'avenue' ? '#d8c8a0' : '#c0ae88'}" stroke-width="${st.w * S}" stroke-linejoin="round" stroke-linecap="round"/>`);
  for (const st of c.streets) { const [a, b] = [st.pts[0], st.pts[1]]; parts.push(`<text x="${X((a[0] + b[0]) / 2)}" y="${Z((a[1] + b[1]) / 2)}" font-size="11" fill="#3a2a10" font-family="sans-serif" text-anchor="middle">${st.name}</text>`); }
  for (const w of c.walls) parts.push(`<line x1="${X(w.x0)}" y1="${Z(w.z0)}" x2="${X(w.x1)}" y2="${Z(w.z1)}" stroke="#5a5048" stroke-width="${1.2 * S}"/>`);
  for (const g of c.gates) parts.push(`<circle cx="${X(g.x)}" cy="${Z(g.z)}" r="${6 * S}" fill="none" stroke="#ffcf4a" stroke-width="3"/>`);
  for (const p of c.plots) {
    parts.push(box({ x: p.x, z: p.z, hw: p.w / 2, hd: p.d / 2, rot: p.rot }, TIER_COLOR[p.tier]));
    parts.push(`<circle cx="${X(p.door[0])}" cy="${Z(p.door[1])}" r="2" fill="#fff"/>`);
    parts.push(`<text x="${X(p.x)}" y="${Z(p.z)}" font-size="8" fill="#fff" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle">${p.id.split('_').pop()}</text>`);
  }
  for (const cv of c.civic) {
    if (cv.w) parts.push(box({ x: cv.x, z: cv.z, hw: cv.w / 2, hd: cv.d / 2, rot: cv.rot }, CIVIC_COLOR[cv.kind] || '#888', '#000', 2));
    else parts.push(`<circle cx="${X(cv.x)}" cy="${Z(cv.z)}" r="${Math.max(3, (cv.r || 1.2) * S)}" fill="${cv.kind === 'fountain' ? '#6ab0e0' : '#fff'}" stroke="#000"/>`);
    parts.push(`<text x="${X(cv.x)}" y="${Z(cv.z) - 10}" font-size="10" font-weight="bold" fill="#000" font-family="sans-serif" text-anchor="middle">${cv.kind}</text>`);
  }
  for (const [x, z] of c.lamps) parts.push(`<circle cx="${X(x)}" cy="${Z(z)}" r="1.5" fill="#ffe88a"/>`);
  for (const d of c.districts) parts.push(`<text x="${X(d.x)}" y="${Z(d.z)}" font-size="18" font-weight="bold" fill="rgba(0,0,0,.45)" font-family="serif" text-anchor="middle">${d.name}</text>`);
  const legend = Object.entries(TIER_COLOR).map(([t, col], i) => `<rect x="10" y="${10 + i * 18}" width="14" height="12" fill="${col}"/><text x="30" y="${20 + i * 18}" font-size="12" font-family="sans-serif">${t} ${TIERS[t].w}x${TIERS[t].d} (${c.plots.filter(p => p.tier === t).length})</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join('')}<g>${legend}<text x="10" y="${H - 12}" font-size="14" font-family="sans-serif">${c.name}: ${c.plots.length} buildings, ${c.streets.length} streets (+z is down: the camera side)</text></g></svg>`;
}
if (!opt('no-plan', false)) {
  const page = await browser.newPage();
  for (const id of CITY_IDS) {
    const c = buildCity(id), bad = validateCity(c), svg = planSvg(c);
    await page.setViewportSize({ width: Math.ceil(+svg.match(/width="([\d.]+)"/)[1]), height: Math.ceil(+svg.match(/height="([\d.]+)"/)[1]) });
    await page.setContent(`<body style="margin:0">${svg}</body>`);
    const f = path.join(out, `plan-${id}.png`); await page.screenshot({ path: f }); written.push(f);
    console.log(`${id}: ${c.plots.length} plots${bad.length ? ', PROBLEMS: ' + bad.join('; ') : ', valid'}`);
  }
  await page.close();
}

// ---------------------------------------------------------------- the running game
if (!opt('plan-only', false)) {
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = path.join(root, u); if (u.endsWith('/')) f = path.join(f, 'index.html');
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(Number(opt('port', 0)), '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&seed=20261&frozen&notutorial` + (opt('gfx', false) ? `&gfx=${opt('gfx')}` : '');
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  await page.goto(base);
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 120000 });
  page.on('dialog', d => d.dismiss());
  const shot = async (name, fn) => {
    await page.evaluate(fn);
    for (let k = 0; k < 4; k++) { await page.evaluate(() => window.__ad.render()); await page.waitForTimeout(250); }
    // the ground streams in tiles (js/scenery-tiles.js): wait until everything this view needs is built
    for (let t0 = Date.now(); Date.now() - t0 < 30000 && !(await page.evaluate(() => window.__ad.env.tiles?.idle() ?? true));) await page.waitForTimeout(150);
    await page.waitForTimeout(200);
    const f = path.join(out, name + '.png'); await page.screenshot({ path: f }); written.push(f);
  };
  await page.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Surveyor', race: 'hearthfolk', cls: 'bouncer' }); A.closeModals?.(); A.teleport('town'); await A.G.loadProps('brindlemarket'); });
  await page.waitForTimeout(1500);
  // from high up (the game's own angle, a wider frame), then at the game's own zoom in the street
  const views = [
    ['town-overview', [0, 0], 520], ['town-square-high', [0, 0], 110], ['town-merchant-row', [0, 130], 140], ['town-docks', [190, 20], 140],
    ['town-lantern-hill', [110, -150], 150], ['town-old-town', [-160, -110], 150], ['town-craftsmen', [-150, 60], 150],
    ['street-merchant-row', [-3, 90], 0], ['street-square', [6, 18], 0], ['street-docks', [180, 6], 0], ['street-old-town', [-120, -66], 0],
  ];
  for (const [name, [x, z], span] of views) await shot(name, `(() => { const A = window.__ad; A.teleport({ x: ${x}, z: ${z} }); A.overview(${x}, ${z}, ${span}); })()`);
  await page.evaluate(() => window.__ad.overview(null));
  for (const id of CITY_IDS.filter(c => c !== 'brindlemarket')) {
    const zone = buildCity(id).zone;
    await page.evaluate(z => window.__ad.teleport('field', { zone: z }), zone);
    await page.waitForTimeout(1200);
    await shot('capital-' + id, `(() => { const A = window.__ad; A.teleport({ x: 0, z: 30 }); A.overview(0, 0, 330); })()`);
    await shot('capital-street-' + id, `(() => { const A = window.__ad; A.overview(null); A.teleport({ x: 0, z: 60 }); })()`);
  }
  if (errors.length) console.log('page errors:', errors.slice(0, 5).join('\n'));
  server.close();
}
await browser.close();
console.log(written.map(f => path.relative(process.cwd(), f)).join('\n'));

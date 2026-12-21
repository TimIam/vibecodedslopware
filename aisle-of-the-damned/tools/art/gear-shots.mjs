#!/usr/bin/env node
// The gear in the real game: a hero with each look in hand at the default camera (and close), and gear on a shop's shelves.
//   node tools/art/gear-shots.mjs [--out dir] [--glb <folder used instead of assets/blockout>] [--patch 1] [--only sword,mace,shop] [--rarity rare] [--night 1]
// --patch serves js/chars.js and js/shop-view.js with the look-by-level lines from docs/GEAR.md, for as long as they are not in those files.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../', import.meta.url)), root = path.resolve(game, '..'), { chromium } = createRequire(import.meta.url)('playwright-core');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; };
const out = path.resolve(opt('out', path.join(game, 'docs/art'))), glb = opt('glb') && path.resolve(opt('glb')), only = opt('only') ? opt('only').split(',') : null, rarity = opt('rarity', 'rare'); fs.mkdirSync(out, { recursive: true });
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const swap = (s, pairs) => { for (const [a, b] of pairs) { if (!s.includes(a)) console.log('PATCH: not found:', a.slice(0, 80)); s = s.replace(a, b); } return s; };
const PATCH = {
  'chars.js': s => swap(s, [
    ["const TWO_HANDED =", "// which look of a kit weapon an item has: one for each item tier (levels 1-5, 6-10 ...), look 1 when the level is not known\nconst gearTier = it => Math.min(5, Math.max(1, Math.ceil((it?.level || 1) / 5)));\nconst TWO_HANDED ="],
    ["const sig = !equip || (!hidden && type === cfg.sig);", "const sig = !equip || (!hidden && type === cfg.sig && gearTier(it) === 1);"],
    ["if (cfg.hand && equip && !sig) st[cfg.hand] =", "if (cfg.hand && equip && !sig && (hidden || type !== cfg.sig)) st[cfg.hand] ="],
    ["const src = kit['gear_' + type];", "const src = kit[`gear_${type}_${gearTier(it)}`] || kit['gear_' + type];"],
    ["it.base + ':' + (it.rarity || '')", "it.base + ':' + (it.rarity || '') + ':' + gearTier(it)"],
  ]),
};
const server = http.createServer((q, r) => { let u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, u); if (glb && /\/blockout\/(char_gear|shop_gear_)/.test(u)) f = path.join(glb, path.basename(u)); if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); const b = path.basename(f); r.end(opt('patch') && PATCH[b] ? PATCH[b](fs.readFileSync(f, 'utf8')) : fs.readFileSync(f)); });
await new Promise(r => server.listen(0, r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let code = 0;
// weapon type -> [class that shows it, slot]
const WHO = { sword: ['bouncer', 'main_hand'], mace: ['mender', 'main_hand'], dagger: ['shoplifter', 'main_hand'], wand: ['auditor', 'main_hand'], tome: ['hexer', 'off_hand', 'wand'], relic: ['mender', 'off_hand'], bow: ['stocker', 'ranged'], thrown: ['wrangler', 'ranged'], lute: ['greeter', 'instrument'], drum: ['greeter', 'instrument'], great_weapon: ['butcher', 'main_hand'], staff: ['hexer', 'main_hand'], shield: ['bouncer', 'off_hand'], horn: ['greeter', 'instrument'] };
try {
  const shots = {}, types = Object.keys(WHO).filter(t => !only || only.includes(t)), byCls = {};
  for (const t of types) (byCls[WHO[t][0]] ||= []).push(t);
  for (const [cls, ts] of Object.entries(byCls)) {
    const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); p.on('pageerror', e => { console.log('PAGE ERROR', String(e.stack || e).slice(0, 500)); code = 1; });
    await p.goto(`http://localhost:${server.address().port}/aisle-of-the-damned/`); await p.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
    await p.evaluate(async cls => { await window.__ad.newChar({ name: 'Tester', cls }); window.__ad.closeModals(); window.__ad.setLevel(24); window.__ad.teleport('town'); }, cls);
    await p.addStyleTag({ content: 'body > *:not(canvas):not(#view):not(#game) { opacity: 0 !important }' });
    await p.waitForTimeout(2500);
    for (const t of ts) for (let k = 1; k <= 5; k++) {
      const [, slot, main] = WHO[t];
      await p.evaluate(async ([t, k, slot, main, rarity]) => { const A = window.__ad, I = await import('./js/items.js'), G = A.G; const mk = (base, s) => { G.char.equip[s] = I.makeItem(G.r, { base, level: k * 5 - 1, rarity, profile: G.char.cls }); }; if (main) mk(main, 'main_hand'); mk(t, slot); A.closeModals(); A.heal(); A.heroObj().rotation.y = Math.PI * 0.25; A.heroObj().userData.face = Math.PI * 0.25; A.step(120); }, [t, k, slot, main, rarity]);
      await p.waitForTimeout(k === 1 ? 900 : 250);
      const at = await p.evaluate(() => { const o = window.__ad.heroObj(); o.rotation.y = Math.PI * 0.25; window.__ad.render(); return window.__ad.project(o.position.x, 0.95, o.position.z); });
      const x = at.x ?? at[0], y = at.y ?? at[1];
      shots[`${t}_${k}`] = (await p.screenshot({ clip: { x: Math.round(x - 110), y: Math.round(y - 110), width: 220, height: 220 } })).toString('base64');
    }
    await p.close();
  }
  if (types.length) {
    const p = await b.newPage(); const u = await p.evaluate(async ([shots, types]) => { const S = 330, c = document.createElement('canvas'); c.width = 5 * S; c.height = types.length * S; const g = c.getContext('2d'); for (const [n, d] of Object.entries(shots)) { const [, t, k] = n.match(/(.*)_(\d)$/), im = new Image(); im.src = 'data:image/png;base64,' + d; await im.decode(); const x = (k - 1) * S, y = types.indexOf(t) * S; g.imageSmoothingEnabled = false; g.drawImage(im, x, y, S, S); g.fillStyle = '#fff'; g.font = '700 14px Arial'; g.fillText(n, x + 8, y + 18); } return c.toDataURL('image/png'); }, [shots, types]);
    const f = path.join(out, 'gear-ingame.png'); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log('shot', f);
  }
} finally { await b.close(); server.close(); }
process.exit(code);

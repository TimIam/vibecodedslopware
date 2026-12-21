#!/usr/bin/env node
// Photographs the gear (char_gear.glb and shop_gear_*.glb) for the bag, the character sheet and the tooltips.
//   node tools/art/gear-portraits.mjs                          writes assets/gear/gear.webp and js/gear-portraits.js
//   node tools/art/gear-portraits.mjs --sheet out.png [--tint '#3d8cff'] [--size 256] [--cols 5] [--dir <folder of glbs>] name...    a sheet to look at
//                                                              (a name may end in *: gear_sword*, shop_gear_*)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../', import.meta.url)), root = path.resolve(game, '..'), { chromium } = createRequire(import.meta.url)('playwright-core');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv.splice(i, 2)[1]; };
const sheetOut = opt('sheet'), tint = opt('tint'), S = +opt('size', 256), cols = +opt('cols', 5), glbs = path.resolve(opt('dir', path.join(game, 'assets/blockout')));
const TY = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((q, r) => { let u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = u.startsWith('/glb/') ? path.join(glbs, u.slice(5)) : path.join(root, u); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
try {
  const p = await b.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', String(e.stack || e).slice(0, 600))); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 400)));
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/tools/art/gear-portraits.html?dir=/glb/`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
  const draw = (list, S, cols, bg, tint, over) => p.evaluate(async ([list, S, cols, bg, tint, over]) => {
    const c = document.createElement('canvas'), R = Math.ceil(list.length / cols); c.width = cols * S; c.height = R * S; const g = c.getContext('2d');
    for (let i = 0; i < list.length; i++) { const im = new Image(); im.src = await window.shoot(list[i], S * 2, { tint, ...over[list[i]] }); await im.decode(); const x = i % cols * S, y = Math.floor(i / cols) * S; if (bg) { const q = g.createRadialGradient(x + S / 2, y + S * 0.45, 0, x + S / 2, y + S / 2, S * 0.75); q.addColorStop(0, '#5a6a74'); q.addColorStop(1, '#1c2228'); g.fillStyle = q; g.fillRect(x, y, S, S); } g.imageSmoothingQuality = 'high'; g.drawImage(im, x, y, S, S); if (bg && S > 150) { g.fillStyle = '#ffe9b8'; g.font = `600 ${S * 0.05}px Arial`; g.textAlign = 'center'; g.fillText(list[i], x + S / 2, y + S * 0.97); } }
    return c.toDataURL(bg ? 'image/png' : 'image/webp', 0.86);
  }, [list, S, cols, bg, tint, over]);
  const save = (f, u) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); };
  const all = [...await p.evaluate(() => window.names()), ...fs.readdirSync(glbs).filter(f => /^shop_gear_.*\.glb$/.test(f)).map(f => f.slice(0, -4))];
  if (sheetOut) { const list = (argv.length ? argv : all).flatMap(a => a.endsWith('*') ? all.filter(n => n.startsWith(a.slice(0, -1))) : [a]); save(path.resolve(sheetOut), await draw(list, S, Math.min(cols, list.length), true, tint, {})); }
  else {
    // one picture for every look: weapons and jewels by item tier (1-5), armour by its type. key -> the model, bare (no stand)
    const list = [], W = ['sword', 'mace', 'dagger', 'great_weapon', 'wand', 'staff', 'shield', 'tome', 'relic', 'bow', 'thrown', 'lute', 'horn', 'drum'], n = k => k > 1 ? '_' + k : '';
    for (const w of W) for (let k = 1; k <= 5; k++) list.push([`${w}_${k}`, (all.includes('gear_' + w) ? 'gear_' : 'shop_gear_') + w + n(k)]);
    for (const [slot, m] of [['head', 'helm'], ['shoulders', 'shoulders'], ['chest', 'chest'], ['hands', 'hands'], ['waist', 'waist'], ['legs', 'legs'], ['feet', 'boots']]) for (const a of ['cloth', 'leather', 'mail', 'plate']) list.push([`${slot}_${a}`, 'shop_gear_' + m + (a === 'plate' ? '' : '_' + a)]);
    for (const j of ['neck', 'ring', 'trinket']) for (let k = 1; k <= 5; k++) list.push([`${j}_${k}`, 'shop_gear_' + j + n(k)]);
    const COLS = 12, CELL = 128, missing = list.filter(([, m]) => !all.includes(m)); if (missing.length) throw Error('no model for ' + missing.join(' '));
    save(path.join(game, 'assets/gear/gear.webp'), await draw(list.map(l => l[1]), CELL, COLS, false, null, Object.fromEntries(list.map(l => [l[1], { bare: true }]))));
    fs.writeFileSync(path.join(game, 'js/gear-portraits.js'), `// Written by tools/art/gear-portraits.mjs: where each piece of gear is on assets/gear/gear.webp. Do not edit by hand.
// Transparent cells of ${CELL} px, ${COLS} across. A key is <weapon or jewel type>_<item tier 1-5> or <armour slot>_<armour type>.
export const GEAR_SHEET = { src: new URL('../assets/gear/gear.webp', import.meta.url).href, cell: ${CELL}, cols: ${COLS}, rows: ${Math.ceil(list.length / COLS)} };
export const GEAR_CELLS = ${JSON.stringify(Object.fromEntries(list.map((l, i) => [l[0], i]))).replace(/((?:"[^"]+":\d+,){10})/g, '$1\n  ')};
// The cell of an item ({ base, slot, armorType, level }), or -1 when there is no picture for it.
export function gearCell(it) {
  const tier = Math.min(5, Math.max(1, Math.ceil((it?.level || 1) / 5))), slot = String(it?.slot || '').replace(/_\\d$/, '');
  return GEAR_CELLS[it?.armorType ? slot + '_' + it.armorType : (it?.weaponType || it?.base) + '_' + tier] ?? GEAR_CELLS[slot + '_' + tier] ?? -1;
}
// The same as inline CSS for a square of any size, e.g. '<i class="gear-pic" style="' + gearPic(it) + '"></i>'; '' when there is none.
export function gearPic(it) {
  const i = gearCell(it), s = GEAR_SHEET; if (i < 0) return '';
  return \`background:url(\${s.src}) \${(i % s.cols) / (s.cols - 1) * 100}% \${Math.floor(i / s.cols) / (s.rows - 1) * 100}% / \${s.cols * 100}% \${s.rows * 100}% no-repeat\`;
}
`);
    console.log('js/gear-portraits.js', list.length, 'pictures');
  }
} finally { await b.close(); server.close(); }

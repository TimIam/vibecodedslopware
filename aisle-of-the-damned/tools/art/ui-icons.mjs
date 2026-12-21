#!/usr/bin/env node
// Photographs the interface's small pictures (tools/art/ui-icons/*.js) and packs them for js/ui-icons.js.
//   node tools/art/ui-icons.mjs [item ability gear mark]        writes assets/ui/<kind>.webp and js/ui-atlas.js
//   node tools/art/ui-icons.mjs --sheet out.png <kind> [id...]  a contact sheet to look at (each with its 40 px self)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const game = fileURLToPath(new URL('../../', import.meta.url)), root = path.resolve(game, '..'), { chromium } = createRequire(import.meta.url)('playwright-core');
const TY = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TY[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
// cell size, columns, webp quality of each atlas
export const PACK = { item: [128, 12, 0.86], ability: [144, 10, 0.84], gear: [128, 12, 0.86], mark: [96, 12, 0.88] };
try {
  const p = await b.newPage(); p.setDefaultTimeout(600000); p.on('pageerror', e => console.log('PAGE ERROR', String(e.stack || e).slice(0, 600))); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 500)));
  await p.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/tools/art/ui-icons.html`); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const save = (f, u) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(u.split(',')[1], 'base64')); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB'); };
  const all = async k => { const l = await p.evaluate(k => window.ids(k), k); if (k !== 'item') return l; const I = await import('../../js/items.js'); return [...l, ...[...new Set(Object.values(I.MATERIALS).filter(m => /^trade_/.test(m.id) && !/^trade_cooking/.test(m.id)).map(m => m.id.replace(/\d+$/, m.tier)))]]; };
  const at = process.argv.indexOf('--sheet');
  if (at > 0) { const [out, kind, ...ids] = process.argv.slice(at + 1), list = ids.length ? ids : await all(kind), S = list.length > 40 ? 150 : list.length > 12 ? 210 : 340; save(path.resolve(out), await p.evaluate(a => window.sheet(...a), [kind, list, S, Math.min(list.length, S === 150 ? 12 : S === 210 ? 8 : 4), { look: true, S2: 40 }])); }
  else {
    const kinds = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PACK), file = path.join(game, 'js/ui-atlas.js'), cur = fs.existsSync(file) ? (await import('../../js/ui-atlas.js')).ATLAS : {};
    for (const k of kinds) { const [S, cols, q] = PACK[k], list = await all(k); save(path.join(game, `assets/ui/${k}.webp`), await p.evaluate(a => window.sheet(...a), [k, list, S, cols, { q }])); cur[k] = { cell: S, cols, ids: list }; }
    fs.writeFileSync(file, `// Written by tools/art/ui-icons.mjs: which picture sits in which cell of assets/ui/<kind>.webp (row by row).\nexport const ATLAS = {\n${Object.entries(cur).map(([k, a]) => `  ${k}: { cell: ${a.cell}, cols: ${a.cols}, ids: '${a.ids.join(' ')}'.split(' ') },`).join('\n')}\n};\n`);
  }
} finally { await b.close(); server.close(); }

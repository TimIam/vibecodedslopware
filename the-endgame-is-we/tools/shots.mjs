// Pictures of the game in a real browser: node tools/shots.mjs out.jpg "graphics=sugar&with=dust&level=2&t=12" ["…" …]
// (the site must be running: PORT=3191 node tools/dev.mjs; playwright-core comes from wherever NODE_MODULES points)
// Four at a time. PAGE= opens another page than tools/view.html; EVAL= runs something in each and prints it.
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const [out, ...qs] = process.argv.slice(2), PORT = process.env.PORT || 3191, PAGE = process.env.PAGE || 'tools/view.html';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const one = async (q, i) => {
  const p = await b.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/favicon|404/.test(m.text())) console.log(q, m.type(), m.text().slice(0, 700)); });
  p.on('pageerror', e => console.log(q, 'PAGEERR', e.message.slice(0, 500)));
  p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) console.log(q, r.status(), r.url()); });
  await p.goto(`http://localhost:${PORT}/the-endgame-is-we/${PAGE}?${q}`);
  try { await p.waitForFunction('window.READY', null, { timeout: 50000 }); } catch { console.log(q, 'never ready'); }
  if (process.env.EVAL) console.log(q, await p.evaluate(process.env.EVAL));
  if (process.env.WAIT) await p.waitForTimeout(+process.env.WAIT);
  const f = qs.length > 1 ? out.replace(/(\.\w+)$/, `${i + 1}$1`) : out;
  await p.screenshot({ path: f, type: 'jpeg', quality: 82 }); await p.close();
};
let next = 0;
await Promise.all([0, 1, 2, 3].map(async () => { while (next < qs.length) { const i = next++; await one(qs[i], i); } }));
await b.close(); console.log('done', qs.length);

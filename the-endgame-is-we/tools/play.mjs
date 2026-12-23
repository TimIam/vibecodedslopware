// Drives the real page: node tools/play.mjs <out dir> "<query>" step step ...   Steps: wait:ms, shot:name, eval:js,
// key:Code, click:#id, title:seconds (freeze the logo there), until:js
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const [out, q, ...steps] = process.argv.slice(2), PORT = process.env.PORT || 3191;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 772) } });
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/404|GPU stall/.test(m.text())) console.log(m.type(), m.text().slice(0, 600)); }); p.on('pageerror', e => console.log('PAGEERR', e.stack?.slice(0, 500)));
p.on('response', r => { if (r.status() >= 400 && !/favicon|track/.test(r.url())) console.log(r.status(), r.url()); });
await p.goto(`http://localhost:${PORT}/the-endgame-is-we/?${q}`);
await p.waitForFunction('window.READY', null, { timeout: 60000 }).catch(() => console.log('never ready'));
for (const s of steps) {
  const i = s.indexOf(':'), k = s.slice(0, i), v = s.slice(i + 1);
  try {
    if (k === 'wait') await p.waitForTimeout(+v); else if (k === 'shot') await p.screenshot({ path: `${out}/${v}.jpg`, type: 'jpeg', quality: 80 });
    else if (k === 'eval') { const r = await p.evaluate(v); if (r !== undefined) console.log(JSON.stringify(r)); } else if (k === 'key') await p.keyboard.press(v); else if (k === 'click') await p.click(v, { timeout: 5000 });
    else if (k === 'title') { await p.evaluate(`(()=>{const w=window.__we;w.frozen=false;w.title.t=${v};w.draw(0);w.frozen=true})()`); await p.waitForTimeout(80); } else if (k === 'until') await p.waitForFunction(v, null, { timeout: 45000 });
  } catch (e) { console.log('step failed', s, e.message.slice(0, 200)); }
}
await b.close();

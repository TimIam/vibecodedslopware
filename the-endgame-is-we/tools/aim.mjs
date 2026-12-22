// Does the boss point at the mouse? Real mouse, several window sizes and styles: node tools/aim.mjs   (URL= for another site)
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const base = process.env.URL || `http://localhost:${process.env.PORT || 3191}/the-endgame-is-we/`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const [w, h, style, dpr] of [[1280, 720, 'sugar', 1], [1920, 1080, 'dust', 1], [1100, 900, 'sugar', 1.5], [2200, 800, 'dust', 1]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }), p = await c.newPage();
  p.on('pageerror', e => { bad++; console.log('PAGEERR', e.message); });
  await p.goto(`${base}?skip=1&graphics=${style}`); await p.waitForFunction('window.READY', null, { timeout: 90000 });
  await p.evaluate(() => { __we.solo(); });
  await p.waitForFunction(() => __we.G && __we.levelOk, null, { timeout: 90000 });
  for (let i = 0; i < 100 && await p.evaluate(() => __we.anime.on || !!__we.panel); i++) { await p.evaluate(() => __we.anime.on && __we.anime.skip()); await p.waitForTimeout(100); }
  for (const [fx, fy] of [[.2, .3], [.8, .3], [.8, .7], [.2, .7], [.5, .2]]) {
    const at = await p.evaluate(([fx, fy]) => { const r = document.getElementById('view').getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, [fx, fy]);
    await p.mouse.move(at[0] - 9, at[1]); await p.mouse.move(...at); await p.waitForTimeout(900);
    // where the boss points, against where the mouse is, both on the screen
    const o = await p.evaluate(([fx, fy]) => { const k = __we.G.kits[__we.me].boss, R = __we.R, a = R.project(k.x, 0, k.y), f = R.project(k.x + Math.cos(k.face) * 12, 0, k.y + Math.sin(k.face) * 12);
      const d = Math.atan2(f.y - a.y, f.x - a.x) - Math.atan2(fy * 180 - a.y, fx * 320 - a.x); return Math.round(Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI); }, [fx, fy]);
    if (Math.abs(o) > 6) bad++; console.log(`${w}x${h} ${style} mouse at ${fx},${fy}: off by ${o} degrees`);
  }
  await c.close();
}
await b.close(); console.log(bad ? `${bad} WRONG` : 'all good'); process.exit(bad ? 1 : 0);

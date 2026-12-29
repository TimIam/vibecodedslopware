// Is the web shader the same picture as the original? Draws everything in the handbook both ways and compares.
//   wsl -e bash gemstone-inspection/tools/pictures.sh        first: the original, on the processor (writes tools/out)
//   PORT=3391 node gemstone-inspection/tools/check-pictures.mjs     with tools/dev.mjs running on that port
import fs from 'node:fs'; import { chromium } from 'playwright-core';
const out = new URL('./out/', import.meta.url), S = 96, N = 32, recs = [];
for (const f of fs.readdirSync(out).filter(f => f.endsWith('.bin'))) { const b = fs.readFileSync(new URL(f, out)), step = 12 + S * S * 12; for (let i = 0; i < b.length; i += step) recs.push({ head: [0, 4, 8].map(k => b.readInt32LE(i + k)), want: new Float32Array(b.buffer.slice(b.byteOffset + i + 12, b.byteOffset + i + step)) }); }
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=' + (process.argv[2] || 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
await page.goto(`http://localhost:${process.env.PORT || 3391}/gemstone-inspection/tools/picture.html`); await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 45000 });
const failed = await page.evaluate(() => window.failed); if (failed) { console.log(failed); process.exit(1); }
const names = await page.evaluate(() => g.statics().obs.map(o => o.key)); let bad = 0; const rows = [];
for (const { head, want } of recs) {
  const have = new Float32Array((await page.evaluate(([k, s, o, S, N]) => draw(k, s, o, S, N), [...head, S, N])).flat()); let diff = 0, sum = 0, off = 0;
  for (let i = 0; i < want.length; i++) { const d = Math.abs(want[i] - have[i]); diff += d; sum += Math.abs(want[i]); if (d > 0.02 + 0.1 * Math.abs(want[i])) off++; }
  rows.push({ name: names[head[2]] + ' ' + head[0], mean: diff / Math.max(sum, 1), off: off / want.length, light: sum / want.length });
}
rows.sort((a, b) => b.mean - a.mean); for (const r of rows.slice(0, 8)) console.log(r.name.padEnd(28), 'difference', (r.mean * 100).toFixed(2) + '%', 'pixels off', (r.off * 100).toFixed(2) + '%', 'mean light', r.light.toFixed(4));
bad = rows.filter(r => r.mean > 0.03 || !(r.light >= 0)).length; console.log(`pictures: ${rows.length} compared, ${bad} differ`); await browser.close(); process.exit(bad || rows.length < 50 ? 1 : 0);

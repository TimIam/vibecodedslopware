#!/usr/bin/env node
// Runs the smoke bench (smoke-bench.html) and writes its contact sheet and numbers.
//   PORT=3155 node tools/dev.mjs      (from the worktree root)
//   node the-endgame-is-3d/tools/smoke-bench.mjs --port 3155 --out the-endgame-is-3d/docs/sheets
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const port = opt('port', 3155), out = opt('out', '.'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 600 } }); let bad = 0;
page.on('pageerror', e => { bad++; console.error(String(e)); }); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) { bad++; console.error(m.text().slice(0, 600)); } });
await page.goto(`http://localhost:${port}/the-endgame-is-3d/tools/smoke-bench.html`); await page.waitForFunction(() => window.ready, null, { timeout: 20000 });
const R = [];
for (const n of await page.evaluate(() => window.names)) { const r = await page.evaluate(n => window.run(n), n); R.push(r); console.log(n.padEnd(34), 'flicker', r.flicker.toFixed(2) + '%', ' pop ×' + r.pop.toFixed(2), ' overhead', r.ms.toFixed(3), 'ms  close', r.msClose.toFixed(3), 'ms ', r.clouds, 'clouds'); }
const cost = v => v < 0.01 ? 'under 0.01 ms' : v.toFixed(2) + ' ms';
const pick = opt('pick', '');
const html = `<style>body{margin:0;background:#17130f;color:#f3e7cd;font:17px/1.35 "Segoe UI",sans-serif;width:2000px;padding:28px;box-sizing:border-box}h1{font-size:34px;margin:0 0 6px}p{margin:0 0 18px;color:#c9b995}
.r{display:grid;grid-template-columns:300px repeat(5,1fr);gap:10px;margin:0 0 12px;align-items:center;padding:8px;border:2px solid transparent}.r.on{border-color:#ffdc83;background:#2a2118}img{width:100%;display:block}b{font-size:22px;color:#ffdc83;display:block;margin-bottom:6px}.h{color:#c9b995;padding-top:0;padding-bottom:0;margin-bottom:4px}</style>
<h1>Smoke: six ways to draw the same clouds</h1><p>Same burning houses, same simulated smoke. Flicker is how much the picture jitters from frame to frame (lower is smoother); worst jump compares the worst frame with a usual one (1 is perfectly even); cost is with 128 clouds at 1920 × 1080.</p>
<div class="r h"><span></span><span>Start</span><span>¼ second later</span><span>½ second</span><span>¾ second</span><span>Close up, as in third person</span></div>
${R.map(r => `<div class="r ${r.name === pick ? 'on' : ''}"><div><b>${r.name}</b>${r.name === pick ? '<div style="color:#ffdc83">Used in the game</div>' : ''}Flicker ${r.flicker.toFixed(1)}%<br>Worst jump ×${r.pop.toFixed(1)}<br>Cost ${cost(r.ms)}, close up ${cost(r.msClose)}</div>${[...r.pics, r.close].map(s => `<img src="${s}">`).join('')}</div>`).join('')}`;
await page.setViewportSize({ width: 2000, height: 1000 }); await page.setContent(html); await page.screenshot({ path: path.join(out, 'smoke-techniques.png'), fullPage: true });
fs.writeFileSync(path.join(out, 'smoke-techniques.json'), JSON.stringify(R.map(({ pics, close, ...r }) => r), null, 1));
await browser.close(); process.exit(bad ? 1 : 0);

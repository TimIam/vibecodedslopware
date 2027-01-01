#!/usr/bin/env node
// A contact sheet of the heroes' faces, close up and nearly straight on, one row per graphics style: for judging that
// eyebrows cover eyelids, eyelids cover eyes and eyes cover the face (js/faces3d.js).
//
//   PORT=3155 node tools/dev.mjs                       (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/faces.mjs --out <file.png> [--port 3155] [--styles storybook,real] [--cell 200]
//        [--yaw 0.35] [--plain]                        --plain: with the layering switched off (the "before" picture)
//
// Styles run side by side, three at a time. Exit code 1 on a page error or a missing face.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const port = opt('port', process.env.PORT || 3155), out = opt('out', 'faces.png'), cell = +opt('cell', 200), yaw = +opt('yaw', 0.35), plain = args.includes('--plain');
const styles = opt('styles', 'storybook,moonrise,ashen,sugar,storm,choir,dust,brass,real').split(',');
const WHO = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter', 'king'].map(cls => ({ type: 'unit', cls })).concat({ type: 'rider' });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [], rows = {};
async function row(style) {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  page.on('pageerror', e => errors.push(style + ': ' + String(e.message || e).slice(0, 300)));
  page.on('console', m => { if (/shader|program/i.test(m.text()) && m.type() === 'error') errors.push(style + ': ' + m.text().slice(0, 600)); });
  if (plain) await page.route('**/js/faces3d.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'export const faceLayers = parts => parts.map(() => null);' }));
  await page.goto(`http://localhost:${port}/the-endgame-is-3d/?${style === 'real' ? 'look=real' : 'graphics=' + style}`, { timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
  await page.evaluate(() => window.__bh3.assetsReady);
  const r = await page.evaluate(async ([who, n, yaw]) => {
    const { thingPortrait, loadPortraits } = await import('/the-endgame-is-3d/js/portrait3d.js');
    await loadPortraits(who);
    const pics = [], missing = [];
    for (const w of who) {
      const c = Object.assign(document.createElement('canvas'), { width: n, height: n });
      let ok = false;
      for (let t = 0; t < 4 && !ok; t++) ok = await thingPortrait(c, w, { size: n * 2, face: { yaw } }) === true && c.width === n * 2;
      if (!ok) missing.push(w.cls || w.type);
      pics.push(c.toDataURL());
    }
    return { pics, missing };
  }, [WHO, cell, yaw]);
  if (r.missing.length) errors.push(`${style}: no face for ${r.missing}`);
  rows[style] = r.pics;
  await context.close();
}
try {
  const queue = [...styles];
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const s = queue.shift(); try { await row(s); } catch (e) { errors.push(s + ': ' + String(e).slice(0, 400)); } } }));
  const page = await browser.newPage({ viewport: { width: 90 + WHO.length * cell, height: 30 + styles.length * cell } });
  const NAME = { real: 'realism', brass: 'brasswick', ashen: 'ashen crown', storybook: 'remastered' };
  await page.setContent(`<style>body{margin:0;background:#1b1510;color:#ffdc83;font:600 14px system-ui;display:grid;grid-template-columns:90px repeat(${WHO.length},${cell}px);align-items:center;text-align:center}img{display:block;width:${cell}px;height:${cell}px}h6{margin:0;height:30px;line-height:30px;font-size:14px}</style><h6></h6>${WHO.map(w => `<h6>${w.cls || 'horse guy'}</h6>`).join('')}${styles.map(s => `<div>${NAME[s] || s}</div>${(rows[s] || []).map(u => `<img src="${u}">`).join('')}`).join('')}`);
  await page.screenshot({ path: out });
} finally { await browser.close(); }
console.log(JSON.stringify({ out, styles, errors }, null, 1));
process.exit(errors.length ? 1 : 0);

#!/usr/bin/env node
// Close-ups of every face in the game, for judging the eyes: per graphics style, one sheet of the boss's six heads
// and one of every character, critter and add (each a big portrait cropped to its upper half).
//
//   PORT=3155 node tools/dev.mjs                       (from the worktree root, in another terminal)
//   node the-endgame-is-3d/tools/eyes.mjs --out <dir> [--port 3155] [--styles storybook,brass,real] [--cell 420]
//        [--yaw 0.5]                                   how far round the boss heads are turned (radians)
//
// Styles run side by side, three at a time. Exit code 1 on a page error.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const port = opt('port', process.env.PORT || 3155), out = opt('out', '.');
const cell = Number(opt('cell', 420)), yaw = Number(opt('yaw', 0.5));
const list = opt('styles', 'ashen,moonrise,storybook,sugar,storm,choir,dust,brass,real').split(',');
fs.mkdirSync(out, { recursive: true });

const THINGS = ['warrior', 'priest', 'druid', 'rogue', 'berserker', 'paladin', 'mage', 'warlock', 'hunter', 'king'].map(cls => ({ type: 'unit', cls }))
  .concat({ type: 'rider' }, { type: 'horse' }, ['cow', 'pig', 'chicken', 'villager', 'cart', 'city_folk', 'rat'].map(kind => ({ type: 'critter', kind })));
const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const errors = [];
async function sheet(style) {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  page.on('pageerror', e => errors.push(style + ': ' + String(e.message || e).slice(0, 300)));
  await page.goto(`http://localhost:${port}/the-endgame-is-3d/?${style === 'real' ? 'look=real' : 'graphics=' + style}`, { timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 60000 });
  await page.evaluate(() => window.__bh3.assetsReady);
  const pics = await page.evaluate(async ([things, n, yaw]) => {
    const { bossPortrait } = await import('/the-endgame-is-3d/js/boss3d.js');
    const { thingPortrait, loadPortraits } = await import('/the-endgame-is-3d/js/portrait3d.js');
    const make = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const board = (k, cols) => { const c = make(cols * n, Math.ceil(k / cols) * n), x = c.getContext('2d'); x.fillStyle = '#6f7f63'; x.fillRect(0, 0, c.width, c.height); return [c, x]; };
    const [A, a] = board(6, 3);
    for (let head = 0; head < 6; head++) {
      const c = make(n * 2);
      bossPortrait(c, { head, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0, fur: null, cow: false }, yaw + Math.PI / 2 - 1.05, { bust: true, frozen: true, clip: 'idle' });
      a.drawImage(c, n * 0.4, n * 0.4, n * 1.2, n * 1.2, (head % 3) * n, Math.floor(head / 3) * n, n, n);
    }
    await loadPortraits(things);
    const [Bc, b] = board(things.length, 5);
    for (let i = 0; i < things.length; i++) {
      const c = make(8);
      for (let t = 0; t < 4 && await thingPortrait(c, things[i], { size: n * 2 }) !== true; t++);
      // (the subject's own box, then its upper half)
      const W = c.width, d = c.getContext('2d').getImageData(0, 0, W, W).data, bg = [d[0], d[1], d[2]];
      let x0 = W, x1 = 0, y0 = W, y1 = 0;
      for (let y = 0; y < W; y += 2) for (let x = 0; x < W; x += 2) { const j = (y * W + x) * 4; if (d[j + 3] > 200 && Math.abs(d[j] - bg[0]) + Math.abs(d[j + 1] - bg[1]) + Math.abs(d[j + 2] - bg[2]) > 90) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
      const s = Math.max(60, (y1 - y0) * 0.62), animal = !['unit', 'rider'].includes(things[i].type) && !['villager', 'city_folk'].includes(things[i].kind);
      const cx = animal ? x1 - s * 0.45 : (x0 + x1) / 2;
      b.drawImage(c, cx - s / 2, y0 - s * 0.03, s, s, (i % 5) * n, Math.floor(i / 5) * n, n, n);
    }
    return [A.toDataURL(), Bc.toDataURL()];
  }, [THINGS, cell, yaw]);
  ['boss', 'cast'].forEach((name, i) => fs.writeFileSync(path.join(out, `${style}-${name}.png`), Buffer.from(pics[i].split(',')[1], 'base64')));
  await context.close();
}
try {
  const queue = [...list];
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const s = queue.shift(); try { await sheet(s); } catch (e) { errors.push(s + ': ' + String(e).slice(0, 400)); } } }));
} finally { await browser.close(); }
console.log(JSON.stringify({ styles: list, errors }, null, 1));
process.exit(errors.length ? 1 : 0);

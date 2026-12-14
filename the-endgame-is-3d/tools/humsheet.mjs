#!/usr/bin/env node
// Every page of the Humanstiary (the book of humans, creatures and buildings), as the player sees it: opens the real
// panel from the title, waits for each page's 3D portraits, saves a PNG a page and prints what was painted.
//
//   node the-endgame-is-3d/tools/humsheet.mjs --out <dir> [--look real] [--gpu] [--port 3142] [--w 1280 --h 720] [--zoom 2]
//
// --zoom n: device pixels per CSS px (2 shows the 72 px frames at 144). The report lists, per page, how many
// frames there are, how many got a 3D picture (painted + kept) and how many stayed the 2D sketch; "errors" must
// be empty and "sketches" 0 for the book to be whole. See docs/humanstiary.md.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const port = opt('port', process.env.PORT || 3142), out = opt('out', '.');
const W = Number(opt('w', 1280)), H = Number(opt('h', 720)), zoom = Number(opt('zoom', 2));
const look = opt('look', null), gpu = opt('gpu', false);
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true,
  args: gpu ? ['--use-gl=angle', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio'] });
const report = { look: look || 'toon', pages: [], errors: [] };
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: zoom })).newPage();
  page.on('pageerror', e => report.errors.push(String(e.message || e).slice(0, 400)));
  page.on('console', m => { if (/GPU stall|willReadFrequently/.test(m.text())) return; if (m.type() === 'error' || m.type() === 'warning') report.errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
  await page.goto(`http://localhost:${port}/the-endgame-is-3d/${look ? '?look=' + look : ''}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__bh3?.booted, null, { timeout: 30000 });
  await page.evaluate(() => window.__bh3.assetsReady);
  await page.evaluate(() => document.getElementById('openHumanstiary').click());
  // a page is done when the hook has nothing waiting and is not painting (and it has had a moment to start)
  const settle = async () => {
    await page.waitForTimeout(400);
    await page.waitForFunction(() => { const s = window.__hum3d; return s && !s.busy && !s.waiting; }, null, { timeout: 90000 }).catch(() => report.errors.push('a page did not settle in 90 s'));
    await page.waitForTimeout(250);
  };
  for (let n = 0; n < 60; n++) {
    await settle();
    const info = await page.evaluate(() => {
      const s = window.__hum3d || {}, frames = [...document.querySelectorAll('#humBody .hum canvas')];
      return { label: document.getElementById('humPage')?.textContent || '', frames: frames.length, in3d: frames.filter(c => c.classList.contains('hum3d')).length,
        specs: (s.specs || []).map(q => q.type + (q.cls ? ':' + q.cls : q.kind ? ':' + q.kind : q.other ? ':other' : '')),
        sketched: frames.map((c, i) => c.classList.contains('hum3d') ? null : i).filter(i => i != null),
        last: document.getElementById('humNext')?.getAttribute('aria-disabled') === 'true' || document.getElementById('humNext')?.disabled === true };
    });
    const file = `hum-${String(n + 1).padStart(2, '0')}.png`;
    await (await page.$('#panelCard')).screenshot({ path: path.join(out, file) });
    report.pages.push({ file, label: info.label, frames: info.frames, in3d: info.in3d, sketches: info.sketched.map(i => info.specs[i] || '#' + i) });
    if (info.last) break;
    await page.evaluate(() => document.getElementById('humNext').click());
  }
} finally { await browser.close(); }
report.frames = report.pages.reduce((a, p) => a + p.frames, 0);
report.sketches = report.pages.reduce((a, p) => a + p.sketches.length, 0);
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
process.exit(report.errors.length ? 1 : 0);

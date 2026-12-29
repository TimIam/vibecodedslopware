#!/usr/bin/env node
// One still sheet of a siege gear piece: node tools/siege-gear-shot.mjs <id> <out.png>   (needs PORT=3177 node ../tools/dev.mjs)
import { chromium } from 'playwright-core';
const [id, out] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1476, height: 1110 } }); let bad = 0;
p.on('pageerror', e => { bad = 1; console.log('PAGE ERROR', String(e.stack || e).slice(0, 700)); }); p.on('console', m => { if (m.type() === 'error') console.log('console:', m.text().slice(0, 500)); });
await p.goto(`http://localhost:${process.env.PORT || 3177}/aisle-of-the-damned/tools/siege-gear.html${id === 'all' ? '' : '?sheet=' + id}`);
await p.waitForFunction(() => window.__done, null, { timeout: 60000 }).catch(e => { bad = 1; console.log(e.message); });
if (id === 'all') await p.waitForTimeout(4000);
await p.screenshot({ path: out, fullPage: true }); await b.close(); process.exit(bad);

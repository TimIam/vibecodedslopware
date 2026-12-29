// Downloads the offline copy as a player would, opens it from disk with the network off, and plays a little.
//   PORT=3391 node tools/dev.mjs   then   node gemstone-inspection/tools/offline-check.mjs [http://localhost:3391] [folder for pictures]
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const base = process.argv[2] || 'http://localhost:3391', to = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), 'gem-')); let bad = 0; fs.mkdirSync(to, { recursive: true });
const check = (ok, what, got = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', what, got); };
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=' + (process.env.ANGLE || 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist'] });
const web = await (await browser.newContext({ acceptDownloads: true })).newPage(); await web.goto(base + '/gemstone-inspection/'); await web.locator('#lists button').first().waitFor();
await web.evaluate(() => { const k = 'gemstone-inspection', s = JSON.parse(localStorage.getItem(k)); s[0] = 5; s[4] = 77; localStorage.setItem(k, JSON.stringify(s)); }); await web.reload();
const [got] = await Promise.all([web.waitForEvent('download', { timeout: 60000 }), web.getByRole('button', { name: 'Download to play offline' }).click()]), file = path.join(to, got.suggestedFilename()); await got.saveAs(file);
check(/\.html$/.test(file), 'one file', (fs.statSync(file).size / 1e6).toFixed(1) + ' MB');
const ctx = await browser.newContext({ offline: true, viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), errors = [], asked = [];
page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text())); page.on('request', r => !/^(file|data|blob):/.test(r.url()) && asked.push(r.url()));
await page.goto(pathToFileURL(file).href); await page.locator('#lists button').first().waitFor({ timeout: 20000 });
check(/Points 77\./.test(await page.locator('#lists').innerText()), 'progress came along'); check(await page.getByText('Your offline copy').isVisible(), 'says that it is the offline copy');
await page.waitForTimeout(8000); await page.screenshot({ path: path.join(to, 'offline-title.png') });
await page.locator('#lists button', { hasText: '2. Early lab-grown' }).click(); await page.getByRole('button', { name: 'Immersion cell', exact: true }).click(); await page.keyboard.press('4'); await page.waitForTimeout(5000);
check(await page.locator('#wait').isHidden(), 'the microscope draws'); await page.screenshot({ path: path.join(to, 'offline-bench.png') });
await page.getByRole('button', { name: /Back|Leave|start/ }).first().click().catch(() => {}); await page.reload(); await page.locator('#lists').getByRole('button', { name: 'Handbook' }).click(); await page.locator('#page img').first().waitFor();
const pics = await page.evaluate(async () => { const l = [...document.querySelectorAll('#page img')]; l.forEach(i => { i.loading = 'eager'; }); await Promise.all(l.map(i => i.decode().catch(() => 0))); return [l.length, l.filter(i => i.naturalWidth).length]; });
check(pics[0] > 10 && pics[0] === pics[1], 'every handbook picture shows', pics.join(' of ')); await page.screenshot({ path: path.join(to, 'offline-book.png') });
check(!asked.length, 'asks nothing of the internet', asked.join(' ')); check(!errors.length, 'no errors', errors.join(' | ')); await browser.close(); console.log(bad ? bad + ' failed' : 'offline copy works'); process.exit(bad ? 1 : 0);

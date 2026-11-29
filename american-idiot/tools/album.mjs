// Plays the whole album headless in Chrome: every cinema tapped through, every stage played by
// its bot, start to credits. Prints each step with its [win, score] results and any errors.
//   node american-idiot/tools/album.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(`http://127.0.0.1:${server.address().port}/american-idiot/?seq=0`);
await page.waitForFunction(() => window.__ai && __ai.scene() !== '', null, { timeout: 15000 });
await page.evaluate(() => import('/american-idiot/tools/album.js'));
const log = await page.evaluate(() => __albumRun());
for (const s of log.steps) console.log(String(s.at).padStart(7), s.name.padEnd(22), s.results ? JSON.stringify(s.results) : '');
console.log('done:', log.done, ' wall ms:', log.ms, ' errors:', JSON.stringify(log.errors.concat(errors)));
await browser.close(); server.close();
process.exit(log.done && !log.errors.length && !errors.length ? 0 : 1);

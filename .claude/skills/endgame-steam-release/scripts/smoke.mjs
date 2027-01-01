// Plays the staged desktop app in every look, with a throwaway save folder, and saves a screenshot of each.
//   node smoke.mjs <repo checkout> <screenshot folder> [paid|free] [look,look,...]
// Run `npm ci`, `node node_modules/electron/install.js` and `node stage.mjs` in the-endgame-is-me-desktop first.
// A full round takes about 15 s a look, so split the looks over two or three runs at once.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [repo, shots, mode = 'paid', looks] = process.argv.slice(2);
// playwright-core lives in the main checkout's node_modules, which a worktree does not have
const main = path.dirname(execFileSync('git', ['-C', repo, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim());
const { _electron } = createRequire(path.join(main, 'package.json'))('playwright-core');
const desktop = path.resolve(repo, 'the-endgame-is-me-desktop');
const saves = fs.mkdtempSync(path.join(os.tmpdir(), 'endgame-smoke-'));
fs.writeFileSync(path.join(saves, 'window.json'), JSON.stringify({ fullscreen: false, w: 1280, h: 760 }));
fs.mkdirSync(shots, { recursive: true });

const env = { ...process.env };
for (const k of ['SteamGameId', 'SteamAppId', 'ELECTRON_RUN_AS_NODE']) delete env[k];   // never touch real Steam
const exe = path.join(desktop, 'node_modules/electron/dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
const app = await _electron.launch({ executablePath: exe, args: [desktop, '--user-data-dir=' + saves, ...(mode === 'free' ? ['--no-3d'] : [])], env });
let bad = 0;
try {
  const used = await app.evaluate(({ app }) => app.getPath('userData'));
  if (path.resolve(used) !== path.resolve(saves)) throw new Error('not using the throwaway saves: ' + used);   // would be the player's own
  const page = await app.firstWindow(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.waitForSelector('#titleMenu', { state: 'visible', timeout: 40000 });
  await page.waitForSelector('#graphics [data-graphics]', { state: 'attached', timeout: 20000 });
  const cards = await page.evaluate(() => [...document.querySelectorAll('#graphics [data-graphics]')].map(b => ({ id: b.dataset.graphics, locked: !!b.getAttribute('aria-disabled') })));
  console.log(mode, 'looks:', cards.map(c => c.id + (c.locked ? ' (locked)' : '')).join(', '));
  for (const look of looks ? looks.split(',') : cards.filter(c => !c.locked && c.id !== 'pixel').map(c => c.id)) {
    await page.goto('app://game/the-endgame-is-3d/?graphics=' + look);
    await page.waitForTimeout(4500);
    const fresh = () => page.evaluate(() => document.querySelector('#titleMenu [data-go=new]').click());
    await fresh();
    await page.waitForTimeout(1200);
    if (await page.evaluate(() => { const b = document.querySelector('#titleMenu [data-go=new]'); return !!b.offsetParent && /replace/i.test(b.textContent); })) await fresh();   // "Replace save?"
    await page.keyboard.down('d');
    await page.waitForTimeout(7000);
    await page.screenshot({ path: path.join(shots, `${mode}-${look}.png`) });
    await page.keyboard.up('d');
    const playing = await page.evaluate(() => !document.querySelector('#titleMenu').offsetParent);
    const found = errors.splice(0);
    if (!playing || found.length) bad++;
    console.log(mode, look, playing ? 'playing' : 'STILL ON THE TITLE', found.length ? found.slice(0, 5) : 'no errors');
  }
} finally { await app.close(); fs.rmSync(saves, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);

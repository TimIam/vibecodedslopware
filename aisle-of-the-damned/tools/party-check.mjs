#!/usr/bin/env node
// The group with computer companions, offline, with real keys and clicks: E at the Guild Hall, a full group, one removed,
// into the Root Cellar and back out to the field.   node tools/party-check.mjs [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] });
let bad = 0; const errors = [], check = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); };
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } }); page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
const st = () => page.evaluate(() => { const G = window.__ad.G; return { mode: G.mode, party: G.party.map(p => p.id), allies: G.world?.ents.filter(e => e.kind === 'ally').map(e => e.partyId), frames: document.querySelectorAll('#party .frame').length }; });
const shot = async n => shots && page.screenshot({ path: path.join(shots, n + '.png') });
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/aisle-of-the-damned/?offline&gfx=soft&seed=5&nointro=1`);
  await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
  await page.evaluate(async () => { const A = window.__ad; await A.newChar({ name: 'Cleaver', cls: 'butcher', race: 'tuskling', ruleset: 'pve' }); A.closeModals(); A.setLevel(6); A.heal(); });
  await page.keyboard.press('u'); check(await page.isVisible('#panel-party'), 'U opens the window'); check((await page.locator('#partyboard tr:has([data-inv])').allInnerTexts()).every(t => / L\d+/.test(t)), 'the companions show their level'); await page.click('[data-inv="f1"]'); await page.waitForTimeout(700);
  let s = await st(); check(s.mode === 'field' && s.allies.join() === 'f1' && s.frames === 1, 'a companion joins in the field, with a frame: ' + JSON.stringify(s)); await shot('field');
  await page.click('[data-rm="f1"]'); await page.waitForTimeout(500); s = await st(); check(!s.allies.length && !s.frames && s.party.length === 1, 'and goes when removed'); await page.keyboard.press('Escape');
  const go = async id => { await page.evaluate(i => { const A = window.__ad, G = A.G, t = G.interactables().find(t => t.id === i); G.hero.x = t.x; G.hero.z = t.z; }, id); await page.waitForTimeout(500); await page.keyboard.press('e'); };
  await page.evaluate(() => { window.__ad.teleport('town'); window.__ad.closeModals(); }); await page.waitForFunction(() => window.__ad.G.mode === 'town'); await page.waitForTimeout(800);
  await go('guild'); await page.waitForTimeout(400); check(await page.isVisible('#panel-party'), 'E at the Guild Hall opens it');
  while (await page.locator('[data-inv]:not([disabled])').count()) await page.locator('[data-inv]:not([disabled])').first().click();
  s = await st(); check(s.party.length === 6, 'a full group of six'); await page.locator('[data-rm]').first().click(); check((await st()).party.length === 5, 'one removed'); await shot('guild'); await page.keyboard.press('Escape');
  await go('cellar'); await page.waitForFunction(() => window.__ad.G.mode === 'dungeon'); await page.waitForTimeout(1500);
  s = await st(); check(s.allies.length === 4 && s.frames === 4, 'four companions come into the dungeon, four frames'); await shot('dungeon');
  await page.fill('#chatin', '/w Bob hi'); await page.press('#chatin', 'Enter'); await page.waitForTimeout(300);
  check(await page.evaluate(() => window.__ad.G.log.slice(-1)[0].msg.includes('offline')), 'a whisper offline says why it cannot be sent');
} catch (e) { bad++; console.log('  FAIL ' + e.message.split('\n').slice(0, 3).join(' ')); }
check(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | ')); await browser.close(); server.close(); console.log(bad ? 'party check: FAILED' : 'party check ok'); process.exit(bad ? 1 : 0);

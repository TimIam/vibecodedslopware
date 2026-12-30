#!/usr/bin/env node
// The resurrection button in the real game: not there at level 9, at 10 to the right of the quick items (or beside the skills when
// those have a row of their own), in the picture on every screen; Slow Cooker on key 4; the plan's tab and the
// companions' levels in the social window.      node tools/raise-bar-check.mjs [--shots <dir>]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url)), args = process.argv.slice(2), shots = args.includes('--shots') ? path.resolve(args[args.indexOf('--shots') + 1]) : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
let chromium; for (const t of [root, path.resolve(root, '..', '..', '..')]) { try { ({ chromium } = createRequire(path.join(t, 'package.json'))('playwright-core')); break; } catch { } }
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith(path.sep)) f += 'index.html'; if (!f.startsWith(root) || !types[path.extname(f)] || !fs.existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { 'content-type': types[path.extname(f)] }); fs.createReadStream(f).pipe(r); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port, errors = []; let bad = 0; const check = (c, t) => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + t); };
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [process.platform === 'darwin' ? '--use-angle=metal' : '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
async function open(name, cls, { online = null, ...opts } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, serviceWorkers: 'block', ...opts }); await ctx.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' })); if (online) await online.install(ctx, origin);
  const page = await ctx.newPage(); page.setDefaultTimeout(60000); page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await page.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${online ? '' : '&offline'}`, { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await page.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); if (!o.online) A.setLevel(20); window.__up = setInterval(() => { const h = A.G.hero; if (h?.alive) h.hp = h.maxHp; }, 100); }, { name, cls, online: !!online });
  return page;
}
const shot = async (p, n, clip) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png'), ...(clip ? { clip } : {}) }); };
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.waitForFunction(f, arg, { timeout: ms, polling: 60 }); } catch { r = false; } check(r, what); return r; };
const SIZES = [['wide', 1600, 900], ['laptop', 1280, 720], ['small', 1024, 700], ['tablet', 820, 1180], ['phone', 390, 844], ['flat', 844, 390]];
const look = p => p.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e || !e.offsetWidth) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; }; return { skills: r('#skillbar'), items: r('#itembar'), raise: r('#raisebar'), ids: [...document.querySelectorAll('#raisebar .slot')].map(s => s.dataset.skill), n: document.querySelectorAll('#skillbar .slot').length, key: document.querySelector('#raisebar .slot')?.innerText.trim(), w: innerWidth, h: innerHeight, stack: document.querySelector('#actionbar').classList.contains('stack') }; });
for (const [cls, id, many] of [['mender', 'Second Shift', 6], ['greeter', 'Welcome Back', 7]]) {
  console.log(cls); const p = await open('Oona' + cls.slice(0, 2), cls);
  await p.evaluate(() => window.__ad.setLevel(9)); await p.waitForTimeout(700); let s = await look(p); check(!s.raise && s.ids.length === 0, 'level 9: no button'); await shot(p, cls + '-9');
  await p.evaluate(() => window.__ad.setLevel(10));
  for (const [name, w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(900); s = await look(p); const before = s.items;
    check(s.ids.join() === id && s.n === many && /Y/.test(s.key), `${name}: ${s.n} skills and ${s.ids} on ${s.key}`);
    check(s.raise && s.raise.l >= before.r - 1 && s.raise.l - before.r < 26 && Math.abs((s.raise.t + s.raise.b - before.t - before.b) / 2) < 8 && s.items.l >= 0 && s.raise.r <= s.w && s.raise.b <= s.h && s.skills.l >= 0, `${name}: at the right end, in the picture: ${JSON.stringify([s.stack, before.r, s.raise, s.w].flat())}`); await shot(p, cls + '-' + name);
  }
  await p.setViewportSize({ width: 1280, height: 760 });
  if (cls === 'mender') {
    const r = await p.evaluate(async () => { const G = window.__ad.G, h = G.hero; h.hp = Math.round(h.maxHp * 0.4); h.res.cur = h.res.max; G.target = null; return { hp: h.hp, max: h.maxHp }; });
    await p.keyboard.press('4'); await until(p, () => window.__ad.G.hero.auras.some(a => a.key === 'slow_cooker'), null, 'key 4: Slow Cooker is on the healer'); await p.waitForTimeout(400); await shot(p, 'cooker');
    await until(p, hp => window.__ad.G.hero.hp > hp + 30, r.hp, 'and heals by and by');
    await p.keyboard.press('u'); await p.waitForTimeout(500); check((await p.locator('#partyboard tr:has([data-inv])').allInnerTexts()).every(t => /L10/.test(t)), 'the companions show their level'); await shot(p, 'social-group');
    await p.click('[data-inv="f2"]'); await p.click('#partyboard [data-tab="plan"]'); await p.waitForTimeout(500); check(await p.locator('#partyboard .planopts button').count() > 0, 'the plan has a tab');
    const bar = p.locator('#partyboard [data-nerve]'), box = await bar.boundingBox(); await p.mouse.click(box.x + box.width - 6, box.y + box.height / 2); await p.waitForTimeout(400);
    check(/Reckless/.test(await p.locator('.nervetext').innerText()) && await bar.inputValue() === '4', 'the bar goes to reckless'); check(await p.evaluate(() => document.activeElement === document.body), 'and the keyboard stays with the game'); await shot(p, 'social-plan');
  }
  await p.context().close();
}
for (const e of errors) { bad++; console.log('  ERROR ' + e); }
console.log(bad ? `raise bar: ${bad} wrong` : 'raise bar: all ok'); await browser.close(); server.close(); process.exit(bad ? 1 : 0);

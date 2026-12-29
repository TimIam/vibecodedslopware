#!/usr/bin/env node
// Waypoints in the real game (js/waypoints.js): two players in one group with both maps and both minimaps, and a phone, where a
// tap sets one and a drag or two fingers do not.
//   node tools/waypoints-check.mjs [--shots <dir>] [--only two|phone]      about half a minute each; both at once are fine
//   "two" needs a Postgres: @electric-sql/pglite, or AOTD_PGLITE=<its folder> (tools/multiplayer-local.mjs)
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
  const page = await ctx.newPage(); page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(name + ': ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await page.goto(`${origin}/aisle-of-the-damned/?gfx=soft&seed=5&nointro=1${online ? '' : '&offline'}`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 90000 });
  await page.evaluate(async o => { const A = window.__ad; await A.newChar({ name: o.name, cls: o.cls, race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); if (!o.online) A.setLevel(20); window.__up = setInterval(() => { const h = A.G.hero; if (h?.alive) h.hp = h.maxHp; }, 100); }, { name, cls, online: !!online });
  return page;
}
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, n + '.png') }); };
const until = async (p, f, arg, what, ms = 9000) => { let r = true; try { await p.waitForFunction(f, arg, { timeout: ms, polling: 100 }); } catch { r = false; } check(r, what); return r; };
const list = p => p.evaluate(() => window.__ad.G.waypoints.list().map(w => `${w.name} ${Math.round(w.x)},${Math.round(w.z)}`).sort().join(' | '));
const chart = async p => { const b = await p.locator('#localmap canvas').boundingBox(); return (x, y) => [b.x + b.width * x / 740, b.y + b.height * y / 450]; };      // the chart is 740 by 450, you in the middle at 370, 213
const openMap = async p => { await p.click('#compass'); await p.waitForSelector('#localmap:not(.hidden) canvas'); await p.waitForTimeout(300); };
/** Is there this colour round here on the chart (map) or the minimap (mini)? */
const painted = (p, sel, hex) => p.evaluate(([sel, hex]) => { const c = document.querySelector(sel), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = parseInt(hex.slice(1), 16), rgb = [n >> 16, n >> 8 & 255, n & 255]; let k = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - rgb[0]) + Math.abs(d[i + 1] - rgb[1]) + Math.abs(d[i + 2] - rgb[2]) < 12) k++; return k; }, [sel, hex]);
const MAP = '#localmap canvas', MINI = '#compass';
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null, part = n => !only || only === n;
try {
  if (part('two')) {
    console.log('two players');
    const sim = await (await import('./multiplayer-local.mjs')).start(), [A, B] = await Promise.all([open('Ann Lee', 'bouncer', { online: sim }), open('Bob', 'mender', { online: sim })]);
    for (const q of [A, B]) await until(q, () => window.__ad.G.social?.loaded, null, 'the social list is there', 15000);
    await openMap(A); let at = await chart(A); await A.mouse.click(...at(450, 170)); check(await A.evaluate(() => window.__ad.G.waypoints.count) === 1, 'alone: a click sets one'); const alone = await list(A);
    const bob = await B.evaluate(() => window.__ad.net.selfId()); await A.evaluate(id => window.__ad.G.social.invite({ id, name: 'Bob' }), bob); await until(B, () => !!document.querySelector('#invites .inv button[data-yes]'), null, 'an invite'); await B.click('#invites .inv button[data-yes]');
    for (const q of [A, B]) await until(q, () => !!window.__ad.G.social.channel && window.__ad.G.social.members().length === 1, null, 'in the group', 12000);
    await until(B, () => window.__ad.G.waypoints.list().length === 1, null, 'Bob gets the one from before the group'); check(await list(B) === alone, 'at the same spot: ' + alone);
    await openMap(B); at = await chart(B); await B.mouse.click(...at(390, 160)); await until(A, () => window.__ad.G.waypoints.list().length === 2, null, "Ann sees Bob's"); check(await list(A) === await list(B), 'both lists are the same: ' + await list(A));
    check(await A.evaluate(() => window.__ad.G.log.some(l => l.msg === 'Bob set a waypoint on your map.')), 'and a line says so');
    const colors = await A.evaluate(() => window.__ad.G.waypoints.list().map(w => w.color)); await A.waitForTimeout(600);
    for (const [n, q] of [['Ann', A], ['Bob', B]]) for (const c of colors) { check(await painted(q, MAP, c) > 150, `${n}'s local map shows ${c}`); check(await painted(q, MINI, c) > 40, `${n}'s minimap shows ${c}`); }
    await shot(A, 'two-ann'); await shot(B, 'two-bob');
    // one's own is dragged; a click on somebody else's changes nothing
    const pinOf = (q, mine) => q.evaluate(mine => { const G = window.__ad.G, w = G.waypoints.list().find(w => w.mine === mine); return [370 + (w.x - G.hero.x) * 2.9, 213 + (w.z - G.hero.z) * 2.9 - 13]; }, mine);
    let [x, y] = await pinOf(B, true); await B.mouse.move(...at(x, y)); await B.mouse.down(); await B.mouse.move(...at(x - 60, y + 90), { steps: 5 }); await B.mouse.up(); await A.waitForTimeout(1500); check(await list(A) === await list(B) && await B.evaluate(() => window.__ad.G.waypoints.count) === 1, 'dragged: moved for both: ' + await list(A));
    [x, y] = await pinOf(B, false); const was = await list(B); await B.mouse.click(...at(x, y)); await B.waitForTimeout(400); check(await list(B) === was, "a click on Ann's leaves it alone");
    // into the mist, and far away: at the edge of the chart
    const seen = await A.evaluate(() => window.__ad.G.survey.count); await A.evaluate(() => window.__ad.G.waypoints.add(480, -300)); await until(B, () => window.__ad.G.waypoints.list().length === 3, null, 'one far off in the mist'); check(await A.evaluate(() => window.__ad.G.survey.count) === seen, 'lifts none of it'); await B.waitForTimeout(400); await shot(B, 'far-bob');
    // Bob reloads
    await B.reload({ waitUntil: 'domcontentloaded' }); await B.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 }); const again = await B.evaluate(async () => { const A = window.__ad; if (A.G.mode === 'title') await A.newChar({ name: 'Bob', cls: 'mender', race: 'hearthfolk', ruleset: 'pve' }); A.closeModals(); return A.net.selfId(); });
    if (again === bob) await until(B, () => window.__ad.G.waypoints.list().length === 3, null, 'after a reload Bob has all three again', 15000); else console.log('  --   the stand-in server gave Bob another name after the reload');
    // the other zone: the world map
    await B.evaluate(() => window.__ad.G.enter('town')); await B.waitForTimeout(1200); check(await list(B) === '', 'not in town'); check(await B.evaluate(() => window.__ad.G.waypoints.elsewhere()[0]?.zone) === await A.evaluate(() => window.__ad.G.zoneId), 'but known to be elsewhere');
    await B.keyboard.press('m'); await B.waitForTimeout(600); await B.click('#show-world'); await B.waitForTimeout(800); await shot(B, 'world-bob');
    await A.click('[data-view="clear"]'); await until(B, () => !window.__ad.G.waypoints.elsewhere().some(e => e.names.includes('Ann Lee')), null, "Ann clears hers: gone for Bob"); await A.evaluate(() => window.__ad.G.waypoints.add(90, 90)); await until(B, () => window.__ad.G.waypoints.elsewhere().some(e => e.names.includes('Ann Lee')), null, 'one more');
    await A.evaluate(() => window.__ad.G.social.leave()); await until(B, () => !window.__ad.G.waypoints.elsewhere().some(e => e.names.includes('Ann Lee')), null, "Ann leaves: hers go for Bob", 15000); check(await A.evaluate(() => window.__ad.G.waypoints.list().every(w => w.mine) && window.__ad.G.waypoints.count === 1), 'and stay for her');
  }
  if (part('phone')) for (const [n, vp] of [['upright', { width: 390, height: 844 }], ['sideways', { width: 844, height: 390 }]]) {
    console.log('phone, ' + n); const f = await open('Thumb', 'butcher', { viewport: vp, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await f.waitForTimeout(500); await f.tap('#compass'); await f.waitForTimeout(600);
    const at = await chart(f), cdp = await f.context().newCDPSession(f), T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) }), count = () => f.evaluate(() => window.__ad.G.waypoints.count);
    const add = ([x, y], dx, dy) => [x + dx, y + dy], P = at(480, 150), Q = at(250, 250);
    await T('touchStart', P); for (let i = 1; i < 6; i++) await T('touchMove', add(P, -12 * i, 3 * i)); await T('touchEnd'); check(await count() === 0, n + ': a drag sets none');
    await T('touchStart', P); await T('touchStart', P, Q); for (let i = 1; i < 6; i++) await T('touchMove', add(P, 5 * i, 0), add(Q, -5 * i, 0)); await T('touchEnd', add(P, 25, 0)); await T('touchEnd'); check(await count() === 0, n + ': two fingers zoom and set none');
    await f.tap('[data-view="in"]'); check(await count() === 0, n + ': nor does the zoom button'); await f.tap('[data-view="home"]'); await f.waitForTimeout(200);
    await T('touchStart', P); await T('touchMove', add(P, 3, -2)); await T('touchEnd'); await f.waitForTimeout(600); check(await count() === 1, n + ': a tap with a shaky finger sets one'); await shot(f, 'phone-' + n);
    await f.touchscreen.tap(...add(P, 0, -4)); await f.waitForTimeout(200); check(await count() === 0, n + ': a tap on it takes it away'); await f.context().close();
  }
} catch (e) { bad++; console.log('  FAIL ' + e.stack.split('\n').slice(0, 4).join(' ')); }
check(!errors.length, 'no page errors ' + errors.slice(0, 3).join(' | ')); await browser.close(); server.close(); console.log(bad ? `waypoints check: ${bad} FAILED` : 'waypoints check ok'); process.exit(bad ? 1 : 0);

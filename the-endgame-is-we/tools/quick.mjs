// Two strangers in the same graphics style meet through the queue, a third is refused, they shop and go on to level two,
// and the secret way down works for both:  node tools/quick.mjs <out dir> [style]
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const [out, st = 'storybook'] = process.argv.slice(2), base = process.env.BASE || `http://localhost:${process.env.PORT || 3191}`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
let bad = 0; const ok = (c, s) => { console.log(c ? 'ok  ' : 'FAIL', s); if (!c) bad++; };
const open = async () => { const c = await b.newContext({ viewport: { width: 900, height: 558 } }), p = await c.newPage(); p.on('pageerror', e => ok(false, e.stack?.slice(0, 300))); await p.goto(`${base}/the-endgame-is-we/?skip=1&graphics=${st}`); await p.waitForFunction('window.READY', null, { timeout: 60000 }); return p; };
const [p, g] = await Promise.all([open(), open()]), P = [p, g];
const both = async (js, what, ms = 15000) => { const r = await Promise.all(P.map(x => x.waitForFunction(js, null, { timeout: ms }).then(() => true, () => false))); ok(!r.includes(false), what); if (r.includes(false)) { for (const x of P) console.log(JSON.stringify(await x.evaluate('({mode:__we.mode,panel:__we.panel,hold:__we.G&&__we.G.hold,n:__we.G&&__we.G.map.n,ready:__we.G&&__we.G.ready,note:document.querySelector("#lobbyNote").textContent})'))); await b.close(); process.exit(1); } };
await Promise.all(P.map(x => x.click('#quick'))); await both('window.__we.peer', 'strangers met', 25000);
const code = await p.evaluate('__we.room.code'), t = await open(); await t.click('#join'); await t.fill('#code', code); await t.press('#code', 'Enter');
await t.waitForFunction('/already has two/.test(document.querySelector("#joinErr").textContent)', null, { timeout: 15000 }).then(() => ok(true, 'a third is refused'), () => ok(false, 'a third got in')); await t.context().close(); ok(await p.evaluate('!!__we.peer'), 'the two are still together');
const h = (await p.evaluate('__we.room.isHost')) ? p : g; await h.click('#begin'); await both('__we.anime.on', 'first episode'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/twins.jpg`, type: 'jpeg', quality: 80 });
await Promise.all(P.map(x => x.evaluate('__we.anime.skip()'))); await both('!__we.G.hold&&__we.panel===null', 'playing');
await h.evaluate('__we.G.kits.forEach(k=>k.points=9000);__we.G.store=true;__we.S.needState=true'); await both('__we.panel==="store"', 'the store opens for both');
await g.click('#abils button:not(:disabled)'); await g.click('#gift'); await p.waitForTimeout(900); const pts = await Promise.all(P.map(x => x.evaluate('__we.G.kits.map(k=>k.points)'))); console.log('     ', JSON.stringify(pts)); ok(JSON.stringify(pts[0]) === JSON.stringify(pts[1]) && Math.max(...pts[0]) === 10000, 'bought and gifted, and both agree');
await g.click('#ready'); await p.waitForTimeout(500); ok(await p.evaluate('__we.panel==="store"&&/is ready/.test(document.querySelector("#storeNote").textContent)'), 'one ready waits for the other'); await p.click('#ready'); await both('__we.G.map.n===2&&__we.anime.on', 'level two, episode two');
await Promise.all(P.map(x => x.evaluate('__we.anime.skip()'))); await both('!__we.G.hold', 'playing level two');
await p.keyboard.press('Digit4'); await g.waitForFunction('__we.G.texts.some(t=>t.s==="I LIKE YOUR FACE")', null, { timeout: 4000 }).then(() => ok(true, 'a word gets across'), () => ok(false, 'word lost'));
const re = await Promise.all(P.map(x => x.evaluate('__we.stats.resyncs'))); console.log('     resyncs', re.join(' ')); await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);

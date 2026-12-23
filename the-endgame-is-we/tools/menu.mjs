// The Esc menu, with a real keyboard and mouse: every way in, every button, and another style in the middle of a level,
// alone and online:  node tools/menu.mjs [out dir]   (BASE= for another site;
// PART=alone|guest|host does one of the three, and they can run side by side)
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const out = process.argv[2], base = process.env.BASE || `http://localhost:${process.env.PORT || 3191}`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
const log = []; let bad = 0; const ok = (c, s) => { console.log(c ? 'ok  ' : 'FAIL', s); if (!c) bad++; };
const open = async st => { const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => ok(false, e.stack?.slice(0, 300))); p.on('console', m => log.push(st + ' ' + m.type() + ' ' + m.text().slice(0, 200))); p.on('crash', () => ok(false, `the ${st} tab crashed at ${(performance.now() / 1000).toFixed(0)} s`)); await p.goto(`${base}/the-endgame-is-we/?skip=1&graphics=${st}`); await p.waitForFunction('window.READY', null, { timeout: 90000 }); return p; };
const is = async (p, js, what, ms = 6000) => ok(await p.waitForFunction(js, null, { timeout: ms }).then(() => true, () => false), what), esc = p => p.keyboard.press('Escape'), panel = (p, x, what) => is(p, `__we.panel===${JSON.stringify(x)}`, what);
const shot = (p, n) => out && p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 82 });
const LOCAL = /localhost/.test(base);

const see = x => x.evaluate(() => { const g = __we.G; return { tick: g.tick, n: g.map.n, x: g.kits.map(k => Math.round(k.boss.x)), names: g.kits.map(k => k.boss.name) }; });
const PART = process.env.PART, done = async () => { await b.close(); console.log(PART || 'all', bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0); };
if (!PART || PART === 'alone') {
const p = await open('storybook'); await p.click('#solo'); await is(p, '__we.anime.on', 'an episode is on', 60000);
await p.waitForTimeout(600); await esc(p); await panel(p, 'paused', 'Esc in an episode opens the menu'); const k0 = await p.evaluate('__we.anime.shot'); await p.waitForTimeout(4000); ok(k0 === await p.evaluate('__we.anime.shot') && await p.evaluate('__we.anime.on'), 'and the episode waits');
await esc(p); await panel(p, null, 'Esc again goes back to it'); await p.click('#skip'); await is(p, '!__we.anime.on&&!__we.G.hold', 'skip still skips');
await esc(p); await panel(p, 'paused', 'Esc in a fight'); await shot(p, 'pause'); const t0 = await p.evaluate('__we.G.tick'); await p.waitForTimeout(500); ok(t0 === await p.evaluate('__we.G.tick'), 'the fight waits');
for (const [btn, id] of [['pauseSound', 'sound'], ['pauseHow', 'how'], ['pauseKeys', 'keys'], ['pauseGfx', 'gfx']]) { await p.click('#' + btn); await panel(p, id, btn); await p.waitForTimeout(200); await shot(p, id); if (id === 'sound') await p.focus('#vMusic'); await esc(p); await panel(p, 'paused', '  Esc goes back one'); await p.click('#' + btn); await p.click(`#${id} [data-back]`); await panel(p, 'paused', '  so does Back'); }
await p.click('#pauseKeys'); await p.click('[data-bind=space]'); await p.keyboard.press('KeyF'); ok(/taken/.test(await p.textContent('#keyNote')), 'F cannot be taken'); await p.keyboard.press('KeyG'); ok((await p.textContent('[data-bind=space]')) === 'G', 'roar is on G'); await p.click('[data-bind=up]'); await esc(p); ok((await p.textContent('[data-bind=up]')) === 'W' && await p.evaluate('__we.panel') === 'keys', 'Esc leaves a key alone'); await p.click('#keysReset'); ok(/Space/.test(await p.textContent('[data-bind=space]')), 'usual keys');
await p.click('#keys [data-back]'); await p.click('#unpause'); await panel(p, null, 'back to it');
if (LOCAL) { await p.evaluate('__we.G.store=true'); await panel(p, 'store', 'the shop'); await esc(p); await panel(p, 'paused', 'Esc in the shop'); await esc(p); await panel(p, 'store', 'and back to the shop'); await p.evaluate('__we.G.store=null'); await panel(p, null, 'shop shut'); }
await p.keyboard.down('KeyD'); await p.waitForTimeout(700); await p.keyboard.up('KeyD'); await esc(p); await panel(p, 'paused', 'paused');
const was = JSON.stringify(await see(p)); await p.click('#pauseGfx'); await p.click('#styles2 [data-style=dust]'); await p.waitForTimeout(1500); await p.waitForFunction('window.READY', null, { timeout: 90000 });
await panel(p, 'paused', 'another style, still paused'); ok(was === JSON.stringify(await see(p)), 'and in the same spot ' + was); await is(p, '__we.levelOk', 'level drawn', 60000); await esc(p); await p.waitForTimeout(1500); await shot(p, 'dust'); ok((await see(p)).tick > JSON.parse(was).tick, 'and it plays on'); ok(!/back=|look=/.test(p.url()), 'clean address');
await p.context().close();
}
if (PART === 'alone') await done();

const h = await open('storybook'), g = await open('sugar'); await h.click('#host'); await is(h, '__we.room', 'room', 20000); const code = await h.evaluate('__we.room.code');
await g.click('#join'); await g.fill('#code', code); await g.press('#code', 'Enter'); await is(h, '__we.peer', 'met', 30000); await h.click('#begin'); await is(g, '__we.anime.on', 'both in', 60000); await is(h, '__we.anime.on', 'both in', 60000);
await Promise.all([h, g].map(x => x.click('#skip'))); for (const x of [h, g]) await is(x, '!__we.G.hold&&__we.panel===null', 'playing', 20000);
for (const [me, other, st, who] of [[g, h, 'dust', 'guest'], [h, g, 'moonrise', 'host']].filter(c => !PART || c[3] === PART)) {
  await esc(me); await panel(other, 'paused', `${who} pauses both`); await me.click('#pauseGfx'); await me.click(`#styles2 [data-style=${st}]`); await me.waitForTimeout(1500);
  await is(me, 'window.READY&&__we.mode==="play"&&__we.G&&__we.levelOk&&__we.panel===null', `${who} changed style and is back in`, 35000); await is(other, '__we.panel===null', '  and the other carries on', 5000);
  if (bad) { for (const x of [me, other]) console.log(await x.evaluate('JSON.stringify({url:location.href,mode:__we.mode,panel:__we.panel,isHost:__we.room&&__we.room.isHost,n:__we.room&&__we.room.members.size,peer:!!__we.peer,G:!!__we.G,lvl:__we.levelOk,gone:__we.S&&__we.S.gone,away:__we.S&&__we.S.away,host:__we.S&&__we.S.host,ps:__we.S&&__we.S.paused,ids:__we.room&&[...__we.room.members.values()].map(m=>m.id.slice(0,4)+(m.id===__we.room.me?"*":"")+(m.id===__we.room.hostId?"h":"")+(__we.room.linked(m.id)?"L":"")),note:document.querySelector("#lobbyNote").textContent,err:document.querySelector("#joinErr").textContent})')); console.log(log.filter(l => !/GPU stall|GL Driver/.test(l)).slice(-12).join('\n')); await done(); }
  await me.waitForTimeout(1500); const [a, c] = [await see(me), await see(other)]; ok(Math.abs(a.tick - c.tick) < 60 && a.names.join() === c.names.join(), `  same world ${a.tick} ${c.tick}`); await me.waitForTimeout(1000); ok((await see(me)).tick > a.tick, '  and it moves');
}
await done();

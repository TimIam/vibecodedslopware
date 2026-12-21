// Two real browsers, the real lobby, the real line between them: node tools/duo.mjs <out dir> [seconds] [styleA] [styleB]
// Bots hold the controls. Checks both see the same world, that a partner who drops can come back, and what a bot does.
import { createRequire } from 'node:module';
const require = createRequire((process.env.NODE_MODULES || 'C:/Projects/vibecodedslopware/node_modules') + '/x.js');
const { chromium } = require('playwright-core');
const [out, secs = '20', A = 'sugar', B = 'dust'] = process.argv.slice(2), base = process.env.BASE || `http://localhost:${process.env.PORT || 3191}`;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'] });
let bad = 0; const ok = (c, s) => { console.log(c ? 'ok  ' : 'FAIL', s); if (!c) bad++; };
const open = async (st, tag, extra = '') => { const c = await b.newContext({ viewport: { width: 1000, height: 615 } }), p = await c.newPage(); p.on('pageerror', e => { ok(false, tag + ' ' + e.stack?.slice(0, 300)); }); p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) console.log(tag, m.text().slice(0, 400)); }); await p.goto(`${base}/the-endgame-is-we/?skip=1&graphics=${st}${extra}`); await p.waitForFunction('window.READY', null, { timeout: 60000 }); return p; };
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 });
// wait for something on both pages; if it never comes, say what each of them is looking at and stop
const both = async (js, what, ms = 15000) => { const r = await Promise.all([p, g].map(x => x.waitForFunction(js, null, { timeout: ms }).then(() => true, () => false))); ok(!r.includes(false), what); if (!r.includes(false)) return;
  for (const x of [p, g]) console.log(JSON.stringify(await x.evaluate('({mode:__we.mode,panel:__we.panel,peer:!!__we.peer,level:__we.levelOk,members:__we.room&&__we.room.members.size,S:__we.S&&{host:__we.S.host,paused:__we.S.paused,away:__we.S.away,need:__we.S.needState,stats:__we.S.stats},g:__we.G&&{tick:__we.G.tick,hold:__we.G.hold},note:document.querySelector("#lobbyNote").textContent})'))); await b.close(); process.exit(1); };
const [p, g0] = await Promise.all([open(A, 'host'), open(B, 'guest')]); let g = g0;
await p.click('#host'); await p.waitForFunction('window.__we.room', null, { timeout: 25000 }); const code = await p.textContent('#roomCode'); ok(/^[A-Z0-9]{5}$/.test(code), 'code ' + code);
await g.click('#join'); await g.fill('#code', code); await g.press('#code', 'Enter');
await both('window.__we.peer', 'met in the lobby'); await p.waitForTimeout(1800); await shot(p, 'lobbyA'); await shot(g, 'lobbyB');
await p.click('#begin'); await both('window.__we.anime.on', 'both in the first episode');
await Promise.all([p, g].map(x => x.waitForTimeout(1500))); await shot(p, 'epA'); await shot(g, 'epB');
const auto = `(()=>{const w=__we,b=w.createBot(1);w.auto=(g,i)=>{const n=g.who;g.who=i;const r=b(g,i);g.who=n;return r}})()`;
await Promise.all([p, g].map(x => x.evaluate(auto + ';__we.anime.skip()'))); await Promise.all([p, g].map(x => x.waitForFunction('!window.__we.G.hold', null, { timeout: 15000 })));
const links = await p.evaluate('__we.room.linked([...__we.room.members.keys()].find(i=>i!==__we.room.me))'); console.log('     direct line:', links);
await p.waitForTimeout(+secs * 500); await shot(p, 'playA'); await shot(g, 'playB'); await p.waitForTimeout(+secs * 500);
const see = x => x.evaluate(`(()=>{const g=__we.G;return{tick:g.tick,me:__we.me,re:__we.stats.resyncs,host:__we.S.host,names:g.kits.map(k=>k.boss.name),x:g.kits.map(k=>Math.round(k.boss.x)),score:g.score,mode:__we.mode,panel:__we.panel}})()`);
let [a, c] = await Promise.all([see(p), see(g)]); console.log('     ', JSON.stringify(a), '\n     ', JSON.stringify(c));
ok(a.me === 0 && c.me === 1 && a.host && !c.host, 'one host, one guest'); ok(Math.abs(a.tick - c.tick) < 45 && a.tick > +secs * 40, `in step (${a.tick - c.tick} frames apart)`); ok(a.re === 0, a.re + ' resyncs');
// pause from the guest's side
await g.keyboard.press('Escape'); await p.waitForTimeout(700); const t0 = (await see(p)).tick; await p.waitForTimeout(400); const t1 = await see(p); ok(t1.tick === t0 && t1.panel === 'paused', 'the guest can pause both'); await p.click('#unpause'); await g.waitForTimeout(500); ok((await see(g)).panel === null, 'the host can end it');
// the guest's page goes; the world waits; they come back by the link
await g.context().close(); await p.waitForFunction('__we.panel==="gone"', null, { timeout: 30000 }).then(() => ok(true, 'host told'), () => ok(false, 'host never told')); await shot(p, 'gone');
g = await open(B, 'guest again', `&join=${code}`); await g.waitForFunction('window.__we.mode==="play"&&window.__we.G', null, { timeout: 30000 }).then(() => ok(true, 'back in'), () => ok(false, 'could not come back')); await g.evaluate(auto); await p.waitForTimeout(2500);
[a, c] = await Promise.all([see(p), see(g)]); ok(Math.abs(a.tick - c.tick) < 45 && a.panel === null, `in step again (${a.tick - c.tick})`);
// the host's page goes; the guest carries on with a bot
await p.context().close(); await g.waitForFunction('__we.panel==="gone"', null, { timeout: 30000 }).then(() => ok(true, 'guest told'), () => ok(false, 'guest never told')); await g.click('#goneBot'); const u0 = (await see(g)).tick; await g.waitForTimeout(1500); const u = await see(g); ok(u.tick > u0 + 50 && u.host && u.me === 1, 'guest carries on with a bot');
await b.close(); console.log(bad ? bad + ' FAILED' : 'all good'); process.exit(bad ? 1 : 0);

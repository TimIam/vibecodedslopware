// Screenshots of the main screens, in a real browser.  node banhammer/tools/shot.mjs <outDir> [seed]
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const out = process.argv[2] || '.', seed = process.argv[3] || 7919, base = process.env.BASE || 'http://localhost:3131'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', args: ['--use-angle=d3d11', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
const snap = async n => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); };
await p.goto(`${base}/banhammer/?seed=${seed}`); await p.waitForFunction(() => window.__ban); await snap('1-title');
await p.click('#openGuide'); await snap('2-guide'); await p.click('#closeGuide'); await p.click('#start');
const who = c => p.evaluate(c => __ban.sim.players.findIndex(q => q.cheat === c || q.trait === c), c);
const A = await who('aura'), X = await who('xray'), L = await who('lucky'), S = await who('speed'), G = await who('laggy');
await p.evaluate(() => __ban.skip(70)); if (A >= 0) { await p.keyboard.press(String(A + 1)); await snap('3-arena'); await p.keyboard.press('g'); await snap('4-phantom'); await p.waitForTimeout(3500); await p.keyboard.press('r'); await snap('5-review'); await p.keyboard.press('r'); }
const mine = X >= 0 ? X : L; await p.keyboard.press(String(mine + 1)); await snap('6-mine'); await p.keyboard.press('x'); await p.keyboard.press('b'); await snap('7-ore'); await p.keyboard.press('x');
await p.keyboard.press(String(G + 1)); await snap('8-runner'); await p.keyboard.press('z'); await p.click('[data-v=work]'); await snap('9-freeze'); await p.keyboard.press('z');
if (A >= 0) { await p.keyboard.press(String(A + 1)); await p.waitForTimeout(400); await p.keyboard.press('c'); await p.click('[data-a=ban]'); await p.click('[data-v=aura]'); await p.waitForTimeout(520); await p.screenshot({ path: `${out}/10-ban.png` }); await p.waitForTimeout(1300); }
const perf = await p.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => ++n < 120 ? requestAnimationFrame(f) : r(Math.round(120000 / (performance.now() - t))); f(); }));
await p.evaluate(() => __ban.skip(500)); await p.waitForTimeout(1500); await snap('11-verdict');
for (const [n, k] of [['xray', X], ['aura', A], ['lucky', L], ['speed', S], ['laggy', G]]) if (k >= 0) { await p.click(`[data-r="${k}"]`); await p.waitForTimeout(6000); await snap('12-' + n); }
await p.setViewportSize({ width: 390, height: 844 }); await snap('13-phone-verdict'); await p.click('#again'); await snap('14-phone');
console.log({ fps: perf, errs }); await b.close(); process.exit(errs.length ? 1 : 0);

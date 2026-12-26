// Opens every kind of player's inventory in a real browser.  node banhammer/tools/bag-check.mjs <outDir>
import { chromium } from 'playwright-core'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const out = process.argv[2] || '.', base = process.env.BASE || 'http://localhost:3131'; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', args: ['--use-angle=d3d11', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(`${base}/banhammer/?seed=5`); await p.waitForFunction(() => window.__ban); await p.click('#start'); await p.evaluate(() => __ban.skip(120));
const roles = await p.evaluate(() => __ban.sim.players.map(q => q.role)), slot = k => p.locator(`.slot[data-s="${k}"]`), shot = n => p.screenshot({ path: `${out}/${n}.png` });
await p.keyboard.press('i'); assert(await p.isVisible('#bag'), 'I opens it');
for (const r of ['miner', 'fighter', 'runner']) {
  const k = roles.indexOf(r); await p.keyboard.press(String(k + 1)); await p.waitForTimeout(700); await slot(0).hover(); await p.waitForTimeout(200); assert.match(await p.textContent('#tip'), r === 'runner' ? /Parcel/ : /Durability/); await shot('bag-' + r);
  const seen = await p.locator('.slot b').allTextContents(), real = await p.evaluate(k => __ban.sim.players[k].bag.s.filter(i => i && i.n > 1).length, k); assert.equal(seen.length, real, 'every stack is shown');
}
await p.keyboard.press(String(roles.indexOf('miner') + 1)); await p.waitForTimeout(300); await p.keyboard.press('r'); await p.waitForTimeout(500); assert.match(await p.textContent('#bagNote'), /As it was/); await shot('bag-replay'); await p.keyboard.press('r');
await p.keyboard.press('Escape'); assert(!await p.isVisible('#bag'), 'Escape closes it'); assert.equal(await p.evaluate(() => __ban.mode), 'play');
for (const [w, h, n] of [[390, 844, 'phone'], [1000, 640, 'small']]) { await p.setViewportSize({ width: w, height: h }); await p.click('[data-a=bags]'); await p.waitForTimeout(400); await shot('bag-' + n); await p.click('#bagClose'); }
await p.setViewportSize({ width: 1440, height: 860 }); await p.click('[data-a=ban]'); await p.click('[data-v=xray]'); await p.waitForTimeout(1900); await p.click('[data-a=bags]'); await p.waitForTimeout(300); assert(await p.isVisible('#bag'), 'still there after a ban'); await shot('bag-banned');
assert.deepEqual(errs, []); console.log('bag check passed'); await b.close();

// Plays one shift through the real page: keys, tools, pause, a full set of verdicts.  node banhammer/tools/play-check.mjs <outDir>
import { chromium } from 'playwright-core'; import assert from 'node:assert/strict';
const out = process.argv[2] || '.', base = process.env.BASE || 'http://localhost:3131';
const b = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', args: ['--use-angle=d3d11', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1440, height: 860 } });
const errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(`${base}/banhammer/?seed=5`); await p.waitForFunction(() => window.__ban); await p.click('#start');
const get = f => p.evaluate(f), players = await get(() => __ban.sim.players.map(q => ({ cheat: q.cheat, trait: q.trait })));
const x0 = await get(() => __ban.cam.z); await p.keyboard.down('w'); await p.waitForTimeout(500); await p.keyboard.up('w'); assert.notEqual(await get(() => __ban.cam.z), x0, 'free camera moves');
await p.keyboard.press('p'); const t0 = await get(() => __ban.sim.t); await p.waitForTimeout(400); assert.equal(await get(() => __ban.sim.t), t0, 'pause stops the clock'); await p.click('#resume');
await p.mouse.move(720, 500); await p.mouse.down(); await p.mouse.move(820, 520, { steps: 4 }); await p.mouse.up();
await get(() => __ban.skip(100));
for (const k of [players.findIndex(q => q.cheat === 'speed'), players.findIndex(q => q.trait === 'laggy')]) { await p.keyboard.press(String(k + 1)); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/graph-${players[k].cheat || 'laggy'}.png` }); }
for (let k = 0; k < 8; k++) {
  await p.keyboard.press(String(k + 1));
  if (!players[k].cheat) { await p.click('[data-a=clear]'); continue; }
  // wait for the crime, then save the clip like a player would
  await p.evaluate(k => { const s = __ban.sim, n = s.moments.filter(m => m.pid === k).length; for (let i = 0; i < 90 && s.moments.filter(m => m.pid === k).length === n; i++) __ban.skip(1); }, k);
  await p.keyboard.press('c'); await p.click('[data-a=ban]'); await p.click(`[data-v=${players[k].cheat}]`);
}
await p.waitForTimeout(1800); assert.equal(await get(() => __ban.sim.players.filter(q => q.online).length), players.filter(q => !q.cheat).length, 'cheaters are gone');
await p.click('#end'); await p.click('#end'); await p.waitForSelector('#verdict:not([hidden])'); const grade = await p.textContent('#grade');
await p.click(`[data-r="${players.findIndex(q => q.cheat === 'speed')}"]`); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/perfect.png` });
assert.equal(grade, 'S'); await p.click('#again'); await p.waitForTimeout(500); assert.equal(await get(() => __ban.mode), 'play'); assert.deepEqual(errs, []);
await p.goto(base); await p.screenshot({ path: `${out}/home.png` }); const c = p.locator('a[href="/banhammer/"]').first(); await c.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/home.png` });
console.log('play check passed, grade', grade); await b.close();

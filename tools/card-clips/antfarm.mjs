// The farm page itself. Its own simulation is run ahead for a while, so the lone queen has a working colony, then sugar is dropped.
export default {
  path: "/antfarm/farm.html#seed=2", viewport: [960, 540], poster: 5, crf: 29,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__af?.baked, null, { timeout: 60000 });
    for (let k = 0; k < 40; k++) await page.evaluate((k) => { const f = window.__af; f.S.colony = 120; if (k % 4 === 0) f.act("sugar", f.home.x + (k % 8 ? 1 : -1) * 170, 20); for (let i = 0; i < 1200; i++) f.sim(.033); }, k);
    console.log(await page.evaluate(() => window.__af.ants.length));
    await page.waitForTimeout(5000);
  },
  async play(page, clip) {
    await page.evaluate(() => { const f = window.__af; f.act("sugar", f.home.x + 110, 20); f.act("crumb", f.home.x - 170, 20); });
    await clip.run(9);
  },
};

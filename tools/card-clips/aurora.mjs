// The night sky full frame: an aurora surge, lanterns rising off the ice, and a meteor shower.
export default {
  path: "/aurora/sky.html#seed=2", viewport: [960, 540], poster: 6, crf: 28,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}",
  async setup(page) { await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 }); await page.waitForTimeout(2000);
    await page.evaluate(() => { const s = window.__saver; s.act("flock", 0, 0, "down"); s.act("surge", s.W * .5, s.H * .3, "down"); }); await page.waitForTimeout(5000); },
  async play(page, clip) {
    await page.evaluate(() => { const s = window.__saver; s.act("shower", 0, 0, "down"); s.act("surge", s.W * .3, s.H * .3, "down"); });
    await clip.run(9);
  },
};

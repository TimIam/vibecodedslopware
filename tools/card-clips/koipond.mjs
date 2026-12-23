// The pond itself (pond.html), as a visitor uses it: food is scattered and the koi come up for it.
export default {
  path: "/koipond/pond.html#seed=5", viewport: [960, 540], poster: 6, crf: 30,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}",
  async setup(page) { await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 }); await page.waitForTimeout(3000);
    await page.evaluate(() => { const s = window.__saver; s.act("feed", s.W * .5, s.H * .5, "down"); }); await page.waitForTimeout(1500); },
  async play(page, clip) {
    const feed = (x, y) => page.evaluate(([x, y]) => { const s = window.__saver; s.act("feed", s.W * x, s.H * y, "down"); }, [x, y]);
    await feed(.45, .5); await clip.run(4); await feed(.55, .45); await clip.run(4.5);
  },
};

// Drills the Fried Liver: the sacrifice on f7 and the king's walk.
export default {
  viewport: [960, 540], poster: 5,
  css: ".site-topbar{display:none!important}body{padding-top:0!important}#trainer{padding:12px 20px!important;grid-template-columns:auto 380px!important;gap:24px!important}#board{--size:516px!important}.stage{top:12px!important}.back,.modes,#t-blurb{display:none!important}",
  async setup(page) {
    await page.evaluate(() => { location.hash = "#/fried-liver/main-line-8-nb4/learn"; });
    await page.waitForFunction(() => window.__on?.t?.mode === "learn");
    await page.evaluate(() => { while (__on.t.ply < 6) { __on.right(); __on.flush(); } });
    await page.waitForTimeout(400);
  },
  async play(page, clip) {
    await clip.run(0.5);
    for (let i = 0; i < 20 && !(await page.evaluate(() => __on.t.over)); i++) {
      if (await page.evaluate(() => __on.t.ply % 2 === 0)) await page.evaluate(() => __on.right());
      await clip.run(0.75);
    }
    await clip.run(0.8);
  },
};

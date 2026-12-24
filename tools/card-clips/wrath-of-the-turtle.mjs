// The game's own bot in four chapters: gnomes and tin cans, the wedding cake, the low-gravity moon, then the LOGO escape.
const scene = (page, i, ids, x, z, warm = 0) => page.evaluate(([i, ids, x, z, warm]) => {
  const g = __wt; g.page(i, true); g.play(); if (x !== null) Object.assign(g.w.turtle, { x, z }); g.bot(true, ids || undefined); if (warm) g.ff(warm); g.view.snap();
}, [i, ids, x, z, warm]);
export default {
  viewport: [960, 540], poster: 1.35, crf: 30,
  css: "#app{inset:0!important}#menuBtn,#tip,#list,#lives{display:none!important}#logomo{width:190px!important;height:150px!important;right:20px!important;bottom:22px!important}#program{padding-right:230px!important}#logomo pre{max-height:108px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__wt, null, { timeout: 30000 });
    await page.evaluate(() => { __wt.save.set.logomo = true; __wt.view.resize(); });
    await scene(page, 1, ["cake", "music"], -4, 3.4);
  },
  async play(page, clip) {
    // stay close: the card is small
    const near = (size) => () => page.evaluate((size) => { const g = __wt, t = g.w.turtle; if (g.mode === "play") g.view.shot = { at: [t.x, 0.9 + t.y * 0.6, t.z], size, speed: 6 }; }, size);
    const cut = async (size) => { await near(size)(); await page.evaluate(() => __wt.view.snap()); await clip.skip(0.1); };
    await cut(11); await clip.run(3.9, near(11));
    await scene(page, 3, ["orbit"], null, null, 3.7); await cut(11); await clip.run(2.4, near(11));
    await scene(page, 5, null, null, null, 6.5); await clip.skip(0.1); await clip.run(1.9);
    await page.evaluate(() => { __wt.ff(9.2); __wt.view.snap(); }); await clip.run(2);
    await scene(page, 0, [], 1, 1); await page.evaluate(() => { __wt.bot(false); __wt.finish(); }); await clip.skip(7.6); await clip.run(3.3);
  },
};

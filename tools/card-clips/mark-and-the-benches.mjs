// Four pages of the book: Mark waving, the bench landing, a robot's answer, and the word at the end.
const page4 = (page, i, t) => page.evaluate(([i, t]) => { __mark.at(i, t); on = true; }, [i, t]);
export default {
  viewport: [960, 540], poster: 1.2,
  css: "body{padding:0!important;display:block!important}.site-topbar,#say,#controls{display:none!important}#stage{width:100vw!important}",
  async setup(page) { await page.waitForFunction(() => window.__mark); await page4(page, 0, 1.6); },
  async play(page, clip) {
    await clip.run(2.2);
    await page4(page, 4, 4.9); await clip.run(2.2);
    await page4(page, 5, 4.9); await clip.run(2.6);
    await page4(page, 10, 11); await clip.run(3);
  },
};

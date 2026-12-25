// The drone leaves the overview, visits the damaged support, the cut rib and the Taman arch base, then the sunken road span.
export default {
  viewport: [960, 540], poster: 1.2, crf: 28,
  css: "#left,#sheets,#tabs,#bar,#hud,#card,#keys,#topbar,.topbar,header.site{display:none!important}main{display:block!important}#stage{position:fixed!important;inset:0!important;height:100%!important;z-index:9999}",
  async setup(page) { await page.waitForFunction(() => window.__kb, null, { timeout: 60000 }); await page.evaluate(() => { dispatchEvent(new Event("resize")); __kb.finish(); __kb.force(); }); },
  async play(page, clip) {
    await clip.run(1.6);
    for (const [id, s] of [[2, 3], [1, 2.8], [11, 3], [15, 2.8]]) { await page.evaluate((id) => __kb.select(id), id); await clip.run(s); }
  },
};

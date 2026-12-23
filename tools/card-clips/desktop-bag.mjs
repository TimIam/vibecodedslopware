// The browser demo of the app: the bag dances over a desktop while the mouse, which is also wind, keeps it up.
export default {
  path: "/desktop-bag/demo/", viewport: [800, 450], poster: 4, crf: 26,
  css: "#toast,.demo-note{display:none!important}",
  async setup(page) {
    await page.evaluate(() => { const b = window.__bag; b.S.settings.size = 1.4; b.S.lv.bags = 1; b.S.lv.breeze = 6; b.S.lv.thermal = 8; b.S.lv.eddies = 5; b.S.lv.hand = 4; b.S.lv.company = 5; b.params(); b.makeBags(true); b.syncParts(); });
    await page.waitForTimeout(3000);
  },
  async play(page, clip) {
    await clip.run(9, async (i, t) => { const k = (t % 1.2) / 1.2, s = Math.floor(t / 1.2) % 2 ? 1 : -1;
      const b = await page.evaluate(() => { const p = window.__bag.bags.map((b) => b.p?.[0] || b.pts?.[0] || b); return [p[0].x, p[0].y]; });
      await page.mouse.move((b[0] || 400) - s * 60 + s * 140 * k, Math.max(20, (b[1] || 300) + 120 - 190 * k)); });
  },
};

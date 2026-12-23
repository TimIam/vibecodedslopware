// The wet window full frame: a heart is drawn in the fog, then lightning.
export default {
  path: "/rainwindow/window.html#seed=2", viewport: [960, 540], poster: 6, crf: 29,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}",
  async setup(page) { await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 }); await page.waitForTimeout(6000); },
  async play(page, clip) {
    const at = (k) => { const t = Math.PI + k * Math.PI * 2; return [480 + 9.5 * 16 * Math.sin(t) ** 3, 265 - 9.5 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; };
    await page.mouse.move(...at(0)); await page.mouse.down();
    await clip.run(3.2, async (i) => { await page.mouse.move(...at(Math.min(1, i / 92)), { steps: 3 }); });
    await page.mouse.up();
    await clip.run(1.3);
    await page.evaluate(() => window.__saver.act("bolt", 0, 0, "down"));
    await clip.run(4);
  },
};

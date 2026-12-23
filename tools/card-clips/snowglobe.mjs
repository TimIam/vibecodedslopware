// One globe full frame: it is dragged about hard enough to start a blizzard, and the little train rolls by.
export default {
  path: "/snowglobe/globe.html#seed=4", viewport: [960, 540], poster: 2.6, crf: 30,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}canvas{transform:scale(1.18);transform-origin:50% 45%}",
  async setup(page) {
    await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 });
    await page.evaluate(() => { const s = window.__saver; s.S.snow = 5000; s.changed("snow"); });
    await page.waitForTimeout(6500);
  },
  async play(page, clip) {
    const shake = async (s) => {
      await page.mouse.move(480, 230); await page.mouse.down();
      await clip.run(s, async (i) => { await page.mouse.move(480 + 70 * Math.sin(i * .75), 230 + 28 * Math.sin(i * .5)); });
      await page.mouse.up();
    };
    await shake(1.5); await clip.run(3.5); await shake(1); await clip.run(3);
  },
};

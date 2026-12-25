// The table fills the frame: chips go down, the hand throws the dice off the back wall, the stickman calls it.
export default {
  viewport: [960, 540],
  css: ".stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important;z-index:50}#view{transform:scale(1.42);transform-origin:44% 62%}.toast,.hint,.seats,.history{display:none!important}",
  poster: 4.4,
  async setup(page) {
    await page.waitForSelector("#stepBetsBtn");
    await page.waitForTimeout(3500);
  },
  async play(page, clip) {
    const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
    await click('.chip[data-chip="100"]');
    for (const b of ["pass", "field", "place6", "place8", "yo", "hard8"]) { await click(`.spot[data-bet="${b}"]`); await clip.run(0.2); }
    for (let i = 0; i < 2; i++) {
      await click("#stepShootBtn"); await click("#autoBtn");
      await clip.run(4);
    }
  },
};

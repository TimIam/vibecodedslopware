// Behind the plate: a swing and a miss, then a ball in play, both called with the keyboard.
export default {
  viewport: [960, 540],
  crf: 29,
  poster: 1.6,
  css: "body{padding:0!important}main{position:fixed!important;inset:0!important;height:100%!important}#brand,#right,#tip,#status{display:none!important}",
  async setup(page) {
    await page.evaluate(() => dispatchEvent(new Event("resize")));
    await page.waitForTimeout(3500);
    // Which pitch comes next: Math.random is loaded for the first draws of each pitch, then goes back to normal.
    await page.evaluate(() => { const real = Math.random; window.AudioContext = undefined; window.__next = []; Math.random = () => (__next.length ? __next.shift() : real()); });
  },
  async play(page, clip) {
    await page.evaluate(() => { __next = [0.45, 0.05, 0.5, 0.1, 0.55, 0.5]; });
    await clip.run(0.3);
    await page.keyboard.press("Space");
    for (let i = 0; i < 40 && await page.locator("#rightCall").isHidden(); i++) await clip.run(0.1);
    await clip.run(0.35);
    await page.keyboard.press("d");
    await page.evaluate(() => { __next = [0.1, 0.01, 0.5, 0.5, 0.5, 0.1, 0.9, 0.3]; });
    await clip.run(1);
    for (let i = 0; i < 60 && await page.locator("#rightCall").isHidden(); i++) await clip.run(0.1);
    await clip.run(0.3);
    await page.keyboard.press("d");
    await clip.run(1.1);
  },
};

// A quarter in office: fund a project in Taipei, answer the event, advance, then build in Hualien.
const press = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
export default {
  viewport: [960, 540],
  crf: 28,
  poster: 0.5,
  css: "#game{inset:0!important}#zoom{display:none!important}",
  async setup(page) { await page.evaluate(() => dispatchEvent(new Event("resize"))); await page.waitForTimeout(2000); },
  async play(page, clip) {
    const wheel = (x, y, d) => async () => { await page.mouse.move(x, y); await page.mouse.wheel(0, d); };
    await clip.run(0.9, wheel(560, 110, -26));
    await press(page, '#cities [data-id="0"], [data-do="city"][data-id="0"]');
    await clip.run(1.2);
    await press(page, '#content [data-do="plan"]:not(:disabled)');
    await clip.run(0.8);
    await press(page, '[data-do="brief"]');
    await clip.run(1.1);
    await press(page, '#brief .choice');
    await clip.run(0.6);
    await press(page, '[data-do="advance"]');
    await clip.run(1.3, wheel(480, 270, 22));
    await clip.run(0.7, wheel(430, 400, -26));
    await press(page, '[data-do="city"][data-id="5"]');
    await clip.run(1.1);
    await press(page, '#content [data-do="plan"]:not(:disabled)');
    await clip.run(1);
  },
};

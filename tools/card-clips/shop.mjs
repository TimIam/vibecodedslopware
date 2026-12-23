// Browsing the shop: scroll the racks, open a design, flip through colors and the hoodie.
export default {
  viewport: [900, 506],
  css: ".hero,.section-title,.item-actions,.item-blurb{display:none!important}main{padding-top:10px!important}dialog{max-height:none!important}.dlg-head{display:none!important}.product-info .fine{display:none}",
  poster: 6,
  async setup(page) {
    await page.waitForSelector(".item canvas");
    await page.waitForTimeout(2500);
    await page.addStyleTag({ content: "html{scroll-behavior:auto!important}" });
  },
  async play(page, clip) {
    const max = await page.evaluate(() => document.querySelector(".how").offsetTop - innerHeight);
    await clip.run(3, (f, t) => page.evaluate((y) => scrollTo(0, y), Math.min(max, 1100) * (0.5 - Math.cos(Math.PI * t / 3) / 2)));
    const box = await page.evaluate(() => { const b = [...document.querySelectorAll(".item-open")].map((x) => x.getBoundingClientRect()).find((r) => r.top > -60 && r.left > 200); return [b.left + b.width / 2, b.top + b.height / 2]; });
    await page.mouse.click(box[0], Math.max(60, Math.min(440, box[1])));
    await clip.run(0.9);
    const n = await page.locator("#product .swatch").count();
    for (let i = 1; i < Math.min(4, n); i++) { await page.locator("#product .swatch").nth(i).click(); await clip.run(0.65); }
    await page.locator("#product .seg button").nth(1).click();
    await clip.run(0.9);
    const m = await page.locator("#product .swatch").count();
    for (let i = 1; i < Math.min(4, m); i++) { await page.locator("#product .swatch").nth(i).click(); await clip.run(0.65); }
  },
};

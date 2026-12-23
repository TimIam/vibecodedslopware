// Read the store page, post the best review, watch it blow up, log in to the next account.
export default {
  viewport: [720, 405],
  css: "#app{inset:0!important}",
  poster: 5.3,
  async setup(page) {
    await page.waitForFunction(() => window.__rb);
    await page.evaluate(() => { dispatchEvent(new Event("resize")); window.__rb.newRun(5); window.__rb.start(); });
    await page.waitForFunction(() => window.__rb.cur?.phase === "card");
    await page.waitForTimeout(600);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    await clip.run(0.7);
    const i = await page.evaluate(() => { const p = window.__rb.best(); return p.indexOf(Math.max(...p)); });
    await page.locator(".opt").nth(i).hover();
    await clip.run(0.5);
    await page.keyboard.press(String(i + 1));
    for (let t = 0; t < 7 && await page.evaluate(() => window.__rb.cur.phase !== "done"); t += 0.1) await clip.run(0.1);
    await clip.run(0.5);
    await page.keyboard.press("Enter");
    await clip.run(1.3);
    await page.keyboard.press("Enter");
    await clip.run(0.9);
  },
};

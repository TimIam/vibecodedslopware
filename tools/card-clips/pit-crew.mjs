// Lights out, then a full pit stop, worked by the game's own practice bot.
export default {
  path: "/pit-crew/?splash=0",
  viewport: [1024, 576],
  css: "#wrap{top:0!important}",
  poster: 5.8,
  async setup(page) {
    if (await page.locator("#enter").count()) await page.click("#enter").catch(() => {});
    await page.waitForFunction(() => window.__pc?.scene);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { dispatchEvent(new Event("resize")); const pc = window.__pc; pc.bot = true; pc.race(0); pc.step(5); pc.key("enter"); });
  },
  async play(page, clip) {
    const ff = (test) => page.evaluate((test) => { const pc = window.__pc, f = new Function("S", "return " + test); let n = 0; while (!f(pc.scene.S) && n++ < 40000) pc.step(1); return n; }, test);
    await ff("S.lights >= 5");
    await clip.run(2.8);
    await page.evaluate(() => { const { race } = window.__pc.scene.S; race.toggleBox(race.cars.find((c) => c.player)); });
    await ff("S.stop");
    // move in on the pit box so the keys can be read at card size
    await page.addStyleTag({ content: "#wrap{transform-origin:0 0;transform:scale(1.5) translate(-170px,-180px)}" });
    for (let t = 0; t < 14 && await page.evaluate(() => { const S = window.__pc.scene.S; return !!(S.stop || S.leaving); }); t += 0.2) await clip.run(0.2);
  },
};

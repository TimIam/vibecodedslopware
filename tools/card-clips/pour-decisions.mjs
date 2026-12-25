// Orbital the bear walks in, shows his ID and gets a White Russian. The picture moves in on the part being used.
const at = (page, x, y, z) => page.evaluate(([x, y, z]) => { document.getElementById("stage").style.transform = `scale(${z}) translate(${640 / z - x}px,${360 / z - y}px)`; }, [x, y, z]);

export default {
  viewport: [1280, 720],
  poster: 1.2,
  css: "body{padding:0!important;overflow:hidden}#stage{position:fixed!important;left:0!important;top:0!important;height:760px!important;width:1280px!important;transform-origin:0 0;transition:transform .45s ease-in-out}#toast{zoom:1.7}",
  async setup(page) {
    await page.waitForFunction(() => typeof G !== "undefined");
    await page.evaluate(() => { dispatchEvent(new Event("resize")); let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; });
    await page.evaluate(() => document.getElementById("bStart").click());
    await page.evaluate(() => { const i = G.queue.findIndex((p) => p.look.bear); if (i > 0) G.queue.unshift(...G.queue.splice(i, 1)); });
    await at(page, 480, 260, 1.7);
    await page.waitForTimeout(2600);
  },
  async play(page, clip) {
    const click = (s) => page.evaluate((q) => document.querySelector(q).click(), s);
    const pour = async (k, s) => {
      const b = `.btl[data-k="${k}"]`;
      await page.evaluate((q) => document.querySelector(q).dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1 })), b);
      await clip.run(s);
      await page.evaluate((q) => document.querySelector(q).dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 })), b);
    };
    await clip.run(1.2);
    await click("#bId"); await at(page, 806, 290, 1.35); await clip.run(1.2);
    await click("#bIdOk"); await at(page, 380, 480, 1.7); await clip.run(0.3);
    await click('.gl[data-g="rocks"]'); await clip.run(0.35);
    await click("#bIce"); await clip.run(0.35);
    await pour("vodka", 1.9); await clip.run(0.1);
    await pour("coffee", 0.95); await clip.run(0.1);
    await pour("cream", 0.95); await clip.run(0.3);
    await click("#bServe"); await at(page, 480, 260, 1.7); await clip.run(2);
  },
};

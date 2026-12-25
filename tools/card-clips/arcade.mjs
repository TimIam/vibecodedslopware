// The walk-in room, then three of its machines with their own bots at the controls.
const crop = (y) => `#wrap{top:0!important;height:100vh!important;overflow:hidden}#wrap canvas{position:absolute!important;left:0;top:${-y * 3}px!important;width:768px!important;height:720px!important}body{background:#000!important}`;
export default {
  viewport: [768, 432], poster: 1, crf: 29, css: crop(36),
  async setup(page) {
    await page.waitForFunction("window.__room");
    await page.evaluate(() => { const p = __room.player; p.x = 60; p.y = 150; });
    await page.waitForTimeout(6000);
  },
  async play(page, clip) {
    await page.keyboard.down("ArrowRight"); await page.keyboard.down("ArrowUp"); await clip.run(0.6);
    await page.keyboard.up("ArrowUp"); await clip.run(0.5);
    await page.keyboard.up("ArrowRight"); await page.keyboard.down("ArrowUp"); await clip.run(0.5); await page.keyboard.up("ArrowUp");
    await page.evaluate("__room.destroy()");
    for (const [id, y, from, secs] of [["unsubscribe", 96, 12, 2.6], ["guerrilla", 60, 10, 2.6], ["suckitup", 30, 8, 2.4]]) {
      await page.addStyleTag({ content: crop(y) });
      await page.evaluate(async ([id, from]) => {
        const { mount } = await import("/arcade/arcade.js");
        window.__cab?.destroy();
        const el = document.getElementById("wrap"); el.querySelectorAll("canvas").forEach((c) => c.remove());
        const cab = window.__cab = mount(el, id, { sound: false, storage: false, seed: 7 });
        cab.autoplay = true; cab.start();
        for (let i = 0; i < from * 60; i++) cab.step();
      }, [id, from]);
      await clip.run(secs);
    }
  },
};

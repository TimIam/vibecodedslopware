// Relays capsules left glove -> pad -> right glove -> socket. The canvas fills the frame; coordinates are the game's own 960x530.
export default {
  viewport: [960, 540],
  poster: 3.2,
  css: `#world{position:fixed!important;z-index:99999;left:-9px!important;top:0!important;width:978px!important;height:540px!important;max-width:none!important;outline:0!important;box-shadow:none!important}`,
  async setup(page) {
    await page.evaluate(() => { for (let e = document.querySelector("#world").parentElement; e; e = e.parentElement) Object.assign(e.style, { transform: "none", filter: "none", overflow: "visible", contain: "none", isolation: "auto" }); });
    await page.waitForTimeout(500);
    await page.mouse.move(150, 440);
  },
  async play(page, clip) {
    const at = (x, y) => [x * 978 / 960 - 9, y * 540 / 530];
    let cur = [145, 396];
    const go = async (x, y, s, arc = 0) => {
      const [a, b] = cur;
      await clip.run(s, async (f, t) => {
        const k = Math.min(1, (t + 1 / 30) / s), e = k * k * (3 - 2 * k);
        await page.mouse.move(...at(a + (x - a) * e, b + (y - b) * e - Math.sin(Math.PI * k) * arc));
      });
      cur = [x, y];
    };
    const spots = await page.evaluate(() => pods.map((p) => ({ y: p.y, dock: p.dockY, bench: benchY[p.idx] })));
    for (const p of spots) {
      await go(238, p.y, 0.45);
      await page.mouse.down();
      await go(480, p.bench, 0.75, 70);
      await page.mouse.up();
      await clip.run(0.1);
      cur = [600, p.bench];
      await go(480, p.bench, 0.25);
      await page.mouse.down();
      await go(733, p.dock, 0.75, 70);
      await page.mouse.up();
      await clip.run(0.15);
      cur = [330, 420];
    }
    await clip.run(0.6);
  },
};

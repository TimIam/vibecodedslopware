// The tank, framed on its floor: crickets are dropped in and the lizards go after them.
export default {
  path: "/terrarium/tank.html#seed=3", viewport: [1280, 720], poster: 4, crf: 28,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}canvas{transform:scale(1.7);transform-origin:45% 97%}",
  async setup(page) {
    await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 });
    await page.evaluate(() => { const s = window.__saver; Object.assign(s.S, { species: "beardie", size: 1.3, count: 3, light: "day", plants: .4 }); s.changed("species"); s.changed("size"); s.changed("count"); s.SCENE.build(); });
    await page.waitForTimeout(6000);
  },
  async play(page, clip) {
    const drop = (x) => page.evaluate((x) => { const s = window.__saver; s.act("feed", s.W * x, s.H * .6, "down"); }, x);
    for (const x of [.3, .45, .6]) await drop(x);
    await clip.run(4); await drop(.4); await drop(.55); await clip.run(5);
  },
};

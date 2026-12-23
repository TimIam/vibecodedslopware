// Copies each ship's Morse on the keyboard, a moment after it stops flashing.
export default {
  viewport: [800, 450], poster: 2.4,
  css: "#app{inset:0!important}",
  async setup(page) {
    await page.evaluate(() => {
      Object.assign(__dh.save, { unlocked: 9, introduced: 9, night: 6 });
      Object.assign(__dh.save.settings, { wpm: 25, fwpm: 13 });
      __dh.sound.setMuted(true);
      __dh.startNight();
    });
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    let wait = 0;
    await clip.run(9.5, async () => {
      const next = await page.evaluate(() => { const G = __dh.G, c = G.cur; return G.phase === "wait" && c.kind === "rx" ? c.text[c.typed.length] : ""; });
      if (!next) { wait = 0; return; }
      if (++wait % 8 === 0) await page.keyboard.press(next);
    });
  },
};

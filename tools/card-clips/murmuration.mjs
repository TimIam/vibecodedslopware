// The flock as a whale, crashing in and turning to fish, then a shark, a horse and a galaxy.
const show = (page, id, s) => page.evaluate(([id, s]) => { if (cur !== byId[id] + 1) __mu.show(id, s); else __mu.run(s); __mu.hold = false; }, [id, s]);
export default {
  viewport: [960, 540], poster: 1,
  css: ".site-topbar,#ring,#dock{display:none!important}",
  async setup(page) { await page.waitForFunction(() => window.__mu); await show(page, "whale", 9.6); },
  async play(page, clip) {
    await clip.run(5);
    await show(page, "shark", 6); await clip.run(1.7);
    await show(page, "horse", 7); await clip.run(1.7);
    await show(page, "galaxy", 8); await clip.run(1.6);
  },
};

// The Godot web build, driven by its localhost hook: a customer at the till, then a stone turned under the loupe.
const cmd = (page, c) => page.evaluate((s) => window.__gd.cmd(s), c);

// Turns the stone by dragging across the middle of the loupe view.
const drag = async (page, clip, seconds) => {
  await page.mouse.move(330, 260);
  await page.mouse.down();
  await clip.run(seconds, (_, t) => page.mouse.move(330 + 190 * (t / seconds), 260 + 40 * Math.sin((t / seconds) * Math.PI)));
  await page.mouse.up();
};

export default {
  viewport: [960, 540], poster: 1.5,
  async setup(page) {
    await page.waitForFunction(() => window.__gd, null, { timeout: 90000 });
    await page.waitForTimeout(2000);
    await cmd(page, "new");
    await cmd(page, "day:6");
    await page.waitForTimeout(500);
    await cmd(page, "skip");
    await cmd(page, "customer:buy");
    await page.waitForTimeout(3500);
  },
  async play(page, clip) {
    await clip.run(3);
    await cmd(page, "loupe:d_garnet");
    await clip.run(0.8);
    await drag(page, clip, 2.5);
    await cmd(page, "close");
    await cmd(page, "loupe:e_three");
    await clip.run(0.8);
    await drag(page, clip, 2.5);
    await clip.run(0.5);
  },
};

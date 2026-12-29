// The Godot web build, driven by its localhost hook: a customer at the counter, a stone under the loupe, then a ring that rolls its own rarity.
const cmd = (page, c) => page.evaluate((s) => window.__gd.cmd(s), c);

// Turns the stone by dragging across the middle of the loupe view.
const drag = async (page, clip, seconds) => {
  await page.mouse.move(330, 260);
  await page.mouse.down();
  await clip.run(seconds, (_, t) => page.mouse.move(330 + 190 * (t / seconds), 260 + 40 * Math.sin((t / seconds) * Math.PI)));
  await page.mouse.up();
};

export default {
  viewport: [960, 540], poster: 1,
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
    await cmd(page, "stone:r_broken:1");
    await cmd(page, "bench");
    await clip.run(1.2);
    // Each command says where the bench has got to: it takes a step or two more for a dirty or chipped stone.
    let at = "";
    for (let i = 0; i < 60 && at !== "done"; i++) {
      const state = JSON.parse(await cmd(page, "bench:97"));
      if (state.bench === "" || state.bench === at) await clip.skip(0.2);
      else if (state.bench === "seat" || state.bench === "done") await clip.run(0.8);
      at = state.bench;
    }
    await clip.run(1.2);
    for (let i = 0; i < 2; i++) {
      await cmd(page, "stir");
      await clip.run(1.1);
    }
  },
};

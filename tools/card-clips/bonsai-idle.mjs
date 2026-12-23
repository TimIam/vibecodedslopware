// A mid-game tree: buying upgrades in the shop while it grows, then shearing it for clippings.
export default {
  viewport: [800, 450],
  poster: 5.6,
  css: `.hint,#stats,#toast,#chip{display:none!important}`,
  async setup(page) {
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      Date.prototype.getHours = () => 17; Date.prototype.getMinutes = () => 0;
      const b = window.bonsai; Object.assign(b.E.upg, { drip: 1, feeder: 1, soil: 14, shears: 8, lamp: 4, pot: 2, warp: 3 });
      b.ff(24 * 25); b.E.leaves = 65000;
      const pos = document.querySelector("#pos"); pos.value = "left"; pos.dispatchEvent(new Event("change"));
    });
    await page.waitForTimeout(800);
  },
  async play(page, clip) {
    let n = 0;
    const grow = (s) => clip.run(s, () => page.evaluate(() => window.bonsai.ff(1.5)));
    await grow(0.4);
    for (const name of ["Rich soil", "Sharp shears", "Rich soil", "Bonsai apprentice", "Time warp", "Rich soil"]) {
      const row = page.locator("#upgs .upg", { hasText: name }).first();
      const box = await row.boundingBox(); if (box) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
      await row.click({ timeout: 2000 }).then(() => n++, () => {});
      await grow(0.5);
    }
    console.log("  bought", n);
    await page.click("#tPrune");
    const cut = async (a, b, s) => {
      await page.mouse.move(...a, { steps: 3 }); await clip.run(0.1); await page.mouse.down();
      await clip.run(s, async (f, t) => { const k = Math.min(1, (t + 1 / 30) / s); await page.mouse.move(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); });
      await page.mouse.up(); await clip.run(0.75);
    };
    const e = await page.evaluate(() => {
      const { T, view } = window.bonsai, L = T.order.map((n) => [view.cx + n.x1 * view.s, view.baseY - n.y1 * view.s]);
      const xs = L.map((p) => p[0]).sort((a, b) => a - b), ys = L.map((p) => p[1]).sort((a, b) => a - b), q = (a, k) => a[Math.floor((a.length - 1) * k)];
      return { l: q(xs, 0.07), r: q(xs, 0.93), t: q(ys, 0.07), b: q(ys, 0.68) };
    });
    await cut([e.l, e.b], [e.l + 8, e.t], 0.35);
    await cut([e.r - 8, e.t], [e.r, e.b], 0.35);
    await cut([e.l + 30, e.t - 4], [e.r - 30, e.t + 4], 0.35);
    await cut([e.l + 14, e.b], [e.l + 40, e.t], 0.35);
    await clip.run(0.3);
  },
};

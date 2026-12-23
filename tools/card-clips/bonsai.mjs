// Time-lapse growth with the game's own fast-forward (watered and fed with the real buttons), then a pruning pass.
export default {
  viewport: [800, 450],
  poster: 5.2,
  css: `.hint,#toast,#chip{display:none!important}`,
  async setup(page, clip) {
    await page.waitForTimeout(800);
    await page.evaluate(() => { Date.prototype.getHours = () => 10; Date.prototype.getMinutes = () => 0; });
    await page.click("#zIn");
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const tap = async (id) => { const b = await page.locator(id).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.up(); await page.mouse.move(700, 90); };
    let last;
    await clip.run(4.2, async (f) => {
      const t = await page.evaluate((f) => { if (f > 6) window.bonsai.ff(4); const T = window.bonsai.T; return { w: T.water, health: T.health, dead: T.dead, n: T.nut, day: T.ageH / 24, crowd: T.mass / T.cap, pot: document.querySelector("#tRepot").disabled }; }, f);
      last = t;
      if (t.w < 34) await tap("#tWater");
      if (t.n < 30) await tap("#tFeed");
      if (t.crowd > 1 && !t.pot) await tap("#tRepot");
    });
    console.log("  tree now", JSON.stringify(last));
    await tap("#tPrune");
    await clip.run(0.3);
    const cut = async (a, b, s) => {
      await page.mouse.move(...a, { steps: 3 }); await clip.run(0.15); await page.mouse.down();
      await clip.run(s, async (f, t) => { const k = Math.min(1, (t + 1 / 30) / s); await page.mouse.move(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k); });
      await page.mouse.up(); await clip.run(0.6);
    };
    const edge = await page.evaluate(() => {
      const { T, view } = window.bonsai, L = T.order.map((n) => [view.cx + n.x1 * view.s, view.baseY - n.y1 * view.s]);
      const xs = L.map((p) => p[0]).sort((a, b) => a - b), ys = L.map((p) => p[1]).sort((a, b) => a - b), q = (a, k) => a[Math.floor((a.length - 1) * k)];
      return { l: q(xs, 0.05), r: q(xs, 0.95), t: q(ys, 0.06), m: q(ys, 0.5), b: q(ys, 0.85) };
    });
    console.log("  tree", JSON.stringify(edge));
    await cut([edge.l, edge.b + 20], [edge.l + 12, edge.t], 0.35);
    await cut([edge.r - 12, edge.t], [edge.r, edge.b + 20], 0.35);
    await cut([edge.l + 30, edge.t - 4], [edge.r - 30, edge.t + 4], 0.35);
    await clip.run(0.5);
  },
};

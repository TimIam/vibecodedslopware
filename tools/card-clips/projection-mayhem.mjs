// One evening at the Paper Street Picture House: the ticket line, the booth changeover on the cigarette burns, the audience.
export default {
  path: "/projection-mayhem/?new",
  viewport: [800, 450], crf: 29, poster: 7.5,
  css: "#toasts,#coach,#jobs,#keys,#pause,#chips,#prompt,#cross,#top{display:none!important}#game{top:0!important;height:100vh!important}#pip{bottom:12px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__pm && document.querySelector("#title.ready"), null, { timeout: 60000 });
    await page.evaluate(() => {
      const { G, sim, booth, ui } = __pm;
      G.flags.tut = 99; G.rep = 5; G.stock.candy = G.stock.candy.map(() => 12);
      const s3 = G.screens.find((s) => s.id === 3), f = "back-to-the-suture";
      G.prints[f] = { state: "built", quality: 1, mischief: [], days: 0, fresh: 1 }; s3.film = s3.poster = f; ui.paintPosters?.(); dispatchEvent(new Event("resize"));
      __pm.start();
      booth.projectorAction(3, "A").act(); booth.projectorAction(3, "B").act();
      sim.openDay();
      window.__sell = () => { const c = __pm.S.boxQ[0]; if (c && c.atFront) sim.sellTicket(c, { screen: 3, qty: c.qty }); };
      __pm.tp(-1.2, 0, 4.2, Math.PI - 0.35, 0.02);
      for (let i = 0; i < 1320; i++) { if (i % 90 === 0) __sell(); __pm.step(1); }
    });
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const walk = (x, y, z, yaw, pitch, dx = 0, dz = 0, dyaw = 0) => (f, t) => page.evaluate((a) => __pm.tp(...a), [x + dx * t, y, z + dz * t, yaw + dyaw * t, pitch]);
    const lobby = walk(-0.6, 0, 3.6, Math.PI + 0.3, 0.0, 0, 0.5);
    await clip.run(2.7, async (f, t) => { await lobby(f, t); if (f % 30 === 10) await page.evaluate(() => __sell()); });
    console.log(JSON.stringify(await page.evaluate(() => {
      const { G, booth, S } = __pm;
      for (let i = 0; i < 1500 && !booth.B[3].show.started; i++) { if (i % 20 === 0) __sell(); __pm.step(1); if (G.t >= booth.B[3].show.startAt) booth.projectorAction(3, "A")?.act?.(); }
      const n = S.customers.length;
      __pm.tp(-3.5, 3.2, -0.35, 0, 0);
      for (let i = 0; i < 1500 && booth.B[3].show.reelT < 28.8; i++) __pm.step(1);
      booth.B[3].show.breakAt = null;
      return [n, S.customers.map((c) => c.state), booth.B[3].show.reelT, G.t];
    })));
    const boothView = walk(-4.35, 3.2, -0.15, -0.42, -0.12, 0.1, -0.12, -0.02);
    await clip.run(1.2, boothView);
    await page.evaluate(() => __pm.booth.motorKey(3));
    await clip.skip(3.2);
    await clip.run(2.2, async (f, t) => { await boothView(f, t); if (f === 40) await page.evaluate(() => __pm.booth.changeKey(3)); });
    await clip.run(3.2, walk(-3.5 + 2.3, 0, -7.2, 0.26, 0.1, -0.05, -0.9, 0.03));
  },
};

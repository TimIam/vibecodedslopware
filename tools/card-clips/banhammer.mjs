// One shift, one cheater of each sort: with ore vision on, a miner tunnels straight to a diamond; in the arena a phantom
// only cheat clients can see is sent behind a fighter, who hits it; then the ban. Same seed, same crimes, every time.
// The panels are hidden because their text is too small on a card; the game's own keys and buttons do the rest.
export default {
  path: "/banhammer/?seed=5",
  viewport: [864, 486],
  poster: 8.1,
  css: "#app{inset:0!important}#bar,#left,#case,#chat,#view{visibility:hidden!important}#toast{top:auto!important;bottom:16px;font-size:30px!important;max-width:none!important;white-space:nowrap}",
  async setup(page) {
    await page.waitForFunction(() => window.__ban);
    await page.click("#start");
    await page.evaluate(() => { window.dispatchEvent(new Event("resize")); window.__clip.hold(); });
    // the same shift, run ahead, says when the miner reaches a diamond, and when the fighter's cheat next comes on for a while
    await page.evaluate(async () => {
      const { Sim } = await import("/banhammer/js/sim.js"), s = new Sim(5), at = (c) => s.players.findIndex((p) => p.cheat === c);
      window.__who = { xray: at("xray"), aura: at("aura") };
      while (s.t < 300 && !window.__dig) { s.step(); window.__dig = s.moments.find((m) => m.kind === "xray" && m.t1 > 60 && m.t1 - m.t0 > 5); }
      const p = s.players[window.__who.aura]; let since = 0;
      while (s.t < 400 && !window.__on) { s.step(); since = p.on && !(p.dead > 0) && s.inPen(p) ? since + 0.05 : 0; if (since > 4) window.__on = s.t - since; }
      __ban.skip(window.__dig.t1 - 3.4 - __ban.sim.t);
    });
  },
  async play(page, clip) {
    const who = await page.evaluate(() => window.__who), ease = (k) => k * k * (3 - 2 * k);
    const look = (o) => page.evaluate((o) => Object.assign(__ban.cam, o), o);
    await page.keyboard.press(String(who.xray + 1));
    await page.keyboard.press("x");
    await look({ op: 0.95, dist: 10, oy: 0.4, snap: true });
    await page.evaluate(() => { document.getElementById("toast").className = ""; });
    await clip.skip(0.3);
    await clip.run(3.4, (i, s) => look({ oy: 0.4 + s * 0.08 }));

    await page.keyboard.press("x");
    await page.keyboard.press(String(who.aura + 1));
    await page.evaluate(() => __ban.skip(window.__on - 2.5 - __ban.sim.t));
    await look({ op: 0.75, dist: 8, oy: 0.9, snap: true });
    await page.evaluate(() => { document.getElementById("toast").className = ""; });
    await clip.skip(0.2);
    await clip.run(0.7);
    await page.keyboard.press("g");
    await clip.run(3.3, (i, s) => look({ dist: 8 + ease(s / 3.3) * 1.5 }));
    await page.evaluate(() => { document.querySelector("[data-a=ban]").click(); document.querySelector("[data-v=aura]").click(); });
    await clip.run(2.8);
  },
};

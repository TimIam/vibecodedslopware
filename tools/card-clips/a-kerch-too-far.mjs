// A Sea Baby runs in under fire, a Flamingo hits the arch, then a span drops into the strait.
export default {
  viewport: [960, 540], poster: 10.2, crf: 28,
  css: ".site-topbar,#keys,#mini,#after,#log,#tele,#who,#warn,#mark{display:none!important}#hud{inset:0!important}",
  async setup(page) { await page.waitForFunction(() => window.__kf, null, { timeout: 60000 }); await page.evaluate(() => { const k = __kf; k.hold(true); k.begin({ ...k.OPS[1], night: false, sea: 2 }); k.target((t) => t.type === "pier" && t.x > 150 && t.x < 220); k.add("seababy"); k.add("seababy"); k.launch(); k.bot(); for (const g of k.W.guns) { g.dmg = 0; } k.step(50 * 30); }); },
  async play(page, clip) {
    const tick = () => page.evaluate(() => { __kf.step(1); __kf.draw(); });
    await clip.run(4.5, tick);
    await page.evaluate(() => { const k = __kf; k.begin({ ...k.OPS[0], night: false }); k.target((t) => t.type === "deck" && t.t.line === "rail" && t.t.kind === "span" && t.x > 200 && t.x < 260); k.add("flamingo"); k.launch(); k.bot(); while (k.me.p[2] > 900) k.step(1); k.view.look = null; });
    await clip.run(3.2, tick);
    await page.evaluate(() => { const k = __kf; while (k.me.alive) k.step(1); k.W.bridge.parts.filter((p) => p.kind === "span" && p.line === "rail" && p.x > 200 && p.x < 260).forEach((p) => { p.dmg = 1; k.W.bridge.fail(p); }); k.orbitAt({ p: [225, 24, 0], r: 150, h: 16, a: 0.7, spin: 0.1, snap: 1 }); k.view.look = null; });
    await clip.run(5, tick);
  },
};

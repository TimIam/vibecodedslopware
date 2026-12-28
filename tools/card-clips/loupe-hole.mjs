// A natural diamond under the lamps, then ruby silk, a flame-fusion ruby's bubbles and CVD strain, from the reference trays.
export default {
  viewport: [800, 450],
  poster: 3.2,
  crf: 26,
  css: "body{padding:0!important}#side,#knobs,#lamps,#marks,#say,#ring{display:none!important}main{display:block!important;height:450px!important;overflow:hidden}#bench,#stage{display:block!important;position:static!important;padding:0!important;container-type:normal!important}#view{position:fixed!important;left:0!important;top:-175px!important;width:800px!important;height:800px!important;transform:none!important;visibility:visible!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__lh, null, { timeout: 60000 });
    await page.evaluate(() => { __lh.vault("dnat"); const s = __lh.scope; s.spp = 2; s.resize(); s.mag = 11; s.touch(); });
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const tilt = (a, b) => page.evaluate(([a, b]) => { const s = __lh.scope, G = __lh.G; s.rot = G.mm(G.rotX(a), G.rotY(b)); s.touch(); }, [a, b]);
    await clip.run(1.5, (i) => tilt(-0.25 + i * 0.006, 0.3 - i * 0.0075));
    await page.evaluate(() => __lh.showTag("crystal"));
    await clip.run(2);
    for (const [k, t, n] of [["rnat", "silk", 1.7], ["enat", "threephase", 1.5], ["cearly", "straincvd", 1.2]]) {
      await page.evaluate(([k, t]) => { __lh.vault(k); __lh.showTag(t); }, [k, t]);
      await clip.run(n);
    }
  },
};

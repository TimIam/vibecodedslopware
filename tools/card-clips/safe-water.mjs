// Into the stereoscope and out in Camelot: the walk to the stake, the brass orrery set for the right day, and the eclipse it brings on.
export default {
  viewport: [800, 450], crf: 27, poster: 3.6,
  css: "#view{top:0!important;height:100vh!important}#vignette,#stereo{inset:0!important}#sub,#hud,#label{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__sw && !document.querySelector("#tBegin").hidden, null, { timeout: 60000 });
    await page.click("#tBegin");
    await page.evaluate(() => {
      dispatchEvent(new Event("resize"));
      // click the thing at this spot whose click handler matches
      window.__use = (re, i = 0) => __sw.W.hots.map((o) => [o, o.userData.hot]).filter(([, h]) => h.nodes?.includes(__sw.state.node) && re.test(String(h.click)))[i][1].click();
      __sw.activate("study", "s_scope");
      __use(/insertCard/, 2); // the Camelot card
      __sw.activate("study", "s_center", 315);
    });
    await page.waitForTimeout(1000);
  },
  async play(page, clip) {
    const use = (re, i) => page.evaluate(([s, n]) => { __use(new RegExp(s), n); }, [re, i]);
    await page.keyboard.press("ArrowUp");
    await clip.run(0.8);
    await use("api\\.travel", 0);
    await clip.skip(0.45);
    await clip.run(2.1);
    await page.keyboard.press("ArrowUp");
    await clip.run(1.5);
    // the workbench: the year to the Crab, the moon to new, the dragon to meet them, then the handle
    await page.evaluate(() => { __sw.activate("court", "k_orrery"); for (let i = 0; i < 3; i++) __use(/stepKnob/, 1); });
    await clip.skip(1);
    for (const knobs of [[0, 1], [0, 1, 2], [0, 1, 2]]) { for (const k of knobs) await use("stepKnob", k); await clip.run(0.45); }
    await use("pullLever", 0);
    await clip.run(0.8);
    // the shadow crosses the sun
    await clip.skip(6);
    await clip.run(3.2);
  },
};

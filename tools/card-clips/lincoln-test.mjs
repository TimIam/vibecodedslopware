// Two busts turn side by side, one is picked, the plaques name the sculptors. No vote leaves this machine.
export default {
  path: "/lincoln-test/", viewport: [960, 540], poster: 1.5,
  css: "#duel header p,#note{display:none!important}#duel{min-height:488px!important;padding-top:8px!important}#duel h1{font-size:30px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__lt?.now?.busts, null, { timeout: 60000 });
    await page.evaluate(async (pair) => {
      const p = pair.map((id) => __lt.entries.find((e) => e.id === id)), n = __lt.now;
      n.a = p[0].id; n.b = p[1].id; n.busts = await Promise.all(p.map((e) => __lt.V.load(e)));
      n.busts.forEach((b, i) => __lt.view.set(i, b)); __lt.view.reset(); __lt.view.sign(false);
    }, PAIR);
  },
  async play(page, clip) {
    await clip.run(3.4);
    await page.evaluate(() => __lt.choose("a"));
    await clip.run(4.6);
  },
};
const PAIR = ["claude-fable-5-2", "claude-opus-5-6"];

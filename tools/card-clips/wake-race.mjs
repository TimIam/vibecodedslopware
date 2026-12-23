// A storm race. The player's ski is steered by the same driver code as its rivals (the page has no bot switch,
// so this copy of game.js gets one while recording).
export default {
  viewport: [800, 450],
  crf: 32,
  poster: 2,
  async setup(page) {
    await page.route("**/wake-race/game.js", async (route) => {
      const r = await route.fetch();
      const js = (await r.text()).replace("const buttons=r===me?controls:ai(track,r,i,riders);", "const buttons=ai(track,r,r===me?1:i,riders);");
      await route.fulfill({ response: r, body: js + "\nwindow.__wr={get me(){return me},get riders(){return riders},get track(){return track}};" });
    });
    await page.reload();
    await page.addStyleTag({ content: "body{padding:0!important}#game{top:0!important;height:100%!important}.site-topbar,#pause,#hint{display:none!important}" });
    await page.waitForFunction(() => window.__wr);
    await page.click("#solo");
    await page.waitForTimeout(2500);
    await page.click("#launch");
    await page.waitForTimeout(6500);
  },
  async play(page, clip) {
    const log = [];
    await clip.run(9, async (i) => { if (i % 15 == 0) log.push(await page.evaluate(() => { const m = __wr.me; return [m.y.toFixed(1), m.spins, m.v | 0, m.wipe.toFixed(1)].join("/"); })); });
    if (process.env.LOG) console.log(log.join(" "));
  },
};

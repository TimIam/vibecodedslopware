// Solo in the Abyss, played with the real controls: W to close in, the mouse dragged side to side to swing.
// The walk to the middle of the pit is left out; then the first bout, and the start of the next.
export default {
  viewport: [800, 450],
  crf: 29,
  poster: 1.8,
  css: "body{padding:0!important}#stage{height:100vh!important}#message,#gear,#exit,#condition,#foeCondition{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => !document.getElementById("solo").disabled, null, { timeout: 30000 });
    await page.click("#solo");
    await page.waitForTimeout(500);
    await page.evaluate((s) => { Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }, +(process.env.SEED || 11));
  },
  async play(page, clip) {
    let n = 0;
    const swing = async () => { n++; await page.mouse.move(400 + 90 * Math.sin(n * 0.3), 225 + 25 * Math.cos(n * 0.3)); };
    const over = () => page.evaluate(() => !document.getElementById("result").hidden);
    const bout = async (walk, longest) => {
      await page.keyboard.down("w");
      await page.mouse.move(400, 225); await page.mouse.down();
      for (let i = 0; i < walk * 30; i++) { await swing(); await clip.skip(1 / 30); }
      let t = 0;
      for (; t < longest && !(await over()); t += 0.1) await clip.run(0.1, swing);
      if (process.env.LOG) console.log("bout", t.toFixed(1), await page.evaluate(() => document.getElementById("foeHp").value + "/" + document.getElementById("myHp").value));
      await page.mouse.up(); await page.keyboard.up("w");
      return t;
    };
    const t = await bout(1.9, 6.5);
    if (t < 6.4 && await over()) { await page.evaluate(() => document.getElementById("again").click()); await bout(1.9, 9 - t); }
  },
};

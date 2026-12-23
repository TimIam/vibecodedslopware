// The crew walks into the interference in a studio and fights it, then faces a boss. Same screen as the album games.
import { crop } from "./3030.mjs";
const H = "__da";
export default {
  viewport: [768, 432], css: crop(40), poster: 5,
  async setup(page) {
    await page.waitForFunction("window.__da?.scene?.()&&__da.menu");
    await page.evaluate("__da.manual(true)");
  },
  async play(page, clip) {
    const run = (s) => clip.run(s, () => page.evaluate(() => { __da.bot = __da.scene().startsWith("battle"); __da.step(2); }));
    await page.evaluate(async () => {
      const PT = await import("/dead-air-opus56/js/party.js"), { worldScene } = await import("/dead-air-opus56/js/world.js");
      window.__PT = PT; window.__battle = (await import("/dead-air-opus56/js/battle.js")).battleScene;
      PT.newSlot(); const s = __da.data.slot; s.lv = 7; PT.join("gil"); PT.join("ruth"); PT.healAll();
      Object.assign(s, { map: "weather", at: [13, 14], face: "up" });
      Object.assign(s.flags, { gil: true, ruth: true, weather: true });
      __da.go(worldScene(), "field:weather"); __da.step(30);
      for (let i = 0; i < 60; i++) { if (__da.cur().dialog?.active) __da.tap("a"); __da.step(4); await null; }
      __da.cur().goal = { at: [7, 10], adj: false };
    });
    await page.addStyleTag({ content: crop(40) });
    await run(2.6);
    for (const [boss, from, y] of [["casserole", 3, 23], ["hosts", 5, 23]]) {
      await page.evaluate(([boss, from]) => {
        __PT.healAll(); __da.go(window.__battle(boss, () => {}), "battle:" + boss); __da.bot = true; __da.step(from * 60);
      }, [boss, from]);
      await page.addStyleTag({ content: crop(y) });
      await run(3.2);
    }
  },
};

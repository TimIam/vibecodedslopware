// A computer match with a seed known to have a flurry of saves and a goal, then a knockout.
const GOAL = 1528, KO = 4106;
const jump = (page, tick) => page.evaluate((tick) => {
  const { G, SIM } = window.__pa;
  while (G.S.tick < tick) SIM.step(G.S, 1 / 60);
  G.evCur = Math.max(G.evCur, ...G.S.ev.map((e) => e.i));
  G.banner = null; G.hintT = 0; G.shake = G.cheer = 0;
}, tick);

export default {
  viewport: [960, 540],
  css: "#wrap{top:0!important}#ui{display:none!important}",
  poster: 4.6,
  async setup(page) {
    await page.waitForFunction(() => window.__pa);
    await page.evaluate(() => dispatchEvent(new Event("resize")));
  },
  async play(page, clip) {
    await page.evaluate(() => {
      const { G, SIM, startMatch } = window.__pa;
      document.getElementById("game").requestPointerLock = null; // no "click the rink" hint
      startMatch({ periodLen: 90, diff: 2, seed: 4, teams: [0, 1], humans: [{ team: 0, name: "YOU" }] }, "solo");
      SIM.dropController(G.S, 0);
    });
    await jump(page, GOAL - 250);
    await clip.run(5.5);
    await jump(page, KO - 190);
    await clip.run(4.2);
  },
};

// The arcade: in through the door, down the aisle, along two machines, then a coin in and the game starts on the cabinet.
const PLAY = "snowbodys-safe"; // the machine that gets the coin

export default {
  path: "/the-arcade/",
  viewport: [960, 540],
  crf: 28,
  poster: 3.6,
  css: "#hint,#tip{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__arcade && document.getElementById("loading").hidden, null, { timeout: 80000 });
    // Pressing HD twice keeps full quality: the arcade then stops lowering it by itself on a slow frame.
    await page.evaluate(() => { const hd = document.getElementById("btn-hd"); hd.click(); hd.click(); });
    await page.waitForTimeout(6000);
    const at = await page.evaluate((slug) => {
      const a = window.__arcade, list = a.plan.machines, i = list.findIndex((m) => m.game.slug === slug);
      a.walker.place(0, a.plan.startZ + 1.6, 0, -0.34);
      a.walker.pos.y = 3.5;
      return { i, after: list[i + 1]?.game.name, name: list[i]?.game.name, zone: list[i]?.zone.name, startZ: a.plan.startZ, endZ: a.plan.endZ };
    }, PLAY);
    if (process.env.LOG) console.log(JSON.stringify(at));
    if (at.i < 0) throw new Error(`no machine for ${PLAY}`);
    this.after = at.after;
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const go = (z, seconds, pitch) => page.evaluate(([z, duration, pitch]) => {
      const w = window.__arcade.walker;
      w.go(w.pos.clone().set(0, 1.62, z), { yaw: 0, pitch }, { duration, arc: 0 });
    }, [z, seconds, pitch]);
    await go(1.7, 2.4, -0.045);
    await clip.run(2.4);
    await go(-4.5, 2.2, -0.05);
    await clip.run(2.2);
    // picking a name from the machine list flies there
    await page.evaluate((name) => [...document.querySelectorAll("#list button.row")].find((b) => b.querySelector("b").textContent === name).click(), this.after);
    await clip.run(2.2);
    await page.keyboard.press("ArrowLeft");
    await clip.run(1.7);
    await page.evaluate(() => document.getElementById("panel-play").click());
    await clip.run(1.5);
    await page.waitForTimeout(5000); // the game loads in real time
    await clip.skip(1);
    await clip.run(2.2);
  },
};

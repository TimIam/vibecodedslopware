// Three short flights by the game's own autopilot: a balloon in the Gull, the rocket belt taking off, a skydive hoop.
// Each cut starts when the next target is `away` metres off.
const start = (page, id) => page.evaluate((id) => { __fr.start(id); __fr.fly(); __fr.bot = true; }, id);
const away = (page) => page.evaluate(() => { const r = __fr.run, n = r.next, c = r.craft; return Math.hypot(n.x - c.x, (n.y ?? c.y) - c.y, n.z - c.z); });
async function until(page, clip, metres) { for (let i = 0; i < 160 && await away(page) > metres; i++) await clip.skip(0.25); }
export default {
  viewport: [800, 450],
  crf: 28,
  poster: 1.2,
  css: "body{padding:0!important;--nav:0px!important}#game{top:0!important;height:100%!important}#hKeys,#hMsg,#flightRadio{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__fr);
    await page.waitForTimeout(3000);
    await page.evaluate(() => __fr.unlockAll());
    await start(page, "l2-plane");
    await page.waitForTimeout(3000);
  },
  async play(page, clip) {
    await until(page, clip, 85);
    await clip.run(3.6);
    await start(page, "l3-jetpack");
    await clip.skip(1);
    await clip.run(2.8);
    await start(page, "l1-sky");
    await clip.skip(6);
    await until(page, clip, 110);
    await clip.run(3);
  },
};

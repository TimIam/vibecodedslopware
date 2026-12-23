// Battles are won by hand here: riff, sample the next attack, then a remix against the last boss.
export default {
  viewport: [960, 540], poster: 4.9,
  css: "canvas{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important}",
  async setup(page) {
    await page.waitForFunction("loaded");
    await page.evaluate("g.crew=[true,true,true];muted=true;fight(1);battle.mp=2");
    await page.waitForTimeout(600);
  },
  async play(page, clip) {
    const go = async (i) => { await page.evaluate(`sel=${i};accept()`); };
    await go(0); await clip.run(1.9);
    await go(1); await clip.run(2);
    await page.evaluate("fight(3);battle.mp=3;battle.hp=90"); await clip.skip(0.5);
    await go(2); await clip.run(2.1);
    await go(0); await clip.run(1.8);
  },
};

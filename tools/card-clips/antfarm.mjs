// The farm page itself. Its own simulation is run ahead for a while, so the lone queen has a working colony, then the picture eases in on her.
export default {
  path: "/antfarm/farm.html", viewport: [960, 540], poster: 2, crf: 29,
  css: "#tools,#menuBtn,#panel,#toast,#stats,#card,.site-topbar{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__af?.baked, null, { timeout: 60000 });
    for (let k = 0; k < 26; k++) await page.evaluate((k) => { const f = window.__af; f.S.colony = 60; if (k % 3 === 0) f.act(["sugar", "seeds", "honey"][k % 9 / 3], f.home.x + (k % 2 ? 1 : -1) * 200, 20); for (let i = 0; i < 1200; i++) f.sim(.033); }, k);
    console.log(await page.evaluate(() => window.__af.ants.length));
    await page.waitForTimeout(4000);
  },
  async play(page, clip) {
    await page.evaluate(() => { const f = window.__af; f.act("sugar", f.home.x + 150, 20); f.act("seeds", f.home.x - 190, 20); });
    await clip.run(3);
    await page.evaluate(() => { const f = window.__af, z = 2.3; f.cam.tz = z; f.cam.tx = f.home.x - f.W / z / 2; f.cam.ty = f.home.y - f.H / z / 2; });
    await clip.run(6);
  },
};

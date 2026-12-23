// The brick walk-up on a snowy evening: two living rooms seen from across the street, then the whole building.
const pick = `(() => { const v = window.__vy; return v.world.units.map((u) => [u.name, v.director.score(u), u.residents.map((p) => p.label + ":" + p.pose + (p.hidden ? "-" : "")).join(",")]).sort((a, b) => b[1] - a[1]); })()`;
export default {
  path: "/voyeur/?t=18:40&date=2026-12-12&weather=snow&seed=7", viewport: [960, 540], poster: 2, crf: 28,
  css: "#hud,#clockbox,#tag,#toast,#help{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__vy, null, { timeout: 60000 }); await page.waitForTimeout(2000);
    await page.evaluate(() => { window.__vy.world.demo("party"); window.__vy.director.auto = false; });
    for (let i = 0; i < 40; i++) await page.evaluate(() => window.__vy.step(5));
    await page.waitForTimeout(500);
    console.log(JSON.stringify(await page.evaluate(pick)));
  },
  async play(page, clip) {
    const cut = (n) => page.evaluate((n) => { const v = window.__vy, d = v.director; const u = v.world.units.map((u) => [d.score(u), u]).sort((a, b) => b[0] - a[0])[n][1]; d.focus(u, 60); d.cur.copy(d.pos); d.curT.copy(d.tgt); }, n);
    await cut(0); await clip.run(3.5); await cut(1); await clip.run(3);
    await cut(2); await clip.run(2.5);
  },
};

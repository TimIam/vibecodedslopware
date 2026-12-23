// The painted scene fills the frame; the story page is cut down to its title and choices on top of it.
export default {
  viewport: [1280, 720],
  poster: 2.9,
  css: `body{overflow:hidden}.fabs,#sheetShade,.side>.card:not(#stats),.side>.tools,.site-topbar{display:none!important}
.wrap{display:block!important;padding:0!important;margin:0!important;max-width:none!important}
#scene{position:fixed!important;left:-80px;top:0;width:1440px!important;height:720px!important;max-width:none!important;border:0!important;aspect-ratio:auto!important}
.page{position:fixed!important;left:26px;top:26px;width:max-content;max-width:820px;min-height:0!important;padding:12px 24px 18px!important;z-index:3}
.page h2{font-size:58px!important}.page .where,.page p,.page small,.page blockquote,.page .choices .btn:nth-child(n+2){display:none!important}
.page .choices{margin-top:8px!important}.page .btn{font-size:36px!important;padding:8px 24px!important}
.page:has(.grid){left:auto;right:26px;width:600px;text-align:center}.page:has(.grid) .choices{display:none!important}.page .grid{margin:6px auto 0!important;max-width:none!important;width:100%!important}.page .cell{font-size:44px!important}
body:has(.grid) .side{display:none!important}
.side{position:static!important}#stats{position:fixed!important;right:26px;top:26px;width:330px;z-index:2;font-size:30px!important}#stats .kv:first-child{display:none!important}#stats .stat{grid-template-columns:100px 1fr 50px!important}`,
  async setup(page) {
    await page.waitForFunction(() => typeof stageDay === "function" && typeof dig === "function");
    await page.evaluate(() => { let q = 11; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; });
    await page.evaluate(() => { S = fresh(); Object.assign(S, { day: 2, mi: 215, items: { blankets: 1, pipe: 1 }, seat: "top" }); hud(); stageDay(); });
    await page.waitForTimeout(800);
  },
  async play(page, clip) {
    const click = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel);
    await clip.run(0.3);
    await click(".choices .btn"); // Ride on: a day on the road, then the pony rider goes by
    await clip.run(4);
    await page.evaluate(() => { initMarket(); dig("humboldt"); hud(); });
    for (const i of [15, 9, 8, 2, 4]) { await clip.run(0.45); await click(`.cell[data-i="${i}"]`); }
    await clip.run(0.6);
    await page.evaluate(() => volcano());
    await clip.run(2);
  },
};

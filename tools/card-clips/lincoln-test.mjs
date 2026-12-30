// The three ways to judge: stars in the gallery, a knockout match, then the tier list fills up. Nothing leaves this machine.
export default {
  path: "/lincoln-test/", viewport: [960, 540], poster: 6.6,
  css: "#ask,#motto,#critic,#bar{display:none!important}#play header{padding-top:8px!important}#play h1{font-size:26px!important}#modes{margin-top:6px!important}#wall{padding-top:10px!important}.tier h2{min-height:0!important;font-size:26px!important;padding:2px!important}.tier[data-n='0'] h2{font-size:14px!important}.tier.shut h2{min-height:30px!important}.tier ul{min-height:66px;padding:1px 4px!important}.tier.shut ul{min-height:0}.chip{width:56px!important}#rows{margin-top:8px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__lt, null, { timeout: 60000 });
    await page.evaluate(async ([order, tiers]) => {
      const m = __lt.my, known = [...order, ...m.order.filter((id) => !order.includes(id))];
      m.order.splice(0, m.order.length, ...known); m.duels.length = 0; __lt.go("gallery"); __lt.change([]);
      window.__clip = tiers;
      await Promise.all(known.slice(0, 4).map((id) => __lt.V.load(__lt.entries.find((e) => e.id === id))));
      await Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); }));
    }, [ORDER, TIERS]);
  },
  async play(page, clip) {
    await clip.run(0.5);
    for (const [i, n] of [[0, 5], [1, 3], [2, 0]]) { await page.evaluate(([i, n]) => __lt.change(__lt.rate(__lt.my.picks, __lt.my.order[i], n)), [i, n]); await clip.run(0.45); }
    await page.evaluate(() => __lt.go("knock")); await page.waitForFunction(() => !document.querySelector(".pick").disabled); await clip.run(1.7);
    await page.evaluate(() => __lt.judge(0)); await page.waitForFunction(() => !document.querySelector(".pick").disabled); await clip.run(0.9);
    await page.evaluate(() => { __lt.my.duels.length = 0; __lt.change([]); __lt.go("tiers"); }); await clip.run(0.3);
    for (let i = 0; i < TIERS.length; i++) { await page.evaluate((i) => { const [id, n] = window.__clip[i]; __lt.change(__lt.place(__lt.my.picks, id, n, 99)); }, i); await clip.run(0.17); }
    await clip.run(1.2);
  },
};
const ORDER = ["claude-opus-5-6", "claude-sonnet-4-6", "claude-haiku-4-5", "gpt-6-3-astra", "claude-fable-5-2"];
const TIERS = [["claude-haiku-4-5", 0], ["gpt-6-3-astra", 5], ["claude-sonnet-4-6", 1], ["claude-opus-5-6", 5], ["claude-opus-4-8", 2], ["claude-fable-5-2", 4], ["claude-haiku-5-5", 1], ["claude-mythos-5-2", 4], ["claude-opus-4-5", 0], ["claude-sonnet-5-6", 4], ["claude-fable-5", 3], ["claude-opus-5-5", 5], ["claude-sonnet-5", 1], ["claude-mythos-5-1", 3], ["claude-opus-4-7", 2], ["gpt-6-2-sol", 5], ["gpt-6-luna", 1], ["gpt-6-2-astra", 3]];

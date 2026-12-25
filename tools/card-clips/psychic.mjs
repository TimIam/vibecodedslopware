// Three tarot spreads: she shuffles, the cards are dealt on this device, and turned over.
// Her written reading comes from a live service that is blocked here, so the text box is blanked where that answer would be.
export default {
  viewport: [960, 540],
  poster: 2.6,
  css: `h1,.sub,footer,.startover{display:none!important}main{padding-top:22px!important;margin-top:0!important}#dialog{margin:0 0 8px!important;zoom:.8;min-height:0!important;height:180px!important}
    .noanswer #d-label,.noanswer #d-text,.noanswer .panel .menu{visibility:hidden}.table{padding-top:30px!important;flex-wrap:nowrap!important;zoom:1.5}.table.horseshoe{zoom:1}`,
  async setup(page) { await page.waitForTimeout(3500); },
  async play(page, clip) {
    const tap = async (text) => {
      for (let i = 0; i < 40; i++) {
        if (await page.evaluate((t) => { const b = [...document.querySelectorAll(".panel:not(.leave) .item")].find((x) => x.textContent.includes(t)); b?.click(); return !!b; }, text)) return;
        await clip.skip(0.1);
      }
      throw new Error("no button " + text);
    };
    for (const spread of ["Horseshoe", "Past", "Slop"]) {
      await page.evaluate(() => document.body.classList.remove("noanswer"));
      await tap("Tarot"); await clip.skip(0.3);
      const names = await page.evaluate(() => [...document.querySelectorAll(".panel:not(.leave) .item b")].map((b) => b.textContent));
      await tap(names.find((n) => n.includes(spread)) ?? names[spread === "Past" ? 1 : 2]); await clip.skip(0.3);
      await tap("No question"); await clip.skip(0.15);
      await page.evaluate(() => scrollTo(0, 0));
      await clip.run(1.35);
      await page.click("#dialog"); await clip.run(0.1);
      await page.evaluate(() => document.body.classList.add("noanswer"));
      await page.click("#dialog");
      await clip.run(1.6);
      await tap("Try again"); await clip.skip(0.3);
    }
  },
};

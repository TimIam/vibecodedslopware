// The player at work: tracks picked from the list, the combat layer, a re-sort by epicness, then the sound effect buttons.
const rest = (page) => page.mouse.move(1, 1);
export default {
  viewport: [656, 369], clock: "real", crf: 28, poster: 3,
  // Track notes are too small to read on a card: names, places and rating bars only.
  css: "#tracks .desc,#tracks .meta,.fx small{display:none!important}.trk{align-items:center!important}main{padding-bottom:90px!important}.fx{grid-template-columns:repeat(3,1fr)!important}.fx button{font-size:17px!important;padding:12px 14px!important}",
  async setup(page) {
    // Have the chip play out the three tracks used, so that switching is instant.
    const names = await page.$$eval("#tracks h3", (h) => h.map((x) => x.textContent));
    for (const i of [0, 1, 2]) {
      await page.locator("#tracks .play").nth(i).click();
      await page.waitForFunction((n) => document.querySelector("#tracks .trk.on .play")?.textContent === "❚❚" && document.querySelector("#npName").textContent === n, names[i], { timeout: 50000 });
    }
    await page.evaluate(() => scrollTo(0, document.querySelector(".sorts").getBoundingClientRect().top + scrollY - 10));
    await page.locator("#tracks .play").nth(0).click();
    await rest(page);
  },
  async play(page, clip) {
    const track = (i) => page.evaluate((i) => document.querySelectorAll("#tracks .play")[i].click(), i);   // no scrolling into view
    const glide = (sel, secs) => page.evaluate(([sel, secs]) => {
      const from = scrollY, to = document.querySelector(sel).getBoundingClientRect().top + scrollY - 12, t0 = performance.now();
      (function go() { const k = Math.min(1, (performance.now() - t0) / 1000 / secs), e = k * k * (3 - 2 * k); scrollTo(0, from + (to - from) * e); if (k < 1) requestAnimationFrame(go); })();
    }, [sel, secs]);
    await clip.run(0.5); await track(1);
    await clip.run(0.9); await glide("#tracks .trk:nth-child(2)", 0.5); await clip.run(0.3); await track(2);
    await clip.run(0.9); await page.click("#combat");
    await clip.run(0.6); await glide(".sorts", 0.5); await clip.run(0.6); await page.click('[data-sort="epicness"]');
    await clip.run(0.9); await page.click('[data-sort="creepiness"]');
    await clip.run(0.9); await glide("#fx", 0.7);
    await clip.run(0.8);
    for (const i of [1, 5, 3, 7, 0, 4, 8, 2]) { await page.locator("#fx button").nth(i).click(); await clip.run(0.3); }
  },
};

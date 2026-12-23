// The four album games and Dead Air share one engine: a 256x224 screen and a hook object with a frame-by-frame mode.
// `album` plays cuts from several stages with each stage's own bot. The screen is taller than 16:9, so every cut
// says which row of the screen is at the top of the picture.
export const crop = (y) => `#wrap{top:${-y * 3}px!important;left:0!important;right:auto!important;bottom:auto!important;width:768px!important;height:672px!important}#pad{display:none!important}html,body{background:#000!important}`;
export const album = (slug, hook, cuts, extra = {}) => ({
  viewport: [768, 432], css: crop(cuts[0].y), ...extra,
  async setup(page) {
    await page.waitForFunction((h) => window[h]?.scene?.() && window[h].menu, hook);
    await page.evaluate((h) => window[h].manual(true), hook);
  },
  async play(page, clip) {
    for (const c of cuts) {
      await page.addStyleTag({ content: crop(c.y) });
      await page.evaluate(async ([slug, hook, c]) => {
        const d = window[hook], { stageScene } = await import(`/${slug}/js/stage.js`), { STAGES } = await import(`/${slug}/js/stages/index.js`);
        const now = Date.now; Date.now = () => c.seed || 3030; // the same run every time
        d.bot = false;
        d.go(stageScene(STAGES[c.stage], { startRound: c.round || 0, onWin() {}, onQuit() {} }), "stage:" + c.stage);
        for (let i = 0; i < 400 && d.cur().phase !== "play"; i++) { if (d.cur().phase === "card") d.tap("a"); d.step(1); }
        Date.now = now;
        d.bot = true;
        d.step(Math.round(c.from * 60));
      }, [slug, hook, c]);
      await clip.run(c.secs, () => page.evaluate((h) => { window[h].step(2); }, hook));
    }
  },
});
export default album("3030", "__d3", [
  { stage: "turbulence", from: 18.5, secs: 3.2, y: 44 },
  { stage: "mech", from: 12, secs: 3.2, y: 14 },
  { stage: "contact", from: 18, secs: 2.6, y: 78 },
], { poster: 1.5, crf: 30 });

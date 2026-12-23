// Eight days of bad choices, picked with the mouse: the cash and the bars go the wrong way.
export default {
  viewport: [960, 540],
  crf: 28,
  poster: 3,
  css: "body{padding:0!important;overflow:hidden}main{padding:10px 0 0!important;width:97%!important}.ticker,.log,footer{display:none!important}.layout{gap:10px!important;grid-template-areas:'street stats' 'event event'!important}.scene{aspect-ratio:2.5!important}.event{padding:10px 18px 12px!important}.event h3{margin:3px 0!important}.actions{padding-top:9px!important}.choice{padding-block:8px 11px!important}",
  async setup(page) { await page.waitForTimeout(1500); },
  async play(page, clip) {
    for (const k of [0, 1, 0, 2, 0, 1, 2, 0]) {
      await page.hover(`#event [data-choice="${k}"]`);
      await clip.run(0.45);
      await page.mouse.down(); await page.mouse.up();
      await clip.run(0.55);
    }
  },
};

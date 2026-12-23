// The live player with its real footage, framed on the middle windows. Crime scenes are switched off for the card.
export default {
  path: "/across-the-courtyard/player.html?seed=7&weather=Rain", viewport: [1280, 720], clock: "real", poster: 4, crf: 28,
  css: "nav{display:none!important}canvas{transform:scale(2.3);transform-origin:42% 40%}",
  async setup(page) { await page.evaluate(() => { document.querySelector("#mysteries").checked = false; document.querySelector("#density").value = 10; }); await page.waitForTimeout(12000); },
  async play(page, clip) { await clip.run(9); },
};

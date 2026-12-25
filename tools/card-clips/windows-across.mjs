// The live scene, framed on the roof and top floors of the building while a UFO visits, then on the street door for a pizza.
export default {
  path: "/windows-across/windows.html?season=winter&weather=snow&event=ufo&advance=60#embed", viewport: [1600, 900], poster: 3, crf: 28,
  css: "canvas{transform:scale(2.1);transform-origin:32% 0%}",
  async setup(page) { await page.waitForTimeout(1500); },
  async play(page, clip) { await clip.run(9); },
};

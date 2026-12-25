// The rain full frame, exactly as the screensaver shows it.
export default {
  path: "/matrix/rain.html#embed", viewport: [640, 360], poster: 4, crf: 31,
  async setup(page) { await page.waitForTimeout(8000); },
  async play(page, clip) { await clip.run(7); },
};

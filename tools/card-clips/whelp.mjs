// The page has no moving demo and there are no in-game screenshots, so this is a camera moving over the page's own
// picture: the mockup of the addon's windows (preview.png, 1040x520). Nothing in the picture is changed or added.
// Stops: seconds to get there, seconds to stay, then the part of the picture shown: left, top, width.
const STOPS = [
  [0, 1.1, 20, 26, 366],    // a player's tooltip: 1.7 stars and a Consumer Alert
  [0.8, 1, 86, 198, 400], // after the dungeon: rate your party
  [0.9, 1.3, 532, 14, 490], // the player's page
  [1.3, 1.5, 532, 238, 490], // its reviews
];

export default {
  path: "/whelp/", viewport: [640, 360], poster: 3.9, crf: 24,
  async setup(page) {
    await page.evaluate(async () => {
      const im = document.querySelector("figure img");
      im.loading = "eager"; await im.decode();
      document.body.replaceChildren(im);
      document.body.style.cssText = "margin:0;overflow:hidden;background:#141a17";
      im.style.cssText = "position:fixed;left:0;top:0;width:1040px;height:520px;max-width:none;border:0;border-radius:0;transform-origin:0 0;will-change:transform";
      window.__look = (x, y, w) => { const k = 640 / w; im.style.transform = `scale(${k}) translate(${-x}px,${-y}px)`; };
    });
  },
  async play(page, clip) {
    let at = STOPS[0].slice(2);
    for (const [move, stay, ...to] of STOPS) {
      const from = at;
      const look = (k) => page.evaluate((v) => window.__look(...v), from.map((a, i) => a + (to[i] - a) * k));
      if (move) await clip.run(move, (_, s) => { const k = Math.min(1, (s + 1 / 30) / move); return look(k * k * (3 - 2 * k)); });
      // a slow push in while it stays, so the picture never stands still
      await clip.run(stay, (_, s) => { const w = to[2] * (1 - 0.02 * s / stay); at = [to[0] + (to[2] - w) / 2, to[1] + (to[2] - w) * 9 / 32, w]; return page.evaluate((v) => window.__look(...v), at); });
    }
  },
};

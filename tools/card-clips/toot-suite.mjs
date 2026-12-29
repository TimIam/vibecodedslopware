// Three cuts: flipping over and tooting a goat flat, the crane hook below decks, then the captain's kick and a toot that spins him.
const act = (page, i, x, y = 0, js = "") => page.evaluate(([i, x, y, js]) => { for (const k in __ts.keys) __ts.set(k, 0); __ts.start(i); __ts.curtain(1); __ts.tp(x, y); __ts.cam.position.x = i === 2 ? 7 : x + 2; __ts.freeze(); __ts.step(30); (0, eval)(js); __ts.freeze(false); }, [i, x, y, js]);
// keys: [second, key, down]
const run = (page, clip, s, keys) => { const left = [...keys]; return clip.run(s, async (f, t) => { while (left.length && left[0][0] <= t) { const [, k, v] = left.shift(); await page.evaluate(([k, v]) => __ts.set(k, v), [k, v]); } }); };
export default {
  viewport: [800, 450], poster: 1.9, crf: 28,
  css: "body{padding:0!important}#film,#say,#hud,#touch{display:none!important}",
  async setup(page) { await page.waitForSelector("html[data-ready]"); await act(page, 0, 8); },
  async play(page, clip) {
    await run(page, clip, 3.4, [[0, "right", 1], [0.15, "jump", 1], [0.5, "jump", 0], [0.75, "right", 0], [0.75, "left", 1], [1.15, "left", 0], [1.15, "right", 1], [1.75, "toot", 1], [1.9, "toot", 0]]);
    await act(page, 1, 45); await run(page, clip, 3, [[0, "right", 1], [0.12, "jump", 1], [0.7, "jump", 0], [2.5, "jump", 1]]);
    await act(page, 2, 3, 0, "__ts.s.boss.x=9;__ts.s.boss.state='kickW';__ts.s.boss.t=0.1");
    await run(page, clip, 3.4, [[0.5, "jump", 1], [0.5, "right", 1], [0.9, "jump", 0], [1.05, "right", 0], [1.25, "left", 1], [1.4, "left", 0], [2.0, "toot", 1], [2.1, "toot", 0]]);
  },
};

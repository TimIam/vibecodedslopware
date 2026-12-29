// Three cuts: lying flat under a goat, then tooting him flat, turning sideways to climb into the background, then the captain's kick and a toot that spins him.
const act = (page, i, x, y = 0, js = "") => page.evaluate(([i, x, y, js]) => { for (const k in __ts.keys) __ts.set(k, 0); __ts.start(i); __ts.curtain(1); __ts.tp(x, y); __ts.cam.position.x = i === 3 ? 7 : x + 2; __ts.freeze(); __ts.step(30); (0, eval)(js); __ts.freeze(false); }, [i, x, y, js]);
// keys: [second, key, down]
const run = (page, clip, s, keys) => { const left = [...keys]; return clip.run(s, async (f, t) => { while (left.length && left[0][0] <= t) { const [, k, v] = left.shift(); await page.evaluate(([k, v]) => __ts.set(k, v), [k, v]); } }); };
export default {
  viewport: [800, 450], poster: 1.9, crf: 28,
  css: "body{padding:0!important}#film,#say,#hud,#touch,#strip{display:none!important}",
  async setup(page) { await page.waitForSelector("html[data-ready]"); await act(page, 0, 8); },
  async play(page, clip) {
    await run(page, clip, 3.6, [[0, "right", 1], [0.15, "jump", 1], [0.5, "jump", 0], [0.95, "right", 0], [1.05, "down", 1], [2.5, "down", 0], [2.6, "left", 1], [2.75, "left", 0], [2.85, "toot", 1], [3, "toot", 0]]);
    await act(page, 2, 19.2); await run(page, clip, 4, [[0, "right", 1], [0.5, "right", 0], [0.6, "side", 1], [0.85, "jump", 1], [2.4, "jump", 0], [2.45, "side", 0], [2.6, "left", 1], [2.85, "toot", 1], [3, "toot", 0]]);
    await act(page, 3, 3, 0, "__ts.s.boss.x=9;__ts.s.boss.state='kickW';__ts.s.boss.t=0.1");
    await run(page, clip, 3.4, [[0.5, "jump", 1], [0.5, "right", 1], [0.9, "jump", 0], [1.05, "right", 0], [1.25, "left", 1], [1.4, "left", 0], [2.0, "toot", 1], [2.1, "toot", 0]]);
  },
};

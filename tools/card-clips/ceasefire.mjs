// Finds a short game the advisor wins (same rules, same dice), jumps near its end and plays it out.
export default {
  viewport: [960, 540], poster: 6,
  css: "#app{inset:0!important;grid-template-columns:1fr 250px!important;grid-template-rows:1fr 0!important}#ticker{display:none!important}",
  async setup(page) {
    await page.evaluate(async () => {
      const { Game, advise } = await import("/ceasefire/js/game.js"), { MISSIONS } = await import("/ceasefire/js/missions.js");
      const dice = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
      let best = null; const end = performance.now() + 9000;
      for (let seed = 1; seed < 400 && performance.now() < end; seed++) for (const mi of [3, 4, 5]) {
        if (!MISSIONS[mi]) continue;
        const g = new Game(MISSIONS[mi], dice(seed)), log = [];
        for (let n = 0; g.phase !== "over" && n < 400; n++) {
          while (g.ready && g.phase !== "over") { const a = advise(g); if (!a || !g.act(a)) break; log.push(a); }
          if (g.phase !== "over") { g.tick(); log.push(0); }
        }
        if (!g.result.win) continue;
        const tail = log.slice(-14), acts = tail.filter(Boolean).length, men = g.board.filter((p) => p && p !== "U").length;
        const score = acts * 2 + men + (log.at(-1) ? 6 : 0);
        if (log.length > 16 && (!best || score > best.score)) best = { score, seed, mi, len: log.length };
      }
      if (!best) throw new Error("no win found");
      __cf.start(best.mi); __cf.game.rng = dice(best.seed);
      window.__one = () => {
        const g = __cf.game;
        if (g.phase === "over") return false;
        if (g.ready) { const a = advise(g); if (a && __cf.act(a)) return true; }
        __cf.tick(); return true;
      };
      __cf.speed = 0.5;
      for (let i = 0; i < best.len - 13; i++) __one();
      window.__best = best;
    });
    await page.waitForTimeout(700);
  },
  async play(page, clip) {
    for (let i = 0; i < 13; i++) { await page.evaluate("__one()"); await clip.run(0.58); }
    await clip.run(0.25);
  },
};

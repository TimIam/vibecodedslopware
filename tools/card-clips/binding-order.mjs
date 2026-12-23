// A single-pin-picking bot (same moves as tools/simtest.mjs) works the live lock through the game's own inputs until it opens.
export default {
  viewport: [960, 540], crf: 27, poster: 3.4,
  css: "#gl{top:0!important;height:100vh!important}#sheet{top:0!important;padding:8px!important}#done,#menu,#title,#msg,#say,#side>:not(#kw),#hint,.hint,#keys{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__bo && !document.querySelector("#menu")?.classList.contains("loading"));
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      dispatchEvent(new Event("resize"));
      const G = __bo.G;
      window.__job = (i, seed, T = 0.28) => {
        __bo.start(i, seed);
        window.__gen = (function* () {
          const L = G.sim, wait = function* (s) { for (let k = 0; k < s * 30; k++) yield; };
          const go = (p, h) => { G.input.p = p; G.input.h = h; };
          __bo.set(undefined, undefined, T); yield* wait(0.3);
          for (let guard = 0; guard < 60 && !L.open; guard++) {
            const b = L.binding; if (b < 0) { yield; continue; }
            const s = L.stacks[b];
            if (s.state === "over") { G.Ttarget = 0; yield* wait(0.5); G.Ttarget = T; yield* wait(0.3); continue; }
            G.input.flip = s.dir < 0; const sg = G.input.flip ? -1 : 1;
            G.input.h = sg * L.geo.tipMin; yield* wait(0.1);
            const p0 = G.input.p, p1 = s.z + (L.geo.family === "lever" ? -0.2 : 0.55);
            for (let k = 1; k <= 8; k++) { G.input.p = p0 + (p1 - p0) * k / 8; yield; } yield* wait(0.1);
            for (let k = 0; k < 500 && s.state !== "set" && s.state !== "over"; k++) {
              G.input.h += sg * (s.contact || s.y > 0.05 ? 0.045 : 0.12); G.Ttarget = s.state === "caught" ? Math.min(T, s.catches[s.cIdx].pass * 0.88) : T; yield;
              if (sg * G.input.h > L.geo.tipMax + 0.5) break;
            }
            G.Ttarget = T; G.input.h = sg * L.geo.tipMin; yield* wait(0.1);
          }
        })();
      };
      window.__ff = (left) => { let n = 0; while (__bo.G.sim.stacks.filter((s) => s.state !== "set").length > left && n++ < 3000) { __gen.next(); __bo.step(2); } return [n, __bo.G.sim.stacks.map((s) => s.state).join()]; };
    });
  },
  async play(page, clip) {
    const bot = () => page.evaluate(() => { __gen.next(); });
    console.log(await page.evaluate(() => { __job(4, 3); return __ff(2); }));
    for (let i = 0; i < 40 && !await page.evaluate(() => __bo.G.sim.open); i++) await clip.run(0.2, bot);
    console.log(await page.evaluate(() => [__bo.G.sim.open, __bo.G.sim.stacks.map((s) => s.state).join()]));
    await clip.run(1.6, bot);
  },
};

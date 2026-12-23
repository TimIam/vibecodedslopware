// The desert full frame through the close lens: the coyote goes for the roadrunner and, as always, wipes out.
export default {
  path: "/desert-chase/chase.html#seed=5", viewport: [960, 540], poster: 2.5, crf: 28,
  css: "#tools,#menuBtn,#panel,#toast,#stats{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__saver?.baked, null, { timeout: 60000 });
    await page.evaluate(() => { const s = window.__saver; s.S.lens = "close"; s.S.tries = "relentless"; s.changed("lens"); });
    await page.waitForTimeout(2500); await page.waitForFunction(() => window.__saver.baked);
  },
  async play(page, clip) {
    const st = () => page.evaluate(() => { const A = window.__saver.SCENE.debug().A; return { c: A.coy.st, b: A.bird.st, plan: A.coy.plan?.kind, x: A.coy.x, bx: A.bird.x }; });
    // wait, unrecorded, until a chase with a crash in it is about to start
    for (let i = 0; i < 1500; i++) {
      const s = await st();
      if (s.c === "away") await page.evaluate(() => { const d = window.__saver.SCENE.debug(); d.setPlan("cactus"); if (d.A.bird.st === "forage" && Math.abs(d.A.bird.x) < 3) d.A.coy.stT = 0; });
      if ((s.c === "notice" || s.c === "charge" || s.c === "stalk") && ["cactus", "rock"].includes(s.plan)) break;
      await clip.skip(.1);
    }
    let last = "", n = 0, done = 0;
    while (n < 14 && done < 5) { const s = await st(), k = s.c + "/" + s.b + "/" + s.plan; if (k !== last) { console.log(n.toFixed(1), k, s.x.toFixed(1), s.bx.toFixed(1)); last = k; } await clip.run(.1); n += .1; if (s.c === "rag" || done) done += .1; }
  },
};

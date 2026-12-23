// A shift in the park: the coaster's test run, a walk up to a defect, a red tag, and another ride's test.
export default {
  viewport: [800, 450], crf: 30, poster: 1.5,
  css: "#gl{top:0!important;height:100vh!important}#hud,#sheet,#card,#toast,#tip,#walkFx{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__rt && document.querySelector("#loading.hide"), null, { timeout: 60000 });
    console.log(JSON.stringify(await page.evaluate(() => {
      dispatchEvent(new Event("resize"));
      __rt.start(4242, 6);
      window.__go = (type) => {
        const W = __rt.world, i = W.targets.findIndex((t) => t.tg.type === type), r = W.targets[i];
        if (__rt.G.focus) __rt.leave();
        __rt.walk(i); for (let k = 0; k < 400 && __rt.G.mode === "walking"; k++) __rt.step(1, 1 / 30);
        window.__r = r; return i;
      };
      return __rt.world.targets.map((t) => [t.tg.type, t.tg.name, +t.size.toFixed(0), t.testDuration]);
    })));
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const orbit = (a0, da, dist, h, up) => (f, t) => page.evaluate(([a, d, h, up]) => {
      const r = __r, p = r.focus || r.group.position, y = r.focusY, b = Math.atan2(r.door.x - p.x, r.door.z - p.z) + a, D = r.size * d;
      __rt.cam(p.x + Math.sin(b) * D, y + r.size * h, p.z + Math.cos(b) * D, p.x, y + up * r.size, p.z);
    }, [a0 + da * t, dist, h, up]);
    const testRide = async (type, skip, secs, o) => {
      console.log(type, await page.evaluate((t) => { const i = __go(t); if (i >= 0) { __rt.test(); } return i; }, type));
      await clip.skip(skip); await clip.run(secs, orbit(...o));
    };
    await testRide("coaster", 5, 3, [0.5, 0.12, 1.05, 0.4, 0]);
    await testRide("pirate", 9, 1.8, [0.25, 0.1, 1.3, 0.25, 0]);
    await testRide("swing", 12, 1.8, [0.3, 0.1, 1.3, 0.1, 0]);
    // walk up to a major defect and red-tag the ride
    console.log(await page.evaluate(() => {
      const W = __rt.world, r = W.targets.find((t) => t.tg.truth === 2 && t.tg.findings.some((f) => f.defect?.sev === 2 && t.anchors[f.id]));
      Math.random = () => 0.9;
      window.__f = r.tg.findings.find((f) => f.defect?.sev === 2 && r.anchors[f.id]); __go(r.tg.type); __rt.finishTween(); __rt.examine(__f.id); return [r.tg.name, __f.label, __f.kind];
    }));
    await clip.skip(0.3); await clip.run(1);
    await page.evaluate(() => { __rt.mark(__f.id, "bad"); __rt.verdict("redtag"); });
    await clip.run(1.4);
  },
};

// The tree designer on a computer (no camera needed): hang ornaments on a bare tree, light it, dim the room, add a garland and presents.
const css = `#app{top:0!important;display:block!important}#bar,#tabs,#panel,#hint,#readout,#side,#toast,#ar{display:none!important}#stage{position:absolute!important;inset:0!important}`;
export default {
  viewport: [800, 450], crf: 28, poster: 8, css,
  async setup(page) {
    await page.waitForFunction(() => window.__at, null, { timeout: 30000 });
    await page.click("#start");
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const d = __at.defaultDesign();
      __at.autoDecorate(d, "classic", 1225);
      window.__balls = d.ornaments; d.ornaments = []; d.gifts = [];
      d.lights.style = "none"; d.garland.style = "none"; d.topper = "none";
      __at.design = d;
    });
    await page.waitForTimeout(1500);
  },
  async play(page, clip) {
    // swing the camera gently from side to side, the way a drag does
    await page.evaluate(() => { const v = __at.view; v.tween = null; const p = v.controls.target; window.__t0 = p.clone(); });
    let t = 0;
    const swing = () => page.evaluate((t) => { const v = __at.view, a = -0.7 * Math.cos(t * 0.75), r = 4.05 - 0.25 * Math.min(1, t / 9); v.tween = null; v.controls.autoRotate = false; v.controls.target.set(0, 1.16, 0); v.camera.position.set(Math.sin(a) * r, 1.45, Math.cos(a) * r); }, t += 1 / 30);
    const change = (f) => page.evaluate((s) => __at.change((0, eval)(`(${s})`)), String(f));
    await clip.run(2.6, async (f) => {
      if (f % 3 === 0) await page.evaluate((n) => __at.change((d) => { d.ornaments = window.__balls.slice().sort((a, b) => a.y - b.y).slice(0, n); }), Math.ceil((f + 3) * 1.2));
      await swing();
    });
    await change((d) => { d.ornaments = window.__balls; d.garland.style = "gold"; });
    await clip.run(0.8, swing);
    await change((d) => { d.topper = "glowstar"; });
    await clip.run(0.8, swing);
    for (let i = 0; i < 5; i++) {
      await page.evaluate((i) => __at.change((d) => __at.addGift(d, 40 + i * 7)), i);
      await clip.run(0.2, swing);
    }
    await change((d) => { d.lights.style = "c9"; d.lights.density = 3.2; d.lights.mode = "twinkle"; });
    await clip.run(0.7, swing);
    await page.evaluate(() => __at.view.setDim(true));
    await clip.run(3, swing);
  },
};

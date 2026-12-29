// Five stones, all four gems, under the microscope, each moved so that the thing that gives it away comes clear. Every picture is traced afresh.
// [lesson, or -1 for a stone of the reference collection as [class, seed]; the feature's key; the name on screen]
const SCENES = [[8, 'filled_fracture', 'Emerald, cracks filled'], [10, 'silk_long', 'Natural sapphire'], [0, 'coloured_crystal', 'Natural diamond'], [-1, 'blue_cracks', 'Sapphire, filled with blue glass', [23, 1]], [4, 'silk_long', 'Natural ruby']];
export default {
  viewport: [960, 540], poster: 2.2, crf: 27,
  css: "#menu,.site-topbar,#wait{display:none!important}body{padding:0!important}#title{grid-template-columns:1fr!important}#hero{order:0!important;height:100%!important}#heroname{font-size:34px!important;font-weight:700;padding:20px 20px 12px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__gi?.eye?.ready, null, { timeout: 60000 });
    await page.evaluate(() => {
      const { g, eye: e } = __gi, gl = e.gl; e.ready = false;
      window.still = (n = 40, size = 560) => {
        gl.bindBuffer(gl.UNIFORM_BUFFER, e.facts); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, g.scene()); e.fit(e.a, size); e.fit(e.b, size); e.samples = 0;
        for (let i = 0; i < n; i++) { e.pass(size, 0, size); [e.a, e.b] = [e.b, e.a]; e.samples++; e.next++; } e.clean(); e.show(g.exposure());
      };
    });
  },
  async play(page, clip) {
    for (const [lesson, key, name, stone] of SCENES) {
      await page.evaluate(([l, k, n, s]) => { const { g, T } = __gi; if (s) g.startPractice(...s); else g.startLesson(l); g.showMe(T.obs.findIndex(o => o.key === k)); g.zoom(0.62, 0, 0); g.focus(-3); g.turn(-0.05, 0.03, -0.05); g.brightness(1.15); document.getElementById("heroname").textContent = n; still(); }, [lesson, key, name, stone]);
      await clip.run(2.4, () => page.evaluate(() => { const { g } = __gi; g.zoom(1.0067, 0, 0); g.focus(0.0417); g.turn(0.0007, -0.00042, 0.0007); still(); }));
    }
  },
};

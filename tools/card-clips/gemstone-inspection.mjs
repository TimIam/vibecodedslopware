// Four stones under the microscope, each moved so that the thing that gives it away comes clear. Every picture is traced afresh.
const SCENES = [[1, 8, 'Early lab-grown diamond'], [4, 13, 'Natural ruby'], [5, 25, 'Laser-sintered ruby'], [0, 0, 'Natural diamond']];
export default {
  viewport: [960, 540], poster: 4.2, crf: 27,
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
    for (const [lesson, obs, name] of SCENES) {
      await page.evaluate(([l, o, n]) => { const { g } = __gi; g.startLesson(l); g.showMe(o); g.zoom(0.62, 0, 0); g.focus(-3); g.turn(-0.05, 0.03, -0.05); g.brightness(l === 5 ? 2.1 : 1.15); document.getElementById("heroname").textContent = n; still(); }, [lesson, obs, name]);
      await clip.run(2.7, () => page.evaluate(() => { const { g } = __gi; g.zoom(1.0062, 0, 0); g.focus(0.037); g.turn(0.00062, -0.00037, 0.00062); still(); }));
    }
  },
};

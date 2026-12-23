// Castaway Cay from the end of the dock: a cast, a tarpon jumping on the line, and the catch held up.
export default {
  path: "/hook-line-stranded/?autostart&nosave&island=castaway",
  viewport: [960, 540],
  crf: 29,
  poster: 6.8,
  css: "#game{inset:0!important}#ui .hint,#ui .arrive,#ui .goal{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__hls?.ready, null, { timeout: 80000 });
    await page.waitForTimeout(3000);
    await page.evaluate(() => {
      const c = window.__hls, I = c.input, D = () => c.fishing.debug;
      const d = [...c.world.current.decks].sort((a, b) => (b.z + b.l / 2) - (a.z + a.l / 2))[0];
      c.player.teleport(d.x, d.z + d.l / 2 - 0.6, Math.PI);
      c.state.data.owned.push("carbon", "baitcaster"); c.state.equip("carbon"); c.state.equip("baitcaster");
      // plays the fight the way the on-screen hints say to (same as tools/fishing-test.mjs)
      window.__play = false;
      (function loop() {
        requestAnimationFrame(loop);
        const f = D().fight; if (!window.__play || !f) return;
        const ease = f.phase === "jump" || (f.phase === "run" && f.load > 0.33) || f.tension > 0.84;
        I.setMouse(0, !ease); I.setKey("KeyA", f.dir > 0); I.setKey("KeyD", f.dir < 0);
      })();
    });
    await page.waitForTimeout(2500);
  },
  async play(page, clip) {
    const js = (s) => page.evaluate(s);
    await js("__hls.input.setMouse(0, true)");
    await clip.run(0.7);
    await js("__hls.input.setMouse(0, false)");
    await clip.run(1.5);
    await js("__hls.fishing.cancel(); __hls.fishing.debug.hook('tarpon', 0.8); window.__play = true");
    await js("__hls.fishing.debug.fight.dist = 11");
    for (let i = 0; i < 300 && !(await js("__hls.fishing.debug.fight?.phase === 'jump'")); i++) await clip.skip(0.1);
    if (process.env.LOG) console.log(await js("JSON.stringify(__hls.fishing.debug.fight)"));
    await clip.run(3.4);
    await js("window.__play = false; __hls.input.setMouse(0, false); __hls.fishing.cancel(); __hls.fishing.debug.force('tarpon', 0.8)");
    await clip.skip(0.7);
    await clip.run(2.8);
  },
};

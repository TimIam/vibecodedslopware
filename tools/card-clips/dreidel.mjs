// The family table against the bots: charge the meter, let go, and the dreidel spins, topples and lands.
// The camera is moved in for the card; the letter is drawn as usual, from a list so that this one is Gimel (take the pot).
export default {
  viewport: [800, 450],
  crf: 27,
  poster: 1.5,
  css: "#stage{inset:0!important}#b-mute,#b-leave,#toast,#feed,#hud,#spinhint{display:none!important}#result{left:66%!important;top:42%!important}",
  async setup(page) {
    await page.route("**/dreidel/js/scene.js", async (route) => {
      const r = await route.fetch();
      await route.fulfill({ response: r, body: (await r.text()).replace("camera.position.copy(cam.pos); camera.lookAt(cam.look);",
        "window.__left = () => (play && !play.done ? play.sim.duration - (performance.now() - play.t0) / 1000 : 0); if (window.__close) { const k = window.__close, d = dreidel.position, at = (window.__at ||= new THREE.Vector3(0.03, TY + 0.035, -0.02)).lerp(new THREE.Vector3(d.x + 0.03, TY + 0.035, d.z), 0.06); camera.position.copy(cam.pos).lerp(at, k); camera.lookAt(tmpV.copy(cam.look).lerp(at, k)); } else { camera.position.copy(cam.pos); camera.lookAt(cam.look); }") });
    });
    await page.reload();
    await page.addStyleTag({ content: ".site-topbar{display:none!important}" + this.css });
    await page.waitForFunction(() => window.__dr?.scene && __dr.G.me, null, { timeout: 30000 });
    await page.evaluate(() => { window.__close = 0.58; const real = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (a) => { real(a); if (a instanceof Uint32Array && a.length === 1 && window.__letter != null) a[0] = window.__letter; return a; }; });
    await page.click("#b-family");
    await page.waitForFunction(() => __dr.G.spin === "ready", null, { timeout: 60000 });
    await page.waitForTimeout(600);
    this.gimel = await page.evaluate(async () => (await import("/dreidel/js/rules.js")).LETTERS.findIndex((l) => /gimel/i.test(l.name)));
  },
  async play(page, clip) {
    await page.evaluate((g) => { window.__letter = g; __dr.spinPress(); }, this.gimel);
    await clip.run(0.55);
    await page.evaluate(() => __dr.spinPress());
    await clip.run(2.6);
    // on to the fall: the spin lasts 5 to 9 seconds
    while (await page.evaluate(() => __left()) > 1.4) await clip.skip(0.1);
    await clip.run(1.4);
    // then the game brings its own camera down to the letter
    await clip.run(2.8, (i) => page.evaluate((k) => { window.__close = k; }, Math.max(0.05, 0.58 - i / 60)));
  },
};

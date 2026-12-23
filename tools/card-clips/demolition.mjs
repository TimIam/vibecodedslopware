// The sledgehammer at work: a containment door, GPU racks at $300,000 a server, and a gas cylinder losing its valve.
export default {
  path: "/demolition/?nolock",
  viewport: [640, 360],
  crf: 29,
  poster: 4,
  css: "body{padding:0!important}#c{position:fixed;inset:0}#log,#tool,#prompt,#tr{display:none!important}#tl{top:12px!important;min-width:0!important}#tl .sub{display:none}",
  async setup(page) {
    await page.waitForFunction(() => !document.getElementById("play").disabled, null, { timeout: 90000 });
    await page.click("#play");
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const stand = (x, z, tx, ty, tz) => page.evaluate(([x, z, tx, ty, tz]) => {
      const p = G.player, dx = tx - x, dz = tz - z;
      p.body.setTranslation({ x, y: 0.95, z }, true); p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(ty - 1.62, Math.hypot(dx, dz));
    }, [x, z, tx, ty, tz]);
    const swing = async (after) => { await page.mouse.move(400, 200); await page.mouse.down(); await clip.run(0.1); await page.mouse.up(); await clip.run(after); };
    await stand(7.6, 0, 5, 1.5, 0); await clip.skip(1);
    await swing(1.2);
    // GPU racks: doors off first, then the servers
    await stand(1.7, 2.45, 0.3, 1.5, 1.67); await clip.skip(0.5);
    await page.mouse.down(); await clip.skip(0.1); await page.mouse.up(); await clip.skip(0.9);
    for (const y of [1.6, 1.3, 1.0, 0.75, 1.15]) { await stand(1.7, 2.45, 0.3, y, 1.67); await swing(0.58); }
    await clip.run(0.5);
    const c = await page.evaluate(() => { const p = G.world.cyls[1].pos; return [p.x, p.z]; });
    await stand(c[0] - Math.sign(c[0]) * 1.5, c[1] - Math.sign(c[1]) * 0.8, c[0], 1.65, c[1]); await clip.skip(0.5);
    await swing(2.2);
  },
};

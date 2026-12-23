// A wedge off the tee, the cannon on hole 7, and a cart road.
const HIDE = "#game{top:0!important;height:100vh!important}#score{top:12px!important}#climb,#health,#shot,#toasts,#tip,#netStatus,#mute,#view,#voice,#voiceAsk,#clickToPlay,#quip,#holeCard,#prompt,#clubs,#rage,#windbox,#ballMark,#flagMark{display:none!important}";
export default {
  viewport: [960, 540],
  css: HIDE,
  poster: 3.9,
  async setup(page) {
    await page.waitForFunction(() => window.__g?.S.mode === "title", null, { timeout: 90000 });
    await page.evaluate(() => { dispatchEvent(new Event("resize")); document.getElementById("play").click(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const g = window.__g; g.tick(240); g.S.intro = null; });
  },
  async play(page, clip) {
    const input = (dx) => page.evaluate((dx) => window.__g.input(dx, 0), dx);
    // the golfer turns to watch the ball, as a player would with the mouse
    const watch = () => page.evaluate(() => {
      const { S, ball } = window.__g; if (S.mode !== "walk") return;
      const want = Math.atan2(ball.p.x - S.golferG.x, ball.p.z - S.golferG.z), d = want - S.camYaw;
      S.camYaw += Math.atan2(Math.sin(d), Math.cos(d)) * 0.25;
    });
    const swing = async (hole, after) => {
      await page.evaluate((h) => { const g = window.__g; g.teleport(h); g.S.intro = null; g.setClub(1); g.tick(40); }, hole);
      await page.mouse.move(480, 270); await page.mouse.down();
      await clip.run(0.5, () => input(-336 / 15));
      await clip.run(0.17);
      await clip.run(0.17, () => input(600 / 5));
      await page.mouse.up();
      await clip.run(after, watch);
    };
    await swing(5, 1.5);

    // the cannon on hole 7: the ball drops in, fire as the barrel passes the mark
    await page.evaluate(() => {
      const g = window.__g, { S } = g;
      g.teleport(7); S.intro = null; g.leaveAddress();
      const sn = g.course.sensors.find((s) => s.kind === "cannon"), cup = g.course.holes[7].cup;
      const d = new g.THREE.Vector3(cup.x - sn.p.x, 0, cup.z - sn.p.z).normalize();
      S.golferG.set(sn.p.x - d.x * 2.6 - d.z * 1.3, sn.p.y + 0.1, sn.p.z - d.z * 2.6 + d.x * 1.3);
      S.camYaw = Math.atan2(d.x, d.z); S.camPitch = 0.1;
      g.put(sn.p.x, sn.p.y, sn.p.z); g.tick(30);
      for (let i = 0; i < 600 && S.cannon && !(Math.abs(S.cannon.off) > 0.3); i++) g.tick(1);
    });
    let lit = false;
    for (let t = 0; t < 1.6 && !lit; t += 0.034) { await clip.run(0.034); lit = await page.evaluate(() => !window.__g.cannon || Math.abs(window.__g.cannon.off) < 0.045); }
    await page.evaluate(() => window.__g.fire());
    await clip.run(1.7);

    // the cart road up to the next hole, steered along its centre line
    const drive = async (n, from, seconds, lead = 40) => {
      await page.evaluate(([n, from, lead]) => {
        const g = window.__g, { S, course, keys } = g, F = course.holes[n].frame, c = g.carts[0], route = course.cartRoute[n];
        if (S.mode === "address") g.leaveAddress();
        let at = Math.floor(from * (route.length - 1));
        const to = (p) => { const a = F.local(c.pos), b = F.local(p); return F.yaw - Math.atan2(b.z - a.z, b.x - a.x); };
        if (S.mode !== "drive") g.enterCart(c);
        c.pos.copy(route[at]); c.pos.y += 0.3; c.yaw = to(route[Math.min(at + 2, route.length - 1)]); c.speed = 6; c.sync(); S.golferG.copy(c.pos);
        window.__steer = () => {
          const reach = 2.2 + Math.abs(c.speed) * 0.35;
          while (at < route.length - 1 && Math.hypot(route[at].x - c.pos.x, route[at].z - c.pos.z) < reach) at++;
          const e = to(route[at]) - c.yaw, err = Math.atan2(Math.sin(e), Math.cos(e));
          keys.clear(); if (Math.abs(err) > 0.05) keys.add(err > 0 ? "a" : "d");
          if (Math.abs(err) < 0.6 || c.speed < 5) keys.add("w");
        };
        for (let i = 0; i < lead; i++) { window.__steer(); g.tick(1); }
      }, [n, from, lead]);
      await clip.run(seconds, () => page.evaluate(() => window.__steer()));
      await page.evaluate(() => window.__g.keys.clear());
    };
    await drive(7, 0.22, 3.8);
  },
};

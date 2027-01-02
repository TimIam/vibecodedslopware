// Forge the World (by AUGUSTE_TTV): a fight in the Mathematics root. A small autopilot aims, circles, and rolls into answers.
export default {
  path: "/forge-the-world/#test",
  viewport: [960, 540],
  clock: "step",
  poster: 4,
  crf: 27,
  css: "#card{display:none!important}", // the item banner would cover the fight
  async setup(page, clip) {
    await page.waitForFunction(() => window.T && T.G.mode === "title", null, { timeout: 90000 });
    await page.evaluate(() => {
      const { S, G, In, UI, Game } = T;
      S.made = S.intro = S.seen = true; S.branded = { math: 1, phys: 1, chem: 1, bio: 1 }; S.set.hpq = 20; G.noPause = 1;
      for (const r of ["math", "phys", "chem", "bio"]) S.roots[r] = { depth: 5 };
      const k = T.SIG.math; S.weapons = { [k]: 3 }; S.loadout = [k]; S.hero.call = 0; T.me().lv = 10; T.heroSprites();
      UI.close(); Game.go("root", "math", 3);
      let n = 0;
      (function loop() {
        requestAnimationFrame(loop); const h = G.hero; if (!h || !window.__go) return; n++;
        h.hp = h.max;
        const set = (x, z) => { In.k.KeyA = x < -0.3; In.k.KeyD = x > 0.3; In.k.KeyW = z < -0.3; In.k.KeyS = z > 0.3; };
        if (G.wq) { const i = G.wq.q.c; In.down = false; set(i % 2 ? 1 : -1, i < 2 ? -1 : 1); if (G.wq.pick < 0 && G.wq.t > 1.2 && h.roll <= 0 && h.rcd <= 0) In.hit.Space = true; return; }
        let f = null, d = 1e9; for (const e of G.foes) { if (e.dead || e.hidden || e.spawn > 0) continue; const q = Math.hypot(e.x - h.x, e.z - h.z) - e.r; if (q < d) { d = q; f = e; } }
        if (!f) { In.down = false; set(0, 0); return; }
        const p = T.GL.toScreen(f.x, 0.7, f.z); In.mx += (p[0] - In.mx) * 0.25; In.my += (p[1] - In.my) * 0.25;
        const a = Math.atan2(f.z - h.z, f.x - h.x), go = d > 2 ? a : a + 1.5; set(Math.cos(go), Math.sin(go));
        In.down = d < 3.4; if (n % 75 === 0) In.hit.Space = true; if (n % 110 === 50) In.hit["Digit" + (1 + (n / 110 | 0) % 3)] = true;
      })();
    });
    await clip.skip(5);
    await page.evaluate(() => { const { G } = T; T.UI.close(); const r = G.level.rooms.find((q) => q.type === "fight"); G.hero.x = r.x; G.hero.z = r.z + 2; window.__go = 1; });
    await clip.skip(3.5);
  },
  async play(page, clip) { await clip.run(9); if (process.env.LOG) console.log(await page.evaluate(() => JSON.stringify([T.G.mode, T.UI.open, T.G.foes.length, T.G.kills]))); },
};

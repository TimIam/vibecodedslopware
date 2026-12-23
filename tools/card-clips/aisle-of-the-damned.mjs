// A Butcher fighting a pack in the Root Cellar with the game's own skills, seen from behind.
export default {
  path: "/aisle-of-the-damned/?offline&seed=5&nointro=1",
  viewport: [800, 450],
  crf: 31,
  poster: 3,
  css: "#chat,#objectives,#topright,#topcenter,#questarrow,#prompt,#menubar{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__ad?.ready, null, { timeout: 60000 });
    const info = await page.evaluate(async () => {
      const A = window.__ad; await A.newChar({ name: "Cleaver", cls: "butcher", race: "hearthfolk", ruleset: "pve" });
      A.closeModals(); A.setLevel(9); A.dress("epic"); A.heal();
      A.teleport("dungeon", { dungeon: "dun_root_cellar", seed: 7 }); A.closeModals();
      await A.env.S.caveReady;
      const G = A.G, h = G.hero, foes = G.world.ents.filter((e) => e.alive && e.kind === "monster" && !e.boss);
      const near = (e) => foes.filter((o) => Math.hypot(o.x - e.x, o.z - e.z) < 6).length;
      // how much floor there is round a monster: the camera needs room
      const room = (e) => { let n = 0; for (let k = 0; k < 16; k++) for (const d of [3, 6, 9]) n += G.world.canStand(e.x + Math.cos(k * .3927) * d, e.z + Math.sin(k * .3927) * d); return n; };
      const pack = foes.map((e) => ({ e, s: Math.min(5, near(e)) * 4 + room(e) })).sort((a, b) => b.s - a.s)[0].e;
      let best = null;
      for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, f = (d) => [pack.x + Math.cos(a) * d, pack.z + Math.sin(a) * d]; let n = 0; for (let d = 1; d < 14; d++) n += G.world.canStand(...f(d)); if (G.world.canStand(...f(5)) && (!best || n > best.n)) best = { n, at: f(5) }; }
      [h.x, h.z] = best.at;
      A.camMode("third", Math.atan2(h.x - pack.x, h.z - pack.z), 0.42);
      A.freeze(true);
      return { near: near(pack), n: best.n };
    });
    if (process.env.LOG) console.log(JSON.stringify(info));
    await page.waitForTimeout(9000);
    await page.evaluate(() => { __ad.closeModals(); __ad.freeze(false); });
  },
  async play(page, clip) {
    const fight = (i) => i % 9 === 0 && page.evaluate((n) => {
      const A = __ad, G = A.G; A.closeModals(); if (!G.target?.alive) A.attackNearest();
      if (G.hero.hp < G.hero.maxHp * 0.5) A.heal(); G.hero.res.cur = G.hero.res.max; A.cast(n % 6);
    }, i / 9);
    for (let i = 0; i < 16; i++) { await fight(i * 9); await clip.skip(0.05); }
    await clip.run(8.5, fight);
  },
};

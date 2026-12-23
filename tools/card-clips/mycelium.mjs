// One plot of a new garden, played with its own tools: food trails, surges, toxin on the rival, mushrooms.
// Three daylight stretches at 3x speed; the slow growth in between is skipped. The live sim is only read, to know where to click.
export default {
  viewport: [800, 450],
  crf: 28,
  poster: 7,
  css: `.panel,#toast,.screen:not(.open){display:none!important}.game{display:block!important;position:fixed!important;inset:0}#stage{width:800px!important;height:480px!important;max-height:none!important;aspect-ratio:auto!important}#world{box-shadow:none!important}`,
  async setup(page) {
    await page.evaluate(async () => {
      localStorage.setItem("mycelium-garden-v1", JSON.stringify({ seed: 4242, held: new Array(12).fill(false), bank: 0, won: false, plays: 0 }));
      const { Sim } = await import("/mycelium/sim.js"), tick = Sim.prototype.tick;
      Sim.prototype.tick = function () { window.liveSim = this; return tick.call(this); };
    });
    await page.click("#playBtn");
    await page.evaluate(() => { const g = JSON.parse(localStorage.getItem("mycelium-garden-v1")); return g; });
    await page.click(".plot.ready");
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await page.keyboard.press("3");
    await page.waitForTimeout(300);
  },
  async play(page, clip) {
    const r = await page.evaluate(() => { const b = document.querySelector("#world").getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; });
    const at = ([x, y]) => [r[0] + (x + 0.5) / 160 * r[2], Math.max(1, Math.min(448, r[1] + (y + 0.5) / 96 * r[3]))];
    // where a player would act now: best uneaten food, own thread closest to the rival, a surface spot, a grub
    const look = () => page.evaluate(() => {
      const s = window.liveSim, W = 160, xy = (i) => [i % W, Math.floor(i / W)], near = (list, p) => { let b = null, d = 1e9; for (const i of list) { const [x, y] = xy(i), e = Math.hypot(x - p[0], y - p[1]); if (e < d) { d = e; b = [x, y]; } } return [b, d]; };
      const mine = s.connList[0]; let food = null, v = 0;
      for (let i = 0; i < W * 90; i++) if (s.food[i] > 0 && s.terrain[i] === 5 && s.hyph[0][i] <= 0 && !s.scent[i]) { const [x, y] = xy(i), q = s.food[i] / (1 + 0.1 * Math.hypot(x - s.core[0].x, y - s.core[0].y)); if (q > v) { v = q; food = [x, y]; } }
      const rival = [s.core[1].x, s.core[1].y], foes = []; for (let i = 0; i < W * 90; i++) if (s.hyph[1][i] > 0) foes.push(i);
      const [front] = near(mine, rival), [foe, gap] = front ? near(foes, front) : [null, 99];
      const grub = s.grubs.map((g) => [Math.round(g.x), Math.round(g.y)]).find((g) => near(mine, g)[1] < 6);
      return { food, from: food && near(mine, food)[0], front, foe, gap, grub, tod: s.time % 2700 / 2700, day: s.day, energy: s.energy[0], cells: mine.length, surface: s.surfaceCands[0].slice(), shrooms: s.shrooms.length, weather: s.weather, state: s.state };
    });
    const press = async (key, spot) => { await page.keyboard.press(key); await page.mouse.move(...at(spot)); await page.mouse.down(); await page.mouse.up(); };
    const drag = async (key, a, b, s) => {
      await page.keyboard.press(key); await page.mouse.move(...at(a)); await page.mouse.down();
      if (s) await clip.run(s, async (f, t) => { const k = Math.min(1, (t + 1 / 30) / s); await page.mouse.move(...at([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + Math.sin(k * 6) * 3])); });
      else await page.mouse.move(...at(b));
      await page.mouse.up();
    };
    const pass = async (until) => {
      for (let i = 0; i < 400; i++) {
        const g = await look();
        if (until(g) || g.state !== "play") return console.log("  ", i, JSON.stringify({ ...g, surface: g.surface.length }));
        if (g.grub && g.energy > 200) await press("f", g.grub);
        else if (g.food && g.from) await drag("a", g.from, g.food, 0);
        if (g.energy > 700) await press("d", g.front);
        await clip.skip(1);
      }
    };
    const act = async (s) => {
      for (let left = s; left > 0.05;) {
        const g = await look();
        if (g.gap < 7 && g.energy > 60) { await press("f", g.foe); }
        else if (g.energy > 300) await press("d", g.front);
        if (g.food && g.from) { await drag("a", g.from, g.food, 0.6); left -= 0.6; } else { await clip.run(0.6); left -= 0.6; }
        await page.keyboard.press("a");
      }
    };
    await pass((g) => g.tod > 0.3 && g.tod < 0.5);
    await act(3);
    await pass((g) => g.day >= 2 && g.tod > 0.35 && g.tod < 0.5);
    await act(3);
    await page.evaluate(() => document.querySelector('[data-preset=".3,.1,.6"]').click());
    await pass((g) => g.day >= 3 && g.tod > 0.35 && g.tod < 0.5);
    const g = await look();
    for (let k = 0, last = -99; k < g.surface.length && g.energy > 80; k++) if (g.surface[k] - last > 6) { await press("g", [g.surface[k], 20]); last = g.surface[k]; }
    await act(3);
  },
};

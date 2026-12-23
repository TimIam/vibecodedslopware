// Framed on the kitchen: raid the fridge, get spotted by the Portion Controller, gas it.
const Z = 2.2222, X = 24.6 * 16 * Z; // 18 tiles across
export default {
  viewport: [640, 360],
  css: "#app,#wrap{position:static!important;display:block!important;padding:0!important}#chat{display:none!important}" +
    `#game{position:fixed!important;left:${-X}px!important;top:0!important;width:${768 * Z}px!important;height:${528 * Z}px!important;max-width:none!important;max-height:none!important;border:0!important;border-radius:0!important}`,
  poster: 5.2,
  async setup(page) {
    await page.waitForFunction(() => window.__ms);
    await page.evaluate(() => {
      const ms = window.__ms;
      ms.start(2);
      ms.tp(26, 3.6);
      ms.gas(80);
      ms.G.h.furn.find((f) => f.k === "fridge").items = ["milk", "pizza", "cheesecake", "chicken"];
      ms.monTo(45.5, 8.2, "sleep"); ms.G.m.sleepT = 99;
    });
  },
  async play(page, clip) {
    const down = (k) => page.keyboard.down(k), up = (k) => page.keyboard.up(k);
    const until = async (max, test) => { for (let t = 0; t < max; t += 0.1) { if (await page.evaluate(test)) return; await clip.run(0.1); } };
    await page.evaluate(() => window.__ms.gas(84));
    await down("d");
    await until(1.8, () => window.__ms.G.p.x > 31.4);
    await up("d"); await down("w"); await clip.run(0.15); await up("w");
    for (let i = 0; i < 2; i++) { await page.keyboard.press("e"); await clip.run(0.9); }
    // later, by the kitchen door: it charges into the flashlight
    await page.evaluate(() => {
      const { G, monTo, tp, gas } = window.__ms;
      tp(29.6, 8.6); gas(90); G.p.bubble = null; G.fridgeOpen = 0; G.rings = []; G.floaters = [];
      monTo(41, 8.6, "chase"); Object.assign(G.m, { sus: 1.2, seenAgo: 0, lost: 0, face: { x: -1, y: 0 } });
    });
    await down("d"); await clip.run(0.7); await up("d");
    await until(2.5, () => Math.hypot(window.__ms.G.m.x - window.__ms.G.p.x, window.__ms.G.m.y - window.__ms.G.p.y) < 2.5);
    await page.keyboard.press(" ");
    await clip.run(2.2);
    await down("a"); await clip.run(0.8); await up("a");
  },
};

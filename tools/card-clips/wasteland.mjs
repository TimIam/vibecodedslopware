// The headless pacing bot plays one real game; the clip shows its town growing from outpost to city, then raiders attacking it.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const bot = fileURLToPath(new URL("../../wasteland/tools/bot.mjs", import.meta.url));
const DAYS = [6, 14, 22, 30, 40, 50, 62, 75, 90, 105, 120, 140, 160, 185, 210, 230];
const townOn = (day) => new Promise((done, fail) => {
  const f = path.join(os.tmpdir(), `clip-wasteland-${process.pid}-${day}.json`);
  spawn(process.execPath, [bot, "1234", String(day), "--quiet", "--save", f]).on("close", () => {
    try { done(fs.readFileSync(f, "utf8")); fs.rmSync(f); } catch (e) { fail(e); }
  });
});
export default {
  viewport: [800, 450], crf: 30, poster: 4.2,
  css: "#view{top:0!important;bottom:0!important;height:100%!important}#hud,#tools,#memo,#toasts,#ticker,#fly,#insp,#mmWrap,#rfis,#tip{display:none!important}",
  async setup(page) {
    const towns = [];
    for (let i = 0; i < DAYS.length; i += 4) towns.push(...await Promise.all(DAYS.slice(i, i + 4).map(townOn)));
    await page.waitForFunction(() => window.__wpc);
    await page.evaluate((t) => { window.__towns = t; }, towns);
    await page.evaluate(() => { window.__show = (i) => {
      __wpc.loadJSON(__towns[i]); dispatchEvent(new Event("resize"));
      const op = __wpc.G.buildings.find((b) => b.type === "outpost");
      __wpc.zoom(2); __wpc.center(op.x + 1, op.y + 1); __wpc.A.setSpeed(2); __wpc.draw();
    }; __show(0); });
    await page.waitForTimeout(1000);
  },
  async play(page, clip) {
    for (let i = 0; i < DAYS.length; i++) {
      await page.evaluate((i) => __show(i), i);
      await clip.run(i === DAYS.length - 1 ? 0.9 : 0.28);
    }
    // a big raid: let it reach the edge of town, then watch one of the fights close up
    console.log(JSON.stringify(await page.evaluate(() => {
      const d = __wpc.dev(), G = __wpc.G;
      for (let i = 0; i < 60; i++) d.spawn("raider");
      const op = G.buildings.find((b) => b.type === "outpost");
      let best = null;
      for (let n = 0; n < 30; n++) {
        best = null;
        __wpc.step(8);
        const R = G.units.filter((u) => u.kind === "raider"), S = G.units.filter((u) => u.kind === "sec" && !u.hidden);
        for (const r of R) { if (Math.hypot(r.x - op.x, r.y - op.y) > 15) continue; const c = (L, k) => L.filter((u) => Math.hypot(u.x - r.x, u.y - r.y) < k).length, v = Math.min(c(R, 6), 6) * Math.min(c(S, 9), 8); if (!best || v > best.v) best = { v, x: r.x, y: r.y, n }; }
        if (best && best.v >= 9) break;
      }
      if (!best) best = { x: op.x, y: op.y, v: -1 };
      __wpc.zoom(2); __wpc.center((best.x * 2 + op.x) / 3, (best.y * 2 + op.y) / 3); __wpc.A.setSpeed(1); __wpc.draw();
      return best;
    })));
    await clip.run(4.2);
  },
};

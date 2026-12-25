// Floors 4 and 6, played by a small bot: shortest way to the nearest page, spin when something is close.
// main.js is served with one line added so the bot can see the floor. The picture is a moving crop of the real canvas.
const SAVE = { version: 1, unlocked: 6, best: {}, finished: false, lastLevel: 5, settings: { sound: false, music: false } };
const held = new Set();
let cam = null;

async function drive(page, frame) {
  const want = await page.evaluate(() => {
    const w = window.__world(), p = w.player, T = 32;
    const solid = (c, r) => { const t = (w.tiles[r] || [])[c]; return !t || t.solid || (t.kind === "exit" && !w.exitOpen); };
    const cost = (c, r) => { const t = w.tiles[r][c]; let k = t.tacks ? 40 : t.floor === "cable" ? 3 : 1; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (solid(c + a, r + b)) k += 0.6; return k; };
    const goals = w.pages.filter((x) => !x.taken).map((x) => [Math.floor(x.x / T), Math.floor(x.y / T)]);
    if (!goals.length) goals.push(...w.exits.map((e) => [e.col, e.row]));
    const key = (c, r) => r * 30 + c, s = [Math.floor(p.x / T), Math.floor(p.y / T)];
    const dist = new Map([[key(...s), 0]]), from = new Map(), open = [[0, ...s]];
    let end = null;
    while (open.length) {
      open.sort((a, b) => a[0] - b[0]);
      const [d, c, r] = open.shift();
      if (goals.some((g) => g[0] === c && g[1] === r)) { end = [c, r]; break; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const x = c + a, y = r + b;
        if (solid(x, y) || (a && b && (solid(c + a, r) || solid(c, r + b)))) continue;
        const n = d + cost(x, y) * Math.hypot(a, b);
        if (n < (dist.get(key(x, y)) ?? 1e9)) { dist.set(key(x, y), n); from.set(key(x, y), [c, r]); open.push([n, x, y]); }
      }
    }
    const way = [];
    for (let q = end; q && key(...q) !== key(...s); q = from.get(key(...q))) way.unshift(q);
    // look as far ahead along the way as a straight line allows
    const clear = (x, y) => { const n = Math.ceil(Math.hypot(x - p.x, y - p.y) / 8); for (let i = 1; i <= n; i++) for (const [a, b] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) { const cx = Math.floor((p.x + (x - p.x) * i / n + a) / T), cy = Math.floor((p.y + (y - p.y) * i / n + b) / T); if (solid(cx, cy) || w.tiles[cy][cx].tacks) return false; } return true; };
    let at = way[0] || s;
    for (const q of way.slice(0, 9)) if (clear((q[0] + 0.5) * T, (q[1] + 0.5) * T)) at = q;
    const tx = (at[0] + 0.5) * T, ty = (at[1] + 0.5) * T, d = Math.hypot(tx - p.x, ty - p.y) || 1, v = Math.min(330, 90 + d * 3);
    const ex = (tx - p.x) / d * v - p.vx, ey = (ty - p.y) / d * v - p.vy;
    const near = [...w.bots, ...w.carls].some((e) => !(e.stun > 0) && Math.hypot(e.x - p.x, e.y - p.y) < 62) || w.wads.some((e) => Math.hypot(e.x - p.x, e.y - p.y) < 55);
    return { x: Math.abs(ex) > 45 ? Math.sign(ex) : 0, y: Math.abs(ey) > 45 ? Math.sign(ey) : 0, spin: near && p.spinCd <= 0, px: p.x, py: p.y };
  });
  for (const [k, on] of [["ArrowRight", want.x > 0], ["ArrowLeft", want.x < 0], ["ArrowDown", want.y > 0], ["ArrowUp", want.y < 0]]) {
    if (on && !held.has(k)) { held.add(k); await page.keyboard.down(k); }
    if (!on && held.has(k)) { held.delete(k); await page.keyboard.up(k); }
  }
  if (want.spin) await page.keyboard.press("Space");
  // crop: 560 x 315 of the 960 x 620 canvas, following the chair
  const W = 560, H = 315, x = Math.max(0, Math.min(960 - W, want.px - W / 2)), y = Math.max(44, Math.min(620 - H, want.py + 44 - H / 2));
  cam = cam ? [cam[0] + (x - cam[0]) * 0.09, cam[1] + (y - cam[1]) * 0.09] : [x, y];
  await page.evaluate(([a, b, z]) => { document.getElementById("screen").style.transform = `scale(${z}) translate(${-a}px,${-b}px)`; }, [...cam, 640 / W]);
}

async function floor(page, i) {
  await page.evaluate((n) => { [...document.querySelectorAll("#floor-list .floor")][n].click(); document.getElementById("b-roll").click(); }, i);
  held.clear(); cam = null;
}

export default {
  viewport: [640, 360],
  poster: 3,
  css: "#app{position:fixed!important;inset:0;padding:0!important;height:auto!important;display:block!important}#stage{position:absolute!important;inset:0;width:100%!important;height:100%!important;aspect-ratio:auto!important;border:0!important;box-shadow:none!important;overflow:hidden}#help{display:none!important}#screen{width:960px!important;height:620px!important;transform-origin:0 0}",
  async setup(page) {
    await page.route("**/quarterly-rollout/js/main.js", async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()) + "\nwindow.__world = () => world; window.__floors = showFloors;" }); });
    await page.evaluate((s) => localStorage.setItem("ambivalent.quarterly-rollout.v1", JSON.stringify(s)), SAVE);
    await page.reload();
    await page.addStyleTag({ content: `.site-topbar{display:none!important}::-webkit-scrollbar{display:none}${this.css}` });
    await page.waitForFunction(() => window.__world);
    await page.evaluate(() => window.__floors());
  },
  async play(page, clip) {
    await floor(page, 5);
    const step = () => drive(page);
    for (let i = 0; i < 6; i++) { await step(); await clip.skip(1 / 30); }
    await clip.run(8.5, step);
  },
};

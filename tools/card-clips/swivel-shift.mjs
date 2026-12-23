// A bot rolls through a basement floor: scoots along the shortest way to the nearest bonus, turns and shoots
// staples at whatever is close. Only the game's own keys are pressed. The picture is a 336 x 189 part of the playfield that follows the chair.
async function hooks() {
  const at = "/swivel-shift/js/";
  const [{ G }, { SAT }, { Tiles }, { Hooks }, { Input }] = await Promise.all(["game/state.js", "core/sat.js", "game/tiles.js", "game/hooks.js", "core/input.js"].map((f) => import(at + f)));
  let y = null, goal = null, goalAge = 0, roam = false, x0 = null; const done = new Set(); // bonuses reached, or given up on
  window.__ready = () => G.playerH > 0 && G.player;
  window.__arm = () => { Hooks.getInvItem(11299); G.ammoStaple = 60; Hooks.updateAmmo?.(false); };
  window.__bot = () => {
    const A = Input.actions, s = G.player, lv = G.level; A.clear();
    if (!s || !lv) return;
    const px = s.posH + 32, py = s.posV + 32, sprites = [];
    for (let q = SAT.head; q; q = q.next) if (q.task && q !== s) sprites.push(q);
    const mid = (q) => [q.posH + ((q.hot[1] + q.hot[3]) >> 1), q.posV + ((q.hot[0] + q.hot[2]) >> 1)];
    const blockedBy = new Set();
    for (const q of sprites) if ((q.kind >= 300 && q.kind < 690) || (q.kind >= 3900 && q.kind < 4300)) { const [x, z] = mid(q); blockedBy.add((x >> 5) * 128 + (z >> 5)); }
    const ok = (c, r) => { const f = Tiles.lookupFGKind(lv.fg(c, r)), b = Tiles.lookupBGKind(lv.bg(c, r)); return f === -1 && (b === 0 || b === 2 || b === 5) && !blockedBy.has(c * 128 + r); };
    const clear = (x, z) => { const n = Math.ceil(Math.hypot(x - px, z - py) / 12); for (let i = 1; i <= n; i++) if (!ok((px + (x - px) * i / n) >> 5, (py + (z - py) * i / n) >> 5)) return false; return true; };
    const roomy = (x, z) => [[0, 0], [12, 12], [-12, 12], [12, -12], [-12, -12]].every(([a, b]) => clear(x + a, z + b));
    const face = (x, z) => Hooks.findDesiredDirectionGeneric(py, px, z, x);
    const turn = (want) => { let d = ((want - s.dir) % 36 + 54) % 36 - 18; if (d > 0) A.add("rotLeft"); else if (d < 0) A.add("rotRight"); return Math.abs(d); };
    const foes = sprites.filter((q) => (q.kind >= 1700 && q.kind < 1850) || (q.kind >= 1900 && q.kind < 2300) || (q.kind >= 1100 && q.kind < 1300) || (q.kind >= 5000 && q.kind < 5100) || q.kind === 550)
      .map((q) => ({ q, p: mid(q) })).map((f) => ({ ...f, d: Math.hypot(f.p[0] - px, f.p[1] - py) }))
      .filter((f) => f.d < 215 && f.d > (f.q.kind === 550 ? 100 : 0) && clear(...f.p)).sort((a, b) => a.d - b.d);
    const near = (at, size, was) => { const want = Math.max(16, Math.min(464 - size, at - size / 2)); return was === null ? want : was + (want - was) * 0.12; };
    x0 = near(16 + px - G.viewLeft, 336, x0); y = near(16 + py - G.viewTop, 189, y);
    document.getElementById("screen").style.transform = `scale(${896 / 336}) translate(${-Math.round(x0)}px, ${-Math.round(y)}px)`;
    if (foes.length && G.ammoStaple > 0) {
      const f = foes[0]; if (turn(face(...f.p)) <= 1) A.add("fire");
      return;
    }
    // shortest way to the nearest bonus or item
    const c0 = px >> 5, r0 = py >> 5, from = new Map([[c0 * 128 + r0, -1]]), queue = [[c0, r0]], prizes = new Set(), far = [];
    for (let i = 0; i < 256; i++) { const o = lv.objOff(i); if (!lv.b(o)) continue; const id = lv.w(o + 2); if ((id >= 700 && id < 800) || (id > 11000 && id < 20000) || (id >= 1700 && id < 2000) || (id >= 5000 && id < 5100)) prizes.add(((lv.w(o + 14) + 10) >> 5) * 128 + ((lv.w(o + 12) + 10) >> 5)); }
    if (goal !== null && (goal === c0 * 128 + r0 || (!roam && !prizes.has(goal)) || ++goalAge > (roam ? 300 : 120))) { done.add(goal); goal = null; }
    if (goal === null) { goalAge = 0; for (const k of done) prizes.delete(k); } else { prizes.clear(); prizes.add(goal); }
    let end = null;
    for (let i = 0; i < queue.length && !end; i++) { const [c, r] = queue[i]; if (i && prizes.has(c * 128 + r)) { end = [c, r]; break; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (c + a) * 128 + r + b; if (!from.has(k) && ok(c + a, r + b)) { from.set(k, c * 128 + r); queue.push([c + a, r + b]); } } }
    if (goal === null) { roam = !end; if (!end) end = queue[queue.length - 1]; goal = end[0] * 128 + end[1]; } else if (!end) { done.add(goal); goal = null; end = [c0, r0]; }
    const way = []; for (let k = end[0] * 128 + end[1]; k !== -1; k = from.get(k)) way.unshift([k >> 7, k & 127]);
    let to = way[Math.min(1, way.length - 1)];
    for (const w of way.slice(1, 9)) if (roomy(w[0] * 32 + 16, w[1] * 32 + 16)) to = w;
    const x = to[0] * 32 + 16, z = to[1] * 32 + 16, d = Math.hypot(x - px, z - py) || 1;
    // steer against sideways drift, scoot (the chair rolls backwards) when lined up
    const vx = (x - px) / d * 900 - s.f50 * 0.6, vz = (z - py) / d * 900 - s.f4e * 0.6;
    const off = turn((face(px + vx, py + vz) + 18) % 36);
    if (off <= 3 && Math.hypot(vx, vz) > 150) A.add("scoot");
  };
}

export default {
  path: "/swivel-shift/?level=6",
  viewport: [896, 504],
  poster: 4,
  css: "#menubar,#foot,.pad{display:none!important}body{padding:0!important;overflow:hidden}#app{height:100vh!important}#stage{position:fixed!important;inset:0;width:640px!important;height:480px!important}#screen{width:640px!important;height:480px!important;transform-origin:0 0}",
  async setup(page) {
    await page.evaluate(hooks);
    // the same dice and a stopped clock from the first moment of the level, so that every recording is the same
    await page.evaluate(() => { let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); document.getElementById("start").click(); });
    const until = Date.now() + 40000;
    while (Date.now() < until && !(await page.evaluate(() => { if (!window.__ready()) return false; window.__clip.hold(); return true; }))) await page.waitForTimeout(30);
    const pass = (seconds) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__clip.step(1000 / 30); }, Math.round(seconds * 30));
    for (let i = 0; i < 3; i++) { await pass(0.7); await page.keyboard.down("Enter"); await pass(0.1); await page.keyboard.up("Enter"); }
    await pass(2);
    await page.evaluate(() => window.__arm());
  },
  async play(page, clip) {
    const bot = () => page.evaluate(() => window.__bot());
    const pass = async (seconds) => { for (let i = 0; i < seconds * 30; i++) { await bot(); await clip.skip(1 / 30); } };
    await pass(2.4); // the fade-in and the level's name
    await clip.run(5.8, bot);
    await pass(6.8);
    await clip.run(3.4, bot);
  },
};

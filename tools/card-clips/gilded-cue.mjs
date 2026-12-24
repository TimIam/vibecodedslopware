// Solo practice at the snooker table: the break seen from the end of the table, then a run of pots from above.
// The live game keeps its rooms on a server. Nothing here talks to it: the page gets a stand-in for that one connection
// which runs the game's own rules and ball physics (/gilded-cue/game.mjs), the way the server does for one player.
const standIn = () => {
  window.WebSocket = class {
    constructor() { this.readyState = 0; window.__srv = this; this.go(); }
    async go() {
      const G = this.G = await import("/gilded-cue/game.mjs"), L = await import("/gilded-cue/lounge.mjs");
      Object.assign(this, { balls: G.rack(), on: 1, shot: null, until: 0, aim: null, run: 0, rev: 0, dirty: false, since: Date.now(), log: [] });
      const p = this.p = { id: "you", name: "You", x: 0, z: 4.56, yaw: 0, pitch: -.225, score: 0, seat: 0, dx: 0, dz: 0, last: 0 };
      setInterval(() => {
        if ((p.dx || p.dz) && Date.now() - p.last < 400) { if (p.auto) L.walkToTable(p, [p], .108); else G.move(p, p.dx * .108, p.dz * .108, [p]); this.dirty = true; }
        if (this.shot) { for (let i = 0; i < 10; i++) if (!G.step(this.balls, this.shot, .004)) { this.settle(); break; } this.dirty = true; }
        if (this.dirty) this.sync();
      }, 40);
      this.readyState = 1; this.onopen?.();
    }
    send(text) {
      const m = JSON.parse(text), p = this.p;
      if (m.type === "join") { this.out({ you: p.id }); this.out({ chat: [] }); this.sync(); }
      if (m.type === "move") { const s = Math.max(1, Math.hypot(m.x, m.z)); if (Number.isFinite(m.pitch)) p.pitch = m.pitch; p.auto = m.auto === true; p.dx = m.x / s; p.dz = m.z / s; p.yaw = m.yaw; p.last = Date.now(); }
      if (m.type === "ready" && !this.until && !this.shot) { this.until = Date.now() + 45000; this.sync(); }
      if (m.type === "shoot" && !this.shot && this.until) { this.shot = this.G.strike(this.balls, m.angle, m.power, m.english || 0, m.follow || 0); this.until = 0; this.out({ strike: m.power }); this.sync(); }
    }
    settle() {
      const s = this.G.score(this.balls, this.on, this.shot); this.shot = null; this.on = s.next; this.log.push(s.points);
      if (s.points) { this.p.score += s.points; this.run += s.points; } else this.run = 0;
      this.until = Date.now() + 45000;
    }
    sync() {
      this.dirty = false; const { id, name, x, z, yaw, pitch, score, seat } = this.p, c = this.balls[0];
      this.out({ state: { waiting: null, rev: ++this.rev, id: 1, players: [{ id, name, x, z, yaw, pitch, score, seat }], turn: id, on: this.on, until: this.until, now: Date.now(), over: "", rolling: !!this.shot,
        balls: this.balls.map((b) => (b.drop ? [b.x, b.z, b.drop.depth] : b.off ? null : [b.x, b.z])), spin: [c.rx, c.rz, c.side], song: 40, since: this.since, run: this.run, aim: null } });
    }
    out(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    close() {}
  };
};
// Works out a pot like a player would: line up each ball with each pocket, try it, keep the best. Returns where to click.
const findPot = async (power) => {
  const { angleAt } = await import("/gilded-cue/scene.mjs"), S = window.__srv, G = S.G, W = innerWidth, H = innerHeight, pix = [];
  for (let r = 0; r < 60; r += 3) {
    for (let x = 60 + r; x < W - 60 - r; x += 1) pix.push([x, 70 + r], [x, H - 110 - r]);
    for (let y = 70 + r; y < H - 110 - r; y += 1) pix.push([60 + r, y], [W - 60 - r, y]);
  }
  const aims = pix.filter(([x, y]) => document.elementFromPoint(x, y)?.id === "world").map(([x, y]) => ({ x, y, a: angleAt(x, y) }));
  const c = S.balls[0], turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)), tries = [];
  for (const b of S.balls.slice(1)) {
    if (b.off || (S.on === 8 ? b.v < 2 : b.v !== S.on)) continue;
    for (const [px, pz] of G.pockets) {
      const tx = px * .985 - b.x, tz = pz * .985 - b.z, t = Math.hypot(tx, tz), gx = b.x - tx / t * 2 * G.R, gz = b.z - tz / t * 2 * G.R;
      const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz), cut = (dx * tx + dz * tz) / d / t;
      if (cut < .35) continue;
      tries.push({ a: Math.atan2(dx, -dz), hard: d * t / cut });
    }
  }
  tries.sort((p, q) => p.hard - q.hard);
  let best = null, n = 0;
  for (const t of tries.slice(0, 40)) {
    for (const q of aims.map((p) => ({ ...p, off: Math.abs(turn(p.a - t.a)) })).sort((p, r) => p.off - r.off).filter((p, i, all) => !i || p.off - all[i - 1].off > 1e-4).slice(0, 5)) {
      const balls = S.balls.map((b) => ({ ...b })), shot = G.strike(balls, q.a, power); let k = 0, at = 0;
      while (k < 5000 && G.step(balls, shot, .004)) { k++; if (!at && shot.pots.length) at = k * .004; }
      const s = G.score(balls, S.on, shot); n++;
      if (s.points && at < 1.9 && (!best || s.points > best.points)) best = { x: q.x, y: q.y, points: s.points, at };
    }
    if (best && (S.on === 1 || best.points > 4)) break;
  }
  return best && { ...best, n };
};
export default {
  viewport: [960, 540],
  crf: 28,
  poster: 1.2,
  css: "header,#chat,#aimtip,.keys,#notice,#status,#back,#stick{display:none!important}",
  async setup(page) {
    await page.addInitScript(standIn);
    await page.reload();
    await page.addStyleTag({ content: this.css });
    await page.waitForFunction(() => window.__srv?.rev >= 1, null, { timeout: 30000 });
    await page.waitForTimeout(2500);
    await page.keyboard.press("e");
    await page.waitForFunction(() => document.body.classList.contains("shooting"), null, { timeout: 15000 });
    await page.waitForTimeout(500);
  },
  async play(page, clip) {
    const power = (v) => page.evaluate((n) => { const p = document.getElementById("power"); p.value = n; p.dispatchEvent(new Event("input")); }, v);
    const still = async () => { for (let i = 0; i < 250 && await page.evaluate(() => !!__srv.shot); i++) await clip.skip(0.1); await clip.skip(0.3); };
    // the break: aimed at the pack, then watched from where the player stands
    await power(100);
    await clip.skip(0.2);
    await page.keyboard.press("Space");
    await page.keyboard.press("Escape");
    await clip.run(2.6);
    await still();
    await page.keyboard.press("e");
    await clip.skip(0.3);
    let shown = 0;
    for (let n = 0; n < 8 && shown < 3; n++) {
      await power(55);
      await clip.skip(0.1);
      const pot = await page.evaluate(findPot, 0.55);
      if (!pot) { await page.keyboard.press("Space"); await clip.skip(0.5); await still(); continue; }
      await page.mouse.move(pot.x, pot.y); await page.mouse.down(); await page.mouse.up();
      await clip.run(0.4);
      await page.keyboard.press("Space");
      await clip.run(Math.max(1.3, pot.at + 0.5));
      await still(); shown++;
    }
  },
};

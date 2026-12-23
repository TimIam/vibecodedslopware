// A small skiing bot: steers round trees with the game's own keys, aims for ramps and flips off them,
// and lets the bear get close. Everything between the two cuts is skipped.
function bot() {
  let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  const b = window.__bear, p = b.player, k = b.keys;
  window.__want = { slow: false, flip: "KeyS", ramps: true };
  window.__info = {};
  let ramp = null;
  window.__drive = () => {
    const w = window.__want, objs = [], ci = Math.floor(-p.z / 50);
    for (let i = ci; i <= ci + 1; i++) objs.push(...(b.chunks.get(i)?.objs || []));
    ramp = null;
    if (w.ramps) for (const o of objs) if (o.type === "ramp" && p.z - o.z > 3 && Math.abs(o.x - p.x) < (p.z - o.z) * 0.45 && (!ramp || o.z > ramp.z)) ramp = o;
    const fwd = p.v > 6 ? 34 : 18;
    let best = 0, score = -1e9;
    for (let a = -0.7; a <= 0.701; a += 0.05) {
      const sx = Math.sin(a), sz = -Math.cos(a);
      let free = fwd;
      for (const o of objs) {
        if (o.type === "gate" || o.type === "ramp") continue;
        const dx = o.x - p.x, dz = o.z - p.z, along = dx * sx + dz * sz, side = Math.abs(dx * sz - dz * sx);
        if (along > 0 && along < free && side < o.r + 1.1) free = along;
      }
      let s = free * 2 - Math.abs(a) * 5 - Math.abs(a - p.vdir) * 8 - Math.max(0, Math.abs(p.x + sx * 25) - 24) * 2;
      if (ramp) s -= Math.abs(a - Math.atan2(ramp.x - p.x, p.z - ramp.z)) * 60;
      if (s > score) { score = s; best = a; }
    }
    for (const c of ["KeyA", "KeyD", "KeyW", "KeyS", "KeyQ"]) k.delete(c);
    if (p.air) {
      if (p.airT > 0.05 && p.airT < 0.3 && w.flip) { k.add(w.flip); if (p.airT > 0.1) k.add("KeyQ"); }
    } else {
      const err = best - p.vdir, slip = p.heading - p.vdir;
      if (Math.abs(err) > 0.03 && Math.abs(slip) < 0.11) k.add(err > 0 ? "KeyD" : "KeyA");
      k.add(w.slow && p.v > 7 ? "KeyS" : "KeyW");
    }
    window.__info = { ramp: ramp && p.z - ramp.z, off: ramp && ramp.x - p.x, air: p.air, v: p.v, crash: p.crashT, gap: b.bear.on ? Math.hypot(b.bear.x - p.x, b.bear.z - p.z) : 999, m: -p.z, state: b.state };
    return window.__info;
  };
  // advance without recording until the test holds
  window.__until = (test, max) => { const f = (0, eval)(test); for (let i = 0; i < max * 30; i++) { if (f(window.__drive(), p)) return true; window.__clip.step(1000 / 30); } return false; };
}

export default {
  path: "/bear-run/?fixres",
  viewport: [640, 360],
  css: ":root{--bar:0px!important}.site-topbar{display:block!important;position:fixed!important;height:1px!important;min-height:0!important;padding:0!important;border:0!important;overflow:hidden!important;opacity:0}#game{transform:scale(1.3);transform-origin:50% 62%}#camBtn,#musicBtn,#muteBtn,#best{display:none!important}#stats{zoom:.75}#bear{bottom:10px!important}",
  poster: 4.9,
  crf: 29,
  async setup(page) {
    await page.waitForFunction(() => window.__bear && !document.getElementById("startBtn").disabled, null, { timeout: 80000 });
    await page.evaluate(() => dispatchEvent(new Event("resize")));
    await page.evaluate(bot);
  },
  async play(page, clip) {
    const run = (s, fn) => clip.run(s, async (i, t) => { await fn?.(i, t); await page.evaluate(() => window.__drive()); });
    await page.keyboard.press("Enter");
    await page.evaluate(() => window.__until("(i)=>i.ramp&&i.ramp<16&&Math.abs(i.off)<0.8&&i.v>13&&!i.air", 60));
    await run(3.6);
    await page.evaluate(() => window.__until("(i)=>i.gap<60", 40));
    await page.evaluate(() => { Object.assign(window.__want, { slow: true, ramps: false }); return window.__until("(i)=>i.gap<17", 40); });
    await page.evaluate(() => { window.__want.slow = false; });
    await run(5, async (i) => { if (i === 50) await page.keyboard.press("KeyE"); });
  },
};

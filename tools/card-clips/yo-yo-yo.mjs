// Yo, Yo-Yo!: out of the bottom of the toy box. A small autopilot aims, swings and lets go on the real physics.
export default {
  path: "/yo-yo-yo/?shot",
  viewport: [960, 540],
  clock: "step",
  poster: 3.4,
  crf: 27,
  css: "#fade{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__yo && document.querySelector("#load.gone"), null, { timeout: 90000 });
    await page.evaluate(async () => {
      const y = window.__yo; await y.play("home", false); while (y.mode !== "play") { await new Promise((r) => setTimeout(r, 100)); y.pads.on("any"); } y.pads.enabled = true;
      const s = y.sim, st = y.stage, T = y.tune, G = (id) => s.grabPos(s.level.grabs.find((g) => g.id === id));
      s.teleport([-4, 0.6, -1]); s.length = 9; st.yaw = -0.9; st.pitch = 0.2;
      const plan = [["a", [3, 4, -4.5], [2.2, 2.2]], ["b", [8.2, 7.2, 1.2], [2.2, 1.7]], ["c", [2.6, 10.7, 5], [1.8, 1.8]], ["d", [-5.6, 14.4, 5.2], [2.8, 1.4]], ["e", [-6.4, 18.9, 0.2], [2, 1.2]]];
      let i = 0, wait = 0, aimed = 0, hung = 0, air = false;
      const key = (k, on) => (on ? y.pads.down.add(k) : y.pads.down.delete(k)), ease = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
      const steer = (dx, dz) => { const c = Math.cos(st.yaw), q = Math.sin(st.yaw), x = dx * c - dz * q, z = -dx * q - dz * c; key("KeyD", x > 0.35); key("KeyA", x < -0.35); key("KeyW", z > 0.35); key("KeyS", z < -0.35); };
      const lands = (to, h) => { const p = s.p.clone(), v = s.vel.clone(); v.y += T.letGoLift; for (let k = 0; k < 300; k++) { v.y -= T.gravity / 120; p.addScaledVector(v, 1 / 120); if (v.y < 0 && p.y - 0.5 <= to[1]) return Math.abs(p.x - to[0]) < h[0] * 0.7 && Math.abs(p.z - to[2]) < h[1] * 0.7; } return false; };
      window.__auto = true;
      (function loop() {
        requestAnimationFrame(loop); if (!window.__auto || !plan[i]) return; const [id, to, half] = plan[i], g = G(id), cam = st.cam.position;
        if (s.rope.mode === "hang") {
          y.pads.mouse = false; hung++; const d = [to[0] - g.x, to[2] - g.z], m = Math.hypot(...d), n = [d[0] / m, d[1] / m], along = s.vel.x * n[0] + s.vel.z * n[1], side = (s.p.x - g.x) * n[0] + (s.p.z - g.z) * n[1];
          key("KeyQ", s.rope.len > s.rope.caught * 0.55); const q = Math.abs(along) < 0.3 ? (side > 0 ? -1 : 1) : Math.sign(along); steer(n[0] * q, n[1] * q); key("KeyF", hung > 14 && lands(to, half)); air = true;
          st.yaw = ease(st.yaw, Math.atan2(-(to[0] - s.p.x), -(to[2] - s.p.z)), 0.035); st.pitch += (0.02 - st.pitch) * 0.05;
        } else if (air) {
          key("KeyQ", false); key("KeyF", false); hung = 0; const e = [(to[0] - s.p.x) * 2.2 - s.vel.x, (to[2] - s.p.z) * 2.2 - s.vel.z], m = Math.hypot(...e); m > 0.7 ? steer(e[0] / m, e[1] / m) : steer(0, 0);
          if (s.grounded && Math.hypot(s.vel.x, s.vel.z) < 2.5) { steer(0, 0); air = false; wait = 0; aimed = 0; if (s.p.y > to[1]) i++; }
        } else if (s.rope.mode !== "fly") {
          const d = [g.x - cam.x, g.y - cam.y, g.z - cam.z]; st.yaw = ease(st.yaw, Math.atan2(-d[0], -d[2]), 0.13); st.pitch += (Math.atan2(d[1], Math.hypot(d[0], d[2])) - st.pitch) * 0.13;
          if (++wait > 6) { y.pads.mouse = true; if (s.target?.id === id && ++aimed > 5 && s.rope.charge >= 1) y.pads.mouse = false; }
        }
      })();
    });
  },
  async play(page, clip) { await clip.run(9); if (process.env.LOG) console.log(await page.evaluate("JSON.stringify(__yo.sim.p.toArray())")); },
};

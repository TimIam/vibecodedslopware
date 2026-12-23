// Two jobs: the last seconds of a chainsaw back cut and the big tree coming down, then the harvester
// felling, stripping and bucking a pine. The game's own keys and buttons do the work; only the camera is placed.
const press = (page, id) => page.evaluate((i) => document.getElementById(i).click(), id);

export default {
  path: "/timberline/",
  viewport: [896, 504],
  crf: 30,
  poster: 5,
  css: "#app{inset:0!important}#panel,#plan,#toasts,#jobcard,#menuBtn,#actionbar,#meter,#modal{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__timberline && !document.getElementById("menu").hidden, null, { timeout: 60000 });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      let s = 11; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); // the same trees every time
      const t = window.__timberline; t.save.owned.push("sawBig", "ppe"); t.save.equipped = "sawBig";
      window.dispatchEvent(new Event("resize"));
      t.startJob(t.LOCATIONS.find((l) => l.id === "ridge"));
      document.getElementById("withLean").click();
    });
    await page.waitForTimeout(1500);
  },
  async play(page, clip) {
    const g = (f, arg) => page.evaluate(f, arg);
    // face cut: top, then bottom, each stopped on its mark
    await press(page, "next");
    await page.keyboard.down("Space");
    for (const k of ["dTop", "dBot"]) {
      await g((k) => { window.__timberline.G.activeCut = k === "dTop" ? "top" : "bottom"; }, k);
      for (let i = 0; i < 200 && await page.evaluate((k) => { const n = window.__timberline.G.felling.cut.notch; return !n.removed && n[k] < n.target - 0.004; }, k); i++) await clip.skip(1 / 15);
    }
    await page.keyboard.up("Space");
    await press(page, "next");
    await clip.skip(1.5);
    // back cut until the wood is nearly giving way
    await page.keyboard.down("Space");
    for (let i = 0; i < 400; i++) {
      const s = await g(() => { const { G } = window.__timberline; return { load: G.felling.load, step: G.step, T: G.felling.lastStats?.hingeT / (G.tree.R * 2) }; });
      if (s.step !== "back" || s.load > 0.2 || s.T < 0.15) break;
      await clip.skip(1 / 15);
    }
    // the last of the cut from the game's own close-up, then the fall from a place where no trunk is in the way
    let fell = null, moved = false;
    for (let i = 0, last = false; i < 300 && !last; i++) {
      const [step, phase] = await g(() => { const { G } = window.__timberline; return [G.step, G.felling?.phase]; });
      if (step === "falling" && fell === null) { fell = i; await page.keyboard.up("Space"); await page.keyboard.press("KeyR"); }
      if (fell !== null && i >= fell + 30 && !moved) {
        moved = true;
        await g(() => {
          const t = window.__timberline, tr = t.G.tree, H = tr.H, L = (x, y, z) => tr.root.localToWorld(new t.THREE.Vector3(x, y, z)), others = t.world.standing.filter((o) => o !== tr.spec);
          const gap = (p, q) => Math.min(...others.map((o) => { const dx = q.x - p.x, dz = q.z - p.z, k = Math.max(0, Math.min(1, ((o.x - p.x) * dx + (o.z - p.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(p.x + dx * k - o.x, p.z + dz * k - o.z) - k * 0.5; }));
          let best = null;
          for (const sd of [-1, 1]) for (let x = -0.3; x < 0.8; x += 0.05) for (let z = 0.45; z < 0.95; z += 0.05) {
            const p = L(H * x, 0, sd * H * z), score = [0, 0.25, 0.5, 0.75].reduce((a, k) => a + Math.min(1.5, gap(p, L(H * k, 0, 0))), 0);
            if (!best || score > best.score) best = { p, score };
          }
          best.p.y = Math.max(best.p.y, t.world.height(best.p.x, best.p.z)) + 3;
          t.look(best.p, L(H * 0.32, H * 0.27, 0));
        });
      }
      if (phase === "landed" || phase === "hung") { last = true; }
      await clip.run(1 / 30);
    }
    await page.keyboard.up("Space");
    await clip.run(0.5);
    // the harvester
    await g(() => { const t = window.__timberline; t.startJob(t.LOCATIONS.find((l) => l.id === "plantation")); });
    await clip.skip(0.3);
    await g(() => {
      const { harvester: h, camera, controls } = window.__timberline, t = h.turretWorld();
      // look over the machine at the tree: the stem in reach and the camera place with nothing in front of either
      const reach = h.specs.filter((s) => { const d = Math.hypot(s.x - t.x, s.z - t.z); return d > 4 && d < 9.5; });
      const gap = (px, pz, qx, qz, s) => Math.min(...h.specs.filter((o) => o !== s).map((o) => { const dx = qx - px, dz = qz - pz, k = Math.max(0, Math.min(1, ((o.x - px) * dx + (o.z - pz) * dz) / (dx * dx + dz * dz))); return Math.hypot(px + dx * k - o.x, pz + dz * k - o.z); }));
      let best = null;
      for (const s of reach) for (const off of [1.7, 1.9, 2.1, -1.7, -1.9, -2.1]) for (let d = 7; d < 12; d += 0.5) {
        const a = Math.atan2(s.z - h.pos.z, s.x - h.pos.x) + off, x = h.pos.x + Math.cos(a) * d, z = h.pos.z + Math.sin(a) * d;
        const score = Math.min(1.5, gap(x, z, h.pos.x, h.pos.z, s)) + Math.min(1.2, gap(x, z, s.x, s.z, s)) + d * 0.05;
        if (!best || score > best.score) best = { x, z, s, score };
      }
      const s = best.s; h.grab(s);
      camera.position.set(best.x, h.pos.y + 4.5, best.z); controls.update();
      // the stem goes down across the picture, away from the machine and towards the camera, into the clearing
      const vx = best.x - s.x, vz = best.z - s.z, sg = Math.sign(-vz * (s.x - h.pos.x) + vx * (s.z - h.pos.z)) || 1;
      h.fellAz = Math.atan2(sg * vx + vz * 1.1, sg * -vz + vx * 1.1);
    });
    await clip.skip(1.9);
    await page.keyboard.press("Space"); // saw
    await clip.skip(0.9);
    await clip.run(1.7);
    await page.keyboard.press("Space"); // feed
    for (let k = 0; k < 2; k++) { await clip.run(0.95); await page.keyboard.press("KeyB"); }
    await clip.run(0.2);
  },
};

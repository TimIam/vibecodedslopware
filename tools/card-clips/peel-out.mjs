// One pie down the line, worked by the game's own physical hand: pound the dough, ladle the sauce, throw the
// cheese and pepperoni, then peel it out of the oven.
export default {
  path: "/peel-out/",
  viewport: [800, 450], crf: 29, poster: 9.4,
  css: "#game,.vig{top:0!important;inset:0!important;height:100vh!important}#top,#mute,#rail,#newtix,#coach,#held,#pops,#stations,#keys,#bubbles{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__po, null, { timeout: 60000 });
    await page.evaluate(() => {
      // The game would lock the mouse pointer. Refuse, so it falls back to its unlocked mode and never listens to the PC's real mouse.
      Element.prototype.requestPointerLock = () => Promise.reject(new Error("no pointer lock in a recording"));
      document.querySelector("#start").click();
      const p = __po; p.input.soft = true; p.setMode("play"); p.G.coach = false; p.G.nextOrder = 1e9;
      // Aim the hand smoothly: the target moves at a limited speed, the hand's own weight does the rest.
      window.__to = (x, z, k = 0.2) => { const cx = p.G.camX + p.H.cur.x, cz = p.H.cur.z; p.aim(cx + (x - cx) * k, cz + (z - cz) * k); };
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { 
      // The card is small: crop the game's camera to the part of the counter where the hand works.
      window.__crop = (x, y, w) => __po.camera.setViewOffset(800, 450, x * 800, y * 450, w * 800, w * 450);
      __crop(0.25, 0.3, 0.5);
    });
  },
  async play(page, clip) {
    const js = (fn, arg) => page.evaluate(fn, arg);
    // 1. Bench: a ball from the tray, pounded and spun flat.
    console.log(await js(() => {
      const p = __po, b = p.trays[1].slots.find(Boolean);
      p.trays[1].slots[p.trays[1].slots.indexOf(b)] = null;
      window.__pie = b; b.pos.set(-2.5, p.L.BENCH, -0.12); b.support = { kind: "surface", top: p.L.BENCH, s: null }; b.makeRound(7);
      p.aim(-2.5, -0.1); return b.sizeIn;
    }));
    await clip.skip(0.8);
    await clip.run(1.9, (f) => js((f) => {
      const p = __po, b = window.__pie, c = f % 11, n = Math.floor(f / 11), a = n * 2.2, r = b.meanR * 0.5;
      __to(b.pos.x + Math.cos(a) * r, b.pos.z + Math.sin(a) * r, 0.5);
      p.btn(false, c >= 5);
    }, f));
    await js(() => __po.btn(false, false));
    console.log("size", await js(() => [__pie.sizeIn, __pie.ruined, __pie.support?.kind]));
    // 2. Make table: the same pie on the wood peel. Ladle the sauce on, then handfuls of cheese and pepperoni.
    await js(() => {
      const p = __po, b = window.__pie; b.makeRound(14); p.goto(2); __crop(0.25, 0.28, 0.56);
      const w = p.woodPeel; w.pos.set(-0.02, p.L.COUNTER, -0.14); w.sync();
      b.pos.set(w.pos.x, w.topY(), w.pos.z); w.pie = b; b.support = { kind: "peel", peel: w, ox: 0, oz: 0, vx: 0, vz: 0, stuck: true, seat: 0 };
      p.aim(0.42, 0.27);
      // Wind around the pie from the middle out: k goes 0 to 1.
      window.__spiral = (k, turns, dz, rate = 0.4) => { const a = k * turns * 6.283, r = 0.02 + 0.14 * k; __to(__pie.pos.x + Math.cos(a) * r, __pie.pos.z + Math.sin(a) * r + dz, rate); };
      window.__full = () => { p.ladle.amount = 1; };
    });
    await clip.skip(1);
    await js(() => __po.btn(true, false));
    await clip.skip(0.4);
    await js(() => { __po.H.height = 0.1; });
    for (let i = 0; i < 24; i++) { await js(() => __spiral(0, 1, 0.25, 0.15)); await clip.skip(1 / 30); }
    console.log("ladle", await js(() => [__po.H.held?.kind, __po.ladle.amount]));
    await js(() => { __po.H.height = 0; __po.btn(true, true); });
    const sauce = (n) => (f) => js(([k]) => { __full(); __spiral(k, 3.6, 0.25); }, [f / n]);
    await clip.run(1.2, sauce(57));
    for (let i = 36; i < 135; i++) { await sauce(80)(Math.min(80, i)); await clip.skip(1 / 30); if (i > 80) await js((i) => { __ph = 0; __full(); const a = i * 0.32; __to(__pie.pos.x + Math.cos(a) * 0.1, __pie.pos.z + Math.sin(a) * 0.1 + 0.25, 0.4); }, i); }
    await clip.run(0.8, (f) => js((f) => { __full(); const a = 43 + f * 0.3; __to(__pie.pos.x + Math.cos(a) * 0.14, __pie.pos.z + Math.sin(a) * 0.14 + 0.25, 0.4); }, f));
    console.log("sauce", await js(() => __pie.sauceCov()));
    await js(() => { __po.btn(true, false); __po.btn(false, false); __po.ladle.goHome(); __po.ladle.support = { kind: "surface", top: __po.ladle.home.y }; });
    const handful = async (x, seconds, show, turns) => {
      const go = show ? (s, fn) => clip.run(s, fn) : async (s, fn) => { for (let i = 0; i < s * 30; i++) { await fn(i); await clip.skip(1 / 30); } };
      await go(0.3, () => js((x) => __to(x, 0, 0.45), x));
      await js(() => __po.btn(true, false));
      await go(0.1, () => js((x) => __to(x, 0, 0.45), x));
      await go(seconds, (f) => js(([f, n, t]) => { const k = f / n, a = k * t * 6.283 + (window.__ph = window.__ph || 0), r = 0.03 + 0.11 * ((f % 9) / 9); __to(__pie.pos.x + Math.cos(a) * r, __pie.pos.z + Math.sin(a) * r, 0.4); }, [f, seconds * 30, turns]));
      await js(() => { __po.btn(false, false); __ph += 1.3; });
    };
    await clip.skip(0.3);
    for (let i = 0; i < 4; i++) await handful(0.675, 1.1, false, 1.4);
    await js(() => { for (const b of __po.K.bins) { b.servings = b.max; b.setFill(); } });
    await handful(0.675, 1.0, true, 1.3);
    await handful(0.91, 1.1, false, 1.3);
    await handful(0.91, 1.0, true, 1.3);
    await clip.run(0.3);
    console.log("tops", await js(() => [__pie.cheeseCov(), __pie.pieces.length]));
    // 3. The oven: the door is down and the pie is done. Slide the metal peel under it and bring it out.
    await js(() => {
      const p = __po, b = window.__pie, x = p.L.OVEN_X[0]; p.goto(3); __crop(0.06, 0.3, 0.6);
      p.woodPeel.pie = null; p.woodPeel.goHome(); p.woodPeel.support = { kind: "surface", top: p.woodPeel.home.y };
      b.pos.set(x, p.L.DECK, -0.8); b.support = { kind: "surface", top: p.L.DECK, s: p.K.surfaces.find((s) => s.kind === "deck" && s.id === 0) };
      b.bake = 0.92; b.dirty = true; b.geoDirty = true; b.layShreds();
      const o = p.K.ovens[0]; o.angle = 1.5; o.vel = 0;
      const m = p.metalPeel; m.pos.set(x, p.L.DECK, -0.3); m.support = null; m.held = true; m.justGrabbed = 4; p.H.gripZ = m.gripZ; p.H.peelOffX = 0; p.H.held = m;
      p.H.pos.set(x, 1.05, m.pos.z + m.gripZ); p.H.vel.set(0, 0, 0); p.aim(x, m.pos.z + m.gripZ);
      p.input.lmb = true;
    });
    await clip.skip(0.5);
    await clip.run(1.0, () => js(() => __to(__po.L.OVEN_X[0], -0.2, 0.1)));
    console.log("on the peel", await js(() => [!!__po.metalPeel.pie, __po.metalPeel.pos.toArray(), __po.H.pos.toArray()]));
    await clip.run(2.0, (f) => js((f) => { __to(__po.L.OVEN_X[0] + (f > 28 ? 0.25 : 0), 0.52, 0.06); if (f > 14) __po.H.height = Math.min(0.16, __po.H.height + 0.006); }, f));
    console.log("out", await js(() => [__pie.support.kind, __pie.bake]));
  },
};

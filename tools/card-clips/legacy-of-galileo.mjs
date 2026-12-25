// Five shots flown by the game's own autopilot: a launch, Io erupting, docking with the transport, then the probe's fall into Jupiter.
const fly = (page, o) => page.evaluate((o) => {
  const L = __lg, { S } = L; if (!S.g) L.doit.new(); Object.assign(S.g, { t: o.day * 86400, at: o.at, prop: o.prop || 34000, money: 900, hull: 100, dose: 0, hold: [], ship: o.ship || "starling" });
  S.g.weather = o.plume ? [{ kind: "plume", moon: 0, t0: 0, t1: 9e9, off: 0.03, height: 260e3, width: 60e3, power: 0.05, p: 1, real: true, lead: 0, name: "Pele" }] : [];
  L.port("route"); L.plan(o.to); S.ui.trip.why = ""; if (o.wait === false) Object.assign(S.ui.trip, { t0: S.g.t, wait: 0 }); L.launch(); const f = S.f, ok = { prox: () => f.prog === "PROX" && Math.hypot(...f.rel().p) < o.near, land: () => f.prog === "FINAL" && f.alt < o.near, up: () => f.alt > o.near }[o.until]; f.warp = 6e4; f.hull = 100; let n = 0; while (!ok() && n++ < 40000) f.advance(1 / 30); f.events.length = 0; f.warp = 1; if (o.view) Object.assign(S.stage.view, o.view);
}, o);
export default {
  viewport: [960, 540], poster: 9.6, crf: 28,
  css: "#hud,#book,#toast,#say,#act,#sig,#dish,#dive .pane,#gauge{display:none!important}#game{position:fixed!important;z-index:0;inset:0!important;width:100%!important;height:100%!important}",
  async setup(page) { await page.waitForFunction(() => window.__ready, null, { timeout: 90000 }); await page.evaluate(() => { __lg.doit.new(); __lg.S.stage.resize(); }); },
  async play(page, clip) {
    const warp = (n) => () => page.evaluate((n) => { if (__lg.S.f) __lg.S.f.warp = n; }, n), look = (o) => () => page.evaluate((o) => { const v = __lg.S.stage.view; v.taz += o.az || 0; v.tdist *= o.z || 1; }, o);
    await fly(page, { day: 0.4, at: 2, to: 3, wait: false, until: "up", near: 1, view: { mode: "chase", taz: 0.5, tel: 0.1, tdist: 80 } }); await clip.skip(0.1); await clip.run(3, warp(1.3));
    await page.evaluate(() => { __lg.doit.title(); __lg.S.stage.view.tdist = 70; }); await clip.skip(0.3); await clip.run(1.8, look({ az: 0.0015, z: 0.998 }));
    await fly(page, { day: 5, at: 1, to: 0, plume: true, until: "land", near: 75, view: { mode: "chase", taz: 0.5, tel: 0.1, tdist: 70 } }); await clip.skip(0.4); await clip.run(3, warp(3));
    await fly(page, { day: 20, at: 3, to: "ship", prop: 9000, until: "prox", near: 420 }); await clip.skip(0.6); await clip.run(1.6, warp(10)); await page.evaluate(() => { const f = __lg.S.f; let n = 0; f.warp = 10; while (Math.hypot(...f.rel().p) > 75 && n++ < 9000) f.advance(1 / 30); f.events.length = 0; }); await clip.skip(0.6); await clip.run(2.2, warp(5));
    await page.evaluate(() => { __lg.S.f.status = "flying"; Object.assign(__lg.aim, { hull: 2, antenna: 2 }); __lg.dive(); let n = 0; while (__lg.S.D.gees < 60 && n++ < 9000) __lg.step(1 / 30); }); await clip.run(2);
    await page.evaluate(() => { const D = __lg.S.D; let n = 0; while (D.mach > 0.93 && n++ < 9000) D.step(1 / 30); D.act(); for (let i = 0; i < 40; i++) D.step(1 / 30); }); await clip.skip(0.3); await clip.run(2.2);
    await page.evaluate(() => { const D = __lg.S.D; let n = 0; D.act(); while (D.bar < 1.6 && n++ < 90000) { D.aim[0] = D.aim[1] = 0; D.step(1 / 30); } }); await clip.skip(1.2); await clip.run(2.2);
  },
};

// A warehouse fills up: racks drop in, servers slide home, incidents get tapped; then the next hall, far bigger, does the same.
// The money comes from the game's own playtest hook; every rack and server is bought with sim.buy(), as the shop does.
function build() {
  const { sim, scene, data } = window.__game;
  const infra = { 3: ["pwr_substation", "cool_crac", "net_core_router", "pwr_genset", "cool_split_ac", "net_fiber_uplink"], 4: ["pwr_hv_feed", "cool_chiller", "net_ix_port", "pwr_substation", "cool_crac"] };
  const buy = (id, n = 1) => sim.buy(id, n).ok;
  window.__stage = (stage, tiers, racks) => {
    sim.dev.jump(stage); sim.dev.give(1e18);
    for (let i = 0; i < (stage === 4 ? 26 : 14); i++) for (const id of infra[stage]) buy(id);
    for (let i = 0; sim.state.run.racks.length < racks && i < 200; i++) buy("rack");
    const fill = (left) => { for (let i = 0; i < 4000; i++) { const free = sim.maxAffordable(tiers[0]); if (free <= left || !buy(tiers[i % tiers.length])) break; } };
    fill(10);
    sim.state.run.cash = stage === 4 ? 9e13 : 9e8; // about what such a hall would have
  };
  window.__buy = (i, tiers) => {
    if (i % 5 === 0) buy("rack");
    if (i % 5 !== 0) buy(tiers[i % tiers.length], 2);
  };
  window.__tap = () => { const r = sim.state.run.racks.findIndex((k) => k.incident); if (r >= 0) sim.tapIncident(r); };
  window.__view = (az, polar, zoom) => scene.debug.setView({ azimuthDeg: az, polarDeg: polar, zoom });
}

export default {
  path: "/datacenter/?reset&seed=5",
  viewport: [800, 450],
  crf: 29,
  poster: 3.5,
  css: ":root{--nav:0px!important;--side:0px!important;--ticker:0px!important}#sheet,#left,#ticker,#cards,#toasts,#banner,#eventToast,#centre,#breaker,#tip,#valrow,#chips{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__game && !window.__game.scene.stub, null, { timeout: 60000 });
    await page.evaluate(build);
    await page.evaluate(() => { window.dispatchEvent(new Event("resize")); window.__game.scene.setAutoQuality(false); window.__stage(3, ["srv_ai_pod", "srv_storage", "srv_gpu_node"], 14); });
    await page.waitForTimeout(4000);
  },
  async play(page, clip) {
    const scene = (tiers, view) => async (i, s) => {
      await page.evaluate(([i, tiers, v]) => { window.__view(...v); if (i % 4 === 0) window.__buy(i / 4, tiers); }, [i, tiers, view(s)]);
      if (i % 45 === 20) await page.evaluate(() => window.__game.sim.dev.spawnIncident());
      if (i % 45 === 44) await page.evaluate(() => window.__tap());
    };
    await clip.run(4.6, scene(["srv_ai_pod", "srv_storage", "srv_gpu_node"], (s) => [-34 + s * 7, 62 - s, 0.6]));
    await page.evaluate(() => window.__stage(4, ["srv_sled", "srv_quantum", "srv_ai_pod"], 56));
    await clip.skip(3.5);
    await clip.run(4.6, scene(["srv_sled", "srv_quantum", "srv_ai_pod"], (s) => [38 - s * 6, 64 - s, 0.42]));
  },
};

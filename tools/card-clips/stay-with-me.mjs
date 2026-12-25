// A chest pain call: the run across town with lights and siren, then wiring the patient up to the monitor.
export default {
  viewport: [960, 540], crf: 30, poster: 0.8,
  css: "#view{top:0!important}#hudDrive .call,#keysDrive,#subs,#toasts,#prompt,#nav,#dmg,#tip,#cats,#fly,#sceneBtns,#partner,#log,#busy,#hudScene .pt{display:none!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__swm?.ready, null, { timeout: 90000 });
    await page.evaluate(() => { dispatchEvent(new Event("resize")); __swm.call("stemi", { skipDrive: false, env: "dusk" }); });
    await page.waitForFunction(() => __swm.drive?.active, null, { timeout: 60000 });
    await page.waitForTimeout(3000);
    await page.evaluate(() => { const d = __swm.drive; d.lights = true; d.siren = "wail"; __swm.toRoad(); __swm.auto(true, 24); });
    await page.waitForTimeout(12000);
  },
  async play(page, clip) {
    await clip.run(4.5);
    await page.evaluate(() => __swm.skipDrive());
    for (let i = 0; i < 200; i++) { await clip.skip(0.2); await page.waitForTimeout(60); if (await page.evaluate(() => __swm.state().mode === "scene" && !!__swm.scene?.p && !document.querySelector("#loading").classList.contains("on"))) break; }
    // the first call opens with a page of instructions
    for (let i = 0; i < 40; i++) { const go = page.getByText("Go to work"); if (await go.count()) { await go.first().evaluate((b) => b.click()); break; } await clip.skip(0.2); }
    await clip.skip(1);
    // oxygen meter, leads and cuff on, so the monitor comes alive
    await page.evaluate(() => { for (const id of ["monSpo2", "monEcg", "monBp"]) __swm.act(id); });
    await clip.skip(3);
    // drag to look around the patient
    await page.mouse.move(420, 300); await page.mouse.down();
    await clip.run(4.2, (i) => page.mouse.move(420 + i * 0.9, 300 - i * 0.15));
    await page.mouse.up();
  },
};

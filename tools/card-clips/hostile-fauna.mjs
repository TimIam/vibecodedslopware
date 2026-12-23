// The game's own localhost bot plays: close-in against the landing party, then at the drill site.
export default {
  viewport: [800, 450], crf: 31, poster: 2.6,
  css: "#view{top:0!important}#hint,#intro,#feed,#keys,#obj,#log,#toasts,#subs,#target,#boss .tag,#boss .sub{display:none!important}#boss{width:44vw!important}#boss .name{font-size:14px!important}",
  async setup(page) {
    await page.waitForFunction(() => window.__hf);
    await page.evaluate(() => {
      dispatchEvent(new Event("resize"));
      __hf.S.save.seenIntro = true;
      for (const k of ["c_hp", "g_thorn", "v_blink", "c_regen", "g_chorus", "v_look", "c_shell", "g_spore"]) __hf.S.save.skills[k] = 1;
      __hf.bot(true);
    });
  },
  async play(page, clip) {
    // three quick close fights with the landing party
    await page.evaluate(() => {
      __hf.start(0);
      for (let i = 0; i < 200 && !__hf.S.enemies.some((e) => e.alert && !e.gone); i++) __hf.step(15);
      window.__close = (d) => {
        const { S, P } = __hf, L = S.enemies.filter((e) => e.alert && !e.gone), crowd = (e) => L.filter((o) => Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z) < 9).length;
        const e = L.sort((a, b) => crowd(b) - crowd(a))[0]; if (!e) return 0;
        for (let k = 0; k < 16; k++) { const a = k * 2.4 * 0.3 * (k % 2 ? 1 : -1), x = e.pos.x + Math.sin(a) * d, z = e.pos.z + Math.cos(a) * d; if (S.W.los(x, S.W.height(x, z) + 2.3, z, e.pos.x, e.pos.y + 1.2, e.pos.z)) { __hf.tp(x, z, Math.atan2(x - e.pos.x, z - e.pos.z), 0); break; } }
        P.hp = P.maxHp; return L.length;
      };
    });
    for (const d of [12, 9, 10]) { console.log(await page.evaluate((d) => __close(d), d)); await clip.skip(0.15); await clip.run(1.7); }
    // the drill site of the second outing, with shield troops and drones
    await page.evaluate(() => { __hf.start(1); for (let i = 0; i < 300 && __hf.S.enemies.filter((e) => e.alert && !e.gone).length < 5; i++) { __hf.step(10); __hf.P.hp = __hf.P.maxHp; } });
    for (const d of [13, 10]) { console.log(await page.evaluate((d) => __close(d), d)); await clip.skip(0.15); await clip.run(2.1); }
    console.log(JSON.stringify(await page.evaluate(() => __hf.state())));
  },
};

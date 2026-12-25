// Solves a round in three guesses, then the win cat. It plays puzzle 2 so the clip does not give away everyone's first puzzle.
// Board and keyboard sit side by side to fill the frame.
export default {
  viewport: [800, 450],
  poster: 5.7,
  css: `.shop,.hdr,.fine,.spooky,.app::before{display:none!important}
    .app{position:fixed!important;inset:0;min-height:0!important;flex-direction:row!important;align-items:center!important;justify-content:center!important;gap:26px;max-width:none!important}
    main{flex:none!important;padding:0!important;margin:0!important}#board{--t:62px!important}#kb{flex:none!important;width:390px!important;padding:0!important;margin:0!important}`,
  async setup(page) {
    await page.evaluate(() => {
      localStorage.setItem("caseodle:puzzle:1", JSON.stringify({ answer: "obese", num: 1, guesses: ["obese"] }));
      localStorage.setItem("caseodle:current", JSON.stringify({ answer: "bagel", num: 2, guesses: [] }));
    });
    await page.reload({ waitUntil: "load" });
    await page.addStyleTag({ content: ".site-topbar{display:none!important}" + this.css });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { const h = document.querySelector("#help"); if (h.open) h.close(); });
    await page.waitForTimeout(400);
  },
  async play(page, clip) {
    for (const w of ["bread", "table", "bagel"]) {
      for (const ch of w) { await page.keyboard.press(ch); await clip.run(0.1); }
      await page.keyboard.press("Enter");
      await clip.run(1.7);
    }
    await clip.run(2);
  },
};

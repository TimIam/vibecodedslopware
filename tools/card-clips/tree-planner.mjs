// The tree builder: hang a few ornaments by hand, press "Decorate for me", turn the tree, try another theme.
export default {
  path: "/tree-planner/#builder",
  viewport: [800, 450],
  css: ".b-left{position:fixed!important;left:0;top:0;width:310px!important;height:100vh!important;max-height:none!important;z-index:51}.view3d{position:fixed!important;inset:0 0 0 310px!important;height:auto!important;z-index:50}.rotbox,.topdown,.floatbar,.view3d .hint{display:none!important}dialog,.toast,.toasts,#toast{opacity:0!important}",
  poster: 4,
  async setup(page) {
    await page.waitForFunction(() => window.__tp?.builder, null, { timeout: 60000 });
    await page.evaluate(() => { const b = window.__tp.builder; window.__tp.show("builder"); b.design.seed = 7; b.leftTab = "decor"; b.renderLeft(); b.rebuild(); b.camDist = 0.88; b.placeCamera(); });
    await page.waitForTimeout(800);
  },
  async play(page, clip) {
    const spots = [[560, 170, "red"], [530, 240, "gold"], [590, 260, "blue"], [510, 300, "silver"], [565, 320, "red"], [610, 310, "gold"]];
    for (const [x, y, color] of spots) {
      await page.evaluate((c) => { window.__tp.builder.pick = { type: "ball", color: c, finish: "shiny", size: "XL" }; }, color);
      await page.mouse.click(x, y);
      await clip.run(0.27);
    }
    const decorate = (i) => page.evaluate(async (i) => {
      document.querySelector('[data-act="auto"]').click();
      const sel = document.querySelector("select[name=theme]");
      if (i) { sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); }
      [...document.querySelectorAll("button")].filter((b) => b.textContent.trim() === "Decorate").at(-1).click();
      await Promise.resolve();
      return [...sel.options].map((o) => o.value);
    }, i);
    const turn = async (s, px) => {
      await page.mouse.move(560, 250); await page.mouse.down();
      await clip.run(s, async (f, t) => { await page.mouse.move(560 + px * (t / s), 250); });
      await page.mouse.up();
    };
    await decorate(0);
    await turn(3.2, -230);
    await decorate(5);
    await turn(3, 230);
  },
};

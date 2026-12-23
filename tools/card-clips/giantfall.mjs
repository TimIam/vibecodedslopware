// Three short cuts: bare fists on fresh bark, a chainsaw near the core, then the last cut and the fall.
// The saves are ordinary game saves, loaded by the game itself.
const css = `aside,.site-topbar,#view,#hint,#toast{display:none!important}main{grid-template-columns:1fr!important}:root{--nav:0px!important}`;
const open = async (page, save) => {
  await page.evaluate((s) => sessionStorage.setItem("clip-save", JSON.stringify({ trees: 0, bank: 0, hits: 0, elapsed: 60, levels: [0, 0, 0, 0, 0, 0], ...s })), save);
  await page.reload({ waitUntil: "load" });
  await page.addStyleTag({ content: css });
  await page.waitForTimeout(3500);
  await page.mouse.move(480, 264);
  await page.mouse.down();
  await page.waitForTimeout(500);
};
const work = async (page, clip, s) => {
  let down = true;
  await clip.run(s, async () => {
    const g = await page.evaluate(() => { const w = document.querySelector("#weak"), r = w.getBoundingClientRect(); return { x: w.hidden ? 0 : r.x + r.width / 2, y: r.y + r.height / 2, fall: document.querySelector("#forest").classList.contains("falling") }; });
    if (g.fall) { if (down) await page.mouse.up(); down = false; return; }
    await page.mouse.move(g.x || 480, g.x ? g.y : 264);
  });
  if (down) await page.mouse.up();
};
export default {
  viewport: [960, 540],
  crf: 28,
  poster: 0.9,
  css,
  async setup(page) {
    await page.addInitScript(() => { const s = sessionStorage.getItem("clip-save"); if (s) localStorage.setItem("giantfall.v1", JSON.stringify({ ...JSON.parse(s), time: Date.now() })); });
    await open(page, { tier: 0, cut: 40, levels: [0, 2, 3, 3, 0, 0] });
  },
  async play(page, clip) {
    await work(page, clip, 2.3);
    await open(page, { tier: 4, cut: 4500000000 - 110000, levels: [0, 12, 7, 5, 0, 6] });
    await page.evaluate(() => window.__clip.hold());
    await work(page, clip, 7);
  },
};

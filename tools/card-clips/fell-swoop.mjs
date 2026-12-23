// The giant sequoia: real mouse swings of the felling axe, then the mega harvester's last cuts and the fall.
const css = "#toast,#cam,#view,#dock,#swingHUD,#balance,#measure,.site-topbar{display:none!important}main,#forest,#world{inset:0!important;top:0!important;height:100vh!important;margin:0!important}::-webkit-scrollbar{display:none}";
const save = (tier, cut, levels, marks) => ({ trees: 0, bank: 0, cut, tier, levels, hits: 640, elapsed: 1500, time: Date.now(), marks, angle: 0 });
async function open(page, clip, state) {
  // The game saves itself when a page is left, so plant the saved game after that and before it loads.
  await page.addInitScript((s) => { localStorage.setItem("fellswoop.giant.v1", s); localStorage.setItem("fellswoop.giant.v1.motion", "0"); }, JSON.stringify(state));
  await page.goto(clip.origin + "/fell-swoop/", { waitUntil: "load" });
  await page.addStyleTag({ content: css });
  await page.waitForTimeout(4000);
}
export default {
  path: "/fell-swoop/mark.svg",
  viewport: [800, 450], crf: 29, poster: 4.6,
  async setup(page, clip) { await open(page, clip, save(2, 1200, [0, 4, 4, 2, 0, 3])); },
  async play(page, clip) {
    // Swing right to left and back, as a player does: slow wind-up, fast flick.
    const swing = (f) => { const k = (f % 26) / 26, dir = Math.floor(f / 26) % 2 ? -1 : 1, e = k < 0.45 ? 0 : Math.min(1, (k - 0.45) / 0.3);
      return [400 + dir * (170 - 340 * e * e * (3 - 2 * e)), 215 + 45 * Math.sin(f / 40)]; };
    await page.mouse.move(...swing(0)); await page.mouse.down();
    const chopAt = async (f) => page.mouse.move(...swing(f));
    for (let i = 0; i < 52; i++) { await chopAt(i); await clip.skip(1 / clip.fps); }
    await clip.run(1.75, (f) => chopAt(f + 52));
    await page.evaluate(() => document.querySelector('#cam').click()); // first person
    for (let i = 0; i < 52; i++) { await chopAt(i + 104); await clip.skip(1 / clip.fps); }
    await clip.run(1.75, (f) => chopAt(f + 156));
    await page.mouse.up();
    const marks = await page.evaluate(() => { dispatchEvent(new Event("pagehide")); return JSON.parse(localStorage.getItem("fellswoop.giant.v1")).marks; });
    await open(page, clip, save(8, 4500000000 - 165000 * 14, [0, 0, 7, 0, 0, 0], marks));
    await page.evaluate(() => window.__clip.hold());
    await page.mouse.move(400, 225); await page.mouse.down();
    await clip.skip(0.4);
    let falling = false;
    for (let i = 0; i < 40 && !falling; i++) { await clip.run(0.1); falling = await page.evaluate(() => document.querySelector("#forest").classList.contains("falling")); }
    console.log("falling", falling);
    await page.mouse.up();
    await clip.run(4.3);
  },
};

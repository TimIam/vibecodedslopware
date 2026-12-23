// The Godot web build, played with real keys: the party in the Frostbite Falls snow, then a walk through rainy
// Pinecrest into an angry cloud, and the first round of the fight. The chapters are opened with the game's own
// --chapter=N argument, which is put into the page's Godot settings.
import fs from "node:fs";
const page0 = fs.readFileSync(new URL("../../strange-weather/index.html", import.meta.url), "utf8");
const css = ".site-topbar{display:none!important}body.site-weather{padding:0!important;margin:0!important}body.site-weather #canvas{position:fixed!important;inset:0!important;margin:0!important;max-height:none!important}";
let chapter = 0;
async function open(page, clip, n) {
  chapter = n;
  await page.goto(clip.origin + "/strange-weather/", { waitUntil: "load", timeout: 60000 });
  await page.addStyleTag({ content: css });
  await page.waitForFunction(() => !document.querySelector("#status"), null, { timeout: 60000 });
}
// One pixel of the picture, in the game's own 320 x 180 units.
const pixels = (page, pts) => page.evaluate((p) => {
  const c = document.querySelector("#canvas"), g = (window.__peek ||= Object.assign(document.createElement("canvas"), { width: 320, height: 180 }).getContext("2d", { willReadFrequently: true }));
  g.drawImage(c, 0, 0, 320, 180);
  return p.map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
}, pts);
const dark = (p) => p[0] < 40 && p[1] < 40 && p[2] < 50;
const swirling = async (page) => (await pixels(page, Array.from({ length: 24 }, (_, i) => [10 + i * 13, 60 + (i % 5) * 15]))).filter(([r, g, b]) => (r > 200 && g < 80 && b < 90) || (b > 180 && r < 80 && g < 110)).length > 10;
// The command window is shorter than a message window: between them there is battle background.
const choosing = async (page) => { const p = await pixels(page, [...Array.from({ length: 12 }, (_, i) => [20 + i * 18, 47]), [20, 19], [235, 19], [160, 19], [70, 19]]);
  return p.slice(0, 12).filter((x) => !dark(x)).length > 6 && p.slice(12).filter(dark).length > 2; };
const tap = async (page, clip, key, rec) => { await page.keyboard.down(key); await (rec ? clip.run(0.1) : clip.skip(0.1)); await page.keyboard.up(key); await (rec ? clip.run(0.1) : clip.skip(0.1)); };

export default {
  path: "/strange-weather/index.png", viewport: [640, 360], crf: 31, poster: 5.1,
  async setup(page, clip) {
    page.on("console", (m) => { if (m.text().startsWith("[dialog]")) page.talk = m.text(); });
    await page.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, a) { return get.call(this, t, /webgl/.test(t) ? { ...a, preserveDrawingBuffer: true } : a); }; });
    await page.route("**/strange-weather/", (route) => route.fulfill({ contentType: "text/html", body: page0.replace('"args":[]', `"args":["--","--chapter=${chapter}"]`) }));
    await open(page, clip, 0);
    await page.waitForTimeout(2500);
  },
  async play(page, clip) {
    await page.keyboard.down("ArrowRight");
    await clip.skip(0.2);
    await clip.run(1.1);
    await page.keyboard.up("ArrowRight"); await page.keyboard.down("ArrowDown");
    await clip.run(1.1);
    await page.keyboard.up("ArrowDown");

    await open(page, clip, 3);
    page.talk = "";
    for (let i = 0; i < 150 && !page.talk.includes("COLD meter"); i++) { await page.keyboard.press("z", { delay: 60 }); await page.waitForTimeout(60); }
    await page.evaluate(() => window.__clip.hold());
    for (let i = 0; i < 6; i++) await tap(page, clip, "z");
    await clip.skip(0.5);
    let met = false, t = 0;
    await page.keyboard.down("ArrowRight");
    for (; t < 40 && !met; t++) { await clip.run(0.1); met = await swirling(page); }
    await page.keyboard.up("ArrowRight");
    console.log("met a foe", met, t / 10);
    await clip.run(1.3);
    const wait = async () => { let k = 0; await page.keyboard.down("z"); await clip.skip(0.3); await page.keyboard.up("z"); for (; k < 90 && !(await choosing(page)); k++) await clip.skip(0.1); console.log("commands after", k / 10); };
    await wait();
    await clip.run(0.4);
    // Everybody bashes: the first pick is shown, the others are skipped.
    await tap(page, clip, "z", true); await clip.run(0.3); await tap(page, clip, "z", true);
    for (let i = 0; i < 2; i++) { await clip.skip(0.2); await tap(page, clip, "z"); await clip.skip(0.2); await tap(page, clip, "z"); }
    await clip.run(4);
  },
};

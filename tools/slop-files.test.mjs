// The Slop Files' volume and categories: node tools/slop-files.test.mjs [folder for screenshots]   (needs Chrome)
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), shots = process.argv[2], port = 3178;
let bad = 0;
const check = (ok, what, got) => { console.log(ok ? "PASS" : "FAIL", what, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const dev = spawn(process.execPath, [path.join(root, "tools/dev.mjs")], { env: { ...process.env, PORT: port }, stdio: "ignore" });
const url = `http://localhost:${port}/slop-files/`;
for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] });
const state = (p) => p.evaluate(() => ({ media: [...document.querySelectorAll("audio,video")].map((m) => [m.volume, m.muted]), levels: [...document.querySelectorAll(".level")].map((l) => +l.value), icons: [...document.querySelectorAll(".mute")].map((b) => b.getAttribute("aria-label")) }));
const all = (s, v, m) => s.media.every(([a, b]) => a === v && b === m) && s.levels.every((l) => l === (m ? 0 : v * 100));
const run = async (name, opts) => {
  const page = await (await browser.newContext(opts)).newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url); let s = await state(page);
  check(all(s, 1, false) && s.media.length === 4, `${name}: starts at full volume`, s);
  if (shots) await page.locator(".cats").scrollIntoViewIfNeeded(), await page.screenshot({ path: `${shots}/slop-${name}.png` });
  await page.locator("main .level").fill("30"); s = await state(page);
  check(all(s, 0.3, false), `${name}: the slider sets songs and videos`, s);
  await page.locator(".play").first().click(); await page.waitForTimeout(700);
  check(await page.evaluate(() => { const a = document.querySelector("audio"); return !a.paused && a.volume === 0.3; }), `${name}: a song plays at that volume`, await state(page));
  const fit = await page.evaluate(() => { const p = document.querySelector("#player").getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, pad: parseFloat(getComputedStyle(document.querySelector("main")).paddingBottom) - p.height, out: [...document.querySelectorAll("#player button,#player input,#player span")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > innerWidth || b.left < 0 || b.bottom > innerHeight); }).length }; });
  check(fit.over <= 0 && !fit.out && fit.pad >= 0, `${name}: the player fits`, fit);
  if (shots) await page.screenshot({ path: `${shots}/slop-${name}-player.png` });
  await page.locator("#player .mute").click(); s = await state(page);
  check(all(s, 0.3, true) && s.icons.every((i) => i === "Unmute"), `${name}: mute`, s);
  await page.locator("main .mute").click(); s = await state(page);
  check(all(s, 0.3, false), `${name}: unmute goes back to 30%`, s);
  await page.locator("#player .level").fill("0"); await page.locator("#player .mute").click(); s = await state(page);
  check(all(s, 0.5, false), `${name}: unmuting from zero can be heard`, s);
  await page.evaluate(() => { document.querySelectorAll("video")[1].volume = 0.8; }); await page.waitForTimeout(150); s = await state(page);
  check(all(s, 0.8, false), `${name}: a video's own control moves the rest`, s);
  await page.reload(); s = await state(page);
  check(all(s, 0.8, false), `${name}: remembered after a reload`, s);
  const seen = () => page.evaluate(() => ({ songs: [...document.querySelectorAll(".tracks li")].filter((l) => l.offsetParent).length, heads: [...document.querySelectorAll("section[data-music] h2")].filter((h) => h.offsetParent).length, videos: [...document.querySelectorAll("video")].filter((v) => v.offsetParent).length }));
  const total = await page.locator(".tracks li").count();
  for (const [cat, songs, heads, videos] of [["kolyada", 10, 1, 0], ["rumba", 10, 1, 0], ["swing", 2, 1, 0], ["music", total, 3, 0], ["video", 0, 0, 3], ["all", total, 3, 3]]) {
    await page.locator(`[data-show=${cat}]`).click(); const g = await seen();
    check(g.songs === songs && g.heads === heads && g.videos === videos, `${name}: category ${cat}`, g);
  }
  // Previous from an album's first song wraps to its last, not into the other album.
  for (const album of ["rumba", "kolyada"]) {
    await page.locator(`[data-show=${album}]`).click();
    await page.locator(`[data-cat=${album}] .play`).first().click(); await page.waitForTimeout(300); await page.locator("#prev").click();
    check(await page.locator("#now").textContent() === await page.locator(`[data-cat=${album}] li b`).last().textContent(), `${name}: skipping stays in ${album}`, await page.locator("#now").textContent());
    if (shots) await page.waitForTimeout(500), await page.screenshot({ path: `${shots}/slop-${name}-${album}.png` });
  }
  check(!errors.length, `${name}: no errors`, errors);
};
try {
  await Promise.all([run("desktop", { viewport: { width: 1280, height: 800 } }), run("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })]);
  const page = await browser.newPage(); // an iPhone: volume cannot be changed from a page
  await page.addInitScript(() => Object.defineProperty(HTMLMediaElement.prototype, "volume", { get: () => 1, set() {} }));
  await page.goto(url); await page.locator("main .mute").click();
  const s = await state(page);
  check(!(await page.locator("main .level").isVisible()) && s.media.every(([, m]) => m), "iPhone: no slider, mute works", s);
} finally { await browser.close(); dev.kill(); }
process.exit(bad ? 1 : 0);

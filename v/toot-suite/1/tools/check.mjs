// Plays the game in a hidden browser.  node toot-suite/tools/check.mjs [bot|keys|shots] [out folder]
// shots: pictures of the title, every act and the captain's moves.  bot: plays each act start to finish and reports.  keys: real input, touch, losing, speed.
import { chromium } from "playwright-core"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), what = process.argv[2] || "bot", out = process.argv[3] || fs.mkdtempSync(path.join(os.tmpdir(), "toot-"));
const T = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => { let p = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (p.endsWith(path.sep) || q.url.endsWith("/")) p = path.join(p, "index.html"); fs.readFile(p, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": T[path.extname(p)] || "application/octet-stream" }); r.end(b); }); });
await new Promise((r) => srv.listen(0, "localhost", r)); const url = `http://localhost:${srv.address().port}/toot-suite/`;
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
let bad = 0;
async function open(vp = { width: 1280, height: 772 }) { const page = await browser.newPage({ viewport: vp }); page.on("pageerror", (e) => { bad++; console.log("ERROR", e.message, (e.stack || "").split("\n")[1]); }); page.on("response", (r) => { if (r.status() === 404 && r.url().includes("toot-suite")) { bad++; console.log("404", r.url()); } }); await page.goto(url); await page.waitForSelector("html[data-ready]", { timeout: 30000 }); return page; }
// A plain player: runs right, jumps gaps and boxes, toots what is close, goes edge-on for the arm.
const BOT = () => {
  const t = window.__ts, g = t.s, P = t.P, k = t.set; if (g.mode !== "play") return;
  if (g.boss) {
    const b = g.boss, d = b.x - P.x, a = Math.abs(d), need = (P.dir > 0) !== (d > 0); k("edge", ["armW", "arm"].includes(b.state) && b.t > 0.1 || b.state === "idle" && a < 1.6 ? 1 : 0);
    let mv = 0; if (b.state === "dizzy") mv = a > 3 || need ? Math.sign(d) : 0; else if (b.state === "kickW" || (b.state === "idle" && a < 5)) mv = P.x < 1 ? 1 : P.x > 15 ? -1 : -Math.sign(d); else if (b.state === "kick") mv = Math.sign(d);
    const drop = g.shots.find((s) => !s.dead && Math.abs(s.x - P.x) < 1.2); if (drop && b.state !== "dizzy") mv = drop.x > P.x ? -1 : 1;
    k("right", mv > 0 ? 1 : 0); k("left", mv < 0 ? 1 : 0); const jump = (b.state === "kick" && b.t < 0.5 && a < 5.5) || (b.state === "stompW" && b.t > 0.42); if (jump && P.ground) { k("jump", 0); k("jump", 1); } else if (P.vy < 0) k("jump", 0);
    if (b.state === "dizzy" && a < 3.4 && !need && P.wait <= 0) { k("toot", 0); k("toot", 1); } return;
  }
  const on = g.solids.filter((s) => P.x >= s.x0 - 0.3 && P.x <= s.x1 + 0.3 && Math.abs(P.y - s.y) < 0.3)[0]; const wallAhead = g.solids.find((s) => !s.ground && s.y > P.y + 0.4 && s.y < P.y + 2.3 && s.x0 - P.x > 0.2 && s.x0 - P.x < 1.6), edge = on && on.x1 - P.x < 0.45 && !g.solids.some((s) => s.x0 < on.x1 + 0.4 && s.x1 > on.x1 + 0.5 && s.y <= P.y + 0.1 && s.y > P.y - 3);
  let go = 1; const foe = g.foes.find((f) => !f.down && f.x - P.x > -0.6 && f.x - P.x < 3.4 && Math.abs(f.y - P.y) < 2.4 && (f.n !== "spud" || f.state === "roll")); if (foe && P.wait <= 0) { k("toot", 0); k("toot", 1); }
  const fall = g.shots.some((s) => !s.dead && Math.abs(s.x - P.x) < 1.6 && s.y > P.y); k("edge", fall && P.ground ? 1 : 0);
  const nextUp = edge && g.solids.filter((s) => s.x0 > P.x).sort((a, b) => a.x0 - b.x0)[0]; if (nextUp?.move && (nextUp.y > P.y + 2.2)) go = 0;
  k("right", go); if (go && P.ground && (edge || wallAhead)) { k("jump", 0); k("jump", 1); } else if (P.hook) { if (P.hook.t > 0.93) { k("jump", 0); k("jump", 1); } } else if (P.vy < 0) k("jump", 0);
};
if (what === "bot") {
  const runs = await Promise.all([0, 1, 2].map(async (act) => {
    const page = await open({ width: 640, height: 412 }); const r = await page.evaluate(async ([act, src]) => {
      const bot = eval(src), t = window.__ts; t.freeze(); t.start(act); const deaths = []; let f = 0, hp = 4, worst = 0, far = 0, stuck = 0;
      for (; f < 60 * 240 && t.s.mode === "play" && t.s.act === act; f++) { bot(); t.step(1); if (t.s.lives < hp) deaths.push([+t.P.x.toFixed(1), +t.P.y.toFixed(1), t.s.boss?.state].filter((v) => v !== undefined).join("/")); hp = t.s.lives; if (hp <= 1) t.god(true), hp = 99; if (t.P.x > far + 0.1) { far = t.P.x; stuck = 0; } else if (++stuck > 900 && !t.s.boss) break; if (f % 600 === 0) await new Promise((r) => setTimeout(r)); }
      const s = t.s; const mode = s.mode; if (mode === "won") { t.step(200); await new Promise((r) => setTimeout(r, 1700)); } else await new Promise((r) => setTimeout(r, 300)); const next = act < 2 ? t.s.act === act + 1 && t.s.mode === "play" : t.s.mode === "end" && !document.querySelector("#card").hidden; return { next, act, mode, seconds: +(f / 60).toFixed(1), x: +t.P.x.toFixed(1), notes: `${s.notes}/${s.total}`, flattened: s.flattened, hits: deaths, boss: s.boss?.hp };
    }, [act, `(${BOT})`]); if (act === 2) { fs.mkdirSync(out, { recursive: true }); await page.setViewportSize({ width: 1280, height: 772 }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, "4-ending.png") }); } await page.close(); return r;
  })); for (const r of runs) { const ok = r.next && r.mode === (r.act < 2 ? "between" : "won"); if (!ok) bad++; console.log(ok ? "PASS" : "FAIL", JSON.stringify(r)); }
} else if (what === "keys") {
  // Real key presses, touch, losing and trying again, sound and speed, in the page as a visitor gets it.
  const ok = (n, v, x = "") => { if (!v) bad++; console.log(v ? "PASS" : "FAIL", n, x); };
  await Promise.all([(async () => {
    const p = await open(); await p.click("#go"); await p.waitForTimeout(500); const x0 = await p.evaluate(() => __ts.P.x); await p.keyboard.down("ArrowRight"); await p.waitForTimeout(700); await p.keyboard.press("Space", { delay: 120 }); const y = await p.evaluate(() => __ts.P.y); await p.keyboard.up("ArrowRight");
    ok("keys move and jump", (await p.evaluate(() => __ts.P.x)) > x0 + 3 && y > 0.3); await p.keyboard.down("ArrowLeft"); await p.waitForTimeout(400); ok("turning flips the card", Math.abs((await p.evaluate(() => __ts.P.rot)) - Math.PI) < 0.4); await p.keyboard.up("ArrowLeft"); await p.keyboard.down("ArrowDown"); await p.waitForTimeout(250); ok("edge-on", (await p.evaluate(() => __ts.P.edge)) === 1); await p.keyboard.up("ArrowDown");
    const fps = await p.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(), f = () => { n++; performance.now() - t < 1500 ? requestAnimationFrame(f) : r(Math.round(n / 1.5)); }; f(); })); ok("frames a second", fps >= 50, fps); await p.click("#mute"); ok("mute", (await p.textContent("#mute")).includes("off"));
    const total = await p.evaluate(() => __ts.s.total); await p.evaluate(() => { for (let i = 0; i < 4; i++) { __ts.tp(20.7, -2.9); __ts.P.vy = -20; __ts.step(2); } }); ok("four falls end the act", (await p.evaluate(() => __ts.s.mode)) === "lost"); await p.waitForFunction(() => !document.querySelector("#card").hidden); await p.waitForTimeout(200); await p.click("#go"); await p.waitForTimeout(400); const s = await p.evaluate(() => ({ m: __ts.s.mode, t: __ts.s.total, l: __ts.s.lives })); ok("trying again", s.m === "play" && s.t === total && s.l === 4, JSON.stringify(s)); await p.close();
  })(), (async () => {
    const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(); p.on("pageerror", (e) => { bad++; console.log("ERROR", e.message); }); await p.goto(url); await p.waitForSelector("html[data-ready]"); fs.mkdirSync(out, { recursive: true }); await p.screenshot({ path: path.join(out, "5-touch-title.png") }); await p.tap("#go"); await p.waitForTimeout(600);
    const b = await (await p.$('[data-k="right"]')).boundingBox(); ok("touch buttons show", !!b); const cdp = await c.newCDPSession(p), x0 = await p.evaluate(() => __ts.P.x); await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + 20, y: b.y + 20 }] }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, "5-touch-play.png") }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(100); ok("touch moves", (await p.evaluate(() => __ts.P.x)) > x0 + 2 && (await p.evaluate(() => __ts.keys.right)) === 0); await c.close();
  })()]);
} else {
  fs.mkdirSync(out, { recursive: true }); const shot = async (page, n) => { await page.evaluate(() => { __ts.draw(); }); await page.screenshot({ path: path.join(out, n + ".png") }); };
  const at = (list, act) => (async () => { const page = await open(); await page.evaluate((a) => { __ts.freeze(); __ts.start(a); __ts.curtain(1); __ts.god(true); }, act); for (const [n, x, y, fn, steps = 50] of list) { await page.evaluate(([x, y, fn, steps]) => { for (const k in __ts.keys) __ts.set(k, 0); if (x !== null) __ts.tp(x, y); __ts.P.safe = 99; __ts.step(90); if (fn) eval(fn); __ts.step(steps); __ts.P.safe = 0; __ts.step(1); }, [x, y, fn, steps]); await shot(page, n); } await page.close(); })();
  await Promise.all([
    (async () => { const p = await open(); await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, "0-title.png") }); await p.close(); const m = await open({ width: 390, height: 844 }); await m.waitForTimeout(500); await m.screenshot({ path: path.join(out, "0-phone.png") }); await m.close(); })(),
    at([["1-start", 4, 1, "__ts.set('right',1)", 26], ["1-flip", 8, 1, "__ts.set('right',1);__ts.step(30);__ts.set('right',0);__ts.set('left',1)", 7], ["1-toot", 13.2, 1, "__ts.set('toot',1)", 9], ["1-gap", 63, 1, "__ts.set('right',1);__ts.set('jump',1)", 18], ["1-minnie", 48, 1, "__ts.set('right',1)", 60], ["1-dock", 100, 1, "__ts.set('right',1)", 20]], 0),
    at([["2-pots", 5, 1, "__ts.set('jump',1)", 14], ["2-edge", 28.5, 1, "__ts.set('edge',1)", 30], ["2-hook", 46.4, 1, "__ts.set('right',1);__ts.set('jump',1)", 60], ["2-spud", 88, 1, "", 60]], 1),
    at([["3-idle", 2, 0, "", 30], ["3-arm", 2, 0, "__ts.s.boss.state='armW';__ts.s.boss.t=0;__ts.set('edge',1)", 66], ["3-kick", 5, 0, "__ts.s.boss.state='kickW';__ts.s.boss.t=0", 48], ["3-dizzy", 8, 0, "__ts.s.boss.state='dizzy';__ts.s.boss.t=0", 30], ["3-end", 8, 0, "__ts.s.boss.state='fall';__ts.s.boss.t=0", 50]], 2),
  ]); console.log("pictures in", out);
}
await browser.close(); srv.close(); console.log(bad ? `${bad} problem(s)` : "all good"); process.exit(bad ? 1 : 0);

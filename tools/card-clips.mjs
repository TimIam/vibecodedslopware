// Gameplay clips for the cards on the home page: node tools/card-clips.mjs <slug ...|--missing> [--keep]
//
// Each project has a driver, tools/card-clips/<slug>.mjs, that starts the real game and plays it.
// This opens the game in Chrome, records what the driver does, and writes cards/<slug>.mp4 (640x360, silent)
// and cards/<slug>.jpg (its still picture). It also leaves a contact sheet in the temp folder and prints its path.
// Clips live in cards/, not in the game folders, so that adding one is not counted as a new version of the game.
// Needs Chrome or Edge, and Python with PyAV and Pillow (pip install av pillow).
//
// A driver:
//   export default {
//     path: "/slug/",              // optional: another page or query string
//     viewport: [960, 540],        // optional, 16:9. The card shows the clip 264 px wide, so smaller reads better
//     clock: "step",               // "step" (default): the page's clock moves one frame per picture, always smooth.
//                                  // "real": record live, for pages timed by audio, workers or video
//     poster: 3,                   // optional: which second of the clip is the still picture
//     crf: 27,                     // optional: higher is smaller
//     allow: [/regex/],            // optional: extra outside addresses it may read (GET only)
//     css: "",                     // optional: extra CSS, for example to hide a cookie bar
//     async setup(page, clip) {},  // not recorded: click through menus, wait for loading, jump to a good place
//     async play(page, clip) {},   // recorded: await clip.run(seconds, everyFrame?) between inputs
//   };
// clip.run(s, fn) records s seconds, calling fn(frame, secondsIntoThisRun) before each frame.
// clip.skip(s) lets s seconds pass without recording. In setup the clock runs live until play starts.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const drivers = path.join(root, "tools", "card-clips"), out = path.join(root, "cards");
const FPS = 30;
const args = process.argv.slice(2), keep = args.includes("--keep");
let slugs = args.filter((a) => !a.startsWith("--"));
if (args.includes("--missing")) slugs = fs.readdirSync(drivers).filter((f) => f.endsWith(".mjs")).map((f) => f.slice(0, -4)).filter((s) => !fs.existsSync(path.join(out, `${s}.mp4`)));
if (!slugs.length) { console.log("Nothing to record. Name a driver from tools/card-clips/, or use --missing."); process.exit(0); }

const CDN = /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size, range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
  const head = { "content-type": types[path.extname(file).toLowerCase()] || "application/octet-stream", "accept-ranges": "bytes",
    "cross-origin-opener-policy": "same-origin" };
  if (range) {
    const a = +range[1], b = range[2] ? Math.min(+range[2], size - 1) : size - 1;
    res.writeHead(206, { ...head, "content-range": `bytes ${a}-${b}/${size}`, "content-length": b - a + 1 });
    return fs.createReadStream(file, { start: a, end: b }).pipe(res);
  }
  res.writeHead(200, { ...head, "content-length": size });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "localhost", r));
const origin = `http://localhost:${server.address().port}`;

// Runs in the page before anything else: one clock behind Date, performance.now, timers and animation frames.
// It follows real time until __clip.hold(), then moves only when __clip.step(ms) is called.
function clockScript() {
  if (window.__clip) return;
  const RealDate = Date, perf = performance.now.bind(performance), raf = window.requestAnimationFrame.bind(window), nativeTimeout = window.setTimeout.bind(window);
  const epoch = RealDate.now() - perf();
  let held = false, at = 0, shift = 0, id = 1e6, frames = new Map(), timers = new Map();
  const now = () => (held ? at : perf() + shift);
  performance.now = now;
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(epoch + now()); } static now() { return Math.floor(epoch + now()); } };
  const call = (fn, ...a) => { try { typeof fn === "function" ? fn(...a) : (0, eval)(String(fn)); } catch (e) { console.error(e); window.dispatchEvent(new ErrorEvent("error", { error: e, message: String(e) })); } };
  const add = (fn, ms, a, every) => { ms = Math.max(every ? 1 : 0, +ms || 0); timers.set(++id, { fn, a, due: now() + ms, every: every ? ms : 0 }); if (!held) nativeTimeout(runTimers, ms); return id; };
  window.setTimeout = (fn, ms, ...a) => add(fn, ms, a, false);
  window.setInterval = (fn, ms, ...a) => add(fn, ms, a, true);
  window.clearTimeout = window.clearInterval = (i) => { timers.delete(i); };
  window.requestAnimationFrame = (fn) => { frames.set(++id, fn); return id; };
  window.cancelAnimationFrame = (i) => { frames.delete(i); };
  function runTimers() {
    for (let guard = 0; guard < 500; guard++) {
      let k = null, t = null;
      for (const [i, x] of timers) if (x.due <= now() + 0.01 && (!t || x.due < t.due)) { k = i; t = x; }
      if (!t) return;
      if (t.every) { t.due = held ? t.due + t.every : now() + t.every; if (!held) nativeTimeout(runTimers, t.every); } else timers.delete(k);
      call(t.fn, ...t.a);
    }
  }
  const runFrames = () => { const f = frames; frames = new Map(); const t = now(); for (const fn of f.values()) call(fn, t); };
  const loop = () => { if (!held) { runTimers(); runFrames(); } raf(loop); };
  raf(loop);
  const paced = new WeakMap();
  const pace = (ms) => { for (const a of document.getAnimations?.() || []) try { if (!paced.has(a)) { if (a.playState !== "running") continue; a.pause(); paced.set(a, 1); } a.currentTime = Number(a.currentTime || 0) + ms;
    const end = a.effect?.getComputedTiming().endTime; if (Number.isFinite(end) && a.currentTime >= end) a.finish(); } catch {} };
  window.__clip = {
    hold() { if (!held) { at = now(); held = true; } },
    release() { if (held) { shift = at - perf(); held = false; for (const t of timers.values()) nativeTimeout(runTimers, Math.max(0, t.due - at)); } },
    step(ms) { const half = ms / 2; for (let i = 0; i < 2; i++) { at += half; runTimers(); runFrames(); } pace(ms); },
  };
}

// Games that lock the mouse get a pretend lock: a real one, even in a hidden browser, could take hold of this PC's own mouse.
function mouseScript() {
  let locked = null;
  const change = (el) => { locked = el; document.dispatchEvent(new Event("pointerlockchange")); };
  Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get: () => locked });
  Element.prototype.requestPointerLock = function () { return Promise.resolve().then(() => change(this)); };
  Document.prototype.exitPointerLock = function () { if (locked) Promise.resolve().then(() => change(null)); };
}

const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));

async function record(slug) {
  const d = (await import(pathToFileURL(path.join(drivers, `${slug}.mjs`)).href)).default;
  const [width, height] = d.viewport || [960, 540], step = d.clock !== "real";
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `clip-${slug}-`));
  const browser = await chromium.launch({ executablePath: exe, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio",
    "--autoplay-policy=no-user-gesture-required", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width, height }, colorScheme: d.colorScheme || "dark" });
    // Nothing is written to the live services: only reads from the code and font CDNs leave this computer.
    await context.route("**/*", (route) => {
      const req = route.request(), url = req.url();
      const ok = url.startsWith(origin) || /^(data|blob):/.test(url) || (req.method() === "GET" && (CDN.test(url) || (d.allow || []).some((r) => r.test(url))));
      return ok ? route.continue() : route.abort();
    });
    await context.routeWebSocket(/.*/, (ws) => ws.close()).catch(() => {});
    await context.addInitScript(mouseScript);
    if (step) await context.addInitScript(clockScript);
    const page = await context.newPage();
    page.on("dialog", (x) => x.accept().catch(() => {}));
    page.on("pageerror", (e) => errors.push(e.message.split("\n")[0]));
    await page.goto(origin + (d.path || `/${slug}/`), { waitUntil: "load", timeout: 90000 }).catch((e) => console.warn(slug, e.message.split("\n")[0]));
    await page.addStyleTag({ content: `.site-topbar{display:none!important}::-webkit-scrollbar{display:none}${d.css || ""}` }).catch(() => {});

    const cdp = await context.newCDPSession(page);
    const every = (fn, arg) => Promise.all(page.frames().map((f) => f.evaluate(fn, arg).catch(() => {})));
    const shots = []; // [seconds, file]
    let t = 0, live = 0, casting = false, playing = false;
    const save = (data) => { const f = path.join(tmp, `${String(shots.length).padStart(5, "0")}.jpg`); fs.writeFileSync(f, Buffer.from(data, "base64")); return f; };
    cdp.on("Page.screencastFrame", (f) => { cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); if (casting) shots.push([f.metadata.timestamp, save(f.data)]); });
    const tick = () => every((ms) => window.__clip?.step(ms), 1000 / FPS);
    const clip = {
      fps: FPS, origin,
      async run(seconds, fn) {
        if (!playing) throw new Error("clip.run belongs in play(), use page.waitForTimeout in setup()");
        if (!step) {
          const start = Date.now();
          for (let i = 0; Date.now() - start < seconds * 1000; i++) { await fn?.(i, (Date.now() - start) / 1000); await page.waitForTimeout(fn ? 16 : Math.min(100, Math.max(1, seconds * 1000 - (Date.now() - start)))); }
          return;
        }
        for (let i = 0, n = Math.round(seconds * FPS); i < n; i++) {
          await fn?.(i, i / FPS);
          await tick();
          const shot = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
          shots.push([t, save(shot.data)]);
          t += 1 / FPS;
        }
      },
      async skip(seconds) {
        if (!step || !playing) return page.waitForTimeout(seconds * 1000);
        for (let i = 0, n = Math.round(seconds * FPS); i < n; i++) await tick();
      },
    };
    await d.setup?.(page, clip);
    playing = true;
    if (step) await every(() => window.__clip?.hold());
    else { casting = true; await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width, maxHeight: height, everyNthFrame: 1 }); }
    await d.play(page, clip);
    casting = false;
    if (!shots.length) throw new Error("the driver recorded nothing");
    const zero = shots[0][0];
    fs.writeFileSync(path.join(tmp, "job.json"), JSON.stringify({ fps: FPS, crf: d.crf ?? 27, poster: d.poster ?? null, shots: shots.map(([s, f]) => [s - zero, f]),
      mp4: path.join(out, `${slug}.mp4`), jpg: path.join(out, `${slug}.jpg`), sheet: path.join(os.tmpdir(), `clip-${slug}-sheet.jpg`) }));
  } finally { await browser.close(); }
  const r = spawnSync("python", [path.join(root, "tools", "card-clips", "encode.py"), path.join(tmp, "job.json")], { encoding: "utf8" });
  if (!keep) fs.rmSync(tmp, { recursive: true, force: true });
  if (r.status) throw new Error(r.stderr.trim().split("\n").pop());
  console.log(`${slug}: ${r.stdout.trim()}`);
  if (errors.length) console.log(`  page errors: ${[...new Set(errors)].slice(0, 4).join(" | ")}`);
}

fs.mkdirSync(out, { recursive: true });
let failed = 0;
for (const s of slugs) await record(s).catch((e) => { failed++; console.error(`FAILED ${s}: ${e.message.split("\n")[0]}`); });
server.close();
process.exit(failed ? 1 : 0);

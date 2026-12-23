// Screenshots for the screens of the 3D arcade: node tools/arcade-shots.mjs [slug ...] [--force]
//
// Opens every project that has a card on index.html and saves a 512x384 picture of it to
// the-arcade/screens/<slug>.webp, then lists what it has in the-arcade/screens/index.json.
// Without names it only draws the missing ones, so after adding a game run it again.
// A machine with no picture still shows up in the arcade, with a drawn title card.
// Needs Chrome or Edge. The only requests let off this computer are reads from the code and font CDNs some
// games use, so nothing is written to the live services.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "the-arcade", "screens");
fs.mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));

// Pages whose first moments say little: wait longer, or press something.
const wait = (seconds) => (page) => page.waitForTimeout(seconds * 1000);
const press = (selector, seconds = 3) => async (page) => {
  await page.click(selector, { timeout: 8000 });
  await page.waitForTimeout(seconds * 1000);
};
const TRICKS = {
  aurora: wait(14), "desert-chase": wait(20), koipond: wait(14), dreidel: wait(12), "hostile-fauna": wait(14),
  "park-inspector": wait(14), "projection-mayhem": wait(14), "safe-water": wait(14), "stay-with-me": wait(10),
  timberline: wait(14), voyeur: wait(16), "tree-planner": wait(12), "the-endgame-is-we": wait(10),
  "swivel-shift": press("#start", 5), "par-for-the-curse": wait(9), "par-for-the-curse-v2": wait(9),
};
const CDN = /^https:\/\/(cdn\.jsdelivr\.net|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const slugs = [...home.matchAll(/<a class="card(?: [^"]*)?"[^>]*href="\/([^/"]+)\/"/g)].map((m) => m[1]);

const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".mp4": "video/mp4" };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

const todo = slugs.filter((s) => (only.length ? only.includes(s) : force || !fs.existsSync(path.join(out, `${s}.webp`))));
const writeIndex = () => fs.writeFileSync(path.join(out, "index.json"), JSON.stringify(slugs.filter((s) => fs.existsSync(path.join(out, `${s}.webp`)))) + "\n");
if (!todo.length) { writeIndex(); server.close(); console.log(`0 drawn, ${slugs.length} projects`); process.exit(0); }

const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
const shrink = await browser.newPage();

async function shoot(slug) {
  const context = await browser.newContext({ viewport: { width: 960, height: 720 }, colorScheme: "dark" });
  await context.route("**/*", (route) => {
    const req = route.request(), url = req.url();
    const ok = url.startsWith(origin) || /^(data|blob):/.test(url) || (req.method() === "GET" && CDN.test(url));
    return ok ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  page.on("dialog", (d) => d.dismiss().catch(() => {}));
  try {
    await page.goto(`${origin}/${slug}/`, { waitUntil: "load", timeout: 45000 }).catch(() => {});
    await page.addStyleTag({ content: ".site-topbar{display:none!important}body{padding-top:0!important}::-webkit-scrollbar{display:none}" }).catch(() => {});
    await page.waitForTimeout(3500);
    if (TRICKS[slug]) await TRICKS[slug](page).catch((e) => console.warn(slug, e.message.split("\n")[0]));
    const png = await page.screenshot({ timeout: 45000 });
    const webp = await shrink.evaluate(async (b64) => {
      const img = new Image();
      img.src = "data:image/png;base64," + b64;
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: 512, height: 384 });
      const g = c.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, 512, 384);
      return c.toDataURL("image/webp", 0.8).split(",")[1];
    }, png.toString("base64"));
    fs.writeFileSync(path.join(out, `${slug}.webp`), Buffer.from(webp, "base64"));
    console.log("shot", slug);
  } catch (e) {
    console.warn("failed", slug, e.message.split("\n")[0]);
  } finally {
    await context.close();
  }
}

for (let i = 0; i < todo.length; i += 3) await Promise.all(todo.slice(i, i + 3).map(shoot));
writeIndex();
await browser.close();
server.close();
console.log(`${todo.length} drawn, ${slugs.length} projects`);

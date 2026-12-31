// Home page clips: node tools/card-clips.test.mjs   (needs Chrome)
// It takes minutes: --part 1/4 checks a quarter of the cards, so four can run side by side.
// Every clip on a card has its files, nothing plays or downloads until the mouse is on the video, and leaving pauses it.
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let bad = 0;
const check = (ok, what) => { console.log(ok ? "PASS" : "FAIL", what); if (!ok) bad++; };
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4" };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith(path.sep)) f += "index.html";
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const b = fs.readFileSync(f), m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), type = types[path.extname(f)] || "application/octet-stream";
  if (!m) { r.writeHead(200, { "content-type": type, "accept-ranges": "bytes", "content-length": b.length }); return r.end(b); }
  const z = m[2] ? +m[2] : b.length - 1; r.writeHead(206, { "content-type": type, "content-range": `bytes ${m[1]}-${z}/${b.length}` }); r.end(b.subarray(+m[1], z + 1));
});
await new Promise((r) => server.listen(0, "localhost", r));
const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const fetched = []; page.on("request", (r) => { if (r.url().endsWith(".mp4")) fetched.push(r.url()); });
await page.goto(`http://localhost:${server.address().port}/`, { waitUntil: "load" });
await page.waitForTimeout(1500);
const cards = await page.evaluate(() => [...document.querySelectorAll("a.card[href]")].map((c) => { const v = c.querySelector("video.clip"); return { href: c.getAttribute("href"), src: v?.getAttribute("src"), still: v?.dataset.poster }; }));
const bare = cards.filter((c) => !c.src);
if (bare.length) console.log(`note: ${bare.length} cards have no clip yet: ${bare.map((c) => c.href).join(" ")}`);
const missing = cards.filter((c) => c.src && (!c.still || !c.still || !fs.existsSync(path.join(root, c.src)) || !fs.existsSync(path.join(root, c.still))));
check(!missing.length, `${cards.length - bare.length} clips and stills exist${missing.length ? `; missing: ${missing.map((c) => c.href).join(" ")}` : ""}`);
const playing = () => page.evaluate(() => [...document.querySelectorAll("video.clip")].filter((v) => !v.paused).map((v) => v.getAttribute("src")));
check(!(await playing()).length && !fetched.length, "nothing plays or downloads on load");
const [part, parts] = (/^(\d+)\/(\d+)$/.exec(process.argv[process.argv.indexOf("--part") + 1]) || [0, 1, 1]).slice(1).map(Number);
const failed = [];
for (const c of cards.filter((c, i) => c.src && !missing.includes(c) && i % parts === part - 1)) {
  const v = page.locator(`video.clip[src="${c.src}"]`), card = page.locator(`a.card[href="${c.href}"]`);
  await v.scrollIntoViewIfNeeded(); await card.locator("h2").hover();
  const before = await playing();
  await v.hover();
  const ran = await v.evaluate((x) => new Promise((ok) => { const t = Date.now(), f = () => (x.currentTime > 0.05 ? ok(true) : Date.now() - t > 5000 ? ok(false) : setTimeout(f, 30)); f(); }));
  const during = await playing();
  await page.mouse.move(2, 2);
  const after = await playing();
  if (before.length || !ran || during.join() !== c.src || after.length) failed.push(`${c.href} ${JSON.stringify({ before, ran, during, after })}`);
}
check(!failed.length, `each clip plays only under the mouse${failed.length ? `; failed:\n  ${failed.join("\n  ")}` : ""}`);
await browser.close(); server.close(); process.exit(bad ? 1 : 0);

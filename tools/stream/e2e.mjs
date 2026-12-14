// Slop TV end to end, in two real browser profiles against the local dev server:
// a broadcaster goes live with two (fake) monitors, a viewer on another profile watches, switches
// monitors, watches both at once, and the home page's little window shows the stream.
//
//   STREAM_DEV=pglite npm run dev            (in one terminal)
//   node tools/stream/e2e.mjs [base-url] [screenshot-dir]
//
// The /live/ pages are served here with the same Content-Security-Policy production sends, so a
// script or style the policy would block fails this test too.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = process.argv[2] || "http://localhost:3131";
const SHOTS = process.argv[3] || null;
const vercel = JSON.parse(fs.readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"));
const CSP = vercel.headers.find((h) => h.source.startsWith("/live/")).headers.find((h) => h.key === "Content-Security-Policy").value;

let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`); if (!ok) failed++; };
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); } };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
async function profile() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.route(/\/live\/(.*\/)?(\?.*)?$/, async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, headers: { ...res.headers(), "content-security-policy": CSP } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return { ctx, page, errors };
}

// Is this <video> really showing moving pictures?
const playing = (page, i) => page.evaluate(async (i) => {
  const v = document.querySelectorAll("#stage video")[i];
  if (!v || !v.videoWidth) return false;
  const t = v.currentTime;
  await new Promise((r) => setTimeout(r, 700));
  return v.currentTime > t;
}, i);

try {
  // ---- broadcaster ----
  const b = await profile();
  b.page.on("dialog", (d) => d.accept());
  await b.page.goto(`${BASE}/live/studio/?fake`);
  await b.page.getByRole("button", { name: "Streamer" }).click();
  await b.page.locator("#stage").waitFor();
  check("studio: signed in, channel approved", (await b.page.locator("#chan-state").textContent()) === "Approved to stream");

  await b.page.locator("#key-rotate").click();
  await b.page.locator("#key-new").waitFor();
  const key = await b.page.locator("#key-text").textContent();
  check("studio: stream key shown once", /^slop_live_[A-Za-z0-9_-]{43}$/.test(key));

  await b.page.locator("#mode-multi").click();
  check("studio: multi-monitor gives two slots", (await b.page.locator(".mon").count()) === 2);
  for (const btn of await b.page.locator(".mon button").all()) await btn.click();
  await b.page.locator("#title").fill("Vibe coding a <b>test</b>");
  await b.page.locator("#go").click();
  await b.page.locator("#end").waitFor({ timeout: 15000 });
  check("studio: went live", (await b.page.locator("#live-badge").textContent()) === "Live");
  await shot(b.page, "studio-live");

  // ---- viewer, separate profile ----
  const v = await profile();
  await v.page.goto(`${BASE}/live/watch/?c=slopsmith`);
  await v.page.locator("#curtain").waitFor({ state: "hidden", timeout: 30000 });
  check("watch: title is text, not markup", (await v.page.locator("#title").textContent()) === "Vibe coding a <b>test</b>" && (await v.page.locator("#title b").count()) === 0);
  check("watch: two monitors offered", (await v.page.locator("#switcher button").count()) === 2);
  check("watch: monitor 1 is playing", await playing(v.page, 0));
  check("watch: monitor 2 is playing too", await playing(v.page, 1));
  const visible = () => v.page.evaluate(() => [...document.querySelectorAll("#stage .tile")].map((t) => t.getBoundingClientRect().width > 0));
  check("watch: one monitor shown at first", JSON.stringify(await visible()) === "[true,false]");
  await v.page.locator("#switcher button").nth(1).click();
  check("watch: switched to monitor 2", JSON.stringify(await visible()) === "[false,true]");
  await v.page.locator("#lay-all").click();
  check("watch: both at once", JSON.stringify(await visible()) === "[true,true]");
  await shot(v.page, "watch-both");
  await v.page.locator("#lay-pip").click();
  const sizes = await v.page.evaluate(() => [...document.querySelectorAll("#stage .tile")].map((t) => Math.round(t.getBoundingClientRect().width)));
  check("watch: picture in picture", sizes[1] > sizes[0] * 2 && sizes[0] > 0, sizes.join(" / "));
  await shot(v.page, "watch-pip");

  // ---- chat ----
  check("chat: a signed-out viewer is asked to sign in", (await v.page.locator("#chat .chat-note a").textContent()) === "Sign in to chat");
  const chatIn = b.page.locator("#mychat-box .chat-form input");
  await b.page.waitForFunction(() => { const i = document.querySelector("#mychat-box .chat-form input"); return i && !i.disabled; }, null, { timeout: 20000 }).catch(() => {});
  await chatIn.fill("hello <i>chat</i>");
  await chatIn.press("Enter");
  await v.page.locator("#chat .chat-line").first().waitFor({ timeout: 15000 }).catch(() => {});
  check("chat: the viewer sees the streamer's message, as text", (await v.page.locator("#chat .chat-line span").first().textContent().catch(() => "")) === "hello <i>chat</i>" && (await v.page.locator("#chat .chat-line i").count()) === 0);
  check("chat: the streamer is marked", (await v.page.locator("#chat .chat-line b.owner").count()) === 1);
  await shot(v.page, "watch-chat");

  // ---- a new account must agree to the terms before anything else ----
  const n = await profile();
  await n.page.goto(`${BASE}/live/studio/?next=${encodeURIComponent("/live/watch/?c=slopsmith")}`);
  await n.page.getByRole("button", { name: "New account" }).click();
  await n.page.locator("#terms").waitFor();
  check("terms: a new account sees the agreement and nothing else", !(await n.page.locator("#channel").isVisible()) && !(await n.page.locator("#stage").isVisible()));
  await shot(n.page, "studio-terms");
  await n.page.locator("#terms-adult").check();
  await n.page.locator("#terms-agree").check();
  await n.page.locator("#terms-form button").click();
  await n.page.locator("#channel").waitFor();
  check("terms: agreeing opens the studio", await n.page.locator("#channel").isVisible());
  await n.page.locator("#handle").fill("chatty_newbie");
  await n.page.locator("#display").fill("Chatty");
  await n.page.locator("#channel-form button").click();
  await n.page.locator("#back").waitFor();
  await n.page.locator("#back-link").click();
  const nIn = n.page.locator("#chat .chat-form input");
  await n.page.waitForFunction(() => { const i = document.querySelector("#chat .chat-form input"); return i && !i.disabled; }, null, { timeout: 20000 }).catch(() => {});
  await nIn.fill("first!");
  await nIn.press("Enter");
  await b.page.locator("#mychat-box .chat-line", { hasText: "first!" }).waitFor({ timeout: 15000 }).catch(() => {});
  check("chat: a viewer with a handle chats, and the streamer sees it with tools", (await b.page.locator("#mychat-box .chat-line", { hasText: "first!" }).locator(".chat-tools button").count()) === 3);
  await b.page.locator("#mychat-box .chat-line", { hasText: "first!" }).locator(".chat-tools button").first().click();
  await v.page.waitForFunction(() => ![...document.querySelectorAll("#chat .chat-line")].some((l) => l.textContent.includes("first!")), null, { timeout: 15000 }).catch(() => {});
  check("chat: a removed message disappears for viewers", (await v.page.locator("#chat .chat-line", { hasText: "first!" }).count()) === 0);
  check("obs: the studio shows the server address", (await b.page.locator("#obs-url").textContent()) === `${BASE}/api/whip`);
  await n.page.goto(`${BASE}/live/legal/terms/`);
  check("legal: the terms page is there", (await n.page.locator("h1").textContent()) === "Terms of Service" && (await n.page.locator("footer.legal a").count()) === 4);
  check("new account: no console errors", n.errors.length === 0, n.errors.slice(0, 3).join(" | "));

  // The studio hears about the viewer on its next heartbeat or two.
  await b.page.waitForFunction(() => /1 watching/.test(document.getElementById("live-info").textContent), null, { timeout: 15000 }).catch(() => {});
  check("studio: counts the viewer", /1 watching/.test(await b.page.locator("#live-info").textContent()));

  // ---- home page window and directory ----
  const h = await profile();
  await b.page.waitForTimeout(3000);   // first snapshot
  await h.page.goto(`${BASE}/`);
  await h.page.locator(".sloptv:not(.off)").waitFor({ timeout: 15000 });
  check("home: the little window shows the stream", (await h.page.locator(".sloptv-info b").textContent()) === "Vibe coding a <b>test</b>");
  check("home: it links to the watch page", (await h.page.locator(".sloptv a").getAttribute("href")) === "/live/watch/?c=slopsmith");
  await h.page.waitForTimeout(500);
  await shot(h.page, "home-window");
  await h.page.goto(`${BASE}/live/`);
  await h.page.locator("a.live-card").waitFor({ timeout: 10000 });
  check("directory: lists the stream", (await h.page.locator("a.live-card").count()) === 1);
  await shot(h.page, "directory");

  // ---- a key-only broadcaster may not open account views ----
  h.errors.length = 0;
  const r = await h.page.evaluate(async (key) => (await fetch("/api/stream?view=me", { headers: { authorization: `Bearer ${key}` } })).status, key);
  check("api: a stream key cannot read the account", r === 401);
  h.errors.length = 0;   // that 401 was the point

  // ---- ending ----
  const watchErrors = v.errors.length;   // a reconnect try after the end is answered 404, which the console logs
  await b.page.locator("#end").click();
  await v.page.waitForFunction(() => /offline/.test(document.getElementById("curtain-text").textContent), null, { timeout: 40000 }).catch(() => {});
  check("watch: notices the stream ended", /offline/.test(await v.page.locator("#curtain-text").textContent()));
  await h.page.goto(`${BASE}/`);
  await h.page.locator(".sloptv.off").waitFor({ timeout: 15000 });
  check("home: window goes off air", true);

  for (const [who, p] of [["studio", b], ["watch", v], ["home", h]]) { const errs = p === v ? p.errors.slice(0, watchErrors) : p.errors; check(`${who}: no console errors`, errs.length === 0, errs.slice(0, 3).join(" | ")); }
} catch (err) {
  console.error(err);
  failed++;
} finally {
  await browser.close();
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);

// Home page: node tools/home.test.mjs [folder for screenshots]   (needs Chrome)
// Search, categories, sorting, visit counts and the sticky bar, on desktop and phone. Visit counts are faked here;
// api/visits.js has its own test (tools/visits.test.mjs).
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), shots = process.argv[2], port = 3177;
let bad = 0;
const check = (ok, what, got) => { console.log(ok ? "PASS" : "FAIL", what, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const dev = spawn(process.execPath, [path.join(root, "tools/dev.mjs")], { env: { ...process.env, PORT: port }, stdio: "ignore" });
const url = `http://localhost:${port}/`;
for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
const browser = await chromium.launch({ channel: "chrome" });
const names = (p) => p.evaluate(() => [...document.querySelectorAll(".app:not([hidden]) h2")].map((h) => h.textContent));
const run = async (name, opts) => {
  const page = await (await browser.newContext(opts)).newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let live = [];
  await page.route("**/api/stream?view=live", (r) => r.fulfill({ json: { live } }));
  await page.route("**/api/visits", (r) => r.fulfill({ json: { days: 30, visits: { "/craps/": 900, "/bear-run/": 1 } } }));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(700);
  const all = await names(page), box = await page.evaluate(() => {
    const y = (q) => Math.round(document.querySelector(q).getBoundingClientRect().top);
    return { bar: y(".sortbar"), card: y(".app"), height: document.documentElement.scrollHeight, over: document.documentElement.scrollWidth - innerWidth };
  });
  console.log(name, box);
  if (shots) await page.screenshot({ path: `${shots}/${name}-top.png` });
  check(box.card < Math.max(430, opts.viewport.height * 0.5), `${name}: the first game starts near the top`, box);
  const old = await page.evaluate(() => {
    const apps = Object.entries(SLOPWARE.apps), of = (slug) => document.querySelector(`a.card[href="/${slug}/"]`)?.parentElement;
    return apps.filter(([slug, a]) => of(slug) && (of(slug).querySelectorAll("details").length !== (a.versions.length > 1 ? 1 : 0) || of(slug).querySelectorAll(".more-list a").length !== a.versions.length - 1)).map(([slug]) => slug);
  });
  check(!old.length, `${name}: one Older versions button per card, listing every one`, old);
  const clash = await page.evaluate(() => [...document.querySelectorAll(".vers")].filter((v) => {
    const a = v.getBoundingClientRect(), card = v.parentElement.querySelector("a.card");
    const c = card.getBoundingClientRect();
    if (!a.width) return false;
    return a.right > c.right || a.left < c.left || [...card.querySelectorAll(".clip,.tag,.sig,p"), ...v.parentElement.querySelectorAll(":scope>.star,:scope>.idea")].some((e) => {
      const b = e.getBoundingClientRect(); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
  }).map((v) => v.parentElement.querySelector("h2").textContent));
  check(!clash.length, `${name}: the version row covers nothing on its card`, clash);
  await page.locator('a.card[href="/bear-run/"] ~ .vers summary').click(); await page.waitForTimeout(300);
  const list = await page.evaluate(() => { const l = document.querySelector("details[open] .more-list"), b = l.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + 30);
    return { left: b.left, right: innerWidth - b.right, bottom: innerHeight - b.bottom, onTop: l.contains(e), href: l.querySelector("a").getAttribute("href") }; });
  check(list.left >= 0 && list.right >= 0 && list.bottom >= 0 && list.onTop && /^\/v\/bear-run\/\d+\/$/.test(list.href), `${name}: its list opens fully on screen`, list);
  if (shots) await page.screenshot({ path: `${shots}/${name}-older.png` });
  await page.keyboard.press("Escape");
  check(!(await page.locator("details[open]").count()), `${name}: Escape closes it`, null);
  await page.evaluate(() => scrollTo(0, 0));
  check(box.over <= 0, `${name}: no sideways scrolling`, box);
  const meta = await page.evaluate(() => Object.fromEntries(["craps", "bear-run", "matrix"].map((s) => [s, document.querySelector(`a.card[href="/${s}/"] .meta`).textContent.match(/\d+ visits?/)?.[0] ?? null])));
  check(meta.craps === "900 visits" && meta["bear-run"] === "1 visit" && meta.matrix === null, `${name}: counted pages show visits, others none`, meta);
  await page.click('[data-sort="popular"]');
  check((await names(page)).slice(0, 2).join() === "Craps,Bear Run" || (await page.evaluate(() => [...document.querySelectorAll(".app a.card")].slice(0, 2).map((a) => a.getAttribute("href")).join())) === "/craps/,/bear-run/", `${name}: Popular sorts by them`, (await names(page)).slice(0, 3));
  await page.click('[data-sort="latest"]');
  await page.mouse.wheel(0, 6000); await page.waitForTimeout(400);
  const stuck = await page.evaluate(() => Math.round(document.querySelector(".sortbar").getBoundingClientRect().top));
  check(stuck === 52, `${name}: the bar sticks under the top bar`, stuck);
  if (shots) await page.screenshot({ path: `${shots}/${name}-scrolled.png` });
  await page.fill("#find", "snowball"); await page.waitForTimeout(200);
  const hit = await names(page), top = await page.evaluate(() => document.querySelector(".app:not([hidden])").getBoundingClientRect().top);
  check(hit.includes("Snowbody's Safe") && hit.length < 10, `${name}: search finds by description`, hit);
  check(top > 52 && top < opts.viewport.height, `${name}: search goes back to the top of the list`, top);
  if (shots) await page.screenshot({ path: `${shots}/${name}-search.png` });
  await page.fill("#find", "SNOWBODYS safe");
  check((await names(page)).join() === "Snowbody's Safe", `${name}: any case, apostrophes optional`, await names(page));
  await page.selectOption("#cat", "wow");
  check(!(await names(page)).length && /Nothing matches/.test(await page.textContent(".found")), `${name}: says so when nothing matches`, await page.textContent(".found"));
  await page.click(".found button");
  check((await names(page)).join() === "Snowbody's Safe", `${name}: Search everything widens it`, await names(page));
  await page.focus("#find"); await page.keyboard.press("Escape");
  check((await names(page)).length === all.length && (await page.textContent(".found")) === "", `${name}: Escape clears it`, null);
  await page.click('a.card[href="/craps/"] ~ .star');
  check((await page.textContent(".favs-list")).includes("Craps"), `${name}: the star still works`, null);
  const small = await page.evaluate(() => {
    const aisle = document.querySelector('a.card[href="/aisle-of-the-damned/"]').parentElement;
    return { home: document.querySelector(".site-home").innerText, ver: aisle.querySelector(".ver").textContent, gap: aisle.querySelectorAll(".more-gap").length, gaps: document.querySelectorAll(".more-gap").length,
      tags: [...document.querySelectorAll(".app:not([hidden]) a.has-clip .tag")].filter((t) => t.getBoundingClientRect().height < 10).length };
  });
  check(!small.home.includes("←"), `${name}: no back arrow on the home page`, small);
  check(/^Latest · /.test(small.ver) && small.gap === 1 && small.gaps === 1, `${name}: only the game with a gap says Latest`, small);
  check(small.tags === 0, `${name}: every card shows its tag`, small);
  check(!(await page.locator(".sloptv").isVisible()), `${name}: no Slop TV box while nobody streams`, null);
  live = [{ id: 1, handle: "t", title: "Test stream", display_name: "Tester", monitors: [1], viewers: 2 }];
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForTimeout(400);
  check((await page.locator(".sloptv").isVisible()) && /Test stream/.test(await page.textContent(".sloptv")), `${name}: it appears when someone goes live`, null);
  live = []; await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await page.waitForTimeout(300);
  check(!(await page.locator(".sloptv").isVisible()), `${name}: and leaves when they stop`, null);
  check(!errors.length, `${name}: no errors`, errors);
};
try {
  await run("desktop", { viewport: { width: 1440, height: 900 } });
  await run("laptop", { viewport: { width: 1100, height: 800 } });
  await run("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await run("small-phone", { viewport: { width: 340, height: 640 }, isMobile: true, hasTouch: true, colorScheme: "dark" });
} finally { await browser.close(); dev.kill(); }
process.exit(bad ? 1 : 0);

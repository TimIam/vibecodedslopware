// Plays The Lincoln Test in a real browser, on a desktop and a phone size: tier buttons, drags, knockout, tiers, sending.
//   LINCOLN_DEV=1 PORT=3177 node tools/dev.mjs      then: node tools/lincoln-play.mjs [folder for pictures]
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
const out = process.argv[2], url = `http://localhost:${process.env.PORT || 3177}/lincoln-test/`;
const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11"] }).catch(() => chromium.launch({ channel: "msedge" }));
async function run(name, options) {
  const ctx = await browser.newContext(options), page = (await ctx.newPage()), touch = !!options.hasTouch, errors = [];
  page.setDefaultTimeout(12000); page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  const shot = (n) => out && page.screenshot({ path: path.join(out, `${name}-${n}.png`) });
  const my = () => page.evaluate(() => structuredClone(__lt.my));
  const cdp = await ctx.newCDPSession(page);
  const mid = async (sel, fx = 0.5) => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, sel); return [b.x + b.width * fx, b.y + b.height / 2]; };
  async function drag(from, to) {
    const t = (type, p) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
    if (touch) { await t("touchStart", from); await page.waitForTimeout(320); for (let i = 1; i <= 8; i++) { await t("touchMove", from.map((v, k) => v + (to[k] - v) * i / 8)); await page.waitForTimeout(16); } await page.waitForTimeout(80); await t("touchEnd"); }
    else { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 8 }); await page.waitForTimeout(80); await page.mouse.up(); }
    await page.waitForTimeout(120);
  }
  await page.goto(url); await page.waitForFunction(() => window.__lt); await page.waitForLoadState("networkidle"); await shot("1-gallery");
  assert.equal(await page.evaluate(() => /claude|gpt|gemini|anthropic|openai|google/i.test(document.querySelector("#play").innerText)), false, "no names before the ballot is sent");
  assert.ok(await page.locator("#send").isDisabled()); assert.equal(await page.evaluate(() => /\$\d|effort/.test(document.querySelector("#play").innerText)), false, "no costs before the ballot is sent");
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 0, `page is ${wide}px too wide`);
  const order = (await my()).order;
  // tier buttons
  for (const [i, n] of [[0, 3], [1, 5], [2, 0], [3, 3], [4, 4]]) await page.locator(`#wall li[data-id="${order[i]}"] [data-n="${n}"]`).click();
  assert.deepEqual((await my()).picks.map((p) => p[0]), [1, 4, 0, 3, 2].map((i) => order[i]));
  await shot("2-rated");
  // the shelf: the last goes to the front and moves up to S
  await drag(await mid(`#shelf [data-id="${order[3]}"]`), await mid(`#shelf [data-id="${order[1]}"]`, 0.1));
  assert.deepEqual((await my()).picks[0], [order[3], 5, true]);
  // up close
  await page.locator(`#wall li[data-id="${order[0]}"] .pic`).click(); await page.waitForFunction(() => __lt.near?.views[0].bust); await page.waitForTimeout(500); await shot("3-close");
  assert.equal(await page.evaluate(() => __lt.near.views[0].bust.sign.visible), false, "signature covered");
  await page.locator("#l-next").click(); await page.locator('#l-rate [data-n="2"]').click(); assert.equal((await my()).picks.find((p) => p[0] === order[1])[1], 2);
  await page.locator("#l-close").click();
  // tiers
  await page.locator("#t-tiers").click(); await page.waitForTimeout(600); await shot("4-tiers");
  const fits = async (when) => { const f = await page.evaluate(() => { const b = [...document.querySelectorAll("#rows .chip,#tray .chip,#send")].map((c) => c.getBoundingClientRect()), w = (s) => document.querySelector(s)?.getBoundingClientRect().width ?? 0; return { n: b.length, out: b.filter((r) => r.top < 52 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth).length, small: w("#rows .chip"), large: w("#tray .chip") }; }); console.log(name, when, JSON.stringify(f)); assert.equal(f.out, 0, `${when}: everything on one screen`); if (f.large) assert.ok(f.large > f.small * 1.5, "larger where you pick them"); assert.equal(f.n, order.length + 1); };
  await fits("tiers");
  if (touch) { assert.ok(!(await page.locator("#motto").isVisible())); await page.locator("#more").click(); await page.waitForTimeout(400); assert.ok(await page.locator("#motto").isVisible()); await shot("4b-menu"); await page.locator(".tier.shut").click({ position: { x: 15, y: 10 } }); await page.waitForTimeout(400); assert.ok(!(await page.locator("#motto").isVisible())); }
  else assert.ok((await page.locator("#motto").boundingBox()).x > 900, "the words are on the right");
  await drag(await mid(`#rows [data-id="${order[0]}"]`), await mid('.tier[data-n="4"] ul', 0.9));
  assert.deepEqual((await my()).picks.find((p) => p[0] === order[0]), [order[0], 4, true]);
  await drag(await mid("#tray li"), await mid('.tier[data-n="0"] ul', 0.9)); let m = await my();
  assert.equal(m.picks.length, 6); assert.equal(m.picks.at(-1)[1], 0); assert.equal(m.picks.at(-1)[2], true);
  const shut = await page.locator(".tier.shut").count(); assert.equal(shut, 1);
  // from the tray into S, then down two tiers with the keyboard
  if (!touch) {
    const id = await page.locator("#tray li").first().getAttribute("data-id"), tier = async () => (await my()).picks.find((p) => p[0] === id)[1];
    await drag(await mid("#tray li"), await mid('.tier[data-n="5"] ul', 0.9)); assert.equal(await tier(), 5);
    await page.locator(`#rows [data-id="${id}"] button`).focus(); await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown"); assert.equal(await tier(), 3);
  }
  for (const [w, h] of touch ? [[360, 640], [430, 932]] : [[1920, 950], [1366, 650], [1024, 768], [820, 1180]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(200); await fits(`${w}x${h}`); }
  await page.setViewportSize(options.viewport); await page.waitForTimeout(200);
  // half of them placed, then all, most in one tier
  const kept = (await my()).picks;
  for (const [n, when] of [[14, "half placed"], [order.length, "all placed"]]) {
    await page.evaluate((n) => __lt.change(__lt.my.order.slice(0, n).map((id, i) => [id, i < n * 0.6 ? 4 : i < n * 0.8 ? 2 : 0, true])), n); await page.waitForTimeout(100); await fits(when); await shot(n === 14 ? "4c-half" : "4d-all");
    // Next walks down the tiers as they stand on the page, then the waiting busts
    const seen = await page.evaluate(() => [...document.querySelectorAll("#rows .chip,#tray .chip")].map((c) => c.dataset.id)), names = await page.evaluate((ids) => ids.map((id) => `Bust ${__lt.my.order.length - __lt.my.order.indexOf(id)}`), seen);
    await page.locator("#rows .chip .pic").first().click(); const walked = [];
    for (let i = 0; i < seen.length; i++) { walked.push(await page.locator("#l-name").innerText()); await page.evaluate(() => document.querySelector("#l-next").click()); }
    assert.deepEqual(walked, names); assert.equal(await page.locator("#l-name").innerText(), names[0]); await page.locator("#l-close").click();
  }
  await page.evaluate((k) => __lt.change(k), kept);
  // knockout
  await page.evaluate(() => scrollTo(0, 0)); await page.locator("#t-knock").click();
  const ready = () => page.waitForFunction(() => !document.querySelector(".pick").disabled, null, { timeout: 30000 });
  await ready(); await page.waitForTimeout(300); await shot("5-knockout");
  await page.locator(".pick").nth(1).click(); await ready(); await page.keyboard.press("ArrowLeft"); await ready();
  assert.equal((await my()).duels.length, 2); await page.locator("#undo").click(); assert.equal((await my()).duels.length, 1); await ready();
  while (await page.evaluate(() => __lt.line.length > 2)) { await page.evaluate(() => __lt.judge(0)); }
  await ready(); await page.locator(".pick").first().click(); await page.waitForTimeout(1500); await shot("6-champion"); m = await my();
  assert.equal(m.duels.length, order.length - 1); assert.deepEqual(m.picks[0], [m.duels.at(-1)[0], 5, true]);
  // the ballot survives a reload, then goes in
  await page.reload(); await page.waitForFunction(() => window.__lt); assert.deepEqual(await my(), m);
  await page.locator("#send").click(); await page.waitForFunction(() => document.body.classList.contains("open")); await page.waitForTimeout(900); await shot("7-open");
  assert.equal(await page.locator("#wall h2").first().innerText(), await page.evaluate(() => __lt.entries.find((e) => e.id === __lt.my.picks[0][0]).model));
  assert.ok(await page.locator("#bar").isHidden());
  await page.locator("#t-tiers").click(); await page.waitForTimeout(500); await shot("8-tiers-open");
  await page.locator("#rows .chip .pic").first().click(); await page.waitForTimeout(900); await shot("8b-info");
  assert.deepEqual((await page.locator("#l-facts dt").allInnerTexts()).slice(0, 4), ["Model", "Released", "Effort", "Cost at API prices"]); await page.locator("#l-close").click();
  assert.match(await page.locator("#rows .chip .place").first().innerText(), /~\$\d/, "a cost under each bust");
  const off = await page.evaluate(() => { const r = document.querySelector("#rows").getBoundingClientRect(); return Math.abs(r.left - (document.documentElement.clientWidth - r.right)); }); assert.ok(off < 3, `the tier list is ${off}px off center`);
  await page.locator("#results").scrollIntoViewIfNeeded(); await page.evaluate(() => document.querySelector("#results").scrollIntoView()); await page.waitForTimeout(600); await shot("9-standings");
  // a newcomer opens the ballot again
  await page.evaluate(() => { const k = "lincoln-ballot", b = JSON.parse(localStorage[k]), id = b.order[2]; b.order = b.order.filter((x) => x !== id); b.seen = b.seen.filter((x) => x !== id); b.picks = b.picks.filter((p) => p[0] !== id); b.duels = b.duels.filter((d) => !d.includes(id)); localStorage[k] = JSON.stringify(b); });
  await page.reload(); await page.waitForFunction(() => window.__lt); assert.match(await page.locator("#fresh span").innerText(), /^1 new bust came/);
  await page.locator("#again").click(); assert.equal((await my()).seen, null); assert.ok(await page.locator("#bar").isVisible());
  const small = await page.evaluate(() => [...document.querySelectorAll("#play button")].filter((b) => b.offsetWidth && (b.offsetHeight < 30 || b.offsetWidth < 30)).map((b) => b.textContent)); assert.deepEqual(small, []);
  assert.deepEqual(errors, []); console.log(`${name}: ok`); await ctx.close();
}
let bad = 0;
await Promise.all([["desktop", { viewport: { width: 1280, height: 800 } }], ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }]]
  .map(([n, o]) => run(n, o).catch((e) => { bad++; console.error(`${n}:`, e.message); })));
await browser.close(); process.exit(bad ? 1 : 0);

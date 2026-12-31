// PORT=3419 node tools/dev.mjs, then: node loudpad/tools/play.mjs 3419 [shots folder]
// Uses the whole app in Edge, every section side by side, muted, with a pretend voice whose timing is steady. --real also tries one real voice.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
const [port = "3419", shots] = process.argv.slice(2).filter((a) => !a.startsWith("--")), real = process.argv.includes("--real");
const browser = await chromium.launch({ channel: "msedge", args: ["--mute-audio"] });
const errors = [];
function pretend() {
  const V = (name, lang, localService) => ({ name, lang, localService, voiceURI: name, default: false });
  const voices = [V("Microsoft David - English (United States)", "en-US", true), V("Microsoft Zira - English (United States)", "en-US", true), V("Microsoft Aria Online (Natural) - English (United States)", "en-US", false), V("Microsoft Sonia Online (Natural) - English (United Kingdom)", "en-GB", false), V("Microsoft Denise Online (Natural) - French (France)", "fr-FR", false)];
  window.spoken = []; window.breakVoice = false;
  let timers = [];
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
  const s = { getVoices: () => voices, addEventListener() {}, cancel() { timers.forEach(clearTimeout); timers = []; },
    speak(u) {
      spoken.push({ text: u.text, voice: u.voice?.name, rate: u.rate });
      if (window.breakVoice) return void timers.push(setTimeout(() => u.onerror({ error: "network" }), 20));
      const words = [...u.text.matchAll(/\S+/g)]; let at = 10;
      timers.push(setTimeout(() => u.onstart({}), 5));
      for (const w of words) timers.push(setTimeout(() => u.onboundary({ name: "word", charIndex: w.index, charLength: w[0].length }), at += 60 / u.rate));
      timers.push(setTimeout(() => u.onend({}), at + 60));
    } };
  Object.defineProperty(window, "speechSynthesis", { value: s });
}
async function fresh({ fake = true, query = "?app", ctx, ...opts } = {}) {
  ctx ??= await browser.newContext({ viewport: { width: 1000, height: 640 }, permissions: ["clipboard-read", "clipboard-write"], ...opts });
  const page = await ctx.newPage(); if (fake) await page.addInitScript(pretend);
  page.on("pageerror", (e) => errors.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/favicon|api\/|404/.test(m.text())) errors.push(m.text()); });
  page.setDefaultTimeout(8000); const got = await page.goto(`http://localhost:${port}/loudpad/${query}`); assert(got.ok(), `port ${port} has no Loudpad (another checkout?)`); await page.waitForFunction(() => window.__lp).catch((e) => { throw new Error(`Loudpad did not start: ${errors.join("; ") || e.message}`); }); return { ctx, page };
}
const val = (p) => p.evaluate(() => __lp.cur.el.value), state = (p) => p.evaluate(() => __lp.reader.state);
const shot = async (p, n) => { if (shots) await p.screenshot({ path: path.join(shots, `${n}.png`) }); };
const menu = async (p, m, item) => { await p.click(`#menus [data-menu=${m}]`); await p.locator("#menu button", { hasText: item }).first().click(); };

const sections = {
async reading() {
const { page } = await fresh();
await page.keyboard.type("The kettle was on. Nobody had asked for tea! Would they notice?");
assert.match(await page.title(), /^\*Untitled/);
// Reading: from the top when the cursor is at the end, then pause, resume, skip, stop.
await page.click("#read"); await page.waitForFunction(() => spoken.length === 2);
assert.equal(await page.evaluate(() => spoken[0].text), "The kettle was on.");
assert.match(await page.evaluate(() => spoken[0].voice), /Aria/);
await page.waitForFunction(() => __lp.reader.pos > 30 && CSS.highlights.has("lp-word")); await shot(page, "reading");
await page.click("#read"); assert.equal(await state(page), "paused");
const rest = await page.evaluate(() => __lp.cur.el.value.slice(__lp.reader.pos, 44));
await page.click("#read"); assert.equal((await page.evaluate(() => spoken.at(-1).text)), rest, "resumes at the word");
await page.selectOption("#voice", { label: "Zira, English (United States)" }); assert.match(await page.evaluate(() => spoken.at(-1).voice), /Zira/);
assert.match(await page.textContent("#s-privacy"), /on your device/);
await page.click("#fwd"); assert.equal(await page.evaluate(() => spoken.at(-1).text), "Would they notice?");
await page.click("#back"); await page.click("#back"); await page.keyboard.press("Escape"); assert.equal(await state(page), "idle");
assert.equal(await page.evaluate(() => CSS.highlights.size), 0);
// Selection only.
await page.evaluate(() => { spoken.length = 0; __lp.cur.el.focus(); __lp.cur.el.setSelectionRange(4, 10); });
await page.keyboard.press("Control+Enter"); await page.waitForFunction(() => __lp.reader.state === "idle"); assert.deepEqual(await page.evaluate(() => spoken.map((s) => s.text)), ["kettle"]);
// Typing while it reads pauses it and keeps the place.
await page.evaluate(() => { spoken.length = 0; __lp.cur.el.setSelectionRange(0, 0); }); await page.keyboard.press("Control+Enter");
await page.waitForFunction(() => __lp.reader.pos >= 23); await page.keyboard.type("Now: "); assert.equal(await state(page), "paused");
await page.keyboard.press("Control+Enter"); const said = await page.evaluate(() => spoken.at(-1).text);
assert("Nobody had asked for tea!".endsWith(said) && said.length < 24, said); await page.keyboard.press("Escape");
// A voice that fails says so.
await page.evaluate(() => { breakVoice = true; }); await page.click("#read"); await page.waitForSelector("#note:not([hidden])"); await page.evaluate(() => { breakVoice = false; }); await page.keyboard.press("Escape");
},
async editing() {
const { page } = await fresh();
// Find, replace all, undo.
 await page.keyboard.type("cat Cat concat");
await page.keyboard.press("Control+h"); await page.fill("#q", "cat"); assert.equal(await page.textContent("#hits"), "3 found");
await page.check("#mword"); assert.equal(await page.textContent("#hits"), "2 found"); await page.keyboard.press("F3"); await shot(page, "find");
await page.fill("#r", "$& dog"); await page.click("#rall"); assert.equal(await val(page), "$& dog $& dog concat");
await page.evaluate(() => __lp.cur.el.focus()); await page.keyboard.press("Control+z"); assert.equal(await val(page), "cat Cat concat"); await page.keyboard.press("Escape");
// Menus, time and date, go to line, wrap, theme, zoom.
await menu(page, "Edit", "Select all"); await page.keyboard.type("one"); await page.keyboard.press("Enter"); await page.keyboard.type("two"); await page.keyboard.press("Enter"); await page.keyboard.press("F5");
assert.match(await val(page), /^one\ntwo\n\d/);
await page.keyboard.press("Control+g"); await page.fill("#ask input", "2"); await page.keyboard.press("Enter"); await page.waitForFunction(() => /Ln 2, Col 1/.test(document.querySelector("#s-pos").textContent));
await page.keyboard.press("Alt+v"); await shot(page, "menu"); await page.keyboard.press("Escape");
await menu(page, "View", "Dark"); await menu(page, "View", "Word wrap"); await page.keyboard.press("Control+="); assert.equal(await page.textContent("#s-zoom"), "110%"); await shot(page, "dark"); await page.keyboard.press("Control+0"); await menu(page, "View", "Word wrap"); await menu(page, "View", "Light");
await menu(page, "Edit", "Font"); await shot(page, "font"); await page.click("#ask button[value=Cancel]");
},
async files() {
const { ctx, page } = await fresh();
// Real files, through the browser's private file area: open, edit, save, changed on disk, encodings.
const disk = await page.evaluate(async () => {
  const dir = await navigator.storage.getDirectory(), h = await dir.getFileHandle("old.txt", { create: true });
  let w = await h.createWritable(); await w.write(new Uint8Array([0x63, 0x61, 0x66, 0xe9, 13, 10, 0x32])); await w.close();
  await __lp.openFile(await h.getFile(), h); const c = __lp.cur, first = [c.el.value, c.enc, c.eol];
  c.el.setRangeText("!", 0, 0); c.el.dispatchEvent(new Event("input")); const ok = await __lp.save();
  return { first, ok, bytes: [...new Uint8Array(await (await h.getFile()).arrayBuffer())], title: document.title };
});
assert.deepEqual(disk, { first: ["café\n2", "ansi", "crlf"], ok: true, bytes: [0x21, 0x63, 0x61, 0x66, 0xe9, 13, 10, 0x32], title: "old.txt - Loudpad" });
await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 30)); const w = await __lp.cur.handle.createWritable(); await w.write("other"); await w.close(); window.saving = __lp.save(); });
await page.waitForSelector("#ask[open]"); assert.match(await page.textContent("#ask h2"), /changed on disk/); await page.click("#ask button[value=Cancel]"); assert.equal(await page.evaluate(() => saving), false);
// Close asks about unsaved text; the rest comes back after a reload, handle included.
await page.click("#newtab"); await page.keyboard.type("keep me"); await page.click(".tab.on .x"); assert.match(await page.textContent("#ask h2"), /Save changes/); await page.click("#ask button[value=Cancel]");
await page.evaluate(() => __lp.storeNow()); await page.reload(); await page.waitForFunction(() => window.__lp?.tabs.length === 2); assert.equal(await val(page), "keep me"); assert(await page.evaluate(() => !!__lp.tabs[0].handle));
// A second window starts clean and doesn't touch the first one's text.
const two = await fresh({ ctx }); assert.equal(await two.page.evaluate(() => __lp.tabs.length), 1); await two.page.close();
},
async scrolling() {
const { page } = await fresh();
// A long file scrolls along with the voice.
await page.evaluate(() => { __lp.addTab({ value: "Line of words here.\n".repeat(400) }); __lp.reader.rate = 3; __lp.cur.el.setSelectionRange(4000, 4000); }); await page.click("#read");
await page.waitForFunction(() => __lp.cur.el.scrollTop > 1000); 
const lined = await page.evaluate(() => { const r = [...CSS.highlights.get("lp-sentence")][0].getBoundingClientRect(), s = document.querySelector("#sheet").getBoundingClientRect(); return r.top >= s.top && r.bottom <= s.bottom; }); assert(lined, "the line being read is on screen"); await shot(page, "long"); await page.keyboard.press("Escape");
},
async sizes() {
// The website version, and a phone.
const web = await fresh({ query: "" }); await web.page.keyboard.type("Hello from the website."); await web.page.click("#read"); await web.page.waitForTimeout(150); await shot(web.page, "site");
const phone = await fresh({ query: "", viewport: { width: 375, height: 700 } }); await phone.page.keyboard.type("Hello from a phone."); await shot(phone.page, "phone"); assert(await phone.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
},
async real() {
  if (!real) return;
  const r = await fresh({ fake: false }); await r.page.waitForTimeout(2500);
  const list = await r.page.evaluate(() => speechSynthesis.getVoices().map((v) => [v.name, v.localService])); console.log(`${list.length} real voices, ${list.filter((v) => !v[1]).length} online:`, list.slice(0, 6));
  if (list.length) for (const local of [true, false]) {
    if (!list.some((v) => v[1] === local)) continue;
    await r.page.evaluate((l) => { const v = speechSynthesis.getVoices().find((x) => x.localService === l && /en-US/.test(x.lang)); const s = document.querySelector("#voice"); s.value = v.voiceURI; s.onchange(); __lp.places = 0; const p = __lp.reader.on.place; __lp.reader.on.place = (a, w) => { if (w) __lp.places++; p(a, w); }; __lp.cur.el.value = "This is a short test. It has two sentences."; }, local);
    await r.page.click("#read"); await r.page.waitForFunction(() => __lp.reader.state !== "reading", null, { timeout: 30000 });
    console.log(local ? "on-device" : "online", await r.page.evaluate(() => ({ state: __lp.reader.state, words: __lp.places, note: document.querySelector("#note:not([hidden]) span")?.textContent })));
    await r.page.keyboard.press("Escape");
  }
},
};
const results = await Promise.allSettled(Object.entries(sections).map(async ([name, run]) => { await run(); console.log(`${name}: ok`); }));
await browser.close();
const bad = results.map((r, i) => r.status === "rejected" && `${Object.keys(sections)[i]}: ${r.reason.stack}`).filter(Boolean);
console.log(bad.join("\n\n") || "play: all ok"); if (errors.length) console.log("page errors:", [...new Set(errors)]);
process.exit(bad.length || errors.length ? 1 : 0);

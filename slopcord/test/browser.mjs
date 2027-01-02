// node test/browser.mjs [--shots]      The real client in real Chrome: three people, one throwaway server.
// Uses playwright-core (found in this folder or any parent's node_modules) and the installed Chrome.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { createApp } from "../server/app.mjs";

const shots = process.argv.includes("--shots") ? path.join(path.dirname(fileURLToPath(import.meta.url)), "shots") : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slopcord-browser-"));
let app = createApp({ dir, env: { SLOPCORD_MIN_FREE_GB: "0" }, log: (e) => console.error("SERVER", e) });
const listen = (port) => new Promise((r) => app.server.listen(port, "127.0.0.1", r));
await listen(0);
const port = app.server.address().port, url = `http://localhost:${port}`;

const browser = await chromium.launch({ channel: "chrome", args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--auto-select-desktop-capture-source=Entire screen", "--autoplay-policy=no-user-gesture-required"] });
const errors = [];
async function person(name, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1380, height: 860 }, permissions: ["microphone", "camera", "clipboard-read", "clipboard-write", "notifications"], ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => errors.push(`${name}: ${e.stack}`));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|WebSocket connection/.test(m.text())) errors.push(`${name} console: ${m.text()}`); });
  await page.addInitScript(() => localStorage.setItem("slop.quiet", "true"));
  return page;
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(350); await page.screenshot({ path: path.join(shots, name + ".png") }); } };
const step = async (name, fn) => { const t = Date.now(); try { await fn(); console.log(`ok   ${name} (${Date.now() - t} ms)`); } catch (e) { console.log(`FAIL ${name}\n${e.stack}`); process.exitCode = 1; for (const [n, p] of Object.entries({ ann, bob })) if (shots && p) await p.screenshot({ path: path.join(shots, `fail-${n}.png`) }).catch(() => {}); throw e; } };

// A PNG of any size, so upload tests have something real to show.
function png(w, h, paint) {
  const crc = (b) => zlib.crc32(b) >>> 0, chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc(b)); return Buffer.concat([n, b, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(paint(x / w, y / h), y * (w * 3 + 1) + 1 + x * 3);
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const sunset = png(900, 560, (x, y) => { const sun = Math.hypot((x - 0.62) * 1.6, y - 0.55) < 0.13, hill = y > 0.72 + Math.sin(x * 9) * 0.05; return hill ? [38, 32 + x * 20, 52] : sun ? [255, 236, 170] : [240 - y * 70, 120 + y * 70 - x * 30, 90 + y * 40]; });
const blob = png(64, 64, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.46 ? (Math.hypot(x - 0.34, y - 0.42) < 0.07 || Math.hypot(x - 0.66, y - 0.42) < 0.07 ? [20, 30, 25] : [80, 210, 160]) : [43, 46, 38]));

const say = async (p, text) => { await p.fill("#box", text); await p.press("#box", "Enter"); };
const sees = (p, text, sel = "#list .text") => p.locator(sel, { hasText: text }).last().waitFor();
const ready = (p) => p.locator("#app:not([hidden])").waitFor();
let ann, bob, cat, invite;

try {
  ann = await person("ann");
  await step("first account, first server", async () => {
    await ann.goto(url);
    await ann.locator("text=Make the first account").waitFor();
    await shot(ann, "01-first-account");
    await ann.fill('[name="name"]', "Ann Okafor");
    await ann.fill('[name="username"]', "ann");
    await ann.fill('[name="password"]', "correct horse");
    await ann.click("text=Let's go");
    await ready(ann);
    await shot(ann, "02-empty");
    await ann.click("#home .primary");
    await ann.fill('dialog [name="name"]', "The Shed");
    await ann.click("dialog >> text=Make it");
    await ann.locator('.channel[aria-current="true"]', { hasText: "general" }).waitFor();
  });

  await step("an invite link brings Bob in", async () => {
    await ann.click(".server");
    await ann.click(".menu >> text=Invite people");
    await ann.waitForFunction(() => /\/invite\//.test(document.querySelector("dialog input")?.value));
    invite = await ann.inputValue("dialog input");
    await shot(ann, "03-invite");
    await ann.click("dialog >> text=Done");
    bob = await person("bob");
    await bob.goto(invite);
    await bob.locator("text=Ann Okafor invited you").waitFor();
    await shot(bob, "04-join");
    await bob.fill('[name="name"]', "Bob");
    await bob.fill('[name="username"]', "bob.b");
    await bob.fill('[name="password"]', "password1");
    await bob.click("text=Join The Shed");
    await ready(bob);
    await sees(ann, "Bob plugged in", "#list .note");
  });

  await step("messages both ways, formatted, with mentions", async () => {
    await say(ann, "Morning @bob.b! **Kiln's on** at noon, see #general. ||Don't tell Cat|| :fire:");
    await sees(bob, "Morning @Bob!");
    assert.equal(await bob.locator(".mention.me").count(), 1);
    assert.equal(await bob.locator("#list strong").innerText(), "Kiln's on");
    assert.match(await bob.locator("#list .text").last().innerText(), /🔥/);
    await say(bob, "On my way\n```js\nconst nitro = 0;\n```");
    await sees(ann, "const nitro = 0;", "#list pre");
    await say(bob, "<img src=x onerror=alert(1)> <script>alert(1)</script>");
    await sees(ann, "<img src=x onerror=alert(1)>");
    assert.equal(await ann.locator("#list .text img, #list script").count(), 0);
  });

  await step("typing shows, then clears", async () => {
    await bob.type("#box", "hm");
    await ann.locator("#typing", { hasText: "Bob is typing" }).waitFor();
    await bob.fill("#box", "");
  });

  await step("suggestions: people and emoji", async () => {
    await ann.locator("#box").pressSequentially("hey @bo");
    await ann.locator("#suggest button", { hasText: "Bob" }).waitFor();
    await ann.press("#box", "Tab");
    assert.equal(await ann.inputValue("#box"), "hey @bob.b ");
    await ann.locator("#box").pressSequentially(":pizz");
    await ann.locator("#suggest button", { hasText: ":pizza:" }).waitFor();
    await ann.press("#box", "Enter");
    await ann.press("#box", "Enter");
    await sees(bob, "hey @Bob 🍕");
  });

  await step("edit with the up arrow, reply, react, delete", async () => {
    await say(ann, "teh kettle is on");
    await sees(bob, "teh kettle");
    await ann.waitForFunction(() => !document.querySelector(".pending"));
    await ann.press("#box", "ArrowUp");
    await ann.fill(".editor textarea", "the kettle is on");
    await ann.press(".editor textarea", "Enter");
    await sees(bob, "the kettle is on (edited)");
    const m = bob.locator("article", { hasText: "the kettle is on" }).last();
    await m.hover();
    await m.locator('[aria-label="Reply"]').click();
    await say(bob, "two sugars");
    await ann.locator(".quote", { hasText: "the kettle is on" }).waitFor();
    await ann.locator("article.ping", { hasText: "two sugars" }).waitFor();
    const r = ann.locator("article", { hasText: "two sugars" }).last();
    await r.hover();
    await r.locator(".tools .ib").first().click();
    await bob.locator(".react", { hasText: "1" }).first().click();
    await ann.locator(".react", { hasText: "2" }).first().waitFor();
    await say(bob, "oops wrong window");
    await sees(ann, "oops wrong window");
    await bob.locator("article", { hasText: "oops wrong window" }).last().click({ button: "right" });
    await bob.click(".menu >> text=Delete");
    await bob.click("dialog >> text=Delete >> nth=-1");
    await ann.locator("text=oops wrong window").waitFor({ state: "detached" });
  });

  await step("pictures, and a 40 MB file that would need Nitro", async () => {
    await ann.setInputFiles("#file", { name: "sunset.png", mimeType: "image/png", buffer: sunset });
    await say(ann, "from the roof last night");
    await bob.waitForFunction(() => [...document.querySelectorAll("#list .pic img")].some((i) => i.naturalWidth === 900));
    const big = Buffer.alloc(40 * 1024 * 1024, 7);
    await bob.setInputFiles("#file", { name: "kiln-timelapse.zip", mimeType: "application/zip", buffer: big });
    await bob.press("#box", "Enter");
    const link = ann.locator(".file a", { hasText: "kiln-timelapse.zip" });
    await link.waitFor({ timeout: 30_000 });
    const got = await ann.evaluate(async (u) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, new Uint8Array(b).every((x) => x === 7)]; }, await link.getAttribute("href"));
    assert.deepEqual(got, [big.length, true]);
  });

  await step("custom emoji from this server works in a DM", async () => {
    await ann.click(".server");
    await ann.click(".menu >> text=Server settings");
    await ann.click(".sheet nav >> text=Emoji");
    const [pick] = await Promise.all([ann.waitForEvent("filechooser"), ann.click("text=Add files")]);
    await pick.setFiles({ name: "blob.png", mimeType: "image/png", buffer: blob });
    await ann.locator(".item", { hasText: ":blob:" }).waitFor();
    await shot(ann, "05-server-emoji");
    await ann.click(".shut-sheet");
    await ann.locator("#members .person", { hasText: "Bob" }).click();
    await shot(ann, "06-profile");
    await ann.click(".card >> text=Message");
    await ann.locator("#top h1", { hasText: "Bob" }).waitFor();
    await say(ann, "look what I made :blob:");
    await bob.locator('#rail .jack[data-g="dm"] .badge', { hasText: "1" }).waitFor();
    await bob.click('#rail .jack[data-g="dm"]');
    await bob.waitForFunction(() => document.querySelector("#list .emoji")?.naturalWidth === 64);
    await bob.locator("#rail .badge").waitFor({ state: "detached" });
    await ann.click('#rail .jack:nth-of-type(2)');
  });

  await step("the emoji picker", async () => {
    await ann.click("#b-emoji");
    await ann.locator(".picker .em").first().waitFor();
    await shot(ann, "07-picker");
    await ann.fill(".picker input", "wave");
    await ann.press(".picker input", "Enter");
    assert.match(await ann.inputValue("#box"), /👋|🌊/);
    await ann.fill("#box", "");
  });

  await step("profiles: colours and themes", async () => {
    await ann.click('#me [aria-label="Settings"]');
    await ann.fill('.sheet [name="status"]', "Firing the kiln");
    await ann.locator('[aria-label="First colour"]').fill("#ff9d5c");
    await ann.locator('[aria-label="Second colour"]').fill("#e86a8a");
    await ann.click(".sheet >> text=Save");
    await ann.locator(".toast", { hasText: "Saved" }).waitFor();
    assert.ok(await ann.evaluate(() => { const t = document.querySelector(".toast"), r = t.getBoundingClientRect(); return t.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "the toast is on top of the dialog");
    await bob.click('#rail .jack:nth-of-type(2)');
    await bob.locator("#members .who", { hasText: "Firing the kiln" }).waitFor();
    await shot(ann, "08-profile-settings");
    for (const [tab, name] of [["Look", "09-look"], ["Voice and video", "10-voice"], ["Notifications", "11-notices"], ["Account", "12-account"]]) { await ann.click(`.sheet nav >> text=${tab}`); await shot(ann, name); }
    await ann.click(".shut-sheet");
  });

  await step("new channels, and one only mods can see", async () => {
    for (const [name, extra] of [["glazes", {}], ["mod-notes", { private: true }]]) {
      await ann.click(".server");
      await ann.click(".menu >> text=New channel");
      await ann.fill('dialog [name="name"]', name);
      await ann.fill('dialog [name="category"]', "Workshop");
      if (extra.private) await ann.check('dialog [name="private"]');
      await ann.click("dialog >> text=Create");
      await ann.locator(".channel", { hasText: name }).waitFor();
    }
    await bob.locator(".channel", { hasText: "glazes" }).waitFor();
    assert.equal(await bob.locator(".channel", { hasText: "mod-notes" }).count(), 0);
    await ann.locator(".channel", { hasText: "glazes" }).click();
    await say(ann, "Test tiles are out of the kiln");
    await bob.locator(".channel.hot", { hasText: "glazes" }).waitFor();
    await ann.locator(".channel", { hasText: "general" }).click();
    await shot(ann, "13-chat");
  });

  await step("search and jump", async () => {
    await ann.click('[aria-label="Search (Ctrl+F)"]');
    await ann.fill("#panel input", "sugars");
    await ann.locator(".hit", { hasText: "two sugars" }).waitFor();
    await shot(ann, "14-search");
    await ann.locator(".hit").hover();
    await ann.click(".hit >> text=Jump");
    await ann.locator("article.flash", { hasText: "two sugars" }).waitFor();
    await ann.click('#panel [aria-label="Close"]');
  });

  // waitForFunction counts a promise as "true", so anything async is polled from out here instead.
  const until = async (p, fn, arg, ms = 20_000) => { for (const end = Date.now() + ms; ;) { if (await p.evaluate(fn, arg)) return; if (Date.now() > end) throw new Error("gave up waiting. " + JSON.stringify(await p.evaluate(async () => { const { V } = await import("/js/voice.js"), { S } = await import("/js/state.js"); return { me: S.me, sid: V.sid, state: V.state, voice: S.voice, peers: [...V.peers].map(([u, x]) => [u, x.sid, x.pc.connectionState, x.pc.signalingState, x.pc.iceConnectionState, x.making]) }; }))); await p.waitForTimeout(250); } };
  const peers = (p, n) => until(p, async (want) => (await import("/js/voice.js")).V.peers.size === want, n);
  const flowing = (p, what) => until(p, async (kind) => {
    const { V } = await import("/js/voice.js");
    for (const peer of V.peers.values()) {
      if (peer.pc.connectionState !== "connected") return false;
      let n = 0;
      (await peer.pc.getStats()).forEach((r) => { if (r.type === "inbound-rtp" && r.kind === kind) n += r.packetsReceived; });
      if (n < 5) return false;
    }
    return V.peers.size > 0;
  }, what);

  await step("a voice call connects and sound arrives both ways", async () => {
    for (const p of [ann, bob]) { await p.locator(".channel", { hasText: "Hangout" }).click(); await p.click("#call-bar >> text=Join"); }
    await Promise.all([flowing(ann, "audio"), flowing(bob, "audio")]);
    await bob.locator(".tile.talking").first().waitFor();          // Chrome's fake microphone beeps
    await ann.click('#call-bar [aria-label="Mute"]');
    await bob.locator(".tile .ic-mic").waitFor();
    await ann.click('#call-bar [aria-label="Unmute"]');
  });

  await step("cameras", async () => {
    await ann.click('[aria-label="Turn camera on"]');
    await bob.waitForFunction(() => [...document.querySelectorAll(".tile.person video")].some((v) => v.videoWidth > 100 && v.currentTime > 0.2), null, { timeout: 15_000 });
    await shot(bob, "15-call");
  });

  await step("screen share reaches only people who press Watch", async () => {
    await ann.click('[aria-label="Share your screen"]');
    await bob.locator(".tile.screen >> text=Watch").waitFor();
    await bob.waitForTimeout(400);
    assert.equal(await ann.evaluate(async () => { const { V } = await import("/js/voice.js"); return [...V.peers.values()][0].senders.has("screen"); }), false);
    await bob.click(".tile.screen >> text=Watch");
    await bob.waitForFunction(() => { const v = document.querySelector(".tile.screen video"); return v?.videoWidth > 100 && v.currentTime > 0.2; }, null, { timeout: 15_000 });
    await shot(bob, "16-screen");
    await ann.click('[aria-label="Stop sharing"]');
    await bob.locator(".tile.screen").waitFor({ state: "detached" });
  });

  await step("a third person joins the call", async () => {
    cat = await person("cat", { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
    await cat.goto(invite);
    await cat.fill('[name="name"]', "Cat");
    await cat.fill('[name="username"]', "cat");
    await cat.fill('[name="password"]', "password1");
    await shot(cat, "17-phone-join");
    await cat.click("text=Join The Shed");
    await ready(cat);
    await cat.locator("#talk:not([hidden])").waitFor();
    await shot(cat, "18-phone-chat");
    await cat.click('#top [aria-label="People"]');
    await cat.locator("#members .person", { hasText: "Bob" }).waitFor();
    await cat.click('#top [aria-label="People"]');
    await cat.locator("#members").waitFor({ state: "hidden" });
    await cat.click('#top [aria-label="Channels"]');
    await cat.locator(".nav-open").waitFor();
    await shot(cat, "19-phone-nav");
    await cat.locator(".channel", { hasText: "Hangout" }).click();
    await cat.click("#call-bar >> text=Join");
    await peers(cat, 2);
    await Promise.all([flowing(cat, "audio"), flowing(ann, "audio"), flowing(bob, "audio")]);
    await shot(cat, "20-phone-call");
  });

  await step("the server restarts: everyone comes back, and so does the call", async () => {
    await app.close();
    await ann.locator("#offline:not([hidden])").waitFor();
    app = createApp({ dir, env: { SLOPCORD_MIN_FREE_GB: "0" }, log: (e) => console.error("SERVER", e) });
    await listen(port);
    for (const p of [ann, bob, cat]) await p.locator("#offline").waitFor({ state: "hidden", timeout: 20_000 });
    for (const p of [ann, bob, cat]) await peers(p, 2);
    await Promise.all([flowing(ann, "audio"), flowing(bob, "audio"), flowing(cat, "audio")]);
    await say(ann, "still here?");
    await sees(bob, "still here?");
  });

  await step("leaving, and closing the tab", async () => {
    await ann.click('#call-bar [aria-label="Leave the call"]');
    await cat.close();
    await bob.waitForFunction(() => document.querySelectorAll(".tile").length === 1);
  });

  await step("long history keeps your place while it loads", async () => {
    const ch = app.ctx.db.get("SELECT id FROM channels WHERE name = 'glazes'").id, me = app.ctx.db.get("SELECT id FROM users WHERE username = 'ann'").id;
    for (let i = 0; i < 200; i++) app.ctx.db.run("INSERT INTO messages (channel, author, body, at) VALUES (?,?,?,?)", ch, me, `Tile number ${i}`, Date.now() - (200 - i) * 60_000);
    await ann.reload();
    await ready(ann);
    await ann.locator(".channel", { hasText: "glazes" }).click();
    await sees(ann, "Tile number 199");
    for (let i = 0; i < 12; i++) { await ann.evaluate(() => { document.querySelector("#scroll").scrollTop = 0; }); await ann.waitForTimeout(120); }
    await ann.locator(".start").waitFor();
    assert.equal(await ann.locator("#list article").count(), 201);
  });

  await step("every theme is readable", async () => {
    await ann.locator(".channel", { hasText: "general" }).click();
    for (const t of ["rack", "deep", "cherry", "violet", "black", "peach", "patchbay"]) {
      const worst = await ann.evaluate(async (theme) => {
        (await import("/js/look.js")).setLook({ theme });
        const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
        const lum = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const [r, g, b] = [...cx.getImageData(0, 0, 1, 1).data].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const s = getComputedStyle(document.documentElement), v = (n) => lum(s.getPropertyValue(n)), con = (a, b) => (Math.max(v(a), v(b)) + 0.05) / (Math.min(v(a), v(b)) + 0.05);
        return Math.min(...["--main", "--side", "--lift", "--well"].flatMap((bg) => [con("--ink", bg), con("--dim", bg)]), con("--on-cord", "--cord"));
      }, t);
      assert.ok(worst >= 4.5, `${t}: worst contrast ${worst.toFixed(2)}`);
      await shot(ann, `21-theme-${t}`);
    }
  });

  await step("sign out, sign back in", async () => {
    await ann.click('#me [aria-label="Settings"]');
    await ann.click(".sheet nav >> text=Account");
    await ann.click("dialog >> text=Sign out");
    await ann.locator("h1", { hasText: "Sign in" }).waitFor();
    await ann.fill('[name="username"]', "ann");
    await ann.fill('[name="password"]', "correct horse");
    await ann.click("button >> text=Sign in");
    await ready(ann);
  });

  await step("no errors in anyone's console", async () => assert.deepEqual(errors, []));
} catch { /* already reported */ } finally {
  if (process.exitCode && errors.length) console.log(errors.join("\n"));
  await browser.close();
  await app.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

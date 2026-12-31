// node opening-night/tools/play.mjs [port] [shots folder]   plays every line in Chrome, both sides, and tries the controls.
// Needs the dev server: PORT=3177 node tools/dev.mjs
import { chromium } from "playwright-core";
const port = process.argv[2] || 3177, shots = process.argv[3], url = `http://localhost:${port}/opening-night/`;
const b = await chromium.launch({ channel: "chrome", headless: true }), errors = [];
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", m); };
const page = async (w, h) => { const p = await (await b.newContext({ reducedMotion: "no-preference", viewport: { width: w, height: h } })).newPage(); p.setDefaultTimeout(8000); p.on("pageerror", (e) => errors.push(e.message)); return p; };
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const drag = async (p, m, side) => {
  const c = await p.locator("#board").boundingBox(), z = c.width / 8, at = (s) => { const q = side === "w" ? s : 63 - s; return [c.x + ((q & 7) + .5) * z, c.y + ((q >> 3) + .5) * z]; };
  await p.mouse.move(...at(m.from)); await p.mouse.down(); await p.mouse.move(...at(m.to), { steps: 4 }); await p.mouse.up();
};
const want = (p) => p.evaluate(() => { const t = __on.t, x = t.o.lines[t.i].plies[t.ply]; return x && { ...x.move, san: x.san }; });

const p = await page(1440, 900);
await p.goto(url); await p.waitForSelector(".tile"); await shot(p, "library");
ok(await p.locator(".tile").count() === await p.evaluate(() => __on.OPENINGS.length), "every opening has a tile");
await p.click('#cats [data-cat="trap"]'); ok(await p.locator(".tile").count() === 2, "category filter");
await p.click('#cats [data-cat=""]'); await p.fill("#find", "grunfeld"); ok(await p.locator(".tile").count() === 1, "search ignores accents"); await p.fill("#find", "");
await p.click('#sides [data-side="b"]'); ok(await p.locator('.tile .who.w').count() === 0, "side filter"); await p.click('#sides [data-side=""]');

await p.goto(url + "#/italian"); await p.waitForFunction(() => __on.t); await p.waitForTimeout(300); await shot(p, "learn");
await drag(p, await want(p), "w"); ok(await p.evaluate(() => __on.t.ply === 1), "drag a move");
await p.waitForFunction(() => __on.t.ply === 2);
const m2 = await want(p); await p.click(`[data-sq="${m2.from}"]`); await p.waitForTimeout(100); await shot(p, "picked"); await p.click(`[data-sq="${m2.to}"]`);
ok(await p.evaluate(() => __on.t.ply === 3), "click a move");
await p.waitForFunction(() => __on.t.ply === 4);
const m3 = await want(p); await p.focus(`[data-sq="${m3.from}"]`); await p.keyboard.press("Enter"); await p.focus(`[data-sq="${m3.to}"]`); await p.keyboard.press("Enter");
ok(await p.evaluate(() => __on.t.ply === 5), "keyboard move");
await p.waitForFunction(() => __on.t.ply === 6);
await p.click('#moves [data-k="2"]'); ok(await p.evaluate(() => __on.t.peek === 2), "look back"); await p.click('[data-act="resume"]');
ok(await p.evaluate(() => __on.t.peek === null && __on.t.ply === 6), "and return");

await p.goto(url + "#/italian/giuoco-pianissimo/drill"); await p.waitForFunction(() => __on.t.mode === "drill");
await drag(p, { from: 51, to: 35 }, "w"); ok(await p.locator(".say.wrong").count() === 1, "wrong move is refused"); await shot(p, "wrong");
await p.click('[data-act="hint"]'); await p.click('[data-act="hint"]'); await shot(p, "hint");
await p.evaluate(() => { while (!__on.t.over) { __on.right(); __on.flush(); } });
ok(await p.evaluate(() => /slips/.test(document.querySelector("#coach").textContent) && __on.save.cards["italian/giuoco-pianissimo/w"].box === 1), "slips keep the line on the list");
// a move from a sister line is not counted as a mistake
await p.goto(url + "#/scotch/classical/drill"); await p.waitForFunction(() => __on.t.o.id === "scotch");
await p.goto(url + "#/italian/two-knights-quiet-line/drill"); await p.waitForFunction(() => __on.t.o.id === "italian");
await p.evaluate(() => { while (__on.t.ply < 6) { __on.right(); __on.flush(); } }); await drag(p, { from: 21, to: 6 }, "w");
ok(await p.evaluate(() => { document.querySelector('[data-sq="45"]'); return __on.t.misses === 0; }), "nothing counted yet");
await p.evaluate(() => { const l = __on.t.o.lines.find((x) => x.slug === "two-knights-4-ng5").plies[6]; __on.board.onMove(l.move); });
ok(await p.evaluate(() => __on.t.misses === 0 && !!document.querySelector(".say.book")), "sister line is named, not marked wrong");

// every line, both sides, clean
const n = await p.evaluate(async () => {
  let n = 0; const out = [], wait = () => new Promise((r) => setTimeout(r, 0));
  for (const raw of __on.OPENINGS) for (const l of __on.load(raw.id).lines) {
    location.hash = `#/${raw.id}/${l.slug}/drill`; await wait(); await wait();
    for (let s = 0; s < (raw.fixed ? 1 : 2); s++) {
      if (s) document.querySelector("#swap").click();
      __on.flush(); let guard = 0;
      while (!__on.t.over && guard++ < 60) { __on.right(); __on.flush(); }
      const shown = [...__on.board.men].every(([sq, el]) => el.dataset.p === l.plies.at(-1).after.board[sq]);
      if (!__on.t.over || __on.t.misses || __on.t.o.lines[__on.t.i].slug !== l.slug || !shown) out.push(`${raw.id}/${l.slug}`); else n++;
      if (s) document.querySelector("#swap").click();
    }
  }
  return { n, out };
});
ok(!n.out.length, `${n.n} drills played to the end ${n.out.join(" ")}`); await p.waitForTimeout(300); await shot(p, "done");
// promotion chooser, by hand
await p.goto(url + "#/albin/lasker-trap/drill"); await p.waitForFunction(() => __on.t.o.id === "albin");
await p.evaluate(() => { __on.flush(); while (__on.t.o.lines[1].plies[__on.t.ply].san !== "fxg1=N+") { __on.right(); __on.flush(); } });
await p.waitForTimeout(300); await drag(p, await want(p), "b"); await shot(p, "promo"); await p.click('.promo [aria-label="knight"]');
ok(await p.evaluate(() => __on.t.misses === 0 && __on.t.o.lines[1].plies[__on.t.ply - 1].san === "fxg1=N+"), "promote to a knight");
// surprise, review after time passes, reload keeps progress
await p.goto(url + "#/caro-kann/classical/mix"); await p.waitForFunction(() => __on.t.mode === "mix");
await p.evaluate(() => { __on.flush(); while (!__on.t.over) { __on.right(); __on.flush(); } }); ok(await p.locator('[data-act="mix"]').count() === 1, "surprise mode");
await p.evaluate(() => { const k = "opening-night-v1", s = JSON.parse(localStorage[k]); let i = 0; for (const c of Object.values(s.cards)) c.due = i++ < 2 ? 1 : Date.now() + 1e9; localStorage[k] = JSON.stringify(s); });
await p.goto(url); await p.reload(); ok(/Review 2 lines/.test(await p.textContent("#today")), "due lines on the front page"); await shot(p, "return");
await p.click("#today .go");
for (let i = 0; i < 2; i++) { await p.waitForFunction(() => __on.t?.mode === "drill" && !__on.t.over); await p.evaluate(() => { __on.flush(); while (!__on.t.over) { __on.right(); __on.flush(); } }); if (!i) await p.click('[data-act="queue"]'); }
ok(/Reviews done/.test(await p.textContent("#actions")), "review queue empties");

const q = await page(390, 844);
await q.goto(url); await q.waitForSelector(".tile"); await shot(q, "m-library");
ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "phone: no sideways scroll (library)");
await q.goto(url + "#/caro-kann"); await q.waitForFunction(() => __on.t?.ply === 1); await q.waitForTimeout(300); await shot(q, "m-learn");
ok(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "phone: no sideways scroll (trainer)");
ok(!errors.length, `no page errors ${errors.join(" | ")}`);
await b.close(); process.exitCode = bad ? 1 : 0;

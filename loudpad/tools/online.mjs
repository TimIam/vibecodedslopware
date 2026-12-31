// node loudpad/tools/online.mjs 3419 : reads two sentences with a real online Microsoft voice. Hidden Edge doesn't list
// those, so this opens a real window off the screen, muted, for a few seconds.
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "msedge", headless: false, ignoreDefaultArgs: ["--disable-component-extensions-with-background-pages", "--disable-extensions", "--disable-background-networking", "--disable-default-apps", "--disable-component-update"], args: ["--mute-audio", "--window-position=-3000,0", "--window-size=900,600"] });
const page = await b.newPage(); page.setDefaultTimeout(20000);
await page.goto(`http://localhost:${process.argv[2] || 3419}/loudpad/?app`); await page.waitForFunction(() => window.__lp);
await page.waitForFunction(() => speechSynthesis.getVoices().some((v) => !v.localService), null, { timeout: 10000 }).catch(() => {});
console.log(await page.evaluate(() => ({ total: speechSynthesis.getVoices().length, chosen: __lp.reader.voice?.name, groups: [...document.querySelectorAll("#voice optgroup")].map((g) => `${g.label}: ${g.children.length}, first ${g.children[0].label}`) })));
await page.evaluate(() => { window.words = 0; const p = __lp.reader.on.place; __lp.reader.on.place = (s, w) => { if (w) words++; p(s, w); }; __lp.cur.el.value = "This is a short test. It has two sentences."; });
await page.click("#read"); await page.waitForTimeout(1500); await page.click("#read"); await page.click("#read");
await page.waitForFunction(() => __lp.reader.state !== "reading");
console.log(await page.evaluate(() => ({ state: __lp.reader.state, words, note: document.querySelector("#note:not([hidden]) span")?.textContent })));
await b.close();

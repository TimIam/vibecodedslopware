// Renders busts/<id>/thumb.webp for the standings, through the page's own marble and light.
//   node lincoln-test/tools/thumbs.mjs [id ...] [--sheet out.png]     (all busts without ids; needs Chrome or Edge)
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const game = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), root = path.resolve(game, "..");
const args = process.argv.slice(2), at = args.indexOf("--sheet"), sheet = at < 0 ? null : path.resolve(args.splice(at, 2)[1]);
const all = JSON.parse(fs.readFileSync(path.join(game, "entries.json"), "utf8")), list = args.length ? all.filter((e) => args.includes(e.id)) : all;
const PORT = "3178", dev = spawn(process.execPath, ["tools/dev.mjs"], { cwd: root, env: { ...process.env, PORT, LINCOLN_DEV: "1" }, stdio: "ignore" });
let browser;
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/lincoln-test/entries.json`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=d3d11"] }).catch(() => chromium.launch({ channel: "msedge" }));
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.goto(`http://localhost:${PORT}/lincoln-test/`);
  await page.waitForFunction(() => window.__lt);
  const shots = [];
  for (const e of list) {
    const one = (w, h, a, zoom, type) => page.evaluate(async ([e, w, h, a, zoom, type]) => {
      if (!window.__s) { const c = document.createElement("canvas"); c.style.cssText = "position:fixed;left:0;top:0;z-index:999"; document.body.append(c); window.__s = [c, new __lt.V.Viewer(c, 1)]; }
      const [c, v] = window.__s; c.style.width = w + "px"; c.style.height = h + "px"; v.size();
      v.set(0, await __lt.V.load(e)); v.sign(Math.abs(a) > 2); v.zoom = zoom; v.draw(a);
      return c.toDataURL(type, 0.86);
    }, [e, w, h, a, zoom, type]);
    fs.writeFileSync(path.join(game, "busts", e.id, "thumb.webp"), Buffer.from((await one(336, 384, -0.38, 1.04, "image/webp")).split(",")[1], "base64"));
    if (sheet) for (const a of [0, -0.6, -1.571, 3.14159]) shots.push([a === 0 ? e.model : "", await one(300, 360, a, 1, "image/png")]);
    console.log(e.id);
  }
  if (sheet) {
    await page.setViewportSize({ width: 1840, height: 800 });
    await page.setContent(`<body style="margin:0;background:#64271f;color:#fff;font:20px sans-serif;display:grid;grid-template-columns:repeat(8,230px)">${shots.map(([t, d]) => `<div style="position:relative"><img src="${d}" width=230><b style="position:absolute;left:6px;top:2px">${t}</b></div>`).join("")}`);
    await page.screenshot({ path: sheet, fullPage: true });
  }
} finally { await browser?.close(); dev.kill(); }

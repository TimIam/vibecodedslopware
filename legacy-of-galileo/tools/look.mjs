// Photograph one model on black: node tools/look.mjs <module> <exportFn> <outPrefix> [ground] [az,el,zoom,dy,legs ...]
// angles in degrees, zoom 1 = whole model fits, dy = look-at offset in model radii, legs 0..1. Writes <outPrefix>-0.png, -1.png ...
import { chromium } from "playwright-core"; import { serve, CHROME } from "./serve.mjs";
const [m, f, out, ...rest] = process.argv.slice(2), ground = rest.includes("ground"), views = rest.filter((v) => v !== "ground"); if (!views.length) views.push("35,15,1", "215,-10,1", "90,5,1", "35,20,2.6");
const s = await serve(), b = await chromium.launch(CHROME), p = await b.newPage({ viewport: { width: 1100, height: 900 } }); p.on("pageerror", (e) => console.log("ERROR", e.message)); p.on("console", (c) => /error|warn/.test(c.type()) && !/GPU stall|favicon|404/.test(c.text()) && console.log(c.text().slice(0, 500)));
await p.goto(`${s.origin}/legacy-of-galileo/tools/look.html?m=${m}&f=${f}${ground ? "&ground" : ""}`); await p.waitForFunction(() => window.ready, null, { timeout: 30000 });
for (const [i, v] of views.entries()) { const [az, el, z, dy, legs] = v.split(",").map(Number); console.log(JSON.stringify(await p.evaluate((a) => look(...a), [az * Math.PI / 180, el * Math.PI / 180, z || 1, dy || 0, Number.isFinite(legs) ? legs : null]))); await p.screenshot({ path: `${out}-${i}.png` }); }
await b.close(); s.close();

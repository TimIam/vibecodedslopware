// Copies a built "Forge the World" into forge-the-world/. The game is AUGUSTE_TTV's; its source is not kept here.
//   git clone https://github.com/deelijahauguste26-star/Forge-the-World && python3 Forge-the-World/build.py
//   node tools/forge-the-world.mjs <path to that clone>
// Writes game.js and game.css as built, and the font licences. index.html is ours and is left alone.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const from = process.argv[2], to = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "forge-the-world");
if (!from) { console.error("Usage: node tools/forge-the-world.mjs <Forge-the-World clone, already built>"); process.exit(1); }
const html = fs.readFileSync(path.join(from, "out", "Forge the World.html"), "utf8").replace(/\r\n/g, "\n"); // building on Windows adds them
const cut = (a, b, last) => { const i = html.indexOf(a), j = last ? html.lastIndexOf(b) : html.indexOf(b); if (i < 0 || j < i) throw new Error(`The build no longer has ${a}`); return html.slice(i + a.length, j); };
fs.writeFileSync(path.join(to, "game.css"), cut("<style>", "</style>"));
fs.writeFileSync(path.join(to, "game.js"), cut("<script>", "</script>", true));
const fonts = path.join(from, "src", "fonts");
fs.mkdirSync(path.join(to, "licenses"), { recursive: true });
for (const f of fs.readdirSync(fonts).filter((f) => f.startsWith("OFL-"))) fs.copyFileSync(path.join(fonts, f), path.join(to, "licenses", f));
fs.copyFileSync(path.join(from, "DISCLOSURES.md"), path.join(to, "licenses", "DISCLOSURES.md"));

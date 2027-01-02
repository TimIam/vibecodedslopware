// Rebuilds public/emoji.json: [[group, [[emoji, shortcode, search words], ...]], ...]
//   npm i --no-save unicode-emoji-json emojilib && node tools/emoji.mjs      (both MIT)
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(process.env.EMOJI_FROM || import.meta.url);
const groups = require("unicode-emoji-json/data-by-group.json"), lib = require("emojilib");
const words = lib.lib ? (e) => lib.lib[e]?.keywords || [] : (e) => (lib.default || lib)[e] || [];
const out = groups.map((g) => [g.name, g.emojis.filter((e) => Number(e.emoji_version) <= 15.1).map((e) => [e.emoji, e.slug, words(e.emoji).slice(0, 6).join(" ").replace(/_/g, " ")])]);
fs.writeFileSync(new URL("../public/emoji.json", import.meta.url), JSON.stringify(out));
console.log(out.map(([n, l]) => `${n}: ${l.length}`).join("\n"));

// Search-engine and link-preview tags for vibecodedslopware.com: node tools/seo.mjs
//
// Reads the cards on index.html (the public list of projects) and, for the home page and every card's page:
//   * writes a block between <!-- seo --> and <!-- /seo --> before </head>: canonical link, Open Graph and
//     Twitter tags, a share image and schema.org JSON-LD. Tags a page already sets outside the block win, so a
//     game can still hand-write its own og:title or og:image.
//   * draws a 1200x630 share card per page into og/<slug>.png (only when the card's text changed; og/cards.json
//     remembers what each was drawn from). Needs Chrome or Edge; without one, existing images are kept.
// Then writes sitemap.xml (lastmod = the folder's newest commit) and the Sitemap line of robots.txt.
// tools/versions.mjs runs this at the end, so a new card gets its tags with the usual version step.
// --no-images skips drawing.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = "https://vibecodedslopware.com";
const SITE = "Vibe Coded Slopware";
const SAME_AS = [
  "https://www.youtube.com/@vibecodedslopware",
  "https://store.steampowered.com/developer/vibecodedslopware",
  "https://github.com/TimIam/vibecodedslopware",
];
const GAME_CATS = new Set(["games", "action", "multiplayer", "reverse", "sim", "strategy", "adventure", "puzzle", "idle", "album", "demo"]);

const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const text = (html) => unesc(html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
const clip = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n - 1)).replace(/[,;:.\s]+$/, "") + "…");
const git = (...a) => { try { return execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim(); } catch { return ""; } };

// --- the cards
const home = read("index.html");
const cards = [...home.matchAll(/<a class="card(?: [^"]*)?"([^>]*)>([\s\S]*?)<\/a>/g)].flatMap(([, attrs, body]) => {
  const slug = attrs.match(/href="\/([^/"]+)\/"/)?.[1];
  if (!slug || !fs.existsSync(path.join(root, slug, "index.html"))) return [];
  const cats = (attrs.match(/data-cats="([^"]*)"/)?.[1] || "").split(/\s+/).filter(Boolean);
  return [{
    slug, cats,
    name: text(body.match(/<h2>([\s\S]*?)<\/h2>/)?.[1] || slug),
    blurb: text(body.match(/<p>([\s\S]*?)<\/p>/)?.[1] || ""),
    tag: text(body.match(/<span class="tag">([\s\S]*?)<\/span>/)?.[1] || ""),
    icon: body.match(/<div class="icon">([\s\S]*?)<\/div>/)?.[1].trim() || "",
  }];
});

// --- head helpers
const headOf = (html) => html.slice(0, html.search(/<\/head>/i));
// Inserted as "<!-- seo -->…<!-- /seo -->\n" right before </head>, so taking it out gives back the page as it was.
const withoutBlock = (html) => html.replace(/<!-- seo -->[\s\S]*?<!-- \/seo -->\n/, "");
const metaContent = (head, attr, key) => {
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const a = {};
    for (const [, k, , v] of tag.matchAll(/([\w:-]+)\s*=\s*(["'])([\s\S]*?)\2/g)) a[k.toLowerCase()] = v;
    if ((a[attr] || "").toLowerCase() === key.toLowerCase() && "content" in a) return a.content;
  }
};
const has = (head, re) => re.test(head);

function block(head, p) {
  const out = [];
  const m = (attr, key, val) => { if (val && metaContent(head, attr, key) === undefined) out.push(`<meta ${attr}="${key}" content="${esc(val)}">`); };
  if (!has(head, /<link[^>]*rel=["']canonical["']/i)) out.push(`<link rel="canonical" href="${p.url}">`);
  m("name", "description", p.description);
  m("property", "og:type", "website");
  m("property", "og:site_name", SITE);
  m("property", "og:url", p.url);
  m("property", "og:title", p.title);
  m("property", "og:description", p.description);
  const ownImage = metaContent(head, "property", "og:image") !== undefined;
  if (!ownImage && p.image) {
    out.push(`<meta property="og:image" content="${p.image}">`, `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`, `<meta property="og:image:alt" content="${esc(p.imageAlt)}">`);
  }
  m("name", "twitter:card", ownImage || p.image ? "summary_large_image" : "summary");
  if (p.jsonld && !has(head, /application\/ld\+json/i)) {
    out.push(`<script type="application/ld+json">${JSON.stringify(p.jsonld).replace(/</g, "\\u003c")}</script>`);
  }
  return out.length ? `<!-- seo -->\n${out.join("\n")}\n<!-- /seo -->\n` : "";
}

function writePage(file, p) {
  const before = read(file);
  const clean = withoutBlock(before);
  const b = block(headOf(clean), p);
  const after = b ? clean.replace(/<\/head>/i, `${b}</head>`) : clean;
  if (after !== before) fs.writeFileSync(path.join(root, file), after);
  return after !== before;
}

const publisher = { "@type": "Organization", name: SITE, url: `${ORIGIN}/`, sameAs: SAME_AS };
const imageFor = (slug) => `${ORIGIN}/og/${slug}.png`;
let changed = 0;

// --- game and toy pages
for (const c of cards) {
  const file = `${c.slug}/index.html`;
  const head = headOf(withoutBlock(read(file)));
  const title = metaContent(head, "property", "og:title") ?? unesc(head.match(/<title>([^<]*)<\/title>/i)?.[1] || c.name).replace(/\s*[·|—-]\s*Vibe Coded Slopware$/i, "");
  const description = unesc(metaContent(head, "name", "description") ?? clip(c.blurb, 300));
  const url = `${ORIGIN}/${c.slug}/`;
  const isGame = c.cats.some((k) => GAME_CATS.has(k));
  const jsonld = {
    "@context": "https://schema.org",
    "@type": isGame ? "VideoGame" : "WebApplication",
    name: c.name, url, description, image: imageFor(c.slug),
    applicationCategory: isGame ? "Game" : "EntertainmentApplication",
    operatingSystem: "Any (web browser)",
    ...(isGame ? { gamePlatform: "Web browser", genre: c.tag || undefined } : {}),
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    author: publisher, publisher,
  };
  if (writePage(file, { url, title, description, image: imageFor(c.slug), imageAlt: `${c.name}: ${c.tag || "on " + SITE}`, jsonld })) changed++;
}

// --- home page
{
  const homeDesc = unesc(metaContent(headOf(withoutBlock(home)), "name", "description") || "");
  const jsonld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebSite", "@id": `${ORIGIN}/#site`, name: SITE, url: `${ORIGIN}/`, description: homeDesc, publisher: { "@id": `${ORIGIN}/#org` } },
      { ...publisher, "@id": `${ORIGIN}/#org`, logo: `${ORIGIN}/og/home.png` },
      { "@type": "ItemList", name: `Projects on ${SITE}`, numberOfItems: cards.length,
        itemListElement: cards.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, url: `${ORIGIN}/${c.slug}/` })) },
    ],
  };
  if (writePage("index.html", { url: `${ORIGIN}/`, title: SITE, description: homeDesc, image: imageFor("home"),
    imageAlt: `${SITE}: ${cards.length} small, weird browser games and toys`, jsonld })) changed++;
}

// --- sitemap.xml and robots.txt
const lastmod = (dir) => git("log", "-1", "--format=%cs", "--", dir) || new Date().toISOString().slice(0, 10);
const urls = [{ loc: `${ORIGIN}/`, mod: lastmod("index.html"), pri: "1.0" },
  // The pages that are not projects, so they have no card.
  ...["the-arcade", "ai-training", "partners"].map((s) => ({ loc: `${ORIGIN}/${s}/`, mod: lastmod(s), pri: "0.9" })),
  ...cards.map((c) => ({ loc: `${ORIGIN}/${c.slug}/`, mod: lastmod(c.slug), pri: "0.8" }))];
fs.writeFileSync(path.join(root, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Generated by tools/seo.mjs. Don't edit by hand. -->\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${u.mod}</lastmod><priority>${u.pri}</priority></url>`).join("\n") + "\n</urlset>\n");
fs.writeFileSync(path.join(root, "robots.txt"), [
  "# vibecodedslopware.com. Generated by tools/seo.mjs.",
  "User-agent: *",
  "Disallow: /mockups/",
  "Disallow: /admin/",
  "Disallow: /api/",
  "# old versions of each game; the live page is the one to index",
  "Disallow: /v/",
  "",
  `Sitemap: ${ORIGIN}/sitemap.xml`,
  "",
].join("\n"));

// --- share images
async function drawImages() {
  const dir = path.join(root, "og");
  fs.mkdirSync(dir, { recursive: true });
  const memoFile = path.join(dir, "cards.json");
  const memo = fs.existsSync(memoFile) ? JSON.parse(fs.readFileSync(memoFile, "utf8")) : {};
  const items = [
    { slug: "home", name: SITE, blurb: "Small, weird, lovingly vibe-coded things. No warranty. Some assembly required.",
      tag: `${cards.length} browser games & toys`, icon: "🫠" },
    ...cards,
  ];
  const todo = items.filter((it) => {
    const h = crypto.createHash("sha1").update(JSON.stringify([it.name, it.blurb, it.tag, it.icon, 3])).digest("hex").slice(0, 12);
    it.hash = h;
    return memo[it.slug] !== h || !fs.existsSync(path.join(dir, `${it.slug}.png`));
  });
  if (!todo.length) return 0;
  let chromium;
  try { ({ chromium } = await import("playwright-core")); } catch { console.warn("seo: playwright-core missing, share images not drawn"); return 0; }
  const exe = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
  if (!exe) { console.warn("seo: no Chrome or Edge found, share images not drawn"); return 0; }
  const browser = await chromium.launch({ executablePath: exe });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const it of todo) {
    // Card icons are paths from the site root; inline them, since a page set with setContent can't load files.
    const icon = it.icon.replace(/src="\/?((?!https?:|data:)[^"]*)"/g, (all, p) => {
      const f = path.join(root, p);
      if (!fs.existsSync(f)) return all;
      const type = { ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" }[path.extname(f)] || "image/jpeg";
      return `src="data:${type};base64,${fs.readFileSync(f).toString("base64")}"`;
    });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#f4f0e6;color:#1f1d1a;font-family:"Segoe UI",system-ui,sans-serif;display:flex;flex-direction:column;padding:64px 72px 52px}
      .row{display:flex;gap:44px;align-items:center;flex:1}
      .icon{flex:none;width:200px;height:200px;border:2px solid #ddd5c4;border-radius:36px;background:#fffdf7;display:flex;align-items:center;justify-content:center;font-size:124px;line-height:1}
      .icon img{width:150px;height:150px;object-fit:contain;image-rendering:pixelated}
      h1{margin:0 0 14px;font-size:${it.name.length > 30 ? 60 : 74}px;line-height:1.02;letter-spacing:-1.5px}
      p{margin:0;color:#6b665c;font-size:29px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
      .foot{display:flex;justify-content:space-between;align-items:center;font-size:26px;color:#6b665c;border-top:2px solid #ddd5c4;padding-top:22px}
      .foot b{color:#3f7d4e;font-weight:700}.tag{border:2px solid #ddd5c4;border-radius:999px;padding:4px 18px}
    </style><div class="row"><div class="icon">${icon}</div><div><h1>${esc(it.name)}</h1><p>${esc(it.blurb)}</p></div></div>
    <div class="foot"><span><b>vibecodedslopware.com</b>${it.slug === "home" ? "" : "/" + esc(it.slug)}</span>${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ""}</div>`,
    { waitUntil: "load" });
    await page.screenshot({ path: path.join(dir, `${it.slug}.png`) });
    memo[it.slug] = it.hash;
  }
  await browser.close();
  for (const k of Object.keys(memo)) if (!items.some((it) => it.slug === k)) { delete memo[k]; fs.rmSync(path.join(dir, `${k}.png`), { force: true }); }
  fs.writeFileSync(memoFile, JSON.stringify(memo, null, 1) + "\n");
  return todo.length;
}

const drawn = process.argv.includes("--no-images") ? 0 : await drawImages();
console.log(`seo: ${cards.length} pages + home, ${changed} heads updated, ${urls.length} URLs in sitemap.xml, ${drawn} share images drawn`);

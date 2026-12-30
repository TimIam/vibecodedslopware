// Builds the home page's version history: node tools/versions.mjs
//
// Every commit that changes one game (commits touching three or more game
// folders at once, like the nav bar, don't count) is a version of it; the
// newest is what's live at /<slug>/. Older versions are served at
// /v/<slug>/<n>/. Only the files that differ from today's folder are written
// under v/; vercel.json rewrites every other /v/ path to the live file.
// CLOSED and TODAYS_ART below keep games with heavy art from filling v/ with copies.
//
// Writes v/, apps.js (what index.html reads) and vercel.json. Run it from a
// checkout with full history after committing the game, then commit the output.
// Prompts and tokens come from this machine's Claude Code transcripts
// (SESSIONS below); visits come from the live counter (api/visits.js).

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const gitBuf = (...args) => execFileSync("git", args, { cwd: root, maxBuffer: 1 << 30 });

// Claude Code sessions that built each game (session id prefixes). Sessions from
// Claude Code on the web leave no local transcript, so those games have none.
const SESSIONS = {
  "lincoln-test": ["85ef86ba"], "bling-of-the-damned": ["e7212dfd"], "toot-suite": ["0f2d5e38"], "gem-dandy": ["4326f2f2"], "gemstone-inspection": ["fa696958"], "voyager-golden-record": ["d19d40a2"], "a-kerch-too-far": ["6436cc7a"], "kerch-bridge": ["bc95ab15"],
  "legacy-of-galileo": ["befe29a1"], "wrath-of-the-turtle": ["8cfc5d45"], banhammer: ["ec7b8d72"],
  "hook-line-stranded": ["3d29e43a"],
  "snowbodys-safe": ["c3378b5e"], "flight-risk": ["29d85701"], dreidel: ["1dc9a723"],
  "strange-weather": ["40d990f6"], "desktop-bag": ["2f5533ad"], bonsai: ["8389367f"], psychic: ["64c77da6"],
  matrix: ["6c6dd5fe"], Claude3d: ["b2b708e7"], datacenter: ["af72bc54"], demolition: ["d4fc90b7"],
  "pour-decisions": ["d422c125"], timberline: ["a40b8edd"], "fell-swoop": ["9120001a"], "peel-out": ["a3cda84d"],
  craps: ["78700707"], "safe-water": ["00e37866"], "par-for-the-curse": ["47f422c5", "20edeecd"],
  "pit-crew": ["1aea2484"], "the-endgame-is-me": ["30bbe722"], "the-endgame-is-we": ["d105f633"], "projection-mayhem": ["9aea4264"],
  "binding-order": ["73ca41e4"], "hostile-fauna": ["f0033dac"], shop: ["18796b08"], "park-inspector": ["2108b4e3"],
  wasteland: ["4c2439ef"], antfarm: ["bb8a5495"], snowglobe: ["f7ab5567"], "dit-happens": ["4219778b"],
  arcade: ["81fba3dd"], "puck-around": ["71ed36ab"], reviewbomb: ["116b7a55"], "midnight-snack": ["2cb8b760"],
  "desert-chase": ["ace570ed"], "tree-planner": ["62fb7fd7"], ceasefire: ["de70cd6f"], voyeur: ["84412326"], "stay-with-me": ["afd934e0"], "toil-and-trouble": ["0ff39d01"], "augmented-treality": ["849be849"], "3030": ["4385f395"], "36-chambers": ["1cf92d28"], "american-idiot": ["ca53cfe9"], "american-idiot-rpg": ["80234abc"], "dead-air-opus56": ["4f28129b"], "the-endgame-is-me-soundtrack": ["03f06e53"], "the-endgame-is-3d": ["fefd8458", "b7c9e620", "87ab048c"],
};
// Built in the same session as another game: its prompts and tokens are counted there.
// Games whose folder was renamed: new name -> old name. History before the move is read from the old folder, and
// the old addresses redirect to the new ones.
const MOVED = { "the-endgame-is-me": "boss-hours", "wake-race": "waverace-vcs", "dead-air-opus56": "dead-air" };
// History shown from this date on. Orbital Bear 2.0 replaced every file of 1.x, so archiving the older
// versions would put about half a gigabyte of pictures and zips on the site; they are still in git.
const SINCE = { "orbital-bear": "2026-12-21T12:00:00-07:00" };
// Games whose history is no longer copied, each with the last commit that was: Aisle of the Damned changes big
// art files all day, and a copy of every older version came to 21 GB. The folders already under v/<slug>/ are
// left exactly as they are (never deleted or rewritten), and only they and the live game are listed.
// The Lincoln Test is 50 MB of busts and gets a commit for every one that is added.
const CLOSED = { "aisle-of-the-damned": "e51e67547a3fc1e91dc4979c7d008876028e4524", "lincoln-test": "9671f986577b85580ee97c4782b630e2691d166a" };
// Games whose older versions use today's copy of these files, so re-exporting every model doesn't copy all the
// old ones into every version. Copies already committed under v/ stay.
const TODAYS_ART = { "the-endgame-is-3d": /\.glb$/ };
const SHARED = { "bonsai-idle": "bonsai", terrarium: "snowglobe", rainwindow: "snowglobe", koipond: "snowglobe", aurora: "snowglobe" };

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const slugs = [...html.matchAll(/<a class="card(?: [^"]*)?"[^>]*href="\/([^/"]+)\/"/g)].map((m) => m[1]);
const topDirs = new Set(git("ls-tree", "-d", "--name-only", "HEAD").split("\n").filter(Boolean));
const notGames = new Set(["api", "lib", "tools", "v"]);

// --- transcripts: every prompt and assistant turn, by game, with timestamps
function transcriptEvents() {
  const base = path.join(os.homedir(), ".claude", "projects");
  const events = {};
  if (!fs.existsSync(base)) return events;
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith(".jsonl")) files.push(p);
    }
  })(base);
  const bySession = Object.entries(SESSIONS).flatMap(([slug, ids]) => ids.map((id) => [id, slug]));
  const seen = {};
  for (const f of files) {
    const rel = path.relative(base, f).split(path.sep);
    const sub = rel.length > 2; // <project>/<session>/subagents/...
    const sid = sub ? rel[1] : path.basename(f, ".jsonl");
    const slug = bySession.find(([id]) => sid.startsWith(id))?.[1];
    if (!slug) continue;
    const ev = (events[slug] ??= []);
    const s = (seen[slug] ??= { msg: new Set(), prompt: new Set() }); // forked sessions repeat history
    for (const line of fs.readFileSync(f, "utf8").split("\n")) {
      if (!line) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (!sub && j.type === "user" && !j.isMeta && !j.isSidechain && !j.isCompactSummary && j.message) {
        const c = j.message.content;
        const raw = typeof c === "string" ? c
          : Array.isArray(c) && c.every((x) => x.type !== "tool_result") ? c.filter((x) => x.type === "text").map((x) => x.text).join(" ") : null;
        // The desktop app prepends context blocks to a prompt; the prompt is what follows them.
        const text = raw && raw.replace(/^(\s*<system-reminder>[\s\S]*?<\/system-reminder>)+\s*/, "");
        const key = j.timestamp + (text || "").slice(0, 200);
        if (text && !/^\s*<(command|local-command|system|task-notification|side-sessions|ci-monitor)/.test(text)
          && !text.startsWith("[Request interrupted") && !text.startsWith("This session is being continued") && !s.prompt.has(key)) {
          s.prompt.add(key);
          ev.push({ t: Date.parse(j.timestamp), prompt: 1, tokens: 0 });
        }
      }
      if (j.type === "assistant" && j.message?.usage && !s.msg.has(j.message.id)) {
        s.msg.add(j.message.id);
        const u = j.message.usage; // cached re-reads aren't counted
        ev.push({ t: Date.parse(j.timestamp), prompt: 0, tokens: (u.input_tokens || 0) + (u.output_tokens || 0) + (u.cache_creation_input_tokens || 0) });
      }
    }
  }
  return events;
}

const events = transcriptEvents();
const treeOf = (rev, dir) => new Map(git("ls-tree", "-r", rev, "--", dir + "/").split("\n").filter(Boolean)
  .map((l) => { const [meta, p] = l.split("\t"); return [p, meta.split(" ")[2]]; }));

// A game's versions as of a commit, oldest first. Numbers count from 1 and are the folder names under v/.
const siteWide = new Map();
function isSiteWide(sha) {
  if (!siteWide.has(sha)) {
    const dirs = new Set(git("show", "--format=", "--name-only", sha).split("\n").filter(Boolean)
      .map((p) => p.split("/")[0]).filter((d) => (topDirs.has(d) || Object.values(MOVED).includes(d)) && !notGames.has(d)));
    siteWide.set(sha, dirs.size > 2);
  }
  return siteWide.get(sha);
}
// Claude's notes in a game folder are not part of the game: a commit that only edits them is not a version, and
// they are never copied under v/.
const NOTES = "CLAUDE.md";
// Routine commits that are not releases, by subject line: the Kerch Bridge record is updated every day (tools/kerch-daily.md).
const ROUTINE = { "kerch-bridge": /^Kerch Bridge daily record/, "gem-dandy": /^Version entry/ };
function releases(slug, rev) {
  const log = git("log", rev, "--no-merges", "--reverse", "--format=%H %aI %s", "--", slug + "/", ...(MOVED[slug] ? [MOVED[slug] + "/"] : []), `:(exclude)${slug}/${NOTES}`).split("\n").filter(Boolean);
  const versions = log.map((l, i) => {
    const [sha, date, ...s] = l.split(" ");
    if (i > 0 && ROUTINE[slug]?.test(s.join(" "))) return null;
    if (i > 0 && isSiteWide(sha)) return null; // site-wide change, not a release of this game
    return { sha, date, note: s.join(" ") };
  }).filter(Boolean);
  if (SINCE[slug]) { const keep = versions.filter((v) => Date.parse(v.date) >= Date.parse(SINCE[slug])); versions.splice(0, versions.length, ...(keep.length ? keep : versions.slice(-1))); }
  return versions.map((v, i) => ({ n: i + 1, ...v }));
}

const committed = new Set(git("ls-tree", "-r", "--name-only", "HEAD", "--", "v/").split("\n").filter(Boolean));
const vDir = path.join(root, "v");
if (fs.existsSync(vDir)) for (const d of fs.readdirSync(vDir)) if (!CLOSED[d]) fs.rmSync(path.join(vDir, d), { recursive: true, force: true });
const apps = {};
let written = 0, bytes = 0, added = 0, addedBytes = 0;
for (const slug of slugs) {
  if (!topDirs.has(slug)) continue; // not committed yet
  let versions = releases(slug, "HEAD");
  if (!versions.length) continue;
  if (CLOSED[slug]) {
    const newest = versions.at(-1);
    versions = [...releases(slug, CLOSED[slug]).filter((v) => v.n < newest.n && fs.existsSync(path.join(vDir, slug, String(v.n)))), newest];
  }

  // prompts and tokens up to each version's commit; anything after the last commit counts toward it
  const ev = events[SHARED[slug]] ? [] : (events[slug] || []);
  let prev = -Infinity;
  versions.forEach((v, i) => {
    const t = i === versions.length - 1 ? Infinity : Date.parse(v.date);
    const mine = ev.filter((e) => e.t > prev && e.t <= t);
    v.prompts = mine.reduce((a, e) => a + e.prompt, 0);
    v.tokens = mine.reduce((a, e) => a + e.tokens, 0);
    prev = t;
  });

  // files of each older version that differ from the live folder
  const live = treeOf("HEAD", slug);
  (CLOSED[slug] ? [] : versions.slice(0, -1)).forEach((v) => {
    const here = treeOf(v.sha, slug);
    const old = here.size ? null : MOVED[slug];
    for (const [p, blob] of old ? treeOf(v.sha, old) : here) {
      const rel = p.slice((old || slug).length + 1);
      if (rel === NOTES) continue;
      if (live.get(slug + "/" + rel) === blob) continue;
      if (SINCE[slug] && rel.endsWith(".zip")) continue; // the page links only the newest download
      const name = `v/${slug}/${v.n}/${rel}`;
      if (TODAYS_ART[slug]?.test(rel) && live.has(slug + "/" + rel) && !committed.has(name)) continue;
      const out = path.join(root, name);
      const data = gitBuf("cat-file", "blob", blob);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, data);
      written++; bytes += data.length;
      if (!committed.has(name)) { added++; addedBytes += data.length; }
    }
  });

  apps[slug] = {
    prompts: ev.length ? versions.reduce((a, v) => a + v.prompts, 0) : null,
    tokens: ev.length ? versions.reduce((a, v) => a + v.tokens, 0) : null,
    sharedWith: SHARED[slug] || null,
    versions: versions.map((v) => ({
      n: v.n, date: v.date, note: v.note.replace(/^[^:]{1,40}:\s*/, ""),
      ...(ev.length ? { prompts: v.prompts, tokens: v.tokens } : {}),
    })),
  };
}

// Run where there are no transcripts (the addon watch on GitHub Actions), the prompt and token counts would all
// come out empty: keep the ones already in apps.js, matched by version date; versions new since then count none.
if (!Object.keys(events).length && fs.existsSync(path.join(root, "apps.js"))) {
  const prev = JSON.parse(fs.readFileSync(path.join(root, "apps.js"), "utf8").replace(/^[\s\S]*?window\.SLOPWARE = /, "").replace(/;\s*$/, "")).apps;
  for (const [slug, app] of Object.entries(apps)) {
    const old = prev[slug];
    if (!old || old.prompts == null) continue;
    Object.assign(app, { prompts: old.prompts, tokens: old.tokens });
    app.versions = app.versions.map((v) => {
      const o = old.versions.find((x) => x.date === v.date);
      return { ...v, prompts: o?.prompts ?? 0, tokens: o?.tokens ?? 0 };
    });
  }
}

fs.writeFileSync(path.join(root, "apps.js"),
  "// Generated by tools/versions.mjs. Don't edit by hand.\n" +
  `window.SLOPWARE = ${JSON.stringify({ apps }, null, 1)};\n`);
// Storefront dashboard: locked-down headers for the admin page (see docs/storefront-analytics.md).
const ADMIN_HOST = "admin.vibecodedslopware.com";
const ADMIN_HEADERS = [
  { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Cache-Control", value: "no-store" },
];
// Slop TV (live/): pages that hold a sign-in and a stream key run only this site's own scripts,
// may talk only to this site and Supabase Auth, cannot be framed, and may capture the screen.
const LIVE_HEADERS = [
  { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self' blob: mediastream:; connect-src 'self' https://*.supabase.co; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'" },
  { key: "Permissions-Policy", value: "display-capture=(self), microphone=(self), camera=(self), geolocation=()" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
];
// The Lincoln Test's own address. A rewrite of "/" would lose to the home page's index.html, so it is a redirect, and
// lincoln-test/index.html puts the address bar back to "/". Every other page there goes to the main site.
const LINCOLN = [{ type: "host", value: "lincolnbench.com" }];
fs.writeFileSync(path.join(root, "vercel.json"), JSON.stringify({
  redirects: Object.entries(MOVED).flatMap(([to, from]) => [
    { source: `/${from}`, destination: `/${to}/`, permanent: true },
    { source: `/${from}/(.*)`, destination: `/${to}/$1`, permanent: true },
    { source: `/v/${from}/(.*)`, destination: `/v/${to}/$1`, permanent: true },
  ]).concat([
    // Orbital Bear 1.x: its downloads and one page per avatar became one zip and one studio
    { source: "/orbital-bear/OrbitalBear-:old(1\\.[\\d.]+|2\\.[012]\\.0|2\\.[257]\\.1|2\\.7\\.2|2\\.[34567]\\.0|Mac-1\\.[\\d.]+).zip", destination: "/orbital-bear/", permanent: false },
    { source: "/orbital-bear/app/models/:id(puppet|toon|cutout|amanita|signal)/", destination: "/orbital-bear/app/?model=:id", permanent: false },
    { source: "/orbital-bear/app/flat.html", destination: "/orbital-bear/app/?model=puppet", permanent: false },
    { source: "/", has: LINCOLN, destination: "/lincoln-test/", permanent: false },
    { source: "/:path((?!lincoln-test/|api/lincoln|site-nav\\.|track\\.js).+)", has: LINCOLN, destination: "https://vibecodedslopware.com/:path", permanent: false },
  ]),
  rewrites: [
    // The private storefront dashboard (admin/) is the whole of admin.vibecodedslopware.com
    { source: "/", has: [{ type: "host", value: ADMIN_HOST }], destination: "/admin/" },
    // :path* doesn't match the bare folder, which a version needs when its index.html is the same as today's
    { source: "/v/:slug/:n/", destination: "/:slug/" },
    { source: "/v/:slug/:n/:path*", destination: "/:slug/:path*" },
  ],
  // Storefront analytics refresh (api/storefront-sync.js); Vercel sends Bearer $CRON_SECRET
  crons: [{ path: "/api/storefront-sync", schedule: "0 9 * * *" }],
  headers: [
    { source: "/admin/(.*)", headers: ADMIN_HEADERS },
    { source: "/(.*)", has: [{ type: "host", value: ADMIN_HOST }], headers: ADMIN_HEADERS },
    { source: "/live/:path*", headers: LIVE_HEADERS },
    // /mockups is password-gated (only against crawlers): keep it and its audio out of search
    { source: "/mockups/(.*)", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
  ],
}, null, 2) + "\n");
console.log(`${Object.keys(apps).length} apps, ${Object.values(apps).reduce((a, x) => a + x.versions.length, 0)} versions; wrote ${written} files (${(bytes / 1e6).toFixed(1)} MB) under v/, ${added} of them new (${(addedBytes / 1e6).toFixed(1)} MB)`);

// A page is only counted (api/track.js) once lib/storefront/catalog.json lists it.
await import("./storefront-catalog.mjs");

// Search-engine tags, share images, sitemap.xml and robots.txt follow the cards on index.html.
await import("./seo.mjs");

// A new card gets a machine in the arcade (/the-arcade/) by itself; this draws the picture for its screen.
try { (await import("node:child_process")).execFileSync(process.execPath, [fileURLToPath(new URL("./arcade-shots.mjs", import.meta.url))], { stdio: "inherit" }); }
catch { console.warn("versions: arcade screens not drawn (run node tools/arcade-shots.mjs)"); }

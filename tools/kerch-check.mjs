// Checks the Kerch Bridge inspection's dated record (kerch-bridge/js/data.js and members.js).
//   node tools/kerch-check.mjs [--net] [--against <git ref>]     default ref: origin/main
// Fails if an entry is incomplete, or if any day before the newest one no longer shows what the ref shows.
// --net also asks Telegram whether every embedded picture still exists.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), args = process.argv.slice(2);
const ref = args.includes("--against") ? args[args.indexOf("--against") + 1] : "origin/main";
const bad = [], must = (ok, msg) => ok || bad.push(msg);
const load = async (dir) => ({ d: await import(pathToFileURL(path.join(dir, "data.js"))), m: await import(pathToFileURL(path.join(dir, "members.js"))) });
const day = ({ d, m }, date) => { d.setDay(date); m.build(); return { findings: d.FINDINGS, status: d.STATUS, fresh: d.NEW, members: m.MEMBERS, torn: m.TORN, built: m.ASBUILT }; };

const now = await load(path.join(root, "kerch-bridge/js")), { DAYS, LATEST, CONF, RAW } = now.d;
const today = new Date().toLocaleDateString("sv-SE"), dates = DAYS.map((x) => x.d), isDate = (x) => /^\d{4}-\d\d-\d\d$/.test(x);
must(dates.every((x, i) => isDate(x) && (!i || x > dates[i - 1])), "DAYS must be unique dates, oldest first");
must(LATEST <= today, `newest day ${LATEST} is in the future`);
must(new Set(RAW.LOG.map((f) => f.id)).size === RAW.LOG.length, "finding ids must be unique");
const used = new Set(), keys = (t) => (t || "").split(" ").filter(Boolean);
for (const [k, s] of Object.entries(RAW.S)) { must(isDate(s.on) && s.on <= LATEST, `source ${k}: bad date ${s.on}`); must(/^https:\/\//.test(s.u) && s.t, `source ${k}: needs a title and https link`); }
must(new Set(Object.values(RAW.S).map((s) => s.u)).size === Object.keys(RAW.S).length, "the same link is listed as two sources");
for (const [k, p] of Object.entries(RAW.P)) { must(RAW.S[p.src], `picture ${k}: unknown source ${p.src}`); must(p.cap && p.taken, `picture ${k}: needs cap and taken`); must(!p.post || /^\w+\/\d+$/.test(p.post), `picture ${k}: post must look like channel/123`); }
for (const f of RAW.LOG) for (const v of [f, ...Object.values(f.rev || {})]) {
  for (const k of keys(v.src)) { must(RAW.S[k], `finding ${f.id}: unknown source ${k}`); used.add(k); }
  for (const k of keys(v.pics)) must(RAW.P[k], `finding ${f.id}: unknown picture ${k}`);
}
for (const d of [...RAW.LOG.flatMap((f) => [f.from, ...Object.keys(f.rev || {}), ...(f.until ? [f.until] : [])]), ...RAW.STATUS_LOG.map((s) => s[0])]) must(dates.includes(d), `${d} is used but is not in DAYS`);
for (const d of dates) for (const f of day(now, d).findings) {
  must(CONF[f.conf] && f.title && f.text && f.limit && f.when && f.group, `finding ${f.id} on ${d}: something is empty`);
  must(f.src.length, `finding ${f.id} on ${d}: no source yet on that day`);
  must(f.conf !== "seen" || f.pics.length, `finding ${f.id} on ${d}: marked seen but has no picture`);
}
const unused = Object.keys(RAW.S).filter((k) => !used.has(k)); if (unused.length) console.log(`note: sources cited by no finding (fine if they only support the status lines): ${unused.join(", ")}`);

// the past must not move
let compared = 0; const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kerch-"));
try {
  fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
  for (const f of ["data.js", "members.js"]) fs.writeFileSync(path.join(tmp, f), execFileSync("git", ["show", `${ref}:kerch-bridge/js/${f}`], { cwd: root }));
  if (/export const DAYS/.test(fs.readFileSync(path.join(tmp, "data.js"), "utf8"))) {
    const old = await load(tmp);
    for (const { d } of old.d.DAYS) if (d < LATEST) {
      must(dates.includes(d), `${d} was removed`); if (!dates.includes(d)) continue;
      const a = day(old, d), b = day(now, d); compared++;
      for (const k of Object.keys(a)) must(JSON.stringify(a[k]) === JSON.stringify(b[k]), `${d}: ${k} no longer matches ${ref}`);
    }
  } else console.log(`note: ${ref} has no dated record yet, nothing to compare`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

if (args.includes("--net")) await Promise.all(Object.entries(RAW.P).filter(([, p]) => p.post).map(async ([k, p]) => {
  const t = await fetch(`https://t.me/${p.post}?embed=1&single=1`, { signal: AbortSignal.timeout(30000) }).then((r) => r.text()).catch((e) => String(e));
  must(/message_photo_wrap|message_video/.test(t), `picture ${k}: Telegram shows no picture for ${p.post}`);
}));
if (bad.length) { console.error([...new Set(bad)].map((b) => "FAIL " + b).join("\n")); process.exit(1); }
console.log(`ok: ${dates.length} days, ${RAW.LOG.length} findings, ${Object.keys(RAW.S).length} sources, ${Object.keys(RAW.P).length} pictures, ${compared} past days compared with ${ref}`);

// Crowd Slop pickup: what Tim's Claude Code runs (by hand or from the "Crowd Slop pickup" scheduled task
// in the Claude desktop app) to see what the crowd wants built. Talks to /api/crowd with the pickup
// secret; never deployed.
//
//   node tools/crowd/check.mjs                    summary JSON: waiting (needs Tim's yes), approved, building
//   node tools/crowd/check.mjs claim <id> [note]  take an approved idea (approved → building); fails if taken
//   node tools/crowd/check.mjs ship <id> <url> [note]   mark it shipped with a link
//   node tools/crowd/check.mjs note <id> <note>   update the note on an idea being built
//   node tools/crowd/check.mjs requeue <id> [note]      give it back (building → approved)
//
// Secret: CROWD_PICKUP_SECRET, else the file ~/.slopware/crowd-pickup-secret (the same value is set in
// the Vercel project). Site: CROWD_SITE, default https://vibecodedslopware.com.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const site = (process.env.CROWD_SITE || "https://vibecodedslopware.com").replace(/\/$/, "");
const secretFile = path.join(os.homedir(), ".slopware", "crowd-pickup-secret");
const secret = process.env.CROWD_PICKUP_SECRET || (fs.existsSync(secretFile) ? fs.readFileSync(secretFile, "utf8").trim() : "");
if (!secret) { console.error(`no pickup secret: set CROWD_PICKUP_SECRET or write ${secretFile}`); process.exit(2); }

async function call(method, query, body) {
  const res = await fetch(`${site}/api/crowd${query}`, {
    method, headers: { authorization: `Bearer ${secret}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { console.error(`crowd: ${res.status} ${data.error || ""}`.trim()); process.exit(1); }
  return data;
}

// Idea text comes from the public: printed as data, fenced, for the reader to treat as a request only.
const brief = (i) => ({ id: i.id, title: i.title, body: i.body, author: i.author, votes: i.votes, status: i.status, note: i.note, url: i.url, created_at: i.created_at });

const [cmd, id, ...rest] = process.argv.slice(2);
if (!cmd) {
  const q = await call("GET", "?view=queue");
  console.log(JSON.stringify({
    site, threshold: q.threshold,
    waiting: q.waiting.map(brief), approved: q.approved.map(brief), building: q.building.map(brief),
  }, null, 2));
} else if (cmd === "claim") {
  console.log(JSON.stringify(brief(await call("POST", "", { action: "claim", id: Number(id), note: rest.join(" ") || undefined })), null, 2));
} else if (cmd === "ship") {
  const [url, ...note] = rest;
  console.log(JSON.stringify(brief(await call("POST", "", { action: "progress", id: Number(id), status: "shipped", url, note: note.join(" ") || undefined })), null, 2));
} else if (cmd === "note") {
  console.log(JSON.stringify(brief(await call("POST", "", { action: "progress", id: Number(id), status: "building", note: rest.join(" ") })), null, 2));
} else if (cmd === "requeue") {
  console.log(JSON.stringify(brief(await call("POST", "", { action: "progress", id: Number(id), status: "approved", note: rest.join(" ") || undefined })), null, 2));
} else {
  console.error("usage: check.mjs [claim <id> [note] | ship <id> <url> [note] | note <id> <note> | requeue <id> [note]]");
  process.exit(2);
}

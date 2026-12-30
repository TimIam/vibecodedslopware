// Checks a finished bust against BRIEF.md and hangs it in the gallery.
//
//   node lincoln-test/tools/entry.mjs <work folder> --id gpt-x --model "GPT X" --model-id gpt-x --maker OpenAI \
//        --effort high [--minutes 24] [--cost 1.85] [--released 2026-12-11] [--harness "Codex"] [--check]
//   node lincoln-test/tools/entry.mjs --index      rebuild entries.json from busts/*/entry.json
//
// --check only checks. Otherwise the files are copied to busts/<id>/ and entries.json is rebuilt.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; };
const MAX_TRIS = 150_000, MAX_BYTES = 5 * 1024 * 1024;

export function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.toString("latin1", 0, 4) !== "glTF") throw new Error("bust.glb is not a GLB");
  const j = JSON.parse(b.toString("utf8", 20, 20 + b.readUInt32LE(12)));
  const parts = {};
  let tris = 0;
  for (const n of j.nodes || []) {
    if (n.mesh == null) continue;
    const t = j.meshes[n.mesh].primitives.reduce((s, p) => s + j.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
    parts[n.name] = (parts[n.name] || 0) + t; tris += t;
  }
  return { bytes: b.length, tris, parts, generator: j.asset?.generator || "" };
}

export function sculta(src, out) {
  // A shell is needed for the npm .cmd shim on Windows; both paths are quoted.
  return execFileSync(`sculta eval --scene --out "${out}" "${src}"`, { shell: true, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

export function check(dir) {
  const bad = [];
  for (const f of ["bust.sculta", "bust.glb", "statement.txt"]) if (!fs.existsSync(path.join(dir, f))) bad.push(`missing ${f}`);
  if (bad.length) return { bad };
  const src = fs.readFileSync(path.join(dir, "bust.sculta"), "utf8");
  if (/\bload\s*\(/.test(src)) bad.push("load() is not allowed");
  const statement = fs.readFileSync(path.join(dir, "statement.txt"), "utf8").trim().replace(/\s+/g, " ");
  if (!statement || statement.length > 400) bad.push(`statement is ${statement.length} characters (1 to 400)`);
  const glb = readGlb(path.join(dir, "bust.glb"));
  if (!glb.parts.signature) bad.push(`no part named "signature" (parts: ${Object.keys(glb.parts).join(", ")})`);
  if (Object.keys(glb.parts).length < 2) bad.push("no sculpture part");
  if (glb.tris > MAX_TRIS) bad.push(`${glb.tris} triangles, at most ${MAX_TRIS}`);
  if (glb.bytes > MAX_BYTES) bad.push(`${glb.bytes} bytes, at most ${MAX_BYTES}`);
  // The GLB has to be what the source makes.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lincoln-"));
  try {
    sculta(path.join(dir, "bust.sculta"), path.join(tmp, "again.glb"));
    const again = readGlb(path.join(tmp, "again.glb"));
    if (again.tris !== glb.tris) bad.push(`bust.sculta makes ${again.tris} triangles but bust.glb has ${glb.tris}`);
  } catch (e) { bad.push(`bust.sculta does not evaluate: ${String(e.stderr || e.message).slice(0, 300)}`); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return { bad, glb, statement, sourceBytes: src.length };
}

export function index() {
  const list = fs.readdirSync(path.join(root, "busts"), { withFileTypes: true }).filter((d) => d.isDirectory())
    .map((d) => path.join(root, "busts", d.name, "entry.json")).filter((f) => fs.existsSync(f))
    .map((f) => JSON.parse(fs.readFileSync(f, "utf8"))).sort((a, b) => a.id.localeCompare(b.id));
  fs.writeFileSync(path.join(root, "entries.json"), JSON.stringify(list, null, 1) + "\n");
  return list.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (args.includes("--index")) { console.log(`${index()} busts in entries.json`); process.exit(0); }
  const dir = path.resolve(args[0] || "");
  const r = check(dir);
  if (r.bad.length) { console.error("NOT READY\n- " + r.bad.join("\n- ")); process.exit(1); }
  console.log(`OK ${r.glb.tris} triangles, ${(r.glb.bytes / 1024).toFixed(0)} KB, parts: ${Object.keys(r.glb.parts).join(", ")}`);
  if (args.includes("--check")) process.exit(0);
  const id = opt("id"), model = opt("model"), maker = opt("maker");
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id || "") || !model || !maker) { console.error("needs --id (a-z, 0-9, -), --model and --maker"); process.exit(1); }
  const to = path.join(root, "busts", id);
  fs.mkdirSync(to, { recursive: true });
  for (const f of ["bust.sculta", "bust.glb", "make.mjs", "make.py"]) if (fs.existsSync(path.join(dir, f))) fs.copyFileSync(path.join(dir, f), path.join(to, f));
  fs.writeFileSync(path.join(to, "entry.json"), JSON.stringify({
    id, model, modelId: opt("model-id") || id, maker, released: opt("released") || null, effort: opt("effort") || null, harness: opt("harness") || null, cost: Number(opt("cost")) || null,
    minutes: Number(opt("minutes")) || null, date: opt("date") || new Date().toISOString().slice(0, 10),
    statement: r.statement, triangles: r.glb.tris, bytes: r.glb.bytes, sourceBytes: r.sourceBytes,
    script: ["make.mjs", "make.py"].find((f) => fs.existsSync(path.join(to, f))) || null,
  }, null, 1) + "\n");
  console.log(`${index()} busts in entries.json`);
}

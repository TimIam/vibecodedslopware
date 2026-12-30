import { standings } from "./rank.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const NEED = 3; // pairs judged before the names are shown
let voter = keep.get("lincoln-voter");
if (!voter) { voter = crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join(""); keep.set("lincoln-voter", voter); }
let judged = Number(keep.get("lincoln-judged")) || 0;

const entries = await (await fetch("entries.json", { cache: "no-cache" })).json(), by = new Map(entries.map((e) => [e.id, e]));
let V = null, view = null, look = null, totals = [], online = true;
try { V = await import("./viewer.js"); view = new V.Viewer($("#view"), 2); } catch (err) { console.error(err); }

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

async function ask(body) {
  const r = await fetch("/api/lincoln", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ voter, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "votes are unavailable");
  return j;
}

// ---- the pair on screen, and the one waiting behind it ----
let now = null, ahead = null, busy = false;
async function fetchPair(avoid = []) {
  let p;
  try { p = await ask({ op: "next", avoid }); online = true; }
  catch { // votes are down: still show two busts
    online = false;
    const ids = entries.map((e) => e.id).sort(() => Math.random() - 0.5); p = { a: ids[0], b: ids[1] };
  }
  if (p.done) return p;
  if (!by.has(p.a) || !by.has(p.b)) throw new Error("This page is out of date. Reload it to go on.");
  p.busts = V ? await Promise.all([V.load(by.get(p.a)), V.load(by.get(p.b))]) : [];
  return p;
}
async function show() {
  if (busy) return; busy = true;
  $("#stage").classList.add("busy"); $("#wait").textContent = "Bringing out two busts…";
  $$(".pick,#skip").forEach((b) => { b.disabled = true; b.hidden = false; }); $("#next").hidden = true;
  $$(".plaque").forEach((p) => { p.hidden = true; });
  try {
    if (!view) throw new Error("Your browser could not start 3D graphics, which this page needs for the busts.");
    now = await (ahead ?? fetchPair()); ahead = null;
    if (now.done) { $("#wait").textContent = "You have judged every pair. Thank you: the standings are below."; $("#note").textContent = ""; uncover(); return; }
    now.busts.forEach((b, i) => view.set(i, b));
    view.reset(); view.sign(false); view.draw();
    $("#stage").classList.remove("busy");
    $$(".pick,#skip").forEach((b) => { b.disabled = false; });
    $("#note").textContent = "Drag to turn them. The names stay covered until you choose.";
    ahead = fetchPair([[now.a, now.b]]); ahead.catch(() => { ahead = null; });
  } catch (err) { ahead = null; $("#wait").textContent = err.message.startsWith("Your") || err.message.startsWith("This") ? err.message : "A bust did not arrive. Reload the page to try again."; console.error(err); }
  finally { busy = false; }
}
function plaque(side, e, won) {
  const p = $$(".plaque")[side]; p.hidden = false; p.className = "plaque" + (won ? "" : " lost");
  p.replaceChildren(el("strong", e.model), el("span", won ? `${e.maker} · your pick` : e.maker));
}
async function choose(pick) {
  if (busy || !now || now.over || $(".pick").disabled) return;
  const p = now; p.over = true;
  $$(".pick,#skip").forEach((b) => { b.disabled = true; b.hidden = true; });
  plaque(0, by.get(p.a), pick === "a"); plaque(1, by.get(p.b), pick === "b");
  $("#next").hidden = false; $("#next").focus({ preventScroll: true });
  view.sign(true); view.yaw = 0; view.turnRound();
  let counted = false;
  if (p.ticket) try { counted = (await ask({ op: "vote", ticket: p.ticket, pick })).counted; } catch (err) { console.error(err); }
  if (counted) {
    judged++; keep.set("lincoln-judged", judged);
    const [lo, hi] = [p.a, p.b].sort(), row = totals.find((t) => t[0] === lo && t[1] === hi) ?? totals[totals.push([lo, hi, 0, 0]) - 1];
    row[(pick === "a" ? p.a : p.b) === lo ? 2 : 3]++; table();
  }
  if (now === p) $("#note").textContent = counted ? "Vote counted. The signatures are on the back." : "This vote could not be counted. The signatures are on the back.";
}
$$(".pick").forEach((b) => b.addEventListener("click", () => choose(b.dataset.pick)));
$("#next").addEventListener("click", show); $("#skip").addEventListener("click", show);
addEventListener("keydown", (e) => {
  if ($("#look").open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input,textarea,.site-topbar")) return;
  if (e.key === "ArrowLeft") choose("a"); else if (e.key === "ArrowRight") choose("b");
});

// ---- standings ----
function uncover() { $("#cover").hidden = true; $("#open").hidden = false; }
function table() {
  if (judged >= NEED || keep.get("lincoln-open")) uncover();
  else if (judged) $("#cover-n").textContent = `Judge ${plural(NEED - judged, "more pair")}`;
  const votes = totals.reduce((s, t) => s + t[2] + t[3], 0);
  $("#tally").textContent = !online && !votes ? "The votes cannot be read right now." : `${plural(votes, "vote")} so far on ${plural(entries.length, "bust")}.`;
  $("#rows").replaceChildren(...standings(entries.map((e) => e.id), totals).map((r, i) => {
    const e = by.get(r.id), tr = el("tr"), name = el("td"), b = el("button", e.model), pic = el("td", null, "pic"), img = el("img"), score = el("td", r.votes ? r.score : "–", "num score");
    img.src = `busts/${e.id}/thumb.webp?v=${e.bytes}`; img.alt = ""; img.width = 84; img.height = 96; img.loading = "lazy"; pic.append(img);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); open(e); });
    name.append(b, el("small", e.effort ? `${e.maker} · ${e.effort} effort` : e.maker));
    if (r.votes) score.append(el("small", `± ${r.give}`));
    tr.append(el("td", r.votes ? i + 1 : "–", "rank"), pic, name, score, el("td", r.wins, "num"), el("td", r.losses, "num"));
    tr.addEventListener("click", () => open(e));
    return tr;
  }));
}
$("#uncover").addEventListener("click", () => { keep.set("lincoln-open", "1"); uncover(); });

// ---- one bust, close up ----
async function open(e) {
  const d = $("#look");
  $("#l-name").textContent = e.model; $("#l-maker").textContent = `Carved by ${e.model} (${e.maker})`;
  $("#l-say").textContent = `“${e.statement}”`;
  const facts = [["Model ID", e.modelId], ["Effort", e.effort || "no such setting"], ["Worked in", e.harness], ["Time taken", e.minutes && plural(e.minutes, "minute")], ["Carved on", new Date(e.date + "T12:00").toLocaleDateString("en-US", { dateStyle: "long" })], ["Triangles", e.triangles.toLocaleString("en-US")]];
  $("#l-facts").replaceChildren(...facts.filter((f) => f[1]).flatMap(([k, v]) => [el("dt", k), el("dd", v)]));
  $("#l-files").replaceChildren(...[["Sculta source", "bust.sculta"], e.script && ["Script that wrote it", e.script], ["3D file (GLB)", "bust.glb"]].filter(Boolean).map(([t, f]) => { const a = el("a", t); a.href = `busts/${e.id}/${f}`; a.download = `lincoln-${e.id}-${f}`; return a; }));
  d.showModal(); d.scrollTop = 0;
  if (!V) return;
  try {
    look ??= new V.Viewer($("#l-view"), 1); look.set(0, null); look.draw();
    const b = await V.load(e); if ($("#l-name").textContent !== e.model) return;
    // A bust can stand in one place only: while it is in here, it is off the stage.
    look.size(); look.set(0, b); look.reset(); look.sign(true); look.turnRound();
  } catch (err) { console.error(err); }
}
$("#look").addEventListener("close", () => {
  look?.set(0, null);
  if (now?.busts) { now.busts.forEach((b, i) => view.set(i, b)); view.sign(!!now.over); }
});
$("#l-close").addEventListener("click", () => $("#look").close());
$("#look").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

table();
fetch("/api/lincoln").then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status)))).then((j) => { totals = j.pairs; table(); }).catch(() => { online = false; table(); });
show();
if (local) window.__lt = { V, view, entries, show, choose, open, get now() { return now; }, get look() { return look; } };

import { standings } from "./rank.js";
import { TIERS, rate, move, place, crown, standing } from "./ballot.js";
import { draggable } from "./drag.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
// On lincolnbench.com the top bar leads back to the main site
if (location.hostname === "lincolnbench.com") for (const a of document.querySelectorAll(".site-topbar a")) if (a.origin === location.origin) a.href = "https://vibecodedslopware.com" + a.pathname;
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } } };
const LEAST = 3; // ratings and matches together before a ballot can be sent (lib/lincoln.js says so too)
let voter = keep.get("lincoln-voter");
if (!voter) { voter = crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join(""); keep.set("lincoln-voter", voter); }

const entries = await (await fetch("entries.json", { cache: "no-cache" })).json(), by = new Map(entries.map((e) => [e.id, e]));
let V = null; try { V = await import("./viewer.js"); } catch (err) { console.error(err); }

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const plural = (n, one, many = one + "s") => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const span = (m) => m < 120 ? plural(m, "minute") : [plural(Math.floor(m / 60), "hour"), m % 60 && plural(m % 60, "minute")].filter(Boolean).join(" ");
const price = (e) => e.cost == null ? null : `about $${e.cost < 10 ? e.cost.toFixed(2) : Math.round(e.cost)}`;
const made = (e, ...first) => [...first, e.effort && `${e.effort} effort`, price(e)].filter(Boolean).join(" · ");
const thumb = (e) => `busts/${e.id}/thumb.webp?v=${e.bytes}`;

// ---- the ballot, kept in this browser until it is sent ----
// order: how the busts hang here. seen: null while the names are covered, else the busts whose names have been shown.
let my = { order: [], picks: [], duels: [], seen: null, sent: false };
try { my = { ...my, ...JSON.parse(keep.get("lincoln-ballot")) }; } catch { /* start afresh */ }
{
  const here = (id) => by.has(id), add = entries.map((e) => e.id).filter((id) => !my.order.includes(id));
  for (let i = add.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [add[i], add[j]] = [add[j], add[i]]; }
  my.order = [...add, ...my.order.filter(here)]; // newcomers hang in front
  my.picks = my.picks.filter((p) => here(p[0]));
  if (my.duels.some((d) => !d.every(here))) my.duels = [];
}
const save = () => keep.set("lincoln-ballot", JSON.stringify(my));
const open = () => !!my.seen, stars = (id) => my.picks.find((p) => p[0] === id)?.[1] ?? null;
const label = (id) => (open() && my.seen.includes(id) ? by.get(id).model : `Bust ${my.order.length - my.order.indexOf(id)}`);
function change(picks) { if (open()) return; my.picks = picks; save(); draw(); }

// ---- pieces ----
function rating(id) {
  const box = el("div", null, "rating"), now = stars(id), set = (n) => () => change(rate(my.picks, id, stars(id) === n ? null : n));
  box.setAttribute("role", "group"); box.setAttribute("aria-label", `Rate ${label(id)}`);
  for (const n of [5, 4, 3, 2, 1, 0]) {
    const b = el("button", TIERS[n]); b.dataset.n = n; b.setAttribute("aria-pressed", now === n); if (n) b.setAttribute("aria-label", `${TIERS[n]} tier`);
    b.disabled = open(); b.hidden = open() && now !== n; b.addEventListener("click", set(n)); box.append(b);
  }
  if (open() && now === null) box.hidden = true;
  return box;
}
function picture(id, w = 168) {
  const b = el("button", null, "pic"), img = el("img"); img.src = thumb(by.get(id)); img.alt = ""; img.width = w; img.height = Math.round(w * 8 / 7); img.draggable = false; img.loading = "lazy";
  b.setAttribute("aria-label", `Look at ${label(id)}`); b.append(img); b.addEventListener("click", () => look(id)); return b;
}
function chip(id, n) {
  const li = el("li", null, "chip"), b = picture(id, 84); li.dataset.id = id; li.append(b);
  if (n) li.append(el("span", n === 1 ? "1 · favorite" : n, "place" + (n === 1 ? " first" : "")));
  else if (open()) { const p = el("span", label(id), "place"); if (my.seen.includes(id)) { const e = by.get(id); p.append(el("small", e.effort && `${e.effort} effort`), el("small", price(e)?.replace("about ", "~"))); } li.append(p); }
  const s = stars(id);
  b.title = b.ariaLabel = `${label(id)}${s === null ? "" : `, ${TIERS[s]}${s ? " tier" : ""}`}${n ? `, place ${n}` : ""}${open() ? "" : ". Arrow keys move it"}`;
  b.addEventListener("keydown", (e) => { if (!open() && keys(id, e.key, li.parentNode.dataset.list)) { e.preventDefault(); $$(`#rows [data-id="${id}"] button, #bar [data-id="${id}"] button`).find((x) => x.offsetWidth)?.focus(); } });
  return li;
}
function keys(id, key, list) {
  const at = my.picks.findIndex((p) => p[0] === id), s = stars(id), d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[key];
  if (!d) return false;
  if (list === "shelf") { if (key === "ArrowUp" || key === "ArrowDown") return false; const to = at + d; if (to >= 0 && to < my.picks.length) change(move(my.picks, id, to)); }
  else if (key === "ArrowUp" || key === "ArrowDown") { const to = s === null ? (d > 0 ? 0 : null) : s + d; if (to === null) return true; change(to < 0 ? rate(my.picks, id, null) : to > 5 ? my.picks : place(my.picks, id, to, Infinity)); }
  else if (s !== null) { const same = my.picks.filter((p) => p[1] === s).findIndex((p) => p[0] === id); change(place(my.picks, id, s, Math.max(0, same + d))); }
  return true;
}

// ---- gallery ----
function wall() {
  const ranked = my.picks.map((p) => p[0]), ids = open() ? [...ranked, ...my.order.filter((id) => !ranked.includes(id))] : my.order;
  const focus = document.activeElement?.closest?.("#wall li")?.dataset.id, n = document.activeElement?.dataset?.n;
  $("#wall").replaceChildren(...ids.map((id) => {
    const li = el("li"), e = by.get(id); li.dataset.id = id; li.append(picture(id, 336));
    const h = el("h2", label(id)); li.append(h);
    if (open()) { h.className = "name"; li.append(el("p", [e.maker, e.effort && `${e.effort} effort`].filter(Boolean).join(" · ")), el("p", price(e))); }
    li.append(rating(id)); return li;
  }));
  if (focus && n) $(`#wall li[data-id="${focus}"] [data-n="${n}"]`)?.focus({ preventScroll: true });
}

// ---- tier list ----
{
  const row = (name, n) => { const r = el("div", null, "tier"), h = el("h2", name), ul = el("ul"); r.append(h, ul); if (n == null) { r.classList.add("shut"); ul.append(el("li", "No model has gotten there yet.")); } else { r.dataset.drop = ""; r.dataset.n = n; ul.dataset.list = n; } return r; };
  $("#rows").append(row("S+"), ...[5, 4, 3, 2, 1, 0].map((n) => row(TIERS[n], n)));
}
function tiers() {
  for (const ul of $$("#rows [data-list]")) ul.replaceChildren(...my.picks.filter((p) => p[1] === Number(ul.dataset.list)).map((p) => chip(p[0])));
  const rest = my.order.filter((id) => stars(id) === null), ul = $("#tray ul"), x = ul.scrollLeft;
  ul.replaceChildren(...rest.map((id) => chip(id))); ul.scrollLeft = x;
}

// Everything on one screen: the busts still to place as large as they can be, those already in a tier about half that.
const ruler = el("div"); ruler.style.cssText = "position:fixed;visibility:hidden;height:100svh"; document.body.append(ruler);
function fit() {
  const play = $("#play"), tray = $("#tray"); delete play.dataset.fits; play.style.removeProperty("--small"); play.style.removeProperty("--large");
  if (mode !== "tiers" || open()) return;
  const TALL = 8 / 7, box = (e) => e.getBoundingClientRect(), side = getComputedStyle(play).display === "grid";
  const room = ruler.offsetHeight - (box(play).top + scrollY) - (side ? 34 : box($("#play header")).height + box($("#post")).height + 34);
  const wide = $("#tray ul").clientWidth, row = $("#rows [data-list]").clientWidth - 8, left = $("#tray ul").children.length, full = $$("#rows [data-list]").map((u) => u.children.length);
  const lines = (n, w, across) => Math.ceil(n / Math.max(1, Math.floor((across + 4) / (w + 4))));
  const rows = (w) => box($("#rows .shut")).height + 4 + full.reduce((h, n) => h + Math.max(1, lines(n, w, row)) * (w * TALL + 4) + 6, 0);
  const large = (h) => { for (let w = 132; w >= 30; w--) if (lines(left, w, wide) * (w * TALL + 4) <= h) return w; return 0; };
  let small = 24, big = 48;
  for (let w = 72; w >= 22; w -= 2) { const b = large(room - rows(w)); if (left ? b >= w * 1.9 && b >= 40 : rows(w) + 60 <= room) { small = w; big = b || 60; play.dataset.fits = "yes"; break; } }
  play.style.setProperty("--small", small + "px"); play.style.setProperty("--large", big + "px"); tray.scrollTop = 0;
}
addEventListener("resize", fit); document.fonts?.ready.then(fit);
const story = (on) => { document.body.classList.toggle("told", on); $("#more").setAttribute("aria-expanded", on); };
$("#more").addEventListener("click", (e) => { e.stopPropagation(); story(!document.body.classList.contains("told")); });
addEventListener("click", (e) => { if (!e.target.closest("#story")) story(false); });
addEventListener("keydown", (e) => { if (e.key === "Escape") story(false); });

// ---- knockout ----
let view = null, line = [], shown = "", busy = 0;
async function knock() {
  if (mode !== "knock" || open()) return;
  line = standing(my.order, my.duels);
  const over = line.length < 2, ids = over ? line : line.slice(0, 2), key = ids.join();
  $("#choose").hidden = over; $("#champ").hidden = !over;
  $("#champ p").textContent = `The last Lincoln standing. ${label(line[0])} is now first in your ranking.`;
  $("#left strong").textContent = `${line.length} left`; $("#undo").disabled = !my.duels.length;
  if (key === shown) return;
  shown = key; const turn = ++busy;
  $("#stage").classList.add("busy"); $("#wait").textContent = "Bringing out the busts…"; $$(".pick").forEach((b) => { b.disabled = true; });
  try {
    if (!V) throw new Error("no 3D");
    view ??= new V.Viewer($("#view"), 2);
    const busts = await Promise.all(ids.map((id) => V.load(by.get(id))));
    if (turn !== busy) return;
    view.solo = over; view.set(0, null); view.set(1, null); busts.forEach((b, i) => view.set(i, b)); view.reset(); view.sign(false); view.size(); view.draw();
    $("#stage").classList.remove("busy"); $$(".pick").forEach((b) => { b.disabled = false; });
    for (const id of line.slice(2, 4)) V.load(by.get(id)).catch(() => {}); // the next pair is already known
  } catch (err) {
    if (turn !== busy) return;
    console.error(err); shown = ""; $("#wait").textContent = V ? "A bust did not arrive. Reload the page to try again." : "Your browser could not start 3D graphics. The gallery and the tier list still work.";
  }
}
function judge(i) {
  if (mode !== "knock" || open() || line.length < 2 || $(".pick").disabled) return;
  my.duels.push([line[i], line[1 - i]]);
  const left = standing(my.order, my.duels);
  change(left.length === 1 ? crown(my.picks, left[0]) : my.picks);
}
$$(".pick").forEach((b) => b.addEventListener("click", () => judge(Number(b.dataset.pick))));
$("#undo").addEventListener("click", () => { my.duels.pop(); change(my.picks); });
$("#replay").addEventListener("click", () => { my.duels = []; change(my.picks); });
$("#to-tiers").addEventListener("click", () => go("tiers"));
addEventListener("keydown", (e) => {
  if (mode !== "knock" || $("#look").open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("[role=tab],.site-topbar")) return;
  if (e.key === "ArrowLeft") judge(0); else if (e.key === "ArrowRight") judge(1);
});

// ---- the bar: ranking, how far you are, send ----
function bar() {
  const n = my.picks.length, d = my.duels.length, ready = n + d >= LEAST;
  $("#bar").hidden = open(); if (open()) return;
  $("#shelf").hidden = mode !== "gallery"; $("#tray").hidden = mode !== "tiers";
  const ol = $("#shelf ol"), x = ol.scrollLeft; ol.replaceChildren(...my.picks.map((p, i) => chip(p[0], i + 1))); ol.scrollLeft = x;
  const did = [n && `${n} of ${entries.length} rated`, d && `${plural(d, "knockout match", "knockout matches")}`].filter(Boolean).join(", ");
  $("#note").textContent = ready ? `${did}. The names stay covered until you send.` : did ? `${did}. ${LEAST - n - d} more to go before you can send.` : mode === "tiers" ? "Drag the busts into the tiers. Three are enough to send." : `Rate at least ${LEAST} busts to send your ballot.`;
  $("#send").disabled = !ready;
}
$("#send").addEventListener("click", async () => {
  const b = $("#send"); b.disabled = true; $("#note").textContent = "Sending…";
  try {
    const r = await fetch("/api/lincoln", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "ballot", voter, picks: my.picks, duels: my.duels }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 429 ? "Too many ballots came from your network today. Try again tomorrow." : r.status === 400 ? "This page is out of date. Reload it, then send again: your ballot is kept." : j.error);
    reveal(true); await count(true);
  } catch (err) { console.error(err); b.disabled = false; $("#note").textContent = /^(Too|This)/.test(err.message) ? err.message : "Your ballot could not be sent. It is kept here, so try again in a moment."; }
});
function reveal(sent) {
  my.seen = entries.map((e) => e.id); my.sent = sent || my.sent; save();
  if (mode === "knock") mode = "gallery";
  draw(); if (sent) $("#play").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
$("#uncover").addEventListener("click", () => reveal(false));
$("#again").addEventListener("click", () => { my.seen = null; save(); draw(); scrollTo(0, 0); });

// ---- the three ways ----
let mode = keep.get("lincoln-mode"); if (!["gallery", "knock", "tiers"].includes(mode)) mode = "gallery";
function go(m) {
  // Into the tier list the words at the top slide away to the right (on a phone, into the menu), and back out of it.
  const s = $("#story"), was = s.getBoundingClientRect(), turned = (m === "tiers") !== (mode === "tiers");
  mode = m; keep.set("lincoln-mode", m); story(false); if (turned && m === "tiers") scrollTo(0, 0); draw();
  if (!turned || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const now = s.getBoundingClientRect(), menu = getComputedStyle($("#more")).display !== "none", ease = { duration: 420, easing: "cubic-bezier(.3,.7,.2,1)" };
  if (menu && m === "tiers") s.animate([{ visibility: "visible", opacity: 1, transform: "none" }, { visibility: "visible", opacity: 0, transform: "translateX(100%)" }], ease);
  else if (menu || was.width < innerWidth) s.animate([{ transform: `translate(${was.left + was.width / 2 - now.left - now.width / 2}px,${was.top - now.top}px)` }, { transform: "none" }], ease);
}
$$("#modes button").forEach((b, i, all) => {
  b.addEventListener("click", () => go(b.dataset.mode));
  b.addEventListener("keydown", (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; const live = all.filter((x) => !x.hidden), to = live[(live.indexOf(b) + d + live.length) % live.length]; go(to.dataset.mode); to.focus(); });
});
function draw() {
  if (open() && mode === "knock") mode = "gallery";
  $$("#modes button").forEach((b) => { const on = b.dataset.mode === mode; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; b.hidden = open() && b.dataset.mode === "knock"; $(`#${b.dataset.mode}`).hidden = !on; });
  $("#play").dataset.mode = mode; document.body.classList.toggle("open", open());
  $("#ask").textContent = !open() ? `${new Set(entries.map((e) => e.modelId)).size} AI models carved these ${entries.length} marble Abraham Lincolns. Judge them before you see the names.`
    : my.sent ? "Your ballot is in. Here is who carved what, in your order." : "Here is who carved what.";
  const late = open() ? entries.filter((e) => !my.seen.includes(e.id)).length : 0;
  $("#fresh").hidden = !late; $("#fresh span").textContent = `${plural(late, "new bust")} came in since you were here.`;
  if (mode === "gallery") wall(); if (mode === "tiers") tiers(); if (mode === "knock") knock();
  bar(); fit(); $("#cover").hidden = open(); $("#open").hidden = !open();
  if ($("#look").open && at) $("#l-rate").replaceChildren(rating(at));
}
draggable($("#play"), {
  can: () => !open(),
  drop: (id, list, nth) => change(list === "tray" ? rate(my.picks, id, null) : list === "shelf" ? move(my.picks, id, nth) : place(my.picks, id, Number(list), nth)),
});

// ---- standings ----
let totals = { ballots: 0, pairs: [], busts: {} }, online = true;
async function count(fresh) {
  try { const r = await fetch("/api/lincoln" + (fresh ? `?t=${Date.now()}` : "")); if (!r.ok) throw new Error(r.status); totals = await r.json(); online = true; }
  catch (err) { online = false; console.error(err); }
  table();
}
function table() {
  $("#tally").textContent = !online ? "The ballots cannot be read right now." : `${plural(totals.ballots, "ballot")} so far on ${plural(entries.length, "bust")}.`;
  $("#table").replaceChildren(...standings(entries.map((e) => e.id), totals.pairs).map((r, i) => {
    const e = by.get(r.id), tr = el("tr"), name = el("td"), b = el("button", e.model), pic = el("td", null, "pic"), img = el("img"), score = el("td", r.votes ? r.score : "–", "num score");
    const [rated = 0, sum = 0, firsts = 0] = totals.busts[e.id] ?? [], mean = rated ? sum / rated : null, tier = el("td", mean === null ? "–" : TIERS[Math.round(mean)], "num tierof");
    img.src = thumb(e); img.alt = ""; img.width = 84; img.height = 96; img.loading = "lazy"; pic.append(img);
    b.addEventListener("click", (ev) => { ev.stopPropagation(); look(e.id); });
    name.append(b, el("small", made(e, e.maker)));
    if (r.votes) score.append(el("small", `± ${r.give}`));
    if (mean !== null) tier.append(el("small", plural(rated, "rating")));
    tr.append(el("td", r.votes ? i + 1 : "–", "rank"), pic, name, score, tier, el("td", firsts || "–", "num"));
    tr.addEventListener("click", () => look(e.id));
    return tr;
  }));
}

// ---- one bust, close up ----
let near = null, at = null;
// Previous and Next: from the tier list down through the tiers, then the busts still waiting; in the gallery as they hang.
const path = () => { const r = my.picks.map((p) => p[0]); return open() || mode === "tiers" ? [...r, ...my.order.filter((id) => !r.includes(id))] : my.order; };
async function look(id) {
  const d = $("#look"), e = by.get(id), known = open() && my.seen.includes(id); at = id;
  $("#l-name").textContent = label(id); $("#l-rate").replaceChildren(rating(id));
  $("#l-maker").textContent = known ? `Carved by ${e.model} (${e.maker})` : "Drag it to turn it. Who carved it stays covered until you send your ballot.";
  $("#l-say").hidden = $("#l-facts").hidden = $("#l-files").hidden = !known;
  if (known) {
    $("#l-say").textContent = `“${e.statement}”`;
    const day = (d) => new Date(d + "T12:00").toLocaleDateString("en-US", { dateStyle: "long" });
    const facts = [["Model", e.modelId], ["Released", e.released && day(e.released)], ["Effort", e.effort || "no such setting"], ["Cost at API prices", price(e)], ["Worked in", e.harness], ["Time taken", e.minutes && span(e.minutes)], ["Carved on", day(e.date)], ["Triangles", e.triangles.toLocaleString("en-US")]];
    $("#l-facts").replaceChildren(...facts.filter((f) => f[1]).flatMap(([k, v]) => [el("dt", k), el("dd", v)]));
    $("#l-files").replaceChildren(...[["Sculta source", "bust.sculta"], e.script && ["Script that wrote it", e.script], ["3D file (GLB)", "bust.glb"]].filter(Boolean).map(([t, f]) => { const a = el("a", t); a.href = `busts/${e.id}/${f}`; a.download = `lincoln-${e.id}-${f}`; return a; }));
  }
  if (!d.open) d.showModal(); d.scrollTop = 0;
  if (!V) return;
  try {
    near ??= new V.Viewer($("#l-view"), 1); near.set(0, null); near.draw(); $("#l-view").classList.add("busy");
    const b = await V.load(e); if (at !== id) return;
    // A bust can stand in one place only: while it is in here, it is off the stage.
    $("#l-view").classList.remove("busy"); near.size(); near.set(0, b); near.reset(); near.sign(known); near.turnRound();
    const all = path(); V.load(by.get(all[(all.indexOf(id) + 1) % all.length])).catch(() => {});
  } catch (err) { console.error(err); }
}
const step = (d) => { const all = path(); look(all[(all.indexOf(at) + d + all.length) % all.length]); };
$("#l-prev").addEventListener("click", () => step(-1)); $("#l-next").addEventListener("click", () => step(1));
$("#look").addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1); });
$("#look").addEventListener("close", () => { near?.set(0, null); at = null; shown = ""; knock(); });
$("#l-close").addEventListener("click", () => $("#look").close());
$("#look").addEventListener("click", (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); });

save(); draw(); count();
if (local) window.__lt = { V, entries, go, judge, look, change, reveal, rate, place, draw, get my() { return my; }, get view() { return view; }, get near() { return near; }, get line() { return line; } };

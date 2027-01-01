// Opening Night: the library, the trainer and the memory (spaced review, kept in this browser only).
import { OPENINGS, CATEGORIES, load, numbered } from "./lines.js";
import { STARTERS } from "./openings.js";
import { Position } from "./chess.js";
import { Board } from "./board.js";
import { installSprite, miniBoard } from "./pieces.js";

const $ = (id) => document.getElementById(id), DAY = 864e5;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const LEVEL = ["", "Easy", "Medium", "Hard"], COLOR = { w: "White", b: "Black" };
// Days until a line comes back after 1, 2, 3... clean drills. A line counts as learned from REST = 3 on.
const GAPS = [0, 1, 3, 7, 16, 35, 90], LEARNED = 3, REPLY_MS = 480;

/* ---------- memory ---------- */
const KEY = "opening-night-v1";
let save = { cards: {}, sound: true };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.cards) save = { ...save, ...s }; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const cardKey = (id, slug, side) => `${id}/${slug}/${side}`;
const boxOf = (id, slug, side) => save.cards[cardKey(id, slug, side)]?.box || 0;
function grade(id, slug, side, clean) {
  const k = cardKey(id, slug, side), c = save.cards[k] || { box: 0, due: 0 }, early = c.due > Date.now();
  // Repeating a line before it is due keeps it, but doesn't push it further away.
  if (clean) { if (!early || !c.box) c.box = Math.min(c.box + 1, GAPS.length - 1); if (!early) c.due = Date.now() + GAPS[c.box] * DAY - DAY / 4; }
  else { c.box = Math.max(1, c.box - 2); c.due = Date.now() + 6e5; }
  save.cards[k] = c; store();
  return c;
}
function dueCards() {
  return Object.entries(save.cards).filter(([, c]) => c.due <= Date.now()).sort((a, b) => a[1].due - b[1].due)
    .map(([k]) => { const [id, slug, side] = k.split("/"); return { id, slug, side }; })
    .filter((c) => load(c.id)?.lines.some((l) => l.slug === c.slug));
}
const inWords = (c) => { const d = Math.round((c.due - Date.now()) / DAY); return d < 1 ? "in a few minutes" : d === 1 ? "tomorrow" : `in ${d} days`; };

/* ---------- sound ---------- */
let audio;
function tick(kind) {
  if (!save.sound) return;
  try {
    audio ||= new AudioContext(); if (audio.state === "suspended") audio.resume();
    const t = audio.currentTime, note = (f, at, len, vol, type = "triangle") => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + at + len);
      g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(0.0008, t + at + len);
      o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + len);
    };
    if (kind === "move") note(260, 0, 0.07, 0.16);
    if (kind === "take") { note(330, 0, 0.05, 0.16); note(190, 0.03, 0.09, 0.18); }
    if (kind === "no") note(130, 0, 0.16, 0.14, "sine");
    if (kind === "done") [392, 494, 587].forEach((f, i) => note(f, i * 0.09, 0.3, 0.09, "sine"));
  } catch {}
}
const soundLabel = () => { $("sound").textContent = save.sound ? "♪ Sound on" : "♪ Sound off"; $("sound").setAttribute("aria-pressed", save.sound); };
$("sound").onclick = () => { save.sound = !save.sound; store(); soundLabel(); tick("move"); };

/* ---------- library ---------- */
const view = { cat: "", side: "", q: "" };
const dots = (o, side) => o.lines.map((l) => `<i class="b${Math.min(3, boxOf(o.id, l.slug, side))}"></i>`).join("");
const learned = (o, side) => o.lines.filter((l) => boxOf(o.id, l.slug, side) >= LEARNED).length;
function tile(id) {
  const o = load(id), known = learned(o, o.side);
  const shown = o.lines[0].plies.slice(0, Math.min(o.thumb.before.full * 2 - (o.thumb.before.turn === "w" ? 1 : 0), 7)).map((p) => p.san);
  return `<a class="tile" href="#/${o.id}">${miniBoard(o.thumb.after, o.side, o.thumb.move)}
    <span class="tx"><b>${esc(o.name)}</b><span class="mv">${o.cat === "trap" ? "Miniatures" : esc(numbered(shown))}</span>
    <span class="meta"><span class="who ${o.side}">${COLOR[o.side]}</span> ${LEVEL[o.level]}, ${o.lines.length} lines</span>
    <span class="dots" role="img" aria-label="${known} of ${o.lines.length} lines learned">${dots(o, o.side)}</span></span></a>`;
}
function drawLibrary() {
  const due = dueCards().length, begun = Object.keys(save.cards).length;
  const total = Object.values(save.cards).filter((c) => c.box >= LEARNED).length;
  $("today").innerHTML = begun
    ? `${due ? `<a class="go" href="#/review">Review ${due} ${due === 1 ? "line" : "lines"}</a>` : ""}<span class="tally">${due ? "" : "Nothing to review right now. "}${begun} ${begun === 1 ? "line" : "lines"} started, ${total} learned.</span>`
    : `<span class="tally">New here? Good first picks:</span> ${STARTERS.map((s) => `<a class="pick" href="#/${s.id}"><b>${esc(load(s.id).name)}</b><span>${esc(s.why)}</span></a>`).join("")}`;
  $("cats").innerHTML = [{ id: "", name: "All" }, ...CATEGORIES].map((c) => `<button type="button" data-cat="${c.id}" aria-pressed="${view.cat === c.id}">${esc(c.name)}</button>`).join("");
  const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), q = plain(view.q.trim());
  const hit = (o) => (!view.cat || o.cat === view.cat) && (!view.side || o.side === view.side) &&
    (!q || plain([o.name, o.eco, o.blurb, ...o.lines.map((l) => l[0])].join(" ")).includes(q));
  $("shelf").innerHTML = CATEGORIES.map((c) => {
    const list = OPENINGS.filter((o) => o.cat === c.id && hit(o));
    return list.length ? `<section><header><h2>${esc(c.name)}</h2><span class="mv">${esc(c.moves)}</span><p>${esc(c.about)}</p></header><div class="tiles">${list.map((o) => tile(o.id)).join("")}</div></section>` : "";
  }).join("") || `<p class="none">No opening matches that. <button type="button" id="clear">Show everything</button></p>`;
}
$("cats").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; view.cat = b.dataset.cat; drawLibrary(); $("cats").querySelector('[aria-pressed="true"]').focus(); };
$("sides").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; view.side = b.dataset.side; for (const x of $("sides").children) x.setAttribute("aria-pressed", x === b); drawLibrary(); };
$("find").oninput = (e) => { view.q = e.target.value; drawLibrary(); };
$("shelf").onclick = (e) => { if (e.target.id !== "clear") return; view.cat = view.q = ""; $("find").value = ""; $("sides").firstElementChild.click(); };

/* ---------- trainer ---------- */
let board, t = null, timer = 0;
const sidePref = {};
const line = () => t.o.lines[t.i];
const label = (k, san) => `${Math.floor(k / 2) + 1}${k % 2 ? "…" : "."}${san}`;

function open(id, slug, mode, side, queue) {
  const o = load(id);
  if (!o) { location.hash = "#/"; return; }
  let i = o.lines.findIndex((l) => l.slug === slug);
  if (i < 0) i = 0;
  sidePref[id] = side || sidePref[id] || o.side;
  t = { o, i, side: o.fixed ? o.side : sidePref[id], mode: mode || "learn", queue: queue || null, hidden: false };
  if (t.mode === "mix") pickMix();
  $("library").hidden = true; $("trainer").hidden = false;
  document.title = `${o.name} | Opening Night`;
  begin();
}
function pickMix() {
  // Lines you know least come up most often.
  const w = t.o.lines.map((l, i) => (i === t.last && t.o.lines.length > 1 ? 0 : 5 - Math.min(4, boxOf(t.o.id, l.slug, t.side))));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  t.i = Math.max(0, w.findIndex((x) => (r -= x) < 0));
  t.last = t.i; t.hidden = true;
}
function begin() {
  clearTimeout(timer);
  Object.assign(t, { ply: 0, misses: 0, now: 0, peek: null, over: false, say: null });
  board.orient(t.side); board.set(new Position(), null);
  drawTrainer(); next();
}
const isMine = (k) => (k % 2 ? "b" : "w") === t.side;
function next() {
  board.arrow(null); board.mark(-1);
  const plies = line().plies;
  if (t.ply >= plies.length) return finish();
  const mine = isMine(t.ply);
  board.enable(mine);
  if (mine) { t.now = 0; if (t.mode === "learn") board.arrow(plies[t.ply].move); }
  else timer = setTimeout(advance, t.ply ? REPLY_MS : REPLY_MS + 200);
  drawCoach();
}
function advance() {
  const p = line().plies[t.ply];
  t.ply++;
  board.set(p.after, p.move, true);
  tick(/x/.test(p.san) ? "take" : "move");
  drawMoves(); next();
}
function tried(m) {
  const plies = line().plies, want = plies[t.ply], pos = want.before, san = pos.san(m);
  if (san === want.san) { t.say = null; return advance(); }
  // A different book move: fine, but it belongs to another line.
  const sofar = plies.slice(0, t.ply).map((p) => p.san).join(" ");
  const j = t.o.lines.findIndex((l) => l.plies[t.ply]?.san === san && !l.plies[t.ply].bad && l.plies.slice(0, t.ply).map((p) => p.san).join(" ") === sofar);
  if (j >= 0 && t.mode === "mix") { t.i = j; t.say = null; return advance(); }
  if (j >= 0) t.say = { kind: "book", text: `${san} is a book move too, from the line "${t.o.lines[j].name}". This line goes another way.` };
  else {
    t.now++; if (t.mode !== "learn") t.misses++;
    t.say = { kind: "wrong", text: `${san} isn't the move here.` };
    board.shake(); tick("no");
    if (t.now >= 2) board.mark(want.move.from);
    if (t.now >= 3) board.arrow(want.move);
  }
  board.set(pos, plies[t.ply - 1]?.move || null);
  if (t.now >= 2) board.mark(want.move.from);
  drawCoach();
}
function finish() {
  board.enable(false); t.over = true; t.hidden = false;
  if (t.mode !== "learn") t.card = grade(t.o.id, line().slug, t.side, !t.misses);
  if (t.queue) t.queue = dueCards();
  tick("done"); drawTrainer(); drawCoach();
}
function hint() {
  const want = line().plies[t.ply];
  t.now++; t.misses++;
  if (t.now >= 2) board.arrow(want.move);
  board.mark(want.move.from);
  t.say = { kind: "hint", text: t.now >= 2 ? `The move is ${want.san}. This run won't count as clean.` : "It's the marked piece. This run won't count as clean." };
  drawCoach();
}

function drawTrainer() {
  const { o } = t;
  $("t-name").textContent = o.name;
  $("t-blurb").textContent = o.blurb;
  for (const b of $("modes").children) b.setAttribute("aria-pressed", b.dataset.mode === t.mode);
  $("swap").hidden = !!o.fixed;
  $("swap").textContent = `Playing ${COLOR[t.side]}. Switch`;
  $("lines").innerHTML = o.lines.map((l, i) => {
    const box = boxOf(o.id, l.slug, t.side), on = i === t.i && !t.hidden;
    const state = box >= LEARNED ? "learned" : box ? "started" : "new";
    return `<a href="#/${o.id}/${l.slug}/${t.mode === "drill" ? "drill" : "learn"}" ${on ? 'aria-current="true"' : ""}><i class="b${Math.min(3, box)}"></i><span>${esc(l.name)}</span><small>${state}</small></a>`;
  }).join("");
  $("plans").innerHTML = `<h2>The plans</h2><p><b>White</b> ${esc(o.white)}</p><p><b>Black</b> ${esc(o.black)}</p>`;
  drawMoves();
}
function drawMoves() {
  const plies = line().plies.slice(0, t.ply), at = t.peek ?? t.ply;
  let out = "";
  plies.forEach((p, k) => {
    if (k % 2 === 0) out += `<li><span>${k / 2 + 1}.</span>`;
    out += `<button type="button" data-k="${k + 1}" ${at === k + 1 ? 'aria-current="true"' : ""}>${p.san}${p.bad ? "?" : ""}</button>`;
    if (k % 2 || k === plies.length - 1) out += "</li>";
  });
  $("moves").innerHTML = out;
  $("moves").scrollTop = 1e6;
}
function said(k) {
  const p = line().plies[k];
  return `<p class="ply"><b>${label(k, p.san)}${p.bad ? "?" : ""}</b> ${esc(p.note || (p.bad ? "A mistake." : ""))}</p>`;
}
function drawCoach() {
  const plies = line().plies, L = line(), title = t.hidden ? "Surprise line" : L.name;
  const top = `<h3><span>${esc(t.o.name)}: </span>${esc(title)}</h3>`;
  let body = "", acts = "";
  if (t.peek !== null) {
    body = (t.peek ? said(t.peek - 1) : "<p>The starting position.</p>");
    acts = '<button type="button" class="go" data-act="resume">Back to the line</button>';
  } else if (t.over) {
    const last = plies.at(-1), fen = last.after.fen().replaceAll(" ", "_");
    if (t.mode === "learn") {
      body = `<p class="big">That's the line.</p>${last.note ? said(plies.length - 1) : ""}<p>Now play it from memory. One clean run and it goes into your reviews.</p>`;
      acts = '<button type="button" class="go" data-act="drill">Drill it now</button>';
    } else {
      body = t.misses
        ? `<p class="big">${t.misses} ${t.misses === 1 ? "slip" : "slips"}.</p><p>Go again while it's fresh. It'll come back for review ${inWords(t.card)}.</p>`
        : `<p class="big">Clean run.</p>${last.note ? said(plies.length - 1) : ""}<p>Next review ${inWords(t.card)}.</p>`;
      acts = t.queue ? (t.queue.length ? `<button type="button" class="go" data-act="queue">Next review (${t.queue.length} left)</button>` : '<a class="go" href="#/">Reviews done</a>')
        : t.misses ? '<button type="button" class="go" data-act="again">Go again</button>'
        : t.mode === "mix" ? '<button type="button" class="go" data-act="mix">Another surprise</button>'
        : '<button type="button" class="go" data-act="nextline">Next line</button>';
    }
    if (!/data-act="again"/.test(acts)) acts += '<button type="button" data-act="again">Repeat</button>';
    acts += `<a href="https://lichess.org/analysis/standard/${esc(fen)}?color=${t.side === "w" ? "white" : "black"}" target="_blank" rel="noopener">Analyse on Lichess</a>`;
  } else {
    const mine = isMine(t.ply), k = t.ply;
    // What was just played, then what is wanted now.
    if (mine && t.mode !== "learn" && k >= 2 && plies[k - 2].note) body += said(k - 2);
    if (mine && k >= 1) body += said(k - 1);
    if (!mine && k >= 1) body += said(k - 1);
    if (mine && t.mode === "learn") body += `<p class="you"><b>Play ${label(k, plies[k].san)}</b> ${esc(plies[k].note)}</p>`;
    else if (mine) body += `<p class="you"><b>Your move.</b> ${k === 0 ? `You're ${COLOR[t.side]}.` : ""}</p>`;
    else if (!k) body += `<p>You're ${COLOR[t.side]}. ${COLOR[t.side === "w" ? "b" : "w"]} moves first.</p>`;
    if (t.say && mine) body += `<p class="say ${t.say.kind}">${esc(t.say.text)}</p>`;
    if (t.mode !== "learn") acts = `<button type="button" data-act="hint" ${mine ? "" : "disabled"}>${t.now ? "Show the move" : "Hint"}</button>`;
    acts += `<button type="button" data-act="again" ${k ? "" : "disabled"}>Start over</button>`;
  }
  $("coach").innerHTML = top + body;
  $("actions").innerHTML = acts;
}
function peek(k) {
  k = Math.max(0, Math.min(t.ply, k));
  clearTimeout(timer);
  if (k === t.ply) return resume();
  t.peek = k;
  board.enable(false); board.arrow(null); board.mark(-1);
  const p = line().plies[k - 1];
  board.set(p ? p.after : new Position(), p?.move || null);
  drawMoves(); drawCoach();
}
function resume() {
  if (t.peek === null) return;
  t.peek = null;
  const p = line().plies[t.ply - 1];
  board.set(p ? p.after : new Position(), p?.move || null);
  drawMoves();
  if (t.over) drawCoach(); else next();
}
const go = (slug, mode) => { const h = `#/${t.o.id}/${slug}/${mode}`; if (location.hash === h) open(t.o.id, slug, mode, t.side); else location.hash = h; };
const act = {
  hint, resume, again() { t.queue = null; begin(); },
  drill() { go(line().slug, "drill"); }, mix() { pickMix(); begin(); },
  nextline() { go(t.o.lines[(t.i + 1) % t.o.lines.length].slug, "learn"); },
  queue() { const c = t.queue[0]; open(c.id, c.slug, "drill", c.side, t.queue); },
};
$("actions").onclick = (e) => { const b = e.target.closest("[data-act]"); if (b) act[b.dataset.act](); };
$("moves").onclick = (e) => { const b = e.target.closest("button"); if (b) peek(+b.dataset.k); };
$("modes").onclick = (e) => { const b = e.target.closest("button"); if (b) go(line().slug, b.dataset.mode); };
$("swap").onclick = () => { sidePref[t.o.id] = t.side = t.side === "w" ? "b" : "w"; t.queue = null; begin(); };
addEventListener("keydown", (e) => {
  if (!t || $("trainer").hidden || /INPUT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "ArrowLeft") { e.preventDefault(); peek((t.peek ?? t.ply) - 1); }
  if (e.key === "ArrowRight" && t.peek !== null) { e.preventDefault(); peek(t.peek + 1); }
  if (e.key === "h" && !t.over && t.mode !== "learn" && t.peek === null && isMine(t.ply)) hint();
});

/* ---------- pages ---------- */
let scroll = 0;
function route() {
  clearTimeout(timer);
  const [id, slug, mode] = location.hash.replace(/^#\/?/, "").split("/");
  if (!id) {
    t = null; $("trainer").hidden = true; $("library").hidden = false;
    document.title = "Opening Night: Chess Opening Trainer";
    drawLibrary(); scrollTo(0, scroll); return;
  }
  if (!$("library").hidden) scroll = scrollY;
  const fresh = $("trainer").hidden;
  if (id === "review") {
    const due = dueCards();
    if (!due.length) { location.replace("#/"); return; }
    open(due[0].id, due[0].slug, "drill", due[0].side, due);
  } else open(id, slug, ["learn", "drill", "mix"].includes(mode) ? mode : "learn");
  if (fresh && t) { scrollTo(0, 0); $("t-name").focus({ preventScroll: true }); }
}
installSprite(); soundLabel();
board = new Board($("board"), tried);
addEventListener("hashchange", route);
route();

if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__on = {
  get t() { return t; }, board, save, load, OPENINGS,
  right: () => tried(line().plies[t.ply].move),                       // play the wanted move
  flush: () => { while (t && !t.over && !isMine(t.ply)) { clearTimeout(timer); advance(); } }, // the reply, without waiting
};

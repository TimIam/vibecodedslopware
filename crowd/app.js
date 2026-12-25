// Crowd Slop, the page: the "High slop scores" look (mockups/crowd-slop/b.html, picked by Tim 2026-12-17).
// Everything people wrote goes on the page through textContent (el() in core.js), never as HTML.
import { $, act, ago, config, devSignIn, el, loadBoard, session, signInWithGoogle, signOut, takeFragment } from "./core.js";
import { Slop } from "./slop.js";

const ST = {
  open: ["OPEN", "var(--g4)"], approved: ["QUEUED", "var(--amber)"], building: ["BUBBLING", "var(--sky)"],
  shipped: ["SERVED", "var(--lilac)"], rejected: ["DRAINED", "var(--pink)"], hidden: ["HIDDEN", "var(--dim)"],
};
const HUE = { approved: "hue-rotate(-70deg) saturate(1.3)", building: "hue-rotate(95deg)", shipped: "hue-rotate(160deg)", rejected: "grayscale(1)", hidden: "grayscale(1) brightness(.6)" };
const TABS = [
  ["hot", "Hot slop", (i) => i.status === "open"],
  ["new", "Fresh", (i) => i.status === "open"],
  ["queue", "In the pot", (i) => i.status === "approved" || i.status === "building"],
  ["ship", "Served", (i) => i.status === "shipped"],
  ["rej", "Drain", (i) => i.status === "rejected"],
];
const HIDDEN_TAB = ["hidden", "Hidden", (i) => i.status === "hidden"];
const ORD = ["1ST", "2ND", "3RD"];

let state = { me: null, ideas: [], threshold: 1 };
let tab = new URLSearchParams(location.search).get("tab") || "hot";
let busy = false;

// A home page card's lightbulb links here as /crowd/?for=<name>: open the form with that name filled in.
// Google sends people back to a bare /crowd/, so the name waits in sessionStorage while they sign in.
const PITCH_KEY = "crowdslop-pitch";
const BODY_HINT = $("c-body").placeholder;
let pitch = new URLSearchParams(location.search).get("for");
let prefix = "";
try { pitch ??= sessionStorage.getItem(PITCH_KEY); sessionStorage.removeItem(PITCH_KEY); } catch {}
if (pitch != null) pitch = pitch.replace(/\s+/g, " ").trim().slice(0, 50);

function openPitch() {
  if (pitch == null) return;
  if (!state.me) { say(`Sign in with Google to submit your idea${pitch ? ` for ${pitch}` : ""}.`, true); return; }
  if (state.me.banned) return;
  const name = pitch;
  pitch = null;
  const url = new URL(location.href);
  url.searchParams.delete("for");
  history.replaceState(null, "", url);
  say("");
  openCompose(name);
}

function say(text, ok = false) {
  const m = $("msg");
  m.hidden = !text;
  m.textContent = text || "";
  m.className = ok ? "msg ok" : "msg";
}

// ---------------------------------------------------------------------------------------------
function bucket(level, status, flies = level > 0.6) {
  const c = el("canvas", { "aria-hidden": "true" });
  if (HUE[status]) c.style.filter = HUE[status];
  c._slop = { level, flies };
  return c;
}

function adminBar(i) {
  const set = (status, label, cls, ask) => el("button", {
    class: cls, type: "button", text: label,
    onclick: async () => {
      let extra = {};
      if (ask === "url") {
        const url = prompt("Link to the shipped thing (https://…)", i.url || "https://vibecodedslopware.com/");
        if (url == null) return;
        extra.url = url.trim();
      } else if (ask === "note") {
        const note = prompt("A note shown on the card (optional)", "");
        if (note == null) return;
        if (note.trim()) extra.note = note.trim();
      }
      await run(() => act({ action: "set", id: i.id, status, ...extra }), `${label}: “${i.title}”`);
    },
  });
  const ban = el("button", {
    class: "ban", type: "button", text: `Ban ${i.author}`,
    onclick: async () => {
      const reason = prompt(`Ban ${i.author} (${i.author_email || "unknown email"})? Their ideas leave the board and they can't post or vote.\n\nReason (only moderators see it):`, "");
      if (reason == null) return;
      await run(() => act({ action: "ban", target: i.author_id, banned: true, reason: reason.trim() }), `${i.author} is banned`);
    },
  });
  const btns = {
    open: [set("approved", "Approve", "ok"), set("rejected", "Reject", "no", "note"), set("hidden", "Hide", ""), i.mine ? null : ban],
    approved: [set("open", "Un-approve", "no"), set("building", "Mark building", ""), set("rejected", "Reject", "no", "note")],
    building: [set("shipped", "Mark shipped", "ok", "url"), set("approved", "Back to the queue", "no")],
    shipped: [set("shipped", "Edit link", "", "url")],
    rejected: [set("open", "Restore", ""), set("hidden", "Hide", ""), i.mine ? null : ban],
    hidden: [set("open", "Restore", ""), i.mine ? null : ban],
  }[i.status] || [];
  return el("div", { class: "admin" }, ...btns,
    el("span", { class: "meta-admin", text: `#${i.id} · ${i.author_email || "?"}${i.author_banned ? " · BANNED" : ""}` }));
}

function row(i, k, max) {
  const [lab, c] = ST[i.status] || ST.open;
  const lv = max ? i.votes / max : 0;
  const signedIn = !!state.me;
  let left;
  if (i.status === "open") {
    const title = !signedIn ? "Sign in with Google to vote" : state.me.banned ? "You can't vote here" : i.voted ? "Take your ladle back" : "Ladle slop on this idea";
    left = el("button", {
      class: `vote${i.voted ? " on" : ""}`, type: "button", "aria-pressed": String(!!i.voted), title,
      disabled: !signedIn || state.me?.banned,
      onclick: () => vote(i),
    }, bucket(lv, i.status), el("b", { text: !signedIn ? "SIGN IN" : i.voted ? "LADLED" : "+1 LADLE" }));
  } else {
    left = el("div", { class: "lock" }, bucket(lv, i.status), lab);
  }

  const meta = el("div", { class: "meta" }, el("span", { class: "badge", text: lab }), `${i.author} · ${ago(i.created_at)}`);
  if (i.status === "approved") {
    const pos = state.ideas.filter((x) => x.status === "approved").sort((a, b) => Date.parse(a.decided_at) - Date.parse(b.decided_at)).findIndex((x) => x.id === i.id);
    meta.append(" · ", el("span", { style: `color:${c}`, text: `${pos < 3 ? ORD[pos].toLowerCase() : `${pos + 1}th`} in line for Claude` }));
  }
  if (i.status === "building") meta.append(" · ", el("span", { style: `color:${c}`, text: `Claude picked it up ${ago(i.picked_at)}` }));
  if (i.status === "shipped" && i.url) meta.append(" · ", el("a", { href: i.url, text: "Play it →", rel: "noopener" }));
  if (i.status === "open" && state.me?.moderator && i.votes >= state.threshold) meta.append(" · ", el("span", { class: "waiting", text: "waiting for your yes" }));
  if (i.note) meta.append(el("span", { class: i.status === "rejected" ? "why" : "why note", text: `“${i.note}”` }));
  if (i.mine && i.status === "open") {
    meta.append(" · ", el("button", { class: "btn link", type: "button", text: "withdraw", onclick: () => withdraw(i) }));
  }

  return el("article", { class: `row r${k + 1}${i.mine ? " mine" : ""}${i.status === "hidden" ? " hidden-idea" : ""}`, style: `--c:${c}` },
    el("div", { class: "rank", text: k < 3 ? ORD[k] : `${k + 1}TH` }),
    left,
    el("div", { class: "info" }, el("h3", { text: i.title }), i.body ? el("p", { text: i.body }) : null, meta),
    el("div", { class: "meter" },
      el("div", { class: "lbl" }, el("span", { text: "LITRES OF SLOP" }), el("b", { text: String(i.votes) })),
      el("div", { class: "tube" }, el("i", { style: `--w:${Math.max(3, lv * 100)}%` }))),
    state.me?.moderator ? adminBar(i) : null);
}

function who(cfg) {
  const box = $("who");
  box.replaceChildren();
  if (state.me) {
    const pitch = el("button", { class: "btn", type: "button", text: "Insert idea", disabled: state.me.banned, onclick: () => openCompose() });
    box.append(
      el("span", {}, "PLAYER 1: ", el("b", { text: `${state.me.name}${state.me.moderator ? " (ADMIN)" : ""}`.toUpperCase() }), " ",
        state.me.banned ? null : el("button", { class: "btn link", type: "button", text: "change name", onclick: () => rename() })),
      state.me.banned ? el("span", { class: "why", text: "You can no longer post or vote here." }) : pitch,
      el("button", { class: "btn link", type: "button", text: "sign out", onclick: async () => { await signOut(); await refresh(); } }));
    return;
  }
  if (cfg.mode === "unconfigured") { box.append(el("span", { text: "The cabinet is unplugged right now. Try again soon." })); return; }
  if (cfg.mode === "dev") {
    box.append(el("span", { text: "Local test accounts:" }), el("div", { class: "dev" }, ...cfg.users.map((u) =>
      el("button", { type: "button", text: u.label, onclick: async () => { devSignIn(u.token); await refresh(); } }))));
    return;
  }
  box.append(
    el("button", { class: "btn g", type: "button", onclick: () => {
      try { if (pitch != null) sessionStorage.setItem(PITCH_KEY, pitch); } catch {}
      signInWithGoogle();
    } }, el("span", { class: "g-logo", "aria-hidden": "true" }), "Sign in with Google"),
    el("span", { text: "to post ideas and ladle slop" }));
}

function render() {
  const ideas = state.ideas;
  const n = (s) => ideas.filter((i) => i.status === s);
  const top = (list) => [...list].sort((a, b) => b.votes - a.votes)[0];
  const open = n("open"), queued = n("approved").sort((a, b) => Date.parse(a.decided_at) - Date.parse(b.decided_at));
  const building = n("building"), shipped = n("shipped").sort((a, b) => Date.parse(b.shipped_at) - Date.parse(a.shipped_at));

  Slop.clear();
  const stats = [
    ["open", "Open for ladling", open.length, open.length ? `top: ${top(open).title}` : "nothing yet: be first", 0.7],
    ["approved", "Queued for Claude", queued.length, queued[0] ? `next: ${queued[0].title}` : "empty pot", 0.85],
    ["building", "Bubbling now", building.length, building[0]?.title || "stove's cold", 1],
    ["shipped", "Served", shipped.length, shipped[0]?.title || "nothing served yet", 0.4],
  ];
  $("pipe").replaceChildren(...stats.map(([s, label, count, small, lv]) =>
    el("div", { class: "stat", style: `--c:${ST[s][1]}` }, bucket(lv, s),
      el("div", {}, el("b", { text: String(count) }), el("span", { text: label }), el("small", { text: small })))));

  const tabs = state.me?.moderator ? [...TABS, HIDDEN_TAB] : TABS;
  if (!tabs.some((t) => t[0] === tab)) tab = "hot";
  $("tabs").replaceChildren(...tabs.map(([k, label, f]) =>
    el("button", { type: "button", "aria-pressed": String(k === tab), text: `${label} ${ideas.filter(f).length}`, onclick: () => { tab = k; render(); } })));

  const [, , f] = tabs.find((t) => t[0] === tab);
  const sortBy = tab === "new" ? (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
    : tab === "queue" ? (a, b) => (a.status === "building" ? -1 : 0) - (b.status === "building" ? -1 : 0) || Date.parse(a.decided_at) - Date.parse(b.decided_at)
    : (a, b) => b.votes - a.votes || Date.parse(b.created_at) - Date.parse(a.created_at);
  const list = ideas.filter(f).sort(sortBy);
  const max = Math.max(1, ...ideas.map((i) => i.votes));
  const empty = {
    hot: "No ideas in the cabinet yet. Insert one!", new: "No ideas in the cabinet yet. Insert one!",
    queue: "Nothing approved yet. Ladle harder.", ship: "Nothing served yet.", rej: "The drain is clean.", hidden: "Nothing hidden.",
  }[tab];
  $("list").replaceChildren(...(list.length ? list.map((i, k) => row(i, k, max)) : [el("p", { class: "empty", text: empty })]));

  const bits = [];
  if (building[0]) bits.push(`NOW BUBBLING: ${building[0].title}`);
  if (shipped[0]) bits.push(`JUST SERVED: ${shipped[0].title}`);
  if (queued[0]) bits.push(`NEXT IN THE POT: ${queued[0].title}`);
  if (open.length) bits.push(`HOT SLOP: ${top(open).title} (${top(open).votes} L)`);
  bits.push("INSERT IDEA TO CONTINUE", "NO WARRANTY");
  const msg = `★ ${bits.join(" ★ ").toUpperCase()} ★ `;
  $("mq").textContent = msg.repeat(4);

  const banned = state.me?.banned_list || [];
  $("banned").hidden = !state.me?.moderator || !banned.length;
  $("banned-list").replaceChildren(...banned.map((b) => el("li", {},
    el("span", { text: `${b.name} · ${b.email}${b.reason ? ` · “${b.reason}”` : ""}` }),
    el("button", { class: "btn link", type: "button", text: "unban", onclick: () => run(() => act({ action: "ban", target: b.user_id, banned: false }), `${b.name} is unbanned`) }))));

  Slop.add($("hero"), { level: 1 });
  document.querySelectorAll("#pipe canvas, #list canvas").forEach((c) => Slop.add(c, c._slop));
}

// ---------------------------------------------------------------------------------------------
async function refresh() {
  try {
    const cfg = await config();
    state = await loadBoard();
    who(cfg);
    $("asname").textContent = state.me?.name || "";
    if (!state.me) $("compose").hidden = true;
    render();
    openPitch();
  } catch (e) {
    say(`The cabinet hiccuped: ${e.message}`);
  }
}

async function run(fn, done) {
  if (busy) return;
  busy = true;
  try { await fn(); say(done, true); await refresh(); }
  catch (e) { say(e.message); if (e.status === 401) { session.clear(); await refresh(); } }
  finally { busy = false; }
}

async function vote(i) {
  if (busy) return;
  busy = true;
  try {
    const out = await act({ action: "vote", id: i.id, up: !i.voted });
    Object.assign(i, { votes: out.votes, voted: out.voted });
    say("");
    render();
  } catch (e) { say(e.message); }
  finally { busy = false; }
}

async function rename() {
  const name = prompt("The name shown on your ideas (2–40 characters). Everyone can see it; your email stays private.", state.me.name);
  if (name == null || name.trim() === state.me.name) return;
  await run(() => act({ action: "rename", name }), `You are now ${name.trim().replace(/\s+/g, " ")}.`);
}

async function withdraw(i) {
  if (!confirm(`Take “${i.title}” off the board?`)) return;
  await run(() => act({ action: "withdraw", id: i.id }), "Withdrawn.");
}

function openCompose(name = "") {
  const title = $("c-title");
  $("compose").hidden = false;
  if (name) {
    prefix = `${name}: `;
    title.value = prefix;
    $("c-body").placeholder = `What would you add to or change about ${name}? (up to 1000 characters)`;
  }
  title.focus();
  title.setSelectionRange(title.value.length, title.value.length);
}

function resetCompose() {
  prefix = "";
  $("compose").reset();
  $("c-body").placeholder = BODY_HINT;
  $("count").textContent = "0 / 1000";
}

$("c-body").addEventListener("input", () => { $("count").textContent = `${$("c-body").value.length} / 1000`; });
$("c-cancel").addEventListener("click", () => {
  $("compose").hidden = true;
  if (prefix && $("c-title").value.trim() === prefix.trim() && !$("c-body").value.trim()) resetCompose();
});
$("compose").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (prefix && $("c-title").value.trim() === prefix.trim()) {
    say(`Add your idea after “${prefix.trim()}”`);
    $("c-title").focus();
    return;
  }
  const btn = e.submitter;
  btn.disabled = true;
  await run(() => act({ action: "submit", title: $("c-title").value, body: $("c-body").value }), "Inserted! Now go get people to ladle it.");
  btn.disabled = false;
  if (!$("msg").classList.contains("ok")) return;
  resetCompose(); $("compose").hidden = true;
  tab = "new"; render();
});

try { takeFragment(); } catch (e) { say(`Sign-in did not work: ${e.message}`); }
refresh();
// Keep the board fresh while the page is open.
setInterval(() => { if (document.visibilityState === "visible" && !busy && $("compose").hidden) refresh(); }, 60_000);

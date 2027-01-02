// Starting up, signing in, the server rail and channel list, getting around, notifications.
import { $, h, icon, iconButton, menu, form, field, attempt, toast, ask, store, float, closeFloat, raise } from "./util.js";
import { S, on, emit, api, connect, send, paint, guildById, channelById, here, nameOf, titleOf, unread, dmOther, isMod, notifyLevel, setNotify, fileUrl, avatarOf } from "./state.js";
import { applyLook } from "./look.js";
import * as chat from "./chat.js";
import * as box from "./box.js";
import { preview } from "./rich.js";
import { avatar, guildIcon, userMenu, addToGroup } from "./people.js";
import { V, beep, join, toggleMute, toggleDeaf } from "./voice.js";
import { strip } from "./stage.js";
import { settings, guildSettings, channelForm, deleteChannel, inviteDialog } from "./settings.js";
import { plugIn } from "./cord.js";

applyLook();
const last = store.get("last", {});            // the channel you last looked at in each server

// --- getting around -----------------------------------------------------------------------------------------
function go(id, message = null, push = true) {
  const c = channelById(id);
  if (!c) return false;
  S.view = { guild: c.guild || null, channel: id };
  last[c.guild || "dm"] = id;
  store.set("last", last);
  store.set("at", id);
  if (push && location.pathname !== `/c/${id}`) history.pushState(null, "", `/c/${id}`);
  document.body.classList.remove("nav-open", "people-open");
  if ($("#panel")) $("#panel").hidden = true;
  closeFloat();
  $("#home").hidden = true;
  $("#talk").hidden = false;
  paint("all");
  chat.open(id, message);
  return true;
}
function goGuild(gid, browse = false) {        // browse: on a phone, leave the channel list open
  const g = gid && guildById(gid), list = g ? g.channels : S.dms;
  const c = list.find((x) => x.id === last[gid || "dm"]) || (g ? g.channels.find((x) => x.type === "text") || g.channels[0] : [...S.dms].sort((a, b) => b.last - a.last)[0]);
  if (c) { go(c.id); if (browse && innerWidth < 760) document.body.classList.add("nav-open"); return; }
  chat.close();
  S.view = { guild: gid || null, channel: null };
  history.pushState(null, "", "/");
  $("#talk").hidden = true;
  $("#home").hidden = false;
  drawHome();
  paint("all");
}
on("go", (id, message) => go(id, message));
addEventListener("popstate", () => { const m = /^\/c\/([\w-]+)/.exec(location.pathname); if (m) go(m[1], +location.hash.slice(1) || null, false); });

function drawHome() {
  const g = guildById(S.view.guild);
  $("#home").replaceChildren(h("div.hello",
    h("h1", g ? "No channels yet" : S.guilds.length ? "No messages yet" : "Nothing plugged in yet"),
    h("p", g ? "Make the first one from Server settings." : S.guilds.length ? "Message someone you share a server with. Direct messages and groups live here." : "Make a server for your friends, or paste an invite someone sent you."),
    h("div.row", g ? isMod(g.id) && h("button.primary", { type: "button", onclick: () => channelForm(g.id) }, "New channel")
      : S.guilds.length ? h("button.primary", { type: "button", onclick: () => addToGroup() }, "New message") : [h("button.primary", { type: "button", onclick: newGuild }, "Make a server"), h("button.ghost", { type: "button", onclick: joinGuild }, "I have an invite")])));
}
const newGuild = () => form("Make a server", [{ name: "name", label: "Name", max: 80, required: true, autofocus: true, placeholder: `${S.users[S.me].name}'s place` }], "Make it", async (v) => { const { id } = await api("POST", "/guilds", v); arriving = id; arrive(); }, "You get a text channel and a voice channel to start with.");
const joinGuild = () => form("Join a server", [{ name: "code", label: "Invite link", required: true, autofocus: true, placeholder: `${location.origin}/invite/…` }], "Join", async (v) => accept(v.code.trim().split("/").pop()));
let arriving = null;                           // a server we were just let into, whose details are on their way
const arrive = () => { if (arriving && guildById(arriving)) { const id = arriving; arriving = null; goGuild(id); } };
async function accept(code) { const { guild } = await api("POST", `/invites/${encodeURIComponent(code)}`); arriving = guild; arrive(); }
on("guild", arrive);
on("guild-gone", (id) => { if (S.view.guild === id) { toast("You're no longer in that server."); queueMicrotask(() => goGuild(null)); } });
on("dm-gone", (id) => { if (S.view.channel === id) queueMicrotask(() => goGuild(null)); });
on("guild", (g) => { if (S.view.guild === g.id && S.view.channel && !channelById(S.view.channel)) goGuild(g.id); else if (S.view.guild === g.id && S.view.channel) { box.keepDraft(); box.setBox(); } else if (S.view.guild === g.id && g.channels.length) goGuild(g.id); });

// --- the rail ------------------------------------------------------------------------------------------------------
const noisy = (c) => S.pings[c.id] || (unread(c) && notifyLevel(c) !== "none");
const badge = (n) => n ? h("b.badge", n > 99 ? "99+" : String(n)) : null;
const notifyItems = (id, inherit) => {
  const cur = store.get("notify", {})[id], row = (v, label) => [label, () => setNotify(id, v), { checked: cur === v || (!cur && v === null) }];
  return [row(null, inherit), row("all", "Notify for everything"), row("mentions", "Only mentions"), row("none", "Nothing, and don't show unread")];
};
const guildMenu = (g, e) => menu(e, [
  ["Invite people", () => inviteDialog(g.id), { icon: "link" }],
  isMod(g.id) && ["Server settings", () => guildSettings(g.id), { icon: "gear" }],
  isMod(g.id) && ["New channel", () => channelForm(g.id), { icon: "plus" }],
  null,
  ["Mark as read", () => g.channels.filter(unread).forEach(chat.markRead)],
  ...notifyItems(g.id, "Usual notifications"),
  null,
  g.role !== "owner" && ["Leave server", async () => { if (await ask(`Leave ${g.name}?`, "You'll need a new invite to come back.", "Leave")) api("POST", `/guilds/${g.id}/leave`).catch((x) => toast(x.message, true)); }, { danger: true }],
]);
on("paint:rail paint:all", () => {
  const jack = (props, kids, label, on_, hot, pings) => h("button.jack", { type: "button", title: label, "aria-label": label + (pings ? `, ${pings} new` : ""), "aria-current": String(on_), class: hot ? "hot" : "", ...props }, kids, badge(pings));
  const dmPings = S.dms.reduce((n, c) => n + (notifyLevel(c) === "none" ? 0 : S.pings[c.id] || 0), 0);
  $("#rail").replaceChildren(
    jack({ onclick: () => goGuild(null, true), data: { g: "dm" } }, h("span.av.sq.plain", icon("dm")), "Direct messages", !S.view.guild, false, dmPings), h("hr"),
    ...S.guilds.map((g) => jack({ onclick: () => goGuild(g.id, true), oncontextmenu: (e) => guildMenu(g, e), data: { g: g.id } }, [guildIcon(g), g.channels.some((c) => S.voice[c.id]) && h("span.live", icon("speaker"))], g.name, S.view.guild === g.id, g.channels.some(noisy), g.channels.reduce((n, c) => n + (S.pings[c.id] || 0), 0))),
    jack({ onclick: (e) => menu(e.currentTarget, [["Make a server", newGuild, { icon: "plus" }], ["Join with an invite", joinGuild, { icon: "link" }]]) }, h("span.av.sq.plain", icon("plus")), "Add a server", false, false, 0));
  const total = dmPings + S.guilds.flatMap((g) => g.channels).reduce((n, c) => n + (S.pings[c.id] || 0), 0);
  document.title = (total ? `(${total}) ` : "") + (here() ? `${titleOf(here())} · ` : "") + "Slopcord";
  if (navigator.setAppBadge) (total ? navigator.setAppBadge(total) : navigator.clearAppBadge()).catch(() => {});
});

// --- channels and direct messages -----------------------------------------------------------------------------------------
const shut = new Set(store.get("shut", []));
const channelMenu = (c, e) => menu(e, [
  ["Mark as read", () => chat.markRead(c)],
  ...notifyItems(c.id, c.guild ? "Same as the server" : "Usual notifications"),
  null,
  isMod(c.guild) && ["Edit channel", () => channelForm(c.guild, c), { icon: "edit" }],
  isMod(c.guild) && ["Delete channel", () => deleteChannel(c), { icon: "trash", danger: true }],
]);
const dmMenu = (c, e) => menu(e, [
  ["Mark as read", () => chat.markRead(c)], ...notifyItems(c.id, "Usual notifications"), null,
  c.group && ["Rename", () => form("Rename group", [{ name: "name", label: "Name", value: c.name, max: 60 }], "Save", (v) => api("PATCH", `/channels/${c.id}`, v)), { icon: "edit" }],
  c.group && ["Add someone", () => addToGroup(c), { icon: "plus" }],
  c.group && ["Leave group", async () => { if (await ask("Leave this group?", "Someone in it would have to add you again.", "Leave")) api("POST", `/dms/${c.id}/leave`).catch((x) => toast(x.message, true)); }, { danger: true }],
]);
function inVoice(c) {
  return Object.entries(S.voice[c.id] || {}).map(([uid, v]) => h("button.talker", { type: "button", data: { voice: uid }, class: V.talking.has(uid) && V.channel === c.id ? "talking" : "", onclick: () => go(c.id), oncontextmenu: (e) => userMenu(uid, e) },
    avatar(uid, c.guild, 24), h("span", nameOf(uid, c.guild)), v.screen && h("span.tag.live-tag", "live"), v.cam && icon("cam"), v.deaf ? icon("phones", "off") : v.mute && icon("mic", "off")));
}
on("paint:side paint:all", () => {
  const g = guildById(S.view.guild), list = $("#channels"), top = list.scrollTop, out = [];
  const row = (c, pic) => h("button.channel", {
    type: "button", "aria-current": String(S.view.channel === c.id), data: { c: c.id }, class: [noisy(c) ? "hot" : "", notifyLevel(c) === "none" ? "hush" : ""].join(" "),
    onclick: () => go(c.id), ondblclick: () => c.type === "voice" && join(c.id), oncontextmenu: (e) => (c.guild ? channelMenu(c, e) : dmMenu(c, e)),
  }, h("i.hole"), pic, h("span", titleOf(c)), badge(S.pings[c.id]));
  if (g) {
    $("#side-top").replaceChildren(h("button.server", { type: "button", onclick: (e) => guildMenu(g, e) }, h("b", g.name), icon("chev")));
    const groups = new Map([["", []]]);
    for (const c of g.channels) groups.has(c.category) ? groups.get(c.category).push(c) : groups.set(c.category, [c]);
    for (const [name, chans] of groups) {
      const key = `${g.id}/${name}`, closed = name && shut.has(key);
      if (name) out.push(h("div.cat", h("button", { type: "button", "aria-expanded": String(!closed), onclick: () => { closed ? shut.delete(key) : shut.add(key); store.set("shut", [...shut]); paint("side"); } }, icon("chev"), name), isMod(g.id) && iconButton("plus", `New channel in ${name}`, () => channelForm(g.id, null, "text", name))));
      for (const c of chans) {
        if (closed && !noisy(c) && c.id !== S.view.channel && !S.voice[c.id]) continue;
        out.push(row(c, icon(c.private ? "lock" : c.type === "voice" ? "speaker" : c.locked ? "news" : "hash")), ...inVoice(c));
      }
    }
  } else {
    $("#side-top").replaceChildren(h("div.server", h("b", "Direct messages"), iconButton("plus", "New message", () => addToGroup())));
    for (const c of [...S.dms].sort((a, b) => b.last - a.last)) out.push(row(c, c.group ? h("span.av", { style: { "--s": "28px", "--h": 200 } }, icon("people")) : avatar(dmOther(c), null, 28, true)), ...inVoice(c));
    if (!S.dms.length) out.push(h("p.dim.pad", "Conversations with people from your servers show up here."));
  }
  list.replaceChildren(...out);
  list.scrollTop = top;
  $("#strip").replaceChildren(...[strip()].filter(Boolean));
  plugIn();
});

// --- you, at the bottom -------------------------------------------------------------------------------------------------------
const presences = [["online", "Online"], ["idle", "Away"], ["dnd", "Do not disturb"], ["invisible", "Invisible"]];
on("paint:me paint:all", () => {
  const u = S.users[S.me], silent = V.mute || V.deaf;
  if (!u) return;
  $("#me").replaceChildren(h("button.self", { type: "button", onclick: (e) => menu(e.currentTarget, [
    ...presences.map(([k, label]) => [label, () => api("PATCH", "/me", { presence: k }).catch((x) => toast(x.message, true)), { checked: S.myPresence === k }]), null,
    [u.status ? "Change status" : "Set a status", () => form("Status", [{ name: "status", label: "What you're up to", value: u.status, max: 140, autofocus: true }], "Save", (v) => api("PATCH", "/me", v)), { icon: "edit" }],
    ["Edit profile", () => settings("profile"), { icon: "people" }],
  ]) }, avatar(S.me, null, 34, true), h("span", h("b", u.name), h("small", u.status || presences.find(([k]) => k === S.myPresence)?.[1]))),
  iconButton(silent ? ["mic", "off"] : "mic", silent ? "Unmute" : "Mute", toggleMute, { class: silent ? "bad" : "" }),
  iconButton(V.deaf ? ["phones", "off"] : "phones", V.deaf ? "Hear everyone again" : "Deafen", toggleDeaf, { class: V.deaf ? "bad" : "" }),
  iconButton("gear", "Settings", () => settings()));
});

// --- the bar across the top ----------------------------------------------------------------------------------------------------------
on("paint:all", () => {
  const c = here();
  if (!c) return;
  const narrow = innerWidth <= 1100, open = narrow ? document.body.classList.contains("people-open") : store.get("members", true);
  $("#members").hidden = !open || (!c.guild && !c.group);
  paint("members");                            // it may have just been unhidden
  $("#top").replaceChildren(...[
    iconButton("menu", "Channels", () => document.body.classList.add("nav-open"), { class: "only-small" }),
    c.guild ? icon(c.type === "voice" ? "speaker" : c.locked ? "news" : "hash") : c.group ? icon("people") : avatar(dmOther(c), null, 26, true),
    h("h1", titleOf(c)), c.topic && h("p", { title: c.topic }, c.topic), h("span.gap"),
    c.type === "dm" && V.channel !== c.id && iconButton("phone", S.voice[c.id] ? "Join the call" : "Call", () => join(c.id)),
    iconButton("pin", "Pinned messages", () => sidePanel("pins")),
    iconButton("search", "Search (Ctrl+F)", () => sidePanel("search")),
    (c.guild || c.group) && iconButton("people", "People", () => { if (narrow) document.body.classList.toggle("people-open", !open); else store.set("members", !open); paint("all"); }, { "aria-pressed": String(open) }),
  ].filter(Boolean));
});

// --- pins and search ----------------------------------------------------------------------------------------------------------------------
async function sidePanel(what) {
  const el = $("#panel"), c = here();
  if (!el.hidden && el.dataset.what === what) { el.hidden = true; return; }
  el.hidden = false;
  el.dataset.what = what;
  const results = h("div.results");
  const shut = iconButton("close", "Close", () => { el.hidden = true; });
  const show = (r, none) => {
    for (const [k, u] of Object.entries(r.users)) S.users[k] ??= u;
    results.replaceChildren(...(r.messages.length ? r.messages.map((m) => h("div.hit", m.channel !== c.id && h("small.dim", (channelById(m.channel)?.guild ? "#" : "") + titleOf(channelById(m.channel)))  , chat.messageView(m, null, { still: true }), h("button.ghost", { type: "button", onclick: () => { if (innerWidth < 1100) el.hidden = true; chat.jump(m.channel, m.id); } }, "Jump"))) : [h("p.dim.pad", none)]));
  };
  if (what === "pins") {
    el.replaceChildren(h("header", h("h2", "Pinned"), shut), results);
    api("GET", `/channels/${c.id}/pins`).then((r) => show(r, "Nothing pinned here yet."), (e) => results.replaceChildren(e.message));
  } else {
    let t = 0, n = 0;
    const scope = field({ label: "Look in", options: c.guild ? [["guild", "This whole server"], ["channel", "This channel"]] : [["channel", "This conversation"], ["dms", "All direct messages"]], onchange: () => run() });
    const input = h("input", { type: "search", placeholder: "Search messages", "aria-label": "Search messages", oninput: () => { clearTimeout(t); t = setTimeout(run, 200); } });
    const run = async () => {
      const q = input.value.trim(), where = $("select", scope).value, mine = ++n;
      if (!q) return results.replaceChildren();
      try { const r = await api("GET", `/search?q=${encodeURIComponent(q)}${where === "guild" ? `&guild=${c.guild}` : where === "channel" ? `&channel=${c.id}` : ""}`); if (mine === n) show(r, "Nothing matches."); } catch (e) { toast(e.message, true); }
    };
    el.replaceChildren(h("header", h("h2", "Search"), shut), h("div.pad", input, scope), results);
    input.focus();
  }
}

// --- notifications ---------------------------------------------------------------------------------------------------------------------------
const away = () => document.hidden || !document.hasFocus();
function pop(title, body, channel, picture, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted" || !store.get("popups", true)) return;
  const n = new Notification(title, { body, icon: picture || "/icon.png", tag, silent: true });
  n.onclick = () => { window.focus(); go(channel); n.close(); };
}
on("message", ({ message: m, ping }) => {
  const c = channelById(m.channel);
  if (!c || m.author === S.me || S.blocks.has(m.author) || S.myPresence === "dnd" || m.kind !== "msg") return;
  const level = notifyLevel(c);
  if (level === "none" || (level === "mentions" && !ping) || (!away() && S.view.channel === c.id)) return;
  beep([660, 0, 0.12], [880, 0.07, 0.18]);
  if (away()) pop(c.guild ? `${nameOf(m.author, c.guild)} in #${c.name}` : c.group ? `${nameOf(m.author, null)} in ${titleOf(c)}` : nameOf(m.author, null), preview(m.body, c.guild) || (m.sticker ? "Sent a sticker" : "Sent a file"), c.id, avatarOf(m.author, c.guild), c.id);
});
on("ring", (e) => {
  const c = channelById(e.channel);
  if (!c || S.blocks.has(e.from) || S.myPresence === "dnd") return;
  const name = nameOf(e.from, null), tune = () => beep([523, 0, 0.18], [659, 0.18, 0.18], [784, 0.36, 0.3]);
  if (away()) pop(`${name} is calling`, "Click to open the conversation", c.id, avatarOf(e.from, null), "call");
  const card = h("div.ring", { role: "alert" }, avatar(e.from, null, 44), h("div", h("b", name), h("small", c.group ? `is calling ${titleOf(c)}` : "is calling you")),
    h("button.primary", { type: "button", onclick: () => { end(); go(c.id); join(c.id); } }, "Answer"), h("button.ghost", { type: "button", onclick: () => end() }, "Not now"));
  const t = setInterval(tune, 2500), stop = setTimeout(() => end(), 30_000);
  const gone = setInterval(() => { if (!S.voice[c.id] || V.channel === c.id) end(); }, 1000);
  const end = () => { clearInterval(t); clearTimeout(stop); clearInterval(gone); card.remove(); };
  raise(card);
  tune();
});
on("offline", () => { $("#offline").hidden = false; });

let idle = false, idleTimer = 0;
const stir = () => { clearTimeout(idleTimer); idleTimer = setTimeout(() => { idle = true; send({ t: "idle", idle }); }, 10 * 60_000); if (idle) { idle = false; send({ t: "idle", idle }); } };
for (const t of ["pointermove", "keydown", "focus"]) addEventListener(t, stir, { passive: true });

// --- keys ---------------------------------------------------------------------------------------------------------------------------------------
function switcher() {                          // Ctrl+K: jump anywhere
  const all = [...S.guilds.flatMap((g) => g.channels.map((c) => ({ c, n: c.name, sub: g.name }))), ...S.dms.map((c) => ({ c, n: titleOf(c), sub: "Direct message" }))];
  let hits = [], at = 0;
  const list = h("div.menu-list"), input = h("input", { type: "search", placeholder: "Jump to a channel or person", "aria-label": "Jump to", oninput: () => { at = 0; draw(); } });
  const pick = (x) => { closeFloat(); go(x.c.id); };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    hits = all.filter((x) => `${x.n} ${x.sub}`.toLowerCase().includes(q)).sort((a, b) => b.n.toLowerCase().startsWith(q) - a.n.toLowerCase().startsWith(q) || !!noisy(b.c) - !!noisy(a.c) || b.c.last - a.c.last).slice(0, 9);
    list.replaceChildren(...hits.map((x, i) => h("button", { type: "button", class: i === at ? "on" : "", onclick: () => pick(x) }, icon(x.c.type === "dm" ? "dm" : x.c.type === "voice" ? "speaker" : "hash"), h("span", x.n), h("small", x.sub))));
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); at = (at + (e.key === "ArrowDown" ? 1 : -1) + hits.length) % hits.length; draw(); }
    else if (e.key === "Enter" && hits[at]) { e.preventDefault(); pick(hits[at]); }
  });
  draw();
  const el = float(h("div.switcher", input, list), { clientX: innerWidth / 2 - 230, clientY: innerHeight * 0.18 });
  el.style.top = innerHeight * 0.18 + "px";
  input.focus();
}
addEventListener("keydown", (e) => {
  if ($("dialog[open]") || !S.me) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); switcher(); }
  else if (mod && !e.shiftKey && e.key.toLowerCase() === "f" && here()) { e.preventDefault(); if ($("#panel").hidden || $("#panel").dataset.what !== "search") sidePanel("search"); else $("#panel input").focus(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "m") { e.preventDefault(); toggleMute(); }
  else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    e.preventDefault();
    const ids = [...document.querySelectorAll("#channels .channel")].map((b) => b.dataset.c), i = ids.indexOf(S.view.channel) + (e.key === "ArrowDown" ? 1 : -1);
    if (ids[i]) go(ids[i]);
  } else if (e.key === "Escape" && !$("#panel").hidden) $("#panel").hidden = true;
});
$("#shade").addEventListener("click", () => { document.body.classList.remove("nav-open", "people-open"); });

// --- starting ---------------------------------------------------------------------------------------------------------------------------------------
let started = false;
on("hello", () => {
  $("#offline").hidden = true;
  $("#gate").hidden = true;
  $("#app").hidden = false;
  if (started) { chat.reopen(); return; }
  started = true;
  stir();
  const path = /^\/c\/([\w-]+)/.exec(location.pathname)?.[1];
  const code = /^\/invite\/([^/]+)/.exec(location.pathname)?.[1];
  if (code) { offer(decodeURIComponent(code)); return; }
  if (path && go(path, +location.hash.slice(1) || null, false)) return;
  if (!go(store.get("at", ""))) goGuild(S.guilds[0]?.id || null);
});
async function offer(code) {                   // signed in and opened an invite link
  goGuild(S.guilds[0]?.id || null);
  try {
    const i = await api("GET", `/invites/${encodeURIComponent(code)}`);
    if (i.joined || await ask(`Join ${i.name}?`, `${i.by} invited you. ${i.members === 1 ? "One person is" : `${i.members} people are`} in it.`, "Join", false)) await accept(code);
  } catch (e) { toast(e.message, true); }
}

function gate({ fresh, here: atHome }, invite, code) {
  const el = $("#gate");
  let mode = fresh || invite ? "new" : "in";
  const draw = () => {
    const making = mode === "new", stuck = fresh && !atHome;
    el.replaceChildren(h("div.gate-art", { "aria-hidden": "true" }), h("form.gate-form", {
      onsubmit: attempt(async (e) => {
        const v = Object.fromEntries(new FormData(e.target));
        const r = await api("POST", making ? "/register" : "/login", making ? { ...v, invite: code } : v);
        if (code && !making) arriving = null;
        if (r.guild) history.replaceState(null, "", "/");
        connect();
      }),
    },
    h("div.brand", "Slopcord"),
    invite && h("p.invited", `${invite.by} invited you to `, h("b", invite.name)),
    h("h1", stuck ? "Almost ready" : fresh ? "Make the first account" : making ? "Make an account" : "Sign in"),
    stuck ? h("p", "The first account has to be made on the computer that runs Slopcord. Open http://localhost:4747 there.") : [
      fresh && h("p.dim", "This one runs the place. Everyone after you needs an invite."),
      making && field({ name: "name", label: "What should people call you?", max: 40, required: true, autocomplete: "nickname", autofocus: true }),
      field({ name: "username", label: "Username", max: 24, min: 2, required: true, autocomplete: "username", autofocus: !making, hint: making && "For signing in and @mentions." }),
      field({ name: "password", label: "Password", type: "password", required: true, min: making ? 8 : 1, autocomplete: making ? "new-password" : "current-password", hint: making && "At least 8 characters. There's no email here, so if you forget it, whoever runs this server has to reset it." }),
      h("button.primary.wide", making ? (invite ? `Join ${invite.name}` : "Let's go") : "Sign in"),
      !fresh && (invite ? h("button.linky", { type: "button", onclick: () => { mode = making ? "in" : "new"; draw(); } }, making ? "I already have an account" : "Make a new account") : h("p.dim", "New here? You need an invite link from someone inside."))]));
  };
  draw();
  el.hidden = false;
}

(async () => {
  chat.setup();
  box.setup();
  const code = /^\/invite\/([^/]+)/.exec(location.pathname)?.[1];
  let s;
  try { s = await api("GET", "/start"); }
  catch {
    $("#gate").hidden = false;
    $("#gate").replaceChildren(h("div.gate-form", h("h1", "Can't reach the server"), h("p", "Slopcord might be turned off or restarting."), h("button.primary", { type: "button", onclick: () => location.reload() }, "Try again")));
    return;
  }
  if (s.signedIn) return connect();
  const invite = code ? await api("GET", `/invites/${code}`).catch((e) => { toast(e.message, true); return null; }) : null;
  gate(s, invite, code && decodeURIComponent(code));
})();

export { fileUrl, emit };

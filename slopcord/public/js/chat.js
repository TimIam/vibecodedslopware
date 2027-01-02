// The conversation on screen: history, what's new, replies, edits, jumping around.
import { $, h, add, icon, iconButton, clock, when, fullTime, longDay, sameDay, toast, attempt, ask, menu, copy } from "./util.js";
import { S, on, emit, paint, api, send, channelById, here, nameOf, member, isMod, canPost, canPin, label, unread } from "./state.js";
import { decode } from "./markdown.js";
import * as emoji from "./emoji.js";
import { profile, userMenu, avatar } from "./people.js";
import { rich, preview, fileView } from "./rich.js";
import { chat, chats, setBox, drawReply, drawTyping, complete, completing, grow, encodeFor, typedNames, keepDraft, focusBox, pendingView } from "./box.js";

let now = null;                // the channel on screen
let editing = null, divider = 0, stick = true, loading = false;
const rows = new Map();        // message id → element
export const current = () => now;

// --- one message -------------------------------------------------------------------------------------
const react = (m, key, yes) => {
  if (yes) emoji.used(key);
  api("PUT", `/messages/${m.id}/react`, { emoji: key, on: yes }).catch((e) => toast(e.message, true));
};
const pickReaction = (m, el) => emoji.picker(el, ["emoji"], (_, k) => react(m, k, true));
function reactions(m) {
  if (!m.reactions.length) return null;
  return h("div.reacts", m.reactions.map((r) => {
    const mine = r.users.includes(S.me), who = r.users.slice(0, 12).map((u) => nameOf(u)).join(", ") + (r.users.length > 12 ? ` and ${r.users.length - 12} more` : "");
    return h("button.react", { type: "button", "aria-pressed": String(mine), title: who, onclick: () => react(m, r.emoji, !mine) }, emoji.show(r.emoji), h("span", String(r.users.length)));
  }), h("button.react.plus", { type: "button", title: "Add a reaction", "aria-label": "Add a reaction", onclick: (e) => pickReaction(m, e.currentTarget) }, icon("smile")));
}

const mayDelete = (m, c) => m.author === S.me || (c.guild && isMod(c.guild));
const remove = async (m, sure) => {
  if (sure || await ask("Delete this message?", "It's removed for everyone, along with any files in it.", "Delete")) api("DELETE", `/messages/${m.id}`).catch((e) => toast(e.message, true));
};
const pin = (m) => api("PUT", `/messages/${m.id}/pin`, { on: !m.pinned }).then(() => toast(m.pinned ? "Unpinned" : "Pinned"), (e) => toast(e.message, true));
const replyTo = (m) => { chat(m.channel).reply = m; drawReply(); focusBox(); };

function messageMenu(m, e) {
  if (e.type === "contextmenu" && (e.target.closest("a, .mention, video, audio, textarea") || String(getSelection()))) return;
  const c = channelById(m.channel);
  menu(e, [
    canPost(c) && ["Reply", () => replyTo(m), { icon: "reply" }],
    ["Add a reaction", () => pickReaction(m, rows.get(m.id) || $("#box")), { icon: "smile" }],
    null,
    m.author === S.me && ["Edit", () => edit(m), { icon: "edit" }],
    m.body && ["Copy text", () => copy(decode(m.body, typedNames(c)))],
    ["Copy link", () => copy(`${location.origin}/c/${m.channel}#${m.id}`, "Link copied"), { icon: "link" }],
    canPin(c) && [m.pinned ? "Unpin" : "Pin", () => pin(m), { icon: "pin" }],
    null,
    mayDelete(m, c) && ["Delete", () => remove(m), { icon: "trash", danger: true }],
  ]);
}

const together = (m, p) => p && p.author === m.author && p.kind === "msg" && !m.reply && m.at - p.at < 7 * 60_000 && sameDay(m.at, p.at);

// still: shown outside the conversation (pins, search), so no buttons and no grouping.
export function messageView(m, prev, { still } = {}) {
  const c = channelById(m.channel), gid = c?.guild || null, u = S.users[m.author];
  const openProfile = (e) => profile(m.author, e.currentTarget);
  if (m.kind === "join") {
    return h("div.msg.note", { data: { id: m.id } }, icon("plus"), h("span", h("button.name", { type: "button", onclick: openProfile }, nameOf(m.author, gid)), " plugged in."), h("time", { title: fullTime(m.at) }, when(m.at)));
  }
  if (S.blocks.has(m.author) && !still) return h("div.msg.note", { data: { id: m.id } }, h("span.dim", "Message from someone you blocked."));

  const small = !still && together(m, prev);
  const el = h("article.msg", { class: small ? "small" : "", data: { id: m.id }, oncontextmenu: still ? null : (e) => messageMenu(m, e) });
  if (m.body.includes(`<@${S.me}>`) || (m.reply?.author === S.me && m.author !== S.me) || /(^|\s)@(everyone|here)\b/.test(m.body)) el.classList.add("ping");
  if (m.reply) {
    const gone = !m.reply.id;
    add(el, h("button.quote", { type: "button", disabled: gone, onclick: () => jump(m.channel, m.reply.id) },
      gone ? h("em", "The original message was deleted") : [avatar(m.reply.author, gid, 16), h("b", nameOf(m.reply.author, gid)), h("span", preview(m.reply.body, gid) || "Attachment")]));
  }
  add(el, small ? h("time.gut", { title: fullTime(m.at) }, clock(m.at))
    : h("button.gut", { type: "button", "aria-label": `${nameOf(m.author, gid)}'s profile`, onclick: openProfile, oncontextmenu: (e) => { e.stopPropagation(); userMenu(m.author, e); } }, avatar(m.author, gid, 40)));

  const body = h("div.body"), role = gid && member(gid, m.author)?.role;
  if (!small) {
    add(body, h("header",
      h("button.name", { type: "button", class: u?.c1 ? "dyed" : "", style: u?.c1 ? { "--c1": u.c1, "--c2": u.c2 || u.c1 } : null, onclick: openProfile }, nameOf(m.author, gid)),
      role && role !== "member" && h("span.tag", role), h("time", { title: fullTime(m.at) }, when(m.at))));
  }
  if (editing === m.id && !still) add(body, editor(m));
  else if (m.body) {
    const t = rich(m.body, gid);
    if (m.edited) (t.lastElementChild?.matches("p") ? t.lastElementChild : t).append(h("span.edited", { title: fullTime(m.edited) }, " (edited)"));
    add(body, t);
  }
  if (m.sticker) add(body, emoji.pictureOf(m.sticker, "sticker"));
  if (m.files.length) add(body, h("div.files", { class: m.files.length > 1 && m.files.every((f) => /^image\//.test(f.type)) ? "many" : "" }, m.files.map(fileView)));
  if (!still) add(body, reactions(m));
  else if (m.reactions.length) add(body, h("div.reacts", m.reactions.map((r) => h("span.react", emoji.show(r.emoji), h("span", String(r.users.length))))));
  add(el, body);
  if (!still) {
    const has = (k) => m.reactions.find((r) => r.emoji === k)?.users.includes(S.me);
    add(el, h("div.tools",
      emoji.quick(3).map((k) => h("button.ib", { type: "button", title: "React", "aria-label": `React with ${/^<:(\w+)/.exec(k)?.[1] || k}`, onclick: () => react(m, k, !has(k)) }, emoji.show(k))),
      iconButton("smile", "Add a reaction", (e) => pickReaction(m, e.currentTarget)),
      canPost(c) && iconButton("reply", "Reply", () => replyTo(m)),
      m.author === S.me && iconButton("edit", "Edit", () => edit(m)),
      iconButton("more", "More", (e) => messageMenu(m, e))));
  }
  return el;
}

// --- editing --------------------------------------------------------------------------------------------
function edit(m) {
  const old = editing;
  editing = m.id;
  if (old) redraw(old);
  redraw(m.id);
  const t = rows.get(m.id)?.querySelector("textarea");
  if (t) { t.focus(); t.setSelectionRange(1e6, 1e6); grow(t); t.scrollIntoView({ block: "nearest" }); }
}
export function editLast() {
  if (chat(now).pending.length) return true;   // the one you just sent isn't back yet; don't open an older one instead
  const m = chat(now).list.findLast((x) => x.author === S.me && x.kind === "msg");
  if (m) edit(m);
  return !!m;
}
function editor(m) {
  const c = channelById(m.channel), stop = () => { editing = null; redraw(m.id); focusBox(); };
  const save = attempt(async () => {
    const text = encodeFor(c, t.value.trim());
    if (text === m.body) return stop();
    if (!text && !m.files.length && !m.sticker) { stop(); return remove(m); }
    await api("PATCH", `/messages/${m.id}`, { body: text });
    stop();
  });
  const t = h("textarea", {
    value: decode(m.body, typedNames(c)), rows: 1, "aria-label": "Edit message", oninput: () => { grow(t); complete(t); },
    onkeydown: (e) => {
      if (completing(e)) return;
      if (e.key === "Escape") { e.stopPropagation(); stop(); }
      else if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); save(); }
    },
  });
  return h("div.editor", t, h("small", h("button.linky", { type: "button", onclick: stop }, "Cancel"), " (Esc) · ", h("button.linky", { type: "button", onclick: save }, "Save"), " (Enter)"));
}

// --- the list ----------------------------------------------------------------------------------------------
const scroller = () => $("#scroll"), listEl = () => $("#list");
const atBottom = () => { const s = scroller(); return s.scrollHeight - s.scrollTop - s.clientHeight < 60; };
const toBottom = () => { const s = scroller(); s.scrollTop = s.scrollHeight; stick = true; };

function block(list, i) {                      // a message, plus whatever line sits above it
  const m = list[i], p = list[i - 1], out = [];
  if (!p || !sameDay(p.at, m.at)) out.push(h("div.day", h("span", longDay(m.at))));
  if (divider && m.id > divider && (!p || p.id <= divider) && m.author !== S.me) out.push(h("div.new", h("span", "New")));
  const el = messageView(m, out.length ? null : p);
  rows.set(m.id, el);
  out.push(el);
  return out;
}
function drawList() {
  const c = chat(now), ch = here();
  if (!ch) return;
  rows.clear();
  const start = h("div.start", h("h2", label(ch)), h("p.dim", ch.guild ? ch.topic || "This is where the channel starts." : "This is where your conversation starts."));
  listEl().replaceChildren(c.older ? h("div.loading", "Loading earlier messages…") : start, ...c.list.flatMap((_, i) => block(c.list, i)), ...c.pending.map(pendingView));
  $("#latest").hidden = !c.newer;
}
function redrawAll() {                         // same place, fresh contents
  if (!now || !here() || !chat(now).ready || editing) return;
  const s = scroller(), t = s.scrollTop, b = atBottom();
  drawList();
  b ? toBottom() : (s.scrollTop = t);
}
function redraw(id) {
  const c = chat(now), i = c.list.findIndex((m) => m.id === id);
  if (i < 0) return;
  const keep = atBottom();
  for (const j of [i, i + 1]) {                // the next one may be grouped under this one
    const m = c.list[j], old = m && rows.get(m.id);
    if (!old) continue;
    const fresh = messageView(m, old.previousElementSibling?.matches(".msg") ? c.list[j - 1] : null);
    old.replaceWith(fresh);
    rows.set(m.id, fresh);
  }
  if (keep && !editing) toBottom();
}

async function fetchPage(id, query = "") {
  const r = await api("GET", `/channels/${id}/messages${query}`);
  for (const [k, u] of Object.entries(r.users)) S.users[k] ??= u;
  return r;
}
export async function open(id, message = null) {
  if (now && now !== id) keepDraft();
  now = id;
  editing = null;
  const c = chat(id), ch = here();
  divider = unread(ch) ? S.reads[id] || 0 : 0;
  setBox();
  drawTyping();
  if (c.ready && !c.newer && !message) { drawList(); toBottom(); seen(); }
  else {
    listEl().replaceChildren(h("div.loading", "Loading…"));
    try {
      const r = await fetchPage(id, message ? `?around=${message}` : "");
      Object.assign(c, { list: r.messages, older: r.older, newer: r.newer, ready: true });
      if (now !== id) return;
      drawList();
      if (message) flash(message);
      else {
        toBottom();
        const n = $(".new", listEl());         // lots of news: start where you left off
        if (n && n.offsetTop < scroller().scrollTop) { n.scrollIntoView({ block: "start" }); stick = atBottom(); }
      }
      seen();
    } catch (e) {
      if (now === id) listEl().replaceChildren(h("div.loading", e.message, " ", h("button.linky", { type: "button", onclick: () => open(id, message) }, "Try again")));
      return;
    }
  }
  if (matchMedia("(hover:hover)").matches && !$("dialog[open]")) focusBox();
}
function flash(id) {
  const el = rows.get(id);
  if (!el) return toast("That message is gone.");
  el.scrollIntoView({ block: "center" });
  stick = atBottom();
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
}
export async function jump(channel, id) {
  if (channel !== now) return emit("go", channel, id);
  if (rows.has(id)) return flash(id);
  await open(channel, id);
}
async function more(dir) {
  const c = now && chat(now), id = now;
  if (loading || !c?.ready || !c.list.length || !(dir < 0 ? c.older : c.newer)) return;
  loading = true;
  try {
    const edge = dir < 0 ? c.list[0].id : c.list.at(-1).id;
    const r = await fetchPage(id, dir < 0 ? `?before=${edge}` : `?after=${edge}`);
    if (dir < 0) { c.list = [...r.messages, ...c.list]; c.older = r.older; }
    else { const have = new Set(c.list.map((m) => m.id)); c.list = [...c.list, ...r.messages.filter((m) => !have.has(m.id))]; c.newer = r.newer; }
    if (now !== id || !rows.get(edge)) return;
    const top = () => rows.get(edge).getBoundingClientRect().top, before = top();
    drawList();
    scroller().scrollTop += top() - before;
  } catch { /* scrolling again retries */ } finally { loading = false; }
}

function seen() {
  const c = now && chat(now);
  if (!c?.ready || !here() || c.newer || !document.hasFocus() || !atBottom() || !c.list.length) return;
  if (c.list.at(-1).id > (S.reads[now] || 0) || S.pings[now]) markRead(here());
}
export const markRead = (c) => {
  if (!c.last) return;
  S.reads[c.id] = c.last;
  delete S.pings[c.id];
  send({ t: "read", channel: c.id, last: c.last });
  paint("side", "rail");
};

// --- live changes ---------------------------------------------------------------------------------------------
on("message", ({ message: m, nonce }) => {
  const c = chats.get(m.channel);
  if (!c?.ready) return;
  if (nonce) c.pending = c.pending.filter((p) => { if (p.nonce === nonce) p.el?.remove(); return p.nonce !== nonce; });
  if (c.newer || c.list.some((x) => x.id === m.id)) return;
  const prev = c.list.at(-1);
  c.list.push(m);
  const shown = m.channel === now;
  if (c.list.length > 400 && (!shown || stick)) {
    c.list.splice(0, c.list.length - 200);
    c.older = true;
    if (shown) { drawList(); toBottom(); seen(); }
    return;
  }
  if (!shown) return;
  if (!document.hasFocus() && !divider && m.author !== S.me) divider = prev?.id || 0;
  const keep = stick || m.author === S.me, els = block(c.list, c.list.length - 1), waiting = c.pending.find((p) => p.el?.isConnected)?.el;
  waiting ? waiting.before(...els) : listEl().append(...els);
  if (keep) toBottom();
  seen();
});
on("edit", (m) => {
  const c = chats.get(m.channel), i = c ? c.list.findIndex((x) => x.id === m.id) : -1;
  if (i < 0) return;
  c.list[i] = m;
  if (m.channel === now && editing !== m.id) redraw(m.id);
});
on("reactions", (e) => {
  const m = chats.get(e.channel)?.list.find((x) => x.id === e.id);
  if (!m) return;
  m.reactions = e.reactions;
  if (e.channel === now && editing !== m.id) redraw(m.id);
});
on("delete", (e) => {
  const c = chats.get(e.channel);
  if (!c) return;
  c.list = c.list.filter((m) => m.id !== e.id);
  for (const m of c.list) if (m.reply?.id === e.id) m.reply = { id: 0 };
  if (c.reply?.id === e.id) { c.reply = null; if (e.channel === now) drawReply(); }
  if (editing === e.id) editing = null;
  if (e.channel === now) redrawAll();
});
on("hello", () => { for (const c of chats.values()) c.ready = false; });        // anything may have happened while away
on("blocks user guild", redrawAll);
on("guild-gone dm-gone", () => { for (const id of [...chats.keys()]) if (!channelById(id)) chats.delete(id); });

// Called by the box when something is sent.
export async function showPending(p) {
  const c = chat(p.channel);
  divider = 0;
  $(".new", listEl())?.remove();
  if (c.newer) { c.ready = false; await open(p.channel); }
  c.pending.push(p);
  if (now === p.channel) { listEl().append(pendingView(p)); toBottom(); }
}
export const scrollToLatest = toBottom;

export function setup() {
  const s = scroller();
  s.addEventListener("scroll", () => {
    if (!now) return;
    stick = atBottom();
    if (s.scrollTop < 500) more(-1);
    if (s.scrollHeight - s.scrollTop - s.clientHeight < 400) more(1);
    if (stick) seen();
  }, { passive: true });
  const hold = new ResizeObserver(() => { if (stick && now && !chat(now).newer) s.scrollTop = s.scrollHeight; });
  hold.observe(listEl());
  hold.observe(s);
  addEventListener("focus", seen);
  addEventListener("blur", () => { if (now && here() && !unread(here())) divider = 0; });
  $("#latest").addEventListener("click", () => { chat(now).ready = false; open(now); });
}
export const close = () => { if (now && channelById(now)) keepDraft(); now = null; };
export const reopen = () => { if (now && here()) return open(now); };

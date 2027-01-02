// The box you type in: drafts, attachments, replies, @ # : suggestions, and sending.
import { $, h, icon, iconButton, bytes, toast, store } from "./util.js";
import { S, on, api, upload, send, channelById, here, nameOf, isMod, canPost, peopleIn, label, guildById } from "./state.js";
import { encode } from "./markdown.js";
import * as emoji from "./emoji.js";
import { avatar } from "./people.js";
import { rich } from "./rich.js";
import { current, editLast, showPending, scrollToLatest } from "./chat.js";

const MAX = 20_000, MAX_FILES = 20;

// What's loaded and half-written in each channel.
export const chats = new Map();
export const chat = (id) => {
  if (!chats.has(id)) chats.set(id, { list: [], older: false, newer: false, ready: false, draft: store.get("draft." + id, ""), files: [], reply: null, pending: [] });
  return chats.get(id);
};
const mine = () => chat(current());
export const focusBox = () => $("#box").focus();
export const grow = (t) => { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, innerHeight * 0.45) + "px"; };
export const keepDraft = () => { const c = mine(); c.draft = $("#box").value; store.set("draft." + current(), c.draft || null); };

// --- typed names ↔ stored ids ------------------------------------------------------------------------------
export const typedNames = (c) => ({ user: (id) => S.users[id]?.username, channel: (id) => c.guild && guildById(c.guild).channels.find((x) => x.id === id)?.name, emoji: (n) => emoji.customByName(n)?.file });
export function encodeFor(c, text) {
  const people = peopleIn(c), chans = c.guild ? guildById(c.guild).channels : [];
  return encode(text, { user: (n) => people.find((id) => S.users[id]?.username === n), channel: (n) => chans.find((x) => x.name.toLowerCase() === n)?.id, emoji: emoji.lookup });
}

// --- drawing ---------------------------------------------------------------------------------------------------
export function setBox() {
  const c = mine(), ch = here(), box = $("#box"), may = canPost(ch);
  box.value = c.draft;
  box.disabled = !may;
  box.placeholder = may ? `Message ${label(ch)}` : "Only mods can post here";
  $("#composer").classList.toggle("shut", !may);
  hide();
  grow(box);
  drawReply();
  drawTray();
}
export function drawReply() {
  const r = current() && mine().reply;
  $("#reply").replaceChildren(...(r ? [h("span", "Replying to ", h("b", nameOf(r.author))), iconButton("close", "Stop replying", () => { mine().reply = null; drawReply(); })] : []));
}
function drawTray() {
  $("#tray").replaceChildren(...mine().files.map((f) => h("div.up", { class: f.error ? "bad" : "" },
    f.thumb ? h("img", { src: f.thumb, alt: "" }) : icon("file"),
    h("div", h("span", f.name), h("small", f.error || bytes(f.size)), (f.bar = h("i", { style: { width: f.pct * 100 + "%" } }))),
    iconButton("close", `Remove ${f.name}`, () => { f.job.cancel(); for (const c of chats.values()) c.files = c.files.filter((x) => x !== f); if (f.thumb) URL.revokeObjectURL(f.thumb); drawTray(); }))));
}

// --- attachments -------------------------------------------------------------------------------------------------
async function measure(file) {                 // so pictures take up their space before they load
  if (/^image\/(?!svg)/.test(file.type)) {
    const b = await createImageBitmap(file).catch(() => null);
    if (!b) return {};
    const r = { w: b.width, h: b.height };
    b.close();
    return r;
  }
  if (/^video\//.test(file.type)) {
    const v = h("video", { preload: "metadata", src: URL.createObjectURL(file) });
    await new Promise((r) => { v.onloadedmetadata = v.onerror = r; setTimeout(r, 4000); });
    URL.revokeObjectURL(v.src);
    return v.videoWidth ? { w: v.videoWidth, h: v.videoHeight } : {};
  }
  return {};
}
export function attach(files) {
  const ch = here();
  if (!ch || !canPost(ch) || !files.length) return;
  const c = mine();
  for (const file of files) {
    if (c.files.length >= MAX_FILES) { toast(`At most ${MAX_FILES} files in one message.`, true); break; }
    if (S.maxUpload && file.size > S.maxUpload) { toast(`${file.name} is over this server's ${bytes(S.maxUpload)} limit.`, true); continue; }
    const f = { name: file.name || "pasted.png", size: file.size, pct: 0, thumb: /^image\/(?!svg)/.test(file.type) ? URL.createObjectURL(file) : null };
    let cancelled = false;
    f.job = { cancel() { cancelled = true; } };
    f.done = measure(file).then((dim) => {
      if (cancelled) throw new Error("Cancelled");
      f.job = upload(file, { ...dim, progress: (p) => { f.pct = p; if (f.bar) f.bar.style.width = p * 100 + "%"; } });
      return f.job.done;
    });
    f.done.catch((e) => { f.error = e.message; if (c.files.includes(f) && c === mine()) drawTray(); });
    c.files.push(f);
  }
  drawTray();
  focusBox();
}

// --- sending ---------------------------------------------------------------------------------------------------------
// A message shows at once, greyed, and is replaced when the server's copy arrives.
export function pendingView(p) {
  const gid = channelById(p.channel)?.guild;
  const retry = () => { p.error = null; p.el.replaceWith(pendingView(p)); deliver(p); };
  const discard = () => { const c = chat(p.channel); c.pending = c.pending.filter((x) => x !== p); p.el.remove(); };
  return (p.el = h("article.msg.pending", { class: p.error ? "bad" : "" }, h("span.gut", avatar(S.me, gid, 40)), h("div.body",
    h("header", h("span.name", nameOf(S.me, gid)), h("time", p.error || (p.files.length ? "Uploading…" : "Sending…")),
      p.error && h("button.linky", { type: "button", onclick: retry }, "Try again"), p.error && h("button.linky", { type: "button", onclick: discard }, "Discard")),
    p.body && rich(p.body, gid), p.files.length > 0 && h("small.dim", p.files.map((f) => f.name).join(", ")))));
}
async function deliver(p) {
  const settle = () => { const c = chat(p.channel); c.pending = c.pending.filter((x) => x !== p); p.el?.remove(); };
  try {
    const files = [];
    for (const f of p.files) files.push(await f.done);
    await api("POST", `/channels/${p.channel}/messages`, { body: p.body, files, reply: p.reply, sticker: p.sticker, nonce: p.nonce });
    for (const f of p.files) if (f.thumb) URL.revokeObjectURL(f.thumb);
    setTimeout(settle, 4000);                  // normally long gone; this is for when the live copy got lost
  } catch (e) {
    p.error = e.message;
    const old = p.el;
    if (old?.isConnected) old.replaceWith(pendingView(p));
  }
}
async function post({ body = "", files = [], sticker }) {
  const c = mine(), p = { channel: current(), body, files, sticker, reply: c.reply?.id, nonce: Math.random().toString(36).slice(2) };
  c.reply = null;
  drawReply();
  await showPending(p);
  deliver(p);
}
let told = 0;
function submit() {
  const box = $("#box"), c = mine(), ch = here(), files = c.files;
  if (!ch || !canPost(ch)) return;
  const body = encodeFor(ch, box.value.trim());
  if (files.some((f) => f.error)) return toast("One of the files didn't upload. Remove it and try again.", true);
  if (!body && !files.length) return;
  if (body.length > MAX) return toast(`That's ${(body.length - MAX).toLocaleString()} characters too long. Attach it as a text file instead.`, true);
  c.files = [];
  box.value = "";
  told = 0;
  grow(box);
  keepDraft();
  drawTray();
  post({ body, files });
  box.focus();
}

// --- who's typing --------------------------------------------------------------------------------------------------------
const typing = new Map();
on("typing", (e) => {
  if (S.blocks.has(e.user)) return;
  if (!typing.has(e.channel)) typing.set(e.channel, new Map());
  const m = typing.get(e.channel);
  clearTimeout(m.get(e.user));
  m.set(e.user, setTimeout(() => { m.delete(e.user); drawTyping(); }, 6000));
  drawTyping();
});
on("message", ({ message: m }) => { typing.get(m.channel)?.delete(m.author); drawTyping(); });
export function drawTyping() {
  const who = [...(typing.get(current())?.keys() || [])].map((u) => nameOf(u));
  $("#typing").textContent = !who.length ? "" : who.length === 1 ? `${who[0]} is typing…` : who.length < 4 ? `${who.slice(0, -1).join(", ")} and ${who.at(-1)} are typing…` : "Several people are typing…";
}

// --- suggestions ------------------------------------------------------------------------------------------------------------
let sug = null;
const hide = () => { sug = null; $("#suggest").hidden = true; };
export function complete(t) {
  const m = /(^|[\s(])([@#:])([\w.+-]*)$/.exec(t.value.slice(0, t.selectionStart)), c = here();
  let items = [];
  if (m && c) {
    const q = m[3].toLowerCase();
    const put = (text) => () => { const at = t.selectionStart - m[3].length - 1; t.setRangeText(text + " ", at, t.selectionStart, "end"); t.dispatchEvent(new Event("input")); };
    if (m[2] === "@") {
      items = peopleIn(c).filter((id) => S.users[id]).map((id) => ({ id, n: nameOf(id).toLowerCase(), u: S.users[id].username })).filter((x) => x.n.includes(q) || x.u.includes(q))
        .sort((a, b) => b.u.startsWith(q) - a.u.startsWith(q) || a.n.localeCompare(b.n)).slice(0, 8)
        .map((x) => ({ el: [avatar(x.id, c.guild, 22), h("span", nameOf(x.id)), h("small", "@" + x.u)], run: put("@" + x.u) }));
      if ("everyone".startsWith(q) && (!c.guild || isMod(c.guild))) items.push({ el: [icon("people"), h("span", "everyone"), h("small", "Notify the whole channel")], run: put("@everyone") });
    } else if (m[2] === "#" && c.guild) {
      items = guildById(c.guild).channels.filter((x) => x.name.toLowerCase().includes(q) && !/\s/.test(x.name)).slice(0, 8).map((x) => ({ el: [icon(x.type === "voice" ? "speaker" : "hash"), h("span", x.name)], run: put("#" + x.name) }));
    } else if (m[2] === ":" && q.length >= 2) {
      items = emoji.search(q, 8).map((x) => ({ el: [emoji.show(x.key), h("span", `:${x.name}:`)], run: put(x.e ? `:${x.name}:` : x.key) }));
    }
  }
  if (!items.length) return hide();
  sug = { items, at: 0, t };
  const box = $("#suggest");
  box.replaceChildren(...items.map((x, i) => h("button", { type: "button", class: i ? "" : "on", onpointerdown: (e) => { e.preventDefault(); x.run(); } }, x.el)));
  box.hidden = false;
}
// True when the key was for the suggestion list.
export function completing(e) {
  if (!sug || e.isComposing) return false;
  const move = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (move) { sug.at = (sug.at + move + sug.items.length) % sug.items.length; [...$("#suggest").children].forEach((b, i) => b.classList.toggle("on", i === sug.at)); }
  else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") sug.items[sug.at].run();
  else if (e.key === "Escape") hide();
  else return false;
  e.preventDefault();
  e.stopPropagation();
  return true;
}

export function setup() {
  const box = $("#box");
  box.addEventListener("input", () => {
    grow(box);
    complete(box);
    keepDraft();
    if (box.value && Date.now() - told > 4000) { told = Date.now(); send({ t: "typing", channel: current() }); }
  });
  box.addEventListener("blur", () => setTimeout(() => { if (sug?.t === box) hide(); }, 100));
  box.addEventListener("keydown", (e) => {
    if (completing(e)) return;
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !matchMedia("(pointer:coarse)").matches) { e.preventDefault(); submit(); }
    else if (e.key === "Escape" && mine().reply) { mine().reply = null; drawReply(); }
    else if (e.key === "Escape") scrollToLatest();
    else if (e.key === "ArrowUp" && !box.value && editLast()) e.preventDefault();
  });
  $("#composer").addEventListener("submit", (e) => { e.preventDefault(); submit(); });

  const file = h("input", { type: "file", multiple: true, hidden: true, id: "file", onchange: () => { attach([...file.files]); file.value = ""; } });
  document.body.append(file);
  $("#b-file").addEventListener("click", () => file.click());
  $("#b-emoji").addEventListener("click", (e) => emoji.picker(e.currentTarget, ["emoji", "sticker"], (kind, x) => {
    if (kind === "sticker") return post({ sticker: x.file });
    const name = /^<:(\w+)/.exec(x)?.[1];
    box.setRangeText(name ? `:${name}: ` : x, box.selectionStart, box.selectionEnd, "end");
    box.dispatchEvent(new Event("input"));
    if (!$(".picker")) box.focus();
  }));

  const busy = () => $("dialog[open]");
  addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length && !busy()) { e.preventDefault(); attach(f); } });
  let over = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes("Files");
  const drop = $("#drop");
  addEventListener("dragenter", (e) => { if (hasFiles(e) && !busy()) { over++; drop.hidden = !here() || !canPost(here()); } });
  addEventListener("dragleave", (e) => { if (hasFiles(e) && --over <= 0) { over = 0; drop.hidden = true; } });
  addEventListener("dragover", (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener("drop", (e) => { if (!hasFiles(e)) return; e.preventDefault(); over = 0; drop.hidden = true; if (!busy()) attach([...e.dataTransfer.files]); });

  // Start typing anywhere and it lands in the box.
  addEventListener("keydown", (e) => {
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== " " && !box.disabled && !e.target.closest?.("input, textarea, select, dialog, .float")) box.focus();
  });
}

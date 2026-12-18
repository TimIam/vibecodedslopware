// Message text and attachments, as elements. Only ever builds nodes and text, never HTML from a string.
import { h, icon, iconButton, bytes, copy, dialog } from "./util.js";
import { S, emit, channelById, nameOf, fileUrl, titleOf } from "./state.js";
import { parse, plain, onlyEmoji } from "./markdown.js";
import { pictureOf } from "./emoji.js";
import { profile } from "./people.js";

export const preview = (body, gid) => plain(body, { user: (id) => S.users[id] && nameOf(id, gid), channel: (id) => { const c = channelById(id); return c && titleOf(c); } });

const ELS = { b: "strong", i: "em", u: "u", s: "s", h1: "h3", h2: "h4", h3: "h5", quote: "blockquote" };

function spoiler(kids) {
  const s = h("span.spoiler", { tabIndex: 0, role: "button", "aria-label": "Spoiler, press to show" }, h("span", kids));
  const show = (e) => {
    if (s.classList.contains("shown") || (e.type === "keydown" && e.key !== "Enter")) return;
    e.preventDefault();
    e.stopPropagation();
    s.classList.add("shown");
    s.removeAttribute("aria-label");
    s.removeAttribute("role");
  };
  s.addEventListener("click", show, true);
  s.addEventListener("keydown", show);
  return s;
}

function node(n, gid) {
  if (typeof n === "string") return n;
  const kids = () => n.c.map((c) => node(c, gid));
  switch (n.t) {
    case "p": return h("p", kids());
    case "pre": return h("div.pre", h("pre", h("code", n.text)), h("button.copy", { type: "button", onclick: () => copy(n.text) }, "Copy"));
    case "code": return h("code", n.text);
    case "li": return h("div.li", { style: { "--d": n.depth }, data: { n: n.n ? n.n + "." : "•" } }, kids());
    case "a": return h("a", { href: n.href, target: "_blank", rel: "noopener noreferrer", title: n.href }, kids());
    case "spoiler": return spoiler(kids());
    case "user": return S.users[n.id]
      ? h("button.mention", { type: "button", class: n.id === S.me ? "me" : "", onclick: (e) => profile(n.id, e.currentTarget) }, "@" + nameOf(n.id, gid))
      : h("span.mention", "@someone");
    case "channel": {
      const c = channelById(n.id);
      return c ? h("button.mention", { type: "button", onclick: () => emit("go", c.id) }, "#" + titleOf(c)) : h("span.mention", "#private");
    }
    case "everyone": return h("span.mention.me", n.text);
    case "emoji": return pictureOf({ name: n.name, file: n.id });
    default: return h(ELS[n.t], kids());
  }
}

export function rich(body, gid) {
  const tree = parse(body), el = h("div.text", tree.map((n) => node(n, gid)));
  if (onlyEmoji(tree)) el.classList.add("jumbo");
  return el;
}

// --- files ---------------------------------------------------------------------------------------------
const saveUrl = (f) => fileUrl(f.id, f.name) + "?download";
function lightbox(f) {
  dialog("light", (close) => [
    h("img", { src: fileUrl(f.id, f.name), alt: f.name, onclick: close }),
    h("div.row", h("span", `${f.name} · ${bytes(f.size)}`), h("a", { href: saveUrl(f), download: f.name }, "Save original")),
  ]);
}
export function fileView(f) {
  const url = fileUrl(f.id, f.name);
  const size = f.w && f.h ? { "aspect-ratio": `${f.w}/${f.h}`, width: Math.round(Math.min(f.w, 460, (360 * f.w) / f.h)) + "px" } : {};
  if (/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(f.type)) {
    return h("button.pic", { type: "button", "aria-label": `Open ${f.name}`, style: size, onclick: () => lightbox(f) }, h("img", { src: url, alt: f.name, loading: "lazy" }));
  }
  if (/^video\/(mp4|webm|quicktime|ogg)$/.test(f.type)) return h("video.pic", { src: url, controls: true, preload: "metadata", style: size, playsInline: true });
  const card = h("div.file", icon("file"), h("div", h("a", { href: saveUrl(f), download: f.name }, f.name), h("small", bytes(f.size))),
    h("a.ib", { href: saveUrl(f), download: f.name, title: "Download", "aria-label": `Download ${f.name}` }, icon("down")));
  return /^audio\//.test(f.type) ? h("div.audio", card, h("audio", { src: url, controls: true, preload: "none" })) : card;
}

// Message text: parsing, and turning what people type into what gets stored. No DOM in here.
//
// Stored text refers to people, channels and custom emoji by id: <@id>, <#id>, <:name:file>.

const MARKS = [["**", "b"], ["__", "u"], ["~~", "s"], ["||", "spoiler"], ["*", "i"], ["_", "i"]];
const URL_RE = /https?:\/\/[^\s<>]+/y, TOKEN = /<(?:@([\w-]+)|#([\w-]+)|:(\w+):([\w-]+)|(https?:\/\/[^\s<>]+))>/y;
const LINK = /\[([^\]\n]{1,300})\]\((https?:\/\/[^\s<>()]+(?:\([^\s<>()]*\)[^\s<>()]*)*)\)/y, EVERYONE = /@(everyone|here)\b/y;
const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };
const wordy = (c) => !!c && /[\p{L}\p{N}]/u.test(c);

export function inline(src, depth = 0) {
  const out = [], never = new Set();           // never: marks known to have no partner further on
  let buf = "";
  const flush = () => { if (buf) out.push(buf); buf = ""; };
  const put = (node) => { flush(); out.push(node); };
  for (let i = 0; i < src.length;) {
    const c = src[i];
    let m;
    if (c === "\\" && /[\\*_~|`<>#@:[\]()-]/.test(src[i + 1] || "")) { buf += src[i + 1]; i += 2; continue; }
    if (c === "`") {
      let n = 1;
      while (src[i + n] === "`") n++;
      const tick = "`".repeat(n), end = never.has(tick) ? -1 : src.indexOf(tick, i + n);
      if (end > 0) { put({ t: "code", text: src.slice(i + n, end) }); i = end + n; continue; }
      never.add(tick); buf += tick; i += n; continue;
    }
    if (c === "<" && (m = at(TOKEN, src, i))) {
      put(m[1] ? { t: "user", id: m[1] } : m[2] ? { t: "channel", id: m[2] } : m[3] ? { t: "emoji", name: m[3], id: m[4] } : { t: "a", href: m[5], c: [m[5]] });
      i += m[0].length; continue;
    }
    if (c === "[" && (m = at(LINK, src, i))) { put({ t: "a", href: m[2], c: inline(m[1], depth + 1) }); i += m[0].length; continue; }
    if (c === "h" && !wordy(src[i - 1]) && (m = at(URL_RE, src, i))) {
      let u = m[0].replace(/[.,:;"'!?*~|]+$/, "");
      while (u.endsWith(")") && u.split("(").length < u.split(")").length) u = u.slice(0, -1);
      put({ t: "a", href: u, c: [u] }); i += u.length; continue;
    }
    if (c === "@" && !wordy(src[i - 1]) && (m = at(EVERYONE, src, i))) { put({ t: "everyone", text: m[0] }); i += m[0].length; continue; }
    const mark = depth < 8 && MARKS.find(([d]) => src.startsWith(d, i) && !never.has(d));
    if (mark) {
      const [d, t] = mark, from = i + d.length;
      let end = src[from] === " " && d.length === 1 ? -1 : src.indexOf(d, from + 1);
      // Single marks mustn't grab half of a double one, and snake_case isn't italics.
      if (d.length === 1) {
        while (end > 0 && (src[end + 1] === d || src[end - 1] === d || src[end - 1] === " " || (d === "_" && wordy(src[end + 1])))) end = src.indexOf(d, end + (src[end + 1] === d ? 2 : 1));
        if (d === "_" && wordy(src[i - 1])) { buf += c; i++; continue; }
      }
      if (end > from) {
        if (d === "**" && src[end + 2] === "*") end++;           // ***both***
        put({ t, c: inline(src.slice(from, end), depth + 1) }); i = end + d.length; continue;
      }
      if (end < 0 && src[from] !== " ") never.add(d);
      buf += d; i += d.length; continue;
    }
    buf += c; i++;
  }
  flush();
  return out;
}

export function parse(src) {
  const out = [], lines = src.split("\n");
  let para = [];
  const flush = () => { if (para.length) out.push({ t: "p", c: inline(para.join("\n")) }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    let m;
    const fence = l.indexOf("```");
    if (fence >= 0) {
      const rest = [l.slice(fence + 3), ...lines.slice(i + 1)].join("\n"), end = rest.indexOf("```");
      if (end >= 0) {
        if (l.slice(0, fence).trim()) para.push(l.slice(0, fence));
        flush();
        let text = rest.slice(0, end), lang = "";
        if ((m = /^([\w+#.-]{1,20})\n/.exec(text))) { lang = m[1]; text = text.slice(m[0].length); }
        out.push({ t: "pre", lang, text: text.replace(/^\n/, "").replace(/\n$/, "") });
        const after = rest.slice(end + 3).replace(/^[ \t]*\n?/, "");
        lines.splice(0, lines.length, ...(after ? after.split("\n") : []));
        i = -1;
        continue;
      }
    }
    if ((m = /^(#{1,3}) +(\S.*)$/.exec(l))) { flush(); out.push({ t: "h" + m[1].length, c: inline(m[2]) }); }
    else if ((m = /^> ?(.*)$/.exec(l))) {
      flush();
      const q = [m[1]];
      while (/^> ?/.test(lines[i + 1] || "")) q.push(lines[++i].replace(/^> ?/, ""));
      out.push({ t: "quote", c: inline(q.join("\n")) });
    } else if ((m = /^( *)(?:[-*]|(\d{1,4})[.)]) +(\S.*)$/.exec(l))) { flush(); out.push({ t: "li", depth: Math.min(4, m[1].length >> 1), n: m[2], c: inline(m[3]) }); }
    else para.push(l);
  }
  flush();
  return out;
}

// Plain one-line version, for reply previews and notifications.
export function plain(src, names = {}) {
  const walk = (n) => (typeof n === "string" ? n : n.t === "user" ? "@" + (names.user?.(n.id) || "someone") : n.t === "channel" ? "#" + (names.channel?.(n.id) || "channel")
    : n.t === "emoji" ? `:${n.name}:` : n.t === "spoiler" ? "▇▇▇" : n.text ?? n.c.map(walk).join(""));
  return parse(src).map(walk).join(" ").replace(/\s+/g, " ").trim();
}

// Only emoji, and not many of them: shown large.
export function onlyEmoji(nodes) {
  if (nodes.length !== 1 || nodes[0].t !== "p") return false;
  let n = 0;
  for (const c of nodes[0].c) {
    if (c.t === "emoji") n++;
    else if (typeof c !== "string" || /[^\p{Extended_Pictographic}\p{Emoji_Component}‍️\s]|[\d#*]/u.test(c)) return false;
    else n += [...new Intl.Segmenter().segment(c.replace(/\s/g, ""))].length;
  }
  return n > 0 && n <= 24;
}

const outsideCode = (s, fn) => s.split(/(```[\s\S]*?```|`[^`\n]+`)/).map((part, i) => (i % 2 ? part : fn(part))).join("");

// Typed → stored. find.user("ann") / find.channel("general") / find.emoji("blob") return an id, or the
// replacement text for emoji; anything not found is left exactly as typed.
export function encode(s, find) {
  return outsideCode(s, (part) => part
    .replace(/(^|[^\w<])@([a-z0-9][a-z0-9_.]*)/gi, (all, before, name) => {
      for (let n = name; n; n = n.replace(/[._]?[^._]*$|[._]$/, "")) {           // "@ann." is Ann and a full stop
        const id = find.user(n.toLowerCase());
        if (id) return `${before}<@${id}>${name.slice(n.length)}`;
        if (!/[._]/.test(n)) break;
      }
      return all;
    })
    .replace(/(^|[\s(])#([^\s#<>,.!?()]+)/g, (all, before, name) => { const id = find.channel(name.toLowerCase()); return id ? `${before}<#${id}>` : all; })
    .replace(/(<)?:(\w{2,}):/g, (all, open, name) => (open ? all : find.emoji(name) || all)));
}
// Stored → typed, for editing.
export const decode = (s, name) => outsideCode(s, (part) => part
  .replace(/<@([\w-]+)>/g, (all, id) => (name.user(id) ? "@" + name.user(id) : all))
  .replace(/<#([\w-]+)>/g, (all, id) => (name.channel(id) ? "#" + name.channel(id) : all))
  .replace(/<:(\w+):([\w-]+)>/g, (all, n, id) => (name.emoji(n) === id ? `:${n}:` : all)));

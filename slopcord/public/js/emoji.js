// Standard and custom emoji, stickers and sounds: looking them up and picking them.
// Custom ones from any server you're in work everywhere.
import { h, float, closeFloat, store, icon } from "./util.js";
import { S, fileUrl } from "./state.js";

let groups = null;
const bySlug = new Map();
const ALIAS = { smile: "grinning_face_with_smiling_eyes", joy: "face_with_tears_of_joy", sob: "loudly_crying_face", heart: "red_heart", thumbsup: "thumbs_up", thumbsdown: "thumbs_down", tada: "party_popper", pray: "folded_hands", wave: "waving_hand", clap: "clapping_hands", thinking: "thinking_face", sunglasses: "smiling_face_with_sunglasses", rofl: "rolling_on_the_floor_laughing", poop: "pile_of_poo", cry: "crying_face", angry: "angry_face", sweat_smile: "grinning_face_with_sweat", heart_eyes: "smiling_face_with_heart_eyes", wink: "winking_face", shrug: "person_shrugging", facepalm: "person_facepalming", check: "check_mark_button", beer: "beer_mug", muscle: "flexed_biceps", salute: "saluting_face" };

export const ready = fetch("/emoji.json").then((r) => r.json()).then((g) => {
  groups = g;
  for (const [, list] of g) for (const e of list) bySlug.set(e[1], e);
  for (const [a, b] of Object.entries(ALIAS)) if (bySlug.has(b)) bySlug.set(a, bySlug.get(b));
}).catch(() => { groups = []; });

// Servers with something of this kind; the one you're in comes first.
export const custom = (kind) => [...S.guilds].sort((a, b) => (b.id === S.view.guild) - (a.id === S.view.guild)).map((g) => ({ guild: g, list: g.emoji.filter((e) => e.kind === kind) })).filter((x) => x.list.length);
export const customByName = (name) => custom("emoji").flatMap((x) => x.list).find((e) => e.name === name) || null;
// What ":name:" should become in a stored message.
export const lookup = (name) => { const c = customByName(name); return c ? `<:${c.name}:${c.file}>` : bySlug.get(name.toLowerCase())?.[0] || null; };
export const pictureOf = (e, cls = "emoji") => h("img", { class: cls, src: fileUrl(e.file), alt: `:${e.name}:`, title: `:${e.name}:`, draggable: false });
// A stored reaction or token: a standard emoji as text, a custom one as its picture.
export function show(key, cls) {
  const m = /^<:(\w+):([\w-]+)>$/.exec(key);
  return m ? pictureOf({ name: m[1], file: m[2] }, cls) : h("span.uni", key);
}
export function search(q, max = 60) {
  q = q.toLowerCase().replace(/[:\s]+/g, "_").replace(/^_|_$/g, "");
  const mine = custom("emoji").flatMap((x) => x.list).filter((e) => e.name.toLowerCase().includes(q)).map((e) => ({ key: `<:${e.name}:${e.file}>`, name: e.name, e }));
  const words = q.replace(/_/g, " "), alias = Object.keys(ALIAS).filter((a) => a.startsWith(q)).map((a) => ALIAS[a]);
  const score = (e) => (e[1] === q || alias.includes(e[1]) ? 0 : e[1].startsWith(q) ? 1 : e[1].includes(q) ? 2 : e[2].includes(words) ? 3 : 9);
  const std = (groups || []).flatMap(([, l]) => l).map((e) => [score(e), e]).filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).map(([, e]) => ({ key: e[0], name: e[1] }));
  return [...mine, ...std].slice(0, max);
}

const recent = () => store.get("recent", ["👍", "😂", "❤️", "🔥", "👀", "🎉"]);
export const used = (key) => store.set("recent", [key, ...recent().filter((k) => k !== key)].slice(0, 24));
export const quick = (n) => recent().slice(0, n);

// tabs: which of emoji / sticker / sound to offer. pick(kind, thing): thing is a key, or an emoji row.
// Hold Shift to pick several.
export async function picker(where, tabs, pick, opts = {}) {
  await ready;
  let tab = tabs[0];
  const input = h("input", { type: "search", placeholder: "Search", "aria-label": "Search", spellcheck: false });
  const body = h("div.pick-body"), jump = h("div.pick-jump");
  const choose = (kind, thing, stay) => { if (kind === "emoji") used(thing); if (!stay) closeFloat(); pick(kind, thing); };
  const emojiButton = (key, name) => h("button.em", { type: "button", title: `:${name}:`, "aria-label": name, onclick: (ev) => choose("emoji", key, ev.shiftKey) }, show(key));
  const section = (title, kids, cls = "") => h("section", h("h4", title), h("div.grid", { class: cls }, kids));
  const nothing = (what) => h("p.dim.pad", `No ${what} yet. Mods can add some in Server settings, and they work in every server and message.`);

  function draw() {
    const q = input.value.trim();
    jump.replaceChildren();
    if (tab === "emoji") {
      if (q) {
        const hit = search(q, 120);
        body.replaceChildren(hit.length ? section("Results", hit.map((e) => emojiButton(e.key, e.name))) : h("p.dim.pad", "Nothing matches."));
        return;
      }
      const secs = [["Recent", recent().map((k) => emojiButton(k, /^<:(\w+)/.exec(k)?.[1] || k)), quick(1)[0]],
        ...custom("emoji").map((x) => [x.guild.name, x.list.map((e) => emojiButton(`<:${e.name}:${e.file}>`, e.name)), `<:${x.list[0].name}:${x.list[0].file}>`]),
        ...groups.map(([n, l]) => [n, l.map((e) => emojiButton(e[0], e[1])), l[0][0]])];
      const els = secs.map(([t, k]) => section(t, k));
      body.replaceChildren(...els);
      jump.replaceChildren(...secs.map(([t, , k], i) => h("button", { type: "button", title: t, "aria-label": t, onclick: () => (body.scrollTop = els[i].offsetTop - body.offsetTop) }, show(k))));
    } else {
      const sets = custom(tab).map((x) => ({ ...x, list: x.list.filter((e) => e.name.toLowerCase().includes(q.toLowerCase())) })).filter((x) => x.list.length);
      const one = (e) => tab === "sticker"
        ? h("button.st", { type: "button", title: e.name, onclick: () => choose("sticker", e) }, pictureOf(e, "sticker"))
        : h("button.snd", { type: "button", onclick: () => choose("sound", e, true) }, icon("note"), h("span", e.name));
      body.replaceChildren(...(sets.length ? sets.map((x) => section(x.guild.name, x.list.map(one), tab)) : [q ? h("p.dim.pad", "Nothing matches.") : nothing(tab + "s")]));
    }
    body.scrollTop = 0;
  }
  const names = { emoji: "Emoji", sticker: "Stickers", sound: "Sounds" };
  const bar = tabs.length > 1 && h("div.tabs", { role: "tablist" }, tabs.map((t) => h("button", {
    type: "button", role: "tab", "aria-selected": String(t === tab),
    onclick: (e) => { tab = t; for (const b of bar.children) b.setAttribute("aria-selected", b === e.currentTarget); draw(); input.focus(); },
  }, names[t])));
  input.addEventListener("input", draw);
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); body.querySelector("button")?.click(); } });
  draw();
  float(h("div.picker", bar, h("div.pick-top", input), body, jump), where, { side: "end", ...opts });
  if (matchMedia("(hover:hover)").matches) input.focus();
}

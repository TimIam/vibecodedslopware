// People: pictures, profile cards, the member list, and what you can do to whom.
import { $, h, add, icon, menu, float, closeFloat, toast, attempt, ask, form, longDay, copy } from "./util.js";
import { S, on, emit, api, guildById, member, nameOf, avatarOf, fileUrl, isMod, peopleIn, here, openDm } from "./state.js";
import { V, setVolume, volumeOf } from "./voice.js";

const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360;
export const initials = (name) => name.split(/[\s_.-]+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join("").toUpperCase() || "?";
export function avatar(uid, gid, size = 32, dot = false) {
  const src = avatarOf(uid, gid), name = nameOf(uid, gid);
  return h("span.av", { style: { "--s": size + "px", "--h": hue(uid) }, data: { uid } },
    src ? h("img", { src, alt: "", draggable: false }) : h("b", initials(name)),
    dot && h("i.dot", { class: S.online[uid] || "offline", title: { online: "Online", idle: "Away", dnd: "Do not disturb" }[S.online[uid]] || "Offline" }));
}
export const guildIcon = (g, size = 48) => h("span.av.sq", { style: { "--s": size + "px", "--h": hue(g.id) } }, g.icon ? h("img", { src: fileUrl(g.icon), alt: "", draggable: false }) : h("b", initials(g.name)));

const roleNames = { owner: "Owner", mod: "Mod", member: "Member" };
const tell = (p, said) => p.then(() => said && toast(said), (e) => toast(e.message, true));

// Everything you may do to someone, as menu rows.
function actions(uid, gid) {
  const g = gid && guildById(gid), m = g && member(gid, uid), self = uid === S.me, name = nameOf(uid, gid);
  const over = m && !self && m.role !== "owner" && (g.role === "owner" || (g.role === "mod" && m.role === "member"));
  const setRole = (role) => tell(api("PATCH", `/guilds/${gid}/members/${uid}`, { role }));
  return [
    !self && ["Message", () => openDm(uid), { icon: "dm" }],
    m && (self || over) && [self ? "Change my nickname here" : "Change nickname", () => form(`Nickname in ${g.name}`, [{ name: "nick", label: "Nickname", value: m.nick || "", max: 40, placeholder: S.users[uid].name, autofocus: true, hint: "Leave it empty to use the normal name." }], "Save", (v) => api("PATCH", `/guilds/${gid}/members/${uid}`, v)), { icon: "edit" }],
    ["Copy username", () => copy("@" + S.users[uid].username)],
    null,
    m && g.role === "owner" && !self && [m.role === "mod" ? "Remove as mod" : "Make a mod", () => setRole(m.role === "mod" ? "member" : "mod"), { icon: "people" }],
    m && g.role === "owner" && !self && ["Hand over the server", async () => { if (await ask(`Make ${name} the owner?`, `They get full control of ${g.name} and you become a mod. Only they can undo it.`, "Hand over")) setRole("owner"); }],
    null,
    !self && [S.blocks.has(uid) ? "Unblock" : "Block", () => tell(api(S.blocks.has(uid) ? "DELETE" : "PUT", `/blocks/${uid}`), S.blocks.has(uid) ? "Unblocked" : `${name} can't message you, and you won't see what they write`), { danger: !S.blocks.has(uid) }],
    over && ["Kick", async () => { if (await ask(`Kick ${name}?`, "They can come back with a new invite.", "Kick")) tell(api("DELETE", `/guilds/${gid}/members/${uid}`)); }, { danger: true }],
    over && ["Ban", async () => { if (await ask(`Ban ${name}?`, "They're removed and can't rejoin until you lift the ban in Server settings.", "Ban")) tell(api("DELETE", `/guilds/${gid}/members/${uid}?ban=1`)); }, { danger: true }],
  ];
}
export const userMenu = (uid, e) => menu(e, [["Profile", () => profile(uid, e), { icon: "people" }], ...actions(uid, S.view.guild)]);

// The card itself is also the live preview in Settings.
export function card(u, { name = u.name, avatarEl, role, extra } = {}) {
  return h("div.card", { style: { "--c1": u.c1 || `oklch(.62 .13 ${hue(u.id)})`, "--c2": u.c2 || u.c1 || `oklch(.45 .1 ${hue(u.id)})` } },
    h("div.banner", u.banner && h("img", { src: fileUrl(u.banner), alt: "" })),
    avatarEl,
    h("div.card-in",
      h("h3", { class: u.c1 ? "dyed" : "" }, name),
      h("p.dim", "@" + u.username, role && role !== "member" && h("span.tag", role)),
      u.status && h("p.status", u.status), u.bio && h("p.bio", u.bio), extra));
}
export function profile(uid, where) {
  const gid = S.view.guild, u = S.users[uid], m = gid && member(gid, uid);
  if (!u) return;
  const inCall = uid !== S.me && V.peers.has(uid);
  const vol = inCall && h("label.field", h("span", "Their volume"), h("input", { type: "range", min: 0, max: 200, value: volumeOf(uid) * 100, oninput: (e) => { setVolume(uid, e.target.value / 100); e.target.title = e.target.value + "%"; } }));
  const el = card(u, {
    name: nameOf(uid, gid), role: m?.role, avatarEl: avatar(uid, gid, 80, true),
    extra: [h("p.dim.since", m ? `In this server since ${longDay(m.joined)}` : `Here since ${longDay(u.created)}`), vol,
      h("div.row", uid === S.me ? h("button.primary", { type: "button", onclick: () => { closeFloat(); emit("settings", "profile"); } }, "Edit profile")
        : h("button.primary", { type: "button", onclick: () => { closeFloat(); openDm(uid); } }, icon("dm"), "Message"),
        h("button.ib", { type: "button", title: "More", "aria-label": "More", onclick: (e) => menu(e, actions(uid, gid)) }, icon("more")))],
  });
  float(el, where, { side: "right" });
}

// --- the member list ------------------------------------------------------------------------------------
on("paint:members paint:all", () => {
  const box = $("#members"), c = here();
  if (!c || box.hidden) return;
  const all = peopleIn(c).filter((id) => S.users[id]), by = (a, b) => nameOf(a).localeCompare(nameOf(b));
  const row = (uid) => {
    const u = S.users[uid], m = c.guild && member(c.guild, uid);
    return h("button.person", { type: "button", class: S.online[uid] ? "" : "away", onclick: (e) => profile(uid, e.currentTarget), oncontextmenu: (e) => userMenu(uid, e) },
      avatar(uid, c.guild, 32, true),
      h("span.who", h("span.name", { class: u.c1 ? "dyed" : "", style: u.c1 ? { "--c1": u.c1, "--c2": u.c2 || u.c1 } : null }, nameOf(uid)), u.status && h("small", u.status)),
      m && m.role !== "member" && h("span.tag", m.role));
  };
  const group = (title, ids) => ids.length > 0 && [h("h4", `${title} · ${ids.length}`), ids.sort(by).map(row)];
  const top = box.scrollTop;
  box.replaceChildren();
  add(box, [group("Here now", all.filter((id) => S.online[id])), group("Away", all.filter((id) => !S.online[id]))]);
  box.scrollTop = top;
});

export function addToGroup(dm) {
  const pool = [...new Set(S.guilds.flatMap((g) => g.members.map((m) => m.user)))].filter((u) => u !== S.me && !dm?.people.includes(u) && S.users[u]);
  return pickPeople(dm ? "Add someone" : "New message", pool, !dm, async (ids) => {
    if (dm) for (const user of ids) await api("POST", `/dms/${dm.id}/people`, { user });
    else emit("go", (await api("POST", "/dms", { users: ids })).id);
  });
}
function pickPeople(title, pool, many, done) {
  if (!pool.length) return toast("There's nobody else to message yet. Invite someone to a server first.");
  form(title, [h("div.choose", pool.sort((a, b) => nameOf(a, null).localeCompare(nameOf(b, null))).map((uid) => h("label", h("input", { type: many ? "checkbox" : "radio", name: "who", value: uid }), avatar(uid, null, 28, true), h("span", nameOf(uid, null)), h("small", "@" + S.users[uid].username))))],
    many ? "Start" : "Add", async (_, el) => { const ids = new FormData(el).getAll("who"); if (!ids.length) throw new Error("Pick someone first."); await done(ids); }, many && "Pick one person, or several for a group.");
}
export { attempt, roleNames };

// Your settings, and a server's settings.
import { $, h, add, icon, iconButton, dialog, field, form, ask, attempt, toast, copy, store, bytes, when } from "./util.js";
import { S, on, api, upload, guildById, member, nameOf, fileUrl, isMod, disconnect } from "./state.js";
import { THEMES, look, setLook } from "./look.js";
import { V, prefs, setPrefs, refresh, audio } from "./voice.js";
import { avatar, card, guildIcon, userMenu } from "./people.js";

// Opens a file chooser and uploads what was picked. Resolves to { id, file }, or null if nothing was.
const IMAGES = "image/png,image/jpeg,image/gif,image/webp,image/avif";
export function choose(accept, many = false) {
  return new Promise((done) => { const i = h("input", { type: "file", accept, multiple: many, onchange: () => done([...i.files]), oncancel: () => done([]) }); i.click(); });
}
async function uploadOne(accept = IMAGES) {
  const [file] = await choose(accept);
  if (!file) return null;
  if (file.size > 25 * 1024 ** 2) throw new Error("Pictures and sounds here can be at most 25 MB.");
  return { id: await upload(file).done, file };
}

function sheet(title, tabs, first) {           // a full dialog with sections down the side
  return dialog("sheet", (close, d) => {
    const main = h("div.sheet-main"), nav = h("nav", h("h2", title));
    const go = (key) => {
      const t = tabs.find(([k]) => k === key) || tabs[0];
      for (const b of nav.querySelectorAll("button")) b.setAttribute("aria-current", String(b.dataset.k === t[0]));
      main.replaceChildren();
      const out = t[2](main, () => go(t[0]), close);
      if (out) add(main, out);
      main.scrollTop = 0;
    };
    d.go = go;
    add(nav, tabs.map(([k, label]) => h("button", { type: "button", data: { k }, onclick: () => go(k) }, label)));
    go(first || tabs[0][0]);
    return [nav, main, iconButton("close", "Close", close, { class: "shut-sheet" })];
  });
}

// --- you --------------------------------------------------------------------------------------------------
function profileTab(_, again) {
  const me = S.users[S.me], draft = { ...me };
  const box = h("div.preview");
  const draw = () => box.replaceChildren(card(draft, { avatarEl: h("span.av", { style: { "--s": "80px", "--h": 40 } }, draft.avatar ? h("img", { src: fileUrl(draft.avatar), alt: "" }) : h("b", (draft.name || "?")[0].toUpperCase())) }));
  draw();
  const set = (k) => (e) => { draft[k] = e.target.value; draw(); };
  const pick = (k) => attempt(async () => { const f = await uploadOne(); if (f) { draft[k] = f.id; draw(); } });
  const inputs = h("form.fields", {
    onsubmit: attempt(async () => {
      const p = {};
      for (const k of ["name", "status", "bio", "c1", "c2", "avatar", "banner"]) if ((draft[k] || "") !== (me[k] || "")) p[k] = draft[k] || null;
      if (Object.keys(p).length) await api("PATCH", "/me", p);
      toast("Saved");
      setTimeout(again, 100);
    }),
  },
  field({ name: "name", label: "Name", value: draft.name, max: 40, required: true }),
  field({ name: "status", label: "Status", value: draft.status, max: 140, placeholder: "What you're up to" }),
  field({ name: "bio", label: "About you", value: draft.bio, max: 4000, type: "area" }),
  h("div.row.wrap", h("button.ghost", { type: "button", onclick: pick("avatar") }, "Change picture"), h("button.ghost", { type: "button", onclick: pick("banner") }, "Change banner"),
    draft.avatar && h("button.ghost", { type: "button", onclick: () => { draft.avatar = null; draw(); } }, "Remove picture"), draft.banner && h("button.ghost", { type: "button", onclick: () => { draft.banner = null; draw(); } }, "Remove banner")),
  h("fieldset.row.wrap", h("legend", "Name and card colours"),
    h("input", { type: "color", value: draft.c1 || "#ff7a3d", "aria-label": "First colour", oninput: (e) => { draft.c1 = e.target.value; draft.c2 ??= e.target.value; draw(); } }),
    h("input", { type: "color", value: draft.c2 || draft.c1 || "#f2c14e", "aria-label": "Second colour", oninput: (e) => { draft.c2 = e.target.value; draft.c1 ??= e.target.value; draw(); } }),
    h("button.ghost", { type: "button", onclick: () => { draft.c1 = draft.c2 = null; draw(); } }, "Plain")),
  h("p.dim", "Animated pictures and banners work. GIF, WebP or AVIF, up to 25 MB."),
  h("div.row", h("button.primary", "Save")));
  for (const k of ["name", "status", "bio"]) inputs.elements[k].addEventListener("input", set(k));
  return [h("h3", "Profile"), h("div.split", inputs, box)];
}

function lookTab(_, again) {
  const l = look(), own = l.own;
  const swatch = (key, t) => h("button.swatch", { type: "button", "aria-pressed": String(l.theme === key), data: { mode: t.mode }, style: { "--hue": t.hue, "--tint": t.tint, "--cord": t.cord }, onclick: () => { setLook({ theme: key }); again(); } }, h("i"), h("span", t.name || "Your own"));
  const tweak = (k, f = Number) => (e) => setLook({ own: { ...look().own, [k]: f(e.target.value) } });
  return [h("h3", "Look"), h("div.swatches", Object.entries(THEMES).map(([k, t]) => swatch(k, t)), swatch("own", own)),
    l.theme === "own" && h("div.fields",
      field({ label: "Base", options: [["dark", "Dark"], ["light", "Light"], ["black", "Black"]], value: own.mode, onchange: tweak("mode", String) }),
      h("label.field", h("span", "Hue"), h("input.hue", { type: "range", min: 0, max: 360, value: own.hue, oninput: tweak("hue") })),
      h("label.field", h("span", "Strength"), h("input", { type: "range", min: 0, max: 0.08, step: 0.002, value: own.tint, oninput: tweak("tint") })),
      h("label.field", h("span", "Cord colour"), h("input", { type: "color", value: own.cord, oninput: tweak("cord", String) }))),
    h("h4", "Text"), h("div.fields",
      h("label.field", h("span", "Size"), h("input", { type: "range", min: 13, max: 22, value: l.size, oninput: (e) => setLook({ size: +e.target.value }) })),
      field({ type: "check", label: "Pack messages closer together", value: l.tight, onchange: (e) => setLook({ tight: e.target.checked }) }))];
}

function voiceTab(main) {
  const p = prefs(), num = (k) => (e) => save({ [k]: +e.target.value }), save = (x) => { setPrefs(x); if (V.channel) refresh(); };
  const devices = h("div.fields"), level = h("i");
  let test = null;
  const list = async () => {
    const all = (await navigator.mediaDevices?.enumerateDevices().catch(() => [])) || [];
    const opt = (kind, what) => [["", "Whatever the system uses"], ...all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== "default").map((d, i) => [d.deviceId, d.label || `${what} ${i + 1}`])];
    devices.replaceChildren(field({ label: "Microphone", options: opt("audioinput", "Microphone"), value: p.mic, onchange: (e) => save({ mic: e.target.value }) }),
      field({ label: "Speakers", options: opt("audiooutput", "Speakers"), value: p.out, onchange: (e) => save({ out: e.target.value }) }),
      field({ label: "Camera", options: opt("videoinput", "Camera"), value: p.cam, onchange: (e) => save({ cam: e.target.value }) }));
  };
  list();
  const tryMic = attempt(async (e) => {
    const b = e.currentTarget;
    if (test) { test(); test = null; b.textContent = "Test the microphone"; return; }
    const now = prefs(), st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: now.mic ? { ideal: now.mic } : undefined, echoCancellation: now.echo, noiseSuppression: now.noise, autoGainControl: now.gain } }).catch(() => { throw new Error("Couldn't open the microphone."); });
    list();
    const a = audio(), src = a.createMediaStreamSource(st), an = a.createAnalyser(), d = new Float32Array(1024);
    src.connect(an);
    const t = setInterval(() => { if (!main.isConnected) return stop(); an.getFloatTimeDomainData(d); level.style.width = Math.min(100, Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length) * 400) + "%"; }, 60);
    const stop = () => { clearInterval(t); src.disconnect(); st.getTracks().forEach((x) => x.stop()); level.style.width = 0; };
    test = stop;
    b.textContent = "Stop";
  });
  const keyName = (k) => k.replace(/^Key|^Digit/, "").replace(/([a-z])([A-Z])/g, "$1 $2");
  const ptt = h("button.ghost", { type: "button", onclick: () => {
    ptt.textContent = "Press a key…";
    addEventListener("keydown", (e) => { e.preventDefault(); e.stopPropagation(); const k = e.code === "Escape" ? "" : e.code; save({ ptt: k }); ptt.textContent = k ? `${keyName(k)} (change)` : "Off. Set a key"; }, { once: true, capture: true });
  } }, p.ptt ? `${keyName(p.ptt)} (change)` : "Off. Set a key");
  return [h("h3", "Voice and video"), devices,
    h("div.row", h("button.ghost", { type: "button", onclick: tryMic }, "Test the microphone"), h("div.level", level)),
    h("div.fields",
      field({ type: "check", label: "Cancel echo", value: p.echo, onchange: (e) => save({ echo: e.target.checked }) }),
      field({ type: "check", label: "Reduce background noise", hint: "Turn these off to play music or an instrument.", value: p.noise, onchange: (e) => save({ noise: e.target.checked }) }),
      field({ type: "check", label: "Even out my volume", value: p.gain, onchange: (e) => save({ gain: e.target.checked }) }),
      h("div.field", h("span", "Push to talk"), ptt, h("small", "Only works while this window is in front: browsers can't listen to keys elsewhere. Press Esc to turn it off.")),
      field({ label: "Voice quality", options: [[32, "Light, 32 kbps"], [64, "Good, 64 kbps"], [128, "Great, 128 kbps"], [384, "Studio, 384 kbps"]], value: p.kbps, onchange: num("kbps") })),
    h("h4", "Screen sharing"),
    h("p.dim", "Each person watching gets their own copy from you, so the bitrate here times the number of watchers has to fit your upload speed."),
    h("div.fields",
      field({ label: "Resolution", options: [["720", "720p"], ["1080", "1080p"], ["1440", "1440p"], ["2160", "4K"], ["source", "Whatever the screen is"]], value: p.res, onchange: (e) => save({ res: e.target.value }) }),
      field({ label: "Frame rate", options: [[15, "15 fps"], [30, "30 fps"], [60, "60 fps"], [120, "120 fps"]], value: p.fps, onchange: num("fps") }),
      field({ label: "Bitrate", options: [[3, "3 Mbps"], [6, "6 Mbps"], [10, "10 Mbps"], [20, "20 Mbps"], [50, "50 Mbps"]], value: p.mbps, onchange: num("mbps") }),
      field({ label: "Best for", options: [["motion", "Games and video"], ["detail", "Text and code"]], value: p.look, onchange: (e) => save({ look: e.target.value }) })),
    h("p.dim", "A new resolution or frame rate applies the next time you share.")];
}

function noticeTab(_, again) {
  const can = "Notification" in window ? Notification.permission : "none";
  return [h("h3", "Notifications"),
    can === "none" ? h("p.dim", "This browser can't show notifications.")
      : can === "denied" ? h("p.dim", "Notifications are blocked for this site. Allow them in the browser's address bar, then come back.")
      : can === "default" ? h("button.primary", { type: "button", onclick: async () => { await Notification.requestPermission(); again(); } }, "Turn on notifications")
      : field({ type: "check", label: "Show notifications on this device", value: store.get("popups", true), onchange: (e) => store.set("popups", e.target.checked) }),
    field({ type: "check", label: "Mute Slopcord's own sounds", hint: "Messages, mutes, and people joining calls.", value: store.get("quiet", false), onchange: (e) => store.set("quiet", e.target.checked) }),
    h("p.dim", "You hear about mentions, replies and direct messages. Right-click a server or channel to hear about everything in it, or nothing. Notifications arrive while Slopcord is open, even in the background; not after you close it.")];
}

function accountTab() {
  return [h("h3", "Account"), h("p", "You sign in as ", h("b", S.users[S.me].username), "."),
    h("form.fields", { onsubmit: attempt(async (e) => { const f = e.target, v = Object.fromEntries(new FormData(f)); await api("POST", "/me/password", v); f.reset(); toast("Password changed. Everywhere else is signed out."); }) },
      field({ name: "current", label: "Current password", type: "password", autocomplete: "current-password", required: true }),
      field({ name: "next", label: "New password", type: "password", autocomplete: "new-password", required: true, min: 8, hint: "At least 8 characters." }),
      h("div.row", h("button.primary", "Change password"))),
    S.blocks.size > 0 && [h("h4", "Blocked"), h("div.list", [...S.blocks].map((u) => h("div.item", avatar(u, null, 32), h("span", S.users[u]?.name || "Someone"), h("button.ghost", { type: "button", onclick: attempt(async (e) => { const row = e.currentTarget.closest(".item"); await api("DELETE", `/blocks/${u}`); row.remove(); }) }, "Unblock"))))],
    h("h4", "Leave this device"), h("div.row", h("button.danger", { type: "button", onclick: attempt(async () => { disconnect(); await api("POST", "/logout"); location.href = "/"; }) }, "Sign out"))];
}
export const settings = (tab) => sheet("Settings", [["profile", "Profile", profileTab], ["look", "Look", lookTab], ["voice", "Voice and video", voiceTab], ["notices", "Notifications", noticeTab], ["account", "Account", accountTab]], tab);
on("settings", settings);

// --- a server -----------------------------------------------------------------------------------------------------
export function channelForm(gid, c, type = "text", category = "") {
  const g = guildById(gid), cats = [...new Set(g.channels.map((x) => x.category).filter(Boolean))];
  return form(c ? "Edit channel" : "New channel", [
    !c && field({ name: "type", label: "Kind", options: [["text", "Text"], ["voice", "Voice"]], value: type }),
    field({ name: "name", label: "Name", value: c?.name, max: 60, required: true, autofocus: true }),
    field({ name: "topic", label: "Topic", value: c?.topic, max: 500 }),
    field({ name: "category", label: "Category", value: c?.category ?? category, max: 40, placeholder: cats.length ? `Such as ${cats[0]}` : "Optional heading to list it under" }),
    field({ name: "private", label: "Mods only", hint: "Everyone else won't know it exists.", type: "check", value: c?.private }),
    field({ name: "locked", label: "Only mods can post", hint: "For announcements and rules.", type: "check", value: c?.locked }),
  ].filter(Boolean), c ? "Save" : "Create", async (v) => {
    const body = { ...v, private: !!v.private, locked: !!v.locked };
    if (c) await api("PATCH", `/channels/${c.id}`, body); else await api("POST", `/guilds/${gid}/channels`, body);
  });
}
export const deleteChannel = async (c) => { if (await ask(`Delete ${c.type === "voice" ? "" : "#"}${c.name}?`, "Every message and file in it goes too. This can't be undone.", "Delete channel")) api("DELETE", `/channels/${c.id}`).catch((e) => toast(e.message, true)); };

export function inviteDialog(gid) {
  const g = guildById(gid);
  return dialog("small", (close) => {
    const out = h("input", { readOnly: true, value: "Making a link…", onfocus: (e) => e.target.select() });
    const link = (code) => `${location.origin}/invite/${code}`;
    const make = async (body) => { const i = await api("POST", `/guilds/${gid}/invites`, body); out.value = link(i.code); };
    make({ hours: 168 }).catch((e) => (out.value = e.message));
    return [h("h2", `Invite people to ${g.name}`), h("p.dim", "Anyone with the link can make an account and join. This one works for a week."),
      h("div.row", out, h("button.primary", { type: "button", onclick: () => copy(out.value, "Link copied") }, "Copy")),
      /^(localhost|127\.|\[::1\])/.test(location.hostname) && h("p.warn", "This address only works on this computer. Open Slopcord at the address your friends use, and make the invite there. The README shows how to get one."),
      h("details", h("summary", "Other kinds of link"), h("form.fields", { onsubmit: attempt(async (e) => { const v = Object.fromEntries(new FormData(e.target)); await make({ hours: +v.hours || null, max: +v.max || null, code: v.code || undefined }); toast("New link made"); }) },
        field({ name: "hours", label: "Works for", value: "168", options: [["1", "An hour"], ["24", "A day"], ["168", "A week"], ["720", "30 days"], ["0", "Ever"]] }),
        field({ name: "max", label: "How many people can use it", value: "0", options: [["0", "Any number"], ["1", "1"], ["5", "5"], ["10", "10"], ["50", "50"]] }),
        isMod(gid) && field({ name: "code", label: "Pick your own code", max: 32, placeholder: "the-shed", hint: "Letters, numbers, dashes and underscores." }),
        h("div.row.end", h("button.ghost", "Make this link")))),
      h("div.row.end", h("button.ghost", { type: "button", onclick: close }, "Done"))];
  });
}

export function guildSettings(gid, tab) {
  const g = () => guildById(gid);
  const overview = (_, again, close) => [h("h3", "Overview"),
    h("div.row", guildIcon(g(), 80), h("button.ghost", { type: "button", onclick: attempt(async () => { const f = await uploadOne(); if (f) { await api("PATCH", `/guilds/${gid}`, { icon: f.id }); setTimeout(again, 150); } }) }, "Change icon")),
    h("form.fields", { onsubmit: attempt(async (e) => { await api("PATCH", `/guilds/${gid}`, { name: new FormData(e.target).get("name") }); toast("Saved"); }) }, field({ name: "name", label: "Server name", value: g().name, max: 80, required: true }), h("div.row", h("button.primary", "Save"))),
    g().role === "owner" && [h("h4", "Delete this server"), h("p.dim", "Every channel, message and file goes with it, for everyone."), h("div.row", h("button.danger", { type: "button", onclick: () => form(`Delete ${g().name}?`, [{ name: "name", label: `Type ${g().name} to confirm`, required: true }], "Delete for good", async (v) => { if (v.name !== g().name) throw new Error("That doesn't match the name."); await api("DELETE", `/guilds/${gid}`); close(); }) }, "Delete server"))]];

  const channels = (_, again) => {
    const list = g().channels, move = (i, d) => attempt(async () => { const ids = list.map((c) => c.id); [ids[i], ids[i + d]] = [ids[i + d], ids[i]]; await api("PUT", `/guilds/${gid}/order`, { channels: ids }); setTimeout(again, 100); });
    return [h("h3", "Channels"), h("div.row", h("button.primary", { type: "button", onclick: () => channelForm(gid).addEventListener("close", () => setTimeout(again, 150)) }, icon("plus"), "New channel")),
      h("div.list", list.map((c, i) => h("div.item", icon(c.type === "voice" ? "speaker" : c.locked ? "news" : "hash"), h("span", c.name, c.category && h("small", c.category)), c.private && icon("lock"),
        iconButton("up", "Move up", move(i, -1), { disabled: !i }), iconButton("chev", "Move down", move(i, 1), { disabled: i === list.length - 1 }),
        iconButton("edit", `Edit ${c.name}`, () => channelForm(gid, c).addEventListener("close", () => setTimeout(again, 150))), iconButton("trash", `Delete ${c.name}`, () => deleteChannel(c).then(() => setTimeout(again, 200))))))];
  };

  const things = (kind, title, words, accept) => (_, again) => {
    const list = g().emoji.filter((e) => e.kind === kind);
    const addMany = attempt(async () => {
      for (const file of await choose(accept, true)) {
        try {
          if (file.size > 25 * 1024 ** 2) throw new Error("it's over 25 MB");
          const base = file.name.replace(/\.[^.]*$/, "").replace(/[^\w]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || kind;
          let name = base.length < 2 ? `${base}_${kind}` : base;
          for (let n = 2; g().emoji.some((e) => e.kind === kind && e.name === name); n++) name = base + n;
          await api("POST", `/guilds/${gid}/emoji`, { kind, name, file: await upload(file).done });
          await new Promise((r) => setTimeout(r, 80));       // let the new list arrive so the next name is free
        } catch (e) { toast(`${file.name}: ${e.message}`, true); }
      }
      again();
    });
    return [h("h3", title), h("p.dim", words), h("div.row", h("button.primary", { type: "button", onclick: addMany }, icon("plus"), "Add files")),
      h("div.list", { class: kind === "sound" ? "" : "pics" }, list.map((e) => h("div.item", kind === "sound" ? iconButton("note", `Play ${e.name}`, () => new Audio(fileUrl(e.file)).play()) : h("img", { src: fileUrl(e.file), alt: "" }), h("span", kind === "emoji" ? `:${e.name}:` : e.name, h("small", `by ${nameOf(e.by, gid)}`)),
        iconButton("trash", `Delete ${e.name}`, attempt(async () => { await api("DELETE", `/emoji/${e.id}`); setTimeout(again, 100); })))))];
  };

  const people = (main, again) => {
    const bans = h("div.list");
    api("GET", `/guilds/${gid}/bans`).then(({ users }) => users.length && add(bans, [h("h4", "Banned"), users.map((u) => h("div.item", h("span", u.name, h("small", "@" + u.username)), h("button.ghost", { type: "button", onclick: attempt(async () => { await api("DELETE", `/guilds/${gid}/bans/${u.id}`); again(); }) }, "Lift the ban")))]), () => {});
    return [h("h3", `People · ${g().members.length}`), h("div.list", g().members.map((m) => h("div.item", avatar(m.user, gid, 32, true), h("span", nameOf(m.user, gid), h("small", "@" + S.users[m.user]?.username)), m.role !== "member" && h("span.tag", m.role), iconButton("more", `Options for ${nameOf(m.user, gid)}`, (e) => userMenu(m.user, e))))), bans];
  };

  const invites = (_, again) => {
    const box = h("div.list", h("p.dim", "Loading…"));
    api("GET", `/guilds/${gid}/invites`).then(({ invites: l }) => box.replaceChildren(...(l.length ? l.map((i) => h("div.item", h("span", i.code, h("small", `by ${i.byName} · used ${i.uses}${i.max ? ` of ${i.max}` : ""} · ${i.expires ? (i.expires < Date.now() ? "expired" : "until " + when(i.expires)) : "never expires"}`)),
      iconButton("link", "Copy link", () => copy(`${location.origin}/invite/${i.code}`, "Link copied")), iconButton("trash", "Delete invite", attempt(async () => { await api("DELETE", `/invites/${encodeURIComponent(i.code)}`); again(); })))) : [h("p.dim", "No invites yet.")])), (e) => box.replaceChildren(e.message));
    return [h("h3", "Invites"), h("div.row", h("button.primary", { type: "button", onclick: () => inviteDialog(gid).addEventListener("close", again) }, icon("plus"), "New invite")), box];
  };
  return sheet(g().name, [["overview", "Overview", overview], ["channels", "Channels", channels], ["people", "People", people], ["invites", "Invites", invites],
    ["emoji", "Emoji", things("emoji", "Emoji", "Still or animated, as many as you like. Everyone here can use them in any server or message.", IMAGES)],
    ["stickers", "Stickers", things("sticker", "Stickers", "Bigger pictures, sent on their own.", IMAGES)],
    ["sounds", "Sounds", things("sound", "Sounds", "Short sounds anyone here can play in a call.", "audio/*")]], tab);
}
export { bytes, member, $ };

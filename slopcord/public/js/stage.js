// What a call looks like: tiles for people, cameras and screens, and the buttons under them.
import { $, h, icon, iconButton } from "./util.js";
import { S, on, emit, here, nameOf, channelById, titleOf } from "./state.js";
import { V, join, leave, toggleMute, toggleDeaf, toggleCam, toggleScreen, watch, setVolume, volumeOf, playSound } from "./voice.js";
import { avatar, userMenu } from "./people.js";
import { picker } from "./emoji.js";

const tiles = new Map();       // "uid cam" → element; kept between paints so video never blinks
let big = null;

function tile(key, uid, what) {
  if (tiles.has(key)) return tiles.get(key);
  const video = h("video", { autoplay: true, playsInline: true, muted: true });
  const t = h("div.tile", { class: what, oncontextmenu: (e) => userMenu(uid, e) });
  Object.assign(t, { video, uid, what });
  t.addEventListener("click", (e) => { if (!e.target.closest("button, input")) { big = big === key ? null : key; draw(); } });
  tiles.set(key, t);
  return t;
}
function fill(t, gid) {
  const { uid, what, video } = t, me = uid === S.me, person = S.voice[here().id][uid], peer = V.peers.get(uid);
  const inCall = V.channel === here().id, name = nameOf(uid, gid);
  const st = !inCall ? null : what === "screen" ? (me ? V.screen : V.watching.has(uid) && peer?.stream("screen")) : me ? V.cam : person.cam && peer?.stream("cam");
  const ok = st && st.getVideoTracks().length;
  if (ok && video.srcObject !== st) { video.srcObject = st; }
  if (!ok) video.srcObject = null;
  video.classList.toggle("flip", me && what === "person");

  // Only rebuild when something visible changed.
  const sig = JSON.stringify([!!ok, what, name, person.mute, person.deaf, peer?.state, V.watching.has(uid), inCall, S.users[uid]?.avatar, what === "screen" && !!person.screen]);
  if (t.sig === sig) return;
  t.sig = sig;
  const label = h("div.tag-line", what === "screen" ? icon("screen") : person.deaf ? icon("phones", "off") : person.mute ? icon("mic", "off") : null, h("span", what === "screen" ? `${name}'s screen` : name));
  let mid = null;
  if (ok) mid = video;
  else if (what === "person") mid = avatar(uid, gid, 72);
  else if (me) mid = h("p", "You're sharing your screen");
  else if (!inCall) mid = h("p", "Join to watch");
  else if (V.watching.has(uid)) mid = h("p", "Connecting…");
  else mid = h("button.primary", { type: "button", onclick: () => { big = `${uid} screen`; watch(uid, true); } }, "Watch");
  const note = inCall && !me && what === "person" && peer?.state !== "on" && h("small.linkup", peer?.state === "failed" ? "Can't reach them directly" : "Connecting…");
  const tools = what === "screen" && ok && h("div.tile-tools",
    !me && h("input", { type: "range", min: 0, max: 200, value: volumeOf(uid, "screen") * 100, "aria-label": "Stream volume", title: "Stream volume", oninput: (e) => setVolume(uid, e.target.value / 100, "screen") }),
    iconButton("expand", "Full screen", () => (document.fullscreenElement ? document.exitFullscreen() : t.requestFullscreen().catch(() => {}))),
    !me && iconButton("close", "Stop watching", () => { big = null; watch(uid, false); }));
  t.replaceChildren(...[mid, label, note, tools].filter(Boolean));
  if (ok) video.play().catch(() => {});
}

export function draw() {
  const el = $("#stage"), c = here(), people = c && S.voice[c.id];
  const show = c && (c.type === "voice" || people || V.channel === c.id);
  el.hidden = !show;
  if (!show) { tiles.clear(); return; }
  const inCall = V.channel === c.id, want = [];
  for (const uid of Object.keys(people || {})) {
    want.push([`${uid} person`, uid, "person"]);
    if (people[uid].screen) want.push([`${uid} screen`, uid, "screen"]);
  }
  for (const k of [...tiles.keys()]) if (!want.some(([w]) => w === k)) { tiles.get(k).remove(); tiles.delete(k); }
  if (big && !tiles.has(big) && !want.some(([w]) => w === big)) big = null;

  const grid = $("#tiles"), shown = want.sort(([a], [b]) => (b === big) - (a === big)).map(([k, uid, what]) => {
    const t = tile(k, uid, what);
    t.classList.toggle("big", k === big);
    t.classList.toggle("talking", what === "person" && V.talking.has(uid));
    if (what === "person") t.dataset.voice = uid;
    fill(t, c.guild);
    return t;
  });
  shown.forEach((t, i) => { if (grid.children[i] !== t) { grid.insertBefore(t, grid.children[i] || null); t.video.srcObject && t.video.play().catch(() => {}); } });
  grid.classList.toggle("focus", !!big);
  $("#stage-empty").hidden = !!shown.length;

  $("#call-bar").replaceChildren(...(inCall ? [
    round(["mic", V.mute || V.deaf], V.mute || V.deaf ? "Unmute" : "Mute", toggleMute, V.mute || V.deaf),
    round(["phones", V.deaf], V.deaf ? "Hear everyone again" : "Deafen", toggleDeaf, V.deaf),
    round(["cam", !V.cam], V.cam ? "Turn camera off" : "Turn camera on", toggleCam, false, !!V.cam),
    navigator.mediaDevices?.getDisplayMedia && round(["screen"], V.screen ? "Stop sharing" : "Share your screen", toggleScreen, false, !!V.screen),
    round(["note"], "Soundboard", (e) => picker(e.currentTarget, ["sound"], (_, x) => playSound(x.file))),
    round(["leave"], "Leave the call", leave, true),
  ].filter(Boolean) : [h("button.primary.wide", { type: "button", disabled: V.state === "joining", onclick: () => join(c.id) }, icon("phone"), people ? "Join the call" : c.type === "dm" ? "Call" : "Join")]));
}
const round = ([ic, off], label, fn, bad, good) => h("button.round", { type: "button", class: bad ? "bad" : good ? "good" : "", title: label, "aria-label": label, onclick: fn }, off ? icon(ic, "off") : icon(ic));
on("paint:stage paint:all", draw);

on("played", (e) => {
  const t = tiles.get(`${e.from} person`);
  if (!t) return;
  const n = h("span.ping-note", icon("note"));
  t.append(n);
  setTimeout(() => n.remove(), 1200);
});

// The strip above your name while you're in a call somewhere.
export function strip() {
  if (!V.channel) return null;
  const c = channelById(V.channel);
  if (!c) return null;
  const g = c.guild && S.guilds.find((x) => x.id === c.guild), bad = [...V.peers.values()].some((p) => p.state === "failed"), linking = [...V.peers.values()].some((p) => p.state === "connecting");
  return h("div.strip", h("button.linky", { type: "button", onclick: () => emit("go", c.id) }, h("b", V.state === "joining" ? "Joining…" : bad ? "Trouble connecting" : linking ? "Connecting…" : "Plugged in"), h("small", [titleOf(c), g?.name].filter(Boolean).join(" · "))),
    iconButton("leave", "Leave the call", leave, { class: "danger" }));
}

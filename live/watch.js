// /live/watch/?c=<handle>: one channel's stream. Every monitor arrives as its own video, so the viewer
// picks one, shows them all at once, or keeps one big with the rest as small pictures in the corner.
import { $, ago, api, el, post, say, viewerId, viewers } from "./common.js";
import { watch } from "./rtc.js";
import { mountChat } from "./chat.js";

const handle = (new URLSearchParams(location.search).get("c") || "").toLowerCase();
const me = viewerId();
const stage = $("stage");
let live = null, conn = null, selected = 1, layout = "one", connecting = false, retryAt = 0, generation = 0;
const tiles = new Map();   // monitor id → { tile, video, button }

function curtain(text, button = null) {
  $("curtain").hidden = !text;
  $("curtain-text").textContent = text || "";
  const b = $("curtain-btn");
  b.hidden = !button;
  if (button) { b.textContent = button.label; b.onclick = button.go; }
}

function applyLayout() {
  const n = live?.monitors.length ?? 1;
  if (n < 2) layout = "one";
  stage.className = `stage ${layout} n${n}`;
  let slot = 0;
  for (const [id, t] of tiles) {
    const sel = id === selected;
    t.tile.classList.toggle("sel", sel);
    t.button?.setAttribute("aria-pressed", String(sel && layout !== "all"));
    if (!sel) t.tile.style.setProperty("--slot", String(slot++));
  }
  $("lay-all").setAttribute("aria-pressed", String(layout === "all"));
  $("lay-pip").setAttribute("aria-pressed", String(layout === "pip"));
}

function pick(id) {
  selected = id;
  if (layout === "all") layout = "one";
  applyLayout();
}

function build() {
  for (const t of tiles.values()) t.tile.remove();
  tiles.clear();
  $("switcher").replaceChildren();
  const many = live.monitors.length > 1;
  for (const m of live.monitors) {
    const video = el("video", { autoplay: true, playsinline: true, "aria-label": m.label });
    video.muted = true;   // sound comes from the separate <audio>, so pictures may always autoplay
    const tile = el("div", { class: "tile" }, video, many ? el("span", { class: "tag", text: m.label }) : null);
    tile.addEventListener("click", () => { if (layout === "pip" && selected !== m.id) pick(m.id); });
    stage.append(tile);
    const button = many ? el("button", { type: "button", text: m.label, onclick: () => pick(m.id) }) : null;
    if (button) $("switcher").append(button);
    tiles.set(m.id, { tile, video, button });
  }
  if (!tiles.has(selected)) selected = live.monitors[0].id;
  $("switcher").hidden = $("layouts").hidden = $("layout-sep").hidden = !many;
  $("mute").hidden = !live.audio;
  $("controls").hidden = false;
  applyLayout();
}

function teardown() {
  conn?.close();
  conn = null;
  for (const t of tiles.values()) t.video.srcObject = null;
  $("sound").srcObject = null;
}

async function connect() {
  if (connecting || !live) return;
  connecting = true;
  teardown();
  curtain("Connecting…");
  const mine = live, gen = ++generation;
  try {
    const c = await watch(mine, me, (state) => {
      if (gen !== generation) return;
      if (state === "connected") curtain(null);
      if (state === "failed" || state === "disconnected") { retryAt = Date.now() + 2500; curtain("Lost the picture. Reconnecting…"); }
    });
    if (live !== mine) { c.close(); return; }
    conn = c;
    for (const [id, stream] of c.videos) { const t = tiles.get(id); if (t) { t.video.srcObject = stream; t.video.play().catch(() => {}); } }
    if (c.audio) { const a = $("sound"); a.srcObject = c.audio; a.muted = $("mute").getAttribute("aria-pressed") !== "true"; a.play().catch(() => {}); }
    if (c.pc.connectionState === "connected") curtain(null);
    post({ action: "ping", live_id: mine.id, viewer: me }).catch(() => {});
  } catch (err) {
    if (err.status === 503) curtain(err.message.replace(/^./, (ch) => ch.toUpperCase()) + ".", { label: "Try again", go: () => connect() });
    else if (err.status === 404) { connecting = false; await refresh(); }   // it ended while we were away
    else if (err.status === 429) curtain("Too many tries. Give it a minute.", { label: "Try again", go: () => connect() });
    else { retryAt = Date.now() + 4000; curtain("Could not connect. Trying again…"); }
  } finally { connecting = false; }
}

function showInfo(channel) {
  document.title = `${channel.display_name} · Slop TV`;
  $("who").textContent = channel.display_name;
  $("bio").textContent = channel.bio;
  $("badge").className = live ? "badge" : "badge off";
  $("badge").textContent = live ? "Live" : "Offline";
  $("title").textContent = live ? live.title : `${channel.display_name} is offline`;
  $("meta").textContent = live ? `· ${viewers(live.viewers)} · started ${ago(live.started_at)}` : "";
}

async function refresh() {
  let data;
  try { data = await api("GET", `?view=channel&handle=${encodeURIComponent(handle)}`); }
  catch (err) {
    if (err.status === 404) { live = null; teardown(); $("controls").hidden = true; $("title").textContent = "No such channel"; curtain("There is no channel by that name.", { label: "See who is live", go: () => { location.href = "/live/"; } }); return false; }
    return true;
  }
  const next = data.live;
  const changed = next?.id !== live?.id;
  if (!next) {
    if (live) teardown();
    live = null;
    $("controls").hidden = true;
    curtain(`${data.channel.display_name} is offline. This page will start by itself when they go live.`);
  } else if (changed) {
    live = next;
    build();
    connect();
  } else {
    live.viewers = next.viewers;
  }
  showInfo(data.channel);
  return true;
}

$("lay-all").addEventListener("click", () => { layout = layout === "all" ? "one" : "all"; applyLayout(); });
$("lay-pip").addEventListener("click", () => { layout = layout === "pip" ? "one" : "pip"; applyLayout(); });
$("mute").addEventListener("click", () => {
  const on = $("mute").getAttribute("aria-pressed") !== "true";
  $("mute").setAttribute("aria-pressed", String(on));
  $("mute").textContent = on ? "🔊 Sound on" : "🔇 Unmute";
  $("sound").muted = !on;
  if (on) $("sound").play().catch(() => {});
});
$("full").addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else stage.requestFullscreen?.().catch(() => {}); });
// Number keys switch monitors, the way a TV remote would.
addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea") || e.ctrlKey || e.metaKey || e.altKey || !live) return;
  const n = Number(e.key);
  if (n >= 1 && n <= live.monitors.length) pick(live.monitors[n - 1].id);
  else if (e.key === "0" || e.key.toLowerCase() === "a") $("lay-all").click();
});

$("report").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await post({ action: "report", handle, reason: $("reason").value });
    $("reason").value = "";
    say($("report-msg"), "Thanks. A moderator will look at it.", "good");
  } catch (err) { say($("report-msg"), err.message, "bad"); }
});

if (!/^[a-z0-9_]{3,24}$/.test(handle)) location.replace("/live/");
else {
  mountChat($("chat"), { handle });
  let ok = await refresh();
  let tick = 0;
  setInterval(async () => {
    if (!ok) return;
    tick++;
    if (live && conn && tick % 2 === 0) {
      // Still here: keeps the viewer count honest and notices the stream ending.
      const r = await post({ action: "ping", live_id: live.id, viewer: me }).catch(() => null);
      if (r && !r.live) ok = await refresh();
    }
    if (live && !connecting && retryAt && Date.now() > retryAt) { retryAt = 0; ok = await refresh(); if (live && conn?.pc.connectionState !== "connected") connect(); }
    if (tick % (live ? 3 : 1) === 0 && !document.hidden) ok = await refresh();
  }, 10_000);
  // Reconnects should not wait for the slow tick.
  setInterval(() => { if (live && !connecting && retryAt && Date.now() > retryAt) { retryAt = 0; connect(); } }, 1000);
}

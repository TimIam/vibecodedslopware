// /live/studio/: the broadcaster's page. Sign in (or paste a stream key), set up a channel, manage the
// stream key, pick one screen or several, and go live. The server decides everything that matters:
// who you are, whether the channel may stream, and what a title may contain.
import { $, api, config, devSignIn, el, post, recover, say, session, setPassword, signIn, signOut, signUp, streamKey, takeFragment, token, viewers } from "./common.js";
import { Broadcast } from "./rtc.js";
import { mountChat } from "./chat.js";

const MAX_MONITORS = 4;
// Headless tests have no screen to share: on localhost, ?fake draws moving test cards instead.
const FAKE = ["localhost", "127.0.0.1"].includes(location.hostname) && new URLSearchParams(location.search).has("fake");

// Arrived from a stream's chat ("sign in to chat")? Offer the way back once the account is ready.
const NEXT = (() => { const n = new URLSearchParams(location.search).get("next") || ""; return /^\/live\/watch\/\?c=[a-z0-9_]{3,24}$/.test(n) ? n : null; })();
let chatFor = null;
let cfg = null, me = null, mode = "single", broadcast = null, audioCtx = null, micStream = null, liveToken = null;
const slots = [];   // { id, label, stream, track, video, node, labelInput, status }

// ---------------------------------------------------------------------------------------------
// Sign-in
let tab = "in";
function showTab(next) {
  tab = next;
  for (const t of ["in", "up", "key"]) $(`tab-${t}`).setAttribute("aria-pressed", String(t === tab));
  $("account-form").hidden = tab === "key" || cfg.mode === "dev";
  $("key-form").hidden = tab !== "key";
  $("account-go").textContent = tab === "up" ? "Create account" : "Sign in";
  $("password").autocomplete = tab === "up" ? "new-password" : "current-password";
  $("up-note").hidden = tab !== "up";
  $("forgot").hidden = tab !== "in";
  $("dev-users").hidden = cfg.mode !== "dev" || tab === "key";
  say($("signin-msg"), "");
}
for (const t of ["in", "up", "key"]) $(`tab-${t}`).addEventListener("click", () => showTab(t));

$("account-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim(), password = $("password").value;
  try {
    if (tab === "up") {
      const made = await signUp(email, password);
      if (made === "exists") {
        showTab("in");
        say($("signin-msg"), "That email already has an account (it may be from another vibecodedslopware or phenology site). Sign in with that password, or use \"Forgot password\" to get a reset link.", "bad");
        return;
      }
      if (made === "sent") { say($("signin-msg"), "Almost there. Check your email (and spam) for the link that confirms your address, then sign in here.", "good"); return; }
    } else await signIn(email, password);
    $("password").value = "";
    await start();
  } catch (err) { say($("signin-msg"), err.message, "bad"); }
});

$("forgot").addEventListener("click", async () => {
  const email = $("email").value.trim();
  if (!email) { say($("signin-msg"), "Type your email first.", "bad"); return; }
  try { await recover(email); say($("signin-msg"), "If that address has an account, a reset link is on its way.", "good"); }
  catch (err) { say($("signin-msg"), err.message, "bad"); }
});

$("key-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const k = $("key-in").value.trim();
  if (!/^slop_live_[A-Za-z0-9_-]{43}$/.test(k)) { say($("signin-msg"), "That does not look like a stream key.", "bad"); return; }
  streamKey.set(k);
  $("key-in").value = "";
  await start();
});

$("newpass-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try { await setPassword($("newpass-in").value); $("newpass").hidden = true; say($("top-msg"), "Password saved.", "good"); await start(); }
  catch (err) { say($("newpass-msg"), err.message, "bad"); }
});

$("signout").addEventListener("click", async () => {
  if (broadcast && !confirm("You are live. Signing out ends the stream.")) return;
  await endStream();
  streamKey.clear();
  await signOut();
  location.reload();
});

// ---------------------------------------------------------------------------------------------
// Channel and key
function showChannel() {
  const c = me.channel;
  $("handle").value = c?.handle ?? "";
  $("display").value = c?.display_name ?? "";
  $("bio").value = c?.bio ?? "";
  const state = $("chan-state");
  state.textContent = !c ? "Not set up yet" : c.banned ? "Suspended" : c.approved ? "Approved to stream" : "Waiting for approval";
  state.className = `small ${c?.approved && !c.banned ? "" : "dim"}`;
  $("keys").hidden = !c || c.banned;
  showKey();
  showGate();
  showObs();
  $("back").hidden = !(NEXT && c && !c.banned);
  if (NEXT) $("back-link").href = NEXT;
  // Your own chat, with the tools to tidy it.
  $("mychat").hidden = !c || c.banned;
  if (c && !c.banned && chatFor !== c.handle) { chatFor = c.handle; mountChat($("mychat-box"), { handle: c.handle }); }
}

function showObs() {
  const c = me.channel, onObs = me.live?.ingest === "whip";
  $("obs").hidden = !c || c.banned;
  $("obs-off").hidden = !!cfg.relay;
  $("obs-url").textContent = `${location.origin}/api/whip`;
  if (document.activeElement !== $("obs-title")) $("obs-title").value = c?.obs_title ?? "";
  $("obs-state").hidden = !onObs;
  $("obs-end").hidden = !onObs;
}

$("terms-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await post({ action: "accept-terms", version: cfg.terms, agree: $("terms-agree").checked, adult: $("terms-adult").checked }, "account");
    await start();
  } catch (err) { say($("terms-msg"), err.message.replace(/^./, (ch) => ch.toUpperCase()) + ".", "bad"); }
});

$("obs-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("obs-url").textContent); say($("obs-msg"), "Copied.", "good"); }
  catch { say($("obs-msg"), "Could not copy. Select the address and copy it by hand.", "bad"); }
});
$("obs-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const c = me.channel;
  try {
    await post({ action: "channel-save", handle: c.handle, display_name: c.display_name, bio: c.bio, obs_title: $("obs-title").value }, "account");
    await loadMe();
    say($("obs-msg"), "Saved. The next stream from OBS uses it.", "good");
  } catch (err) { say($("obs-msg"), err.message, "bad"); }
});
$("obs-check").addEventListener("click", async () => {
  try { await loadMe(); say($("obs-msg"), me.live?.ingest === "whip" ? `Live from OBS: ${viewers(me.live.viewers)}.` : me.live ? "Live from a browser, not OBS." : "Not live.", ""); }
  catch (err) { say($("obs-msg"), err.message, "bad"); }
});
$("obs-end").addEventListener("click", async () => {
  if (!confirm("End the stream? OBS will keep trying until you stop it there too.")) return;
  try { await post({ action: "end" }, "account"); await loadMe(); say($("obs-msg"), "Stream ended.", "good"); }
  catch (err) { say($("obs-msg"), err.message, "bad"); }
});

$("bans-box").addEventListener("toggle", async () => {
  if (!$("bans-box").open) return;
  try {
    const { bans } = await api("GET", "?view=chat-bans", null, "account");
    const lift = (b) => el("button", { type: "button", text: "Let back in", onclick: async () => { await post({ action: "chat-unban", target: b.handle }, "account").catch(() => {}); $("bans-box").open = false; $("bans-box").open = true; } });
    $("bans").replaceChildren(...(bans.length ? bans.map((b) => el("tr", {}, el("td", { text: b.handle }), el("td", { class: "dim small", text: b.until ? `muted until ${new Date(b.until).toLocaleTimeString()}` : "banned" }), el("td", {}, lift(b)))) : [el("tr", {}, el("td", { class: "dim", text: "Nobody." }))]));
  } catch { /* shown empty */ }
});

function showKey(fresh = null) {
  const k = me.key;
  $("key-state").textContent = fresh ? "Your new key:" : k ? `A key ending in …${k.hint} is active${k.last_used_at ? `, last used ${new Date(k.last_used_at).toLocaleString()}` : ", never used"}.` : "You have no stream key. You only need one to broadcast without signing in.";
  $("key-new").hidden = !fresh;
  $("key-text").textContent = fresh ?? "";
  $("key-copy").hidden = !fresh;
  $("key-rotate").textContent = k ? "Replace key" : "Create key";
  $("key-revoke").hidden = !k;
}

$("channel-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await post({ action: "channel-save", handle: $("handle").value, display_name: $("display").value, bio: $("bio").value }, "account");
    await loadMe();
    say($("channel-msg"), me.channel.approved ? "Saved." : "Saved. A moderator will approve the channel before its first stream.", "good");
  } catch (err) { say($("channel-msg"), err.message, "bad"); }
});

$("key-rotate").addEventListener("click", async () => {
  if (me.key && !confirm("Replace the key? The old one stops working at once.")) return;
  try {
    const { key } = await post({ action: "key-rotate" }, "account");
    await loadMe();
    showKey(key);
    say($("key-msg"), "");
  } catch (err) { say($("key-msg"), err.message, "bad"); }
});
$("key-copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("key-text").textContent); say($("key-msg"), "Copied.", "good"); }
  catch { say($("key-msg"), "Could not copy. Select the key and copy it by hand.", "bad"); }
});
$("key-revoke").addEventListener("click", async () => {
  if (!confirm("Revoke the key? Anything broadcasting with it is cut off from the server.")) return;
  try { await post({ action: "key-revoke" }, "account"); await loadMe(); say($("key-msg"), "Key revoked.", "good"); }
  catch (err) { say($("key-msg"), err.message, "bad"); }
});

// ---------------------------------------------------------------------------------------------
// Monitors
function fakeScreen(n) {
  const cv = el("canvas", { width: 640, height: 360 }), g = cv.getContext("2d");
  const hue = [140, 20, 220, 300][(n - 1) % 4];
  let f = 0;
  setInterval(() => {
    f++;
    g.fillStyle = `hsl(${hue} 60% 22%)`; g.fillRect(0, 0, 640, 360);
    g.fillStyle = `hsl(${hue} 80% 60%)`; g.fillRect((f * 6) % 640, 300, 60, 20);
    g.fillStyle = "#fff"; g.font = "bold 120px sans-serif"; g.textAlign = "center"; g.fillText(`M${n}`, 320, 200);
  }, 66);
  return cv.captureStream(15);
}

async function choose(slot) {
  let stream;
  try {
    stream = FAKE ? fakeScreen(slot.id) : await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30, max: 30 }, displaySurface: "monitor" }, audio: true, monitorTypeSurfaces: "include", selfBrowserSurface: "exclude" });
  } catch (err) {
    if (err.name !== "NotAllowedError") say($("stage-msg"), "Could not capture that screen.", "bad");
    return;
  }
  slot.stream?.getTracks().forEach((t) => t.stop());
  slot.stream = stream;
  slot.screen = stream.getVideoTracks()[0];
  slot.screen.contentHint = "detail";
  slot.video.srcObject = stream;
  slot.status.textContent = "Ready";
  slot.pick.textContent = "Change screen";
  slot.screen.addEventListener("ended", () => {
    if (slot.stream !== stream) return;
    slot.status.textContent = broadcast ? "Sharing stopped: viewers see a frozen picture. Choose a screen to carry on." : "Sharing stopped";
    slot.screen = null;
    route(slot);
  });
  slot.video.addEventListener("loadedmetadata", () => fitScreen(slot), { once: true });
  syncMode();
  await route(slot);
  say($("stage-msg"), "");
}

// What a monitor sends: its screen, or the screen with the camera drawn on it when the camera sits
// on that monitor. Swapped live for everyone watching when it changes.
async function route(slot) {
  const want = cam.slot === slot && cam.track ? cam.track : slot.screen;
  if (slot.track === want) return;
  slot.track = want;
  if (broadcast && want) await broadcast.replace(slot.id, want);
}

// The preview takes the shape of the shared screen, so the camera box sits where viewers will see it.
function fitScreen(slot) {
  const v = slot.video;
  slot.frame.style.aspectRatio = v.videoWidth && v.videoHeight && slot.screen ? `${v.videoWidth} / ${v.videoHeight}` : "16 / 9";
  if (cam.slot === slot) placeBox();
}

// ---------------------------------------------------------------------------------------------
// Camera: a webcam box drawn on top of one monitor, moved and resized by dragging it in the
// preview, as in OBS. It can be added, moved and taken away while live.
const CAM_KEY = "sloptv-cam-rect";
const cam = {
  stream: null, track: null, slot: null, canvas: null, g: null, clock: null,
  rect: (() => { try { const r = JSON.parse(localStorage.getItem(CAM_KEY)); if (r && [r.x, r.y, r.w].every(Number.isFinite)) return r; } catch {} return { x: 0.74, y: 0.66, w: 0.24 }; })(),
  video: Object.assign(el("video", { autoplay: true, playsinline: true, "aria-hidden": "true" }), { muted: true }),
  box: el("div", { class: "cam-box", title: "Drag to move. Drag the corner to resize." }),
  handle: el("div", { class: "cam-grip", "aria-hidden": "true" }),
};
cam.box.append(cam.video, cam.handle);

function fakeCamera() {
  const cv = el("canvas", { width: 640, height: 480 }), g = cv.getContext("2d");
  let f = 0;
  setInterval(() => {
    f++;
    g.fillStyle = "#2a3550"; g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#f1c27d"; g.beginPath(); g.arc(320 + Math.sin(f / 8) * 40, 220, 120, 0, 7); g.fill();
    g.fillStyle = "#fff"; g.font = "bold 64px sans-serif"; g.textAlign = "center"; g.fillText("CAM", 320, 440);
  }, 66);
  return cv.captureStream(15);
}

function camAspect() {
  const v = cam.video;
  return v.videoWidth && v.videoHeight ? v.videoHeight / v.videoWidth : 0.75;
}

// Keep the box inside the screen; heights follow the camera's own shape.
function clampRect() {
  const f = cam.slot?.frame, fr = f?.getBoundingClientRect();
  const hOverW = fr && fr.width ? (fr.width / fr.height) * camAspect() : (16 / 9) * camAspect();
  const r = cam.rect;
  r.w = Math.min(Math.max(r.w, 0.08), 1, 1 / hOverW);
  r.x = Math.min(Math.max(r.x, 0), 1 - r.w);
  r.y = Math.min(Math.max(r.y, 0), 1 - r.w * hOverW);
}

function placeBox() {
  clampRect();
  Object.assign(cam.box.style, { left: `${cam.rect.x * 100}%`, top: `${cam.rect.y * 100}%`, width: `${cam.rect.w * 100}%` });
  cam.box.style.aspectRatio = `${1 / camAspect()}`;
}

function draw() {
  const slot = cam.slot, v = slot?.video, c = cam.video, cv = cam.canvas, g = cam.g;
  if (!cv) return;
  const W = slot?.screen && v.videoWidth ? Math.min(v.videoWidth, 1920) : 1280;
  const H = slot?.screen && v.videoWidth ? Math.round(v.videoHeight * (W / v.videoWidth)) : 720;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  if (slot?.screen && v.videoWidth) g.drawImage(v, 0, 0, W, H);
  else { g.fillStyle = "#0c0e10"; g.fillRect(0, 0, W, H); }
  if (!c.videoWidth) return;
  clampRect();
  const x = cam.rect.x * W, y = cam.rect.y * H, w = cam.rect.w * W, h = w * camAspect(), rad = Math.min(w, h) * 0.06;
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, rad); g.clip();
  g.drawImage(c, x, y, w, h);
  g.restore();
}

async function addCamera() {
  if (cam.stream) return;
  let stream;
  try { stream = FAKE ? fakeCamera() : await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); }
  catch (err) { say($("stage-msg"), err.name === "NotAllowedError" ? "The browser was not allowed to use the camera. Allow it from the camera icon in the address bar." : "Could not start the camera.", "bad"); return; }
  cam.stream = stream;
  cam.video.srcObject = stream;
  stream.getVideoTracks()[0].addEventListener("ended", () => { if (cam.stream === stream) removeCamera(); });
  cam.canvas = el("canvas", { width: 1280, height: 720 });
  cam.g = cam.canvas.getContext("2d");
  cam.track = cam.canvas.captureStream(30).getVideoTracks()[0];
  cam.track.contentHint = "detail";
  cam.clock = new Worker("/live/tick.js");
  cam.clock.onmessage = draw;
  cam.clock.postMessage(33);
  cam.video.addEventListener("loadedmetadata", placeBox);
  await moveCamera(cam.slot && slots.includes(cam.slot) ? cam.slot : slots[0]);
  say($("stage-msg"), "");
}

async function moveCamera(slot) {
  const was = cam.slot;
  cam.slot = slot;
  slot.frame.append(cam.box);
  placeBox();
  syncCam();
  if (was && was !== slot) await route(was);
  await route(slot);
}

async function removeCamera() {
  const slot = cam.slot;
  cam.clock?.terminate();
  cam.stream?.getTracks().forEach((t) => t.stop());
  cam.track?.stop();
  cam.video.srcObject = null;
  cam.box.remove();
  Object.assign(cam, { stream: null, track: null, canvas: null, g: null, clock: null, slot: null });
  syncCam();
  if (slot) { if (slot.screen) await route(slot); else slot.track = null; }
}

function syncCam() {
  const on = !!cam.stream;
  $("cam-add").hidden = on;
  $("cam-remove").hidden = !on;
  $("cam-where").hidden = !on || slots.length < 2;
  $("cam-where").replaceChildren(...slots.map((s) => el("option", { value: String(s.id), text: `Camera on ${s.labelInput.value || `monitor ${s.id}`}`, selected: s === cam.slot })));
}

$("cam-add").addEventListener("click", addCamera);
$("cam-remove").addEventListener("click", removeCamera);
$("cam-where").addEventListener("change", (e) => { const s = slots.find((x) => String(x.id) === e.target.value); if (s) moveCamera(s); });

// Dragging: the box moves; the corner grip resizes. Positions are fractions of the screen, so they
// mean the same in the small preview and in the full-size picture viewers get.
cam.box.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const fr = cam.slot.frame.getBoundingClientRect(), start = { ...cam.rect }, sx = e.clientX, sy = e.clientY;
  const resize = e.target === cam.handle;
  cam.box.setPointerCapture(e.pointerId);
  cam.box.classList.add("dragging");
  const move = (ev) => {
    const dx = (ev.clientX - sx) / fr.width, dy = (ev.clientY - sy) / fr.height;
    if (resize) cam.rect.w = start.w + dx;
    else { cam.rect.x = start.x + dx; cam.rect.y = start.y + dy; }
    placeBox();
  };
  const up = () => {
    cam.box.removeEventListener("pointermove", move);
    cam.box.classList.remove("dragging");
    try { localStorage.setItem(CAM_KEY, JSON.stringify(cam.rect)); } catch {}
  };
  cam.box.addEventListener("pointermove", move);
  cam.box.addEventListener("pointerup", up, { once: true });
  cam.box.addEventListener("pointercancel", up, { once: true });
});
addEventListener("resize", () => { if (cam.stream) placeBox(); });

function addSlot() {
  const id = slots.length + 1;
  const video = el("video", { autoplay: true, playsinline: true, "aria-label": `Preview of monitor ${id}` });
  video.muted = true;
  const labelInput = el("input", { type: "text", maxlength: 30, value: id === 1 ? "Main" : `Monitor ${id}`, "aria-label": `Name of monitor ${id}` });
  const status = el("span", { class: "small dim", text: "No screen chosen" });
  const slot = { id, stream: null, screen: null, track: null, video, labelInput, status };
  slot.frame = el("div", { class: "screen" }, video);
  slot.pick = el("button", { type: "button", text: "Choose screen", onclick: () => choose(slot) });
  slot.drop = el("button", { type: "button", class: "danger", onclick: () => dropSlot(slot) });
  labelInput.addEventListener("input", syncCam);
  slot.node = el("div", { class: "mon" }, slot.frame, el("div", { class: "field" }, labelInput), el("div", { class: "row" }, slot.pick, slot.drop, status));
  slots.push(slot);
  $("monitors").append(slot.node);
  syncMode();
}

function removeSlot(s = slots[slots.length - 1]) {
  slots.splice(slots.indexOf(s), 1);
  s.stream?.getTracks().forEach((t) => t.stop());
  s.node.remove();
  if (cam.slot === s) { cam.slot = null; if (slots[0]) moveCamera(slots[0]); }
  // Keep ids 1..n in order; rename monitors that still carry their default name.
  slots.forEach((x, i) => {
    const id = i + 1;
    if (x.labelInput.value === `Monitor ${x.id}` || x.labelInput.value === "Main") x.labelInput.value = id === 1 ? "Main" : `Monitor ${id}`;
    x.id = id;
    x.video.setAttribute("aria-label", `Preview of monitor ${id}`);
    x.labelInput.setAttribute("aria-label", `Name of monitor ${id}`);
  });
}

// Before going live: in multi-monitor mode take the monitor out (down to one, which is single
// mode); with one screen, stop sharing it and leave the empty slot to choose again.
function dropSlot(slot) {
  if (broadcast) return;
  if (mode === "multi") {
    removeSlot(slot);
    if (slots.length === 1) { mode = "single"; }
  } else {
    slot.stream?.getTracks().forEach((t) => t.stop());
    slot.stream = null; slot.screen = null; slot.video.srcObject = null;
    slot.status.textContent = "No screen chosen";
    slot.pick.textContent = "Choose screen";
    fitScreen(slot);
    route(slot);
  }
  syncMode();
}

function syncMode() {
  $("mode-single").setAttribute("aria-pressed", String(mode === "single"));
  $("mode-multi").setAttribute("aria-pressed", String(mode === "multi"));
  $("mode-note").textContent = mode === "single" ? "One screen. The simplest stream." : "Two to four screens. Viewers switch between them, or watch them all at once.";
  $("add-monitor").hidden = mode !== "multi" || slots.length >= MAX_MONITORS || !!broadcast;
  for (const s of slots) {
    s.labelInput.hidden = mode === "single";
    s.drop.textContent = mode === "multi" ? "Remove monitor" : "Remove screen";
    s.drop.hidden = !!broadcast || (mode === "single" && !s.stream);
  }
  syncCam();
}

function setMode(next) {
  if (broadcast) return;
  mode = next;
  while (slots.length > (mode === "single" ? 1 : MAX_MONITORS)) removeSlot();
  while (slots.length < (mode === "single" ? 1 : 2)) addSlot();
  syncMode();
}
$("mode-single").addEventListener("click", () => setMode("single"));
$("mode-multi").addEventListener("click", () => setMode("multi"));
$("add-monitor").addEventListener("click", () => { if (slots.length < MAX_MONITORS) addSlot(); });

// ---------------------------------------------------------------------------------------------
// Going live
function showGate() {
  const c = me?.channel;
  const text = !me ? "" : !c ? "Set up your channel above before you go live." : c.banned ? "This channel is suspended." : !c.approved ? "Your channel is waiting for a moderator's approval. You can set up your screens in the meantime." : "";
  $("gate").hidden = !text;
  $("gate").textContent = text;
  $("go").disabled = !!text;
}

// One sound track for the whole stream: whatever audio the shared screens carry, plus the microphone.
async function mixAudio() {
  const sources = slots.filter((s) => s.stream?.getAudioTracks().length).map((s) => s.stream);
  if ($("mic").checked) {
    try { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); sources.push(micStream); }
    catch { say($("stage-msg"), "No microphone: carrying on without it.", "bad"); }
  }
  if (!sources.length) return null;
  audioCtx = new AudioContext();
  const out = audioCtx.createMediaStreamDestination();
  for (const s of sources) audioCtx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(out);
  return out.stream.getAudioTracks()[0];
}

function snapshot() {
  const v = cam.slot === slots[0] && cam.canvas ? cam.canvas : slots[0]?.video;
  const vw = v?.videoWidth ?? v?.width, vh = v?.videoHeight ?? v?.height;
  if (!v || !vw) return null;
  const cv = el("canvas", { width: 320, height: 180 }), g = cv.getContext("2d");
  const k = Math.min(320 / vw, 180 / vh), w = vw * k, h = vh * k;
  g.fillStyle = "#000"; g.fillRect(0, 0, 320, 180);
  g.drawImage(v, (320 - w) / 2, (180 - h) / 2, w, h);
  return cv.toDataURL("image/jpeg", 0.6).split(",")[1];
}

function showLive(on, info = "") {
  $("live-badge").className = on ? "badge" : "badge off";
  $("live-badge").textContent = on ? "Live" : "Off air";
  $("go").hidden = on;
  $("end").hidden = !on;
  $("setup").hidden = on;
  $("mic").disabled = on;
  $("live-info").hidden = !on;
  $("live-info").textContent = info;
  for (const s of slots) s.labelInput.disabled = on;
  syncMode();
}

$("go").addEventListener("click", async () => {
  const title = $("title").value.trim();
  if (!title) { say($("stage-msg"), "Give the stream a title.", "bad"); $("title").focus(); return; }
  if (slots.some((s) => !s.track)) { say($("stage-msg"), mode === "single" ? "Choose the screen to share (or add a camera) first." : "Choose a screen for every monitor, or switch to single monitor.", "bad"); return; }
  $("go").disabled = true;
  say($("stage-msg"), "Starting…");
  try {
    const audio = await mixAudio();
    const live = await post({ action: "go-live", title, mode, monitors: slots.map((s) => ({ label: s.labelInput.value })), audio: !!audio }, "broadcast");
    liveToken = (await token()) ?? streamKey.get();
    const link = `${location.origin}/live/watch/?c=${live.handle}`;
    broadcast = new Broadcast(live, { monitors: slots.map((s) => ({ id: s.id, track: s.track })), audio, snapshot }, {
      viewers: (n) => { $("live-info").replaceChildren(`${viewers(n)}${live.cap ? ` (room for ${live.cap})` : ""} · `, el("a", { href: link, target: "_blank", rel: "noopener", text: "open the watch page" })); },
      ended: (reason) => { cleanup(); say($("stage-msg"), reason === "moderator" ? "A moderator ended the stream." : reason === "replaced" ? "The stream was restarted from somewhere else." : "The stream ended.", "bad"); },
      problem: (text) => say($("stage-msg"), text, "bad"),
    });
    showLive(true, "Starting…");
    await broadcast.start();
    say($("stage-msg"), live.transport === "p2p" ? `You are live. Without the media relay this browser sends to each viewer itself, so the stream holds ${live.cap} viewers.` : "You are live.", "good");
  } catch (err) {
    await endStream();
    say($("stage-msg"), err.message.replace(/^./, (c) => c.toUpperCase()) + ".", "bad");
  } finally { $("go").disabled = false; showGate(); }
});

function cleanup() {
  broadcast?.close();
  broadcast = null;
  liveToken = null;
  micStream?.getTracks().forEach((t) => t.stop());
  micStream = null;
  audioCtx?.close().catch(() => {});
  audioCtx = null;
  showLive(false);
}

async function endStream() {
  const b = broadcast;
  cleanup();
  if (b) await b.stop();
}

$("end").addEventListener("click", async () => { await endStream(); say($("stage-msg"), "Stream ended.", "good"); });

addEventListener("beforeunload", (e) => { if (broadcast) { e.preventDefault(); e.returnValue = ""; } });
// Closing the tab: tell the server now rather than letting the stream time out half a minute later.
addEventListener("pagehide", () => {
  if (broadcast && liveToken) fetch("/api/stream", { method: "POST", keepalive: true, headers: { "content-type": "application/json", authorization: `Bearer ${liveToken}` }, body: JSON.stringify({ action: "end" }) });
});

// ---------------------------------------------------------------------------------------------
// Moderation (shown only to moderators; the server checks again on every action)
async function loadMod() {
  try {
    const d = await api("GET", "?view=admin", null, "account");
    const act = (handle, change, label, cls = "") => el("button", { type: "button", class: cls, text: label, onclick: async () => {
      try { await post({ action: "admin-set", handle, ...change }, "account"); await loadMod(); } catch (err) { say($("mod-msg"), err.message, "bad"); }
    } });
    $("mod-channels").replaceChildren(...d.channels.map((c) => el("tr", {},
      el("td", {}, el("a", { href: `/live/watch/?c=${c.handle}`, text: c.display_name }), el("span", { class: "dim small", text: ` @${c.handle}` })),
      el("td", { text: (c.banned ? "Suspended" : c.live ? "Live" : c.approved ? "Approved" : "Waiting") + (c.strikes ? ` · ${c.strikes} strike${c.strikes > 1 ? "s" : ""}` : "") }),
      el("td", {}, el("div", { class: "row" },
        c.approved || c.banned ? null : act(c.handle, { approved: true }, "Approve", "primary"),
        c.live ? act(c.handle, { end: true }, "End stream") : null,
        c.banned ? null : act(c.handle, { strike: true }, "Copyright strike"),
        c.banned ? act(c.handle, { banned: false }, "Lift suspension") : act(c.handle, { banned: true }, "Suspend", "danger"))))));
    if (!d.channels.length) $("mod-channels").replaceChildren(el("tr", {}, el("td", { colspan: 3, class: "dim", text: "No channels yet." })));
    $("mod-reports-h").hidden = !d.reports.length;
    $("mod-reports").replaceChildren(...d.reports.map((r) => el("tr", {}, el("td", { text: `@${r.handle}` }), el("td", { text: r.reason }), el("td", { class: "dim small", text: new Date(r.created_at).toLocaleString() }))));
    say($("mod-msg"), "");
  } catch (err) { say($("mod-msg"), err.message, "bad"); }
}
$("mod-refresh").addEventListener("click", loadMod);

// ---------------------------------------------------------------------------------------------
async function loadMe() {
  me = await api("GET", "?view=me", null, "account");
  showChannel();
}

async function start() {
  for (const id of ["signin", "newpass", "terms", "channel", "keys", "obs", "stage", "mychat", "back", "mod", "who", "signout"]) $(id).hidden = true;
  const signedIn = !!(await token());
  if (!signedIn && !streamKey.get()) {
    $("signin").hidden = false;
    $("dev-list").replaceChildren(...(cfg.users || []).map((u) => el("button", { type: "button", text: u.label, onclick: async () => { devSignIn(u.token, u.label); await start(); } })));
    showTab(tab);
    return;
  }
  $("signout").hidden = false;
  $("who").hidden = false;
  if (signedIn) {
    try { await loadMe(); }
    catch (err) {
      if (err.status === 401) { session.clear(); return start(); }
      say($("top-msg"), err.message, "bad"); return;
    }
    $("who").textContent = session.get()?.email ?? "";
    if (me.moderator) { $("mod").hidden = false; loadMod(); }
    if (!me.terms) {
      // Nothing else until the rules are agreed to; the server refuses it all anyway.
      for (const id of ["keys", "obs", "mychat", "back"]) $(id).hidden = true;
      $("terms").hidden = false;
      return;
    }
    $("channel").hidden = false;
    if (me.live) say($("top-msg"), me.live.ingest === "whip" ? "You are live from OBS. Going live here takes over." : "Your channel is live from another tab or machine. Going live here takes over.");
  } else {
    me = null;
    $("who").textContent = "Broadcasting with a stream key";
    showGate();
  }
  $("stage").hidden = false;
  if (!slots.length) setMode("single");
}

cfg = await config();
if (cfg.mode === "unconfigured") $("unconfigured").hidden = false;
else {
  let arrived = null;
  try { arrived = takeFragment(); } catch (err) { say($("top-msg"), err.message, "bad"); }
  if (arrived === "recovery") $("newpass").hidden = false;
  else await start();
}

// Calls. Every caller is connected straight to every other one (a mesh), so sound, cameras and
// screens never touch the server and nobody meters them. The cost is upload: each extra camera
// viewer or screen watcher is one more copy to send, so screens only go to people who press Watch.
import { store, toast } from "./util.js";
import { S, on, emit, paint, send, fileUrl, channelById } from "./state.js";

export const V = {
  channel: null, sid: "", state: "off",        // off, joining, on
  mute: store.get("mute", false), deaf: false, held: false,
  mic: null, cam: null, screen: null,
  peers: new Map(), talking: new Set(), watching: new Set(),
};
export const prefs = () => ({ mic: "", out: "", cam: "", echo: true, noise: true, gain: true, ptt: "", kbps: 128, res: "1080", fps: 60, mbps: 10, look: "motion", ...store.get("voice", {}) });
export const setPrefs = (p) => store.set("voice", { ...prefs(), ...p });

// --- little noises ------------------------------------------------------------------------------------
let ac = null;
export const audio = () => { ac ??= new AudioContext(); if (ac.state === "suspended") ac.resume().catch(() => {}); return ac; };
export function beep(...notes) {               // [frequency, start, length]
  if (store.get("quiet", false)) return;
  const a = audio();
  if (a.state !== "running" && !navigator.userActivation?.hasBeenActive) return;
  for (const [f, t, d] of notes) {
    const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + t;
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.09, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + d);
    o.connect(g).connect(a.destination);
    o.start(at);
    o.stop(at + d);
  }
}
const NOISE = { in: [[392, 0, 0.12], [587, 0.09, 0.2]], out: [[587, 0, 0.12], [392, 0.09, 0.2]], mute: [[330, 0, 0.1]], unmute: [[494, 0, 0.1]] };

// --- volumes --------------------------------------------------------------------------------------------
export const volumeOf = (uid, what = "mic") => store.get("vol", {})[uid + what] ?? 1;
export function setVolume(uid, v, what = "mic") {
  const all = store.get("vol", {});
  all[uid + what] = v;
  store.set("vol", all);
  V.peers.get(uid)?.sounds.get(what)?.apply();
}

// One remote voice (or the sound of one screen). Up to 100% it's a plain audio element, which the
// browser's echo canceller understands; louder than that goes through a gain node.
class Sound {
  constructor(stream, uid, what) {
    Object.assign(this, { stream, uid, what });
    this.el = new Audio();
    this.el.srcObject = stream;
    this.el.autoplay = true;
    const out = prefs().out;
    if (out && this.el.setSinkId) this.el.setSinkId(out).catch(() => {});
    this.apply();
    this.el.play().catch(() => {});
    if (what === "mic") this.meter = meter(stream, uid);
  }
  apply() {
    const v = volumeOf(this.uid, this.what);
    if (v > 1 && !this.gain) { const a = audio(); this.src = a.createMediaStreamSource(this.stream); this.gain = a.createGain(); this.src.connect(this.gain).connect(a.destination); }
    if (this.gain) this.gain.gain.value = V.deaf || v <= 1 ? 0 : v;
    this.el.volume = Math.min(1, v);
    this.el.muted = V.deaf || v > 1;
  }
  stop() { this.el.srcObject = null; this.src?.disconnect(); this.gain?.disconnect(); this.meter?.(); }
}

// --- who's talking -----------------------------------------------------------------------------------------
const meters = new Map();
function meter(stream, uid) {
  if (!stream.getAudioTracks().length) return () => {};
  const a = audio(), src = a.createMediaStreamSource(stream), an = a.createAnalyser(), data = new Float32Array(512), me = {};
  an.fftSize = 512;
  src.connect(an);
  meters.set(me, { uid, quiet: 0, read() { an.getFloatTimeDomainData(data); let s = 0; for (const x of data) s += x * x; return Math.sqrt(s / data.length); } });
  return () => { meters.delete(me); src.disconnect(); };
}
setInterval(() => {
  const loud = new Set();
  for (const m of meters.values()) {
    const person = S.voice[V.channel]?.[m.uid], silent = !person || person.mute || (m.uid === S.me && !live());
    if (!silent && m.read() > 0.012) m.quiet = 3; else m.quiet--;
    if (m.quiet > 0 && !silent) loud.add(m.uid);
  }
  const changed = [...new Set([...loud, ...V.talking])].filter((u) => loud.has(u) !== V.talking.has(u));
  if (!changed.length) return;
  V.talking = loud;
  for (const u of changed) for (const el of document.querySelectorAll(`[data-voice="${CSS.escape(u)}"]`)) el.classList.toggle("talking", loud.has(u));
}, 100);

// --- one connection per other caller ---------------------------------------------------------------------------
// The first offer always comes from the same side: when two first offers cross, Chrome rolls one back
// and can then forget to send its addresses, and that pair never connects. After that either side may
// renegotiate whenever it likes, and if offers cross the polite one gives way.
const tune = (sdp) => sdp.replace(/a=rtpmap:(\d+) opus\/48000\/2\r\n([\s\S]*?)a=fmtp:\1 ([^\r\n]*)/g, (all, n, mid, f) => `a=rtpmap:${n} opus/48000/2\r\n${mid}a=fmtp:${n} ${f.replace(/;?(stereo|sprop-stereo|maxaveragebitrate)=\d+/g, "")};stereo=1;sprop-stereo=1;maxaveragebitrate=510000`);

class Peer {
  constructor(uid, sid) {
    Object.assign(this, { uid, sid, polite: S.me < uid, making: false, ignoring: false, wants: false, streams: new Map(), sounds: new Map(), senders: new Map(), state: "connecting", fails: 0, begun: false });
    const pc = (this.pc = new RTCPeerConnection({ iceServers: S.ice, bundlePolicy: "max-bundle" }));
    pc.onicecandidate = (e) => e.candidate && this.say({ ice: e.candidate });
    pc.onnegotiationneeded = async () => {
      try { this.making = true; await pc.setLocalDescription(); this.say({ sdp: { type: pc.localDescription.type, sdp: tune(pc.localDescription.sdp) } }); }
      catch (e) { console.warn(e); } finally { this.making = false; }
    };
    pc.ontrack = ({ track, streams: [st] }) => {
      if (!st) return;
      this.streams.set(st.id, st);
      st.onremovetrack = () => { if (!st.getTracks().length) this.streams.delete(st.id); this.sync(); };
      track.onunmute = () => paint("stage");
      this.sync();
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      this.state = s === "connected" ? "on" : s === "failed" ? "failed" : "connecting";
      if (s === "connected") this.fails = 0;
      if (s === "failed" && this.fails++ < 4 && !this.polite) setTimeout(() => this.pc.signalingState !== "closed" && pc.restartIce(), 1000 * this.fails);
      paint("stage", "side");
    };
    if (!this.polite) this.begin();
    this.watchdog = setInterval(() => { if (this.state === "connecting" && !this.polite && pc.signalingState === "stable") pc.restartIce(); }, 9000);
  }
  begin() {
    this.begun = true;
    if (V.mic) this.put("mic", V.mic); else if (!this.polite) this.pc.addTransceiver("audio", { direction: "recvonly" });
    if (V.cam) this.put("cam", V.cam);
    this.shareScreen();
  }
  say(data) { send({ t: "signal", to: this.uid, data }); }
  async hear({ sdp, ice, want }) {
    const pc = this.pc;
    if (want !== undefined) { this.wants = want; return this.shareScreen(); }
    if (sdp) {
      const clash = sdp.type === "offer" && (this.making || pc.signalingState !== "stable");
      this.ignoring = !this.polite && clash;
      if (this.ignoring) return;
      await pc.setRemoteDescription(sdp);
      if (!this.begun) this.begin();
      if (sdp.type === "offer") { await pc.setLocalDescription(); this.say({ sdp: { type: pc.localDescription.type, sdp: tune(pc.localDescription.sdp) } }); }
    } else if (ice) await pc.addIceCandidate(ice).catch((e) => { if (!this.ignoring) console.warn(e); });
  }
  put(what, stream) {                          // start sending a stream, or stop with null
    if (!this.begun) return;                   // begin() will pick it up
    for (const s of this.senders.get(what) || []) { try { this.pc.removeTrack(s); } catch {} }
    this.senders.delete(what);
    if (!stream) return;
    this.senders.set(what, stream.getTracks().map((t) => this.pc.addTrack(t, stream)));
    this.rates();
  }
  async rates() {
    const p = prefs();
    for (const [what, list] of this.senders) for (const s of list) {
      if (!s.track) continue;
      const q = s.getParameters();
      if (!q.encodings?.length) continue;
      q.encodings[0].maxBitrate = s.track.kind === "audio" ? (what === "screen" ? 320 : p.kbps) * 1000 : what === "screen" ? p.mbps * 1e6 : 2.5e6;
      if (what === "screen" && s.track.kind === "video") { q.encodings[0].maxFramerate = p.fps; q.degradationPreference = p.look === "detail" ? "maintain-resolution" : "balanced"; }
      await s.setParameters(q).catch(() => {});
    }
  }
  shareScreen() { const should = this.wants && V.screen, is = this.senders.has("screen"); if (!!should !== is) this.put("screen", should ? V.screen : null); }
  stream(what) { const id = S.voice[V.channel]?.[this.uid]?.[what]; return (id && this.streams.get(id)) || null; }
  sync() {                                     // match sounds to what they say they're sending
    for (const what of ["mic", "screen"]) {
      const st = this.stream(what), has = st?.getAudioTracks().length ? st : null, cur = this.sounds.get(what);
      if (cur && cur.stream !== has) { cur.stop(); this.sounds.delete(what); }
      if (has && !this.sounds.has(what)) this.sounds.set(what, new Sound(has, this.uid, what));
    }
    paint("stage");
  }
  close() { clearInterval(this.watchdog); for (const s of this.sounds.values()) s.stop(); this.pc.close(); V.watching.delete(this.uid); }
}

// --- keeping up with who's in the call -----------------------------------------------------------------------------
const live = () => !V.mute && !V.deaf && !!V.mic && (!prefs().ptt || V.held);
const myState = () => ({ mute: V.mute || !V.mic, deaf: V.deaf, mic: V.mic?.id || "", cam: V.cam?.id || "", screen: V.screen?.id || "" });
function update(noise) {
  for (const t of V.mic?.getAudioTracks() || []) t.enabled = live();
  if (V.channel) send({ t: "voice-state", state: myState() });
  if (noise) beep(...NOISE[noise]);
  paint("me", "stage", "side");
}
function match() {
  const people = S.voice[V.channel] || {};
  for (const [uid, p] of V.peers) if (people[uid]?.sid !== p.sid) { p.close(); V.peers.delete(uid); }
  for (const [uid, v] of Object.entries(people)) {
    if (uid === S.me) continue;
    if (!V.peers.has(uid)) V.peers.set(uid, new Peer(uid, v.sid));
    const p = V.peers.get(uid);
    if (!v.screen && V.watching.delete(uid)) p.say({ want: false });
    p.sync();
  }
  paint("stage");
}
on("voice", (e, before) => {
  if (e.channel !== V.channel || V.state !== "on") return;
  const was = new Set(Object.keys(before)), is = new Set(Object.keys(e.people));
  if (!is.has(S.me)) return;
  if (was.has(S.me)) { if ([...is].some((u) => !was.has(u))) beep(...NOISE.in); else if ([...was].some((u) => !is.has(u))) beep(...NOISE.out); }
  match();
});
on("signal", (e) => { const p = V.peers.get(e.from); if (p && p.sid === e.sid) p.hear(e.data).catch((x) => console.warn(x)); });
on("voice-out", (e) => { if (e.channel === V.channel && V.state === "on") { stop(); toast("You were disconnected from the call."); } });
on("hello", () => {                             // reconnected mid-call
  if (V.state !== "on") return;
  if (!channelById(V.channel)) return stop();
  if (S.voice[V.channel]?.[S.me]?.sid !== V.sid) {   // the server forgot us (it restarted): start every link afresh
    for (const p of V.peers.values()) p.close();
    V.peers.clear();
    V.sid = newSid();
  }
  send({ t: "voice-join", channel: V.channel, sid: V.sid, state: myState() });
});
on("guild-gone", () => setTimeout(() => { if (V.channel && !S.voice[V.channel]) stop(); }, 500));
on("sound", (e) => {
  if (V.deaf || S.blocks.has(e.from)) return;
  const a = new Audio(fileUrl(e.id));
  a.volume = Math.min(1, 0.7 * volumeOf(e.from));
  a.play().catch(() => {});
  setTimeout(() => a.pause(), 15_000);
  emit("played", e);
});

const micWanted = () => { const p = prefs(); return { audio: { deviceId: p.mic ? { ideal: p.mic } : undefined, echoCancellation: p.echo, noiseSuppression: p.noise, autoGainControl: p.gain } }; };
let micMeter = null;
const newSid = () => Math.random().toString(36).slice(2, 12);
async function openMic() {
  const st = await navigator.mediaDevices.getUserMedia(micWanted());
  micMeter?.();
  micMeter = meter(st, S.me);
  return st;
}

export async function join(channel) {
  if (V.state === "joining" || V.channel === channel) return;
  if (!navigator.mediaDevices) return toast("Browsers only allow calls over https, or on the computer running Slopcord. The README shows the one-line fix.", true);
  if (V.channel) stop(true);
  V.state = "joining";
  V.channel = channel;
  V.sid = newSid();
  paint("side", "stage");
  audio();
  try { V.mic = await openMic(); }
  catch (e) { V.mic = null; toast(e.name === "NotAllowedError" ? "The browser blocked your microphone, so you're only listening." : "No microphone found, so you're only listening.", true); }
  if (V.channel !== channel || V.state !== "joining") return;          // left again while the browser was asking
  V.state = "on";
  for (const t of V.mic?.getAudioTracks() || []) t.enabled = live();
  send({ t: "voice-join", channel, sid: V.sid, state: myState() });
  beep(...NOISE.in);
  paint("side", "stage", "me");
}
const hush = (st) => st?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
function stop(quiet) {
  for (const p of V.peers.values()) p.close();
  V.peers.clear();
  V.watching.clear();
  hush(V.mic); hush(V.cam); hush(V.screen);
  micMeter?.();
  micMeter = null;
  Object.assign(V, { mic: null, cam: null, screen: null, channel: null, state: "off", held: false });
  if (!quiet) beep(...NOISE.out);
  paint("side", "stage", "me");
}
export function leave() { if (!V.channel) return; send({ t: "voice-leave" }); stop(); }
addEventListener("pagehide", () => { if (V.channel) send({ t: "voice-leave" }); });

export function toggleMute() {
  if (V.deaf) { V.deaf = false; V.mute = false; for (const p of V.peers.values()) for (const s of p.sounds.values()) s.apply(); }
  else V.mute = !V.mute;
  store.set("mute", V.mute);
  update(V.mute ? "mute" : "unmute");
}
export function toggleDeaf() {
  V.deaf = !V.deaf;
  for (const p of V.peers.values()) for (const s of p.sounds.values()) s.apply();
  update(V.deaf ? "mute" : "unmute");
}
export async function toggleCam() {
  if (V.cam) { hush(V.cam); V.cam = null; }
  else {
    const p = prefs();
    try { V.cam = await navigator.mediaDevices.getUserMedia({ video: { deviceId: p.cam ? { ideal: p.cam } : undefined, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }); }
    catch (e) { return toast(e.name === "NotAllowedError" ? "The browser blocked your camera." : "No camera found.", true); }
    if (!V.channel) { hush(V.cam); V.cam = null; return; }
    V.cam.getTracks()[0].onended = () => V.cam && toggleCam();
  }
  update();
  for (const p of V.peers.values()) p.put("cam", V.cam);
}
export async function toggleScreen() {
  if (V.screen) { hush(V.screen); V.screen = null; }
  else {
    const p = prefs(), size = p.res === "source" ? {} : { height: { max: +p.res }, width: { max: Math.round((+p.res * 21) / 9) } };
    try {
      V.screen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: p.fps, max: p.fps }, ...size }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        systemAudio: "include", surfaceSwitching: "include", selfBrowserSurface: "exclude",
      });
    } catch (e) { if (e.name !== "NotAllowedError") toast("Screen sharing isn't available here.", true); return; }
    if (!V.channel) { hush(V.screen); V.screen = null; return; }
    const v = V.screen.getVideoTracks()[0];
    v.contentHint = p.look;
    v.onended = () => V.screen && toggleScreen();
  }
  update();
  for (const p of V.peers.values()) p.shareScreen();
}
export function watch(uid, yes) {
  yes ? V.watching.add(uid) : V.watching.delete(uid);
  V.peers.get(uid)?.say({ want: yes });
  paint("stage");
}
export const playSound = (file) => send({ t: "sound", id: file });

// Settings changed mid-call.
export async function refresh() {
  for (const p of V.peers.values()) { p.rates(); for (const s of p.sounds.values()) s.el.setSinkId?.(prefs().out).catch(() => {}); }
  if (V.mic) {
    const old = V.mic;
    try { V.mic = await openMic(); } catch { return toast("Couldn't switch microphones.", true); }
    for (const p of V.peers.values()) p.put("mic", V.mic);
    hush(old);
  }
  update();
}

// --- push to talk --------------------------------------------------------------------------------------------------------
const ptt = (down) => (e) => {
  const key = prefs().ptt;
  if (!key || e.code !== key || V.held === down || !V.channel) return;
  if (down && e.target.closest?.("input, textarea") && /^(Key|Digit|Space)/.test(key)) return;   // still let people type
  V.held = down;
  for (const t of V.mic?.getAudioTracks() || []) t.enabled = live();
};
addEventListener("keydown", ptt(true));
addEventListener("keyup", ptt(false));
addEventListener("blur", () => { if (V.held) { V.held = false; for (const t of V.mic?.getAudioTracks() || []) t.enabled = live(); } });

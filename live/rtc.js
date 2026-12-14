// Slop TV's WebRTC: how pictures get from a broadcaster's screens to a viewer.
//
// Two transports, chosen by the server when the stream starts:
//   "sfu"  the broadcaster sends each track once to Cloudflare's relay and every viewer pulls from it.
//   "p2p"  the broadcaster's browser sends to each viewer itself (small audiences; the server caps it).
//          Signalling is two HTTPS round trips through /api/stream: the viewer leaves an offer, the
//          broadcaster's heartbeat picks it up and leaves the answer. When the site's TURN relay is
//          available both sides use only it, so neither learns the other's address.
//
// Either way a stream is one video track per monitor plus at most one mixed sound track, and the
// viewer always receives every monitor, which is what makes switching instant.
import { api, post } from "./common.js";

const STUN = [{ urls: "stun:stun.cloudflare.com:3478" }];

let icePromise = null;
function iceServers() {
  return (icePromise ??= fetch("/api/turn").then((r) => r.json()).then((d) => (d.iceServers?.length ? { servers: d.iceServers, relay: !!d.relay } : { servers: STUN, relay: false })).catch(() => ({ servers: STUN, relay: false })));
}

async function peerConfig(transport) {
  if (transport === "sfu") return { iceServers: STUN, bundlePolicy: "max-bundle" };
  const ice = await iceServers();
  return { iceServers: ice.servers, iceTransportPolicy: ice.relay ? "relay" : "all", bundlePolicy: "max-bundle" };
}

// Candidates travel inside the SDP, so wait for gathering (a few seconds at most).
function gathered(pc, ms = 3000) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((done) => {
    const t = setTimeout(done, ms);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); done(); } });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tune(sender, kind, transport) {
  try {
    const p = sender.getParameters();
    if (!p.encodings?.length) p.encodings = [{}];
    p.encodings[0].maxBitrate = kind === "audio" ? 96_000 : transport === "sfu" ? 4_500_000 : 2_500_000;
    if (kind === "video") p.degradationPreference = "maintain-resolution";   // text on a screen must stay sharp
    await sender.setParameters(p);
  } catch { /* the browser's defaults are fine */ }
}

// ---------------------------------------------------------------------------------------------
// Watching. live: the object /api/stream?view=channel returns. Resolves once connected to
// { videos: Map(monitorId → MediaStream), audio: MediaStream|null, close() }.
export async function watch(live, viewer, onState = () => {}) {
  const pc = new RTCPeerConnection(await peerConfig(live.transport));
  const videos = new Map();
  let audio = null;
  pc.addEventListener("connectionstatechange", () => onState(pc.connectionState));
  const close = () => { try { pc.close(); } catch {} };

  try {
    if (live.transport === "sfu") {
      const r = await post({ action: "sfu-watch", live_id: live.id, viewer });
      await pc.setRemoteDescription({ type: "offer", sdp: r.offer });
      const byMid = new Map(r.tracks.map((t) => [String(t.mid), t]));
      for (const tr of pc.getTransceivers()) {
        const t = byMid.get(String(tr.mid));
        if (!t) continue;
        if (t.kind === "video") videos.set(t.monitor, new MediaStream([tr.receiver.track]));
        else audio = new MediaStream([tr.receiver.track]);
      }
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      await post({ action: "sfu-answer", session: r.session, answer: pc.localDescription.sdp });
    } else {
      // Order is the contract: sound first (if the stream has any), then the monitors in order.
      const aTr = live.audio ? pc.addTransceiver("audio", { direction: "recvonly" }) : null;
      const vTrs = live.monitors.map(() => pc.addTransceiver("video", { direction: "recvonly" }));
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      const { signal_id } = await post({ action: "watch", live_id: live.id, viewer, offer: pc.localDescription.sdp });
      let answer = null;
      for (let i = 0; i < 30 && !answer; i++) {
        await sleep(i < 4 ? 500 : 800);
        answer = (await api("GET", `?view=signal&id=${signal_id}`)).answer;
      }
      if (!answer) throw new Error("the broadcaster did not answer");
      await pc.setRemoteDescription({ type: "answer", sdp: answer });
      live.monitors.forEach((m, i) => videos.set(m.id, new MediaStream([vTrs[i].receiver.track])));
      if (aTr) audio = new MediaStream([aTr.receiver.track]);
    }
  } catch (err) { close(); throw err; }
  return { videos, audio, close, pc };
}

// ---------------------------------------------------------------------------------------------
// Broadcasting. sources: { monitors: [{id, track}], audio: MediaStreamTrack|null, snapshot: () => base64|null }
export class Broadcast {
  constructor(live, sources, on = {}) {
    this.live = live;             // { live_id, transport, cap }
    this.sources = sources;
    this.on = on;                 // viewers(n), ended(reason), problem(text)
    this.peers = new Map();       // p2p: signal id → RTCPeerConnection
    this.up = null;               // sfu: the one connection to the relay
    this.senders = [];            // { monitor|null, sender }
    this.stopped = false;
    this.lastThumb = 0;
  }

  async start() {
    if (this.live.transport === "sfu") await this.publish();
    this.loop();
  }

  async publish() {
    const pc = this.up = new RTCPeerConnection(await peerConfig("sfu"));
    const tracks = [];
    const add = (track, monitor) => {
      const tr = pc.addTransceiver(track, { direction: "sendonly" });
      this.senders.push({ monitor, sender: tr.sender });
      return tr;
    };
    const trs = this.sources.monitors.map((m) => ({ tr: add(m.track, m.id), kind: "video", monitor: m.id }));
    if (this.sources.audio) trs.push({ tr: add(this.sources.audio, null), kind: "audio", monitor: null });
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    for (const t of trs) tracks.push({ mid: t.tr.mid, kind: t.kind, monitor: t.monitor });
    const { answer } = await post({ action: "sfu-publish", live_id: this.live.live_id, offer: pc.localDescription.sdp, tracks }, "broadcast");
    await pc.setRemoteDescription({ type: "answer", sdp: answer });
    for (const t of trs) await tune(t.tr.sender, t.kind, "sfu");
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "failed") this.on.problem?.("Lost the connection to the relay. End the stream and go live again.");
    });
  }

  async loop() {
    const every = this.live.transport === "sfu" ? 5000 : 2000;
    let misses = 0;
    while (!this.stopped) {
      try {
        const body = { action: "beat", live_id: this.live.live_id };
        if (Date.now() - this.lastThumb > 20_000) {
          const thumb = await this.sources.snapshot?.();
          if (thumb) { body.thumb = thumb; this.lastThumb = Date.now(); }
        }
        const r = await post(body, "broadcast");
        misses = 0;
        if (r.ended) { this.close(); this.on.ended?.(r.reason); return; }
        this.on.viewers?.(r.viewers ?? 0);
        for (const s of r.signals || []) this.accept(s).catch(() => {});
      } catch (err) {
        if (err.status === 401 || err.status === 404) { this.close(); this.on.ended?.("signed out"); return; }
        if (++misses === 5) this.on.problem?.("Having trouble reaching the server. Still trying.");
      }
      await sleep(every);
    }
  }

  // One viewer (p2p): answer their offer with our tracks.
  async accept(signal) {
    if (this.stopped || this.peers.size >= (this.live.cap ?? 8) + 2) return;
    const pc = new RTCPeerConnection(await peerConfig("p2p"));
    this.peers.set(signal.id, pc);
    const drop = () => { try { pc.close(); } catch {} this.peers.delete(signal.id); };
    pc.addEventListener("connectionstatechange", () => { if (["failed", "closed", "disconnected"].includes(pc.connectionState)) drop(); });
    setTimeout(() => { if (pc.connectionState !== "connected") drop(); }, 30_000);
    try {
      await pc.setRemoteDescription({ type: "offer", sdp: signal.offer });
      const trs = pc.getTransceivers();
      const vTrs = trs.filter((t) => t.receiver.track.kind === "video"), aTr = trs.find((t) => t.receiver.track.kind === "audio");
      const mine = [];
      for (let i = 0; i < vTrs.length; i++) {
        const m = this.sources.monitors[i];
        if (!m) continue;
        vTrs[i].direction = "sendonly";
        await vTrs[i].sender.replaceTrack(m.track);
        mine.push({ sender: vTrs[i].sender, kind: "video", monitor: m.id });
      }
      if (aTr && this.sources.audio) {
        aTr.direction = "sendonly";
        await aTr.sender.replaceTrack(this.sources.audio);
        mine.push({ sender: aTr.sender, kind: "audio", monitor: null });
      }
      pc.slopSenders = mine;
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      for (const s of mine) await tune(s.sender, s.kind, "p2p");
      await post({ action: "answer", signal_id: signal.id, answer: pc.localDescription.sdp }, "broadcast");
    } catch { drop(); }
  }

  // The broadcaster picked a different screen for a monitor: swap it in place for everyone watching.
  async replace(monitor, track) {
    const m = this.sources.monitors.find((x) => x.id === monitor);
    if (m) m.track = track;
    const all = [...this.senders.filter((s) => s.monitor === monitor).map((s) => s.sender)];
    for (const pc of this.peers.values()) for (const s of pc.slopSenders || []) if (s.monitor === monitor) all.push(s.sender);
    await Promise.all(all.map((s) => s.replaceTrack(track).catch(() => {})));
  }

  close() {
    this.stopped = true;
    for (const pc of this.peers.values()) try { pc.close(); } catch {}
    this.peers.clear();
    try { this.up?.close(); } catch {}
  }

  async stop() {
    this.close();
    await post({ action: "end" }, "broadcast").catch(() => {});
  }
}

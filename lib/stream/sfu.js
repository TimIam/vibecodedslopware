// Cloudflare Realtime SFU, the media relay Slop TV uses when CLOUDFLARE_SFU_APP_ID and
// CLOUDFLARE_SFU_APP_SECRET are set. The broadcaster sends each track to Cloudflare once and every
// viewer pulls from Cloudflare, so the audience size does not depend on the broadcaster's upload and
// nobody learns anybody's address. API: https://developers.cloudflare.com/realtime/sfu/https-api/
//
// The app secret stays here. Browsers only ever exchange SDP through api/stream.js.
import { ApiError } from "./core.js";

const BASE = "https://rtc.live.cloudflare.com/v1/apps";

export function sfuClient({ appId, secret }, fetchImpl = fetch) {
  async function call(method, path, body) {
    let res;
    try {
      res = await fetchImpl(`${BASE}/${appId}${path}`, {
        method,
        headers: { authorization: `Bearer ${secret}`, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw new ApiError(502, "media relay unavailable"); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.errorCode) {
      console.error("sfu:", method, path.replace(/[0-9a-f]{32}/g, "…"), res.status, data.errorCode ?? "");
      throw new ApiError(res.status === 410 ? 410 : 502, "media relay refused the request");
    }
    const bad = (data.tracks || []).find((t) => t.errorCode);
    if (bad) {
      console.error("sfu: track error", bad.errorCode);
      throw new ApiError(502, "media relay refused a track");
    }
    return data;
  }

  return {
    // A session is one peer connection at Cloudflare. No request body.
    async newSession() {
      const d = await call("POST", "/sessions/new");
      if (typeof d.sessionId !== "string") throw new ApiError(502, "media relay unavailable");
      return d.sessionId;
    },
    // The broadcaster's offer in, Cloudflare's answer out. tracks: [{mid, trackName}]
    async publish(sessionId, offerSdp, tracks) {
      const d = await call("POST", `/sessions/${sessionId}/tracks/new`, {
        sessionDescription: { type: "offer", sdp: offerSdp },
        tracks: tracks.map((t) => ({ location: "local", mid: t.mid, trackName: t.trackName })),
      });
      if (d.sessionDescription?.type !== "answer") throw new ApiError(502, "media relay unavailable");
      return d.sessionDescription.sdp;
    },
    // A viewer asks for the broadcaster's tracks; Cloudflare writes the offer and says which mid carries which.
    async pull(sessionId, fromSession, trackNames) {
      const d = await call("POST", `/sessions/${sessionId}/tracks/new`, {
        tracks: trackNames.map((trackName) => ({ location: "remote", sessionId: fromSession, trackName })),
      });
      if (d.sessionDescription?.type !== "offer") throw new ApiError(502, "media relay unavailable");
      return { offer: d.sessionDescription.sdp, tracks: (d.tracks || []).map((t) => ({ trackName: t.trackName, mid: t.mid })) };
    },
    // Is the publisher still connected? Cloudflare answers 410 once the peer is gone.
    async state(sessionId) {
      let d;
      try { d = await call("GET", `/sessions/${sessionId}`); }
      catch (err) { if (err.status === 410) return { alive: false }; throw err; }
      return { alive: (d.tracks || []).some((t) => t.location === "local" && t.status === "active") };
    },
    // The viewer's answer to that offer.
    async answer(sessionId, answerSdp) {
      await call("PUT", `/sessions/${sessionId}/renegotiate`, { sessionDescription: { type: "answer", sdp: answerSdp } });
    },
  };
}

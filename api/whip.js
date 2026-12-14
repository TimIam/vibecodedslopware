// /api/whip — broadcasting to Slop TV from OBS (or any encoder that speaks WHIP, RFC 9725).
//
// In OBS: Settings → Stream → Service "WHIP", Server https://<site>/api/whip, Bearer Token = the
// channel's stream key. OBS sends one WebRTC offer here; this hands it to the media relay
// (lib/stream/sfu.js) and returns the relay's answer, and viewers pull the stream from the relay
// exactly as they do for a browser broadcast. So this only works when the relay is configured.
//
//   POST    /api/whip             Authorization: Bearer <stream key>, body: SDP offer → 201 + SDP answer
//   DELETE  /api/whip?r=<stream>  Authorization: Bearer <stream key>                  → the stream ends
//
// The encoder cannot send heartbeats, so the server asks the relay whether the stream is still
// connected whenever somebody looks at it (tend() in lib/stream/server.js).
import { ApiError, cleanSdp, isUuid, TERMS_VERSION } from "../lib/stream/core.js";
import { backend, keyHolder, limit } from "../lib/stream/server.js";

const text = (body, status, headers = {}) => new Response(body, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });

function fail(err) {
  if (err instanceof ApiError) return text(err.message, err.status);
  console.error("whip: request failed", err?.name, err?.message);
  return text("request failed", 500);
}

// The media sections an encoder offers: [{kind, mid}], in order. Only what it sends counts.
export function offeredTracks(sdp) {
  const out = [];
  for (const section of sdp.split(/\r?\nm=/).slice(1)) {
    const kind = section.match(/^(audio|video) /)?.[1];
    const mid = section.match(/\r?\na=mid:([A-Za-z0-9_-]{1,16})(\r?\n|$)/)?.[1];
    if (!kind || !mid || /\r?\na=(recvonly|inactive)(\r?\n|$)/.test(section)) continue;
    out.push({ kind, mid });
  }
  return out;
}

async function holder(be, request) {
  const who = await keyHolder(be, request);
  if (!who) throw new ApiError(401, "put your Slop TV stream key in the Bearer Token box");
  return who;
}

export async function POST(request) {
  try {
    const be = await backend(request);
    if (!be) return text("not configured", 503);
    if (!/^application\/sdp(\s*;|$)/i.test(request.headers.get("content-type") || "")) return text("send application/sdp", 415);
    const who = await holder(be, request);
    if (!be.sfu) throw new ApiError(503, "streaming from OBS needs the media relay, which is not switched on yet");
    await limit(be, request, "golive", 20, 600);

    const offer = cleanSdp(await request.text(), "offer");
    const offered = offeredTracks(offer);
    const videos = offered.filter((t) => t.kind === "video"), audios = offered.filter((t) => t.kind === "audio");
    if (videos.length < 1 || videos.length > 4 || audios.length > 1) throw new ApiError(400, "send one to four video tracks and at most one audio track");
    const monitors = videos.map((_, i) => ({ id: i + 1, label: videos.length === 1 ? "Main" : `Monitor ${i + 1}` }));
    const tracks = [
      ...videos.map((t, i) => ({ mid: t.mid, kind: "video", monitor: i + 1, name: `v${i + 1}` })),
      ...audios.map((t) => ({ mid: t.mid, kind: "audio", monitor: null, name: "a" })),
    ];

    // Same gate as a browser broadcast: the channel must exist, be approved, not suspended, terms agreed.
    const live = await be.call("go_live", {
      user_id: who.userId, title: "", mode: videos.length > 1 ? "multi" : "single", monitors,
      audio: audios.length === 1, transport: "sfu", ingest: "whip", terms: TERMS_VERSION,
    });
    let answer;
    try {
      const session = await be.sfu.newSession();
      answer = await be.sfu.publish(session, offer, tracks.map((t) => ({ mid: t.mid, trackName: t.name })));
      await be.call("sfu_set", { user_id: who.userId, live_id: live.live_id, sfu: { session, tracks: tracks.map(({ name, kind, monitor }) => ({ name, kind, monitor })) } });
    } catch (err) {
      await be.call("end_live", { user_id: who.userId }).catch(() => {});
      throw err;
    }
    const resource = `${new URL(request.url).origin}/api/whip?r=${live.live_id}`;
    return new Response(answer, { status: 201, headers: { "content-type": "application/sdp", location: resource, etag: `"${live.live_id}"`, "cache-control": "no-store" } });
  } catch (err) { return fail(err); }
}

export async function DELETE(request) {
  try {
    const be = await backend(request);
    if (!be) return text("not configured", 503);
    const who = await holder(be, request);
    const id = new URL(request.url).searchParams.get("r");
    const mine = await be.call("my_live", { user_id: who.userId });
    // Only the stream this resource names: a late DELETE must not end a newer stream.
    if (isUuid(id) && mine?.live_id === id) await be.call("end_live", { user_id: who.userId });
    return text("", 200);
  } catch (err) { return fail(err); }
}

// Candidates arrive in the offer; there is nothing to trickle.
export function PATCH() { return text("trickle ICE is not supported", 405, { allow: "POST, DELETE, OPTIONS" }); }

export function OPTIONS() { return new Response(null, { status: 204, headers: { "accept-post": "application/sdp", allow: "POST, DELETE, OPTIONS" } }); }

export function GET() { return text("This is Slop TV's WHIP endpoint for OBS. Set it up from /live/studio/.", 405, { allow: "POST, DELETE, OPTIONS" }); }

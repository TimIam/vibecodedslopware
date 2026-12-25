// /api/crowd — Crowd Slop, the idea board at /crowd/ (docs/crowd-slop.md).
//
// Anyone:
//   GET  ?view=config        how the page signs in (Google through Supabase Auth)
//   GET  ?view=board         every visible idea with its votes (CDN-cached for a few seconds)
// Signed in (Authorization: Bearer <Supabase access token>):
//   GET  ?view=me            name, banned, whether you moderate, and the board with your own votes
//   POST {action:"submit", title, body}
//   POST {action:"vote", id, up:true|false}
//   POST {action:"withdraw", id}                     your own idea, while it is still open
//   POST {action:"rename", name}                     the name shown on your cards (starts as your Google name)
// Moderators (storefront owner or admin):
//   GET  ?view=admin         every idea with its author's email, and the banned list
//   POST {action:"set", id, status, note?, url?}     approve, reject, hide, reopen, mark shipped
//   POST {action:"ban", target, banned, reason?}     by account id
// Tim's Claude Code (Authorization: Bearer <CROWD_PICKUP_SECRET>; tools/crowd/check.mjs):
//   GET  ?view=queue         approved ideas to build, ideas being built, open ideas over the vote threshold
//   POST {action:"claim", id, note?}                 approved → building (only one caller wins)
//   POST {action:"progress", id, status, note?, url?} building → shipped, or back to approved
//
// Nothing a browser sends is trusted to say who it is; the database is reachable only from here.
import {
  account, ApiError, backend, cleanId, cleanText, cleanUrl, fail, json, moderator, pickup, sameOrigin, threshold,
} from "../lib/crowd.js";

export async function GET(request) {
  const view = new URL(request.url).searchParams.get("view");
  try {
    const be = await backend(request);
    if (view === "config") {
      if (!be) return json({ mode: "unconfigured" });
      return json(be.mode === "dev"
        ? { mode: "dev", users: be.devUsers, threshold: threshold() }
        : { mode: "supabase", supabaseUrl: be.cfg.url, publishableKey: be.cfg.publishable, threshold: threshold() });
    }
    if (!be) return view === "board" ? json({ ideas: [], configured: false }) : json({ error: "not configured" }, 503);
    if (view === "board") {
      return json(await be.call("board", {}), 200, { "cache-control": "public, max-age=0, s-maxage=5, stale-while-revalidate=30" });
    }
    if (view === "me") {
      const who = await account(be, request);
      const mod = !!(await be.roleOf(who.token));
      return json({ name: who.name, banned: who.banned, moderator: mod, ...(await be.call("board", { user_id: who.userId })) });
    }
    if (view === "admin") {
      const who = await moderator(be, request);
      return json({ ...(await be.call("admin_board", { user_id: who.userId })), threshold: threshold() });
    }
    if (view === "queue") {
      pickup(be, request);
      return json(await be.call("queue", { threshold: threshold() }));
    }
    throw new ApiError(404, "unknown view");
  } catch (err) { return fail(err); }
}

export async function POST(request) {
  try {
    const be = await backend(request);
    if (!be) return json({ error: "not configured" }, 503);
    let body;
    try { body = await request.json(); } catch { throw new ApiError(400, "bad request"); }
    if (!body || typeof body !== "object") throw new ApiError(400, "bad request");
    const action = body.action;

    if (action === "claim" || action === "progress") {
      pickup(be, request);
      const id = cleanId(body.id);
      const note = body.note == null ? undefined : cleanText(body.note, 300);
      if (action === "claim") return json(await be.call("claim", { id, note }));
      return json(await be.call("progress", { id, status: String(body.status), note, url: cleanUrl(body.url) }));
    }

    if (!sameOrigin(request)) throw new ApiError(403, "cross-site request refused");

    if (action === "submit") {
      const who = await account(be, request);
      const title = cleanText(body.title, 80, 3).replace(/\s+/g, " ");
      const text = cleanText(body.body, 1000);
      return json(await be.call("submit", { user_id: who.userId, title, body: text }));
    }
    if (action === "vote") {
      const who = await account(be, request);
      return json(await be.call("vote", { user_id: who.userId, id: cleanId(body.id), up: body.up !== false }));
    }
    if (action === "rename") {
      const who = await account(be, request);
      const name = cleanText(body.name, 40, 2).replace(/[<>]/g, "").replace(/\s+/g, " ");
      if (name.length < 2) throw new ApiError(400, "names are 2 to 40 characters");
      return json(await be.call("rename", { user_id: who.userId, name }));
    }
    if (action === "withdraw") {
      const who = await account(be, request);
      return json(await be.call("withdraw", { user_id: who.userId, id: cleanId(body.id) }));
    }
    if (action === "set") {
      const who = await moderator(be, request);
      const note = body.note == null ? undefined : cleanText(body.note, 300);
      return json(await be.call("admin_set", { user_id: who.userId, id: cleanId(body.id), status: String(body.status), note, url: cleanUrl(body.url) }));
    }
    if (action === "ban") {
      await moderator(be, request);
      const target = String(body.target || "");
      if (!/^[0-9a-f-]{36}$/i.test(target)) throw new ApiError(400, "bad account id");
      const reason = body.reason == null ? undefined : cleanText(body.reason, 200);
      return json(await be.call("admin_ban", { target, banned: body.banned !== false, reason }));
    }
    throw new ApiError(400, "unknown action");
  } catch (err) { return fail(err); }
}

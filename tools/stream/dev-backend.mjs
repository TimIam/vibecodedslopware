// Local development backend for /api/stream: PGlite with the Supabase shim and the real migrations,
// plus fixture accounts. Loaded by api/stream.js only when STREAM_DEV=pglite, off Vercel, on localhost.
//
//   STREAM_DEV=pglite npm run dev      then open http://localhost:3131/live/studio/
//
// Everything is in memory: restarting the dev server forgets channels, keys and streams.
import { makeDb } from "../storefront/pgdb.mjs";
import { sfuEnv, unwrap } from "../../lib/stream/core.js";
import { sfuClient } from "../../lib/stream/sfu.js";

export const DEV_USERS = {
  "dev.owner.fixture": { id: "00000000-0000-4000-8000-0000000000a1", label: "Owner (moderator)", role: "owner" },
  "dev.streamer.fixture": { id: "00000000-0000-4000-8000-0000000000b1", label: "Streamer", role: null },
  "dev.newbie.fixture": { id: "00000000-0000-4000-8000-0000000000b2", label: "New account", role: null },
};

export async function makeStreamDb() {
  const db = await makeDb();
  const raw = async (op, a = {}) => {
    const r = await db.as("service_role", { role: "service_role" }, (tx) => tx.query("select public.slop_stream($1, $2::jsonb) as v", [op, JSON.stringify(a)]));
    return r.rows[0].v;
  };
  return { db, raw, call: unwrap(raw) };
}

let ready = null;

export async function devBackend() {
  ready ??= (async () => {
    const s = await makeStreamDb();
    for (const u of Object.values(DEV_USERS)) await s.db.addUser({ id: u.id });
    // The streamer fixture is ready to go live; the new account shows the approval wait.
    await s.call("channel_save", { user_id: DEV_USERS["dev.streamer.fixture"].id, handle: "slopsmith", display_name: "Slopsmith", bio: "Fixture streamer.", auto_approve: true });
    return s;
  })();
  const s = await ready;
  return {
    mode: "dev",
    call: s.call,
    hashSecret: "dev-only-hash-secret",
    sfu: sfuEnv() ? sfuClient(sfuEnv()) : null,
    open: process.env.STREAM_OPEN_SIGNUP === "1",
    devUsers: Object.entries(DEV_USERS).map(([token, u]) => ({ token, label: u.label })),
    async getUser(token) {
      const u = DEV_USERS[token];
      return u ? { id: u.id, email_confirmed_at: "2026-01-01T00:00:00Z", is_anonymous: false } : null;
    },
    async roleOf(token) { return DEV_USERS[token]?.role ?? null; },
  };
}

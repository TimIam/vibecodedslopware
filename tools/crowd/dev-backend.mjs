// Local development backend for /api/crowd: PGlite with the Supabase shim and the real migrations,
// plus fixture accounts. Loaded by lib/crowd.js only when CROWD_DEV=pglite, off Vercel, on localhost.
//
//   CROWD_DEV=pglite node tools/dev.mjs      then open http://localhost:3131/crowd/
//
// Everything is in memory: restarting the dev server forgets every idea and vote.
import { makeDb } from "../storefront/pgdb.mjs";
import { unwrap } from "../../lib/stream/core.js";

export const DEV_USERS = {
  "dev.owner.fixture": { id: "00000000-0000-4000-8000-0000000000a1", label: "Tim (moderator)", name: "Tim", role: "owner" },
  "dev.fan.fixture": { id: "00000000-0000-4000-8000-0000000000c1", label: "A fan", name: "Brother Bear", role: null },
  "dev.troll.fixture": { id: "00000000-0000-4000-8000-0000000000c2", label: "A troll", name: "Troll Lord", role: null },
};
export const DEV_PICKUP_SECRET = "dev-pickup-secret-0123456789";

export async function makeCrowdDb() {
  const db = await makeDb();
  const raw = async (op, a = {}) => {
    const r = await db.as("service_role", { role: "service_role" }, (tx) => tx.query("select public.slop_crowd($1, $2::jsonb) as v", [op, JSON.stringify(a)]));
    return r.rows[0].v;
  };
  return { db, raw, call: unwrap(raw) };
}

let ready = null;

export async function devBackend() {
  ready ??= (async () => {
    const s = await makeCrowdDb();
    for (const u of Object.values(DEV_USERS)) {
      await s.db.addUser({ id: u.id });
      await s.call("hello", { user_id: u.id, name: u.name, email: `${u.name.split(" ")[0].toLowerCase()}@example.com` });
    }
    if (process.env.CROWD_DEV_SEED !== "0") {
      const fan = DEV_USERS["dev.fan.fixture"].id, owner = DEV_USERS["dev.owner.fixture"].id;
      const a = await s.call("submit", { user_id: fan, title: "A golf game where the ball is afraid of holes", body: "You have to coax it in. Gently." });
      await s.call("submit", { user_id: owner, title: "Idle game about a slop bucket filling up", body: "" });
      await s.call("vote", { user_id: owner, id: a.id, up: true });
    }
    return s;
  })();
  const s = await ready;
  return {
    mode: "dev",
    call: s.call,
    db: s.db,
    pickupSecret: DEV_PICKUP_SECRET,
    devUsers: Object.entries(DEV_USERS).map(([token, u]) => ({ token, label: u.label })),
    async getUser(token) {
      const u = DEV_USERS[token];
      return u ? { id: u.id, email: `${u.name.split(" ")[0].toLowerCase()}@example.com`, email_confirmed_at: "2026-01-01T00:00:00Z", is_anonymous: false, user_metadata: { full_name: u.name } } : null;
    },
    async roleOf(token) { return DEV_USERS[token]?.role ?? null; },
  };
}

// Local backend for /api/lincoln: PGlite with the real migrations, all in memory.
//   LINCOLN_DEV=1 PORT=3177 node tools/dev.mjs      then open http://localhost:3177/lincoln-test/
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { unwrap } from "../lib/stream/core.js";

const SQL = ["20261230000000_lincoln", "20261230120000_lincoln_ballots"].map((f) => fs.readFileSync(new URL(`../supabase/migrations/${f}.sql`, import.meta.url), "utf8")).join("\n");

export async function makeLincolnDb() {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role;");
  await db.exec(SQL);
  const raw = async (op, a = {}) => {
    const r = await db.query("select public.slop_lincoln_ballots($1, $2::jsonb) as v", [op, JSON.stringify(a)]);
    return r.rows[0].v;
  };
  return { db, raw, call: unwrap(raw) };
}

export function devBackend() {
  return (globalThis.__lincolnDev ??= makeLincolnDb().then((s) => ({ ...s, key: Buffer.from("dev-key-for-local-votes-only") })));
}

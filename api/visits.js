// GET /api/visits — how many visits each page had over the last 30 days, for the home page's cards and its
// "Popular" sort: {"days":30,"visits":{"/bear-run/":89,...}}.
//
// The counts are the site's own (track.js, api/track.js): one per visitor per page per day. Totals only, and
// only for pages; the report it reads also holds sales, which must never leave here. The CDN keeps each
// answer for an hour, so the database sees about one call an hour. On any failure it answers 503 and the
// home page leaves the numbers out.
import { serviceDb, storefrontEnv } from "../lib/storefront/db.js";

const DAYS = 30;
const PRIVATE = new Set(["/", "/mockups/"]);

export async function GET(request, { env = process.env, fetchImpl = fetch, now = new Date() } = {}) {
  try {
    const db = serviceDb(storefrontEnv(env), fetchImpl);
    const day = (ago) => new Date(now.getTime() - ago * 864e5).toISOString().slice(0, 10);
    const [rows, pages] = await Promise.all([
      db.rpc("report", { p_from: day(DAYS - 1), p_to: day(0) }),
      db.select("listings", "select=id,external_id&platform=eq.site&kind=eq.site_page&active=is.true"),
    ]);
    const path = new Map(pages.map((p) => [p.id, p.external_id]));
    const visits = {};
    for (const r of rows) {
      const p = r.metric === "page_view" && path.get(r.listing_id);
      if (p && !PRIVATE.has(p)) visits[p] = Number(r.value);
    }
    return Response.json({ days: DAYS, visits }, {
      headers: { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (err) {
    console.error("visits: not read", err?.status ?? err?.name);
    return Response.json({ error: "visit counts are unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}

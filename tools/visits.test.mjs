// node --test tools/visits.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "../api/visits.js";

const env = { STOREFRONT_SUPABASE_URL: "https://abc.supabase.co", STOREFRONT_SUPABASE_PUBLISHABLE_KEY: "pk", STOREFRONT_SUPABASE_SECRET_KEY: "sb_secret_x" };
const req = new Request("https://vibecodedslopware.com/api/visits");
const now = new Date("2026-12-25T12:00:00Z");

test("page visits only: no sales, downloads, home page or mockups", async () => {
  let asked;
  const fetchImpl = async (url, init) => {
    if (url.includes("/rpc/report")) {
      asked = JSON.parse(init.body);
      return Response.json([
        { listing_id: "a", metric: "page_view", value: "12" }, { listing_id: "a", metric: "site_download", value: 99 },
        { listing_id: "h", metric: "page_view", value: 500 }, { listing_id: "m", metric: "page_view", value: 3 },
        { listing_id: "steam", metric: "revenue_gross", value: 1234 },
      ]);
    }
    return Response.json([{ id: "a", external_id: "/bear-run/" }, { id: "h", external_id: "/" }, { id: "m", external_id: "/mockups/" }]);
  };
  const res = await GET(req, { env, fetchImpl, now });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { days: 30, visits: { "/bear-run/": 12 } });
  assert.deepEqual(asked, { p_from: "2026-11-26", p_to: "2026-12-25" });
  assert.match(res.headers.get("cache-control"), /s-maxage=3600/);
});

test("no key, or a database error: 503, not cached, no detail", async () => {
  for (const o of [{ env: {} }, { env, fetchImpl: async () => Response.json({ message: "secret detail" }, { status: 500 }) }]) {
    const res = await GET(req, { now, ...o });
    assert.equal(res.status, 503);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.doesNotMatch(await res.text(), /secret detail/);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { firstPaidWebCustomers, mycologySummary } from "../lib/storefront/mycology.js";
import { steam } from "../lib/storefront/adapters.js";

const stamp = (s) => Date.parse(s) / 1000;
const beforeLocalMidnight = stamp("2026-12-19T06:59:59Z");
const afterLocalMidnight = stamp("2026-12-19T07:00:00Z");
const prices = new Set(["price_MYCO"]);
const invoice = (customer, paid_at, extra) => ({
  id: "in_" + customer, livemode: true, status: "paid", amount_paid: 499,
  billing_reason: "subscription_create", customer, status_transitions: { paid_at },
  lines: { has_more: false, data: [{ pricing: { price_details: { price: "price_MYCO" } } }] },
  ...extra,
});

test("first positive Mycology web payments, not renewals, trial invoices, or unrelated purchases", () => {
  const rows = [
    invoice("early", beforeLocalMidnight),
    invoice("early", afterLocalMidnight, { billing_reason: "subscription_cycle" }),
    invoice("formerly-trial", beforeLocalMidnight, { amount_paid: 0 }),
    invoice("formerly-trial", afterLocalMidnight, { billing_reason: "subscription_cycle" }),
    invoice("new", afterLocalMidnight),
    invoice("out-of-band", afterLocalMidnight, { paid_out_of_band: true }),
    invoice("gift", afterLocalMidnight, { billing_reason: "manual" }),
    invoice("other", afterLocalMidnight, { lines: { has_more: false, data: [{ price: { id: "price_OTHER" } }] } }),
  ];
  assert.equal(firstPaidWebCustomers(rows, prices, "2026-12-19", "2026-12-19"), 2);
  assert.equal(firstPaidWebCustomers(rows, prices, "2026-12-18", "2026-12-18"), 1);
});

test("missing Stripe credentials and incomplete financial history never produce zero", async () => {
  const env = { MYCOLOGY_STRIPE_REPORTING_KEY: "rk_live_fixture", MYCOLOGY_STRIPE_PRICE_IDS: "price_MYCO" };
  const range = { from: "2026-12-19", to: "2026-12-19", now: new Date("2026-12-20T09:00:00Z") };
  assert.equal((await mycologySummary({ ...range, env: {} })).state, "pending");
  const result = (body) => async () => Response.json(body);
  assert.equal((await mycologySummary({ ...range, env, maxPages: 1, fetchImpl: result({ data: [invoice("new", afterLocalMidnight)], has_more: true }) })).state, "pending");
  assert.equal((await mycologySummary({ ...range, env, fetchImpl: result({ data: [invoice("new", afterLocalMidnight, { livemode: false })], has_more: false }) })).state, "pending");
  assert.equal((await mycologySummary({ ...range, env, fetchImpl: result({ data: [], has_more: false }) })).value, 0);
});

test("Stripe walks all pages before counting, returning aggregates only", async () => {
  const fetchImpl = async (url, options) => {
    assert.equal(url.origin, "https://api.stripe.com");
    assert.equal(options.redirect, "error");
    if (!url.searchParams.has("starting_after")) return Response.json({ data: [invoice("old", afterLocalMidnight), invoice("new", afterLocalMidnight)], has_more: true });
    assert.equal(url.searchParams.get("starting_after"), "in_new");
    return Response.json({ data: [invoice("old", beforeLocalMidnight)], has_more: false });
  };
  const output = await mycologySummary({ env: { MYCOLOGY_STRIPE_REPORTING_KEY: "rk_live_fixture", MYCOLOGY_STRIPE_PRICE_IDS: "price_MYCO" },
    from: "2026-12-19", to: "2026-12-19", now: new Date("2026-12-20T09:00:00Z"), fetchImpl });
  assert.equal(output.state, "value");
  assert.equal(output.value, 1);
  assert.deepEqual(Object.keys(output).sort(), ["asOf", "from", "reason", "source", "state", "to", "value"]);
});

test("Steam attributes verified DLC package separately and does not count free claims as paid units", async () => {
  const listings = ["5629950", "5866470"].map((id) => ({ platform: "steam", kind: "steam_app", id }));
  const fetchImpl = async (url) => {
    const u = new URL(url);
    if (u.pathname.includes("GetChangedDatesForPartner")) return Response.json({ response: { dates: ["20261219"], result_highwatermark: 1 } });
    if (u.searchParams.get("highwatermark_id") === "1") return Response.json({ response: { max_id: 1, results: [] } });
    const shared = { primary_appid: 5629950, appid: 5629950, line_item_type: "Package", package_sale_type: "Steam" };
    return Response.json({ response: { max_id: 1, results: [
      { ...shared, packageid: 1940162, sale_price: 0, gross_units_sold: 100 },
      { ...shared, packageid: 2016194, sale_price: 299, gross_units_sold: 4, gross_units_returned: 1 },
    ] } });
  };
  const out = await steam({ env: { STEAM_FINANCIAL_API_KEY: "fixture", STEAM_FINANCIAL_SYNC_ENABLED: "1" }, fetchImpl, listings, now: new Date("2026-12-20T21:00:00Z") });
  assert.equal(out.rows.find((r) => r.external_id === "5629950" && r.metric === "sales_units").value, 0);
  assert.equal(out.rows.find((r) => r.external_id === "5866470" && r.metric === "sales_units").value, 4);
});

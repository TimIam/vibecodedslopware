// Deliberately separate from BMC and storefront sync. Only the owner-only admin
// endpoint calls this with a restricted Stripe read key and a Mycology price allowlist.
const date = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver", year: "numeric", month: "2-digit", day: "2-digit" });
const mountainDay = (ms) => date.format(new Date(ms));
const unavailable = (state, reason) => ({ state, reason, source: "Stripe web", asOf: null });

export function firstPaidWebCustomers(invoices, allowed, from, to) {
  const first = new Map();
  for (const inv of invoices) {
    if (inv.livemode !== true) throw new Error("Not a live Stripe account.");
    if (inv.status !== "paid" || !Number.isFinite(inv.amount_paid) || inv.amount_paid <= 0 || inv.paid_out_of_band === true) continue;
    // Subscription cycles can be the first positive payment after a previously
    // offered trial or a full first-invoice discount. Exclude adjustments.
    if (!["subscription_create", "subscription_cycle"].includes(inv.billing_reason)) continue;
    if (!Array.isArray(inv.lines?.data) || inv.lines.has_more !== false) throw new Error("Incomplete Stripe invoice lines.");
    const matched = inv.lines.data.some((line) => allowed.has(line.pricing?.price_details?.price ?? line.price?.id) &&
      (line.parent?.subscription_item_details?.proration ?? line.proration) !== true);
    if (!matched) continue;
    const ts = inv.status_transitions?.paid_at;
    if (typeof inv.customer !== "string" || !Number.isSafeInteger(ts) || ts <= 0) throw new Error("Incomplete Stripe payment metadata.");
    if (!first.has(inv.customer) || ts < first.get(inv.customer)) first.set(inv.customer, ts);
  }
  return [...first.values()].filter((value) => {
    const day = mountainDay(value * 1000);
    return from <= day && day <= to;
  }).length;
}

export async function mycologySummary({ env = process.env, fetchImpl = fetch, from, to, now = new Date(), maxPages = 8 }) {
  const key = env.MYCOLOGY_STRIPE_REPORTING_KEY ?? "";
  const prices = new Set((env.MYCOLOGY_STRIPE_PRICE_IDS ?? "").split(",").map((v) => v.trim()).filter(Boolean));
  if (!key.startsWith("rk_live_") || !prices.size || [...prices].some((v) => !/^price_[A-Za-z0-9]+$/.test(v))) {
    return unavailable("pending", "Stripe reporting is not connected. A dedicated read-only live key and the Mycology subscription price list are required.");
  }
  const today = mountainDay(now.getTime());
  if (from > today) return unavailable("pending", "The selected dates are in the future.");
  const invoices = [];
  let cursor;
  const signal = AbortSignal.timeout(8_000);
  try {
    // Scan from the beginning of the applicable account history to distinguish
    // renewals and returning customers. If the budget is exceeded, never show a
    // partial record set as a verified total or zero.
    for (let page = 0; page < maxPages; page++) {
      const url = new URL("https://api.stripe.com/v1/invoices");
      url.search = new URLSearchParams({ status: "paid", limit: "100", ...(cursor ? { starting_after: cursor } : {}) });
      const r = await fetchImpl(url, { headers: { Authorization: `Bearer ${key}` }, redirect: "error", signal, cache: "no-store" });
      if (!r.ok) return unavailable("pending", "Stripe rejected the read or was unavailable.");
      const result = await r.json();
      if (!Array.isArray(result.data) || typeof result.has_more !== "boolean") throw new Error("Invalid Stripe invoice page.");
      invoices.push(...result.data);
      if (!result.has_more) {
        const value = firstPaidWebCustomers(invoices, prices, from, to);
        return { state: to >= today ? "partial" : "value", value, source: "Stripe web", asOf: now.toISOString(), from, to,
          reason: to >= today ? "Includes today in Mountain Time; the day is not complete." : "Deduplicated by Stripe customer. Not a count of native subscriptions or active entitlements." };
      }
      const next = result.data.at(-1)?.id;
      if (typeof next !== "string" || cursor === next) throw new Error("Incomplete Stripe invoice pagination.");
      cursor = next;
    }
  } catch {
    // Return safe, generic status only. Never log or send provider payloads,
    // request errors, inferred identities or credentials to the client.
    return unavailable("pending", "Stripe payment history could not be verified.");
  }
  return unavailable("pending", "Stripe history exceeds the verification limit; no total shown.");
}

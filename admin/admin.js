// Private storefront dashboard. Signs in with Supabase Auth (email one-time code, no sign-ups),
// keeps the session in sessionStorage only, and asks /api/admin for everything; the server checks
// membership and the database applies RLS. Nothing here is trusted for access: it only decides
// which screen to show. All data is rendered with textContent, never as HTML.
//
// Layout: one screen, no page scroll. Totals on top, one paged table of games (tabs pick the
// columns), a side column with top games, source health and recent runs, and a drawer with every
// number for one game. Rarely used things (import, level editor, legend) live in the Tools menu.

const $ = (id) => document.getElementById(id);
const KEY = "storefront-session";
let config = null;
let data = null;
const view = { tab: "traffic", sort: null, dir: -1, page: 0, query: "", hideEmpty: true, selected: null };

const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) n.append(k);
  return n;
};

// ---------------------------------------------------------------------------------------------
// Session
const session = {
  get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  set(s) { sessionStorage.setItem(KEY, JSON.stringify(s)); },
  clear() { sessionStorage.removeItem(KEY); },
};

async function auth(path, body, token) {
  const headers = { apikey: config.publishableKey, "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${config.supabaseUrl}/auth/v1/${path}`, { method: "POST", headers, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || `sign-in failed (${res.status})`);
  return data;
}

const store = (d) => session.set({ access: d.access_token, refresh: d.refresh_token, expires: Date.now() + (d.expires_in ?? 3600) * 1000 });

async function token() {
  const s = session.get();
  if (!s) return null;
  if (config.mode === "dev") return s.access;
  if (Date.now() < s.expires - 60_000) return s.access;
  try { store(await auth("token?grant_type=refresh_token", { refresh_token: s.refresh })); return session.get().access; }
  catch { session.clear(); return null; }
}

// Magic-link sign-in lands with tokens in the fragment; take them and clean the address bar.
function takeFragment() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get("access_token")) {
    store({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: Number(p.get("expires_in")) });
  }
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
}

// ---------------------------------------------------------------------------------------------
async function api(method, query = "", body) {
  const t = await token();
  if (!t) throw Object.assign(new Error("sign in required"), { status: 401 });
  const res = await fetch(`/api/admin${query}`, {
    method, headers: { authorization: `Bearer ${t}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined, cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
  return data;
}

function showSignIn(message = "") {
  $("app").hidden = true; $("who").hidden = true; $("window").hidden = true; $("signin").hidden = false;
  $("drawer").hidden = true; $("status").textContent = "";
  $("signin-msg").textContent = message;
  const dev = config.mode === "dev";
  $("email-form").hidden = dev; $("dev-users").hidden = !dev;
}

async function load() {
  const status = $("status");
  status.textContent = "Loading…";
  try {
    const d = await api("GET", `?from=${$("from").value}&to=${$("to").value}`);
    render(d);
    status.textContent = `Updated ${new Date(d.generatedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
    status.title = new Date(d.generatedAt).toLocaleString();
  } catch (err) {
    if (err.status === 401) { session.clear(); return showSignIn("Please sign in."); }
    if (err.status === 403) { return showSignIn("This account is signed in but is not on the storefront member list."); }
    status.textContent = `Could not load: ${err.message}`;
  }
}

// ---------------------------------------------------------------------------------------------
// Formatting
const fmt = (n) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 });
const money = (a) => { try { return Number(a.value).toLocaleString(undefined, { style: "currency", currency: a.currency }); } catch { return `${a.currency} ${fmt(a.value)}`; } };
const REV = { revenue_gross: "gross", revenue_net: "net", earnings: "earnings" };
const when = (t) => (t ? new Date(t).toLocaleString() : "never");
function ago(t) {
  if (!t) return "never";
  const s = (Date.now() - new Date(t)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
const isNumber = (c) => c && (c.state === "value" || c.state === "partial");
const why = (c) => [c.reason, c.source && `source: ${c.source}`, c.refreshedAt && `refreshed ${when(c.refreshedAt)}`].filter(Boolean).join(" · ");
const tagText = (c) => { const t = c.basis === "cumulative" ? `lifetime as of ${c.asOf}` : "in window"; return c.state === "partial" ? `${t} · partial` : t; };

// The table's tabs. Each shows only the columns that make sense together, so rows are not a wall of n/a.
const TABS = [
  { key: "traffic", label: "Site traffic", cols: ["page_view", "site_download", "outbound_click"] },
  { key: "stores", label: "Stores", cols: ["sales_units", "refund_units", "free_claims", "store_downloads", "key_activations", "revenue"] },
  { key: "support", label: "Supporters", cols: ["supporters", "members_new", "revenue"] },
];
const KPIS = [
  { key: "page_view", color: "--c1" }, { key: "site_download", color: "--c2" }, { key: "outbound_click", color: "--c3" },
  { key: "sales_units", color: "--c4" }, { key: "store_downloads", color: "--c6" }, { key: "supporters", color: "--c7" },
  { key: "revenue", color: "--c5" },
];
const SYNCABLE = ["itch", "curseforge", "github", "bmc", "steam"];

// A compact table cell: the number, a "lifetime" pill for running totals, an amber dot when partial.
function cellNode(c) {
  const td = el("td");
  if (!c) return td;
  const w = why(c); if (w) td.title = w;
  if (c.state === "unavailable") { td.append(el("span", { class: "na", text: "n/a" })); return td; }
  if (c.state === "pending") { td.append(el("span", { class: "unknown", text: "unknown" })); return td; }
  const life = c.basis === "cumulative" ? " life" : "";
  if (c.amounts) {
    // One amount in the cell; the rest are counted here and listed on hover and in the drawer.
    const all = c.amounts.map((a) => `${money(a)} ${REV[a.metric] ?? a.metric}`);
    td.append(el("span", { class: (all.length ? "" : "zero") + life, text: all[0] ?? (c.zero ? "0" : "unknown") }));
    if (all.length > 1) td.append(el("span", { class: "more", text: `+${all.length - 1}` }));
    td.title = [...all, `${tagText(c)}${w ? ` — ${w}` : ""}`].join("\n");
  } else {
    td.append(el("span", { class: (Number(c.value) === 0 ? "zero" : "") + life, text: fmt(c.value) }));
    td.title = `${tagText(c)}${w ? ` — ${w}` : ""}`;
  }
  if (c.state === "partial") td.append(el("span", { class: "dot partial" }));
  return td;
}

const sortValue = (c) => {
  if (!c || c.state === "unavailable") return -2;
  if (c.state === "pending") return -1;
  if (c.amounts) return c.amounts.reduce((s, a) => s + Number(a.value), 0); // ordering only, never shown
  return Number(c.value);
};
const hasActivity = (c) => isNumber(c) && (c.amounts ? c.amounts.some((a) => Number(a.value) !== 0) : Number(c.value) !== 0);

// ---------------------------------------------------------------------------------------------
// Rendering
function render(d) {
  data = d;
  $("signin").hidden = true; $("app").hidden = false; $("who").hidden = false; $("window").hidden = false;
  $("who-role").replaceChildren(el("b", { text: d.role }));
  const banner = $("banner");
  banner.hidden = !(config.mode === "dev" || d.fixture);
  banner.textContent = "Local development: every number here is fixture data, not real sales.";
  renderKpis(); renderTabs(); renderTable(); renderTop(); renderSources(); renderRuns();
  if (view.selected) openDrawer(view.selected);
}

function renderKpis() {
  const root = $("kpis");
  root.replaceChildren();
  const cols = Object.fromEntries(data.columns.map((c) => [c.key, c]));
  for (const k of KPIS) {
    const col = cols[k.key];
    if (!col) continue;
    let win = 0, life = 0, hasWin = false, hasLife = false, partial = false, listings = 0;
    const sums = new Map(); // "basis|metric|currency" -> sum; currencies and metrics are never mixed
    for (const g of data.games) for (const p of g.platforms) {
      const c = p.cells[k.key];
      if (!isNumber(c)) continue;
      listings++;
      if (c.state === "partial") partial = true;
      if (c.amounts) {
        for (const a of c.amounts) {
          const key = `${a.basis ?? c.basis}|${a.metric}|${a.currency}`;
          sums.set(key, (sums.get(key) ?? 0) + Number(a.value));
        }
      } else if (c.basis === "cumulative") { life += Number(c.value); hasLife = true; }
      else { win += Number(c.value); hasWin = true; }
    }
    const tile = el("div", { class: "kpi", title: col.note ?? "" });
    tile.style.setProperty("--k", `var(${k.color})`);
    tile.append(el("div", { class: "label", text: col.label }));
    if (k.key === "revenue") {
      const lines = [...sums.entries()].sort((a, b) => b[1] - a[1]).map(([key, v]) => {
        const [basis, metric, currency] = key.split("|");
        return { text: `${money_(currency, v)} ${REV[metric] ?? metric}`, life: basis === "cumulative" };
      });
      const val = el("div", { class: `value multi${lines.length ? "" : " none"}` });
      if (!lines.length) val.textContent = "—";
      for (const l of lines.slice(0, 2)) val.append(el("div", { class: l.life ? "life" : "", text: l.text }));
      tile.append(val);
      if (lines.length > 2) { tile.append(el("div", { class: "sub", text: `+${lines.length - 2} more` })); tile.title = lines.map((l) => l.text + (l.life ? " (lifetime)" : "")).join("\n"); }
    } else {
      const main = hasWin ? fmt(win) : hasLife ? fmt(life) : "—";
      tile.append(el("div", { class: `value${hasWin || hasLife ? "" : " none"}`, text: main }));
      const sub = el("div", { class: "sub" });
      if (hasWin && hasLife) sub.append("window · ", el("b", { text: `+${fmt(life)}` }), " lifetime");
      else if (hasLife) sub.textContent = "lifetime, all stores";
      else if (hasWin) sub.textContent = `in window${partial ? " · partial" : ""}`;
      else sub.textContent = "no data yet";
      tile.append(sub);
    }
    root.append(tile);
  }
}
function money_(currency, value) { return money({ currency, value }); }

function tabColumns(tab) {
  const have = new Set(data.columns.map((c) => c.key));
  return TABS.find((t) => t.key === tab).cols.filter((k) => have.has(k)).map((k) => data.columns.find((c) => c.key === k));
}

// One row per game and platform, but only platforms where at least one of the tab's columns exists.
function tabRows(tab) {
  const cols = tabColumns(tab);
  const rows = [];
  for (const g of data.games) for (const p of g.platforms) {
    if (!cols.some((c) => p.cells[c.key] && p.cells[c.key].state !== "unavailable")) continue;
    rows.push({ g, p, active: cols.some((c) => hasActivity(p.cells[c.key])) });
  }
  return rows;
}

function renderTabs() {
  const root = $("tabs");
  root.replaceChildren();
  for (const t of TABS) {
    const n = tabRows(t.key).filter((r) => r.active).length;
    const b = el("button", { type: "button", class: "tab", role: "tab", "aria-selected": String(view.tab === t.key) }, t.label, el("span", { class: "n", text: String(n) }));
    b.addEventListener("click", () => { view.tab = t.key; view.sort = null; view.page = 0; renderTabs(); renderTable(); });
    root.append(b);
  }
}

function rowsPerPage() {
  const wrap = $("table-wrap");
  const head = $("games").tHead?.offsetHeight || 34;
  return Math.max(3, Math.floor((wrap.clientHeight - head - 2) / 36));
}

function renderTable() {
  if (!data) return;
  const cols = tabColumns(view.tab);
  const sortKey = view.sort ?? cols[0]?.key;
  const q = view.query.trim().toLowerCase();
  let rows = tabRows(view.tab);
  if (view.hideEmpty) rows = rows.filter((r) => r.active);
  if (q) rows = rows.filter((r) => r.g.title.toLowerCase().includes(q) || r.p.label.toLowerCase().includes(q));
  rows.sort((a, b) => view.dir * (sortValue(a.p.cells[sortKey]) - sortValue(b.p.cells[sortKey])) || a.g.title.localeCompare(b.g.title));

  const table = $("games");
  const th = (text, key, note) => {
    const h = el("th", { text: text + (key === sortKey ? (view.dir < 0 ? " ↓" : " ↑") : "") });
    if (note) h.title = note;
    h.className = `c-${key}${key === sortKey ? " sorted" : ""}`;
    h.addEventListener("click", () => {
      if (view.sort === key || (!view.sort && key === sortKey)) view.dir = -view.dir; else { view.sort = key; view.dir = key === "title" ? 1 : -1; }
      view.sort = key; view.page = 0; renderTable();
    });
    return h;
  };
  table.classList.toggle("many", cols.length > 4);
  table.tHead.replaceChildren(el("tr", {}, th("Game", "title"), ...cols.map((c) => th(c.label, c.key, c.note))));
  if (sortKey === "title") rows.sort((a, b) => view.dir * a.g.title.localeCompare(b.g.title));

  const per = rowsPerPage();
  const pages = Math.max(1, Math.ceil(rows.length / per));
  view.page = Math.min(view.page, pages - 1);
  const slice = rows.slice(view.page * per, view.page * per + per);
  const body = table.tBodies[0];
  body.replaceChildren();
  for (const r of slice) {
    const name = el("td", {}, el("div", { class: "gname" }, el("span", { class: `chip p-${r.p.platform ?? "other"}`, text: shortPlatform(r.p) }), el("span", { class: "t", text: r.g.title })));
    name.title = `${r.g.title} · ${r.p.label}`;
    const tr = el("tr", {}, name, ...cols.map((c) => cellNode(r.p.cells[c.key])));
    if (view.selected === r.g.title) tr.classList.add("selected");
    tr.addEventListener("click", () => openDrawer(r.g.title));
    body.append(tr);
  }
  const empty = $("games-empty");
  empty.hidden = rows.length > 0;
  empty.textContent = view.hideEmpty && !q ? "Nothing with numbers in this window. Untick \"Hide empty rows\" to see every listing." : "No games match.";
  $("page-info").textContent = rows.length ? `${view.page * per + 1}–${view.page * per + slice.length} of ${rows.length}` : "0 rows";
  $("prev").disabled = view.page === 0;
  $("next").disabled = view.page >= pages - 1;
}

const shortPlatform = (p) => ({ site: "site", curseforge: "CurseForge", github: "GitHub", bmc: "BMC", epic: "Epic", itch: "itch", steam: "Steam" })[p.platform] ?? p.label;

function renderTop() {
  const root = $("top");
  root.replaceChildren();
  const rows = [];
  for (const g of data.games) for (const p of g.platforms) {
    const c = p.cells.page_view;
    if (isNumber(c) && Number(c.value) > 0) rows.push({ g, v: Number(c.value) });
  }
  rows.sort((a, b) => b.v - a.v);
  if (!rows.length) { root.append(el("li", { class: "none", text: "No site visits in this window yet." })); return; }
  const max = rows[0].v;
  for (const r of rows.slice(0, 6)) {
    const fill = el("div", { class: "fill" });
    fill.style.width = `${Math.max(3, (r.v / max) * 100)}%`;
    const li = el("li", {}, el("span", { class: "name", text: r.g.title }), el("span", { class: "num", text: fmt(r.v) }), el("div", { class: "track" }, fill));
    li.addEventListener("click", () => openDrawer(r.g.title));
    root.append(li);
  }
}

function renderSources() {
  const root = $("sources");
  root.replaceChildren();
  const canSync = data.role === "owner" && config.mode !== "dev";
  for (const s of data.sources) {
    let led = "", text, title;
    if (s.source === "first_party") {
      led = s.trackingSince ? "ok" : ""; text = s.trackingSince ? `since ${s.trackingSince}` : "not live"; title = s.trackingSince ? `Counting since ${s.trackingSince}` : "Not live yet";
    } else {
      const failing = s.lastAttemptAt && (!s.lastSuccessAt || new Date(s.lastAttemptAt) > new Date(s.lastSuccessAt));
      led = s.lastError ? "bad" : failing ? "warn" : s.lastSuccessAt ? "ok" : "";
      text = ago(s.lastSuccessAt);
      title = [`Last success: ${when(s.lastSuccessAt)}`, `Last attempt: ${when(s.lastAttemptAt)}`, s.coveredTo && `Covered through ${s.coveredTo}`, s.lastError && `Error: ${s.lastError}`].filter(Boolean).join("\n");
    }
    const label = s.docs ? el("a", { href: s.docs, rel: "noreferrer noopener", target: "_blank", text: s.label, title: "API docs" }) : s.label;
    const li = el("li", { title }, el("span", { class: `led ${led}` }), el("span", { class: "lbl" }, label), el("span", { class: "when", text }));
    const src = s.source;
    if (canSync && SYNCABLE.includes(src) && (src !== "steam" || data.steamSyncEnabled)) {
      const b = el("button", { type: "button", class: "sync", title: `Refresh ${s.label} now`, "aria-label": `Refresh ${s.label}`, text: "↻" });
      b.addEventListener("click", async () => {
        b.disabled = true;
        try { const r = await api("POST", "", { action: "sync", source: src }); $("status").textContent = `${s.label}: ${r.ok ? `ok, ${r.rows} rows` : r.error}`; }
        catch (err) { $("status").textContent = `${s.label}: ${err.data?.error ?? err.message}`; }
        b.disabled = false; load();
      });
      li.append(b);
    } else li.append(el("span"));
    root.append(li);
  }
}

function renderRuns() {
  const root = $("runs");
  root.replaceChildren();
  const items = [
    ...data.runs.map((r) => ({ at: r.started_at, source: r.source, status: r.status, rows: r.rows_written, message: r.message ?? "" })),
    ...data.imports.map((i) => ({ at: i.imported_at, source: i.source, status: "imported", rows: i.row_count, message: i.filename ?? "" })),
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!items.length) { root.append(el("li", { class: "muted", text: "Nothing yet." })); return; }
  for (const r of items.slice(0, 20)) {
    const cls = ["success", "imported", "error", "failed"].includes(r.status) ? r.status : "other";
    root.append(el("li", { title: `${when(r.at)}\n${r.rows} rows\n${r.message}` },
      el("span", { class: `badge ${cls}`, text: r.status }),
      el("span", { class: "src", text: r.source }),
      el("span", { class: "when", text: ago(r.at) }),
      el("span", { class: "msg", text: `${r.rows} rows${r.message ? ` · ${r.message}` : ""}` })));
  }
}

// Every number for one game, all platforms, with the reason behind each.
function openDrawer(title) {
  const g = data?.games.find((x) => x.title === title);
  if (!g) { closeDrawer(); return; }
  view.selected = title;
  $("drawer-title").textContent = g.title;
  const body = $("drawer-body");
  body.replaceChildren();
  for (const p of g.platforms) {
    const ids = p.listings.map((l) => l.external_id);
    const head = el("div", { class: "plat-head" }, el("span", { class: `chip p-${p.platform ?? "other"}`, text: p.label }), el("span", { class: "ids", text: ids.length === 1 ? ids[0] : `${ids.length} listings` }));
    const dl = el("dl");
    const na = [];
    for (const col of data.columns) {
      const c = p.cells[col.key];
      if (!c || c.state === "unavailable") { na.push(col.label); continue; }
      const dd = el("dd");
      if (c.state === "pending") dd.append(el("span", { class: "unknown", text: "unknown" }), el("span", { class: "why", text: c.reason ?? "" }));
      else {
        if (c.amounts) {
          if (!c.amounts.length) dd.append(el("div", { text: c.zero ? "0 (all currencies)" : "unknown" }));
          for (const a of c.amounts) dd.append(el("div", { text: `${money(a)} ${REV[a.metric] ?? a.metric}` }));
        } else dd.append(el("div", { text: fmt(c.value) }));
        dd.append(el("span", { class: `why${c.state === "partial" ? " partial" : ""}`, text: tagText(c) }));
      }
      dd.title = why(c);
      dl.append(el("dt", { text: col.label, title: col.note ?? "" }), dd);
    }
    const box = el("section", { class: "plat" }, head, dl);
    if (na.length) box.append(el("details", {}, el("summary", { text: `n/a here: ${na.length} column${na.length === 1 ? "" : "s"}` }), el("div", { text: na.join(", ") })));
    if (ids.length > 1) box.append(el("details", {}, el("summary", { text: `Listing ids (${ids.length})` }), el("div", { text: ids.join("\n") })));
    body.append(box);
  }
  $("drawer").hidden = false;
  renderTable();
}
function closeDrawer() { view.selected = null; $("drawer").hidden = true; renderTable(); }

// ---------------------------------------------------------------------------------------------
function setPreset(days) {
  const to = new Date();
  const from = new Date(); from.setUTCDate(from.getUTCDate() - (days - 1));
  $("to").value = to.toISOString().slice(0, 10); $("from").value = from.toISOString().slice(0, 10);
}

async function start() {
  config = await fetch("/api/admin?view=config", { cache: "no-store" }).then((r) => r.json()).catch(() => ({ mode: "unconfigured" }));
  if (config.mode === "unconfigured") { $("signin").hidden = false; $("email-form").hidden = true; $("signin-msg").textContent = "The dashboard is not configured on this server."; return; }
  takeFragment();
  // The level editor reads this page's session from sessionStorage, which is per site: from the
  // admin. subdomain, send people to the main site's admin page to sign in there.
  if (location.hostname.startsWith("admin.")) {
    const apex = `https://${location.hostname.slice(6)}/admin/`;
    $("level-links").replaceChildren(el("a", { class: "menu-item", href: apex, text: "Open the main site's admin page" }));
    $("level-note").textContent = `The game is on another address, so the editor needs the sign-in at ${apex}. Sign in there and use its level editor links.`;
  }

  setPreset(30);

  for (const u of config.users ?? []) {
    const b = el("button", { type: "button", class: "btn", text: u.label });
    b.addEventListener("click", () => { session.set({ access: u.token }); load(); });
    $("dev-users").append(b);
  }

  $("email-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = $("email").value.trim();
    // create_user: false — this page never creates accounts. redirect_to brings a magic link back
    // here instead of the shared project's Site URL (it must be on Auth's redirect allow list).
    const back = encodeURIComponent(location.origin + location.pathname);
    try { await auth(`otp?redirect_to=${back}`, { email, create_user: false, data: {} }); } catch { /* same message either way */ }
    $("signin-msg").textContent = "If this address has access, a sign-in email is on its way. Enter the code, or open the link in this browser.";
    $("code-form").hidden = false;
  });
  $("code-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { store(await auth("verify", { type: "email", email: $("email").value.trim(), token: $("code").value.trim() })); load(); }
    catch { $("signin-msg").textContent = "That code did not work. Request a new one."; }
  });
  $("sign-out").addEventListener("click", async () => {
    const t = config.mode === "supabase" ? await token() : null;
    if (t) await auth("logout", {}, t).catch(() => {});
    session.clear(); showSignIn("Signed out.");
  });

  // Date range: presets load at once; Custom shows the two date fields and a Show button.
  $("preset").addEventListener("change", () => {
    const v = $("preset").value;
    $("custom-range").hidden = v !== "custom";
    if (v !== "custom") { setPreset(Number(v)); load(); }
  });
  $("window").addEventListener("submit", (e) => { e.preventDefault(); load(); });

  $("search").addEventListener("input", () => { view.query = $("search").value; view.page = 0; renderTable(); });
  $("active-only").addEventListener("change", () => { view.hideEmpty = $("active-only").checked; view.page = 0; renderTable(); });
  $("prev").addEventListener("click", () => { view.page--; renderTable(); });
  $("next").addEventListener("click", () => { view.page++; renderTable(); });
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(renderTable, 80); });

  $("drawer-close").addEventListener("click", closeDrawer);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("drawer").hidden && !document.querySelector("dialog[open]")) closeDrawer(); });

  // Tools menu: close it when clicking elsewhere.
  addEventListener("click", (e) => { const m = $("tools-menu"); if (m.open && !m.contains(e.target)) m.open = false; });
  $("open-help").addEventListener("click", () => { $("tools-menu").open = false; $("help-dialog").showModal(); });
  $("help-close").addEventListener("click", () => $("help-dialog").close());
  $("open-import").addEventListener("click", () => { $("tools-menu").open = false; $("import-result").hidden = true; $("import-dialog").showModal(); });
  $("import-close").addEventListener("click", () => $("import-dialog").close());
  $("import-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const file = $("import-file").files[0];
    if (!file) return;
    const out = $("import-result");
    out.hidden = false;
    if (file.size > 2_000_000) { out.textContent = "File is larger than 2 MB."; return; }
    out.textContent = "Importing…";
    $("import-submit").disabled = true;
    try { const r = await api("POST", "", { action: "import", source: $("import-source").value, filename: file.name, csv: await file.text() }); out.textContent = r.status === "duplicate" ? "This exact file was already imported; nothing changed." : `Imported ${r.rows} rows.`; load(); }
    catch (err) { out.textContent = [err.data?.error ?? err.message, ...(err.data?.details ?? [])].join("\n"); }
    $("import-submit").disabled = false;
  });

  if (session.get()) load(); else showSignIn();
}

start();

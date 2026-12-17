// Crowd Slop, the page's plumbing: config, Google sign-in through Supabase Auth, and the API.
// Nothing here decides access; /api/crowd checks every request. People's text is always put on the
// page with textContent, never as HTML.

export const $ = (id) => document.getElementById(id);

export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") n.className = v;
    else if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids) if (k != null && k !== false) n.append(k);
  return n;
}

export const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h ago`;
  return `${Math.floor(m / 1440)} days ago`;
};

let configPromise = null;
export const config = () => (configPromise ??= fetch("/api/crowd?view=config").then((r) => r.json()).catch(() => ({ mode: "unconfigured" })));

// ---------------------------------------------------------------------------------------------
// Session: kept in localStorage so people stay signed in between visits.
const KEY = "crowdslop-session";
export const session = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
  set(s) { localStorage.setItem(KEY, JSON.stringify(s)); },
  clear() { localStorage.removeItem(KEY); },
};

async function auth(path, body, tokenText) {
  const cfg = await config();
  const headers = { apikey: cfg.publishableKey, "content-type": "application/json" };
  if (tokenText) headers.authorization = `Bearer ${tokenText}`;
  const res = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, { method: "POST", headers, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || `that did not work (${res.status})`);
  return data;
}

const store = (d) => session.set({ access: d.access_token, refresh: d.refresh_token, expires: Date.now() + (Number(d.expires_in) || 3600) * 1000 });

export async function token() {
  const s = session.get();
  if (!s) return null;
  if ((await config()).mode === "dev") return s.access;
  if (Date.now() < s.expires - 60_000) return s.access;
  try { store(await auth("token?grant_type=refresh_token", { refresh_token: s.refresh })); return session.get().access; }
  catch { session.clear(); return null; }
}

// Off to Google; Supabase sends the person back here with the session in the address fragment.
export async function signInWithGoogle() {
  const cfg = await config();
  const back = `${location.origin}/crowd/`;
  location.assign(`${cfg.supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(back)}`);
}

export function devSignIn(tokenText) {
  session.set({ access: tokenText, refresh: "", expires: Date.now() + 864e5 });
}

export async function signOut() {
  const s = session.get();
  session.clear();
  if (s && (await config()).mode !== "dev") await auth("logout", {}, s.access).catch(() => {});
}

// Coming back from Google: take the tokens from the fragment and clean the address bar.
export function takeFragment() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get("access_token")) store({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: p.get("expires_in") });
  const err = p.get("error_description");
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (err) throw new Error(err.replace(/\+/g, " "));
}

// ---------------------------------------------------------------------------------------------
export async function api(method, query = "", body = null, signedIn = false) {
  const headers = {};
  if (signedIn) {
    const t = await token();
    if (!t) throw Object.assign(new Error("sign in first"), { status: 401 });
    headers.authorization = `Bearer ${t}`;
  }
  if (body) headers["content-type"] = "application/json";
  const res = await fetch(`/api/crowd${query}`, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: signedIn ? "no-store" : "default" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}
export const act = (body) => api("POST", "", body, true);

// The board as the page needs it: who is looking, and every idea, best first within each stage.
export async function loadBoard() {
  let me = null, ideas;
  if (session.get()) {
    try { const r = await api("GET", "?view=me", null, true); me = r; ideas = r.ideas; }
    catch (e) { if (e.status === 401) session.clear(); else throw e; }
  }
  if (!ideas) ideas = (await api("GET", "?view=board")).ideas;
  if (me?.moderator) {
    const admin = await api("GET", "?view=admin", null, true);
    const extra = new Map(admin.ideas.map((i) => [i.id, i]));
    ideas = ideas.map((i) => ({ ...i, author_id: extra.get(i.id)?.author_id, author_email: extra.get(i.id)?.author_email }));
    me.banned_list = admin.banned;
    // Hidden ideas and banned people's ideas are only on the moderator's list.
    const seen = new Set(ideas.map((i) => i.id));
    for (const i of admin.ideas) if (!seen.has(i.id)) ideas.push(i);
  }
  ideas.sort((a, b) => b.votes - a.votes || Date.parse(b.created_at) - Date.parse(a.created_at));
  return { me, ideas, threshold: (await config()).threshold ?? 1 };
}

export const STAGES = [
  { id: "open", label: "Up for votes" },
  { id: "approved", label: "Approved: queued for Claude" },
  { id: "building", label: "Claude is building it" },
  { id: "shipped", label: "Shipped" },
  { id: "rejected", label: "Rejected" },
  { id: "hidden", label: "Hidden (moderators only)" },
];

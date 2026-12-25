// Slop TV, shared by every page under /live/: page config, the sign-in session and the API helper.
// Nothing here decides access; the server checks every request. Text from people is always put on
// the page with textContent.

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
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

export function say(node, text, kind = "") {
  node.textContent = text;
  node.className = `msg ${kind}`.trim();
}

export const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
};
export const viewers = (n) => `${n} watching`;

let configPromise = null;
export const config = () => (configPromise ??= fetch("/api/stream?view=config").then((r) => r.json()).catch(() => ({ mode: "unconfigured" })));

// ---------------------------------------------------------------------------------------------
// Session: Supabase Auth over plain fetch. Kept in sessionStorage, so it ends with the tab.
const KEY = "sloptv-session", STREAM_KEY = "sloptv-key";
export const session = {
  get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  set(s) { sessionStorage.setItem(KEY, JSON.stringify(s)); },
  clear() { sessionStorage.removeItem(KEY); },
};
// Key-only broadcasting (a streaming machine that is not signed in). Also this tab only.
export const streamKey = {
  get: () => sessionStorage.getItem(STREAM_KEY),
  set: (k) => sessionStorage.setItem(STREAM_KEY, k),
  clear: () => sessionStorage.removeItem(STREAM_KEY),
};

async function auth(method, path, body, token) {
  const cfg = await config();
  const headers = { apikey: cfg.publishableKey, "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${cfg.supabaseUrl}/auth/v1/${path}`, { method, headers, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || `that did not work (${res.status})`);
  return data;
}

const store = (d, email) => session.set({ access: d.access_token, refresh: d.refresh_token, expires: Date.now() + (d.expires_in ?? 3600) * 1000, email: email ?? d.user?.email ?? session.get()?.email ?? "" });

export async function token() {
  const s = session.get();
  if (!s) return null;
  if ((await config()).mode === "dev") return s.access;
  if (Date.now() < s.expires - 60_000) return s.access;
  try { store(await auth("POST", "token?grant_type=refresh_token", { refresh_token: s.refresh })); return session.get().access; }
  catch { session.clear(); return null; }
}

export async function signIn(email, password) {
  store(await auth("POST", "token?grant_type=password", { email, password }), email);
}

// "ready" when the account works at once, "sent" when a confirmation email is on its way, and
// "exists" when the address already has an account: Supabase then answers 200 with a stand-in user
// whose identities list is empty and sends no email at all.
export async function signUp(email, password) {
  const back = encodeURIComponent(`${location.origin}/live/studio/`);
  const d = await auth("POST", `signup?redirect_to=${back}`, { email, password });
  if (d.access_token) { store(d, email); return "ready"; }
  const user = d.user ?? d;
  if (Array.isArray(user.identities) && user.identities.length === 0) return "exists";
  return "sent";
}

export async function recover(email) {
  const back = encodeURIComponent(`${location.origin}/live/studio/`);
  await auth("POST", `recover?redirect_to=${back}`, { email });
}

export async function setPassword(password) {
  await auth("PUT", "user", { password }, await token());
}

export async function signOut() {
  const s = session.get();
  session.clear();
  if (s && (await config()).mode !== "dev") await auth("POST", "logout", {}, s.access).catch(() => {});
}

export function devSignIn(tokenText, label) {
  session.set({ access: tokenText, refresh: "", expires: Date.now() + 864e5, email: label });
}

// Email links (confirm, reset) land with tokens in the fragment: take them and clean the address bar.
// Returns "recovery" when the person arrived to choose a new password.
export function takeFragment() {
  const p = new URLSearchParams(location.hash.slice(1));
  let kind = null;
  if (p.get("access_token")) {
    store({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"), expires_in: Number(p.get("expires_in")) || 3600 });
    kind = p.get("type") || "signin";
  }
  const err = p.get("error_description");
  if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  if (err) throw new Error(err.replace(/\+/g, " "));
  return kind;
}

// ---------------------------------------------------------------------------------------------
// as: null (anyone), "account" (the signed-in person) or "broadcast" (the session, else the stream key).
export async function api(method, query = "", body = null, as = null) {
  const headers = {};
  if (as) {
    const t = (await token()) ?? (as === "broadcast" ? streamKey.get() : null);
    if (!t) throw Object.assign(new Error("sign in required"), { status: 401 });
    headers.authorization = `Bearer ${t}`;
  }
  if (body) headers["content-type"] = "application/json";
  const res = await fetch(`/api/stream${query}`, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: as ? "no-store" : "default" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}

export const post = (body, as = null) => api("POST", "", body, as);

// A random id for this tab, so the viewer count counts tabs and not page loads.
export function viewerId() {
  let v = sessionStorage.getItem("sloptv-viewer");
  if (!v) {
    v = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18)))).replace(/\+/g, "-").replace(/\//g, "_");
    sessionStorage.setItem("sloptv-viewer", v);
  }
  return v;
}

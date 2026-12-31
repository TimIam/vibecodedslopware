// Lets Loudpad open without internet. Always asks the network first, so updates show up at once.
const CACHE = "loudpad", FILES = ["./", "app.js", "text.js", "reader.js", "style.css", "app.webmanifest", "icon-192.png", "icon-512.png", "/site-nav.css", "/site-nav.js"];
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !r.redirected) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(url.pathname, copy))); }
    return r;
  }).catch(async () => (await caches.match(url.pathname)) || (e.request.mode === "navigate" ? caches.match("./") : Response.error())));
});

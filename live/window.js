// The little Slop TV window: a small fixed window in the corner of a page showing who is live right
// now (their latest snapshot, name, title and viewer count), or a quiet "off air" strip when nobody is.
// Add it to a page with <script src="/live/window.js" defer></script>. It asks /api/stream?view=live,
// which the CDN caches, every 30 seconds while the tab is visible. Closing it lasts for the tab.
(() => {
  if (window.__slopTvWindow) return;
  window.__slopTvWindow = true;
  const HIDE = "sloptv-window-closed";
  try { if (sessionStorage.getItem(HIDE)) return; } catch {}

  const css = `
.sloptv{position:fixed;right:16px;bottom:16px;z-index:90;width:264px;border:1px solid #46504b;border-radius:10px;overflow:hidden;background:#19221e;color:#f6f3e9;font:13px/1.4 "Segoe UI",system-ui,-apple-system,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)}
.sloptv[hidden]{display:none}
.sloptv-bar{display:flex;align-items:center;gap:6px;padding:0 4px 0 10px;min-height:30px;background:#26352b;font-weight:600;letter-spacing:.02em}
.sloptv-bar span{flex:1}
.sloptv-bar button{width:28px;height:28px;border:0;border-radius:6px;background:none;color:#c9d2c4;font:inherit;font-size:15px;cursor:pointer}
.sloptv-bar button:hover,.sloptv-bar button:focus-visible{background:#3a4c3f;color:#fff}
.sloptv a{display:block;color:inherit;text-decoration:none}
.sloptv a:focus-visible{outline:3px solid #ffe397;outline-offset:-3px}
.sloptv-screen{position:relative;aspect-ratio:16/9;background:#0c0e10;display:grid;place-items:center;color:#7f8a84}
.sloptv-screen img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sloptv-live{position:absolute;left:7px;top:7px;display:inline-flex;align-items:center;gap:5px;padding:1px 6px;border-radius:5px;background:#d0312d;color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em}
.sloptv-live::before{content:"";width:6px;height:6px;border-radius:50%;background:#fff;animation:sloptv-blink 1.4s infinite}
.sloptv-count{position:absolute;right:7px;bottom:7px;padding:1px 6px;border-radius:5px;background:rgba(0,0,0,.7);color:#fff;font-size:11px}
.sloptv-info{padding:7px 10px 9px}
.sloptv-info b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sloptv-info small{display:block;color:#b9c4b4;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sloptv a:hover b{color:#ffe397}
.sloptv.off{width:auto}
.sloptv.off .sloptv-screen{display:none}
.sloptv.off .sloptv-info{padding:6px 10px 8px}
@keyframes sloptv-blink{50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){.sloptv-live::before{animation:none}}
@media (max-width:640px){.sloptv{right:8px;bottom:8px;width:200px}.sloptv.off{display:none}}
@media print{.sloptv{display:none}}`;

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const style = el("style"); style.textContent = css;
  const box = el("aside", "sloptv off"); box.hidden = true; box.setAttribute("aria-label", "Slop TV: who is live now");
  const bar = el("div", "sloptv-bar"), close = el("button", "", "×");
  close.type = "button"; close.setAttribute("aria-label", "Close the Slop TV window");
  bar.append(el("span", "", "📺 Slop TV"), close);
  const link = el("a"), screen = el("div", "sloptv-screen"), info = el("div", "sloptv-info"), title = el("b"), sub = el("small");
  info.append(title, sub); link.append(screen, info); box.append(bar, link);
  close.addEventListener("click", () => { box.remove(); clearInterval(timer); try { sessionStorage.setItem(HIDE, "1"); } catch {} });

  function show(list) {
    const l = list[0];
    box.hidden = false;
    box.classList.toggle("off", !l);
    if (!l) {
      link.href = "/live/";
      link.setAttribute("aria-label", "Slop TV: nobody is live. See the channel list or start streaming.");
      title.textContent = "Off air";
      sub.textContent = "Nobody is streaming. Go live yourself →";
      screen.replaceChildren();
      return;
    }
    link.href = "/live/watch/?c=" + encodeURIComponent(l.handle);
    link.setAttribute("aria-label", l.display_name + " is live on Slop TV: " + l.title);
    title.textContent = l.title;
    const more = list.length > 1 ? " · +" + (list.length - 1) + " more live" : l.monitors.length > 1 ? " · " + l.monitors.length + " monitors" : "";
    sub.textContent = l.display_name + more;
    const kids = [el("span", "", "On air")];
    if (l.thumb_at) {
      const img = el("img"); img.alt = "";
      img.src = "/api/stream?view=thumb&live=" + l.id + "&t=" + Date.parse(l.thumb_at);
      img.addEventListener("error", () => img.remove());
      kids.push(img);
    }
    kids.push(el("span", "sloptv-live", "LIVE"), el("span", "sloptv-count", l.viewers + " watching"));
    screen.replaceChildren(...kids);
  }

  async function refresh() {
    if (document.hidden) return;
    try {
      const r = await fetch("/api/stream?view=live");
      if (!r.ok) return;
      const d = await r.json();
      if (d.configured === false) return;       // not switched on for this deployment: show nothing
      show(d.live || []);
    } catch {}
  }

  document.head.append(style);
  document.body.append(box);
  refresh();
  const timer = setInterval(refresh, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();

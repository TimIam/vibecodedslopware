// /live/: who is streaming right now. Refreshes every 20 seconds.
import { $, ago, api, el, viewers } from "./common.js";

function card(l) {
  const thumb = el("div", { class: "thumb" }, el("span", { text: "No picture yet" }));
  if (l.thumb_at) {
    const img = el("img", { alt: "", loading: "lazy", src: `/api/stream?view=thumb&live=${l.id}&t=${Date.parse(l.thumb_at)}` });
    img.addEventListener("error", () => img.remove());
    thumb.append(img);
  }
  thumb.append(el("span", { class: "badge", text: "Live" }), el("span", { class: "count", text: viewers(l.viewers) }));
  const screens = l.monitors.length > 1 ? ` · ${l.monitors.length} monitors` : "";
  return el("a", { class: "live-card", href: `/live/watch/?c=${encodeURIComponent(l.handle)}` },
    thumb,
    el("div", { class: "info" },
      el("b", { text: l.title }),
      el("span", { class: "who", text: `${l.display_name} · ${ago(l.started_at)}${screens}` })));
}

async function refresh() {
  let list = [];
  try { list = (await api("GET", "?view=live")).live || []; } catch { return; }
  $("lives").replaceChildren(...list.map(card));
  $("empty").hidden = list.length > 0;
  $("heading").hidden = list.length === 0;
}

refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 20_000);

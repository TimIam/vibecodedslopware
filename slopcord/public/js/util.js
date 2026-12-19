// Small things everything else uses: making elements, icons, dialogs, menus, toasts, times.
export const $ = (s, el = document) => el.querySelector(s);

// h("button.primary", { onclick, title }, "Save")
export function h(tag, props, ...kids) {
  if (props instanceof Node || typeof props !== "object" || Array.isArray(props)) { kids.unshift(props); props = null; }
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") { if (v) el.className += (el.className ? " " : "") + v; }
    else if (k === "style") { for (const [p, x] of Object.entries(v)) if (x != null) el.style.setProperty(p, x); }
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "data") Object.assign(el.dataset, v);
    else if (k in el && k !== "list" && k !== "role") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  add(el, kids);
  return el;
}
export function add(el, kids) {
  for (const k of [kids].flat(Infinity)) if (k != null && k !== false && k !== "") el.append(k);
  return el;
}

const P = {                                    // 20×20, drawn with a 1.6 stroke
  hash: "M4 7.5h13M3 12.5h13M8.5 3 6.5 17M13.5 3l-2 14", plus: "M10 4v12M4 10h12", close: "M5 5l10 10M15 5 5 15", check: "M4 10.5 8 14.5 16 5.5",
  speaker: "M3 8v4h3l4 3.5v-11L6 8zM13 7.5a3.5 3.5 0 0 1 0 5M15 5a7 7 0 0 1 0 10", lock: "M5 9h10v8H5zM7 9V6.5a3 3 0 0 1 6 0V9", news: "M3 8v4h2l8 4V4L5 8zM16 8.5v3M6 12l1 4.5h2l-.8-3.4",
  mic: "M10 3a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-5 0v-4A2.5 2.5 0 0 1 10 3zM4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5", off: "M3 3l14 14",
  phones: "M3.5 12v-1.5a6.5 6.5 0 0 1 13 0V12M3.5 11.5H6V16H4.5a1 1 0 0 1-1-1zM16.5 11.5H14V16h1.5a1 1 0 0 0 1-1z", cam: "M2.5 5.5h10v9h-10zM12.5 9l5-3v8l-5-3", screen: "M2.5 4h15v10h-15zM7 17h6M10 14v3",
  leave: "M2.8 12.5c-.8-1.8.4-3.6 2.4-4.4a13.5 13.5 0 0 1 9.6 0c2 .8 3.2 2.6 2.4 4.4l-.4.9-3.8-.8-.2-2.2a9.5 9.5 0 0 0-5.6 0l-.2 2.2-3.8.8z", gear: "M10 7.3a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4zM10 2.5v2.3M10 15.2v2.3M2.5 10h2.3M15.2 10h2.3M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M4.7 15.3l1.6-1.6M13.7 6.3l1.6-1.6",
  smile: "M10 2.8a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4zM7.5 8v.6M12.5 8v.6M6.8 11.7a3.8 3.8 0 0 0 6.4 0", sticker: "M4 3.5h12v8l-5 5H4zM11 16.5v-5h5", clip: "M15.5 9.5 10 15a3.5 3.5 0 0 1-5-5l6-6a2.3 2.3 0 0 1 3.3 3.3L8.5 13a1 1 0 0 1-1.5-1.5L12 6.5",
  reply: "M8 5 3.5 9.5 8 14M3.5 9.5H12a4.5 4.5 0 0 1 4.5 4.5v1.5", edit: "M4 16l.8-3.5L13 4.3l2.7 2.7-8.2 8.2z", trash: "M4 6h12M8 6V4h4v2M5.5 6l.8 11h7.4l.8-11", pin: "M7 3h6l-.8 5 2.8 3H5l2.8-3zM10 11v6", more: "M4.5 10h.01M10 10h.01M15.5 10h.01",
  people: "M7.5 4a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4zM2.5 16.5c0-3 2-5 5-5s5 2 5 5M13 4.5a2.5 2.5 0 0 1 0 4.7M14.5 12c2 .6 3 2.3 3 4.5", search: "M8.5 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12.7 12.7 17 17", send: "M3 10 17 3.5 12.5 17l-3-5.5zM9.5 11.5 17 3.5",
  down: "M10 3v10M5.5 9 10 13.5 14.5 9M4 17h12", chev: "M5 8l5 5 5-5", up: "M5 12l5-5 5 5", menu: "M3 5.5h14M3 10h14M3 14.5h14", dm: "M3 4.5h14v9.5H9l-4 3v-3H3z", link: "M8.5 11.5l3-3M9 6l1.5-1.5a3.5 3.5 0 0 1 5 5L14 11M11 14l-1.5 1.5a3.5 3.5 0 0 1-5-5L6 9",
  file: "M5 2.5h6.5L15 6v11.5H5zM11 2.5V6.5h4", phone: "M5 3h3l1 4-2 1.2a9 9 0 0 0 4.8 4.8L13 11l4 1v3a2 2 0 0 1-2 2A12 12 0 0 1 3 5a2 2 0 0 1 2-2z", note: "M7 15V5l9-2v10M7 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM16 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0z", expand: "M11.5 3.5h5v5M8.5 16.5h-5v-5M16.5 3.5 11 9M3.5 16.5 9 11", mute: "M3 8v4h3l4 3.5v-11L6 8zM13.5 8l4 4M17.5 8l-4 4",
};
export function icon(...names) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 20 20");
  s.setAttribute("class", "ic ic-" + names[0]);
  s.setAttribute("aria-hidden", "true");
  for (const n of names) { const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", P[n]); s.append(p); }
  return s;
}
export const iconButton = (name, label, onclick, props = {}) => h("button.ib", { type: "button", title: label, "aria-label": label, onclick, ...props }, icon(...[name].flat()));

// --- time and size ----------------------------------------------------------------------------------
const fmt = (o) => { const f = new Intl.DateTimeFormat(undefined, o); return (t) => f.format(t); };
export const clock = fmt({ hour: "numeric", minute: "2-digit" }), fullTime = fmt({ dateStyle: "full", timeStyle: "short" }), longDay = fmt({ dateStyle: "long" });
const shortDay = fmt({ day: "numeric", month: "short", year: "numeric" });
export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export function when(t) {
  const d = new Date(); if (sameDay(t, d)) return clock(t);
  d.setDate(d.getDate() - 1);
  return sameDay(t, d) ? `Yesterday ${clock(t)}` : `${shortDay(t)} ${clock(t)}`;
}
export function bytes(n) {
  if (n < 1000) return `${n} B`;
  let u = -1;
  do { n /= 1000; u++; } while (n >= 999.5 && u < 3);
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${["KB", "MB", "GB", "TB"][u]}`;
}

// --- storage that can't throw ------------------------------------------------------------------------
export const store = {
  get(k, d) { try { const v = localStorage.getItem("slop." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem("slop." + k) : localStorage.setItem("slop." + k, JSON.stringify(v)); } catch {} },
};

// --- toasts -------------------------------------------------------------------------------------------
// An open dialog covers and disables everything outside it, so the holder moves in while there is one.
export function raise(el) { const box = $("#toasts"), d = [...document.querySelectorAll("dialog[open]")].at(-1) || document.body; if (box.parentNode !== d) d.append(box); box.append(el); }
export function toast(text, bad = false) {
  const t = h("div.toast", { class: bad ? "bad" : "", role: bad ? "alert" : "status" }, text);
  raise(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 250); }, bad ? 6000 : 3000);
}
// Run something that may fail, with the button off while it runs.
export const attempt = (fn) => async (ev) => {
  ev?.preventDefault?.();
  const b = ev?.submitter || (ev?.currentTarget instanceof HTMLButtonElement ? ev.currentTarget : null);
  if (b) b.disabled = true;
  try { return await fn(ev); } catch (e) { toast(e.message || "That didn't work.", true); } finally { if (b) b.disabled = false; }
};

// --- dialogs ------------------------------------------------------------------------------------------
export function dialog(cls, build) {
  const d = h("dialog", { class: cls });
  const close = () => d.close();
  d.addEventListener("close", () => { const box = $("#toasts"); if (d.contains(box)) document.body.append(box); d.remove(); });
  let downOutside = false;                     // a drag that ends outside shouldn't throw work away
  d.addEventListener("pointerdown", (e) => (downOutside = e.target === d));
  d.addEventListener("click", (e) => { if (e.target === d && downOutside) close(); });
  add(d, build(close, d));
  document.body.append(d);
  d.showModal();
  return d;
}
export const ask = (title, body, yes, danger = true) => new Promise((done) => {
  let ok = false;
  const d = dialog("small", (close) => [h("h2", title), h("p.dim", body), h("div.row.end", h("button.ghost", { onclick: close }, "Cancel"), h("button", { class: danger ? "danger" : "primary", autofocus: true, onclick: () => { ok = true; close(); } }, yes))]);
  d.addEventListener("close", () => done(ok));
});
// fields: [{ name, label, value, hint, max, type, placeholder }]; send(values) may throw to keep the form open.
export function form(title, fields, yes, send, intro) {
  return dialog("small", (close) => h("form", {
    onsubmit: attempt(async (e) => { await send(Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v])), e.target); close(); }),
  }, h("h2", title), intro && h("p.dim", intro), fields.map(field), h("div.row.end", h("button.ghost", { type: "button", onclick: close }, "Cancel"), h("button.primary", yes))));
}
export function field(f) {
  if (f instanceof Node) return f;
  if (f.type === "check") return h("label.check", h("input", { type: "checkbox", name: f.name, checked: !!f.value, onchange: f.onchange }), h("span", f.label, f.hint && h("small", f.hint)));
  const el = f.type === "area" ? h("textarea", { name: f.name, rows: f.rows || 4, maxLength: f.max || null, placeholder: f.placeholder || "" })
    : f.options ? h("select", { name: f.name, onchange: f.onchange }, f.options.map(([v, t]) => h("option", { value: v, selected: v === f.value }, t)))
    : h("input", { name: f.name, type: f.type || "text", maxLength: f.max || null, placeholder: f.placeholder || "", autocomplete: f.autocomplete || "off", required: f.required, minLength: f.min || null, autofocus: f.autofocus, spellcheck: false });
  if (!f.options) el.value = f.value ?? "";
  return h("label.field", h("span", f.label), el, f.hint && h("small", f.hint));
}

// --- menus and floating panels ---------------------------------------------------------------------------
let floating = null;
export function closeFloat() { const f = floating; floating = null; f?.el.remove(); f?.gone?.(); }
// where: an event (opens at the pointer) or an element (opens beside it).
export function float(el, where, { side = "below", gone } = {}) {
  closeFloat();
  const host = $("dialog[open]:last-of-type") || document.body;
  el.classList.add("float");
  host.append(el);
  const r = where instanceof Element ? where.getBoundingClientRect() : { left: where.clientX, right: where.clientX, top: where.clientY, bottom: where.clientY };
  const w = el.offsetWidth, t = el.offsetHeight, W = innerWidth, H = innerHeight;
  let x = side === "right" ? r.right + 8 : side === "end" ? r.right - w : r.left, y = side === "right" ? r.top : side === "above" || side === "end" ? r.top - t - 8 : r.bottom + 4;
  if (side === "right" && x + w > W - 8) x = r.left - w - 8;
  if (side === "below" && y + t > H - 8) y = r.top - t - 4;
  el.style.left = Math.max(8, Math.min(x, W - w - 8)) + "px";
  el.style.top = Math.max(8, Math.min(y, H - t - 8)) + "px";
  floating = { el, gone, at: performance.now() };
  return el;
}
addEventListener("pointerdown", (e) => { if (floating && !floating.el.contains(e.target)) closeFloat(); }, true);
addEventListener("keydown", (e) => { if (e.key === "Escape" && floating) { e.stopPropagation(); e.preventDefault(); closeFloat(); } }, true);
addEventListener("resize", () => { if (floating && !floating.el.contains(document.activeElement)) closeFloat(); });

// items: [label, run, { danger, icon, checked }], or null for a line. Falsy ones are skipped.
export function menu(where, items) {
  where.preventDefault?.();
  items = items.filter((x, i, a) => x !== false && x !== undefined && !(x === null && (i === 0 || i === a.length - 1)));
  if (!items.some(Boolean)) return;
  const el = h("div.menu", { role: "menu" }, items.map((it) => it === null ? h("hr") : h("button", { role: "menuitem", class: it[2]?.danger ? "danger" : "", onclick: () => { closeFloat(); it[1](); } }, h("span", it[0]), it[2]?.checked ? icon("check") : it[2]?.icon && icon(it[2].icon))));
  el.addEventListener("keydown", (e) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const b = [...el.querySelectorAll("button")];
    b[(b.indexOf(document.activeElement) + d + b.length) % b.length].focus();
  });
  float(el, where instanceof Element ? where : where.clientX || where.clientY ? where : where.currentTarget || where.target);
  el.querySelector("button").focus({ focusVisible: false });
}

export const copy = async (text, said = "Copied") => { try { await navigator.clipboard.writeText(text); toast(said); } catch { form("Copy this", [{ name: "t", label: "Text", value: text }], "Done", () => {}); } };

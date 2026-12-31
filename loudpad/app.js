import { decode, encode, ENCODINGS, EOLS, lineCol } from "./text.js";
import { Reader, canSpeak, allVoices, onVoices, voiceLabel, groupVoices } from "./reader.js";

const $ = (id) => document.getElementById(id);
const sheet = $("sheet"), mirror = $("mirror"), root = document.documentElement;
const settings = Object.assign({ wrap: true, status: true, spell: false, theme: "auto", family: "Consolas", size: 15, bold: false, italic: false, zoom: 100, rate: 1, voice: "" },
  (() => { try { return JSON.parse(localStorage.getItem("loudpad-settings")); } catch { return null; } })());
const keep = () => { try { localStorage.setItem("loudpad-settings", JSON.stringify(settings)); } catch {} };

// ---------- tabs: each has its own textarea, so each keeps its own undo ----------
const tabs = [];
let cur = null, serial = 0;
const text = (t = cur) => t.el.value;
const isDirty = (t) => t.el.value !== t.saved || !!t.recode;
const isBlank = (t) => !t.handle && !t.el.value && !t.saved && t.name === "Untitled";

function addTab({ name = "Untitled", value = "", saved = value, handle = null, enc = "utf8", eol = "crlf", stamp = 0, recode = false, caret = 0 } = {}, show = true) {
  const el = document.createElement("textarea");
  el.value = value; el.hidden = true; el.spellcheck = settings.spell;
  el.setAttribute("aria-label", "Text"); el.setAttribute("autocomplete", "off");
  const t = { id: ++serial, name, el, saved, handle, enc, eol, stamp, recode };
  el.addEventListener("input", () => edited(t));
  el.addEventListener("scroll", follow, { passive: true });
  el.addEventListener("wheel", () => { lastTouch = Date.now(); }, { passive: true });
  el.setSelectionRange(caret, caret);
  sheet.append(el); tabs.push(t);
  if (show) select(t); else drawTabs();
  return t;
}
function select(t, focus = true) {
  if (t !== cur) { reader.stop(); clearMarks(); }
  cur = t;
  for (const x of tabs) x.el.hidden = x !== t;
  drawTabs(); drawStatus();
  if (!$("find").hidden) countHits();
  if (focus) t.el.focus();
  store();
}
function drawTabs() {
  $("tabs").replaceChildren(...tabs.map((t) => {
    const box = document.createElement("div"), b = document.createElement("button"), x = document.createElement("button");
    box.className = `tab${t === cur ? " on" : ""}${isDirty(t) ? " dirty" : ""}`; t.box = box;
    b.type = x.type = "button"; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", t === cur); b.tabIndex = t === cur ? 0 : -1;
    b.textContent = b.title = t.name;
    b.onclick = () => select(t);
    b.onauxclick = (e) => { if (e.button === 1) closeTab(t); };
    b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); select(tabs[(tabs.indexOf(t) + d + tabs.length) % tabs.length], false); $("tabs").querySelector("[aria-selected=true]").focus(); } };
    x.className = "x"; x.textContent = "✕"; x.setAttribute("aria-label", `Close ${t.name}${isDirty(t) ? " (not saved)" : ""}`); x.title = "Close tab";
    x.onclick = () => closeTab(t);
    box.append(b, x); return box;
  }));
  cur?.box?.scrollIntoView({ block: "nearest", inline: "nearest" });
  title();
}
const title = () => { document.title = cur ? `${isDirty(cur) ? "*" : ""}${cur.name} - Loudpad` : "Loudpad"; };
async function closeTab(t) {
  if (isDirty(t)) {
    select(t);
    const a = await ask(`Save changes to ${t.name}?`, "Your changes are lost if you don't save them.", ["Save", "Don't save", "Cancel"]);
    if (a === "Save") { if (!(await save(t))) return; } else if (a !== "Don't save") return;
  }
  const i = tabs.indexOf(t); if (i < 0) return;
  if (t === cur) { reader.stop(); clearMarks(); }
  tabs.splice(i, 1); t.el.remove();
  if (!tabs.length) { cur = null; addTab(); }
  else if (t === cur) select(tabs[Math.min(i, tabs.length - 1)]);
  else drawTabs();
  store();
}
function edited(t) {
  const dirty = isDirty(t);
  if (t.box && t.box.classList.contains("dirty") !== dirty) drawTabs(); else title();
  if (t === cur && reader.state !== "idle") {
    // Keep the place while the text changes around it, and wait for Resume.
    reader.pause();
    const before = reader.text, now = text(), grew = now.length - before.length;
    let same = 0; const most = Math.min(before.length, now.length);
    while (same < most && before[same] === now[same]) same++;
    stale = { pos: same < reader.pos ? Math.max(same, reader.pos + grew) : reader.pos, to: reader.to >= before.length ? now.length : Math.max(same, reader.to + grew) };
    reader.text = now; reader.pos = stale.pos; reader.to = stale.to;
  }
  clearMarks(); drawStatus(); store();
  if (!$("find").hidden) countHits();
}

// ---------- unsaved text survives closing the window ----------
const db = new Promise((ok) => { try { const r = indexedDB.open("loudpad", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
let mainWindow = false, waiting = 0, ready = false;
async function storeNow() {
  clearTimeout(waiting); waiting = 0;
  if (!mainWindow || !ready) return;
  const d = await db; if (!d) return;
  const data = { at: tabs.indexOf(cur), tabs: tabs.map((t) => ({ name: t.name, value: t.el.value, saved: t.saved, handle: t.handle, enc: t.enc, eol: t.eol, stamp: t.stamp, recode: t.recode, caret: t.el.selectionStart })) };
  await new Promise((ok) => { const x = d.transaction("s", "readwrite"); x.objectStore("s").put(data, "session"); x.oncomplete = () => ok(); x.onerror = x.onabort = () => { say("This browser couldn't keep a backup of your unsaved text. Save it to a file before closing."); ok(); }; });
}
function store() { if (!ready) return; clearTimeout(waiting); waiting = setTimeout(storeNow, 400); }
addEventListener("visibilitychange", () => { if (document.hidden) storeNow(); });
addEventListener("pagehide", storeNow);
addEventListener("beforeunload", (e) => { const risk = mainWindow ? waiting && tabs.some(isDirty) : tabs.some(isDirty); if (waiting) storeNow(); if (risk) e.preventDefault(); });
/** Only the first window restores and keeps the session; extra windows ask before closing instead. */
const claim = () => new Promise((ok) => {
  if (!navigator.locks) return ok(true);
  navigator.locks.request("loudpad-session", { ifAvailable: true }, (lock) => { ok(!!lock); return lock ? new Promise(() => {}) : undefined; });
});

// ---------- files ----------
const TYPES = [{ description: "Text files", accept: { "text/plain": [".txt", ".log", ".md", ".csv", ".ini", ".json", ".xml", ".html", ".css", ".js", ".py", ".bat", ".ps1", ".srt"] } }];
async function openFile(file, handle = null) {
  if (handle) for (const t of tabs) if (t.handle && await t.handle.isSameEntry(handle)) return select(t);
  if (file.size > 40e6) return say(`${file.name} is too big to open here (over 40 MB).`);
  const { text: value, enc, eol } = decode(new Uint8Array(await file.arrayBuffer()));
  const blank = cur && isBlank(cur) ? cur : null;
  const t = addTab({ name: file.name, value, handle, enc, eol, stamp: file.lastModified });
  t.saved = t.el.value; drawTabs();
  if (blank) { tabs.splice(tabs.indexOf(blank), 1); blank.el.remove(); drawTabs(); }
  t.el.setSelectionRange(0, 0); t.el.scrollTop = 0; store();
}
async function open() {
  if (!window.showOpenFilePicker) return $("picker").click();
  let hs; try { hs = await showOpenFilePicker({ multiple: true, types: TYPES }); } catch (e) { if (e.name !== "AbortError") say(`Couldn't open that: ${e.message}`); return; }
  for (const h of hs) await openHandle(h);
}
async function openHandle(h) { try { await openFile(await h.getFile(), h); } catch (e) { say(`Couldn't open ${h.name}: ${e.message}`); } }
$("picker").onchange = async (e) => { for (const f of e.target.files) await openFile(f); e.target.value = ""; };

async function save(t = cur, as = false) {
  const snapshot = t.el.value;
  let bytes = encode(snapshot, t.enc, t.eol);
  if (!bytes) {
    if (await ask("Some characters don't fit in ANSI", "Saving as ANSI would lose them. Save as UTF-8 instead?", ["Save as UTF-8", "Cancel"]) !== "Save as UTF-8") return false;
    t.enc = "utf8"; bytes = encode(snapshot, t.enc, t.eol);
  }
  try {
    let h = as ? null : t.handle;
    const fileName = /\.[^.\s]+$/.test(t.name) ? t.name : `${t.name}.txt`;
    if (!h && window.showSaveFilePicker) h = await showSaveFilePicker({ suggestedName: fileName, types: TYPES });
    if (h) {
      if (await h.requestPermission?.({ mode: "readwrite" }) === "denied") throw new Error("the browser wasn't allowed to change the file");
      if (h === t.handle && t.stamp) {
        const disk = await h.getFile().catch(() => null);
        if (disk && disk.lastModified !== t.stamp && await ask(`${t.name} changed on disk`, "Another program saved this file after you opened it here. Replace it with your version?", ["Replace", "Cancel"]) !== "Replace") return false;
      }
      const w = await h.createWritable(); await w.write(bytes); await w.close();
      t.handle = h; t.name = h.name; t.stamp = (await h.getFile()).lastModified;
    } else {
      const name = as || t.name === "Untitled" ? await askText("Save as", "File name", fileName) : fileName;
      if (!name) return false;
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      t.name = name; say(`Saved ${name} to your downloads.`);
    }
    t.saved = snapshot; t.recode = false; drawTabs(); drawStatus(); store();
    return true;
  } catch (e) { if (e.name !== "AbortError") say(`Couldn't save ${t.name}: ${e.message}`); return false; }
}
async function saveAll() { for (const t of [...tabs]) if (isDirty(t)) { select(t); if (!(await save(t))) break; } }
function print() { $("paper").textContent = text(); window.print(); }
addEventListener("beforeprint", () => { $("paper").textContent = text(); });
addEventListener("afterprint", () => { $("paper").textContent = ""; });
addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
addEventListener("drop", async (e) => {
  if (!e.dataTransfer.types.includes("Files")) return;
  e.preventDefault();
  const got = [...e.dataTransfer.items].filter((i) => i.kind === "file").map((i) => ({ f: i.getAsFile(), h: i.getAsFileSystemHandle?.() }));
  for (const { f, h } of got) { const handle = await Promise.resolve(h).catch(() => null); if (handle?.kind === "directory") continue; if (f) await openFile(f, handle || null); }
});

// ---------- editing ----------
/** Replaces the selection in a way Ctrl+Z can undo. */
function insert(s, el = cur.el) {
  el.focus();
  if (!document.execCommand(s ? "insertText" : "delete", false, s)) { el.setRangeText(s, el.selectionStart, el.selectionEnd, "end"); el.dispatchEvent(new Event("input")); }
}
const doc = (cmd) => { cur.el.focus(); document.execCommand(cmd); };
async function paste() { try { insert((await navigator.clipboard.readText()).replace(/\r\n?/g, "\n")); } catch { say("The browser didn't allow pasting from the menu. Press Ctrl+V instead."); } }
const stampNow = () => { const d = new Date(); insert(`${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })} ${d.toLocaleDateString()}`); };
async function goTo() {
  const v = parseInt(await askText("Go to line", "Line number", String(lineCol(text(), cur.el.selectionStart).line)), 10);
  if (!v) return;
  let at = 0; for (let n = 1; n < v; n++) { const i = text().indexOf("\n", at); if (i < 0) { say(`This file has ${n} line${n === 1 ? "" : "s"}.`); break; } at = i + 1; }
  cur.el.focus(); cur.el.setSelectionRange(at, at); reveal(at, at); drawStatus();
}

// ---------- the mirror: the same text laid out behind the page, for highlights and for finding where words are ----------
const node = document.createTextNode(""); mirror.append(node);
let mirrored = null, lastTouch = 0, stale = null;
function lay() {
  const v = text();
  if (mirrored !== v) { node.data = v + "\n "; mirrored = v; }
  mirror.style.width = `${cur.el.clientWidth}px`; follow();
}
function follow() { if (cur) mirror.style.transform = `translate(${-cur.el.scrollLeft}px,${-cur.el.scrollTop}px)`; }
function range(a, b) { const r = document.createRange(); r.setStart(node, Math.min(a, node.length)); r.setEnd(node, Math.min(b, node.length)); return r; }
function mark(name, a, b) { if (window.Highlight && CSS.highlights) { const h = new Highlight(range(a, b)); h.priority = { "lp-sentence": 1, "lp-find": 2, "lp-word": 3 }[name]; CSS.highlights.set(name, h); } }
function unmark(...names) { for (const n of names) CSS.highlights?.delete(n); }
function clearMarks() { unmark("lp-sentence", "lp-word", "lp-find"); if (mirrored !== null) { node.data = ""; mirrored = null; } }
function reveal(a, b) {
  lay();
  const el = cur.el, box = el.getBoundingClientRect(), r = range(a, Math.max(b, a + 1)).getClientRects()[0];
  if (!r) return;
  if (r.top < box.top + 8 || r.bottom > box.bottom - 40) el.scrollTop += r.top - box.top - box.height * 0.35;
  if (r.left < box.left + 8 || r.right > box.right - 24) el.scrollLeft += r.left - box.left - box.width * 0.3;
  follow();
}
new ResizeObserver(() => { if (mirrored !== null) lay(); }).observe(sheet);

// ---------- reading aloud ----------
const reader = new Reader({
  place(s, w) {
    lay(); mark("lp-sentence", ...s);
    if (w) mark("lp-word", ...w); else unmark("lp-word");
    if (Date.now() - lastTouch > 4000) reveal(...(w || [s[0], s[0] + 1])); // let people scroll away for a moment
  },
  state: drawReader,
  trouble: say,
});
function readFrom(a, b) {
  stale = null;
  if (!reader.start(text(), a, b)) { say(text().trim() ? "There are no words to read there." : "Type or open some text first, then press Read aloud."); return; }
}
function toggleRead() {
  if (!canSpeak) return say("This browser has no reading voices. Microsoft Edge has the most.");
  hush();
  const { selectionStart: a, selectionEnd: b } = cur.el;
  if (reader.state === "reading") return reader.pause();
  lastTouch = 0;
  if (reader.state === "paused") { if (stale) return readFrom(stale.pos, stale.to); return reader.resume(); }
  if (b > a) return readFrom(a, b);
  // From the start of the word at the cursor; from the top when nothing is left after it.
  const from = a - /[^\s]*$/.exec(text().slice(Math.max(0, a - 60), a))[0].length;
  readFrom(/[\p{L}\p{N}]/u.test(text().slice(a)) ? from : 0, text().length);
}
function readAll() { if (!canSpeak) return toggleRead(); hush(); lastTouch = 0; readFrom(0, text().length); }
function stopRead() { reader.stop(); }
const ICON = { idle: "M3 2v12l11-6z", paused: "M3 2v12l11-6z", reading: "M3 2h4v12H3zM9 2h4v12H9z" };
function drawReader() {
  const s = reader.state;
  $("read").querySelector("path").setAttribute("d", ICON[s]);
  $("read").querySelector("span").textContent = { idle: "Read aloud", paused: "Resume", reading: "Pause" }[s];
  for (const id of ["stop", "back", "fwd"]) $(id).disabled = s === "idle";
  if (s === "idle") { stale = null; unmark("lp-sentence", "lp-word"); }
}
$("read").onclick = toggleRead; $("stop").onclick = stopRead;
const skip = (by) => { lastTouch = 0; if (stale) { const { pos, to } = stale; return readFrom(pos, to); } reader.skip(by); };
$("back").onclick = () => skip(-1); $("fwd").onclick = () => skip(1);
$("rate").oninput = () => { settings.rate = +$("rate").value; drawRate(); };
$("rate").onchange = () => { keep(); reader.refresh(); };
function drawRate() { $("rate").value = settings.rate; $("rateout").value = `${settings.rate.toFixed(1)}×`; reader.rate = settings.rate; }

let voices = [];
function fillVoices() {
  voices = allVoices();
  const groups = groupVoices(voices), pick = $("voice");
  pick.disabled = !voices.length;
  if (!voices.length) { pick.replaceChildren(new Option(canSpeak ? "No voices found yet" : "Not in this browser")); return drawVoice(); }
  pick.replaceChildren(...groups.map(([name, list]) => { const g = document.createElement("optgroup"); g.label = name; g.append(...list.map((v) => new Option(voiceLabel(v), v.voiceURI))); return g; }));
  const first = groups[0][1];
  const v = voices.find((x) => x.voiceURI === settings.voice) || first.find((x) => /\b(Aria|Ava|Jenny)\b/.test(x.name) && /en-US/i.test(x.lang)) || first[0];
  pick.value = v.voiceURI; reader.voice = v; drawVoice();
}
function drawVoice() { const v = reader.voice; $("s-privacy").textContent = !v ? "" : v.localService ? "This voice runs on your device" : `Online voice: ${/^Microsoft/.test(v.name) ? "Microsoft" : /^Google/.test(v.name) ? "Google" : "the voice's maker"} receives the text it reads`; $("s-privacy").title = $("s-privacy").textContent; }
$("voice").onchange = () => {
  settings.voice = $("voice").value; keep(); hush();
  reader.voice = voices.find((v) => v.voiceURI === settings.voice) || null; drawVoice(); reader.refresh();
};
onVoices(fillVoices);

// ---------- find and replace ----------
function openFind(replace) {
  const el = cur.el, s = text().slice(el.selectionStart, el.selectionEnd);
  $("find").hidden = false; $("find").classList.toggle("no-replace", !replace);
  if (s && !s.includes("\n")) $("q").value = s;
  $("q").focus(); $("q").select(); countHits();
}
function closeFind() { $("find").hidden = true; unmark("lp-find"); cur.el.focus(); }
function pattern() {
  const q = $("q").value; if (!q) return null;
  let p = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if ($("mword").checked) p = `(?<![\\p{L}\\p{N}_])${p}(?![\\p{L}\\p{N}_])`;
  return new RegExp(p, $("mcase").checked ? "gu" : "giu");
}
const matches = () => { const p = pattern(); return p ? [...text().matchAll(p)].map((m) => [m.index, m.index + m[0].length]) : []; };
function countHits(at) {
  const all = matches();
  $("hits").textContent = !$("q").value ? "" : !all.length ? "No results" : at ? `${at} of ${all.length}` : `${all.length} found`;
  return all;
}
function find(dir = 1) {
  if (!$("q").value) return openFind(false);
  const el = cur.el, all = matches();
  if (!all.length) { unmark("lp-find"); return countHits(); }
  let i;
  if (dir > 0) { i = all.findIndex(([a, b]) => a >= el.selectionEnd && b > el.selectionStart); if (i < 0) i = 0; }
  else { i = all.findLastIndex(([, b]) => b <= el.selectionStart); if (i < 0) i = all.length - 1; }
  const [a, b] = all[i];
  el.setSelectionRange(a, b); reveal(a, b); mark("lp-find", a, b); countHits(i + 1); drawStatus();
}
function replaceOne() {
  const el = cur.el, hit = matches().some(([a, b]) => a === el.selectionStart && b === el.selectionEnd);
  if (hit) insert($("r").value);
  find(1); $("rone").focus();
}
function replaceAll() {
  const p = pattern(), n = matches().length; if (!n) return countHits();
  const s = text().replace(p, () => $("r").value);
  cur.el.focus(); cur.el.select(); insert(s); cur.el.setSelectionRange(0, 0); cur.el.scrollTop = 0;
  $("hits").textContent = `${n} replaced`; $("rall").focus(); drawStatus();
}
$("find").onsubmit = (e) => { e.preventDefault(); find(1); };
$("prev").onclick = () => find(-1); $("findx").onclick = closeFind; $("rone").onclick = replaceOne; $("rall").onclick = replaceAll;
$("q").oninput = $("mcase").onchange = $("mword").onchange = () => { unmark("lp-find"); countHits(); };

// ---------- look ----------
function look() {
  root.dataset.theme = settings.theme;
  root.style.setProperty("--pad-font", `${settings.italic ? "italic " : ""}${settings.bold ? "700" : "400"} ${(settings.size * settings.zoom) / 100}px "${settings.family}", Consolas, monospace`);
  sheet.classList.toggle("nowrap", !settings.wrap); $("status").hidden = !settings.status;
  for (const t of tabs) t.el.spellcheck = settings.spell;
  keep(); drawStatus(); if (mirrored !== null) lay();
}
function zoom(by) { settings.zoom = by ? Math.max(10, Math.min(500, settings.zoom + by)) : 100; look(); }
function drawStatus() {
  if (!cur) return;
  const { selectionStart: a, selectionEnd: b } = cur.el, v = text(), { line, col } = lineCol(v, a), n = (x) => x.toLocaleString();
  $("s-pos").textContent = `Ln ${n(line)}, Col ${n(col)}`;
  $("s-count").textContent = b > a ? `${n(b - a)} of ${n(v.length)} characters` : `${n(v.length)} character${v.length === 1 ? "" : "s"}`;
  $("s-zoom").textContent = `${settings.zoom}%`; $("s-eol").textContent = EOLS[cur.eol]; $("s-enc").textContent = ENCODINGS[cur.enc];
}
document.addEventListener("selectionchange", () => { if (document.activeElement === cur?.el) { drawStatus(); if ($("find").hidden) unmark("lp-find"); } });
sheet.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 10 : -10); } }, { passive: false });

const FONTS = ["Consolas", "Cascadia Code", "Courier New", "Lucida Console", "Segoe UI", "Arial", "Calibri", "Verdana", "Georgia", "Times New Roman", "Comic Sans MS"];
async function chooseFont() {
  const was = { ...settings }, body = document.createElement("div"); body.className = "body";
  body.innerHTML = `<label>Font <select name="family"></select></label><label>Style <select name="style"><option>Regular</option><option>Italic</option><option>Bold</option><option>Bold italic</option></select></label><label>Size <input name="size" type="number" min="6" max="96"></label><div class="sample">The sound of ink drying.</div>`;
  const [f, st, sz] = body.querySelectorAll("select,input"), sample = body.querySelector(".sample");
  f.append(...FONTS.map((x) => new Option(x))); f.value = settings.family; sz.value = settings.size;
  st.selectedIndex = (settings.bold ? 2 : 0) + (settings.italic ? 1 : 0);
  const show = () => { Object.assign(settings, { family: f.value, size: Math.max(6, Math.min(96, +sz.value || 15)), bold: st.selectedIndex > 1, italic: st.selectedIndex % 2 === 1 }); sample.style.font = `${settings.italic ? "italic " : ""}${settings.bold ? 700 : 400} ${settings.size}px "${settings.family}"`; };
  body.oninput = show; show();
  if (await ask("Font", body, ["OK", "Cancel"]) !== "OK") Object.assign(settings, { family: was.family, size: was.size, bold: was.bold, italic: was.italic });
  look();
}

// ---------- messages and questions ----------
function say(message) { $("note").querySelector("span").textContent = message; $("note").hidden = false; }
function hush() { $("note").hidden = true; }
$("note").querySelector("button").onclick = hush;
function ask(heading, body, buttons) {
  const d = $("ask"); closeMenu();
  d.querySelector("h2").textContent = heading;
  const slot = d.querySelector(".body");
  if (typeof body === "string") { const n = document.createElement("div"); n.className = "body"; n.textContent = body; slot.replaceWith(n); } else slot.replaceWith(body);
  d.querySelector(".buttons").replaceChildren(...buttons.map((b) => { const x = document.createElement("button"); x.value = x.textContent = b; return x; }));
  d.returnValue = ""; d.showModal();
  d.querySelector(".body input,.body select,.buttons button")?.focus();
  return new Promise((ok) => d.addEventListener("close", () => { ok(d.returnValue); cur?.el.focus(); }, { once: true }));
}
async function askText(heading, label, value) {
  const body = document.createElement("div"); body.className = "body";
  const l = document.createElement("label"), i = document.createElement("input"); i.value = value; l.append(`${label} `, i); body.append(l);
  const p = ask(heading, body, ["OK", "Cancel"]); i.select();
  return (await p) === "OK" ? i.value.trim() : "";
}

// ---------- menus ----------
const newWindow = () => window.open(`${location.pathname}?app`, "_blank", "popup,width=1000,height=720");
const theme = (t) => ({ label: { auto: "Same as Windows", light: "Light", dark: "Dark" }[t], on: settings.theme === t, run: () => { settings.theme = t; look(); } });
const MENUS = {
  File: () => [["New tab", "Ctrl+N", () => addTab()], ["New window", "Ctrl+Shift+N", newWindow], ["Open…", "Ctrl+O", open], ["Save", "Ctrl+S", () => save()], ["Save as…", "Ctrl+Shift+S", () => save(cur, true)], ["Save all", "Ctrl+Alt+S", saveAll], 0, ["Print…", "Ctrl+P", print], 0, ["Close tab", "Ctrl+W", () => closeTab(cur)]],
  Edit: () => { const sel = cur.el.selectionEnd > cur.el.selectionStart; return [["Undo", "Ctrl+Z", () => doc("undo")], ["Redo", "Ctrl+Y", () => doc("redo")], 0, ["Cut", "Ctrl+X", () => doc("cut"), sel], ["Copy", "Ctrl+C", () => doc("copy"), sel], ["Paste", "Ctrl+V", paste], ["Delete", "Del", () => insert(""), sel], 0, ["Find…", "Ctrl+F", () => openFind(false)], ["Find next", "F3", () => find(1)], ["Find previous", "Shift+F3", () => find(-1)], ["Replace…", "Ctrl+H", () => openFind(true)], ["Go to…", "Ctrl+G", goTo], 0, ["Select all", "Ctrl+A", () => { cur.el.focus(); cur.el.select(); }], ["Time/Date", "F5", stampNow], 0, ["Font…", "", chooseFont]]; },
  View: () => [["Zoom in", "Ctrl+Plus", () => zoom(10)], ["Zoom out", "Ctrl+Minus", () => zoom(-10)], ["Restore default zoom", "Ctrl+0", () => zoom(0)], 0, toggle("Status bar", "status"), toggle("Word wrap", "wrap"), toggle("Check spelling", "spell"), 0, theme("auto"), theme("light"), theme("dark")],
  Read: () => { const s = reader.state; return [[{ idle: "Read selection or from cursor", reading: "Pause", paused: "Resume" }[s], "Ctrl+Enter", toggleRead], ["Read from the top", "Ctrl+Shift+Enter", readAll], ["Stop", "Esc", stopRead, s !== "idle"], 0, ["Back a sentence", "", () => skip(-1), s !== "idle"], ["Next sentence", "", () => skip(1), s !== "idle"], 0, ["Faster", "", () => speed(0.1)], ["Slower", "", () => speed(-0.1)]]; },
};
const toggle = (label, key) => ({ label, on: settings[key], run: () => { settings[key] = !settings[key]; look(); } });
function speed(by) { settings.rate = Math.round(Math.max(0.5, Math.min(3, settings.rate + by)) * 10) / 10; drawRate(); keep(); reader.refresh(); }
let menuFrom = null;
function showMenu(items, from, focusFirst) {
  closeMenu(); menuFrom = from; from.setAttribute("aria-expanded", "true");
  const m = $("menu");
  m.replaceChildren(...items.map((it) => {
    if (!it) return document.createElement("hr");
    const o = Array.isArray(it) ? { label: it[0], keys: it[1], run: it[2], ok: it[3] !== false } : { ok: true, ...it };
    const b = document.createElement("button"); b.type = "button"; b.disabled = !o.ok; b.setAttribute("role", "on" in o ? "menuitemcheckbox" : "menuitem");
    if ("on" in o) b.setAttribute("aria-checked", !!o.on);
    b.append(o.label); if (o.keys) { const k = document.createElement("kbd"); k.textContent = o.keys; b.append(k); }
    b.onmousedown = (e) => e.preventDefault(); // keep the selection in the page
    b.onclick = () => { closeMenu(); cur.el.focus({ preventScroll: true }); o.run(); };
    return b;
  }));
  m.hidden = false;
  const r = from.getBoundingClientRect(), up = r.top > innerHeight / 2;
  m.style.left = `${Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 6))}px`;
  m.style.top = `${up ? Math.max(4, r.top - m.offsetHeight - 4) : r.bottom + 3}px`;
  if (focusFirst) m.querySelector("button:not(:disabled)")?.focus();
}
function closeMenu() { if (!menuFrom) return; $("menu").hidden = true; menuFrom.setAttribute("aria-expanded", "false"); menuFrom = null; }
const names = Object.keys(MENUS);
$("menus").append(...names.map((n) => {
  const b = document.createElement("button"); b.type = "button"; b.textContent = n; b.dataset.menu = n;
  b.setAttribute("role", "menuitem"); b.setAttribute("aria-haspopup", "true"); b.setAttribute("aria-expanded", "false");
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = (e) => (menuFrom === b ? closeMenu() : showMenu(MENUS[n](), b, e.detail === 0));
  b.onmouseenter = () => { if (menuFrom?.dataset.menu && menuFrom !== b) showMenu(MENUS[n](), b); };
  return b;
}));
const openNamed = (n) => showMenu(MENUS[n](), $("menus").querySelector(`[data-menu=${n}]`), true);
$("menu").onkeydown = (e) => {
  const all = [...$("menu").querySelectorAll("button:not(:disabled)")], i = all.indexOf(document.activeElement);
  if (e.key === "ArrowDown") all[(i + 1) % all.length].focus();
  else if (e.key === "ArrowUp") all[(i - 1 + all.length) % all.length].focus();
  else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && menuFrom.dataset.menu) openNamed(names[(names.indexOf(menuFrom.dataset.menu) + (e.key === "ArrowRight" ? 1 : -1) + names.length) % names.length]);
  else if (e.key === "Tab") { closeMenu(); cur.el.focus(); } else return;
  e.preventDefault(); e.stopPropagation();
};
addEventListener("pointerdown", (e) => { if (menuFrom && !$("menu").contains(e.target) && !menuFrom.contains(e.target)) closeMenu(); });
const choice = (map, key) => Object.entries(map).map(([k, label]) => ({ label, on: cur[key] === k, run: () => { if (cur[key] !== k) { cur[key] = k; if (cur.handle || cur.saved) cur.recode = true; drawTabs(); drawStatus(); store(); } } }));
$("s-eol").onclick = (e) => showMenu(choice(EOLS, "eol"), e.currentTarget, e.detail === 0);
$("s-enc").onclick = (e) => showMenu(choice(ENCODINGS, "enc"), e.currentTarget, e.detail === 0);
$("s-zoom").onclick = () => zoom(0); $("newtab").onclick = () => addTab();

// ---------- keys ----------
const step = (d) => select(tabs[(tabs.indexOf(cur) + d + tabs.length) % tabs.length]);
const KEYS = {
  "C-n": () => addTab(), "C-t": () => addTab(), "CS-n": newWindow, "C-o": open, "C-s": () => save(), "CS-s": () => save(cur, true), "CA-s": saveAll, "C-p": print, "C-w": () => closeTab(cur),
  "C-f": () => openFind(false), "C-h": () => openFind(true), "C-g": goTo, "f3": () => find(1), "S-f3": () => find(-1), "f5": stampNow,
  "C-=": () => zoom(10), "C-+": () => zoom(10), "CS-+": () => zoom(10), "C--": () => zoom(-10), "C-0": () => zoom(0), "C-tab": () => step(1), "CS-tab": () => step(-1),
  "C-enter": toggleRead, "CS-enter": readAll, "A-f": () => openNamed("File"), "A-e": () => openNamed("Edit"), "A-v": () => openNamed("View"), "A-r": () => openNamed("Read"),
};
addEventListener("keydown", (e) => {
  if ($("ask").open || e.isComposing) return;
  if (e.key === "Escape") {
    if (menuFrom) { closeMenu(); cur.el.focus(); } else if (reader.state !== "idle") stopRead(); else if (!$("find").hidden) closeFind(); else return;
    return e.preventDefault();
  }
  const mods = `${e.ctrlKey || e.metaKey ? "C" : ""}${e.shiftKey ? "S" : ""}${e.altKey ? "A" : ""}`, run = KEYS[`${mods ? `${mods}-` : ""}${e.key.toLowerCase()}`];
  if (run) { e.preventDefault(); closeMenu(); run(); return; }
  if (e.key === "Tab" && !mods && e.target === cur?.el) { e.preventDefault(); insert("\t"); }
});

// ---------- start ----------
drawReader(); drawRate(); fillVoices();
mainWindow = await claim();
if (mainWindow) {
  const d = await db;
  const s = d && await new Promise((ok) => { const r = d.transaction("s").objectStore("s").get("session"); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
  for (const t of s?.tabs || []) addTab(t, false);
  if (tabs.length) select(tabs[s.at] || tabs[0]);
}
if (!tabs.length) addTab();
look(); ready = true;
window.launchQueue?.setConsumer(async (p) => { for (const h of p.files || []) await openHandle(h); });
if ("serviceWorker" in navigator && location.hostname !== "localhost") navigator.serviceWorker.register("sw.js").catch(() => {});
addEventListener("pagehide", () => reader.stop());
if (location.hostname === "localhost") window.__lp = { tabs, reader, settings, openFile, addTab, save, storeNow, readFrom, get cur() { return cur; } };

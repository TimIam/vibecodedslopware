// The lab: shifts, the bench panel, naming what you see, writing the report.
import { createScope } from "./scope.js"; import * as G from "./gem.js"; import * as S from "./stones.js"; import { pick, project } from "./pick.js"; import { sfx, sound } from "./audio.js";

const $ = (s, r = document) => r.querySelector(s), app = $("#app"), side = $("#side"), view = $("#view"), call = $("#call"), marks = $("#marks"), say = $("#say");
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const KEY = "loupe-hole.v1"; let save = { best: {} }; try { save = { best: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch {} const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };

const BASE = ["day", "dark", "bright", "fiber"], UV = [...BASE, "polar", "lw", "sw"], ALL = [...UV, "dv"], EVERY = Object.keys(S.TESTS);
// Minutes: bench time for the whole shift. Lamps are free except DiamondView; instruments cost what TESTS says.
export const DAYS = [
  { id: "d1", name: "Diamond, or not?", sub: "Four white and yellow stones", kinds: ["dnat", "cz", "hearly", "moiss"], fixed: true, lamps: BASE, tests: ["rfi", "probe"], min: 24 },
  { id: "d2", name: "Grown, not dug", sub: "Early lab diamonds. UV and polars arrive", kinds: ["cearly", "dnat", "hmod", "hearly"], lamps: UV, tests: ["probe", "spec", "ftir"], min: 44 },
  { id: "d3", name: "Seeing red", sub: "Rubies, and things sold as rubies", kinds: ["rnat", "rflame", "rglass", "redglass"], lamps: UV, tests: ["rfi", "spec", "xrf"], min: 44 },
  { id: "d4", name: "The good fakes", sub: "Modern lab diamonds. DiamondView arrives", kinds: ["cmod", "dnat2", "ddrill", "dfill", "hmod"], lamps: ALL, tests: EVERY, min: 80, scam: true },
  { id: "d5", name: "Red, but harder", sub: "Furnaces, flux, autoclaves and powder", kinds: ["rheat", "rflux", "rhydro", "rsinter", "spinel"], lamps: ALL, tests: EVERY, min: 72 },
  { id: "d6", name: "Blue and green", sub: "Sapphires and emeralds", kinds: ["snat", "sflame", "enat", "ehydro", "eflux", "sheat"], lamps: ALL, tests: EVERY, min: 84 },
];
const WALKIN = { id: "walkin", name: "Walk-ins", sub: "Five random stones, every tool", lamps: ALL, tests: EVERY, min: 75 };
const TRAYS = [["Diamond: natural, early and modern", ["dnat", "dnat2", "hearly", "cearly", "hmod", "cmod"]], ["Diamond: treated and pretend", ["ddrill", "dfill", "moiss", "cz"]], ["Ruby", ["rnat", "rheat", "rglass", "rflame", "rsinter", "rflux", "rhydro", "spinel", "redglass"]], ["Sapphire and emerald", ["snat", "sheat", "sflame", "enat", "eflux", "ehydro"]]];
const CLAIMS = {
  white: ["My aunt's ring. The family says it's a natural diamond.", "Bought online as a natural diamond. The price was suspiciously good.", "Dealer parcel, invoiced as natural.", "Estate sale, no papers. Is it a diamond?", "He says it's real. I'd like to know what he means by real."],
  red: ["Sold to me as a natural, unheated ruby.", "Came out of a brooch from the 1920s.", "Picked up on holiday. The shop gave me a certificate it printed itself.", "Dealer parcel, invoiced as ruby.", "It was forty dollars. Tell me I'm a genius."],
  blue: ["Sold as a natural Ceylon sapphire.", "Grandfather's signet ring. He said it was a sapphire.", "Dealer parcel, invoiced as sapphire."],
  green: ["Sold as Colombian emerald, no treatment.", "From a necklace. The jeweler wouldn't look me in the eye.", "Dealer parcel, invoiced as natural emerald."],
};
const LETTERS = {
  natural: "You called a natural stone lab-grown. The owner sold it on your word for a tenth of its price, and now has a lawyer.",
  lab: "You passed a lab-grown stone as natural. It sold at the natural price, got tested again, and came back with your name on it.",
  species: "It isn't even the right material. The client's jeweler noticed in about four seconds.",
  treat: "You had the stone right but missed what was done to it. That has to be on the report.",
  method: "Lab-grown, yes, but grown a different way from what you wrote.",
};
const POOL = {
  white: ["crystal", "pinpoints", "feather", "needle", "metal", "carbon", "drill", "flash", "bubble"], color: ["crystal", "silk", "brokensilk", "fingerprint", "halo", "bubble", "veil", "platinum", "threephase", "nailhead", "flash", "pinpoints"],
  polar: ["strainnat", "straincvd", "nostrain", "aggregate"], dv: ["rings", "sectors", "layers", "striae", "zoning", "chevron", "grains"], sw: ["orange", "sectors", "chalky", "striae"], off: ["afterglow", "orange"], growth: ["striae", "zoning", "chevron", "grains", "swirl", "sectors", "doubling", "roiled"],
};
const LAMPKEY = Object.keys(S.LAMPS), LAMPC = { lw: "#8a6cff", sw: "#6a4dff", dv: "#5cc3ff", polar: "#d7dde0", day: "#fff" };

side.innerHTML = `<div class="paper"><h2>Warming up the lamp</h2><p>The first visit can take several seconds. After that it is quick.</p></div>`;
const scope = await createScope(view, { onLost: () => { side.innerHTML = `<div class="paper"><h2>The microscope lost power</h2><p>The browser dropped the graphics context. Reload the page to carry on.</p></div>`; } });
if (!scope) side.innerHTML = `<div class="paper"><h2>No microscope here</h2><p>This game needs WebGL 2. Try a current version of Chrome, Edge, Firefox or Safari.</p></div>`;

let mode = "title", day = null, stones = [], at = 0, notes = [], tests = [], dvOn = false, used = 0, results = [], ans = {}, spin = true, vaultKind = "dnat", coach = 0, moved = {}, plots = {}, fly = null, glowT = 0;
const cur = () => stones[at], calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- the scope ----------
const MIN = 7, MAX = 80, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function tell(t, ms = 3200) { say.textContent = t; say.classList.add("on"); clearTimeout(tell.t); tell.t = setTimeout(() => say.classList.remove("on"), ms); }
function sync() { $("#focus").value = scope.focus; $("#focusv").textContent = (scope.focus * scope.stone.radius).toFixed(2); $("#zoom").value = Math.log(scope.mag / MIN) / Math.log(MAX / MIN); $("#zoomv").textContent = Math.round(scope.mag) + "x"; scope.touch(); place(); }
function setLamp(id, quiet) {
  if (id === "dv" && mode === "shift" && !dvOn) { dvOn = true; spend(S.LAMPS.dv.min); }
  scope.mode = id; scope.glow = 0; glowT = 0; moved.lamp = (moved.lamp || 0) + 1; if (id === "dark") moved.dark = 1; if (!quiet) sfx.lamp(); lamps(); scope.touch(); closeCall(); coachStep();
}
function lampOff() { sfx.lamp(); scope.mode = "off"; scope.glow = 1; glowT = performance.now(); lamps(); scope.touch(); }
function lamps() {
  const list = mode === "vault" ? ALL : day?.lamps || BASE, uv = ["sw", "lw", "off"].includes(scope.mode);
  $("#lamps").innerHTML = list.map((k) => `<button type="button" data-lamp="${k}" aria-pressed="${scope.mode === k}" style="--c:${LAMPC[k] || "var(--lamp)"}">${S.LAMPS[k].name}${S.LAMPS[k].min && mode === "shift" && !dvOn ? ` <small>${S.LAMPS[k].min} min</small>` : ""}</button>`).join("")
    + (uv ? `<button type="button" data-off aria-pressed="${scope.mode === "off"}" style="--c:#223">Lamp off</button>` : "") + `<span class="gap"></span><button type="button" data-wet aria-pressed="${scope.immersed}" style="--c:#9dbfd8" title="Dunk the stone in a high-index liquid. Facet reflections drop away so you can see growth lines.">Immersion</button>`;
}
$("#lamps").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.lamp) setLamp(b.dataset.lamp); else if ("off" in b.dataset) lampOff(); else { scope.immersed = !scope.immersed; sfx.lamp(); lamps(); scope.touch(); place(); } };
$("#focus").oninput = (e) => { fly = null; scope.focus = +e.target.value; moved.focus = 1; sync(); coachStep(); };
$("#zoom").oninput = (e) => { fly = null; scope.mag = MIN * Math.pow(MAX / MIN, +e.target.value); if (scope.mag > 20) moved.zoom = 1; sync(); coachStep(); };
$("#snd").onclick = () => { const on = sound.toggle(); $("#snd").setAttribute("aria-pressed", on); }; if (!sound.on) { $("#snd").setAttribute("aria-pressed", false); }

function uvAt(e) { const r = view.getBoundingClientRect(); return [(e.clientX - r.left - r.width / 2) / Math.min(r.width, r.height), -(e.clientY - r.top - r.height / 2) / Math.min(r.width, r.height)]; }
function limitPan() { const l = Math.hypot(...scope.pan); if (l > 1.15) scope.pan = scope.pan.map((v) => v * 1.15 / l); }
function zoomAt(k, uv = [0, 0]) { fly = null; const f0 = scope.fov(); scope.mag = clamp(scope.mag * k, MIN, MAX); const d = f0 - scope.fov(); scope.pan = [scope.pan[0] + uv[0] * d, scope.pan[1] + uv[1] * d]; limitPan(); if (scope.mag > 20) moved.zoom = 1; sync(); coachStep(); }
function tilt(dx, dy) { fly = null; scope.rot = G.ortho(G.mm(G.mm(G.rotY(dx), G.rotX(-dy)), scope.rot)); moved.tilt = 1; sync(); }
function turn(a) { fly = null; scope.rot = G.ortho(G.mm(G.rotZ(a), scope.rot)); const c = Math.cos(a), s = Math.sin(a), p = scope.pan; scope.pan = [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; turn.a = (turn.a || 0) - a; $("#ring").style.setProperty("--turn", turn.a + "rad"); sync(); }

const ptr = new Map(); let drag = 0, pinch = 0;
view.addEventListener("pointerdown", (e) => { if (mode === "title") return; view.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY, e.button || (e.shiftKey ? 2 : 0)]); drag = 0; pinch = 0; closeCall(); });
view.addEventListener("pointermove", (e) => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], w = view.getBoundingClientRect().width; drag += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY;
  if (drag < 5) return;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoomAt(d / pinch); pinch = d; scope.pan = [scope.pan[0] - dx / w * scope.fov() / 2, scope.pan[1] + dy / w * scope.fov() / 2]; limitPan(); sync(); }
  else if (p[2]) { fly = null; scope.pan = [scope.pan[0] - dx / w * scope.fov(), scope.pan[1] + dy / w * scope.fov()]; limitPan(); sync(); }
  else { const k = 2.4 / w * Math.min(1, 1.6 / Math.sqrt(scope.mag / 8)); tilt(dx * k, -dy * k); }
});
const up = (e) => { const p = ptr.get(e.pointerId); ptr.delete(e.pointerId); if (p && e.type === "pointerup" && drag < 6 && !p[2] && !ptr.size) click(e); if (p && drag >= 6) coachStep(); };
view.addEventListener("pointerup", up); view.addEventListener("pointercancel", up); view.addEventListener("contextmenu", (e) => e.preventDefault());
view.addEventListener("wheel", (e) => { if (mode === "title") return; e.preventDefault(); const d = e.deltaY || e.deltaX; if (e.shiftKey) { scope.focus = clamp(scope.focus - Math.sign(d) * 0.35 / scope.mag, -0.75, 1.05); moved.focus = 1; sync(); coachStep(); } else zoomAt(Math.exp(-clamp(d, -120, 120) * 0.0016), uvAt(e)); }, { passive: false });
{ let last = null; const ring = $("#ring"), ang = (e) => { const r = ring.getBoundingClientRect(); return Math.atan2(-(e.clientY - r.top - r.height / 2), e.clientX - r.left - r.width / 2); };
  ring.addEventListener("pointerdown", (e) => { if (mode === "title") return; ring.setPointerCapture(e.pointerId); last = ang(e); }); ring.addEventListener("pointermove", (e) => { if (last == null) return; const a = ang(e); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turn(d); last = a; }); const end = () => { last = null; }; ring.addEventListener("pointerup", end); ring.addEventListener("pointercancel", end); }
addEventListener("keydown", (e) => {
  if (e.key === "Escape") return closeCall(true); if (mode === "title" || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  const f = scope.fov() * 0.06, k = e.key.toLowerCase(), go = { w: () => { scope.focus = clamp(scope.focus + 0.25 / scope.mag, -0.75, 1.05); moved.focus = 1; sync(); coachStep(); }, s: () => { scope.focus = clamp(scope.focus - 0.25 / scope.mag, -0.75, 1.05); moved.focus = 1; sync(); coachStep(); }, q: () => turn(0.06), e: () => turn(-0.06), "+": () => zoomAt(1.12), "=": () => zoomAt(1.12), "-": () => zoomAt(1 / 1.12), i: () => $("[data-wet]").click() };
  if (document.activeElement === view || document.activeElement === document.body) Object.assign(go, { arrowleft: () => pan(-f, 0), arrowright: () => pan(f, 0), arrowup: () => pan(0, f), arrowdown: () => pan(0, -f) });
  const list = mode === "vault" ? ALL : day?.lamps || BASE; if (/^[1-8]$/.test(k) && list[k - 1]) { setLamp(list[k - 1]); return; }
  if (go[k]) { e.preventDefault(); go[k](); }
});
function pan(x, y) { fly = null; scope.pan = [scope.pan[0] + x, scope.pan[1] + y]; limitPan(); sync(); }
function home() { scope.rot = G.I3; scope.pan = [0, 0]; scope.mag = 9; scope.focus = 0.25; scope.immersed = false; scope.mode = "day"; scope.glow = 0; turn.a = 0; $("#ring").style.setProperty("--turn", "0rad"); fly = null; }

function flyTo(to) { if (to.lamp) { if (to.lamp === "off") { scope.mode = "off"; scope.glow = 1; glowT = performance.now() + 900; } else scope.mode = to.lamp; } scope.immersed = !!to.wet; lamps(); closeCall();
  fly = { t: 0, a: { pan: scope.pan, focus: scope.focus, lm: Math.log(scope.mag), rot: scope.rot }, b: to }; if (calm) fly.t = 0.999; scope.touch(); if (innerWidth < 900) scrollTo({ top: 0, behavior: "smooth" }); }
function showFeature(f, lamp) { const st = scope.stone, rot = f.tag === "drill" ? G.rotX(-0.45) : G.I3, big = Math.max(...f.s), a = G.aim(G.CUTS[st.cut], rot, f.c, st.n, 1), dots = f.name === "silk" || f.name === "cloud"; flyTo({ pan: [a.x, a.y], focus: a.focus, rot, mag: clamp(90 / st.radius / (big * (dots ? 2.2 : 6)), 18, 70), lamp: lamp || (["metal", "platinum"].includes(f.tag) ? "fiber" : "dark") }); }
function showTag(tag) { const st = scope.stone, f = st.features.filter((x) => x.tag === tag).sort((a, b) => Math.max(...b.s) - Math.max(...a.s))[0]; if (f) return showFeature(f);
  const lamp = ["dv", "polar", "bright", "off", "sw"].find((m) => st.pats[m] === tag) || "dark"; const d = tag === "doubling"; flyTo({ pan: d ? [0, 0.1] : [0, 0], focus: d ? -0.1 : 0.15, rot: d ? G.rotX(-0.42) : G.I3, mag: d ? 20 : 11, lamp: d ? "dark" : lamp, wet: lamp === "bright" && !d }); }

function place() { // rings around what you've named
  if (mode !== "shift" || !notes.length) { marks.innerHTML = ""; return; } const f = scope.fov(); let h = "";
  notes.forEach((n, i) => { if (!n.feature) return; const a = project(scope, n.feature); if (!a) return; const x = (a.x - scope.pan[0]) / f, y = (a.y - scope.pan[1]) / f; if (Math.hypot(x, y) < 0.48) h += `<i data-n="${i + 1}" style="left:${50 + x * 100}%;top:${50 - y * 100}%"></i>`; }); marks.innerHTML = h;
}

// ---------- naming ----------
function closeCall(focus) { if (call.hidden) return; call.hidden = true; if (focus) view.focus(); }
function click(e) {
  if (mode !== "shift" && mode !== "vault") return; view.focus({ preventScroll: true }); const uv = uvAt(e); if (Math.hypot(...uv) > 0.5) return; const st = scope.stone, f = scope.fov(), hit = pick(scope, scope.pan[0] + uv[0] * f, scope.pan[1] + uv[1] * f), m = scope.mode;
  if (hit.miss === "off") return tell("That's the bench. The stone is over there.");
  const glowing = ["lw", "sw", "dv", "off", "polar"].includes(m);
  if (hit.inscription) { tell(`It reads: ${st.inscription}`, 5000); if (mode === "shift") addNote("inscription", "inscription"); return; }
  if (hit.feature && !glowing) return ask(e, S.TAGS[hit.feature.tag] && POOL[st.family === "white" ? "white" : "color"], hit.feature.tag, hit.feature, hit.reflection);
  let tag = st.pats[m];
  if (!glowing && hit.miss === "blur") return tell("Something's there, but it's out of focus. Try W and S."); if (!glowing && hit.miss === "small") return tell("Too small to call at this power. Zoom in.");
  if (tag === "doubling" && (hit.tilt < 0.25 || scope.mag < 14)) tag = null;
  if (tag) return ask(e, POOL[POOL[m] ? m : "growth"], tag, null);
  if (m === "polar" && st.strain === 3) return tell("It goes light and dark four times as you turn it. One doubly refractive crystal, natural or not.", 4600);
  if (m === "off") return tell(scope.glow > 0.2 ? "Dark straight away. No afterglow." : "Dark. Turn the UV back on to try again."); if (glowing) return tell("Nothing telling in this glow. Compare it with the reference trays.");
  tell("Nothing to call here. Try another depth, or another lamp.");
}
function ask(e, pool, tag, feature, refl) {
  if (mode === "vault") { tell(`${S.TAGS[tag].name}. ${S.TAGS[tag].is}`, 6500); return; }
  const old = notes.findIndex((n) => (feature ? n.feature === feature : !n.feature && n.truth === tag)); const list = pool.includes(tag) ? pool : [...pool, tag];
  call.innerHTML = `<button class="x" type="button" aria-label="Close">×</button><h3>${feature ? "What is this?" : "What does this pattern show?"}</h3><div class="opts">${list.map((t) => `<button type="button" data-t="${t}" title="${esc(S.TAGS[t].is)}">${S.TAGS[t].name}</button>`).join("")}</div>${refl ? "<p style='margin-top:8px;color:var(--pencil)'>You're looking at its reflection in a back facet. It still counts.</p>" : ""}`;
  call.hidden = false; const s = $("#stage").getBoundingClientRect(), w = call.offsetWidth, h = call.offsetHeight; call.style.left = clamp(e.clientX - s.left + 18, 4, Math.max(4, s.width - w - 4)) + "px"; call.style.top = clamp(e.clientY - s.top - h / 2, 4, Math.max(4, s.height - h - 4)) + "px"; $(".opts button", call).focus({ preventScroll: true });
  call.onclick = (ev) => { const b = ev.target.closest("button"); if (!b) return; if (b.dataset.t) { if (old >= 0) notes.splice(old, 1); addNote(b.dataset.t, tag, feature); } closeCall(true); };
}
function addNote(tag, truth, feature) { if (tag === "inscription" && notes.some((n) => n.tag === tag)) return; notes.push({ tag, truth, feature, view: { pan: scope.pan, focus: scope.focus, mag: scope.mag, rot: scope.rot, lamp: scope.mode, wet: scope.immersed } }); moved.tag = 1; sfx.tag(); panel(); place(); coachStep(); }

// ---------- panels ----------
function plot(st, ns) {
  const k = st.cut; plots[k] ||= G.facets(G.CUTS[k]).filter((f) => f.n[2] > 0.05).map((f) => "M" + f.pts.map((p) => `${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join("L") + "Z").join("");
  const g = G.CUTS[k].gird, rim = g ? `<ellipse rx="${G.CUTS[k].ax}" ry="1" fill="none" stroke="#8fa0ab" stroke-width=".012"/>` : "", r = k === "step" ? 1.16 : 1.1;
  return `<svg class="plot" viewBox="${-r} ${-r} ${2 * r} ${2 * r}" role="img" aria-label="Plot of what you've named">${rim}<path d="${plots[k]}"/>${ns.map((n, i) => n.feature ? `<circle cx="${n.feature.c[0]}" cy="${-n.feature.c[1]}" r=".05"/><text x="${n.feature.c[0] + 0.07}" y="${-n.feature.c[1] - 0.05}">${i + 1}</text>` : "").join("")}</svg>`;
}
const left = () => day.min - used;
function spend(m) { used += m; panel(); }
function specs(st) { return `<dl class="spec"><dt>Weight</dt><dd>${st.ct.toFixed(2)} ct</dd><dt>Width</dt><dd>${st.mm.toFixed(2)} mm</dd>${st.family === "white" && st.color ? `<dt>Color</dt><dd>${st.color}</dd><dt>Finish</dt><dd>Excellent</dd>` : ""}</dl>`; }
function reading(st, id) { return `<div class="read"><strong>${S.TESTS[id].name}</strong>${id === "spec" ? `<canvas width="640" height="68" data-spec aria-hidden="true"></canvas>` : id === "rfi" ? `<canvas width="640" height="68" data-rfi aria-hidden="true"></canvas>` : ""}${esc(st[id])}</div>`; }
function drawReads(st) {
  for (const c of side.querySelectorAll("[data-spec]")) { const x = c.getContext("2d"), W = c.width, H = c.height, X = (nm) => (nm - 400) / 350 * W, g = x.createLinearGradient(0, 0, W, 0); [[0, "#30106a"], [0.12, "#2a35d8"], [0.25, "#1796d6"], [0.34, "#17b55a"], [0.48, "#b8d61c"], [0.55, "#f2c21a"], [0.64, "#ee6a14"], [0.78, "#c81414"], [1, "#3a0404"]].forEach(([o, k]) => g.addColorStop(o, k)); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (st.family === "red" && !st.blueCut) { x.fillStyle = "#000c"; x.fillRect(X(505), 0, X(595) - X(505), H); } if (st.blueCut) { const b = x.createLinearGradient(0, 0, X(st.blueCut), 0); b.addColorStop(0, "#000f"); b.addColorStop(0.7, "#000c"); b.addColorStop(1, "#0000"); x.fillStyle = b; x.fillRect(0, 0, X(st.blueCut), H); }
    for (const [nm, w] of st.lines) { x.fillStyle = `rgba(0,0,0,${0.35 + w * 0.2})`; x.fillRect(X(nm) - w, 0, w * 2, H); } }
  for (const c of side.querySelectorAll("[data-rfi]")) { const x = c.getContext("2d"), W = c.width, H = c.height, X = (n) => (n - 1.5) / 0.32 * W; x.fillStyle = "#cfe3a8"; x.fillRect(0, 0, W, H); const e = { diamond: 1.81, moissanite: 1.81, cz: 1.81, glass: 1.62, spinel: 1.718, ruby: 1.766, sapphire: 1.766, emerald: st.kind === "eflux" ? 1.562 : st.kind === "ehydro" ? 1.574 : 1.58 }[st.species], b = st.bi > 0 && st.species !== "moissanite" ? st.bi / 2 : 0; x.fillStyle = "#2c3a24"; x.fillRect(0, 0, X(e - b), H); if (b) { x.fillStyle = "#6f8655"; x.fillRect(X(e - b), 0, X(e + b) - X(e - b), H); } x.fillStyle = "#e9f2d8"; x.font = "600 20px 'Sometype Mono',monospace"; for (let n = 1.5; n < 1.82; n += 0.05) { x.fillStyle = n < e ? "#e9f2d8" : "#26301f"; x.fillRect(X(n), 0, 2, 16); x.fillText(n.toFixed(2), X(n) + 6, 20); } }
}
function panel() {
  if (mode !== "shift") return; const st = cur(), low = left() < 0; app.dataset.screen = "shift"; const y = side.scrollTop;
  side.innerHTML = `<div class="paper"><h2>Stone ${at + 1} of ${stones.length}</h2><p>“${esc(st.claim)}”</p><div class="parcel">${specs(st)}${plot(st, notes)}</div></div>
  <div class="coach" id="coach" hidden></div>
  <section><h3>What you've found <small>${notes.length || ""}</small></h3>${notes.length ? `<ol class="notes">${notes.map((n, i) => `<li><b>${i + 1}</b><button class="go" type="button" data-go="${i}" title="Look again">${S.TAGS[n.tag].name}</button><button type="button" data-del="${i}" aria-label="Remove ${S.TAGS[n.tag].name}">×</button></li>`).join("")}</ol>` : `<p class="empty">Nothing yet. Click something in the scope to name it.</p>`}</section>
  <section class="tests"><h3 style="margin:0">Instruments <small style="${low ? "color:#ff9d8a" : ""}">${low ? `${-left()} min overtime` : `${left()} min left`}</small></h3>${day.tests.map((id) => tests.includes(id) ? reading(st, id) : `<button type="button" data-test="${id}">${S.TESTS[id].name}<small>${S.TESTS[id].min} min</small></button>`).join("")}</section>
  <button class="go1" type="button" data-report>Write the report</button><div class="row"><button class="plain" type="button" data-center>Re-center stone</button><button class="plain" type="button" data-quit>Leave shift</button></div>`;
  side.scrollTop = y; drawReads(st); coachStep();
}
function report() {
  const st = cur(), n = S.needs(ans.species, ans.origin, ans.treat), q = (key, label, list) => `<fieldset class="q"><legend>${label}</legend><div>${list.map(([v, t]) => `<button type="button" data-k="${key}" data-v="${v}" aria-pressed="${ans[key] === v}">${t}</button>`).join("")}</div></fieldset>`;
  const tr = n.origin && ans.origin && S.treatsFor(ans.species, ans.origin), done = ans.species && (!n.origin || ans.origin) && (!tr || ans.treat) && (!n.clarity || ans.clarity); mode = "report";
  side.innerHTML = `<div class="paper"><h2 style="margin-bottom:12px">Your report</h2>${q("species", "What is it?", S.speciesFor[st.family].map((s) => [s, S.SPECIES[s]]))}${n.origin ? q("origin", "Where did it form?", S.originsFor[ans.species].map((s) => [s, S.ORIGINS[s]])) : ""}${tr ? q("treat", ans.species === "diamond" && ans.origin !== "natural" ? "Which era?" : "Any treatment?", tr.map((s) => [s, S.TREATS[s]])) : ""}
  ${n.clarity ? q("clarity", ans.origin === "natural" ? "Clarity, judged at 10x" : "Lab-grown quality", n.clarity.map((s) => [s, s])) + `<p>${ans.origin === "natural" ? "VVS: hard to see at 10x. VS: minor. SI: easy at 10x. I: you can see it without the scope." : "Premium: VVS or better, color D. Standard: VS or better, color J or better. Anything less gets no assessment."}</p>` : ""}</div>
  <button class="go1" type="button" data-sign ${done ? "" : "disabled"}>Sign it</button><button class="plain" type="button" data-back>Back to the bench</button>`;
}
function sign() {
  const st = cur(), t = S.truth(st), has = st.diag.filter((d) => st.features.some((f) => f.tag === d) || Object.entries(st.pats).some(([m, v]) => v === d && (day.lamps.includes(m) || (m === "off" && day.lamps.includes("sw"))))), r = S.score(st, ans, notes, tests, clamp(has.length + st.proof.filter((x) => day.tests.includes(x)).length, 1, 2)); results.push(r.total); mode = "result"; sfx.stamp(); marks.innerHTML = ""; const good = r.total >= 70;
  const why = ans.species !== t.species ? LETTERS.species : t.origin && ans.origin !== t.origin ? (t.origin === "natural" ? LETTERS.natural : ans.origin === "natural" ? LETTERS.lab : LETTERS.method) : t.treat && ans.treat !== t.treat && t.origin === "natural" ? LETTERS.treat : "";
  side.innerHTML = `<div class="paper cert"><span class="stamp ${good ? "" : "bad"}">${good ? "Stands" : "Recalled"}</span><div class="total">${r.total}<small>/100</small></div><h2 style="margin:12px 0 4px">${st.title}</h2><p>${st.how}</p>
  <table class="marks"><tbody>${r.rows.map((x) => `<tr><td><span>${x.label}</span><b>${x.pts === x.max || x.label === "Evidence" ? esc(x.you) : `<s>${esc(x.you)}</s><br>${esc(x.was)}`}</b></td><td>${x.pts}/${x.max}</td></tr>`).join("")}</tbody></table>${st.scam ? `<p style="margin-top:12px"><b style="color:var(--ink)">The girdle said ${esc(st.inscription)}.</b> It was a forgery. Real labs have caught lab-grown diamonds carrying the number of a natural one.</p>` : ""}${why ? `<p style="margin-top:12px">${why}</p>` : ""}</div>
  ${notes.some((n) => n.tag !== n.truth) ? `<section><h3>Misread</h3>${notes.filter((n) => n.tag !== n.truth).map((n) => `<p class="empty">You called a ${S.TAGS[n.truth].name.toLowerCase()} “${S.TAGS[n.tag].name.toLowerCase()}”.</p>`).join("")}</section>` : ""}
  <div class="paper"><h2 style="font-size:17px;margin-bottom:8px">What gives it away</h2><div class="finds">${has.map((d) => `<button type="button" data-show="${d}">${S.TAGS[d].name}${r.good.includes(d) ? " ✓" : ""}<span>${S.TAGS[d].is}</span></button>`).join("")}</div></div>
  <button class="go1" type="button" data-next>${at + 1 < stones.length ? "Next stone" : "End the shift"}</button>`; side.scrollTop = 0; $("[data-next]", side).focus({ preventScroll: true });
}
const letter = (s) => (s >= 93 ? "A+" : s >= 85 ? "A" : s >= 75 ? "B" : s >= 62 ? "C" : s >= 45 ? "D" : "F");
function endShift() {
  mode = "end"; const avg = Math.round(results.reduce((a, b) => a + b, 0) / results.length), over = Math.max(0, -left()), score = Math.max(0, avg - Math.min(15, Math.ceil(over / 2))), best = save.best[day.id]; const next = DAYS[DAYS.indexOf(day) + 1];
  if (best == null || score > best) { save.best[day.id] = score; store(); } sfx.paper();
  side.innerHTML = `<div class="paper cert"><div class="total">${letter(score)}</div><h2 style="margin:12px 0 6px">${day.name}</h2><p>${{ A: "Dealers will start asking for you by name.", B: "Solid work. A couple of reports might come back.", C: "Mostly right. Mostly isn't a word people like on a certificate.", D: "The lab is sending some of these to someone else.", F: "You'd have done better flipping a coin, and coins are cheaper." }[letter(score)[0]]}</p>
  <table class="marks"><tbody>${results.map((r, i) => `<tr><td><span>Stone ${i + 1}</span><b>${stones[i].title}</b></td><td>${r}</td></tr>`).join("")}${over ? `<tr><td><b>${over} min overtime</b></td><td>-${avg - score}</td></tr>` : ""}<tr><td><b>Shift score</b></td><td>${score}</td></tr></tbody></table></div>
  ${next ? `<button class="go1" type="button" data-day="${next.id}">Next shift: ${next.name}</button>` : `<button class="go1" type="button" data-day="walkin">Take walk-ins</button>`}<button class="plain" type="button" data-day="${day.id}">Work this shift again</button><button class="plain" type="button" data-title>Back to the front desk</button>`; side.scrollTop = 0;
}
function title() {
  mode = "title"; app.dataset.screen = "title"; day = null; notes = []; home(); scope.mode = "day"; scope.mag = 9.5; const k = ["dnat", "rnat", "snat", "enat"][Math.floor(Math.random() * 4)]; scope.load(S.makeStone(k, 5, { grade: 3 })); marks.innerHTML = ""; closeCall(); say.classList.remove("on");
  side.innerHTML = `<div class="title"><h1>Loupe<br>Hole</h1><p>You run the microscope at a small gem lab. People bring you stones and stories. Find out which stories are true.</p></div>
  <div class="days">${[...DAYS, WALKIN].map((d) => { return `<button type="button" data-day="${d.id}"><b>${d.name}</b><span>${d.sub}</span><em>${save.best[d.id] != null ? letter(save.best[d.id]) : ""}</em></button>`; }).join("")}</div>
  <button class="plain" type="button" data-vault>Browse the reference trays</button><p class="empty" style="font-size:15px">For learning and fun. Don't buy or sell a stone on what a game told you.</p>`; side.scrollTop = 0; scope.touch();
}
function start(id, seed = (Math.random() * 1e9) | 0) {
  day = [...DAYS, WALKIN].find((d) => d.id === id); const r = S.rng(seed); let ks = day.kinds ? [...day.kinds] : []; if (!day.kinds) { const all = Object.keys(S.KINDS); while (ks.length < 5) { const k = r.pick(all); if (!ks.includes(k)) ks.push(k); } }
  if (!day.fixed) for (let i = ks.length - 1; i > 0; i--) { const j = r.i(0, i); [ks[i], ks[j]] = [ks[j], ks[i]]; }
  const said = new Set(); stones = ks.map((k, i) => {
    const scam = (day.scam && k === "cmod") || (!day.kinds && ["cmod", "hmod"].includes(k) && r.chance(0.5)), lab = !scam && ["cmod", "hmod"].includes(k) && r.chance(day.scam ? 0 : 0.4), nat = k.startsWith("dnat") && r.chance(0.4), st = S.makeStone(k, r.i(1, 1e6), { inscription: lab ? "lab" : scam || nat ? "gia" : null, grade: day.fixed && i === 0 ? 7 : undefined }); st.scam = scam;
    let c; do c = r.pick(CLAIMS[st.family]); while (said.has(c) && said.size < CLAIMS[st.family].length); said.add(c); st.claim = scam ? "Natural diamond. It even has the lab's number lasered on the edge." : c; return st; });
  at = -1; results = []; used = 0; coach = id === "d1" && save.best.d1 == null ? 1 : 0; nextStone();
}
function nextStone() { at++; if (at >= stones.length) return endShift(); notes = []; tests = []; dvOn = false; ans = {}; moved = {}; if (at > 0) coach = 0; mode = "shift"; home(); scope.load(cur()); lamps(); sync(); sfx.paper(); side.scrollTop = 0; panel(); }
function vault(k = vaultKind) {
  const keep = mode === "vault"; mode = "vault"; app.dataset.screen = "vault"; vaultKind = k; if (!keep) { home(); day = null; notes = []; } const st = S.makeStone(k, 3); fly = null; scope.load(st); lamps(); sync();
  const seen = [...new Set([...st.features.map((f) => f.tag), ...Object.values(st.pats)])], y = keep ? side.scrollTop : 0;
  side.innerHTML = `<div><h2>Reference trays</h2><p class="empty" style="margin-top:6px">Known stones to compare. The lamp and zoom stay put when you switch, so you can flip between two.</p></div>
  ${TRAYS.map(([t, l]) => `<section class="tray"><h3 style="margin:0">${t}</h3>${l.map((x) => `<button type="button" data-ref="${x}" aria-pressed="${x === k}">${S.KINDS[x].title}</button>${x === k ? `<div class="paper" style="margin:2px 0 8px"><p>${st.how}</p><div class="finds" style="margin-top:12px">${seen.map((d) => `<button type="button" data-show="${d}">${S.TAGS[d].name}<span>${S.TAGS[d].is}</span></button>`).join("")}</div></div>${["rfi", "probe", "spec", "ftir", "xrf"].filter((q) => st[q]).map((q) => reading(st, q)).join("")}` : ""}`).join("")}</section>`).join("")}
  <button class="plain" type="button" data-title>Back to the front desk</button>`; side.scrollTop = y; drawReads(st);
}
side.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
  if (d.day) start(d.day); else if ("vault" in d) vault(); else if (d.ref) { sfx.paper(); vault(d.ref); } else if ("title" in d) title(); else if ("quit" in d) { if (b.dataset.sure) title(); else { b.dataset.sure = 1; b.textContent = "Really leave?"; } }
  else if (d.test) { tests.push(d.test); sfx.test(); spend(S.TESTS[d.test].min); moved.test = 1; coachStep(); } else if (d.go) flyTo(notes[d.go].view); else if (d.del) { notes.splice(+d.del, 1); panel(); place(); }
  else if ("center" in d) { const m = scope.mode; home(); scope.mode = m; lamps(); sync(); } else if ("report" in d) { closeCall(); report(); side.scrollTop = 0; } else if ("back" in d) { mode = "shift"; panel(); }
  else if (d.k) { const o = ["species", "origin", "treat", "clarity"]; ans[d.k] = d.v; for (const x of o.slice(o.indexOf(d.k) + 1)) delete ans[x]; sfx.tick(); report(); $(`[data-k="${d.k}"][data-v="${d.v}"]`, side)?.focus({ preventScroll: true }); }
  else if ("sign" in d) sign(); else if ("next" in d) nextStone(); else if (d.show) { sfx.lamp(); showTag(d.show); }
});
const COACH = [["dark", "Switch the lamp to <b>Darkfield</b>. The stone goes dark and anything inside it lights up."], ["zoom", "<b>Scroll</b> over a bright speck to zoom in on it, to 25x or so. Drag to tilt the stone."], ["focus", "Everything has a depth. Press <b>W</b> and <b>S</b>, or use the Focus slider, until it's sharp."], ["tag", "<b>Click</b> it and say what it is."], ["test", "Now run the <b>Diamond probe</b>. Instruments cost bench time."], [null, "Two solid findings are enough to back a report. Write it when you're ready."]];
function coachStep() { const el = $("#coach"); if (!el || !coach || mode !== "shift") return; const s = COACH.find(([k]) => !k || !moved[k]); el.hidden = false; if (el.dataset.k !== String(s[0])) { el.dataset.k = s[0]; el.innerHTML = s[1]; } }

// ---------- loop ----------
let prev = 0;
function frame(now) {
  const dt = Math.min(50, now - prev); prev = now;
  if (mode === "title" && spin && !calm) { const t = now / 1000; scope.rot = G.mm(G.rotX(Math.sin(t * 0.31) * 0.3 - 0.12), G.mm(G.rotY(Math.sin(t * 0.23) * 0.34), G.rotZ(t * 0.1))); scope.touch(); }
  if (fly) { fly.t = Math.min(1, fly.t + dt / 750); const k = fly.t * fly.t * (3 - 2 * fly.t), a = fly.a, b = fly.b, l = (x, y) => x + (y - x) * k; scope.pan = [l(a.pan[0], b.pan[0]), l(a.pan[1], b.pan[1])]; scope.focus = l(a.focus, b.focus); scope.mag = Math.exp(l(a.lm, Math.log(b.mag))); scope.rot = k === 1 ? b.rot : G.ortho(a.rot.map((r, i) => r.map((v, j) => l(v, b.rot[i][j])))); if (fly.t === 1) fly = null; sync(); }
  if (scope.mode === "off" && scope.glow > 0.01) { scope.glow = Math.min(1, Math.exp(-(now - glowT) / 2600)); scope.touch(); }
  scope.render(now); requestAnimationFrame(frame);
}
if (scope) {
  new ResizeObserver(() => { scope.resize(); place(); }).observe(view);
  title(); requestAnimationFrame(frame);
  if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__lh = { scope, G, S, start, vault, title, showTag, project: (f) => project(scope, f), get state() { return { mode, at, notes, tests, results, stone: cur(), left: day && left(), flying: !!fly }; } };
}

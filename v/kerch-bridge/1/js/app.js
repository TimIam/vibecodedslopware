import * as THREE from "three";
import { buildScene } from "./scene.js";
import { VIEWS, drawView } from "./drawings.js";
import { FINDINGS, CONF, STATUS, AS_OF } from "./data.js";

const $ = (s) => document.querySelector(s), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let world; try { world = buildScene($("#view")); } catch (e) { $("#fail").hidden = false; throw e; }
const { renderer, scene, camera, water, ghost, built } = world;
const state = { sel: 0, mark: true, built: false, water: true, tour: 0, big: null };
const HOME = { cam: [-205, 82, 150], look: [-12, 34, -18] };
const pos = new THREE.Vector3(...HOME.cam), aim = new THREE.Vector3(...HOME.look), vel = new THREE.Vector3();
let flight = null, dirty = true;

// ---------- findings list ----------
const colour = (f) => f.conf === "inferred" ? "sea" : f.kind === "work" ? "work" : "dmg";
{ let group = "", html = "";
  for (const f of FINDINGS) { if (f.group !== group) html += `${group ? "</ol>" : ""}<h3>${group = f.group}</h3><ol>`; html += `<li><button data-id="${f.id}"><b class="${colour(f)}">${f.id}</b><span>${f.title}</span></button></li>`; }
  $("#list").innerHTML = html + "</ol>";
  $("#status").innerHTML = STATUS.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("");
  $("#asof").textContent = `As known on ${AS_OF}`;
  $("#tags").innerHTML = FINDINGS.map((f) => `<button class="tag ${colour(f)}" data-id="${f.id}" aria-label="Finding ${f.id}: ${f.title}">${f.id}</button>`).join("");
}
const tags = [...document.querySelectorAll(".tag")];
function select(id, fly = true) {
  state.sel = id; const f = FINDINGS.find((q) => q.id === id), card = $("#card");
  document.querySelectorAll("#list button").forEach((b) => b.setAttribute("aria-current", +b.dataset.id === id));
  tags.forEach((t) => t.classList.toggle("on", +t.dataset.id === id));
  card.hidden = !f;
  if (f) {
    card.innerHTML = `<header><b class="${colour(f)}">${f.id}</b><h2>${f.title}</h2><button id="close" aria-label="Close finding">×</button></header>
      <p class="meta"><span class="conf ${f.conf}" title="${CONF[f.conf].note}">${CONF[f.conf].name}</span> ${f.when}</p><p>${f.text}</p><p class="limit"><b>Limits.</b> ${f.limit}</p>
      <p class="src">${f.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`).join("")}</p>
      <footer><button data-step="-1">Previous</button><button data-step="1">Next</button></footer>`;
    card.scrollTop = 0; if (fly) flyTo(f.cam, f.look);
    document.querySelector(`#list [data-id="${id}"]`)?.scrollIntoView({ block: "nearest" });
  }
  repaint();
}
const step = (d) => { const i = FINDINGS.findIndex((f) => f.id === state.sel); select(FINDINGS[(i + d + FINDINGS.length) % FINDINGS.length].id); };
function flyTo(cam, look) {
  const to = new THREE.Vector3(...cam), at = new THREE.Vector3(...look); vel.set(0, 0, 0);
  // on narrow or partly covered screens, back off so the subject still fits
  to.sub(at).multiplyScalar(Math.max(1, Math.min(1.7, 1.25 / camera.aspect))).add(at);
  if (reduce) { pos.copy(to); aim.copy(at); return; }
  const d = pos.distanceTo(to); flight = { p0: pos.clone(), a0: aim.clone(), p1: to, a1: at, t: 0, T: Math.min(3.6, 1.1 + d / 110), lift: d > 60 ? Math.min(45, d * 0.2) : 0 };
}

// ---------- drawings ----------
$("#sheets").innerHTML = VIEWS.map((v) => `<figure data-key="${v.key}"><figcaption><b>${v.name}</b><button data-big="${v.key}">Enlarge</button><span>${v.sub}</span></figcaption><div class="sheet"><canvas class="draw" role="img" aria-label="${v.name}. ${v.sub}"></canvas><canvas class="over"></canvas></div></figure>`).join("");
const sheets = VIEWS.map((v) => { const f = $(`figure[data-key="${v.key}"]`); return { v, draw: f.querySelector(".draw"), over: f.querySelector(".over") }; });
const bigSheet = { v: null, draw: $("#bigdraw"), over: $("#bigover"), big: true };
function redraw() { for (const s of [...sheets, bigSheet]) if (s.v) drawView(s.draw, s.v, { sel: state.sel, built: state.built, big: s.big }); }
function overlay() { // where the drone is and which way it looks
  for (const s of [...sheets, bigSheet]) {
    const c = s.over, map = s.draw._map, W = c.clientWidth, H = c.clientHeight; if (!s.v || !map || !W) continue;
    const dpr = Math.min(2, devicePixelRatio || 1); if (c.width !== Math.round(W * dpr)) c.width = Math.round(W * dpr); if (c.height !== Math.round(H * dpr)) c.height = Math.round(H * dpr);
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const p = map.at(pos.toArray()), q = map.at(aim.toArray()), x = Math.max(6, Math.min(W - 6, p[0])), y = Math.max(6, Math.min(H - 6, p[1])), a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    if (Math.hypot(q[1] - p[1], q[0] - p[0]) > 4) { g.fillStyle = "rgba(20,99,150,.16)"; g.beginPath(); g.moveTo(x, y); g.arc(x, y, s.big ? 70 : 34, a - 0.42, a + 0.42); g.fill(); }
    g.fillStyle = "#146396"; g.beginPath(); g.arc(x, y, s.big ? 5 : 3.6, 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 1.2; g.stroke();
  }
}
function openBig(key) {
  const dlg = $("#big"); bigSheet.v = VIEWS.find((v) => v.key === key); $("#bigname").textContent = bigSheet.v.name; $("#bigsub").textContent = bigSheet.v.sub; if (!dlg.open) dlg.showModal(); redraw(); overlay();
}
$("#big").addEventListener("close", () => { bigSheet.v = null; });
const hit = (s, e) => { const b = s.draw.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; return s.draw._map?.marks.find((m) => Math.hypot(m.x - x, m.y - y) < m.r + 4); };
for (const s of [...sheets, bigSheet]) {
  s.over.addEventListener("click", (e) => { const h = hit(s, e); if (h) { if (s.big) $("#big").close(); stopTour(); select(h.id); } else if (!s.big) openBig(s.v.key); });
  s.over.addEventListener("pointermove", (e) => { s.over.title = FINDINGS.find((f) => f.id === hit(s, e)?.id)?.title || ""; });
}
function repaint() { world.paint(state); water.visible = state.water; built.visible = state.built; world.refreshShadows(); redraw(); dirty = true; }

// ---------- controls ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.id) { stopTour(); select(+b.dataset.id); setTab("view"); }
  else if (b.dataset.step) { stopTour(); step(+b.dataset.step); }
  else if (b.dataset.big) openBig(b.dataset.big);
  else if (b.dataset.toggle) { const k = b.dataset.toggle; state[k] = !state[k]; b.setAttribute("aria-pressed", state[k]); repaint(); }
  else if (b.dataset.tab) setTab(b.dataset.tab);
  else if (b.id === "close") { stopTour(); select(0); }
  else if (b.id === "tour") state.tour ? stopTour() : startTour();
  else if (b.id === "home") { stopTour(); select(0); flyTo(HOME.cam, HOME.look); }
  else if (b.id === "bigclose") $("#big").close();
});
function setTab(t) { document.body.dataset.tab = t; document.querySelectorAll("[data-tab]").forEach((b) => b.tagName === "BUTTON" && b.setAttribute("aria-pressed", b.dataset.tab === t)); requestAnimationFrame(() => { size(); redraw(); }); }
let tourT = 0;
function startTour() { state.tour = 1; $("#tour").textContent = "Stop tour"; $("#tour").setAttribute("aria-pressed", true); tourT = 0; select(FINDINGS[0].id); }
function stopTour() { if (!state.tour) return; state.tour = 0; $("#tour").textContent = "Start tour"; $("#tour").setAttribute("aria-pressed", false); }

const keys = new Set(), MOVE = { KeyW: 1, KeyS: 1, KeyA: 1, KeyD: 1, KeyQ: 1, KeyE: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || $("#big").open) return;
  if (e.key === "Escape") { stopTour(); select(0); }
  if (!MOVE[e.code]) return;
  if (e.code.startsWith("Arrow")) { if (document.activeElement?.closest?.("#list, #card, #sheets")) return; e.preventDefault(); }
  keys.add(e.code); flight = null; stopTour();
});
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => keys.clear());
let shift = false; for (const t of ["keydown", "keyup"]) addEventListener(t, (e) => { shift = e.shiftKey; });

const cv = $("#view"), ptr = new Map(); let pinch = 0, look = false;
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); look = e.button === 2 || e.shiftKey; flight = null; stopTour(); pinch = 0; cv.focus({ preventScroll: true }); });
const drop = (e) => { ptr.delete(e.pointerId); pinch = 0; }; cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);
const sph = new THREE.Spherical(), off = new THREE.Vector3();
function turn(dx, dy, free) { // orbit the point of interest, or swivel the camera in place
  off.copy(pos).sub(aim); if (free) off.negate(); sph.setFromVector3(off);
  sph.theta -= dx * 0.005 * (free ? 0.6 : 1); sph.phi = Math.max(0.05, Math.min(3.09, sph.phi + (free ? 0.6 : -1) * dy * 0.005)); off.setFromSpherical(sph);
  if (free) aim.copy(pos).add(off); else pos.copy(aim).add(off); dirty = true;
}
const FLOOR = 1.2, clamp = () => { if (pos.y < FLOOR) pos.y = FLOOR; pos.y = Math.min(pos.y, 420); const r = Math.hypot(pos.x, pos.z); if (r > 620) { pos.x *= 620 / r; pos.z *= 620 / r; } };
function dolly(k) { off.copy(pos).sub(aim); const d = Math.max(5, Math.min(560, off.length() * k)); pos.copy(aim).add(off.setLength(d)); clamp(); dirty = true; }
cv.addEventListener("pointermove", (e) => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) dolly(pinch / d); pinch = d; pan(-dx / 2, dy / 2); }
  else { turn(dx, dy, look); clamp(); }
});
const fwd = new THREE.Vector3(), right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function pan(dx, dy) { const s = pos.distanceTo(aim) * 0.0014; camera.getWorldDirection(fwd); right.crossVectors(fwd, UP).normalize(); off.copy(right).multiplyScalar(dx * s).addScaledVector(UP, dy * s); pos.add(off); aim.add(off); dirty = true; }
cv.addEventListener("wheel", (e) => { e.preventDefault(); flight = null; stopTour(); dolly(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });

// ---------- frame ----------
function size() { const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 62 : 48; camera.updateProjectionMatrix(); dirty = true; }
new ResizeObserver(() => { size(); redraw(); }).observe($("#stage"));
const ease = (t) => t * t * (3 - 2 * t), want = new THREE.Vector3(), v = new THREE.Vector3(); let last = 0;
let ox = 0, oy = 0;
function offset() { // slide the picture so an open card does not sit on its subject
  const W = cv.clientWidth, H = cv.clientHeight, c = $("#card"), open = !c.hidden, wide = W > 620;
  const tx = open && wide ? -Math.min(0.2, c.offsetWidth / W * 0.42) * W : 0, ty = open ? (wide ? 0.05 : c.offsetHeight / H * 0.42) * H : 0;
  ox += (tx - ox) * (reduce ? 1 : 0.12); oy += (ty - oy) * (reduce ? 1 : 0.12); if (Math.abs(tx - ox) + Math.abs(ty - oy) > 0.5) dirty = true; else { ox = tx; oy = ty; }
  camera.setViewOffset(W, H, ox, oy, W, H);
}
const HEAD = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
export function tick(dt) {
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / flight.T); const e = ease(flight.t); pos.lerpVectors(flight.p0, flight.p1, e); pos.y += Math.sin(Math.PI * e) * flight.lift; aim.lerpVectors(flight.a0, flight.a1, ease(Math.min(1, flight.t * 1.25))); dirty = true; if (flight.t >= 1) flight = null;
  } else {
    const has = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0); camera.getWorldDirection(fwd); right.crossVectors(fwd, UP).normalize();
    want.set(0, 0, 0).addScaledVector(fwd, has("KeyW", "ArrowUp") - has("KeyS", "ArrowDown")).addScaledVector(right, has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft")).addScaledVector(UP, has("KeyE") - has("KeyQ")).multiplyScalar(shift ? 62 : 22);
    vel.lerp(want, 1 - Math.exp(-dt * 5)); if (vel.lengthSq() > 0.0005) { off.copy(pos); pos.addScaledVector(vel, dt); clamp(); aim.add(pos).sub(off); dirty = true; }
    if (state.tour && (tourT += dt) > (reduce ? 9 : 7)) { tourT = 0; const i = FINDINGS.findIndex((f) => f.id === state.sel); if (i === FINDINGS.length - 1) { stopTour(); select(0); flyTo(HOME.cam, HOME.look); } else step(1); }
  }
  if (!dirty) return; dirty = false;
  offset(); camera.position.copy(pos); camera.lookAt(aim); camera.updateMatrixWorld(); renderer.render(scene, camera);
  const W = cv.clientWidth, H = cv.clientHeight;
  tags.forEach((t, i) => { v.set(...FINDINGS[i].p).project(camera); const on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; t.style.display = on && (state.mark || +t.dataset.id === state.sel) ? "" : "none"; if (on) t.style.transform = `translate(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px)`; });
  camera.getWorldDirection(fwd); // +x points southeast (150 degrees), +z southwest (240 degrees)
  const E = fwd.x * 0.5 - fwd.z * 0.866, Nn = -fwd.x * 0.866 - fwd.z * 0.5, h = (Math.atan2(E, Nn) * 180 / Math.PI + 360) % 360;
  $("#alt").textContent = `${Math.round(pos.y)} m`; $("#head").textContent = `${HEAD[Math.round(h / 45) % 8]} ${String(Math.round(h) % 360).padStart(3, "0")}°`; $("#tilt").textContent = `${Math.round(Math.asin(fwd.y) * 180 / Math.PI)}°`;
  overlay();
}
renderer.setAnimationLoop((t) => { const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; tick(dt); });
setTab("view"); size(); repaint(); document.fonts?.ready.then(redraw);
if (["localhost", "127.0.0.1"].includes(location.hostname)) window.__kb = { state, select, pos, aim, tick, renderer, flight: () => flight, force: () => { dirty = true; tick(0.016); }, finish: () => { if (flight) flight.t = 1; tick(0.016); } };

import { World, SHORE, ROAD, LINES, SEABED, V, clamp, headingOf } from "./sim.js";
import { ARSENAL, ORDER, OPS, SEAS, LEVELS } from "./arsenal.js";
import { View } from "./view.js";
import * as audio from "./audio.js";
const $ = (id) => document.getElementById(id), body = document.body, local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let view, W, op, stock, queue = [], pick = null, me = null, mode = "chase", orbit = null, screen = "menu", paused = false, launched = [], endT = 0, sorties = 0, used = 0, over = false, hold = 0, seed = 1 + Math.floor(Math.random() * 1e6);
const keys = new Set(), stick = { x: 0, y: 0 }; const best = JSON.parse(localStorage.getItem("kerch-far") || "{}");
try { view = new View($("view")); } catch (e) { console.error(e); $("nogl").hidden = false; }

const show = (s) => { screen = s; body.dataset.screen = s; body.classList.remove("nose", "static"); };
function world(o) { W = new World({ ...o, seed: seed++ }); view.reset(W); }
function menu() {
  show("menu"); me = null; W = null; world({ level: 2, sea: 1, wind: 5, night: true }); orbit = { p: [60, 34, 60], r: 330, h: 26, a: 0.5, spin: 0.02, snap: 1 };
  $("ops").replaceChildren(...OPS.map((o) => { const b = document.createElement("button"), n = document.createElement("b"), e = document.createElement("em"), s = document.createElement("span"); n.textContent = o.name; e.textContent = best[o.id] ? `Won with ${best[o.id]} ${best[o.id] === 1 ? "weapon" : "weapons"}` : ""; s.textContent = o.text; b.append(n, e, s); b.onclick = () => { audio.start(); begin(o); }; return b; }));
}
function begin(o) {
  op = { ...o }; stock = o.stock ? { ...o.stock } : null; sorties = used = 0; over = false; queue = []; $("report").hidden = true; $("range").hidden = !!stock;
  if (!stock) Object.assign(op, { level: +$("r-level").value, sea: +$("r-sea").value, wind: +$("r-wind").value, night: $("r-night").value === "1" });
  world(op); pick = part(W.bridge.parts.find((p) => p.kind === "pier" && p.line === "road" && p.x > 0)); plan();
}
// ---------- planning ----------
const part = (p) => ({ t: p, type: p.box ? "pier" : "deck", x: p.x, z: p.z, name: cap(p.name) });
const cap = (s) => s[0].toUpperCase() + s.slice(1), state = (d) => d >= 1 ? "destroyed" : d > 0.6 ? "badly damaged" : d > 0.2 ? "damaged" : d > 0.01 ? "scratched" : "intact";
const allowed = (key, k) => { const s = ARSENAL[key].type; return s === "boat" ? ["pier", "net", "barge"].includes(k.type) : s === "sub" ? ["pier", "net", "barge"].includes(k.type) : k.type !== "net"; };
function plan() {
  show("plan"); orbit = null; me = null; $("opname").textContent = op.name; const c = W.bridge.cut, n = +c.road + +c.rail;
  $("opgoal").textContent = !op.goal ? "Practise anything. Nothing runs out." : `${op.goal === 2 ? "Cut the road and the railway." : "Cut the road or the railway."} Road ${c.road ? "cut" : "open"}, railway ${c.rail ? "cut" : "open"}.`;
  arms(); drawQueue(); chart(); picked(); if (op.goal && !over && (n >= op.goal || Object.values(stock).every((v) => !v))) finish(n >= op.goal);
}
function arms() {
  $("list").replaceChildren(...ORDER.filter((k) => !stock || k in stock).map((k) => { const a = ARSENAL[k], b = document.createElement("button"); b.className = "arm"; const l = stock ? stock[k] - queue.filter((q) => q.key === k).length : Infinity;
    b.innerHTML = `<b></b><i></i><small></small>`; b.children[0].textContent = a.name; b.children[1].textContent = stock ? l : "+"; b.children[2].textContent = a.text; b.disabled = l <= 0 || queue.length >= 8 || over; b.onclick = () => queueUp(k); return b; }));
}
function queueUp(k) { if (!allowed(k, pick)) { hint(ARSENAL[k].type === "boat" || ARSENAL[k].type === "sub" ? `${ARSENAL[k].name} can only reach piers, nets and barges. Click one on the chart.` : `${ARSENAL[k].name} can't use a net as a target.`); return; } queue.push({ key: k, pick }); arms(); drawQueue(); }
function hint(t) { $("hint").textContent = t; }
function drawQueue() {
  $("queue").replaceChildren(...queue.map((q, i) => { const li = document.createElement("li"), d = document.createElement("div"), s = document.createElement("small"), x = document.createElement("button"); d.textContent = ARSENAL[q.key].name; s.textContent = `${i ? "autopilot" : "you steer"}, to ${q.pick.name.toLowerCase()}`; d.append(s); x.textContent = "×"; x.setAttribute("aria-label", `Remove ${ARSENAL[q.key].name}`); x.onclick = () => { queue.splice(i, 1); arms(); drawQueue(); }; li.append(d, x); return li; }));
  $("go").disabled = !queue.length || over; $("go").textContent = queue.length > 1 ? `Launch ${queue.length}` : "Launch"; hint(queue.length ? "They arrive in this order. The first is yours." : "Click a target on the chart, then add weapons from the list.");
}
function picked() { const p = pick; $("picked").innerHTML = "<b></b> <span></span>"; $("picked").children[0].textContent = p.name; $("picked").children[1].textContent = p.type === "pier" || p.type === "deck" ? state(p.t.dmg) : p.type === "net" ? "blow a gap here for the boats behind" : p.type === "barge" ? state(p.t.dmg) : p.t.hp > 0 ? "working" : "destroyed"; }
const mapT = (c) => { const w = c.width, h = c.height, s = Math.min(w / 2440, h / 930); return { s, X: (x) => w / 2 + x * s, Y: (z) => h * 0.12 + (z + 130) * s, x: (X) => (X - w / 2) / s, z: (Y) => (Y - h * 0.12) / s - 130 }; };
function chart() {
  const c = $("chart"), dpr = Math.min(devicePixelRatio, 2); c.width = c.clientWidth * dpr; c.height = c.clientHeight * dpr; if (!c.width) return; const g = c.getContext("2d"), m = mapT(c), k = dpr; g.fillStyle = "#bfd9e2"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#9fc3cf"; g.lineWidth = k; g.fillStyle = "#6f949f"; g.font = `${11 * k}px B612, sans-serif`; for (let i = 0; i < 60; i++) { const h = (n) => { const q = Math.sin(i * n) * 43758.5; return q - Math.floor(q); }, x = -960 + h(12.9) * 1920, z = -120 + h(78.2) * 1300; g.fillText(String(9 + (i * 7) % 4), m.X(x), m.Y(z)); }
  for (const e of [-1, 1]) { for (const [o, col] of [[70, "#d9e9ec"], [0, "#ecdcae"]]) { g.fillStyle = col; g.beginPath(); const edge = SHORE - o; g.moveTo(m.X(e * 4000), -10); for (let z = -400; z < 1600; z += 40) g.lineTo(m.X(e * (edge + Math.sin(z * 0.011 + e) * 14 + 6)), m.Y(z)); g.lineTo(m.X(e * 4000), c.height + 10); g.fill(); if (!o) { g.strokeStyle = "#22313a"; g.lineWidth = 1.5 * k; g.stroke(); } } }
  const line = (pts, col, w, dash = []) => { g.strokeStyle = col; g.lineWidth = w * k; g.setLineDash(dash.map((d) => d * k)); g.beginPath(); pts.forEach((p, i) => g[i ? "lineTo" : "moveTo"](m.X(p[0]), m.Y(p[1]))); g.stroke(); g.setLineDash([]); };
  for (const b of W.booms) { let run = []; b.whole.forEach((w, i) => { if (w) { if (!run.length) run.push([b.n[i].x, b.n[i].z]); run.push([b.n[i + 1].x, b.n[i + 1].z]); } if ((!w || i === b.whole.length - 1) && run.length) { line(run, "#b0206c", b.z === LINES.inner ? 2.6 : 1.8, b.z === LINES.inner ? [] : [7, 4]); run = []; } }); }
  g.fillStyle = "#b0206c"; g.font = `${12.5 * k}px B612, sans-serif`; g.fillText("inner boom, 8 m net", m.X(-SHORE + 70), m.Y(LINES.inner) - 7 * k); g.fillText("outer boom, 6 m net", m.X(-SHORE + 70), m.Y(LINES.outer) - 7 * k);
  const tone = (d) => d >= 1 ? "#fff" : d > 0.6 ? "#c42a1c" : d > 0.2 ? "#e0782a" : d > 0.01 ? "#8a7a4a" : "#22313a";
  for (const p of W.bridge.parts) if (p.halves && p.kind !== "rib") { const h = p.halves, a = h[0].a.p[0], b = h.at(-1).b.p[0]; if (p.dmg < 1 && !p.down) line([[p.kind === "bay" ? a : p.x - 30, p.z], [p.kind === "bay" ? b : p.x + 30, p.z]], tone(p.dmg), p.line === "road" ? 7 : 5); else line([[p.x - (p.kind === "bay" ? 8 : 28), p.z], [p.x + (p.kind === "bay" ? 8 : 28), p.z]], "#c42a1c", 1.4, [2, 4]); }
  for (const l of ["rail", "road"]) { const a = W.bridge[l + "Arch"], d = Math.max(...a.ribs.map((r) => r.dmg)); if (!a.down) for (const s of [-1, 1]) { g.strokeStyle = tone(d); g.lineWidth = 2 * k; g.beginPath(); g.ellipse(m.X(0), m.Y(a.nodes[0].p[2]), 113 * m.s, 17 * m.s, 0, s > 0 ? 0 : Math.PI, s > 0 ? Math.PI : 2 * Math.PI); g.stroke(); } }
  for (const p of W.bridge.parts) if (p.box) { const s = (p.kind === "pier" ? 5 : 7.5) * k; g.fillStyle = tone(p.dmg); g.strokeStyle = "#f7f4e9"; g.lineWidth = k; g.fillRect(m.X(p.x) - s / 2, m.Y(p.z) - s, s, s * 2); g.strokeRect(m.X(p.x) - s / 2, m.Y(p.z) - s, s, s * 2); }
  g.fillStyle = "#22313a"; g.fillText("Railway", m.X(-SHORE + 70), m.Y(0) + 20 * k); g.fillText("Road", m.X(-SHORE + 70), m.Y(ROAD) - 12 * k);
  for (const b of W.barges) { g.fillStyle = b.dmg >= 1 ? "#ffffff88" : "#5e3b30"; g.fillRect(m.X(b.x - b.L / 2), m.Y(b.z) - 4 * k, b.L * m.s, 8 * k); }
  const post = (s, ch) => { const x = m.X(clamp(s.p[0], -1180, 1180)), y = m.Y(s.p[2]); g.beginPath(); g.arc(x, y, 8 * k, 0, 7); g.fillStyle = s.hp > 0 ? "#f7f4e9" : "#c9c9c9"; g.fill(); g.strokeStyle = s.hp > 0 ? "#c42a1c" : "#888"; g.lineWidth = 1.6 * k; g.stroke(); g.fillStyle = s.hp > 0 ? "#c42a1c" : "#888"; g.textAlign = "center"; g.font = `700 ${10 * k}px B612, sans-serif`; g.fillText(ch, x, y + 3.6 * k); g.textAlign = "left"; };
  W.guns.forEach((s) => post(s, "G")); W.sams.forEach((s) => post(s, "M")); W.jam.forEach((s) => post(s, "J")); W.gens.forEach((s) => post(s, "S"));
  if (W.level) { g.fillStyle = "#f7f4e9dd"; g.fillRect(m.X(-300), c.height - 26 * k, 600 * m.s, 22 * k); g.fillStyle = "#22313a"; g.textAlign = "center"; g.font = `${12 * k}px B612, sans-serif`; g.fillText("G gun   M missiles   J jammer   S smoke", m.X(0), c.height - 11 * k); g.textAlign = "left"; }
  if (pick) { g.strokeStyle = "#b0206c"; g.lineWidth = 3 * k; const x = m.X(clamp(pick.x, -1180, 1180)), y = m.Y(pick.z); g.beginPath(); g.arc(x, y, 16 * k, 0, 7); g.stroke(); line([[clamp(pick.x, -1180, 1180), pick.z + 16 / m.s * k], [clamp(pick.x, -1180, 1180), 1600]], "#b0206c", 1.2, [3, 5]); }
}
function targets() { const out = W.bridge.parts.filter((p) => !p.down && p.kind !== "rib").map(part); for (const l of ["rail", "road"]) { const a = W.bridge[l + "Arch"]; if (!a.down) for (const i of [2, 5, 9]) { const r = a.ribs[i]; out.push({ ...part(r), z: r.z + 17, type: "deck" }); } }
  for (const b of W.barges) if (b.dmg < 1) out.push({ t: b, type: "barge", x: b.x, z: b.z, name: "Barge" }); for (const [a, n] of [[W.guns, "Gun post"], [W.sams, "Missile launcher"], [W.jam, "Jammer"], [W.gens, "Smoke generator"]]) for (const s of a) if (s.hp > 0) out.push({ t: s, type: "post", x: clamp(s.p[0], -1180, 1180), z: s.p[2], name: s.boat ? "Patrol boat" : n }); return out; }
$("chart").addEventListener("click", (e) => { const c = $("chart"), m = mapT(c), k = c.width / c.clientWidth, x = m.x(e.offsetX * k), z = m.z(e.offsetY * k); let bestT = null, bd = 26 * k / m.s; for (const t of targets()) { const d = Math.hypot(t.x - x, t.z - z) * (t.type === "post" ? 0.7 : 1); if (d < bd) { bd = d; bestT = t; } }
  if (!bestT) for (const b of W.booms) if (Math.abs(z - b.z) < 30 * k / m.s * 0.8 && Math.abs(x) < SHORE - 20) bestT = { type: "net", line: b.z, x, z: b.z, name: b.z === LINES.inner ? "Inner boom" : "Outer boom", t: { p: [x, 0, b.z] } };
  if (bestT) { pick = bestT; picked(); chart(); } });

// ---------- strike ----------
function eta(q) { const a = ARSENAL[q.key]; return a.type === "ballistic" ? 25 : a.type === "sub" ? (a.start - q.pick.z) / 4.1 : (a.start - q.pick.z) / (a.vmax * (a.type === "quad" ? 0.75 : 0.95)); }
function launch() {
  if (!queue.length) return; audio.start(); const longest = Math.max(...queue.map((q, i) => eta(q) - i * 5)); launched = []; W.events.length = 0; if (!op.stock) for (const s of W.sams) s.ammo = Math.max(s.ammo, 8);
  queue.forEach((q, i) => { const a = ARSENAL[q.key], net = q.pick.type === "net", x = clamp(q.pick.x + (i % 3 - 1) * 9 * (i ? 1 : 0), -SHORE + 60, SHORE - 60); if (stock) stock[q.key]--; used++;
    const v = W.launch(q.key, { x, target: q.pick.t, ai: i > 0, delay: Math.max(0, longest - eta(q) + i * 5) }); v.keep = true; v.pick = q.pick; if (net) Object.assign(v, { job: "breach", line: q.pick.line, lane: q.pick.x }); launched.push(v); });
  queue = []; sorties++; endT = 0; orbit = null; mode = "chase"; show("fly"); $("log").replaceChildren(); $("after").hidden = true; ride(launched[0]);
  if (launched[0].delay > 8) say(`Yours launches in ${Math.round(launched[0].delay)} s. Hold X to speed up time.`); if (view) view.look = null;
}
function ride(v) { if (me && me !== v && me.alive) me.ai = true; me = v; v.ai = false; if (v.a.type !== "wing") v.lock = null; if (v.a.type === "boat" && v.c.thr < 0.2) v.c.thr = 1; if (v.a.type === "ballistic") { v.c.x = v.c.y = 0; } v.c.yaw = v.c.up = 0; orbit = null; $("after").hidden = true; const a = v.a;
  $("w-name").textContent = a.name; $("w-sub").textContent = `to ${v.pick.name.toLowerCase()}`;
  const H = { boat: "<b>W S</b> throttle  <b>A D</b> steer  <b>Space</b> detonate", sub: "<b>W S</b> throttle  <b>A D</b> steer  <b>R F</b> up, down  <b>Space</b> detonate", wing: "<b>W S</b> climb, dive  <b>A D</b> turn  <b>T</b> lock the target  <b>Space</b> detonate", ballistic: "<b>W A S D</b> move the aim point", quad: `<b>W A S D</b> tilt  <b>Q E</b> turn  <b>R F</b> up, down  <b>Space</b> ${a.bombs ? "drop a bomb" : "detonate"}` }[a.type];
  $("keys").innerHTML = `${H}  <b>C</b> view  <b>N</b> next craft  <b>X</b> hold for fast time  <b>P</b> pause`; }
function next(quiet) { const l = launched.filter((v) => v.alive && v !== me); if (!l.length) { if (!quiet) say("No other craft left"); return false; } l.sort((a, b) => (a.delay > 0) - (b.delay > 0) || launched.indexOf(a) - launched.indexOf(b)); const i = launched.indexOf(me), after = l.find((v) => launched.indexOf(v) > i && !(v.delay > 0)); ride(after || l[0]); return true; }
function say(t) { const li = document.createElement("li"); li.textContent = t; $("log").prepend(li); while ($("log").children.length > 6) $("log").lastChild.remove(); }
const effect = (rep) => { const r = rep?.[0]; return !r ? "No damage to the bridge." : `${cap(r.part.name)} ${r.part.dmg >= 1 ? "destroyed" : `took ${Math.round(r.d * 100)}% damage, ${Math.min(99, Math.round(r.part.dmg * 100))}% in total`}.`; };
function events() {
  const ear = view.cam.position.toArray(), list = W.events.splice(0);
  for (const e of list) { view.event(e); audio.event(e, ear, view.under);
    if (e.type === "alarm") say("Air raid alarm. The defences are awake."); else if (e.type === "boom") { if (W.t - (W.tornAt || -9) > 1) say("The boom has torn open"); W.tornAt = W.t; } else if (e.type === "sam" && screen === "fly") say(`Missile launched at ${e.tgt === me ? "you" : e.tgt.a.name}`); else if (e.type === "foul" && e.v === me) say("Net wrapped round the propeller"); else if (e.type === "heard" && e.v === me) say("They can hear you. Depth charges."); else if (e.type === "cut") say(e.line === "road" ? "The road is cut" : "The railway is cut"); else if (e.type === "sunk") say("Barge sunk"); else if (e.type === "kill") say("Defence post destroyed"); else if (e.type === "bomb") say(effect(e.report));
    else if (e.type === "end") { const v = e.v; if (v === me) { orbit = { p: [...v.p], r: v.a.W > 100 || !v.a.W ? 95 : 26, h: v.a.W > 100 ? 24 : 9, a: v.id, spin: 0.12 }; orbit.p[1] = Math.max(2, orbit.p[1]); hold = 5.5; $("after").hidden = false; $("after").innerHTML = "<b></b><span></span>"; $("after").children[0].textContent = `${v.a.name}: ${v.end}`; $("after").children[1].textContent = v.a.W && v.report?.length ? effect(v.report) : v.a.bombs ? "" : v.end.includes("command") && v.job ? "Check the chart for the gap." : "No damage to the bridge."; } else say(`${v.a.name}: ${v.end}`); } }
}
function endStrike() {
  for (const v of launched) if (v.alive) { v.alive = false; v.end ??= "called off"; } W.vehicles = []; W.missiles = []; W.shells = []; W.bombs = []; audio.engine(null); const L = launched; for (let i = 0; i < 1200 && W.bridge.live; i++) W.tick(1 / 120); W.events.length = 0; view.dirty = 1; if (pick && (pick.t.down || pick.t.dmg >= 1 || pick.t.hp <= 0)) pick = targets()[0]; plan();
  if (!over) { report(`Strike ${sorties}`, L, []); }
}
function report(title, L, btns, lead = "") { const r = $("report"); r.hidden = false; r.replaceChildren(); const h = document.createElement("h3"); h.textContent = title; r.append(h); if (lead) { const p = document.createElement("p"); p.textContent = lead; r.append(p); }
  const ul = document.createElement("ul"); for (const v of L) { const li = document.createElement("li"), hit = v.report?.[0]; li.textContent = `${v.a.name}: ${v.end}${hit ? `. ${effect(v.report)}` : "."}`; ul.append(li); } r.append(ul); const row = document.createElement("div"); row.className = "row"; for (const [t, f] of [...btns, ...(btns.length ? [] : [["Close", () => r.hidden = true]])]) { const b = document.createElement("button"); b.textContent = t; b.onclick = f; row.append(b); } r.append(row); }
function finish(won) { over = true; if (won && (!best[op.id] || used < best[op.id])) { best[op.id] = used; localStorage.setItem("kerch-far", JSON.stringify(best)); } arms(); drawQueue(); const c = W.bridge.cut, name = c.road && c.rail ? "The road and the railway are" : c.road ? "The road is" : "The railway is";
  report(won ? "Bridge cut" : "Out of weapons", launched, [["Fly it again", () => begin(OPS.find((o) => o.id === op.id))], ["Operations", menu], ["Look around", () => { show("look"); body.dataset.screen = "look"; orbit = { p: [0, 28, -20], r: 260, h: 60, a: 0.6, spin: 0.08 }; const back = () => { removeEventListener("pointerdown", back); removeEventListener("keydown", back); plan(); $("report").hidden = false; }; setTimeout(() => { addEventListener("pointerdown", back); addEventListener("keydown", back); }, 300); }]], won ? `${name} down, after ${sorties} ${sorties === 1 ? "strike" : "strikes"} and ${used} ${used === 1 ? "weapon" : "weapons"}.` : "The bridge is still standing where it matters."); }

// ---------- controls ----------
const ax = (a, b) => (keys.has(b) ? 1 : 0) - (keys.has(a) ? 1 : 0);
function control(dt) {
  if (!me?.alive || me.ai) return; const c = me.c, T = me.a.type, x = clamp(ax("KeyA", "KeyD") + ax("ArrowLeft", "ArrowRight") + stick.x, -1, 1), y = clamp(ax("KeyS", "KeyW") + ax("ArrowDown", "ArrowUp") + stick.y, -1, 1), up = ax("KeyF", "KeyR"), ease = (a, b, k) => a + (b - a) * Math.min(1, dt * k);
  if (T === "boat") { c.x = ease(c.x, x, 5); c.thr = clamp(c.thr + y * dt * 1.1, -0.35, 1); } else if (T === "sub") { c.x = ease(c.x, x, 4); c.thr = clamp(c.thr + y * dt * 0.7, -0.4, 1); c.y = up; }
  else if (T === "wing") { if (me.lock) { if (Math.abs(y) > 0.3 || Math.abs(x) > 0.3) { me.lock = null; say("Lock released"); } } else { c.x = ease(c.x, x, 5); c.y = ease(c.y, y + up, 5); if (!y && !up && Math.abs(c.y) < 0.08) c.y = 0; } }
  else if (T === "ballistic") { c.x = x; c.y = y; } else { c.x = ease(c.x, x, 9); c.y = ease(c.y, y, 9); if (Math.abs(c.x) < 0.02) c.x = 0; if (Math.abs(c.y) < 0.02) c.y = 0; c.up = up; c.yaw = ax("KeyQ", "KeyE") + (stick.x && !x ? stick.x : 0); }
}
function lockable(v) { if (v.a.type !== "wing" || v.pick.t.down) return false; const d = V.sub(W.aimOf(v.pick.t), v.p), R = V.len(d); return R < 3200 && V.dot(V.norm(d), V.norm(v.v)) > 0.86; }
function press(k) {
  if (screen !== "fly") return; if (k === "KeyP" || k === "Escape") return pause(true); if (k === "KeyC") { mode = mode === "chase" ? "nose" : "chase"; return; } if (k === "KeyN") return void next(); if (k === "Enter" && orbit) { hold = 0; return; }
  if (!me?.alive || me.delay > 0) { if (k === "Space" && orbit) hold = 0; return; }
  if (k === "Space") { if (me.a.bombs) W.drop(me); else if (me.a.type !== "ballistic" && me.t > 2) W.detonate(me); }
  if (k === "KeyT" && me.a.type === "wing") { if (me.lock) me.lock = null; else if (lockable(me)) { me.lock = me.pick.t; say("Target locked"); audio.event({ type: "beep", f: 1500 }, [0, 0, 0]); } else say("No lock: point at the target, within 3 km"); }
}
addEventListener("keydown", (e) => { if (screen !== "fly" || paused) { if (paused && (e.code === "KeyP" || e.code === "Escape")) pause(false); return; } if (/^(Space|Arrow|Enter)/.test(e.code)) e.preventDefault(); if (e.repeat || e.ctrlKey || e.metaKey) return; keys.add(e.code); press(e.code); });
addEventListener("keyup", (e) => keys.delete(e.code)); addEventListener("blur", () => { keys.clear(); if (screen === "fly" && !local) pause(true); });
function pause(p) { paused = p; $("pause").hidden = !p; keys.clear(); if (p) { audio.engine(null); $("p-go").focus(); } }
$("p-go").onclick = () => pause(false); $("p-quit").onclick = () => { pause(false); endStrike(); }; $("mute").onchange = (e) => audio.mute(e.target.checked); $("go").onclick = launch; $("back").onclick = menu;
for (const [id, l] of [["r-level", LEVELS], ["r-sea", SEAS.map((s) => s[0])]]) $(id).append(...l.map((t, i) => new Option(t, i))); $("r-sea").value = 1; $("r-wind").value = 4;
for (const id of ["r-level", "r-sea", "r-wind", "r-night"]) $(id).onchange = () => begin(OPS[0]); $("r-reset").onclick = () => begin(OPS[0]);
const st = $("stick"); st.onpointerdown = st.onpointermove = (e) => { if (e.type === "pointerdown") st.setPointerCapture(e.pointerId); else if (!e.buttons) return; const r = st.getBoundingClientRect(); stick.x = clamp((e.clientX - r.left - 66) / 50, -1, 1); stick.y = clamp(-(e.clientY - r.top - 66) / 50, -1, 1); st.firstChild.style.transform = `translate(${stick.x * 40}px,${-stick.y * 40}px)`; }; st.onpointerup = st.onpointercancel = () => { stick.x = stick.y = 0; st.firstChild.style.transform = ""; };
for (const b of $("tb").children) { b.onpointerdown = (e) => { e.preventDefault(); keys.add(b.dataset.k); if ("tap" in b.dataset) { keys.delete(b.dataset.k); press(b.dataset.k); } }; b.onpointerup = b.onpointerleave = () => keys.delete(b.dataset.k); }
addEventListener("resize", () => { if (screen === "plan") chart(); });

// ---------- flight display ----------
let hudT = 0;
function hud(dt) {
  const v = me; if (!v) return; const m = $("mark"), aim = v.a.type === "ballistic" ? v.aim : v.job ? [v.pick.x, 1, v.line] : W.aimOf(v.pick.t), s = view.project(aim), R = V.len(V.sub(aim, v.p)); m.style.display = s.ok && !orbit ? "" : "none"; m.style.transform = `translate(${s.x}px,${s.y - 52}px)`; m.classList.toggle("lock", !!v.lock);
  const pip = $("pip"); pip.style.display = "none"; if (v.a.bombs && v.alive && !orbit) { const p = W.impactPoint(v), q = view.project(p); if (q.ok) { pip.style.display = "block"; pip.style.transform = `translate(${q.x}px,${q.y - 52}px)`; } }
  view.aimRing.visible = v.a.type === "ballistic" && v.alive && !orbit; if (view.aimRing.visible) { view.aimRing.position.set(v.aim[0], v.aim[1] + 3, v.aim[2]); const k = Math.max(1, view.cam.position.distanceTo(view.aimRing.position) / 420); view.aimRing.scale.setScalar(k); }
  body.classList.toggle("nose", mode === "nose" && !orbit && v.alive); body.classList.toggle("static", !!v.alive && !orbit && v.link < 0.45 && Math.sin(W.t * 23) + Math.sin(W.t * 7) > v.link * 2.6 - 0.4);
  if ((hudT -= dt) > 0) return; hudT = 0.1; m.lastChild.textContent = R > 1000 ? `${(R / 1000).toFixed(1)} km` : `${R.toFixed(0)} m`;
  const T = v.a.type, rows = []; if (T === "boat" || T === "sub") rows.push(["Speed", `${(Math.abs(v.speed) * 1.944).toFixed(0)} kn`], ["Throttle", `${Math.round(v.c.thr * 100)}%`]); else rows.push(["Speed", v.speed > 340 ? `Mach ${(v.speed / 340).toFixed(1)}` : `${(v.speed * 3.6).toFixed(0)} km/h`], ["Height", `${Math.max(0, v.p[1]).toFixed(0)} m`]);
  if (T === "sub") rows.push(["Depth", `${(-v.p[1]).toFixed(1)} m`], ["Seabed", `${-SEABED} m`], ["Noise", v.noise > 0.6 ? "loud" : v.noise > 0.3 ? "moderate" : "quiet", v.noise > 0.6]); if (T === "wing" || T === "ballistic") rows.push(["Load", `${Math.abs(v.n || 0).toFixed(1)} g`]); if (T === "quad") rows.push(["Battery", `${Math.round(v.batt * 100)}%`]); if (v.a.bombs) rows.push(["Bombs", v.bombs], ["Signal", `${Math.round(v.link * 100)}%`, v.link < 0.5]); if (v.foul > 0.02) rows.push(["Propeller", v.foul >= 1 ? "fouled" : `${Math.round(v.foul * 100)}% fouled`, 1]); if (v.hp < v.a.hp) rows.push(["Hull", `${Math.max(0, Math.round(v.hp / v.a.hp * 100))}%`, v.hp < v.a.hp * 0.5]);
  $("tele").innerHTML = rows.map(([a, b, c]) => `<div><dt>${a}</dt><dd${c ? ' class="bad"' : ""}>${b}</dd></div>`).join("");
  const w = []; if (v.delay > 0) w.push([`Launch in ${Math.ceil(v.delay)} s`]); if (v.alive && !orbit) { if (W.missiles.some((q) => q.tgt === v)) w.push(["Missile inbound", 1]); else if (v.tracked > W.t - 0.6) w.push(["Radar is tracking you: go lower"]); if (v.snag > 0) w.push([T === "sub" ? "In the net: back out or go deeper" : "In the net: back out before the propeller fouls", 1]); if (T === "ballistic" && v.off > 3) w.push([`Jammed: landing up to ${Math.round(v.off)} m off`]); if (v.link < 0.45) w.push(["Signal jammed", 1]); if (v.stall) w.push(["Too slow to hold that turn"]); if (v.heard > 5) w.push(["They can hear you: slow down", 1]); if (!v.lock && lockable(v)) w.push(["Press T to lock the target"]); }
  $("warn").replaceChildren(...w.map(([t, r]) => { const d = document.createElement("div"); d.textContent = t; if (r) d.className = "red"; return d; })); if (w.some((q) => q[1]) && Math.floor(W.t * 3) % 2) audio.event({ type: "beep", f: 900 }, [0, 0, 0]); mini();
}
function mini() {
  const c = $("mini"), g = c.getContext("2d"), v = me, far = v.a.type === "wing" || v.a.type === "ballistic", span = far && v.p[2] > 2500 ? clamp(v.p[2] * 1.15, 2600, 14000) : v.p[2] > 900 ? 2500 : 900, s = c.height / span, X = (x) => c.width / 2 + (x - (span < 2000 ? v.p[0] : 0)) * s, Y = (z) => 26 + (z + 90) * s; g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = "#5a5638"; g.fillRect(0, 0, X(-SHORE), c.height); g.fillRect(X(SHORE), 0, c.width, c.height); for (const z of [0, ROAD]) { g.fillStyle = "#e9efec"; for (const p of W.bridge.parts) if (p.halves && !p.down && p.kind !== "rib") g.fillRect(X(p.x - (p.kind === "bay" ? 10 : 31)), Y(p.z) - 1.5, Math.max(1, (p.kind === "bay" ? 20 : 62) * s), 3); }
  if (span < 3000) { g.fillStyle = "#ff9ac9"; for (const b of W.booms) b.whole.forEach((w, i) => { if (w) g.fillRect(X(b.n[i].x), Y(b.n[i].z), Math.max(1, 8 * s), 2); }); g.fillStyle = "#c08a6a"; for (const b of W.barges) if (b.dmg < 1) g.fillRect(X(b.x - b.L / 2), Y(b.z) - 2, b.L * s, 4); g.fillStyle = "#8aa0a8"; if (span < 2000 && v.a.type === "sub") for (const p of W.bridge.parts) if (p.box && !p.down) g.fillRect(X(p.x) - 6 * s, Y(p.z) - 9 * s, 12 * s, 18 * s); }
  g.fillStyle = "#ff7a5c"; for (const p of [...W.guns, ...W.sams]) if (p.hp > 0) g.fillRect(X(p.p[0]) - 2, Y(p.p[2]) - 2, 4, 4); g.fillStyle = "#fff"; for (const m of W.missiles) g.fillRect(X(m.p[0]) - 1, Y(m.p[2]) - 1, 3, 3);
  for (const u of W.vehicles) if (u.alive && !(u.delay > 0)) { const h = headingOf(u.v); g.save(); g.translate(clamp(X(u.p[0]), 6, c.width - 6), clamp(Y(u.p[2]), 6, c.height - 6)); g.rotate(h); g.fillStyle = u === v ? "#ffd34d" : "#9fd8ea"; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(-5, 6); g.fill(); g.restore(); } g.strokeStyle = "#ffd34d"; g.lineWidth = 2; g.strokeRect(X(v.pick.x) - 5, Y(v.job ? v.line : v.pick.z) - 5, 10, 10);
}
// ---------- loop ----------
function advance(dt) {
  if (paused || !W) return; const fast = screen === "fly" && !orbit && (keys.has("KeyX") || W.auto) ? 4 : 1; control(dt * fast); W.step(dt * fast); events();
  if (screen === "fly") { if (orbit) { hold -= dt; if (hold <= 0 && !next(true)) { endT += dt; if (endT > 0.1 || !W.missiles.length) return endStrike(); } }
    if (me.delay > 0) { const o = launched.find((v) => v.alive && !(v.delay > 0)); view.watch = o || null; } else view.watch = null; }
}
function draw(dt) { if (!W) return; const v = screen === "fly" ? (me.delay > 0 ? view.watch : me) : null; view.frame(dt, v, v === me ? mode : "chase", orbit || (screen === "fly" && !v ? { p: [0, 30, 100], r: 420, h: 40, a: 0.4 } : null)); if (orbit?.snap) orbit.snap = 0; if (screen === "fly") hud(dt); audio.engine(screen === "fly" && !orbit && !paused ? v : null, view.under); }
if (view) { menu(); let t0 = performance.now(), auto = true; const loop = (t) => { requestAnimationFrame(loop); if (!auto) return; const dt = clamp((t - t0) / 1000, 0, 0.1); t0 = t; if (screen === "plan") return; advance(dt); draw(paused ? 0 : dt); }; requestAnimationFrame(loop);
  if (local) window.__kf = { get W() { return W; }, get me() { return me; }, get screen() { return screen; }, get launched() { return launched; }, get orbit() { return orbit; }, view, OPS, begin, menu, launch, next, press, keys, hold: (v) => { auto = !v; t0 = performance.now(); }, mode: (m) => { mode = m; }, orbitAt: (o) => { orbit = o; hold = 1e9; }, target: (fn) => { pick = targets().find(fn) || pick; if (screen === "plan") { picked(); chart(); } return pick; }, net: (line, x) => pick = { type: "net", line, x, z: line, name: "Boom", t: { p: [x, 0, line] } }, add: queueUp, bot: () => { if (me) me.ai = true; }, step: (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) advance(dt); }, draw: () => draw(1 / 30) };
}

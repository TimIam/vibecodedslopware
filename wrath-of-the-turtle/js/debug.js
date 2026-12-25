// Debug mode: hold Ctrl and Shift, press . and , to switch it on or off. It draws every hitbox on a flat sheet over the page, so
// nothing can stand in front of one, and a click on a box says what it is. It only reads the World; the one thing it can do is freeze it.
import { THREE, Kit } from "./kit.js"; import { T, dirOf } from "./sim.js"; import { draw as ART } from "./scenery.js"; import { TURTLES } from "./turtles.js";
const TAU = Math.PI * 2, KINDS = {
  turtle: ["Turtle", "#ffffff"], npc: ["People", "#ff4fa3"], loose: ["Loose things", "#35d04f"], fixed: ["Fixed things", "#2aa7ff"],
  solid: ["Walls and scenery", "#ff7a1a"], zone: ["Trigger zones", "#ffe13a"], edge: ["Edges and water", "#b98bff"],
};
const round = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : String(v)), nice = (s) => s.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// everything with a hitbox, as it is this instant --------------------------------------------------------------------------
export function hitboxes(w) {
  const out = [], u = w.turtle, g = (x, z) => w.groundAt(x, z) ?? 0, add = (kind, id, name, ref, shape, off) => out.push({ kind, id, name, ref, shape, off: !!off });
  const post = (x, z, r, y0, y1) => ({ x, z, r, y0, y1 }), flat = (x, z, r, y = g(x, z)) => post(x, z, r, y + 0.03, y + 0.03);
  w.solids.forEach((s, i) => { if (s.h <= 0) return; const y0 = Math.min(0, g(s.x, s.z)); add("solid", `solid-${i}`, s.tag || "wall", s, s.r ? post(s.x, s.z, s.r, y0, s.h) : { x: s.x, z: s.z, w: s.w, d: s.d, y0, y1: s.h }, s.off); });
  w.props.forEach((p, i) => { if (!p.gone && p.r > 0) add(p.fixed ? "fixed" : "loose", `prop-${i}`, p.name, p, post(p.x, p.z, p.r, p.y, p.y + p.ht), p.ghost || p.on || u.carry === p); });
  w.npcs.forEach((n, i) => { if (!n.gone) add("npc", `npc-${n.id ?? i}`, n.name, n, post(n.x, n.z, n.r, n.y, n.y + n.ht)); });
  if (u.state !== "away") { const [dx, dz] = dirOf(u.h); add("turtle", "turtle", "Seymour", u, post(u.x, u.z, u.r, u.y, u.y + 0.95)); add("zone", "bite", "Bite reach", BITE, flat(u.x + dx * 0.75, u.z + dz * 0.75, T.biteReach - 0.3, u.y)); }
  const zone = (id, name, x, z, r, does) => add("zone", id, name, (w.dbgZones ||= {})[id] = Object.assign(w.dbgZones?.[id] || {}, { does }), flat(x, z, r));
  (w.level.zones?.(w) || []).forEach(([name, x, z, r, does], i) => zone(`zone-${i}`, name, x, z, r, does));
  if (w.npcs.length) zone("exit", "Way out", ...(w.level.exit || w.spawn), 1.3, "Anybody who catches the turtle carries him here and lets go.");
  const b = w.flags.b; if (b) { b.bolts.forEach((q, i) => q.t >= 0 && !q.hit && zone(`bolt-${i}`, "Lightning", q.x, q.z, 1.35, "Hurts when the ring closes. In a shell, within 1.5, it goes back.")); if (b.hand && !b.hand.down) zone("hand", "Hand landing", b.hand.x, b.hand.z, 2.1, "Hurts when the hand comes down."); for (const p of w.props) if (p.falling && !p.gone) zone(`slab-${p.id}`, "Tablet landing", p.x, p.z, 1.15, "Hurts when the tablet lands."); }
  return out;
}
const BITE = { does: "What BITE can reach: anything whose own radius touches this ring." };

// the lines where water starts, clouds stop and the page ends; worked out once per chapter
function edges(w) {
  const b = w.bounds, x0 = b.r ? -b.r : b.x0, x1 = b.r ? b.r : b.x1, z0 = b.r ? -b.r : b.z0, z1 = b.r ? b.r : b.z1, N = 0.4, lines = [];
  lines.push(b.r ? Array.from({ length: 73 }, (_, i) => [Math.cos(i / 72 * TAU) * b.r, Math.sin(i / 72 * TAU) * b.r]) : [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]]);
  for (const f of [(x, z) => !!w.waterAt(x, z), (x, z) => w.groundAt(x, z) === null]) {
    const cut = (ax, az, bx, bz) => { const A = f(ax, az); if (A === f(bx, bz)) return null; for (let i = 0; i < 6; i++) { const mx = (ax + bx) / 2, mz = (az + bz) / 2; if (f(mx, mz) === A) { ax = mx; az = mz; } else { bx = mx; bz = mz; } } return [(ax + bx) / 2, (az + bz) / 2]; };
    for (let x = x0; x < x1; x += N) for (let z = z0; z < z1; z += N) { const c = [cut(x, z, x + N, z), cut(x + N, z, x + N, z + N), cut(x + N, z + N, x, z + N), cut(x, z + N, x, z)].filter(Boolean); for (let i = 0; i + 1 < c.length; i += 2) lines.push([c[i], c[i + 1]]); }
  }
  return lines;
}

const hull = (P) => { const p = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const h = []; for (const c of q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (c[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (c[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(c); } h.pop(); return h; }; return [...half(p), ...half(p.reverse())]; };
const area = (h) => Math.abs(h.reduce((a, p, i) => { const q = h[(i + 1) % h.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const inside = (h, x, y) => { let s = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (c && s && Math.sign(c) !== s) return false; if (c) s = Math.sign(c); } return h.length > 2; };

export class Debug {
  constructor(host, view, game) {
    this.view = view; this.game = game; this.on = false; this.freeze = false; this.steps = 0; this.show = Object.fromEntries(Object.keys(KINDS).map((k) => [k, true])); this.sel = null; this.shown = [];
    this.cv = el("canvas"); this.cv.id = "dbg"; this.g = this.cv.getContext("2d"); this.box = el("aside"); this.box.id = "dbgBox"; this.box.setAttribute("aria-label", "Hitboxes"); this.cv.hidden = this.box.hidden = true; host.append(this.cv, this.box);
    const top = el("header"), x = el("button", "", "Close"); x.type = "button"; x.onclick = () => this.toggle(false); top.append(el("h2", "", "Hitboxes"), x); const legend = el("div", "dbgKinds"); this.counts = {};
    for (const [k, [name, col]] of Object.entries(KINDS)) { const l = el("label"), c = el("input"), sw = el("i"); c.type = "checkbox"; c.checked = true; c.onchange = () => { this.show[k] = c.checked; }; sw.style.background = col; this.counts[k] = el("small"); l.append(c, sw, el("span", "", name), this.counts[k]); legend.append(l); }
    const row = el("div", "row"); this.fz = el("button", "", "Freeze"); this.st = el("button", "", "One step"); for (const b of [this.fz, this.st]) { b.type = "button"; row.append(b); } this.st.disabled = true; this.fz.onclick = () => { this.freeze = !this.freeze; this.fz.setAttribute("aria-pressed", this.freeze); this.fz.textContent = this.freeze ? "Unfreeze" : "Freeze"; this.st.disabled = !this.freeze; }; this.st.onclick = () => { this.steps++; };
    this.info = el("div", "dbgInfo"); this.box.append(top, legend, row, this.info); this.box.addEventListener("click", () => this.game().focus()); this.blank();
  }
  toggle(on = !this.on) { this.on = on; this.cv.hidden = this.box.hidden = !on; if (!on) { this.sel = null; this.blank(); if (this.freeze) this.fz.onclick(); } }
  blank() { this.key = null; this.info.replaceChildren(el("p", "", "Click a hitbox to see what it is. Click again to reach the next one underneath. SPACE still bashes.")); }

  // the camera is orthographic, so four projected points give the whole mapping
  lens() { const p = (...a) => this.view.project(...a), O = p(0, 0, 0), X = p(1, 0, 0), Y = p(0, 1, 0), Z = p(0, 0, 1); this.m = [O, [X[0] - O[0], X[1] - O[1]], [Y[0] - O[0], Y[1] - O[1]], [Z[0] - O[0], Z[1] - O[1]]]; }
  at(x, y, z) { const [O, X, Y, Z] = this.m; return [O[0] + X[0] * x + Y[0] * y + Z[0] * z, O[1] + X[1] * x + Y[1] * y + Z[1] * z]; }
  lines(s) { // each outline as a list of screen points
    if (s.r) { const ring = (y) => Array.from({ length: 25 }, (_, i) => this.at(s.x + Math.cos(i / 24 * TAU) * s.r, y, s.z + Math.sin(i / 24 * TAU) * s.r)), a = ring(s.y0); if (s.y1 - s.y0 < 0.01) return { hull: a.slice(1), rows: [a] }; const b = ring(s.y1), h = hull([...a, ...b]); return { hull: h, rows: [a, b, [...h, h[0]]] }; }
    const c = (y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => this.at(s.x + i * s.w, y, s.z + j * s.d)), a = c(s.y0), b = c(s.y1); return { hull: hull([...a, ...b]), rows: [[...a, a[0]], [...b, b[0]], ...a.map((p, i) => [p, b[i]])] };
  }
  draw(w) {
    if (!this.on) return; if (this.of !== w) { this.of = w; this.sel = this.last = null; this.blank(); } const { cv, g, view } = this, k = Math.min(devicePixelRatio || 1, 2), W = Math.round(view.cssW * k), H = Math.round(view.cssH * k); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, view.cssW, view.cssH); g.lineJoin = "round"; this.lens();
    const all = hitboxes(w), n = {}; for (const h of all) n[h.kind] = (n[h.kind] || 0) + 1; for (const q in KINDS) { const t = q === "edge" ? "" : String(n[q] || 0); if (this.counts[q].textContent !== t) this.counts[q].textContent = t; }
    const trace = (rows) => { g.beginPath(); for (const r of rows) r.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); }, ink = (col, wide) => { g.lineWidth = wide + 2; g.strokeStyle = "rgb(30 18 28/.55)"; g.stroke(); g.lineWidth = wide; g.strokeStyle = col; g.stroke(); };
    if (this.show.edge) { if (this.edgeOf !== w) { this.edgeOf = w; this.edge = edges(w); } g.setLineDash([]); trace(this.edge.map((l) => l.map(([x, z]) => this.at(x, 0.03, z)))); ink(KINDS.edge[1], 2); }
    this.shown = all.filter((h) => this.show[h.kind]); let chosen = null;
    for (const h of this.shown) { Object.assign(h, this.lines(h.shape)); if (this.sel && h.ref === this.sel.ref) { chosen = h; continue; } const col = KINDS[h.kind][1]; trace([h.hull]); g.globalAlpha = h.off ? 0.04 : 0.13; g.fillStyle = col; g.fill(); g.globalAlpha = h.off ? 0.75 : 1; g.setLineDash(h.off || h.kind === "zone" ? [6, 5] : []); trace(h.rows); ink(col, 1.6); g.globalAlpha = 1; }
    if (chosen) { const col = KINDS[chosen.kind][1]; g.setLineDash([]); trace([chosen.hull]); g.globalAlpha = 0.38; g.fillStyle = col; g.fill(); g.globalAlpha = 1; trace(chosen.rows); ink(col, 3.4); }
    if (this.sel) this.fill(w, all.find((h) => h.ref === this.sel.ref));
  }
  // smallest first, so a gnome is not lost behind a church; the same spot again gives the next one
  pick(w, x, y) {
    this.lens(); const hits = this.shown.filter((h) => inside(h.hull, x, y)).sort((a, b) => (a.kind === "zone") - (b.kind === "zone") || area(a.hull) - area(b.hull)), same = this.last && Math.hypot(this.last.x - x, this.last.y - y) < 7; let i = 0;
    if (same && this.sel) i = (hits.findIndex((h) => h.ref === this.sel.ref) + 1) % (hits.length || 1); this.last = { x, y }; this.key = null; this.stats = null;
    if (!hits.length) { this.sel = null; this.ground(w, x, y); return null; } const h = hits[i]; this.sel = { ref: h.ref, note: hits.length > 1 ? `${i + 1} of ${hits.length} under the pointer. Click again for the next.` : "" }; this.fill(w, h); return h;
  }
  ground(w, x, y) {
    const [O, X, , Z] = this.m, a = x - O[0], b = y - O[1], q = X[0] * Z[1] - X[1] * Z[0], gx = (a * Z[1] - b * Z[0]) / q, gz = (b * X[0] - a * X[1]) / q, h = w.groundAt(gx, gz), near = (w.decor || []).map((d) => [Math.hypot(d.x - gx, d.z - gz), d]).filter(([r]) => r < 1.2).sort((p, r) => p[0] - r[0]).slice(0, 4).map(([, d]) => d.kind);
    this.table({ name: "No hitbox here", code: "ground", kind: null, note: near.length ? "The scenery below is only paint. He walks through it." : "" }, { Ground: { Spot: `x ${round(gx)}, z ${round(gz)}`, Height: h === null ? "none, he falls" : round(h), Water: w.waterAt(gx, gz) ? "yes" : "no", ...(near.length ? { "Scenery nearby": near.join(", ") } : {}) } });
  }
  // what the model behind a hitbox is made of
  model(w, h) {
    const v = this.view, r = h.ref; if (h.kind === "solid") { const d = r.art; if (!d || !ART[d.kind]) return { Model: d ? d.kind : "none, only a hitbox" }; const k = new Kit(0); ART[d.kind](k, d); const b = new THREE.Box3().setFromArray(k.p), s = b.getSize(new THREE.Vector3()).multiplyScalar(d.s || 1); return { Model: d.kind, Source: "scenery.js", Triangles: k.p.length / 9, "Drawn size": size(s), Turned: `${Math.round((d.rot || 0) * 180 / Math.PI)}°`, Scale: round(d.s || 1) }; }
    const g = h.kind === "turtle" ? (r.suit ? v.suited : v.turtle) : h.kind === "npc" ? v.people[w.npcs.indexOf(r)] : v.things.get(r); if (!g) return { Model: "none, only a hitbox" };
    let tri = 0, parts = 0; g.traverse((o) => { if (o.isMesh) { parts++; const a = o.geometry; tri += (a.index ? a.index.count : a.attributes.position.count) / 3; } }); const s = new THREE.Box3().setFromObject(g, true).getSize(new THREE.Vector3()), t = TURTLES.find((q) => q.id === v.who) || TURTLES[0];
    return { Model: h.kind === "turtle" ? t.name : r.kind, ...(h.kind === "turtle" ? { "Model id": t.id, Suit: r.suit ? "on" : "off" } : {}), Source: h.kind === "turtle" && t.id !== "now" ? "turtles.js" : "actors.js", Triangles: Math.round(tri), Parts: parts, "Drawn size": size(s) };
  }
  fill(w, h) {
    if (!h) { if (this.key !== "gone") { this.key = "gone"; this.info.replaceChildren(el("p", "", "That one is gone.")); } return; }
    const s = h.shape, r = h.ref; this.stats ||= h.kind === "zone" ? {} : this.model(w, h); const flat = s.y1 - s.y0 < 0.01, off = h.kind === "solid" ? s.off || r.off : r.ghost || r.on || w.turtle.carry === r;
    const box = { Shape: s.r ? (flat ? "circle on the ground" : "cylinder") : "box", ...(s.r ? { Radius: round(s.r) } : { Width: round(s.w * 2), Depth: round(s.d * 2) }), ...(flat ? {} : { Height: round(s.y1 - s.y0) }), Centre: `x ${round(s.x)}, z ${round(s.z)}`, ...(flat ? {} : { Bottom: round(s.y0), Top: round(s.y1) }) };
    if (h.kind !== "zone" && h.kind !== "turtle") box.Collides = off ? "no, switched off" : r.only ? "yes, but not with the turtle" : h.kind === "fixed" && (r.solid === false || r.broken) ? "no, but it can be hit" : "yes";
    if (h.kind === "turtle") Object.assign(box, { "Against walls": "0.5 radius", "Against things": "0.42 radius", "When bashing": `${round(T.r + 0.1)} things, ${round(T.r + 0.12)} people` });
    const state = {}, does = []; const skip = new Set(["x", "z", "r", "w", "d", "h", "ht", "name", "tag", "art", "kind", "does", "id", "off", "vx", "vy", "vz", "x0", "y0", "z0"]);
    if (h.kind !== "zone" && h.kind !== "solid") { state.Position = `x ${round(r.x)}, y ${round(r.y)}, z ${round(r.z)}`; state.Speed = round(Math.hypot(r.vx || 0, r.vy || 0, r.vz || 0) || r.speedNow || 0); state.Facing = `${Math.round((r.h || 0) * 180 / Math.PI)}°`; }
    for (const [k, v] of Object.entries(r)) { if (typeof v === "function") { if (/^on[A-Z]/.test(k)) does.push(k.slice(2).toLowerCase()); else if (k !== "only") does.push(k); continue; } if (skip.has(k) || v === undefined || (v === null && !["carry"].includes(k))) continue; state[nice(k)] = say(v); } if (does.length) state["Own code for"] = does.join(", ");
    const groups = { ...(Object.keys(this.stats).length ? { Model: this.stats } : {}), Hitbox: box, ...(Object.keys(state).length ? { "Right now": state } : {}) }; this.table({ name: nice(h.kind === "turtle" ? this.stats.Model : h.name), code: h.id, kind: h.kind, note: [r.does, this.sel.note].filter(Boolean).join(" ") }, groups);
  }
  table(head, groups) { // rebuilt only when the rows change, so numbers tick over without losing a text selection
    const key = head.code + head.note + Object.entries(groups).map(([g, r]) => g + Object.keys(r)).join(); if (key !== this.key) {
      this.key = key; this.cells = []; const h = el("h3", "", head.name), id = el("p", "dbgId"); id.append(el("code", "", head.code)); if (head.kind) { const c = el("span", "", KINDS[head.kind][0]), i = el("i"); i.style.background = KINDS[head.kind][1]; c.prepend(i); id.append(c); } const copy = el("button", "", "Copy as JSON"); copy.type = "button"; copy.onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(this.data, null, 2)); copy.textContent = "Copied"; } catch { copy.textContent = "The browser said no"; } };
      this.info.replaceChildren(h, id, ...(head.note ? [el("p", "", head.note)] : [])); for (const [g, rows] of Object.entries(groups)) { const t = el("table"), c = el("caption", "", g); t.append(c); for (const k of Object.keys(rows)) { const tr = el("tr"), td = el("td"); const th = el("th", "", k); th.scope = "row"; tr.append(th, td); t.append(tr); this.cells.push(td); } this.info.append(t); } this.info.append(copy);
    }
    let i = 0; for (const rows of Object.values(groups)) for (const v of Object.values(rows)) { const c = this.cells[i++], t = String(v); if (c.textContent !== t) c.textContent = t; } this.data = { name: head.name, id: head.code, type: head.kind && KINDS[head.kind][0], ...groups };
  }
}
const size = (s) => `${round(s.x)} × ${round(s.y)} × ${round(s.z)}`;
const say = (v) => { if (typeof v === "number") return round(v); if (v === null) return "nothing"; if (typeof v !== "object") return v === true ? "yes" : v === false ? "no" : v; if (v instanceof Set) return `${v.size} things`; if (Array.isArray(v)) return v.length ? v.map((q) => (q && typeof q === "object" ? q.name || (q.x != null ? `(${round(q.x)}, ${round(q.z)})` : "…") : typeof q === "number" ? round(q) : q)).join(", ") : "none"; return v.name || (v.state ? "Seymour" : JSON.stringify(v)); };

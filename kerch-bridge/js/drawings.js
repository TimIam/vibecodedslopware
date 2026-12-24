// The four structural drawings, projected from the same members as the 3D scene.
import { MEMBERS, ASBUILT, DIM } from "./members.js";
import { FINDINGS } from "./data.js";

const INK = "#1d2f3a", RED = "#c62d17", WORK = "#a87200", SEA = "#2b7f9e", PAPER = "#f7f5ee";
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const corners = (r) => {
  const d = norm(sub(r.b, r.a)), up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], w = norm(cross(d, up)), h = norm(cross(w, d)), o = [];
  for (const e of [r.a, r.b]) for (const i of [-1, 1]) for (const j of [-1, 1]) o.push(e.map((v, q) => v + w[q] * i * r.w / 2 + h[q] * j * r.h / 2)); return o;
};
const hull = (p) => {
  p = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (q) => { const s = []; for (const v of q) { while (s.length > 1 && c(s[s.length - 2], s[s.length - 1], v) <= 0) s.pop(); s.push(v); } s.pop(); return s; };
  return half(p).concat(half(p.reverse()));
};
const within = (r, a, b) => Math.max(r.a[0], r.b[0]) > a && Math.min(r.a[0], r.b[0]) < b;

// proj: metres right and metres up on the sheet, then depth (bigger is nearer)
export const VIEWS = [
  { key: "L", name: "Left elevation", sub: "From the Black Sea side, looking northeast. Road bridge left out.", box: [-152, 152, -14, 90], proj: (p) => [p[0], p[1], p[2]], keep: (r) => r.g === "rail" || r.g === "work" },
  { key: "R", name: "Right elevation", sub: "From the Azov side, looking southwest. Road gap in front.", box: [-152, 152, -14, 90], proj: (p) => [-p[0], p[1], -p[2]], keep: () => true, faint: (r) => r.g === "rail" },
  { key: "T", name: "Top plan", sub: "Looking straight down. Road bridge above, rail arch below.", box: [-152, 152, -26, 82], proj: (p) => [p[0], -p[2], p[1]], keep: () => true },
  { key: "E", name: "Side elevation", sub: "End-on from Kerch, looking along the bridge at the damaged support.", box: [-92, 34, -12, 76], proj: (p) => [p[2], p[1], -p[0]], keep: (r) => within(r, -124, -58) && !(r.g !== "wreck" && r.a[0] < -121) && !(r.g === "work" && r.f === 18) },
];

export function drawView(canvas, view, { sel = 0, built = false, big = false } = {}) {
  const W = canvas.clientWidth, H = canvas.clientHeight; if (!W || !H) return;
  const dpr = Math.min(3, window.devicePixelRatio || 1); canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext("2d"); g.scale(dpr, dpr); g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const [x0, x1, y0, y1] = view.box, pad = big ? 34 : 6, s = Math.min((W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
  const ox = W / 2 - (x0 + x1) / 2 * s, oy = H / 2 + (y0 + y1) / 2 * s, at = (p) => { const q = view.proj(p); return [ox + q[0] * s, oy - q[1] * s, q[2]]; };
  const map = canvas._map = { at, marks: [] };
  g.lineJoin = g.lineCap = "round";
  const base = big ? 0.9 : 0.55;
  if (view.key !== "T") {
    g.fillStyle = "rgba(43,127,158,.1)"; g.fillRect(0, oy, W, 9 * s); g.strokeStyle = SEA; g.lineWidth = base; g.beginPath(); g.moveTo(0, oy); g.lineTo(W, oy); g.stroke();
    g.strokeStyle = "#8d8468"; g.beginPath(); g.moveTo(0, oy + 8.5 * s); g.lineTo(W, oy + 8.5 * s); g.stroke();
  }
  const rows = MEMBERS.filter((r) => !r.no && view.keep(r)).map((r) => { const c = corners(r).map(at); return { r, c, z: (at(r.a)[2] + at(r.b)[2]) / 2 }; }).sort((a, b) => a.z - b.z);
  for (const { r, c } of rows) {
    const f = r.f && !r.soft, on = r.f && r.f === sel, ink = r.ghost ? SEA : r.g === "work" ? WORK : f || on ? RED : INK;
    g.globalAlpha = view.faint?.(r) && !f && !on ? 0.42 : 1; g.strokeStyle = ink; g.setLineDash(r.ghost ? [3, 2.5] : []);
    const a = at(r.a), b = at(r.b), th = Math.min(r.w, r.h) * s, len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (th < 1.5 && len > 1) { g.lineWidth = Math.max(base * (f || on ? 1.9 : 1), th * 0.75) * (on ? 1.6 : 1); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    else {
      const h = hull(c); if (h.length < 3) continue;
      g.beginPath(); h.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = r.ghost ? "rgba(43,127,158,.07)" : on ? "#f6b9a8" : f && r.g !== "work" ? "#f3d5cb" : PAPER; g.fill(); g.lineWidth = base * (on ? 2 : f ? 1.5 : 1); g.stroke();
    }
  }
  g.globalAlpha = 1; g.setLineDash([]);
  if (built) {
    g.strokeStyle = "#2968a0"; g.lineWidth = base; g.globalAlpha = 0.55; g.setLineDash([4, 3]);
    for (const r of ASBUILT) if ((r.g === "road" && view.key !== "L" && view.key !== "E") || (r.g === "rail" && view.keep(r))) { const a = at(r.a), b = at(r.b); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    g.globalAlpha = 1; g.setLineDash([]);
  }
  // dimensions and end names
  const fs = big ? 13 : 10; g.font = `500 ${fs}px "Barlow Condensed", sans-serif`; g.textBaseline = "middle"; g.textAlign = "center";
  const label = (t, x, y, c = INK) => { const w = g.measureText(t).width + 6; g.fillStyle = PAPER; g.fillRect(x - w / 2, y - fs / 2 - 1, w, fs + 2); g.fillStyle = c; g.fillText(t, x, y); };
  const dim = (a, b, t) => { const p = at(a), q = at(b), v = Math.abs(p[0] - q[0]) < 1; g.strokeStyle = INK; g.lineWidth = base; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
    for (const e of [p, q]) { g.moveTo(e[0] - (v ? 3 : 0), e[1] - (v ? 0 : 3)); g.lineTo(e[0] + (v ? 3 : 0), e[1] + (v ? 0 : 3)); } g.stroke(); label(t, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); };
  if (view.key === "L" || view.key === "R") {
    dim([DIM.X0, 86, 0], [-DIM.X0, 86, 0], "227 m"); dim([0, 0, 0], [0, 34, 0], "35 m"); if (big) dim([0, 35, 0], [0, 80, 0], "45 m rise, deck to crown");
    label("KERCH", at([-138, 86, 0])[0], at([0, 86, 0])[1]); label("TAMAN", at([138, 86, 0])[0], at([0, 86, 0])[1]);
  } else if (view.key === "T") {
    dim([-140, 0, 0], [-140, 0, -54], "54 m"); label("KERCH", at([-138, 0, 20])[0], at([0, 0, 20])[1]); label("TAMAN", at([138, 0, 20])[0], at([0, 0, 20])[1]);
    label("ROAD GAP", at([0, 0, -54])[0], at([0, 0, -76])[1], RED);
    const n = at([112, 0, -8]), q = big ? 24 : 13; g.save(); g.translate(n[0], at([0, 0, -26])[1]); g.rotate(Math.atan2(-0.5, -0.87)); g.strokeStyle = g.fillStyle = INK; g.beginPath(); g.moveTo(-q, 0); g.lineTo(q, 0); g.lineTo(q - 5, -3); g.moveTo(q, 0); g.lineTo(q - 5, 3); g.stroke(); g.restore();
    label("N", n[0] - q * 0.87 - 7, at([0, 0, -26])[1] - q * 0.5 - 3);
  } else { label("RAIL ARCH", at([0, 0, 0])[0], at([0, 73, 0])[1]); label("ROAD SUPPORT", at([0, 0, -54])[0], at([0, 45, 0])[1]); }
  // numbers
  for (const f of FINDINGS) if (view.views !== "" && f.views.includes(view.key)) {
    const p = at(f.p), r = big ? 11 : 7.5, c = f.conf === "inferred" ? SEA : f.kind === "work" ? WORK : RED;
    let x = p[0], y = p[1]; for (let n = 0; n < 14 && map.marks.some((m) => Math.hypot(m.x - x, m.y - y) < r * 2.05); n++) { x = p[0] + Math.cos(n * 0.9 - 1.6) * r * (1.7 + n * 0.22); y = p[1] + Math.sin(n * 0.9 - 1.6) * r * (1.7 + n * 0.22); }
    x = Math.max(r + 1, Math.min(W - r - 1, x)); y = Math.max(r + 1, Math.min(H - r - 1, y));
    g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(x, y); g.stroke();
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = f.id === sel ? c : PAPER; g.fill(); g.stroke(); g.fillStyle = f.id === sel ? "#fff" : c; g.font = `600 ${big ? 13 : 10}px "Barlow Condensed", sans-serif`; g.fillText(f.id, x, y + 0.5);
    map.marks.push({ x, y, r, id: f.id });
  }
}

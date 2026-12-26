// The cord: a patch cable from the server you're in to the channel you're in. When you switch, the
// plug swings to the new socket and the slack settles.
import { $ } from "./util.js";

const still = matchMedia("(prefers-reduced-motion: reduce)");
let from = null, at = null, sag = 0, pull = 0, raf = 0, prev = 0;

function targets() {
  const left = $("#left").getBoundingClientRect(), list = $("#channels").getBoundingClientRect();
  const jack = $('#rail .jack[aria-current="true"]'), hole = $('#channels .channel[aria-current="true"] .hole');
  if (!jack || !hole || !left.width) return null;
  const j = jack.getBoundingClientRect(), o = hole.getBoundingClientRect();
  return {
    a: { x: j.right - left.left - 1, y: Math.max(8, Math.min(j.top + j.height / 2, innerHeight - 70)) - left.top },
    b: { x: o.left + o.width / 2 - left.left, y: o.top + o.height / 2 - left.top },
    seen: o.top > list.top - 6 && o.bottom < list.bottom + 6,
  };
}
function draw(t) {
  const svg = $("#cord");
  svg.style.opacity = t?.seen ? 1 : 0;
  if (!t) return;
  const { x: ax, y: ay } = from, { x: bx, y: by } = at, dy = by - ay, hang = Math.min(14, Math.abs(dy) * 0.2) + sag;
  // Out of the server to the right, down the gutter, and into the socket from the left.
  const d = `M${ax} ${ay} C${ax + 20} ${ay + dy * 0.1 + hang}, ${bx - 30} ${by - dy * 0.1 + hang * 0.6}, ${bx - 11} ${by}`;
  for (const p of svg.querySelectorAll("path")) p.setAttribute("d", d);
  $("#plug").setAttribute("transform", `translate(${bx} ${by})`);
}
function step(now) {
  const dt = Math.min(0.032, (now - prev) / 1000 || 0.016), t = targets();
  prev = now;
  raf = 0;
  if (!t) return draw(null);
  const k = 1 - Math.exp(-dt * 16);
  let far = 0;
  for (const [p, q] of [[from, t.a], [at, t.b]]) for (const ax of ["x", "y"]) { const d = q[ax] - p[ax]; p[ax] += d * k; far = Math.max(far, Math.abs(d)); }
  pull += (-sag * 140 - pull * 11) * dt;       // a damped spring
  sag += pull * dt;
  if (far < 0.3 && Math.abs(sag) < 0.3 && Math.abs(pull) < 3) { from = t.a; at = t.b; sag = pull = 0; return draw(t); }
  draw(t);
  raf = requestAnimationFrame(step);
}
export function plugIn() {
  const t = targets();
  if (!t) return draw(null);
  if (!at || still.matches || document.hidden) { from = t.a; at = t.b; return draw(t); }
  const far = Math.hypot(t.b.x - at.x, t.b.y - at.y);
  if (far > 4) pull += Math.min(260, far * 1.6);
  if (!raf) { prev = performance.now(); raf = requestAnimationFrame(step); }
}
const snap = () => { const t = targets(); if (t) { from = t.a; at = t.b; } draw(t); };
addEventListener("resize", snap);
$("#channels").addEventListener("scroll", snap, { passive: true });
$("#rail").addEventListener("scroll", snap, { passive: true });

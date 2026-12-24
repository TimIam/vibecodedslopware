// The Santa hat as a cartoon: flat colour, one shadow, and the same outline as the avatar under it.
import { line } from './santa.js';
const TAU = Math.PI * 2;
export function create(canvas) {
  const g = canvas.getContext('2d');
  // a shape made of circles: drawn once fat in ink and once in colour, so the outline only runs round the outside
  const blobs = (list, fill, ink, lw) => { for (const [col, grow] of ink ? [[ink, lw], [fill, 0]] : [[fill, 0]]) { g.fillStyle = col; g.beginPath(); for (const [x, y, r] of list) { g.moveTo(x + r + grow, y); g.arc(x, y, r + grow, 0, TAU); } g.fill(); } };
  function hat(o, ink) {
    g.save(); g.translate(o.x, o.y); g.rotate(o.roll); g.scale(o.size * o.side, -o.size); const lw = 0.026;
    const spine = Array.from({ length: 45 }, (_, i) => { const t = i / 44, [x, y] = line(t, o.sw); return [x + 0.05 * t * t, y + 0.05 * Math.sin(Math.PI * t), 0.435 * (1 - t) ** 1.25 + 0.04]; });
    g.save(); g.beginPath(); g.rect(-2, 0, 4, 3); // the sleeve starts at the band, but the tip may hang below it
    g.rect(0.52, -2, 3, 2); g.clip(); blobs(spine, '#d9322e', ink, lw);
    g.beginPath(); for (const [x, y, r] of spine) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.clip();
    blobs(spine.map(([x, y, r], i) => [x + r * 0.5, y - r * 0.42, r * 0.84 * (i > 4 ? 1 : 0.9)]), '#ae2025'); // the shaded underside
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,190,170,.6)'; g.lineWidth = 0.035; g.beginPath(); for (let i = 7; i < 21; i++) { const [x, y, r] = spine[i], [x2, y2] = spine[i + 1], n = Math.hypot(x2 - x, y2 - y) || 1; g[i > 7 ? 'lineTo' : 'moveTo'](x - (y2 - y) / n * r * 0.72, y + (x2 - x) / n * r * 0.72); } g.stroke();
    g.strokeStyle = ink; g.lineWidth = 0.016; for (const [i, k] of [[25, 0.55], [30, 0.5]]) { const [x, y, r] = spine[i]; g.beginPath(); g.moveTo(x - r * 0.1, y - r * 0.95); g.quadraticCurveTo(x + r * 0.1, y - r * 0.4, x + r * 0.32, y - r * 0.95 + r * k); g.stroke(); }
    g.restore();
    const fluff = (cx, cy, r) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU + o.seed; return [cx + Math.cos(a) * r * 0.68, cy + Math.sin(a) * r * 0.68, r * 0.42]; }).concat([[cx, cy, r * 0.8]]);
    const [bx, by] = spine[44]; blobs(fluff(bx, by, 0.125), '#fffaf0', ink, lw); g.fillStyle = '#d9d7dc'; g.beginPath(); g.ellipse(bx + 0.03, by - 0.055, 0.06, 0.028, 0.4, 0, TAU); g.fill();
    // the band, bowed a little because it goes round a head
    const n = 9, band = Array.from({ length: n }, (_, i) => { const u = i / (n - 1) * 2 - 1; return [u * 0.485, 0.02 - 0.05 * (1 - u * u) + (i % 2 ? 0.012 : -0.008), 0.092 - 0.012 * Math.abs(u)]; });
    const fill = band.concat(Array.from({ length: 24 }, (_, i) => { const u = i / 23 * 2 - 1; return [u * 0.47, 0.02 - 0.05 * (1 - u * u), 0.076]; })); blobs(fill, '#fffaf0', ink, lw);
    g.strokeStyle = '#cfccd4'; g.lineWidth = 0.02; g.lineCap = 'round'; for (let i = 0; i < n; i++) { const [x, y, r] = band[i]; g.beginPath(); g.arc(x, y, r * 0.66, -TAU * 0.38, -TAU * 0.15); g.stroke(); }
    g.restore();
  }
  return { draw(list, w, h, p, at) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); for (const o of list) hat(o, at.ink); } };
}

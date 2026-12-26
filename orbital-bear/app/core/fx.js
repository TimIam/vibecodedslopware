// Reaction stickers, drawn over whichever avatar is on screen and pinned to its head.
const INK = '#2a180e';
const sticker = (g, path, fill, r) => { g.lineJoin = 'round'; g.lineWidth = r * 0.34; g.strokeStyle = INK; g.stroke(path); g.fillStyle = fill; g.fill(path); };
const star = (r) => { const p = new Path2D(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.34 : r; p.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } p.closePath(); return p; };
export function drawFx(g, w, h, p, at) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
  const m = p.mix * (1 - p.afk); if (m < 0.02 || !at) return;
  const R = at.r * h, cx = at.x * w, cy = at.y * h, t = p.t;
  const put = (x, y, s, f) => { g.save(); g.translate(cx + x * R * (at.spread ?? 1), cy + y * R); g.scale(s, s); f(); g.restore(); };
  g.globalAlpha = Math.min(1, m * 1.4);
  if (p.reaction === 'happy') for (let i = 0; i < 5; i++) { const tw = 0.5 + 0.5 * Math.sin(t * 4.6 + i * 1.9), side = i % 2 ? 1 : -1; put(side * (1.12 + 0.12 * (i % 3)), -0.95 + 0.34 * i, m * (0.45 + 0.6 * tw), () => sticker(g, star(R * 0.17), '#ffe45c', R * 0.12)); }
  else if (p.reaction === 'angry') put(0.62, -0.72, m * (1 + 0.13 * Math.sin(t * 11)), () => {
    const s = R * 0.2; g.lineCap = 'round';
    for (const [lw, c] of [[0.62, INK], [0.36, '#ee2b22']]) { g.strokeStyle = c; g.lineWidth = s * lw; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc((i & 1 ? 1 : -1) * s, (i & 2 ? 1 : -1) * s, s * 0.72, [0.05, 0.55, -0.45, 1.05][i] * Math.PI, ([0.05, 0.55, -0.45, 1.05][i] + 0.4) * Math.PI); g.stroke(); } }
  });
  else if (p.reaction === 'shocked' || p.reaction === 'sad') { const s = (t * 0.5) % 1; g.globalAlpha *= s > 0.8 ? (1 - s) * 5 : 1;
    put(-0.92, -0.72 + 0.5 * s, m, () => { const r = R * 0.13, d = new Path2D(); d.moveTo(0, -r * 2.1); d.bezierCurveTo(r * 0.5, -r, r, -r * 0.5, r, 0.1 * r); d.arc(0, 0.1 * r, r, 0, Math.PI); d.bezierCurveTo(-r, -r * 0.5, -r * 0.5, -r, 0, -r * 2.1); sticker(g, d, '#8fd6ff', R * 0.1); g.fillStyle = '#ffffffcc'; g.beginPath(); g.ellipse(-r * 0.35, r * 0.05, r * 0.2, r * 0.34, 0.3, 0, 7); g.fill(); });
    if (p.reaction === 'shocked') { g.globalAlpha = Math.min(1, m * 1.4); put(0.98, -0.85, m * (1 + 0.06 * Math.sin(t * 14)), () => { const s2 = R * 0.12, b = new Path2D(); b.moveTo(-s2 * 0.8, -s2 * 3.2); b.lineTo(s2 * 0.8, -s2 * 3.2); b.lineTo(s2 * 0.42, 0); b.lineTo(-s2 * 0.42, 0); b.closePath(); b.moveTo(s2 * 0.62, s2 * 1.1); b.arc(0, s2 * 1.1, s2 * 0.62, 0, 7); sticker(g, b, '#ffd23f', R * 0.1); }); } }
  else if (p.reaction === 'smug') { const tw = Math.max(0, Math.sin(t * 2.2)) ** 6; put(0.72, -0.3, m * (0.15 + tw), () => sticker(g, star(R * 0.2), '#fffbe6', R * 0.1)); }
  g.globalAlpha = 1;
}

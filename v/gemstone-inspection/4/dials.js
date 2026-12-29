// The instruments that show something other than the stone: refractometer, dichroscope, spectroscope. Each is drawn on a canvas from what gem.wasm says.
const srgb = v => Math.round(255 * Math.max(0, Math.min(1, v)) ** (1 / 2.2));
const FONT = '"Schibsted Grotesk","Segoe UI",system-ui,sans-serif';

// The scale as the eye sees it, low numbers on top: dark down to the shadow edge, light below it. On the right the same scale enlarged round the edge.
export const LOW = 1.40, HIGH = 1.82;
export function refractometer(c, g, close = true) {
  const x = c.getContext('2d'), w = c.width, h = c.height, e = g.edges(), k = h / 300, mid = g.scaleMiddle(), span = 0.03;
  x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'right';
  const strip = (left, wide, from, to, ticks, big, digits) => {
    const at = v => (v - from) / (to - from) * h, field = left + 58 * k, room = wide - 58 * k;
    for (let y = 0; y < h; y++) { const v = from + (y + 0.5) / h * (to - from), l = g.scaleLight(v) * 0.8, d = Math.abs(v - e.limit) < (to - from) / h * 0.9 && e.any ? 0.75 : 1; x.fillStyle = `rgb(${srgb(l * d)},${srgb(l * d * 0.72)},${srgb(l * d * 0.13)})`; x.fillRect(field, y, room, 1); }
    x.fillStyle = '#e8ebf0'; x.strokeStyle = '#e8ebf0'; x.font = `${12.5 * k}px ${FONT}`;
    for (let i = Math.ceil(from / ticks - 1e-6); i * ticks <= to + 1e-9; i++) { const v = i * ticks, y = at(v), b = i % big === 0; if (y < 1 || y > h - 1) continue; x.fillRect(field - (b ? 11 : 6) * k, y - 0.5 * k, (b ? 11 : 6) * k, Math.max(1, k)); if (b && y > 7 * k && y < h - 7 * k) x.fillText(v.toFixed(digits), field - 14 * k, y); }
    return { at, field, room };
  };
  const whole = strip(0, close ? w * 0.44 : w, LOW, HIGH, 0.01, 5, 2); if (!close) return;
  strip(w * 0.56, w * 0.44, mid - span / 2, mid + span / 2, 0.001, 5, 3);
  // which part of the scale is enlarged
  const a = whole.at(mid - span / 2), b = Math.min(h, whole.at(mid + span / 2)), r = whole.field + whole.room;
  x.strokeStyle = '#8fb8e6'; x.lineWidth = 1.5 * k; x.strokeRect(whole.field + k, a, whole.room - 2 * k, b - a); x.beginPath(); x.moveTo(r, a); x.lineTo(w * 0.55, k); x.lineTo(w * 0.55, h - k); x.lineTo(r, b); x.stroke();
}

// Two windows side by side, each letting one of the stone's two rays through.
export function dichroscope(c, g) {
  const x = c.getContext('2d'), w = c.width, h = c.height, r = Math.min(w, h) * 0.48, s = r * 1.1, v = g.windows().map(srgb);
  x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h);
  [v.slice(0, 3), v.slice(3)].forEach((k, i) => { x.fillStyle = `rgb(${k})`; x.fillRect(w / 2 + (i ? 2 : -2 - s * 1.18), h / 2 - s * 0.66, s * 1.18, s * 1.32); });
}

export function spectrum(c, g) {
  const x = c.getContext('2d'), w = c.width;
  for (let i = 0; i < w; i++) {
    const at = (i + 0.5) / w, n = 700 - 300 * at; let r = 0, v = 0, b = 0;
    if (n < 440) { r = (440 - n) / 60; b = 1; } else if (n < 490) { v = (n - 440) / 50; b = 1; } else if (n < 510) { v = 1; b = (510 - n) / 20; } else if (n < 580) { r = (n - 510) / 70; v = 1; } else if (n < 645) { r = 1; v = (645 - n) / 65; } else r = 1;
    const edge = (n > 660 ? Math.max(0.12, 1 - (n - 660) / 48) : n < 425 ? Math.max(0.12, 1 - (425 - n) / 30) : 1) * 0.55 * g.spectrum(at);
    x.fillStyle = `rgb(${[r, v, b].map(k => srgb(k * edge))})`; x.fillRect(i, 0, 1, c.height);
  }
}

// How much light of each colour comes through, red on the left as in the band.
export function graph(c, g) {
  const x = c.getContext('2d'), w = c.width, h = c.height, y = v => h * (0.9 - 0.78 * v);
  spectrum(c, { spectrum: () => 1 }); x.fillStyle = '#0c0d12e0'; x.fillRect(0, 0, w, h * 0.94);
  x.strokeStyle = '#e8ebf0'; x.lineWidth = h / 48; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i <= w; i++) x.lineTo(i, y(Math.min(1, g.spectrum(Math.min(1, i / w))))); x.stroke();
}

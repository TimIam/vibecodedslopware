// The instruments that show something other than the stone: refractometer, dichroscope, spectroscope. Each is drawn on a canvas from what gem.wasm says.
const srgb = v => Math.round(255 * Math.max(0, Math.min(1, v)) ** (1 / 2.2));
const FONT = '"Schibsted Grotesk","Segoe UI",system-ui,sans-serif';

// The scale through the eyepiece, low numbers on top: dark down to the shadow edge, light below it. It shows a part of the scale round `at`;
// the thin rule on the left shows where that part lies. The handbook's pictures are drawn by the same function, so they look the same.
export const LOW = 1.40, HIGH = 1.82, SPAN = 0.04;
export const within = v => Math.max(LOW + SPAN / 2, Math.min(HIGH - SPAN / 2, v));
export function refractometer(c, g, at = g.scaleMiddle()) {
  const x = c.getContext('2d'), w = c.width, h = c.height, e = g.edges(), k = h / 300, mid = within(at), from = mid - SPAN / 2, y = v => (v - from) / SPAN * h, left = 134 * k;
  x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h); x.textBaseline = 'middle'; x.textAlign = 'right';
  for (let i = 0; i < h; i++) { const v = from + (i + 0.5) / h * SPAN, l = g.scaleLight(v) * 0.8, d = Math.abs(v - e.limit) < SPAN / h * 0.9 && e.any ? 0.75 : 1; x.fillStyle = `rgb(${srgb(l * d)},${srgb(l * d * 0.72)},${srgb(l * d * 0.13)})`; x.fillRect(left, i, w - left, 1); }
  x.fillStyle = '#e8ebf0'; x.font = `600 ${14 * k}px ${FONT}`;
  for (let i = Math.ceil(from * 1000 - 1e-6); i <= (from + SPAN) * 1000 + 1e-6; i++) { const b = i % 5 === 0, s = (b ? 13 : 7) * k, p = y(i / 1000); x.fillRect(left - s, p - 0.6 * k, s, 1.2 * k); if (b && p > 8 * k && p < h - 8 * k) x.fillText((i / 1000).toFixed(3), left - 18 * k, p); }
  // the whole scale, small, without what is on it
  const top = 12 * k, all = h - 24 * k, q = v => top + (v - LOW) / (HIGH - LOW) * all, r = 40 * k; x.fillStyle = '#8b92a0'; x.fillRect(r, top, 1.2 * k, all); x.font = `${11 * k}px ${FONT}`;
  for (let i = 140; i <= 182; i++) { const b = i % 10 === 0, s = (b ? 7 : 3.5) * k; x.fillRect(r - s, q(i / 100) - 0.5 * k, s, k); if (b) x.fillText((i / 100).toFixed(1), r - 10 * k, q(i / 100)); }
  x.strokeStyle = '#8fb8e6'; x.lineWidth = 2 * k; x.strokeRect(r - 8 * k, q(from), 16 * k, q(from + SPAN) - q(from));
}

// Two windows side by side, each letting one of the stone's two rays through. A single crystal fills them evenly. A mass of grains shows mottled:
// both windows show the same grains, and each grain changes colour at its own turn.
let grains = null;
function mottle(w, h) {
  if (grains?.w === w && grains.h === h) return grains;
  const cell = w / 26, nx = Math.ceil(w / cell) + 2, ny = Math.ceil(h / cell) + 2, dots = [], id = new Uint16Array(w * h); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) dots.push([(i - 1 + rnd()) * cell, (j - 1 + rnd()) * cell, rnd() * Math.PI]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ci = Math.floor(x / cell) + 1, cj = Math.floor(y / cell) + 1; let best = 1e9, at = 0;
    for (let j = Math.max(0, cj - 1); j <= Math.min(ny - 1, cj + 1); j++) for (let i = Math.max(0, ci - 1); i <= Math.min(nx - 1, ci + 1); i++) { const n = j * nx + i, d = (dots[n][0] - x) ** 2 + (dots[n][1] - y) ** 2; if (d < best) { best = d; at = n; } }
    id[y * w + x] = at;
  }
  return grains = { w, h, dots, id };
}
export function dichroscope(c, g) {
  const x = c.getContext('2d'), w = c.width, h = c.height, s = Math.min(w, h) * 0.48 * 1.1, d = g.windows(), W = Math.round(s * 1.18), H = Math.round(s * 1.32);
  x.fillStyle = '#0c0d12'; x.fillRect(0, 0, w, h);
  for (const side of [0, 1]) {
    const left = Math.round(w / 2 + (side ? 2 : -2 - W)), top = Math.round(h / 2 - H / 2);
    if (!d.grains) { x.fillStyle = `rgb(${d.now.slice(side * 3, side * 3 + 3).map(srgb)})`; x.fillRect(left, top, W, H); continue; }
    // light goes through several grains on its way, so no grain shows a colour quite pure
    const fine = 0.4, w2 = Math.round(W * fine), h2 = Math.round(H * fine), m = mottle(w2, h2), tint = m.dots.map(([, , a]) => { const k = 0.5 + 0.42 * Math.cos(2 * (d.turn + a)) * (side ? -1 : 1); return [0, 1, 2].map(i => srgb(d.pure[i] * k + d.pure[i + 3] * (1 - k))); }), img = x.createImageData(w2, h2), small = document.createElement('canvas'); small.width = w2; small.height = h2;
    for (let i = 0; i < m.id.length; i++) { const q = tint[m.id[i]]; img.data[i * 4] = q[0]; img.data[i * 4 + 1] = q[1]; img.data[i * 4 + 2] = q[2]; img.data[i * 4 + 3] = 255; }
    small.getContext('2d').putImageData(img, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(small, left, top, W, H);      // drawn small and enlarged, so the grains have soft edges
  }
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

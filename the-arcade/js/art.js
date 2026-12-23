// Everything painted at run time: marquees, side art, title cards, neon signs, carpet.
import * as THREE from 'three';

export const FONT = '"Bahnschrift SemiBold Condensed","Bahnschrift","Avenir Next Condensed","Arial Narrow","Segoe UI",sans-serif';
export const EMOJI = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';

export const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

export function texture(c, { repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export const hueOf = (slug) => hash(slug) % 360;

// Largest font size (up to max) at which the text fits the width.
function fit(g, text, width, max, weight = 800) {
  let size = max;
  for (;;) {
    g.font = `${weight} ${size}px ${FONT}`;
    if (g.measureText(text).width <= width || size <= 14) return size;
    size -= 2;
  }
}

function wrap(g, text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (g.measureText(next).width > width && lines.at(-1)) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

// The longest names go on two lines so they stay readable from across the room.
function titleLines(g, name, width, max) {
  const upper = name.toUpperCase();
  const one = fit(g, upper, width, max);
  if (one >= max * 0.68 || !upper.includes(' ')) return { size: one, lines: [upper] };
  let best = { size: one, lines: [upper] };
  const words = upper.split(' ');
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const size = Math.min(...lines.map((l) => fit(g, l, width, max * 0.72)));
    if (size > best.size) best = { size, lines };
  }
  return best;
}

function drawIcon(g, game, icon, x, y, size) {
  if (icon) {
    const k = size / Math.max(icon.width || 1, icon.height || 1);
    const w = (icon.width || 1) * k, h = (icon.height || 1) * k;
    g.drawImage(icon, x - w / 2, y - h / 2, w, h);
  } else if (game.emoji) {
    g.font = `${size * 0.86}px ${EMOJI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff';
    g.fillText(game.emoji, x, y + size * 0.04);
  }
}

export function drawMarquee(g, w, h, game, icon) {
  const hue = hueOf(game.slug);
  const r = rng(hash(game.slug));
  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, `hsl(${hue} 85% 16%)`);
  bg.addColorStop(0.55, `hsl(${(hue + 45) % 360} 80% 30%)`);
  bg.addColorStop(1, `hsl(${(hue + 90) % 360} 85% 14%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.save();
  g.globalAlpha = 0.14;
  g.fillStyle = `hsl(${(hue + 30) % 360} 100% 75%)`;
  const cx = w * (0.3 + r() * 0.4);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx, h * 1.25);
    g.arc(cx, h * 1.25, w, a, a + 0.17);
    g.fill();
  }
  g.restore();
  const hasIcon = !!(icon || game.emoji);
  if (hasIcon) drawIcon(g, game, icon, 62, h / 2, 82);
  const left = hasIcon ? 116 : 20;
  const mid = left + (w - left - 16) / 2;
  const { size, lines } = titleLines(g, game.name, w - left - 30, 64);
  g.font = `800 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  lines.forEach((line, i) => {
    const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.02;
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(8,4,20,.9)';
    g.strokeText(line, mid, y);
    g.shadowColor = `hsl(${(hue + 180) % 360} 100% 65%)`;
    g.shadowBlur = 14;
    const fill = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    fill.addColorStop(0, '#ffffff');
    fill.addColorStop(1, `hsl(${(hue + 40) % 360} 100% 78%)`);
    g.fillStyle = fill;
    g.fillText(line, mid, y);
    g.shadowBlur = 0;
  });
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 4;
  g.strokeRect(5, 5, w - 10, h - 10);
  if (game.isNew) {
    g.fillStyle = '#ffe34d';
    g.fillRect(w - 74, 10, 62, 28);
    g.fillStyle = '#1a0a00';
    g.font = `900 22px ${FONT}`;
    g.fillText('NEW', w - 43, 25);
  }
}

export function drawSide(g, w, h, game, icon) {
  const hue = hueOf(game.slug);
  const r = rng(hash(game.slug) ^ 0x5a5a);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, `hsl(${hue} 70% 20%)`);
  bg.addColorStop(1, `hsl(${(hue + 60) % 360} 70% 5%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const style = Math.floor(r() * 3);
  g.save();
  if (style === 0) {
    g.translate(w / 2, h * 0.55);
    g.rotate(-0.62);
    [0, 45, 200].forEach((shift, i) => {
      g.fillStyle = `hsl(${(hue + shift) % 360} 95% ${58 - i * 6}%)`;
      g.fillRect(-w * 1.6, -30 + i * 24, w * 3.2, 17 - i * 3);
    });
  } else if (style === 1) {
    for (let i = 9; i > 0; i--) {
      g.strokeStyle = `hsl(${(hue + i * 22) % 360} 90% 55%)`;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(w * 0.5, h * 0.33, i * 17, 0, Math.PI * 2);
      g.globalAlpha = 0.75 - i * 0.06;
      g.stroke();
    }
  } else {
    for (let i = 0; i < 46; i++) {
      g.fillStyle = `hsl(${(hue + r() * 140) % 360} 95% 62%)`;
      g.globalAlpha = 0.2 + r() * 0.6;
      const s = 4 + r() * 14;
      g.fillRect(Math.floor(r() * 9) * 16, h - Math.pow(r(), 2) * h * 0.75, s, s);
    }
  }
  g.restore();
  drawIcon(g, game, icon, w * 0.5, h * 0.25, 74);
  g.save();
  g.translate(w * 0.5, h * 0.68);
  g.rotate(-Math.PI / 2);
  const name = game.name.toUpperCase();
  fit(g, name, h * 0.52, 38, 900);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 7;
  g.strokeStyle = 'rgba(4,2,12,.85)';
  g.strokeText(name, 0, 0);
  g.fillStyle = '#fff';
  g.fillText(name, 0, 0);
  g.restore();
}

// Title card for a machine with no screenshot.
export function drawCard(g, w, h, game, icon) {
  const hue = hueOf(game.slug);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0a0620');
  bg.addColorStop(1, `hsl(${hue} 75% 24%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = `hsl(${(hue + 40) % 360} 100% 65% / .5)`;
  g.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const y = h * 0.66 + Math.pow(i / 11, 2) * h * 0.34;
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    g.beginPath(); g.moveTo(w / 2 + (i - 5.5) * 14, h * 0.66); g.lineTo(w / 2 + (i - 5.5) * 80, h); g.stroke();
  }
  drawIcon(g, game, icon, w / 2, h * 0.3, h * 0.28);
  const { size, lines } = titleLines(g, game.name, w * 0.88, h * 0.15);
  g.font = `800 ${size}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  lines.forEach((l, i) => g.fillText(l, w / 2, h * 0.56 + i * size));
}

// A neon tube sign: glow, coloured tube, white-hot core.
export function neon(text, color, { w = 1024, h = 256, size = 150, sub = '' } = {}) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const y = sub ? h * 0.4 : h / 2;
  const s = Math.min(size, fit(g, text, w - 100, size, 700));
  g.font = `700 ${s}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = g.lineCap = 'round';
  for (const [width, blur, stroke] of [[14, 44, color], [11, 18, color], [8, 6, color], [3, 0, '#ffffff']]) {
    g.lineWidth = width;
    g.shadowColor = color;
    g.shadowBlur = blur;
    g.strokeStyle = stroke;
    g.strokeText(text, w / 2, y);
  }
  if (sub) {
    g.font = `600 ${Math.round(h * 0.15)}px ${FONT}`;
    g.shadowColor = color;
    g.shadowBlur = 16;
    g.fillStyle = '#fff';
    g.fillText(sub.toUpperCase().split('').join(' '), w / 2, h * 0.82);
  }
  return c;
}

export function carpet() {
  const c = canvas(512, 512);
  const g = c.getContext('2d');
  g.fillStyle = '#0b0618';
  g.fillRect(0, 0, 512, 512);
  const r = rng(77);
  const colors = ['#ff2d95', '#00e5ff', '#ffe600', '#8a4bff', '#2bff88'];
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${90 + r() * 80},${60 + r() * 50},${160 + r() * 90},${r() * 0.28})`;
    g.fillRect(r() * 512, r() * 512, 2, 2);
  }
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 74; i++) {
    const x = r() * 512, y = r() * 512, a = r() * Math.PI * 2, kind = Math.floor(r() * 5);
    const color = colors[Math.floor(r() * colors.length)];
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      g.save();
      g.translate(x + dx, y + dy);
      g.rotate(a);
      g.strokeStyle = g.fillStyle = color;
      g.lineWidth = 5;
      g.beginPath();
      if (kind === 0) { g.moveTo(-18, 0); g.quadraticCurveTo(-9, -15, 0, 0); g.quadraticCurveTo(9, 15, 18, 0); g.stroke(); }
      else if (kind === 1) { g.moveTo(0, -13); g.lineTo(12, 9); g.lineTo(-12, 9); g.closePath(); g.stroke(); }
      else if (kind === 2) { g.arc(0, 0, 10, 0, Math.PI * 2); g.stroke(); }
      else if (kind === 3) { g.moveTo(-10, -10); g.lineTo(10, 10); g.moveTo(10, -10); g.lineTo(-10, 10); g.stroke(); }
      else { g.arc(0, 0, 4, 0, Math.PI * 2); g.fill(); }
      g.restore();
    }
  }
  return texture(c, { repeat: true, aniso: 16 });
}

export function softDot(size = 64) {
  const c = canvas(size, size);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return texture(c);
}

export function pressStart() {
  const c = canvas(512, 384);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.62)';
  g.fillRect(0, 318, 512, 48);
  g.font = `800 34px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffe66d';
  g.shadowColor = '#ff9d00';
  g.shadowBlur = 12;
  g.fillText('▶  P R E S S   S T A R T', 256, 343);
  return texture(c);
}

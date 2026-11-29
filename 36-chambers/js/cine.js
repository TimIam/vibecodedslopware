// Cinema scenes, Tecmo style: a framed picture in the top of a black screen, typed dialogue
// underneath with a blip per letter, portraits that talk while text types, hard cuts with a
// white flash, and the odd extreme close-up of a pair of eyes.
import { W, H, canvas, P, RAMP, rect, px, line, poly, ellipse, ring, ball, sky, stars, skyline, drawStrip, frame, rng, rampAt, mix, bake } from './gfx.js';
import { text, wrap, measure } from './font.js';
import { bust, CAST, blob, fighter, FIGHTERS } from './art.js';
import * as A from './audio.js';
import { getSong } from './songs.js';
import { I } from './input.js';

export const PW = 240, PH = 140;
const PX = 8, PY = 10;

// ----------------------------------------------------------------- helpers
const shine = (g, x, y, w, h, c, a) => { g.globalAlpha = a; rect(g, x, y, w, h, c); g.globalAlpha = 1; };
export function beam(g, x, y, ang, len, w, c, a) {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  g.globalAlpha = a;
  poly(g, [[x, y], [x + dx * len + nx * w, y + dy * len + ny * w], [x + dx * len - nx * w, y + dy * len - ny * w]], c);
  g.globalAlpha = 1;
}
// A brick project tower with a grid of windows, some lit. Baked per size and seed.
export function tower(w, h, seed, { brick = P.brown1, mortar = P.brown0, lit = P.amber, dark = '#140e0a' } = {}) {
  return bake(`tower:${w}:${h}:${seed}:${brick}:${lit}:${mortar}:${dark}`, w, h, g => {
    const r = rng(seed);
    rect(g, 0, 0, w, h, brick);
    for (let y = 0; y < h; y += 3) for (let x = (y / 3 % 2) * 3; x < w; x += 6) px(g, x, y, mortar);
    rect(g, 0, 0, w, 2, mortar); rect(g, w - 2, 0, 2, h, mortar);
    for (let y = 5; y < h - 6; y += 7) for (let x = 3; x < w - 4; x += 6) {
      const on = r() < 0.32;
      rect(g, x, y, 3, 4, on ? lit : dark);
      if (on && r() < 0.3) rect(g, x, y + 2, 3, 2, mix(lit, P.ink, 0.35));
    }
    rect(g, w * 0.3, -1, w * 0.4, 2, mortar);
  });
}
// A pagoda roof line, eaves curling up at the ends.
export function pagoda(g, cx, y, w, tiers, col = P.ink, edge = P.red) {
  for (let i = 0; i < tiers; i++) {
    const tw = w * (1 - i * 0.22), ty = y - i * 14;
    poly(g, [[cx - tw / 2 - 6, ty - 2], [cx - tw / 2 + 4, ty - 8], [cx + tw / 2 - 4, ty - 8], [cx + tw / 2 + 6, ty - 2], [cx + tw / 2, ty], [cx - tw / 2, ty]], col);
    rect(g, cx - tw / 2 + 4, ty - 1, tw - 8, 1, edge);
    rect(g, cx - tw / 2 + 6, ty, tw - 12, 6, col);
    for (let x = cx - tw / 2 + 9; x < cx + tw / 2 - 8; x += 5) rect(g, x, ty + 1, 2, 4, i % 2 ? P.amber : P.orange);
  }
  rect(g, cx - 1, y - tiers * 14 - 8, 2, 8, col);
}
// The Iron Label tower across the water, a gold record turning on its roof.
function labelTower(g, x, base, h, t) {
  rect(g, x - 9, base - h, 18, h, '#0f0d0b');
  rect(g, x - 9, base - h, 1, h, P.s1);
  for (let y = base - h + 6; y < base; y += 4) for (let i = -6; i <= 5; i += 3) if (((y * 7 + i * 13) % 5) < 3) px(g, x + i, y, P.gold2);
  poly(g, [[x - 9, base - h], [x, base - h - 12], [x + 9, base - h]], '#0f0d0b');
  const ry = base - h - 22, k = Math.abs(Math.cos(t * 1.4));
  ellipse(g, x, ry, Math.max(1, 9 * k), 9, P.gold1);
  ellipse(g, x, ry, Math.max(1, 7 * k), 7, P.gold2);
  ellipse(g, x, ry, Math.max(1, 2 * k), 2, P.ink);
  if (k > 0.5) px(g, x - 3, ry - 4, P.gold3);
  for (const s of [-1, 1]) beam(g, x, ry, -Math.PI / 2 + s * (0.5 + Math.sin(t * 0.8) * 0.2), 90, 7, P.gold3, 0.08);
}
function moon(g, x, y, r) {
  ball(g, x, y, r, r, [P.s2, P.s3, P.s4, P.cream, P.white]);
  g.globalAlpha = 0.12; ellipse(g, x, y, r * 2.2, r * 2.2, P.cream); g.globalAlpha = 1;
}
function water(g, y, h, t, cols = [P.ink, P.navy, P.indigo], seed = 4) {
  rect(g, 0, y, PW, h, cols[0]);
  const r = rng(seed);
  for (let i = 0; i < 60; i++) { const yy = y + 2 + r() * (h - 3), x = (r() * PW + t * (6 + r() * 8)) % (PW + 20) - 10; rect(g, x, yy, 4 + r() * 10, 1, cols[1 + (i % 2)]); }
}
function lamp(g, x, y, t, col = P.amber) {
  rect(g, x, y, 2, 60, P.s0); rect(g, x - 4, y - 2, 10, 3, P.s1);
  g.globalAlpha = 0.18 + Math.sin(t * 13 + x) * 0.02; poly(g, [[x - 3, y + 1], [x + 5, y + 1], [x + 26, y + 60], [x - 24, y + 60]], col); g.globalAlpha = 1;
  rect(g, x - 2, y + 1, 6, 2, P.cream);
}
function rainOver(g, t, n = 90, seed = 61, col = P.s3) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const x = (r() * (PW + 40) - t * 30) % (PW + 40), y = (r() * PH + t * (160 + r() * 80)) % PH; line(g, x + 40, y, x + 38, y + 5, i % 3 ? col : P.s4); }
}
function smoke(g, x, y, t, col = P.s3) {
  for (let i = 0; i < 10; i++) { const k = ((t * 0.4 + i / 10) % 1); g.globalAlpha = (1 - k) * 0.35; ellipse(g, x + Math.sin(k * 9 + i) * 4 * k, y - k * 40, 1 + k * 5, 1 + k * 4, col); g.globalAlpha = 1; }
}
// Nine masked swordsmen on a ridge, against a red sun.
export function clanLine(g, t, y, n = 9, cols = null) {
  const hue = cols || [P.amber, P.cyan, P.red, P.ice, P.orange, P.white, P.lime, P.purple, P.cream];
  for (let i = 0; i < n; i++) {
    const x = PW / 2 + (i - (n - 1) / 2) * 24, f = fighter({ ...FIGHTERS.clan, rim: hue[i % hue.length], weapon: i % 3 === 1 ? 'sword' : null }, i % 3 === 1 ? 'swordReady' : i % 2 ? 'guard' : 'stand', 0.8);
    const flip = i >= n / 2;
    const yy = y - f.height + 2 + Math.round(Math.sin(t * 1.5 + i) * 0.6);
    if (flip) { g.save(); g.translate(Math.round(x), 0); g.scale(-1, 1); g.drawImage(f, -Math.round(f.width / 2), yy); g.restore(); } else g.drawImage(f, Math.round(x - f.width / 2), yy);
  }
}

export const PAINT = {
  // Gradient wash, for portraits.
  grad(g, t, o) { sky(g, 0, PH, o.cols || [P.ink, P.deep, P.navy, P.indigo]); if (o.stars !== false) stars(g, t, { n: 40, seed: 9, y1: PH }); },

  // Radial speed lines behind a portrait: the big-moment look.
  speed(g, t, o) {
    sky(g, 0, PH, o.cols || [P.blood, P.red, P.orange, P.amber]);
    const r = rng(7), cx = o.cx ?? PW * 0.3, cy = PH * 0.45;
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.283 + Math.sin(t * 0.7 + i) * 0.02, w = 0.5 + r() * 2.5;
      beam(g, cx, cy, a, 260, w, o.line || P.cream, 0.55);
    }
    g.globalAlpha = 0.5; ellipse(g, cx, cy, 30, 30, o.cols ? o.cols[3] : P.amber); g.globalAlpha = 1;
  },

  // Shaolin by night: the temple on the hill, the projects below, the water, and across it
  // the shining towers and the Iron Label.
  shaolin(g, t, o) {
    sky(g, 0, 100, o.dawn ? [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber] : [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, t, { n: 50, seed: 2, y1: 70 });
    moon(g, 196, 24, 11);
    // Manhattan, far off.
    drawStrip(g, skyline(31, 40, '#120f1a', P.gold3, { tall: 1.3 }), 40, 64);
    labelTower(g, 62, 104, 58, t);
    water(g, 100, 18, t);
    // The hill and its temple.
    g.fillStyle = P.ink;
    for (let x = 0; x < PW; x++) { const hh = 124 - Math.max(0, 66 - Math.abs(x - 168) * 0.9) - Math.sin(x * 0.05) * 3; g.fillRect(x, hh, 1, PH - hh); }
    pagoda(g, 168, 58, 46, 3, P.ink, o.dawn ? P.amber : P.red);
    for (let i = 0; i < 4; i++) rect(g, 156 + i * 8, 60, 2, 3, P.amber);
    // Project towers in front.
    for (const [x, w, h, s] of [[6, 30, 56, 1], [40, 26, 44, 2], [196, 34, 52, 3]]) g.drawImage(tower(w, h, s), x, PH - h);
    rect(g, 0, 136, PW, 4, P.ink);
  },

  // Inside the temple: red pillars, banners, candles and the great gong.
  temple(g, t, o) {
    rect(g, 0, 0, PW, PH, '#1a0c08');
    for (let x = 0; x < PW; x += 12) rect(g, x, 0, 1, 100, '#24120c');
    // Gong.
    const gx = 120, gy = 56;
    rect(g, gx - 34, 14, 68, 4, P.brown2); rect(g, gx - 34, 14, 4, 80, P.brown1); rect(g, gx + 30, 14, 4, 80, P.brown1);
    line(g, gx - 10, 18, gx - 6, 30, P.s2); line(g, gx + 10, 18, gx + 6, 30, P.s2);
    ball(g, gx, gy, 26, 26, RAMP.gold, { rim: P.cream });
    for (const r of [20, 12]) ring(g, gx, gy, r, P.gold1);
    ellipse(g, gx, gy, 5, 5, P.gold3);
    if (o.strike) { const k = Math.max(0, 1 - t * 1.5); for (let i = 1; i < 4; i++) { g.globalAlpha = k * 0.5; ring(g, gx, gy, 26 + i * 8 + t * 30, P.amber, 2); g.globalAlpha = 1; } }
    // Pillars.
    for (const x of [18, 198]) { rect(g, x, 0, 24, PH, P.blood); rect(g, x + 2, 0, 4, PH, P.red); rect(g, x + 20, 0, 4, PH, '#3a0806'); rect(g, x - 2, 8, 28, 4, P.gold1); rect(g, x - 2, 112, 28, 4, P.gold1); }
    // Banners.
    for (const x of [56, 172]) {
      rect(g, x - 9, 10, 18, 56, P.amber); rect(g, x - 7, 12, 14, 52, '#f8d860');
      poly(g, [[x - 9, 66], [x, 60], [x + 9, 66], [x + 9, 72], [x, 66], [x - 9, 72]], P.amber);
      // An I Ching trigram, top and bottom.
      for (let i = 0; i < 6; i++) { const y = 18 + i * 7 + (i > 2 ? 6 : 0), broken = ((x >> 3) + i) % 3 === 0; if (broken) { rect(g, x - 5, y, 4, 3, P.blood); rect(g, x + 1, y, 4, 3, P.blood); } else rect(g, x - 5, y, 10, 3, P.blood); }
    }
    // Floor and candles.
    rect(g, 0, 100, PW, 40, P.brown1); for (let x = 0; x < PW; x += 20) rect(g, x, 100, 1, 40, P.brown0); rect(g, 0, 100, PW, 2, P.brown3);
    for (let i = 0; i < 7; i++) {
      const x = 52 + i * 23, fl = Math.sin(t * 17 + i * 3) > 0 ? 1 : 0;
      rect(g, x, 104, 4, 9, P.cream); rect(g, x, 112, 4, 1, P.s3);
      ellipse(g, x + 2, 101 - fl, 1.5, 2.6, P.amber); px(g, x + 2, 101, P.white);
      g.globalAlpha = 0.12; ellipse(g, x + 2, 103, 9, 7, P.amber); g.globalAlpha = 1;
    }
    smoke(g, 120, 96, t);
  },

  // A training chamber: wooden dummies on a plank floor and a lacquered plaque with its number.
  chamber(g, t, o) {
    rect(g, 0, 0, PW, PH, '#20140c');
    for (let y = 0; y < 96; y += 10) rect(g, 0, y, PW, 1, '#2c1a10');
    for (let x = 0; x < PW; x += 30) rect(g, x, 0, 3, 96, P.brown0);
    // Plaque.
    rect(g, 84, 8, 72, 26, P.blood); rect(g, 86, 10, 68, 22, P.ink); rect(g, 84, 8, 72, 1, P.red);
    text(g, 'CHAMBER', 120, 13, P.gold2, { align: 'center' });
    text(g, String(o.n ?? 1).padStart(2, '0'), 120, 22, P.gold3, { align: 'center' });
    // Dummies.
    for (const x of [36, 204]) {
      rect(g, x - 4, 40, 9, 56, P.brown2); rect(g, x - 4, 40, 2, 56, P.brown3); rect(g, x + 3, 40, 2, 56, P.brown1);
      for (const [dy, s] of [[52, -1], [60, 1], [74, -1]]) { rect(g, x + (s < 0 ? -14 : 4), dy, 10, 3, P.brown2); rect(g, x + (s < 0 ? -14 : 4), dy, 10, 1, P.brown3); }
      ellipse(g, x, 40, 6, 4, P.brown3);
    }
    rect(g, 0, 96, PW, 44, P.brown2); for (let x = -20; x < PW; x += 26) line(g, x, 96, x + 40, 140, P.brown1); rect(g, 0, 96, PW, 2, P.tan);
    shine(g, 90, 0, 60, 96, P.cream, 0.05);
  },

  // The Staten Island ferry at night, Manhattan growing on the horizon.
  ferry(g, t, o) {
    sky(g, 0, 90, [P.ink, P.deep, P.navy, P.indigo]);
    stars(g, t, { n: 30, seed: 5, y1: 50 });
    drawStrip(g, skyline(32, 50, '#100d16', P.gold3, { tall: 1.4 }), t * 2, 44);
    labelTower(g, 150, 94, 66, t);
    water(g, 92, 48, t, [P.ink, P.navy, P.indigo], 9);
    for (let i = 0; i < 6; i++) { g.globalAlpha = 0.25; rect(g, 120 + i * 10 - 30, 96 + i * 6, 24, 1, P.gold2); g.globalAlpha = 1; }
    // The boat.
    const bx = 30 + Math.sin(t * 0.8) * 2, by = 116 + Math.sin(t * 1.3) * 1.5;
    poly(g, [[bx - 6, by], [bx + 96, by], [bx + 88, by + 12], [bx, by + 12]], P.orange);
    rect(g, bx - 4, by, 98, 2, P.amber); rect(g, bx, by + 10, 88, 2, '#7a3a0a');
    rect(g, bx + 10, by - 14, 70, 14, P.orange); rect(g, bx + 10, by - 14, 70, 1, P.amber);
    for (let i = 0; i < 9; i++) rect(g, bx + 14 + i * 7, by - 10, 4, 5, (i * 3 + (t * 2 | 0)) % 7 ? P.cream : P.s2);
    rect(g, bx + 30, by - 24, 30, 10, P.orange); rect(g, bx + 40, by - 32, 6, 8, P.ink);
    smoke(g, bx + 43, by - 32, t, P.s2);
    if (o.rider) { const f = fighter(FIGHTERS.disciple, 'stand', 0.5); g.drawImage(f, Math.round(bx + 84), Math.round(by - f.height + 2)); }
  },

  // Payola's office at the top of the Iron Label: gold records, a vault of tapes, the city below.
  office(g, t, o) {
    rect(g, 0, 0, PW, PH, '#0f0c08');
    // Window wall.
    rect(g, 0, 0, PW, 90, P.ink);
    drawStrip(g, skyline(33, 60, '#16120c', P.gold2, { tall: 1.2 }), 20, 30);
    for (let x = 0; x < PW; x += 40) rect(g, x, 0, 3, 90, P.s0);
    // Gold records on the wall.
    for (let i = 0; i < 5; i++) { const x = 24 + i * 48, y = 20; rect(g, x - 12, y - 12, 24, 24, P.s1); ellipse(g, x, y, 9, 9, P.gold2); ellipse(g, x, y, 3, 3, P.gold0); px(g, x - 4, y - 4, P.gold3); }
    // Shelves of master tapes.
    rect(g, 0, 40, PW, 50, '#1c140c');
    for (let row = 0; row < 3; row++) for (let i = 0; i < 26; i++) { const x = 4 + i * 9, y = 44 + row * 15; rect(g, x, y, 7, 12, (i + row) % 3 ? P.brown2 : P.s1); rect(g, x + 1, y + 2, 5, 3, P.cream); }
    for (let i = 0; i < 3; i++) rect(g, 0, 56 + i * 15, PW, 2, P.gold1);
    // Desk.
    rect(g, 50, 102, 140, 38, P.brown1); rect(g, 50, 102, 140, 3, P.brown3); rect(g, 50, 105, 140, 1, P.gold1);
    ellipse(g, 80, 100, 8, 3, P.gold2); rect(g, 150, 96, 22, 6, P.s1); rect(g, 152, 97, 18, 3, P.red);
    if (o.open) { for (let i = 0; i < 18; i++) { const k = (t * 0.6 + i / 18) % 1; px(g, 20 + i * 12 + Math.sin(k * 7 + i) * 6, 90 - k * 90, [P.gold3, P.amber, P.cream][i % 3]); } }
  },

  // A projects rooftop at dusk: water tower, pigeon coop, laundry.
  rooftop(g, t, o) {
    sky(g, 0, 100, o.night ? [P.ink, P.deep, P.navy, P.indigo] : [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
    if (!o.night) for (let y = -22; y < 22; y++) { if (y > 2 && (y % 5) < (y - 2) / 5) continue; const hw = Math.sqrt(484 - y * y); rect(g, 60 - hw, 80 + y, hw * 2, 1, y < 0 ? P.amber : P.orange); }
    else { stars(g, t, { n: 40, seed: 8, y1: 70 }); moon(g, 60, 30, 9); }
    drawStrip(g, skyline(34, 40, o.night ? '#120e0c' : '#2a1a2a', P.amber, { spires: false }), t * 2, 62);
    // Water tower.
    rect(g, 170, 40, 34, 34, P.brown2); for (let x = 172; x < 204; x += 4) rect(g, x, 40, 1, 34, P.brown1);
    poly(g, [[168, 40], [187, 26], [206, 40]], P.brown1); for (const x of [172, 186, 200]) rect(g, x, 74, 2, 22, P.s1);
    // Roof.
    rect(g, 0, 96, PW, 44, P.s1); rect(g, 0, 96, PW, 3, P.s2); for (let x = 0; x < PW; x += 18) rect(g, x, 99, 1, 41, P.s0);
    // Laundry.
    line(g, 10, 84, 120, 88, P.s3);
    for (let i = 0; i < 6; i++) { const x = 16 + i * 17, y = 85 + i * 0.5 + Math.sin(t * 2 + i) * 1; rect(g, x, y, 10, 9 + (i % 2) * 3, [P.cream, P.red, P.cyan, P.amber, P.white, P.purple][i]); }
    // Pigeons.
    for (let i = 0; i < 5; i++) { const x = 130 + i * 9, by = 93 - (Math.sin(t * 6 + i * 2) > 0.8 ? 1 : 0); ellipse(g, x, by, 3, 2, P.s3); px(g, x + 2, by - 2, P.s4); px(g, x + 3, by - 2, P.orange); }
  },

  // A Shaolin street after dark: brick, a bodega, a sodium lamp, a payphone, steam.
  street(g, t, o) {
    sky(g, 0, 50, [P.ink, P.deep, P.navy]);
    g.drawImage(tower(70, 100, 7), -4, 0); g.drawImage(tower(60, 90, 8, { brick: '#5a2a18' }), 176, 10);
    rect(g, 66, 30, 110, 76, '#3a1e12'); for (let y = 30; y < 106; y += 3) for (let x = 66 + (y / 3 % 2) * 3; x < 176; x += 6) px(g, x, y, P.brown0);
    // Bodega.
    rect(g, 74, 64, 94, 40, P.ink); rect(g, 76, 72, 56, 30, '#2a3a2a'); rect(g, 140, 72, 24, 32, '#1a1410');
    for (let i = 0; i < 6; i++) rect(g, 79 + i * 9, 80, 7, 12, [P.red, P.amber, P.lime, P.cyan, P.orange, P.cream][i]);
    rect(g, 72, 56, 98, 10, P.red); text(g, o.sign || 'BODEGA  24 HRS', 121, 58, P.cream, { align: 'center' });
    for (let x = 72; x < 170; x += 6) poly(g, [[x, 66], [x + 6, 66], [x + 3, 70]], x % 12 ? P.red : P.cream);
    // Lamp and payphone.
    lamp(g, 30, 46, t);
    rect(g, 190, 74, 14, 26, P.s1); rect(g, 192, 78, 10, 10, P.s3); rect(g, 190, 74, 14, 2, P.cyan);
    // Pavement.
    rect(g, 0, 104, PW, 36, '#141210'); rect(g, 0, 104, PW, 2, P.s1); for (let x = 0; x < PW; x += 24) rect(g, x, 106, 1, 34, P.s0);
    smoke(g, 110, 120, t, P.s2);
    if (o.rain) rainOver(g, t);
  },

  // Down in the basement studio: a sampler, two turntables, crates, and a kung fu flick on TV.
  studio(g, t, o) {
    rect(g, 0, 0, PW, PH, '#14100c');
    for (let y = 0; y < 100; y += 6) for (let x = (y / 6 % 2) * 12; x < PW; x += 24) rect(g, x, y, 23, 5, '#1c1610');
    // TV with two tiny fighters.
    rect(g, 150, 14, 72, 54, P.s1); rect(g, 154, 18, 64, 46, '#0e1a14');
    const f1 = fighter(FIGHTERS.monk, (t * 3 | 0) % 2 ? 'punch' : 'guard', 0.5), f2 = fighter(FIGHTERS.swordsman, (t * 3 | 0) % 2 ? 'hit' : 'swordReady', 0.5);
    g.drawImage(f1, 160, 62 - f1.height); g.save(); g.translate(212, 0); g.scale(-1, 1); g.drawImage(f2, 0, 62 - f2.height); g.restore();
    g.globalAlpha = 0.2; for (let y = 18; y < 64; y += 2) rect(g, 154, y, 64, 1, P.ink); g.globalAlpha = 1;
    text(g, 'KUNG FU THEATRE', 186, 70, P.s2, { align: 'center' });
    // Desk, sampler, decks.
    rect(g, 0, 92, PW, 48, P.brown1); rect(g, 0, 92, PW, 2, P.brown3);
    rect(g, 20, 80, 56, 16, P.s2); rect(g, 20, 80, 56, 2, P.s3);
    for (let i = 0; i < 8; i++) { const on = ((t * 4 | 0) + i) % 5 === 0; rect(g, 24 + (i % 4) * 9, 84 + (i >> 2) * 5, 7, 4, on ? P.amber : P.s4); }
    rect(g, 60, 84, 12, 6, '#0e2a1a'); text(g, '36', 61, 84, P.lime);
    for (const x of [100, 150]) { rect(g, x - 22, 84, 44, 10, P.s1); ellipse(g, x - 4, 88, 15, 4, P.ink); const a = t * 8; px(g, x - 4 + Math.cos(a) * 10, 88 + Math.sin(a) * 2.5, P.s3); ellipse(g, x - 4, 88, 3, 1, P.amber); }
    // Crates of records.
    for (let i = 0; i < 3; i++) { const x = 182 + i * 18; rect(g, x, 100, 16, 22, P.brown2); for (let k = 0; k < 5; k++) rect(g, x + 2 + k * 3, 96 - (k % 2), 2, 6, [P.red, P.cream, P.amber, P.cyan, P.s3][(k + i) % 5]); }
  },

  // A vigil wall in the rain: candles, photos, flowers.
  vigil(g, t, o) {
    sky(g, 0, PH, [P.ink, P.deep, P.navy, P.deep]);
    g.drawImage(tower(80, 110, 12, { brick: '#3a2018', lit: P.amber }), 0, 0);
    g.drawImage(tower(80, 120, 13, { brick: '#40241a', lit: P.amber }), 160, -10);
    rect(g, 70, 40, 100, 70, '#2a1812');
    for (let y = 40; y < 110; y += 3) for (let x = 70 + (y / 3 % 2) * 3; x < 170; x += 6) px(g, x, y, P.brown0);
    // Painted mural band and photos.
    rect(g, 74, 48, 92, 20, P.navy); for (let i = 0; i < 5; i++) { rect(g, 80 + i * 17, 52, 12, 14, P.cream); rect(g, 82 + i * 17, 54, 8, 8, [P.s2, P.brown2, P.s3, P.brown3, P.s2][i]); }
    text(g, 'REST EASY', 120, 72, P.amber, { align: 'center' });
    rect(g, 0, 110, PW, 30, '#141210'); rect(g, 0, 110, PW, 2, P.s1);
    // Candles.
    const n = o.candles ?? 9;
    for (let i = 0; i < n; i++) {
      const x = 76 + (i % 9) * 11, y = 106 + Math.floor(i / 9) * 6, fl = Math.sin(t * 15 + i * 2.3) > 0 ? 1 : 0;
      rect(g, x, y - 6, 5, 8, i % 2 ? P.red : P.cream); ellipse(g, x + 2.5, y - 9 - fl, 1.5, 2.5, P.amber); px(g, x + 2, y - 9, P.white);
      g.globalAlpha = 0.1; ellipse(g, x + 2.5, y - 6, 10, 8, P.amber); g.globalAlpha = 1;
    }
    for (let i = 0; i < 4; i++) { const x = 100 + i * 12; line(g, x, 108, x + 2, 100, P.green); ellipse(g, x + 2, 99, 2, 2, [P.pink, P.white, P.red, P.amber][i]); }
    rainOver(g, t, 80, 71, P.s2);
  },

  // Chess tables in the park under a lamp.
  park(g, t, o) {
    sky(g, 0, 90, [P.ink, P.deep, P.navy, P.indigo]);
    stars(g, t, { n: 20, seed: 14, y1: 50 });
    for (let i = 0; i < 6; i++) { const x = 10 + i * 42; blob(g, [{ x, y: 46, rx: 22, ry: 20, h: 14 }, { x: x + 10, y: 40, rx: 14, ry: 12, h: 10, z: 4 }], [P.ink, '#0e1a10', P.forest, '#2c6a34', P.green]); rect(g, x - 2, 60, 4, 34, P.brown0); }
    rect(g, 0, 90, PW, 50, '#2a2620'); for (let x = 0; x < PW; x += 16) for (let y = 92; y < PH; y += 8) rect(g, x + (y / 8 % 2) * 8, y, 15, 7, '#322d26');
    lamp(g, 200, 30, t, P.cream);
    // A table with a board.
    const cx = 110, cy = 104;
    rect(g, cx - 3, cy, 6, 24, P.s1); poly(g, [[cx - 36, cy - 4], [cx + 36, cy - 4], [cx + 44, cy + 6], [cx - 44, cy + 6]], P.s2);
    for (let r = 0; r < 4; r++) for (let f = 0; f < 8; f++) { const x0 = cx - 30 + f * 7.5 + r * 1.5 - 3, y0 = cy - 3 + r * 2; if ((r + f) % 2) rect(g, x0, y0, 7, 2, P.s4); else rect(g, x0, y0, 7, 2, P.s0); }
    for (const [x, c] of [[cx - 22, P.cream], [cx - 8, P.ink], [cx + 12, P.cream], [cx + 26, P.ink]]) { rect(g, x, cy - 9, 3, 6, c); ellipse(g, x + 1.5, cy - 10, 2, 2, c); }
  },

  // A boxing ring under hard lights.
  ring(g, t, o) {
    rect(g, 0, 0, PW, PH, P.ink);
    for (let i = 0; i < 4; i++) beam(g, 40 + i * 54, 0, Math.PI / 2 + (i - 1.5) * 0.12, 120, 20, P.cream, 0.08);
    poly(g, [[20, 92], [220, 92], [236, 120], [4, 120]], '#2a3a5a'); rect(g, 4, 120, 232, 8, P.blood);
    for (const y of [60, 72, 84]) { line(g, 14, y, 226, y, P.red); line(g, 14, y + 1, 226, y + 1, P.blood); }
    for (const x of [14, 226]) { rect(g, x - 2, 54, 5, 66, P.s3); rect(g, x - 2, 54, 5, 4, P.red); }
    const r = rng(3);
    for (let i = 0; i < 40; i++) { const x = r() * PW, s = 4 + r() * 3, bob = Math.max(0, Math.sin(t * 5 + i)) * 1.5; ellipse(g, x, 134 - bob, s * 0.6, s * 0.7, i % 2 ? '#0f0c0a' : P.deep); }
  },

  // The Clan on the ridge against a red sun.
  clan(g, t, o) {
    sky(g, 0, PH, [P.blood, P.red, P.orange, P.amber]);
    for (let y = -40; y < 40; y++) { if (y > 6 && (y % 6) < (y - 6) / 6) continue; const hw = Math.sqrt(1600 - y * y); rect(g, 120 - hw, 70 + y, hw * 2, 1, y < 0 ? P.cream : P.amber); }
    g.fillStyle = P.ink;
    for (let x = 0; x < PW; x++) { const hh = 112 + Math.sin(x * 0.04) * 4; g.fillRect(x, hh, 1, PH - hh); }
    clanLine(g, t, 116);
  },

  // The mountain: a waterfall, mist, and a path of stone steps.
  mountain(g, t, o) {
    sky(g, 0, PH, [P.navy, P.indigo, P.violet, P.purple]);
    moon(g, 40, 26, 8);
    for (const [c, a, f, y0] of [['#2a2440', 18, 0.03, 50], ['#1e1a30', 14, 0.05, 70], [P.deep, 10, 0.07, 92]]) { g.fillStyle = c; for (let x = 0; x < PW; x++) { const hh = y0 - Math.abs(Math.sin(x * f + y0)) * a; g.fillRect(x, hh, 1, PH - hh); } }
    // Waterfall.
    for (let y = 30; y < 120; y++) for (let x = 150; x < 166; x++) if (((y - t * 60 + x * 5) % 9) < 6) px(g, x, y, (x + y) % 3 ? P.ice : P.white);
    g.globalAlpha = 0.35; ellipse(g, 158, 122, 28, 8, P.white); g.globalAlpha = 1;
    for (let i = 0; i < 7; i++) { rect(g, 40 + i * 12, 128 - i * 6, 14, 3, P.s2); rect(g, 40 + i * 12, 128 - i * 6, 14, 1, P.s3); }
    pagoda(g, 120, 46, 30, 2, P.ink, P.amber);
    for (let i = 0; i < 4; i++) { g.globalAlpha = 0.15; rect(g, 0, 90 + i * 12 + Math.sin(t * 0.5 + i) * 3, PW, 6, P.s4); g.globalAlpha = 1; }
  },
};

// ----------------------------------------------------------------- player
// script: { card, title, song, shots: [{ bg, o, who, side, eyes, speaker, col, lines: [], fx }] }
export function cineScene(script, onDone) {
  const [pic, pg] = canvas(PW, PH);
  let shot = 0, line = 0, typed = 0, tShot = 0, tAll = 0, blipT = 0, flash = 0, card = script.title ? 2.4 : 0, done = false;
  const pages = () => script.shots[shot].lines || [];
  const startShot = () => { tShot = 0; line = 0; typed = 0; const fx = script.shots[shot].fx; if (fx === 'flash' || fx === 'shake') { flash = 1; A.sfx(fx === 'shake' ? 'boom' : 'slash'); } if (fx === 'gong') { flash = 0.6; A.sfx('gong'); } };
  const finish = () => { if (done) return; done = true; onDone(); };
  const cur = () => script.shots[shot];

  return {
    get shot() { return shot; },
    enter() {
      if (script.song) {
        const info = A.songInfo();
        if (!info || info.id !== script.song) A.playSong(getSong(script.song));
      }
      if (script.title) A.sfx('gong');
      startShot();
    },
    autoPause() {},
    update(dt) {
      tAll += dt;
      if (card > 0) { card -= dt; if (I.hit('a') || I.hit('start')) card = 0; return; }
      tShot += dt;
      if (flash > 0) flash = Math.max(0, flash - dt * 3);
      if (I.hit('start')) { A.sfx('back'); return finish(); }
      const pg = pages(), page = pg[line] || '';
      if (typed < page.length) {
        typed = Math.min(page.length, typed + dt * 46);
        blipT -= dt;
        if (blipT <= 0 && page[Math.floor(typed)] !== ' ') { A.sfx('blip'); blipT = 0.05; }
        if (I.hit('a') || I.hit('b')) typed = page.length;
        return;
      }
      const adv = I.hit('a') || I.hit('b') || (!pg.length && tShot > (cur().t || 2.5));
      if (adv) {
        A.sfx('move');
        if (line + 1 < pg.length) { line++; typed = 0; }
        else if (shot + 1 < script.shots.length) { shot++; startShot(); }
        else finish();
      }
    },
    draw(g) {
      rect(g, 0, 0, W, H, P.ink);
      if (card > 0) return drawCard(g, script, tAll);
      const s = cur();
      const talking = typed < ((pages()[line]) || '').length;
      pg.save();
      const sh = s.fx === 'shake' && tShot < 0.6 ? Math.round(Math.sin(tShot * 80) * 3 * (1 - tShot / 0.6)) : 0;
      pg.translate(sh, 0);
      const bg = PAINT[s.bg || 'grad'] || PAINT.grad;
      if (s.eyes) {
        PAINT.grad(pg, tAll, { cols: s.o?.cols || [P.ink, P.deep, P.ink], stars: false });
        const b = bust(CAST[s.who] || s.who, talking && (tAll * 8 | 0) % 2 === 0);
        pg.imageSmoothingEnabled = false;
        pg.drawImage(b, 24, 30, 48, 28, 0, 0, PW, PH);
        rect(pg, 0, 0, PW, 20, P.ink); rect(pg, 0, PH - 20, PW, 20, P.ink);
      } else {
        bg(pg, tAll, Object.assign({ talking }, s.o || {}));
        if (s.who) {
          const b = bust(CAST[s.who] || s.who, talking && (tAll * 8 | 0) % 2 === 0);
          const slide = Math.max(0, 1 - tShot * 4) ** 2 * 60;
          const bx = s.side === 'R' ? PW - 104 + slide : 8 - slide;
          const by = PH - b.height + 2 + Math.round(Math.sin(tAll * 1.6) * 1);
          pg.drawImage(b, Math.round(bx), by);
        }
      }
      pg.restore();
      if (flash > 0) { pg.globalAlpha = flash; rect(pg, 0, 0, PW, PH, P.white); pg.globalAlpha = 1; }
      frame(g, PX, PY, PW, PH, P.gold1, P.ink);
      g.drawImage(pic, PX, PY);
      // Dialogue.
      const page = pages()[line] || '';
      const spk = s.speaker ?? (s.who && CAST[s.who] ? CAST[s.who].name : '');
      if (spk) text(g, spk, 12, 158, s.col || P.amber);
      const lines = wrap(page, 232);
      let left = Math.floor(typed);
      lines.slice(0, 5).forEach((ln, i) => {
        const shown = ln.slice(0, Math.max(0, left));
        left -= ln.length + 1;
        text(g, shown, 12, 170 + i * 10, P.cream);
      });
      if (typed >= page.length && page) { if ((tAll * 3 | 0) % 2) text(g, '▼', 238, 210, P.amber); }
      text(g, 'START: SKIP', 12, 214, P.s1);
    },
  };
}

// Title card for a cinema: a small heading and the scene's name, slid in under a gong.
export function drawCard(g, script, t) {
  rect(g, 0, 0, W, H, P.ink);
  const k = Math.min(1, t * 2.5);
  for (let i = 0; i < 14; i++) { const y = 40 + i * 10; g.globalAlpha = 0.25; rect(g, 0, y, W * k, 1, i % 2 ? P.blood : P.deep); g.globalAlpha = 1; }
  const x = -200 + 220 * Math.min(1, t * 3);
  text(g, (script.card || '').toUpperCase(), x, 78, P.amber, { scale: 2, shadow: P.blood });
  const ln = wrap(script.title.toUpperCase(), 220);
  ln.forEach((l, i) => text(g, l, W - x - 4, 104 + i * 12, P.cream, { align: 'right', shadow: P.blood }));
  rect(g, 20, 98, (W - 40) * k, 1, P.amber);
}

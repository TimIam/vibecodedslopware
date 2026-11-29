// Cinema scenes, Tecmo style: a framed picture in the top of a black screen, typed dialogue
// underneath with a blip per letter, portraits that talk while text types, hard cuts with a
// white flash, and the odd extreme close-up of a pair of eyes.
import { W, H, canvas, P, RAMP, rect, px, line, poly, ellipse, ring, ball, sky, stars, skyline, houses, powerLines, tvFlicker, drawStrip, frame, rng, rampAt, mix, ditherRect, bake, dith } from './gfx.js';
import { text, wrap, measure } from './font.js';
import { bust, CAST, blob, JESUS, JIMMY, WHATS } from './art.js';
import * as A from './audio.js';
import { getSong } from './songs.js';
import { I } from './input.js';

export const PW = 240, PH = 140;
const PX = 8, PY = 10;

// ----------------------------------------------------------------- painters
const shine = (g, x, y, w, h, c, a) => { g.globalAlpha = a; rect(g, x, y, w, h, c); g.globalAlpha = 1; };
function beam(g, x, y, ang, len, w, c, a) {
  const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
  g.globalAlpha = a;
  poly(g, [[x, y], [x + dx * len + nx * w, y + dy * len + ny * w], [x + dx * len - nx * w, y + dy * len - ny * w]], c);
  g.globalAlpha = 1;
}
function crowd(g, t, y, n, cols, seed = 5, amp = 2) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = r() * PW, s = 5 + r() * 4, ph = r() * 6.28, bob = Math.max(0, Math.sin(t * 6 + ph)) * amp;
    const c = cols[(r() * cols.length) | 0];
    ellipse(g, x, y - s * 1.6 - bob, s * 0.55, s * 0.6, c);
    poly(g, [[x - s, y + 10], [x - s * 0.8, y - s - bob], [x + s * 0.8, y - s - bob], [x + s, y + 10]], c);
    if (r() < 0.25) rect(g, x + s * 0.6, y - s * 2.6 - bob * 2, 2, s * 1.4, c);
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

  // Jingletown: a cul-de-sac of identical houses, every window the blue of the same channel.
  suburb(g, t, o) {
    const dawn = o.dawn;
    sky(g, 0, 104, dawn ? [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber] : [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    if (dawn) { for (let y = -24; y < 24; y++) { if (y > 2 && (y % 5) < (y - 2) / 5) continue; const hw = Math.sqrt(576 - y * y); rect(g, 168 - hw, 84 + y, hw * 2, 1, y < 0 ? P.amber : P.orange); } }
    else { stars(g, t, { n: 40, seed: 5, y1: 60 }); ball(g, 200, 22, 9, 9, [P.s2, P.s3, P.s4, P.cream, P.white]); }
    drawStrip(g, houses(31, 50, dawn ? P.navy : '#11111c', dawn ? P.amber : P.teal, { dark: 0.5 }), 60, 44);
    const k = 0.5 + 0.5 * Math.sin(t * 7) * Math.sin(t * 2.3);
    drawStrip(g, houses(32, 64, P.deep, P.cyan, { roof: P.ink, dark: 0.2 }), 140, 54);
    g.globalAlpha = Math.max(0, k); drawStrip(g, houses(32, 64, P.deep, P.ice, { roof: P.ink, dark: 0.2 }), 140, 54); g.globalAlpha = 1;
    rect(g, 0, 118, PW, 8, P.forest); for (let x = 0; x < PW; x += 3) px(g, x, 118 + (x * 7 % 3), P.green);
    rect(g, 0, 126, PW, 3, P.s1); rect(g, 0, 129, PW, 11, P.ink);
    for (let x = 8; x < PW; x += 28) rect(g, x, 134, 12, 1, P.s2);
    // A mailbox and a kid's bike on the lawn.
    rect(g, 40, 108, 2, 12, P.s1); rect(g, 36, 104, 10, 6, P.s2); rect(g, 45, 102, 1, 4, P.red);
    ring(g, 180, 118, 5, P.s2); ring(g, 194, 118, 5, P.s2); line(g, 180, 118, 187, 111, P.red); line(g, 187, 111, 194, 118, P.red); line(g, 187, 111, 190, 108, P.s3);
    powerLines(g, 30, 18, P.ink, 130);
  },

  // A television: o.show = 'news' | 'ad' | 'static'.
  tv(g, t, o) {
    rect(g, 0, 0, PW, PH, '#151220');
    for (let x = 0; x < PW; x += 6) rect(g, x, 0, 3, PH, '#1b1628');
    rect(g, 0, 122, PW, 18, P.brown1); rect(g, 0, 122, PW, 1, P.brown3);
    const x = 40, y = 8, w = 160, h = 112;
    rect(g, x, y, w, h, P.brown2); rect(g, x, y, w, 2, P.brown3); rect(g, x + w - 26, y + 14, 18, 84, P.brown1);
    for (let i = 0; i < 2; i++) { ellipse(g, x + w - 17, y + 28 + i * 18, 5, 5, P.s1); px(g, x + w - 18, y + 26 + i * 18, P.s3); }
    const sx = x + 8, sy = y + 8, sw = w - 40, sh = h - 16;
    const [sc, sg] = scratchCanvas(sw, sh);
    const show = o.show || 'news';
    if (show === 'ad') {
      sky(sg, 0, sh, [P.blood, P.red, P.orange, P.amber]);
      for (let i = 0; i < 12; i++) beam(sg, sw / 2, sh / 2, i * 0.5236 + t, 120, 8, P.white, 0.22);
      // A big unblinking eye: the network watching you watch it.
      const ex = sw / 2 + Math.sin(t) * 6;
      ellipse(sg, sw / 2, sh / 2 - 6, 30, 14, P.white); ellipse(sg, ex, sh / 2 - 6, 10, 10, P.cyan); ellipse(sg, ex, sh / 2 - 6, 5, 5, P.ink); px(sg, ex - 3, sh / 2 - 10, P.white);
      const words = ['OBEY', 'BUY', 'FEAR', 'REPEAT'];
      text(sg, words[(t * 2 | 0) % 4], sw / 2, sh - 24, P.white, { align: 'center', scale: 2, shadow: P.blood });
    } else if (show === 'static') {
      for (let yy = 0; yy < sh; yy++) for (let xx = 0; xx < sw; xx += 2) { const v = Math.random(); sg.fillStyle = v > 0.6 ? P.s4 : v > 0.3 ? P.s2 : P.s0; sg.fillRect(xx, yy, 2, 1); }
    } else {
      sky(sg, 0, sh, [P.navy, P.indigo, P.navy]);
      sg.drawImage(bust(CAST.anchor, (t * 8 | 0) % 2 === 0 && o.talking), sw / 2 - 48, 6);
      rect(sg, 0, 0, sw, 10, P.blood); text(sg, 'CHANNEL ZERO NEWS', 4, 2, P.white);
      rect(sg, 0, sh - 18, sw, 18, P.red);
      const msg = 'STAY TUNED * EVERYTHING IS UNDER CONTROL * DO NOT PANIC * KEEP SHOPPING * PANIC * STAY TUNED * ';
      text(sg, msg + msg, 40 - ((t * 30) % measure(msg)), sh - 13, P.white);
      rect(sg, 0, sh - 18, 36, 18, P.white); rect(sg, 36, sh - 18, 1, 18, P.blood);
      text(sg, 'LIVE', 6, sh - 13, P.red);
    }
    sg.globalAlpha = 0.18; for (let yy = 0; yy < sh; yy += 2) { sg.fillStyle = P.ink; sg.fillRect(0, yy, sw, 1); } sg.globalAlpha = 1;
    g.drawImage(sc, sx, sy);
    rect(g, sx, sy, sw, 1, P.s3); px(g, sx + 4, sy + 4, P.white); px(g, sx + 5, sy + 4, P.white); px(g, sx + 4, sy + 5, P.white);
  },

  // The living room: wallpaper, a couch, the old man, and the TV lighting everything blue.
  living(g, t, o) {
    rect(g, 0, 0, PW, PH, '#1d1724');
    for (let x = 0; x < PW; x += 10) { rect(g, x, 0, 4, 104, '#241c2c'); for (let y = 6; y < 104; y += 14) px(g, x + 7, y, '#3a2c3c'); }
    rect(g, 0, 104, PW, 36, P.brown0); for (let x = 0; x < PW; x += 20) rect(g, x, 104, 1, 36, P.brown1);
    // Window onto the street.
    rect(g, 18, 18, 52, 40, P.ink);
    rect(g, 20, 20, 48, 36, P.navy); rect(g, 20, 44, 48, 12, P.deep); for (let i = 0; i < 4; i++) rect(g, 24 + i * 11, 46, 6, 4, i % 2 ? P.cyan : P.teal);
    rect(g, 43, 20, 2, 36, P.ink); rect(g, 20, 37, 48, 2, P.ink); rect(g, 14, 16, 60, 3, P.brown2);
    // The TV, right.
    const fl = tvFlicker(t);
    rect(g, 168, 52, 62, 56, P.brown1); rect(g, 168, 52, 62, 2, P.brown3);
    rect(g, 174, 58, 42, 34, fl); for (let y = 58; y < 92; y += 2) { g.globalAlpha = 0.25; rect(g, 174, y, 42, 1, P.ink); g.globalAlpha = 1; }
    rect(g, 174, 108, 4, 8, P.ink); rect(g, 222, 108, 4, 8, P.ink);
    g.globalAlpha = 0.12 + 0.06 * Math.sin(t * 11); poly(g, [[174, 58], [174, 92], [20, 140], [60, 70]], fl); g.globalAlpha = 1;
    // Couch with the old man's silhouette, rim-lit by the screen.
    blob(g, [{ x: 70, y: 104, rx: 50, ry: 14, h: 10 }, { x: 70, y: 86, rx: 46, ry: 12, h: 9 }, { x: 22, y: 98, rx: 8, ry: 14, h: 7 }, { x: 118, y: 98, rx: 8, ry: 14, h: 7 }], [P.ink, P.brown0, P.brown1, P.brown2, P.brown3], { rim: mix(fl, P.brown2, 0.4) });
    if (!o.empty) blob(g, [{ x: 84, y: 80, rx: 13, ry: 14, h: 10 }, { x: 84, y: 62, rx: 8, ry: 9, h: 8, z: 4 }], [P.ink, P.ink, P.deep, P.s0, P.s1], { rim: fl });
    for (const [x, y] of [[132, 120], [140, 124], [126, 127]]) { rect(g, x, y, 4, 6, P.red); rect(g, x, y, 4, 1, P.s3); }
  },

  // A kid's bedroom: posters, a mattress, a guitar. o.city is a bare room in the city;
  // o.empty leaves the bed cold; o.packed puts a bag on it.
  bedroom(g, t, o) {
    const city = o.city, wall = city ? '#1e1616' : '#17192b';
    rect(g, 0, 0, PW, PH, wall);
    if (city) { for (let y = 0; y < 104; y += 6) for (let x = (y / 6 % 2) * 6; x < PW; x += 12) rect(g, x, y, 11, 5, '#2a1c1c'); }
    // Window.
    g.save(); g.beginPath(); g.rect(152, 18, 56, 44); g.clip();
    rect(g, 152, 18, 56, 44, P.navy);
    stars(g, t, { n: 30, seed: 33, y0: 18, y1: 40 });
    if (city) drawStrip(g, skyline(71, 30, P.deep, P.amber), 40, 32); else drawStrip(g, houses(73, 26, P.deep, P.cyan), 10, 36);
    g.restore();
    rect(g, 150, 16, 60, 2, P.ink); rect(g, 150, 62, 60, 2, P.ink); rect(g, 150, 16, 2, 48, P.ink); rect(g, 208, 16, 2, 48, P.ink);
    rect(g, 179, 18, 2, 44, P.ink); rect(g, 152, 39, 56, 2, P.ink);
    // Posters.
    if (!city) {
      rect(g, 16, 14, 34, 46, P.ink); rect(g, 18, 16, 30, 42, P.red); poly(g, [[33, 20], [26, 38], [33, 37], [28, 54], [40, 32], [33, 33], [38, 20]], P.amber);
      rect(g, 60, 22, 40, 30, P.ink); rect(g, 62, 24, 36, 26, P.cream); text(g, 'NO', 80, 28, P.red, { align: 'center', scale: 2 }); rect(g, 64, 44, 32, 2, P.ink);
      rect(g, 108, 12, 30, 36, P.ink); rect(g, 110, 14, 26, 32, P.cyan); ellipse(g, 123, 28, 8, 8, P.ink); ellipse(g, 123, 28, 4, 4, P.cyan);
    } else { rect(g, 40, 0, 1, 40, P.s1); ellipse(g, 40, 42, 3, 3, (t * 3 | 0) % 7 ? P.amber : P.cream); g.globalAlpha = 0.12; ellipse(g, 40, 60, 50, 36, P.amber); g.globalAlpha = 1; }
    rect(g, 0, 104, PW, 36, city ? '#120c0c' : P.brown0);
    // Mattress on the floor.
    rect(g, 30, 104, 110, 14, P.s1); rect(g, 30, 104, 110, 2, P.s3); rect(g, 34, 100, 28, 8, P.s4); rect(g, 34, 100, 28, 1, P.white);
    rect(g, 64, 102, 74, 4, city ? P.blood : P.indigo);
    if (o.empty) rect(g, 40, 103, 14, 2, P.s2);
    if (o.packed) { blob(g, [{ x: 104, y: 98, rx: 20, ry: 8, h: 7 }], [P.ink, P.blood, P.red, '#ff6a5e', P.pink]); rect(g, 92, 90, 24, 2, P.ink); }
    // Guitar on its stand.
    line(g, 214, 60, 214, 100, P.brown2); line(g, 215, 60, 215, 100, P.brown3); rect(g, 212, 56, 5, 6, P.ink);
    blob(g, [{ x: 214, y: 112, rx: 12, ry: 10, h: 8 }, { x: 214, y: 100, rx: 9, ry: 8, h: 7 }], RAMP.red, { rim: P.pink });
    ellipse(g, 214, 106, 3, 3, P.ink); rect(g, 210, 114, 9, 2, P.ink);
  },

  // MINI-MART 24, three in the morning: a lit box in a dark parking lot.
  minimart(g, t) {
    sky(g, 0, 60, [P.ink, P.deep, P.navy]);
    stars(g, t, { n: 16, seed: 14, y1: 30 });
    rect(g, 20, 34, 200, 70, '#2a2632'); rect(g, 20, 34, 200, 8, P.s1);
    const on = Math.sin(t * 7) > -0.85;
    rect(g, 70, 20, 100, 14, P.ink); text(g, 'MINI-MART 24', 120, 24, on ? P.red : P.blood, { align: 'center', shadow: on ? P.blood : null });
    // Windows full of light and shelves.
    for (let i = 0; i < 4; i++) {
      const wx = 28 + i * 48;
      rect(g, wx, 48, 40, 44, P.cream);
      for (let s = 0; s < 3; s++) { rect(g, wx + 2, 56 + s * 12, 36, 2, P.s2); for (let k = 0; k < 8; k++) rect(g, wx + 3 + k * 4, 52 + s * 12, 3, 4, [P.red, P.cyan, P.amber, P.lime][(k + s + i) % 4]); }
      g.globalAlpha = 0.2; rect(g, wx, 48, 40, 44, P.amber); g.globalAlpha = 1;
    }
    rect(g, 124, 60, 2, 44, P.s2);
    // The lot.
    rect(g, 0, 104, PW, 36, '#141218');
    for (let x = 10; x < PW; x += 36) poly(g, [[x, 140], [x + 4, 140], [x + 14, 108], [x + 12, 108]], P.s1);
    g.globalAlpha = 0.18; poly(g, [[20, 104], [220, 104], [240, 140], [0, 140]], P.amber); g.globalAlpha = 1;
    rect(g, 196, 82, 22, 22, P.s3); rect(g, 196, 82, 22, 2, P.white); text(g, 'ICE', 207, 89, P.cyan, { align: 'center' });
    // Two kids on the curb.
    for (const [x, c] of [[62, P.s0], [84, P.deep]]) blob(g, [{ x, y: 104, rx: 6, ry: 8, h: 5 }, { x, y: 92, rx: 4, ry: 4, h: 4, z: 2 }], [P.ink, P.ink, c, P.s1, P.s2], { rim: P.amber });
  },

  // The bus out of town at dawn, poles whipping past. o.home is the ride back.
  bus(g, t, o) {
    sky(g, 0, 96, o.home ? [P.indigo, P.violet, P.magenta, P.orange, P.amber, P.cream] : [P.navy, P.indigo, P.violet, P.magenta, P.orange]);
    if (o.home) drawStrip(g, houses(82, 30, P.deep, P.amber), t * 6, 66);
    else drawStrip(g, skyline(81, 40, P.deep, P.amber, { tall: 1.3 }), t * 3, 56);
    rect(g, 0, 96, PW, 44, P.ink); rect(g, 0, 96, PW, 2, P.s1);
    for (let i = 0; i < 6; i++) rect(g, ((i * 60 - t * 240) % 300 + 300) % 300 - 30, 120, 24, 2, P.s2);
    const bob = Math.round(Math.sin(t * 9) * 0.7), bx = 50, by = 64 + bob;
    rect(g, bx, by, 130, 40, P.s3); rect(g, bx, by, 130, 3, P.s4); rect(g, bx, by + 26, 130, 3, P.red); rect(g, bx, by + 32, 130, 8, P.s1);
    for (let i = 0; i < 8; i++) rect(g, bx + 8 + i * 14, by + 7, 11, 13, i === 7 ? P.cyan : P.navy);
    rect(g, bx + 120, by + 6, 9, 22, P.cyan);
    for (const wx of [bx + 22, bx + 104]) { ellipse(g, wx, by + 41, 8, 8, P.ink); ellipse(g, wx, by + 41, 4, 4, P.s2); }
    rect(g, bx + 2, by - 9, 62, 9, P.ink); text(g, o.home ? 'JINGLETOWN' : 'THE CITY', bx + 33, by - 8, P.amber, { align: 'center' });
    blob(g, [{ x: bx + 13, y: by + 15, rx: 3, ry: 4, h: 3 }], [P.ink, P.ink, P.ink, P.deep, P.s0]);
    powerLines(g, t * 220, 24, P.ink, 110);
  },

  // Downtown at night. o.parade hangs bunting and slogans; o.empty is the morning after.
  city(g, t, o) {
    sky(g, 0, 104, [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    stars(g, t, { n: 24, seed: 2, y1: 50 });
    drawStrip(g, skyline(21, 70, '#141426', P.indigo), t * 2, 34);
    drawStrip(g, skyline(22, 60, P.deep, P.amber, { tall: 1.1 }), t * 5, 50);
    // Billboards.
    const boards = o.parade ? ['CELEBRATE!', 'SUPPORT IT', 'BUY BONDS'] : ['STAY TUNED', 'OBEY', 'BUY MORE'];
    boards.forEach((s, i) => { const x = 14 + i * 78, y = 42 + (i % 2) * 8; rect(g, x, y, 64, 22, P.ink); rect(g, x + 2, y + 2, 60, 18, i === 1 ? P.red : P.cream); text(g, s, x + 32, y + 8, i === 1 ? P.white : P.blood, { align: 'center' }); rect(g, x + 30, y + 22, 3, 40, P.ink); });
    rect(g, 0, 104, PW, 36, '#121018'); rect(g, 0, 104, PW, 2, P.s1);
    if (o.parade) {
      for (let k = 0; k < 2; k++) for (let x = 0; x < PW; x += 2) { const y = 14 + k * 10 + Math.sin(x / PW * Math.PI * 3) * 6; px(g, x, y, P.s2); if (x % 12 === 0) poly(g, [[x, y], [x + 6, y], [x + 3, y + 6]], [P.red, P.cream, P.cyan][(x / 12 | 0) % 3]); }
      crowd(g, t, 132, 34, [P.ink, '#100e18', P.deep], 7, 3);
      const r = rng(55);
      for (let i = 0; i < 50; i++) { const x = (r() * PW + Math.sin(t + i) * 8) % PW, y = (r() * PH + t * (20 + r() * 20)) % PH; px(g, x, y, [P.red, P.amber, P.cyan, P.white][i % 4]); }
    } else if (o.empty) {
      for (const x of [30, 90, 170]) { rect(g, x, 112, 5, 2, P.s2); px(g, x + 2, 111, P.cream); }
    }
  },

  // An empty boulevard at night, receding to a point, streetlights in a row.
  boulevard(g, t, o) {
    const vx = 120, vy = 56;
    sky(g, 0, vy + 4, [P.ink, P.deep, P.navy, P.indigo]);
    stars(g, t, { n: 30, seed: 41, y1: 40 });
    drawStrip(g, skyline(42, 30, P.deep, P.amber, { spires: false }), 0, vy - 26);
    rect(g, 0, vy, PW, PH - vy, '#120f16');
    poly(g, [[vx - 3, vy], [vx + 3, vy], [PW + 60, PH], [-60, PH]], '#1b1920');
    poly(g, [[0, 0], [vx - 30, vy - 18], [vx - 30, vy + 2], [0, PH]], '#1a1422'); poly(g, [[PW, 0], [vx + 30, vy - 18], [vx + 30, vy + 2], [PW, PH]], '#17121f');
    // Lane dashes crawling toward us.
    for (let i = 0; i < 10; i++) {
      const z = ((i + t * 0.35) % 10) / 10, f = z * z;
      const y = vy + f * (PH - vy), w = 1 + f * 4, h = 1 + f * 6;
      rect(g, vx - w / 2, y, w, h, P.cream);
    }
    // Streetlights, pools of orange.
    for (let i = 0; i < 6; i++) {
      const f = (i + 1) / 6, ff = f * f, y = vy + ff * (PH - vy);
      for (const s of [-1, 1]) {
        const x = vx + s * (8 + ff * 160), top = y - 6 - ff * 80, arm = x - s * ff * 14;
        rect(g, x, top, Math.max(1, ff * 3), y - top, P.ink);
        rect(g, Math.min(x, arm), top, ff * 14 + 1, Math.max(1, ff * 2), P.ink);
        ellipse(g, arm, top + 2, 1 + ff * 3, 1 + ff * 2, P.amber);
        g.globalAlpha = 0.16; ellipse(g, arm, y, 6 + ff * 34, 2 + ff * 8, P.orange); g.globalAlpha = 1;
      }
    }
    // The walker and his long shadow.
    const f = ((t * 6) | 0) % 2 + 1;
    g.globalAlpha = 0.5; poly(g, [[116, 128], [124, 128], [170, 140], [150, 140]], P.ink); g.globalAlpha = 1;
    g.drawImage(JESUS[o.still ? 0 : f], 113, 110);
  },

  // A rooftop over the city. o.dawn lightens it; o.plane flies a paper airplane; o.jimmy.
  rooftop(g, t, o) {
    sky(g, 0, PH, o.dawn ? [P.navy, P.indigo, P.violet, P.magenta, P.orange] : [P.ink, P.deep, P.navy, P.indigo, P.violet]);
    if (!o.dawn) stars(g, t, { n: 50, seed: 61, y1: 70 });
    drawStrip(g, skyline(62, 80, P.deep, P.amber, { tall: 1.2 }), t * 1.5, 40);
    drawStrip(g, skyline(63, 50, '#100e1a', P.cyan), t * 3, 72);
    // Water tower.
    for (const x of [184, 192, 200, 208]) rect(g, x, 72, 2, 38, P.ink);
    line(g, 184, 92, 208, 100, P.ink); line(g, 208, 92, 184, 100, P.ink);
    blob(g, [{ x: 196, y: 62, rx: 16, ry: 14, h: 10, ey: 4 }], [P.ink, P.brown0, P.brown1, P.brown2, P.brown3], { rim: o.dawn ? P.orange : P.cyan });
    poly(g, [[178, 52], [196, 40], [214, 52]], P.brown0);
    rect(g, 0, 108, PW, 32, P.ink); rect(g, 0, 108, PW, 3, P.s1);
    rect(g, 28, 96, 16, 12, P.s0); rect(g, 30, 92, 12, 4, P.s1);
    if (o.plane) { const x = 30 + ((t * 40) % 260), y = 70 + Math.sin(t * 2) * 10; poly(g, [[x, y], [x - 10, y - 3], [x - 7, y], [x - 10, y + 3]], P.white); px(g, x - 7, y, P.s3); }
    if (o.jimmy) g.drawImage(JIMMY[(t * 2 | 0) % 2], 150, 90);
    if (o.jesus) g.drawImage(JESUS[0], 70, 90);
  },

  // A basement show: pipes, amps, a crowd going off. o.jimmy puts Jimmy at the mic.
  club(g, t, o) {
    rect(g, 0, 0, PW, PH, '#1a1012');
    for (let y = 0; y < 100; y += 6) for (let x = (y / 6 % 2) * 6; x < PW; x += 12) rect(g, x, y, 11, 5, '#24161a');
    rect(g, 0, 6, PW, 4, P.s1); rect(g, 0, 6, PW, 1, P.s3); for (let x = 20; x < PW; x += 60) rect(g, x, 4, 6, 8, P.s2);
    const cols = [P.red, P.magenta, P.amber];
    for (let i = 0; i < 3; i++) beam(g, 50 + i * 70, 10, Math.PI / 2 + Math.sin(t * (1 + i * 0.3) + i) * 0.5, 120, 16, cols[i], 0.14);
    // Stage: amp stacks and a drum kit.
    rect(g, 0, 84, PW, 14, P.brown1); rect(g, 0, 84, PW, 2, P.brown3);
    for (const x of [14, 196]) { for (let k = 0; k < 2; k++) { rect(g, x, 40 + k * 22, 30, 21, P.ink); rect(g, x + 2, 42 + k * 22, 26, 17, '#1d1d24'); for (let yy = 44 + k * 22; yy < 58 + k * 22; yy += 2) rect(g, x + 3, yy, 24, 1, P.s0); } rect(g, x, 38, 30, 3, P.s2); }
    ellipse(g, 150, 72, 12, 10, P.s0); ellipse(g, 150, 72, 9, 7, P.s2); ellipse(g, 132, 62, 8, 2, P.gold2); ellipse(g, 170, 60, 8, 2, P.gold2);
    if (o.jimmy) {
      const J = JIMMY[(t * 3 | 0) % 2];
      g.drawImage(J, 0, 0, J.width, J.height, 72, 48, J.width * 2, J.height * 2);
      rect(g, 70, 56, 1, 28, P.s3); rect(g, 68, 55, 5, 3, P.s2);
    }
    crowd(g, t * 1.6, 132, 44, [P.ink, '#120a0c', '#1e1014'], 3, 5);
    if ((t * 6 | 0) % 5 === 0) { g.globalAlpha = 0.07; rect(g, 0, 0, PW, PH, P.white); g.globalAlpha = 1; }
  },

  // An alley off Avenue B, every inch tagged. o.tag paints a fresh piece; o.whats puts her there.
  alley(g, t, o) {
    sky(g, 0, 30, [P.ink, P.deep, P.navy]);
    rect(g, 0, 30, PW, 82, '#2a1a1c');
    for (let y = 30; y < 112; y += 6) for (let x = (y / 6 % 2) * 7; x < PW; x += 14) rect(g, x, y, 13, 5, '#3a2224');
    // Old tags.
    const r = rng(88);
    for (let i = 0; i < 14; i++) { const x = r() * PW, y = 40 + r() * 60, c = [P.lime, P.cyan, P.magenta, P.amber][i % 4]; for (let k = 0; k < 10; k++) px(g, x + k * 2, y + Math.sin(k + i) * 3, c); }
    if (o.tag) {
      // A winged heart going up, sprayed left to right.
      const k = Math.min(1, t / 3), hx = 160, hy = 62;
      g.save(); g.beginPath(); g.rect(hx - 44, hy - 30, 88 * k, 60); g.clip();
      for (const s of [-1, 1]) poly(g, [[hx + s * 4, hy - 4], [hx + s * 36, hy - 22], [hx + s * 32, hy - 10], [hx + s * 40, hy - 8], [hx + s * 24, hy + 6]], P.cream);
      blob(g, [{ x: hx - 6, y: hy - 4, rx: 9, ry: 9, h: 8 }, { x: hx + 6, y: hy - 4, rx: 9, ry: 9, h: 8 }, { x: hx, y: hy + 6, rx: 8, ry: 10, h: 7 }], RAMP.red, { rim: P.pink });
      g.restore();
    }
    // Fire escape.
    for (let k = 0; k < 2; k++) { rect(g, 20, 40 + k * 30, 50, 2, P.s1); line(g, 24, 42 + k * 30, 64, 68 + k * 30, P.s1); for (let x = 20; x < 70; x += 5) rect(g, x, 34 + k * 30, 1, 6, P.s1); }
    // Dumpster and ground.
    rect(g, 0, 112, PW, 28, '#141016');
    rect(g, 30, 96, 50, 20, P.forest); rect(g, 30, 96, 50, 3, P.green); rect(g, 28, 94, 54, 3, P.s1);
    g.globalAlpha = 0.25; ellipse(g, 160, 126, 30, 4, P.magenta); g.globalAlpha = 1;
    if (o.whats) { g.drawImage(WHATS[0], 112, 96); if ((t * 2 | 0) % 2) for (let i = 0; i < 6; i++) px(g, 128 + Math.random() * 8, 96 + Math.random() * 6, P.s3); }
    if (o.cops) { const on = (t * 4 | 0) % 2; g.globalAlpha = 0.25; rect(g, 0, 0, 40, PH, on ? P.red : P.cyan); g.globalAlpha = 1; }
  },

  // The boardwalk arcade: dead cabinets, one claw machine, the pier and the sea outside.
  arcade(g, t) {
    rect(g, 0, 0, PW, PH, '#120e1c');
    // Door onto the pier.
    rect(g, 176, 20, 50, 80, P.ink);
    rect(g, 178, 22, 46, 76, P.navy); rect(g, 178, 66, 46, 32, P.deep); ellipse(g, 210, 34, 5, 5, P.cream);
    for (let i = 0; i < 6; i++) { const x = 180 + ((i * 9 + t * 4) % 40); rect(g, x, 72 + i * 4, 4, 1, P.s3); }
    // Cabinets.
    for (let i = 0; i < 3; i++) {
      const x = 8 + i * 30, on = i !== 1 || (t * 5 | 0) % 3;
      rect(g, x, 30, 26, 74, P.s0); rect(g, x, 30, 26, 8, [P.red, P.cyan, P.lime][i]);
      rect(g, x + 4, 42, 18, 16, on ? [P.violet, P.teal, P.forest][i] : P.ink);
      if (on) for (let k = 0; k < 3; k++) px(g, x + 6 + ((t * 20 + k * 5 + i * 3) % 14), 46 + k * 4, P.white);
      rect(g, x + 2, 62, 22, 6, P.s1); ellipse(g, x + 9, 64, 2, 2, P.red); ellipse(g, x + 16, 65, 2, 2, P.amber);
    }
    // The claw machine.
    const cx = 132;
    rect(g, cx - 28, 20, 56, 84, P.magenta); rect(g, cx - 28, 20, 56, 10, P.pink); text(g, 'CLAW', cx, 22, P.white, { align: 'center' });
    rect(g, cx - 24, 32, 48, 44, '#2a1638');
    for (let i = 0; i < 7; i++) blob(g, [{ x: cx - 18 + i * 6, y: 70 - (i % 2) * 4, rx: 5, ry: 5, h: 4 }], [[P.ink, P.blood, P.red, P.pink, P.white], RAMP.sea, RAMP.leaf, RAMP.gold][i % 4]);
    const clx = cx + Math.sin(t) * 14; line(g, clx, 32, clx, 44, P.s3); line(g, clx - 4, 48, clx, 44, P.s3); line(g, clx + 4, 48, clx, 44, P.s3);
    g.globalAlpha = 0.18; rect(g, cx - 24, 32, 12, 44, P.white); g.globalAlpha = 1;
    rect(g, cx - 28, 76, 56, 28, P.blood); rect(g, cx - 6, 82, 12, 8, P.ink);
    rect(g, 0, 104, PW, 36, '#1c1428'); for (let x = 0; x < PW; x += 16) for (let y = 104; y < PH; y += 8) rect(g, x + ((y / 8) % 2) * 8, y, 8, 8, '#241a34');
    text(g, 'ARCADE', 50, 10, (t * 3 | 0) % 2 ? P.cyan : P.ice, { align: 'center', shadow: P.teal });
  },

  // A letter on the pillow. o.fuse lights it; o.open unfolds it.
  letter(g, t, o) {
    sky(g, 0, PH, [P.ink, P.deep, P.navy]);
    g.globalAlpha = 0.16; ellipse(g, 120, 70, 110, 70, P.amber); g.globalAlpha = 1;
    rect(g, 0, 100, PW, 40, P.s1); rect(g, 0, 100, PW, 2, P.s3);
    if (o.open) {
      poly(g, [[60, 10], [182, 14], [178, 132], [56, 128]], P.cream);
      for (let i = 0; i < 9; i++) { const y = 26 + i * 10; for (let x = 70; x < 166 - (i === 8 ? 50 : 0); x++) if (Math.sin(x * 0.9 + i * 3) > -0.6) px(g, x, y + Math.sin(x * 0.4 + i) * 1.5, P.navy); }
      text(g, '- W', 150, 116, P.magenta);
      return;
    }
    const bob = Math.round(Math.sin(t * 2));
    poly(g, [[66, 50 + bob], [174, 46 + bob], [178, 112 + bob], [62, 116 + bob]], P.cream);
    poly(g, [[66, 50 + bob], [174, 46 + bob], [120, 84 + bob]], P.s4);
    line(g, 66, 50 + bob, 120, 84 + bob, P.s3); line(g, 174, 46 + bob, 120, 84 + bob, P.s3);
    blob(g, [{ x: 116, y: 82 + bob, rx: 5, ry: 5, h: 4 }, { x: 124, y: 82 + bob, rx: 5, ry: 5, h: 4 }, { x: 120, y: 87 + bob, rx: 4, ry: 5, h: 3 }], RAMP.red);
    text(g, 'FOR J.', 92, 100 + bob, P.navy);
    if (o.fuse) {
      for (let i = 0; i < 14; i++) px(g, 176 + i, 46 + bob - i * 0.8 + Math.sin(i) * 1.5, P.s2);
      const sx = 190, sy = 35 + bob;
      for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28, d = Math.random() * 6; px(g, sx + Math.cos(a) * d, sy + Math.sin(a) * d, [P.amber, P.white, P.orange][i % 3]); }
    }
  },

  // September: one big tree at the edge of town, the last leaves letting go. o.rain.
  tree(g, t, o) {
    sky(g, 0, 100, o.rain ? [P.ink, P.deep, P.navy, P.s1] : [P.navy, P.indigo, P.violet, P.magenta, P.orange, P.amber]);
    drawStrip(g, houses(91, 26, o.rain ? '#141420' : '#2a1a30', P.amber, { dark: 0.6 }), 0, 74);
    rect(g, 0, 100, PW, 40, o.rain ? '#1a2418' : '#3a3018'); for (let x = 0; x < PW; x += 3) px(g, x, 100 + (x * 5 % 3), o.rain ? P.forest : P.brown2);
    // Trunk and canopy.
    // Trunk with spreading branches.
    poly(g, [[106, 106], [130, 106], [124, 58], [114, 58]], P.brown0); rect(g, 116, 62, 2, 40, P.brown1);
    for (const [x0, y0, x1, y1] of [[118, 66, 84, 38], [120, 62, 158, 34], [118, 60, 112, 22], [121, 70, 172, 56], [117, 72, 70, 58]]) { line(g, x0, y0, x1, y1, P.brown0); line(g, x0 + 1, y0, x1 + 1, y1, P.brown0); }
    // Canopy: a crowd of small leaf clumps with sky between them, never one round dome.
    const leaves = o.rain ? [P.ink, P.brown0, P.brown1, P.brown2, P.brown2] : ['#3a0a10', P.blood, P.red, P.orange, P.amber];
    const cr = rng(23), clumps = [];
    for (let i = 0; i < 24; i++) { const a = cr() * 6.28, d = Math.sqrt(cr()); clumps.push({ x: 120 + Math.cos(a) * d * 48, y: 40 + Math.sin(a) * d * 22 - (1 - d) * 6, rx: 8 + cr() * 7, ry: 6 + cr() * 5, h: 6 }); }
    blob(g, clumps, leaves, { clip: (x, y) => ((x * 7 + y * 13) % 11) > 0 || y > 54 });
    for (let i = 0; i < 70; i++) { const c = clumps[i % clumps.length], a = cr() * 6.28; px(g, c.x + Math.cos(a) * (c.rx + 1), c.y + Math.sin(a) * (c.ry + 1), leaves[1 + (i % 3)]); }
    // A swing.
    const sw = Math.sin(t * 1.3) * 3;
    line(g, 140, 46, 140 + sw, 86, P.s3); line(g, 152, 46, 152 + sw, 86, P.s3); rect(g, 138 + sw, 86, 16, 2, P.brown2);
    // Leaves falling.
    const r = rng(19);
    for (let i = 0; i < 18; i++) {
      const x = 80 + r() * 90 + Math.sin(t * 1.5 + i) * 10, y = (40 + r() * 100 + t * (8 + r() * 6)) % 110 + 30;
      px(g, x, y, [P.red, P.orange, P.amber][i % 3]); px(g, x + 1, y, [P.blood, P.red, P.orange][i % 3]);
    }
    if (o.rain) for (let i = 0; i < 60; i++) { const x = (r() * PW + t * 30) % PW, y = (r() * PH + t * 160) % PH; line(g, x, y, x - 2, y + 5, P.s3); }
  },

  // A polaroid on the wall: her, grinning. o.fade lets it go.
  photo(g, t, o) {
    rect(g, 0, 0, PW, PH, '#17192b');
    for (let x = 0; x < PW; x += 10) rect(g, x, 0, 1, PH, '#1c1f33');
    rect(g, 70, 10, 100, 118, P.cream); rect(g, 78, 18, 84, 84, P.navy);
    const b = bust(CAST.whats, false);
    g.drawImage(b, 8, 4, 80, 80, 80, 20, 80, 80);
    if (o.fade) { g.globalAlpha = Math.min(0.85, 0.3 + t * 0.06); ditherRect(g, 78, 18, 84, 84, P.cream, 0.5); g.globalAlpha = 1; }
    rect(g, 70, 102, 100, 26, P.cream);
    ellipse(g, 120, 12, 3, 3, P.red); px(g, 119, 11, P.pink);
  },
};

let scratchC = null;
function scratchCanvas(w, h) {
  if (!scratchC || scratchC[0].width !== w || scratchC[0].height !== h) scratchC = canvas(w, h);
  scratchC[1].clearRect(0, 0, w, h);
  return scratchC;
}

// ----------------------------------------------------------------- player
// script: { card | track, title, song, shots: [{ bg, o, who, side, eyes, speaker, col, lines: [], fx }] }
export function cineScene(script, onDone) {
  const [pic, pg] = canvas(PW, PH);
  let shot = 0, line = 0, typed = 0, tShot = 0, tAll = 0, blipT = 0, flash = 0, card = (script.track || script.card) ? 2.4 : 0, done = false;
  const pages = () => script.shots[shot].lines || [];
  const startShot = () => { tShot = 0; line = 0; typed = 0; const fx = script.shots[shot].fx; if (fx === 'flash' || fx === 'shake') { flash = 1; A.sfx(fx === 'shake' ? 'boom' : 'whoosh'); } };
  const finish = () => { if (done) return; done = true; onDone(); };
  const cur = () => script.shots[shot];

  return {
    enter() {
      if (script.song) {
        const info = A.songInfo();
        if (!info || info.id !== script.song) A.playSong(getSong(script.song));
      }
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
      // Picture.
      pg.save();
      const sh = s.fx === 'shake' && tShot < 0.6 ? Math.round(Math.sin(tShot * 80) * 3 * (1 - tShot / 0.6)) : 0;
      pg.translate(sh, 0);
      const bg = PAINT[s.bg || 'grad'] || PAINT.grad;
      if (s.eyes) {
        PAINT.grad(pg, tAll, { cols: s.o?.cols || [P.ink, P.deep, P.ink], stars: false });
        const b = bust(CAST[s.who] || s.who, talking && (tAll * 8 | 0) % 2 === 0);
        pg.imageSmoothingEnabled = false;
        pg.drawImage(b, 24, 30, 48, 28, 0, 0, PW, PH);
        // Letterbox the eyes.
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
      frame(g, PX, PY, PW, PH, P.s2, P.ink);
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
      text(g, 'START: SKIP', 12, 214, P.s0);
    },
  };
}

// Title card for a skit: track number and name, slid in.
export function drawCard(g, script, t) {
  rect(g, 0, 0, W, H, P.ink);
  const k = Math.min(1, t * 2.5);
  for (let i = 0; i < 14; i++) { const y = 40 + i * 10; g.globalAlpha = 0.25; rect(g, 0, y, W * k, 1, i % 2 ? P.violet : P.navy); g.globalAlpha = 1; }
  const x = -200 + 220 * Math.min(1, t * 3);
  text(g, script.card || 'TRACK ' + String(script.track).padStart(2, '0'), x, 76, P.amber, { scale: 2, shadow: P.blood });
  const ln = wrap(script.title, 220);
  ln.forEach((l, i) => text(g, l, W - x - 4, 102 + i * 12, P.cream, { align: 'right', shadow: P.navy }));
  rect(g, 20, 96, (W - 40) * k, 1, P.amber);
}

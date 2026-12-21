// Field tiles: 16x16, painted in code and baked into one canvas per map. Painters get the
// neighbours, so roofs get ridges, fences join up and roads get kerbs (autotiling, the cheap way).
// TILES[name] = { solid, paint(g, x, y, c) } where c = { nb(dx, dy) -> tile name, r: seeded 0..1,
// R(): seeded random }. over(g, x, y, c) paints into the layer drawn above sprites (tree tops).
// glow: [radius, colour] marks a light source for night maps.
import { P, rect, px, line, ellipse, ring, poly, mix, dith, rampAt } from './gfx.js';
import { text } from './font.js';

const T = 16;
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
// Dithered fill between two colours by a 0..1 level.
function dfill(g, x, y, w, h, a, b, k) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { g.fillStyle = dith(x + i, y + j, k) ? b : a; g.fillRect(x + i, y + j, 1, 1); } }
// Speckle: n seeded dots.
function speck(g, x, y, c, n, cols) { for (let i = 0; i < n; i++) { const a = c.R(), b = c.R(); g.fillStyle = cols[(c.R() * cols.length) | 0]; g.fillRect(x + ((a * 16) | 0), y + ((b * 16) | 0), 1, 1); } }

function grass(g, x, y, c, dark = false) {
  R(g, x, y, T, T, dark ? P.grass0 : P.grass1);
  speck(g, x, y, c, 14, dark ? [P.grass1, '#244e22'] : [P.grass2, P.grass2, '#24542a']);
  for (let i = 0; i < 3; i++) { const gx = x + ((c.R() * 14) | 0), gy = y + ((c.R() * 13) | 0); px(g, gx, gy, dark ? P.grass1 : P.grass3); px(g, gx + 1, gy + 1, dark ? P.grass1 : P.grass2); }
}
function concrete(g, x, y, c, base = P.con2, seam = P.con1, hi = P.con3) {
  R(g, x, y, T, T, base);
  speck(g, x, y, c, 10, [seam, hi]);
  R(g, x, y + 15, T, 1, seam); R(g, x + 15, y, 1, T, seam);
}
function asphalt(g, x, y, c) {
  R(g, x, y, T, T, P.asph1);
  speck(g, x, y, c, 18, [P.asph0, P.asph2, P.asph2]);
}
const isRoad = n => n === 'road' || n === 'dashH' || n === 'dashV' || n === 'cross' || n === 'crossV' || n === 'park' || n === 'parkLine';
function kerbs(g, x, y, c) {
  // Kerb lines where the road meets anything else.
  if (!isRoad(c.nb(0, -1))) { R(g, x, y, T, 2, P.con1); R(g, x, y, T, 1, P.con3); }
  if (!isRoad(c.nb(0, 1))) { R(g, x, y + 14, T, 2, P.con1); R(g, x, y + 15, T, 1, P.con0); }
  if (!isRoad(c.nb(-1, 0))) R(g, x, y, 2, T, P.con1);
  if (!isRoad(c.nb(1, 0))) R(g, x + 14, y, 2, T, P.con1);
}
function brick(g, x, y, c, col = '#7a3428', mortar = '#4a1e18', hi = '#9a4a38') {
  R(g, x, y, T, T, col);
  for (let row = 0; row < 4; row++) {
    R(g, x, y + row * 4 + 3, T, 1, mortar);
    const off = row % 2 ? 4 : 0;
    for (let bx = off; bx < 16; bx += 8) R(g, x + bx, y + row * 4, 1, 3, mortar);
    if (c.R() < 0.5) R(g, x + ((c.R() * 12) | 0), y + row * 4, 3, 1, hi);
  }
}
function wallTop(g, x, y, c, col = '#2a1e1a', edge = '#4e3a30') {
  R(g, x, y, T, T, col);
  if (c.nb(0, 1) !== c.self && c.nb(0, 1) !== 'wallTop') R(g, x, y + 15, T, 1, edge);
  if (c.nb(0, -1) !== 'wallTop' && c.nb(0, -1) !== c.self) R(g, x, y, T, 1, '#5a463a');
}
function wallpaper(g, x, y, c, a = '#5a4a6a', b = '#4e3e5e') {
  R(g, x, y, T, T, a);
  for (let i = 0; i < 16; i += 4) R(g, x + i, y, 2, 12, b);
  R(g, x, y + 12, T, 4, '#3a2418'); R(g, x, y + 12, T, 1, '#6a4a30');
}
function wood(g, x, y, c) {
  R(g, x, y, T, T, '#8a5a34');
  for (let j = 0; j < 4; j++) { R(g, x, y + j * 4 + 3, T, 1, '#6a4224'); const off = ((c.r * 7 + j * 5) % 3) * 5; R(g, x + off, y + j * 4, 1, 3, '#6a4224'); R(g, x + ((off + 8) % 16), y + j * 4 + 1, 4, 1, '#a0703f'); }
}
function carpet(g, x, y, c, a, b) { R(g, x, y, T, T, a); dfill(g, x, y, T, T, a, b, 0.25); }

export const TILES = {
  // ---------------------------------------------------------- outdoors, suburb
  grass: { paint: grass },
  flowers: { paint(g, x, y, c) { grass(g, x, y, c); for (let i = 0; i < 4; i++) { const fx = x + 2 + ((c.R() * 11) | 0), fy = y + 2 + ((c.R() * 11) | 0), col = [P.amber, P.pink, P.white, P.red][(c.R() * 4) | 0]; px(g, fx, fy, col); px(g, fx + 1, fy, col); px(g, fx, fy + 1, col); px(g, fx + 1, fy + 1, mix(col, P.ink, 0.3)); } } },
  shade: { paint(g, x, y, c) { grass(g, x, y, c, true); } },
  tree: {
    solid: true,
    paint(g, x, y, c) { grass(g, x, y, c); ellipse(g, x + 8, y + 14, 7, 2, P.grass0); R(g, x + 6, y + 6, 4, 9, '#4e2c1c'); R(g, x + 6, y + 6, 1, 9, '#7a4a2c'); },
    over(g, x, y, c) {
      const cx = x + 8, cy = y - 2;
      ellipse(g, cx, cy + 1, 11, 10, '#14301a');
      ellipse(g, cx, cy, 10, 9, P.grass0); ellipse(g, cx - 2, cy - 2, 7, 6, P.grass1); ellipse(g, cx - 3, cy - 4, 4, 3, P.grass2);
      speck(g, x - 2, y - 11, c, 10, [P.grass2, P.grass3, P.grass0]);
    },
  },
  hedge: { solid: true, paint(g, x, y, c) { grass(g, x, y, c); R(g, x, y + 3, T, 12, P.grass0); R(g, x + 1, y + 2, 14, 10, P.grass1); speck(g, x, y + 2, c, 16, [P.grass2, P.grass0, P.grass3]); R(g, x, y + 14, T, 2, '#14301a'); } },
  fence: {
    solid: true,
    paint(g, x, y, c) {
      const under = c.nb(0, 1) === 'sidewalk' || c.nb(0, -1) === 'sidewalk' ? null : null; void under;
      grass(g, x, y, c);
      const h = c.nb(-1, 0) === 'fence' || c.nb(1, 0) === 'fence', v = c.nb(0, -1) === 'fence' || c.nb(0, 1) === 'fence';
      if (h || !v) { R(g, x, y + 5, T, 2, '#d8d0c0'); R(g, x, y + 10, T, 2, '#d8d0c0'); for (let i = 1; i < 16; i += 5) { R(g, x + i, y + 2, 3, 12, '#f0ead8'); R(g, x + i + 2, y + 2, 1, 12, '#b8b0a0'); px(g, x + i + 1, y + 1, '#f0ead8'); } R(g, x, y + 14, T, 1, P.grass0); }
      if (v) { R(g, x + 6, y, 4, T, '#f0ead8'); R(g, x + 9, y, 1, T, '#b8b0a0'); }
    },
  },
  sidewalk: { paint(g, x, y, c) { concrete(g, x, y, c); } },
  road: { paint(g, x, y, c) { asphalt(g, x, y, c); kerbs(g, x, y, c); } },
  dashH: { paint(g, x, y, c) { asphalt(g, x, y, c); R(g, x + 2, y + 7, 8, 2, '#e0c050'); kerbs(g, x, y, c); } },
  dashV: { paint(g, x, y, c) { asphalt(g, x, y, c); R(g, x + 7, y + 2, 2, 8, '#e0c050'); kerbs(g, x, y, c); } },
  cross: { paint(g, x, y, c) { asphalt(g, x, y, c); for (let i = 1; i < 16; i += 5) R(g, x + i, y + 1, 3, 14, '#e8e8e8'); } },
  crossV: { paint(g, x, y, c) { asphalt(g, x, y, c); for (let i = 1; i < 16; i += 5) R(g, x + 1, y + i, 14, 3, '#e8e8e8'); } },
  drive: { paint(g, x, y, c) { concrete(g, x, y, c, '#8a8890', '#6a6870', '#aaa8b0'); } },
  park: { paint(g, x, y, c) { asphalt(g, x, y, c); } },
  parkLine: { paint(g, x, y, c) { asphalt(g, x, y, c); R(g, x + 7, y, 2, 13, '#e8e8e8'); } },
  roof: {
    solid: true,
    paint(g, x, y, c) {
      const col = c.roofCol || ['#5a1e1e', '#7a2a24', '#9a3a2e'];
      R(g, x, y, T, T, col[1]);
      for (let j = 0; j < 4; j++) { R(g, x, y + j * 4 + 3, T, 1, col[0]); const off = j % 2 ? 2 : 6; for (let i = off; i < 16; i += 8) R(g, x + i, y + j * 4, 1, 3, col[0]); }
      if (c.nb(0, -1) !== 'roof') { R(g, x, y, T, 2, col[2]); R(g, x, y, T, 1, mix(col[2], P.white, 0.3)); }
      if (c.nb(-1, 0) !== 'roof') R(g, x, y, 1, T, col[0]);
      if (c.nb(1, 0) !== 'roof') R(g, x + 15, y, 1, T, col[0]);
      if (c.nb(0, 1) !== 'roof') { R(g, x, y + 13, T, 3, '#2a1210'); }
    },
  },
  siding: { solid: true, paint(g, x, y, c) { const col = c.wallCol || ['#c8c0a8', '#a8a088', '#e0d8c0']; R(g, x, y, T, T, col[0]); for (let j = 0; j < 16; j += 4) { R(g, x, y + j + 3, T, 1, col[1]); R(g, x, y + j, T, 1, col[2]); } R(g, x, y + 15, T, 1, '#3a3428'); } },
  window: {
    solid: true,
    paint(g, x, y, c) {
      TILES.siding.paint(g, x, y, c);
      R(g, x + 3, y + 3, 10, 9, '#2a2a3a'); R(g, x + 4, y + 4, 8, 7, c.lit ? '#ffd88a' : '#4a6a9a'); R(g, x + 7, y + 4, 1, 7, '#2a2a3a'); R(g, x + 4, y + 7, 8, 1, '#2a2a3a');
      R(g, x + 4, y + 4, 3, 1, c.lit ? '#fff0c0' : '#8ab0e0'); R(g, x + 2, y + 12, 12, 1, '#f0ead8');
    },
    glow: [14, '#ffd88a'],
  },
  door: {
    solid: true,
    paint(g, x, y, c) {
      TILES.siding.paint(g, x, y, c);
      R(g, x + 3, y + 1, 10, 15, '#3a2418'); R(g, x + 4, y + 2, 8, 14, c.doorCol || '#7a2a24'); R(g, x + 5, y + 3, 6, 5, mix(c.doorCol || '#7a2a24', P.white, 0.15)); R(g, x + 5, y + 9, 6, 5, mix(c.doorCol || '#7a2a24', P.white, 0.15)); px(g, x + 10, y + 9, P.gold2);
    },
  },
  mailbox: { solid: true, paint(g, x, y, c) { grass(g, x, y, c); R(g, x + 7, y + 7, 2, 8, '#4e2c1c'); R(g, x + 4, y + 3, 8, 5, '#3a4a6a'); R(g, x + 4, y + 3, 8, 1, '#5a6a8a'); R(g, x + 11, y + 1, 1, 4, P.red); R(g, x + 11, y + 1, 3, 2, P.red); } },
  lamp: {
    solid: true,
    paint(g, x, y, c) { (c.under === 'grass' ? grass : concrete)(g, x, y, c); ellipse(g, x + 8, y + 14, 4, 1, P.con0); R(g, x + 7, y + 1, 2, 14, '#3a3a44'); R(g, x + 7, y + 1, 1, 14, '#5a5a66'); R(g, x + 4, y, 8, 3, '#3a3a44'); R(g, x + 5, y + 2, 6, 1, P.sodium); },
    glow: [40, '#ffb04a'],
  },
  storeWall: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#d8d0c0'); R(g, x, y + 10, T, 6, '#2f8a4a'); R(g, x, y + 10, T, 1, '#5aba6a'); R(g, x, y + 13, T, 1, '#f08a34'); R(g, x, y + 15, T, 1, '#1a3a22'); } },
  storeGlass: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#d8d0c0'); R(g, x + 1, y + 2, 14, 13, '#2a3a4a'); R(g, x + 2, y + 3, 12, 11, '#9ac8e0'); R(g, x + 2, y + 3, 4, 1, P.white); speck(g, x + 2, y + 6, c, 10, [P.red, P.amber, P.lime, P.cyan]); R(g, x, y + 15, T, 1, '#1a3a22'); }, glow: [22, '#e8fff0'] },
  storeDoor: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#d8d0c0'); R(g, x + 2, y + 1, 12, 15, '#3a3a44'); R(g, x + 3, y + 2, 10, 14, '#bde0f0'); R(g, x + 7, y + 2, 1, 14, '#3a3a44'); R(g, x + 3, y + 2, 2, 6, P.white); }, glow: [26, '#e8fff0'] },
  storeRoof: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#5a5a64'); speck(g, x, y, c, 12, ['#4a4a54', '#6a6a74']); if (c.nb(0, 1) !== 'storeRoof') { R(g, x, y + 12, T, 4, '#e3202e'); R(g, x, y + 12, T, 1, '#ff6a5e'); } } },
  car: {
    solid: true,
    paint(g, x, y, c) {
      asphalt(g, x, y, c);
      const col = c.carCol || '#3a6ab0', left = c.nb(1, 0) === 'car';
      if (left) { R(g, x + 3, y + 3, 13, 11, col); R(g, x + 4, y + 2, 12, 1, col); R(g, x + 7, y + 4, 6, 9, '#1a2030'); R(g, x + 8, y + 5, 2, 7, '#5a7090'); R(g, x + 3, y + 1, 3, 2, '#1a1a1a'); R(g, x + 3, y + 14, 3, 2, '#1a1a1a'); R(g, x + 2, y + 4, 1, 2, P.amber); R(g, x + 2, y + 11, 1, 2, P.amber); }
      else { R(g, x, y + 3, 12, 11, col); R(g, x, y + 2, 11, 1, col); R(g, x + 3, y + 4, 4, 9, '#1a2030'); R(g, x + 9, y + 1, 3, 2, '#1a1a1a'); R(g, x + 9, y + 14, 3, 2, '#1a1a1a'); R(g, x + 12, y + 4, 1, 2, P.red); R(g, x + 12, y + 11, 1, 2, P.red); }
    },
  },
  busStop: { solid: true, paint(g, x, y, c) { concrete(g, x, y, c); R(g, x + 7, y + 2, 2, 13, '#3a3a44'); R(g, x + 3, y, 10, 7, '#2a5aa8'); R(g, x + 3, y, 10, 1, '#5a8ad8'); R(g, x + 5, y + 2, 6, 3, P.white); R(g, x + 6, y + 3, 4, 1, '#2a5aa8'); } },
  bench: { solid: true, paint(g, x, y, c) { concrete(g, x, y, c); R(g, x + 1, y + 6, 14, 3, '#7a4a2c'); R(g, x + 1, y + 2, 14, 2, '#7a4a2c'); R(g, x + 2, y + 9, 1, 5, '#3a3a44'); R(g, x + 13, y + 9, 1, 5, '#3a3a44'); } },
  dumpster: { solid: true, paint(g, x, y, c) { (c.under === 'alley' ? alley : asphalt)(g, x, y, c); R(g, x + 1, y + 4, 14, 11, '#2a5a3a'); R(g, x, y + 2, 16, 3, '#3a7a4a'); R(g, x + 1, y + 6, 14, 1, '#1a3a22'); R(g, x + 3, y + 8, 3, 5, '#1a3a22'); R(g, x + 10, y + 8, 3, 5, '#1a3a22'); } },

  // ---------------------------------------------------------- outdoors, city
  citywalk: { paint(g, x, y, c) { concrete(g, x, y, c, '#7a7880', '#5a5860', '#9a98a0'); if (c.R() < 0.15) { px(g, x + 4 + ((c.R() * 8) | 0), y + 5 + ((c.R() * 8) | 0), '#3a3840'); } } },
  alley: { paint: alley },
  brick: { solid: true, paint(g, x, y, c) { const col = c.brickCol || ['#7a3428', '#4a1e18', '#9a4a38']; brick(g, x, y, c, ...col); if (c.nb(0, 1) !== 'brick' && c.nb(0, 1) !== 'brickWin' && c.nb(0, 1) !== 'bdoor') R(g, x, y + 14, T, 2, '#2a1210'); } },
  brickWin: {
    solid: true,
    paint(g, x, y, c) {
      TILES.brick.paint(g, x, y, c);
      const lit = c.R() < (c.litChance ?? 0.55);
      R(g, x + 3, y + 2, 10, 10, '#2a1a14'); R(g, x + 4, y + 3, 8, 8, lit ? (c.R() < 0.5 ? '#ffd88a' : '#ffb04a') : '#1a2438');
      R(g, x + 4, y + 7, 8, 1, '#2a1a14'); R(g, x + 3, y + 12, 10, 1, '#c8b8a8');
      if (lit) { R(g, x + 4, y + 3, 2, 1, '#fff0c0'); c.lightHere = true; }
    },
  },
  bdoor: { solid: true, paint(g, x, y, c) { TILES.brick.paint(g, x, y, c); R(g, x + 2, y + 1, 12, 15, '#1a1210'); R(g, x + 3, y + 2, 10, 14, c.doorCol || '#2a3a5a'); R(g, x + 3, y + 2, 10, 2, '#5a6a8a'); px(g, x + 11, y + 9, P.gold2); } },
  flatRoof: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#3a3640'); speck(g, x, y, c, 14, ['#2e2a34', '#46424c']); if (c.nb(0, -1) !== 'flatRoof') R(g, x, y, T, 2, '#5a5660'); if (c.nb(0, 1) !== 'flatRoof') R(g, x, y + 14, T, 2, '#5a5660'); if (c.R() < 0.06) { R(g, x + 3, y + 3, 8, 6, '#5a5a66'); R(g, x + 3, y + 3, 8, 1, '#7a7a86'); } } },
  graffiti: {
    solid: true,
    paint(g, x, y, c) {
      TILES.brick.paint(g, x, y, c);
      const cols = [P.pink, P.lime, P.cyan, P.amber, P.red];
      const a = cols[(c.R() * 5) | 0], b = cols[(c.R() * 5) | 0];
      for (let i = 0; i < 3; i++) { const gx = x + 1 + ((c.R() * 8) | 0), gy = y + 3 + ((c.R() * 8) | 0); line(g, gx, gy, gx + 5 + ((c.R() * 4) | 0), gy + ((c.R() * 5) | 0) - 2, i % 2 ? a : b); }
      if (c.R() < 0.4) { ring(g, x + 8, y + 8, 4, a); line(g, x + 8, y + 4, x + 8, y + 12, a); }
    },
  },
  neon: {
    solid: true,
    paint(g, x, y, c) { TILES.brick.paint(g, x, y, c); R(g, x + 1, y + 3, 14, 9, '#1a0a14'); R(g, x + 2, y + 4, 12, 7, '#2a0a1e'); },
    glow: [30, '#ff5aa8'],
  },
  hydrant: { solid: true, paint(g, x, y, c) { TILES.citywalk.paint(g, x, y, c); R(g, x + 5, y + 5, 6, 9, P.red); R(g, x + 4, y + 4, 8, 2, '#ff6a5e'); R(g, x + 3, y + 8, 10, 2, P.blood); R(g, x + 6, y + 2, 4, 2, P.red); R(g, x + 5, y + 14, 6, 1, P.blood); } },
  newsbox: { solid: true, paint(g, x, y, c) { TILES.citywalk.paint(g, x, y, c); R(g, x + 3, y + 2, 10, 13, '#2a5aa8'); R(g, x + 4, y + 3, 8, 5, '#d8e0f0'); R(g, x + 5, y + 4, 6, 1, P.ink); R(g, x + 5, y + 6, 4, 1, P.s2); R(g, x + 3, y + 10, 10, 1, '#1a3a6a'); } },
  trash: { solid: true, paint(g, x, y, c) { alley(g, x, y, c); ellipse(g, x + 5, y + 10, 5, 5, '#1a1a22'); ellipse(g, x + 11, y + 11, 5, 4, '#24242e'); ellipse(g, x + 8, y + 6, 4, 4, '#2a2a36'); px(g, x + 4, y + 7, '#4a4a5a'); px(g, x + 10, y + 9, '#4a4a5a'); } },
  chain: { solid: true, paint(g, x, y, c) { alley(g, x, y, c); for (let i = -16; i < 16; i += 4) { line(g, x + i, y, x + i + 15, y + 15, '#6a6a76'); line(g, x + i + 15, y, x + i, y + 15, '#6a6a76'); } R(g, x, y, T, 1, '#8a8a96'); } },
  glass: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#2a3a5a'); R(g, x, y, 1, T, '#5a6a8a'); R(g, x, y, T, 1, '#5a6a8a'); for (let j = 2; j < 16; j += 5) R(g, x + 2, y + j, 12, 3, c.R() < 0.4 ? '#8aa8d0' : '#3a5a8a'); } },
  planter: { solid: true, paint(g, x, y, c) { TILES.citywalk.paint(g, x, y, c); R(g, x + 2, y + 9, 12, 6, '#5a5a66'); R(g, x + 2, y + 9, 12, 1, '#7a7a86'); }, over(g, x, y, c) { ellipse(g, x + 8, y + 3, 7, 7, '#14301a'); ellipse(g, x + 8, y + 2, 6, 6, P.grass0); ellipse(g, x + 6, y, 4, 3, P.grass1); } },
  puddle: { paint(g, x, y, c) { TILES.citywalk.paint(g, x, y, c); ellipse(g, x + 8, y + 9, 7, 4, '#3a4a6a'); ellipse(g, x + 7, y + 8, 4, 2, '#5a7090'); } },
  stationWall: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#8a8a9a'); R(g, x, y + 11, T, 5, '#5a5a6a'); R(g, x, y + 11, T, 1, '#aaaabb'); for (let i = 3; i < 16; i += 8) R(g, x + i, y + 2, 4, 7, '#3a4a6a'); } },

  // ---------------------------------------------------------- Dead Air: the station
  lino: { paint(g, x, y, c) { R(g, x, y, T, T, (c.r * 17 | 0) % 2 ? '#4c4a5a' : '#504e60'); speck(g, x, y, c, 7, ['#44424f', '#5c5a6c']); R(g, x, y + 15, T, 1, '#403e4c'); R(g, x + 15, y, 1, T, '#403e4c'); } },
  monitor: { solid: true, paint(g, x, y, c) { wallpaper(g, x, y, c, ...(c.paper || ['#2c4a54', '#264048'])); R(g, x + 1, y + 1, 14, 11, P.ink); R(g, x + 2, y + 2, 12, 9, '#1d5a5a'); speck(g, x + 1, y, c, 3, ['#5ab8a8']); for (let i = 0; i < 4; i++) R(g, x + 3 + i * 3, y + 9 - i, 2, 1 + i, '#7ae0c8'); }, glow: [24, '#7ae0c8'] },
  console: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); R(g, x, y + 2, T, 13, '#2a2a36'); R(g, x, y + 2, T, 3, '#5f5f6b'); for (let i = 0; i < 4; i++) { R(g, x + 2 + i * 4, y + 6, 2, 5, P.ink); R(g, x + 2 + i * 4, y + 6 + ((c.R() * 4) | 0), 2, 1, [P.red, P.amber, P.lime, P.cyan][i]); } } },
  dial: { solid: true, paint(g, x, y, c) { TILES.console.paint(g, x, y, c); ellipse(g, x + 8, y + 7, 7, 7, P.ink); ellipse(g, x + 8, y + 7, 6, 6, P.gold1); ellipse(g, x + 7, y + 6, 4, 4, P.gold2); R(g, x + 7, y + 1, 2, 6, P.white); }, glow: [30, '#ffc44d'] },
  camera: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); line(g, x + 8, y + 8, x + 2, y + 15, P.s1); line(g, x + 8, y + 8, x + 14, y + 15, P.s1); R(g, x + 7, y + 7, 2, 8, P.s2); R(g, x + 2, y + 1, 10, 7, P.ink); R(g, x + 3, y + 2, 8, 5, P.s2); R(g, x + 12, y + 3, 3, 4, P.s3); R(g, x + 4, y + 3, 1, 1, P.red); } },
  rack: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); R(g, x, y, T, 15, '#2b1710'); for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { R(g, x + 1 + i * 2 + (i > 2 ? 1 : 0), y + 1 + j * 5, 2, 4, ['#d2503c', '#e8e4dc', '#1d8f8a', '#5a4a8c', '#ffc44d'][(c.R() * 5) | 0]); } } },
  vending: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); R(g, x + 1, y - 0, 14, 15, '#8a2430'); R(g, x + 2, y + 1, 9, 10, '#f6ecd2'); for (let i = 0; i < 6; i++) R(g, x + 3 + (i % 3) * 3, y + 2 + (i / 3 | 0) * 5, 2, 3, [P.brown2, P.amber, P.lime][i % 3]); R(g, x + 12, y + 3, 2, 3, P.lime); R(g, x + 3, y + 12, 8, 2, P.ink); }, glow: [26, '#f6ecd2'] },
  sofa: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); const L = c.nb(-1, 0) !== 'sofa'; R(g, x, y + 2, T, 12, '#6a7a3a'); R(g, x, y + 7, T, 6, '#8a9a4a'); R(g, x, y + 13, T, 2, P.ink); if (L) R(g, x, y + 3, 3, 11, '#56642e'); else R(g, x + 13, y + 3, 3, 11, '#56642e'); } },
  desk2: { solid: true, paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); R(g, x + 1, y + 4, 14, 10, '#7a5a3a'); R(g, x + 1, y + 4, 14, 3, '#a07a50'); R(g, x + 4, y + 2, 5, 4, P.cream); R(g, x + 10, y + 3, 3, 3, P.s1); } },
  backdoor: { paint(g, x, y, c) { TILES.lino.paint(g, x, y, c); R(g, x + 1, y + 3, 14, 12, '#1d5a5a'); R(g, x + 2, y + 4, 12, 10, '#2f8a88'); for (let i = 0; i < 3; i++) R(g, x + 4 + i, y + 6 + i * 2, 8 - i * 2, 1, P.cream); } },
  // A square of loose signal you can step through, back to the station.
  portal: { paint(g, x, y, c) { R(g, x, y, T, T, P.ink); for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) R(g, x + i * 2, y + j * 2, 2, 2, [P.s1, P.s2, P.s3, P.s4, P.ink][(c.R() * 5) | 0]); }, glow: [26, '#bdeaf4'] },
  // ---------------------------------------------------------- the kitchen channel
  check: { paint(g, x, y, c) { const px0 = (x / 16 + y / 16) % 2; R(g, x, y, T, T, px0 ? '#e8dcc0' : '#c8705a'); R(g, x, y, T, 1, px0 ? '#f8f0dc' : '#dc8a72'); R(g, x, y + 15, T, 1, px0 ? '#c8bc9c' : '#a05442'); } },
  steel: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, P.s2); R(g, x, y, T, 9, P.s3); R(g, x, y, T, 1, P.white); R(g, x, y + 9, T, 1, P.ink); R(g, x + 3, y + 12, 10, 1, P.s4); if (c.R() < 0.35) { ellipse(g, x + 8, y + 4, 4, 3, P.cream); ellipse(g, x + 8, y + 4, 2, 1, [P.red, P.lime, P.amber][(c.R() * 3) | 0]); } } },
  stove: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#f0ece4'); R(g, x, y, T, 7, '#2a2a32'); ellipse(g, x + 4, y + 3, 3, 2, P.red); ellipse(g, x + 12, y + 3, 3, 2, P.orange); R(g, x + 2, y + 9, 12, 6, P.ink); R(g, x + 3, y + 10, 10, 4, '#c86020'); R(g, x + 3, y + 8, 10, 1, P.s3); }, glow: [22, '#ff9a4a'] },
  pot: { solid: true, paint(g, x, y, c) { TILES.check.paint(g, x, y, c); ellipse(g, x + 8, y + 9, 7, 6, P.ink); ellipse(g, x + 8, y + 9, 6, 5, '#3a6a9a'); ellipse(g, x + 8, y + 5, 6, 3, P.s4); ellipse(g, x + 8, y + 5, 5, 2, '#d0902c'); } },
  butter: { solid: true, paint(g, x, y, c) { TILES.check.paint(g, x, y, c); R(g, x + 1, y + 3, 14, 11, '#c8a030'); R(g, x + 1, y + 2, 14, 7, '#ffe48a'); R(g, x + 1, y + 2, 14, 1, P.white); R(g, x, y + 13, T, 2, P.s4); } },
  // ---------------------------------------------------------- the weather channel: a map you walk on
  sea: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#3c78b0'); for (let i = 0; i < 3; i++) { const a = (c.R() * 11) | 0, b = (c.R() * 14) | 0; R(g, x + a, y + b, 4, 1, '#6aa4d0'); } for (const [dx, dy, a, b, w, h] of [[0, -1, 0, 0, 16, 2], [0, 1, 0, 14, 16, 2], [-1, 0, 0, 0, 2, 16], [1, 0, 14, 0, 2, 16]]) { const n = c.nb(dx, dy); if (n !== 'sea' && n !== 'void') R(g, x + a, y + b, w, h, '#a8d8e0'); } } },
  land: { paint(g, x, y, c) { const e = (x / 16 + y / 16) % 2; R(g, x, y, T, T, e ? '#74b878' : '#6cb070'); for (let i = 0; i < 16; i++) { const yy = Math.round(8 + Math.sin((x + i) / 21 + (y / 16 | 0) * 0.9) * 5); if ((y / 16 | 0) % 3 === 0 && i % 3 !== 2) px(g, x + i, y + yy, '#d8e8b0'); } } },
  sunny: { solid: true, paint(g, x, y, c) { TILES.land.paint(g, x, y, c); for (let i = 0; i < 8; i++) { const a = i * 0.785; line(g, x + 8 + Math.cos(a) * 5, y + 8 + Math.sin(a) * 5, x + 8 + Math.cos(a) * 7, y + 8 + Math.sin(a) * 7, P.orange); } ellipse(g, x + 8, y + 8, 5, 5, P.ink); ellipse(g, x + 8, y + 8, 4, 4, P.amber); } },
  cloudy: { solid: true, paint(g, x, y, c) { TILES.land.paint(g, x, y, c); ellipse(g, x + 5, y + 8, 5, 4, P.ink); ellipse(g, x + 10, y + 7, 6, 5, P.ink); ellipse(g, x + 5, y + 8, 4, 3, P.s4); ellipse(g, x + 10, y + 7, 5, 4, P.white); for (let i = 0; i < 3; i++) R(g, x + 3 + i * 4, y + 13, 1, 2, '#2a5ad0'); } },
  pin: { solid: true, paint(g, x, y, c) { TILES.land.paint(g, x, y, c); R(g, x + 7, y + 7, 2, 8, P.s3); ellipse(g, x + 8, y + 5, 4, 4, P.ink); ellipse(g, x + 8, y + 5, 3, 3, P.red); px(g, x + 7, y + 4, P.white); } },
  // ---------------------------------------------------------- the shopping channel
  parquet: { paint(g, x, y, c) { const e = (x / 16 + y / 16) % 2; R(g, x, y, T, T, e ? '#d0b8d0' : '#c4a8c8'); R(g, x, y, T, 1, '#e4d4e4'); R(g, x + 15, y, 1, T, '#a88cb0'); R(g, x, y + 15, T, 1, '#a88cb0'); } },
  goods: { solid: true, paint(g, x, y, c) { TILES.parquet.paint(g, x, y, c); R(g, x, y + 1, T, 14, '#5a3a7a'); for (let j = 0; j < 2; j++) { R(g, x + 1, y + 2 + j * 6, 14, 5, '#f4e4f0'); for (let i = 0; i < 3; i++) R(g, x + 2 + i * 5, y + 3 + j * 6, 3, 4, [P.red, P.amber, P.cyan, P.lime, P.magenta][(c.R() * 5) | 0]); } } },
  plinth: { solid: true, paint(g, x, y, c) { TILES.parquet.paint(g, x, y, c); ellipse(g, x + 8, y + 12, 7, 3, P.ink); R(g, x + 2, y + 7, 12, 5, P.gold2); ellipse(g, x + 8, y + 7, 6, 2, P.gold3); R(g, x + 5, y + 1, 6, 6, P.white); R(g, x + 6, y + 2, 4, 3, P.magenta); }, glow: [20, '#ffe9a0'] },
  signage: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#3a2a5a'); R(g, x, y + 3, T, 9, P.ink); for (let i = 1; i < 16; i += 4) { R(g, x + i, y + 4, 2, 1, P.amber); R(g, x + i, y + 10, 2, 1, P.magenta); } }, glow: [20, '#ff8fb0'] },
  // ---------------------------------------------------------- channel zero
  bars: { paint(g, x, y, c) { R(g, x, y, T, T, ['#4a4a4a', '#4a4714', '#144444', '#143f18', '#441440', '#481814', '#161a48'][(x / 16) % 7]); R(g, x, y + 15, T, 1, P.ink); } },
  snow: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, P.ink); for (let i = 0; i < 40; i++) R(g, x + ((c.R() * 8) | 0) * 2, y + ((c.R() * 16) | 0), 2, 1, [P.s0, P.s1, P.s2][(c.R() * 3) | 0]); } },

  void: { solid: true, paint(g, x, y) { R(g, x, y, T, T, P.ink); } },

  // ---------------------------------------------------------- indoors
  floor: { paint: wood },
  rug: { paint(g, x, y, c) { carpet(g, x, y, c, '#5a2a3a', '#6a3448'); if (c.nb(0, -1) !== 'rug') R(g, x, y, T, 1, '#a8703f'); if (c.nb(0, 1) !== 'rug') R(g, x, y + 15, T, 1, '#a8703f'); if (c.nb(-1, 0) !== 'rug') R(g, x, y, 1, T, '#a8703f'); if (c.nb(1, 0) !== 'rug') R(g, x + 15, y, 1, T, '#a8703f'); } },
  mat: { paint(g, x, y, c) { carpet(g, x, y, c, '#2a3a5a', '#344668'); } },
  tile: { paint(g, x, y, c) { R(g, x, y, T, T, '#d8d0c0'); R(g, x, y, 8, 8, '#e8e0d0'); R(g, x + 8, y + 8, 8, 8, '#e8e0d0'); R(g, x, y + 15, T, 1, '#b8b0a0'); R(g, x + 15, y, 1, T, '#b8b0a0'); } },
  wallTop: { solid: true, paint(g, x, y, c) { R(g, x, y, T, T, '#1e1416'); if (c.nb(0, 1) !== 'wallTop' && c.nb(0, 1) !== 'void') R(g, x, y + 14, T, 2, '#3a2a26'); } },
  wallFace: { solid: true, paint(g, x, y, c) { wallpaper(g, x, y, c, ...(c.paper || ['#5a4a6a', '#4e3e5e'])); } },
  poster: { solid: true, paint(g, x, y, c) { wallpaper(g, x, y, c, ...(c.paper || ['#5a4a6a', '#4e3e5e'])); R(g, x + 3, y + 1, 10, 10, P.ink); R(g, x + 4, y + 2, 8, 8, c.R() < 0.5 ? P.red : '#f0e8d0'); R(g, x + 5, y + 4, 6, 1, P.ink); R(g, x + 6, y + 6, 4, 3, P.ink); } },
  wallWin: { solid: true, paint(g, x, y, c) { wallpaper(g, x, y, c, ...(c.paper || ['#5a4a6a', '#4e3e5e'])); R(g, x + 2, y + 1, 12, 10, '#3a2418'); R(g, x + 3, y + 2, 10, 8, c.night ? '#141e3a' : '#7ab0e0'); R(g, x + 8, y + 2, 1, 8, '#3a2418'); if (c.night) { px(g, x + 5, y + 4, P.s4); px(g, x + 11, y + 6, P.s3); } } },
  bed: { solid: true, paint(g, x, y, c) { wood(g, x, y, c); const top = c.nb(0, -1) !== 'bed'; R(g, x + 1, y, 14, T, '#3a2418'); R(g, x + 2, y + (top ? 1 : 0), 12, top ? 15 : 14, '#2a2a5a'); if (top) { R(g, x + 3, y + 2, 10, 5, '#e8e4dc'); R(g, x + 3, y + 6, 10, 1, '#b8b4ac'); } else R(g, x + 2, y + 10, 12, 1, '#1a1a40'); dfill(g, x + 2, y + (top ? 8 : 0), 12, top ? 8 : 10, '#2a2a5a', '#3a3a6a', 0.2); } },
  desk: { solid: true, paint(g, x, y, c) { wood(g, x, y, c); R(g, x + 1, y + 3, 14, 11, '#5a3420'); R(g, x + 1, y + 3, 14, 2, '#7a4a2c'); R(g, x + 3, y + 5, 8, 5, '#2a2a32'); R(g, x + 4, y + 6, 2, 3, '#5a5a6a'); R(g, x + 8, y + 6, 2, 3, '#5a5a6a'); px(g, x + 12, y + 6, P.red); } },
  shelf: { solid: true, paint(g, x, y, c) { wood(g, x, y, c); R(g, x + 1, y, 14, 15, '#4e2c1c'); for (let j = 0; j < 3; j++) { R(g, x + 2, y + 1 + j * 5, 12, 4, '#2b1710'); for (let i = 0; i < 5; i++) R(g, x + 2 + i * 2 + ((c.R() * 2) | 0), y + 1 + j * 5, 2, 4, [P.red, P.amber, P.s3, '#2a5aa8', P.green][(c.R() * 5) | 0]); } } },
  tv: { solid: true, paint(g, x, y, c) { wood(g, x, y, c); R(g, x + 1, y + 10, 14, 6, '#3a2418'); R(g, x + 2, y + 1, 12, 10, '#4e2c1c'); R(g, x + 3, y + 2, 8, 7, '#0c1430'); R(g, x + 12, y + 3, 1, 1, P.s3); R(g, x + 12, y + 6, 1, 1, P.s3); line(g, x + 7, y + 1, x + 4, y - 3, P.s3); line(g, x + 8, y + 1, x + 11, y - 3, P.s3); }, glow: [36, '#5ad2ff'] },
  // A couch seen from behind the coffee table: seat up top, back along the bottom, arms at the ends.
  couch: {
    solid: true,
    paint(g, x, y, c) {
      (c.nb(0, -1) === 'rug' ? TILES.rug.paint : wood)(g, x, y, c);
      const L = c.nb(-1, 0) !== 'couch', Rt = c.nb(1, 0) !== 'couch';
      R(g, x, y + 3, T, 12, '#5a3a2a'); R(g, x, y + 4, T, 6, '#7a5642'); R(g, x, y + 10, T, 5, '#4a2e20'); R(g, x, y + 10, T, 1, '#6a4632');
      if (!L) R(g, x, y + 4, 1, 6, '#5a3a2a');
      if (L) { R(g, x, y + 1, 4, 14, '#5a3a2a'); R(g, x, y + 1, 4, 1, '#7a5642'); }
      if (Rt) { R(g, x + 12, y + 1, 4, 14, '#5a3a2a'); R(g, x + 12, y + 1, 4, 1, '#7a5642'); }
    },
  },
  // A fire-escape ladder bolted to a brick wall.
  ladder: { solid: true, paint(g, x, y, c) { TILES.brick.paint(g, x, y, c); R(g, x + 3, y, 2, T, '#3a3a44'); R(g, x + 11, y, 2, T, '#3a3a44'); for (let j = 1; j < 16; j += 4) R(g, x + 3, y + j, 10, 1, '#5a5a66'); } },
  // A cafe awning over a shop window.
  shop: { solid: true, paint(g, x, y, c) { TILES.brick.paint(g, x, y, c); R(g, x + 1, y + 5, 14, 10, '#2a1a14'); R(g, x + 2, y + 6, 12, 8, '#ffd88a'); R(g, x + 2, y + 6, 3, 1, '#fff0c0'); for (let i = 0; i < 16; i += 4) { R(g, x + i, y, 2, 4, c.awn || P.red); R(g, x + i + 2, y, 2, 4, P.cream); } }, glow: [22, '#ffd88a'] },
  table: { solid: true, paint(g, x, y, c) { TILES.rug.paint(g, x, y, c); R(g, x + 1, y + 3, 14, 9, '#4e2c1c'); R(g, x + 1, y + 3, 14, 2, '#7a4a2c'); R(g, x + 4, y + 6, 4, 2, P.s1); R(g, x + 10, y + 5, 2, 3, P.red); } },
  counter: { solid: true, paint(g, x, y, c) { TILES.tile.paint(g, x, y, c); R(g, x, y + 2, T, 13, '#8a7a6a'); R(g, x, y + 2, T, 3, '#c8c0b0'); R(g, x + 3, y + 7, 10, 6, '#6a5a4a'); px(g, x + 8, y + 10, P.gold2); } },
  fridge: { solid: true, paint(g, x, y, c) { TILES.tile.paint(g, x, y, c); R(g, x + 1, y, 14, 15, '#e8e8ec'); R(g, x + 1, y + 5, 14, 1, '#a8a8b0'); R(g, x + 12, y + 2, 1, 2, '#8a8a90'); R(g, x + 12, y + 7, 1, 4, '#8a8a90'); R(g, x + 3, y + 8, 3, 3, P.amber); R(g, x + 7, y + 9, 3, 2, P.red); } },
  plant: { solid: true, paint(g, x, y, c) { wood(g, x, y, c); R(g, x + 5, y + 10, 6, 5, '#a8703f'); ellipse(g, x + 8, y + 7, 6, 5, P.grass1); ellipse(g, x + 7, y + 5, 3, 3, P.grass2); } },
  exitMat: { paint(g, x, y, c) { wood(g, x, y, c); R(g, x + 2, y + 6, 12, 8, '#7a2a24'); R(g, x + 3, y + 7, 10, 6, '#9a3a2e'); } },
};

function alley(g, x, y, c) { R(g, x, y, T, T, '#1e1c24'); speck(g, x, y, c, 16, ['#16141a', '#2a2830', '#24222a']); if (c.R() < 0.08) ellipse(g, x + 8, y + 9, 5, 2, '#2a3448'); }

// Paint a whole map. Returns { base, over, lights: [{x, y, r, col}] }.
export function bakeMap(map, opt = {}) {
  const w = map.rows[0].length, h = map.rows.length;
  const base = document.createElement('canvas'); base.width = w * T; base.height = h * T;
  const over = document.createElement('canvas'); over.width = w * T; over.height = h * T;
  const g = base.getContext('2d'), go = over.getContext('2d');
  g.imageSmoothingEnabled = false; go.imageSmoothingEnabled = false;
  const nameAt = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return 'void'; return map.legend[map.rows[y][x]] || 'void'; };
  const lights = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const n = nameAt(x, y), tile = TILES[n];
    if (!tile) continue;
    let seed = (x * 73856093 ^ y * 19349663 ^ (map.seed || 7)) >>> 0;
    const R2 = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
    const c = Object.assign({ self: n, nb: (dx, dy) => nameAt(x + dx, y + dy), R: R2, r: ((x * 7 + y * 13) % 17) / 17 }, map.style || {}, opt, (map.styleAt && map.styleAt(x, y)) || {});
    tile.paint(g, x * T, y * T, c);
    if (tile.over) tile.over(go, x * T, y * T, c);
    if (tile.glow && (n !== 'brickWin' || c.lightHere)) lights.push({ x: x * T + 8, y: y * T + (n === 'lamp' ? 2 : 8), r: tile.glow[0], col: tile.glow[1] });
    if (n === 'brickWin' && c.lightHere) lights.push({ x: x * T + 8, y: y * T + 8, r: 12, col: '#ffd88a' });
  }
  if (map.signs) for (const s of map.signs) text(g, s.text, s.x, s.y, s.col || P.white, { shadow: s.shadow || P.ink, align: s.align || 'center' });
  if (map.decor) map.decor(g, go);
  return { base, over, lights, w, h, nameAt };
}
export function solidAt(map, x, y) {
  const w = map.rows[0].length, h = map.rows.length;
  if (x < 0 || y < 0 || x >= w || y >= h) return true;
  const t = TILES[map.legend[map.rows[y][x]]];
  return !t || !!t.solid;
}

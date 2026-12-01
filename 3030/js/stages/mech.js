// Track 02, "3030": MECH BREAKOUT. First person from the cockpit of the stolen security mech.
// The street is a raycast canyon (textured facades over a Mode 7 style scanline street, a
// parallax skyline turning with you), enemies are scaled billboards on the ground and in the air,
// and the mech walks a fixed route through the city, turning corners, to the Automator's lab.
// Ⓐ holds the twin lasers (they heat up), Ⓑ fires a rocket from the shoulder pod (it reloads
// slowly and hits hard). Enemy shots are targets too.
import { W, H, P, RAMP, canvas, rect, px, line, poly, ellipse, ring, sky, skyline, drawStrip, perisphere, mix, hex, rng, dith, rampAt, bake, flat } from '../gfx.js';
import { text, measure } from '../font.js';
import { blob } from '../art.js';
import { topBar, Pops, Particles, banner } from '../hud.js';
import { labArt, hoverCar, thick } from '../props.js';

// ----------------------------------------------------------------- view
const VT = 13, VB = 162, VH = VB - VT;            // rows the 3D view fills (the cockpit covers the rest)
const HOR = 84;                                    // horizon row
const FOV = 1.22, TANF = Math.tan(FOV / 2), F = (W / 2) / TANF;
const CH = 1.5;                                    // eye height, in tiles (a tile is about 4 m)
const MAXD = 60;
const BLK = 12, ST = 4;                            // city grid: 4-tile streets, 8-tile blocks
const MAXHP = 8, WALK = 1.55;
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const mod = (a, m) => ((a % m) + m) % m;
function hsh(a, b, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// ----------------------------------------------------------------- palette and fog
const PALN = {
  ink: P.ink, deep: P.deep, navy: P.navy, indigo: P.indigo, violet: P.violet, magenta: P.magenta, pink: P.pink,
  red: P.red, blood: P.blood, orange: P.orange, amber: P.amber, cream: P.cream, white: P.white,
  teal: P.teal, cyan: P.cyan, ice: P.ice, green: P.green, lime: P.lime, forest: P.forest,
  s0: P.s0, s1: P.s1, s2: P.s2, s3: P.s3, s4: P.s4,
  brown0: P.brown0, brown1: P.brown1, brown2: P.brown2, tan: P.tan, gold0: P.gold0, gold1: P.gold1, gold2: P.gold2, gold3: P.gold3,
  asph0: '#121019', asph1: '#18151f', asph2: '#221d2c', walk0: '#24202f', walk1: '#2e293b', walk2: '#383248',
  stone0: '#2a2640', stone1: '#39345a', stone2: '#4f4878', stone3: '#6c6399',
  glass0: '#0e1c30', glass1: '#152a46', glass2: '#20405f', glass3: '#2f5a80',
  corp0: '#1b2030', corp1: '#2a3146', corp2: '#3e4862',
  rust0: '#261410', rust1: '#3b2018', rust2: '#552f22',
  win0: '#0a0912', winW: '#ffd27a', winC: '#86e8ff', winM: '#ff78d2', winG: '#b8f27a',
};
const PN = Object.keys(PALN), NP = PN.length, IX = {};
PN.forEach((k, i) => { IX[k] = i; });
const EMIT = new Set(['magenta', 'pink', 'red', 'orange', 'amber', 'cream', 'white', 'cyan', 'ice', 'lime', 'winW', 'winC', 'winM', 'winG', 'gold3']);
const FOGL = 8, FOG = '#22142e';
const LUT = new Uint32Array(2 * FOGL * NP);
for (let sh = 0; sh < 2; sh++) for (let f = 0; f < FOGL; f++) for (let i = 0; i < NP; i++) {
  const em = EMIT.has(PN[i]);
  let c = PALN[PN[i]];
  if (sh && !em) c = mix(c, P.ink, 0.32);
  const [r, g, b] = hex(mix(c, FOG, f / (FOGL - 1) * (em ? 0.5 : 0.94)));
  LUT[(sh * FOGL + f) * NP + i] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
const fogOf = d => Math.min(FOGL - 1.001, Math.max(0, (d - 4) / 30 * (FOGL - 1)));

// ----------------------------------------------------------------- wall textures (32x32 palette indices)
const TS = 32, NSTY = 6;
function mkTex(paint) {
  const t = new Uint8Array(TS * TS);
  const f = (x, y, w, h, k) => { const v = IX[k]; for (let j = Math.max(0, y); j < Math.min(TS, y + h); j++) for (let i = Math.max(0, x); i < Math.min(TS, x + w); i++) t[j * TS + i] = v; };
  paint(f, t);
  return t;
}
// One floor of a facade, per style. lit: the windows have the lights on.
function upper(st, lit) {
  return mkTex(f => {
    if (st === 0) { // deco stone: pilasters and tall windows
      f(0, 0, 32, 32, 'stone1'); f(0, 0, 3, 32, 'stone2'); f(0, 0, 1, 32, 'stone3'); f(29, 0, 3, 32, 'stone0');
      f(0, 27, 32, 5, 'stone0'); f(0, 27, 32, 1, 'stone2'); for (let x = 2; x < 30; x += 4) f(x, 29, 2, 1, 'stone2');
      for (const x of [7, 18]) { f(x - 1, 5, 10, 21, 'stone0'); f(x, 6, 8, 19, lit ? 'winW' : 'win0'); f(x + 3, 6, 1, 19, 'stone0'); if (lit) f(x + 1, 7, 2, 6, 'cream'); else f(x + 6, 7, 1, 3, 'glass2'); }
    } else if (st === 1) { // glass curtain wall
      f(0, 0, 32, 32, 'glass1');
      for (let p = 0; p < 4; p++) { const x = p * 8; f(x + 1, 1, 7, 14, lit ? 'winC' : 'glass0'); f(x + 1, 17, 7, 14, lit ? 'winC' : 'glass1'); if (!lit) { f(x + 2 + (p % 3), 2, 1, 6, 'glass3'); f(x + 5, 18, 1, 4, 'glass2'); } else f(x + 2, 3, 2, 2, 'white'); }
      for (let x = 0; x < 32; x += 8) f(x, 0, 1, 32, 's1'); f(0, 0, 32, 1, 's2'); f(0, 16, 32, 1, 's2');
    } else if (st === 2) { // neon tower
      f(0, 0, 32, 32, 'corp0'); f(0, 0, 2, 32, 'magenta'); f(2, 0, 1, 32, 'blood');
      f(5, 9, 24, 12, 'ink'); for (let x = 6; x < 28; x += 8) f(x, 10, 6, 10, lit ? 'winM' : 'win0');
      f(3, 26, 29, 2, 'cyan'); f(3, 28, 29, 1, 'teal');
    } else if (st === 3) { // brick works
      f(0, 0, 32, 32, 'rust1');
      for (let y = 3; y < 32; y += 4) f(0, y, 32, 1, 'rust0');
      for (let y = 0; y < 32; y += 4) for (let x = ((y >> 2) % 2) * 4; x < 32; x += 8) f(x, y, 1, 3, 'rust0');
      f(9, 7, 14, 15, 's1'); f(10, 8, 12, 13, lit ? 'winW' : 'win0'); f(15, 8, 1, 13, 's1'); f(10, 14, 12, 1, 's1');
      f(27, 0, 2, 32, 's1'); f(27, 0, 1, 32, 's2');
    } else if (st === 4) { // corporate ribbon windows
      f(0, 0, 32, 32, 'corp1'); f(0, 0, 2, 32, 'corp2');
      f(2, 8, 30, 12, lit ? 'winC' : 'win0'); for (let x = 9; x < 32; x += 8) f(x, 8, 1, 12, 'corp2');
      f(0, 22, 32, 10, 'corp0'); f(0, 22, 32, 1, 'corp2'); if (!lit) f(4, 10, 3, 1, 'glass2');
      f(30, 3, 1, 1, 'red');
    } else { // gold deco: the Bank of Time look
      f(0, 0, 32, 32, 'gold0');
      for (let x = 0; x < 32; x += 8) { f(x, 0, 2, 32, 'gold1'); f(x, 0, 1, 32, 'gold2'); }
      for (let x = 3; x < 32; x += 8) f(x, 5, 3, 20, lit ? 'winW' : 'win0');
      f(0, 27, 32, 5, 'brown0'); f(0, 27, 32, 1, 'gold2');
    }
  });
}
const UP = [], UPL = [], LITR = [0.3, 0.38, 0.45, 0.25, 0.4, 0.3], CORN = [IX.stone3, IX.s3, IX.magenta, IX.rust2, IX.corp2, IX.gold2];
for (let s = 0; s < NSTY; s++) { UP.push(upper(s, false)); UPL.push(upper(s, true)); }
// Ground floor shops: a fascia with a neon sign, an awning, a lit window, a door. Variant 3 is shuttered.
const SHOPC = [['winW', 'red', 'cream', 'amber'], ['winC', 'teal', 'ice', 'cyan'], ['winM', 'violet', 'pink', 'magenta'], ['s1', 's0', 's2', 'lime']];
const STORE = SHOPC.map((sc, v) => mkTex((f, t) => {
  const r = rng(77 + v);
  f(0, 0, 32, 5, 'ink');
  for (let x = 3; x < 29; x += 4) if (r() < 0.8) { f(x, 1, 3, 1, sc[3]); f(x + (r() * 3 | 0), 2, 1, 2, sc[3]); if (r() < 0.5) f(x, 3, 3, 1, sc[3]); }
  for (let x = 0; x < 32; x++) f(x, 5, 1, 3, ((x >> 2) % 2) ? sc[1] : sc[2]); f(0, 8, 32, 1, 'ink');
  if (v === 3) { for (let y = 9; y < 28; y++) f(0, y, 32, 1, y % 2 ? 's1' : 's2'); }
  else {
    for (let y = 9; y < 28; y++) for (let x = 2; x < 20; x++) t[y * TS + x] = IX[(x + y) % 2 ? sc[0] : 'glass1'];
    f(4, 11, 6, 2, 'white'); f(22, 10, 7, 18, 's0'); f(27, 18, 1, 2, 's3'); f(22, 10, 7, 1, 's2');
  }
  f(0, 9, 2, 19, 's1'); f(30, 9, 2, 19, 's1'); f(20, 9, 2, 19, 's1');
  f(0, 28, 32, 4, 's1'); f(0, 28, 32, 1, 's2');
}));
// Vertical neon signs hung down a few floors (255 = not part of the sign).
const SIGN = ['magenta', 'cyan', 'lime', 'amber'].map((c, v) => {
  const t = mkTex(() => {}); t.fill(255);
  const r = rng(300 + v);
  for (let y = 0; y < 32; y++) for (let x = 11; x <= 20; x++) t[y * TS + x] = (x === 11 || x === 20) ? IX.s1 : IX.ink;
  for (let y = 2; y < 31; y += 5) for (let k = 0; k < 6; k++) { const x = 13 + (r() * 6 | 0), yy = y + (r() * 4 | 0); t[yy * TS + x] = IX[c]; if (r() < 0.6) t[yy * TS + x + 1] = IX[c]; }
  return t;
});

// ----------------------------------------------------------------- the city
const OX = -16, OY = -16, MW = 72, MH = 140;
const mH = new Float32Array(MW * MH), mS = new Uint8Array(MW * MH), mV = new Uint8Array(MW * MH);
const inPlaza = (x, y) => x >= 0 && x < 28 && y >= 86 && y < 108;
for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
  const x = i + OX, y = j + OY, k = j * MW + i, lx = mod(x, BLK), ly = mod(y, BLK);
  if (lx < ST || ly < ST || inPlaza(x, y)) continue;
  const bx = Math.floor(x / BLK), by = Math.floor(y / BLK), ix = lx - ST, iy = ly - ST;
  const pat = (hsh(bx, by, 1) * 4) | 0;
  const sub = pat === 0 ? 0 : pat === 1 ? (ix >> 2) : pat === 2 ? (iy >> 2) : (ix >> 2) + 2 * (iy >> 2);
  const r1 = hsh(bx * 7 + sub, by * 13 + sub, 2), r2 = hsh(bx, by, 10 + sub);
  mH[k] = r2 > 0.85 ? 15 + Math.floor(r1 * 9) : 4 + Math.floor(r1 * 9);
  mS[k] = (hsh(bx, by, 20 + sub) * NSTY) | 0;
  mV[k] = ((hsh(x, y, 3) * 4) | 0) | (hsh(x, y, 4) < 0.09 ? 8 : 0) | (((hsh(x, y, 5) * 4) | 0) << 4);
}
function heightAt(x, y) {
  const i = Math.floor(x) - OX, j = Math.floor(y) - OY;
  return i < 0 || j < 0 || i >= MW || j >= MH ? 26 : mH[j * MW + i];
}

// Floor: the street is worked out from the world position, not stored.
function asphalt(wx, wy) { const h = (Math.imul((wx * 12) | 0, 73856093) ^ Math.imul((wy * 12) | 0, 19349663)) >>> 24; return h < 26 ? IX.asph2 : h < 150 ? IX.asph1 : IX.asph0; }
function walkway(l, a, lw) {
  const gl = l * 2 - Math.floor(l * 2), ga = a * 2 - Math.floor(a * 2);
  if (gl < lw * 2 || ga < lw * 2) return IX.walk0;
  return ((Math.floor(l * 2) + Math.floor(a * 2)) & 1) ? IX.walk1 : IX.walk2;
}
function street(l, a, lw) {
  if (l < 1 || l > 3) { if (Math.abs(l - 1) < lw * 1.5 || Math.abs(l - 3) < lw * 1.5) return IX.s2; return walkway(l, a, lw); }
  if (Math.abs(l - 2) < lw && a - Math.floor(a / 1.6) * 1.6 < 0.9) return IX.amber;
  if (Math.abs(l - 1.22) < lw * 0.8 || Math.abs(l - 2.78) < lw * 0.8) return IX.cyan;
  return asphalt(l, a);
}
function floorIdx(wx, wy, lw) {
  if (wx >= 0 && wx < 28 && wy >= 86 && wy < 108) {
    const dx = wx - 14, dy = wy - 101, r = Math.sqrt(dx * dx + dy * dy);
    if (r < 10) { const rr = r - Math.floor(r / 1.7) * 1.7; if (rr < lw * 2.5) return IX.gold1; if (r < 2) return IX.teal; return (Math.floor(r / 1.7) & 1) ? IX.walk2 : IX.stone0; }
    if (Math.abs(dx) < 1.2 && dy < 0) return walkway(dx, wy, lw) === IX.walk0 ? IX.s2 : IX.stone1;
    return walkway(wx, wy, lw);
  }
  const lx = wx - Math.floor(wx / BLK) * BLK, ly = wy - Math.floor(wy / BLK) * BLK;
  const ns = lx < ST, ew = ly < ST;
  if (ns && ew) {
    if ((lx < 1 || lx > 3) && (ly < 1 || ly > 3)) return walkway(lx, ly, lw);
    if ((ly < 0.7 || ly > 3.3) && lx > 1 && lx < 3) return (lx * 4 - Math.floor(lx * 4)) < 0.5 ? IX.s3 : IX.asph1;
    if ((lx < 0.7 || lx > 3.3) && ly > 1 && ly < 3) return (ly * 4 - Math.floor(ly * 4)) < 0.5 ? IX.s3 : IX.asph1;
    if (lx < 1 || lx > 3 || ly < 1 || ly > 3) return asphalt(wx, wy);
    return Math.abs(Math.abs(lx - 2) + Math.abs(ly - 2) - 0.7) < lw ? IX.cyan : asphalt(wx, wy);
  }
  if (ns) return street(lx, wy + 1000, lw);
  if (ew) return street(ly, wx + 1000, lw);
  return IX.s0;
}

// ----------------------------------------------------------------- the route
// Street centres are at 12k + 2. Corners get a quarter-circle fillet.
const ROUTE = [[2, 4], [2, 38], [26, 38], [26, 62], [14, 62], [14, 92]];
const RAD = 2.4;
const PX = [], PY = [], PA = [], PS = [], CORNERS = [];
(function buildPath() {
  const push = (x, y, a) => { if (PX.length) { const l = PX.length - 1; PS.push(PS[l] + Math.hypot(x - PX[l], y - PY[l])); } else PS.push(0); PX.push(x); PY.push(y); PA.push(a); };
  let lastA = null;
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, ay] = ROUTE[i], [bx, by] = ROUTE[i + 1];
    const len = Math.hypot(bx - ax, by - ay), dx = (bx - ax) / len, dy = (by - ay) / len;
    let a = Math.atan2(dy, dx);
    if (lastA !== null) { while (a - lastA > Math.PI) a -= 2 * Math.PI; while (a - lastA < -Math.PI) a += 2 * Math.PI; }
    const c0 = i > 0 ? RAD : 0, c1 = i < ROUTE.length - 2 ? RAD : 0;
    const n = Math.ceil((len - c0 - c1) / 0.05);
    for (let k = 0; k <= n; k++) { const u = c0 + (len - c0 - c1) * k / n; push(ax + dx * u, ay + dy * u, a); }
    lastA = a;
    if (c1) {
      const [cx2, cy2] = ROUTE[i + 2], l2 = Math.hypot(cx2 - bx, cy2 - by), ex = (cx2 - bx) / l2, ey = (cy2 - by) / l2;
      const left = dx * ey - dy * ex > 0;
      let a1 = Math.atan2(ey, ex); while (a1 - a > Math.PI) a1 -= 2 * Math.PI; while (a1 - a < -Math.PI) a1 += 2 * Math.PI;
      const ox = bx - dx * RAD + ex * RAD, oy = by - dy * RAD + ey * RAD;
      CORNERS.push({ s: PS[PS.length - 1], left, len: RAD * Math.PI / 2 });
      const m = Math.ceil(RAD * Math.PI / 2 / 0.05);
      for (let k = 1; k <= m; k++) {
        const th = a + (a1 - a) * k / m;
        if (left) push(ox + RAD * Math.sin(th), oy - RAD * Math.cos(th), th);
        else push(ox - RAD * Math.sin(th), oy + RAD * Math.cos(th), th);
      }
    }
  }
})();
const LEN = PS[PS.length - 1];
function pathAt(s) {
  if (s > LEN || s < 0) {
    const e = s > LEN, i = e ? PS.length - 1 : 0, a = PA[i], o = e ? s - LEN : s;
    return { x: PX[i] + Math.cos(a) * o, y: PY[i] + Math.sin(a) * o, a };
  }
  let lo = 0, hi = PS.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PS[m] <= s) lo = m; else hi = m; }
  const u = PS[hi] > PS[lo] ? (s - PS[lo]) / (PS[hi] - PS[lo]) : 0;
  return { x: PX[lo] + (PX[hi] - PX[lo]) * u, y: PY[lo] + (PY[hi] - PY[lo]) * u, a: PA[lo] + (PA[hi] - PA[lo]) * u };
}
// A point on the street at path distance s, lat tiles to the right.
function streetPt(s, lat) { const p = pathAt(s); return { x: p.x + Math.sin(p.a) * lat, y: p.y - Math.cos(p.a) * lat, a: p.a }; }
const LAB = { x: 14, y: 105.5 };

// ----------------------------------------------------------------- art
const POL = [P.ink, P.navy, P.indigo, '#5d63b0', '#a8b0ff'];
const DK = [P.ink, P.s0, P.s1, P.s2, P.s3];
const two = (w, h, paint) => [0, 1].map(f => { const [c, g] = canvas(w, h); paint(g, f, c); return c; });
let ART = null;
function art() {
  if (ART) return ART;
  const A = {};
  A.crawler = two(48, 30, (g, f, c) => {
    for (const s of [-1, 1]) {
      const up = (f === 0) === (s < 0) ? 2 : 0;
      thick(g, 24 + s * 9, 14, 24 + s * 19, 5 - up, 3, [P.s2, P.s1, P.s0]); thick(g, 24 + s * 19, 5 - up, 24 + s * 22, 28 - up, 3, [P.s2, P.s1, P.s0]);
      thick(g, 24 + s * 6, 18, 24 + s * 13, 13 + up, 3, [P.s1, P.s0, P.ink]); thick(g, 24 + s * 13, 13 + up, 24 + s * 14, 29, 3, [P.s1, P.s0, P.ink]);
    }
    blob(g, [{ x: 24, y: 16, rx: 13, ry: 8, h: 8 }, { x: 24, y: 10, rx: 8, ry: 5, h: 6, z: 4 }], POL, { rim: P.red });
    ellipse(g, 24, 15, 4, 3, P.ink); ellipse(g, 24, 15, 2.5, 2, P.red); px(g, 23, 14, P.pink); px(g, 18, 12, P.red); px(g, 30, 12, P.red);
    for (const s of [-1, 1]) { ellipse(g, 24 + s * 7, 20, 2.5, 2.5, P.s2); ellipse(g, 24 + s * 7, 20, 1.5, 1.5, P.ink); }
    outline2(c);
  });
  A.walker = two(44, 66, (g, f, c) => {
    for (const s of [-1, 1]) {
      const lift = (f === 0) === (s < 0) ? 3 : 0;
      thick(g, 22 + s * 7, 42, 22 + s * 10, 52 - lift, 6, [P.s2, P.s1, P.s1, P.s0, P.ink, P.ink]);
      thick(g, 22 + s * 10, 52 - lift, 22 + s * 9, 62 - lift, 5, [P.s2, P.s1, P.s0, P.ink, P.ink]);
      rect(g, 22 + s * 9 - 5, 61 - lift, 10, 4, P.s1); rect(g, 22 + s * 9 - 5, 61 - lift, 10, 1, P.s3);
    }
    blob(g, [{ x: 22, y: 42, rx: 10, ry: 5, h: 5 }], DK);
    blob(g, [{ x: 22, y: 29, rx: 15, ry: 12, h: 12, ey: 3 }], POL, { rim: P.cyan });
    for (const s of [-1, 1]) {
      blob(g, [{ x: 22 + s * 16, y: 21, rx: 6, ry: 6, h: 6, z: 6, ey: 3 }], DK, { rim: P.cyan });
      for (const [a, b] of [[-2, -3], [2, -3], [-2, 1], [2, 1]]) { px(g, 22 + s * 16 + a, 21 + b, P.ink); px(g, 22 + s * 16 + a, 22 + b, P.red); }
      blob(g, [{ x: 22 + s * 17, y: 35, rx: 4, ry: 8, h: 4, z: 4 }], DK);
    }
    blob(g, [{ x: 22, y: 13, rx: 7, ry: 6, h: 6, z: 6, ey: 3 }], POL, { rim: P.cyan });
    rect(g, 17, 12, 11, 2, P.amber); px(g, 19, 12, P.cream);
    rect(g, 18, 6, 4, 2, f ? P.red : P.blood); rect(g, 23, 6, 4, 2, f ? P.navy : P.cyan);
    rect(g, 15, 31, 14, 2, P.amber); px(g, 22, 26, P.gold3);
    outline2(c);
  });
  A.turret = two(32, 26, (g, f, c) => {
    for (let x = 1; x < 31; x++) for (let y = 15; y < 23; y++) px(g, x, y, ((x + y) >> 2) % 2 ? P.amber : P.ink);
    rect(g, 1, 15, 30, 1, P.cream); rect(g, 3, 23, 3, 3, P.s1); rect(g, 26, 23, 3, 3, P.s1);
    blob(g, [{ x: 16, y: 11, rx: 9, ry: 7, h: 7 }], RAMP.steel, { rim: P.red, clip: (x, y) => y < 15 });
    ellipse(g, 16, 11, 3.5, 3.5, P.s0); ellipse(g, 16, 11, 2, 2, P.ink); px(g, 16, 11, f ? P.amber : P.orange);
    px(g, 11, 8, P.red); px(g, 21, 8, f ? P.red : P.blood);
    outline2(c);
  });
  A.drone = two(26, 16, (g, f, c) => {
    line(g, 7, 8, 2, 4, P.s2); line(g, 19, 8, 24, 4, P.s2);
    if (f) { rect(g, 0, 3, 7, 1, P.s4); rect(g, 19, 3, 7, 1, P.s4); } else { rect(g, 1, 3, 3, 1, P.s3); rect(g, 22, 3, 3, 1, P.s3); px(g, 5, 4, P.s3); px(g, 20, 4, P.s3); }
    blob(g, [{ x: 13, y: 9, rx: 7, ry: 5, h: 5 }], RAMP.steel, { rim: P.cyan });
    ellipse(g, 13, 9, 3, 2.5, P.ink); ellipse(g, 13, 9, 1.6, 1.4, P.red); px(g, 12, 8, P.pink); if (f) px(g, 13, 4, P.red);
    outline2(c);
  });
  A.cruiser = two(48, 22, (g, f, c) => {
    blob(g, [{ x: 24, y: 14, rx: 22, ry: 6, h: 6, ey: 3 }], [P.ink, P.navy, P.indigo, P.s3, P.s4], { rim: P.cyan });
    poly(g, [[13, 11], [35, 11], [31, 5], [17, 5]], '#173550'); line(g, 18, 6, 22, 6, '#3f7fb0'); line(g, 17, 7, 20, 7, '#3f7fb0');
    rect(g, 17, 3, 7, 2, f ? P.red : P.blood); rect(g, 24, 3, 7, 2, f ? P.navy : P.cyan);
    for (const x of [8, 40]) { ellipse(g, x, 15, 3, 2, P.cream); px(g, x, 15, P.white); }
    rect(g, 18, 15, 12, 3, P.ink); for (let x = 19; x < 30; x += 2) px(g, x, 16, P.s2);
    outline2(c); rect(g, 8, 21, 32, 1, P.cyan);
  });
  A.gunship = two(80, 44, (g, f, c) => {
    rect(g, 14, 18, 52, 5, P.s1); rect(g, 14, 18, 52, 1, P.s3);
    for (const fx of [11, 69]) {
      ellipse(g, fx, 20, 11, 9, P.s1); ellipse(g, fx, 20, 9, 7, P.ink);
      for (let k = 0; k < 3; k++) { const a = f * 1.05 + k * 2.094; line(g, fx, 20, fx + Math.cos(a) * 8, 20 + Math.sin(a) * 6, P.s2); }
      px(g, fx, 20, P.s3); for (let a = 3.6; a < 5.8; a += 0.15) px(g, fx + Math.cos(a) * 10, 20 + Math.sin(a) * 8, P.s3);
    }
    blob(g, [{ x: 40, y: 20, rx: 15, ry: 13, h: 12 }], DK, { rim: P.red });
    blob(g, [{ x: 40, y: 15, rx: 9, ry: 5, h: 4, z: 9 }], [P.blood, P.red, P.orange, P.amber, P.cream]);
    rect(g, 38, 31, 4, 7, P.s1); ellipse(g, 40, 38, 3, 2, P.ink); px(g, 40, 38, P.orange);
    for (const mx of [24, 56]) { rect(g, mx - 3, 23, 6, 4, P.s0); px(g, mx - 2, 25, P.red); px(g, mx + 1, 25, P.red); }
    rect(g, 30, 6, 4, 2, f ? P.red : P.blood); rect(g, 46, 6, 4, 2, f ? P.navy : P.cyan);
    outline2(c); ellipse(g, 40, 33, 2, 1.5, P.cream);
  });
  A.warden = two(112, 132, (g, f, c) => {
    const LEG = [P.s3, P.s2, P.s2, P.s1, P.s1, P.s1, P.s0, P.s0, P.ink, P.ink, P.ink, P.ink];
    for (const s of [-1, 1]) {
      const lift = (f === 0) === (s < 0) ? 4 : 0;
      thick(g, 56 + s * 16, 88, 56 + s * 22, 108 - lift, 12, LEG); thick(g, 56 + s * 22, 108 - lift, 56 + s * 22, 124 - lift, 10, LEG);
      rect(g, 56 + s * 22 - 11, 122 - lift, 22, 8, P.s1); rect(g, 56 + s * 22 - 11, 122 - lift, 22, 1, P.s3);
      ellipse(g, 56 + s * 22, 108 - lift, 6, 6, P.s1); px(g, 56 + s * 22 - 2, 106 - lift, P.s3);
    }
    blob(g, [{ x: 56, y: 88, rx: 20, ry: 8, h: 8 }], DK, { rim: P.cyan });
    blob(g, [{ x: 56, y: 58, rx: 34, ry: 26, h: 24, ey: 3 }], POL, { rim: P.cyan });
    for (const s of [-1, 1]) {
      blob(g, [{ x: 56 + s * 40, y: 44, rx: 15, ry: 13, h: 12, z: 8, ey: 3 }], POL, { rim: P.cyan });
      for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const hx = 56 + s * 40 - 6 + a * 6, hy = 40 + b * 7; ellipse(g, hx, hy, 2, 2, P.ink); px(g, hx, hy, P.red); }
      blob(g, [{ x: 56 + s * 44, y: 76, rx: 9, ry: 16, h: 8, z: 6 }], DK, { rim: P.cyan });
      for (let k = 0; k < 3; k++) rect(g, 56 + s * 44 - 4 + k * 3, 90, 2, 8, P.s0);
    }
    blob(g, [{ x: 56, y: 24, rx: 14, ry: 11, h: 10, z: 10, ey: 3 }], POL, { rim: P.cyan });
    rect(g, 45, 23, 22, 3, P.red); rect(g, 47, 24, 18, 1, P.pink);
    rect(g, 46, 12, 9, 3, f ? P.red : P.blood); rect(g, 57, 12, 9, 3, f ? P.navy : P.cyan);
    ellipse(g, 56, 58, 10, 10, P.ink); ellipse(g, 56, 58, 8, 8, P.s0);
    rect(g, 30, 76, 52, 8, P.amber); text(g, 'WARDEN', 56, 77, P.ink, { align: 'center' });
    outline2(c);
  });
  A.supply = two(26, 26, (g, f, c) => {
    line(g, 7, 7, 2, 3, P.s2); line(g, 19, 7, 24, 3, P.s2);
    if (f) { rect(g, 0, 2, 7, 1, P.s4); rect(g, 19, 2, 7, 1, P.s4); } else { rect(g, 1, 2, 3, 1, P.s3); rect(g, 22, 2, 3, 1, P.s3); }
    blob(g, [{ x: 13, y: 7, rx: 7, ry: 4, h: 4 }], RAMP.green, { rim: P.lime });
    line(g, 13, 11, 13, 13, P.s2);
    rect(g, 7, 13, 12, 11, P.s4); rect(g, 7, 13, 12, 1, P.white); rect(g, 7, 23, 12, 1, P.s2);
    rect(g, 12, 15, 2, 7, P.green); rect(g, 9, 17, 8, 2, P.green);
    outline2(c); if (f) px(g, 13, 3, P.lime);
  });
  A.bolt = two(12, 12, (g, f) => { ellipse(g, 6, 6, 5 + f * 0.5, 5 + f * 0.5, P.red); ellipse(g, 6, 6, 3.5, 3.5, P.orange); ellipse(g, 6, 6, 2, 2, P.amber); px(g, 6, 6, P.cream); px(g, 5, 5, P.white); });
  A.missile = two(13, 13, (g, f, c) => { line(g, 1, 1, 11, 11, P.s2); line(g, 11, 1, 1, 11, P.s2); ellipse(g, 6.5, 6.5, 3.5, 3.5, P.s1); ellipse(g, 6.5, 6.5, 2.2, 2.2, f ? P.amber : P.red); px(g, 6, 6, P.white); outline2(c); });
  A.rocket = two(9, 9, (g, f) => { ellipse(g, 4.5, 4.5, 4, 4, f ? P.cyan : P.teal); ellipse(g, 4.5, 4.5, 2.5, 2.5, P.ice); px(g, 4, 4, P.white); px(g, 5, 4, P.white); });
  A.boom = Array.from({ length: 7 }, (_, f) => {
    const [c, g] = canvas(40, 40), r = 6 + f * 2.4, k = f / 6;
    for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
      const d = Math.hypot(x + 0.5 - 20, y + 0.5 - 20) / r;
      if (d > 1) continue;
      const v = 1 - d + Math.sin(x * 1.3 + f * 2) * Math.cos(y * 1.7 - f) * 0.16 - k * 0.6;
      if (k > 0.4 && d > 0.75 - (k - 0.4) * 1.2 && dith(x, y, k)) continue;
      px(g, x, y, v > 0.72 ? P.white : v > 0.55 ? P.cream : v > 0.38 ? P.amber : v > 0.2 ? P.orange : v > 0.04 ? P.red : k > 0.3 ? P.s1 : P.blood);
    }
    return c;
  });
  A.smoke = [0, 1, 2, 3].map(f => {
    const [c, g] = canvas(16, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8) / (4 + f); if (d > 1 || !dith(x, y, 1 - f * 0.2 - d * 0.35)) continue; px(g, x, y, d < 0.5 ? P.s2 : P.s1); }
    return c;
  });
  A.lamp = (() => {
    const [c, g] = canvas(16, 62);
    rect(g, 7, 8, 2, 50, P.s1); rect(g, 7, 8, 1, 50, P.s2); rect(g, 4, 56, 8, 6, P.s0); rect(g, 4, 56, 8, 1, P.s2);
    ellipse(g, 8, 6, 7, 3, P.s1); ellipse(g, 8, 7, 5, 2, P.cream); rect(g, 4, 7, 9, 1, P.white); px(g, 8, 2, P.red);
    rect(g, 6, 30, 4, 6, P.s0); rect(g, 7, 31, 2, 4, P.cyan);
    return outline2(c);
  })();
  A.ads = [['NEW!', P.magenta, P.pink], ['OBEY', P.cyan, P.ice], ['WANTED', P.red, P.amber], ['BANK', P.gold2, P.gold3]].map(([s, c1, c2], i) => {
    const [c, g] = canvas(44, 26);
    g.globalAlpha = 0.5; rect(g, 0, 0, 44, 26, c1); g.globalAlpha = 1;
    rect(g, 0, 0, 44, 1, c2); rect(g, 0, 25, 44, 1, c2); rect(g, 0, 0, 1, 26, c2); rect(g, 43, 0, 1, 26, c2);
    text(g, s, 22, i === 2 ? 5 : 9, P.white, { align: 'center', shadow: P.ink });
    if (i === 2) text(g, 'ZERO', 22, 15, c2, { align: 'center', shadow: P.ink });
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 0.45; for (let y = 1; y < 26; y += 2) g.fillRect(0, y, 44, 1);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    return c;
  });
  A.barrier = (() => {
    const [c, g] = canvas(30, 14);
    for (let x = 0; x < 30; x++) for (let y = 0; y < 6; y++) px(g, x, y, ((x + y) >> 2) % 2 ? P.red : P.cream);
    rect(g, 3, 6, 2, 8, P.s1); rect(g, 25, 6, 2, 8, P.s1); px(g, 2, 0, P.amber); px(g, 27, 0, P.amber);
    return outline2(c);
  })();
  A.traffic = (() => { const [c, g] = canvas(12, 6); blob(g, [{ x: 6, y: 3, rx: 5.5, ry: 2.5, h: 2 }], DK); px(g, 11, 3, P.cream); px(g, 0, 3, P.red); rect(g, 3, 5, 6, 1, P.cyan); return c; })();
  A.cars = [0, 1, 2, 3, 4].map(k => hoverCar(k));
  A.lab = labArt();
  A.bank = (() => {
    const [c, g] = canvas(46, 96), cx = 23;
    for (const [w, y0] of [[44, 50], [30, 26], [18, 12]]) rect(g, cx - w / 2, y0, w, 96 - y0, '#160d22');
    poly(g, [[cx - 3, 12], [cx, 0], [cx + 3, 12]], '#160d22');
    const r = rng(9);
    for (let y = 16; y < 94; y += 4) for (let x = cx - 20; x < cx + 20; x += 3) if (r() < 0.3 && Math.abs(x - cx) < (y < 26 ? 8 : y < 50 ? 14 : 21)) px(g, x, y, r() < 0.2 ? P.cream : P.violet);
    ellipse(g, cx, 34, 6, 6, P.gold1); ellipse(g, cx, 34, 5, 5, P.cream); line(g, cx, 34, cx + 3, 32, P.ink); line(g, cx, 34, cx, 30, P.ink);
    return c;
  })();
  A.cockpit = cockpitArt();
  // Street furniture: lamps along every block, holo ads and parked cars along the route.
  const props = [];
  const lamp = (x, y) => { if (!inPlaza(x, y)) props.push({ x, y, alt: 0, ww: 0.55, c: A.lamp }); };
  for (let k = -1; k <= 4; k++) for (let m = -1; m <= 10; m++) for (const a of [6.5, 10.5]) for (const s of [-1.72, 1.72]) lamp(12 * k + 2 + s, 12 * m + a);
  for (let k = -1; k <= 10; k++) for (let m = -1; m <= 4; m++) for (const a of [6.5, 10.5]) for (const s of [-1.72, 1.72]) lamp(12 * m + a, 12 * k + 2 + s);
  const nearCorner = s => CORNERS.some(c => s > c.s - 4 && s < c.s + c.len + 4);
  let side = 1, n = 0;
  for (let s = 9; s < LEN - 14; s += 8.5) {
    if (nearCorner(s)) continue;
    const p = streetPt(s, 1.2 * side);
    props.push({ x: p.x, y: p.y, alt: 2.2, ww: 1.5, c: A.ads[n % 4], glow: true });
    side = -side; n++;
  }
  for (let s = 14; s < LEN - 14; s += 13) {
    if (nearCorner(s)) continue;
    const p = streetPt(s, (n % 2 ? 0.95 : -0.95)); n++;
    props.push({ x: p.x, y: p.y, alt: 0.05, ww: 2.0, c: A.cars[n % 5] });
  }
  for (const s of [-1.5, -0.5, 0.5, 1.5]) { const p = streetPt(LEN - 8, s); props.push({ x: p.x, y: p.y, alt: 0, ww: 0.9, c: A.barrier }); }
  props.push({ x: LAB.x, y: LAB.y, alt: 0, ww: 13, c: A.lab, glow: true });
  A.props = props;
  return (ART = A);
}
function outline2(c) {
  const g = c.getContext('2d'), { width: w, height: h } = c, d = g.getImageData(0, 0, w, h).data;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
  g.fillStyle = P.ink;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect(x, y, 1, 1);
  return c;
}

// Sprites fade into the haze with distance: pre-mixed copies, made on demand.
const fogCache = new WeakMap();
function fogged(c, lv) {
  if (lv <= 0) return c;
  let m = fogCache.get(c); if (!m) fogCache.set(c, m = []);
  if (m[lv]) return m[lv];
  const [o, g] = canvas(c.width, c.height); g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), a = d.data, [fr, fg, fb] = hex(FOG), k = lv / 4 * 0.85;
  for (let i = 0; i < a.length; i += 4) { a[i] += (fr - a[i]) * k; a[i + 1] += (fg - a[i + 1]) * k; a[i + 2] += (fb - a[i + 2]) * k; }
  g.putImageData(d, 0, 0);
  return (m[lv] = o);
}

// ----------------------------------------------------------------- the cockpit
const MUZ = [[62, 135], [193, 135], [62, 143], [193, 143]];
const dashTop = x => { const u = (x - 128) / 128, c = (x - 128) / 30; let y = 151 - 3 * (1 - u * u); if (Math.abs(c) < 1) y = Math.min(y, 140 + 9 * c * c); return y; };
function cockpitArt() {
  return bake('mech:cockpit', W, H, g => {
    // Arms with twin laser barrels at the bottom corners, under the dash.
    for (const sd of [0, 1]) {
      const X = x => sd ? W - 1 - x : x, M = pts => pts.map(([x, y]) => [X(x), y]);
      poly(g, M([[0, 168], [0, 132], [18, 124], [46, 130], [52, 152], [36, 168]]), P.s1);
      poly(g, M([[0, 132], [18, 124], [46, 130], [44, 133], [18, 128], [0, 136]]), P.s2);
      line(g, X(4), 140, X(40), 146, P.s0); for (let i = 0; i < 5; i++) px(g, X(10 + i * 7), 136 + i, P.s3);
      for (const [y0, y1] of [[127, 135], [135, 143]]) { thick(g, X(28), y0, X(61), y1, 5, [P.s3, P.s2, P.s2, P.s1, P.s0]); rect(g, X(55) - (sd ? 3 : 0), y1 - 3, 4, 1, P.indigo); ellipse(g, X(62), y1, 2.5, 2.5, P.s0); px(g, X(62), y1, P.ink); }
    }
    // Dash.
    for (let x = 0; x < W; x++) {
      const y0 = Math.round(dashTop(x));
      for (let y = y0; y < H; y++) { g.fillStyle = rampAt([P.ink, P.s0, P.s0, P.s1], (1 - (y - y0) / 70) * 0.95, x, y); g.fillRect(x, y, 1, 1); }
      px(g, x, y0, P.s3); px(g, x, y0 + 1, P.s2); px(g, x, y0 + 3, P.ink);
    }
    for (const x of [60, 96, 160, 196]) { rect(g, x, 156, 1, 68, P.ink); rect(g, x + 1, 156, 1, 68, P.s1); }
    const bez = (x, y, w, h, fill) => { rect(g, x - 2, y - 2, w + 4, h + 4, P.s2); rect(g, x - 2, y - 2, w + 4, 1, P.s3); rect(g, x - 1, y - 1, w + 2, h + 2, P.ink); rect(g, x, y, w, h, fill); };
    bez(6, 162, 50, 48, '#03100a'); bez(64, 162, 28, 48, '#0e0608'); bez(164, 162, 28, 48, '#090814'); bez(200, 162, 50, 48, '#050b17');
    ellipse(g, 128, 186, 28, 28, P.s2); ellipse(g, 128, 185, 27, 27, P.s3); ellipse(g, 128, 186, 26, 26, P.ink); ellipse(g, 128, 186, 25, 25, '#031208');
    for (const [x0, x1] of [[66, 92], [164, 190]]) for (let y = 152; y < 158; y += 2) rect(g, x0, y, x1 - x0, 1, P.ink);
    for (let i = 0; i < 7; i++) for (const bx of [8 + i * 7, 202 + i * 7]) { rect(g, bx, 215, 5, 4, P.ink); rect(g, bx, 215, 5, 3, [P.blood, P.forest, P.navy, P.gold0][(i + (bx > 128 ? 2 : 0)) % 4]); px(g, bx + 1, 215, P.s2); }
    // Canopy: top beam with the compass window, and the two pillars.
    for (let y = 13; y < 21; y++) for (let x = 0; x < W; x++) { g.fillStyle = rampAt([P.ink, P.s0, P.s1, P.s2], 0.95 - (y - 13) / 9, x, y); g.fillRect(x, y, 1, 1); }
    rect(g, 0, 21, W, 1, P.ink); rect(g, 0, 13, W, 1, P.s3);
    for (let x = 6; x < W; x += 16) if (x < 86 || x > 170) { px(g, x, 16, P.s3); px(g, x, 17, P.ink); }
    rect(g, 89, 14, 78, 7, P.ink); rect(g, 90, 15, 76, 5, '#03100a');
    for (const sd of [0, 1]) {
      const X = x => sd ? W - x : x;
      poly(g, [[0, 13], [40, 13], [32, 22], [13, 74], [5, 106], [0, 116]].map(([x, y]) => [X(x), y]), P.s1);
      line(g, X(32), 22, X(13), 74, P.s3); line(g, X(13), 74, X(5), 106, P.s3); line(g, X(31), 22, X(12), 74, P.s2);
      line(g, X(26), 18, X(8), 72, P.s0); line(g, X(8), 72, X(2), 100, P.s0);
      for (let k = 0; k < 5; k++) { const yy = 26 + k * 16, xx = 20 - k * 3.4; px(g, X(xx), yy, P.s3); px(g, X(xx), yy + 1, P.ink); }
      for (let y = 13; y < 21; y++) for (let x = 0; x < 34 - (y - 13) * 1.2; x++) if (((x + y) >> 2) % 2 && x > 14) px(g, X(x), y, P.amber);
    }
  });
}

// Invented glyphs for readouts nobody is meant to read.
const GLY = (() => { const r = rng(640); return Array.from({ length: 32 }, () => { const m = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) if (r() < 0.42 || (i === 1 && !(j % 2) && r() < 0.6)) m.push(i, j); return m; }); })();
function glyphs(g, x, y, n, seed, col) {
  g.fillStyle = col;
  for (let i = 0; i < n; i++) { const m = GLY[(hsh(seed, i, 7) * 32) | 0]; for (let k = 0; k < m.length; k += 2) g.fillRect(x + i * 4 + m[k], y + m[k + 1], 1, 1); }
}
// Holograms: painted into a scratch canvas, scanlined, then added on top.
const [HC, HG] = canvas(80, 56);
function holo(g, x, y, w, h, alpha, tt, paint) {
  HG.clearRect(0, 0, 80, 56);
  paint(HG, w, h);
  HG.globalCompositeOperation = 'destination-out'; HG.globalAlpha = 0.55;
  for (let j = (tt * 20 | 0) % 2; j < h; j += 2) HG.fillRect(0, j, w, 1);
  HG.globalCompositeOperation = 'source-over'; HG.globalAlpha = 1;
  const flick = 0.85 + 0.15 * Math.sin(tt * 37) * Math.sin(tt * 11);
  g.globalAlpha = alpha * flick; g.globalCompositeOperation = 'lighter';
  g.drawImage(HC, 0, 0, w, h, Math.round(x), Math.round(y), w, h);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
}

// ----------------------------------------------------------------- renderer
const [bufC, bufG] = canvas(W, VH);
const IMG = bufG.createImageData(W, VH), U32 = new Uint32Array(IMG.data.buffer);
// Occlusion, per column: each wall that raised the skyline, nearest first, as (depth, top row).
const OK = 16, OD = new Float32Array(W * OK), OT = new Float32Array(W * OK), ON = new Uint8Array(W);
function occAt(x, d) {
  let o = 1e9; const b = x * OK, n = ON[x];
  for (let i = 0; i < n; i++) { if (OD[b + i] >= d) break; o = OT[b + i]; }
  return o;
}
function render3D(cam) {
  U32.fill(0);
  const cx = cam.x, cy = cam.y, dx = cam.dx, dy = cam.dy, eye = cam.h, hor = cam.hor;
  const plx = dy * TANF, ply = -dx * TANF;
  // Street: one distance per scanline, stepped across the row (the Mode 7 trick).
  for (let y = Math.max(VT, Math.floor(hor) + 1); y < VB; y++) {
    const d = eye * F / (y + 0.5 - hor);
    if (d > MAXD) continue;
    const fog = fogOf(d), fl = fog | 0, ff = (fog - fl) * 16, lw = 0.04 + d * 0.0035;
    const sx = d * 2 * plx / W, sy = d * 2 * ply / W;
    let wx = cx + d * (dx - plx) + sx * 0.5, wy = cy + d * (dy - ply) + sy * 0.5;
    const row = (y - VT) * W, by = (y & 3) * 4;
    for (let x = 0; x < W; x++, wx += sx, wy += sy) U32[row + x] = LUT[(fl + (BAY[by + (x & 3)] < ff ? 1 : 0)) * NP + floorIdx(wx, wy, lw)];
  }
  // Facades: one ray per column, front to back, every building taller than the last one hit.
  for (let x = 0; x < W; x++) {
    const camX = 2 * (x + 0.5) / W - 1, rdx = dx + plx * camX, rdy = dy + ply * camX;
    let mx = Math.floor(cx), my = Math.floor(cy);
    const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
    const stX = rdx < 0 ? -1 : 1, stY = rdy < 0 ? -1 : 1;
    let sdx = rdx < 0 ? (cx - mx) * ddx : (mx + 1 - cx) * ddx, sdy = rdy < 0 ? (cy - my) * ddy : (my + 1 - cy) * ddy;
    let hmax = 0, occ = VB, no = 0;
    for (let n = 0; n < 220; n++) {
      let side, perp;
      if (sdx < sdy) { perp = sdx; sdx += ddx; mx += stX; side = 0; } else { perp = sdy; sdy += ddy; my += stY; side = 1; }
      if (perp > MAXD) break;
      const i = mx - OX, j = my - OY;
      let hh, ci = -1;
      if (i < 0 || j < 0 || i >= MW || j >= MH) hh = 26; else { ci = j * MW + i; hh = mH[ci]; }
      if (hh <= hmax) continue;
      hmax = hh;
      const top = hor - (hh - eye) * F / perp;
      if (top >= occ) continue;
      const bot = hor + eye * F / perp;
      const y0 = Math.max(VT, Math.ceil(top - 0.5)), y1 = Math.min(occ, VB, Math.ceil(bot - 0.5));
      let wallX = side === 0 ? cy + perp * rdy : cx + perp * rdx; wallX -= Math.floor(wallX);
      let u = Math.min(TS - 1, (wallX * TS) | 0); if (side === 0 ? rdx > 0 : rdy < 0) u = TS - 1 - u;
      const st = ci >= 0 ? mS[ci] : ((mx * 7 + my * 3) & 7) % NSTY, vv = ci >= 0 ? mV[ci] : 0;
      const store = STORE[vv & 3], sign = (vv & 8) ? SIGN[(vv >> 4) & 3] : null;
      const up0 = UP[st], up1 = UPL[st], litR = LITR[st], corn = CORN[st];
      const fog = fogOf(perp), fl = fog | 0, ff = (fog - fl) * 16, sh = side * FOGL;
      const k = perp / F;
      let wh = eye + (hor - (y0 + 0.5)) * k, lastF = -1, lit = false;
      for (let y = y0; y < y1; y++, wh -= k) {
        let idx;
        if (hh - wh < 0.14) idx = hh - wh < 0.035 ? IX.s3 : corn;
        else if (wh < 1) idx = store[(31 - Math.max(0, (wh * 32) | 0)) * TS + u];
        else {
          const fi = wh | 0, ty = 31 - (((wh - fi) * 32) | 0);
          if (fi !== lastF) { lastF = fi; lit = hsh(mx, my, fi * 8 + (u >> 3)) < litR; }
          const sv = sign && fi >= 1 && fi <= 3 ? sign[ty * TS + u] : 255;
          idx = sv !== 255 ? sv : (lit ? up1 : up0)[ty * TS + u];
        }
        U32[(y - VT) * W + x] = LUT[(sh + fl + (BAY[(y & 3) * 4 + (x & 3)] < ff ? 1 : 0)) * NP + idx];
      }
      occ = Math.min(occ, y0);
      if (no < OK) { OD[x * OK + no] = perp; OT[x * OK + no] = occ; no++; }
      if (occ <= VT) break;
    }
    ON[x] = no;
  }
  bufG.putImageData(IMG, 0, 0);
}
// How much of a billboard (base at p, from project) the facades leave showing, column by column:
// 0 hidden, 1 cut, 2 whole. The bottom of each column goes in CB for drawBill.
const CB = new Float32Array(W), BIAS = 0.15;
function clipBill(p, w, h) {
  const left = p.sx - w / 2, top = p.sy - h, bot = p.sy;
  const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W, Math.ceil(left + w));
  if (x1 <= x0 || top > VB || bot < VT) return 0;
  const d = p.depth - BIAS;
  let any = false, cut = false;
  for (let x = x0; x < x1; x++) {
    const b = Math.min(bot, occAt(x, d));
    CB[x] = b;
    if (b > top + 0.5 && b > VT) any = true;
    if (b < bot) cut = true;
  }
  return any ? (cut ? 1 : 2) : 0;
}
// Draw a billboard clipped behind the facades. st is clipBill's answer for this sprite.
function drawBill(g, img, p, w, h, st) {
  const left = p.sx - w / 2, top = p.sy - h;
  if (st === 2) { g.drawImage(img, left, top, w, h); return; }
  const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(W, Math.ceil(left + w)), sw = img.width / w;
  for (let x = x0; x < x1; x++) {
    const bot = CB[x];
    if (bot <= top + 0.5) continue;
    const sx = Math.max(0, Math.min(img.width - sw, (x - left) * sw));
    g.drawImage(img, sx, 0, sw, img.height * (bot - top) / h, x, top, 1, bot - top);
  }
}
// The clear part of the canopy: inside the pillars, under the top beam, over the dash and arms.
const winL = y => Math.max(y < 74 ? 32 - (y - 22) * 0.37 : 13 - (y - 74) * 0.25, y > 121 ? 64 : 0);
const inWin = (x, y, pad = 0) => y >= 24 + pad && y <= 138 - pad && x >= winL(y) + 3 + pad && x <= W - winL(y) - 3 - pad;

// ----------------------------------------------------------------- enemies
const KIND = {
  crawler: { ww: 1.9, hp: 3, pts: 150, name: 'CRAWLER' },
  walker: { ww: 2.0, hp: 12, pts: 450, name: 'RIOT WALKER' },
  turret: { ww: 1.3, hp: 4, pts: 150, name: 'TURRET' },
  drone: { ww: 0.95, hp: 1, pts: 100, name: 'DRONE' },
  cruiser: { ww: 2.0, hp: 3, pts: 250, name: 'CRUISER' },
  gunship: { ww: 3.6, hp: 16, pts: 800, name: 'GUNSHIP' },
  supply: { ww: 1.0, hp: 1, pts: 50, name: 'SUPPLY' },
  warden: { ww: 5.0, hp: 120, pts: 3000, name: 'WARDEN' },
  bolt: { ww: 0.42, hp: 1, pts: 25, name: 'PLASMA', proj: true },
  missile: { ww: 0.5, hp: 2, pts: 50, name: 'MISSILE', proj: true },
};
// Waves along the route, by path distance. They show up about 14 tiles ahead.
const WAVES = [
  { s: 9, k: 'crawler', n: 2 }, { s: 16, k: 'drone', n: 3 }, { s: 23, k: 'turret', n: 2 }, { s: 26, k: 'crawler', n: 1 },
  { s: 31, k: 'cruiser', n: 1 }, { s: 41, k: 'walker', n: 1 }, { s: 44, k: 'drone', n: 3 }, { s: 50, k: 'supply' },
  { s: 55, k: 'gunship' }, { s: 62, k: 'crawler', n: 2 }, { s: 65, k: 'turret', n: 2 }, { s: 72, k: 'cruiser', n: 2 },
  { s: 76, k: 'drone', n: 3 }, { s: 80, k: 'walker', n: 2 }, { s: 86, k: 'supply' }, { s: 88, k: 'gunship' },
  { s: 92, k: 'drone', n: 4 }, { s: 96, k: 'cruiser', n: 2 }, { s: 99, k: 'crawler', n: 3 }, { s: 104, k: 'supply' },
];
// The Warden stands in the plaza mouth; the mech stops between the last two blocks to fight it.
const W_STOP = LEN - 13, W_AT = LEN - 3;

export default {
  id: 'mech', track: 2, song: 's3030', name: '3030', title: 'MECH BREAKOUT',
  blurb: "Prisoner Zero has hijacked a security mech. Walk it through the city to the Automator's lab while the whole planet hunts you.",
  how: ['◀▲▼▶ AIM', 'Ⓐ LASERS (HOLD)', 'Ⓑ ROCKETS', 'SHOOT THEIR SHOTS'],
  par: [6000, 10000, 12500, 14000],
  make(ctx) {
    const A = art(), R = ctx.rng;
    const pops = Pops(), sparks = Particles();
    let t = 0, s = 0, phi = 0, lastStep = 0, score = 0, hp = MAXHP, inv = 0, done = false, endT = 0, dead = false;
    let rx = 128, ry = 92, aimT = 0, heat = 0, hot = false, laserT = 0, gun = 0, rockets = 4, reload = 0, rocketT = 0;
    let kills = 0, downs = 0, shots = 0, hitsL = 0, taken = 0, hitFlash = 0, warn = 0, staggers = 0;
    let warden = null, wardenDown = false, wardenBoomT = 0, arrived = 0, beamFx = 0, look = 0;
    const ents = [], beams = [], cracks = [], waves = WAVES.map(w => ({ ...w }));
    let targets = [], lock = null;
    const cam = { x: 0, y: 0, a: 0, h: CH, hor: HOR, dx: 0, dy: 1, rx: 1, ry: 0 };
    // Flying traffic above the streets, just for the look of it.
    const traffic = [];
    for (let i = 0; i < 26; i++) {
      const ns = i % 2 === 0, k = (hsh(i, 1, 9) * 6 | 0) - 1, sp = (hsh(i, 2, 9) < 0.5 ? -1 : 1) * (3 + hsh(i, 3, 9) * 4);
      traffic.push({ ns, c: 12 * k + 2 + (sp > 0 ? 0.8 : -0.8), p: hsh(i, 4, 9) * 140, sp, alt: 7 + hsh(i, 5, 9) * 6 });
    }

    function setCam() {
      const p = pathAt(s), ahead = pathAt(s + 0.5);
      const walking = !(warden && !wardenDown && s >= W_STOP - 0.01) && !arrived;
      const bob = Math.abs(Math.sin(phi));
      cam.x = p.x; cam.y = p.y;
      cam.a = ahead.a + (walking ? Math.sin(phi) * 0.008 : Math.sin(t * 0.8) * 0.004);
      cam.dx = Math.cos(cam.a); cam.dy = Math.sin(cam.a); cam.rx = cam.dy; cam.ry = -cam.dx;
      cam.h = CH - (walking ? 0.06 * (1 - bob) : 0);
      cam.hor = HOR - (walking ? 1.6 * (1 - bob) : 0) + (wardenDown ? Math.max(0, Math.min(1, (s - (LEN - 10)) / 10)) * 34 : 0) + look;
    }
    function project(x, y, alt) {
      const ddx = x - cam.x, ddy = y - cam.y, depth = ddx * cam.dx + ddy * cam.dy;
      if (depth < 0.25) return null;
      const k = F / depth;
      return { depth, sx: W / 2 + (ddx * cam.rx + ddy * cam.ry) * k, sy: cam.hor - (alt - cam.h) * k, k };
    }
    const sprOf = e => { const fr = A[e.k]; return Array.isArray(fr) ? fr[(e.t * (e.k === 'drone' || e.k === 'supply' || e.k === 'gunship' ? 14 : 4) | 0) % fr.length] : fr; };
    const hOf = e => { const c = sprOf(e); return e.ww * c.height / c.width; };
    const center = e => ({ x: e.x, y: e.y, z: e.alt + hOf(e) / 2 });
    // Line of sight from the cockpit to a point, marching through the height map.
    function los(x, y, z) {
      const ddx = x - cam.x, ddy = y - cam.y, dz = z - cam.h, d = Math.hypot(ddx, ddy), n = Math.ceil(d / 0.35);
      for (let i = 1; i < n; i++) { const u = i / n; if (heightAt(cam.x + ddx * u, cam.y + ddy * u) > cam.h + dz * u) return false; }
      return true;
    }
    // Pull a free flyer back inside the canopy window, at the same depth.
    function keepInView(e, pad) {
      const hh = hOf(e), ddx = e.x - cam.x, ddy = e.y - cam.y, a = ddx * cam.dx + ddy * cam.dy;
      if (a < 0.3) return;
      const k = F / a, sx = W / 2 + (ddx * cam.rx + ddy * cam.ry) * k, sy = cam.hor - (e.alt + hh / 2 - cam.h) * k;
      const y = Math.max(24 + pad, Math.min(138 - pad, sy)), L = winL(y) + 3 + pad, x = Math.max(L, Math.min(W - L, sx));
      if (x === sx && y === sy) return;
      const sd = (x - W / 2) / k;
      e.x = cam.x + cam.dx * a + cam.rx * sd; e.y = cam.y + cam.dy * a + cam.ry * sd; e.alt = cam.h + (cam.hor - y) / k - hh / 2;
    }
    // Is this point, projected, in the clear part of the canopy?
    function onGlass(x, y, z) { const q = project(x, y, z); return !!q && q.depth >= 0.3 && inWin(q.sx, q.sy); }
    function spawn(k, o) { const K = KIND[k]; const e = Object.assign({ k, hp: K.hp, ww: K.ww, t: R() * 3, fire: 1.4 + R() * 1.5, flash: 0, alt: 0, life: 0 }, o); ents.push(e); return e; }
    function place(e) { const p = streetPt(e.ps, e.lat); e.x = p.x; e.y = p.y; }
    function spawnWave(w) {
      const n = w.n || 1;
      for (let i = 0; i < n; i++) {
        const lat = n === 1 ? (R() - 0.5) * 1.2 : -0.95 + 1.9 * i / (n - 1) + (R() - 0.5) * 0.2;
        if (w.k === 'crawler') place(spawn('crawler', { ps: w.s + 5 + i * 1.5, lat }));
        else if (w.k === 'turret') place(spawn('turret', { ps: w.s + 6 + i * 2, lat: i % 2 ? 1.3 : -1.3 }));
        else if (w.k === 'walker') place(spawn('walker', { ps: w.s + 8 + i * 2, lat: n === 1 ? 0 : (i ? 0.9 : -0.9), hold: 0 }));
        else if (w.k === 'drone') place(spawn('drone', { ps: w.s + 12 + i * 1.2, lat: (R() - 0.5) * 2.6, alt: 1.8 + R() * 2.2, ph: R() * 6, dive: false }));
        else if (w.k === 'cruiser') place(spawn('cruiser', { ps: w.s + 20 + i * 4, lat: i % 2 ? 0.7 : -0.7, alt: 1.2, fired: false }));
        else if (w.k === 'gunship') place(spawn('gunship', { ps: w.s + 13, lat: 0, alt: 2.8, life: 0 }));
        else if (w.k === 'supply') place(spawn('supply', { ps: w.s + 12, lat: -0.8, alt: 3.2, ph: R() * 6 }));
      }
    }
    // Enemy fire at the cockpit. Bolts fly straight at where you will be; missiles home.
    function fireAt(e, kind, ox = 0, oz = 0) {
      const c = center(e), sx = c.x + cam.rx * ox, sy = c.y + cam.ry * ox, sz = c.z + oz;
      const sp = kind === 'bolt' ? 7.2 : 5.3, d0 = Math.hypot(cam.x - sx, cam.y - sy, cam.h - sz), lead = WALK * d0 / sp * 0.9;
      const tx = cam.x + cam.dx * lead, ty = cam.y + cam.dy * lead, tz = CH - 0.1, d = Math.hypot(tx - sx, ty - sy, tz - sz);
      const b = spawn(kind, { x: sx, y: sy, alt: sz, vx: (tx - sx) / d * sp, vy: (ty - sy) / d * sp, vz: (tz - sz) / d * sp, proj: true, t: 0, sp });
      b.alt = sz - hOf(b) / 2;
      ctx.sfx(kind === 'bolt' ? 'zap' : 'whoosh', 0.45);
    }
    function boom(x, y, z, size, n = 1) {
      for (let i = 0; i < n; i++) ents.push({ k: 'boomfx', x: x + (R() - 0.5) * size * 0.6 * (n > 1), y: y + (R() - 0.5) * size * 0.6 * (n > 1), alt: z - size / 2 + (R() - 0.5) * size * 0.5 * (n > 1), ww: size * (0.8 + R() * 0.4), t: -i * 0.09, life: 0.55, fx: true });
    }
    function hurtE(e, dmg) {
      if (e.dead) return;
      if (e.shield) { e.flash = 0.03; if ((t * 10 | 0) % 4 === 0 && e.p) pops.add('SHIELD', e.p.sx, e.p.y0 + 8, P.cyan, 0.4); return; }
      e.hp -= dmg; e.flash = e === warden ? (dmg >= 3 ? 0.12 : e.flash) : dmg >= 3 ? 0.12 : 0.05;
      if (e === warden && warden.charge > 0) warden.chargeDmg += dmg;
      if (e.hp > 0) return;
      e.dead = true;
      const c = center(e), K = KIND[e.k];
      score += K.pts;
      const p = project(c.x, c.y, c.z);
      if (K.proj) { downs++; boom(c.x, c.y, c.z, 0.7); ctx.sfx('brick', 0.7); if (p) pops.add('+' + K.pts, p.sx, p.sy - 6, P.ice, 0.5); return; }
      if (e.k === 'supply') { hp = Math.min(MAXHP, hp + 3); rockets = 4; reload = 0; ctx.sfx('power'); if (p) pops.add('REPAIR +3', p.sx, p.sy - 10, P.lime, 1.1); boom(c.x, c.y, c.z, 0.9); return; }
      kills++;
      const big = e.k === 'walker' ? 3 : e.k === 'gunship' ? 4 : 1;
      boom(c.x, c.y, c.z, e.ww * (big > 1 ? 0.8 : 1.3), big);
      ctx.sfx('boom', big > 1 ? 1 : 0.65); ctx.shake(big > 1 ? 4 : 2);
      if (p) pops.add('+' + K.pts, p.sx, p.sy - p.k * hOf(e) / 2 - 8, P.amber, 0.9);
      if (e === warden) { wardenDown = true; wardenBoomT = 1.8; ctx.flash(0.7); ctx.shake(8); }
    }
    function hurt(n, why) {
      if (inv > 0 || done) return;
      if (inst.god) { inst.log.push(why + '@' + Math.round(s)); return; }
      hp -= n; taken++; inv = 0.8; hitFlash = 1; ctx.sfx('hurt'); ctx.shake(5);
      inst.log.push(why + '@' + Math.round(s));
      for (let i = 0; i < n; i++) {
        const x0 = 40 + R() * 176, y0 = 30 + R() * 90, segs = [];
        let x = x0, y = y0;
        for (let k = 0; k < 4 + (R() * 3 | 0); k++) { const a = R() * 6.28, l = 6 + R() * 14; segs.push([x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]); if (R() < 0.6) { x += Math.cos(a) * l; y += Math.sin(a) * l; } }
        cracks.push(segs); if (cracks.length > 7) cracks.shift();
      }
      sparks.burst(30 + R() * 196, 156, 14, [P.amber, P.cream, P.orange], 90, 0.5, 220);
      if (hp <= 0) { hp = 0; dead = true; done = true; endT = 0; ctx.sfx('boom'); ctx.flash(0.6); }
    }
    // The Warden's core on screen: [x, y, radius].
    function coreAt() {
      const p = warden && warden.p;
      if (!p || p.x1 === undefined) return null;
      const k = (p.x1 - p.x0) / 112;
      return [p.x0 + 56 * k, p.y0 + 58 * k, 8 * k];
    }
    function lines() { return [`DESTROYED   ${kills}`, `SHOTS DOWNED ${downs}`, `ARMOR LEFT  ${hp}/${MAXHP}`, `ACCURACY    ${shots ? Math.round(100 * hitsL / shots) : 0}%`, wardenDown ? 'WARDEN DOWN' : 'WARDEN STANDING']; }

    const inst = {
      result: null, log: [],
      get rounds() { return { s, len: LEN, hp, kills, ents: ents.length }; },
      dbg: () => ({ ents, cam, targets, inWin }),
      update(dt) {
        t += dt;
        if (done) {
          endT += dt;
          if (!inst.result && endT > (dead ? 1.2 : 1.4)) {
            if (dead) inst.result = { win: false, score, lines: lines() };
            else {
              const ab = hp * 300, acc = Math.round(1500 * (shots ? hitsL / shots : 0));
              score += ab + acc;
              inst.result = { win: true, score, lines: [...lines().slice(0, 4), `ARMOR +${ab}  AIM +${acc}`] };
            }
          }
          sparks.update(dt); pops.update(dt);
          for (const e of ents) if (e.fx) e.t += dt;
          return;
        }
        // Walk the route.
        const stopAt = warden && !wardenDown ? W_STOP : LEN;
        const turning = CORNERS.some(c => s > c.s && s < c.s + c.len);
        const v = s < stopAt ? WALK * (turning ? 0.8 : 1) : 0;
        s = Math.min(stopAt, s + v * dt);
        if (v > 0) {
          phi += dt * Math.PI * 1.6 * (v / WALK);
          const st = Math.floor(phi / Math.PI);
          if (st !== lastStep) { lastStep = st; ctx.sfx('stomp'); ctx.shake(1.2); }
        } else phi = Math.round(phi / Math.PI) * Math.PI;
        look += (((warden && !wardenDown && s >= W_STOP - 4) ? 27 : 0) - look) * Math.min(1, dt * 1.5);
        setCam();
        // Waves and the Warden.
        while (waves.length && s >= waves[0].s - 14) spawnWave(waves.shift());
        if (!warden && s >= W_STOP - 12) {
          warden = spawn('warden', { ps: W_AT + 9, lat: 0, cd: 2.5, n: 0, charge: 0, chargeDmg: 0, stun: 0, salvo: 0, salvoT: 0, shield: true, stompT: 0 });
          place(warden); warn = 2.6; ctx.sfx('alarm');
        }
        warn = Math.max(0, warn - dt); hitFlash = Math.max(0, hitFlash - dt * 3); beamFx = Math.max(0, beamFx - dt);
        if (wardenBoomT > 0) {
          wardenBoomT -= dt;
          if ((wardenBoomT * 10 | 0) !== ((wardenBoomT + dt) * 10 | 0)) { const c = center(warden); boom(c.x + (R() - 0.5) * 3, c.y, c.z + (R() - 0.5) * 4, 2.2); ctx.sfx('boom', 0.6); }
        }
        // Enemies.
        for (const e of ents) {
          if (e.dead) continue;
          e.t += dt; e.flash = Math.max(0, e.flash - dt);
          if (e.fx || e.mine) continue;
          const dist = Math.hypot(e.x - cam.x, e.y - cam.y);
          const ahead = (e.x - cam.x) * cam.dx + (e.y - cam.y) * cam.dy;
          // Only from something in plain view on the glass, so it can be shot first.
          const canFire = () => e.seen && ahead > 2 && ahead < 22;
          if (e.proj) {
            if (e.k === 'missile') {
              const ddx = cam.x - e.x, ddy = cam.y - e.y, ddz = cam.h - (e.alt + 0.25), d = Math.hypot(ddx, ddy, ddz) || 1, k = Math.min(1, 2.4 * dt);
              e.vx += (ddx / d * e.sp - e.vx) * k; e.vy += (ddy / d * e.sp - e.vy) * k; e.vz += (ddz / d * e.sp - e.vz) * k;
              if ((e.t * 30 | 0) % 2) ents.push({ k: 'smokefx', x: e.x, y: e.y, alt: e.alt, ww: 0.35, t: 0, life: 0.5, fx: true });
            }
            e.x += e.vx * dt; e.y += e.vy * dt; e.alt += e.vz * dt;
            const cz = e.alt + 0.22, dd = Math.hypot(cam.x - e.x, cam.y - e.y, cam.h - cz);
            if (dd < 0.7) { e.dead = true; if (onGlass(e.x, e.y, cz)) hurt(1, e.k); else sparks.burst(e.k === 'bolt' ? 40 : 216, 120, 4, [P.s3, P.amber], 50, 0.3, 60); continue; }
            if (heightAt(e.x, e.y) > cz || e.alt < -0.2 || e.t > 6 || ahead < -1) { e.dead = true; if (ahead > 0) boom(e.x, e.y, cz, 0.6); }
            continue;
          }
          switch (e.k) {
            case 'crawler':
              // Close in; within leaping range it springs at the canopy (only when you can see it).
              if (!e.leap) {
                e.ps -= 0.7 * dt;
                if (e.ps - s < 4.2) { if (e.seen) { e.leap = true; e.l0 = e.lat; ctx.sfx('whoosh', 0.5); } else e.ps = s + 4.2; }
              } else {
                e.ps -= 1.4 * dt;
                const u = Math.max(0, Math.min(1, (4.2 - (e.ps - s)) / 2.0));
                e.lat = e.l0 * (1 - u); e.alt = Math.sin(u * Math.PI * 0.5) * 1.2;
                if (u >= 1) { place(e); e.dead = true; hurt(1, 'ram'); boom(e.x, e.y, 1.5, 0.7); ctx.sfx('boom', 0.7); break; }
              }
              place(e);
              if (!e.leap && (e.fire -= dt) <= 0) { if (canFire()) { e.fire = 2.4 + R(); fireAt(e, 'bolt'); } else e.fire = 0.3; }
              break;
            case 'turret':
              place(e);
              if (e.ps - s < 0.5) { e.dead = true; break; }
              if ((e.fire -= dt) <= 0) { if (canFire()) { e.fire = 2.2 + R(); fireAt(e, 'bolt'); } else e.fire = 0.3; }
              break;
            case 'walker':
              e.hold += dt;
              if (e.hold < 18) e.ps = Math.max(e.ps, s + 8.5);
              place(e);
              if (e.ps - s < 2.8) { if (!e.seen) { e.ps = s + 2.8; place(e); } else { e.dead = true; hurt(2, 'walker'); boom(e.x, e.y, 1.2, 1.0, 2); ctx.sfx('boom'); break; } }
              if ((e.fire -= dt) <= 0) { if (canFire()) { e.fire = 3.4 + R(); fireAt(e, 'missile', -0.7, 0.6); fireAt(e, 'missile', 0.7, 0.6); } else e.fire = 0.3; }
              break;
            case 'drone': {
              if (!e.dive) {
                // Down the street until it is close and in plain view, then the dive.
                e.ps -= (e.t < 2.5 ? 1.4 : 2.4) * dt; e.lat = Math.max(-1.45, Math.min(1.45, e.lat + Math.sin(e.t * 2.2 + e.ph) * 1.6 * dt)); e.alt += Math.sin(e.t * 3 + e.ph) * 0.4 * dt; place(e);
                e.alt = Math.min(e.alt, cam.h + 0.26 * Math.max(0, e.ps - s) - 0.3);
                if (e.ps - s < 6 && e.seen) e.dive = true;
                if (e.ps < s + 0.5) e.dead = true;
                break;
              }
              const ddx = cam.x - e.x, ddy = cam.y - e.y, ddz = cam.h - 0.1 - hOf(e) / 2 - e.alt, d = Math.hypot(ddx, ddy, ddz) || 1;
              const wob = Math.sin(e.t * 3 + e.ph) * 1.6;
              const dsp = e.t < 2.5 ? 2.0 : 3.0;
              e.x += (ddx / d * dsp + cam.rx * wob) * dt; e.y += (ddy / d * dsp + cam.ry * wob) * dt; e.alt += ddz / d * dsp * dt * 0.6;
              keepInView(e, 10);
              if (heightAt(e.x, e.y) > e.alt + 0.3) { e.dead = true; boom(e.x, e.y, e.alt + 0.3, 0.8); break; }
              if (d < 1.1) { e.dead = true; hurt(1, 'drone'); ctx.sfx('boom', 0.6); }
              if (ahead < -1) e.dead = true;
              break;
            }
            case 'cruiser':
              e.ps -= 7 * dt; place(e);
              if (!e.fired && e.ps - s < 11) { e.fired = true; if (canFire()) fireAt(e, 'bolt'); }
              if (e.ps - s < 4) e.alt += 7 * dt;
              if (e.ps < s - 1) e.dead = true;
              break;
            case 'gunship':
              e.life += dt; if (warden && e.life < 26) e.life = 26;
              if (e.life < 26) { e.ps = s + 11.5 + Math.sin(e.t * 0.5) * 1.0; e.lat = Math.sin(e.t * 0.7) * 0.15; e.alt = 2.8 + Math.sin(e.t * 1.3) * 0.3; }
              else { e.alt += 3 * dt; if (e.alt > 16) e.dead = true; }
              place(e);
              if ((e.fire -= dt) <= 0 && e.life < 26) { if (e.seen) { e.fire = 4.0; e.salvo = 4; e.salvoT = 0; } else e.fire = 0.3; }
              if (e.salvo > 0 && (e.salvoT -= dt) <= 0) { e.salvo--; e.salvoT = 0.3; if (canFire()) fireAt(e, 'missile', (e.salvo - 1.5) * 0.9, -0.4); }
              break;
            case 'supply':
              e.ps -= 0.9 * dt; e.lat = Math.sin(e.t * 0.9 + e.ph) * 0.9; place(e);
              if (e.ps < s) e.dead = true;
              break;
            case 'warden': {
              if (e.ps > W_AT) { e.ps = Math.max(W_AT, e.ps - 1.5 * dt); if ((e.stompT -= dt) <= 0) { e.stompT = 0.7; ctx.shake(2); ctx.sfx('stomp', 1.4); } }
              e.lat = Math.sin(e.t * 0.45) * 0.8; place(e);
              const wasShield = e.shield;
              e.shield = s < W_STOP - 0.05 || e.ps > W_AT + 0.05;
              if (wasShield && !e.shield) { ctx.sfx('glitch'); const p = project(e.x, e.y, 4); if (p) pops.add('SHIELD DOWN', p.sx, p.sy, P.lime, 1.4); }
              if (e.shield || !e.seen) break;
              if (e.stun > 0) { e.stun -= dt; break; }
              if (e.charge > 0) {
                e.charge -= dt;
                if (e.chargeDmg >= 8) { e.charge = 0; e.stun = 1.4; staggers++; score += 300; const p = project(e.x, e.y, 3); if (p) pops.add('STAGGER! +300', p.sx, p.sy, P.lime, 1.2); ctx.sfx('perfect'); }
                else if (e.charge <= 0) { beamFx = 0.35; ctx.flash(0.5); ctx.sfx('boom'); inv = 0; hurt(2, 'beam'); }
                break;
              }
              if (e.salvo > 0 && (e.salvoT -= dt) <= 0) { e.salvo--; e.salvoT = 0.24; fireAt(e, e.mode === 'spread' ? 'bolt' : 'missile', (e.salvo % 2 ? 1 : -1) * (e.mode === 'spread' ? 2.2 : 2.0), e.mode === 'spread' ? -0.4 : 1.4); }
              if (e.salvo <= 0 && (e.cd -= dt) <= 0 && warn <= 0) {
                const pat = ['salvo', 'spread', 'salvo', 'beam'][e.n++ % 4];
                e.cd = e.hp > 35 ? 3.0 : 2.3;
                if (pat === 'beam') { e.charge = 2.6; e.chargeDmg = 0; ctx.sfx('alarm', 0.6); }
                else { e.mode = pat; e.salvo = pat === 'spread' ? 6 : 4; e.salvoT = 0; }
              }
              break;
            }
          }
        }
        // Flying traffic.
        for (const c of traffic) { c.p += c.sp * dt; if (c.p > 140) c.p -= 140; if (c.p < 0) c.p += 140; }
        // Smoke and explosions run out.
        for (const e of ents) if (e.fx && e.t > e.life) e.dead = true;
        // Targets: everything shootable in view with a clear line.
        targets = [];
        for (const e of ents) {
          if (e.dead || e.fx || e.mine) { e.p = null; continue; }
          const hh = hOf(e), p = project(e.x, e.y, e.alt);
          e.p = p; e.seen = false;
          if (!p || p.depth > 34) continue;
          const w = e.ww * p.k, h = hh * p.k;
          p.x0 = p.sx - w / 2; p.x1 = p.sx + w / 2; p.y1 = p.sy; p.y0 = p.sy - h;
          if (p.x1 < 8 || p.x0 > W - 8 || p.y1 < VT + 8 || p.y0 > 140) continue;
          const mid = los(e.x, e.y, e.alt + hh * 0.5);
          e.seen = mid && inWin(p.sx, (p.y0 + p.y1) / 2);
          if (!mid && !los(e.x, e.y, e.alt + hh * 0.9)) continue;
          targets.push(e);
        }
        // Aim.
        const [ax, ay] = ctx.I.axis();
        aimT = ax || ay ? aimT + dt : 0;
        const sp = 115 + Math.min(1, aimT / 0.3) * 105;
        rx = Math.max(8, Math.min(248, rx + ax * sp * dt)); ry = Math.max(VT + 8, Math.min(140, ry + ay * sp * dt));
        lock = null; let ld = 1e9;
        for (const e of targets) {
          const p = e.p, m = Math.max(3, 9 - (p.x1 - p.x0) / 3);
          if (rx >= p.x0 - m && rx <= p.x1 + m && ry >= p.y0 - m && ry <= p.y1 + m && p.depth < ld) { ld = p.depth; lock = e; }
        }
        if (!ax && !ay) {
          // A gentle pull toward whatever the reticle is already sitting near.
          let near = lock, nd = 18;
          if (!near) for (const e of targets) { const d = Math.hypot(e.p.sx - rx, (e.p.y0 + e.p.y1) / 2 - ry); if (d < nd) { nd = d; near = e; } }
          if (near) { const cc = near === warden ? coreAt() : null, tx = cc ? cc[0] : near.p.sx, ty = cc ? cc[1] : (near.p.y0 + near.p.y1) / 2; rx += (tx - rx) * Math.min(1, dt * 3); ry += (ty - ry) * Math.min(1, dt * 3); }
        }
        // Lasers: hold Ⓐ. They heat up; overheat and they lock out until cool.
        laserT -= dt; rocketT -= dt;
        const firing = ctx.I.down('a') && !hot;
        if (firing && laserT <= 0) {
          laserT = 0.09; heat += 0.05; shots++; gun = (gun + 1) % 4;
          beams.push({ m: MUZ[gun], x: rx + (R() - 0.5) * 2, y: ry + (R() - 0.5) * 2, t: 0.07 });
          ctx.sfx('laser', 0.5);
          if (lock && lock === warden && !warden.shield) {
            hitsL++;
            const core = coreAt();
            if (core && Math.hypot(rx - core[0], ry - core[1]) < core[2] + 2) { hurtE(lock, 1); sparks.burst(rx, ry, 6, [P.white, P.amber, P.red], 70, 0.3, 40); }
            else { hurtE(lock, 0.15); sparks.burst(rx, ry, 3, [P.s3, P.s4], 50, 0.2, 80); if ((t * 6 | 0) % 5 === 0) pops.add('ARMORED', rx, ry - 10, P.s3, 0.4); }
          } else if (lock) { hitsL++; hurtE(lock, 1); sparks.burst(rx, ry, 5, [P.ice, P.white, P.cyan], 60, 0.25, 40); }
          else sparks.burst(rx, ry, 3, [P.cyan, P.s3], 40, 0.2, 60);
          if (heat >= 1) { heat = 1; hot = true; ctx.sfx('miss'); }
        }
        if (!firing) heat = Math.max(0, heat - dt * (hot ? 0.42 : 0.55));
        if (hot && heat <= 0.3) hot = false;
        // Rockets: tap Ⓑ. Four in the pod, one back every 1.5 s.
        if (ctx.I.hit('b') && rockets > 0 && rocketT <= 0) {
          rockets--; rocketT = 0.22;
          const ox = cam.x + cam.rx * 0.6 + cam.dx * 0.3, oy = cam.y + cam.ry * 0.6 + cam.dy * 0.3, oz = cam.h + 0.55;
          const cx2 = 2 * rx / W - 1, ddx = cam.dx + cam.rx * TANF * cx2, ddy = cam.dy + cam.ry * TANF * cx2, ddz = (cam.hor - ry) / F;
          const d = Math.hypot(ddx, ddy, ddz);
          ents.push({ k: 'rkt', x: ox, y: oy, alt: oz, vx: ddx / d * 15, vy: ddy / d * 15, vz: ddz / d * 15, tgt: lock, t: 0, ww: 0.35, mine: true });
          ctx.sfx('rocket'); ctx.shake(1.5);
        }
        if (rockets < 4) { reload += dt; if (reload >= 1.5) { reload = 0; rockets++; ctx.sfx('reload', 0.6); } }
        for (const r of ents) {
          if (r.k !== 'rkt' || r.dead) continue;
          r.t += dt;
          if (r.tgt && !r.tgt.dead) {
            const c = center(r.tgt), ddx = c.x - r.x, ddy = c.y - r.y, ddz = c.z - r.alt, d = Math.hypot(ddx, ddy, ddz) || 1, k = Math.min(1, 7 * dt);
            r.vx += (ddx / d * 15 - r.vx) * k; r.vy += (ddy / d * 15 - r.vy) * k; r.vz += (ddz / d * 15 - r.vz) * k;
          }
          r.x += r.vx * dt; r.y += r.vy * dt; r.alt += r.vz * dt;
          if ((r.t * 40 | 0) % 2 && r.t > 0.16) ents.push({ k: 'smokefx', x: r.x, y: r.y, alt: r.alt - 0.15, ww: 0.45, t: 0, life: 0.6, fx: true });
          let hitE = null;
          for (const e of ents) {
            if (e.dead || e.fx || e.mine || !KIND[e.k]) continue;
            const c = center(e);
            if (Math.hypot(c.x - r.x, c.y - r.y, c.z - r.alt) < e.ww * 0.45 + 0.3) { hitE = e; break; }
          }
          if (hitE || heightAt(r.x, r.y) > r.alt || r.alt < 0 || r.t > 2.4) {
            r.dead = true;
            boom(r.x, r.y, r.alt, 1.6); ctx.sfx('boom', 0.8);
            if (hitE) hurtE(hitE, 7);
            for (const e of ents) {
              if (e === hitE || e.dead || e.fx || e.mine || !KIND[e.k]) continue;
              const c = center(e);
              if (Math.hypot(c.x - r.x, c.y - r.y, c.z - r.alt) < 1.8 + e.ww * 0.3) hurtE(e, 3);
            }
          }
        }
        for (const b of beams) b.t -= dt;
        for (let i = beams.length - 1; i >= 0; i--) if (beams[i].t <= 0) beams.splice(i, 1);
        for (let i = ents.length - 1; i >= 0; i--) if (ents[i].dead) ents.splice(i, 1);
        inv = Math.max(0, inv - dt);
        sparks.update(dt); pops.update(dt);
        // Arrive at the lab.
        if (wardenDown && s >= LEN - 0.01 && !done) { arrived = 1; done = true; endT = 0; ctx.sfx('power'); }
      },

      draw(g) {
        if (!cam.dx && !cam.dy) setCam();
        drawSkyBox(g);
        render3D(cam);
        g.drawImage(bufC, 0, VT);
        drawWorld(g);
        drawShots(g);
        drawCockpit(g);
        topBar(g, 'TRACK 02  3030', score);
        if (warn > 0 && (t * 5 | 0) % 2) banner(g, 'WARNING', 60, P.red);
        if (hitFlash > 0) { g.globalAlpha = hitFlash * 0.35; rect(g, 0, VT, W, H - VT, P.red); g.globalAlpha = 1; }
        if (dead) {
          const k = Math.min(1, endT * 1.5);
          for (let y = VT; y < VB; y += 2) { g.globalAlpha = k * 0.6; rect(g, 0, y, W, 1, (y * 7 + (t * 60 | 0)) % 3 ? P.ink : P.s1); }
          g.globalAlpha = 1;
          if ((t * 4 | 0) % 2) text(g, 'SYSTEM FAILURE', W / 2, 80, P.red, { align: 'center', scale: 2, shadow: P.ink });
        }
        if (arrived) {
          const k = Math.min(1, endT * 1.2);
          if ((t * 3 | 0) % 2 || k < 1) text(g, 'DOCKING', W / 2, 28, P.lime, { align: 'center', scale: 2, shadow: P.ink });
        }
      },

      // Bot: chase incoming shots first, then the closest threat; lasers when locked, rockets on big things.
      auto() {
        const out = [];
        let best = null, bs = 1e9;
        for (const e of targets) {
          let sc = e.p.depth;
          if (KIND[e.k].proj) sc = e.p.depth * 0.4 - 8;
          else if (e.k === 'drone') sc -= 3;
          else if (e.k === 'crawler' && e.ps - s < 6) sc -= 4;
          else if (e.k === 'supply') sc -= 2;
          else if (e.k === 'warden' && e.charge > 0) sc -= 2;
          if (sc < bs) { bs = sc; best = e; }
        }
        const core = best === warden ? coreAt() : null;
        const tx = core ? core[0] : best ? best.p.sx : 128, ty = core ? core[1] : best ? Math.max(VT + 8, Math.min(140, (best.p.y0 + best.p.y1) / 2)) : 90;
        if (core) { const out2 = []; if (tx < rx - 1) out2.push('left'); else if (tx > rx + 1) out2.push('right'); if (ty < ry - 1) out2.push('up'); else if (ty > ry + 1) out2.push('down'); if (!hot && !warden.shield && Math.hypot(rx - tx, ry - ty) < core[2]) out2.push('a'); if (!warden.shield && rockets > 0 && (t * 60 | 0) % 2) out2.push('b'); return out2; }
        if (tx < rx - 2) out.push('left'); else if (tx > rx + 2) out.push('right');
        if (ty < ry - 2) out.push('up'); else if (ty > ry + 2) out.push('down');
        if (lock && !lock.shield && !hot && !(heat > 0.8 && !KIND[lock.k].proj)) out.push('a');
        const big = lock && !lock.shield && (lock.hp >= 5 || (lock.k === 'warden'));
        if (big && rockets > 0 && (t * 60 | 0) % 2) out.push('b');
        return out;
      },
    };

    // --------------------------------------------------------------- drawing
    function drawSkyBox(g) {
      const hor = Math.round(cam.hor);
      sky(g, VT, hor - VT + 6, [P.ink, P.deep, '#1a1030', '#2a1238', FOG]);
      // Stars and the moon sit at fixed bearings, so they swing past as you turn.
      const yaw = cam.a;
      const r = rng(31);
      for (let i = 0; i < 60; i++) {
        const b = r() * 6.283, el = 0.05 + r() * 0.5, tw = Math.sin(t * (1 + r() * 3) + i);
        let rel = b - yaw; rel -= Math.round(rel / 6.283) * 6.283;
        const x = W / 2 - rel * F, y = hor - el * F;
        if (x < 0 || x > W || y < VT) continue;
        px(g, x, y, tw > 0.5 ? P.white : tw > -0.3 ? P.s3 : P.s2);
      }
      const at = (b, el) => { let rel = b - yaw; rel -= Math.round(rel / 6.283) * 6.283; return [W / 2 - rel * F, hor - el * F]; };
      const [mx, my] = at(Math.PI / 2 + 0.55, 0.3);
      if (mx > -20 && mx < W + 20) { ellipse(g, mx, my, 9, 9, P.cream); ellipse(g, mx + 3, my - 2, 7, 7, '#f6e2b8'); }
      const [bx] = at(Math.PI / 2 + 0.08, 0);
      if (bx > -30 && bx < W + 30) g.drawImage(A.bank, Math.round(bx - 23), hor - 92);
      const [px2] = at(Math.PI / 2 - 0.6, 0);
      if (px2 > -40 && px2 < W + 40) g.drawImage(perisphere(10, [P.ink, '#160d22', '#1d1130', '#2a1238', P.indigo], P.magenta), Math.round(px2 - 30), hor - 34);
      // Searchlights hunting for you.
      for (let i = 0; i < 3; i++) {
        const [sx] = at(i * 2.1 + 0.4, 0);
        if (sx < -60 || sx > W + 60) continue;
        const a = -Math.PI / 2 + Math.sin(t * (0.5 + i * 0.2) + i * 2) * 0.55, l = 120;
        g.globalAlpha = 0.09; poly(g, [[sx, hor], [sx + Math.cos(a - 0.05) * l, hor + Math.sin(a - 0.05) * l], [sx + Math.cos(a + 0.05) * l, hor + Math.sin(a + 0.05) * l]], P.cream); g.globalAlpha = 1;
      }
      const sc = -yaw * F;
      drawStrip(g, skyline(301, 64, '#1a0f26', '#5a3f9e'), sc * 0.98, hor - 58);
      drawStrip(g, skyline(302, 44, '#140b1e', P.magenta, { tall: 1.2 }), sc, hor - 38);
    }

    function drawWorld(g) {
      const list = [];
      let culled = 0;
      const add = (c, x, y, alt, ww, glow, extra) => {
        const p = project(x, y, alt);
        if (!p || p.depth > 40) return;
        const w = ww * p.k, h = w * c.height / c.width;
        if (p.sx + w / 2 < 0 || p.sx - w / 2 > W || p.sy - h > VB || p.sy < VT) return;
        if (!clipBill(p, w, h)) { culled++; return; }
        list.push({ c, p, w, h, glow, extra });
      };
      for (const pr of A.props) {
        if (Math.abs(pr.x - cam.x) > 40 || Math.abs(pr.y - cam.y) > 40) continue;
        add(pr.c, pr.x, pr.y, pr.alt, pr.ww, pr.glow);
      }
      for (const c of traffic) {
        const x = c.ns ? c.c : OY + c.p, y = c.ns ? OY + c.p : c.c;
        add(A.traffic, c.ns ? x : x, c.ns ? y : y, c.alt, 1.4, true);
      }
      for (const e of ents) {
        if (e.k === 'boomfx') { if (e.t >= 0) add(A.boom[Math.min(6, (e.t / e.life * 7) | 0)], e.x, e.y, e.alt, e.ww, true); continue; }
        if (e.k === 'smokefx') { add(A.smoke[Math.min(3, (e.t / e.life * 4) | 0)], e.x, e.y, e.alt + e.t * 0.4, e.ww * (1 + e.t), false); continue; }
        if (e.k === 'rkt') { add(A.rocket[(e.t * 30 | 0) % 2], e.x, e.y, e.alt - 0.17, e.ww, true); continue; }
        const c = sprOf(e);
        add(e.flash > 0.04 && (t * 30 | 0) % 2 ? flat(c, P.white) : c, e.x, e.y, e.alt, e.ww, KIND[e.k].proj, e);
      }
      list.sort((a, b) => b.p.depth - a.p.depth);
      inst.drawn = list.length; inst.culled = culled;
      for (const it of list) {
        const e = it.extra;
        if (e && e.k === 'gunship' && !e.dead) {
          const gp = project(e.x, e.y, 0);
          if (gp) { const gw = 1.4 * gp.k; g.globalAlpha = 0.1; poly(g, [[it.p.sx - 2, it.p.sy - it.h * 0.25], [it.p.sx + 2, it.p.sy - it.h * 0.25], [gp.sx + gw, gp.sy], [gp.sx - gw, gp.sy]], P.cream); g.globalAlpha = 1; }
        }
        const lv = it.glow ? 0 : Math.round(fogOf(it.p.depth) / (FOGL - 1) * 4);
        drawBill(g, fogged(it.c, lv), it.p, it.w, it.h, clipBill(it.p, it.w, it.h));
        if (e === warden && warden && !warden.dead && warden.shield) {
          const cx = it.p.sx, cy = it.p.sy - it.h * 0.55, rx2 = it.w * 0.62, ry2 = it.h * 0.62;
          g.globalAlpha = 0.3 + 0.15 * Math.sin(t * 6);
          for (let a = 0; a < 6.283; a += 0.05) { const w2 = Math.sin(a * 6 + t * 3) > 0.6; px(g, cx + Math.cos(a) * rx2, cy + Math.sin(a) * ry2, w2 ? P.white : P.cyan); }
          g.globalAlpha = 1;
        }
        if (e === warden && warden && !warden.dead) {
          const k = it.w / 112, cx = it.p.sx - it.w / 2 + 56 * k, cy = it.p.sy - it.h + 58 * k;
          const ch = warden.charge > 0 ? 1 - warden.charge / 2.6 : 0;
          const r0 = (5 + ch * 5 + Math.sin(t * 8) * 1) * k;
          ellipse(g, cx, cy, r0 + 2 * k, r0 + 2 * k, ch ? P.red : P.teal); ellipse(g, cx, cy, r0, r0, ch ? (((t * 12) | 0) % 2 ? P.white : P.amber) : P.cyan); ellipse(g, cx, cy, r0 * 0.4, r0 * 0.4, P.white);
          if (ch) { g.globalAlpha = 0.2 + ch * 0.4; line(g, cx, cy, 128, 150, P.red); g.globalAlpha = 1; }
        }
      }
      if (beamFx > 0 && warden) {
        const p = warden.p;
        if (p) { const cy = (p.y0 + p.y1) / 2; g.globalAlpha = Math.min(1, beamFx * 4); poly(g, [[p.sx - 3, cy], [p.sx + 3, cy], [180, VB], [76, VB]], P.red); poly(g, [[p.sx - 1, cy], [p.sx + 1, cy], [150, VB], [106, VB]], P.cream); g.globalAlpha = 1; }
      }
    }

    function drawShots(g) {
      // Laser beams from the arm barrels to the reticle.
      for (const b of beams) {
        const [mx, my] = b.m;
        poly(g, [[mx, my - 2], [mx, my + 2], [b.x, b.y + 0.6], [b.x, b.y - 0.6]], P.cyan);
        line(g, mx, my, b.x, b.y, P.white);
        ellipse(g, mx, my, 4, 3, P.ice); ellipse(g, b.x, b.y, 3, 3, P.white);
      }
      sparks.draw(g);
      // Lock brackets.
      if (lock && lock.p) {
        const p = lock.p, k = (t * 6 | 0) % 2 ? 2 : 3, c = KIND[lock.k].proj ? P.amber : P.red;
        const x0 = p.x0 - k, x1 = p.x1 + k, y0 = Math.max(VT, p.y0 - k), y1 = p.y1 + k, l = 4;
        for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { rect(g, Math.min(x, x + sx * l), y, l, 1, c); rect(g, x, Math.min(y, y + sy * l), 1, l, c); }
        const nm = lock === warden ? '' : KIND[lock.k].name;
        if (nm) text(g, nm, Math.min(W - 4 - measure(nm), Math.max(4, x1 + 3)), Math.max(VT + 2, y0), c, { shadow: P.ink });
      }
      // Reticle.
      const c = hot ? (((t * 8) | 0) % 2 ? P.red : P.amber) : lock ? P.red : P.cyan, cx = Math.round(rx), cy = Math.round(ry);
      const rr = lock ? 8 : 11, sp = t * 2.5;
      for (let i = 0; i < 4; i++) { const a0 = sp + i * 1.5708; for (let a = a0; a < a0 + 0.9; a += 0.08) px(g, cx + Math.cos(a) * (rr + 4), cy + Math.sin(a) * (rr + 4), c); }
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { rect(g, cx + dx * rr - (dx < 0 ? 0 : 2), cy + dy * rr, 3, 1, c); rect(g, cx + dx * rr, cy + dy * rr - (dy < 0 ? 0 : 2), 1, 3, c); }
      rect(g, cx - 5, cy, 3, 1, c); rect(g, cx + 3, cy, 3, 1, c); rect(g, cx, cy - 5, 1, 3, c); rect(g, cx, cy + 3, 1, 3, c); px(g, cx, cy, P.white);
      for (let i = 0; i < 4; i++) rect(g, cx + rr + 7, cy - 6 + i * 3, 2, 2, i < rockets ? P.amber : P.s0);
      const hh = Math.round(heat * 12); rect(g, cx - rr - 8, cy - 6, 2, 12, P.s0); rect(g, cx - rr - 8, cy + 6 - hh, 2, hh, heat > 0.75 ? P.red : P.cyan);
      if (hot) text(g, 'OVERHEAT', cx, cy + rr + 7, P.red, { align: 'center', shadow: P.ink });
    }

    function drawCockpit(g) {
      // Glass: streaks, cracks.
      g.globalAlpha = 0.06; poly(g, [[60, VT], [74, VT], [20, 140], [6, 140]], P.white); poly(g, [[200, VT], [206, VT], [150, 140], [144, 140]], P.white); g.globalAlpha = 1;
      for (const cr of cracks) for (const [x0, y0, x1, y1] of cr) { g.globalAlpha = 0.55; line(g, x0, y0, x1, y1, P.ice); g.globalAlpha = 0.25; line(g, x0 + 1, y0, x1 + 1, y1, P.white); }
      g.globalAlpha = 1;
      // Muzzle glow while firing.
      for (const b of beams) { const [mx, my] = b.m; ellipse(g, mx, my, 3, 2, P.white); }
      g.drawImage(A.cockpit, 0, 0);
      if (heat > 0.4) for (const [mx, my] of MUZ) { g.globalAlpha = (heat - 0.4) * 1.4; px(g, mx - 3, my - 3, P.red); px(g, mx - 5, my - 3, P.orange); g.globalAlpha = 1; }
      if (hot && (t * 20 | 0) % 3 === 0) sparks.burst(MUZ[(t * 7 | 0) % 4][0], MUZ[0][1] - 4, 1, [P.s3, P.s2], 20, 0.6, -40);
      const beat = ctx.beat(), bf = beat - Math.floor(beat);
      // Compass tape on the top beam, with the lab marked.
      const yaw = cam.a;
      for (let k = -8; k <= 8; k++) {
        const a0 = Math.round(yaw / (Math.PI / 12)) * (Math.PI / 12) + k * Math.PI / 12, x = 128 - (a0 - yaw) * 40;
        if (x < 91 || x > 164) continue;
        const card = Math.round(mod(a0, 2 * Math.PI) / (Math.PI / 12)) % 24;
        if (card % 6 === 0) text(g, ['E', 'N', 'W', 'S'][card / 6], x - 2, 14, P.lime); else rect(g, x, card % 3 === 0 ? 17 : 18, 1, 2, P.forest);
      }
      let lb = Math.atan2(LAB.y - cam.y, LAB.x - cam.x) - yaw; lb -= Math.round(lb / 6.283) * 6.283;
      const lx = Math.max(91, Math.min(164, 128 - lb * 40)); rect(g, lx - 1, 15, 3, 1, P.magenta); px(g, lx, 16, P.magenta);
      rect(g, 128, 15, 1, 5, P.amber);
      // Beat lights along the beam.
      for (let i = 0; i < 8; i++) { const on = (Math.floor(beat) + i) % 8 < 2 && bf < 0.5; rect(g, 70 + (i < 4 ? i * 4 : 102 + (i - 4) * 4), 16, 2, 2, on ? (i % 2 ? P.magenta : P.cyan) : P.s0); }
      // ARMOR: a wireframe of the mech, parts dropping out red as the plating goes.
      const parts = [[22, 177, 18, 14], [13, 179, 6, 15], [43, 179, 6, 15], [22, 193, 6, 13], [34, 193, 6, 13], [26, 168, 10, 7]];
      parts.forEach(([x, y, w, h], i) => {
        const ok = hp > [0, 6, 5, 4, 3, 2][i] || (i === 0 && hp > 0);
        const c = ok ? P.lime : ((t * 4 | 0) % 2 ? P.red : P.blood);
        rect(g, x, y, w, 1, c); rect(g, x, y + h - 1, w, 1, c); rect(g, x, y, 1, h, c); rect(g, x + w - 1, y, 1, h, c);
        if (ok && (t * 3 + i) % 3 < 1) rect(g, x + 2, y + 2, w - 4, 1, P.forest);
      });
      text(g, 'ARM', 8, 164, P.green); text(g, `${hp}/${MAXHP}`, 54, 164, hp <= 2 ? P.red : P.lime, { align: 'right' });
      glyphs(g, 8, 205, 11, (t * 3) | 0, P.forest);
      // HEAT.
      text(g, 'HT', 66, 164, P.amber);
      for (let i = 0; i < 12; i++) {
        const on = heat * 12 > i, c = i > 8 ? P.red : i > 5 ? P.amber : P.lime;
        rect(g, 70, 205 - i * 3.3, 16, 2, on ? (hot && (t * 8 | 0) % 2 ? P.white : c) : mix(c, P.ink, 0.82));
      }
      if (hot) text(g, 'HOT', 78, 172, (t * 6 | 0) % 2 ? P.red : P.amber, { align: 'center' });
      // RADAR.
      const sa = t * 2.6;
      for (const rr of [8, 16, 24]) ring(g, 128, 186, rr, '#0b3018');
      rect(g, 104, 186, 49, 1, '#0b3018'); rect(g, 128, 162, 1, 49, '#0b3018');
      for (let k = 0; k < 7; k++) { const a = sa - k * 0.07; g.globalAlpha = 1 - k / 7; line(g, 128, 186, 128 + Math.cos(a) * 24, 186 + Math.sin(a) * 24, P.green); }
      g.globalAlpha = 1;
      for (const e of ents) {
        if (e.fx || e.mine || !KIND[e.k]) continue;
        const ddx = e.x - cam.x, ddy = e.y - cam.y, f = ddx * cam.dx + ddy * cam.dy, l = ddx * cam.rx + ddy * cam.ry;
        const bx = 128 + l * 1.15, by = 186 - f * 1.15;
        if (Math.hypot(bx - 128, by - 186) > 23) continue;
        const c = KIND[e.k].proj ? P.amber : e.k === 'supply' ? P.lime : P.red;
        rect(g, bx - 1, by - 1, e.k === 'warden' || e.k === 'gunship' ? 3 : 2, 2, (t * 6 | 0) % 2 || !KIND[e.k].proj ? c : P.cream);
      }
      { const ddx = LAB.x - cam.x, ddy = LAB.y - cam.y, f = ddx * cam.dx + ddy * cam.dy, l = ddx * cam.rx + ddy * cam.ry, d = Math.hypot(f, l), k = Math.min(1.15, 22 / Math.max(1, d)); rect(g, 128 + l * k - 1, 186 - f * k - 1, 3, 3, P.magenta); }
      rect(g, 127, 185, 3, 3, P.cyan);
      // ROCKETS: four tubes, the next one filling up.
      text(g, 'RKT', 167, 164, P.amber);
      for (let i = 0; i < 4; i++) {
        const y = 174 + i * 9, loaded = i < rockets;
        rect(g, 166, y, 24, 7, P.ink); rect(g, 166, y, 24, 1, P.s1);
        if (loaded) { rect(g, 169, y + 2, 14, 3, P.s3); rect(g, 169, y + 2, 14, 1, P.s4); rect(g, 183, y + 2, 4, 3, P.red); px(g, 186, y + 3, P.amber); rect(g, 167, y + 1, 2, 5, P.s2); }
        else if (i === rockets) rect(g, 168, y + 3, Math.round(20 * reload / 1.5), 1, P.amber);
      }
      // TARGET: whatever the reticle is on, with a spinning wireframe.
      if (lock) {
        const K = KIND[lock.k];
        text(g, K.name.length > 8 ? K.name.slice(5) : K.name, 202, 164, K.proj ? P.amber : P.red);
        text(g, 'R ' + lock.p.depth.toFixed(1), 202, 174, P.cyan);
        const hpw = Math.round(46 * Math.max(0, lock.hp) / K.hp); rect(g, 202, 184, 46, 3, P.s0); rect(g, 202, 184, hpw, 3, P.red);
        const a = t * 2, cx = 224, cy = 199, pts = [[0, -8], [8, 0], [0, 8], [-8, 0]].map(([x, y]) => [cx + x * Math.cos(a), cy + y]);
        for (let i = 0; i < 4; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 4]; line(g, x0, y0, x1, y1, P.cyan); line(g, x0, y0, cx + Math.sin(a) * 8, cy, P.teal); }
        glyphs(g, 236, 192, 3, (t * 4) | 0, P.teal);
      } else {
        text(g, 'SCAN', 202, 164, P.teal);
        for (let i = 0; i < 6; i++) glyphs(g, 202, 174 + i * 6, 11, i * 17 + ((t * 5) | 0), i % 3 ? '#0f3a52' : P.teal);
      }
      // Blinking things above the screens.
      for (let i = 0; i < 20; i++) { const x = i < 10 ? 8 + i * 5 : 152 + i * 5, on = hsh(i, (t * 4) | 0, 3) < 0.4; if (x > 100 && x < 156) continue; rect(g, x, 156, 2, 2, on ? [P.lime, P.amber, P.cyan, P.red][i % 4] : P.s0); }
      // Hologram, left: the street map ahead, turning with you, the route lit to the lab.
      holo(g, 30, 26, 56, 44, 0.75, t, (hg, w, h) => {
        const ox = 28, oy = 40, sc = 1.1;
        const tp = (x, y) => { const ddx = x - cam.x, ddy = y - cam.y; return [ox + (ddx * cam.rx + ddy * cam.ry) * sc, oy - (ddx * cam.dx + ddy * cam.dy) * sc]; };
        hg.fillStyle = '#0e4a5a';
        for (let k = -2; k <= 5; k++) for (let v = -20; v < 130; v += 2) { const [a, b] = tp(12 * k + 2, v); if (a >= 0 && a < w && b >= 0 && b < h) hg.fillRect(a, b, 1, 1); const [c2, d2] = tp(v - 20, 12 * k + 2); if (c2 >= 0 && c2 < w && d2 >= 0 && d2 < h) hg.fillRect(c2, d2, 1, 1); }
        for (let ss = s; ss < LEN; ss += 0.8) { const p = pathAt(ss), [a, b] = tp(p.x, p.y); if (a >= 0 && a < w && b >= 0 && b < h) { hg.fillStyle = P.cyan; hg.fillRect(a, b, 1, 1); } }
        const [la, lb2] = tp(LAB.x, LAB.y); hg.fillStyle = P.magenta; if (la > 1 && la < w - 2 && lb2 > 1 && lb2 < h - 2) { hg.fillRect(la - 1, lb2 - 1, 3, 3); }
        hg.fillStyle = P.white; hg.fillRect(ox - 1, oy, 3, 1); hg.fillRect(ox, oy - 1, 1, 3);
        text(hg, 'LAB ' + Math.max(0, Math.round((LEN - s) * 4)) + 'M', 1, 1, P.cyan);
        glyphs(hg, 1, h - 6, 6, 3 + ((t * 2) | 0), P.teal);
      });
      // Hologram, right: a turning globe and glyph columns, red when you are hurting.
      const red = hp <= 2 || hitFlash > 0.3;
      holo(g, 170, 26, 56, 44, 0.75, t + 1, (hg, w, h) => {
        const cx = 18, cy = 22, rr = 14, col = red ? P.red : P.cyan;
        hg.fillStyle = col;
        for (let la = -2; la <= 2; la++) { const y = cy + la * rr / 3, hw = Math.sqrt(Math.max(0, rr * rr - (la * rr / 3) ** 2)); for (let a = 0; a < 6.28; a += 0.25) hg.fillRect(cx + Math.cos(a) * hw, y + Math.sin(a) * hw * 0.15, 1, 1); }
        for (let m = 0; m < 4; m++) { const a = t * 0.8 + m * 0.785, kx = Math.cos(a); for (let v = -1.5; v <= 1.5; v += 0.12) hg.fillRect(cx + kx * rr * Math.cos(v), cy + rr * Math.sin(v), 1, 1); }
        hg.fillRect(cx + rr + 3, cy - rr - 2, 1, rr * 2 + 4);
        for (let i = 0; i < 4; i++) glyphs(hg, 36, 3 + i * 7, 4, i * 31 + ((t * 6) | 0), i % 2 ? (red ? P.pink : P.ice) : col);
        if (red && (t * 4 | 0) % 2) text(hg, 'DANGER', 1, h - 8, P.red);
        else glyphs(hg, 1, h - 6, 12, 99 + ((t * 9) | 0), P.teal);
      });
      // Hologram, centre: corners ahead, objectives.
      const nc = CORNERS.find(c => c.s > s - 0.5 && c.s - s < 9);
      if (nc && (t * 3 | 0) % 2) {
        const msg = nc.left ? '◀◀ TURN LEFT' : 'TURN RIGHT ▶▶';
        holo(g, 128 - 40, 24, 80, 12, 0.9, t, hg => text(hg, msg, 40, 2, P.cyan, { align: 'center' }));
      }
      if (t < 3.5) holo(g, 128 - 40, 24, 80, 12, 0.9, t, hg => text(hg, 'GOAL: THE LAB', 40, 2, P.lime, { align: 'center' }));
      if (wardenDown && !done && (t * 3 | 0) % 2) holo(g, 128 - 40, 24, 80, 12, 0.9, t, hg => text(hg, 'TO THE LAB ▲', 40, 2, P.lime, { align: 'center' }));
      if (warden && !wardenDown) {
        rect(g, 70, 24, 116, 5, P.ink); rect(g, 71, 25, Math.round(114 * Math.max(0, warden.hp) / KIND.warden.hp), 3, warden.charge > 0 ? P.amber : P.red);
        if (warden.charge > 0 && (t * 6 | 0) % 2) text(g, 'BEAM CHARGING: HIT THE CORE', 128, 31, P.amber, { align: 'center', shadow: P.ink });
        if (warden.shield && (t * 3 | 0) % 2) text(g, 'SHIELDED: GET CLOSER', 128, 31, P.cyan, { align: 'center', shadow: P.ink });
      }
      if (hp <= 2 && hp > 0) { g.globalAlpha = 0.06 + 0.06 * Math.sin(t * 8); rect(g, 0, VT, W, H - VT, P.red); g.globalAlpha = 1; }
      pops.draw(g);
    }

    setCam();
    return inst;
  },
};

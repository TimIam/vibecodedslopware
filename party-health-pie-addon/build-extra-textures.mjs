// Bakes the textures for Heal Pie's optional looks into both builds' Textures folders:
// the other health styles (bites, and draining from the inside out) and the Christmas trim.
//
//   node party-health-pie-addon/build-extra-textures.mjs
//
// The everyday textures come from forever-build-textures.mjs and retail-build-textures.mjs. These are
// kept apart because both builds use the very same files. Everything is drawn from fixed seeds, so a
// rerun writes the same bytes.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTS = (process.env.PIE_TEXTURES ? [process.env.PIE_TEXTURES] : ['forever', 'retail'].map((b) => join(HERE, b, 'PartyHealthPie', 'Textures')));
for (const out of OUTS) mkdirSync(out, { recursive: true });

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// w*h RGBA bytes, row 0 at the top of the image. Written bottom-up, the TGA default.
function writeTga(name, w, h, rgba) {
  const header = Buffer.alloc(18);
  header[2] = 2; // uncompressed true-colour
  header.writeUInt16LE(w, 12);
  header.writeUInt16LE(h, 14);
  header[16] = 32;
  header[17] = 8; // 8 alpha bits, bottom-left origin
  const body = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const src = y * w * 4;
    const dst = (h - 1 - y) * w * 4;
    for (let x = 0; x < w * 4; x += 4) {
      body[dst + x] = rgba[src + x + 2]; // B
      body[dst + x + 1] = rgba[src + x + 1]; // G
      body[dst + x + 2] = rgba[src + x]; // R
      body[dst + x + 3] = rgba[src + x + 3]; // A
    }
  }
  const file = Buffer.concat([header, body]);
  for (const out of OUTS) writeFileSync(join(out, `${name}.tga`), file);
}

function paint(name, w, h, fn) {
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = fn(x + 0.5, y + 0.5);
      const i = (y * w + x) * 4;
      rgba[i] = clamp01(r) * 255 + 0.5;
      rgba[i + 1] = clamp01(g) * 255 + 0.5;
      rgba[i + 2] = clamp01(b) * 255 + 0.5;
      rgba[i + 3] = clamp01(a) * 255 + 0.5;
    }
  }
  writeTga(name, w, h, rgba);
}

// A small seeded generator, so the art never changes between runs.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Health sheets: 8x8 cells, row-major from the top left, cell i drawn at health i/63. ----------
// Same layout as sheet_health in the main scripts: a 128 texel cell, the disk 2 texels in from its edge.
const GRID = 8;
const LEVELS = GRID * GRID;
const CELL = 128;
const CELL_PAD = 2;
const RHO = CELL / 2 - CELL_PAD;
const RESOURCE_SHARE = 2 / 5; // keep in step with Pie.lua
const WEDGE = 72;
const PET_ARC = WEDGE * 0.33; // keep in step with PET_SHARE in Pie.lua

// A clean edge, as in the main scripts, for the bands that drain from the inside out.
function sheet(name, band) {
  const size = CELL * GRID;
  paint(name, size, size, (x, y) => {
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const level = (row * GRID + col) / (LEVELS - 1);
    const [inner, outer] = band(level);
    if (outer <= inner) return [1, 1, 1, 0];
    const dist = Math.hypot(x - (col + 0.5) * CELL, y - (row + 0.5) * CELL);
    const a = clamp01(outer * RHO - dist + 0.5) * (inner > 0 ? clamp01(dist - inner * RHO + 0.5) : 1);
    return [1, 1, 1, a];
  });
}
// Lost health leaves from the middle: the band's outer edge stays on the rim and its inner edge moves out.
sheet('sheet_health_in', (l) => [RESOURCE_SHARE + (1 - RESOURCE_SHARE) * (1 - l), 1]);
sheet('sheet_health_full_in', (l) => [1 - l, 1]);

// Bites. Lost health is eaten out of the band in bites, one after another, each taken from
// whatever sticks out furthest (or, draining from the inside, whatever is left nearest the middle).
// A bite's edge is a row of tooth marks: round scallops with a point between each pair. Each bite
// also drops a few crumbs where it ate, which lie there until a later bite takes them or they are
// brushed away, so a wedge that is nearly gone is down to crumbs.
// Every sample of the band gets the moment it is eaten; a cell then keeps the samples eaten after its
// own moment, and that moment is chosen so the share of the band left is exactly the cell's health.
// The pattern repeats every 72 degrees, so each of a pie's five wedges is eaten the same way. Bites are
// shared out between a wedge's class part and its pet part, so a wedge that shows a pet stays close.
const SS = 4; // samples per texel, each way
const BITE_MIN = 0.21, BITE_MAX = 0.31; // a bite's radius, as a share of the pie's
const BITE_REACH = -0.1; // how far outside what is left a bite is centred, as a share of its radius
const BITE_SCATTER = 0.12; // how far from the very edge the next bite may start, as a share of the radius
const TOOTH_WIDTH = 0.17; // one tooth mark along a bite's edge, as a share of the pie's radius
const TOOTH_DEPTH = 0.075; // how far a tooth mark cuts past the points between the teeth, likewise
const CRUMBS_MIN = 1, CRUMBS_MAX = 3; // dropped by each bite
const CRUMB_MIN = 0.028, CRUMB_MAX = 0.055; // a crumb's radius, as a share of the pie's
const CRUMB_STAYS_MIN = 1.5, CRUMB_STAYS_MAX = 5; // how many bites later a crumb is brushed away

function biteSheet(name, inner, inside, seed) {
  const rand = seeded(seed);
  const n = CELL * SS;
  const half = CELL / 2;
  // Each band sample, turned into the first wedge (centred on 12 o'clock) so one set of bites serves all five.
  const index = [], px = [], py = [], pr = [], zone = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / SS - half) / RHO;
      const y = ((j + 0.5) / SS - half) / RHO;
      const r = Math.hypot(x, y);
      if (r > 1 || r < inner) continue;
      const deg = (Math.atan2(x, -y) * 180) / Math.PI;
      const local = ((((deg + WEDGE / 2) % WEDGE) + WEDGE) % WEDGE) - WEDGE / 2;
      index.push(j * n + i);
      px.push(r * Math.sin((local * Math.PI) / 180));
      py.push(r * Math.cos((local * Math.PI) / 180)); // y up here: 12 o'clock is +y
      pr.push(r);
      zone.push(local >= WEDGE / 2 - PET_ARC ? 1 : 0);
    }
  }
  const count = index.length;
  const eaten = new Float64Array(count).fill(Infinity);
  const total = [0, 0], gone = [0, 0];
  for (let k = 0; k < count; k++) total[zone[k]]++;
  const step = (WEDGE * Math.PI) / 180;
  let left = count;
  for (let bite = 0; left > 0 && bite < 2000; bite++) {
    // The part that has lost the smaller share is bitten next, unless it has nothing left.
    let want = gone[0] / total[0] <= gone[1] / total[1] ? 0 : 1;
    if (gone[want] === total[want]) want = 1 - want;
    let best = -Infinity, at = -1;
    for (let k = 0; k < count; k++) {
      if (eaten[k] !== Infinity || zone[k] !== want) continue;
      const score = (inside ? -pr[k] : pr[k]) + BITE_SCATTER * rand();
      if (score > best) { best = score; at = k; }
    }
    const radius = lerp(BITE_MIN, BITE_MAX, rand());
    // Centred a little beyond what is left, so the bite takes a crescent rather than a hole.
    const r0 = Math.max(pr[at], 1e-6);
    const shift = inside ? -Math.min(BITE_REACH * radius, pr[at]) : BITE_REACH * radius;
    const cx = px[at] * (1 + shift / r0), cy = py[at] * (1 + shift / r0);
    const turned = (x, y) => [-1, 0, 1].map((t) => [x * Math.cos(t * step) + y * Math.sin(t * step), -x * Math.sin(t * step) + y * Math.cos(t * step)]);
    const centres = turned(cx, cy);
    // Whole tooth marks all the way round, starting anywhere.
    const teeth = Math.max(5, Math.round((2 * Math.PI * radius) / TOOTH_WIDTH));
    const phase = rand();
    const fresh = []; // what this bite ate, far enough from its edge for a crumb to lie clear of the rest
    for (let k = 0; k < count; k++) {
      if (eaten[k] <= bite) continue; // already gone, crumbs and all
      let d = Infinity, ax = 0, ay = 0;
      for (const [x, y] of centres) {
        const here = Math.hypot(px[k] - x, py[k] - y);
        if (here < d) { d = here; ax = x; ay = y; }
      }
      if (d >= radius) continue;
      // The edge at this bearing: a round scallop per tooth, deepest at its middle.
      const u = (((Math.atan2(py[k] - ay, px[k] - ax) / (2 * Math.PI) + phase) * teeth) % 1 + 1) % 1;
      const edge = radius - TOOTH_DEPTH * (1 - Math.sqrt(1 - (2 * u - 1) ** 2));
      if (d >= edge) continue;
      if (eaten[k] === Infinity) {
        gone[zone[k]]++;
        left--;
        if (d / edge > 0.2 && d / edge < 0.62) fresh.push(k);
      }
      eaten[k] = bite + d / edge;
    }
    // Crumbs: small lumps of what was just eaten, left lying in the bite.
    const crumbs = fresh.length ? CRUMBS_MIN + Math.floor(rand() * (CRUMBS_MAX - CRUMBS_MIN + 1)) : 0;
    for (let c = 0; c < crumbs; c++) {
      const at2 = fresh[Math.floor(rand() * fresh.length)];
      const size = lerp(CRUMB_MIN, CRUMB_MAX, rand() * rand()); // mostly small ones
      const until = bite + lerp(CRUMB_STAYS_MIN, CRUMB_STAYS_MAX, rand());
      // A lump, not a ball: a little longer one way than the other.
      const tilt = rand() * Math.PI, squash = lerp(0.6, 1, rand());
      const spots = turned(px[at2], py[at2]);
      for (let k = 0; k < count; k++) {
        if (eaten[k] < bite || eaten[k] >= bite + 1) continue; // only what this bite ate
        for (const [x, y] of spots) {
          const dx = px[k] - x, dy = py[k] - y;
          const a = dx * Math.cos(tilt) + dy * Math.sin(tilt), b = (-dx * Math.sin(tilt) + dy * Math.cos(tilt)) / squash;
          if (a * a + b * b < size * size) { eaten[k] = until; break; }
        }
      }
    }
  }
  // moment[m]: everything eaten before it is gone when the share lost is m.
  const order = Float64Array.from(eaten).sort();
  const moment = (lost) => {
    const k = Math.round(lost * count);
    return k >= count ? Infinity : order[k];
  };
  // How far a wedge that shows a pet strays: its class part alone against the health the cell stands for.
  let stray = 0;
  for (let level = 0; level < LEVELS; level++) {
    const cut = moment(1 - level / (LEVELS - 1));
    let kept = 0;
    for (let k = 0; k < count; k++) if (zone[k] === 0 && eaten[k] >= cut) kept++;
    stray = Math.max(stray, Math.abs(kept / total[0] - level / (LEVELS - 1)));
  }
  const field = new Float64Array(n * n).fill(-1); // -1: not part of the band
  for (let k = 0; k < count; k++) field[index[k]] = eaten[k];
  const size = CELL * GRID;
  const rgba = new Uint8Array(size * size * 4);
  for (let level = 0; level < LEVELS; level++) {
    const cut = moment(1 - level / (LEVELS - 1));
    const ox = (level % GRID) * CELL, oy = Math.floor(level / GRID) * CELL;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        let kept = 0;
        for (let b = 0; b < SS; b++) {
          for (let a = 0; a < SS; a++) {
            if (field[(y * SS + b) * n + x * SS + a] >= cut) kept++;
          }
        }
        const i = ((oy + y) * size + ox + x) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = 255;
        rgba[i + 3] = (kept / (SS * SS)) * 255 + 0.5;
      }
    }
  }
  writeTga(name, size, size, rgba);
  console.log(`${name}: a wedge showing a pet strays at most ${(stray * 100).toFixed(1)}% of its health`);
}
biteSheet('sheet_bites', RESOURCE_SHARE, false, 7101);
biteSheet('sheet_bites_full', 0, false, 7102);
biteSheet('sheet_bites_in', RESOURCE_SHARE, true, 7103);
biteSheet('sheet_bites_full_in', 0, true, 7104);

// The incoming-heal band's inner edge when health drains from the inside out: a black disk the size
// of mask_disk's white one, white beyond it, sized at runtime. Keep in step with HEAL_MASK_FILL.
{
  const S = 512, C = S / 2;
  paint('mask_disk_out', S, S, (x, y) => {
    const v = clamp01(Math.hypot(x - C, y - C) - 254 + 0.5);
    return [v, v, v, v];
  });
}

// ---- Christmas trim: a wreath for the rim, a string of lights, and the lights' two glows. ----------
// All four are 512 texel squares with the pie's rim 200 texels from the middle, so they are drawn
// 256 / 200 times the pie's width. Keep in step with XMAS_SCALE in Pie.lua. Angles run clockwise
// from 12 o'clock, like everything else here.
{
  const T = 512, C = T / 2, RIM = 200;
  const rad = (deg) => (deg * Math.PI) / 180;
  const at = (deg, r) => [C + r * Math.sin(rad(deg)), C - r * Math.cos(rad(deg))];

  // A straight-alpha canvas. Shapes are laid on back to front; cover is how much of a texel a shape takes.
  function canvas(base) {
    const rgb = new Float32Array(T * T * 3), alpha = new Float32Array(T * T);
    for (let i = 0; i < T * T; i++) { rgb[i * 3] = base[0]; rgb[i * 3 + 1] = base[1]; rgb[i * 3 + 2] = base[2]; }
    return { rgb, alpha };
  }
  // fn(x, y) returns [cover, r, g, b] for a texel centre, or null. box: [x0, y0, x1, y1].
  function lay(cv, box, fn) {
    const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1]));
    const x1 = Math.min(T - 1, Math.ceil(box[2])), y1 = Math.min(T - 1, Math.ceil(box[3]));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const hit = fn(x + 0.5, y + 0.5);
        if (!hit || hit[0] <= 0) continue;
        const c = clamp01(hit[0]), i = y * T + x, a = cv.alpha[i];
        const out = c + a * (1 - c);
        for (let k = 0; k < 3; k++) cv.rgb[i * 3 + k] = (hit[k + 1] * c + cv.rgb[i * 3 + k] * a * (1 - c)) / out;
        cv.alpha[i] = out;
      }
    }
  }
  function save(name, cv) {
    paint(name, T, T, (x, y) => {
      const i = Math.floor(y) * T + Math.floor(x);
      return [cv.rgb[i * 3], cv.rgb[i * 3 + 1], cv.rgb[i * 3 + 2], cv.alpha[i]];
    });
  }
  const cover = (dist) => clamp01(0.5 - dist); // from a signed distance in texels, negative inside
  const shade = (col, k) => [col[0] * k, col[1] * k, col[2] * k];
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // A disc, darker toward its edge, with a small highlight up and to the left.
  function ball(cv, cx, cy, r, col) {
    lay(cv, [cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1], (x, y) => {
      const d = Math.hypot(x - cx, y - cy);
      const body = shade(col, 0.55 + 0.45 * (1 - smooth(r * 0.35, r, d)));
      const glint = clamp01(1 - Math.hypot(x - cx + r * 0.32, y - cy + r * 0.36) / (r * 0.42));
      return [cover(d - r), ...mix(body, [1, 1, 1], glint * 0.75)];
    });
  }
  // A leaf: a lens with pointed ends, its long axis at tilt (radians, image space), a paler rib down the middle.
  function leaf(cv, cx, cy, half, wide, tilt, col) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    lay(cv, [cx - half - 1, cy - half - 1, cx + half + 1, cy + half + 1], (x, y) => {
      const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c;
      const t = u / half;
      if (Math.abs(t) >= 1) return null;
      const edge = wide * (1 - t * t);
      const d = (Math.abs(v) - edge) / Math.hypot(1, (2 * wide * t) / half);
      const rib = 1 - smooth(0, 1.6, Math.abs(v));
      const body = shade(col, 0.62 + 0.38 * (1 - smooth(edge * 0.3, edge, Math.abs(v))));
      return [cover(d), ...mix(body, shade(col, 1.45), rib * 0.55)];
    });
  }
  // A band of ribbon from one point to another, half as wide at the far end if taper is set.
  function ribbon(cv, ax, ay, bx, by, half, col, taper) {
    const ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey);
    lay(cv, [Math.min(ax, bx) - half - 1, Math.min(ay, by) - half - 1, Math.max(ax, bx) + half + 1, Math.max(ay, by) + half + 1], (x, y) => {
      const t = clamp01(((x - ax) * ex + (y - ay) * ey) / (len * len));
      const d = Math.hypot(x - ax - ex * t, y - ay - ey * t);
      const w = half * (taper ? 1 - 0.35 * t : 1);
      return [cover(d - w), ...shade(col, 0.6 + 0.4 * (1 - smooth(w * 0.3, w, d)))];
    });
  }

  // -- The wreath: evergreen from just inside the rim to a fifth of the radius past it, with berries and a bow.
  {
    const rand = seeded(2512);
    const cv = canvas([0.1, 0.36, 0.13]);
    const INNER = RIM * 0.965, OUTER = RIM * 1.19, MID = (INNER + OUTER) / 2;
    const GREENS = [[0.07, 0.30, 0.11], [0.10, 0.40, 0.14], [0.14, 0.48, 0.17], [0.20, 0.56, 0.21], [0.09, 0.35, 0.16]];
    // A solid, lumpy body, so no sky shows between the leaves.
    for (let i = 0; i < 120; i++) {
      const [x, y] = at(i * 3 + rand() * 3, MID + (rand() - 0.5) * 8);
      const r = (OUTER - INNER) / 2 - 3 + rand() * 3;
      lay(cv, [x - r - 1, y - r - 1, x + r + 1, y + r + 1], (px, py) => [cover(Math.hypot(px - x, py - y) - r), 0.05, 0.22, 0.09]);
    }
    // Leaves swept around the ring, tips fanning in and out, later ones over earlier ones.
    for (let i = 0; i < 330; i++) {
      const deg = (i * 360) / 330 * 7 % 360 + rand() * 6;
      const r = lerp(INNER + 3, OUTER - 3, rand());
      const [x, y] = at(deg, r);
      // Along the ring (clockwise), leaning in toward the middle on the inner half and out on the outer.
      const lean = ((r - MID) / (OUTER - INNER)) * 1.7 + (rand() - 0.5) * 0.7;
      const tilt = rad(deg) + lean; // image-space direction of travel at this angle is (cos, sin) of rad(deg)
      leaf(cv, x, y, 15 + rand() * 6, 5.2 + rand() * 2.2, tilt, GREENS[Math.floor(rand() * GREENS.length)]);
    }
    // Berries in threes, kept clear of the bow at 6 o'clock.
    for (let i = 0; i < 9; i++) {
      const deg = 20 + i * 40 + (rand() - 0.5) * 14;
      if (Math.abs(deg - 180) < 24) continue;
      const r = MID + (rand() - 0.5) * 12;
      for (let k = 0; k < 3; k++) {
        const [x, y] = at(deg + (k - 1) * 2.6 + (rand() - 0.5), r + (k === 1 ? -6 : 3) + (rand() - 0.5) * 2);
        ball(cv, x, y, 6.2 + rand() * 1.2, [0.86, 0.07, 0.1]);
      }
    }
    // The bow: two tails, two loops and a knot.
    const [bx, by] = at(180, MID + 2);
    const RED = [0.86, 0.06, 0.09], DEEP = [0.55, 0.03, 0.06];
    ribbon(cv, bx - 3, by + 2, bx - 19, by + 31, 7.5, DEEP, true);
    ribbon(cv, bx + 3, by + 2, bx + 19, by + 31, 7.5, DEEP, true);
    for (const side of [-1, 1]) {
      const cx = bx + side * 22, cy = by - 3, tilt = side * 0.32, c = Math.cos(tilt), s = Math.sin(tilt);
      lay(cv, [cx - 26, cy - 20, cx + 26, cy + 20], (x, y) => {
        const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c;
        // Wider toward the outside of the loop, pinched at the knot.
        const wide = 6 + 8.5 * smooth(-22, 14, u * side);
        const d = (Math.hypot(u / 22, v / wide) - 1) * Math.min(22, wide);
        const fold = smooth(0.25, 0.75, Math.hypot(u / 22, v / wide));
        return [cover(d), ...mix(DEEP, RED, fold)];
      });
    }
    ball(cv, bx, by - 1, 8.5, RED);
    save('xmas_wreath', cv);
  }

  // -- The lights: a cord just outside the rim and twenty bulbs on it, in five colours.
  const BULBS = 20;
  const COLOURS = [[1, 0.16, 0.12], [1, 0.8, 0.16], [0.2, 0.92, 0.32], [0.26, 0.58, 1], [1, 0.32, 0.86]];
  const CORD = RIM * 1.03;
  const bulbs = [];
  {
    const rand = seeded(2513);
    for (let i = 0; i < BULBS; i++) {
      // Offset half a step, so no bulb hangs dead centre at the bottom, where the wreath's bow is.
      bulbs.push({ deg: (i + 0.5) * (360 / BULBS), lean: (rand() - 0.5) * 0.34, colour: COLOURS[i % COLOURS.length] });
    }
    const cv = canvas([0.05, 0.2, 0.08]);
    // The cord sags outward a little between bulbs.
    lay(cv, [0, 0, T, T], (x, y) => {
      const r = Math.hypot(x - C, y - C);
      if (Math.abs(r - CORD) > 8) return null;
      const deg = (Math.atan2(x - C, -(y - C)) * 180) / Math.PI;
      const sag = 2.2 * (0.5 - 0.5 * Math.cos(rad(deg * BULBS)));
      return [cover(Math.abs(r - CORD - sag) - 1.7), 0.07, 0.27, 0.11];
    });
    for (const b of bulbs) {
      const out = rad(b.deg) + b.lean; // the way the bulb points, as an angle clockwise from 12 o'clock
      const dx = Math.sin(out), dy = -Math.cos(out);
      const [sx, sy] = at(b.deg, CORD);
      // The socket, then the glass.
      ribbon(cv, sx + dx * 1, sy + dy * 1, sx + dx * 8, sy + dy * 8, 5.4, [0.46, 0.42, 0.32], false);
      const cx = sx + dx * 21, cy = sy + dy * 21;
      b.x = cx; b.y = cy;
      lay(cv, [cx - 18, cy - 18, cx + 18, cy + 18], (x, y) => {
        const u = (x - cx) * dx + (y - cy) * dy, v = -(x - cx) * dy + (y - cy) * dx;
        // An egg: fuller toward the socket, drawn in to a blunt tip.
        const wide = 10.8 * (1 - 0.3 * smooth(-14, 14, u));
        const q = Math.hypot(u / 15, v / wide);
        const body = shade(b.colour, 0.6 + 0.4 * (1 - smooth(0.35, 1, q)));
        const glint = clamp01(1 - Math.hypot(x - cx + 3.2, y - cy + 4) / 4);
        return [cover((q - 1) * Math.min(15, wide)), ...mix(body, [1, 1, 1], glint * 0.85)];
      });
    }
    save('xmas_lights', cv);
  }

  // -- The glows: every other bulb's light, added over the bulbs and faded in and out in turn.
  for (const [name, odd] of [['xmas_glow_a', 0], ['xmas_glow_b', 1]]) {
    const cv = canvas([0, 0, 0]);
    bulbs.forEach((b, i) => {
      if (i % 2 !== odd) return;
      const reach = 34;
      lay(cv, [b.x - reach, b.y - reach, b.x + reach, b.y + reach], (x, y) => {
        const d = Math.hypot(x - b.x, y - b.y) / reach;
        if (d >= 1) return null;
        return [0.95 * (1 - d) ** 1.7, ...mix(b.colour, [1, 1, 1], 0.25 * (1 - d))];
      });
    });
    save(name, cv);
  }
}

console.log('extra textures written to', OUTS.join(' and '));

// ---- Mana and energy around the outside edge ---------------------------------------------------
// The band is the outer POWER_BAND of the radius, and it fills sideways: clockwise along the rim from
// the wedge's first edge to its last. Same cells as the health sheets: cell 0 empty, cell 63 full.
// The picture repeats every 72 degrees, so one sheet serves all five wedges. A wedge that shows a pet
// keeps the band on the member's own part of the arc, which the second sheet is swept across.
const POWER_BAND = 0.16; // keep in step with Pie.lua
const POWER_LINE = 1; // texels left clear between the health and the band, so the two never run together
function powerSheet(name, arc) {
  const size = CELL * GRID;
  const inner = (1 - POWER_BAND) * RHO + POWER_LINE;
  paint(name, size, size, (x, y) => {
    const col = Math.floor(x / CELL);
    const row = Math.floor(y / CELL);
    const level = (row * GRID + col) / (LEVELS - 1);
    const dx = x - (col + 0.5) * CELL, dy = y - (row + 0.5) * CELL;
    const dist = Math.hypot(dx, dy);
    let a = clamp01(RHO - dist + 0.5) * clamp01(dist - inner + 0.5);
    if (a <= 0 || level <= 0) return [1, 1, 1, 0];
    if (level < 1 || arc < WEDGE) {
      // How far round its own wedge this texel is, from the wedge's first edge.
      const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const into = (((deg + WEDGE / 2) % WEDGE) + WEDGE) % WEDGE;
      const texelsPerDegree = (dist * Math.PI) / 180;
      // The first edge is the sector mask's to cut; only the edge that moves is softened here.
      a *= clamp01((level * arc - into) * texelsPerDegree + 0.5);
    }
    return [1, 1, 1, a];
  });
}
powerSheet('sheet_power', WEDGE);
powerSheet('sheet_power_class', WEDGE - PET_ARC);

// The shield's stripes without the middle, for a shield that grows outward from the resource line.
// Same stripes and edge as disk_stripes in the main scripts.
{
  const S = 512, C = S / 2, PERIOD = 20, GAP_ALPHA = 0.12;
  paint('ring_stripes', S, S, (x, y) => {
    const u = (((x + y) / Math.SQRT2) % PERIOD + PERIOD) % PERIOD;
    const stripe = clamp01(Math.min(u, PERIOD / 2 - u) + 0.5);
    const dist = Math.hypot(x - C, y - C);
    return [1, 1, 1, (GAP_ALPHA + (1 - GAP_ALPHA) * stripe) * clamp01(252 - dist + 0.5) * clamp01(dist - 252 * RESOURCE_SHARE + 0.5)];
  });
}

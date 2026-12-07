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

// Bites. Lost health is eaten out of the band in round bites, one after another, each taken from
// whatever sticks out furthest (or, draining from the inside, whatever is left nearest the middle).
// Every sample of the band gets the moment it is eaten; a cell then keeps the samples eaten after its
// own moment, and that moment is chosen so the share of the band left is exactly the cell's health.
// The pattern repeats every 72 degrees, so each of a pie's five wedges is eaten the same way. Bites are
// shared out between a wedge's class part and its pet part, so a wedge that shows a pet stays close.
const SS = 4; // samples per texel, each way
const BITE_MIN = 0.2, BITE_MAX = 0.32; // a bite's radius, as a share of the pie's
const BITE_REACH = 0.2; // how far outside what is left a bite is centred, as a share of its radius
const BITE_SCATTER = 0.3; // how far from the very edge the next bite may start, as a share of the radius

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
    const centres = [-1, 0, 1].map((t) => [cx * Math.cos(t * step) + cy * Math.sin(t * step), -cx * Math.sin(t * step) + cy * Math.cos(t * step)]);
    for (let k = 0; k < count; k++) {
      if (eaten[k] !== Infinity) continue;
      let d = Infinity;
      for (const [ax, ay] of centres) d = Math.min(d, Math.hypot(px[k] - ax, py[k] - ay));
      if (d < radius) {
        eaten[k] = bite + d / radius;
        gone[zone[k]]++;
        left--;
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

console.log('extra textures written to', OUTS.join(' and '));

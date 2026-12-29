// Aisle of the Damned: what the graphics settings mean. No three.js and no DOM in here, so tools/gfx.test.mjs can test
// it in Node: the options and their levels, the presets, what a saved choice means, the tier Auto starts at, when Auto
// changes it, the frame rate limit and the frame counter.
//
//   OPTIONS                      { key: { levels: { id: { what scenery.js reads } } } }
//   PRESETS / preset(name)       one level per option; `soft` (software GL) is not on the menu
//   resolve(choice)              { shadow: 'high', ... } -> the flat numbers scenery.js draws with
//   ratioOf(res, view)           the renderer's pixel ratio for a resolution
//   clean(choice)                a saved custom choice with anything unknown put right
//   guessTier(machine)           where Auto starts on a machine it has not seen
//   Auto, Limiter, Meter         fed with frame times by js/ui-gfx.js
// scenery.js applies the numbers (env.applyGfx), js/ui-gfx.js is the menu page and the wiring, js/ui-prefs.js saves.

export const OPTIONS = {
  // shadow: the map's size in texels; half: drawn every other frame (shadows are up to half of all draw calls)
  shadows: { off: { shadow: 0, half: false }, low: { shadow: 1024, half: true }, medium: { shadow: 1536, half: false }, high: { shadow: 2048, half: false }, ultra: { shadow: 4096, half: false } },
  aa: { 0: { samples: 0 }, 2: { samples: 2 }, 4: { samples: 4 }, 8: { samples: 8 } },
  // shade: how many looks round each point the contact shade takes (scenery-post.js); 0 leaves mist and sunbeams only.
  // Fewer or more than 8 cost and look the same, so it is a switch.
  shade: { off: { shade: 0 }, on: { shade: 8 } },
  bloom: { off: { bloom: false }, on: { bloom: true } },
  // grass: blades and tufts; clutter: flowers, pebbles, leaves, bushes; border: the woods and undergrowth round a zone
  plants: { off: { grass: 0, clutter: 0.3, border: 0.4 }, low: { grass: 0.4, clutter: 0.6, border: 0.6 }, medium: { grass: 0.7, clutter: 0.85, border: 1 }, high: { grass: 1, clutter: 1, border: 1 }, ultra: { grass: 1.6, clutter: 1.35, border: 1.2 } },
  // fx: what drifts in the air, the weather, and how many sparks a hit throws
  fx: { low: { fx: 0.5 }, medium: { fx: 0.75 }, high: { fx: 1 }, ultra: { fx: 1.4 } },
  // paint: pixels of ground picture, cells: ground vertices; surface: do materials carry bumps and wear or colour only
  texture: { low: { paint: 1024, cells: 128, surface: 'low' }, high: { paint: 2048, cells: 176, surface: 'high' } },
};
export const TIERS = ['low', 'medium', 'high', 'ultra'];
// dpr: the most pixels a screen pixel gets (a preset follows the screen; a custom choice has `res`, percent of full)
export const PRESETS = {
  low: { dpr: 1, shadows: 'low', aa: '0', shade: 'off', bloom: 'off', plants: 'low', fx: 'low', texture: 'low' },
  medium: { dpr: 1.25, shadows: 'medium', aa: '2', shade: 'on', bloom: 'on', plants: 'medium', fx: 'medium', texture: 'high' },
  high: { dpr: 2, shadows: 'high', aa: '4', shade: 'on', bloom: 'on', plants: 'high', fx: 'high', texture: 'high' },
  ultra: { dpr: 2, over: 1.5, shadows: 'ultra', aa: '4', shade: 'on', bloom: 'on', plants: 'ultra', fx: 'ultra', texture: 'high' },
};
// software GL (no graphics card, headless tests): no shadows, no air, a plain ground, sparse scatter
const SOFT = { dpr: 1, over: 1, res: null, shadow: 0, half: false, samples: 0, shade: 0, bloom: false, grass: 0, clutter: 1, border: 0.3, fx: 0.4, paint: 1024, cells: 80, surface: 'off', soft: true, stream: 'soft', crowd: 999, lod: 0 };
export const RES = { min: 50, max: 150, step: 5 };
const FULL = 2;                             // full resolution is the screen's own, up to this many pixels a CSS pixel
const OVER_MAX = 14e6;                      // drawing more pixels than the screen has stops here (4K at 150% would be 19 million)

export const preset = name => PRESETS[name] || PRESETS.high;
export const known = name => name === 'soft' || name in PRESETS;

// a choice (a preset, or a custom one with `res`) -> the numbers
export function resolve(choice, name = 'custom') {
  if (name === 'soft') return { ...SOFT };
  const out = { dpr: choice.dpr ?? FULL, over: choice.over ?? 1, res: choice.res ?? null, soft: false };
  for (const [k, levels] of Object.entries(OPTIONS)) Object.assign(out, levels[choice[k]] || levels[PRESETS.high[k]]);
  out.crowd = { off: 6, low: 6, medium: 10, high: 16, ultra: 40 }[choice.shadows] ?? 16;      // how many characters are drawn whole, the rest of a crowd being simpler figures (simple.js): it goes with the shadows, half of what each one costs
  out.lod = { off: 2.4, low: 2, medium: 1.4, high: 1, ultra: 0 }[choice.plants] ?? 1;      // how many pixels the simpler shape of something far away may be off (lod.js); 0: everything as it was made. It goes with the plants: a wood is most of it
  out.stream = name === 'low' || name === 'medium' ? name : out.surface === 'low' ? 'low' : 'high';      // how much ground is kept in memory (scenery-tiles.js LIMITS)
  return out;
}
// view: { w, h, dpr } in CSS pixels
export function ratioOf(s, { w, h, dpr = 1 }) {
  dpr = dpr || 1;
  const full = Math.min(FULL, dpr);
  let r = s.res != null ? full * s.res / 100 : Math.min(s.dpr, dpr);
  if (s.res == null && s.over > 1) r = Math.min(FULL, dpr * s.over);
  if (r > full) r = Math.max(full, Math.min(r, Math.sqrt(OVER_MAX / Math.max(1, w * h))));
  return r;
}
export const percentOf = (s, view) => Math.round(ratioOf(s, view) / Math.min(FULL, view.dpr || 1) * 100);
const snap = v => Math.max(RES.min, Math.min(RES.max, Math.round(v / RES.step) * RES.step));

// what the rows show for a preset, and what a custom choice starts from
export function toChoice(name, view) {
  const p = preset(name), out = { res: snap(percentOf(resolve(p, name), view)) };
  for (const k of Object.keys(OPTIONS)) out[k] = p[k];
  return out;
}
// a saved custom choice: unknown keys go, unknown values become High's
export function clean(c) {
  if (!c || typeof c !== 'object') return null;
  const out = { res: Number.isFinite(+c.res) && c.res !== null ? snap(+c.res) : 100 };
  for (const [k, levels] of Object.entries(OPTIONS)) out[k] = Object.hasOwn(levels, String(c[k])) ? String(c[k]) : PRESETS.high[k];
  return out;
}
export const CHOICES = ['auto', ...TIERS, 'custom'];
export const LIMITS = [30, 60, 120, 0];     // 0: every refresh of the screen
// a saved settings blob from any version -> one this version can use. A saved auto / low / medium / high stays as it is.
export function migrate(p) {
  const out = { ...p };
  out.gfxCustom = clean(p.gfxCustom);
  if (!CHOICES.includes(p.gfx) || (p.gfx === 'custom' && !out.gfxCustom)) out.gfx = 'auto';
  if (!LIMITS.includes(p.fpsLimit)) out.fpsLimit = 0;
  out.fpsShow = p.fpsShow === true;
  if (!p.gfxAuto || !AUTO_TIERS.includes(p.gfxAuto.tier)) out.gfxAuto = null;
  return out;
}

// ---------------------------------------------------------------- Auto
export const AUTO_TIERS = ['low', 'medium', 'high'];      // Auto never picks Ultra: it costs power for what most will not notice
// m: { gpu: the driver's name for the card, cores, touch, pixels: physical pixels on screen }
export function guessTier({ gpu = '', cores = 8, touch = false, pixels = 0 } = {}) {
  const g = String(gpu);
  let t = 2;
  if (touch) t = /apple|adreno \(tm\) [78]\d\d|mali-g7[1-9]\d|xclipse/i.test(g) ? 1 : 0;
  else if (/intel/i.test(g)) t = /\b[ab]\d{3}m?\b/i.test(g) ? 2 : /iris.*xe|arc/i.test(g) ? 1 : 0;                       // Arc cards / Xe and Arc in the processor / HD, UHD, Iris
  else if (/radeon/i.test(g)) t = /radeon (rx|pro)\b/i.test(g.replace(/\(tm\)/gi, '')) ? 2 : /\d{3}m\b|vega|graphics/i.test(g) && !/\br[2-7]\b/i.test(g) ? 1 : 0;
  else if (/nvidia|geforce/i.test(g)) t = /\bmx ?\d|\bgt ?\d|\b[4-8]\d\dm\b/i.test(g) ? 1 : 2;
  else if (/adreno|mali|powervr|videocore/i.test(g)) t = 0;
  if (cores <= 2) t = Math.min(t, 0); else if (cores <= 4) t = Math.min(t, 1);
  if (pixels > 6e6 && t === 1) t = 0;                                                          // a 4K screen on a processor's own graphics
  return AUTO_TIERS[t];
}

export const RULES = {
  window: 4000,             // frames are judged in stretches of this many ms
  slow: 0.8,                // under this share of the target for three stretches running: a step down
  awful: 0.5,               // under this share: two stretches are enough. One never is: a busy moment is not a slow machine
  good: 0.93, long: 0.04,   // at least this share, and no more than this many frames over 1.6 times their due
  climb: 60000,             // this long good without a break: try the next tier up ...
  again: 4,                 // ... and this many times longer after a tier has failed once
  fails: 2,                 // a tier that failed this often is not tried again until the page is reloaded
  settle: 6000,             // after a zone change, a load, a change of tier or coming back to the tab, nothing counts for this long
  gap: 1000,                // a frame longer than this was a pause, not a slow frame
};
export class Auto {
  // failed: tiers that were too much last time. They count once, so a new driver or a new screen gets its chance.
  constructor(tier = 'high', failed = {}) { this.tier = AUTO_TIERS.includes(tier) ? tier : 'high'; this.failed = {}; for (const t of AUTO_TIERS) if (failed?.[t] > 0) this.failed[t] = 1; this.wantUp = false; this.reset(); }
  reset() { this.t = 0; this.n = 0; this.long = 0; this.bad = 0; this.wait = 0; this.goodFor = 0; }
  // nothing that happens in the next `ms` says anything about the machine
  settle(ms = RULES.settle) { this.t = this.n = this.long = this.bad = 0; this.wait = Math.max(this.wait, ms); }
  // one drawn frame: ms since the one before, fps: what it could have been. Returns 'down' when the tier has just gone
  // down, 'up' when the next tier is worth a try (climb() takes it: the caller waits for a zone change), or null.
  frame(ms, fps = 60) {
    if (ms > RULES.gap) { this.settle(2000); return null; }
    if (this.wait > 0) { this.wait -= ms; return null; }
    this.t += ms; this.n++; if (ms > 1600 / fps) this.long++;
    if (this.t < RULES.window) return null;
    const share = this.n / this.t * 1000 / fps, long = this.long / this.n, spent = this.t;
    this.t = this.n = this.long = 0;
    if (share < RULES.slow) {
      this.bad++; this.goodFor = 0; this.wantUp = false;
      if (this.bad >= (share < RULES.awful ? 2 : 3)) return this.down();
      return null;
    }
    this.bad = 0;
    if (share < RULES.good || long > RULES.long) { this.goodFor = 0; return null; }
    this.goodFor += spent;
    const up = this.next();
    if (!this.wantUp && up && this.goodFor >= RULES.climb * RULES.again ** (this.failed[up] || 0)) { this.wantUp = true; return 'up'; }
    return null;
  }
  next() { const up = AUTO_TIERS[AUTO_TIERS.indexOf(this.tier) + 1]; return up && (this.failed[up] || 0) < RULES.fails ? up : null; }
  down() {
    const i = AUTO_TIERS.indexOf(this.tier);
    this.bad = 0;
    if (i <= 0) return null;
    this.failed[this.tier] = (this.failed[this.tier] || 0) + 1;
    this.tier = AUTO_TIERS[i - 1]; this.goodFor = 0; this.settle();
    return 'down';
  }
  climb() { const up = this.wantUp && this.next(); if (!up) return null; this.wantUp = false; this.goodFor = 0; this.tier = up; this.settle(); return 'up'; }
}

// ---------------------------------------------------------------- the frame rate limit
// due(now, limit): is this refresh of the screen one to draw? now: requestAnimationFrame's clock in ms.
// The average comes out right on any screen (60 on a 144 Hz one draws two refreshes in five). A screen no faster than
// the limit draws every refresh: rounding must not cost it one now and then.
export class Limiter {
  constructor() { this.next = 0; this.last = 0; this.every = 0; }
  due(now, limit) {
    const d = now - this.last; this.last = now;
    if (d > 0 && d < 250) this.every = this.every ? this.every + (d - this.every) * 0.1 : d;
    if (!limit) { this.next = 0; return true; }
    const step = 1000 / limit;
    if (this.every >= step * 0.94) { this.next = now + step; return true; }
    if (now < this.next - 1) return false;
    this.next = now - this.next > step ? now + step : this.next + step;
    return true;
  }
}
// frames a second over the last half second or so
export class Meter {
  constructor() { this.t = 0; this.n = 0; this.fps = 0; }
  frame(ms) { if (ms > RULES.gap) { this.t = this.n = 0; return false; } this.t += ms; this.n++; if (this.t < 500) return false; this.fps = Math.round(this.n / this.t * 1000); this.t = this.n = 0; return true; }
}

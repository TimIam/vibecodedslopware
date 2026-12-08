// The Endgame is 3D: quality tiers and the governor that picks one from the real frame time.
//
// No imports (render3d.js uses it; tools/quality-test.mjs runs it in node on made-up frame times).
//
// A tier is a row of numbers the renderer can change while the game runs, with no rebuild and no shader compile:
//   pr           the most device pixels per CSS px it draws (the canvas is scaled up by the browser)
//   shadow       side of the sun's shadow map in texels
//   shadowEvery  the shadow map is drawn again every n-th frame
//   grass        share of the grass tufts drawn (1 = everything a 'high' build scatters)
//   outline      2: every character has its ink outline; 1: only those near the boss (the crowd rule, tightened);
//                0: only the boss
//   crowd        scales the distances at which heroes in a crowd keep their outline and their cast shadow
//   cast, ink    the most heroes that cast a real shadow / keep their outline (the nearest to the boss; the rest get
//                a soft spot under them): a garrison of 150 then costs what a raid costs
// Tier 2 is exactly what `?q=low` has always been (software GL, the test tools); tier 4 what `?q=high` has been.
export const TIERS = [
  { name: 'floor',  pr: 0.7,  shadow: 512,  shadowEvery: 2, grass: 0.2,  outline: 0, crowd: 0.4, cast: 12, ink: 0 },
  { name: 'lean',   pr: 0.85, shadow: 1024, shadowEvery: 2, grass: 0.35, outline: 1, crowd: 0.6, cast: 24, ink: 20 },
  { name: 'low',    pr: 1,    shadow: 1024, shadowEvery: 1, grass: 0.5,  outline: 2, crowd: 1,   cast: 48, ink: 48 },
  { name: 'medium', pr: 1.25, shadow: 1024, shadowEvery: 1, grass: 0.75, outline: 2, crowd: 1,   cast: 48, ink: 48 },
  { name: 'high',   pr: 1.5,  shadow: 2048, shadowEvery: 1, grass: 1,    outline: 2, crowd: 1,   cast: 64, ink: 64 },
];
export const TIER_MAX = TIERS.length - 1;

// '?q=' / R.setQuality(): 'auto', a tier's name, or its number. → { auto, tier } (tier null: the default for the GPU)
export function parseQuality(q) {
  if (q == null || q === '' || q === 'auto') return { auto: true, tier: null };
  const s = String(q).toLowerCase();
  const byName = TIERS.findIndex(t => t.name === s);
  if (byName >= 0) return { auto: false, tier: byName };
  const n = Number(s);
  if (Number.isFinite(n)) return { auto: false, tier: Math.max(0, Math.min(TIER_MAX, Math.round(n))) };
  return { auto: true, tier: null };
}

// The governor. Feed it every frame's real length, gov.frame(ms); it answers with the tier to use from now on, or
// null for "stay". It is all hysteresis:
//   - frames are averaged over half-second buckets; a bucket is slow (mean over slowMs, under 50 a second), fast
//     (mean under fastMs: the screen's own rate, 58 a second or better) or neither (the dead band: nothing moves);
//   - downAfter (2 s) of slow buckets in a row: one tier down;
//   - upWait (6 s at first) of fast buckets in a row: one tier up, on probation. If it turns slow again inside
//     probation (10 s), that step up failed: back down, and upWait doubles (to 2 minutes at most). Three failed
//     tries at the same tier and that tier is the ceiling until relax() (a new level). A step up that holds for
//     30 s halves upWait again;
//   - after any change, and after hold(ms) (a level being built, a loading card), frames are ignored for a while;
//   - a frame over spikeMs (a hitch, a hidden tab) is thrown away with its bucket;
//   - if it has come all the way down to the floor and the frame is still slow and hardly shorter than when the
//     slide began (not 15% shorter, with half the pixels gone: the frame is waiting for the CPU or for a 30 Hz
//     screen, not for the GPU), it goes back up to where the slide began and does not step down again for a
//     minute (then two, four… up to ten): lower quality that buys no frames is never kept.
export function createGovernor(o = {}) {
  const C = {
    min: 0, max: TIER_MAX, slowMs: 20, fastMs: 17.3, bucketMs: 500, downAfter: 2000, upAfter: 6000, upMax: 120000,
    probation: 10000, settle: 1500, spikeMs: 250, gain: 0.85, lockMs: 60000, lockMax: 600000, ...o,
  };
  const G = {
    tier: Math.max(C.min, Math.min(C.max, o.tier ?? C.max)), cfg: C,
    now: 0,            // ms of frames fed so far (its own clock: only frames count)
    upWait: C.upAfter, ceiling: C.max, fails: 0, failTier: -1,
    lastUp: -1e12, lastChange: -1e12, ignoreUntil: 0, downLockUntil: 0,
    slowRun: 0, fastRun: 0, bT: 0, bN: 0, mean: 0,
    lock: C.lockMs, slide: null,   // slide: { tier, mean } where and at what frame time the way down began
    log: [],           // [{ at, from, to, why }] the last 20 changes
  };
  const change = (to, why) => {
    const from = G.tier;
    G.tier = to; G.lastChange = G.now; G.ignoreUntil = G.now + C.settle;
    G.slowRun = G.fastRun = 0; G.bT = G.bN = 0;
    G.log.push({ at: Math.round(G.now), from, to, why }); if (G.log.length > 20) G.log.shift();
    return to;
  };
  // a frame took ms: → the new tier, or null
  G.frame = ms => {
    if (!(ms > 0)) return null;
    if (ms > C.spikeMs) { G.bT = G.bN = 0; return null; }
    G.now += ms;
    if (G.now < G.ignoreUntil) return null;
    G.bT += ms; G.bN++;
    if (G.bT < C.bucketMs) return null;
    const mean = G.mean = G.bT / G.bN, span = G.bT;
    G.bT = G.bN = 0;
    // a step up that has held long enough: the next try may come sooner again
    if (G.lastUp > -1e11 && G.now - G.lastUp > 30000 && G.upWait > C.upAfter) { G.upWait = Math.max(C.upAfter, G.upWait / 2); G.lastUp = G.now; }
    if (mean > C.slowMs) { G.slowRun += span; G.fastRun = 0; }
    else if (mean < C.fastMs) { G.fastRun += span; G.slowRun = 0; G.slide = null; }
    else { G.slowRun = G.fastRun = 0; G.slide = null; }
    // at the floor and still slow: did the whole way down buy anything?
    if (G.slide && G.tier === C.min && G.slowRun >= C.downAfter) {
      const from = G.slide;
      G.slide = null;
      if (mean > from.mean * C.gain) {
        G.downLockUntil = G.now + G.lock; G.lock = Math.min(C.lockMax, G.lock * 2);
        return change(Math.min(G.ceiling, from.tier), 'no gain');
      }
    }
    if (G.slowRun >= C.downAfter && G.tier > C.min && G.now >= G.downLockUntil) {
      if (G.now - G.lastUp < C.probation + C.settle) {
        // the step up did not hold
        G.upWait = Math.min(C.upMax, G.upWait * 2);
        if (G.failTier === G.tier) G.fails++; else { G.failTier = G.tier; G.fails = 1; }
        if (G.fails >= 3) G.ceiling = G.tier - 1;
        G.lastUp = -1e12;
        return change(G.tier - 1, 'step up failed');
      }
      G.slide ||= { tier: G.tier, mean };
      return change(G.tier - 1, 'slow');
    }
    if (G.fastRun >= G.upWait && G.tier < Math.min(C.max, G.ceiling)) { G.lastUp = G.now; G.slide = null; return change(G.tier + 1, 'headroom'); }
    return null;
  };
  // nothing is judged for ms (a level is being built, shaders compile, a card is up)
  G.hold = (ms = C.settle) => { G.ignoreUntil = Math.max(G.ignoreUntil, G.now + ms); G.bT = G.bN = 0; G.slowRun = G.fastRun = 0; };
  // a new level: what was too much for the last one may be fine here
  G.relax = () => { G.ceiling = C.max; G.fails = 0; G.failTier = -1; G.upWait = Math.min(G.upWait, C.upAfter * 2); G.downLockUntil = 0; G.slide = null; G.lock = C.lockMs; };
  G.set = t => { G.tier = Math.max(C.min, Math.min(C.max, t)); G.slowRun = G.fastRun = 0; G.bT = G.bN = 0; G.ignoreUntil = G.now + C.settle; };
  return G;
}

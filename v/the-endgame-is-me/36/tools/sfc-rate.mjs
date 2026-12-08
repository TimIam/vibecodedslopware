// Rates the 16-bit tracks in js/sfc-score.js for intensity, epicness, creepiness and calmness, measured from the music
// itself (the score's notes and the rendered base stem), and decides where each one plays:
//   ending  the lowest intensity and creepiness with the highest calmness   (calm - intensity - creepiness)
//   secret  the most creepy of the rest                                     (the Udderly Secret Level)
//   title   the most epic of the rest
//   6       pinned: the cover of the cello score's level 6 (PINNED)
//   1 to 7  calmness at most 5 (CALM_MAX) and lower every level; where more tracks fit, the most intense
//           win, and the leftovers are unplaced (jukebox only)
// Writes js/sfc-slots.js, which the game reads. Rerun after changing the score:
//   node the-endgame-is-me/tools/sfc-rate.mjs            (writes, prints the table)
//   node the-endgame-is-me/tools/sfc-rate.mjs --check    (exits 1 if sfc-slots.js is stale)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBank, renderEvents, foldTail, fft, hashStr, SR } from '../js/sfc.js';
import { BANK } from '../js/sfc-bank.js';
import { SFC_TRACKS, makeScore } from '../js/sfc-score.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'js', 'sfc-slots.js');
const PERC = new Set(['timp', 'bigdrum', 'snare', 'hat', 'cymbal', 'susp', 'tam', 'wood', 'clap']);
const BIG = new Set(['timp', 'bigdrum', 'cymbal', 'tam', 'susp']);
const GRAND = new Set(['horn', 'trumpet', 'lowbrass', 'choir', 'ooh']);
const LEAD = new Set(['horn', 'trumpet', 'flute', 'oboe', 'celesta', 'glass', 'lowbrass', 'strings']);
// how rough an interval class sounds: semitone/major seventh worst, tritone next, whole tone a little
const ROUGH = [0, 1, 0.25, 0, 0, 0, 0.8];

function scoreFeatures(t) {
  const { b, events } = makeScore(t);
  t.base(b);
  const secs = t.seconds, pitched = events.filter(e => !PERC.has(e.inst)), perc = events.filter(e => PERC.has(e.inst));
  const onsets = new Set(events.map(e => Math.round(e.t * 100))).size / secs;
  const percRate = perc.length / secs;
  const noteTime = pitched.reduce((s, e) => s + e.d, 0);
  const vel = pitched.reduce((s, e) => s + e.v * e.d, 0) / noteTime;
  const durs = pitched.map(e => e.d).sort((x, y) => x - y);
  const dur = durs[Math.floor(durs.length / 2)];
  const grand = (pitched.filter(e => GRAND.has(e.inst)).reduce((s, e) => s + e.d * e.v, 0) + 0.5 * perc.filter(e => BIG.has(e.inst)).reduce((s, e) => s + e.v, 0)) / secs;
  // walk the piece in eighths of a second: how many notes, how rough, how low, how wide
  let polySum = 0, sparse = 0, rough = 0, roughN = 0, n = 0;
  const heard = [];
  for (let x = 0; x < secs; x += 0.125, n++) {
    const on = pitched.filter(e => e.t <= x && e.t + e.d > x);
    polySum += on.length;
    if (on.length <= 2) sparse++;
    for (const e of on) heard.push(e.m);
    const w = new Map();
    for (const e of on) w.set(e.m % 12, Math.max(w.get(e.m % 12) || 0, e.v));
    const pcs = [...w.keys()];
    for (let i = 0; i < pcs.length; i++) for (let j = i + 1; j < pcs.length; j++) {
      const ic = Math.min((pcs[i] - pcs[j] + 12) % 12, (pcs[j] - pcs[i] + 12) % 12);
      rough += ROUGH[ic] * w.get(pcs[i]) * w.get(pcs[j]); roughN++;
    }
  }
  heard.sort((x, y) => x - y);
  const pct = q => heard[Math.floor(q * (heard.length - 1))];
  const low = heard.filter(m => m < 45).length / heard.length;
  // melodic chromaticism in the lead lines, and how much of the harmony is diminished
  const lead = pitched.filter(e => LEAD.has(e.inst)).sort((x, y) => x.t - y.t);
  let semis = 0, steps = 0;
  for (let i = 1; i < lead.length; i++) {
    if (lead[i].inst !== lead[i - 1].inst || lead[i].t - lead[i - 1].t > 2) continue;
    const iv = Math.abs(lead[i].m - lead[i - 1].m);
    if (iv === 0) continue;
    steps++; if (iv === 1) semis++;
  }
  const chTime = b.chords.reduce((s, c) => s + c.dur, 0);
  const dim = b.chords.filter(c => c.qual.startsWith('dim') || c.qual === 'aug').reduce((s, c) => s + c.dur, 0) / chTime;
  const major = b.chords.filter(c => ['', '7', 'maj7'].includes(c.qual)).reduce((s, c) => s + c.dur, 0) / chTime;
  return {
    pulse: t.pulse, onsets, percRate, vel, dur, grand, poly: polySum / n, sparse: sparse / n,
    diss: rough / Math.max(1, roughN), span: pct(0.95) - pct(0.05), low,
    chroma: semis / Math.max(1, steps) + 0.5 * dim, major,
  };
}

// loudness, brightness, how much the spectrum keeps changing, and how much the loudness moves, from the render
function audioFeatures(t, bank) {
  const { b, events } = makeScore(t);
  t.base(b);
  const r = renderEvents(bank, events, { seconds: t.seconds + 3, echo: t.echo, seed: hashStr(t.id) });
  const loopN = Math.round(t.seconds * SR), Lc = foldTail(r.L, loopN), Rc = foldTail(r.R, loopN);
  const N = 2048, hop = 1024, re = new Float64Array(N), im = new Float64Array(N);
  let prev = null, cSum = 0, eSum = 0, flux = 0, frames = 0, sq = 0;
  const dbs = [];
  for (let i = 0; i < loopN; i++) { const m = (Lc[i] + Rc[i]) / 2; sq += m * m; }
  for (let s = 0; s + N <= loopN; s += hop) {
    let e = 0;
    for (let i = 0; i < N; i++) {
      const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N), x = (Lc[s + i] + Rc[s + i]) / 2;
      re[i] = x * w; im[i] = 0; e += x * x;
    }
    fft(re, im, false);
    const mag = new Float64Array(N / 2);
    let num = 0, den = 0, fl = 0, tot = 0;
    for (let k = 1; k < N / 2; k++) {
      mag[k] = Math.hypot(re[k], im[k]);
      const p = mag[k] * mag[k];
      num += k * SR / N * p; den += p; tot += mag[k];
      if (prev) fl += Math.max(0, mag[k] - prev[k]);
    }
    if (den > 0) { cSum += num / den * e; eSum += e; }
    if (prev && tot > 0) { flux += fl / tot; frames++; }
    prev = mag;
    dbs.push(10 * Math.log10(e / N + 1e-12));
  }
  const mean = dbs.reduce((a, x) => a + x, 0) / dbs.length;
  const dyn = Math.sqrt(dbs.reduce((a, x) => a + (x - mean) ** 2, 0) / dbs.length);
  return { loud: 10 * Math.log10(sq / loopN + 1e-12), bright: cSum / eSum, flux: flux / frames, dyn };
}

// each score is a weighted sum of features standardised across the tracks, squashed onto 0 to 10
const WEIGHTS = {
  intensity: { onsets: 1, percRate: 1, pulse: 1, loud: 0.8, flux: 0.5, bright: 0.4 },
  epicness: { grand: 1, span: 0.8, poly: 0.7, loud: 0.6, dyn: 0.4, diss: -0.4, sparse: -0.3 },
  creepiness: { diss: 1, chroma: 0.8, sparse: 0.6, low: 0.4, major: -0.7, vel: -0.4 },
  // calm is low energy AND no unease: slow and soft is not enough if it is full of semitones and diminished chords
  calmness: { onsets: -0.8, percRate: -0.8, pulse: -0.8, dur: 0.6, loud: -0.6, flux: -0.3, diss: -1, chroma: -0.6, major: 0.7 },
};

// slots a track is given outright, before the rules run: level 6 is the cover of the cello score's level 6
const PINNED = { 6: 'renewal' };
// no level track may be calmer than this, and each level is less calm than the one before
const CALM_MAX = 5;

export function rate() {
  const bank = createBank(BANK, 1);
  const rows = SFC_TRACKS.map(t => ({ id: t.id, name: t.name, f: { ...scoreFeatures(t), ...audioFeatures(t, bank) } }));
  const keys = Object.keys(rows[0].f), z = {};
  for (const k of keys) {
    const xs = rows.map(r => r.f[k]), m = xs.reduce((a, x) => a + x, 0) / xs.length;
    const sd = Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length) || 1;
    z[k] = x => (x - m) / sd;
  }
  for (const [q, w] of Object.entries(WEIGHTS)) {
    const raw = rows.map(r => Object.entries(w).reduce((s, [k, c]) => s + c * z[k](r.f[k]), 0));
    const sd = Math.sqrt(raw.reduce((a, x) => a + x * x, 0) / raw.length) || 1;
    rows.forEach((r, i) => { r[q] = Math.round(100 / (1 + Math.exp(-1.6 * raw[i] / sd))) / 10; });
  }
  // the slots, in the order the brief gives them
  const left = new Set(rows.map(r => r.id)), byId = id => rows.find(r => r.id === id);
  const best = (score) => [...left].map(byId).sort((a, b) => score(b) - score(a))[0].id;
  const slots = {};
  for (const [s, id] of Object.entries(PINNED)) { if (!byId(id)) throw new Error('pinned track missing: ' + id); slots[s] = id; left.delete(id); }
  slots.ending = best(r => r.calmness - r.intensity - r.creepiness); left.delete(slots.ending);
  slots.secret = best(r => r.creepiness); left.delete(slots.secret);
  slots.title = best(r => r.epicness); left.delete(slots.title);
  // levels 1 to 7: calmness at most CALM_MAX and falling every level, around the pinned ones. Of the tracks that fit
  // a gap, the most intense win; the rest stay unplaced (still in the jukebox).
  const pool = [...left].map(byId).filter(r => r.calmness <= CALM_MAX);
  const fixed = Object.keys(PINNED).map(Number).sort((a, b) => a - b);
  let lo = 1;
  for (const stop of [...fixed, 8]) {
    const ceil = lo === 1 ? CALM_MAX + 1e-9 : byId(slots[lo - 1]).calmness, floor = stop === 8 ? -1 : byId(slots[stop]).calmness;
    const need = stop - lo;
    const fit = pool.filter(r => r.calmness < ceil && r.calmness > floor && !Object.values(slots).includes(r.id));
    const byCalm = [...new Map(fit.sort((a, b) => b.intensity - a.intensity).map(r => [r.calmness, r])).values()];
    if (byCalm.length < need) throw new Error(`levels ${lo} to ${stop - 1} need ${need} tracks with calmness under ${ceil.toFixed(1)} and over ${floor.toFixed(1)}, all different (so far ${JSON.stringify(slots)}); have ${byCalm.map(r => r.id + ' ' + r.calmness).join(', ') || 'none'}`, { cause: rows });
    byCalm.slice(0, need).sort((a, b) => b.calmness - a.calmness).forEach((r, i) => { slots[lo + i] = r.id; });
    lo = stop + 1;
  }
  return { rows, slots };
}

function render({ rows, slots }) {
  const R = rows.map(r => `  ${r.id}: { intensity: ${r.intensity}, epicness: ${r.epicness}, creepiness: ${r.creepiness}, calmness: ${r.calmness} },`).join('\n');
  const S = ['title', 1, 2, 3, 4, 5, 6, 7, 'secret', 'ending'].map(k => `  ${k}: '${slots[k]}',`).join('\n');
  return `// Generated by tools/sfc-rate.mjs from the music itself (score and rendered audio). Do not edit by hand:
// change js/sfc-score.js and rerun it. Scores are 0 to 10, relative to these tracks.
export const RATINGS = {
${R}
};
// title: the most epic. 6: the cover of the cello level 6. 1 to 7: calmness 5 at most, falling level by level.
// secret: the most creepy. ending: the calmest, least intense, least creepy. Anything else is jukebox only.
export const SLOTS = {
${S}
};
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = rate(), text = render(res);
  if (process.argv.includes('--check')) {
    const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (now !== text) { console.error('js/sfc-slots.js is stale: run node the-endgame-is-me/tools/sfc-rate.mjs'); process.exit(1); }
    console.log('sfc-slots.js is up to date');
  } else {
    fs.writeFileSync(OUT, text);
    const where = id => Object.entries(res.slots).filter(([, v]) => v === id).map(([k]) => /^\d$/.test(k) ? 'level ' + k : k).join(', ');
    const sorted = [...res.rows].sort((a, b) => (a.intensity + a.epicness) - (b.intensity + b.epicness));
    console.log('track'.padEnd(36), 'inten', 'epic ', 'creep', 'calm ', ' slot');
    for (const r of sorted) console.log(r.name.padEnd(36), ...['intensity', 'epicness', 'creepiness', 'calmness'].map(q => r[q].toFixed(1).padStart(5)), '', where(r.id));
    if (process.argv.includes('--features')) for (const r of res.rows) console.log(r.id, JSON.stringify(Object.fromEntries(Object.entries(r.f).map(([k, v]) => [k, +v.toFixed(3)]))));
    console.log('wrote', path.relative(process.cwd(), OUT));
  }
}

// A library of 16-bit battle, magic and menu sound effects for the sfc.js chip, in the style of the era's JRPGs and
// kept for later: nothing in the game plays these yet. Every one is an original recipe of notes on the instruments in
// sfc-bank.js; nothing is sampled. tools/sfc-sfx.mjs renders them to WAV files in sfx16/, tools/soundboard.html plays them.
// Each entry: { group, desc, secs, echo, ev } where ev lists { inst, m, t, d, v, pan, o } with times in seconds.
import { midi } from './sfc-score.js';

const n = x => typeof x === 'string' ? midi(x) : x;
const ev = (inst, m, t, d, v = 0.8, o = {}, pan = 0) => ({ inst, m: n(m), t, d, v, pan, o });
const run = (inst, notes, t0, gap, d, v = 0.7, o = {}, pan = 0) => notes.map((m, i) => ev(inst, m, t0 + i * gap, d, v, o, pan));
const bend = (...pts) => ({ bend: pts });            // [time, cents] points from the note's start
const DRY = null, ROOM = { ms: 96, fb: 0.25, vol: 0.22 }, HALL = { ms: 192, fb: 0.45, vol: 0.32 }, CAVE = { ms: 240, fb: 0.6, vol: 0.42 };

// a little deterministic scatter for crackles and bubbles
const scatter = (count, span, seed) => {
  const out = [];
  let a = seed;
  for (let i = 0; i < count; i++) { a = (a * 9301 + 49297) % 233280; out.push(a / 233280 * span); }
  return out.sort((x, y) => x - y);
};

export const SFX16 = {
  // ---------------------------------------------------------------- melee
  slash: {
    group: 'combat', desc: 'A sword cut: air torn open, a thin metal glint', secs: 0.5, echo: ROOM,
    ev: [ev('wind', 74, 0, 0.16, 0.95, { a: 0.01, r: 0.07, ...bend([0, -1200], [0.07, 700], [0.16, -400]) }), ev('saw', 'C6', 0.02, 0.05, 0.35, { r: 0.04, ...bend([0, 0], [0.05, -1200]) })],
  },
  slash_heavy: {
    group: 'combat', desc: 'A great axe or a boss claw: slower, lower, heavier', secs: 0.8, echo: ROOM,
    ev: [ev('wind', 62, 0, 0.32, 1, { a: 0.03, r: 0.12, ...bend([0, -1500], [0.18, 500], [0.32, -600]) }), ev('thump', 'G3', 0.2, 0.3, 0.7)],
  },
  hit: {
    group: 'combat', desc: 'A blow landing: body thump, snap, a falling blip', secs: 0.45, echo: ROOM,
    ev: [ev('thump', 'C4', 0, 0.25, 0.9), ev('snare', 'G4', 0, 0.12, 0.55), ev('square', 'A4', 0, 0.07, 0.45, { r: 0.02, ...bend([0, 0], [0.07, -1900]) })],
  },
  critical: {
    group: 'combat', desc: 'A critical: two hits on top of each other and a bright ring', secs: 1.0, echo: HALL,
    ev: [ev('thump', 'D4', 0, 0.25, 0.95), ev('snare', 'A4', 0, 0.12, 0.6), ev('thump', 'A4', 0.06, 0.25, 0.85), ev('snare', 'E5', 0.06, 0.12, 0.55),
      ev('bell', 'E6', 0.06, 0.5, 0.55), ev('square', 'E6', 0.06, 0.1, 0.35, { r: 0.05, vib: { depth: 60, rate: 28, delay: 0 } }), ev('cymbal', 60, 0.06, 0.8, 0.35)],
  },
  punch: {
    group: 'combat', desc: 'A bare-handed hit', secs: 0.35, echo: ROOM,
    ev: [ev('thump', 'G3', 0, 0.2, 1), ev('hiss', 60, 0, 0.05, 0.5, { noise: 3000, r: 0.03 })],
  },
  miss: {
    group: 'combat', desc: 'A swing at nothing', secs: 0.45, echo: ROOM,
    ev: [ev('wind', 67, 0, 0.22, 0.55, { a: 0.02, r: 0.1, ...bend([0, -700], [0.22, 500]) })],
  },
  parry: {
    group: 'combat', desc: 'Steel on steel: a clang and its ring', secs: 1.0, echo: HALL,
    ev: [ev('bell', 'E6', 0, 0.35, 0.7, { r: 0.4 }), ev('bell', 'B6', 0.004, 0.25, 0.5, { r: 0.3 }), ev('hiss', 60, 0, 0.03, 0.6, { noise: 14000, r: 0.02 }), ev('thump', 'C5', 0, 0.1, 0.4)],
  },
  arrow: {
    group: 'combat', desc: 'An arrow in flight, then the thunk', secs: 0.6, echo: ROOM,
    ev: [ev('sine', 'C7', 0, 0.26, 0.4, { r: 0.03, ...bend([0, 0], [0.26, -500]) }), ev('wind', 79, 0, 0.26, 0.3, { a: 0.02, r: 0.04 }), ev('thump', 'G4', 0.26, 0.15, 0.8), ev('wood', 'F5', 0.26, 0.1, 0.5)],
  },
  bow: {
    group: 'combat', desc: 'A bowstring let go', secs: 0.5, echo: ROOM,
    ev: [ev('pizz', 'G3', 0, 0.3, 0.8), ev('wind', 76, 0.01, 0.12, 0.4, { a: 0.01, r: 0.05, ...bend([0, 0], [0.12, 900]) })],
  },
  hurt: {
    group: 'combat', desc: 'The party member took damage: three falling blips', secs: 0.4, echo: DRY,
    ev: [...run('square', ['E5', 'C5', 'G4'], 0, 0.045, 0.04, 0.5, { r: 0.015 }), ev('hiss', 60, 0, 0.12, 0.25, { noise: 6000, r: 0.05 })],
  },
  enemy_die: {
    group: 'combat', desc: 'A monster dissolving: a falling shimmer that thins to nothing', secs: 1.6, echo: HALL,
    ev: [ev('wind', 72, 0, 1.1, 0.7, { a: 0.02, r: 0.3, ...bend([0, 600], [1.1, -2400]) }), ...run('celesta', ['B6', 'G6', 'E6', 'C6', 'A5', 'F5', 'D5'], 0.05, 0.09, 0.3, 0.45),
      ev('hiss', 60, 0, 0.9, 0.3, { noise: 9000, a: 0.01, sl: 0, d: 0.35 })],
  },
  boss_die: {
    group: 'combat', desc: 'Something huge breaking apart: blasts in a chain, a collapse, a long low groan', secs: 4.5, echo: CAVE,
    ev: [ev('tam', 'C2', 0, 4, 0.8), ...[0, 0.35, 0.6, 1.0, 1.3].flatMap((t, i) => [ev('bigdrum', 60, t, 1.2, 0.9 - i * 0.08), ev('crumble', 'C4', t, 1.4, 0.7, {}, i % 2 ? 0.4 : -0.4)]),
      ev('lowbrass', 'C2', 0.2, 3, 0.75, { a: 0.3, r: 0.8, ...bend([0, 0], [3, -1200]) }), ev('lowbrass', 'Db2', 0.2, 3, 0.6, { a: 0.3, r: 0.8, ...bend([0, 0], [3, -1300]) }),
      ev('wind', 48, 0, 4, 0.8, { a: 0.4, r: 1.2, ...bend([0, 0], [4, -1200]) })],
  },
  explosion: {
    group: 'combat', desc: 'A blast with debris raining after', secs: 1.8, echo: HALL,
    ev: [ev('bigdrum', 60, 0, 1.2, 1), ev('hiss', 60, 0, 0.7, 0.75, { noise: 5000, a: 0, sl: 0, d: 0.25 }), ev('crumble', 'D4', 0.05, 1.5, 0.75), ev('hiss', 60, 0, 0.3, 0.5, { noise: 1200, a: 0, sl: 0, d: 0.15 })],
  },

  // ---------------------------------------------------------------- magic
  fire: {
    group: 'magic', desc: 'Flame bursting up and crackling', secs: 1.6, echo: HALL,
    ev: [ev('wind', 70, 0, 1.0, 0.85, { a: 0.08, r: 0.4, ...bend([0, -900], [0.25, 500], [1, -200]) }), ev('saw', 'C3', 0, 1.0, 0.35, { a: 0.05, r: 0.3, vib: { depth: 40, rate: 9, delay: 0 } }),
      ...scatter(16, 1.1, 11).map((t, i) => ev('hiss', 60, t, 0.025, 0.55, { noise: 4000 + (i % 4) * 2500, r: 0.01 }, (i % 3 - 1) * 0.4))],
  },
  ice: {
    group: 'magic', desc: 'Frost: glassy chimes tumbling down, then it shatters', secs: 1.5, echo: HALL,
    ev: [...run('celesta', ['E7', 'B6', 'G6', 'E6', 'B5', 'G5'], 0, 0.06, 0.4, 0.55), ...run('glass', ['B5', 'E6'], 0, 0.02, 0.5, 0.4), ev('shatter', 60, 0.42, 0.7, 0.85), ev('hiss', 60, 0, 0.4, 0.3, { noise: 12000, a: 0.2, r: 0.1 })],
  },
  bolt: {
    group: 'magic', desc: 'Lightning: a buzzing charge, the crack, the roll of thunder', secs: 2.2, echo: CAVE,
    ev: [ev('square', 'C5', 0, 0.25, 0.4, { vib: { depth: 300, rate: 32, delay: 0 }, r: 0.02, ...bend([0, -1200], [0.25, 1200]) }), ev('hiss', 60, 0.25, 0.08, 1, { noise: 16000, r: 0.05 }),
      ev('bigdrum', 60, 0.27, 1.5, 0.9), ev('wind', 50, 0.3, 1.6, 0.7, { a: 0.1, r: 0.8 }), ev('crumble', 'C3', 0.35, 1.5, 0.45)],
  },
  quake: {
    group: 'magic', desc: 'The ground heaving: drum, rubble and a rumble underneath', secs: 2.6, echo: HALL,
    ev: [ev('wind', 40, 0, 2.2, 0.9, { a: 0.2, r: 0.6 }), ...[0, 0.3, 0.55, 0.9, 1.3].map((t, i) => ev('bigdrum', 60, t, 1.2, 0.85 - i * 0.07)), ev('crumble', 'C3', 0.1, 1.6, 0.8), ev('crumble', 'G3', 0.8, 1.6, 0.6),
      ...Array.from({ length: 18 }, (_, i) => ev('timp', 'D2', i * 0.09, 0.3, 0.35 + 0.02 * i))],
  },
  aero: {
    group: 'magic', desc: 'A gust spell: two whirlwinds crossing left and right', secs: 1.4, echo: HALL,
    ev: [ev('wind', 64, 0, 1.0, 0.75, { a: 0.1, r: 0.3, ...bend([0, -600], [0.5, 900], [1, -300]) }, -0.6), ev('wind', 69, 0.12, 1.0, 0.7, { a: 0.1, r: 0.3, ...bend([0, 600], [0.5, -700], [1, 400]) }, 0.6)],
  },
  cure: {
    group: 'magic', desc: 'Healing: a rising sparkle on harp and celesta, a glass glow under it', secs: 1.8, echo: HALL,
    ev: [...run('harp', ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0, 0.055, 0.6, 0.55), ...run('celesta', ['G6', 'C7', 'E7'], 0.3, 0.07, 0.6, 0.45), ev('glass', 'C6', 0, 1.1, 0.4), ev('glass', 'G6', 0.1, 1.0, 0.3)],
  },
  revive: {
    group: 'magic', desc: 'Back from the dead: the choir swells and a bell rings', secs: 2.6, echo: CAVE,
    ev: [ev('choir', 'C5', 0, 1.6, 0.6), ev('choir', 'E5', 0, 1.6, 0.55), ev('choir', 'G5', 0, 1.6, 0.55), ev('choir', 'C6', 0.15, 1.45, 0.45), ev('bell', 'C6', 0.9, 1.5, 0.6), ...run('celesta', ['C6', 'E6', 'G6', 'C7'], 1.0, 0.08, 0.6, 0.45)],
  },
  poison: {
    group: 'magic', desc: 'Something bubbling and sickly', secs: 1.3, echo: ROOM,
    ev: [...scatter(9, 0.9, 5).map((t, i) => ev('tri', 40 + (i * 5) % 9, t, 0.09, 0.6, { r: 0.02, ...bend([0, -200], [0.09, 900]) })), ev('organ', 'Db3', 0, 1.0, 0.25, { vib: { depth: 70, rate: 3, delay: 0 } }), ev('organ', 'D3', 0, 1.0, 0.25)],
  },
  drain: {
    group: 'magic', desc: 'Life being pulled out of something: a sagging, wavering tone', secs: 1.4, echo: HALL,
    ev: [ev('sine', 'A5', 0, 1.0, 0.5, { a: 0.1, r: 0.3, vib: { depth: 80, rate: 6, delay: 0 }, ...bend([0, 0], [1, -1700]) }), ev('breath', 64, 0, 1.0, 0.5, { ...bend([0, 0], [1, -900]) }), ev('glass', 'E5', 0.1, 0.8, 0.25)],
  },
  cast: {
    group: 'magic', desc: 'A spell gathering: everything rising and trilling, ready to go off', secs: 1.4, echo: HALL,
    ev: [ev('saw', 'C3', 0, 1.0, 0.35, { a: 0.4, r: 0.1, ...bend([0, 0], [1, 2400]) }), ev('square', 'G3', 0, 1.0, 0.25, { a: 0.4, r: 0.1, ...bend([0, 0], [1, 2400]) }), ev('wind', 60, 0, 1.0, 0.6, { a: 0.5, r: 0.1, ...bend([0, 0], [1, 1500]) }),
      ...Array.from({ length: 12 }, (_, i) => ev('celesta', i % 2 ? 'E6' : 'G6', 0.3 + i * 0.06, 0.1, 0.25 + i * 0.03))],
  },
  summon: {
    group: 'magic', desc: 'Something vast answering a call: gong, a swirl of air, the whole choir', secs: 3.6, echo: CAVE,
    ev: [ev('tam', 'C2', 0, 3.5, 0.75), ev('wind', 55, 0, 2.6, 0.75, { a: 0.6, r: 0.8, ...bend([0, -1200], [1.6, 1200], [2.6, 0]) }), ...['D4', 'A4', 'D5', 'F#5', 'A5'].map((m, i) => ev('choir', m, 0.6 + i * 0.06, 2.4, 0.5)),
      ev('bell', 'D6', 1.2, 2, 0.55), ev('timp', 'D2', 0.6, 2, 0.8), ev('susp', 60, 0, 0.7, 0.5, { a: 0.6, r: 0.3 }), ev('cymbal', 60, 0.6, 3, 0.55)],
  },
  haste: {
    group: 'magic', desc: 'Speed up: a quick bright run upward', secs: 0.8, echo: ROOM,
    ev: [...run('square', ['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'], 0, 0.028, 0.04, 0.45, { r: 0.02 }), ...run('celesta', ['C6', 'G6', 'C7'], 0.15, 0.04, 0.3, 0.35)],
  },
  slow: {
    group: 'magic', desc: 'Slow down: a sagging run downward, each note drooping', secs: 1.3, echo: HALL,
    ev: run('square', ['C6', 'G5', 'E5', 'C5', 'G4'], 0, 0.16, 0.15, 0.4, { r: 0.05, ...bend([0, 0], [0.15, -150]) }),
  },
  barrier: {
    group: 'magic', desc: 'A shield going up: a ring of bells and a hum that holds', secs: 1.8, echo: HALL,
    ev: [ev('bell', 'A5', 0, 1.2, 0.55), ev('glass', 'A5', 0, 1.3, 0.4), ev('glass', 'E6', 0.08, 1.2, 0.35), ev('sine', 'A3', 0, 1.3, 0.35, { a: 0.1, r: 0.4, trem: { depth: 0.3, rate: 7 } }), ...run('celesta', ['A6', 'E7', 'A7'], 0.05, 0.05, 0.4, 0.3)],
  },
  desperation: {
    group: 'magic', desc: 'A last-stand move about to go off: a hit of brass and a cymbal', secs: 1.8, echo: HALL,
    ev: [...['C3', 'G3', 'C4', 'Eb4', 'G4'].map(m => ev(/[0-3]$/.test(m) ? 'lowbrass' : 'trumpet', m, 0, 0.5, 0.85)), ev('timp', 'C3', 0, 1.2, 0.9), ev('cymbal', 60, 0, 1.6, 0.6), ev('bigdrum', 60, 0, 1.2, 0.8),
      ev('trem', 'G5', 0.05, 1.0, 0.4, { a: 0.02, r: 0.4 })],
  },

  // ---------------------------------------------------------------- the boss side (stomps and roars)
  stomp: {
    group: 'combat', desc: 'A giant foot coming down', secs: 1.4, echo: HALL,
    ev: [ev('bigdrum', 60, 0, 1.2, 1), ev('crumble', 'C3', 0.02, 1.2, 0.6), ev('timp', 'C2', 0, 0.8, 0.7)],
  },
  roar: {
    group: 'combat', desc: 'A big animal roar: low brass bending down over a breathy rasp', secs: 1.8, echo: CAVE,
    ev: [ev('lowbrass', 'E2', 0, 1.2, 0.9, { a: 0.08, r: 0.4, vib: { depth: 30, rate: 11, delay: 0 }, ...bend([0, 200], [0.3, 0], [1.2, -500]) }), ev('lowbrass', 'F2', 0, 1.2, 0.7, { a: 0.08, r: 0.4, ...bend([0, 200], [1.2, -600]) }),
      ev('breath', 52, 0, 1.2, 0.8, { a: 0.06, r: 0.4, ...bend([0, 400], [1.2, -700]) }), ev('saw', 'E3', 0, 1.0, 0.25, { a: 0.05, r: 0.3, vib: { depth: 50, rate: 17, delay: 0 }, ...bend([0, 0], [1, -700]) })],
  },

  // ---------------------------------------------------------------- jingles (all original)
  level_up: {
    group: 'jingle', desc: 'A level gained: a dotted brass climb to a held chord', secs: 2.2, echo: HALL,
    ev: [...[['C5', 0, 0.3], ['E5', 0.3, 0.1], ['G5', 0.4, 0.3], ['C6', 0.7, 1.0]].map(([m, t, d]) => ev('trumpet', m, t, d, 0.8)), ev('horn', 'G4', 0.7, 1.0, 0.6), ev('horn', 'E4', 0.7, 1.0, 0.55),
      ev('timp', 'C3', 0.7, 1.2, 0.8), ev('cymbal', 60, 0.7, 1.5, 0.5), ...run('celesta', ['C7', 'G6', 'E6'], 0.8, 0.07, 0.4, 0.3)],
  },
  victory: {
    group: 'jingle', desc: 'A fight won: a plagal brass cadence over a timpani roll', secs: 2.8, echo: HALL,
    ev: [...['C4', 'E4', 'G4', 'C5'].map(m => ev('horn', m, 0, 0.32, 0.75)), ...['C4', 'F4', 'A4', 'C5'].map(m => ev('horn', m, 0.38, 0.32, 0.75)), ...['C4', 'E4', 'G4', 'C5', 'E5'].map(m => ev(/5$/.test(m) ? 'trumpet' : 'horn', m, 0.76, 1.5, 0.85)),
      ...Array.from({ length: 10 }, (_, i) => ev('timp', 'C3', i * 0.07, 0.3, 0.3 + i * 0.05)), ev('timp', 'C3', 0.76, 1.6, 0.95), ev('cymbal', 60, 0.76, 2, 0.6)],
  },
  defeat: {
    group: 'jingle', desc: 'The party falls: low strings and a hushed choir sinking into minor', secs: 3.2, echo: CAVE,
    ev: [...['C3', 'G3', 'Eb4'].map(m => ev('strlo', m, 0, 1.2, 0.55)), ...['Bb2', 'F3', 'D4'].map(m => ev('strlo', m, 1.2, 1.2, 0.5)), ...['Ab2', 'Eb3', 'C4'].map(m => ev('strlo', m, 2.2, 1.0, 0.45)),
      ev('ooh', 'G4', 0, 1.2, 0.4), ev('ooh', 'F4', 1.2, 1.0, 0.38), ev('ooh', 'Eb4', 2.2, 1.0, 0.35), ev('tam', 'C2', 2.2, 2, 0.35)],
  },
  encounter: {
    group: 'jingle', desc: 'Into a fight: the screen-swirl whoosh and a rising, wobbling howl', secs: 1.4, echo: HALL,
    ev: [ev('wind', 60, 0, 1.0, 0.8, { a: 0.05, r: 0.2, ...bend([0, -1200], [0.5, 1200], [1, -600]) }), ev('saw', 'C4', 0, 1.0, 0.3, { a: 0.02, r: 0.2, vib: { depth: 90, rate: 14, delay: 0 }, ...bend([0, 0], [0.9, 1900]) }),
      ev('susp', 60, 0, 1.0, 0.6, { a: 0.9, r: 0.2 }), ev('cymbal', 60, 0.95, 1.0, 0.45)],
  },
  escape: {
    group: 'jingle', desc: 'Running away: scrambling feet and a whoosh off the screen', secs: 1.1, echo: ROOM,
    ev: [...Array.from({ length: 7 }, (_, i) => ev('thump', i % 2 ? 'A3' : 'E3', i * 0.075, 0.08, 0.55, {}, i % 2 ? 0.3 : -0.3)), ev('wind', 70, 0.45, 0.4, 0.6, { a: 0.02, r: 0.15, ...bend([0, -300], [0.4, 900]) })],
  },

  // ---------------------------------------------------------------- menus and the field
  cursor: { group: 'menu', desc: 'Moving the cursor', secs: 0.12, echo: DRY, ev: [ev('pulse', 'B5', 0, 0.03, 0.5, { r: 0.01 })] },
  confirm: { group: 'menu', desc: 'Choosing something', secs: 0.25, echo: DRY, ev: run('pulse', ['E5', 'B5'], 0, 0.045, 0.05, 0.5, { r: 0.015 }) },
  cancel: { group: 'menu', desc: 'Backing out', secs: 0.25, echo: DRY, ev: run('pulse', ['B5', 'E5'], 0, 0.045, 0.05, 0.45, { r: 0.015 }) },
  buzzer: { group: 'menu', desc: 'Not allowed', secs: 0.35, echo: DRY, ev: [ev('square', 'C3', 0, 0.2, 0.55, { r: 0.02 }), ev('square', 'Db3', 0, 0.2, 0.5, { r: 0.02 })] },
  item: {
    group: 'menu', desc: 'Found an item: a quick harp run and a bell', secs: 1.5, echo: HALL,
    ev: [...run('harp', ['G5', 'C6', 'E6', 'G6'], 0, 0.06, 0.5, 0.55), ev('bell', 'C6', 0.24, 1.0, 0.5), ev('celesta', 'G6', 0.24, 0.8, 0.35)],
  },
  coins: { group: 'menu', desc: 'Money', secs: 0.8, echo: ROOM, ev: [ev('coin', 'C4', 0, 0.5, 0.7), ev('coin', 'D4', 0.09, 0.5, 0.55), ev('coin', 'C#4', 0.2, 0.5, 0.4)] },
  save: {
    group: 'menu', desc: 'Saved: a falling harp and a held glass chord', secs: 2.0, echo: HALL,
    ev: [...run('harp', ['A6', 'E6', 'C#6', 'A5', 'E5'], 0, 0.07, 0.6, 0.5), ...['A4', 'C#5', 'E5'].map(m => ev('glass', m, 0.3, 1.2, 0.3))],
  },
  chest: {
    group: 'field', desc: 'A chest creaking open, a glint inside', secs: 1.4, echo: ROOM,
    ev: [ev('thump', 'D3', 0, 0.15, 0.6), ev('saw', 'G2', 0.05, 0.5, 0.25, { a: 0.03, r: 0.1, trem: { depth: 0.7, rate: 23 }, ...bend([0, 0], [0.5, 500]) }), ev('thump', 'G3', 0.55, 0.15, 0.55), ...run('celesta', ['E6', 'B6', 'E7'], 0.65, 0.05, 0.5, 0.35)],
  },
  door: { group: 'field', desc: 'A heavy door', secs: 0.8, echo: HALL, ev: [ev('wood', 'D4', 0, 0.1, 0.6), ev('thump', 'E3', 0, 0.3, 0.8), ev('saw', 'C2', 0, 0.35, 0.2, { trem: { depth: 0.8, rate: 30 }, r: 0.1 })] },
  jump: { group: 'field', desc: 'A hop', secs: 0.3, echo: DRY, ev: [ev('square', 'C5', 0, 0.16, 0.4, { r: 0.03, ...bend([0, 0], [0.16, 700]) })] },
  step: { group: 'field', desc: 'A footstep on grass', secs: 0.2, echo: DRY, ev: [ev('thump', 'C3', 0, 0.08, 0.35), ev('hiss', 60, 0, 0.04, 0.2, { noise: 2500, r: 0.02 })] },
  splash: {
    group: 'field', desc: 'Into water', secs: 1.0, echo: ROOM,
    ev: [ev('hiss', 60, 0, 0.5, 0.6, { noise: 6000, a: 0, sl: 0, d: 0.18 }), ev('wind', 77, 0, 0.4, 0.5, { a: 0.01, r: 0.2, ...bend([0, 600], [0.4, -900]) }), ...scatter(6, 0.5, 3).map((t, i) => ev('sine', 76 + (i * 7) % 12, 0.1 + t, 0.05, 0.25, { r: 0.02, ...bend([0, 0], [0.05, 600]) }))],
  },
};

export const SFX_GROUPS = ['combat', 'magic', 'jingle', 'menu', 'field'];

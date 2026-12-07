// Four candidates to replace the 16-bit Level 6 track (renewal), written fresh for the theme of tearing down urban
// sprawl: nothing in here is taken from Urban Renewal, cello or chip. Same builder and bank as js/sfc-score.js, so
// whichever one is picked can be pasted into SFC_TRACKS as it is. audition.mjs rates each one in renewal's
// place and renders the audio for the /mockups page.
// Targets: intensity 8 to 9, epicness 5 to 8, creepiness 2 to 5, calmness 0.6 to 3.
function T(def) { return { engine: 'sfc', ...def, seconds: def.bars * def.beats * 60 / def.bpm }; }

export const CANDIDATES = [
  // trumpets announcing the order, the wrecking ball swinging on the downbeats
  T({
    id: 'domain', name: 'Eminent Domain', bpm: 184, pulse: 184, beats: 4, bars: 16, level: 1.08,
    key: 'D minor', meter: '4/4', echo: { ms: 120, fb: 0.3, vol: 0.24 },
    desc: 'The city has been condemned and the trumpets are reading out the order. A bell for the wrecking ball on every swing.',
    chords: 'Dm | Bb | C | Dm | Dm | Bb | F | A | Gm | Bb | C | Dm | Gm | A | Dm | A',
    base(b) {
      b.line('trumpet', `
        D5:1 D5:.5 F5:.5 A5:2 | Bb5:1 A5:.5 G5:.5 F5:2 | G5:1 E5:1 C5:1 E5:1 | D5:3 A4:1 |
        D5:1 D5:.5 F5:.5 A5:1 D6:1 | D6:1.5 C6:.5 Bb5:2 | A5:1 F5:1 C5:1 F5:1 | E5:2 C#5:2 |
        G5:1.5 Bb5:.5 D6:2 | D6:1 C6:1 Bb5:1 F5:1 | E5:1.5 G5:.5 C6:2 | A5:1 F5:1 D5:2 |
        Bb5:1 A5:1 G5:1 D5:1 | C#5:1 E5:1 G5:1 A5:1 | D6:2 A5:1 F5:1 | E5:1 C#5:1 A4:2 |`, { vel: 0.86 });
      b.pad('horn', { low: 53, high: 67, n: 3, vel: 0.42 });
      b.fig('lowbrass', '1 - 1 1 - 1 5 -', { low: 38, step: 0.5, vel: 0.7, len: 0.7 });
      b.fig('spic', '1 5 8 5 3 5 8 5', { low: 50, step: 0.25, vel: 0.42, len: 0.65, accent: [1, 0.55, 0.75, 0.55] });
      b.fig('contra', '1 1 1 1 1 1 1 1', { low: 33, step: 0.5, vel: 0.72, len: 0.8 });
      for (let bar = 0; bar < 16; bar += 2) b.hit('bell', 'D5', bar * 4, 2, 0.4);
      b.drums({ bigdrum: '9...9...9...9...', snare: '....9.......9..5', hat: '7575757575757575' },
        { 7: { snare: '....9...9.9.9999' }, 15: { snare: '9.9.9.9.99999999' } }, { amp: 0.72 });
      b.timp('9.5.9.5.', { 7: '9.9.9999', 15: '99999999' });
      for (const bar of [0, 8]) b.crash(bar * 4, 0.75);
    },
    fight(b) {
      b.drums({ snare: '9595959595959599', hat: '7575757575757575' }, {}, { amp: 0.58 });
      for (let bar = 0; bar < 16; bar++) b.stab('trumpet', bar * 4 + 3.5, 0.35, 0.45, { low: 62, n: 3 });
    },
  }),

  // the chip at full tilt: square lead, pulse arpeggios, four on the floor through the parking lot
  T({
    id: 'stampede', name: 'Strip Mall Stampede', bpm: 192, pulse: 192, beats: 4, bars: 16, level: 1.05,
    key: 'A minor', meter: '4/4', echo: { ms: 96, fb: 0.28, vol: 0.22 },
    desc: 'Square waves sprinting down the frontage road, past the mattress store, the other mattress store, and the vape shop, knocking each one flat.',
    chords: 'Am | F | C | G | Am | F | G | E | F | G | Am | Am | F | G | E | E',
    base(b) {
      const tune = `
        A4:.5 C5:.5 E5:.5 A5:.5 G5:1 E5:1 | F5:.5 C5:.5 A4:.5 C5:.5 A5:2 | E5:.5 G5:.5 C6:1 B5:1 G5:1 | D5:1 G5:1 B5:2 |
        A5:.5 G5:.5 E5:.5 C5:.5 A4:1 E5:1 | F5:1.5 A5:.5 C6:2 | B5:1 A5:1 G5:1 D5:1 | E5:2 G#5:2 |
        A5:1 C6:1 A5:1 F5:1 | G5:1 B5:1 D6:2 | C6:1 B5:.5 A5:.5 E5:2 | G5:1 E5:1 C5:2 |
        F5:.5 G5:.5 A5:.5 C6:.5 F6:2 | D6:1 B5:1 G5:2 | G#5:1 B5:1 E6:2 | E6:1 D6:1 B5:1 G#5:1 |`;
      b.line('square', tune, { vel: 0.72, leg: 0.8 });
      b.line('trumpet', tune, { at: 32, vel: 0.6, tr: -12, pan: 0.2 });
      b.fig('pulse', 'R 3 5 8 5 3 5 8', { low: 57, step: 0.25, vel: 0.36, len: 0.6, pan: -0.25 });
      b.fig('saw', '1 1 8 1 1 8 1 5', { low: 45, step: 0.5, vel: 0.6, len: 0.7 });
      b.fig('contra', '1 - 1 - 1 - 1 -', { low: 33, step: 0.5, vel: 0.6 });
      b.pad('horn', { low: 55, high: 69, n: 3, vel: 0.45 });
      b.pad('choir', { from: 8, low: 59, high: 76, vel: 0.34 });
      for (let bar = 0; bar < 16; bar++) b.stab('lowbrass', bar * 4 + 3.5, 0.4, 0.6, { low: 45, n: 3 });
      b.drums({ bigdrum: '9...9...9...9...', clap: '....9.......9...', snare: '..........5....5', hat: '7575757575757575' },
        { 7: { snare: '....9...9.9.9999' }, 15: { snare: '9999999999999999', clap: null } }, { amp: 0.72 });
      for (const bar of [0, 8]) b.crash(bar * 4, 0.7);
    },
    fight(b) {
      b.fig('square', '^R ^5 ^3 ^5', { low: 64, step: 0.25, vel: 0.3, len: 0.5, pan: 0.3 });
      b.drums({ snare: '....9..5....9.59', hat: '9797979797979797' }, {}, { amp: 0.6 });
    },
  }),

  // heavy and lopsided: brass hitting 3 + 3 + 2 like a bulldozer blade, the choir counting the houses down
  T({
    id: 'culdesac', name: 'Cul-de-Sac Collapse', bpm: 176, pulse: 176, beats: 4, bars: 16, level: 1.1,
    key: 'E minor', meter: '4/4', echo: { ms: 136, fb: 0.3, vol: 0.26 },
    desc: 'Every house on the loop is the same house, so they all come down the same way: three, three, two, and the choir keeping count.',
    chords: 'Em | Em | C | D | Em | Em | Am | B | C | D | Em | Am | C | D | B | B7',
    base(b) {
      b.line('horn', `
        E5:3 B4:1 | G5:2 F#5:1 E5:1 | E5:2 G5:2 | F#5:3 D5:1 |
        B5:3 G5:1 | E6:2 D6:1 B5:1 | C6:2 A5:1 E5:1 | D#5:2 F#5:2 |
        G5:3 E5:1 | A5:2 F#5:1 D5:1 | B5:2 G5:2 | C6:2 E6:2 |
        E6:1.5 D6:.5 C6:1 G5:1 | F#5:1.5 G5:.5 A5:2 | B5:4 | A5:1 F#5:1 D#5:2 |`, { vel: 0.8, tr: -12 });
      b.line('trumpet', `
        G5:3 E5:1 | A5:2 F#5:1 D5:1 | B5:2 G5:2 | C6:2 E6:2 |
        E6:1.5 D6:.5 C6:1 G5:1 | F#5:1.5 G5:.5 A5:2 | B5:4 | A5:1 F#5:1 D#5:2 |`, { at: 32, vel: 0.82 });
      b.pad('strings', { low: 52, high: 67, n: 3, vel: 0.4 });
      b.fig('lowbrass', '1 - - 1 - - 1 -', { low: 40, step: 0.5, vel: 0.9, len: 0.8 });
      b.fig('contra', '1 - - 1 - - 1 -', { low: 28, step: 0.5, vel: 0.85, len: 0.8 });
      b.fig('spic', '1 5 8 5 1 5 8 5', { low: 52, step: 0.25, vel: 0.44, len: 0.65, accent: [1, 0.55, 0.75, 0.55] });
      for (let bar = 0; bar < 16; bar++) { b.stab('choir', bar * 4, 0.6, 0.6, { low: 57 }); b.stab('choir', bar * 4 + 1.5, 0.6, 0.5, { low: 57 }); b.stab('choir', bar * 4 + 3, 0.6, 0.55, { low: 57 }); }
      b.drums({ bigdrum: '9..9..9.9..9..9.', snare: '....9.......9...', hat: '7575757575757575' },
        { 7: { snare: '....9...99999999' }, 15: { snare: '9.9.9.9.99999999' } }, { amp: 0.74 });
      b.timp('9..9..9.', { 15: '99999999' });
      for (const bar of [0, 4, 8, 12]) b.crash(bar * 4, 0.72);
    },
    fight(b) {
      b.drums({ snare: '9.59.59.9.59.599', hat: '9797979797979797' }, {}, { amp: 0.6 });
      b.fig('spic', '8 5 3 5', { low: 64, step: 0.25, vel: 0.34, len: 0.55 });
    },
  }),

  // the planning commission's organ, a marching band, and a vote that goes one way
  T({
    id: 'rezoned', name: 'Rezoned to Rubble', bpm: 180, pulse: 180, beats: 4, bars: 16, level: 1.08,
    key: 'C minor', meter: '4/4', echo: { ms: 128, fb: 0.32, vol: 0.25 },
    desc: 'A civic march for the last meeting of the zoning board: town-hall organ, trumpets, snare rolls, and every parcel voted into gravel.',
    chords: 'Cm | Ab | Eb | Bb | Cm | Ab | Fm | G | Ab | Bb | Eb | Cm | Ab | Bb | G | Bdim7',
    base(b) {
      b.line('trumpet', `
        C5:1 Eb5:1 G5:2 | Ab5:1 G5:1 Eb5:2 | G5:1.5 F5:.5 Eb5:1 Bb4:1 | D5:2 F5:2 |
        G5:1 C6:1 Bb5:1 G5:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1 Ab5:1 C6:2 | B5:2 D6:2 |
        C6:1.5 Bb5:.5 Ab5:2 | Bb5:1 D6:1 Bb5:2 | Eb6:1 Bb5:1 G5:2 | C6:2 G5:2 |
        Ab5:1 C6:1 Eb6:2 | D6:1 C6:1 Bb5:2 | B5:1 D6:1 B5:2 | D6:1 B5:1 G5:1 F5:1 |`, { vel: 0.85 });
      b.line('square', `
        C5:1 Eb5:1 G5:2 | Ab5:1 G5:1 Eb5:2 | G5:1.5 F5:.5 Eb5:1 Bb4:1 | D5:2 F5:2 |
        G5:1 C6:1 Bb5:1 G5:1 | Ab5:1.5 G5:.5 F5:1 Eb5:1 | F5:1 Ab5:1 C6:2 | B5:2 D6:2 |`, { at: 32, vel: 0.32, leg: 0.6, pan: -0.25 });
      b.pad('organ', { low: 55, high: 72, vel: 0.42 });
      b.fig('lowbrass', '1 - 5 - 1 - 5 -', { low: 36, step: 0.5, vel: 0.85, len: 0.7 });
      b.fig('contra', '1 1 5 1 1 1 5 1', { low: 36, step: 0.5, vel: 0.7, len: 0.8 });
      b.fig('spic', '1 3 5 3 8 5 3 5', { low: 48, step: 0.25, vel: 0.4, len: 0.65, accent: [1, 0.55, 0.75, 0.55] });
      b.drums({ bigdrum: '9...9...9...9...', snare: '9.5.9.559.5.9.55', hat: '7.5.7.5.7.5.7.5.' },
        { 7: { snare: '9.9.9.9.99999999' }, 15: { snare: '9999999999999999' } }, { amp: 0.7 });
      b.timp('9.5.9.5.', { 15: '99998888' });
      for (const bar of [0, 8, 12]) b.crash(bar * 4, 0.72);
    },
    fight(b) {
      b.drums({ snare: '9595959595959599', hat: '9797979797979797' }, {}, { amp: 0.58 });
      for (let bar = 0; bar < 16; bar++) b.stab('trumpet', bar * 4 + 2.5, 0.3, 0.42, { low: 60, n: 3 });
    },
  }),
];

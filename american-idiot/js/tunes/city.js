// Tracks 3 to 6: arriving in the city. Holiday, Boulevard of Broken Dreams, Are We the Waiting,
// St. Jimmy. Original pieces; each keeps only its track's tempo, key colour and band sound.
import { PUNK, SKANK, DRIVE, HALF, SOFT, TOMS, crash } from './kit.js';

export default {
  // Track 3. Marching F-minor punk with a stomping chorus.
  holiday: {
    title: 'Holiday', bpm: 146, key: 'F', mode: 'minor', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      intro: { chords: '1P 1P', pad: 'X-------x-x-x-x-', bass: 'R-------R.R.R.R.', drums: { k: 'x.......x.x.x.x.', s: '........x.x.xxxx', y: 'x...............' } },
      verse: {
        chords: '1P 6P 4P 5P', pad: 'x.x.x.x.x.x.x.x.', ins: { pad: 'pwrMute' }, bass: 'R.R.R.R.R.R.R.R.', drums: PUNK,
        lead: '1 - - - 1 - 3 - 4 - - - 3 - 1 - | 6, - - - 1 - - - 3 - - - 1 - - - | 4 - - - 4 - 6 - 5 - - - 4 - 3 - | 5 - - - - - - - 4 - 3 - 2 - - -',
      },
      chorus: {
        chords: '6P 3P 7P 1P', pad: 'X-----x-X-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "3' - - - 1' - 7 - 1' - - - 5 - - - | 5 - - - 6 - 5 - 3 - - - 1 - - - | 2 - - - 3 - - - 5 - - - 4 - 3 - | 1 - - - - - - - . . . . . . . .",
      },
    },
    order: ['intro', 'verse', 'verse', 'chorus', 'verse', 'chorus', 'chorus'], loop: 1,
  },

  // Track 4. Slow F-minor shuffle: tremolo guitar arpeggios, a lonely lead, a heavy chorus.
  boulevard: {
    title: 'Boulevard of Broken Dreams', bpm: 84, key: 'F', mode: 'minor', swing: 0.1,
    ins: { lead: 'sqSoft', arp: 'tremGtr', pad: 'pwr', bass: 'fmSub' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 }, vol: { drums: 0.8 },
    parts: {
      verse: {
        chords: '1m 4m 7 3', arp: '1.2.3.2.1.2.3.2.', bass: 'R-------R---5---', drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
        lead: '5 - - - 5 - 4 - 3 - - - 1 - - - | 4 - - - 3 - 1 - 6, - - - - - - - | 7, - - - 1 - 2 - 3 - - - 2 - 1 - | 3 - - - - - - - . . . . . . . .',
      },
      chorus: {
        open: true, chords: '6P 3P 7P 4P', pad: 'X-------x-------', arp: '1...2...3...2...', bass: 'R.R.R.R.R.R.R.R.', drums: crash({ k: 'x...x...x...x...', s: '....x.......x...', o: 'x.x.x.x.x.x.x.x.' }),
        lead: "1' - - - 7 - 6 - 5 - - - 3 - - - | 4 - - - 5 - 6 - 5 - - - - - - - | 3 - - - 4 - 5 - 7 - - - 6 - 5 - | 4 - - - - - - - 3 - - - - - - -",
      },
    },
    order: ['verse', 'verse', 'chorus', 'verse', 'chorus'], loop: 0,
  },

  // Track 5. A tom-driven B-flat anthem with a choir that waits on the long notes.
  waiting: {
    title: 'Are We the Waiting', bpm: 100, key: 'Bb', mode: 'major', open: true,
    ins: { lead: 'dlead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass', arp: 'glock' }, oct: { lead: 4, lead2: 4, pad: 3, bass: 2, arp: 5 }, vol: { arp: 0.5 },
    parts: {
      A: {
        chords: '1P 4P 6P 5P', pad: 'X-------x-------', bass: 'R-------R---R---', arp: '1...3...8...3...', drums: TOMS,
        lead: '3 - - - 3 - 2 - 1 - - - 5, - - - | 6, - - - 1 - - - 4 - - - 3 - 2 - | 1 - - - 2 - 3 - 6 - - - 5 - - - | 5 - - - - - - - 4 - - - 3 - - -',
      },
      B: {
        chords: '6P 4P 1P 5P', pad: 'X-------X-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash({ ...TOMS, h: 'x.x.x.x.x.x.x.x.' }),
        lead2: "1' - - - - - - - 6 - - - - - - - | 6 - - - - - - - 4 - - - - - - - | 5 - - - - - - - 3 - - - - - - - | 2 - - - - - - - 5 - - - - - - -",
        lead: "6 - - - 5 - 6 - 1' - - - 6 - - - | 4 - - - 3 - 4 - 6 - - - 5 - - - | 3 - - - 2 - 3 - 5 - - - 3 - 1 - | 2 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },

  // Track 6. Breakneck E-minor two-step.
  jimmy: {
    title: 'St. Jimmy', bpm: 196, key: 'E', mode: 'minor', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 3P 4P 6P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: '1 - 1 - 3 - 1 - 4 - - - 3 - 1 - | 3 - 3 - 5 - 3 - 6 - - - 5 - 3 - | 4 - 4 - 6 - 4 - 7 - - - 6 - 4 - | 6 - 5 - 4 - 3 - 1 - - - - - - -',
      },
      B: {
        chords: '6P 7P 1P 1P', pad: 'X---x---X---x---', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "1' - - - 7 - 1' - 3' - - - 1' - - - | 2' - - - 1' - 7 - 5 - - - - - - - | 1 - 3 - 5 - 7 - 1' - - - 7 - 5 - | 1' - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A', 'A', 'B'], loop: 0,
  },
};

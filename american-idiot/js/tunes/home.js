// Tracks 12 and 13: the Homecoming suite (five movements) and Whatsername. Original pieces.
import { PUNK, SKANK, DRIVE, HALF, SOFT, crash } from './kit.js';

export default {
  // I. Heavy A-minor half-time.
  home1: {
    title: 'Homecoming I: The Death of St. Jimmy', bpm: 120, key: 'A', mode: 'minor', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 6P 3P 7P', pad: 'X---x---x-x-x---', bass: 'R---R---R-R-R---', drums: { k: 'x.x...x.x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '1 - - - 1 - 7, - 1 - 3 - 5 - - - | 6 - - - 5 - 3 - 1 - - - - - - - | 3 - - - 3 - 2 - 3 - 5 - 7 - - - | 6 - - - 5 - - - 4 - 2 - 7, - - -',
      },
    },
    order: ['A', 'A', 'A'], loop: 0,
  },

  // II. Bouncy F major with a fairground organ: the office job.
  home2: {
    title: 'Homecoming II: East 12th St.', bpm: 168, key: 'F', mode: 'major', open: true,
    ins: { lead: 'organ', pad: 'pwrMute', bass: 'pickBass' }, oct: { lead: 5, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 4P 1P 5P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: "1 - 3 - 5 - 3 - 4 - - - 2 - - - | 4 - 6 - 1' - 6 - 5 - - - 3 - - - | 1 - 3 - 5 - 6 - 5 - 4 - 3 - 2 - | 1 - - - 5, - - - 1 - - - - - - -",
      },
    },
    order: ['A', 'A', 'A'], loop: 0,
  },

  // III. A sad little C-major pop song: choir and strings.
  home3: {
    title: 'Homecoming III: Nobody Likes You', bpm: 92, key: 'C', mode: 'major',
    ins: { lead: 'sqSoft', lead2: 'oohs', pad: 'strings', bass: 'fmSub' }, oct: { lead: 5, lead2: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '6m 4 1 5', pad: true, bass: 'R-------R---5---', drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '3 - - - 2 - 1 - 2 - - - 3 - - - | 1 - - - 6, - - - 5, - - - - - - - | 1 - - - 2 - 3 - 5 - - - 4 - 3 - | 2 - - - - - - - - - - - . . . .',
        lead2: '1 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - - | 5, - - - - - - - - - - - - - - - | 7, - - - - - - - - - - - - - - -',
      },
    },
    order: ['A', 'A'], loop: 0,
  },

  // IV. A drummer's song: very fast E major, with drum fills between the verses.
  home4: {
    title: 'Homecoming IV: Rock and Roll Girlfriend', bpm: 208, key: 'E', mode: 'major', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 1P 4P 5P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: "5 - 5 - 5 - 6 - 5 - - - 3 - - - | 5 - 5 - 5 - 6 - 1' - - - - - - - | 6 - 6 - 6 - 5 - 4 - - - 6 - - - | 5 - 4 - 3 - 2 - 1 - - - - - - -",
      },
      fill: { chords: '1P 1P', pad: 'X---------------', drums: { s: 'x.x.x.x.xxxxXXXX', p: '..x...x.x.x.x...', k: 'x.......x.......', y: '................' } },
    },
    order: ['A', 'fill', 'A', 'fill', 'A'], loop: 0,
  },

  // V. The anthem home: big E major, crash on every bar.
  home5: {
    title: "Homecoming V: We're Coming Home Again", bpm: 132, key: 'E', mode: 'major', open: true,
    ins: { lead: 'dlead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, lead2: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 4P 6P 5P', pad: 'X-------x-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "5 - - - 5 - 6 - 1' - - - 6 - 5 - | 6 - - - 6 - 5 - 4 - - - - - - - | 3 - - - 3 - 4 - 6 - - - 5 - 4 - | 5 - - - - - - - - - - - - - - -",
        lead2: "3' - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - - | 7 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'A', 'A', 'A'], loop: 0,
  },

  // Track 13. E-flat: starts small on a clean guitar, ends loud.
  whatsername: {
    title: 'Whatsername', bpm: 96, key: 'Eb', mode: 'major',
    ins: { lead: 'sqLead', arp: 'clean', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1 4 6m 5', arp: '1.2.3.2.1.2.3.2.', bass: 'R-------R-------', drums: { k: 'x.......x.......', h: 'x.x.x.x.x.x.x.x.' },
        lead: '1 - - - 2 - 3 - 5 - - - 3 - - - | 4 - - - 3 - 1 - 6, - - - - - - - | 1 - - - 6, - 1 - 3 - - - 2 - 1 - | 2 - - - - - - - 5, - - - - - - -',
      },
      B: {
        open: true, chords: '4P 1P 5P 6P', pad: 'X-------x-------', arp: '1...2...3...2...', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "6 - - - 5 - 6 - 1' - - - 7 - 6 - | 5 - - - - - 3 - 1 - - - - - - - | 2 - - - 3 - 4 - 5 - - - 6 - 5 - | 5 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B', 'B'], loop: 0,
  },
};

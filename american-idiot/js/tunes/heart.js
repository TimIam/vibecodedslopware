// Tracks 7 to 11: Jimmy, Whatsername, the letter, September. Original pieces.
import { PUNK, SKANK, DRIVE, HALF, SOFT, TOMS, crash } from './kit.js';

export default {
  // Track 7. Dreamy D major: a sliding lead over clean arpeggios, then the fuzz comes in.
  novacaine: {
    title: 'Give Me Novacaine', bpm: 76, key: 'D', mode: 'major',
    ins: { lead: 'flute', arp: 'clean', pad: 'pwr', bass: 'fmSub' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 }, vol: { drums: 0.8 },
    parts: {
      verse: {
        chords: '1 3m 4 4m', arp: '1.2.3.2.1.2.3.8.', bass: 'R-------R-------', drums: { k: 'x.......x.......', s: '....g.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '3 - - - 2 - 1 - 6, - - - - - 1 - | 3 - - - 5 - 3 - 2 - - - - - - - | 1 - - - 6, - 1 - 4 - - - 3 - 2 - | b3 - - - 2 - - - 1 - - - - - - -',
      },
      chorus: {
        open: true, chords: '4P 1P 5P 6P', pad: 'X-------x-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash({ k: 'x...x...x...x...', s: '....x.......x...', o: 'x.x.x.x.x.x.x.x.' }),
        lead: "6 - - - - - 5 - 6 - 1' - 6 - - - | 5 - - - - - 3 - 1 - - - - - - - | 2 - - - 3 - 4 - 5 - - - 6 - 5 - | 4 - - - 3 - - - 2 - - - - - - -",
      },
    },
    order: ['verse', 'chorus', 'verse', 'chorus'], loop: 0,
  },

  // Track 8. Short, bright and very fast A-major pop-punk.
  rebel: {
    title: "She's a Rebel", bpm: 196, key: 'A', mode: 'major', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 4P 5P 4P', pad: 'x.x.x.x.x.x.x.x.', ins: { pad: 'pwrMute' }, bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: "5 - 5 - 6 - 5 - 3 - - - 1 - - - | 4 - 4 - 6 - 4 - 1' - - - 6 - - - | 5 - 5 - 7 - 5 - 2' - - - 7 - 5 - | 6 - 5 - 4 - 2 - 1 - - - - - - -",
      },
      B: {
        chords: '6P 4P 1P 5P', pad: 'X---x---X---x---', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "1' - 1' - 1' - 7 - 6 - - - 5 - - - | 4 - 4 - 6 - 5 - 4 - - - - - - - | 3 - 3 - 5 - 4 - 3 - - - 1 - - - | 2 - - - 3 - - - 5 - - - - - - -",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B', 'B'], loop: 0,
  },

  // Track 9. Tom-tom intro, then a minor-key strut with a hopeful middle.
  girl: {
    title: 'Extraordinary Girl', bpm: 108, key: 'D', mode: 'minor', open: true,
    ins: { lead: 'sqLead', pad: 'pwr', bass: 'pickBass', arp: 'clean' }, oct: { lead: 5, pad: 3, bass: 2, arp: 4 },
    parts: {
      intro: { chords: '1P 1P', drums: { k: 'x.......x.......', p: 'x..x..x.x..x..x.' } },
      A: {
        chords: '1P 7P 6P 5P', pad: 'x..x..x.x..x..x.', ins: { pad: 'pwrMute' }, bass: 'R..R..R.R..R..R.', drums: { ...TOMS, h: 'x.x.x.x.x.x.x.x.' },
        lead: '5 - - - 4 - 3 - 4 - 5 - 1 - - - | 7, - - - 1 - 2 - 3 - 2 - 7, - - - | 6, - - - 7, - 1 - 2 - 1 - 6, - - - | #7, - - - - - - - 5, - - - - - - -',
      },
      B: {
        chords: '3P 7P 1P 5P', pad: 'X-------x-------', bass: 'R.R.R.R.R.R.R.R.', arp: '1...2...3...2...', drums: crash(PUNK),
        lead: "3 - - - 5 - - - 1' - - - 7 - 6 - | 5 - - - 4 - - - 2 - - - - - - - | 3 - - - 4 - 5 - 6 - - - 5 - 4 - | 4 - - - 3 - - - 2 - - - #7, - - -",
      },
    },
    order: ['intro', 'A', 'A', 'B', 'A', 'B'], loop: 1,
  },

  // Track 10. Aggressive C-minor punk: the envelope goes off.
  letterbomb: {
    title: 'Letterbomb', bpm: 152, key: 'C', mode: 'minor', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 7P 6P 7P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { k: 'x...x.x.x...x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '1 - - - 1 - 2 - 3 - - - 2 - 1 - | 7, - - - 1 - 2 - 4 - - - 3 - - - | 3 - - - 4 - 5 - 6 - - - 5 - 4 - | 5 - - - 4 - - - 2 - - - - - - -',
      },
      B: {
        chords: '4P 6P 3P 7P', pad: 'X-------X---x---', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "1' - - - 1' - 7 - 6 - - - 5 - - - | 6 - - - 5 - 4 - 3 - - - - - - - | 4 - - - 5 - 6 - 7 - - - 1' - - - | 2' - - - - - - - 7 - - - - - - -",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },

  // Track 11. Fingerpicked G major, strings arriving late. Gentle on purpose.
  september: {
    title: 'Wake Me Up When September Ends', bpm: 104, key: 'G', mode: 'major',
    ins: { lead: 'sqSoft', arp: 'acoustic', pad: 'strings', bass: 'fmSub' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 }, vol: { drums: 0.7 },
    parts: {
      A: {
        chords: '1 6m 2m 4', arp: '1.2.3.8.3.2.1.2.', bass: 'R-------R-------',
        lead: '5 - - - 6 - 5 - 3 - - - - - - - | 3 - - - 5 - 3 - 1 - - - 6, - - - | 1 - - - 2 - 3 - 6 - - - 5 - - - | 4 - - - 3 - - - 2 - - - - - - -',
      },
      B: {
        chords: '4 5 6m 1', arp: '1.2.3.8.3.2.1.2.', pad: true, bass: 'R---R---R---R---', drums: SOFT,
        lead: "6 - - - 5 - 6 - 1' - - - 6 - - - | 7 - - - 6 - 5 - 2 - - - - - - - | 3 - - - 5 - 6 - 1' - - - 7 - 6 - | 5 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },
};

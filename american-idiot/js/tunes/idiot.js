// Track 1. Fast punk in A-flat: a syncopated power-chord riff, a palm-muted two-step verse,
// a pre-chorus that drives eighth-note kicks, and a big open chorus. Original melody.
import { PUNK, SKANK, DRIVE, HALF, crash } from './kit.js';

export default {
  idiot: {
    title: 'American Idiot', bpm: 186, key: 'Ab', mode: 'major', open: true,
    ins: { lead: 'dlead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, lead2: 4, pad: 3, bass: 2 },
    parts: {
      riff: { chords: '1P b7P', pad: 'X---x-x-X---x-x-', bass: 'R---R-R-R---R-R-', drums: PUNK },
      verse: {
        chords: '1P b7P 4P 1P', pad: 'x.x.x.x.x.x.x.x.', ins: { pad: 'pwrMute' }, bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: '1 . 1 . 1 . 2 . 3 - - . 1 . . . | b7, . b7, . 1 . 2 . 1 - - - . . . . | 4 . 4 . 4 . 3 . 2 - - . 1 . . . | 1 - - - . . . . 5, . 6, . 1 . . .',
      },
      pre: {
        chords: '4P 5P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '4 - - - 5 - - - 6 - - - 5 - - - | 5 - - - - - - - 7, - 1 - 2 - - -',
      },
      chorus: {
        chords: '6P 4P 1P 5P', pad: 'X-------x---x---', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "3' - - - 3' - 2' - 1' - - - 6 - - - | 1' - - - 6 - - - 4 - 5 - 6 - - - | 5 - - - 3 - - - 1 - 2 - 3 - - - | 2 - - - - - - - 5 - - - - - - -",
      },
      bridge: {
        chords: '4P 4P 6P 5P', pad: 'X---------------', bass: 'R-------R-------', drums: { ...HALF, h: 'x...x...x...x...' },
        lead2: "6 - - - - - - - - - - - - - - - | 5 - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - - | 7 - - - - - - - 5 - - - - - - -",
      },
    },
    order: ['riff', 'riff', 'verse', 'pre', 'chorus', 'riff', 'verse', 'pre', 'chorus', 'bridge', 'chorus', 'chorus', 'riff'], loop: 2,
  },
};

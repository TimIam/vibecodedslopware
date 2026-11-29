// Track 2, the five-movement suite. One original piece per movement, each in its own key and
// tempo so the stage can change song as it changes minigame.
import { PUNK, SKANK, DRIVE, HALF, SOFT, crash } from './kit.js';

export default {
  // I. Bright, restless mid-tempo pop-punk in D.
  jos1: {
    title: 'Jesus of Suburbia I: Jesus of Suburbia', bpm: 132, key: 'D', mode: 'major', open: true,
    ins: { lead: 'sqLead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 5, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 4P 1P 5P', pad: 'x.x.x.x.x.x.x.x.', ins: { pad: 'pwrMute' }, bass: 'R.R.R.R.R.R.R.R.', drums: PUNK,
        lead: '5 - - - 5 - 6 - 5 - 3 - 1 - - - | 4 - - - 4 - 5 - 6 - 5 - 4 - - - | 3 - - - 3 - 4 - 5 - 3 - 1 - - - | 2 - - - 1 - 7, - 1 - - - - - - -',
      },
      B: {
        chords: '6P 4P 1P 5P', pad: 'X-------x-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: "6 - - - 1' - - - 6 - 5 - 3 - - - | 4 - - - 6 - - - 5 - 4 - 3 - - - | 1 - - - 3 - - - 5 - - - 6 - 5 - | 5 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },

  // II. Half-time and dark in B minor: the city at night.
  jos2: {
    title: 'Jesus of Suburbia II: City of the Damned', bpm: 132, key: 'B', mode: 'minor', open: true,
    ins: { lead: 'dlead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, lead2: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 6P 7P 1P', pad: 'X-----x-X-------', bass: 'R---R-R-R-------', drums: HALF,
        lead: '5 - - - 4 - 3 - 4 - - - 1 - - - | 3 - - - 2 - 1 - 2 - - - 6, - - - | 7, - - - 1 - 2 - 3 - - - 4 - - - | 5 - - - - - - - 4 - 3 - 2 - - -',
      },
      B: {
        chords: '4P 5P 1P 1P', pad: 'X-------X-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(PUNK),
        lead2: '4 - - - - - - - - - - - - - - - | 5 - - - - - - - - - - - - - - - | 3 - - - - - - - - - - - - - - - | 1 - - - - - - - - - - - - - - -',
        lead: "1' - - - 7 - 6 - 5 - - - 4 - - - | 2' - - - 1' - 7 - 5 - - - - - - - | 1' - - - 7 - 5 - 4 - - - 3 - 2 - | 1 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // III. Fast, two-step and snotty in E minor.
  jos3: {
    title: "Jesus of Suburbia III: I Don't Care", bpm: 176, key: 'E', mode: 'minor', open: true,
    ins: { lead: 'dlead', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '1P 1P 6P 7P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: SKANK,
        lead: "1' - 1' - 1' - 7 - 1' - - - 5 - - - | 4 - 5 - 7 - 5 - 4 - - - 3 - - - | 3 - 3 - 3 - 4 - 5 - - - 3 - 1 - | 2 - - - 1 - - - 7, - - - 1 - - -",
      },
      B: {
        chords: '4P 5P 4P 5P', pad: 'X---x---X---x---', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: '6 - 6 - 5 - 4 - 5 - - - 5 - - - | 6 - 6 - 5 - 4 - 2 - - - - - - - | 6 - 6 - 5 - 4 - 5 - - - 7 - - - | 1\' - - - - - - - . . . . . . . .',
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },

  // IV. A slow shuffle in C on electric piano: the quiet before the door slams.
  jos4: {
    title: 'Jesus of Suburbia IV: Dearly Beloved', bpm: 72, key: 'C', mode: 'major', swing: 0.3,
    ins: { lead: 'sqSoft', pad: 'fmEP', bass: 'fmSub', arp: 'acoustic' }, oct: { lead: 5, pad: 4, bass: 2, arp: 4 },
    parts: {
      A: {
        chords: '1 6m 4 5', pad: '..x...x...x...x.', bass: 'R-------5-------', arp: '1.2.3.2.1.2.3.2.', drums: SOFT,
        lead: "5 - - - 3 - 5 - 6 - - - 5 - - - | 3 - - - 1 - - - 2 - - - 3 - - - | 4 - - - 6 - - - 1' - - - 6 - - - | 5 - - - - - - - 4 - - - 2 - - -",
      },
    },
    order: ['A', 'A'], loop: 0,
  },

  // V. The anthem: big G-major chords, the escape.
  jos5: {
    title: 'Jesus of Suburbia V: Tales of Another Broken Home', bpm: 152, key: 'G', mode: 'major', open: true,
    ins: { lead: 'dlead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 4, lead2: 4, pad: 3, bass: 2 },
    parts: {
      A: {
        chords: '4P 1P 5P 6P', pad: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: PUNK,
        lead: "1' - - - 7 - 1' - 2' - - - 1' - 5 - | 6 - - - 5 - 6 - 1' - - - 7 - - - | 5 - - - 3 - 5 - 6 - - - 5 - 3 - | 2 - - - 3 - - - 1 - - - - - - -",
      },
      B: {
        chords: '1P 1P 4P 4P', pad: 'X-------X-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead2: "3' - - - - - - - - - - - - - - - | 2' - - - - - - - 1' - - - - - - - | 1' - - - - - - - - - - - - - - - | 6 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'B', 'A', 'B', 'A'], loop: 0,
  },
};

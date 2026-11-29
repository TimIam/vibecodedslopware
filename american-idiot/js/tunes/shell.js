// Title screen and end credits. Original pieces; the title theme is the game's own anthem.
import { PUNK, DRIVE, SOFT, crash } from './kit.js';

export default {
  // Mid-tempo pop-punk anthem in E: palm-muted verse, big open chorus.
  title: {
    title: 'Jingletown (Title Theme)', bpm: 138, key: 'E', mode: 'major', open: true,
    ins: { lead: 'sqLead', lead2: 'oohs', pad: 'pwr', bass: 'pickBass' }, oct: { lead: 5, lead2: 4, pad: 3, bass: 2 },
    parts: {
      in: { chords: '1P 1P', pad: 'X---------------', drums: { y: 'x...............', h: 'x.x.x.x.x.x.x.x.' } },
      A: {
        chords: '1P 5P 6P 4P', pad: 'x.x.x.x.x.x.x.x.', ins: { pad: 'pwrMute' }, bass: 'R.R.R.R.R.R.R.R.', drums: PUNK,
        lead: '3 - - - 2 - 1 - 2 - 3 - 5 - - - | 5 - - - 4 - 3 - 2 - - - 7, - - - | 1 - - - 1 - 2 - 3 - - - 1 - 6, - | 6, - - - 1 - - - 2 - - - - - - -',
      },
      B: {
        chords: '4P 1P 5P 6P', pad: 'X-------x-------', bass: 'R.R.R.R.R.R.R.R.', drums: crash(DRIVE),
        lead: '6 - - - 5 - - - 3 - 5 - 6 - - - | 5 - - - - - 3 - 1 - - - - - - - | 2 - - - 3 - - - 5 - 6 - 5 - - - | 3 - - - 2 - - - 1 - - - - - - -',
        lead2: "1' - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - - | 7 - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - -",
      },
    },
    order: ['in', 'A', 'A', 'B', 'A', 'B'], loop: 1,
  },

  // The same anthem, slower, on organ and strings: rolling credits.
  ending: {
    title: 'Main Street (Credits)', bpm: 112, key: 'E', mode: 'major',
    ins: { lead: 'organ', lead2: 'oohs', pad: 'strings', bass: 'fmSub', arp: 'acoustic' }, oct: { lead: 5, lead2: 4, pad: 3, bass: 2, arp: 4 },
    parts: {
      A: {
        chords: '1 5 6m 4', pad: true, arp: '1.2.3.2.1.2.3.2.', bass: 'R-------R---5---', drums: SOFT,
        lead: '3 - - - 2 - 1 - 2 - 3 - 5 - - - | 5 - - - 4 - 3 - 2 - - - 7, - - - | 1 - - - 1 - 2 - 3 - - - 1 - 6, - | 6, - - - 1 - - - 2 - - - - - - -',
      },
      B: {
        chords: '4 1 5 6m', pad: true, arp: '1.2.3.8.3.2.1.2.', bass: 'R---R---R---5---', drums: PUNK,
        lead: '6 - - - 5 - - - 3 - 5 - 6 - - - | 5 - - - - - 3 - 1 - - - - - - - | 2 - - - 3 - - - 5 - 6 - 5 - - - | 3 - - - 2 - - - 1 - - - - - - -',
        lead2: "1' - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - - | 7 - - - - - - - - - - - - - - - | 1' - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },
};

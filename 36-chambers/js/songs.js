// The soundtrack. Every piece is an original chiptune written for this game. Each one borrows
// only the mood of its album track's production (tempo, key colour, the instruments it leans
// on: dusty piano loops, horn stabs, kung fu film strings, gongs, vinyl crackle), never its
// melodies, samples or lyrics. Notation is explained at the top of music.js.
import { compile } from './music.js';

const G64 = 'x' + '.'.repeat(63);                  // one gong every four bars
const WU = { k: 'x.....x...x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
const WU2 = { k: 'x......xx.....x.', S: '....x.......x..g', h: 'x.xxx.x.x.xxx.x.' };
const SOFT = { k: 'x.........x.....', S: '....x.......x...', h: 'x...x...x...x...' };

export const SONGS = {
  // Gong, koto and a bowed erhu over a slow dusty beat: the temple at night.
  title: {
    title: '36 Chambers (Theme)', bpm: 84, key: 'E', mode: 'phrygian', swing: 0.08, crackle: 0.6,
    ins: { lead: 'erhu', lead2: 'koto', bass: 'bassDusty', pad: 'soulPad', arp: 'koto' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 3 },
    parts: {
      in: {
        chords: '1 1', pad: true, drums: { G: G64, w: '........x.......' },
        lead2: '1 . 2 . 4 . 5 . 6 . 5 . 4 . 2 . | 1 - - - . . . . 5, . . . 1 - - -',
      },
      A: {
        chords: '1 2 1 7', pad: true, bass: 'R-----R.R---5-..', drums: { ...WU, G: G64 },
        lead: '5 - - - 6 - 5 - 4 - - - 2 - - - | 1 - - - 2 - 4 - 5 - - - - - - - | 6 - - - 5 - 4 - 2 - - - 4 - 2 - | 1 - - - - - - - - - - - . . . .',
      },
      B: {
        chords: '6 7 1 1', pad: true, bass: 'R-----R.R---5-..', drums: WU, arp: '1.2.3.2.1.2.3.8.',
        lead: "1' - - - 7 - 6 - 5 - - - 6 - 5 - | 4 - - - 5 - 6 - 7 - - - 6 - 4 - | 5 - - - - - 4 - 2 - - - 1 - 2 - | 1 - - - - - - - - - - - - - - -",
      },
    },
    order: ['in', 'A', 'B', 'A', 'B'], loop: 1,
  },

  // Hard drums, a dissonant piano stab and a horn riff that won't sit down.
  ruckus: {
    title: 'Bring da Ruckus', bpm: 98, key: 'A', mode: 'minor', swing: 0.1, crackle: 0.5,
    ins: { lead: 'horn', lead2: 'pianoDark', bass: 'bassDusty', pad: 'fmStab' }, oct: { lead: 4, lead2: 4, bass: 2, pad: 4 },
    parts: {
      in: { chords: '1 1', drums: { k: 'x.......x.......', G: G64 }, lead2: "1' . . b2' . . . . 1' . . . . . . ." },
      A: {
        chords: '1 1 6 5M', pad: 'x.....x...x.....', bass: 'R.....R...R..5..',
        drums: { k: 'x.....x...x..x..', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', G: G64 },
        lead: "1' - - . 7 . 5 - - . 4 . 5 - - - | 1' - - . 7 . 5 - - . 7 . 1' - - - | 6 - - . 5 . 4 - - . 3 . 4 - - - | #7, - - - 2 - - - 5 - - - #7 - - -",
      },
      B: {
        chords: '4 4 1 1', bass: 'R.....R...R.....', pad: 'x...............',
        drums: { k: 'x.....x...x..x..', S: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', rc: '..............x.' },
        lead2: "1' . . b2' . . 1' . . . . . 5 . . . | 1' . . b2' . . 1' . . . . . 7 . 5 .",
      },
    },
    order: ['in', 'A', 'A', 'B', 'A'], loop: 1,
  },

  // A frantic little piano riff, wall-to-wall hats and an organ that laughs at you.
  shame: {
    title: 'Shame on a N***a', bpm: 108, key: 'D', mode: 'minor', swing: 0.12, crackle: 0.4,
    ins: { lead: 'piano', lead2: 'sqLead', bass: 'fmBass', pad: 'organ' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 4 },
    parts: {
      A: {
        chords: '1 1 4 5M', bass: 'R..R..R...5..R..', drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
        lead: "1' . 7 . 5 . 7 . 1' . . 5 . . 4 . | 3 . 4 . 5 . 3 . 1 . . . . . . . | 1' . 7 . 5 . 7 . 1' . . 5 . . 6 . | 5 . 4 . 3 . 2 . 1 . . . . . . .",
      },
      B: {
        chords: '6 7 1 1', pad: '..x...x...x...x.', bass: 'R..R..R...5..R.8', drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', rb: '............x...' },
        lead2: "3' - - - 2' - 1' - 7 - - - 5 - - - | 6 - - - 7 - 1' - 2' - - - - - - - | 3' - - - 2' - 1' - 7 - - - 5 - 7 - | 1' - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },

  // Laid-back dorian loop: a piano that takes its time and a bass that never hurries.
  front: {
    title: 'Clan in da Front', bpm: 92, key: 'G', mode: 'dorian', swing: 0.14, crackle: 0.5,
    ins: { lead: 'piano', lead2: 'fmEP', bass: 'bassDusty', pad: 'soulPad' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1m7 1m7 4D7 4D7', pad: true, bass: 'R-----..R.5...7.', drums: WU,
        lead: "5 . . 3 . . 1 . . . 3 . 4 . 5 . | . . . . . . . . . . . . . . . . | 6 . . 4 . . 2 . . . 4 . 5 . 6 . | 5 - - - . . . . . . . . . . . .",
      },
      B: {
        chords: '3 4 1m7 1m7', pad: true, bass: 'R-----..R.5...8.', drums: WU2,
        lead2: "3' - - - 2' - - - 1' - 7 - 6 - - - | 7 - - - 1' - - - 2' - - - - - - - | 5 - - - 6 - - - 7 - 6 - 4 - - - | 5 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // An eerie tritone piano figure in F# minor with a woodblock knocking somewhere upstairs.
  seventh: {
    title: 'Wu-Tang: 7th Chamber', bpm: 100, key: 'F#', mode: 'minor', swing: 0.08, crackle: 0.6,
    ins: { lead: 'pianoDark', lead2: 'erhu', bass: 'bassDusty', pad: 'darkPad' }, oct: { lead: 4, lead2: 5, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1 1 6 6', pad: true, bass: 'R.......R.R.....', drums: { k: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', w: '..............x.' },
        lead: "1' . . 5 . . #4 . . . 5 . . . . . | b2' . . 1' . . 5 . . . . . . . . .",
      },
      B: {
        chords: '4 4 5M 5M', pad: true, bass: 'R.......R.R.....', drums: { k: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', G: G64 },
        lead2: "5 - - - - - 4 - 3 - - - 2 - - - | 1 - - - - - - - - - - - . . . . | 3 - - - 4 - 5 - 6 - - - 5 - - - | #7, - - - - - - - - - - - . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },

  // Warm electric piano, a flute daydream and soft strings: sunset over the projects.
  simple: {
    title: 'Can It Be All So Simple', bpm: 78, key: 'Eb', mode: 'major', swing: 0.16, crackle: 0.7,
    ins: { lead: 'fmEP', lead2: 'flute', bass: 'fmSub', pad: 'strings', arp: 'fmEP' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 3, arp: 4 }, vol: { drums: 0.8, arp: 0.5 },
    parts: {
      A: {
        chords: '1M7 6m7 2m7 5D7', pad: true, bass: 'R-------R---5---', drums: { k: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: "3' - - - 2' - 1' - 7 - - - 5 - - - | 6 - - - 1' - 6 - 5 - - - 3 - - - | 4 - - - 6 - 1' - 2' - - - 1' - 7 - | 1' - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '4M7 4M7 3m7 6m7', pad: true, bass: 'R-------R---5---', arp: '1...2...3...4...', drums: { k: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead2: "6 - - - 5 - 4 - 3 - - - 2 - 1 - | 2 - - - - - - - - - - - . . . . | 3 - - - 4 - 5 - 6 - - - 1' - 7 - | 6 - - - - - - - 5 - - - . . . .",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },

  // Koto over a creepy off-beat piano in C harmonic minor; the board and the ring.
  chess: {
    title: "Da Mystery of Chessboxin'", bpm: 96, key: 'C', mode: 'harm', swing: 0.1, crackle: 0.5,
    ins: { lead: 'koto', lead2: 'pianoDark', bass: 'bassDusty', pad: 'strings' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1 1 6 5', bass: 'R.....R.R.......', drums: { k: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', w: '...x.......x....' },
        lead2: ". . 1' . . . 1' . . . . . 7 . . .",
        lead: "5 . 6 . 5 . 4 . 3 . . . 2 . . . | 1 . 2 . 3 . 5 . 4 - - - . . . . | 6 . 5 . 4 . 3 . 2 . . . 3 . 4 . | 7, - - - 2 - - - 5 - - - . . . .",
      },
      B: {
        chords: '4 4 5 5', pad: true, bass: 'R.....R.R.....5.', drums: { k: 'x.....x.x.....x.', S: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', G: G64 },
        lead2: ". . 1' . . . 1' . . . . . 7 . 5 .",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // Sparse and hard: horn stabs, a phrygian snarl and a gong to start every round.
  tiger: {
    title: "Wu-Tang Clan Ain't Nuthing ta F' Wit", bpm: 94, key: 'E', mode: 'phrygian', swing: 0.06, crackle: 0.5,
    ins: { lead: 'horn', lead2: 'erhu', bass: 'bassDusty', pad: 'fmStab' }, oct: { lead: 4, lead2: 5, bass: 2, pad: 4 },
    parts: {
      A: {
        chords: '1 1 2 1', bass: 'R...R.....R.R...', drums: { k: 'x...x.....x.x...', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', G: G64 },
        lead: "1' . . 1' . . 2' . 1' . . . . . . . | 7 . . 7 . . 1' . 7 . . . 5 . . . | 1' . . 1' . . 2' . 1' . . . 4' . . . | 2' - - - 1' - - - 7 - - - 5 - - -",
      },
      B: {
        chords: '6 7 1 1', pad: 'x.......x.......', bass: 'R...R.....R.R...', drums: { k: 'x...x.....x.x...', S: '....x.......x...', h: 'x.xxx.x.x.xxx.x.' },
        lead2: "5 - - - 6 - 5 - 4 - - - 2 - - - | 1 - - - - - - - - - - - . . . . | 4 - - - 5 - 6 - 7 - - - 6 - 5 - | 2 - - - - - - - 1 - - - . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // A melancholy soul piano and a choir far off: the rent is due on the first.
  cream: {
    title: 'C.R.E.A.M.', bpm: 90, key: 'Bb', mode: 'minor', swing: 0.12, crackle: 0.8,
    ins: { lead: 'piano', lead2: 'choir', bass: 'fmSub', pad: 'strings' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1m7 6M7 4m7 5m7', pad: true, bass: 'R-----R.R-----..', drums: WU,
        lead: "3' - - - 2' - 1' - 2' - 1' - 7 - 5 - | 6 - - - . . . . . . . . . . . . | 4' - - - 3' - 2' - 3' - 2' - 1' - 7 - | 1' - - - . . . . . . . . . . . .",
      },
      B: {
        chords: '6M7 6M7 1m7 1m7', pad: true, bass: 'R-----R.R-----..', drums: WU2,
        lead2: '5 - - - - - - - 4 - - - - - - - | 3 - - - - - - - - - - - - - - - | 5 - - - - - - - 6 - - - - - - - | 5 - - - - - - - - - - - . . . .',
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // A bouncing slap bass and a whistled tune: someone is having too much fun.
  method: {
    title: 'Method Man', bpm: 96, key: 'A', mode: 'dorian', swing: 0.14, crackle: 0.4,
    ins: { lead: 'sqLead', lead2: 'voxBlip', bass: 'fmSlap', pad: 'organ' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 4 },
    parts: {
      A: {
        chords: '1m7 1m7 4D7 4D7', bass: 'R..R..R.5..R.7.8', drums: WU2,
        lead: "5 . 5 . 7 . 1' . 7 . 5 . 4 . 3 . | 1 . . . 3 . 4 . 5 - - - . . . . | 5 . 5 . 7 . 1' . 2' . 1' . 7 . 5 . | 4 - - - 3 - - - 1 - - - . . . .",
      },
      B: {
        chords: '3 4 5m7 4D7', pad: '..x...x...x...x.', bass: 'R..R..R.5..R.8..', drums: { ...WU2, rc: '..........x.....' },
        lead2: "1' . . 1' . . 7 . 5 . . . . . . . | 6 . . 6 . . 5 . 4 . . . . . . .",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },

  // A tight funk horn loop and an erhu that cuts like a blade.
  neck: {
    title: 'Protect Ya Neck', bpm: 100, key: 'D', mode: 'minor', swing: 0.1, crackle: 0.6,
    ins: { lead: 'horn', lead2: 'erhu', bass: 'bassDusty', pad: 'fmStab' }, oct: { lead: 4, lead2: 5, bass: 2, pad: 4 },
    parts: {
      A: {
        chords: '1 1 4 5M', bass: 'R..R......R..5..', drums: { k: 'x..x......x..x..', S: '....x.......x...', h: 'x.xxx.x.x.xxx.x.' },
        lead: "1' . . 7 . 5 . . 4 . 5 . 7 . 1' . | . . . . . . . . . . . . 2' . 1' . | 1' . . 7 . 5 . . 4 . 5 . 3 . 1 . | . . . . . . . . . . . . . . . .",
      },
      B: {
        chords: '6 7 1 1', pad: 'x.......x.......', bass: 'R..R......R..5..', drums: { k: 'x..x......x..x..', S: '....x.......x...', h: 'x.xxx.x.x.xxx.x.', G: G64 },
        lead2: "5 - - - 4 - 5 - 6 - - - 5 - 4 - | 3 - - - - - - - . . . . . . . . | 4 - - - 5 - 6 - 7 - - - 1' - - - | #7 - - - - - - - . . . . . . . .",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // Slow piano, soft drums and a choir: some chambers you don't fight in.
  tearz: {
    title: 'Tearz', bpm: 84, key: 'F', mode: 'minor', swing: 0.12, crackle: 0.7,
    ins: { lead: 'piano', lead2: 'choir', bass: 'fmSub', pad: 'strings' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 3 }, vol: { drums: 0.75 },
    parts: {
      A: {
        chords: '1 6 4 5M', pad: true, bass: 'R-------R---5---', drums: SOFT,
        lead: "5 - - - 4 - 3 - 4 - - - 3 - 1 - | 2 - - - - - - - . . . . . . . . | 3 - - - 2 - 1 - 2 - - - 1 - 7, - | 1 - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '6 6 7 7', pad: true, bass: 'R-------R---5---', drums: SOFT,
        lead2: '3 - - - - - - - 4 - - - - - - - | 5 - - - - - - - - - - - - - - - | 4 - - - - - - - 3 - - - - - - - | 2 - - - - - - - - - - - . . . .',
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },

  // The 7th Chamber again, faster and meaner, everything at once: the last fight.
  finale: {
    title: 'Wu-Tang: 7th Chamber Part II', bpm: 106, key: 'F#', mode: 'minor', swing: 0.06, crackle: 0.4,
    ins: { lead: 'erhu', lead2: 'koto', bass: 'bassDusty', pad: 'darkPad', arp: 'pianoDark' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 3, arp: 4 }, vol: { arp: 0.6 },
    parts: {
      A: {
        chords: '1 1 6 5M', pad: true, arp: '1.2.3.2.1.2.3.8.', bass: 'R.....RR..R..R..', drums: { k: 'x.....xx..x..x..', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', G: G64 },
        lead: "1' - - - b2' - 1' - 5 - - - #4 - 5 - | 1' - - - - - - - . . . . . . . . | 3' - - - 2' - 1' - 7 - - - 5 - 6 - | 5 - - - - - - - . . . . . . . .",
      },
      B: {
        chords: '4 4 5M 5M', pad: true, arp: '1.2.3.2.1.2.3.8.', bass: 'R.....RR..R..R..', drums: { k: 'x.....xx..x..x..', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', rt: '..............x.' },
        lead2: "1 . 3 . 4 . 5 . 7 . 5 . 4 . 3 . | #7, . 2 . 4 . 5 . #7 . 5 . 4 . 2 .",
      },
    },
    order: ['A', 'A', 'B', 'A', 'B'], loop: 0,
  },

  // Cinema: the Elder's theme. Flute and koto, a woodblock, nothing else.
  elder: {
    title: "The Elder's Theme", bpm: 66, key: 'A', mode: 'minor', swing: 0, crackle: 0.3,
    ins: { lead: 'flute', lead2: 'koto', bass: 'fmSub', pad: 'soulPad' }, oct: { lead: 5, lead2: 4, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1 6 4 1', pad: true, drums: { w: 'x.......x.......', G: G64 },
        lead: "5 - - - 7 - 1' - 7 - 5 - 4 - - - | 3 - - - 4 - 5 - 3 - - - 1 - - - | 5 - - - 7 - 1' - 3' - 1' - 7 - - - | 5 - - - - - - - - - - - - - - -",
        lead2: "1 . 3 . 5 . 7 . 1' . 7 . 5 . 3 .",
      },
    },
    order: ['A', 'A'], loop: 0,
  },

  // Cinema: Lord Payola. Low brass in harmonic minor and a ticking clock.
  payola: {
    title: "Lord Payola's Theme", bpm: 80, key: 'C', mode: 'harm', swing: 0.04, crackle: 0.3,
    ins: { lead: 'fmBrass', lead2: 'pianoDark', bass: 'fmBass', pad: 'darkPad' }, oct: { lead: 4, lead2: 4, bass: 2, pad: 3 },
    parts: {
      A: {
        chords: '1 6 4 5', pad: true, bass: 'R-------R-------', drums: { k: 'x.......x.......', S: '........x.......', t: 'x.x.x.x.x.x.x.x.' },
        lead: "1 - - - 1 - 2 - 3 - - - 2 - 1 - | 7, - - - - - - - 5, - - - - - - - | 6 - - - 5 - 4 - 3 - - - 2 - 1 - | 7, - - - - - - - - - - - . . . .",
      },
    },
    order: ['A', 'A'], loop: 0,
  },

  // Credits: the theme again, in a major key this time.
  conclusion: {
    title: 'Conclusion', bpm: 86, key: 'E', mode: 'major', swing: 0.1, crackle: 0.6,
    ins: { lead: 'erhu', lead2: 'koto', bass: 'bassDusty', pad: 'strings', arp: 'fmEP' }, oct: { lead: 5, lead2: 5, bass: 2, pad: 3, arp: 4 }, vol: { arp: 0.5 },
    parts: {
      A: {
        chords: '1 6 4 5', pad: true, arp: '1...2...3...2...', bass: 'R-----R.R---5-..', drums: WU,
        lead: "3' - - - 2' - 1' - 5 - - - 6 - 5 - | 4 - - - 3 - 2 - 3 - - - - - - - | 3' - - - 4' - 5' - 3' - - - 2' - 1' - | 1' - - - - - - - - - - - . . . .",
      },
      B: {
        chords: '4 5 6 6', pad: true, bass: 'R-----R.R---5-..', drums: { ...WU, G: G64 },
        lead2: "1 . 2 . 3 . 5 . 6 . 5 . 3 . 2 . | 1 - - - . . . . 5, . . . 1 - - -",
      },
    },
    order: ['A', 'B', 'A', 'B'], loop: 0,
  },
};

const cache = new Map();
// Compile (and cache) a song, optionally at another tempo.
export function getSong(id, bpm = null) {
  const k = id + ':' + (bpm || '');
  let c = cache.get(k);
  if (!c) {
    const def = SONGS[id];
    if (!def) throw new Error('no song ' + id);
    c = compile(bpm ? { ...def, bpm } : def);
    c.id = id;
    cache.set(k, c);
  }
  return c;
}

// Sound Test order: the theme, then the album in order, then the cinema pieces.
export const JUKEBOX = ['title', 'ruckus', 'shame', 'front', 'seventh', 'simple', 'chess', 'tiger', 'cream', 'method', 'neck', 'tearz', 'finale', 'elder', 'payola', 'conclusion'];

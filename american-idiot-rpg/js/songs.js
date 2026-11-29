// The soundtrack. Every piece is an original chiptune written for this game: no melody, riff or
// lyric from the album. Each track's stage carries its own song (stages/<id>.js `music`, after the
// feel of that track's production: tempo, key colour, quiet verse or wall of guitars). This file
// holds the field, title, battle and ending themes, and the registry. Notation is in music.js.
import { compile } from './music.js';

// Drum kits. B rock kick, S rock snare, h closed hat, o open hat, y crash, r ride.
export const KIT = {
  punk: { B: 'x.....x.x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  punk2: { B: 'x.....x.x.x.....', S: '....x.......x..g', h: 'x.x.x.x.x.x.x.xo' },
  drive: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
  rock: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
  half: { B: 'x.........x.....', S: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
  soft: { B: 'x.........x.....', S: '........g.......', r: 'x...x...x...x...' },
  fill: { B: 'x.......x.......', S: '....x...x.x.xxxx', h: 'x.x.x.x.........' },
};

export const SONGS = {
  // Jingletown at dusk: a mid-tempo anthem, all downstrokes, the overture.
  title: {
    title: 'Jingletown Overture', bpm: 112, key: 'Ab', mode: 'major',
    ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP', arp: 'acou' }, oct: { lead: 5, lead2: 4, bass: 2, arp: 4 }, vol: { lead2: 0.7 },
    parts: {
      in: { chords: '1 1 4 4', gtr: 'x---------------', arp: '1.2.3.2.8.3.2.3.', drums: { y: 'x...............', r: '....x...x...x...' } },
      A: {
        chords: '1 5 6 4', gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk,
        lead: '5 - - - 3 - 1 - 2 - 3 - 5 - - - | 5 - - - 4 - 3 - 2 - - - 7, - - - | 1 - - - 3 - 5 - 6 - 5 - 3 - - - | 4 - - - 3 - 2 - 2 - - - - - - -',
      },
      B: {
        chords: '6 4 1 5', gtr: 'X---x.x.x---x.x.', bass: 'R...R.R.R...R.R.', drums: KIT.rock,
        lead2: "1' - - - - - 7 - 6 - - - 5 - - - | 4 - - - 5 - 6 - 1' - - - - - - - | 3' - - - 2' - 1' - 5 - - - 6 - 7 - | 1' - - - 7 - - - 2' - - - - - - -",
      },
      C: {
        chords: '4 5 6 5', gtr: 'm.m.m.m.x---x---', bass: 'R.R.R.R.R---R---', drums: KIT.fill,
        lead: '6 - - - 5 - - - 4 - 3 - 4 - 5 - | 5 - - - - - - - 2 - 3 - 4 - 5 - | 6 - 5 - 6 - 1\' - 6 - 5 - 3 - - - | 2 - - - - - - - 5, - - - - - - -',
      },
    },
    order: ['in', 'A', 'A', 'B', 'C', 'A'], loop: 1,
  },

  // Field theme, Jingletown by day: lazy suburban power-pop, clean guitar, a shuffle that won't get up off the couch.
  suburb: {
    title: 'Cul-de-Sac', bpm: 100, key: 'D', mode: 'major', swing: 0.12,
    ins: { lead: 'sqSoft', arp: 'acou', bass: 'bassP', lead2: 'sqThin' }, oct: { lead: 5, arp: 4, bass: 2, lead2: 6 }, vol: { arp: 0.9, lead2: 0.5 },
    parts: {
      A: {
        chords: '1 3m 4 4', arp: '1.2.3.2.8.2.3.2.', bass: 'R...R.5.R...R.5.', drums: { B: 'x.......x.......', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: '3 - - 2 1 - 2 - 3 - - - 5 - - - | 5 - 4 - 3 - 2 - 3 - - - - - - - | 4 - - 3 4 - 6 - 5 - - - 4 - 3 - | 2 - - - - - - - - - - - - - - -',
      },
      B: {
        chords: '6m 5 4 5', arp: '1.2.3.2.8.2.3.2.', bass: 'R...R.5.R...R.5.', drums: { B: 'x.......x.x.....', S: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
        lead: "6 - - - 5 - 3 - 5 - - - - - - - | 4 - 3 - 2 - 1 - 2 - - - - - - - | 6 - - - 1' - - - 7 - 6 - 5 - - - | 5 - - - 4 - - - 2 - - - - - - -",
        lead2: '. . . . . . . . 8 . . . . . . .',
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // Field theme, the house at night: everyone asleep, the TV still on in the next room.
  night: {
    title: 'Lights Out', bpm: 76, key: 'A', mode: 'minor',
    ins: { lead: 'vibes', arp: 'acou', pad: 'darkPad', bass: 'fmSub' }, oct: { lead: 5, arp: 4, pad: 3, bass: 2 }, vol: { arp: 0.7, lead: 0.9 },
    parts: {
      A: {
        chords: '1 6 3 7', pad: true, arp: '1...3...8...3...', bass: 'R-------R-------', drums: { t: '....x.......x...' },
        lead: "5 - - - - - - - 3 - - - 2 - 1 - | 3 - - - - - - - - - - - - - - - | 5 - - - - - - - 7 - - - 1' - 7 - | 5 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A'], loop: 0,
  },

  // Field theme, the city: a fast four-chord drive under sodium lights.
  city: {
    title: 'Downtown', bpm: 138, key: 'E', mode: 'mixo',
    ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.65 },
    parts: {
      A: {
        chords: '1 7 4 1', gtr: 'x.x.m.m.x.x.m.m.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk,
        lead: "1' - - - 7 - 5 - 4 - - - 5 - - - | 2' - - - 1' - 7 - 1' - - - - - - - | 6 - - - 1' - 6 - 5 - 4 - 2 - - - | 3 - - - 2 - 1 - 1 - - - - - - -",
      },
      B: {
        chords: '4 4 1 1 | 4 4 5 5', bars: 8, gtr: 'X-------x.x.x.x.', bass: 'R...R...R.R.R.R.', drums: KIT.rock,
        lead2: "4 - - - - - - - 6 - - - 1' - - - | 1' - - - - - - - - - - - - - - - | 5 - - - - - - - 3 - - - 1 - - - | 1 - - - - - - - - - - - - - - - | 4 - - - - - - - 6 - - - 1' - - - | 2' - - - - - - - 1' - - - 6 - - - | 5 - - - - - - - - - - - 7 - - - | 5 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // Field theme, the city after dark: rain on the fire escapes, a lone guitar.
  citynight: {
    title: 'Sodium Lights', bpm: 88, key: 'F', mode: 'minor', swing: 0.08,
    ins: { lead: 'gtrLead', arp: 'acou', bass: 'bassP', pad: 'strings' }, oct: { lead: 4, arp: 4, bass: 2, pad: 3 }, vol: { lead: 0.6, pad: 0.7 },
    parts: {
      A: {
        chords: '1 6 3 7', arp: '1.3.8.3.1.3.8.3.', bass: 'R.......R.......', drums: { B: 'x.......x.......', S: '........x.......', h: '..x...x...x...x.' },
        lead: '. . . . . . . . . . . . . . . . | 5 - - - 4 - 3 - 4 - - - - - - - | . . . . . . . . . . . . . . . . | 3 - - - 2 - 1 - 2 - - - - - - -',
      },
      B: {
        chords: '6 7 1 1', pad: true, arp: '1.3.8.3.1.3.8.3.', bass: 'R.......R.......', drums: { B: 'x.......x.......', S: '........x.......', h: 'x.x.x.x.x.x.x.x.' },
        lead: "1' - - - - - 7 - 6 - - - 5 - - - | 4 - - - 5 - 6 - 7 - - - - - - - | 1' - - - 5 - - - 4 - - - 3 - - - | 4 - - - - - - - - - - - - - - -",
      },
    },
    order: ['A', 'A', 'B', 'A'], loop: 0,
  },

  // Battle theme: palm-muted chugs, a pickup riff, then everything on 11.
  battle: {
    title: 'Fight Song (Not That One)', bpm: 176, key: 'E', mode: 'minor',
    ins: { lead: 'sqLead', lead2: 'gtrLead', bass: 'bassP' }, oct: { lead: 5, lead2: 4, bass: 2 }, vol: { lead2: 0.8 },
    parts: {
      in: { chords: '1 1', gtr: 'mmmmmmmmmmmmx.x.', bass: 'RRRRRRRRRRRRR.R.', drums: { B: 'x.x.x.x.x.x.x.x.', S: '............x.x.', y: '..............x.' } },
      A: {
        chords: '1 6 7 1 | 1 6 7 5', bars: 8, gtr: 'x.m.m.x.m.m.x.m.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk2,
        lead2: "1' - - - 7 - 5 - 7 - 1' - 5 - - - | 6 - - - 5 - 4 - 5 - - - - - - - | 4 - 5 - 6 - 7 - 1' - - - 7 - 5 - | 5 - - - - - - - - - - - - - - - | 1' - - - 7 - 5 - 7 - 1' - 2' - - - | 3' - - - 2' - 1' - 7 - - - - - - - | 4 - 5 - 6 - 7 - 1' - - - 2' - 7 - | 5 - - - - - - - #7 - - - - - - -",
      },
      B: {
        chords: '6 7 1 1 | 6 7 5 5', bars: 8, gtr: 'X-------x.x.x.x.', bass: 'R...R...R.R.R.R.', drums: KIT.drive,
        lead: "1' - - - - - - - 7 - - - 5 - - - | 7 - - - - - - - 1' - - - 2' - - - | 3' - - - 2' - 1' - 2' - - - - - - - | . . . . . . . . . . . . . . . . | 1' - - - - - - - 7 - - - 5 - - - | 7 - - - - - - - 1' - - - 2' - - - | #7 - - - - - - - 2' - - - #7 - - - | 5 - - - - - - - - - - - - - - -",
      },
    },
    order: ['in', 'A', 'B', 'A'], loop: 1,
  },

  // The bus out of Jingletown: travelling music for the map transitions.
  bus: {
    title: 'One-Way Ticket', bpm: 120, key: 'G', mode: 'major',
    ins: { lead: 'sqSoft', arp: 'acou', bass: 'bassP' }, oct: { lead: 5, arp: 4, bass: 2 },
    parts: {
      A: {
        chords: '1 5 4 4', arp: '1.3.8.3.2.3.8.3.', gtr: '....x.......x...', bass: 'R.R.5.R.R.R.5.R.', drums: { B: 'x...x...x...x...', S: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
        lead: "3 - 5 - 1' - - - 7 - 5 - - - 3 - | 2 - - - - - - - 5, - 7, - 2 - - - | 1 - 3 - 4 - - - 6 - - - 4 - 3 - | 4 - - - 5 - - - - - - - - - - -",
      },
    },
    order: ['A'], loop: 0,
  },

  // The end credits: the overture's chords, slower, everyone singing along.
  ending: {
    title: 'Coming Home Credits', bpm: 104, key: 'Ab', mode: 'major',
    ins: { lead: 'gtrLead', lead2: 'choir', bass: 'bassP', arp: 'acou' }, oct: { lead: 4, lead2: 4, bass: 2, arp: 4 }, vol: { lead: 0.7 },
    parts: {
      A: {
        chords: '1 5 6 4', arp: '1.2.3.2.8.3.2.3.', bass: 'R.......R.R.....', drums: KIT.half,
        lead2: '5 - - - - - - - 5 - - - - - - - | 5 - - - - - - - 4 - - - - - - - | 3 - - - - - - - 3 - - - - - - - | 4 - - - - - - - 4 - - - - - - -',
      },
      B: {
        chords: '1 5 6 4', gtr: 'x.x.x.x.x.x.x.x.', bass: 'R.R.R.R.R.R.R.R.', drums: KIT.punk,
        lead: '5 - - - 3 - 1 - 2 - 3 - 5 - - - | 5 - - - 4 - 3 - 2 - - - 7, - - - | 1 - - - 3 - 5 - 6 - 5 - 3 - - - | 4 - - - 3 - 2 - 1 - - - - - - -',
      },
    },
    order: ['A', 'B', 'B', 'A'], loop: 1,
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
// Stages register their own songs here (stages/index.js does it for every stage).
export function register(id, def) { if (def) { SONGS[id] = def; for (const k of cache.keys()) if (k.startsWith(id + ':')) cache.delete(k); } }

// Field and system songs for the Sound Test; stage songs are appended in album order.
export const JUKEBOX = ['title', 'suburb', 'night', 'bus', 'city', 'citynight', 'battle', 'ending'];

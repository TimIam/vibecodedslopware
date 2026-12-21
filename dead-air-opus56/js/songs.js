// The score. Thirteen original chiptunes written for this game (notation in music.js).
import { compile } from './music.js';

const K = {
  brush: { k: 'x.......x.......', t: '....x.......x...', r: 'x...x..xx...x..x' },
  bop: { k: 'x.....x.x.......', s: '....x.......x..g', h: 'x.x.x.x.x.x.x.x.' },
  run: { B: 'x..x..x.x..x..x.', S: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
  disco: { K: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', h: 'x..xx..xx..xx..x' },
  boom: { B: 'x.....x...x.....', S: '....x.......x.gg', T: '..............x.' },
  lone: { k: 'x...............', t: '........x.......' },
};
export const SONGS = {
  title: { title: 'Please Stand By', bpm: 92, key: 'D', mode: 'dorian', swing: 0.2, ins: { lead: 'vibes', bass: 'fmSub', pad: 'strings', arp: 'fmEP' }, oct: { lead: 5, arp: 4 },
    parts: {
      A: { chords: '1m7 4D7 1m7 b7M7', pad: true, bass: 'R.....5.R...7.5.', arp: '..3...2...4...2.', drums: K.brush, lead: '5 - - - 4 - 3 - - - 1 - - - . . | 6 - - - - - 5 - 4 - - - . . . . | 5 - - - 7 - 1\' - - - 5 - - - . . | 4 - 3 - 2 - - - - - - - . . . .' },
      B: { chords: '4M7 5m7 1m7 1m7', pad: true, bass: 'R...5...R.7.5.3.', arp: '1.3.2.4.1.3.2.4.', drums: K.bop, lead: '1\' - - - 7 - 6 - - - 4 - 6 - - - | 7 - - - 5 - - - 2\' - - - - - 1\' - | 5 - - - - - 3 - 4 - 5 - 1 - - - | - - - - . . . . . . . . . . . .' },
    }, order: ['A', 'A', 'B', 'A'], loop: 0 },
  station: { title: 'Night Shift', bpm: 104, key: 'F', mode: 'mixo', swing: 0.28, ins: { lead: 'melodica', bass: 'fmSlap', arp: 'fmEP' }, oct: { lead: 5, arp: 4 },
    parts: {
      A: { chords: '1D7 1D7 4D7 1D7', bass: 'R..5..7.8..7..5.', arp: '....2..3....4.2.', drums: K.bop, lead: '. . 1 - 3 - 5 - - 6 - 5 - - 3 - | . . 7, - 1 - 3 - - 2 - 1 - - - - | . . 4 - 6 - 1\' - - 7 - 6 - - 4 - | 5 - 3 - 1 - 2 - 3 - - - . . . .' },
      B: { chords: '2m7 5D7 1D7 6D7', bass: 'R..5..7.R..5..<.', pad: 'x.....x.........', drums: K.bop, lead: '4 - - 6 - - 1\' - - - 6 - 4 - - - | 2\' - - 7 - - 5 - - - 4 - 2 - - - | 3 - - 5 - - 7 - - - 5 - 3 - 1 - | #1 - - 3 - - 5 - 6 - - - . . . .' },
    }, order: ['A', 'A', 'B', 'A'], loop: 0 },
  night: { title: 'Lower Mulch, Asleep', bpm: 72, key: 'A', mode: 'minor', ins: { lead: 'flute', bass: 'fmSub', pad: 'strings', arp: 'fmBell' }, oct: { lead: 5, arp: 5 }, vol: { arp: 0.5 },
    parts: {
      A: { chords: '1 6 3 7', pad: true, bass: 'R-------5-------', arp: '1...3...2...8...', drums: K.lone, lead: '5 - - - - - 3 - 4 - - - 5 - - - | 6 - - - - - - - 5 - 3 - 1 - - - | 7 - - - - - 5 - 3 - - - 5 - - - | 4 - - - 2 - - - - - - - . . . .' },
      B: { chords: '4 1 2hd 5M', pad: true, bass: 'R-------5-------', arp: '1.2.3.2.1.2.3.2.', lead: '1\' - - - 7 - 6 - 4 - - - 6 - - - | 5 - - - - - - - 3 - 4 - 5 - - - | 4 - - - 6 - - - 1\' - - - - - 7 - | #7 - - - - - - - - - - - . . . .' },
    }, order: ['A', 'B'], loop: 0 },
  kitchen: { title: 'A Rolling Boil', bpm: 138, key: 'G', mode: 'major', ins: { lead: 'pluck', lead2: 'harpsi', bass: 'fmSlap', arp: 'organ' }, oct: { lead: 5, arp: 4 }, vol: { arp: 0.5 },
    parts: {
      A: { chords: '1 6D7 2m7 5D7', bass: 'R...5...R...5...', arp: '..2...2...2...2.', drums: { k: 'x.......x.......', t: '..x.x.x...x.x.xx', c: '....x.......x...' }, lead: '3 . 3 4 5 - 3 . 1\' - 7 - 5 - 3 - | #1 . 3 . 5 - 6 - 5 - 3 - #1 - . . | 2 . 2 3 4 - 6 . 1\' - 6 - 4 - 2 - | 7, - 2 - 4 - 3 - 2 - - - . . . .' },
      B: { chords: '4 #4d7 1 5D7', bass: 'R.R.5.5.R.R.5.5.', arp: '1.2.3.2.1.2.3.2.', drums: K.bop, lead2: '6 - 5 6 1\' - - - 6 - 4 - 6 - - - | 6 - #5 6 1\' - - - 6 - #4 - 6 - - - | 5 - 3 5 1\' - 3\' - 2\' - 1\' - 5 - - - | 4 - 2 - 7, - 2 - 5 - - - . . . .' },
    }, order: ['A', 'A', 'B', 'A'], loop: 0 },
  weather: { title: 'Take a Coat, or Do Not', bpm: 96, key: 'E', mode: 'lydian', ins: { lead: 'sqSoft', bass: 'fmBass', pad: 'strings', arp: 'vibes' }, oct: { lead: 5, bass: 2, arp: 5 }, vol: { lead: 1.3, bass: 0.7 },
    parts: {
      A: { chords: '1M7 2 1M7 7m7', pad: true, bass: 'R-----R-5-------', arp: '1.2.3.4.3.2.3.2.', drums: { k: 'x.........x.....', h: '..x...x...x...x.' }, lead: '. . . . 5 - - - 7 - 6 - 5 - 3 - | 4 - - - - - 2 - 6 - - - - - . . | . . . . 5 - - - 2\' - 1\' - 7 - 5 - | 6 - - - 4 - 2 - 3 - - - - - . .' },
      B: { chords: '6m7 3m7 2 5', pad: true, bass: 'R---5---R---7---', arp: '1.3.2.3.1.3.2.3.', drums: K.bop, lead: '1\' - - - 3\' - - - 2\' - 1\' - 7 - - - | 5 - - - 7 - - - 5 - 3 - - - . . | 4 - - - 6 - - - 1\' - 2\' - 4\' - - - | 2\' - - - - - 7 - - - - - . . . .' },
    }, order: ['A', 'A', 'B'], loop: 0 },
  mall: { title: 'Nine Ninety-Nine', bpm: 118, key: 'Bb', mode: 'major', ins: { lead: 'sqLead', bass: 'fmSlap', pad: 'fmStab', arp: 'sqThin' }, oct: { lead: 5, pad: 4, arp: 5 }, vol: { arp: 0.45, lead: 0.8 },
    parts: {
      A: { chords: '1M7 6m7 2m7 5D7', pad: '..x..x....x..x..', bass: 'R.8.R.8.R.8.R.8.', arp: '1234123412341234', drums: K.disco, lead: '5 - 3 . 5 - 6 . 5 - 3 . 2 - 1 - | 3 - 1 . 3 - 5 . 6 - - - . . . . | 4 - 2 . 4 - 6 . 1\' - 6 . 4 - 2 - | 5 - 5 . 6 - 7 . 2\' - - - . . . .' },
      B: { chords: '4M7 3m7 2m7 5D7', pad: 'x..x..x.x..x..x.', bass: 'R.8.R.8.R.8.R.8.', drums: K.disco, lead: '1\' - - - - - 7 - 6 - - - 3 - - - | 7 - - - - - 6 - 5 - - - 2 - - - | 6 - - - - - 5 - 4 - 3 - 2 - 1 - | 7, - 2 - 4 - 6 - 5 - - - . . . .' },
    }, order: ['A', 'A', 'B'], loop: 0 },
  zero: { title: 'Nothing Is On', bpm: 60, key: 'C', mode: 'phrygian', ins: { lead: 'fmBell', bass: 'fmSub', pad: 'strings', arp: 'sqThin' }, oct: { lead: 5, pad: 3, arp: 6 }, vol: { arp: 0.25 },
    parts: { A: { chords: '1m 2M 1m 7m', pad: true, bass: 'R---------------', arp: '1.......3..2....', lead: '5 - - - - - - - 6 - - - 5 - - - | 4 - - - - - 2 - - - - - . . . . | 1 - - - - - 3 - - - 2 - 1 - - - | 7, - - - - - - - - - - - . . . .' } }, order: ['A'], loop: 0 },
  battle: { title: 'Interference', bpm: 152, key: 'E', mode: 'minor', ins: { lead: 'sqLead', bass: 'fmBass', arp: 'sqThin' }, vol: { gtr: 0.6, arp: 0.5 },
    parts: {
      A: { chords: '1 6 7 1', gtr: 'x.mmx.mmx.mmx.m.', bass: 'R.RRR.R5R.RRR.78', drums: K.run, lead: '1 - 1 3 5 - 4 - 3 - 4 - 5 - - - | 6 - 6 5 3 - 5 - 6 - 1\' - - - . . | 7 - 7 5 4 - 5 - 7 - 2\' - 1\' - 7 - | 5 - - - 3 - 4 - 1 - - - . . . .' },
      B: { chords: '4 1 2hd 5M', bass: 'R.8.R.8.R.8.R.8.', arp: '1324132413241324', drums: K.run, lead: '4 - - - 6 - - 5 4 - - - 1\' - - - | 5 - - - 3 - - 4 5 - - - - - . . | 6 - - 4 2 - 4 - 6 - - - 1\' - - - | 7 - - - #7 - - - 2\' - - - . . . .' },
    }, order: ['A', 'A', 'B'], loop: 0 },
  boss: { title: 'Special Guest Tonight', bpm: 164, key: 'C', mode: 'harm', ins: { lead: 'fmBrass', lead2: 'organ', bass: 'acid' }, oct: { lead: 5, bass: 2 }, vol: { gtr: 0.65 },
    parts: {
      A: { chords: '1 1 6 5', gtr: 'X--x..x.X--x..m.', bass: 'R.8.R.^.R.8.R.<.', drums: K.boom, lead: '1 - - 5 - - 4 - 3 - 2 - 3 - 1 - | . . 1 - 3 - 5 - 1\' - - 7 - - 5 - | 6 - - 1\' - - 6 - 4 - 3 - 4 - 6 - | 5 - - - 7 - - - 2\' - - - . . . .' },
      B: { chords: '4 1 b2M 5', gtr: 'x.x.m.m.x.x.m.m.', bass: 'R.R.8.8.R.R.8.8.', drums: K.run, lead2: '4\' - 1\' - 6 - 1\' - 4\' - 3\' - 1\' - 6 - | 3\' - 1\' - 5 - 1\' - 3\' - 2\' - 1\' - 5 - | b2\' - 6 - 4 - 6 - b2\' - 1\' - 6 - 4 - | 7 - - - 2\' - - - 5\' - - - . . . .' },
    }, order: ['A', 'A', 'B', 'B'], loop: 0 },
  final: { title: 'A Word From Our Sponsor', bpm: 172, key: 'D', mode: 'minor', ins: { lead: 'sqLead', lead2: 'fmBell', bass: 'fmBass', arp: 'harpsi' }, vol: { gtr: 0.7, arp: 0.5 },
    parts: {
      // It opens as a jolly jingle in the major, then the floor goes.
      J: { chords: '1M 4M 5M 1M', bass: 'R...5...R...5...', drums: { K: 'x...x...x...x...', c: '....x.......x...' }, lead2: '#3 - 5 - 1\' - 5 - #3 - 5 - 1\' - - - | 4 - #6 - 1\' - #6 - 4 - #6 - 1\' - - - | 5 - #7 - 2\' - #7 - 5 - #7 - 2\' - - - | 1\' - 5 - #3 - 5 - 1 - - - . . . .' },
      A: { chords: '1 b2M 7 1', gtr: 'X.mmX.mmX.mmX.X.', bass: 'RR8RRR8RRR8RRR87', arp: '1.3.2.3.8.3.2.3.', drums: K.run, lead: '5 - 5 - 1\' - - 7 5 - 4 - 3 - 4 - | b2 - 4 - 6 - - 5 4 - 6 - b2\' - - - | 2\' - 7 - 4 - 7 - 2\' - 1\' - 7 - 4 - | 5 - - - - - 3 - 1 - - - . . . .' },
      B: { chords: '6 7 1 5M', gtr: 'x---x---x---m.m.', bass: 'R.8.R.8.R.8.R.8.', drums: K.boom, lead: '3\' - - - 1\' - - - 6 - - - 1\' - 3\' - | 4\' - - - 2\' - - - 7 - - - 2\' - 4\' - | 5\' - - - 3\' - - - 1\' - - - 3\' - - - | 2\' - - - #7 - - - 5 - - - . . . .' },
    }, order: ['J', 'A', 'A', 'B', 'A'], loop: 1 },
  jingle: { title: 'Thank You for Watching', bpm: 140, key: 'C', mode: 'major', ins: { lead: 'sqLead', lead2: 'fmBell', bass: 'fmSlap' },
    parts: { A: { chords: '1 4 5 1', pad: 'x...x...x...x...', bass: 'R...5...R...5...', drums: K.disco, lead: '3 - 5 - 1\' - 5 - 3 - 5 - 1\' - - - | 4 - 6 - 1\' - 6 - 4 - 6 - 1\' - - - | 5 - 7 - 2\' - 7 - 5 - 7 - 2\' - - - | 1\' - 5 - 3 - 5 - 1 - - - . . . .' } }, order: ['A'], loop: 0 },
  ending: { title: '3:08', bpm: 88, key: 'G', mode: 'major', ins: { lead: 'melodica', bass: 'fmSub', pad: 'strings', arp: 'acou' }, oct: { arp: 4 },
    parts: {
      A: { chords: '1 3m 4 5s4', pad: true, bass: 'R.....R.5.......', arp: '1.2.3.2.8.3.2.3.', lead: '3 - - - 5 - - - 6 - 5 - 3 - - - | 2 - - - 3 - - - 7, - - - - - . . | 1 - - - 4 - - - 6 - 4 - 1\' - - - | 7 - - - 5 - - - - - - - . . . .' },
      B: { chords: '6m 4 1 5', pad: true, bass: 'R.....R.5...7...', arp: '1.2.3.2.8.3.2.3.', drums: K.brush, lead: '1\' - - - 7 - 1\' - 3\' - - - 1\' - - - | 6 - - - 4 - 6 - 1\' - - - - - . . | 5 - - - 3 - 5 - 1\' - 7 - 5 - - - | 2 - - - 5 - - - - - - - . . . .' },
    }, order: ['A', 'B'], loop: 0 },
  rain: { title: 'Low Pressure System', bpm: 66, key: 'Db', mode: 'major', swing: 0.15, ins: { lead: 'fmEP', bass: 'fmSub', pad: 'strings', arp: 'fmEP' }, oct: { lead: 5, arp: 4 }, vol: { arp: 0.6, pad: 0.7 },
    parts: {
      A: { chords: '4M7 3m7 6m7 1M7', pad: true, bass: 'R---------5-----', arp: '1--3--2-4-------', drums: { k: 'x......x........', t: '........x.......', h: 'g.g.g.g.g.g.g.g.' }, lead: '. . . . 3 - 5 - - - - - 6 - - - | 5 - - - - - 2 - - - - - . . . . | . . . . 1 - 3 - - - 5 - 2 - - - | 3 - - - - - - - - - - - . . . .' },
      B: { chords: '2m9 5D7 1M7 1M7', pad: true, bass: 'R-------5-------', arp: '1.3.2.4.1.3.2.4.', lead: '4 - - - 6 - - - 1\' - - - 7 - 6 - | 4 - - - - - 2 - - - 3 - 4 - - - | 7 - - - - - - - 5 - - - 3 - - - | - - - - - - - - . . . . . . . .' },
    }, order: ['A', 'A', 'B'], loop: 0 },
};
const cache = new Map();
export function getSong(id) { if (!cache.has(id)) { if (!SONGS[id]) throw new Error('no song ' + id); const c = compile(SONGS[id]); c.id = id; cache.set(id, c); } return cache.get(id); }

// The album, in order: twelve tracks, three chambers each, thirty-six in all, with cinema scenes
// between them. All dialogue here is written for the game: a kung fu movie about a young
// disciple on Shaolin (Staten Island) clearing the temple's thirty-six chambers, while a record
// mogul across the water buys up every sound in the city. It quotes no lyrics. The Clan appear
// as the temple's nine masked swordsmen, each the master of a chamber; everyone else is made up.

export const CINES = {
  open: {
    card: 'Prologue', title: 'Enter the 36 Chambers', song: 'elder',
    shots: [
      { bg: 'shaolin', speaker: '', lines: ['Shaolin. Nineteen ninety-three.', 'An island of brick towers and one old temple, across the water from a city made of gold.'] },
      { bg: 'shaolin', speaker: '', lines: ['Over there, Lord Payola of the Iron Label buys every sound in the five boroughs and locks it in his tower.', 'Drums. Pianos. Whole neighborhoods of noise.'] },
      { bg: 'office', who: 'payola', side: 'R', lines: ['Music is property, and all property ends up with me.', 'Sign the paper, take the check, and keep it down.'] },
      { bg: 'temple', o: { strike: true }, fx: 'gong', speaker: '', lines: ['On Shaolin, nine masked swordsmen keep a temple of thirty-six chambers.', 'Each chamber teaches one thing. Nobody has cleared them all in a long time.'] },
      { bg: 'temple', who: 'elder', lines: ['So. Another young one at my door, with fast hands and no patience.'] },
      { bg: 'temple', who: 'disciple', side: 'R', lines: ['I want to learn. All of it. Every chamber.'] },
      { bg: 'temple', who: 'elder', lines: ['Then learn this first. A chamber is not a room. It is a lesson that will not let you leave until you know it.', 'Thirty-six of them. Begin.'] },
    ],
  },
  ruckus: {
    song: 'ruckus',
    shots: [
      { bg: 'clan', speaker: '', fx: 'flash', lines: ['The first chamber. The masters say it is the easiest, because it only asks one thing: do not stop.'] },
      { bg: 'chamber', o: { n: 1 }, who: 'ghost', side: 'R', lines: ['Chamber one. A whole rival school just walked in looking for trouble.', 'They come from both sides. Hit whoever is in reach, on the drum, and keep going.'] },
    ],
  },
  shame: {
    song: 'shame',
    shots: [
      { bg: 'street', who: 'odb', side: 'R', lines: ['HA! Look at this one. Big eyes, little stance!'] },
      { bg: 'street', who: 'odb', side: 'R', lines: ['My chamber is simple. Wait for the gong. Strike first.', 'Jump early, and the whole block gets to laugh at you.'] },
      { bg: 'street', speaker: '', lines: ['Shame, the old masters say, is the best teacher. It is certainly the loudest.'] },
    ],
  },
  front: {
    song: 'front',
    shots: [
      { bg: 'studio', who: 'gza', side: 'R', lines: ['The show is in an hour and the stage is a mess.'] },
      { bg: 'studio', who: 'gza', side: 'R', lines: ['Every speaker goes to the front, on its mark. Think three pushes ahead.', 'A box pushed into a corner stays in that corner.'] },
    ],
  },
  seventh: {
    song: 'seventh',
    shots: [
      { bg: 'mountain', speaker: '', lines: ['The seventh chamber is on the far side of the river.'] },
      { bg: 'mountain', who: 'ugod', side: 'R', lines: ['No bridge. The logs come down from the mill and they do not wait for you.', 'Look before you leap. Then leap anyway.'] },
    ],
  },
  simple: {
    song: 'simple',
    shots: [
      { bg: 'rooftop', who: 'raekwon', side: 'R', lines: ['Take a breath. Not every chamber is a fight.'] },
      { bg: 'rooftop', who: 'raekwon', side: 'R', lines: ['When we were kids we flew kites off this roof and pictured some other life.', 'Fly one. Ride the wind through the rings and do not touch the wires.'] },
    ],
  },
  payola1: {
    card: 'Intermission', title: 'The Iron Label', song: 'payola',
    shots: [
      { bg: 'office', who: 'payola', side: 'R', lines: ['Who is this kid clearing chambers on my island?'] },
      { bg: 'office', who: 'anr', lines: ['Nobody, sir. A disciple. Fifteen chambers so far.'] },
      { bg: 'office', who: 'payola', side: 'R', lines: ['Nobody turns into somebody fast over there.', 'Draw up a contract. And sharpen something.'] },
    ],
  },
  chess: {
    song: 'chess',
    shots: [
      { bg: 'park', who: 'masta', side: 'R', lines: ['In the old film, the master plays chess and fights at the same time.', 'The board is for the mind. The ring is for the body.'] },
      { bg: 'ring', who: 'masta', side: 'R', lines: ['Find the checkmate on the board, then go a round in the ring.', 'Do not bring the ring to the board.'] },
    ],
  },
  tiger: {
    song: 'tiger',
    shots: [
      { bg: 'chamber', o: { n: 19 }, who: 'deck', side: 'R', lines: ['Tiger style. Every opponent shows you the move that beats him, if you read it in time.'] },
      { bg: 'chamber', o: { n: 19 }, who: 'deck', side: 'R', lines: ['Read it, then put it in with your hands. Clean, every input, before he reaches you.'] },
    ],
  },
  cream: {
    song: 'cream',
    shots: [
      { bg: 'street', o: { sign: 'CHECKS CASHED' }, who: 'neighbor', side: 'R', lines: ['Rent is due on the first, baby. And tell your friends to keep it down with all that drumming.'] },
      { bg: 'street', o: { sign: 'CHECKS CASHED' }, who: 'raekwon', lines: ['Rent on the first, the light bill on the fifth, the phone bill whenever they feel like it.', 'Stack it straight. A crooked stack falls, and everything on it falls too.'] },
    ],
  },
  method: {
    song: 'method',
    shots: [
      { bg: 'studio', who: 'meth', side: 'R', lines: ['My chamber is spelling. You would be surprised how many people cannot.'] },
      { bg: 'studio', who: 'meth', side: 'R', lines: ['Letters fall, you catch them in order. Wrong letter breaks the word.', 'Easy, right? Right.'] },
    ],
  },
  neck: {
    song: 'neck',
    shots: [
      { bg: 'temple', speaker: '', fx: 'flash', lines: ['A knock at the temple door. Men in good suits, with swords under the jackets.'] },
      { bg: 'temple', who: 'anr', side: 'R', lines: ['Lord Payola admires your little band. He would like to own it.', 'Sign here, here, and here. Initial where it says forever.'] },
      { bg: 'temple', who: 'rza', lines: ['We do not sell, and we do not sign. Disciple, draw.'] },
      { bg: 'speed', who: 'disciple', o: { cx: 60, cols: [P0(), '#6b0f0d', '#d6281e', '#f6c018'] }, lines: ['Then protect your neck.'] },
    ],
  },
  tearz: {
    song: 'tearz',
    shots: [
      { bg: 'vigil', speaker: '', lines: ['Some chambers you do not fight in.'] },
      { bg: 'temple', who: 'elder', lines: ['Light a candle from the temple and carry it to the wall by the bodega, for everybody who is not here.', 'The wind will try to take it. Do not let it.'] },
    ],
  },
  finale: {
    song: 'finale',
    shots: [
      { bg: 'ferry', o: { rider: true }, speaker: '', lines: ['Thirty-three chambers behind you. The last three are across the water.'] },
      { bg: 'office', who: 'payola', side: 'R', lines: ['So the little disciple wants the music back.', 'Meet my Iron Executive. He has never lost a negotiation.'] },
      { bg: 'speed', who: 'exec', side: 'R', o: { cols: [P0(), '#2a0608', '#6b0f0d', '#d6281e'], cx: 170 }, fx: 'shake', lines: ['TERMS ARE FINAL.'] },
      { eyes: true, who: 'disciple', lines: ['Nine masters taught me thirty-three lessons. Let me show you a few.'] },
    ],
  },
  ending: {
    card: 'Epilogue', title: 'Conclusion', song: 'conclusion',
    shots: [
      { bg: 'office', o: { open: true }, speaker: '', fx: 'flash', lines: ['The Iron Label vault breaks open.', 'Every drum, every piano, every voice it ever bought pours out over the water.'] },
      { bg: 'shaolin', o: { dawn: true }, speaker: '', lines: ['By morning the whole island is playing music out its windows.'] },
      { bg: 'clan', speaker: '', lines: ['Nine masked swordsmen on the ridge. For once, nobody is fighting.'] },
      { bg: 'temple', who: 'elder', lines: ['Thirty-six chambers. You know you built the last one yourself? That is how it has always worked.', 'Now open the door and let everybody in.'] },
      { bg: 'temple', o: { strike: true }, fx: 'gong', speaker: '', lines: ['And somewhere on Shaolin, a new kid knocks at the temple door.'] },
    ],
  },
};
function P0() { return '#0a0908'; }

// The running order. Each entry is a cinema or a stage (stage ids are in stages/index.js).
export const SEQ = [
  { cine: 'open' },
  { cine: 'ruckus' }, { stage: 'ruckus' },
  { cine: 'shame' }, { stage: 'shame' },
  { cine: 'front' }, { stage: 'front' },
  { cine: 'seventh' }, { stage: 'seventh' },
  { cine: 'simple' }, { stage: 'simple' },
  { cine: 'payola1' },
  { cine: 'chess' }, { stage: 'chess' },
  { cine: 'tiger' }, { stage: 'tiger' },
  { cine: 'cream' }, { stage: 'cream' },
  { cine: 'method' }, { stage: 'method' },
  { cine: 'neck' }, { stage: 'neck' },
  { cine: 'tearz' }, { stage: 'tearz' },
  { cine: 'finale' }, { stage: 'finale' },
  { cine: 'ending' }, { credits: true },
];

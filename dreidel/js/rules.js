// Table rules, no DOM. The host's copy of the state is the truth; everyone else draws what it sends.
//
// Classic dreidel with gelt: everyone puts one ante in the pot whenever it runs down to one ante or
// less. On your turn you spin:
//   נ Nun   nothing happens
//   ג Gimel take the whole pot
//   ה Hey   take half the pot (rounded up, in antes)
//   ש Shin  put one ante in
// Run out and you are out of the hand at this table: buy back in from your wallet, or leave.

export const LETTERS = [
  { id: 'nun', he: 'נ', name: 'Nun', say: 'nothing' },
  { id: 'gimel', he: 'ג', name: 'Gimel', say: 'takes the pot' },
  { id: 'hey', he: 'ה', name: 'Hey', say: 'takes half' },
  { id: 'shin', he: 'ש', name: 'Shin', say: 'puts one in' },
];
export const SEATS = 4;
export const STAKES = [10, 50, 250];
export const BUYIN_ANTES = 30;

const BOT_NAMES = ['Bubbe Ruth', 'Uncle Moishe', 'Cousin Dov', 'Shira', 'Zayde Hal', 'Aunt Tova', 'Little Noa', 'Rabbi Lev', 'Yossi', 'Miriam', 'Grandpa Sol', 'Talia', 'Benny', 'Auntie Esther'];
const BOT_SKINS = ['maple', 'painted', 'olive', 'ceramic', 'brass', 'silver', 'glass'];

export function newTable(stake, code) {
  return { v: 1, code, stake, seats: Array(SEATS).fill(null), pot: 0, turn: 0, phase: 'turn', rev: 0, round: 0, log: [], spin: null, turnAt: 0 };
}

export function pickBot(t, rand = Math.random) {
  const used = new Set(t.seats.filter(Boolean).map(s => s.name));
  const free = BOT_NAMES.filter(n => !used.has(n));
  const name = free[Math.floor(rand() * free.length)] || 'Cousin ' + Math.floor(rand() * 90 + 10);
  return { id: 'bot-' + Math.floor(rand() * 1e9).toString(36), name, bot: true, stack: t.stake * BUYIN_ANTES, skin: BOT_SKINS[Math.floor(rand() * BOT_SKINS.length)], out: false };
}

export function fillBots(t, rand) {
  for (let i = 0; i < SEATS; i++) if (!t.seats[i]) t.seats[i] = pickBot(t, rand);
}

export const say = (t, text, kind = '') => { t.log.push({ text, kind, at: t.rev }); if (t.log.length > 30) t.log.shift(); };

// Seat a human: they take a bot's chair (the bot leaves with its stack) or an empty one.
export function seatHuman(t, p) {
  if (t.seats.some(s => s && s.id === p.id)) return t.seats.findIndex(s => s && s.id === p.id);
  let i = t.seats.findIndex(s => !s);
  if (i < 0) {
    // Prefer the chair that is not the current spinner's.
    const bots = t.seats.map((s, k) => (s && s.bot ? k : -1)).filter(k => k >= 0);
    if (!bots.length) return -1;
    i = bots.find(k => k !== t.turn) ?? bots[0];
    say(t, `${t.seats[i].name} gives up the chair.`);
  }
  t.seats[i] = { id: p.id, name: p.name, bot: false, stack: p.stack, skin: p.skin || 'maple', pub: p.pub || null, out: false };
  say(t, `${p.name} sits down with ${p.stack} gelt.`, 'join');
  return i;
}

export function removeSeat(t, id, rand) {
  const i = t.seats.findIndex(s => s && s.id === id);
  if (i < 0) return;
  say(t, `${t.seats[i].name} leaves the table.`);
  t.seats[i] = pickBot(t, rand);
  say(t, `${t.seats[i].name} pulls up a chair.`, 'join');
}

const live = t => t.seats.map((s, i) => (s && !s.out && s.stack > 0 ? i : -1)).filter(i => i >= 0);

// Everyone antes up when the pot is down to one ante or less. Returns who paid.
export function anteIfNeeded(t) {
  if (t.pot > t.stake) return null;
  const paid = [];
  for (const i of live(t)) {
    const s = t.seats[i], a = Math.min(t.stake, s.stack);
    s.stack -= a; t.pot += a; paid.push([i, a]);
    if (s.stack <= 0) s.out = true;
  }
  t.round++;
  say(t, `Everyone antes ${t.stake}. Pot ${t.pot}.`, 'ante');
  return paid;
}

// Apply a spin result to the spinner's seat. Returns the gelt that moved (+ to the spinner).
export function applyResult(t, seat, letter) {
  const s = t.seats[seat];
  if (!s) return 0;
  const L = LETTERS[letter];
  let moved = 0;
  if (L.id === 'gimel') moved = t.pot;
  else if (L.id === 'hey') moved = Math.min(t.pot, Math.ceil(t.pot / t.stake / 2) * t.stake);
  else if (L.id === 'shin') moved = -Math.min(t.stake, s.stack);
  s.stack += moved; t.pot -= moved;
  if (s.stack <= 0) { s.stack = 0; s.out = true; }
  const text = L.id === 'nun' ? `${s.name} spins ${L.he} Nun. Nothing.`
    : L.id === 'gimel' ? `${s.name} spins ${L.he} Gimel and takes the pot: ${moved}!`
    : L.id === 'hey' ? `${s.name} spins ${L.he} Hey and takes half: ${moved}.`
    : `${s.name} spins ${L.he} Shin and puts ${-moved} in.`;
  say(t, text, L.id);
  if (s.out) say(t, `${s.name} is out of gelt.`, 'out');
  return moved;
}

export function nextTurn(t) {
  for (let k = 1; k <= SEATS; k++) {
    const i = (t.turn + k) % SEATS;
    const s = t.seats[i];
    if (s && !s.out && s.stack > 0) { t.turn = i; return i; }
  }
  return t.turn;
}

// Fair pick of the letter that lands up. Uses crypto when there is one.
export function drawLetter() {
  if (globalThis.crypto && crypto.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0] % 4;
  return Math.floor(Math.random() * 4);
}

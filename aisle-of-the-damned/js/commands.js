// The slash commands as data: their names, what /help prints, the emotes, and the small parsers. js/ui-chat.js runs them.
// No DOM, no game: tools/commands.test.mjs reads the same tables.

// name -> the command it runs. The first name of each is the one /help and the suggestions use.
const NAMES = {
  say: 's', party: 'p g group', syndicate: 'sy syn gu guild', zone: 'z 1', trade: 'barter', tradechat: 't 2 wts wtb', whisper: 'w tell pm msg', reply: 'r',
  invite: 'inv', accept: '', decline: '', leave: 'leaveparty', kick: 'remove', lead: 'promote',
  friend: 'addfriend', ignore: 'block mute', unfriend: 'removefriend unignore unblock unmute', friends: 'social syndicates',
  follow: 'f', unfollow: 'stopfollow', target: 'tar', assist: 'a', targetnearest: 'targetenemy tn', cleartarget: 'ct', startattack: 'attack', stopattack: '',
  mark: 'mk', gather: 'rally', fallback: 'retreat', defend: 'protect', plan: 'whatnow',
  emote: 'e em me', emotes: 'emotelist', who: '', roll: 'random rnd', time: '', played: '', loc: 'where', afk: 'away', dnd: 'busy', clear: '', help: 'h ? commands',
};
export const COMMANDS = new Map();
for (const [id, more] of Object.entries(NAMES)) for (const n of [id, ...more.split(' ').filter(Boolean)]) COMMANDS.set(n, id);

// Emotes. [alone, at somebody (%t), the body's gesture (js/chars.js EMOTES)]. The name of whoever does it goes in front.
// What others hear is the same line, so their game can tell the gesture from it (gestureOf): nothing new is sent.
export const EMOTES = {
  wave: ['waves.', 'waves at %t.', 'wave'], hello: ['says hello with a wave.', 'greets %t with a wave.', 'wave'], bye: ['waves goodbye.', 'waves goodbye to %t.', 'wave'],
  bow: ['bows.', 'bows to %t.', 'bow'], thank: ['says thank you.', 'thanks %t.', 'bow'], salute: ['salutes.', 'salutes %t.', 'salute'],
  dance: ['starts to dance.', 'dances with %t.', 'dance'], cheer: ['cheers!', 'cheers for %t!', 'cheer'], clap: ['claps.', 'claps for %t.', 'clap'],
  laugh: ['laughs.', 'laughs with %t.', 'laugh'], cry: ['cries.', "cries on %t's shoulder.", 'cry'], point: ['points.', 'points at %t.', 'point'],
  sit: ['sits down.', 'sits down with %t.', 'sit'], yes: ['nods.', 'nods at %t.', 'yes'], no: ['shakes their head.', 'shakes their head at %t.', 'no'],
  shrug: ['shrugs.', 'shrugs at %t.', 'shrug'], flex: ['flexes.', 'flexes at %t.', 'flex'], stretch: ['stretches.', 'stretches in front of %t.', 'stretch'],
};
const EMOTE_NAMES = { hi: 'hello', greet: 'hello', goodbye: 'bye', thanks: 'thank', ty: 'thank', applaud: 'clap', lol: 'laugh', weep: 'cry', nod: 'yes', shake: 'no' };
export const emoteOf = cmd => (Object.hasOwn(EMOTES, cmd) ? cmd : Object.hasOwn(EMOTE_NAMES, cmd) ? EMOTE_NAMES[cmd] : null);
export const emoteText = (id, name) => (name ? EMOTES[id][1].replace('%t', () => name) : EMOTES[id][0]);
const LINES = Object.values(EMOTES).flatMap(([a, b, g]) => { const [x, y] = b.split('%t'); return [[a, null, g], [x, y, g]]; });
/** The gesture of a line somebody sent, or null when it is their own words. */
export function gestureOf(text) {
  for (const [a, b, g] of LINES) if (b == null ? text === a : text.startsWith(a) && text.endsWith(b) && text.length > a.length + b.length && text.length <= a.length + b.length + 24) return g;
  return null;
}

/** "/Follow  Ann Lee" -> { cmd: 'follow', id: 'follow', rest: 'Ann Lee' }; plain talk -> null. id: null for a command there is not. */
export function parse(text) {
  text = String(text ?? '').trim();
  if (text[0] !== '/') return null;
  const [, c, rest] = /^\/(\S*)\s*([\s\S]*)$/.exec(text), cmd = c.toLowerCase();
  return { cmd, id: cmd === '' ? 'help' : COMMANDS.get(cmd) ?? (emoteOf(cmd) ? 'emote:' + emoteOf(cmd) : null), rest: rest.trim() };
}
export const unquote = s => String(s || '').replace(/^"|"$/g, '').trim();

// how many slips of the finger apart: a letter too many, missing, wrong, or two swapped
function slips(a, b) {
  const d = [...Array(a.length + 1)].map((_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
const WORDS = [...COMMANDS.keys(), ...Object.keys(EMOTES), ...Object.keys(EMOTE_NAMES)];
/** The command a mistyped one was meant to be, or null when nothing is near. */
export function closest(cmd) {
  if (!cmd || cmd.length < 2 || cmd.length > 24) return null;
  let best = null, bd = Math.max(1, Math.floor(cmd.length / 3)) + 0.5;
  for (const w of WORDS) if (w.length > 1) { const d = slips(cmd, w); if (d < bd) { bd = d; best = w; } }
  return best || (cmd.length > 2 && WORDS.find(w => w.startsWith(cmd))) || null;
}
/** What Tab makes of a half-typed command: the names that start that way, full names only. */
export function complete(start) {
  start = String(start).toLowerCase();
  return [...Object.keys(NAMES), ...Object.keys(EMOTES)].filter((w, i, l) => l.indexOf(w) === i && w.startsWith(start)).sort();
}

/** "/roll" 1-100, "/roll 20" 1-20, "/roll 5-10" or "5 10" 5-10. null: not a range. */
export function rollRange(rest) {
  rest = String(rest || '').trim();
  if (!rest) return [1, 100];
  const m = /^(\d{1,7})(?:\s*[-\s]\s*(\d{1,7}))?$/.exec(rest); if (!m) return null;
  const [a, b] = m[2] == null ? [1, +m[1]] : [+m[1], +m[2]];
  return a <= b && b >= 1 && b <= 1e6 ? [a, b] : null;
}
export function howLong(secs) {
  const m = Math.floor(secs / 60), h = Math.floor(m / 60), n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return h ? `${n(h, 'hour')} ${n(m % 60, 'minute')}` : m ? n(m, 'minute') : 'less than a minute';
}

export const HELP = [
  'Chat commands',
  'TALK  ·  /say (/s) nearby.   /party (/p) your group.   /syndicate (/sy).   /zone (/z).   /t (/tradechat) trade chat, the whole server.',
  'TRADE  ·  /trade [name]  ·  Trade items and gold with the player or agent you clicked, or with that one. They have to stand next to you.',
  '/w <name> <text>  ·  Whisper.   /r <text>  ·  Answer the last whisper.   /afk or /dnd [text]  ·  Tell whisperers you are away or busy.',
  'FOLLOW  ·  /follow [name] (/f)  ·  Run behind a player near you. Move, click or press Esc to stop, or type /unfollow.',
  'TARGET  ·  /target <name> (/tar), /targetnearest, /cleartarget.   /assist [name] (/a)  ·  Target what a group member is fighting.',
  '/startattack, /stopattack  ·  Start or stop hitting your target.',
  'ORDERS  ·  /mark attack, cc, leave, interrupt or off marks your target.   /gather  ·  Come to where you stand.   /fallback   /defend  ·  Your friendly target, or you.',
  '/plan [hunt 2, trees, mining, herbs, crops, quests, find quest, follow, not now]  ·  What your computer-run group members do. Or just tell them with /p.',
  'GROUP  ·  /invite <name>, /accept, /decline, /leave, /kick <name>, /lead <name>.   /roll [20] or [5-10]  ·  Roll for the group.',
  'FRIENDS  ·  /friend, /unfriend, /ignore, /unignore <name>.   /friends  ·  Your lists.   /who  ·  Who is on this server.',
  `EMOTES  ·  ${Object.keys(EMOTES).map(e => '/' + e).join(' ')}`,
  'Add a name to do it to somebody: /wave Bob.   /me <text> (/e)  ·  Your own words.',
  'OTHER  ·  /loc  ·  Where you are.   /time.   /played.   /clear  ·  Empty the chat box.   /help (/?)  ·  This list.',
  'Enter starts typing. Tab finishes a /command, or changes channel. ↑ and ↓ recall messages. PageUp and PageDown scroll. Esc closes chat.',
];

// Aisle of the Damned: key bindings. Every keyboard action the game has, the keys it answers to (two per action),
// and the player's own choices on top (localStorage). main.js asks actionOf(key) instead of comparing letters, the
// HUD asks label(action) for the keycaps it draws, and the settings window edits the table.
//
// A key belongs to one action at a time: binding a key that another action uses takes it away from that action
// (set() says which, so the settings window can tell the player). Esc, Enter and / are not rebindable: the game
// menu and the chat line always answer to them.
//
// A key can be a chord: "shift+1", "ctrl+f", "alt+shift+2" (chord(ev) builds it from the physical key, so it is
// the same on every keyboard layout). The pet bar defaults to Shift+1..7, not Ctrl: Chrome keeps Ctrl+1..8 for
// switching tabs and never gives them to the page. Walking keys stay single keys (they are held, not pressed).
import { emit } from './ui-events.js';

const KEY = 'aotd.keys.v1';
export const ACTIONS = [
  { id: 'up', label: 'Walk up', group: 'Movement', keys: ['w', 'arrowup'] },
  { id: 'down', label: 'Walk down', group: 'Movement', keys: ['s', 'arrowdown'] },
  { id: 'left', label: 'Walk left', group: 'Movement', keys: ['a', 'arrowleft'] },
  { id: 'right', label: 'Walk right', group: 'Movement', keys: ['d', 'arrowright'] },
  { id: 'jump', label: 'Jump', group: 'Movement', keys: ['space'] },
  { id: 'careful', label: 'Tread carefully (hold, in dungeons)', group: 'Movement', keys: ['z'] },
  { id: 'autorun', label: 'Auto-run (keep running)', group: 'Movement', keys: ['`'] },
  { id: 'mount', label: 'Ride the trolley', group: 'Movement', keys: ['x'] },
  { id: 'recall', label: 'Recall to your shop', group: 'Movement', keys: ['t'] },
  { id: 'camera', label: 'Camera: above / behind / first person', group: 'Movement', keys: ['v'] },
  { id: 'skill1', label: 'Skill 1', group: 'Combat', keys: ['1'] },
  { id: 'skill2', label: 'Skill 2', group: 'Combat', keys: ['2'] },
  { id: 'skill3', label: 'Skill 3', group: 'Combat', keys: ['3'] },
  { id: 'skill4', label: 'Skill 4', group: 'Combat', keys: ['4'] },
  { id: 'skill5', label: 'Skill 5', group: 'Combat', keys: ['5'] },
  { id: 'skill6', label: 'Skill 6', group: 'Combat', keys: ['6'] },
  { id: 'skill7', label: 'Door Chime (solo Greeter)', group: 'Combat', keys: ['f'] },
  { id: 'skill8', label: 'Resurrect (Mender, Greeter)', group: 'Combat', keys: ['y'] },
  { id: 'attack', label: 'Attack on / off', group: 'Combat', keys: ['shift+r'] },
  { id: 'target', label: 'Next enemy', group: 'Combat', keys: ['tab'] },
  { id: 'orders', label: 'Order wheel: marks and orders to your group', group: 'Combat', keys: ['shift+e', '0'] },
  { id: 'interact', label: 'Use / talk / gather', group: 'Combat', keys: ['e'] },
  { id: 'legendary', label: 'Legendary ability', group: 'Combat', keys: ['g'] },
  // the pet bar (js/ui-pet.js), WoW order: orders, the pet's skill, stances
  { id: 'petAttack', label: 'Pet: attack my target', group: 'Pet', keys: ['shift+1'] },
  { id: 'petFollow', label: 'Pet: follow / come back', group: 'Pet', keys: ['shift+2'] },
  { id: 'petStay', label: 'Pet: stay', group: 'Pet', keys: ['shift+3'] },
  { id: 'petSkill1', label: 'Pet: its skill', group: 'Pet', keys: ['shift+4'] },
  { id: 'petAggressive', label: 'Pet: aggressive', group: 'Pet', keys: ['shift+5'] },
  { id: 'petDefensive', label: 'Pet: defensive', group: 'Pet', keys: ['shift+6'] },
  { id: 'petPassive', label: 'Pet: passive', group: 'Pet', keys: ['shift+7'] },
  ...['q', '7', '8', '9'].map((key, i) => ({ id: 'quick' + i, label: 'Quick item ' + (i + 1), group: 'Consumables', keys: [key] })),
  { id: 'bag', label: 'Bag', group: 'Windows', keys: ['b', 'i'] },
  { id: 'char', label: 'Character', group: 'Windows', keys: ['c'] },
  { id: 'quests', label: 'Quest log', group: 'Windows', keys: ['l'] },
  { id: 'map', label: 'World map', group: 'Windows', keys: ['m'] },
  { id: 'questArrow', label: 'Quest arrow on / off', group: 'Windows', keys: ['j'] },
  { id: 'craft', label: 'Professions', group: 'Windows', keys: ['k'] },
  { id: 'party', label: 'Social: group, friends, syndicate', group: 'Windows', keys: ['u'] },
  { id: 'help', label: 'Handbook', group: 'Windows', keys: ['h'] },
  { id: 'settings', label: 'Settings', group: 'Windows', keys: ['o'] },
  { id: 'rotate', label: 'Rotate a fixture', group: 'Your store', keys: ['r'] },
  { id: 'mutemusic', label: 'Mute music', group: 'Sound', keys: ['n'] },
];
// shown in the key list, not rebindable
export const FIXED = [['Chat', ['Enter'], '/ starts a command'], ['Close windows, drop target', ['Esc'], 'then the game menu'], ['Walk, attack, use', ['Click'], ''], ['Zoom', ['Wheel'], 'all the way in from behind you: first person'], ['Turn the camera', ['Alt', 'Middle button'], 'hold and move the mouse; tap Alt twice for the usual view'], ['Group: attack this, or move here', ['Middle click'], 'on an enemy, or on the ground: you go along'], ['Order wheel', ['Hold the middle button still'], 'point at an enemy, a friend or a spot; move to a slice and let go'], ['Look around', ['Right drag'], 'in third and first person'], ['Cards held back in a fight', ['Shift+Tab'], 'arrows, Enter opens, Del dismisses']];
const RESERVED = new Set(['escape', 'enter', '/', 'shift', 'control', 'alt', 'altgraph', 'meta', 'capslock', 'numlock', 'scrolllock', 'contextmenu', 'dead', 'unidentified', 'process', 'os', '']);
const ACT = Object.fromEntries(ACTIONS.map(a => [a.id, a]));
const NAMES = { space: 'Space', arrowup: '\u2191', arrowdown: '\u2193', arrowleft: '\u2190', arrowright: '\u2192', tab: 'Tab', backspace: 'Bksp', delete: 'Del', insert: 'Ins', pageup: 'PgUp', pagedown: 'PgDn', home: 'Home', end: 'End', '`': '~' };

const defaults = () => Object.fromEntries(ACTIONS.map(a => [a.id, [a.keys[0] || null, a.keys[1] || null]]));
function load() {
  const b = defaults();
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null');
    if (saved && typeof saved === 'object') {
      // Older saves could assign G and the potion keys before these actions existed.
      const claimed = new Set();
      for (const [id, ks] of Object.entries(saved)) if (Object.hasOwn(b, id) && Array.isArray(ks)) {
        b[id] = [ks[0] || null, ks[1] || null];
        for (const k of b[id]) if (k) claimed.add(k);
      }
      for (const id of Object.keys(b)) if (!Object.hasOwn(saved, id)) b[id] = b[id].map(k => claimed.has(k) ? null : k);
    }
  } catch { }
  return b;
}
let binds = load(), rev = new Map();
const subs = new Set();
function rebuild() { rev = new Map(); for (const a of ACTIONS) for (const k of binds[a.id]) if (k && !rev.has(k)) rev.set(k, a.id); }
function save() {
  const d = defaults(), out = {};
  for (const a of ACTIONS) if (binds[a.id][0] !== d[a.id][0] || binds[a.id][1] !== d[a.id][1]) out[a.id] = binds[a.id];
  try { if (Object.keys(out).length) globalThis.localStorage?.setItem(KEY, JSON.stringify(out)); else globalThis.localStorage?.removeItem(KEY); } catch { }
}
function changed() { rebuild(); save(); for (const f of subs) { try { f(); } catch (e) { console.error(e); } } }
rebuild();

// a KeyboardEvent (or a key string) -> the name bindings are stored under
// The key left of the 1 is one key whatever is held with it or printed on it (` ~, a dead key on some layouts).
export function norm(ev) { if (ev?.code === 'Backquote') return '`'; let k = String(typeof ev === 'string' ? ev : ev?.key ?? '').toLowerCase(); if (k === ' ' || k === 'spacebar') k = 'space'; return k; }
const MODS = ['ctrl', 'alt', 'shift'], MOD_NAME = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift' }, MOD_SHORT = { ctrl: 'C', alt: 'A', shift: 'S' };
const one = k => NAMES[k] || (k.length === 1 ? k.toUpperCase() : /^f\d+$/.test(k) ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1));
const split = k => { const p = k.split('+'); return p.length > 1 && p.at(-1) !== '' ? [p.slice(0, -1), p.at(-1)] : [[], k]; };
export const pretty = k => { if (!k) return ''; const [m, b] = split(k); return [...m.map(x => MOD_NAME[x] || x), one(b)].join('+'); };
// a short keycap for small buttons, as WoW draws them: S1 for Shift+1, C1 for Ctrl+1
export const short = k => { if (!k) return ''; const [m, b] = split(k); return m.map(x => MOD_SHORT[x] || x).join('') + one(b); };
const MOD_KEYS = new Set(['shift', 'control', 'alt', 'altgraph', 'meta', 'os']);
/** A KeyboardEvent with Ctrl, Alt or Shift held -> "ctrl+alt+shift+<key>" (from the physical key), else null. */
export function chord(ev) {
  if (!ev || typeof ev !== 'object' || !(ev.ctrlKey || ev.altKey || ev.shiftKey) || ev.metaKey) return null;
  let b = norm(ev);
  if (MOD_KEYS.has(b)) return null;
  const c = String(ev.code || ''), m = c.match(/^Digit(\d)$/) || c.match(/^Numpad(\d)$/) || c.match(/^Key([A-Z])$/);
  if (m) b = m[1].toLowerCase();
  return [...MODS.filter(x => ev[x + 'Key']), b].join('+');
}
/** The bare key of an event whose letter Alt may have changed (a Mac's Option + W is a sum sign). */
export const plain = ev => { const m = String(ev?.code || '').match(/^(?:Digit|Numpad|Key)([0-9A-Z])$/); return m && ev.altKey ? m[1].toLowerCase() : norm(ev); };
const isChord = k => split(k)[0].length > 0;
export const actionOf = key => rev.get(key) || null;
export const keysOf = id => (binds[id] || []).filter(Boolean);
export const slots = id => (binds[id] || [null, null]).slice();
export const label = id => short(keysOf(id)[0]) || '\u2013';
export const name = id => ACT[id]?.label || id;
export const held = (id, down) => { const b = binds[id]; return !!b && ((b[0] && down.has(b[0])) || (b[1] && down.has(b[1]))); };
export const isDefault = () => { const d = defaults(); return ACTIONS.every(a => binds[a.id][0] === d[a.id][0] && binds[a.id][1] === d[a.id][1]); };
export const canBind = key => !!key && !RESERVED.has(key) && !RESERVED.has(split(key)[1]);
export const onChange = f => { subs.add(f); return () => subs.delete(f); };

// Bind `key` to slot 0 or 1 of an action. Returns { ok, displaced } where displaced is the action that lost the key.
export function set(id, slot, key) {
  key = norm(key);
  if (!binds[id] || (slot !== 0 && slot !== 1)) return { ok: false, reason: 'unknown action' };
  if (isChord(key) && ['up', 'down', 'left', 'right'].includes(id)) return { ok: false, reason: 'Walking keys are held, so they take a single key without Shift, Ctrl or Alt.' };
  if (!canBind(key)) return { ok: false, reason: key === 'escape' || key === 'enter' || key === '/' ? `${pretty(key === 'escape' ? 'esc' : key)} is kept for the menu and chat.` : 'That key cannot be bound.' };
  let displaced = null;
  for (const a of ACTIONS) { const i = binds[a.id].indexOf(key); if (i >= 0 && !(a.id === id && i === slot)) { binds[a.id][i] = null; if (a.id !== id) displaced = a.id; } }
  binds[id][slot] = key;
  if (!binds[id][0] && binds[id][1]) binds[id] = [binds[id][1], null];
  if (displaced && !binds[displaced][0] && binds[displaced][1]) binds[displaced] = [binds[displaced][1], null];
  changed();
  emit('bind', { action: id, key, displaced });
  return { ok: true, displaced };
}
export function clear(id, slot) { if (!binds[id]) return; binds[id][slot] = null; if (!binds[id][0] && binds[id][1]) binds[id] = [binds[id][1], null]; changed(); emit('bind', { action: id, key: null }); }
export function reset() { binds = defaults(); changed(); emit('bind', { action: null, key: null }); }
// every action with nothing bound (the settings window warns about these)
export const unbound = () => ACTIONS.filter(a => !keysOf(a.id).length).map(a => a.id);
// for tests: the whole table, and whether any key answers to two actions (it never should)
export function report() {
  const seen = new Map(); let dupes = 0;
  for (const a of ACTIONS) for (const k of keysOf(a.id)) { if (seen.has(k)) dupes++; seen.set(k, a.id); }
  return { binds: Object.fromEntries(ACTIONS.map(a => [a.id, keysOf(a.id)])), dupes, unbound: unbound(), isDefault: isDefault() };
}

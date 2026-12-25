// The night crew: stats, skills, items, levels. Everything lives in the current game (save.slot).
import { save, persist } from './main.js';

// Per stat: [at level 1, per level].
export const MEMBERS = {
  dot: { name: 'DOT', cls: 'TAPE OPERATOR', hp: [70, 11], air: [20, 3], atk: [13, 2.4], skills: ['static', 'rewind', 'pause'], desc: 'Works midnight to eight. Has not seen a weekday afternoon since spring.' },
  gil: { name: 'GIL', cls: 'WEATHERMAN', hp: [90, 13], air: [16, 2], atk: [15, 2.6], skills: ['pratfall', 'drizzle', 'sunny'], desc: 'Falls off a ladder every night at 11:20. Nobody asks if he is okay.' },
  ruth: { name: 'RUTH', cls: 'TV CHEF', hp: [100, 14], air: [18, 2], atk: [17, 2.8], skills: ['ladle', 'seconds', 'preheat'], desc: 'Forty years on air. Has never once measured the paprika.' },
};
// kind: hit (one foe), all (every foe), heal, healAll, stun, buff
export const SKILLS = {
  static: { name: 'STATIC', cost: 5, kind: 'all', pow: 0.9, desc: 'Snow on every screen. Hits all foes.' },
  rewind: { name: 'REWIND', cost: 6, kind: 'heal', pow: 0.6, desc: 'Winds one friend back to when it hurt less.' },
  pause: { name: 'PAUSE', cost: 7, kind: 'stun', pow: 0.8, desc: 'Hits, and holds a foe still for a turn.' },
  pratfall: { name: 'PRATFALL', cost: 3, kind: 'hit', pow: 2.5, self: 0.1, desc: 'Falls on a foe. Huge damage. Also hurts Gil.' },
  drizzle: { name: 'DRIZZLE', cost: 5, kind: 'all', pow: 1.0, desc: 'A 100% chance of it. Hits all foes.' },
  sunny: { name: 'SUNNY SPELL', cost: 9, kind: 'healAll', pow: 0.35, desc: 'Clearing by morning. Heals the whole crew.' },
  ladle: { name: 'LADLE', cost: 4, kind: 'hit', pow: 2.1, desc: 'Cast iron. One foe, one regret.' },
  seconds: { name: 'SECONDS', cost: 6, kind: 'heal', pow: 0.9, revive: true, desc: 'You will eat. Heals or revives a friend.' },
  preheat: { name: 'PREHEAT', cost: 6, kind: 'buff', desc: 'Everyone hits harder for three rounds.' },
};
export const ITEMS = {
  coffee: { name: 'COFFEE', price: 12, heal: 60, desc: 'From the pot nobody admits to making. Heals 60.' },
  pie: { name: 'OLD PIE', price: 35, heal: 180, desc: 'Flavor: PIE. Heals 180.' },
  battery: { name: '9V BATTERY', price: 25, air: 15, desc: 'Tastes like Tuesday. Restores 15 AIR.' },
  smelling: { name: 'WHISTLE', price: 40, revive: true, desc: 'Wakes a fallen friend at half HP.' },
  tapeK: { name: 'MASTER: KITCHEN', key: true, desc: 'The last honest hour of The Slow Cooker.' },
  tapeW: { name: 'MASTER: WEATHER', key: true, desc: 'A forecast that was allowed to be wrong.' },
  tapeM: { name: 'MASTER: SHOPPING', key: true, desc: 'Nine hours of television, minus the prices.' },
  rain: { name: 'RAIN REEL', key: true, desc: 'A quiet field recording. Labeled in Gil\'s handwriting.' },
};
export const MAX_LV = 15;
export const expFor = lv => 30 * (lv - 1) + 14 * (lv - 1) * (lv - 1);

export const S = () => save.slot;
export function newSlot() {
  save.slot = { map: 'station', at: [8, 4], face: 'down', members: ['dot'], lv: 1, exp: 0, cash: 20, hp: {}, air: {}, items: { coffee: 2 }, flags: {}, time: 0 };
  healAll(); persist();
}
export const flag = k => S().flags[k];
export function setFlag(k, v = true) { S().flags[k] = v; persist(); }
export function stats(id) {
  const m = MEMBERS[id], lv = S().lv, f = ([a, b]) => Math.round(a + b * (lv - 1));
  // Every tape put on air buys the crew ratings, and the Sponsor a little more of the station.
  const boost = 1 + 0.12 * aired();
  return { hp: f(m.hp), air: f(m.air), atk: Math.round(f(m.atk) * boost) };
}
export const aired = () => ['airK', 'airW', 'airM'].filter(k => S().flags[k] === 'aired').length;
export const tapes = () => ['airK', 'airW', 'airM'].filter(k => S().flags[k]).length;
export const reels = () => S().items.rain || 0;
export function healAll() { for (const id in MEMBERS) { const s = stats(id); S().hp[id] = s.hp; S().air[id] = s.air; } }
export function join(id) { if (!S().members.includes(id)) S().members.push(id); const s = stats(id); S().hp[id] = s.hp; S().air[id] = s.air; persist(); }
export function give(id, n = 1) { S().items[id] = (S().items[id] || 0) + n; persist(); }
export function take(id, n = 1) { S().items[id] -= n; if (S().items[id] <= 0) delete S().items[id]; }
export const usable = () => Object.keys(ITEMS).filter(id => S().items[id] && !ITEMS[id].key);
// Use an item on a member. Returns false if it would do nothing.
export function useItem(id, who) {
  const it = ITEMS[id], st = stats(who), s = S();
  if (it.revive) { if (s.hp[who] > 0) return false; s.hp[who] = Math.round(st.hp / 2); }
  else if (s.hp[who] <= 0) return false;
  else if (it.heal) { if (s.hp[who] >= st.hp) return false; s.hp[who] = Math.min(st.hp, s.hp[who] + it.heal); }
  else if (it.air) { if (s.air[who] >= st.air) return false; s.air[who] = Math.min(st.air, s.air[who] + it.air); }
  take(id); return true;
}
export function gainExp(n) {
  const s = S(), from = s.lv; s.exp += n;
  while (s.lv < MAX_LV && s.exp >= expFor(s.lv + 1)) s.lv++;
  if (s.lv > from) for (const id of s.members) if (s.hp[id] > 0) { const st = stats(id); s.hp[id] = st.hp; s.air[id] = st.air; }
  return s.lv - from;
}

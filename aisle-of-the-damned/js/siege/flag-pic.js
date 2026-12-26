// Aisle of the Damned: flags and keep states as the 2D interface shows them (the siege windows, the world map, the local
// map). The drawing itself is js/siege/art/flag.js; this keeps each finished flag, so a list of keeps costs nothing.
import { drawFlag } from './art/flag.js';
import { DEFAULT_FLAG, PLAYERS_FLAG, MONSTER_FLAG, validFlag } from './data.js';

const made = new Map();
export function flagCanvas(flag, w = 48, h = 32) {
  const f = validFlag(flag) ? flag : DEFAULT_FLAG, key = [f.a, f.b, f.pattern, f.emblem, w, h].join();
  let c = made.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; drawFlag(c.getContext('2d'), w, h, f); if (made.size > 300) made.clear(); made.set(key, c); }
  return c;
}
export const flagUrl = (flag, w = 96, h = 64) => { const c = flagCanvas(flag, w, h); return (c._url ||= c.toDataURL()); };

export const flagOf = k => (k?.owner?.kind === 'syndicate' ? (validFlag(k.owner.flag) ? k.owner.flag : DEFAULT_FLAG) : k?.owner ? PLAYERS_FLAG : MONSTER_FLAG);
export const holderOf = k => (k?.owner?.kind === 'syndicate' ? `${k.owner.name || 'A syndicate'}${k.owner.tag ? ` <${k.owner.tag}>` : ''}` : k?.owner ? 'The players of this server' : 'Monsters');
// 75 -> "1:15", an hour and more -> "1 h 05 min"
export const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m}:${String(s % 60).padStart(2, '0')}`; };
// What goes on at a keep: { kind: 'raid' | 'warning' | 'lock' | 'held' | 'open', until }. until: when that ends, or null.
export function newsOf(k, now = Date.now()) {
  if (!k) return { kind: 'open', until: null };
  if (k.raid && now < k.raid.at) return { kind: 'warning', until: k.raid.at };
  if (k.raid && now < k.raid.until) return { kind: 'raid', until: k.raid.until, strength: k.raid.strength, max: k.raid.max };
  if (now < k.lockUntil) return { kind: 'lock', until: k.lockUntil };
  return { kind: k.owner ? 'held' : 'open', until: null };
}

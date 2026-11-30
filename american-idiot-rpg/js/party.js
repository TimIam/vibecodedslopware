// The party: who is in it, levels, EXP, stats and the item bag. Lives in the save (save.party,
// save.items) so the field menu, battles and the results screen all read the same numbers.
// Party changes are story beats: St. Jimmy joins after his track and leaves at Homecoming,
// Whatsername joins after She's a Rebel and leaves at Letterbomb.
import { save, persist } from './main.js';

export const MEMBERS = {
  jesus: { name: 'JESUS', title: 'of Suburbia', cls: 'SUBURBAN', hp: [60, 9], punk: [9, 2], heart: [6, 1.5], desc: 'Raised on soda pop and daytime TV. Wants out.' },
  jimmy: { name: 'ST. JIMMY', title: 'the Saint', cls: 'FIGMENT?', hp: [80, 7], punk: [16, 2.5], heart: [2, 0.5], desc: 'Patron saint of denial. Showed up out of nowhere.' },
  whatsername: { name: 'WHATSERNAME', title: 'the Rebel', cls: 'REBEL', hp: [70, 8], punk: [11, 2], heart: [10, 2], desc: 'Never told you her name. Carries a heart grenade.' },
};

export const ITEMS = {
  soda: { name: 'SODA POP', icon: 'soda', use: 'battle', heal: 40, desc: 'Flat, warm, restores 40 HP.' },
  cola: { name: 'BIG GULP', icon: 'soda', use: 'battle', heal: 999, desc: 'Restores all HP. The good stuff.' },
  pick: { name: 'LUCKY PICK', icon: 'pick', use: 'key', desc: 'A red guitar pick. Strums a little louder.' },
  liner: { name: 'EYELINER', icon: 'liner', use: 'key', desc: 'Black. Applied badly on purpose.' },
  tie: { name: 'RED TIE', icon: 'tie', use: 'key', desc: 'Clip-on. The only formal thing you own.' },
  ticket: { name: 'BUS TICKET', icon: 'ticket', use: 'key', desc: 'One way. Jingletown to the city.' },
  guitar: { name: 'GUITAR', icon: 'guitar', use: 'key', desc: 'Black, red pickguard, three good strings.' },
  cash: { name: '$23', icon: 'cash', use: 'key', desc: 'Everything in the coffee can.' },
  jacket: { name: 'JACKET', icon: 'jacket', use: 'key', desc: 'Too warm for summer. Wearing it anyway.' },
  grenade: { name: 'HEART GRENADE', icon: 'grenade', use: 'key', desc: 'Whatsername left it with you. Pin still in.' },
  letter: { name: 'LETTER', icon: 'letter', use: 'key', desc: 'Her goodbye. You read it every night.' },
  key: { name: 'HOUSE KEY', icon: 'key', use: 'key', desc: 'Still fits the lock at home.' },
};

// Cumulative EXP needed to reach each level.
export function expFor(lv) { return lv <= 1 ? 0 : Math.round(40 * (lv - 1) + 18 * (lv - 1) * (lv - 1)); }
export const MAX_LV = 20;

export function state() {
  if (!save.party) save.party = { members: ['jesus'], lv: 1, exp: 0, hp: null };
  if (!save.items) save.items = { soda: 2 };
  return save.party;
}
export function members() { return state().members.slice(); }
export function inParty(id) { return state().members.includes(id); }
export function level() { return state().lv; }

// Stats for a member at a level (the whole party shares one level, like a band).
export function stats(id, lv = level()) {
  const m = MEMBERS[id];
  const f = ([b, g]) => Math.round(b + g * (lv - 1));
  return { hp: f(m.hp), punk: f(m.punk), heart: f(m.heart), lv };
}

// Add EXP; returns the lines to show ("JESUS grew to LV 4!").
export function gainExp(n) {
  const s = state(), out = [];
  if (s.lv >= MAX_LV) return out;
  const before = s.lv;
  s.exp += Math.max(0, Math.round(n));
  while (s.lv < MAX_LV && s.exp >= expFor(s.lv + 1)) s.lv++;
  if (s.lv > before) {
    out.push(`LEVEL UP! LV ${before} → LV ${s.lv}`);
    for (const id of s.members) {
      const a = stats(id, before), b = stats(id, s.lv);
      out.push(`${MEMBERS[id].name}  HP+${b.hp - a.hp} PUNK+${b.punk - a.punk}`);
    }
  }
  persist();
  return out;
}

export function join(id) { const s = state(); if (!s.members.includes(id)) { s.members.push(id); persist(); } }
export function leave(id) { const s = state(); s.members = s.members.filter(m => m !== id); persist(); }

export function give(id, n = 1) { state(); save.items[id] = (save.items[id] || 0) + n; persist(); }
export function take(id, n = 1) { state(); save.items[id] = Math.max(0, (save.items[id] || 0) - n); if (!save.items[id]) delete save.items[id]; persist(); }
export function has(id) { state(); return (save.items[id] || 0) > 0; }
export function bag() { state(); return Object.entries(save.items).filter(([, n]) => n > 0); }

// Rank multipliers for EXP from a cleared track.
export const RANK_EXP = { C: 1, B: 1.3, A: 1.6, S: 2 };

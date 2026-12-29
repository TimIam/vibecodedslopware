// The painted pictures behind js/ui-icons.js. They are sculpted and photographed in code by tools/art/ui-icons.mjs
// (assets/ui/<kind>.webp, cells listed in js/ui-atlas.js). Every function here gives an SVG string, or null when there is
// no picture, and then ui-icons.js draws its old glyph instead.
import { ATLAS } from './ui-atlas.js';
import { GEAR_SHEET, gearCell } from './gear-portraits.js';

const SRC = Object.fromEntries(Object.keys(ATLAS).map(k => [k, new URL(`../assets/ui/${k}.webp`, import.meta.url).href]));
const AT = Object.fromEntries(Object.entries(ATLAS).map(([k, a]) => [k, new Map(a.ids.map((id, i) => [id, i]))]));
export const hasPicture = (kind, id) => !!AT[kind]?.has(id);
// one cell of an atlas as a nested <svg>, placed at x y with side s in the icon's 48 units
export function picture(kind, id, x = 0, y = 0, s = 48) {
  const i = AT[kind]?.get(id); if (i === undefined) return null;
  const { cell: c, cols, ids } = ATLAS[kind];
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="${i % cols * c} ${Math.floor(i / cols) * c} ${c} ${c}"><image href="${SRC[kind]}" width="${cols * c}" height="${Math.ceil(ids.length / cols) * c}"/></svg>`;
}
const svg = (cls, body) => `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;

// Quality is told three ways: the tile's colour, the rim (css/game.css, --q) and small diamonds along the foot,
// one for each step above common, so nobody has to tell green from orange.
const STEPS = { uncommon: 1, rare: 2, epic: 3, legendary: 4, masterwork: 5 };
const PIP = { uncommon: '#b8ff9a', rare: '#a8d8ff', epic: '#ecc8ff', legendary: '#ffd08a', masterwork: '#fff3a0' };
export const pips = r => { const n = STEPS[r]; if (!n) return ''; let d = ''; for (let i = 0; i < n; i++) d += `M${24 + (i - (n - 1) / 2) * 6.4} 41.2l2.7 2.9l-2.7 2.9l-2.7-2.9Z`; return `<path class="pip" d="${d}" fill="${PIP[r]}" stroke="#120a06" stroke-width="1.3" stroke-linejoin="round"/>`; };

export function onTile(pal, kind, id, { cls = '', extra = '', fit = 45 } = {}) {
  const p = picture(kind, id, 24 - fit / 2, 24 - fit / 2, fit); if (!p) return null;
  return svg(`ic ${cls}`, `<rect width="48" height="48" fill="url(#bg-${pal})"/><rect width="48" height="48" fill="url(#ic-vig)"/><rect width="48" height="48" fill="url(#ic-pool)"/>${p}${extra}`);
}
export const pairMark = id => { const a = picture('mark', id, 15, 0, 33), b = picture('mark', id, 0, 9, 38); return a && svg('gl', a + b); };      // two of them, one behind the other
export const bareMark = (id, cls = '') => { const p = picture('mark', id, 1, 1, 46); return p && svg(`gl ${cls}`, p); };
export const ability = id => { const p = picture('ability', id); return p && svg('ic', p); };

// ---------------------------------------------------------------- gear: photographs of the models the hero wears and holds
// (js/gear-portraits.js, assets/gear/gear.webp). Null when a piece has no picture: ui-icons.js then draws its glyph.
const gearCut = (it, x, y, s) => {
  const i = gearCell(it), { src, cell: c, cols, rows } = GEAR_SHEET; if (i < 0) return null;
  return `<svg x="${x}" y="${y}" width="${s}" height="${s}" viewBox="${i % cols * c} ${Math.floor(i / cols) * c} ${c} ${c}"><image href="${src}" width="${cols * c}" height="${rows * c}"/></svg>`;
};
export function gear(it, meta = {}) {
  const pal = meta.pal || (it.rarity ? 'q-' + it.rarity : 'q-common'), pick = k => it[k] ?? meta[k];
  const p = gearCut({ ...it, slot: pick('slot'), base: pick('base'), armorType: pick('armorType'), weaponType: pick('weaponType'), level: pick('level') }, 1.5, 1.5, 45);
  return p && svg('ic', `<rect width="48" height="48" fill="url(#bg-${pal})"/><rect width="48" height="48" fill="url(#ic-vig)"/><rect width="48" height="48" fill="url(#ic-pool)"/>${p}${pips(it.rarity)}`);
}
// the shape waiting in an empty equipment slot (css turns .ghost grey)
const EMPTY = { main_hand: 'sword', off_hand: 'shield', ranged: 'bow', instrument: 'lute' };
export const ghostGear = slot => { const base = EMPTY[slot], p = gearCut({ slot, base, armorType: base || /^(neck|ring|trinket)/.test(slot) ? null : 'mail', level: 1 }, 1, 1, 46); return p && svg('gl ghost', p); };

// ---------------------------------------------------------------- which mark stands for which glyph name
const MARK = {
  shield: 'shield', cleaver: 'cleaver', megaphone: 'megaphone', mask: 'mask', crate: 'crate', hourglass: 'hourglass', lute: 'lute', cart: 'cart', eye: 'eye', heart: 'heart', wheat: 'wheat', gem: 'gem', tusks: 'tusks',
  faewing: 'wings', paw: 'paw', feather: 'feather', bug: 'beetle', leaf: 'leaf', blob: 'ooze', flame: 'flame', skull: 'skull', ghost: 'ghost', person: 'person', dragoneye: 'dragoneye', mimic: 'mimic', chest: 'plate', sword: 'sword',
  swords: 'swords', spool: 'spool', hide: 'hide', ring: 'ring', herb: 'herb', pick: 'pick', backpack: 'backpack', helm: 'helm', scroll: 'scroll', anvil: 'anvil', map: 'map', keycap: 'key', receipt: 'receipt', coin: 'coin', lock: 'lock',
  pricetag: 'tag', sign: 'sign', bubble: 'bubble', shelf: 'shelf', fridge: 'fridge', bin: 'bin', rack: 'rack', register: 'register', bolt: 'bolt', box: 'box', boots: 'boots', clock: 'clock', hood: 'hood', door: 'door', bell: 'bell',
  chalice: 'chalice', tome: 'tome', rope: 'chain', uturn: 'uturn', revive: 'revive', fishing: 'fishing', cooking: 'cooking', question: 'question', mushroom: 'shroom', gear: 'gear',
};
export function markFor(name, arg) {
  if (name === 'potion') return arg === 'green' ? 'flask' : 'potion';
  if (name === 'gear' && arg === 'steel') return 'cog';
  if (name === 'mushroom' && arg === 'red') return 'capred';
  return MARK[name];
}
export const CLASS_MARK = { bouncer: 'shield', butcher: 'cleaver', shift_lead: 'megaphone', shoplifter: 'mask', stocker: 'crate', hexer: 'hourglass', auditor: 'eye', mender: 'mend', greeter: 'lute', wrangler: 'cart' };
export const RACE_MARK = { hearthfolk: 'wheat', mosskin: 'capred', brassborn: 'gear', tuskling: 'tusks', glimmerfae: 'wings' };
export const FAMILY_MARK = { vermin: 'vermin', beast: 'paw', bird: 'feather', insect: 'beetle', spider: 'spider', crustacean: 'crab', plant: 'leaf', fungal: 'shroom', ooze: 'ooze', construct: 'cog', elemental: 'flame', undead: 'skull', spirit: 'ghost', fae: 'wings', shrunken: 'shrunken', humanoid: 'clerk', dragonkin: 'dragoneye', mimic: 'mimic' };
export const PROF_MARK = { armorsmith: 'plate', weaponsmith: 'sword', tailor: 'spool', leatherworker: 'hide', alchemist: 'flask', jeweler: 'ring', luthier: 'lute', herbalism: 'herb', mining: 'pick', skinning: 'skinning', salvaging: 'salvage', mycology: 'myco' };
export const FIX_MARK = { fix_shelf: 'shelf', fix_fridge: 'fridge', fix_bin: 'bin', fix_armor_rack: 'rack', fix_checkout: 'register' };
export const MENU_MARK = { property: 'door', bag: 'backpack', char: 'helm', quests: 'quest', map: 'map', craft: 'anvil', help: 'key', settings: 'gear', hire: 'person', ledger: 'receipt', open: 'sign', coin: 'coin', lock: 'lock', pve: 'shield', pvp: 'swords', skull: 'skull', heart: 'heart', scroll: 'scroll', cart: 'cart', pricetag: 'tag' };
export const EMOTE_MARK = { cheap: 'face_cheap', fair: 'face_fair', pricey: 'face_pricey', robbery: 'face_robbery', notill: 'bubble', paid: 'coin' };
export const PET_MARK = { attack: 'swords', follow: 'follow', stay: 'stay', aggressive: 'aggro', defensive: 'shield', passive: 'passive', cart: 'cart', rattle: 'rattle' };
const DRINK = { heal: 'healing_tonic', poison: 'shiv_poison', damage: 'pepper_bomb' }, SIP = { sta: 'vigor_elixir', int: 'focus_draught', resist_cc: 'calm_soda' };
export const drinkId = it => (hasPicture('item', it.id) ? it.id : DRINK[it.effect] || SIP[it.stat] || (/poison/i.test(it.name || '') ? 'shiv_poison' : 'healing_tonic'));

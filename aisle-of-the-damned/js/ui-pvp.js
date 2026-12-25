// One vocabulary for the field bar, class preview and Handbook.
import { CLASSES, hiddenVersion } from './classes.js';
import { abilityIcon, classCrest } from './ui-icons.js';

export function moveIcon(cls, move) {
  if (move.hidden) return abilityIcon(hiddenVersion(CLASSES.shoplifter.abilities.find(a => a.id === move.hidden)), cls);
  if (move.id === 'stealth') return abilityIcon(CLASSES.shoplifter.abilities[1], cls);
  const a = CLASSES[cls].abilities.find(a => move.id === a.id);
  return a ? abilityIcon(a, cls) : classCrest(cls);
}

export const EFFECTS = {
  shield: { label: 'Shield', aura: 'hold_the_line', detail: p => `You take ${p}% less damage` },
  fury: { label: 'Fury', aura: 'frenzy', detail: p => `You deal ${p}% more damage` },
  weaken: { label: 'Weakened', bad: true, aura: 'shrinkflation', detail: p => `Your target deals ${p}% less damage` },
  expose: { label: 'Exposed', bad: true, aura: 'price_gouge', detail: p => `Your target takes ${p}% more damage` },
  wound: { label: 'Wounded', bad: true, aura: 'expired_goods', detail: p => `Your target receives ${p}% less healing` },
  stun: { label: 'Stunned', bad: true, aura: 'called_out', detail: () => 'Stun your target' },
  ward: { label: 'Ward', aura: 'cc_immune', detail: () => 'Ward prevents stuns' },
};
export const cleanses = id => id === 'sanitize' || id === 'store_credit';
export function moveHint(move) {
  const lines = [];
  if (move.damage) lines.push(`${move.damage} damage.`);
  if (move.heal) lines.push(`Restore ${move.heal} HP.`);
  const fx = EFFECTS[move.effect];
  if (fx) lines.push(`${fx.detail(move.power)} for ${move.seconds}s.`);
  if (cleanses(move.id)) lines.push('Removes harmful effects, even while stunned.');
  if (move.id === 'backstab') lines.push('Any angle. Deals 50% more damage against a stunned target. In stealth: Backstab, 24 damage from behind.');
  if (move.id === 'ambush') lines.push('Strike from the rear arc. Reveals you. Out of stealth: Garrote, from any angle. Both share one cooldown.');
  if (move.id === 'sucker_punch') lines.push(move.hidden ? 'Reveals you. Out of stealth: Express Jab, 10 damage and a 1.5s stun from 8 m. Both share one cooldown.'
    : 'In stealth: Sucker Punch, 12 damage and a 2.2s stun within 4 m.');
  if (move.id === 'expired_goods') lines.push(move.hidden ? 'You stay hidden. Out of stealth: Expired Goods, 14 damage from 8 m. Both share one cooldown.'
    : 'In stealth: Sweet Dreams, no damage but a 2.5s sleep within 4 m that does not reveal you.');
  if (move.id === 'stealth') lines.push('Hide from players for 5 seconds and move 20% slower. Your other skills change into their stealth versions. Attacks reveal you, Sweet Dreams does not.');
  return lines.join(' ') || move.note;
}
export function moveStats(move) {
  return (move.range ? `${move.range} m` : 'Self') + (move.cd ? ` · ${move.cd}s cooldown` : ' · Basic');
}

// One vocabulary for the field bar, class preview and Handbook.
import { CLASSES } from './classes.js';
import { abilityIcon, classCrest } from './ui-icons.js';

export function moveIcon(cls, move) {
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
  if (move.id === 'backstab') lines.push('Deals 50% more damage against a stunned target.');
  return lines.join(' ') || move.note;
}
export function moveStats(move) {
  return (move.range ? `${move.range} m` : 'Self') + (move.cd ? ` · ${move.cd}s cooldown` : ' · Basic');
}

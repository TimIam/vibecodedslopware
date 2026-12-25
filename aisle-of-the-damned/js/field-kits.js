// Equal-level field loadouts. Names come from the PvE catalogue, but the
// numbers here are tuned for 100 HP and a 1 s global cooldown. PostgreSQL
// resolves the action from its own copy. Run tools/field-balance.mjs --sql
// to generate rows for a migration, and field-check.mjs to verify parity.
import { CLASSES, hiddenVersion } from './classes.js';

// A shot uses the visible obstacle radius. Walkers additionally need room
// for their body. PostgreSQL checks the same segment at cast time.
export function hasSight(zone, from, to) {
  const dx = to.x - from.x, dz = to.z - from.z;
  const d2 = dx * dx + dz * dz;
  for (const b of zone?.blockers || []) {
    if (b.low) continue;      // water: nothing to hide behind
    const x = b.x - from.x, z = b.z - from.z;
    const t = d2 ? Math.max(0, Math.min(1, (x * dx + z * dz) / d2)) : 0;
    if ((x - t * dx) ** 2 + (z - t * dz) ** 2 < (b.r - .00001) ** 2) return false;
  }
  return true;
}

const basic = (damage, range = 8) => move('basic', damage, range, 0);
// Close the last few metres against ranged opponents. The bonus only applies
// to movement toward the focused enemy, never to retreat or strafing.
export function pursuit(cls, gap, facing) {
  return KITS[cls]?.[0].range === 8 && gap > 5 && facing > .65 ? 1.2 : 0;
}
function move(id, damage, range, cd, effect = null, power = 0, seconds = 0, heal = 0) {
  return { id, damage, range, cd, effect, power, seconds, heal };
}
const heal = (id, amount, cd) => move(id, 0, 0, cd, null, 0, 0, amount);
export const KITS = {
  bouncer: [
    basic(14),
    move('shield_bash', 15, 8, 8, 'stun', 0, 1.5),
    move('not_on_the_list', 11, 12, 8, 'weaken', 20, 3),
    move('hold_the_line', 0, 0, 10, 'shield', 50, 3.5),
  ],
  butcher: [
    basic(14),
    move('prime_cut', 24, 8, 6),
    move('tenderize', 10, 8, 8, 'expose', 15, 4),
    move('overtime_frenzy', 0, 0, 10, 'fury', 25, 5),
  ],
  shift_lead: [
    basic(14),
    move('lead_by_example', 21, 8, 5),
    move('chant_pep_talk', 0, 0, 10, 'fury', 25, 5.5),
    heal('pep_rally', 21, 9),
  ],
  shoplifter: [
    basic(13),
    move('backstab', 16, 8, 6),
    move('sucker_punch', 10, 8, 8, 'stun', 0, 1.5),
    move('expired_goods', 14, 8, 7, 'wound', 45, 5),
  ],
  stocker: [
    basic(12, 10),
    move('case_throw', 20, 12, 5),
    move('pallet_drop', 23, 11, 7),
    move('restock', 0, 0, 10, 'fury', 30, 5),
  ],
  hexer: [
    basic(12, 10),
    move('final_notice', 25, 12, 7),
    move('shrinkflation', 13, 11, 8, 'weaken', 20, 3),
    move('price_gouge', 13, 11, 8, 'expose', 15, 4),
  ],
  auditor: [
    basic(13, 10),
    move('itemized_bill', 22, 12, 6),
    move('objection', 12, 11, 8, 'stun', 0, 1.3),
    move('glazed_over', 0, 11, 12, 'stun', 0, 2.2),
  ],
  mender: [
    basic(15, 10),
    heal('quick_bite', 16, 9),
    heal('snack_break', 21, 14),
    move('sanitize', 0, 0, 9, 'ward', 0, 4, 13),
  ],
  greeter: [
    basic(15, 10),
    heal('have_a_nice_day', 20, 10),
    move('hold_music', 0, 11, 9, 'stun', 0, 2),
    move('store_credit', 0, 0, 13, 'ward', 0, 5, 16),
  ],
  wrangler: [
    basic(12, 10),
    move('sic_em', 20, 11, 8, 'stun', 0, 1.4),
    move('buddy_system', 0, 0, 10, 'shield', 45, 4),
    move('cart_frenzy', 0, 0, 10, 'fury', 35, 5.5),
  ],
};

function summary({ id, damage, effect, power, seconds, heal }) {
  const parts = [];
  if (damage) parts.push(id === 'backstab' ? damage + ' / ' + Math.round(damage * 1.5) + ' stunned' : String(damage) + (effect ? '' : ' damage'));
  if (heal) parts.push('+' + heal + ' HP');
  if (effect) {
    const desc = {
      shield: 'Block ' + power + '%', expose: 'Expose ' + power + '%', fury: '+' + power + '% dmg',
      weaken: 'Weaken ' + power + '%', stun: 'Stun', wound: '−' + power + '% heal', ward: 'Cleanse',
    };
    parts.push(desc[effect] + ' ' + seconds + 's');
  }
  return parts.join(' · ');
}
for (const [cls, moves] of Object.entries(KITS)) {
  const c = CLASSES[cls];
  for (const m of moves) {
    const a = m.id === 'basic' ? c.basic : c.abilities.find(a => a.id === m.id);
    m.title = a.name;
    if (a.look) m.look = a.look;
    m.note = summary(m);
  }
}

// Keep the Shoplifter's strike and cloak on the same keys before and during PvP.
// Every move but Stealth itself has two versions, as in PvE: same key, same id, same cooldown. The server picks the
// version from its own record of who is hidden. `action` names the hidden one in its rows and in the fight's events.
// quiet: does not reveal you.
export const AMBUSH = { id: 'ambush', title: 'Backstab', hidden: 'backstab', cd: 6, range: 3, damage: 24, note: '24 · Behind' };
export const STEALTH = { id: 'stealth', title: 'Stealth', cd: 20, range: 0, note: 'Hide for 5s' };
export const SNEAK = [
  { ...move('sucker_punch', 12, 4, 8, 'stun', 0, 2.2), action: 'sucker_punch_hidden' },
  { ...move('expired_goods', 8, 4, 7, 'wound', 45, 6), action: 'expired_goods_hidden', quiet: true },
];
for (const m of SNEAK) {
  const a = hiddenVersion(CLASSES.shoplifter.abilities.find(a => a.id === m.id));
  Object.assign(m, { hidden: m.id, title: a.name, note: summary(m) }, a.look && { look: a.look });
}
/** The hidden PvP move behind a skill id: null for a skill that has none in the field kit. */
export const sneakMove = id => id === 'backstab' ? AMBUSH : SNEAK.find(m => m.id === id) || null;
/** A move by the name the server's events use. */
export const moveOf = (cls, action) => action === 'ambush' ? AMBUSH : KITS[cls]?.find(m => m.id === action) || SNEAK.find(m => m.action === action);
export function fieldBar(cls, hidden = false) {
  if (cls !== 'shoplifter') return KITS[cls];
  const [basic, garrote, stun, poison] = KITS.shoplifter;
  return hidden ? [AMBUSH, STEALTH, ...SNEAK, basic] : [garrote, STEALTH, stun, poison, basic];
}

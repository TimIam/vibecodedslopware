// Aisle of the Damned VFX: the look of every ability, basic attack, aura and crowd-control kind.
// Pure data: js/vfx.js reads a style's `k` (which effect routine to play) and its colours and sprites.
// An ability with no entry gets a style derived from its combat data (derive() below), so a new skill in
// classes.js or a new monster ability in world.js always shows something sensible.
import { SP } from './vfx-atlas.js';
import { STATUS_SPEED } from './projectiles.js';

export const COL = {
  white: 0xffffff, gold: 0xffd24a, amber: 0xffa530, red: 0xff4030, blood: 0xe02038, pink: 0xff7ad0, purple: 0xb060ff, violet: 0x8a50f0,
  shadow: 0x5a3090, blue: 0x58a8ff, ice: 0x9fe4ff, cyan: 0x5ff0ee, teal: 0x30d8a8, green: 0x6cf07a, heal: 0x7dffa0, poison: 0x8fe03a,
  wood: 0xb8824a, dust: 0xcdbb98, honey: 0xf2a628, paper: 0xfff8e8, smoke: 0x4a4656, fire: 0xff7a1a, steel: 0xdfe8f5,
};
const C = COL;

// k: slash | stab | claw | blunt | spin | dash | leap | pull | proj | laser | tether | mark | implode | spikes | mez | stamp | mat |
//    aoeT | drop | taunt | guard | buff | chant | song | healcast | healwave | cleanse | smoke | petcmd | petbuff | vine | roar |
//    stomp | iceburst | spore | drain | none
export const ABILITY = {
  // ---- Bouncer
  shield_bash: { k: 'blunt', c: C.gold, c2: C.white, big: 1.35, shake: 0.28 },
  velvet_rope: { k: 'tether', c: 0xe0243e, cell: SP.rope, w: 0.2 },
  not_on_the_list: { k: 'taunt', c: 0xff3828 },
  escort_out: { k: 'guard', c: 0x6ab8ff },
  bum_rush: { k: 'dash', c: 0xffe2a0, shake: 0.22 },
  hold_the_line: { k: 'buff', c: C.gold, icon: SP.shield, dome: 1 },
  // ---- Butcher
  prime_cut: { k: 'slash', c: 0xff4a3a, big: 1.5, blood: 1, shake: 0.2 },
  hamstring_hook: { k: 'slash', c: 0xff8a66, big: 1.05, low: 1 },
  tenderize: { k: 'blunt', c: 0xff9a70, c2: 0xffe0d0, big: 1.1, blood: 1 },
  grind: { k: 'spin', c: 0xff4838, r: 5, shake: 0.2 },
  rush_the_counter: { k: 'dash', c: 0xff6a50, shake: 0.22 },
  overtime_frenzy: { k: 'buff', c: 0xff3a20, icon: SP.flame, rage: 1 },
  // ---- Shift Lead
  lead_by_example: { k: 'slash', c: 0xffd84a, big: 1.35, shake: 0.15 },
  write_up: { k: 'blunt', c: 0xff86b4, c2: C.paper, paper: 1 },
  chant_pep_talk: { k: 'chant', c: 0xffb030, icon: SP.horn },
  pep_rally: { k: 'healcast', c: 0xffe060 },
  chant_safety_first: { k: 'chant', c: 0xff8a20, icon: SP.shield },
  mandatory_meeting: { k: 'pull', c: 0xffd060 },
  // ---- Shoplifter
  backstab: { k: 'stab', c: 0xb070ff, c2: 0xf0e8ff, big: 1.45, shake: 0.16 },
  five_finger_discount: { k: 'smoke', c: C.smoke },
  sucker_punch: { k: 'blunt', c: 0xfff06a, c2: C.white, big: 1.25, shake: 0.2 },
  expired_goods: { k: 'slash', c: C.poison, goo: 1 },
  dodge_the_clerk: { k: 'buff', c: 0x60f0ff, icon: SP.chevron },
  lost_in_the_crowd: { k: 'smoke', c: C.smoke, big: 1.7 },
  // the stealth and the open versions that are skills of their own (classes.js `look`). snd: [cue, gain, rate], one or more
  express_jab: { k: 'blunt', c: 0xff5a4a, c2: C.white, big: 1, shake: 0.08, snd: [['swing_light', 0.9, 1.15], ['beep', 0.55, 1.1]] },
  sweet_dreams: { k: 'blunt', c: 0xf4d8ff, c2: C.white, big: 0.8, snd: [['swing_light', 0.5, 0.8], ['hit_blunt', 0.4, 0.75]] },
  just_looking: { k: 'buff', c: 0xb8a0ff, icon: SP.chevron, snd: [['stealth', 0.4, 1.35], ['buff_speed', 0.4, 0.8]] },
  cut_in_line: { k: 'smoke', c: C.smoke, snd: [['dash', 0.5, 1.25], ['stealth', 0.5, 1.15]] },
  // ---- Stocker
  case_throw: { k: 'proj', head: SP.crate, c: 0xc89058, glow: 0, size: 0.8, spin: 9, arc: 1.3, speed: 26, imp: 'wood', trail: 0xe0d0b0, shake: 0.15 },
  wet_floor: { k: 'proj', head: SP.sign, c: 0xffd820, glow: 0, size: 0.75, spin: 7, arc: 1.6, speed: STATUS_SPEED.wet_floor, imp: 'splash', c2: 0x7ac8ff, trail: 0xffe890 },
  back_stock: { k: 'leap', c: C.dust },
  crate_turret: { k: 'none', c: C.wood },
  pallet_drop: { k: 'drop', c: C.wood, r: 4 },
  restock: { k: 'buff', c: 0xb8f060, icon: SP.arrow },
  // ---- Hexer
  final_notice: { k: 'proj', head: SP.paper, c: 0xff7a60, glow: 0xff3020, size: 0.72, spin: 10, speed: 24, imp: 'magic', trail: 0xff5030, big: 1.4, shake: 0.2 },
  late_fee: { k: 'mark', c: 0xc060ff, icon: SP.stamp },
  shrinkflation: { k: 'implode', c: 0x9a50f0 },
  fine_print: { k: 'proj', head: SP.dot, ha: 1, c: 0xa050f0, glow: 0x6a20c0, size: 0.5, speed: 36, imp: 'magic', trail: 0x7a30d0 },
  return_policy: { k: 'leap', c: 0xb060ff, magic: 1 },
  price_gouge: { k: 'spikes', c: 0xffc030, c2: 0xb050ff },
  // ---- Auditor
  itemized_bill: { k: 'proj', head: SP.paper, c: 0xe8f8ff, glow: 0x50b8ff, size: 0.7, spin: 12, speed: 26, imp: 'paper', trail: 0x80d8ff, big: 1.3, shake: 0.18 },
  glazed_over: { k: 'mez', c: 0xff80e0 },
  compound_interest: { k: 'mark', c: 0x30d8a0, icon: SP.pct },
  objection: { k: 'stamp', c: 0xff3030 },
  paper_trail: { k: 'leap', c: C.paper, paper: 1, r: 5 },
  quarterly_review: { k: 'aoeT', c: 0xd070ff, r: 6 },
  // ---- Mender
  snack_break: { k: 'healcast', c: 0x80ff90 },
  sticky_floor: { k: 'proj', head: SP.goo, c: C.honey, glow: 0, size: 0.62, arc: 2.2, speed: STATUS_SPEED.sticky_floor, imp: 'goo', trail: 0xf0b840 },
  quick_bite: { k: 'healcast', c: 0xa8ffb4 },
  slow_cooker: { k: 'healcast', c: 0xffc070 },
  second_shift: { k: 'none', c: 0xfff0b0 }, welcome_back: { k: 'none', c: 0xfff0b0 },
  sanitize: { k: 'cleanse', c: 0x70f0ff },
  family_pack: { k: 'healwave', c: 0x80ff90, r: 20 },
  // ---- Greeter
  have_a_nice_day: { k: 'healcast', c: 0xffe860, icon: SP.smile },
  song_free_samples: { k: 'song', c: 0x80ff80 },
  welcome_mat: { k: 'mat', c: 0xd06a38 },
  song_express_lane: { k: 'song', c: 0x60e8ff },
  hold_music: { k: 'proj', head: SP.note, c: 0x78b0ff, glow: 0x4080ff, size: 0.62, speed: STATUS_SPEED.hold_music, wob: 1, imp: 'mez', trail: 0x90c0ff, notes: 1 },
  store_credit: { k: 'cleanse', c: C.gold, coin: 1 },
  // ---- Wrangler
  call_the_cart: { k: 'none', c: 0xffb040 },
  lasso: { k: 'tether', c: 0xdcb478, cell: SP.rope, w: 0.14, loop: 1 },
  oil_the_wheels: { k: 'healcast', c: 0xffc040 },
  sic_em: { k: 'petcmd', c: 0xff5030 },
  buddy_system: { k: 'buff', c: 0xffb040, icon: SP.heart },
  cart_frenzy: { k: 'petbuff', c: 0xff4020 },
  // ---- monsters (world.js ABILITIES)
  frostbolt: { k: 'proj', head: SP.flake, ha: 1, c: 0xc8f2ff, glow: 0x60b8ff, size: 0.62, spin: 8, speed: STATUS_SPEED.frostbolt, imp: 'ice', trail: 0x90d8ff },
  firebolt: { k: 'proj', head: SP.flame, ha: 1, c: 0xffb040, glow: 0xff5010, size: 0.75, speed: 24, imp: 'fire', trail: 0xff7020 },
  shadow_bolt: { k: 'proj', head: SP.dot, ha: 1, c: 0xb070ff, glow: 0x6020c0, size: 0.6, speed: 24, imp: 'magic', trail: 0x7a30d8 },
  poison_spit: { k: 'proj', head: SP.goo, c: C.poison, glow: 0, size: 0.5, arc: 1.2, speed: 22, imp: 'goo', trail: 0x9ae04a },
  slow_spit: { k: 'proj', head: SP.goo, c: 0xd8d048, glow: 0, size: 0.5, arc: 1.2, speed: STATUS_SPEED.slow_spit, imp: 'goo', trail: 0xe0d860 },
  web: { k: 'proj', head: SP.web, c: 0xf4f4f4, glow: 0, size: 0.85, spin: 5, arc: 1.4, speed: STATUS_SPEED.web, imp: 'web', trail: 0xffffff },
  net_throw: { k: 'proj', head: SP.web, c: 0xe8dcc0, glow: 0, size: 0.9, spin: 5, arc: 1.6, speed: STATUS_SPEED.net_throw, imp: 'web', trail: 0xf0e8d0 },
  chain_drag: { k: 'tether', c: 0xb8c0d0, cell: SP.chain, w: 0.22 },
  root_vine: { k: 'vine', c: 0x68c850 },
  fear_caw: { k: 'roar', c: 0x9060e0, r: 5, cone: 1 },
  roar: { k: 'roar', c: 0xa050e0, r: 10, shake: 0.35 },
  screech: { k: 'roar', c: 0xf0f0ff, r: 6 },
  lullaby: { k: 'proj', head: SP.note, c: 0xffa0e0, glow: 0xe060c0, size: 0.6, speed: STATUS_SPEED.lullaby, wob: 1, imp: 'mez', trail: 0xffb8e8, notes: 1 },
  count_off: { k: 'mez', c: 0xb8b8c8 },
  stomp: { k: 'stomp', c: C.dust, r: 6, shake: 0.5 },
  swoop: { k: 'dash', c: 0xffe8d0 }, gore: { k: 'dash', c: 0xffd0b0, shake: 0.25 },
  headbutt: { k: 'blunt', c: 0xfff0a0, c2: C.white, big: 1.1, shake: 0.2 },
  freeze: { k: 'iceburst', c: 0xa0e8ff },
  sting: { k: 'stab', c: C.poison, c2: 0xe8ffd0, big: 0.8 },
  gnaw: { k: 'claw', c: 0xff5040 },
  spore_puff: { k: 'spore', c: 0xc8d850 }, spore_cloud: { k: 'spore', c: 0xc8d850, r: 5 },
  heal_other: { k: 'healcast', c: 0x80ff90 },
  howl: { k: 'roar', c: 0xff5030, r: 8, buff: 1 },
  harden: { k: 'buff', c: 0xb8c0d0, icon: SP.shield },
  drain: { k: 'drain', c: 0x9a48e0 },
  markdown: { k: 'mark', c: 0xff6a40, icon: SP.tag },
  shrink: { k: 'implode', c: 0x9a50f0 },
  pickpocket: { k: 'slash', c: C.gold, coin: 1 },
  swat: { k: 'blunt', c: 0xffe0b0, c2: C.white, big: 1.6, shake: 0.5 },
};

// Basic attacks by class (range decides melee or thrown; combat.js basic names in the comments).
export const BASIC = {
  bouncer: { k: 'blunt', c: 0xfff0c0, c2: C.white, big: 0.7 },                      // Knuckle Jab
  butcher: { k: 'slash', c: 0xff8f76, big: 1.1 },                                   // Cleaver Swing
  shift_lead: { k: 'blunt', c: 0xffe890, c2: C.paper, big: 0.7 },                   // Clipboard Smack
  shoplifter: { k: 'stab', c: 0x9ad8ff, c2: C.white, big: 0.8 },                    // Box Cutters
  stocker: { k: 'proj', head: SP.can, c: 0xd4dce6, glow: 0, size: 0.44, spin: 14, arc: 0.8, speed: 30, imp: 'tin', trail: 0xe8eef4 },      // Can Toss
  hexer: { k: 'proj', head: SP.tag, c: 0xd090ff, glow: 0x8030e0, size: 0.5, spin: 10, speed: 30, imp: 'magic', trail: 0x9a48e8, big: 0.7 },  // Coupon Bolt
  auditor: { k: 'proj', head: SP.streak, ha: 1, dart: 1, c: 0xff5050, glow: 0xff2020, size: 0.5, speed: 44, imp: 'spark', trail: 0xff3838 }, // Red Pen
  mender: { k: 'proj', head: SP.crate, c: 0x78c4f4, glow: 0, size: 0.42, spin: 10, arc: 1, speed: 26, imp: 'tin', trail: 0xb0dcf8 },        // Lunchbox Toss
  greeter: { k: 'proj', head: SP.tag, c: 0xffffff, glow: 0xffe080, size: 0.4, spin: 16, speed: 32, imp: 'spark', trail: 0xfff0b0 },         // Name Tag Flick
  wrangler: { k: 'laser', c: 0xff3030 },                                            // Price Scanner
};
export const PET_TURRET = { k: 'proj', head: SP.can, c: 0xd4dce6, glow: 0, size: 0.4, spin: 16, arc: 0.6, speed: 32, imp: 'tin', trail: 0xe8eef4 };
export const PET_MELEE = { k: 'blunt', c: 0xffd890, c2: C.white, big: 0.8 };
export const MON_MELEE = { k: 'claw', c: 0xff6a50 };
export const MON_RANGED = { k: 'proj', head: SP.dot, ha: 1, c: 0xc080ff, glow: 0x7030d0, size: 0.5, speed: 24, imp: 'magic', trail: 0x8a40e0, big: 0.8 };

// Auras that show on the fighter while they last. k: shield | guard | rage | evade | up | chant | song | bubble | mark | link | dot
export const AURA = {
  hold_the_line: { k: 'shield', c: C.gold }, harden: { k: 'shield', c: 0xb8c0d0 },
  guarded: { k: 'guard', c: 0x6ab8ff },
  frenzy: { k: 'rage', c: 0xff3a20 }, cart_frenzy: { k: 'rage', c: 0xff4020 }, enrage: { k: 'rage', c: 0xff2a18 }, hard_enrage: { k: 'rage', c: 0xff1010, big: 1 }, howl: { k: 'rage', c: 0xff5030 },
  evasion: { k: 'evade', c: 0x60f0ff }, evade: { k: 'evade', c: 0xb0b0b8 },
  restock: { k: 'up', c: 0xb8f060 },
  slow_cooker: { k: 'stew', c: 0xffc070 },
  chant_pep: { k: 'chant', c: 0xffb030 }, chant_safety: { k: 'chant', c: 0xff8a20 },
  song_regen: { k: 'song', c: 0x80ff80 }, song_speed: { k: 'song', c: 0x60e8ff },
  cc_immune: { k: 'bubble', c: 0xf4fbff }, store_credit: { k: 'bubble', c: C.gold },
  called_out: { k: 'mark', c: 0xff3828, icon: SP.bang }, shrinkflation: { k: 'mark', c: 0xb070ff, icon: SP.arrow, down: 1 }, price_gouge: { k: 'mark', c: 0xffc030, icon: SP.tag },
  buddy_system: { k: 'link', c: 0xffb040 },
  just_looking: { k: 'up', c: 0xb8a0ff },
  expired_goods: { k: 'dot', c: C.poison }, tenderize: { k: 'dot', c: C.blood }, gnaw: { k: 'dot', c: C.blood },
  late_fee: { k: 'dot', c: 0xc060ff, cell: SP.coin }, compound_interest: { k: 'dot', c: 0x30d8a0, cell: SP.pct },
  sting: { k: 'dot', c: C.poison }, poison_spit: { k: 'dot', c: C.poison }, spore_puff: { k: 'dot', c: 0xc8d850 }, drain: { k: 'dot', c: 0x9a48e0 },
};

export const CC = {
  stun: { c: 0xffe14a, label: 'STUNNED' }, root: { c: 0x74d455, label: 'ROOTED' }, snare: { c: 0x9fe4ff, label: 'SLOWED' },
  mez: { c: 0xf08cff, label: 'MESMERIZED' }, sleep: { c: 0xd8c0ff, label: 'ASLEEP' }, silence: { c: 0xd0d6e2, label: 'SILENCED' }, fear: { c: 0xb58cff, label: 'FEARED' },
};

const CC_PROJ = { root: 0x74d455, snare: 0x9fe4ff, mez: 0xf08cff, stun: 0xffe14a, fear: 0x9060e0, silence: 0xd0d6e2 };
const derived = new Map();
// A style from combat data alone, for abilities without an entry above.
export function derive(ab) {
  if (!ab) return NONE;
  let st = derived.get(ab.id);
  if (st) return st;
  const magic = ab.school === 'magic', far = (ab.range || 3) > 6;
  if (ab.dash) st = { k: 'dash', c: 0xffe8d0 };
  else if (ab.leapBack) st = { k: 'leap', c: C.dust };
  else if (ab.stealth) st = { k: 'smoke', c: C.smoke };
  else if (ab.summon || ab.resurrect) st = { k: 'none', c: C.gold };
  else if (ab.heal) st = { k: ab.radius ? 'healwave' : 'healcast', c: C.heal, r: ab.radius };
  else if (ab.target === 'self' && ab.radius && (ab.damage || ab.cc)) st = ab.cc ? { k: 'roar', c: CC_PROJ[ab.cc.kind] || C.purple, r: ab.radius } : { k: 'stomp', c: C.dust, r: ab.radius, shake: 0.3 };
  else if (ab.buff) { const m = ab.buff.mods || {}; st = { k: 'buff', c: m.damageDealt > 1 ? 0xff5030 : m.damageTaken < 1 ? 0xb8c8e0 : m.speed > 1 ? C.cyan : C.gold, icon: m.damageTaken < 1 ? SP.shield : SP.arrow, rage: m.damageDealt > 1 ? 1 : 0 }; }
  else if (ab.target === 'enemy' && far) { const c = ab.cc ? CC_PROJ[ab.cc.kind] : magic ? 0xb070ff : 0xd8dce4; st = { k: 'proj', head: SP.dot, ha: 1, c, glow: c, size: 0.5, speed: 26, imp: ab.cc?.kind === 'snare' ? 'ice' : magic || ab.cc ? 'magic' : 'spark', trail: c }; }
  else if (ab.target === 'enemy') st = ab.cc?.kind === 'stun' ? { k: 'blunt', c: 0xfff0a0, c2: C.white, big: 1.1 } : { k: 'slash', c: magic ? 0xc090ff : 0xf0f4ff };
  else st = NONE;
  derived.set(ab.id, st);
  return st;
}
export const NONE = { k: 'none', c: C.white };

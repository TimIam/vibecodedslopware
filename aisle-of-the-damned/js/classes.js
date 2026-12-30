// Aisle of the Damned: the ten classes and the crowd-control rules.
// Plain data, no DOM. Works in the browser and in node (ES module).
// combat.js reads it; tools/duel-sim.mjs tunes it; docs/CLASSES.md explains it.
// Armor, primary stats and weapon slots follow docs/SHARED-IDS.md exactly.
//
// Ability fields (all optional except id/name/type/target/unlock):
//   unlock    character level (1-25) the skill is learned at
//   type      'attack' | 'spell' | 'heal' | 'cc' | 'buff' | 'utility' | 'summon' | 'stealth'
//   target    'enemy' | 'self' | 'ally' (self or friend) | 'pet' | 'deadAlly'
//   range     meters (0 = self). minRange. radius: area around the target (self for self-target)
//   cast      seconds of cast time (0 = instant). Moving cancels a cast.
//   cooldown  seconds. cost: resource spent. gcd: false for off-global-cooldown skills.
//   damage, school ('physical' | 'magic'), heal
//   dot  { damage, duration, interval }
//   cc   { kind: 'stun'|'root'|'mez'|'snare'|'silence', duration (PvP base), slow (snares) }
//   buff / debuff  { key, duration, mods, group, radius }   (mods: see combat.js modsOf)
//   interrupt  cancels the target's cast and locks out cast-time skills for COMBAT.lockout s
//   dash  closes to melee with the target. leapBack: meters jumped away from the enemy
//   trail { radius, cc }  CC applied to enemies near the start point of a leap
//   pull  drags the target to the caster (fails on rooted or CC-immune targets)
//   cleanse { kinds, dots }  ccImmune: seconds of CC immunity granted after the cleanse
//   stealth / vanish / requires ('stealth' | 'outOfCombat' | 'pet' | 'noPet')
//   requiresSlot  gear slot that must be filled (the Greeter's songs need an instrument)
//   bonusVsCC  damage multiplier when the target is stunned or mezzed
//   summon { pet stats, petSkills }   petCommand { dash, damage, cc }   resurrect { hpPct }
//   usableWhileCC  can be used while stunned/mezzed/silenced (escapes)
//   look  the effect, animation and sound this version plays (default: the id)
//   stealthed { ... }  what the skill turns into while its user is hidden: the fields that differ. Same id, key and
//          cooldown slot; each version sets its own cooldown. Read it through versionFor(), never directly.
//   quiet  using it does not break stealth. oncePerStealth: one use each time you hide
//   slip   meters behind the target the user ends up (fails when rooted). The game checks the way is clear
//   spell  blocked by silence and interrupt lockout (default: true when cast > 0 or school magic)

export const MAX_LEVEL = 25;

// The two versions of a skill. hiddenVersion: what it is in stealth (the same skill when it has only one version);
// each hidden version keeps the open one as `open`. The objects are made once, so they can be compared with ===.
const HIDDEN = new WeakMap();
export function hiddenVersion(ab) {
  if (!ab?.stealthed) return ab;
  let v = HIDDEN.get(ab);
  if (!v) HIDDEN.set(ab, v = { ...ab, ...ab.stealthed, requires: 'stealth', stealthed: undefined, open: ab });
  return v;
}
export const versionFor = (f, ab) => f?.stealthed ? hiddenVersion(ab) : ab;
/** One line on what the same key does on the other side of stealth ('' for a skill with one version). */
export function otherVersion(ab) {
  const o = ab?.open || (ab?.stealthed && hiddenVersion(ab));
  return o ? `${ab.open ? 'Out of' : 'In'} stealth: ${o.name}. ${o.description} Shared cooldown.` : '';
}

export const RESOURCES = {
  mana:    { label: 'Mana',    note: 'Regenerates steadily. Casters, healers, pet handlers.' },
  stamina: { label: 'Stamina', note: 'Fast regen, small pool. Fighters and hybrids.' },
  energy:  { label: 'Energy',  note: 'Very fast regen, 100 pool. Shoplifter.' },
  rage:    { label: 'Rage',    note: 'Starts empty. Built by dealing and taking damage. Butcher.' },
};

// Physical mitigation by armor type (ids from SHARED-IDS: cloth, leather, mail, plate).
export const ARMOR = {
  cloth:   { physical: 0.05 },
  leather: { physical: 0.15 },
  mail:    { physical: 0.24 },
  plate:   { physical: 0.32 },
};

// Crowd-control rules (SHARED-IDS "Crowd control").
//  - Base durations are the PvP durations. Against monsters CC lasts pveMultiplier times as long.
//  - Diminishing returns per category per target: full, 1/2, 1/4, then immune. The counter
//    resets drReset seconds after the LAST application, so after the 1/4 application the
//    target is immune to that category until 15 s have passed since it landed.
//    Example: a 10 s mez in PvP, then 5 s, then 2.5 s, then immune.
//  - Mez breaks on any damage. Root breaks once it has soaked rootBreakFraction of max HP, fear once it has
//    soaked fearBreakFraction. Stun, snare and silence never break early. Stun, mez and fear cancel the cast.
//  - Fear is its own DR category: the target can't act and runs straight away from whoever feared it.
export const CC_RULES = {
  kinds: ['stun', 'mez', 'root', 'snare', 'silence', 'fear'],
  drSteps: [1, 0.5, 0.25, 0],
  drReset: 15,
  drImmune: 15,
  pveMultiplier: 2.5,
  mezBreaksOnDamage: true,
  rootBreakFraction: 0.08,
  fearBreakFraction: 0.12,
  breaksOnDamage: { mez: true, root: true, fear: true, stun: false, snare: false, silence: false },
};

export const COMBAT = {
  gcd: 1.0,
  critChance: 0.08,
  critMult: 1.5,
  variance: 0.12,           // +- on every hit and heal
  hitInterruptChance: 0.35, // a direct MELEE hit (within meleeRange) can interrupt a cast in progress
  meleeRange: 5,
  lockout: 3,               // seconds of cast lockout after an interrupt skill lands
  stealthDetect: 2.2,       // enemies see a stealthed fighter inside this range
  stealthSpeed: 0.8,        // of the normal pace, before any other bonus
  outOfCombat: 5,           // seconds without damage to count as out of combat
  rageFromDealt: 0.22,
  rageFromTaken: 0.12,
  rageDecay: 3,
  healDelay: 6,
  healRate: 0.04,
};

// An extra field action, outside the six class slots used in duels and groups.
export const SOLO_CHIME = {
  id: 'door_chime', name: 'Door Chime', unlock: 1, type: 'attack', target: 'enemy',
  range: 18, cooldown: 4, cost: 38, damage: 62, school: 'magic',
  description: 'Strike one monster with a burst of sound from up to 18 m away. Available while adventuring alone in the field.',
};

// The healers' resurrections: outside the six class slots, on a key of their own (js/ui-keys.js skill8) and at the far end of
// the action bar, from the level they are learned at. No cooldown: the cast and the mana are the price. js/raise.js has them
// work out in the world.
const raise = (id, name) => ({
  id, name, unlock: 10, type: 'utility', target: 'deadAlly', range: 15, cast: 6, cooldown: 0, cost: 180,
  resurrect: { hpPct: 0.35 }, look: 'second_shift', icon: 'second_shift', key: 'skill8',
  description: 'Bring a fallen player back to life at 35% HP (6 s cast). Stand by them, their ghost or their body.',
});
export const RAISES = { mender: raise('second_shift', 'Second Shift'), greeter: raise('welcome_back', 'Welcome Back') };

// --------------------------------------------------------------------------------------
// The ten classes. Numbers are level-25 values; combat.js scales HP and damage down for
// lower levels and only grants skills whose unlock level has been reached.
// --------------------------------------------------------------------------------------

export const CLASSES = {
  bouncer: {
    id: 'bouncer', name: 'Bouncer', roles: ['tank', 'melee'], armor: 'plate',
    stats: ['str', 'sta'], weapons: { main_hand: '1h', off_hand: 'shield' },
    hp: 1800, resist: 0.12, speed: 6.1,
    resource: { type: 'stamina', max: 100, regen: 7 },
    fantasy: 'The velvet rope made flesh. Holds the door, guards the cashier, and decides who is on the list.',
    basic: { name: 'Knuckle Jab', damage: 48, range: 2.8, interval: 2.0, school: 'physical' },
    abilities: [
      { id: 'shield_bash', name: 'Shield Bash', unlock: 1, type: 'attack', target: 'enemy', range: 3, cooldown: 14, cost: 30,
        damage: 70, school: 'physical', cc: { kind: 'stun', duration: 2.5 }, interrupt: true,
        description: 'Slam the tower shield into the target: damage, a 2.5 s stun, and it interrupts casting.' },
      { id: 'velvet_rope', name: 'Velvet Rope', unlock: 3, type: 'cc', target: 'enemy', range: 14, cooldown: 12, cost: 24,
        damage: 20, school: 'physical', cc: { kind: 'snare', duration: 7, slow: 0.45 },
        description: 'Whip the rope around their legs. SNARE: 45% slower for 7 s.' },
      { id: 'not_on_the_list', name: "You're Not On The List", unlock: 6, type: 'utility', target: 'enemy', range: 15, cooldown: 8, cost: 12,
        debuff: { key: 'called_out', duration: 6, mods: { damageVsOthers: 0.75 } }, taunt: true,
        description: 'Taunt. Monsters must attack you; players deal 25% less damage to anyone but you for 6 s.' },
      { id: 'bum_rush', name: 'Bum Rush', unlock: 10, type: 'attack', target: 'enemy', range: 20, minRange: 6, cooldown: 18, cost: 18,
        damage: 30, school: 'physical', dash: true,
        description: 'Charge to a target 6-20 m away and shove them.' },
      { id: 'escort_out', name: 'Escort Out', unlock: 15, type: 'buff', target: 'ally', allyOnly: true, range: 8, cooldown: 3, cost: 0, gcd: false,
        buff: { key: 'guarded', duration: 60, mods: { guard: 0.5 } },
        description: 'Guard an ally: while you stand within 6 m, half of the physical hits aimed at them land on your shield.' },
      { id: 'hold_the_line', name: 'Hold the Line', unlock: 20, type: 'buff', target: 'self', range: 0, cooldown: 40, cost: 24, gcd: false,
        buff: { key: 'hold_the_line', duration: 8, mods: { damageTaken: 0.6 } },
        description: 'Brace: take 40% less damage for 8 s.' },
    ],
    talents: {
      'Door Policy': [
        ['Dress Code', 'Shield Bash stun lasts 0.5 s longer.'],
        ['Long Rope', 'Velvet Rope range +6 m.'],
        ['Two-Drink Minimum', 'Taunt also slows the target\'s attack speed by 15%.'],
        ['Banned for Life', 'Velvet Rope snare cannot be cleansed for its first 2 s.'],
        ['Final Call', 'Capstone: Shield Bash hits every enemy in front of you.'],
      ],
      'Escort Service': [
        ['Bodyguard', 'Escort Out guard range +3 m.'],
        ['Take the Hit', 'Guard blocks reflect 20 damage.'],
        ['Back Room', 'Guarded ally moves 10% faster.'],
        ['Human Wall', 'Hold the Line also covers the guarded ally.'],
        ['Executive Protection', 'Capstone: guard blocks magic hits too.'],
      ],
      'Iron Apron': [
        ['Thick Skin', '+6% max HP.'],
        ['Steel Toes', 'Snares on you are 20% shorter.'],
        ['Second Wind', 'Below 30% HP, regenerate 1% HP per second.'],
        ['Shield Wall', 'Hold the Line cooldown -10 s.'],
        ['Unmovable', 'Capstone: immune to the first root each fight.'],
      ],
    },
  },

  butcher: {
    id: 'butcher', name: 'Butcher', roles: ['tank', 'warrior', 'melee'], armor: 'plate',
    stats: ['str', 'sta'], weapons: { main_hand: '2h' },
    hp: 1450, resist: 0.08, speed: 6.1,
    resource: { type: 'rage', max: 100, regen: 0 },
    fantasy: 'The deli counter in a plate apron. Big cleaver, big numbers, terrible bedside manner.',
    basic: { name: 'Cleaver Swing', damage: 52, range: 3.0, interval: 2.6, school: 'physical' },
    abilities: [
      { id: 'prime_cut', name: 'Prime Cut', unlock: 1, type: 'attack', target: 'enemy', range: 3.5, cooldown: 7, cost: 30,
        damage: 95, school: 'physical',
        description: 'Heavy single hit. Right-click to swing for free. Dealing and taking damage build the 30 Rage you need.' },
      { id: 'hamstring_hook', name: 'Hamstring Hook', unlock: 3, type: 'attack', target: 'enemy', range: 3.5, cooldown: 10, cost: 12,
        damage: 25, school: 'physical', cc: { kind: 'snare', duration: 7, slow: 0.45 },
        description: 'Hook the back of the knee. SNARE: 45% slower for 7 s.' },
      { id: 'tenderize', name: 'Tenderize', unlock: 6, type: 'attack', target: 'enemy', range: 3.5, cooldown: 12, cost: 18,
        damage: 25, school: 'physical', dot: { damage: 13, duration: 8, interval: 1 },
        description: 'Mallet blow that leaves the target bleeding for 8 s.' },
      { id: 'grind', name: 'Grind', unlock: 10, type: 'attack', target: 'self', range: 0, radius: 5, cooldown: 9, cost: 24,
        damage: 55, school: 'physical',
        description: 'Spinning cleave that hits every enemy within 5 m.' },
      { id: 'rush_the_counter', name: 'Rush the Counter', unlock: 15, type: 'attack', target: 'enemy', range: 20, minRange: 6, cooldown: 22, cost: 0,
        damage: 20, school: 'physical', dash: true,
        description: 'Charge a target 6-20 m away. Builds rage.' },
      { id: 'overtime_frenzy', name: 'Overtime Frenzy', unlock: 20, type: 'buff', target: 'self', range: 0, cooldown: 45, cost: 0, gcd: false,
        buff: { key: 'frenzy', duration: 10, mods: { damageDealt: 1.25 } },
        description: '+25% damage for 10 s.' },
    ],
    talents: {
      'Choice Cuts': [
        ['Sharpened', 'Prime Cut damage +8%.'],
        ['Marbling', 'Prime Cut crits refund 10 rage.'],
        ['Bone-In', 'Prime Cut ignores 10% armor.'],
        ["Butcher's Block", 'Prime Cut cooldown -1 s.'],
        ['Whole Hog', 'Capstone: every third Prime Cut is a guaranteed crit.'],
      ],
      'Slaughterhouse': [
        ['Deep Cuts', 'Tenderize bleed lasts 2 s longer.'],
        ['Mince', 'Grind radius +1 m.'],
        ['Blood Sausage', 'Bleed ticks generate 2 rage.'],
        ['Meat Grinder', 'Grind applies a short bleed.'],
        ['Abattoir', 'Capstone: Grind cooldown -3 s while Overtime Frenzy is up.'],
      ],
      'Cold Storage': [
        ['Thick Apron', '+5% max HP.'],
        ['Walk-In Freezer', 'Hamstring Hook snare +5%.'],
        ['Hang Time', 'Rush the Counter cooldown -4 s.'],
        ['Cured', 'Bleeds on you last 20% shorter.'],
        ['Last Call', 'Capstone: once per fight, dropping below 20% HP gives 15% damage reduction for 6 s.'],
      ],
    },
  },

  shift_lead: {
    id: 'shift_lead', name: 'Shift Lead', roles: ['tank', 'hybrid', 'melee'], armor: 'plate',
    stats: ['str', 'wis'], weapons: { main_hand: '1h', off_hand: 'shield' },
    hp: 1600, resist: 0.12, speed: 6.1,
    resource: { type: 'stamina', max: 120, regen: 7 },
    fantasy: 'Heavy armor, a clipboard mace and a voice that carries. Keeps the whole crew going with chants.',
    basic: { name: 'Clipboard Smack', damage: 44, range: 2.8, interval: 2.3, school: 'physical' },
    abilities: [
      { id: 'lead_by_example', name: 'Lead by Example', unlock: 1, type: 'attack', target: 'enemy', range: 3.5, cooldown: 6, cost: 30,
        damage: 95, school: 'physical',
        description: 'A solid, by-the-book mace hit.' },
      { id: 'write_up', name: 'Write-Up', unlock: 3, type: 'attack', target: 'enemy', range: 3.5, cooldown: 10, cost: 30,
        damage: 70, school: 'physical', cc: { kind: 'snare', duration: 6, slow: 0.4 },
        description: 'Formal reprimand to the kneecap. SNARE: 40% slower for 6 s.' },
      { id: 'chant_pep_talk', name: 'Chant: Pep Talk', unlock: 6, type: 'buff', target: 'self', range: 0, cooldown: 2, cost: 0, gcd: false,
        buff: { key: 'chant_pep', duration: Infinity, group: 'chant', radius: 20, mods: { damageDealt: 1.12 } },
        description: 'Chant (one at a time): you and allies within 20 m deal 12% more damage.' },
      { id: 'pep_rally', name: 'Pep Rally', unlock: 10, type: 'heal', target: 'ally', range: 20, cast: 2.0, cooldown: 10, cost: 36,
        heal: 220,
        description: 'Small off-heal on yourself or an ally (2 s cast).' },
      { id: 'chant_safety_first', name: 'Chant: Safety First', unlock: 15, type: 'buff', target: 'self', range: 0, cooldown: 2, cost: 0, gcd: false,
        buff: { key: 'chant_safety', duration: Infinity, group: 'chant', radius: 20, mods: { hpRegen: 6, damageTaken: 0.95 } },
        description: 'Chant (one at a time): you and allies within 20 m regenerate 6 HP/s and take 5% less damage.' },
      { id: 'mandatory_meeting', name: 'Mandatory Meeting', unlock: 20, type: 'attack', target: 'enemy', range: 20, cooldown: 18, cost: 24,
        damage: 20, school: 'physical', interrupt: true, pull: true,
        description: 'Call them into the office: yanks the target to you, interrupts casting and locks out cast-time skills for 3 s.' },
    ],
    talents: {
      'Management': [
        ['Open Door Policy', 'Chant radius +5 m.'],
        ['Team Building', 'Pep Talk +3% damage.'],
        ['Morale Boost', 'Safety First regen +2 HP/s.'],
        ['Double Shift', 'Hold two chants at once at 60% strength.'],
        ['Regional Manager', 'Capstone: chants also give 5% movement speed.'],
      ],
      'Discipline': [
        ['Paperwork', 'Write-Up damage +10%.'],
        ['Final Warning', 'Write-Up snare +5%.'],
        ['Closed Door', 'Mandatory Meeting lockout +1 s.'],
        ['Performance Review', 'Lead by Example crits apply a 4 s, 10% damage-taken debuff.'],
        ['Terminated', 'Capstone: Lead by Example deals 30% more to targets below 30% HP.'],
      ],
      'Floor Support': [
        ['First Aid Kit', 'Pep Rally heals 15% more.'],
        ['Quick Huddle', 'Pep Rally cast time -0.5 s.'],
        ['Steady Hands', 'Pep Rally cannot be interrupted by hits.'],
        ['Safety Vest', '+5% max HP.'],
        ["Workers' Comp", 'Capstone: Pep Rally on an ally also heals you for 50%.'],
      ],
    },
  },

  shoplifter: {
    id: 'shoplifter', name: 'Shoplifter', roles: ['rogue', 'stealth', 'melee'], armor: 'leather',
    stats: ['agi'], weapons: { main_hand: 'dagger', off_hand: 'dagger' },
    hp: 1250, resist: 0.08, speed: 6.4,
    resource: { type: 'energy', max: 100, regen: 14 },
    fantasy: 'Hoodie up, cameras dodged. Strikes from stealth, poisons the stock, and is gone before security turns around.',
    basic: { name: 'Box Cutters', damage: 32, range: 2.8, interval: 1.5, school: 'physical' },
    abilities: [
      { id: 'backstab', name: 'Garrote', icon: 'garrote', unlock: 1, type: 'attack', target: 'enemy', range: 3, cooldown: 3, cost: 48,
        damage: 110, school: 'physical', bonusVsCC: 1.5,
        description: 'Strike from any angle. Deals 50% more damage to stunned, mesmerized or sleeping targets.',
        stealthed: { name: 'Backstab', icon: 'backstab', rearOnly: true, damage: 165, bonusVsCC: 1,
          description: 'Strike from behind for 50% more damage than Garrote. Reveals you.' } },
      { id: 'five_finger_discount', name: 'Five-Finger Discount', unlock: 3, type: 'stealth', target: 'self', range: 0, cooldown: 6, cost: 0, gcd: false,
        stealth: true, requires: 'outOfCombat',
        description: 'Enter stealth as soon as a fight is over: at once when no monster is after you, 5 s after blows with a player. Move 20% slower. Your other skills change into their stealth versions while you are hidden. Gathering or casting a line reveals you.' },
      { id: 'sucker_punch', name: 'Express Jab', icon: 'express_jab', look: 'express_jab', unlock: 6, type: 'attack', target: 'enemy', range: 3, cooldown: 16, cost: 30,
        damage: 30, school: 'physical', cc: { kind: 'stun', duration: 1.5 },
        description: 'One item or fewer: a quick jab that stuns for 1.5 s and stops a cast.',
        stealthed: { name: 'Sucker Punch', icon: 'sucker_punch', look: null, range: 4, cooldown: 10, cost: 36, damage: 35, cc: { kind: 'stun', duration: 4 },
          description: 'The opener: damage and a 4 s stun. Reveals you.' } },
      { id: 'expired_goods', name: 'Expired Goods', unlock: 10, type: 'attack', target: 'enemy', range: 3, cooldown: 10, cost: 30,
        damage: 45, school: 'magic', dot: { damage: 16, duration: 12, interval: 1 },
        debuff: { key: 'expired_goods', duration: 12, mods: { healTaken: 0.6 } },
        description: 'A hit, then strong poison (magic): 16 damage a second for 12 s, and the target receives 40% less healing.',
        stealthed: { name: 'Sweet Dreams', icon: 'sweet_dreams', look: 'sweet_dreams', quiet: true,
          damage: 0, school: 'physical', dot: null, debuff: null, cc: { kind: 'mez', duration: 8, sleep: true },
          description: 'A sack of sugar to the back of the head: the target sleeps for 20 s (8 s for a player) and you stay hidden. Any damage wakes it.' } },
      { id: 'dodge_the_clerk', name: 'Dodge the Clerk', unlock: 15, type: 'buff', target: 'self', range: 0, cooldown: 40, cost: 0, gcd: false,
        buff: { key: 'evasion', duration: 8, mods: { dodge: 0.6 } },
        description: 'Evasion: 60% chance to dodge physical hits for 8 s.',
        stealthed: { name: 'Just Looking', icon: 'just_looking', look: 'just_looking', quiet: true, cooldown: 20,
          buff: { key: 'just_looking', duration: 6, mods: { speed: 1.4, detect: 0.4, whileHidden: true } },
          description: 'Stay hidden, move 40% faster and be noticed only from under 1 m away for 6 s. Ends with your stealth.' } },
      { id: 'lost_in_the_crowd', name: 'Lost in the Crowd', unlock: 20, type: 'stealth', target: 'self', range: 0, cooldown: 50, cost: 0, gcd: false,
        vanish: true, stealth: true, cleanse: { kinds: ['root', 'snare'], dots: true },
        description: "Vanish: drop into stealth mid-fight, shed roots, snares and DoTs, and lose every pursuer's target.",
        stealthed: { name: 'Cut in Line', icon: 'cut_in_line', look: 'cut_in_line', type: 'utility', target: 'enemy', range: 12, cooldown: 15,
          vanish: false, stealth: false, cleanse: null, quiet: true, slip: 1.6,
          description: 'Slip straight to the spot behind your target, up to 12 m away, and stay hidden.' } },
    ],
    talents: {
      'Sticky Fingers': [
        ['Light Step', 'Stealth speed 95%.'],
        ['Blind Spot', 'Stealth detection range against you -0.5 m.'],
        ['Inside Job', 'Sucker Punch stun +0.5 s, Express Jab stun +0.2 s.'],
        ['Grab and Go', 'Lost in the Crowd cooldown -10 s, Cut in Line -3 s.'],
        ['Heist', 'Capstone: Lost in the Crowd also drops the target\'s DR on your stun by one step.'],
      ],
      'Tampered Stock': [
        ['Past Due', 'Expired Goods +6 damage per tick.'],
        ['Mold', 'Expired Goods healing reduction 50%.'],
        ['Cross-Contamination', 'Garrote and Backstab refresh your poison.'],
        ['Recall Notice', 'Poisoned targets move 10% slower.'],
        ['Food Poisoning', 'Capstone: your poison spreads to one nearby enemy when it ends.'],
      ],
      'Street Smarts': [
        ['Quick Hands', 'Box Cutters attack interval -0.1 s.'],
        ['Slip Away', 'Dodge the Clerk and Just Looking also break snares.'],
        ['Ankle Breaker', 'Garrote and Backstab energy cost -5.'],
        ['Hard Target', '+5% max HP.'],
        ['Untouchable', 'Capstone: Dodge the Clerk also dodges 30% of spells.'],
      ],
    },
  },

  stocker: {
    id: 'stocker', name: 'Stocker', roles: ['ranged', 'physical'], armor: 'leather',
    stats: ['agi'], weapons: { main_hand: '1h', ranged: 'thrown' },
    hp: 1180, resist: 0.08, speed: 6.0,
    resource: { type: 'stamina', max: 120, regen: 9 },
    fantasy: 'Throws whatever is on the pallet. Sets crate turrets, spills the floor and keeps backing up.',
    basic: { name: 'Can Toss', damage: 34, range: 25, interval: 1.8, school: 'physical' },
    abilities: [
      { id: 'case_throw', name: 'Case Throw', unlock: 1, type: 'attack', target: 'enemy', range: 28, cast: 1.0, cooldown: 3, cost: 24,
        damage: 85, school: 'physical', spell: false,
        description: 'Wind up and hurl a whole case (1 s cast). Heavy hit at range.' },
      { id: 'wet_floor', name: 'Wet Floor Sign', unlock: 3, type: 'cc', target: 'enemy', range: 20, cooldown: 10, cost: 24,
        damage: 15, school: 'physical', cc: { kind: 'snare', duration: 7, slow: 0.5 },
        description: 'Spill a jug under them. SNARE: 50% slower for 7 s.' },
      { id: 'back_stock', name: 'Back Stock', unlock: 6, type: 'utility', target: 'self', range: 0, cooldown: 12, cost: 18, gcd: false,
        leapBack: 11,
        description: 'Vault backwards 11 m over a pallet.' },
      { id: 'crate_turret', name: 'Crate Turret', unlock: 10, type: 'summon', target: 'self', range: 0, cooldown: 30, cost: 36,
        summon: { name: 'Crate Turret', hp: 300, armor: 'plate', resist: 0.1, speed: 0, stationary: true, duration: 20,
          basic: { name: 'Can Volley', damage: 22, range: 24, interval: 1.6, school: 'physical' } },
        description: 'Drop a stationary crate that lobs cans at your target for 20 s.' },
      { id: 'pallet_drop', name: 'Pallet Drop', unlock: 15, type: 'attack', target: 'enemy', range: 25, radius: 4, cast: 0, cooldown: 12, cost: 36,
        damage: 100, school: 'physical', spell: false,
        description: 'Tip a loaded pallet onto the target area (radius 4 m, instant).' },
      { id: 'restock', name: 'Restock', unlock: 20, type: 'buff', target: 'self', range: 0, cooldown: 40, cost: 24, gcd: false,
        buff: { key: 'restock', duration: 10, mods: { attackSpeed: 1.35, damageDealt: 1.1 } },
        description: '35% faster Can Toss and 10% more damage for 10 s.' },
    ],
    talents: {
      'Heavy Lifting': [
        ['Bulk Size', 'Case Throw damage +8%.'],
        ['Forklift Certified', 'Pallet Drop radius +1 m.'],
        ['Overstock', 'Case Throw cast -0.2 s.'],
        ['Shrink Wrap', 'Pallet Drop roots for 1 s.'],
        ['Warehouse Club', 'Capstone: Case Throw hits a second target for 50%.'],
      ],
      'Inventory Control': [
        ['Extra Crates', 'Crate Turret lasts 5 s longer.'],
        ['Reinforced Pallets', 'Crate Turret HP +40%.'],
        ['Twin Stack', 'Place two turrets at 60% damage.'],
        ['Price Check', 'Turret hits mark the target for +5% damage taken.'],
        ['Automated Warehouse', 'Capstone: Crate Turret cooldown -10 s.'],
      ],
      'Clean Up on Aisle 5': [
        ['Slippery', 'Wet Floor Sign snare +5%.'],
        ['Lift with Your Legs', 'Back Stock distance +3 m.'],
        ['Caution Tape', 'Wet Floor Sign range +5 m.'],
        ['Quick Feet', '+5% move speed.'],
        ['Mop Bucket', 'Capstone: Back Stock leaves a Wet Floor puddle behind.'],
      ],
    },
  },

  hexer: {
    id: 'hexer', name: 'Hexer', roles: ['caster', 'nuker'], armor: 'cloth',
    stats: ['int'], weapons: { main_hand: 'staff | 1h', off_hand: 'tome (with 1h)' },
    hp: 980, resist: 0.15, speed: 6.0,
    resource: { type: 'mana', max: 1000, regen: 11 },
    fantasy: 'Curses priced to move. Stacks fees and fine print until the bill comes due.',
    basic: { name: 'Coupon Bolt', damage: 28, range: 25, interval: 2.0, school: 'magic' },
    abilities: [
      { id: 'final_notice', name: 'Final Notice', unlock: 1, type: 'spell', target: 'enemy', range: 28, cast: 2.0, cooldown: 0, cost: 60,
        damage: 120, school: 'magic',
        description: 'The big bill (2 s cast). Heavy magic damage.' },
      { id: 'late_fee', name: 'Late Fee', unlock: 3, type: 'spell', target: 'enemy', range: 28, cooldown: 0, cost: 54, school: 'magic',
        dot: { damage: 14, duration: 12, interval: 1 },
        description: 'Curse: 14 damage a second for 12 s. Reapplying refreshes it.' },
      { id: 'shrinkflation', name: 'Shrinkflation', unlock: 6, type: 'spell', target: 'enemy', range: 25, cooldown: 14, cost: 42, school: 'magic',
        cc: { kind: 'snare', duration: 7, slow: 0.4 },
        debuff: { key: 'shrinkflation', duration: 7, mods: { damageDealt: 0.85 } },
        description: 'Curse: the target shrinks, 40% slower and 15% weaker for 7 s.' },
      { id: 'fine_print', name: 'Fine Print', unlock: 10, type: 'spell', target: 'enemy', range: 25, cooldown: 7, cost: 42,
        damage: 65, school: 'magic',
        description: 'Instant bolt of tiny, painful text.' },
      { id: 'return_policy', name: 'Return Policy', unlock: 15, type: 'utility', target: 'self', range: 0, cooldown: 20, cost: 36, gcd: false,
        leapBack: 13, cleanse: { kinds: ['root', 'snare'], dots: false }, spell: false,
        description: 'Blink 13 m back to where you came from, shedding roots and snares.' },
      { id: 'price_gouge', name: 'Price Gouge', unlock: 20, type: 'spell', target: 'enemy', range: 28, cooldown: 12, cost: 48, school: 'magic',
        debuff: { key: 'price_gouge', duration: 14, mods: { damageTaken: 1.12 } },
        description: 'Curse: the target takes 12% more damage from everything for 14 s.' },
    ],
    talents: {
      'Hidden Fees': [
        ['Compounding', 'Late Fee +2 damage per tick.'],
        ['Convenience Charge', 'Late Fee mana cost -10.'],
        ['Surcharge', 'Price Gouge +3% damage taken.'],
        ['Collections', 'Late Fee ticks have a 5% chance to refund 10 mana.'],
        ['Predatory Lending', 'Capstone: Late Fee spreads to a nearby enemy when it ends.'],
      ],
      'Bill Collector': [
        ['Red Ink', 'Final Notice damage +8%.'],
        ['Past Due', 'Final Notice cast -0.25 s.'],
        ['Small Print', 'Fine Print cooldown -1 s.'],
        ['Garnish Wages', 'Final Notice heals you for 10% of the damage dealt.'],
        ['Repossession', 'Capstone: Final Notice on a target below 25% HP is instant.'],
      ],
      'Austerity': [
        ['Downsizing', 'Shrinkflation weakens by 5% more.'],
        ['Cost Cutting', 'Return Policy cooldown -4 s.'],
        ['Budget Robes', '+5% max HP.'],
        ['Belt Tightening', '+10% magic resist.'],
        ['Recession', 'Capstone: Shrinkflation also silences for 1.5 s.'],
      ],
    },
  },

  auditor: {
    id: 'auditor', name: 'Auditor', roles: ['caster', 'control'], armor: 'cloth',
    stats: ['int'], weapons: { main_hand: '1h', off_hand: 'tome' },
    hp: 1000, resist: 0.18, speed: 6.0,
    resource: { type: 'mana', max: 1100, regen: 12 },
    fantasy: 'Glasses, clipboard, a pen that glows. Puts whole groups into a paperwork stupor and interrupts anything that moves.',
    basic: { name: 'Red Pen', damage: 26, range: 25, interval: 2.0, school: 'magic' },
    abilities: [
      { id: 'itemized_bill', name: 'Itemized Bill', unlock: 1, type: 'spell', target: 'enemy', range: 28, cast: 2.0, cooldown: 0, cost: 54,
        damage: 120, school: 'magic',
        description: 'A long, painful list (2 s cast). Heavy magic damage.' },
      { id: 'glazed_over', name: 'Glazed Over', unlock: 3, type: 'cc', target: 'enemy', range: 25, cooldown: 15, cost: 48, school: 'magic',
        cc: { kind: 'mez', duration: 7 },
        description: 'MEZ: read them the terms and conditions. Helpless for 7 s (17.5 s on monsters); any damage wakes them.' },
      { id: 'compound_interest', name: 'Compound Interest', unlock: 6, type: 'spell', target: 'enemy', range: 28, cooldown: 0, cost: 48, school: 'magic',
        dot: { damage: 13, duration: 12, interval: 1 },
        description: '13 damage a second for 12 s.' },
      { id: 'objection', name: 'Objection!', unlock: 10, type: 'spell', target: 'enemy', range: 25, cooldown: 12, cost: 30, school: 'magic', gcd: false,
        damage: 15, interrupt: true, cc: { kind: 'silence', duration: 2 },
        description: 'Interrupt: cancels their cast, silences 2 s and locks out cast-time skills for 3 s.' },
      { id: 'paper_trail', name: 'Paper Trail', unlock: 15, type: 'utility', target: 'self', range: 0, cooldown: 22, cost: 36, gcd: false,
        leapBack: 12, cleanse: { kinds: ['root', 'snare'], dots: false }, spell: false,
        trail: { radius: 5, cc: { kind: 'snare', duration: 4, slow: 0.4 } },
        description: 'Blink 12 m back, shedding roots and snares; red tape left behind snares enemies within 5 m (40%, 4 s).' },
      { id: 'quarterly_review', name: 'Quarterly Review', unlock: 20, type: 'cc', target: 'enemy', range: 25, radius: 6, cast: 2.0, cooldown: 30, cost: 84, school: 'magic',
        cc: { kind: 'mez', duration: 6 },
        description: 'AoE MEZ (2 s cast): everyone within 6 m of the target is mezzed for 6 s.' },
    ],
    talents: {
      'Due Diligence': [
        ['Fine-Toothed Comb', 'Glazed Over +1 s.'],
        ['Full Disclosure', 'Quarterly Review radius +2 m.'],
        ['Fiscal Year', 'Quarterly Review cast -0.5 s.'],
        ['Deep Audit', 'Hits under 20 damage do not wake your mezzed targets.'],
        ['Forensic Accounting', 'Capstone: Quarterly Review can be cast while moving.'],
      ],
      'Compliance': [
        ['Sustained', 'Objection! cooldown -2 s.'],
        ['Overruled', 'Objection! silence +1 s.'],
        ['Cross-Examine', 'Interrupted targets take 10% more damage for 4 s.'],
        ['Contempt', 'Objection! costs no mana if it interrupts.'],
        ['Gavel', 'Capstone: Objection! also stops autoattacks for 2 s.'],
      ],
      'Penalties': [
        ['Late Filing', 'Compound Interest +2 damage per tick.'],
        ['Itemized', 'Itemized Bill damage +8%.'],
        ['Write-Off', 'Paper Trail cooldown -4 s.'],
        ['Thick Folder', '+5% max HP.'],
        ['Tax Season', 'Capstone: Itemized Bill on a mezzed target does double damage.'],
      ],
    },
  },

  mender: {
    id: 'mender', name: 'Mender', roles: ['healer', 'support'], armor: 'mail',
    stats: ['wis'], weapons: { main_hand: '1h', off_hand: 'relic' },
    hp: 1200, resist: 0.12, speed: 6.0,
    resource: { type: 'mana', max: 1200, regen: 13 },
    fantasy: 'Cardigan, snack satchel, ladle wand. Heals with home cooking, glues attackers to the floor, brings the fallen back.',
    basic: { name: 'Lunchbox Toss', damage: 22, range: 18, interval: 2.2, school: 'physical', mobile: true },
    abilities: [
      { id: 'snack_break', name: 'Snack Break', unlock: 1, type: 'heal', target: 'ally', range: 25, cast: 2.0, cooldown: 0, cost: 66,
        heal: 240,
        description: 'Big heal on yourself or an ally (2 s cast).' },
      { id: 'sticky_floor', name: 'Sticky Floor', unlock: 3, type: 'cc', target: 'enemy', range: 25, cooldown: 12, cost: 30, school: 'magic',
        cc: { kind: 'root', duration: 8 },
        description: 'ROOT: the floor is jam. Stuck in place for 8 s (20 s on monsters); breaks after enough damage.' },
      { id: 'quick_bite', name: 'Quick Bite', unlock: 6, type: 'heal', target: 'ally', range: 25, cooldown: 6, cost: 54,
        heal: 115,
        description: 'Instant small heal, castable while running.' },
      { id: 'slow_cooker', name: 'Slow Cooker', unlock: 10, type: 'heal', target: 'ally', range: 25, cooldown: 3, cost: 60,
        buff: { key: 'slow_cooker', duration: 12, mods: { hpRegen: 18 } },
        description: 'Heal over time: a hot meal that heals you or an ally for 12 s. Instant, castable while running, and any number of people can have one.' },
      { id: 'sanitize', name: 'Sanitize', unlock: 15, type: 'spell', target: 'ally', range: 25, cooldown: 30, cost: 48, gcd: false,
        cleanse: { kinds: ['stun', 'mez', 'root', 'snare', 'silence', 'fear'], dots: true }, ccImmune: 3, usableWhileCC: true, spell: false,
        description: 'Cleanse every CC, poison and DoT, then 3 s of CC immunity. Usable while stunned.' },
      { id: 'family_pack', name: 'Family Pack', unlock: 20, type: 'heal', target: 'self', range: 0, radius: 20, cast: 2.5, cooldown: 10, cost: 115,
        heal: 160,
        description: 'Group heal: you and every ally within 20 m (2.5 s cast).' },
    ],
    talents: {
      'Comfort Food': [
        ['Second Helping', 'Snack Break heals 8% more.'],
        ['Leftovers', 'Snack Break leaves a 4 s heal-over-time for 15% more.'],
        ['Fast Food', 'Snack Break cast -0.25 s.'],
        ['Potluck', 'Family Pack heals 15% more.'],
        ["Grandma's Recipe", 'Capstone: Snack Break crits make the target immune to the next CC.'],
      ],
      'Sanitation': [
        ['Hand Soap', 'Sanitize cooldown -5 s.'],
        ['Antibacterial', 'Sanitize CC immunity +1 s.'],
        ['Health Inspection', 'Cleansed allies regain 5% HP.'],
        ['Bleach', 'Sanitize also removes healing reduction.'],
        ['Clean Room', 'Capstone: Sanitize hits every ally within 10 m.'],
      ],
      'Spilled Syrup': [
        ['Extra Sticky', 'Sticky Floor root +1 s.'],
        ['Maple Grade A', 'Sticky Floor soaks 4% more max HP before breaking.'],
        ['Molasses', 'When a Sticky Floor root breaks, the enemy is snared 30% for 3 s.'],
        ['Quick Mop', 'Quick Bite cooldown -1 s.'],
        ['Bake Sale', 'Capstone: Second Shift can be cast in combat (10 s cast).'],
      ],
    },
  },

  greeter: {
    id: 'greeter', name: 'Greeter', roles: ['support', 'bard', 'healer'], armor: 'leather',
    stats: ['wis', 'cha'], weapons: { main_hand: '1h', instrument: 'instrument' },
    hp: 1100, resist: 0.12, speed: 6.0,
    resource: { type: 'mana', max: 1000, regen: 12 },
    fantasy: 'Yellow vest, name tag, megaphone. Sings the group faster, lulls troublemakers and never stops smiling.',
    basic: { name: 'Name Tag Flick', damage: 30, range: 18, interval: 2.0, school: 'physical', mobile: true },
    abilities: [
      { id: 'have_a_nice_day', name: 'Have a Nice Day', unlock: 1, type: 'heal', target: 'ally', range: 25, cooldown: 6, cost: 48,
        heal: 140,
        description: 'Instant minor heal.' },
      { id: 'song_free_samples', name: 'Song: Free Samples', unlock: 3, type: 'buff', target: 'self', range: 0, cooldown: 2, cost: 0, gcd: false,
        requiresSlot: 'instrument',
        buff: { key: 'song_regen', duration: Infinity, group: 'song', radius: 25, mods: { hpRegen: 12, resRegen: 3 } },
        description: 'Song (needs an instrument; one song at a time): you and allies within 25 m regenerate 12 HP and 3 mana a second.' },
      { id: 'welcome_mat', name: 'Welcome Mat', unlock: 6, type: 'cc', target: 'enemy', range: 22, cooldown: 14, cost: 30, school: 'magic',
        cc: { kind: 'root', duration: 7 },
        description: 'ROOT: stuck on the welcome mat for 7 s (17.5 s on monsters); breaks after enough damage.' },
      { id: 'song_express_lane', name: 'Song: Express Lane', unlock: 10, type: 'buff', target: 'self', range: 0, cooldown: 2, cost: 0, gcd: false,
        requiresSlot: 'instrument',
        buff: { key: 'song_speed', duration: Infinity, group: 'song', radius: 25, mods: { speed: 1.3 } },
        description: 'Song (needs an instrument; one song at a time): you and allies within 25 m move 30% faster.' },
      { id: 'hold_music', name: 'Hold Music', unlock: 15, type: 'cc', target: 'enemy', range: 22, cooldown: 20, cost: 36, school: 'magic',
        cc: { kind: 'mez', duration: 4 },
        description: 'Short MEZ: "your call is important to us". 4 s (10 s on monsters), broken by any damage.' },
      { id: 'store_credit', name: 'Store Credit', unlock: 20, type: 'buff', target: 'self', range: 0, cooldown: 40, cost: 36, gcd: false,
        cleanse: { kinds: ['stun', 'mez', 'root', 'snare', 'silence'], dots: false }, ccImmune: 4, usableWhileCC: true, spell: false,
        buff: { key: 'store_credit', duration: 4, mods: { speed: 1.2 } },
        description: 'Escape: break every CC, 4 s of CC immunity and a burst of speed.' },
    ],
    talents: {
      'Customer Service': [
        ['Warm Welcome', 'Free Samples +2 HP/s.'],
        ['Loyalty Card', 'Have a Nice Day heals 15% more.'],
        ['Return Customer', 'Have a Nice Day cooldown -1 s.'],
        ['Survey', 'Allies under your song take 3% less damage.'],
        ['Employee of the Month', 'Capstone: run two songs at 60% strength.'],
      ],
      'Mood Music': [
        ['Smooth Jazz', 'Hold Music +1 s.'],
        ['On Repeat', 'Hold Music cooldown -4 s.'],
        ['Muzak', 'Hold Music hits up to 3 enemies in a 6 m cone.'],
        ['Elevator Pitch', 'Mezzed enemies take 5% more damage when woken.'],
        ['Please Hold', 'Capstone: Hold Music no longer breaks on hits under 30 damage.'],
      ],
      'Front Door': [
        ['Door Greeter', 'Express Lane +5% speed.'],
        ['Rubber Backing', 'Welcome Mat soaks 4% more max HP before breaking.'],
        ['Automatic Doors', 'Store Credit cooldown -8 s.'],
        ['Shopping Spree', '+5% max HP.'],
        ['Grand Opening', 'Capstone: Welcome Mat roots everyone within 4 m of the target.'],
      ],
    },
  },

  wrangler: {
    id: 'wrangler', name: 'Wrangler', roles: ['pet', 'ranged'], armor: 'mail',
    stats: ['agi', 'wis'], weapons: { main_hand: '2h', ranged: 'ranged' },
    hp: 1100, resist: 0.1, speed: 6.0,
    resource: { type: 'mana', max: 1000, regen: 12 },
    fantasy: 'Wide hat, duster, lasso pole. Herds a feral shopping-cart golem (or whatever monster followed them home).',
    basic: { name: 'Price Scanner', damage: 30, range: 20, interval: 2.0, school: 'physical' },
    abilities: [
      { id: 'call_the_cart', name: 'Call the Cart', unlock: 1, type: 'summon', target: 'self', range: 0, cast: 2.0, cooldown: 20, cost: 96,
        requires: 'noPet', spell: false,
        summon: { name: 'Cart Golem', hp: 900, armor: 'plate', resist: 0.1, speed: 6.5, duration: Infinity,
          basic: { name: 'Ram', damage: 40, range: 2.8, interval: 1.7, school: 'physical' },
          // its own skills, on the pet bar (js/ui-pet.js): autocast unless switched off with a right-click
          petSkills: [{ id: 'rattle', name: 'Rattle', range: 6, cooldown: 10, taunt: 3, autocast: true,
            description: 'The golem rattles its basket at a monster that is hitting someone else: it turns on the golem for 3 s.' }] },
        description: 'Summon your shopping-cart golem (2 s cast). It fights whatever you fight, and the pet bar sets how.' },
      { id: 'lasso', name: 'Lasso', unlock: 3, type: 'cc', target: 'enemy', range: 18, cooldown: 14, cost: 30,
        damage: 15, school: 'physical', cc: { kind: 'snare', duration: 6, slow: 0.4 },
        description: 'Rope their legs. SNARE: 40% slower for 6 s.' },
      { id: 'oil_the_wheels', name: 'Oil the Wheels', unlock: 6, type: 'heal', target: 'pet', range: 30, cast: 1.5, cooldown: 8, cost: 54, requires: 'pet',
        heal: 220,
        description: 'Heal your pet (1.5 s cast).' },
      { id: 'sic_em', name: "Sic 'Em", unlock: 10, type: 'attack', target: 'enemy', range: 30, cooldown: 20, cost: 36, requires: 'pet',
        petCommand: { dash: true, damage: 50, cc: { kind: 'stun', duration: 2 } },
        description: 'The pet leaps to the target and rams it: damage and a 2 s stun.' },
      { id: 'buddy_system', name: 'Buddy System', unlock: 15, type: 'buff', target: 'self', range: 0, cooldown: 30, cost: 30, gcd: false, requires: 'pet',
        buff: { key: 'buddy_system', duration: 12, mods: { redirectToPet: 0.35 } },
        description: 'For 12 s, 35% of the damage you take goes to your pet instead.' },
      { id: 'cart_frenzy', name: 'Cart Frenzy', unlock: 20, type: 'buff', target: 'pet', range: 30, cooldown: 40, cost: 36, gcd: false, requires: 'pet',
        buff: { key: 'cart_frenzy', duration: 10, mods: { damageDealt: 1.4, attackSpeed: 1.2 } },
        description: 'Pet deals 40% more damage and attacks 20% faster for 10 s.' },
    ],
    talents: {
      'Pack Leader': [
        ['Good Boy', 'Pet damage +8%.'],
        ['Fetch', "Sic 'Em cooldown -4 s."],
        ['Pack Instinct', 'Pet moves 10% faster.'],
        ['Alpha', 'Pet attacks have a 5% chance to snare 20% for 3 s.'],
        ['Stampede', 'Capstone: a second, smaller pet joins for 15 s every 60 s.'],
      ],
      'Cart Mechanic': [
        ['WD-40', 'Oil the Wheels heals 15% more.'],
        ['Bumper Guards', 'Pet takes 8% less damage.'],
        ['Child Seat', 'Pet HP +15%.'],
        ['Quick Fix', 'Oil the Wheels cast -0.5 s.'],
        ['Fully Loaded', 'Capstone: Buddy System passes 50% of damage.'],
      ],
      'Trail Boss': [
        ['Long Rope', 'Lasso range +5 m.'],
        ['Hog-Tie', 'Lasso snare +5%.'],
        ['Dust Trail', '+5% move speed.'],
        ['Tough Hide', '+5% max HP.'],
        ['Round-Up', 'Capstone: Lasso pulls the target 5 m toward your pet.'],
      ],
    },
  },
};

export const CLASS_IDS = Object.keys(CLASSES);

/** Every CC kind a class can apply (its own skills and its pet commands). */
export function ccKindsOf(classId) {
  const kinds = new Set();
  for (const a of CLASSES[classId].abilities) {
    if (a.cc) kinds.add(a.cc.kind);
    if (a.petCommand && a.petCommand.cc) kinds.add(a.petCommand.cc.kind);
  }
  return [...kinds];
}

/** Skills a class has at a given level, in unlock order. */
export function abilitiesAtLevel(classId, level) {
  return CLASSES[classId].abilities.filter(a => a.unlock <= level);
}

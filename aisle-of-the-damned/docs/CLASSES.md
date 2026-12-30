# Aisle of the Damned — class sheet

Ten classes, built on the role structure of classic three-realm RvR MMOs (shield tank, two-hand
warrior, chanting hybrid, stealth rogue, archer, nuker, mezzer, healer, bard, pet class), with
every name, skill and number our own. All data lives in `js/classes.js`; the combat rules run in
`js/combat.js`; `tools/duel-sim.mjs` fights every pair and checks the rules below. The class
sections in this file are generated from `js/classes.js`, so the two match.

## Roster

| Class | Role | Armor | Stats | CC | Fantasy in one line |
|---|---|---|---|---|---|
| Bouncer | shield tank | plate | str, sta | stun, **snare** | Guards an ally, taunts, bashes casters |
| Butcher | two-hand warrior | plate | str, sta | **snare** | Highest melee damage, charge, bleeds |
| Shift Lead | heavy hybrid | plate | str, wis | **snare** | Chants for the group, small off-heal, yanks casters in |
| Shoplifter | stealth rogue | leather | agi | stun | Every skill has an open and a stealth version |
| Stocker | ranged physical | leather | agi | snare | Throws cans and cases, crate turret, leaps back |
| Hexer | caster nuker | cloth | int | snare | Curses, DoTs, a big 2 s bill |
| Auditor | crowd control | cloth | int | **mez**, AoE mez, silence | Mez, AoE mez, interrupt |
| Mender | main healer | mail | wis | **root** | Big heals, cleanse, group heal, resurrect |
| Greeter | bard/support | leather | wis, cha | **root**, short **mez** | Speed song, regen song, minor heal, CC break |
| Wrangler | pet class | mail | agi, wis | snare, stun (pet) | Shopping-cart golem that tanks and stuns |

Tanks and warriors carry snares and no roots. Healers and supports carry roots. Weapon slots
follow `docs/SHARED-IDS.md`; the Greeter's songs need something in the **instrument** slot.

## Combat rules (js/combat.js)

- **Real time.** Skills have cooldowns, a 1 s global cooldown and a resource cost. Each class has
  a basic attack plus 6 skills, learned across levels 1–25 (the `unlock` level of each skill).
  HP, damage and healing scale from 30% at level 1 to 100% at level 25.
- **Resources:** mana (casters, healers, Wrangler), stamina (fighters), energy (Shoplifter, fast
  regen), rage (Butcher, starts empty, built by dealing and taking damage).
- **Mitigation:** physical hits are reduced by armor (cloth 5%, leather 15%, mail 24%, plate
  32%); magic hits by the class's magic resist. Every hit and heal rolls ±12%, with an 8% chance
  to crit for 1.5×.
- **Casting:** moving cancels a cast. A **melee** hit (within 5 m) has a 35% chance to interrupt
  a cast, so casters must root, mez, snare or leap before they cast. Interrupt skills (Shield
  Bash, Mandatory Meeting, Objection!) cancel the cast and lock out cast-time skills for 3 s.
- **Stealth:** a stealthed Shoplifter cannot be seen or targeted beyond 2.2 m and moves at 80%
  speed. Attacks and damage taken break stealth; skills marked quiet and the ticks of a poison do
  not. Starting to gather (any node, skinning, casting a line) breaks it too, and nobody enters stealth
  while a cast or a line is out, or while a living monster has them as its target (`hunted()` in
  `js/combat.js`; one walking home, or after the pet or a friend, does not count). A fight with monsters is over
  for stealth when none of them is fighting you, your pet or a friend beside you (`noHiding()`); one with players
  5 s after the last damage. The last ticks of a dead monster's poison neither hold you nor give you away. Vanish is the exception: it puts you back in stealth mid-fight and drops everyone's target.
- **Two versions:** a skill with a `stealthed` block in `js/classes.js` turns into that version
  while its user is hidden. Same key, same id, one cooldown, as long as the version used says.
  `versionFor()` picks the version for the fight, the action bar and the bots alike.
- **Dodge and guard:** a dodged or guard-blocked hit does no damage and carries none of its
  riders (no stun, no snare).
- **Pets** fight whatever their owner fights; Buddy System passes part of the owner's damage to
  the pet.

## Crowd control rules

| Rule | Value |
|---|---|
| CC kinds | stun, mez, root, snare, silence |
| PvP vs PvE | Skill durations are the PvP (vs player) durations. **Against monsters CC lasts 2.5×.** |
| Diminishing returns | Per category, per target: **full → ½ → ¼ → immune**. The counter resets **15 s after the last application**, so after the ¼ application the target is immune to that category for 15 s. A 10 s PvP mez goes 10 s, 5 s, 2.5 s, immune. |
| Mez | Breaks on **any** damage (so a DoT wakes your own mez). Stun and mez cancel the target's cast. |
| Root | Breaks once it has soaked **8% of the target's max HP** in damage. |
| Stun, snare, silence | Never break early. Snares do not stack; the strongest slow and the longest time win. |
| CC immunity | Sanitize (Mender, 3 s) and Store Credit (Greeter, 4 s) break every CC and make you CC-immune. |

### Holding without breaking it (js/control.js)

Tim: "anytime you CC, you should not engage into combat ... if my mouse is hovering over the target, and I'm auto attacking one, I should be able to hit 2."

| Skills | What a blow does to it | Your own attack | Group and pet |
|---|---|---|---|
| Glazed Over, Quarterly Review, Hold Music (mez), Sweet Dreams (sleep), Sticky Floor, Welcome Mat (root; a fear would count too) | Ends a mez or sleep at once, a root after 8% of the health | Never starts. Stops if it was on that enemy and the hold takes; goes on if it was on another | Keep off until it ends: swings, skills, areas that would reach it. A cast already begun on it is dropped. They take another enemy, or wait. (A poison already on it still wakes it) |
| Velvet Rope, Wet Floor Sign, Lasso, Shrinkflation (snare), Objection! (silence) | Nothing | Never starts. One that is on goes on | Fight on |
| Shield Bash, Express Jab, Sucker Punch, Sic 'Em (stun), Hamstring Hook, Write-Up (snare) | Nothing | A blow like any other: starts the fight | Fight on |

- The rest of the group stays busy: whoever else is in the fight is fought, by those who were on the held one as well. Held, an enemy counts as after nobody: no tank taunts it and nobody defends you against it. The moment the hold ends it is an enemy like any other.
- A deliberate act goes through: a right-click, the attack button, a skill that hurts on your target, the pet's Attack, an attack mark. It counts for the holds that are on the enemy at that moment; a new one is spared again.
- If somebody else holds what you go on hitting yourself, your group goes on too: that hold is lost anyway.
- Companions no longer put a mez or a root on what the group is hitting. The wheel's Crowd control still asks for one.
- **Under the pointer:** a skill pressed by key goes to the enemy, friend or group frame the pointer is on, if it is for them; else to your target. It changes neither your target nor your attack and starts none on them; Sic 'Em sends the golem for its one blow and it comes back. Out of range is said, nobody else gets it. If the one under the pointer is your target too, it is an ordinary skill on your target. Not while the camera turns, over the interface, with the wheel or a window open, or by touch.
- **The attack button** (Shift+R): on, you go for the selected enemy, else for the nearest one; it never picks another by itself. Melee runs up and stays on it until you walk off yourself; ranged stands. It goes out when the enemy dies, evades or is held by you, and when you die, ride or hide.
- In a live field fight between players the server allows one opponent at a time, so there the five field skills go to that opponent, wherever the pointer is.

The duel sim checks each of these with direct tests (DR sequence 10/5/2.5/immune, 15 s reset,
per-category DR, 2.5× on monsters, mez/root/stun break rules, stealth visibility, instrument slot,
level gating).

## Classes

### Bouncer (`bouncer`)

*The velvet rope made flesh. Holds the door, guards the cashier, and decides who is on the list.*

- **Role:** tank, melee  ·  **Armor:** plate  ·  **Primary stats:** str, sta  ·  **Weapons:** main_hand (1h), off_hand (shield)
- **HP:** 1800  ·  **stamina** 100 (+7/s)  ·  **Speed:** 6.1 m/s  ·  **Magic resist:** 12%
- **CC kinds:** stun, snare
- **Basic attack — Knuckle Jab:** 48 physical every 2 s, 2.8 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Shield Bash** | 30 | 14 s | instant | 3 m | Slam the tower shield into the target: damage, a 2.5 s stun, and it interrupts casting. |
| 3 | **Velvet Rope** | 24 | 12 s | instant | 14 m | Whip the rope around their legs. SNARE: 45% slower for 7 s. |
| 6 | **You're Not On The List** | 12 | 8 s | instant | 15 m | Taunt. Monsters must attack you; players deal 25% less damage to anyone but you for 6 s. |
| 10 | **Bum Rush** | 18 | 18 s | instant | 20 m | Charge to a target 6-20 m away and shove them. |
| 15 | **Escort Out** | — | 3 s | instant | 8 m | Guard an ally: while you stand within 6 m, half of the physical hits aimed at them land on your shield. |
| 20 | **Hold the Line** | 24 | 40 s | instant | self | Brace: take 40% less damage for 8 s. |

**Talents** (3 branches):

- **Door Policy:** *Dress Code* — Shield Bash stun lasts 0.5 s longer. · *Long Rope* — Velvet Rope range +6 m. · *Two-Drink Minimum* — Taunt also slows the target's attack speed by 15%. · *Banned for Life* — Velvet Rope snare cannot be cleansed for its first 2 s. · *Final Call* — Capstone: Shield Bash hits every enemy in front of you.
- **Escort Service:** *Bodyguard* — Escort Out guard range +3 m. · *Take the Hit* — Guard blocks reflect 20 damage. · *Back Room* — Guarded ally moves 10% faster. · *Human Wall* — Hold the Line also covers the guarded ally. · *Executive Protection* — Capstone: guard blocks magic hits too.
- **Iron Apron:** *Thick Skin* — +6% max HP. · *Steel Toes* — Snares on you are 20% shorter. · *Second Wind* — Below 30% HP, regenerate 1% HP per second. · *Shield Wall* — Hold the Line cooldown -10 s. · *Unmovable* — Capstone: immune to the first root each fight.

### Butcher (`butcher`)

*The deli counter in a plate apron. Big cleaver, big numbers, terrible bedside manner.*

- **Role:** tank, warrior, melee  ·  **Armor:** plate  ·  **Primary stats:** str, sta  ·  **Weapons:** main_hand (2h)
- **HP:** 1450  ·  **rage** 100  ·  **Speed:** 6.1 m/s  ·  **Magic resist:** 8%
- **CC kinds:** snare
- **Basic attack — Cleaver Swing:** 52 physical every 2.6 s, 3 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Prime Cut** | 30 | 7 s | instant | 3.5 m | The big chop. Heavy single hit. |
| 3 | **Hamstring Hook** | 12 | 10 s | instant | 3.5 m | Hook the back of the knee. SNARE: 45% slower for 7 s. |
| 6 | **Tenderize** | 18 | 12 s | instant | 3.5 m | Mallet blow that leaves the target bleeding for 8 s. |
| 10 | **Grind** | 24 | 9 s | instant | 5 m area | Spinning cleave that hits every enemy within 5 m. |
| 15 | **Rush the Counter** | — | 22 s | instant | 20 m | Charge a target 6-20 m away. Builds rage. |
| 20 | **Overtime Frenzy** | — | 45 s | instant | self | +25% damage for 10 s. |

**Talents** (3 branches):

- **Choice Cuts:** *Sharpened* — Prime Cut damage +8%. · *Marbling* — Prime Cut crits refund 10 rage. · *Bone-In* — Prime Cut ignores 10% armor. · *Butcher's Block* — Prime Cut cooldown -1 s. · *Whole Hog* — Capstone: every third Prime Cut is a guaranteed crit.
- **Slaughterhouse:** *Deep Cuts* — Tenderize bleed lasts 2 s longer. · *Mince* — Grind radius +1 m. · *Blood Sausage* — Bleed ticks generate 2 rage. · *Meat Grinder* — Grind applies a short bleed. · *Abattoir* — Capstone: Grind cooldown -3 s while Overtime Frenzy is up.
- **Cold Storage:** *Thick Apron* — +5% max HP. · *Walk-In Freezer* — Hamstring Hook snare +5%. · *Hang Time* — Rush the Counter cooldown -4 s. · *Cured* — Bleeds on you last 20% shorter. · *Last Call* — Capstone: once per fight, dropping below 20% HP gives 15% damage reduction for 6 s.

### Shift Lead (`shift_lead`)

*Heavy armor, a clipboard mace and a voice that carries. Keeps the whole crew going with chants.*

- **Role:** tank, hybrid, melee  ·  **Armor:** plate  ·  **Primary stats:** str, wis  ·  **Weapons:** main_hand (1h), off_hand (shield)
- **HP:** 1600  ·  **stamina** 120 (+7/s)  ·  **Speed:** 6.1 m/s  ·  **Magic resist:** 12%
- **CC kinds:** snare
- **Basic attack — Clipboard Smack:** 44 physical every 2.3 s, 2.8 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Lead by Example** | 30 | 6 s | instant | 3.5 m | A solid, by-the-book mace hit. |
| 3 | **Write-Up** | 30 | 10 s | instant | 3.5 m | Formal reprimand to the kneecap. SNARE: 40% slower for 6 s. |
| 6 | **Chant: Pep Talk** | — | 2 s | instant | self | Chant (one at a time): you and allies within 20 m deal 12% more damage. |
| 10 | **Pep Rally** | 36 | 10 s | 2 s | 20 m | Small off-heal on yourself or an ally (2 s cast). |
| 15 | **Chant: Safety First** | — | 2 s | instant | self | Chant (one at a time): you and allies within 20 m regenerate 6 HP/s and take 5% less damage. |
| 20 | **Mandatory Meeting** | 24 | 18 s | instant | 20 m | Call them into the office: yanks the target to you, interrupts casting and locks out cast-time skills for 3 s. |

**Talents** (3 branches):

- **Management:** *Open Door Policy* — Chant radius +5 m. · *Team Building* — Pep Talk +3% damage. · *Morale Boost* — Safety First regen +2 HP/s. · *Double Shift* — Hold two chants at once at 60% strength. · *Regional Manager* — Capstone: chants also give 5% movement speed.
- **Discipline:** *Paperwork* — Write-Up damage +10%. · *Final Warning* — Write-Up snare +5%. · *Closed Door* — Mandatory Meeting lockout +1 s. · *Performance Review* — Lead by Example crits apply a 4 s, 10% damage-taken debuff. · *Terminated* — Capstone: Lead by Example deals 30% more to targets below 30% HP.
- **Floor Support:** *First Aid Kit* — Pep Rally heals 15% more. · *Quick Huddle* — Pep Rally cast time -0.5 s. · *Steady Hands* — Pep Rally cannot be interrupted by hits. · *Safety Vest* — +5% max HP. · *Workers' Comp* — Capstone: Pep Rally on an ally also heals you for 50%.

### Shoplifter (`shoplifter`)

In open-world PvP, slot 2 hides you for 5 seconds on a 20-second cooldown, even during a fight.
While you are hidden the other field skills are their stealth versions. Each pair shares a key
and a cooldown, a failed attempt leaves you hidden, and each stealth version can start a fight:

| Slot | In the open | From stealth | CD |
|---:|---|---|---:|
| 1 | Garrote: 16 damage, 24 on a stunned target, 8 m | Backstab: 24 damage within 3 m in the 120° rear arc. Reveals you | 6 s |
| 3 | Express Jab: 10 damage, 1.5 s stun, 8 m | Sucker Punch: 12 damage, 2.2 s stun, 4 m. Reveals you | 8 s |
| 4 | Expired Goods: 14 damage, 45% less healing for 5 s, 8 m | Sweet Dreams: no damage, 2.5 s asleep, 4 m. You stay hidden | 7 s |

The server decides which version it is. Slot 5 is Box Cutters, the basic attack, and reveals you. These field abilities are available from level 1 outside safe areas.

*Hoodie up, cameras dodged. Strikes from stealth, poisons the stock, and is gone before security turns around.*

- **Role:** rogue, stealth, melee  ·  **Armor:** leather  ·  **Primary stats:** agi  ·  **Weapons:** main_hand (dagger), off_hand (dagger)
- **HP:** 1250  ·  **energy** 100 (+14/s)  ·  **Speed:** 6.4 m/s  ·  **Magic resist:** 8%
- **CC kinds:** stun
- **Basic attack — Box Cutters:** 32 physical every 1.5 s, 2.8 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Garrote** | 48 | 3 s | instant | 3 m | Strike from any angle. Deals 50% more damage to stunned, mesmerized or sleeping targets. |
| Stealth | **Backstab** | 48 | 3 s | instant | 3 m | Strike inside the 120° rear arc for 50% more damage than Garrote. Reveals you. A failed approach costs nothing. |
| 3 | **Five-Finger Discount** | — | 6 s | instant | self | Enter stealth as soon as a fight is over: against monsters at once, with its own cooldown cleared, when none is after you; against players 5 s after the last damage. Move 20% slower, unseen beyond 2 m. Gathering or casting a line ends it. |
| 6 | **Express Jab** | 30 | 16 s | instant | 3 m | A quick jab: 30 damage and a 1.5 s stun that stops a cast. |
| Stealth | **Sucker Punch** | 36 | 10 s | instant | 4 m | The opener: 35 damage and a 4 s stun. Reveals you. |
| 10 | **Expired Goods** | 30 | 10 s | instant | 3 m | A hit of 45, then poison (magic): 16 damage a second for 12 s, and the target receives 40% less healing. |
| Stealth | **Sweet Dreams** | 30 | 10 s | instant | 3 m | Quiet. Puts the target to sleep: 20 s for a monster, 8 s for a player. Any damage wakes it; bosses do not sleep. |
| 15 | **Dodge the Clerk** | — | 40 s | instant | self | Evasion: 60% chance to dodge physical hits for 8 s. |
| Stealth | **Just Looking** | — | 20 s | instant | self | Quiet. 40% faster and noticed only from under 1 m away for 6 s. Ends with your stealth. |
| 20 | **Lost in the Crowd** | — | 50 s | instant | self | Vanish: drop into stealth mid-fight, shed roots, snares and DoTs, and lose every pursuer's target. |
| Stealth | **Cut in Line** | — | 15 s | instant | 12 m | Quiet. Slip to the spot 1.6 m behind the target. Needs a clear way there; not while rooted. |

**Talents** (3 branches):

- **Sticky Fingers:** *Light Step* — Stealth speed 95%. · *Blind Spot* — Stealth detection range against you -0.5 m. · *Inside Job* — Sucker Punch stun +0.5 s, Express Jab stun +0.2 s. · *Grab and Go* — Lost in the Crowd cooldown -10 s, Cut in Line -3 s. · *Heist* — Capstone: Lost in the Crowd also drops the target's DR on your stun by one step.
- **Tampered Stock:** *Past Due* — Expired Goods +6 damage per tick. · *Mold* — Expired Goods healing reduction 50%. · *Cross-Contamination* — Garrote and Backstab refresh your poison. · *Recall Notice* — Poisoned targets move 10% slower. · *Food Poisoning* — Capstone: your poison spreads to one nearby enemy when it ends.
- **Street Smarts:** *Quick Hands* — Box Cutters attack interval -0.1 s. · *Slip Away* — Dodge the Clerk and Just Looking also break snares. · *Ankle Breaker* — Garrote and Backstab energy cost -5. · *Hard Target* — +5% max HP. · *Untouchable* — Capstone: Dodge the Clerk also dodges 30% of spells.

### Stocker (`stocker`)

*Throws whatever is on the pallet. Sets crate turrets, spills the floor and keeps backing up.*

- **Role:** ranged, physical  ·  **Armor:** leather  ·  **Primary stats:** agi  ·  **Weapons:** main_hand (1h), ranged (thrown)
- **HP:** 1180  ·  **stamina** 120 (+9/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 8%
- **CC kinds:** snare
- **Basic attack — Can Toss:** 34 physical every 1.8 s, 25 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Case Throw** | 24 | 3 s | 1 s | 28 m | Wind up and hurl a whole case (1 s cast). Heavy hit at range. |
| 3 | **Wet Floor Sign** | 24 | 10 s | instant | 20 m | Spill a jug under them. SNARE: 50% slower for 7 s. |
| 6 | **Back Stock** | 18 | 12 s | instant | self | Vault backwards 11 m over a pallet. |
| 10 | **Crate Turret** | 36 | 30 s | instant | self | Drop a stationary crate that lobs cans at your target for 20 s. |
| 15 | **Pallet Drop** | 36 | 12 s | instant | 25 m | Tip a loaded pallet onto the target area (radius 4 m, instant). |
| 20 | **Restock** | 24 | 40 s | instant | self | 35% faster Can Toss and 10% more damage for 10 s. |

**Talents** (3 branches):

- **Heavy Lifting:** *Bulk Size* — Case Throw damage +8%. · *Forklift Certified* — Pallet Drop radius +1 m. · *Overstock* — Case Throw cast -0.2 s. · *Shrink Wrap* — Pallet Drop roots for 1 s. · *Warehouse Club* — Capstone: Case Throw hits a second target for 50%.
- **Inventory Control:** *Extra Crates* — Crate Turret lasts 5 s longer. · *Reinforced Pallets* — Crate Turret HP +40%. · *Twin Stack* — Place two turrets at 60% damage. · *Price Check* — Turret hits mark the target for +5% damage taken. · *Automated Warehouse* — Capstone: Crate Turret cooldown -10 s.
- **Clean Up on Aisle 5:** *Slippery* — Wet Floor Sign snare +5%. · *Lift with Your Legs* — Back Stock distance +3 m. · *Caution Tape* — Wet Floor Sign range +5 m. · *Quick Feet* — +5% move speed. · *Mop Bucket* — Capstone: Back Stock leaves a Wet Floor puddle behind.

### Hexer (`hexer`)

*Curses priced to move. Stacks fees and fine print until the bill comes due.*

- **Role:** caster, nuker  ·  **Armor:** cloth  ·  **Primary stats:** int  ·  **Weapons:** main_hand (staff | 1h), off_hand (tome (with 1h))
- **HP:** 980  ·  **mana** 1000 (+11/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 15%
- **CC kinds:** snare
- **Basic attack — Coupon Bolt:** 28 magic every 2 s, 25 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Final Notice** | 60 | — | 2 s | 28 m | The big bill (2 s cast). Heavy magic damage. |
| 3 | **Late Fee** | 54 | — | instant | 28 m | Curse: 14 damage a second for 12 s. Reapplying refreshes it. |
| 6 | **Shrinkflation** | 42 | 14 s | instant | 25 m | Curse: the target shrinks, 40% slower and 15% weaker for 7 s. |
| 10 | **Fine Print** | 42 | 7 s | instant | 25 m | Instant bolt of tiny, painful text. |
| 15 | **Return Policy** | 36 | 20 s | instant | self | Blink 13 m back to where you came from, shedding roots and snares. |
| 20 | **Price Gouge** | 48 | 12 s | instant | 28 m | Curse: the target takes 12% more damage from everything for 14 s. |

**Talents** (3 branches):

- **Hidden Fees:** *Compounding* — Late Fee +2 damage per tick. · *Convenience Charge* — Late Fee mana cost -10. · *Surcharge* — Price Gouge +3% damage taken. · *Collections* — Late Fee ticks have a 5% chance to refund 10 mana. · *Predatory Lending* — Capstone: Late Fee spreads to a nearby enemy when it ends.
- **Bill Collector:** *Red Ink* — Final Notice damage +8%. · *Past Due* — Final Notice cast -0.25 s. · *Small Print* — Fine Print cooldown -1 s. · *Garnish Wages* — Final Notice heals you for 10% of the damage dealt. · *Repossession* — Capstone: Final Notice on a target below 25% HP is instant.
- **Austerity:** *Downsizing* — Shrinkflation weakens by 5% more. · *Cost Cutting* — Return Policy cooldown -4 s. · *Budget Robes* — +5% max HP. · *Belt Tightening* — +10% magic resist. · *Recession* — Capstone: Shrinkflation also silences for 1.5 s.

### Auditor (`auditor`)

*Glasses, clipboard, a pen that glows. Puts whole groups into a paperwork stupor and interrupts anything that moves.*

- **Role:** caster, control  ·  **Armor:** cloth  ·  **Primary stats:** int  ·  **Weapons:** main_hand (1h), off_hand (tome)
- **HP:** 1000  ·  **mana** 1100 (+12/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 18%
- **CC kinds:** mez, silence
- **Basic attack — Red Pen:** 26 magic every 2 s, 25 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Itemized Bill** | 54 | — | 2 s | 28 m | A long, painful list (2 s cast). Heavy magic damage. |
| 3 | **Glazed Over** | 48 | 15 s | instant | 25 m | MEZ: read them the terms and conditions. Helpless for 7 s (17.5 s on monsters); any damage wakes them. |
| 6 | **Compound Interest** | 48 | — | instant | 28 m | 13 damage a second for 12 s. |
| 10 | **Objection!** | 30 | 12 s | instant | 25 m | Interrupt: cancels their cast, silences 2 s and locks out cast-time skills for 3 s. |
| 15 | **Paper Trail** | 36 | 22 s | instant | self | Blink 12 m back, shedding roots and snares; red tape left behind snares enemies within 5 m (40%, 4 s). |
| 20 | **Quarterly Review** | 84 | 30 s | 2 s | 25 m | AoE MEZ (2 s cast): everyone within 6 m of the target is mezzed for 6 s. |

**Talents** (3 branches):

- **Due Diligence:** *Fine-Toothed Comb* — Glazed Over +1 s. · *Full Disclosure* — Quarterly Review radius +2 m. · *Fiscal Year* — Quarterly Review cast -0.5 s. · *Deep Audit* — Hits under 20 damage do not wake your mezzed targets. · *Forensic Accounting* — Capstone: Quarterly Review can be cast while moving.
- **Compliance:** *Sustained* — Objection! cooldown -2 s. · *Overruled* — Objection! silence +1 s. · *Cross-Examine* — Interrupted targets take 10% more damage for 4 s. · *Contempt* — Objection! costs no mana if it interrupts. · *Gavel* — Capstone: Objection! also stops autoattacks for 2 s.
- **Penalties:** *Late Filing* — Compound Interest +2 damage per tick. · *Itemized* — Itemized Bill damage +8%. · *Write-Off* — Paper Trail cooldown -4 s. · *Thick Folder* — +5% max HP. · *Tax Season* — Capstone: Itemized Bill on a mezzed target does double damage.

### Mender (`mender`)

*Cardigan, snack satchel, ladle wand. Heals with home cooking, glues attackers to the floor, brings the fallen back.*

- **Role:** healer, support  ·  **Armor:** mail  ·  **Primary stats:** wis  ·  **Weapons:** main_hand (1h), off_hand (relic)
- **HP:** 1200  ·  **mana** 1200 (+13/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 12%
- **CC kinds:** root
- **Basic attack — Lunchbox Toss:** 22 physical every 2.2 s, 18 m, usable while moving

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Snack Break** | 66 | — | 2 s | 25 m | Big heal on yourself or an ally (2 s cast). |
| 3 | **Sticky Floor** | 30 | 12 s | instant | 25 m | ROOT: the floor is jam. Stuck in place for 8 s (20 s on monsters); breaks after enough damage. |
| 6 | **Quick Bite** | 54 | 6 s | instant | 25 m | Instant small heal, castable while running. |
| 10 | **Slow Cooker** | 60 | 3 s | instant | 25 m | Heal over time: 18 HP a second (level 25) for 12 s on yourself or an ally. |
| 15 | **Sanitize** | 48 | 30 s | instant | 25 m | Cleanse every CC, poison and DoT, then 3 s of CC immunity. Usable while stunned. |
| 20 | **Family Pack** | 115 | 10 s | 2.5 s | 20 m area | Group heal: you and every ally within 20 m (2.5 s cast). |
| 10 | **Second Shift** | 180 | — | 6 s | 15 m | Bring a fallen player back at 35% HP: in a dungeon where they lie, out in the world by their ghost or body (js/raise.js). Outside the six slots: on the resurrection key (Y), at the right end of the action bar, from level 10. The Greeter has the same as **Welcome Back**. |

**Talents** (3 branches):

- **Comfort Food:** *Second Helping* — Snack Break heals 8% more. · *Leftovers* — Snack Break leaves a 4 s heal-over-time for 15% more. · *Fast Food* — Snack Break cast -0.25 s. · *Potluck* — Family Pack heals 15% more. · *Grandma's Recipe* — Capstone: Snack Break crits make the target immune to the next CC.
- **Sanitation:** *Hand Soap* — Sanitize cooldown -5 s. · *Antibacterial* — Sanitize CC immunity +1 s. · *Health Inspection* — Cleansed allies regain 5% HP. · *Bleach* — Sanitize also removes healing reduction. · *Clean Room* — Capstone: Sanitize hits every ally within 10 m.
- **Spilled Syrup:** *Extra Sticky* — Sticky Floor root +1 s. · *Maple Grade A* — Sticky Floor soaks 4% more max HP before breaking. · *Molasses* — When a Sticky Floor root breaks, the enemy is snared 30% for 3 s. · *Quick Mop* — Quick Bite cooldown -1 s. · *Bake Sale* — Capstone: Second Shift can be cast in combat (10 s cast).

### Greeter (`greeter`)

*Yellow vest, name tag, megaphone. Sings the group faster, lulls troublemakers and never stops smiling.*

- **Role:** support, bard, healer  ·  **Armor:** leather  ·  **Primary stats:** wis, cha  ·  **Weapons:** main_hand (1h), instrument (instrument)
- **HP:** 1100  ·  **mana** 1000 (+12/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 12%
- **CC kinds:** root, mez
- **Basic attack — Name Tag Flick:** 30 physical every 2 s, 18 m, usable while moving

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Have a Nice Day** | 48 | 6 s | instant | 25 m | Instant minor heal. |
| 3 | **Song: Free Samples** | — | 2 s | instant | self | Song (needs an instrument; one song at a time): you and allies within 25 m regenerate 12 HP and 3 mana a second. |
| 6 | **Welcome Mat** | 30 | 14 s | instant | 22 m | ROOT: stuck on the welcome mat for 7 s (17.5 s on monsters); breaks after enough damage. |
| 10 | **Song: Express Lane** | — | 2 s | instant | self | Song (needs an instrument; one song at a time): you and allies within 25 m move 30% faster. |
| 15 | **Hold Music** | 36 | 20 s | instant | 22 m | Short MEZ: "your call is important to us". 4 s (10 s on monsters), broken by any damage. |
| 20 | **Store Credit** | 36 | 40 s | instant | self | Escape: break every CC, 4 s of CC immunity and a burst of speed. |

**Talents** (3 branches):

- **Customer Service:** *Warm Welcome* — Free Samples +2 HP/s. · *Loyalty Card* — Have a Nice Day heals 15% more. · *Return Customer* — Have a Nice Day cooldown -1 s. · *Survey* — Allies under your song take 3% less damage. · *Employee of the Month* — Capstone: run two songs at 60% strength.
- **Mood Music:** *Smooth Jazz* — Hold Music +1 s. · *On Repeat* — Hold Music cooldown -4 s. · *Muzak* — Hold Music hits up to 3 enemies in a 6 m cone. · *Elevator Pitch* — Mezzed enemies take 5% more damage when woken. · *Please Hold* — Capstone: Hold Music no longer breaks on hits under 30 damage.
- **Front Door:** *Door Greeter* — Express Lane +5% speed. · *Rubber Backing* — Welcome Mat soaks 4% more max HP before breaking. · *Automatic Doors* — Store Credit cooldown -8 s. · *Shopping Spree* — +5% max HP. · *Grand Opening* — Capstone: Welcome Mat roots everyone within 4 m of the target.

### Wrangler (`wrangler`)

*Wide hat, duster, lasso pole. Herds a feral shopping-cart golem (or whatever monster followed them home).*

- **Role:** pet, ranged  ·  **Armor:** mail  ·  **Primary stats:** agi, wis  ·  **Weapons:** main_hand (2h), ranged (ranged)
- **HP:** 1100  ·  **mana** 1000 (+12/s)  ·  **Speed:** 6 m/s  ·  **Magic resist:** 10%
- **CC kinds:** snare, stun
- **Basic attack — Price Scanner:** 30 physical every 2 s, 20 m

| Lvl | Skill | Cost | CD | Cast | Range | What it does |
|---:|---|---:|---:|---:|---:|---|
| 1 | **Call the Cart** | 96 | 20 s | 2 s | self | Summon your shopping-cart golem (2 s cast). It fights whatever you fight, and the pet bar sets how. |
| 3 | **Lasso** | 30 | 14 s | instant | 18 m | Rope their legs. SNARE: 40% slower for 6 s. |
| 6 | **Oil the Wheels** | 54 | 8 s | 1.5 s | 30 m | Heal your pet (1.5 s cast). |
| 10 | **Sic 'Em** | 36 | 20 s | instant | 30 m | The pet leaps to the target and rams it: damage and a 2 s stun. |
| 15 | **Buddy System** | 30 | 30 s | instant | self | For 12 s, 35% of the damage you take goes to your pet instead. |
| 20 | **Cart Frenzy** | 36 | 40 s | instant | 30 m | Pet deals 40% more damage and attacks 20% faster for 10 s. |

**Pet bar** (js/ui-pet.js over the action bar, rules in js/combat.js `petCommand`): shown while the golem is out.
Orders: **Attack** (Shift+1, your target, whatever the stance), **Follow** (Shift+2, drops the fight and picks no
new one for 4 s), **Stay** (Shift+3, holds its spot; leaves it only for Attack). The golem's own skill **Rattle**
(Shift+4; 6 m, 10 s cooldown) turns a monster that is hitting someone else onto the golem for 3 s; it autocasts
unless switched off with a right-click. Stances: **Aggressive** (Shift+5, also any enemy within 12 m of it),
**Defensive** (Shift+6, the default: what you attack and whatever attacks you or it), **Passive** (Shift+7, only
orders). A pet more than 40 m from you drops a fight it picked itself. The stance and autocast carry over to the
next golem and between sessions. The Stocker's Crate Turret is a timed guardian, not a pet: no bar.

**The cart** (js/cart.js): while the golem is out its basket is 8 extra bag slots (a Cart section under the bag;
the Cart button on the pet bar opens it). Drag or Ctrl-click items in and out; when the bag is full, loot goes into the
cart (offline; online the server claims loot into the bag only). When the golem **dies**, everything in the cart falls
on the ground at its body: anyone may pick it up (online a corpse with no killer window, `spill_cart`). When it is
**dismissed** (a zone change, logging out, the owner dying) nothing is lost: the items stay in the cart, closed until
the next Call the Cart. A PvP death of the owner takes the bag only, never the cart.

**Talents** (3 branches):

- **Pack Leader:** *Good Boy* — Pet damage +8%. · *Fetch* — Sic 'Em cooldown -4 s. · *Pack Instinct* — Pet moves 10% faster. · *Alpha* — Pet attacks have a 5% chance to snare 20% for 3 s. · *Stampede* — Capstone: a second, smaller pet joins for 15 s every 60 s.
- **Cart Mechanic:** *WD-40* — Oil the Wheels heals 15% more. · *Bumper Guards* — Pet takes 8% less damage. · *Child Seat* — Pet HP +15%. · *Quick Fix* — Oil the Wheels cast -0.5 s. · *Fully Loaded* — Capstone: Buddy System passes 50% of damage.
- **Trail Boss:** *Long Rope* — Lasso range +5 m. · *Hog-Tie* — Lasso snare +5%. · *Dust Trail* — +5% move speed. · *Tough Hide* — +5% max HP. · *Round-Up* — Capstone: Lasso pulls the target 5 m toward your pet.

## Balance results (tools/duel-sim.mjs)

Every pair of classes fights 200 one-on-one duels at level 25 in a 40 m round arena, 120 s time
limit, scripted AIs per class (kiting, CC, cooldown use), random start distance and a ±20% gear
spread on each side (power and toughness), alternating sides. Draws are timeouts and count as
not-a-win. Run it again with:

```
node aisle-of-the-damned/tools/duel-sim.mjs            # matrix + asserts, exits 1 on failure
node aisle-of-the-damned/tools/duel-sim.mjs --md       # these tables
node aisle-of-the-damned/tools/duel-sim.mjs --trace butcher,mender,3   # one duel's event log
```

**Win rate %, row class against column class** (seed 1):

| row beats col | BOU | BUT | SHL | SHP | STK | HEX | AUD | MEN | GRE | WRA | avg |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Bouncer | 52 | 14 | 13 | 18 | 66 | 75 | 90 | 0 | 0 | 73 | 39 |
| Butcher | 87 | 50 | 56 | 31 | 44 | 36 | 19 | 0 | 0 | 73 | 38 |
| Shift Lead | 88 | 44 | 53 | 41 | 49 | 42 | 48 | 0 | 0 | 70 | 42 |
| Shoplifter | 83 | 70 | 60 | 48 | 57 | 61 | 29 | 0 | 0 | 18 | 42 |
| Stocker | 24 | 56 | 29 | 43 | 48 | 70 | 56 | 0 | 51 | 38 | 41 |
| Hexer | 26 | 64 | 59 | 40 | 30 | 53 | 13 | 0 | 87 | 19 | 37 |
| Auditor | 10 | 81 | 33 | 71 | 44 | 87 | 47 | 9 | 80 | 37 | 50 |
| Mender | 0 | 0 | 0 | 1 | 12 | 56 | 56 | 0 | 0 | 1 | 14 |
| Greeter | 0 | 6 | 0 | 71 | 46 | 14 | 20 | 0 | 0 | 56 | 24 |
| Wrangler | 26 | 27 | 31 | 82 | 61 | 82 | 63 | 0 | 18 | 46 | 43 |


**Draw % (timeouts):**

| draws % | BOU | BUT | SHL | SHP | STK | HEX | AUD | MEN | GRE | WRA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Bouncer | 0 | 0 | 0 | 0 | 11 | 0 | 1 | 100 | 100 | 1 |
| Butcher | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 100 | 95 | 0 |
| Shift Lead | 0 | 0 | 0 | 0 | 23 | 0 | 20 | 100 | 100 | 0 |
| Shoplifter | 0 | 0 | 0 | 7 | 0 | 0 | 0 | 100 | 30 | 0 |
| Stocker | 11 | 1 | 23 | 0 | 1 | 0 | 0 | 88 | 4 | 1 |
| Hexer | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 44 | 0 | 0 |
| Auditor | 1 | 0 | 20 | 0 | 0 | 0 | 0 | 36 | 0 | 0 |
| Mender | 100 | 100 | 100 | 100 | 88 | 44 | 36 | 100 | 100 | 100 |
| Greeter | 100 | 95 | 100 | 30 | 4 | 0 | 0 | 100 | 100 | 26 |
| Wrangler | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 100 | 26 | 0 |


**Mean time-to-kill of decisive duels (s):**

| TTK s | BOU | BUT | SHL | SHP | STK | HEX | AUD | MEN | GRE | WRA |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Bouncer | 85 | 51 | 63 | 46 | 92 | 63 | 77 | - | - | 74 |
| Butcher | 51 | 35 | 42 | 33 | 64 | 49 | 73 | - | 115 | 50 |
| Shift Lead | 63 | 42 | 51 | 37 | 86 | 63 | 86 | - | - | 64 |
| Shoplifter | 46 | 33 | 37 | 29 | 55 | 52 | 72 | 113 | 99 | 46 |
| Stocker | 92 | 64 | 86 | 55 | 19 | 15 | 17 | 109 | 75 | 29 |
| Hexer | 63 | 49 | 63 | 52 | 15 | 15 | 17 | 101 | 45 | 22 |
| Auditor | 77 | 73 | 86 | 72 | 17 | 17 | 21 | 96 | 51 | 24 |
| Mender | - | - | - | 113 | 109 | 101 | 96 | - | - | 120 |
| Greeter | - | 115 | - | 99 | 75 | 45 | 51 | - | - | 98 |
| Wrangler | 74 | 50 | 64 | 46 | 29 | 22 | 24 | 120 | 98 | 36 |


### What the sim asserts

- Every tank/warrior (Bouncer, Butcher, Shift Lead) wins **under 35%** against a Mender and
  against a Greeter. Result: **0%** for all six pairs (95–100% timeouts; the healer roots or
  sings away, heals, and the tank cannot finish it alone; the Butcher gets the closest, often
  leaving the healer under half HP).
- No matchup outside those tank-vs-healer stalemates is a sweep (one side winning every duel).
  The most lopsided are Auditor vs Bouncer (90%), Wrangler vs Shoplifter (88%) and Butcher vs
  Bouncer (87%).
- Each class has the right CC kinds: tanks have a snare and no root; Mender and Greeter have a
  root; Auditor has mez and silence; Greeter has a short mez; Shoplifter has a stun opener.
- 6 skills plus a basic attack per class, unlock levels within 1–25, 3 talent branches of 5.
- The CC rule tests listed above.

Healers almost never *win* a duel (they draw); that is intended. In groups the picture flips:
a tank cannot kill a healer alone, but a tank plus any damage dealer can.

### Notes and limits

- Talents are names and one-line effects only; the sim fights untalented level-25 characters.
- Guard, taunt, group chants/songs, group heal and resurrect are implemented in the combat core
  but have no effect in a 1v1, so the sim does not measure them.
- Duels have no line of sight or terrain; kiting is in an open round arena.
- AI quality shapes the numbers. Tune values in `js/classes.js`, then rerun the sim; its
  asserts are the guardrails.

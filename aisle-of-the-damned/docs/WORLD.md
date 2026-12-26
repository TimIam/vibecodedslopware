# Aisle of the Damned: the world

The world data lives in [`js/world.js`](../js/world.js) (pure ES module, browser and node). This page is the
readable guide. The story that runs through it (the Proprietors, Nox, Prosper Vane, Grubb) is in
[STORY.md](STORY.md) and `js/story.js`; this file puts that story on a map.

Check everything with:

```
node aisle-of-the-damned/tools/world-check.mjs           # asserts, exits 1 on failure
node aisle-of-the-damned/tools/world-check.mjs --map     # also regenerates docs/world-map.svg
node aisle-of-the-damned/tools/world-check.mjs --tables  # also prints the tables below
```

## The map

![The Long Counter](world-map.svg)

The continent is **the Long Counter**. Its five home regions sit around the **Middling Wood** at the center,
where a beast has walked between two rocks for ten thousand years. **Brindlemarket**, the neutral grand
market where most players keep their shop, grew up beside that path. Around the wood lies the contested
middle band, the **Shrinking Marches**. Beyond the home regions are the high-level frontiers: the **Cold
Chain** glaciers to the north (out to the edge of the world and the Walk-In), Vane Consolidated's **Foothill
Lots** in the Cogspire foothills, the ruined south called **the Clearance**, and the scorched south-east end
of the continent, **the Last Aisle**.

The SVG is generated from the zone positions and connections in world.js, so it can't drift from the data.

### How it is laid out

- **Levels 1-5:** each race's starting zone, with its capital. Only your own race starts there, but the
  roads are open.
- **Levels 4-9:** each race has a second home zone, and every one of them opens onto the **Middling Wood**
  (4-9), where every race's Act 1 ends at the Two Rocks at level 5. Border roads also join neighboring home
  regions (Millbrook to Puffcap, Slagstep to Truffle Barrows, the Moonpetal ferry to Millbrook), so there are
  five or more zones to pick from at most levels.
- **Levels 8-12:** each race's third home zone, which borders the Marches.
- **Levels 10-17:** the **Shrinking Marches** (Greying Fields, the Tollroad, Haggler's Flats, the Wilted
  Orchard), all contested. This is where Act 3 says open war starts on PvP servers.
- **Levels 15-25:** three directions to level in. North into the Cold Chain, south into the Clearance, east
  into the Foothill Lots. Rimefrost Hollows, Dustmarket Ruins, Coldstore Peaks and the Foothill Lots are not
  contested, so PvP-server players who'd rather not fight always have a quieter choice.
- **Levels 21-25:** the Last Aisle (all contested) and Coldstore Peaks.

world-check walks the map for every race and every level, using only zones whose minimum level is at most
two above yours (you can walk there without being killed on the way). Zones to choose from per level:

| Level | 1 | 2-3 | 4-5 | 6-7 | 8-9 | 10 | 11 | 12 | 13-14 | 15-16 | 17 | 18 | 19 | 20 | 21 | 22-24 | 25 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Zones (every race) | 1 | 5 | 11 | 6 | 11 | 6 | 7 | 8 | 4 | 5 | 6 | 5 | 6 | 5 | 6 | 4 | 3 |

(Levels 2-5 count the other races' starting zones, which are open to visit through the Middling Wood.)

**Suggestion for the PvP rules (not decided here):** on PvP servers, treat each race's three home zones as
*sheltered*: a player more than 5 levels above the zone's top level can't attack there. That stops max-level
players camping starting zones and keeps the contested zones as the real battlefields.

## Races

| Race | Home region | Capital (start zone) | Proprietor | Perk (small) |
|---|---|---|---|---|
| Hearthfolk | The Breadbasket Vale | Crumbton (Furrowfield) | Mother Tally | Born Haggler: vendors pay 16% instead of 15% |
| Mosskin | Sporewood | The Mulch Halls (Gillshade Glen) | Old Returns | Spore Sense: herb nodes show 20% farther |
| Brassborn | The Cogspire Mountains | Gearhold (Tinker Terraces) | The Gearwright | Self-Oiling: repairs 5% cheaper |
| Tusklings | The Rootlands Steppe | Snoutfall (Tuskgrass Plains) | Haggla of the Open Hand | Truffle Snout: 3% bonus herb when gathering |
| Glimmerfae | The Lanternmere Isles | Wickhaven (Dewdrop Isle) | The Lamplighter | Featherfall: no falling damage, glows at night |

Each starting zone holds the monsters its race's Act 1 intro needs (weevil-rats in Furrowfield, unrotting
husks in Gillshade Glen, tally gremlins under Gearhold, bramble boars on the steppe, wick moths on Dewdrop),
plus the **Shrunken Scavengers**, the grey thieves every intro ends on.

## The Two Rocks: Grubb, Warden of Two Rocks

The first boss everyone meets, at level 5, at the end of every race's Act 1 (`main_a1_two_rocks`). It is an
**open-world** encounter in the Middling Wood, not an instance: groups of 1 to 6, tuned for 3 or more. The
model is the boss from *The Endgame is Me* (`reuse_endgame_boss`, the rigged GLB from
`the-endgame-is-3d/assets/boss.glb` at scale 0.2, about 4 m long), and the fight keeps that game's heart:
the beast walks from Rock to Other Rock and back, forever.

**Its whole AI:** walk to Rock, sniff, walk to Other Rock, sniff, repeat. It never chases and never leaves
the path. Its thought bubbles: `NICE ROCK`, `OTHER ROCK`, `PATROL...`, `ONE MORE LAP`, `STOP POKING`.

- **Phase 1, the Patrol (100% to 50%).** Grubb doesn't attack anyone. It walks, and **swats** whoever
  stands in its path. The tank walks backwards in front of it, taking the swats so everyone else can hit its
  flanks. Taunts and knockbacks that pull it **more than 8 m off the path make it evade**: it becomes immune,
  walks back to the path at full health, and phase 1 starts again. Every lap it completes (touch Rock, touch
  Other Rock) adds **5% to its damage** for the rest of the encounter, the lap multiplier from *The Endgame
  is Me*. Every 20 s it **roars** (3 s fear on everyone within 10 m). **Tail Sweep** hits anyone behind it;
  **Fire Breath** burns the path ahead for 6 s. Its health can't drop below 50% in this phase.
- **Phase 2, Other Rock (at 50%).** Four **Repossessors** (two waves) chain Other Rock and drag it toward
  the edge of the clearing. Grubb stops walking for the first time in recorded history (`OTHER ROCK?`),
  turns on them and fights beside the players, and stops swatting them. Each chain stops while the
  Repossessor holding it is mezzed, rooted or stunned: control them and kill them one at a time. If Other
  Rock is dragged 25 m out of the clearing, the encounter resets.
- **The end.** When the last Repossessor falls, Other Rock slides back into its dent, Grubb sniffs it, heals
  to full and goes back to walking. On the way past it steps around you: **A Pebble Grubb Stepped Around**
  (`qi_grubbs_regard`). **Grubb never dies,** in any phase or version of this fight.

| Mechanic | Tests | |
|---|---|---|
| Rock to Rock | tank | hold the path, take the swats, don't drag it off (leash 8 m) |
| One More Lap | healer | +5% damage per lap; slow groups face a harder-hitting beast |
| Roar | healer, cc | 3 s fear, 10 m; fear breaks save the tank |
| Tail Sweep | tank | never stand behind it |
| Fire Breath | healer | burning path ahead |
| Repossessors | cc | four mezzable adds dragging Other Rock |

Numbers: the path is 30 m, Grubb walks 2.2 m/s and sniffs 2 s at each rock, so a lap is 31 s. Its HP is set
so three level-5 players reach 50% in about 6 laps; one player needs about 16 laps, by which time the lap
multiplier has made it lethal. world-check asserts both.

## Zones by level

Goods are what the zone's monsters drop for your shop. Herbs, ore and skins use the material ids in
`js/items.js` (herbalism gives herbs and wood, mining gives ore and gems, skins come off beasts, vermin,
dragonkin and Shrunken corpses).

| Zone | Region | Levels | Contested | Dungeon | Goods | Herbs / ore / skins |
|---|---|---|---|---|---|---|
| Furrowfield | The Breadbasket Vale | 1-5 |  |  | rat_tails, flour_sacks, slime_jelly, crow_eggs, grey_lint | cellar_thyme, crate_pine, tin_scrap, cloudy_quartz, scrappy_hide |
| Gillshade Glen | Sporewood | 1-5 |  |  | grey_lint, mushroom_caps, spore_flour, bat_wings | cellar_thyme, crate_pine, tin_scrap, cloudy_quartz, scrappy_hide |
| Tinker Terraces | The Cogspire Mountains | 1-5 |  |  | grey_lint, clockwork_springs, gear_grease | cellar_thyme, crate_pine, tin_scrap, cloudy_quartz, scrappy_hide |
| Tuskgrass Plains | The Rootlands Steppe | 1-5 |  |  | grey_lint, rat_tails, thorn_jerky, crow_eggs | cellar_thyme, crate_pine, tin_scrap, cloudy_quartz, scrappy_hide |
| Dewdrop Isle | The Lanternmere Isles | 1-5 |  |  | grey_lint, glow_nectar, lantern_oil, kelp_crisps, slime_jelly, sea_salt | cellar_thyme, crate_pine, cloudy_quartz, scrappy_hide |
| Millbrook Downs | The Breadbasket Vale | 4-9 |  |  | slime_jelly, honeycomb, flour_sacks | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber, spongy_hide |
| Puffcap Thicket | Sporewood | 4-9 |  |  | spore_flour, mushroom_caps | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber, spongy_hide |
| Slagstep Pass | The Cogspire Mountains | 4-9 |  |  | clockwork_springs | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber, spongy_hide |
| Truffle Barrows | The Rootlands Steppe | 4-9 |  |  | truffles, bone_meal | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber, spongy_hide |
| Moonpetal Isle | The Lanternmere Isles | 4-9 |  |  | glow_nectar, fae_gossamer, bone_meal, sea_salt | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber |
| The Middling Wood | The Middling Wood | 4-9 |  | The Root Cellar | crow_eggs, woodland_honey, grey_lint | cellar_thyme, crate_pine, sporecap_sage, mossbark, tin_scrap, cloudy_quartz, copper_coil, spore_amber, spongy_hide |
| Scarecrow Ridge | The Breadbasket Vale | 8-12 |  |  | crow_eggs | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal |
| Mycelmere Bog | Sporewood | 8-12 |  | The Fungal Deeps | bat_wings, slime_jelly | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal |
| The Whistling Shafts | The Cogspire Mountains | 8-12 |  |  | bat_wings, gear_grease, clockwork_springs | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal |
| Thornback Mesa | The Rootlands Steppe | 8-12 |  |  | thorn_jerky, crow_eggs, dust_fluff | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal, grave_hide |
| Tidewick Reef | The Lanternmere Isles | 8-12 |  |  | kelp_crisps, sea_salt, lantern_oil, contraband_candy | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal, grave_hide |
| The Greying Fields | The Shrinking Marches | 10-14 | yes |  | bone_meal, contraband_candy, grey_lint, flour_sacks | sporecap_sage, mossbark, gravebloom, boneash_wood, copper_coil, spore_amber, iron_rebar, bone_opal, grave_hide |
| The Tollroad | The Shrinking Marches | 11-15 | yes |  | contraband_candy, mimic_teeth | gravebloom, boneash_wood, iron_rebar, bone_opal, grave_hide |
| Haggler's Flats | The Shrinking Marches | 12-16 | yes |  | sea_salt, bone_meal, dust_fluff, ecto_soda | gravebloom, boneash_wood, emberleaf, ember_oak, iron_rebar, bone_opal, emberite_ore, fire_garnet |
| The Wilted Orchard | The Shrinking Marches | 13-17 | yes | The Bone Pantry | orchard_cider, slime_jelly, bone_meal, bat_wings | gravebloom, boneash_wood, emberleaf, ember_oak, iron_rebar, bone_opal, emberite_ore, fire_garnet |
| Rimefrost Hollows | The Cold Chain | 15-19 |  |  | ice_cubes | gravebloom, boneash_wood, emberleaf, ember_oak, iron_rebar, bone_opal, emberite_ore, fire_garnet, scorched_hide |
| Dustmarket Ruins | The Clearance | 15-19 |  |  | dust_fluff, bone_meal | gravebloom, boneash_wood, emberleaf, ember_oak, iron_rebar, bone_opal, emberite_ore, fire_garnet |
| The Foothill Lots | The Cogspire Mountains | 16-21 |  | The Ember Warehouse | gear_grease, mimic_teeth, clockwork_springs | emberleaf, ember_oak, frostmint, lanternwood, emberite_ore, fire_garnet, frostsilver_ore, frost_sapphire, scorched_hide |
| The Icebox Steppe | The Cold Chain | 17-21 | yes |  | frost_cream, ice_cubes | emberleaf, ember_oak, frostmint, lanternwood, emberite_ore, fire_garnet, frostsilver_ore, frost_sapphire, scorched_hide, frostfur_hide |
| The Markdown Mire | The Clearance | 17-21 | yes |  | mire_eels, ecto_soda | emberleaf, ember_oak, frostmint, lanternwood, emberite_ore, fire_garnet, frostsilver_ore, frost_sapphire, scorched_hide |
| Ashen Outlet | The Clearance | 19-23 | yes |  | ember_coals, dragon_pepper | emberleaf, ember_oak, frostmint, lanternwood, emberite_ore, fire_garnet, frostsilver_ore, frost_sapphire, frostfur_hide |
| Coldstore Peaks | The Cold Chain | 20-24 |  | The Freezer Aisle | ice_cubes, frost_cream | frostmint, emberleaf, emberite_ore, fire_garnet, frostsilver_ore, frost_sapphire, frostfur_hide |
| The Vanishing Quarter | The Last Aisle | 21-25 | yes | The Lost & Found | vanishing_crumbs, mimic_teeth | frostmint, lanternwood, frostsilver_ore, frost_sapphire, frostfur_hide |
| Grimstock Crater | The Last Aisle | 22-25 | yes |  | crater_glass, dragon_pepper | frostmint, lanternwood, frostsilver_ore, frost_sapphire, frostfur_hide |
| The Endcap | The Last Aisle | 24-25 | yes | The Grand Closing | mimic_teeth, golden_coupon | lanternwood, frostsilver_ore |

## Monsters and crowd control

world.js has 191 monsters: 4-6 per zone (normals plus one **champion**, a named rare that a bounty quest
asks for), the dungeon trash and bosses, Grubb and his Repossessors. Each has a family, a level range inside
its zone's range, a rank (normal, champion, boss), abilities from the `ABILITIES` list, the goods it drops,
a skin if it can be skinned, and a model (an existing blockout where one fits, otherwise a new id listed in
MODELS.md under "Models the world needs").

CC on monsters lasts **2.5x** the base duration (players get the base), then diminishing returns per
SHARED-IDS.md. Resistance per family (resist = half duration, immune = none):

| Family | Stun | Root | Snare | Mez | Note |
|---|---|---|---|---|---|
| Vermin | normal | normal | normal | normal |  |
| Beast | normal | normal | normal | normal |  |
| Bird | normal | resist | normal | normal | flies: roots slip |
| Insect | normal | resist | normal | normal |  |
| Spider | normal | immune | resist | normal | walks on webs |
| Crustacean | resist | normal | normal | normal |  |
| Plant | normal | immune | resist | normal | already rooted, thanks |
| Fungal | normal | normal | normal | resist | half-asleep anyway |
| Ooze | immune | normal | normal | immune | no brain to stun or charm |
| Construct | normal | normal | resist | immune | no mind to mez |
| Elemental | normal | immune | normal | resist |  |
| Undead | resist | normal | normal | immune | the dead do not sleep |
| Spirit | resist | immune | immune | normal | incorporeal |
| Fae | normal | resist | normal | normal |  |
| Humanoid | normal | normal | normal | normal | the best mez targets |
| Shrunken | normal | normal | resist | normal | grey hollow things of the Shrink; mezzable, slippery; skin for Shrinkhide |
| Mimic | immune | normal | normal | normal | it is a box |
| Dragonkin | resist | normal | normal | resist |  |

Rank adjusts this: **champions** resist stuns; **bosses** are immune to stun and mez and resist roots and
snares. world.js stores the resolved table on every monster (`monster.cc`), and `ccMultFor(monster, kind)`
gives the final multiplier (2.5, 1.25 or 0).

What that does to play:

- **Humanoids and Shrunken are the mez targets.** Every dungeon puts a mezzable healer or caster in its
  packs (Hexwives, Unreturned Clerks, Late-Shift Temps, Vane Night Crew, Held-for-Later, Claim-Check
  Clerks, Doorbuster Devotees), and every boss with adds names the CC kind the adds take. world-check
  fails if a boss's adds are immune to the CC its mechanic asks for.
- **Undead and constructs can't be mezzed**, so the Bone Pantry and the Ember Warehouse lean on stuns and
  roots instead.
- **Plants and spiders shrug off roots**, spirits ignore roots and snares, oozes ignore stuns and mez,
  mimics ignore stuns.
- Monsters CC players too: Terrible Caw and Roar fear, Web and Net Throw root, Frostbolt and Sticky Spit
  snare, Headbutt and Flash Freeze stun, and the Shrunken "Count Off" (a mez that greys you out).
  Monsters with **Flee** run for help at 20% health: snare them. **Mend Ally** casters need an interrupt.

## Dungeons

Seven instances: one each at 5, 10, 15 and 20, two at 25, and a raid at 25. The five story dungeons use the
ids `js/story.js` expects (`dun_root_cellar` ... `dun_freezer_aisle`, final bosses `boss_root_king`,
`boss_mother_mycel`, `boss_lich`, `boss_forklift_wyrm`, `boss_freezerburn`). The Lost & Found and the Grand
Closing are extra endgame instances with no story act of their own.

| Dungeon | Level | Entrance | Bosses (HP, enrage) |
|---|---|---|---|
| The Root Cellar | 5 | The Middling Wood | Old Spudsworth, the Many-Eyed (17464, 210s); Mama Brine (19958, 240s); The Rotting Root King (24948, 300s) |
| The Fungal Deeps | 10 | Mycelmere Bog | Gillmaster Fenn (31046, 240s); The Puffball Choir (34927, 270s); Mother Mycel (42689, 330s) |
| The Bone Pantry | 15 | The Wilted Orchard | The Shelf-Stable Sentinel (47401, 270s); Gristle (52668, 300s); Osric, the Lich of the Late Shift (63202, 360s) |
| The Ember Warehouse | 20 | The Foothill Lots | Kindling Foreman Skorch (59875, 270s); The Pallet Colossus (66528, 300s); The Forklift Wyrm (79834, 360s) |
| The Freezer Aisle | 25 | Coldstore Peaks | Rimejaw (80388, 300s); Sister Slush (80388, 300s); Old Freezerburn (112543, 420s) |
| The Lost & Found | 25 | The Vanishing Quarter | The Odd Sock (80388, 300s); The Heap of Unclaimed Things (88427, 330s); Madam Claimtag (112543, 420s) |
| The Grand Closing (raid, 12) | 25 | The Endcap | The Doorbuster (232848, 420s); The Loss Leader (232848, 420s); The Liquidator (299376, 540s) |
wrote docs/world-map.svg
OK

**Why none of them can be soloed.** Each boss has an enrage timer and an HP figure from `bossHp()`: the
damage a group of six at that level does in 55% of the timer (a group's DPS counts as 4.2 players; the raid
as 8.4). One player at the dungeon level needs more than twice the timer, so a solo attempt hits the enrage.
On top of that every boss has at least one mechanic for each role: something only a tank survives, a
healing check, and adds or casts that need crowd control. world-check asserts the HP math and the role
coverage for every boss. These are the targets `js/combat.js` should hit; the HP numbers are in
`DUNGEONS[...].bosses[...].hp`.

### The Root Cellar (level 5)

**Entrance:** The Middling Wood (A trapdoor under the Founders' Stall in Brindlemarket). **Monsters:** levels 5-7. **Bring:** 1 tank, 1 healer, 4 DPS. Bring a mez or a stun. Hexwives heal; the Sproutling Guards are root-immune.

Something is hollowing out Brindlemarket from below. Every cellar in the market goes down a little too far, and they all end in the same place, where the vegetables nobody ate went grey inside.

- **The Pickling Racks**: 4 Cellar Rat (Rat swarms: AoE them down); 2 Brine Slime + 1 Cellar Hexwife (Mez the Hexwife; slimes split). Boss: Old Spudsworth, the Many-Eyed
- **The Brine Vats**: 3 Hollow Tater + 1 Cellar Hexwife (Hollow Taters "count" you: interrupt or kill fast). Boss: Mama Brine
- **The Root Throne**: 2 Spud Brute + 2 Sproutling Guard (Brutes stun the tank: healer, be ready). Boss: The Rotting Root King

**Old Spudsworth, the Many-Eyed** (`old_spudsworth`, HP 17464, enrage 210 s)

- *Mash* [tank]: A heavy two-hit combo on his target; anyone but the tank dies to it.
- *Starch Burst* [healer]: Group-wide damage every 25 s.
- *Tater Tots* [cc]: Rats pour out of his eyes and run for the healer. Mez, root or snare them.

**Mama Brine** (`mama_brine`, HP 19958, enrage 240 s)

- *Acid Coat* [tank]: Stacking armor melt on her target. The tank must hold her: if she turns to a DPS the stacks one-shot them.
- *Vinegar Bath* [healer]: Group-wide acid damage for 8 s every 40 s.
- *Pickle Jars* [cc]: At 66% and 33% she spits out two Brine Slimes that crawl back to merge and heal her. Root or snare them and burn them (oozes ignore stun and mez).

**The Rotting Root King** (`boss_root_king`, HP 24948, enrage 300 s)

- *Taproot Slam* [tank]: A huge hit that knocks back. The tank keeps a wall behind them so the King doesn't walk onto his throne pad, where he heals.
- *Rot Bloom* [healer]: A disease on three players at once. Cleanse it or heal through it; it jumps to a neighbor if left 10 s.
- *Sproutling Guards* [cc]: Two guards sprout at 50%. They are root-immune: mez or stun them until the King is dead.
- *Royal Decree* [cc]: A 3 s cast that heals him 15%. Interrupt it.

### The Fungal Deeps (level 10)

**Entrance:** Mycelmere Bog. **Monsters:** levels 10-12. **Bring:** 1 tank, 1 healer, 4 DPS. Two Unreturned Clerks per pack: bring a mezzer.

Old Returns' desk, where everything given away comes back. Nothing has come back in a year, and the Returns steward has gone mad waiting.

- **The Drain Tunnels**: 4 Deep Glowbat; 2 Unreturned Clerk + 2 Deep Sporeling (Mez one clerk, interrupt the other). Boss: Gillmaster Fenn
- **The Choir Cavern**: 1 Spore Hulk + 3 Deep Sporeling (Hulks explode on death: tank faces it away). Boss: The Puffball Choir
- **The Returns Desk**: 2 Unreturned Clerk + 1 Spore Hulk. Boss: Mother Mycel

**Gillmaster Fenn** (`gillmaster_fenn`, HP 31046, enrage 240 s)

- *Bodyguard* [tank]: Fenn calls two clerks and stands behind them. The tank drags him out of their circle.
- *Clerks* [cc]: Mez one, kill the other. Unmezzed, they heal Fenn for 10% a cast.
- *Rot Lullaby* [healer]: Sleeps a random player while spores tick on everyone. Cleanse the sleeper or heal through.

**The Puffball Choir** (`puffball_choir`, HP 34927, enrage 270 s)

- *Three Voices* [tank]: Three puffballs, one health pool. Each hits hard: the tank holds all three on one spot.
- *Harmony* [healer]: When all three sing together, heavy group damage for 6 s.
- *Break the Chord* [cc]: Stun or interrupt one singer when Harmony starts to cut it to a third.

**Mother Mycel** (`boss_mother_mycel`, HP 42689, enrage 330 s)

- *Root Crush* [tank]: A stacking hit; at 5 stacks the tank is rooted. The tank pops a cooldown at 4.
- *Spore Season* [healer]: Clouds cover half the room each minute. Constant damage on anyone in them.
- *Her Children* [cc]: Four sporelings walk to her to be "returned" (heals her 5% each). Stun, root and snare them; mez is resisted.
- *Drain* [cc]: A channeled drain on a random player. Interrupt it.

### The Bone Pantry (level 15)

**Entrance:** The Wilted Orchard. **Monsters:** levels 15-17. **Bring:** 1 tank, 1 healer, 4 DPS. Undead cannot be mezzed: stuns, roots and the living temps are your CC work.

The First Market's emergency larder, under the orchard crypt in the Shrinking Marches. Osric, the last clerk, is still on shift.

- **The Cold Stockroom**: 3 Shelf-Stocker Skeleton + 1 Late-Shift Temp (Mez the temp). Boss: The Shelf-Stable Sentinel
- **The Meat Locker**: 3 Pantry Ghoul; 2 Ectoplasm Spill + 1 Late-Shift Temp. Boss: Gristle
- **The Last Till**: 2 Late-Shift Temp + 2 Shelf-Stocker Skeleton. Boss: Osric, the Lich of the Late Shift

**The Shelf-Stable Sentinel** (`shelf_stable_sentinel`, HP 47401, enrage 270 s)

- *Shelf Life* [tank]: Gains armor every 20 s that only an armor-shred debuff removes. The tank keeps it up.
- *Shield Bash* [healer]: Stuns the tank; heavy hits follow. The healer pre-heals.
- *Restock* [cc]: Three skeletons step off the shelves. Root or stun them away from the healer; they can't be mezzed.

**Gristle** (`gristle`, HP 52668, enrage 300 s)

- *Two Butchers* [tank]: Gristle and Marrow fight together, each stacking a bleed on its own target. Tanks swap (a second plate class or a Wrangler pet holds one) every 5 stacks.
- *Shared Larder* [healer]: Within 10 m of each other they heal each other: keep them apart, which splits the healer between two tanks.
- *Feeding Frenzy* [cc]: Below 30% each enrages. Stun or root the one you are not killing so they don't meet.

**Osric, the Lich of the Late Shift** (`boss_lich`, HP 63202, enrage 360 s)

- *Overtime* [tank]: He summons the night staff on the tank's spot; the tank moves him off the circles.
- *Closing Announcement* [cc]: A 4 s cast that fears the group for 8 s. Interrupt it.
- *Drain the Till* [healer]: Drains three players at once. Heavy healing phase every 45 s.
- *Night Staff* [cc]: Living temps: mez them or they heal him.

### The Ember Warehouse (level 20)

**Entrance:** The Foothill Lots. **Monsters:** levels 20-22. **Bring:** 1 tank, 1 healer, 4 DPS. Fire resist helps. Night Crews must be mezzed.

Vane Consolidated Lot 1, in the Cogspire foothills. Vane's forklift has grown wings, and the warehouse has been burning since.

- **The Loading Dock**: 3 Warehouse Imp + 1 Vane Night Crew; 2 Ember Hound. Boss: Kindling Foreman Skorch
- **The Pallet Maze**: 2 Slag Golem; 2 Ember Hound + 1 Vane Night Crew; 3 Ember Whelp + 1 Vane Night Crew. Boss: The Pallet Colossus
- **The Forklift Bay**: 2 Ember Whelp + 1 Slag Golem; 2 Ember Hound + 2 Warehouse Imp. Boss: The Forklift Wyrm

**Kindling Foreman Skorch** (`kindling_foreman`, HP 59875, enrage 270 s)

- *Stoke* [tank]: Each hit on the tank stacks fire damage; the tank drags him through the sprinklers to put it out.
- *Crew Call* [cc]: Two Night Crew run in to shield him. Mez them; while shielded he is immune.
- *Flashover* [healer]: Room-wide fire every 30 s.

**The Pallet Colossus** (`pallet_colossus`, HP 66528, enrage 300 s)

- *Crush* [tank]: A huge hit that needs a tank cooldown every third swing.
- *Avalanche of Crates* [healer]: Falling crates hit random players hard.
- *Shed Pallets* [cc]: At 50% two Slag Golems break off. No mez: stun-lock and root them.

**The Forklift Wyrm** (`boss_forklift_wyrm`, HP 79834, enrage 360 s)

- *Tines* [tank]: Lifts the tank and throws them; a second player must taunt or the Wyrm runs free.
- *Forklift Charge* [cc]: Charges down an aisle. Snare or root it as the charge starts to cut it short, then kite it through the sprinklers.
- *Burning Aisles* [healer]: Leaves fire on the floor the group must cross. Healing check.
- *Whelp Clutch* [cc]: Three whelps hatch at 30%. Root them (mez is resisted) and AoE.

### The Freezer Aisle (level 25)

**Entrance:** Coldstore Peaks (The Walk-In, at the edge of the world). **Monsters:** levels 25-27. **Bring:** 1 tank, 1 healer, 4 DPS. Frost resist helps; one mezzer and one cleanser.

Where things are "held for later". Old Freezerburn guards it, and past him Prosper Vane sits frozen solid with both arms around Other Rock.

- **The Cold Hall**: 3 Freezer Frostling + 1 Held-for-Later. Boss: Rimejaw
- **The Slush Chapel**: 2 Held-for-Later + 1 Freezer-Burned Yeti. Boss: Sister Slush
- **The Deep Freeze**: 2 Freezer-Burned Yeti + 2 Freezer Frostling. Boss: Old Freezerburn

**Rimejaw** (`rimejaw`, HP 80388, enrage 300 s)

- *Frostbite* [tank]: Stacking slow on the tank; swap or cooldown at 6 stacks.
- *Avalanche Roar* [healer]: Group damage plus fear.
- *Pack* [cc]: Two yetis join at 50%: mez one, root the other.

**Sister Slush** (`sister_slush`, HP 80388, enrage 300 s)

- *Ice Ward* [tank]: A ward that reflects melee from the front; the tank turns her so the ward faces a wall.
- *Flash Freeze* [healer, cc]: Stuns two players. Cleanse or heal through; interrupt her follow-up Shatter.
- *Congregation* [cc]: Two Held-for-Later who heal her. Mez both.

**Old Freezerburn** (`boss_freezerburn`, HP 112543, enrage 420 s)

- *Lid Slam* [tank]: Slams his freezer lid on the tank: a huge hit every 15 s.
- *Stand in the Cold Aisle* [healer]: The room warms up and he gets stronger unless players stand in the cold aisle, which hurts. The healer keeps them alive in it.
- *Ice Cubes* [cc]: Frostlings that refreeze him if they reach the freezer. Stun or snare them (no roots on elementals).

### The Lost & Found (level 25)

**Entrance:** The Vanishing Quarter. **Monsters:** levels 25-27. **Bring:** 1 tank, 1 healer, 4 DPS. Spirits ignore roots and snares: bring stuns and a mezzer.

Everything that goes missing on the Long Counter ends up here: socks, umbrellas, keys, whole streets, and lately people. Madam Claimtag keeps it all.

- **The Umbrella Stand**: 4 Lost Umbrella Swarm; 2 Claim-Check Clerk + 1 Unclaimed Horror. Boss: The Odd Sock
- **The Heap**: 2 Unclaimed Horror + 1 Claim-Check Clerk. Boss: The Heap of Unclaimed Things
- **The Claim Desk**: 2 Claim-Check Clerk + 2 Lost Umbrella Swarm. Boss: Madam Claimtag

**The Odd Sock** (`odd_sock`, HP 80388, enrage 300 s)

- *Mismatched* [tank]: Splits in two; each is tanked apart or they pair back up and heal.
- *Static Cling* [healer]: Players linked in pairs share damage.
- *Lint* [cc]: Lint wisps drift to it to heal it: stun them (roots don't work on spirits).

**The Heap of Unclaimed Things** (`heap_of_unclaimed`, HP 88427, enrage 330 s)

- *Collapse* [tank]: Falls on whoever is in front. The tank keeps it facing a wall.
- *Sharp Objects* [healer]: Bleeds on random players.
- *Unclaimed* [cc]: Clerks come to claim it back and heal it: mez them.

**Madam Claimtag** (`madam_claimtag`, HP 112543, enrage 420 s)

- *Claim Ticket* [tank]: Tags the tank; after 10 s the tag pulls them into the Lost pile. A second player taunts for the 10 s it takes to escape.
- *Finders Keepers* [healer]: Steals a buff from every player and heals off them. Heavy healing check.
- *Lost Souls* [cc]: Mez the clerks before they file the group as lost (wipe at 3 files).
- *Last Call* [cc]: A long fear cast. Interrupt it.

### The Grand Closing (level 25, raid of 12)

**Entrance:** The Endcap. **Monsters:** levels 26-28. **Bring:** 2 tank, 3 healers, 7 DPS. Two groups of six. Two tanks, three healers, at least two mezzers.

Vane Consolidated's flagship, where the Liquidator has been running a closing-down sale on the whole world. The deals are to die for.

- **The Front Doors**: 3 Closing-Time Guard + 2 Doorbuster Devotee. Boss: The Doorbuster
- **The Dark Stockroom**: 4 Shadow Shopper + 2 Doorbuster Devotee. Boss: The Loss Leader
- **The Liquidation Floor**: 2 Closing-Time Guard + 3 Doorbuster Devotee. Boss: The Liquidator

**The Doorbuster** (`the_doorbuster`, HP 232848, enrage 420 s)

- *Ram* [tank]: Rams its tank across the room; the off-tank picks it up before it rams the healers.
- *Stampede* [healer]: Waves of shadow shoppers trample the raid.
- *Devotees* [cc]: Four devotees: mez two, kill two, swap.

**The Loss Leader** (`loss_leader`, HP 232848, enrage 420 s)

- *Vanish* [tank]: Disappears and reappears behind a random player. Tanks taunt it back within 3 s.
- *Shrinkage* [healer]: Steals 5% max health from the raid each minute until it dies.
- *Shadow Shoppers* [cc]: Spirits that drain healers. Stun-chain them (no roots).

**The Liquidator** (`the_liquidator`, HP 299376, enrage 540 s)

- *Final Markdown* [tank]: Stacking armor loss; tank swap at 4 stacks.
- *Everything Must Go* [healer]: Raid-wide damage that grows every phase.
- *Closing Staff* [cc]: Mez the staff it calls each phase.
- *Attention Shoppers* [cc]: Interrupt the announcement or the raid is feared for 10 s.

## Quests

**A hub levels you out of its zone** (Tim, 2026-12-25). Doing every one-off quest a zone offers, with only the kills
those quests ask for, takes a solo character from the zone's bottom level (or the level the zones before leave it at) to
its top, and then somebody in the hub sends you on to a named person in the next zone. 507 quests: 173 written in
world.js and 334 in `js/quest-lines.js` (the story and the epic legendary chains are separate, in js/story.js):

| Type | What you do | Pays | XP |
|---|---|---|---|
| `kill` | kill N of a monster | gold | 8% of a level; 5% to 15% in the zones' lines, more the higher the level |
| `collect` | bring N goods that a monster drops | gold + some goods back | the same |
| `deliver` | carry goods to an NPC in another zone (often across a border, which teaches trade routes), or to somebody else in the hub | gold | 7%, in the lines as `kill` |
| `gather` | bring N herbs, ore or wood (never part of a line: it needs a profession) | gold | 7% |
| `visit` | walk to a named place of the zone | some gold | 5% to 8% |
| `talk` | the way on: speak to somebody in the next zone | some gold | 5% |
| `bounty` | kill a zone champion | double gold | 14% |
| `shop_order` | stock and **sell N of a good in your own shop** | 1.4x gold | 6% (none when repeatable, as they all are now) |

- **Lines.** Every hub has two or more givers. A giver's line is a chain: the next quest opens when the one before it is
  handed in (`prereqs`), and most open two levels below their own, so there is always something and never everything.
  `js/quests.js` ZONE_LINE says which quests count.
- **The way on** (`crumb`, ROADS_ON in js/quest-lines.js) is offered when the hub's line is done or you reach the zone's
  top level, for as long as the next zone still has something to teach you. Several hubs offer a choice.
- A good that a quest sent you to a monster for is what that monster drops first, until you have enough.
- A new quest goes into js/quest-lines.js; then `node tools/gen-zone-quests.mjs` (into a **new** migration once
  20261225170000 is applied) and `node --test tools/quest-lines.test.mjs tools/quest-db.test.mjs`.

| Zone (`node tools/quest-sim.mjs`) | In at | Top | Out at | Of the XP needed | Quests | Kills | Quests' share of the XP |
|---|---|---|---|---|---|---|---|
| furrowfield | 1 | 5 | 5.3 | 119% | 10 | 47 | 26% |
| millbrook_downs | 5 | 9 | 9.4 | 117% | 14 | 77 | 43% |
| scarecrow_ridge | 9 | 12 | 12.1 | 106% | 12 | 64 | 51% |
| gillshade_glen | 1 | 5 | 5.4 | 125% | 10 | 49 | 26% |
| puffcap_thicket | 5 | 9 | 9.4 | 116% | 13 | 74 | 40% |
| mycelmere_bog | 9 | 12 | 12.5 | 126% | 14 | 74 | 51% |
| tinker_terraces | 1 | 5 | 5.4 | 124% | 10 | 49 | 26% |
| slagstep_pass | 5 | 9 | 9.2 | 108% | 13 | 71 | 40% |
| whistling_shafts | 9 | 12 | 12.5 | 123% | 13 | 77 | 50% |
| foothill_lots | 16 | 21 | 21.1 | 103% | 21 | 153 | 60% |
| tuskgrass_plains | 1 | 5 | 5.3 | 117% | 10 | 44 | 25% |
| truffle_barrows | 5 | 9 | 9.2 | 111% | 13 | 74 | 40% |
| thornback_mesa | 9 | 12 | 12.4 | 117% | 12 | 74 | 47% |
| dewdrop_isle | 1 | 5 | 5.3 | 117% | 10 | 44 | 25% |
| moonpetal_isle | 5 | 9 | 9.4 | 116% | 14 | 73 | 42% |
| tidewick_reef | 9 | 12 | 12.6 | 127% | 13 | 77 | 49% |
| middling_wood | 5 | 9 | 9.5 | 121% | 15 | 79 | 41% |
| greying_fields | 12 | 14 | 14.4 | 127% | 11 | 64 | 58% |
| the_tollroad | 12 | 15 | 15.3 | 113% | 14 | 77 | 57% |
| haggler_flats | 12 | 16 | 16.4 | 116% | 17 | 114 | 55% |
| wilted_orchard | 14 | 17 | 17.1 | 104% | 14 | 80 | 59% |
| rimefrost_hollows | 15 | 19 | 19.5 | 115% | 19 | 124 | 61% |
| icebox_steppe | 19 | 21 | 21.1 | 104% | 11 | 67 | 66% |
| coldstore_peaks | 21 | 24 | 24.5 | 122% | 18 | 113 | 70% |
| dustmarket_ruins | 16 | 19 | 19.1 | 103% | 14 | 90 | 60% |
| markdown_mire | 17 | 21 | 21.3 | 110% | 18 | 134 | 60% |
| ashen_outlet | 19 | 23 | 23.2 | 107% | 19 | 123 | 65% |
| vanishing_quarter | 21 | 25 | 25.0 | 100% | 21 | 159 | 64% |
| grimstock_crater | 23 | 25 | 25.0 | 100% | 13 | 94 | 69% |
| the_endcap | 24 | 25 | 25.0 | 116% | 6 | 31 | 78% |

- **Givers are your customers.** Every quest giver is a townsperson flagged `becomesCustomer`: finish their
  quest and they start shopping at your store.
- **Repeatables** (marked `repeatable`) pay gold and goods and **no XP**, at every level band: shop orders
  in each capital, gathering orders, collect orders, the Brindlemarket bounty board. They are the money
  loop for crafters and shopkeepers.
- **Level-25 dailies** (marked `daily`, minimum level 25) pay 1.5x gold plus endgame goods (Vanishing
  Crumbs, Crater Glass, Gilded Coupons): kill and bounty dailies in the contested endgame zones, gathering
  runs for Frostsilver and Lanternwood, shop orders for Everfrost Cubes, Mire Eels and Mimic Teeth, a
  dungeon contract on Madam Claimtag, and a picket line on Vane's enforcers. On PvP servers the "Contested
  Ground" daily adds bonus gold for player kills in contested zones.
- Gold per quest: `(6 + 3L + L^2/4) x type multiplier` (x1.5 for dailies). A level-10 kill quest pays 61
  gold; a level-25 daily bounty pays 712.

## XP

- `xpForKill(monsterLevel, playerLevel, { rank, groupSize, dungeon })`: a same-level normal kill is worth
  `10 + 5L`. Monsters above you give +10% per level (up to +40%); below you, -18% per level, and nothing at
  5 or more levels below (4 at level 5 and under). Champions give 3x, bosses 10x, dungeon trash 2x. Groups
  split the XP with a bonus of +15% per extra member (a group of six each get 29% of a solo kill, but kill
  much faster and pull elites).
- `xpForWork(kind, jobLevel, playerLevel)`: a share (`XP_FROM`) of a same-level kill. Gathering (`GATHER_WORK`: herbs, ore,
  wood, farm harvests, skinning, picking and identifying mushrooms, fishing) pays four times its share
  (`GATHER_XP_MULT`), so a herb of your level is worth two kills; crafting and cooking pay the plain share. Collecting from
  animals pays none. A picked mushroom counts as at most one tier above your level's.
- `xpToLevel(n)`: `(10 + 5n) x (10 + 4(n-1) + 0.1(n-1)^2)`, the XP of a same-level kill times the number of
  kills that level should take.

| Level | XP to next | XP per same-level kill | Kills to level | One-off quests | Quest XP on offer |
|---|---|---|---|---|---|
| 1 | 150 | 18 | 9 | 10 | 100 |
| 2 | 280 | 24 | 12 | 10 | 180 |
| 3 | 450 | 30 | 15 | 13 | 391 |
| 4 | 690 | 36 | 20 | 15 | 625 |
| 5 | 980 | 42 | 24 | 30 | 2385 |
| 6 | 1320 | 48 | 28 | 20 | 2560 |
| 7 | 1710 | 54 | 32 | 26 | 4174 |
| 8 | 2150 | 60 | 36 | 21 | 4800 |
| 9 | 2640 | 66 | 40 | 32 | 7075 |
| 10 | 3240 | 72 | 45 | 17 | 6321 |
| 11 | 3900 | 78 | 50 | 25 | 9984 |
| 12 | 4620 | 84 | 55 | 24 | 11369 |
| 13 | 5400 | 90 | 60 | 11 | 6264 |
| 14 | 6320 | 96 | 66 | 16 | 10305 |
| 15 | 7310 | 102 | 72 | 16 | 12944 |
| 16 | 8370 | 108 | 78 | 15 | 12980 |
| 17 | 9500 | 114 | 84 | 18 | 16340 |
| 18 | 10700 | 120 | 90 | 20 | 23861 |
| 19 | 11970 | 126 | 95 | 22 | 29815 |
| 20 | 13420 | 132 | 102 | 17 | 25770 |
| 21 | 14950 | 138 | 109 | 23 | 35288 |
| 22 | 16560 | 144 | 115 | 13 | 25338 |
| 23 | 18250 | 150 | 122 | 24 | 47821 |
| 24 | 20150 | 156 | 130 | 27 | 67914 |

**Kills to level, by band** (same-level normal kills, solo): levels 1-5: 93 kills; 6-10: 216; 11-15: 363;
16-20: 536; 21-25: 569. About 1,780 kills from 1 to 25, roughly 15 hours at 30 s a kill, less in groups and
dungeons. Total XP from 1 to 25: 165,030.

World quests pay a percent of the level the player is in (`QUEST_XP_PCT`, `lineXpPct`), fading once outgrown
(`QUEST_FADE`). The last two columns count every zone, and nobody does every zone: what one path gives is in the table
under Quests. From about a quarter of the XP in the first zones it grows to two thirds in the last, where ten kills are a
smaller part of a level.

## Gathering and goods

- Every zone's herb and ore nodes follow its level tier (tier = ceil(level / 5)), using the material ids in
  `js/items.js` (Cellar Thyme ... Frostmint, Crate Pine ... Lanternwood, Tin Scrap ... Frostsilver, gems,
  hides). world-check cross-checks the ids and tiers against items.js.
- 33 goods in `WORLD_GOODS`: the seven from `js/data.js` (same ids and fair prices) and 26 new ones, from
  Rat Tails (6) and Flour Sacks (8) up to Crater Glass (55) and the Gilded Coupon (120). Each zone's goods
  give its shoppers something local to stock: truffles from the Barrows, cider from the Orchard, Yeti Cream
  from the Icebox, Vanishing Crumbs from the Quarter.

## Notes for the other modules

- **combat.js:** boss HP targets and enrage timers are in `DUNGEONS[].bosses[]` (`hp`, `enrageSec`) and
  `TWO_ROCKS`; `playerDps(L) = 8 + 4L` is the solo-DPS assumption behind them. CC multipliers:
  `ccMultFor(monster, kind)`.
- **story.js:** monster ids there carry a `mon_` prefix (`mon_weevil_rat`); here the monster id is the same
  without it (`weevil_rat`), because `mon_` is the model prefix. `STORY_MONSTERS` maps them and
  `monsterById()` accepts either. World bosses from story.js are placed in `WORLD_BOSS_ZONES`.
- **items.js:** gathering node ids are its MATERIALS ids. Goods ids are shared with data.js.
- **Models:** new models are listed in MODELS.md, "Models the world needs". Grubb reuses the Endgame boss
  GLB; `rock_a` and `rock_b` are the two rocks.

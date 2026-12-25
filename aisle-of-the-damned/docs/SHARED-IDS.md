# Shared ids (every module and the database use these exactly)

## Core numbers
- Max level **25**. XP comes mainly from **killing monsters**; quests give gold/goods and a share of the player's own level in XP.
- Group size **6** (tank, healer, 3–4 DPS). Dungeons at levels **5, 10, 15, 20, 25**,
  each tuned so a solo player of that level cannot clear it.
- Server capacity **128**; rulesets `pve` and `pvp`.
- Bag **25** slots, **6** protected (bag of saving).

## Races (each starts in its own region of the world)
| id | Name | Home region |
|---|---|---|
| hearthfolk | Hearthfolk (humans, market towns) | The Breadbasket Vale |
| mosskin | Mosskin (fungal folk) | Sporewood |
| brassborn | Brassborn (clockwork dwarves) | The Cogspire Mountains |
| tuskling | Tusklings (boar-folk) | The Rootlands Steppe |
| glimmerfae | Glimmerfae (small fae) | The Lanternmere Isles |

All 10 classes are open to all races in v1.

## Classes, armor, primary stats
| id | Armor | Primary stats | Weapon slots |
|---|---|---|---|
| bouncer | plate | str, sta | main_hand (1h), off_hand (shield) |
| butcher | plate | str, sta | main_hand (2h) |
| shift_lead | plate | str, wis | main_hand (1h), off_hand (shield) |
| shoplifter | leather | agi | main_hand, off_hand (dagger) |
| stocker | leather | agi | main_hand, ranged |
| greeter | leather | wis, cha | main_hand, **instrument** |
| mender | mail | wis | main_hand, off_hand (relic) |
| wrangler | mail | agi, wis | main_hand (2h), ranged |
| hexer | cloth | int | main_hand (staff) or main_hand+off_hand (tome) |
| auditor | cloth | int | main_hand, off_hand (tome) |

Items roll only stats some class that can wear that armor/weapon actually uses:
cloth never rolls str/agi; plate never rolls int; plate rolls wis and a little healing
power only through the Shift Lead (Bouncer/Butcher-only items never get healing power);
spell power only on cloth, caster weapons and jewelry. Bags are a fixed 25 slots, so
tailors make cloth armor, not bags.

## Gear slots
head, shoulders, chest, hands, waist, legs, feet, neck, ring_1, ring_2, trinket,
main_hand, off_hand, ranged, instrument

## Stats
str, agi, int, wis, cha, sta, armor, attack_power, spell_power, healing_power, crit,
haste, resist_cc (shorter CC on you)

## Rarity (WoW-style colors)
| id | Color |
|---|---|
| poor | gray |
| common | white |
| uncommon | green |
| rare | blue |
| epic | purple |
| legendary | orange |
| masterwork | yellow: crafted items of quality 100–101 |

Items never bind: worn gear can be sold in your shop or traded. The NPC vendor buys at a
small fraction of the fair market price (about 15%), so player shops are always better.

## PvP servers
More and better loot: about +30% drop chance and a better chance at the next rarity up.
Price of that: on death, everything outside the 6 protected bag slots drops for the killer.

## Crowd control
- Against monsters CC lasts **2.5×** the base duration; against players it uses the base
  (short) duration.
- Diminishing returns per CC category per target: full, ½, ¼, then immune for 15 s;
  the counter resets 15 s after the last application. E.g. a 10 s mez in PvP, then 5 s,
  then 2.5 s, then immune.
- Kinds (each its own DR category): stun, mez, root, snare, silence, **fear**. Fear is a real
  fear: the target can't act and runs straight away from whoever feared it; it breaks after
  soaking 12% of max health (mez breaks on any damage, root at 8%). Grubb's Roar and the
  Terrible Caw (scarecrows, spirits, the lich) are fears; constructs and oozes are immune,
  undead resist, bosses are immune.

## Professions (one primary at a time, any number of secondaries)
Primary: armorsmith (plate, mail), weaponsmith, tailor (cloth, bags), leatherworker
(leather), alchemist (potions, poisons), jeweler (rings, necks, trinkets), luthier
(instruments, ranged).
Secondary (gathering): herbalism, mining, skinning, salvaging (break looted gear and
monster goods into crafting parts, so loot feeds every craft).
Mycology (secondary, knowledge): anyone picks `unidentified_mushroom`, which never stacks and hides
its kind. A mycologist identifies it into one of 25 `myco_*` kinds (5 classes × 5 tiers, docs/ITEMS.md).
Fishing (secondary): 25 `fish_*` catches (junk, river, lake, prize, trophy × 5 tiers), source `fishing`, use
`fish_<class>`. Cooking (secondary, 0..300, no quality): 30 `dish_*` consumables (effect `meal`), recipes
`cooking:<dish without dish_>:<level>`, pantry goods `cooking_salt`, `cooking_oil`, `flour` (use `pantry`), and Trade
Order crates `trade_cooking_<level>`. All in js/items.js; docs/ITEMS.md "Fishing and Cooking".
Crafted gear rolls a quality: 94–101. Each point adds to the item's bonus; 100 and 101
are masterwork (yellow), and only max-skill crafters can roll 101.

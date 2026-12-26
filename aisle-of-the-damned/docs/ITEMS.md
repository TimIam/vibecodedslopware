# Items, loot and crafting

Code: [`js/items.js`](../js/items.js) (pure ES module, browser and node, every roll takes a seeded
rng such as `rng(seed)` from `js/rng.js`). Check: `node aisle-of-the-damned/tools/items-check.mjs`
(simulates 440k kills / ~124k gear drops plus ~7k crafts, exits 1 on any failure).
Ids are the ones in [SHARED-IDS.md](SHARED-IDS.md).

## Slots per class

Every class fills head, shoulders, chest, hands, waist, legs, feet, neck, ring_1, ring_2 and
trinket. Each class wears **only its own armor type** (that is what keeps stats relevant).
Held slots:

| Class | Armor | main_hand | off_hand | ranged | instrument |
|---|---|---|---|---|---|
| bouncer | plate | sword, mace | shield | | |
| butcher | plate | great_weapon (2h) | | | |
| shift_lead | plate | sword, mace | shield | | |
| shoplifter | leather | dagger, sword | dagger | | |
| stocker | leather | dagger, sword | | bow, thrown | |
| greeter | leather | dagger, mace | | | lute, horn, drum |
| mender | mail | mace, wand | relic | | |
| wrangler | mail | great_weapon (2h) | | bow, thrown | |
| hexer | cloth | staff (2h), wand | tome | | |
| auditor | cloth | wand | tome | | |

`canEquip(classId, item, slot)`, `slotsForClass(classId)`, `equippersOf(item)`, `fitsSlots(item)`.
Rings fit either ring slot; daggers fit off_hand only for the shoplifter.

## Rarity

| id | Color | Stat lines | Stat budget | Price multiple | Where |
|---|---|---|---|---|---|
| poor | gray `#9d9d9d` | 0 | 0.6× | 0.25× | drops |
| common | white `#ffffff` | 1 | 1.0× | 1× | drops |
| uncommon | green `#1eff00` | 2 | 1.25× | 2.2× | drops, crafted q94–95 |
| rare | blue `#0070dd` | 3 | 1.55× | 5× | drops, crafted q96–99 |
| epic | purple `#a335ee` | 4 | 1.9× | 12× | drops |
| legendary | orange `#ff8000` | 5 | 2.4× | 30× | drops (weight ramps in up to level 15) |
| masterwork | yellow `#ffd100` | 4 (+1 or +2) | 2.0× × quality | 18× | **crafted only**, quality 100–101 |

Names: poor items get a sorry prefix (*Dented Tin-Can Hard Hat*), common is the plain base
name, uncommon/rare add a suffix from the biggest stat (*Ironlink Grips of Store Policy*),
epic a brand prefix (*Name-Brand Freezer-Door Greaves of Heavy Lifting*), legendary an owner
(*The Regional Manager's Freezer-Door Breastplate*), crafted *Masterwork ...*. Base names
change every 5 levels (tier 1–5): plate goes Tin-Can → Shopping-Cart → Freezer-Door →
Forklift-Forged → Vault-Grade; cloth Paper-Bag → Dish-Towel → Velvet-Rope → Spidersilk →
Moonweave; and so on for leather, mail, every weapon type and jewelry.

## Stat rules (Tim's rule: only stats your class can use)

Each class has a `uses` list in `CLASS_GEAR` (primary stats from SHARED-IDS plus the
secondaries it gets value from). Every drop picks a **profile**: one class that can equip it.
Stats then roll only from that class's list, so the item always suits at least one wearer,
and the first stat line is always one of that class's primary stats.

- Cloth (hexer, auditor) never rolls str or agi; leather and mail never roll str, int or
  spell power; plate never rolls int or spell power.
- Healing power only on items a mender, greeter or shift_lead can use. Shift_lead plate can
  roll wis and *a little* healing power (half size). This comes out of the class table,
  not a special case. Plate rolled for a bouncer or butcher never has healing power, and
  neither does anything only tanks/warriors can use.
- Spell power only on cloth, caster weapons (wand, staff, tome) or jewelry.
- Instruments are greeter-only, so they roll only greeter stats (wis, cha, sta,
  healing power, haste, crit, resist_cc).
- Bonus `armor` as a stat only on armor and shields.
- Jewelry and trinkets fit every class, so their profile can be any class.

`statViolation(item)` returns the broken rule or null. The check tool also has its own
independent copy of these rules and runs both on every drop and every crafted item.

Stat size: budget = (3 + 1.6 × level) × slot weight × rarity budget × quality multiplier,
split across the lines (primary line ×1.5). Ratings (crit, haste, resist_cc) cost 1.6
budget points each, powers 0.5–0.6, base stats 1 (sta 0.8). Slot weights: chest/legs 1.0,
head 0.9, shoulders 0.75, hands/waist/feet 0.7, ring/neck 0.6, trinket 0.7, 1h 1.0, 2h 1.6,
off-hands 0.6, ranged 0.7, instruments 1.0. Armor pieces also get base armor (cloth 1,
leather 2, mail 3.2, plate 4.5 × (4 + 2 × level) × slot weight); weapons get damage,
speed and dps (2h ×1.35, caster weapons ×0.6).

## Loot tables

`rollLoot({ monsterLevel, monsterRank, ruleset, rng, forClass? })` → `{ gear, mats, drops }`.
Item level is the monster's ±1 (bosses +1), clamped 1–25.

| Rank | Gear chance per kill (PvE) | Materials |
|---|---|---|
| normal | 10% | 35% for one stack |
| champion | 55%, plus 15% for a second | 80% |
| boss | 1 guaranteed from the boss-rare table + 3 rolls at 50% | 2 stacks + 50% for a third |

Rarity weights (%), legendary scaled by min(1, level/15):

| Table | poor | common | uncommon | rare | epic | legendary |
|---|---|---|---|---|---|---|
| normal | 38 | 36 | 19 | 5.5 | 1.3 | 0.2 |
| champion | 10 | 30 | 38 | 17 | 4.2 | 0.8 |
| boss extra rolls | 0 | 10 | 35 | 38 | 14 | 3 |
| boss guaranteed | | | | 75 | 21 | 4 |

Base mix: 60% armor, 15% jewelry, 25% weapons/held items. Material drops: cloth scraps for the
level's tier (60%), Glimmer Dust (25%), Essence of Markdown (level 8+), Clearance Crystal
(level 15+).

**PvP servers** (the price is that a PvP death drops your 19 unprotected bag slots): every
drop chance ×1.3, a 12% chance to bump each drop's rarity one tier, and bosses get a 30%
chance at a second guaranteed rare+. Measured by the check: 1.30× gear per kill overall
(normal 1.30, champion 1.28, boss 1.30), 1.26× material stacks.

Measured rarity split from the check (440k kills, levels 1–25):

| Ruleset / rank | gear per kill | poor | common | uncommon | rare | epic | legendary |
|---|---|---|---|---|---|---|---|
| PvE normal | 0.100 | 37.7 | 35.7 | 19.4 | 5.7 | 1.3 | 0.13 |
| PvE champion | 0.706 | 10.0 | 30.4 | 38.1 | 16.9 | 3.9 | 0.67 |
| PvE boss | 2.50 | 0 | 6.0 | 21.3 | 53.4 | 16.8 | 2.5 |
| PvP normal | 0.130 | 33.7 | 35.9 | 21.1 | 7.4 | 1.7 | 0.23 |
| PvP champion | 0.905 | 8.8 | 27.5 | 37.4 | 19.4 | 6.0 | 0.98 |
| PvP boss | 3.25 | 0 | 5.3 | 19.3 | 50.2 | 20.6 | 4.6 |

## Prices and selling

- **No binding, ever.** Every item has `tradable: true, bound: false`. Worn gear can go
  on your shop's armor rack, be traded, or be sold.
- `fairPrice(item)`: gear = (10 + 3 × level^1.5) × rarity price multiple × slot weight ×
  quality multiplier (+8% per bonus stat line). Items also carry `item.fair`, which the shop
  code already reads. Materials have a fixed fair price per unit; consumables are priced off
  their materials.
- `vendorPrice(item)` = 15% of fair (minimum 1). The NPC vendor exists to clear junk;
  selling in a player shop always pays more. The check measures 15.01% overall.

Example fair / vendor prices for a chest piece:

| Level | poor | common | uncommon | rare | epic | legendary | masterwork q100 |
|---|---|---|---|---|---|---|---|
| 1 | 3 / 1 | 13 / 2 | 29 / 4 | 65 / 10 | 156 / 23 | 390 / 59 | 278 / 42 |
| 10 | 26 / 4 | 105 / 16 | 231 / 35 | 524 / 79 | 1258 / 189 | 3146 / 472 | 2243 / 336 |
| 25 | 96 / 14 | 385 / 58 | 847 / 127 | 1925 / 289 | 4620 / 693 | 11550 / 1733 | 8233 / 1235 |

## Professions

**One primary at a time** (`setPrimary` switching to another resets skill to 0), skill 0–500.
Any number of secondaries, skill 0–300.

| Primary | Makes | Recipes |
|---|---|---|
| armorsmith | plate and mail, all 7 armor slots | 126 |
| weaponsmith | sword, mace, dagger, great weapon, shield | 45 |
| tailor | cloth, all 7 slots, and tomes | 72 |
| leatherworker | leather, all 7 slots | 63 |
| alchemist | Restock Tonic (heal), Double-Shift Elixir (sta), Fine-Print Draught (int), Calm-Down Soda (resist_cc), Clearance Poison, Pepper Spray Flask | 46 |
| jeweler | neck, ring, trinket, relic | 36 |
| luthier | lute, horn, drum, bow, thrown, staff, wand | 63 |

Recipes come at levels 1, 4, 7, 10, 13, 16, 19, 22, 25; required skill = 15 × (level − 1)
(0 to 360), so a 500 crafter has room to over-skill even the top recipes. Skill-up chance is
100% at the requirement, fades over the next 60 points and never drops under 5% below the cap
(`SKILL_UP.craft`), so the 45 points to the next recipe level are always crossable and the last stretch
from the top recipes to 500 is a slow grind, not a wall. Gathering and salvaging skill-ups work the same
way over 80 points (`SKILL_UP.gather`; tiers are 60 apart). When crafting gear you can pick
which class the stats are tailored for (`craft(recipe, crafter, rng, { forClass })`).
`craft` does not remove materials: the caller checks `hasMats(recipe, counts)` and takes them.

| Secondary | Gives | Notes |
|---|---|---|
| herbalism | herbs (Cellar Thyme → Frostmint), 35% chance of wood (Crate Pine → Lanternwood) | wood feeds luthier, weaponsmith, shields |
| mining | ore (Tin Scrap → Frostsilver Ore), 12–20% gem (Cloudy Quartz → Frost Sapphire) | gems feed jeweler, staves, wands |
| skinning | hides (Scrappy → Frostfur), 30% Sinew String | sinew strings instruments and bows |
| fishing | fish from any water, and junk | fish feed cooking and the fridge; see below |
| cooking | meals from fish, herbs and food mushrooms | the only secondary with recipes; see below |
| salvaging | gear → its base material (plate/mail/weapons → ore, leather → hide, cloth/tomes → cloth, bows/staves/instruments → wood, jewelry/relics → gems) plus Glimmer Dust (uncommon+), Essence of Markdown (rare+), Clearance Crystal (epic+); monster goods → alchemy reagents (Slime Jelly → Slime Gel, Bat Wings → Wing Membrane, Mushroom Caps → Spore Powder, Bone Meal → Bone Dust, Ecto Soda → Ecto Essence, Dragon Pepper → Pepper Oil, Mimic Teeth → Mimic Enamel) | this is how loot feeds every craft |

Node / item tier t needs secondary skill 60 × (t − 1). Cloth comes from monster drops and
salvaging. Thread, vials, flux and varnish are sold by NPC suppliers. Gear recipes from
level 10 need Glimmer Dust and from level 19 also Essence of Markdown, so high-end crafting
runs on salvaged loot. The check confirms every recipe material can be gathered, salvaged or
looted.

## Mycology

Mycology is a secondary profession made of knowledge, not gathering. Anyone, with or without it, picks
**Wild Mushrooms** (zone nodes, `kind: 'mushroom'`: about 30% as many as the herb and ore nodes in Sporewood,
8% elsewhere). Every pick is one **Unidentified Mushroom** (`unidentified_mushroom`). It never stacks, and it looks
the same to every player: one name, one text, one flat price (fair 5g, so a vendor pays 1g). What it really is was
rolled when it was picked, by the tier of the ground it grew on (`rollMushroomKind`), and it stays sealed. Offline
`item.spore` holds the kind as a salted index. Online the item carries nothing: the server's `aotd.mushroom_secrets`
holds the kind, and no player can read that table.

On the ground they are `js/mushroom-models.js`: 15 wild species, three a tier. Tiers 1 to 3 are mushrooms that really
exist (fly agaric, penny bun, parasol; indigo milk cap, violet webcap, shaggy ink cap; veiled lady, bleeding tooth, a
glowing ghost fungus); tiers 4 and 5 are mythical (Emberheart, Watcher's Eye, Skybreaker; Rimeglass, Nightsky, Moon
Medusa). The species comes from the patch's position, never from the kind, so a patch cannot be read for its worth. A
dropped mushroom lies there as a mushroom too, and an unidentified one always looks the same. Pictures:
`tools/art/mushroom-sheet.mjs` (every species) and `tools/art/mushroom-ingame.mjs` (each in a zone of its tier).

Each of the 5 tiers has one kind of each class, so there are 25 kinds (`myco_*` materials, source `mycology`):

| Class | Weight | Value | Mycology to identify | Tier 1 … tier 5 |
|---|---|---|---|---|
| dud | 30% | 1g | 60 × (t − 1) | Soggy Bracket … Frostbitten Fluff |
| food | 30% | 1.5 × tier fair | 60 × (t − 1) | Cellar Button … Snowcap Enoki |
| reagent | 20% | 2.5 × tier fair | 60 × (t − 1) | Gillshade Glowcap … Lantern Gill |
| poison | 14% | 1 × tier fair | 60 × (t − 1) | False Button … Frost Deathcap |
| rare | 6% | 10 × tier fair | 60 × (t − 1) + 25 | Golden Chanterelle (30g) … Last-Aisle Morel (280g) |

An unknown mushroom is worth about 5.6g on average in tier 1, then 10.4, 19.1, 30.7 and 47.6g in tiers 2 to 5
(`mushroomExpectedValue`), but it always sells for its flat 5g. That gap is the gamble, and it is the
mycologist's margin.

- **Identify** (`identifyMushroom`, Crafting window → Mycology, or double-click it in the bag): a mycologist whose
  skill reaches the kind's requirement turns it into the real mushroom and rolls a gathering skill-up against that
  requirement (`SKILL_UP.gather`). Below the requirement it stays unknown and says only "needs Mycology N".
  A brand-new mycologist (0) can identify tier-1 commons, but tier-1 rares need 25. Real mushrooms stack to 10 and
  count as produce (a shelf or a produce bin takes them).
- **The mycologist's eye** (`mycoRead`): on any unidentified mushroom (your bag, a trade, someone's shelf), a
  mycologist at the requirement sees its kind and value. The shop list shows it as "your eye: Golden Chanterelle
  ~30g"; everyone else sees only "Unidentified Mushroom". Below the requirement the eye reads only the skill it
  needs. A non-mycologist sees "Only a mycologist can tell what it is."
- Shops: NPC shoppers and vendors treat every unknown mushroom as the flat 5g. Neighbours' stores (`restockNeighbor`)
  and the offline world's bot stores each keep two of them from their own level band, priced 1 to 2.5 times flat.

## Fishing and Cooking

Two more secondaries (0 to 300, free to learn, any number at once). Rules: `items.js`. Play: `game.js` (`castLine`,
`reelIn`, eating). Server: `supabase/migrations/20261221200000_aotd_fishing_cooking.sql`. Looks: `fishing-view.js` (rod,
bobber, camp fire, bowl), `ui-fishing.js` (panel, craft window pages), `ui-icons-food.js` (icons).

**Fishing.** Stand within 7 m of any water (a river, lake, pond or bay, or the town's river) and press the interact key.
A bite comes after 4 to 8 s and lasts 2.5 s; press again in that time to land it. Reeling early, walking off, casting,
taking damage or missing the bite loses the cast, never an item. The numbers are `FISHING`; `castSecs` (3.5) is the server's
least time between catches. Water has the tier of its zone's middle level (the town is tier 1), needs skill 60 × (t − 1),
and may be at most one tier over your own level's.

Each tier has five catches (`FISH`, materials `fish_*`, source `fishing`). The weight runs from the first number at the
water's own skill to the second at 60 or more over it. Rivers never give lake fish, nor other water river fish.

| Class | Weight | Value | Goes in | Tier 1 … tier 5 |
|---|---|---|---|---|
| junk | 16 → 6 | 1g | | Soggy Flip-Flop … Block of Old Ice |
| river | 60 → 58 | 1 × tier fair | fry, feast | Drainpipe Minnow … Frostfin Char |
| lake | 60 → 58 | 1 × tier fair | stew, feast | Cellar Carp … Icepond Whitefish |
| prize | 20 → 29 | 2.5 × tier fair | supper | Coupon Trout … Lantern Cod |
| trophy | 4 → 7 | 8 × tier fair | feast | Golden Guppy (24g) … Last-Aisle Leviathan (224g) |

**Cooking.** Six dishes a tier from the water and the wild (`DISHES`; two more from the farm are below, recipes `cooking:<dish>:<level>`), at levels 3, 8, 13, 18 and 23.
A dish has no quality roll, so `craft` returns `quality: null` and dishes stack to 10. Skill needed is 60 × (t − 1) plus
the extra below. Skill-ups follow the gathering rule. Salt, oil and flour come from any supplier.

| Dish | Extra skill | Made of | Heals | Well Fed |
|---|---|---|---|---|
| stew | 0 | lake fish, herb, salt | 40% | Stamina |
| fry | 5 | river fish, oil, flour | 40% | Attack Power |
| soup | 10 | 2 herbs, salt | 40% | Healing Power |
| pie | 20 | food mushroom (Mycology), flour, oil | 40% | Spell Power |
| supper | 30 | prize fish, herb, oil | 50% | Composure, Stamina |
| feast | 45 | trophy, lake and river fish, 2 herbs, salt | 60% | Attack Power, Stamina, Composure |

At dish level L: power is 6 + 0.6L, Stamina 2 + 0.5L, Composure 4 + 0.5L (rounded).

**Eating** (`CONSUMABLE_USE.meal`): click the dish in the bag. You sit still and out of combat for 8 s while it heals its
share of your maximum health, then you are Well Fed for 15 minutes. One meal at a time; it runs beside elixirs. The dish
is gone from the first bite, so moving or being hit wastes the rest.

**Selling.** Fish and dishes are chilled: a fridge or a shelf takes them. A dish is worth 1.25 × its ingredients + 1g.
Boxed Lunches (`cooking:trade:<level>`, up to level 19) are Cooking's Trade Orders: supplies in, full price from any
vendor, on the 10 s clock every craft shares.

XP is `W.xpForWork`: `fish` for every catch, junk included, `cook` for a dish, `craft` for a boxed-lunch order.
A catch pays four times its base share, like all gathering (`GATHER_XP_MULT`); dishes and orders do not.

## Farming and Lumberjacking

Two more secondaries (0 to 300). Rules: `farming.js` and docs/FARMING.md. Items: `items.js`. Words, supply groups and dish
headings: `ui-goods.js`. Models: `farm-goods.js`, `farm-parts.js` and `dish-models.js`; the icons are photographs of those models
(`assets/food/farm.webp` and `dishes.webp`, made by `tools/art/food-portraits.mjs --only farm` or `dish`).

**Lumberjacking** fells trees for the five woods the weaponsmith and the luthier use, at skill 60 × (tier − 1).

| Material | Ids | Fair | For | Shelf kind |
|---|---|---|---|---|
| root | `crop_lumpy_potato` … `crop_frost_radish` | tier fair (3, 6, 11, 18, 28) | plant it as it is, eat, feed | produce |
| crop | `crop_crooked_carrot` … `crop_snow_pea` | tier fair | roasts, feed | produce |
| fruit | `crop_bruised_apple` … `crop_glacier_peach` | 1.3 × | crumbles | produce |
| seed, herb seed | `seed_*` | see `items.js` | a bed at home | produce |
| sapling | `sapling_*` | 8 × | a tree hole at home | produce |
| milk, wool, compost | `farm_milk`, `farm_wool`, `farm_compost` | 8g, 10g, 6g | crumbles; the tailor; 2 more from a harvest | chilled, dry, dry |
| hay, lead | `hay_bale`, `livestock_lead` | 2g, 10g, any supplier | feeds an animal a day; brings one home | dry |

Shelf kinds are the client's own (`data.js` `itemKind`); the server only tells goods from gear.

**Two more dishes a tier** (40 in all). Selling and eating are as above.

| Dish | Extra skill | Made of | Heals |
|---|---|---|---|
| roast | 15 | 2 roots, crop, oil | 45% |
| crumble | 35 | 2 fruit, milk, flour | 50% |

**Wool Blanket** (`tailor:wool_blanket:4`): 3 wool and 1 thread; any vendor pays its full 36g, on the clock Trade Orders share.

**Shops.** `shop.js` `farmStock(tier)` gives every neighbour, and the offline bots, up to three things off a farm in free slots.

**What a yard earns:** `node tools/farm-econ.mjs`, a real day at two visits, everything sold at fair, against an hour of level-25 play.

## Crafted quality

Every crafted item rolls a quality from 94 to 101 (`qualityOdds(skill, reqSkill)` gives the
exact odds). The lean is min(1, (skill − requirement) / 200): the further you are over a
recipe, the better the roll. 100 is masterwork; **101 is only possible at skill 500**.

| Quality | Stat / armor / damage multiplier | Extra stat line | Rarity |
|---|---|---|---|
| 94 | ×1.00 | | uncommon |
| 95 | ×1.01 | | uncommon |
| 96 | ×1.02 | | rare |
| 97 | ×1.03 | | rare |
| 98 | ×1.04 | | rare |
| 99 | ×1.05 | 30% chance of +1 | rare |
| 100 | ×1.10 | 50% chance of +1 | masterwork |
| 101 | ×1.15 | +1 always, 25% chance of +2 | masterwork |

Consumables scale potency by the same multiplier.

Measured distribution (50k rolls per row, %):

| Recipe | Skill | 94 | 95 | 96 | 97 | 98 | 99 | 100 | 101 | mean |
|---|---|---|---|---|---|---|---|---|---|---|
| L1 | 0 | 30.1 | 24.6 | 19.9 | 13.2 | 7.9 | 4.0 | 0.4 | 0 | 95.58 |
| L1 | 100 | 16.6 | 16.7 | 17.7 | 18.2 | 17.0 | 11.7 | 2.2 | 0 | 96.46 |
| L1 | 250 | 3.8 | 8.7 | 15.2 | 23.2 | 25.7 | 19.3 | 4.0 | 0 | 97.32 |
| L1 | 500 | 3.7 | 8.4 | 15.0 | 22.2 | 25.3 | 18.9 | 3.9 | 2.6 | 97.42 |
| L13 | 180 | 29.8 | 24.9 | 20.0 | 12.9 | 7.9 | 4.2 | 0.4 | 0 | 95.58 |
| L13 | 300 | 14.2 | 15.2 | 17.0 | 19.1 | 18.7 | 13.3 | 2.6 | 0 | 96.63 |
| L13 | 500 | 3.7 | 8.3 | 15.0 | 22.8 | 25.3 | 18.5 | 3.8 | 2.5 | 97.41 |
| L25 | 360 | 29.8 | 24.9 | 20.0 | 13.1 | 8.0 | 3.9 | 0.4 | 0 | 95.58 |
| L25 | 450 | 18.0 | 17.3 | 17.6 | 17.7 | 16.2 | 11.1 | 2.1 | 0 | 96.38 |
| L25 | 499 | 11.5 | 13.5 | 16.8 | 20.0 | 20.6 | 14.7 | 2.9 | 0 | 96.80 |
| L25 | 500 | 11.3 | 13.1 | 16.4 | 19.7 | 20.3 | 14.3 | 2.9 | 1.9 | 96.89 |

## API summary

`rollLoot`, `makeItem(r, { base, level, rarity, profile, quality, crafter })`, `fairPrice`,
`vendorPrice`, `statViolation`, `canEquip`, `slotsForClass`, `equippersOf`, `fitsSlots`,
`itemTooltip`, `makeMat`, `mergeMats`, `newCrafter`, `setPrimary`, `craft`, `qualityOdds`,
`rollQuality`, `hasMats`, `gather`, `salvage`; data: `CLASS_GEAR`, `WEAPON_TYPES`, `BASES`,
`RARITIES`, `LOOT_WEIGHTS`, `DROP_CHANCE`, `PVP`, `MATERIALS`, `PROFESSIONS`, `RECIPES`,
`CONSUMABLES`, `QUALITY`.

Item shape: `{ uid, type: 'gear', base, kind, slot, armorType, weaponType, level, reqLevel,
rarity, color, profile, stats, armor?, damage?, dps?, hands?, crafted?, quality?, crafter?,
name, fair, tradable: true, bound: false }`. Materials: `{ type: 'mat', id, name, qty, fair }`.

Note: `js/data.js` still has the older prototype rarities (Generic ... Limited Edition) and
`makeGear`. This module replaces them for the MMO; the shop code keeps working because items
carry `type: 'gear'` and `fair`.

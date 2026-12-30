# Aisle of the Damned — design

Working title. An isometric action RPG where the loot you tear out of the dungeon is the
stock for the store you run in town. Three games' worth of loops, stacked:

| Layer | Feels like | What you do |
|---|---|---|
| Dungeon | Diablo-style ARPG | Click-to-move, skill bar, packs of monsters, loot explosions, randomized floors |
| World | MMO-style overworld | A hub town, zones with quests, a class and talent tree, rare spawns, raid-style bosses |
| Shop | Moonlighter + supermarket sim | Lay out shelves and aisles, set prices, stock from your stash, hire staff, run the till |

Everything below is original: setting, names, classes, monsters and art are ours.

## The pitch in one line

You are a dungeon delver who opened a grocery store, because adventuring doesn't pay rent
but selling **Bat Wings (2 for $5)** does.

## Core loop

```
  NIGHT: delve ──► loot (gear + "goods") ──► carry back (limited bag)
     ▲                                               │
     │                                               ▼
  upgrade gear, ◄── profit ◄── DAY: stock shelves, price, open doors,
  shop, staff                    customers shop, staff work, you work the till
```

- **Night** is the ARPG run. You pick a zone and a floor depth. Every kill drops gear
  (for you) and **goods** (for the shop). Bags are small and goods are bulky, so every
  run ends with a packing decision: sell-able stock or upgrades for yourself.
- **Day** is the store. Doors open, customers walk in, browse aisles, react to prices,
  queue at the checkout. You can work the register yourself (a timing minigame: scan,
  bag, make change) or leave it to staff and go back to the dungeon early.
- The day/night split is soft: once you have staff, the shop runs while you delve, and
  you read the receipt when you come home. That's the "idle" payoff.

## Dungeon (the Diablo layer)

- **Camera:** fixed isometric, 3/4 top-down, around 50° pitch.
- **Control:** click or WASD to move, 1–6 skill bar, left-click selects an enemy, right-click or the attack button (Shift+R) attacks it, a skill key goes to whoever is under the pointer if it is for them, potion key. Your own attack never starts a fight, you do: it stops when the enemy evades or loses interest, when you hide, hold it with something a blow would break or are out of reach for 3 s, and Tab or a skill with no target takes only enemies already in the fight.
- **Floors:** handmade room tiles stitched by a generator: entrance, 4–8 combat rooms,
  1 treasure room, 1 elite room, stairs down. Boss every 5th floor.
- **Monsters** come in packs with one champion (affixes: *Fast*, *Bulk-Sized*,
  *Clearance*, *Expired* — expired monsters explode on death).
- **Loot rarities (WoW-style colors):** poor gray, common white, uncommon green, rare
  blue, epic purple, legendary orange, plus yellow masterwork for top-quality crafts.
  Lots of random gear drops with rolled stats, and every stat on an item is one some
  class that can wear it actually uses (no strength on cloth, no healing on plate tank
  gear). Fifteen gear slots, including main hand, off hand, ranged and an instrument
  slot for the Greeter. Full rules in [ITEMS.md](ITEMS.md).
- **No binding:** anything you loot or wear can be sold in your shop or traded. The NPC
  vendor pays only about 15% of what players would, so your shop is where the money is.
- **Goods** drop as crates and sacks: Slime Jelly, Bat Wings, Mushroom Caps, Bone Meal,
  Ectoplasm Soda, Dragon Peppers, Mimic Teeth. Each zone has its own goods, and rarer
  goods come from deeper floors and elites.

## World (the MMO layer)

- **Hub town: Brindlemarket.** Your store, a blacksmith, a guild hall (class trainer and
  talents), a supplier (buy fixtures), a job board (hire staff), the dungeon gates.
- **Zones** unlock in order, each with a theme, its own goods, 6–10 quests and one raid
  boss:
  1. **The Root Cellar** — giant vegetables, rats, slimes. Boss: *The Rotting Root King*.
  2. **Fungal Deeps** — mushrooms and spore beasts. Boss: *Mother Mycel*.
  3. **The Bone Pantry** — skeletons and ghouls. Boss: *Lich of the Late Shift*.
  4. **Ember Warehouse** — fire imps, golems. Boss: *The Forklift Wyrm*.
  5. **The Freezer Aisle** — frost creatures. Boss: *Old Freezerburn*.
- **Classes:** ten, built on the role structure of the old three-realm RvR MMOs (tanks,
  healers, CC casters, stealthers, bards, pet classes). Full sheet with abilities,
  talents and duel balance results in [CLASSES.md](CLASSES.md).

  | Class | Role | Signature control |
  |---|---|---|
  | Bouncer | Shield tank, guards allies | **Snare** |
  | Butcher | Two-hand warrior, top melee damage | **Snare** |
  | Shift Lead | Heavy hybrid, auras, off-heal | **Snare** |
  | Shoplifter | Stealth rogue: opener stun, Garrote, poisons, vanish | Stun from stealth |
  | Stocker | Ranged physical, kiting, crate turret | Knockback |
  | Hexer | Caster nuker, curses and DoTs | — |
  | Auditor | Crowd-control caster | Mesmerize, interrupt |
  | Mender | Main healer, cleanse, resurrect | **Root** |
  | Greeter | Bard support: speed and regen songs | **Root**, short mez |
  | Wrangler | Pet class (cart golem or a tamed monster) | Pet snare |

  Rule: tanks and warriors snare, healers and supports root, and a tank alone should
  struggle to kill a healer (heals, roots, speed, a short immunity). CC has diminishing
  returns and an immunity window afterwards.
- **Quests** are mostly delivered by townsfolk who are also your customers: fill a quest
  and that customer starts shopping at your store and buying more.
- **Raid bosses** have mechanics (stand in the cold aisle, interrupt the lich's
  "closing announcement", kite the forklift). Solo, with AI-hired staff as party members
  later on — your cashier can come fight.

## Shop (the Moonlighter + supermarket-sim layer)

- **Floor plan:** grid store you lay out freely. Place shelves, fridges, end-cap
  displays, bins, a produce stand, checkout counters, a door, decor.
- **Expansion:** buy the lot next door to widen the store; unlock a back room (storage)
  and a second floor later.
- **Stocking:** drag goods from your stash to shelf slots. Each fixture holds certain
  goods (fridges for Ectoplasm Soda, bins for Mushroom Caps, armor racks for spare gear).
- **Pricing (the Moonlighter part):** each item has a hidden fair price. You set a
  price, customers react with an emote (😍 cheap / 🙂 fair / 😐 pricey / 😡 robbery). You
  learn the fair price from reactions and it's written in your ledger. Demand shifts:
  too much of one good floods the market and the price drops for a few days.
- **Customers:** townsfolk, adventurers, and a few monsters in disguise. Each has a
  budget, a shopping list and patience. Long queues and empty shelves cost reputation.
  Shoplifters show up; guards (or you) chase them down.
- **Staff (the supermarket-sim part):** hire from the job board. Each has stats
  (speed, charm, honesty) and a wage.
  - **Cashier** works a register.
  - **Stocker** refills shelves from the back room.
  - **Janitor** cleans spills (slime leaks from the jelly aisle).
  - **Guard** stops shoplifters.
  - **Barker** stands outside and pulls in foot traffic.
  - Staff level up, can ask for raises, and can be taken into the dungeon as companions.
- **Store rating** (1–5 stars) from cleanliness, stock, prices, queue length. Rating
  sets how many customers come and unlocks better suppliers.

## MMO layer

The game is an online persistent world, not single player. Backend: Supabase (Postgres in
its own `aotd` schema, Realtime broadcast channels for movement and combat). Details in
[BACKEND.md](BACKEND.md).

- **Servers:** 128 players per server. Joining puts you on the first server of your
  chosen ruleset with room; when every one is full a new one opens (PvE-1, PvE-2, ...,
  PvP-1, PvP-2, ...). Characters live on one server.
- **Two rulesets:**
  - **PvE** servers: no player killing. Dying leaves your unprotected items in your body; only you can
    loot it, and after 30 minutes the bank keeps them (the Lost and Found).
  - **PvP** servers: anyone outside town can kill anyone. Any death leaves a body anyone can loot, so
    the race back is on; after 30 minutes it rots away.
  - **You fly back as a ghost** (js/ghost.js): die in a field (or to a player) and you wake as a ghost. Monsters do not see it,
    nobody can hurt it, and all it can do is fly (js/fly.js): twice your walking speed, up to a ceiling 21 m over the zone's
    highest ground, through trees and walls. The jump key climbs, the trolley's key (X) goes down, and with the mouse turning the camera forward
    goes where you look. At your body you come alive with half health and your things. Where you woke
    you can also come alive on the spot, for one more death's gear wear. The look is a placeholder (js/ghost-view.js).
- **Bag of saving:** the bag has **50 slots**. You choose **6 protected slots** (shown with
  a lock). On any death, whatever sits in those 6 stays with you when you resurrect;
  everything in the other 19 slots stays in your body where you fell (js/corpse.js: only
  you can loot it on PvE, anyone on PvP). Equipped gear never drops. So every run is a
  question of what you're willing to carry home unprotected.
- **Player housing = your shop:** every character gets a house plot on their server,
  and the store is the ground floor. Other players walk in, browse your shelves and buy
  at your prices, live or while you're offline (your hired staff run the till).
  Gold moves through a server-side purchase that checks the money and the bag space
  together, so nothing can be duplicated.
- **Player market dynamics:** your competitors are real players' shops down the street.
  Prices you set compete with theirs, and the NPC customers' "fair price" drifts with
  what the server's shops are charging.
- **Character creation:** pick a race, a class, a name and a server type. The server step
  spells out the rules before you commit: PvP gives about 30% more loot and better odds
  of higher rarities, and the cost is losing everything in your 19 unprotected bag slots
  to whoever kills you.
- **World and leveling:** max level 25. Five races, each starting in its own region of a
  large continent, with contested zones where the races meet. XP comes mostly from
  killing monsters and working up to tougher zones; quests mainly pay gold and goods to
  keep the economy moving, and after 25 repeatable and daily quests take over. Dungeons
  at levels 5, 10, 15, 20 and 25, each built for a group of up to 6 (tank, healer, DPS)
  and not soloable at its level. Details in [WORLD.md](WORLD.md).
- **Crowd control:** lasts 2.5× as long on monsters as on players. Diminishing returns
  per CC type: full, half, quarter, then immune for 15 s (a 10 s mez becomes 5, then 2.5).
- **Crafting:** one primary profession at a time (armorsmith, weaponsmith, tailor,
  leatherworker, alchemist, jeweler, luthier) plus gathering secondaries (herbalism,
  mining, skinning, salvaging). Crafted gear rolls a quality from 94 to 101, and each
  point adds bonus. 100–101 is yellow masterwork, and only maxed crafters can roll 101.
- **Groups and raids:** parties of up to 6. Hired staff fill empty party slots for solo
  players outside dungeons.

## Economy

- Money flows: dungeon goods → shelves → sales → wages, rent, fixtures, gear upgrades,
  talent respecs.
- Daily rent and wages are the pressure that keeps you delving.
- Gear can be sold too (armor racks), which is how bad drops become money.
- Commission system (later): customers order a specific Premium item; you go get it.
- Crafting orders (`js/commission.js`): on servers with agents, the computer players pay crafters to make things for them.

## Progression milestones

1. Day 1: tiny corner stall, one shelf, you at the till. Root Cellar floors 1–5.
2. First hire (cashier) frees you to delve during the day.
3. First expansion, fridges, Fungal Deeps.
4. Store reaches 3 stars, supplier tier 2, second floor of the store.
5. Late game: full supermarket, five staff roles, zone 5, the Freezerburn raid.

## Look

- Stylized low-poly 3D, chunky silhouettes that read from an isometric camera, warm
  dungeon lighting against a bright cartoon store. Hand-painted-feel textures with flat
  colors underneath, so the blockouts in this folder already carry the palette.
- Dungeon: dark stone, glowing goods. Store: bright tile floors, fluorescent strip lights,
  price tags that pop.

## Tech plan (when it gets built)

- three.js in the browser like the site's other 3D games, GLB assets built from Blender
  scripts (see `tools/build_blockouts.py`), Steam later through the Electron launcher
  path the Endgame games use.
- One scene per mode (dungeon floor, town, store) sharing the character and item models.
- Headless test hooks under `window.__ad` like the other games.

## Open questions for Tim

- Title: *Aisle of the Damned* is a placeholder.
- PvP servers need an authoritative game server to validate kills; until then the
  backend trusts the killer's report within limits (see BACKEND.md).
- How much the till minigame matters versus pure management.

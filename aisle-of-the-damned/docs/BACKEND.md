# Aisle of the Damned: backend

The MMO's persistent state lives in Supabase (Postgres + Auth + Realtime), in its own schema
`aotd` so it cannot collide with the other apps in the shared project.

| File | What it is |
|---|---|
| `supabase/migrations/20261218120000_aotd_mmo.sql` | Schema, rules, RPCs, RLS, realtime policies. **Applied and frozen**: never edited again (the check pins its hash) |
| `supabase/migrations/20261220120000_aotd_mmo_fixes.sql` | The follow-up, run after it: world.js levels, items.js stack sizes and skill-ups, minted quest rewards, legendaries and unlocks, consumables, the Bag of Holding On, the Register of First Sale, item provenance, and the current generated seed |
| `supabase/migrations/20261221210000_aotd_town_merchants.sql` | Town merchants: `market_stands` (where each counter stands), `market_goods` (every offer with its exact stats and price) and `buy_market`. **Applied.** The catalogue mirrors `js/market.js` and the zone layout: when either changes, `tools/market.test.mjs` fails, and a new migration must replace both tables with the output of `tools/market-data.mjs` |
| `supabase/migrations/20261225120000_aotd_buy_back.sql` | Buying back: the `buyback` table, `buyback_list`, `buy_back`, and `sell_to_vendor` that fills the list. **Not applied yet**; without it the game hides the Buy back page. Checked by `tools/backend-buyback.mjs`. |
| `supabase/migrations/20261227140000_aotd_trade.sql` | Trading face to face: `trades` and its RPCs, and dealing with agents (`agent_deals`, `agent_trade`, `agent_deal`). **Not applied yet**; without it a trade request says it could not be done, and nothing else changes. Checked by `tools/backend-swap.mjs` |
| `supabase/migrations/20261229210000_aotd_commissions.sql` | Crafting orders of the agents: `commissions`, `dishes_cooked`, the `commission_*` RPCs, and `craft_item` counting dishes. **Live since 2026-12-29**; without it the Crafting orders tab says nobody takes orders here |
| `supabase/migrations/20261230150000_aotd_trade_dungeon.sql` | Two players of one group trade in the dungeon they share: `trade_rooms`, `trade_inside`, and `trade_why` that goes by it. **Live since 2026-12-30.** Without it two players in a dungeon are told they are not in the same place, unless they were side by side outdoors. Checked by `tools/backend-swap.mjs` |
| `supabase/migrations/20261230200000_aotd_ghost_flight.sql` | Ghosts fly on PvP servers: `field_fly(character, zone, x, z)`, the table `ghost_flights` and a trigger on `field_players` that ends a flight. Up to 14 m a second through whatever stands there, for 31 minutes after a death, until the player is in the open again. `field_path` is unchanged. **Not applied yet (30 December 2026).** It goes before the game that uses it; without it ghosts on PvP servers walk as before. Checked by `tools/backend-fly.mjs` |
| `aisle-of-the-damned/tools/gen-backend-seed.mjs` | Writes the reference data from the game modules into the newest migration (the follow-up) |
| `aisle-of-the-damned/js/net.js` | Browser client: RPCs, realtime channels, offline mode, and the adapter `js/online.js` calls |
| `aisle-of-the-damned/tools/backend-check.mjs` | `node aisle-of-the-damned/tools/backend-check.mjs`: static SQL checks over both migrations, seed freshness, the server's gear check against everything items.js makes, an offline playthrough, and (with PGlite) both migrations run on real Postgres and compared with items.js and world.js |
| `aisle-of-the-damned/tools/playthrough.mjs` | A headless bot that plays the offline game from character creation to the Spare Key (and a legendary chain with `--legendary`) and reports where it gets stuck |

**Source of truth.** `js/items.js` (written up in `docs/ITEMS.md`) owns every item rule, including stack
sizes (`STACK_MAX`: 10 a slot), profession skill-ups (`SKILL_UP`) and how quest rewards and legendaries are
built; `js/world.js` owns the level curve (`XP_TO_LEVEL`, `levelForXp`); `docs/SHARED-IDS.md` owns the ids.
The SQL is a port of them, and the numbers and tables it needs are not typed into the SQL by hand: they
are generated.

**The two original migrations.** The first one is applied (parts of it are live), so it is never edited: a change to the
backend goes into a new migration that runs after it. `20261220120000_aotd_mmo_fixes.sql` is that file. It
only uses `create or replace function`, `add column if not exists` and `create table if not exists`, so it
is safe to run twice (the one constraint it replaces is swapped inside a guarded `do` block), and it ends by
taking PUBLIC execute back from its new functions and re-issuing the player grant list: the first
migration's RPCs plus `use_consumable` and `set_goods_slot`. What it changes:

- `aotd.level_for_xp` walks world.js's `XP_TO_LEVEL` (config `xp_to_level`) where the first migration
  used `floor(sqrt(xp / 100)) + 1`; `aotd.xp_to_level(level)` is world.js `xpToLevel`.
- `item_defs.max_qty` is items.js `STACK_MAX` (10) where it was 20 for goods and 200 for materials. Stacks
  that were already bigger are left alone; nothing tops them up further.
- `aotd.skill_up_chance` is items.js `SKILL_UP`; `craft_item` and `gather_skill_up` use it. The old windows
  (40 crafting points, 50 gathering, no floor) were shorter than the gap to the next recipe level (45) and
  the next gathering tier (60), so no profession could ever leave its first tier.
- `aotd.quests.xp` (flat XP for world.js quests), `aotd.legendaries` (story.js `LEGENDARIES`), `aotd.unlocks`
  (what a character has earned that is not a bag item), and a `turn_in_quest` that mints (below).
- `load_character` also returns `unlocks`.
- Round 3: `use_consumable` and `aotd.consumable_cooldowns` (Consumables, below); the Bag of Holding On
  (`characters.goods_slot`, `set_goods_slot`, 52 bag slots, the bounty in `report_kill`); the Register of
  First Sale in `settle_shop` (`houses.tips_day`, `tips_paid`); `items.looted_by` and `sales.self_looted`
  (Provenance, below); `listed_days` and `owner_level` on shops. `free_bag_slot`, `item_json`, `char_json`,
  `give_gear`, `give_stack`, `move_item`, `set_protected_slots`, `claim_loot`, `house_json`, `list_houses`,
  `buy_from_shop`, `settle_shop` and `report_kill` are replaced whole with the same signatures.

## Reference data is generated

`node aisle-of-the-damned/tools/gen-backend-seed.mjs` rewrites the block between
`-- BEGIN GENERATED SEED` and `-- END GENERATED SEED` in the newest migration (the follow-up; the first
migration keeps the block it was applied with) from:

| Source | Rows |
|---|---|
| `js/items.js` | `config` (max level 25, primary skill cap 500, gathering cap 300, vendor rate 0.15, PvP drop bonus 0.30 from `PVP.dropMult`, the quality-odds tables), `classes` gear columns (`CLASS_GEAR`: armor, weapon types per hand, `uses`, `scale`), `stat_cost`, `rarities`, `quality` (94..101), `weapon_types`, `bases` (all 45), materials and consumables in `item_defs`, `recipes` (all ~450, with their materials) |
| `js/items.js` too | `config` `stack_max`, `skill_up`, `reward_prefix`, `legendary_stat_mult`, `consumable_use` (`CONSUMABLE_USE`); `item_defs.max_qty` from `STACK_MAX` |
| `js/net.js` `RULES` (from `js/economy.js`) | `config` `bag_slots_holding_on` (52; `bag_slots`, 50, from `20261229170000_aotd_bag.sql`), `goods_slot_bounty` (`ECON.bounty`), `register_tip` (`ECON.registerTip`: `pct`, `capPerDay`). Change them in economy.js and run the generator again |
| `js/world.js` | `config` `xp_to_level` (`XP_TO_LEVEL`, the XP from level n to n + 1) |
| `js/story.js` | `legendaries` (id, name, class, the items.js base of a gear legendary, slot, effect text) |
| `js/classes.js` | class names and roles |
| `js/story.js` | `races`, `quests` (every questline in `ALL_QUESTLINES`: level, race/class, prerequisites, gold, xp percent, reward items and title) |
| `js/world.js` | `quests` too: every world quest in `QUESTS` (leveling, economy, repeatables, the level-25 dailies): `min_level` from `minLevel`, gold, `xp_pct` = its `QUEST_XP_PCT` of the player's level (0 for repeatable and daily work), goods as `reward_goods` `[[id, qty]]`, `repeat` once/repeatable/daily. Both tables of rows come from net.js `questRows()`, which offline mode plays too |
| `js/data.js` | shop goods (`GOODS`) and their fair prices |

`STAT_COST`, `SLOT_WEIGHT` and the `Q_LOW`/`Q_HIGH` odds are private in items.js; the generator reads
them from its source text. The block is `INSERT ... ON CONFLICT DO UPDATE`, so after launch a
regenerated block can be copied into a new migration as-is (rows removed from the modules are not
deleted). `backend-check` fails when the block is stale, so a change to items.js, story.js or data.js
shows up as a failing check until the generator is rerun. The check also fails if any story.js
questline or world.js quest id is missing from the seed. (The three placeholder dailies that used to sit
after the block are gone: world.js has thirteen level-25 dailies.)

## Release configuration

The original forageAI project already has the full base schema, fixes, guest isolation, defeat confirmation, price check, live duel, field combat, field classes, field movement, terrain and sight migrations. SQL was applied directly without migration history entries. Do not replay these migrations on it. Guest sign-in is project-wide. Restrictive policies isolate the existing non-game tables. Keep future tables and functions isolated too.

For a fresh project, apply the eleven aotd migrations in timestamp order. Keep the exposed schema list and the authenticator role's pgrst.db_schemas setting in sync (public, graphql_public, aotd). The production host supplies the public client configuration. Append ?offline to play locally without guest sign-in.

For online purchases use buy_at_price so the server checks the quoted price under lock. Only the server can authorize PvP deaths. The field combat migration supersedes the earlier duel API.

1. Verify the schema and grants.
2. Dashboard, Project Settings, Data API: add `aotd` to **Exposed schemas**. The client calls
   PostgREST with `Content-Profile: aotd` / `Accept-Profile: aotd`; without this every call is a 406.
3. Authentication, Providers: enable **Anonymous sign-ins**.
4. Optional: with pg_cron, `select cron.schedule('aotd-sweep', '*/5 * * * *', $$select aotd.sweep()$$);`.
5. Give the page the project URL and publishable key: `window.AOTD_SUPABASE = { url, key }`, or
   `<meta name="aotd-supabase-url">` and `<meta name="aotd-supabase-key">`. With none, the game runs offline.

SQL test locally: `npm i --prefix <scratch dir> @electric-sql/pglite`, then
`AOTD_PGLITE=<scratch dir>/node_modules/@electric-sql/pglite node aisle-of-the-damned/tools/backend-check.mjs`.
The check runs the first migration, then the follow-up twice, and plays the RPCs.

## The model

```
servers (PvE-1, PvP-1, PvP-2 ...)            capacity 128
  presence        one row per signed-in user: server, character, heartbeat time (stale after 2 min)
  characters      user, server, name (unique per server), race, class, level 1..25, xp, gold >= 0,
                  protected_slots (exactly 6 of 0..24), goods_slot (the Bag of Holding On's seventh, or null),
                  position, zone, kill/death bookkeeping
    items         every item instance; container bag(0..24, 0..26 with the Bag of Holding On) | bank(0..79) |
                  cart(0..7, the Wrangler's Cart Golem; 20261221140000_aotd_cart.sql) | equip | shelf | corpse; looted_by = who looted it (null when it was not looted)
    unlocks       story items and the legendaries that are not gear (the register, the bag)
    consumable_cooldowns   when each category (potion, flask ...) is ready again
    equipment     15 gear slots -> item
    professions   one primary (skill 0..500, resets on switch) + any secondaries (gathering, lumberjacking, farming, mycology, fishing, cooking; 0..300)
    fishing_clock when each character last landed a catch (20261221200000_aotd_fishing_cooking.sql; no grants)
    farm_plots, farm_animals, farm_clock, farm_plants   the yard behind the store (20261224180000_aotd_farming.sql; no grants): what grows, who grazes, the last catch, what can be planted
    quest_progress
    houses        one per character: plot number, store grid size, settle clocks, the Register's tips today
      fixtures    kind, x, y, rot on the store grid (trigger: inside the grid, no overlaps)
      listings    item on a fixture shelf slot at a price, listed_at
      staff       cashier / stocker / janitor / guard / barker, wage per hour
  corpses         PvP drops: killer, killer-only-until (+60 s), expires (+15 min)
  groups, group_members (<= 6), group_invites (2 min)
sales             ledger: player | npc | vendor sales, with fair value, price, paid and self_looted
kills             PvP log
reference (generated): config, races, classes, stat_cost, rarities, quality, weapon_types, bases,
                  item_defs, recipes, quests;  fixture_kinds (backend-only)
```

**Items** use items.js's shape. Gear: `base` (`plate_head` ... `cloth_feet`, `neck`, `ring`, `trinket`,
or a weapon type: `sword`, `mace`, `dagger`, `great_weapon`, `wand`, `staff`, `shield`, `tome`,
`relic`, `bow`, `thrown`, `lute`, `horn`, `drum`), `level`, `rarity` (`poor`, `common`, `uncommon`, `rare`,
`epic`, `legendary`, `masterwork`), `profile` (the class the stats were rolled for), `stats`, and for
crafted gear `quality` 94..101 and `crafter`. `display` carries the client-derived armor rating and
weapon damage for showing; no rule reads it. Goods, materials and consumables point at `item_defs`
and stack. Nothing binds.

**Fair price** (`aotd.fair_value`, a trigger keeps `items.value` in step; clients can't write it) is
items.js `fairPrice`: gear `(10 + 3 x level^1.5) x rarity value x slot weight x quality multiplier x
(1 + 0.08 per extra stat line)`, rounded like `Math.round`; materials and goods `fair x qty`; crafted
consumables `max(2, round(recipe material cost x 0.75 x quality multiplier))` per unit;
dishes their own `item_defs.fair` per unit. The check
compares it with `fairPrice` item by item. Two deliberate differences: items.js's `fairPrice` returns a
goods or consumable item's per-unit price, while the server prices the whole stack (`x qty`), because
stacks are what get shelved, sold and dropped.

**Gear check** (`aotd.gear_violation`, used on every looted piece) is items.js `statViolation`
(cloth never str/agi; leather/mail never str; non-cloth armor never int/spell power; healing power only
on items a Mender, Greeter or Shift Lead can use and never on a Bouncer/Butcher-profile item, which is
how plate gets "a little" healing power only through the Shift Lead; spell power only on cloth, jewelry,
wand, staff, tome; instruments only Greeter stats; one class that can equip it must use every stat),
plus what a client-supplied item also needs: known base and stats, positive integer values, the
profile class able to equip it, no more lines than the rarity (and quality) allow, and every stat
inside the item's budget `(3 + level x 1.6) x slot weight x rarity budget x quality multiplier` priced
by `stat_cost` and the profile's `scale`. The check runs a JS copy of it over ~2,000 items from
`rollLoot` and every gear recipe crafted at max skill: all pass; tampered ones fail.

**Equipping** (`aotd.can_equip`) is items.js `canEquip`: each class wears exactly its own armor type;
jewelry is anyone's; weapons by the class's lists per hand (rings fit `ring_1`/`ring_2`, daggers fit
either hand); plus item level <= character level. A two-handed main-hand weapon (`great_weapon`,
`staff`) empties the off hand. The check compares it with `canEquip` for every class, base and slot.

## RPCs

All are `POST /rest/v1/rpc/<name>` with JSON named arguments, run as the signed-in user, `SECURITY
DEFINER` with `search_path = ''`, and check ownership through `auth.uid()`. Errors come back as HTTP
status = the `PTxxx` code (401 sign in, 402 gold, 403 not yours / wrong server, 404 gone, 409 state,
429 too soon) with a readable `message`.

| RPC | Does |
|---|---|
| `server_list()` | Servers with live population and their `agents` flag (computer players, `js/agents.js`), plus `config` |
| `join_server(p_ruleset, p_server?)` | Your current fresh seat, else `p_server` if it has room, else the lowest-numbered non-full server of that ruleset, else creates the next (`PvP-2`). Serialized per ruleset with an advisory lock. With agents only when `p_server` is a server that has them (`PvE-A1`, `PvP-A1`, numbered from 101), and then never spills onto one without; no `p_server` never lands on agents |
| `leave_server()` / `heartbeat(p_character, p_x, p_y, p_z, p_zone?)` | Every ~15 s; a stale seat is retaken only if there is room |
| `create_character(p_server, p_name, p_race, p_class)` | Name unique per server, 4 per user per server; plot (lowest free), starter shop, a worn common main-hand weapon (the class's first type) and chest of its armor |
| `load_character(p_character)` | Character (with `bag_slots` 50 or 52 and `goods_slot`), items (each with `looted_by` when looted), equipment, professions, quests, `unlocks`, `cooldowns` (`{category: ready_at}` still running), group, house with ledger |
| `move_item`, `equip_item(p_character, p_item, p_gear_slot)`, `unequip_item`, `set_protected_slots` | The bag ends at slot 24, or 26 with the Bag of Holding On. `set_protected_slots` returns `{protected_slots, goods_slot}` and clears the goods slot when it is picked as one of the six |
| `set_goods_slot(p_character, p_slot?)` | The Bag of Holding On's seventh protected slot (below). Returns `{goods_slot, protected_slots, bag_slots}` |
| `use_consumable(p_character, p_item)` | Drink, apply or throw one consumable from the bag (below). Returns `{def, effect, stat, potency, category, cooldown_secs, duration_secs, ready_at, left}` |
| `give_item(p_character, p_item, p_to)` | Hand a bag item to another present player |
| `trade_ask(p_character, p_target)`, `trade_answer(p_character, p_trade, p_yes)`, `trade_set(p_character, p_trade, p_items, p_gold)`, `trade_ok(p_character, p_trade, p_rev, p_yes?)`, `trade_cancel(p_character, p_trade, p_why?)`, `trade_state(p_character, p_trade?)` | Trading with a player (Trading, below) |
| `trade_inside(p_character, p_run)` | The dungeon run you are in while you trade (null: none). Returns true |
| `agent_trade(p_character, p_agent)`, `agent_deal(p_character, p_agent, p_items, p_gold, p_want, p_key?, p_pay?)` | Trading with an agent (Trading, below) |
| `commission_board(p_character)`, `commission_take(p_character, p_key)`, `commission_drop(p_character, p_key)`, `commission_deliver(p_character, p_key, p_items)` | Crafting orders of the agents (Crafting orders, below) |
| `sell_to_vendor(p_character, p_item)` | Pays `max(1, round(fair x 0.15))` (items.js `vendorPrice`) |
| `buyback_list(p_character)` | What a shopkeeper still has of yours: the last 12 sales to an NPC, for 7 days, each with the price paid. Not what was sold in a fight with another player |
| `buy_back(p_character, p_item)` | The same item row back in the bag for exactly what was paid; the sale is undone (its `sales` line goes). PT404 gone, PT402 gold, PT409 bag full or fighting |
| `buy_supplies(p_character, p_def, p_qty)` | Supplier materials (thread, vial, flux, varnish) at fair price |
| `claim_loot(p_character, p_drops, p_gold, p_xp)` | Dungeon drops and gathering, checked and clamped (below) |
| `learn_profession` / `unlearn_profession` | One primary; switching deletes the old primary's skill |
| `craft_item(p_character, p_recipe, p_for_class?)` | Below |
| `salvage_item(p_character, p_item)` | items.js `salvage`: goods give their reagent, gear gives its material by armor/weapon type plus dust, essence and crystals by rarity; needs salvaging at `gatherSkill(tier)` |
| `pick_mushroom(p_character, p_tier)` | Mycology (20261221130000): anyone picks one Unidentified Mushroom. The server rolls its kind into `aotd.mushroom_secrets` (RLS, no policy, no grants). Tier clamped to `tier_of(level) + 1`, one pick per `myco_pick_secs` (4 s, PT429) |
| `identify_mushroom(p_character, p_item)` | A mycologist at `identify_skill(kind)` turns it into the real mushroom (topping up a bag stack), skill-up as gathering; below that, PT409 "beyond your knowledge (needs mycology N)" |
| `inspect_mushroom(p_character, p_item)` | A mycologist's eye on an unknown mushroom in their bag or bank or on any shelf of their server: `{known, def, name, fair, req}`, or `{known: false, req}` below the requirement. The kind never appears in `item_json`, `list_shop` or `load_character`. A guard trigger stops any other path (claim_loot, give_stack, a stack top-up) from minting a mushroom |
| `catch_fish(p_character, p_tier, p_water)` | Fishing (20261221200000): one cast reeled in on the bite. The server rolls the catch at items.js `fishOdds` (config `fish_weights`; `'river'`, any other water is a lake) and answers `{item, def, cls, skill, skill_up}`, `item` being the whole stack it landed on. Needs the server joined, Fishing at `gatherSkill(tier)`, tier <= `tier_of(level) + 1`, a free bag slot (asked for before the roll, even when the catch would stack) and `fish_cast_secs` (3.5 s) since the last catch (PT429). Where the angler stands is not checked (see the migration's header) |
| `farm_state`, `farm_plant`, `farm_water`, `farm_compost`, `farm_harvest`, `farm_uproot`, `farm_catch`, `farm_house`, `farm_feed`, `farm_collect`, `farm_rename`, `farm_release` | Farming (20261224180000): arguments and answers in FARMING.md, rules in `js/farming.js`. All need the server joined and (but for `farm_state`) Farming learned; things are used up from the bag, never the bank (`took` says which row). A harvest of something that may leave a seed, and any milking, asks for 2 free bag slots before the roll, roots and fruit for 1. The yard is the building the store is in (`properties.occupant_id`), else the studio: `farm_settle`, run by every call and by a deferred trigger on each move, rests what is past `yard_cap` with its clocks stopped. The client's place in the world is not checked |
| `invite_to_group`, `my_invites`, `accept_invite`, `leave_group` | Groups of 6 on one server |
| `accept_quest`, `quest_progress_save`, `turn_in_quest` | Below |
| `list_houses(p_server)`, `list_shop(p_house)` | The street (each house with `owner_level`), and one store's fixtures, listings (each with `listed_at` and whole `listed_days`), staff, `owner_level` and `register` (the Register of First Sale stands in it) |
| `place_fixture`, `remove_fixture` (half refund), `expand_house` | |
| `list_item`, `reprice`, `unlist_item`, `buy_from_shop(p_buyer, p_listing)` | |
| `hire_staff`, `fire_staff`, `settle_shop(p_character, p_listings)` | Staff are cashier, stocker, janitor, guard or barker. `settle_shop` returns `{sold: [{listing, paid, self_looted}], income, tips, wages, gold, budget}` |
| field_heartbeat, field_move, field_path, field_combat, list_corpses, loot_corpse | Live PvP and post-fight inventory |
| move_item (bag, bank, cart), spill_cart | The Cart Golem's basket: moves in and out; its death turns the cart into a corpse anyone may loot |

Moving your own fixtures is the one direct table write: `PATCH /rest/v1/fixtures?id=eq.<id>` with
`{x, y, rot}` (net.js `moveFixture`). Only those columns are granted, RLS limits it to your house, and
the `fixtures_check` trigger rejects anything off the grid or overlapping.

### Crafting

`craft_item` takes a recipe id from `aotd.recipes` (items.js `RECIPES`, e.g. `weaponsmith:shield:25`,
`luthier:staff:10`, `alchemist:healing_tonic:4`), so who makes what is exactly items.js's table
(weaponsmiths make shields, luthiers make staves and wands, jewelers relics, tailors tomes). The
server checks the primary profession and `skill >= recipe.req_skill`, takes the recipe's materials
from bag and bank, then rolls everything itself:

- **quality** from items.js `qualityOdds` (94..99 lean better as skill passes the recipe by up to 200;
  100 is 0.4% to 4%; **101 only at skill 500**, 0.5% to 2.5%), compared exactly with items.js by the check;
- **rarity** from the quality table (94-95 uncommon, 96-99 rare, 100-101 masterwork) and extra stat
  lines from its `extra`/`extra2` odds;
- **stats** with a port of items.js `rollStats`, for `p_for_class` if that class can equip the base,
  else a random class that can;
- **skill-up**: certain at the recipe's requirement, gone 40 points above (items.js `craftSkillUpChance`).

Crafted gear is named `Handmade <recipe name>` or `Masterwork <recipe name>`: items.js's name tables
are private, so the server does not reproduce its suffixes. Consumables get potency
`(base + per x level) x quality multiplier` and stack as the recipe's yield.

### Cooking

`craft_item` takes cooking recipes too (`cooking:cellar_carp_stew:3`, Trade Orders `cooking:trade:7`), on the
character's Cooking skill: a secondary, so 0..300 with the gathering skill-up, and `quality` comes back null.
Every dish of a kind is alike (its recipe's level, its own potency, no quality), so dishes stack to 10
through `give_stack` like materials and never blend with an alchemist's potion, which has a quality. Cooking's
Trade Orders share the crafter's one `trade_clock` with the primary profession's. `item` is the stack the dish
or crate went onto. Dishes come only from `craft_item`: `claim_loot` takes no consumables.

### Consumables

`use_consumable` takes one item of kind `consumable` from the caller's own bag: one comes off the stack
(the row goes when it was the last) and the answer says what to apply, because the fight runs on the
client. The rules are items.js `CONSUMABLE_USE`, seeded as config `consumable_use` (`meal` by tools/gen-fishing-cooking.mjs) and compared by the
check: one entry per effect with its cooldown `category`, its `cooldown` and how long the effect lasts
(`duration`).

| Effect | Items | Category | Cooldown | Lasts |
|---|---|---|---|---|
| `heal` | Restock Tonic | `potion` | 45 s | at once |
| `buff` | Double-Shift Elixir (sta), Fine-Print Draught (int), Calm-Down Soda (resist_cc) | `elixir` | none | 600 s |
| `poison` | Clearance Poison | `poison` | none | 600 s |
| `damage` | Pepper Spray Flask | `flask` | 30 s | at once |
| `meal` | the 30 dishes | `meal` | 10 s | 900 s (Well Fed) |

The server keeps the cooldown (`aotd.consumable_cooldowns`, one row per character and category) and
refuses a second use inside it with 409; `load_character` hands back the ones still running as
`cooldowns`. The answer is `{def, effect, stat, potency, category, cooldown_secs, duration_secs,
ready_at, left}`: `potency` is the item's own (rolled at crafting), `left` is what remains of the stack.
**Limitation:** the server owns the stack and the cooldown, not the fight: what the heal, the elixir or
the flask then does is the client's word, like every other part of combat.

### Provenance: who looted it

Every item row has `looted_by`: the character whose `claim_loot` made it, null for everything made any
other way (crafts, quest rewards, supplies, salvage, starter gear). `claim_loot` marks its own
transaction (`aotd.looter()`), and `give_gear` / `give_stack` stamp the rows they make while it runs. A
stack is only topped up by the same thing from the same looter, so looted goods never blend into
bought ones. Selling, trading and corpse looting move the row and leave the stamp alone, so an item
only counts as **self-looted** when the one selling it is the one who looted it: `settle_shop` says so
per sold listing (`self_looted`), and so does the `sales` ledger (for player purchases too). This is what
the Bag of Holding On chain's "sell 100 goods you looted yourself" asks about.

### Listing age and the seller's level

`list_shop` gives every listing its `listed_at` and whole `listed_days` (the Best Before chain buys
something that has stood for over 7 days), and `list_houses` and `list_shop` give the owner's level as
`owner_level` (the Register chain buys from a shopkeeper of level 10 or under). The client checks the
chain steps; these are the facts it checks them against. Offline, each bot neighbour keeps one listing
that is over a week old, and two of the four are level 10 or under.

### Buying from a player's shop

`buy_from_shop` locks the listing row, checks buyer and shop share a server and the buyer is present,
then locks both characters in id order (two crossing purchases cannot deadlock), checks gold and the
first free bag slot, then in one transaction: buyer gold -price, seller gold +price, item -> buyer's
bag, listing deleted, `sales` row written. A second buyer racing for the same listing waits on the
lock, then gets 404. Every function that writes into a bag holds that character's row lock first.
No legendary changes this: a player always pays the posted price, and the seller gets exactly that
(the Register of First Sale's tips come from NPC customers only).

### Trading

**Two players.** `trades` holds the table: who, both offers, both accepts and `rev`, which goes up with every change. All six calls answer with the trade as the
caller sees it (`{id, status, why, note, rev, with, mine, theirs}`; `trade_state` with `{trade, asks}`) and tell both private topics `{k: 'trade', id}`.

- An offer is sent whole and only names items (`[{id, qty}]`, at most 12) and gold. Nothing is reserved. Any change clears both accepts; `trade_ok` names the `rev` it was shown and is refused for another.
- The second accept swaps in the same transaction. Locks: both characters by id, the trade, the items by id. Looked at again there: each item is in its giver's bag, is still
  what was offered and as many, the gold, a free slot for every piece on both sides (counting what leaves), the gold cap. Something wrong: nothing moves, both accepts go, `note` says what.
- `trade_why` ends a trade when a side is absent (no heartbeat, or no word from its client for 45 s), has died since it opened, is in a fight with a player, is indoors or in another
  zone, or is more than 30 m off (the clients keep to 14). On a PvE server positions and fights with monsters are the client's word, as everywhere: the client ends the trade for those.
- In a dungeon the server has a character at the spot outdoors it went in from (PvE and PvP). An agent of your group can be traded with in there all the same. For two players the client says which run it is in (`trade_inside`, table `trade_rooms`, good for 45 s; `js/online.js` sends it before trade calls): on a PvE server two of one group in the same run count as together, on a PvP server the distance is still measured (both came in by the same door), and one in a run and one not are never together.
- Everything is safe to repeat: the same offer changes nothing, a second accept of a finished trade answers `done`. A request lasts 60 s. After a no the same player can be asked again in 20 s.
- Whole stacks and gear keep their row (id, provenance, a mushroom's sealed kind); part of a stack becomes a new row.

**An agent.** Nothing about agents is stored and clients work them out by themselves, so a client's word about one is worth nothing. The server derives what agent `n` of a server has
for a character on a UTC day (`agent_stock`: one stack of goods, one of materials of your tier, one piece of a town merchant's gear for your class) and what it says to an offer (`agent_deal`
without a key asks, with a key and the gold expected it does the deal, once per key).

| | |
|---|---|
| it sells | at 125% of fair, gear at 130%; each thing once a day per character |
| it buys | at 30% of fair, 45% for the one kind it is after that day (a shopkeeper pays 15%, a shelf 85% and up); no crates, no unidentified mushrooms |
| per character and day | 10 deals and 50 + 25 x level gold with all agents together (75g at level 1, 675g at 25: about five minutes of play at 25) |
| per agent | a purse of (20 + 8 x level) x 0.6 to 1.4 |

Nothing in the game sells below fair, so buying to sell to an agent always loses. What is left is a small faucet with a hard daily end, and a sink where they sell.
**Limitation:** the server does not know where an agent stands or whether it is busy, only that its seat is not taken by a player. The client checks that; cheating it only saves a walk.

### Crafting orders

Agents ask for things players' professions make. The rules and numbers are `js/commission.js` (`COMMISSION`) and, the same, `aotd.commission_order`
and `aotd.commission_deliver`; `tools/backend-commission.mjs` compares the two.

- **An order** is `profession:slot:turn`, drawn from the server, the profession, the slot and the turn alone. Each of the 8 professions has 11
  slots, three for a beginner and one for each recipe level above. A turn is 8 hours, and each slot's starts at its own time.
- **It is each character's own.** Taking it (five at a time, up to 45 skill above your own) writes a row in `commissions`, which holds for 24 hours.
- **Handing over** locks the character, the order, then the items by id. The thing has to be the right base or potion, level, quality and number, and
  this character's own work: `items.crafter` on gear and potions, `dishes_cooked` (counted by `craft_item`) for dishes, which have no mark.
  Asked again after a lost answer it gives the same answer and does nothing.
- **Pay:** the materials at fair, 60% of what the piece is worth and a little for each craft; better work than asked pays more, up to double. 15% of
  the orders tip 20%. XP is 15% of your level, less for work far below you, and the skill gets one more roll by the craft's own rule.
- **A day (UTC):** 6 orders and one more for every 100 skill, until 300 + 250 x level gold has been paid; the last one is paid whole.
- **Limitation:** which agent asks is the clients' reckoning (`js/commission-play.js`), and so is standing beside it or at a supplier.

### NPC customers and staff (an honest limitation)

The owner's client runs customer simulation and reports which listings NPCs bought; `settle_shop`
believes at most one sale per 45 s per cashier (the owner at the till counts as one; no cashier and no
owner means shut), counted from the last settle and at most 12 h back. An NPC pays the listed price but
never more than 2x the item's fair price. Wages since the last payday come off the owner's gold, never
below 0.

**The Register of First Sale** (unlock `leg_register_first_sale`) is one more cashier that is always
there: with it the store sells to NPCs at one sale per 45 s even with the owner away and nobody hired,
and faster with each real cashier. Its NPC customers tip config `register_tip`: 3% of what they paid in
that settle (rounded down), at most 300 gold per house per UTC day (`houses.tips_day`, `tips_paid`);
the settle answer carries `tips`. The numbers are js/economy.js `ECON.registerTip`.

**Limitation:** the client still picks which listings sold, so a cheater can always "sell"
their most overpriced items at the 2x cap as fast as the rate allows. Making NPC sales honest means
running the shop simulation server-side (a scheduled Edge Function or a game server).

### Loot (the same limitation, bigger)

Combat runs on the client, so `claim_loot` cannot know a monster died. It checks every drop is
something items.js could have made, then clamps quantity per window since the last claim (max 10 min):

- at most `secs / 5` drops, x1.3 on PvP servers (`PVP.dropMult`), 12 per call; one epic-or-legendary
  plus one per 5 minutes of window;
- gear: the gear check above, any level a monster can drop (wearing it takes the level), never masterwork, a sane name;
- materials: gathered ones (herbalism, mining, skinning, lumberjacking, farming; wood on Herbalism too until config
  `wood_grace_until`, a week after the farming migration, for tabs still open) need that profession at items.js
  `gatherSkill(tier)`, less 15 (the client rolls its own skill-ups between two syncs), and roll its skill-up; hides need no
  Skinning (cows and sheep drop them); salvage reagents, supplier materials, crafted things, mushrooms and
  fish never drop (fish come from `catch_fish`), nor milk, wool or compost (`farm_collect`); at most
  20 per drop, a full stack;
- gold `<= level x secs / 2`, xp `<= secs x (level x 4 + 10)` (`net.js` `lootBudget` is the same sum). XP over that is not lost: the
  client sends the rest with its next claim.

Refused drops come back with a reason. A cheater can farm the caps; an honest player never meets them:
`tools/claims.test.mjs` rolls what the game can drop at every level and nothing may be refused.

**The client never takes a pickup away.** What you picked up stays in the bag and in the claim queue (`js/game.js`, "NOTHING LEAVES
THIS QUEUE") until the server has it, whatever the answer was: a refusal is asked for again (20 s, 40 s ... 10 min), an error or a late
heartbeat at the next claim, and a claim that got no answer is first looked for in the server's bag, so it never comes twice. The queue is
saved with the character, so a reload goes on with it.

### Quests

`aotd.quests` holds what the server pays out for each story.js questline and world.js quest; the steps
and objectives stay in the modules. `accept_quest` checks level, race (race intros), class (legendary
chains), that every prerequisite was completed and one of `prereqs_any`, and that dailies are level 25
only and once per UTC day; repeatables (shop orders, gathering runs) open at their own `min_level` and can
be taken again once turned in. `turn_in_quest` refuses before `min_secs` (60 s per story step, 60 s for a
world quest) and pays the row's gold plus its XP: a story questline's `xp_pct` percent of world.js
`xpToLevel(level)`, a world quest (`leveling`) the same less 10% a level past `min_level` + 5, never under a quarter
(world.js `worldQuestXp`, 20261225090000_aotd_quest_xp.sql). The client
starts a story line on the server when it starts it locally (`accept_quest`, same level and prerequisite
rules as quests.js `storyRefresh` and `storyOffers`) and turns it in when its last step is done.

**Turn-in mints the rewards** by items.js's rules, in the same transaction (`minted` and `unlocks` in the
answer; offline mode does the same with items.js itself):

- reward tokens (`aotd.reward_gear`, items.js `questReward`): `green_starter_weapon` is an uncommon main-hand
  weapon of the class's first type at level max(2, yours); `blue_choice_lvlN` / `epic_choice_lvlN` a rare /
  epic piece the class can wear at level N; `blue_dungeon_token` a rare one level above yours. Stats are
  rolled by `aotd.roll_stats` for the character's class; the name is `<Trusty|Commended|Honored> <the base's
  plain name at that level>` (config `reward_prefix`), the same name items.js gives it;
- legendaries (`aotd.reward_legendary`, items.js `makeLegendary`): a level-25 legendary of the base in
  `aotd.legendaries` with five stat lines and the stat budget of an epic of that slot + 10% (config
  `legendary_stat_mult` scales the legendary rarity's budget down to it, so `gear_violation` passes it),
  rolled for its class, or for whoever earns it when it is for everyone (the trinket);
- `reward_goods` as stacks (`give_stack`);
- story items (`qi_...`) and the two legendaries that are not gear (the Register of First Sale, the Bag
  of Holding On) as rows in `aotd.unlocks`.

A full bag raises 409 and nothing is paid, so the client keeps the reward owed and asks again
(`game.js deliverOwed`). **Limitation, as with loot:** step completion is still the client's word; the
server checks level, class, prerequisites and the `min_secs` clock, not that the steps happened. The
gear legendaries' effects belong to the client's combat (the server has no fight to run them in). The two
that are not gear are unlocks the server acts on: the Register of First Sale in `settle_shop` (above),
the Bag of Holding On in the bag's size, `set_goods_slot` and `report_kill` (below).

### The Bag of Holding On

A character with the unlock `leg_bag_holding_on` has **52 bag slots** (0..51) where everyone else has
50: `aotd.bag_slots` says which, and `free_bag_slot` and `move_item` go by it (the table's own check
only knows that no bag has more than 52). It also has a **seventh protected slot**, the goods slot:
`set_goods_slot(p_character, p_slot)` takes any slot of the bag that is not one of the six
(`null` clears it; 403 without the bag, 409 for a slot that is already protected), and
`set_protected_slots` clears it when the same slot is picked as one of the six, so the two never stack.
On a PvP death the goods slot keeps what is in it **only if that is goods or materials**; gear,
consumables and anything else in it drop like the rest. When it kept something, the NPC insurer pays the
killer a bounty of 10% of that stack's fair value (config `goods_slot_bounty`, js/economy.js
`ECON.bounty`; at least 1 gold; new gold, not the victim's), and `report_kill` answers with `bounty`.

## PvP

The shared PvP world uses the same solid circles in all 30 fields and Brindlemarket. Offensive abilities also require an unobstructed line between players. Shots use the obstacle radius without the extra 0.4 m clearance walkers need in the field. Players behind cover can use self skills. Melee players get 1.2 m/s extra while closing on a focused opponent more than 5 m away. The client applies that bonus within the server's movement allowance. The server validates outdoor positions and room entries and exits. Private room layouts, PvE servers and offline play still use local collision.

Run `node tools/gen-field-terrain.mjs` to compare the map with the SQL seed and `node tools/terrain-check.mjs` for road, doorway, obstacle and movement checks. Ship map changes and any updated SQL geometry together in a new migration.

Run `node tools/field-balance.mjs --field` for moving matchups on the actual terrain. Add `--kite` to give ranged classes a preference for staying 9–9.8 m away. Each run tests 10,800 fights with both opening orders. Win rates exclude disengagements and timeouts, reported as draws. `node tools/field-replay.mjs` replays an additional 90 seeded fights in disposable PostgreSQL with a controlled clock. It checks the movement, ability results and winner for each opening order. These tests complement live sessions and don't measure human player win rates.

On PvP servers, `field_path` and its compatibility wrappers `field_heartbeat` and `field_move` check the selected character and validate movement. A normal seat heartbeat cannot move a PvP character. Brindlemarket, interiors and an 11 m radius around each of the five capital plazas and Middling Wood's central plaza are safe. Combat requires an entry warning and positions confirmed within 3 seconds.

The server persists each outdoor anchor and distance allowance across reconnects. It allows 9.5 m/s including short buffs, with at most 8 m of stored credit. Repeated packets spend the same allowance. A rejected move returns the last accepted position. Fast travel uses adjacent routes and fixed arrivals. During combat, travel requires reaching the gate. Instance entries, class leaps, respawns and Pocket Rock jumps have separate checks. PvE death and class casts still originate in the browser. The server bounds their destinations or distance and limits repeated uses.

`field_combat` accepts attack, a class action, poll or dismiss. The initial attack uses the class basic at up to 8 m for melee or 10 m for ranged classes. A player has one 100 HP pool and one set of cooldowns across attackers. The fight ends beyond 15 m, across a zone boundary or after 12 seconds without a damaging hit. HP resets 12 seconds after the last damaging hit. The defeated player gets 30 seconds of protection in both directions.

Each class gets a basic attack and three PvP variants of signature abilities at every level. Keys 1–4 use the current bindings. A 1 s global cooldown applies to every action. Stuns stop actions but allow movement and cleanses. Each stun grants 4 seconds of stun immunity from its start. Different percentage modifiers multiply and matching effects refresh. The client catalogue is `js/field-kits.js`. PostgreSQL checks class, range, immunity and cooldowns against `aotd.field_moves`. Use `node tools/field-balance.mjs --sql` to generate values for a new migration.

Combat occurs in the existing outdoor scene. The browser predicts movement and sends up to 32 bends. PostgreSQL sweeps the entire path including the player radius, charges for bends, and rolls back the movement and any side effects when blocked. Clients use accepted positions for active opponents. Enemy AI runs locally and pauses for combatants. Damage, cooldowns, kill credit and the corpse transfer are computed by PostgreSQL. The client cannot execute report_kill, confirm_defeat or duel. Since the corpse runs (below) anyone can loot the corpse at once, the victim included; the winner's client collects as many stacks as fit straight away. Equipment, bank contents and protected bag slots stay with the victim. A corpse expires after 30 minutes.

Run `node tools/field-check.mjs` and `node tools/movement-check.mjs` with AOTD_PGLITE for authenticated database tests. Run `node tools/field-balance.mjs` for 18,000 seeded close-range bouts that alternate the opener and vary reaction times. The model excludes movement, terrain and focus fire. Use `node tools/multiplayer.mjs --simulate --field --all-classes` for three browser sessions with disposable PostgreSQL and local Auth and Realtime stand-ins. Live tests create persistent guest characters.

## Corpse runs

`20261221170000_aotd_corpse_run.sql`, `js/corpse.js` (the rules) and `js/corpse-run.js` (the client). Any death leaves a body where you fell holding everything outside the protected slots and the Bag of Holding On's goods slot; you wake at the zone's town (its plaza or hub, or outside the dungeon you died in) and run back.

- **report_death(character, zone, x, z)**: the client reports its own death (the server does not see monster fights). One a character every 10 s (`last_death_at`). PvE takes the reported spot when it is in the zone's bounds; PvP takes it only within 80 m of the server's own position in the same zone. Returns the body (corpse_json with `kind` 'death', `owner_only`, `created_at`) or `{ corpse: null }` when nothing dropped.
- **loot_corpse**: a PvE death's body refuses everyone but its owner. PvP bodies, PvP kills and Cart Golem spills are open to everyone at once (`killer_only_until` defaults to now()).
- **Lost and Found**: a PvE body waits 30 minutes, then `corpses_to_bank` moves what is in it to the owner's bank (oldest first; a full bank leaves the rest in the body until there is room). `sweep`, `report_death` and `my_bodies` run it. The Counting House in Brindlemarket hands bank items back (move_item bank to bag).
- **my_bodies(character)**: your live bodies, the other bodies in your zone (PvP) and your bank, the Lost and Found.
- PvP bodies last 30 minutes; `sweep` deletes them with what is in them. Every death is its own body with its own clock.
- The client takes the dropped items out of the bag before it reports, holds every sync until the report answers (`G.deathBusy`), claims loot still in flight first so the body takes it too, and puts everything back if the report fails. A loot claim that gets no answer or a server error (not a refusal) goes back in the queue whole.

Checks: `tools/backend-corpse.mjs` (section 10 of backend-check), and the corpse tests in `tools/logic.test.mjs`.

## Realtime

Movement broadcasts and combat refresh signals use Supabase Realtime **private** channels
(`config: { private: true }`); the policies on `realtime.messages` let a user in only if
`aotd.can_use_topic(topic)` says so.

| Topic | Who may join | Used for |
|---|---|---|
| `aotd:server:<server_id>` | Anyone seated on, or with a character on, that server | Positions, combat, chat, presence |
| `aotd:house:<house_id>` | Anyone on that house's server | Shop visitors: `shop` events so shelves update live |
| `aotd:group:<group_id>` | Members of the group | Party frames, group chat, shared dungeons (event `dun`) |

Presence tracks `{ c: character_id, n: name, cls, race, lvl }`. Population for the 128 cap comes from
the `presence` table, never from Realtime presence. Broadcast events (each payload also has `c`, the
sender's character id, and `t`, a ms timestamp):

| Event | Payload | Rate |
|---|---|---|
| `pos` | `{ x, y, z, f: facing radians, a: animation id, s: sequence, zone? }` | <= 10/s (net.js throttles, newest wins) |
| `act` | `{ k: skill id, x, z, tc?: target id }` | on use |
| `hit` | `{ tc: target id, d: damage, k: skill, crit?, cc?: { type, base_ms } }` | on hit |
| `hp` | `{ hp, max, mp?, mmax? }` | on change, <= 4/s |
| `die` | `{ by: killer id, corpse?: corpse id }` | once |
| `chat` | `{ n: name, m: text <= 200 }` | |
| `dun` (group channel) | js/dungeon-net.js: who opened a dungeon, joining, WebRTC offers; the run itself only for a pair without a direct line | a few to join, then nothing; <= 5/s a player without one |
| `vit` (group channel) | js/social.js, for the group frames only: health, resource (`r`, `rm`), dead (`d`), level, zone, position | 1/s |
| `bye` (group channel) | js/social.js: who is about to leave, or is being removed by the leader, said just before `leave_group` so that the chat can tell the two apart. Nothing depends on it | a few |
| `shop` (house channel) | `{ type: 'sold' \| 'listed' \| 'unlisted' \| 'price', listing }` | after the RPC succeeds |

CC travels as the base duration; each receiver applies the PvE x2.5 multiplier and the diminishing
returns ladder locally (SHARED-IDS.md, js/classes.js `CC_RULES`).

A full server at 10 position updates a second is ~1,280 msg/s before fan-out, far past Supabase's
per-channel quotas. Before a server gets busy: send `pos` only on change, drop to 4/s beyond 30 m of
anyone, and split the world channel by zone (`aotd:server:<id>:<zone>`, with the same prefix rule in
`can_use_topic`). This is the second reason an authoritative game server is the long-term answer.

## Calling it from the game

```js
import { createNet, fromServer } from './js/net.js';
import { rollLoot } from './js/items.js';
const net = await createNet();              // net.mode is 'online' or 'offline'
await net.signIn();                         // anonymous
const { server, characters } = await net.joinServer('pvp');
const save = characters[0]
  ? await net.loadCharacter(characters[0].id)
  : await net.createCharacter(server.id, 'Alice', 'hearthfolk', 'bouncer');
const me = save.character.id;
setInterval(() => net.heartbeat(me, player.pos, player.zone), 15000);

// loot: hand it items.js items directly; net.js converts them (toDrop)
const { drops } = rollLoot({ monsterLevel: 6, monsterRank: 'champion', ruleset: server.ruleset, rng });
const got = await net.claimLoot(me, drops, goldPickedUp, xpEarned);
const bagItems = got.items.map(fromServer);   // back to items.js shapes for tooltips

await net.craftItem(me, 'luthier:lute:10', 'greeter');
const world = net.openServerChannel(server.id, { c: me, n: 'Alice', cls: 'bouncer', race: 'hearthfolk', lvl: 1 });
world.on('pos', m => ghosts.move(m.c, m));
world.sendPos({ x, y, z, f, a });

try { await net.buyFromShop(me, listingId); }
catch (e) { if (e.status === 402) toast('Not enough gold'); }
```

Method names are the RPC names in camelCase with positional arguments (`api()` in net.js). Offline mode
also has `resetOffline()`.

**`js/online.js`** imports net.js and calls module-level functions; net.js exports them: `init()`
(signs in only when a backend is configured, else returns false), `joinServer({ ruleset, name, race,
cls })` (joins, finds or creates the character by name, starts the heartbeat and the world channel),
`loadCharacter()`, `listShops()` (up to 8 neighbours with their listings in items.js shapes),
`buyFromShop({ listingId })`, `sendPosition({ x, y, z, face, zone })` and `onPositions(cb)`. With no
backend they all return undefined, which keeps online.js on its own offline path.

**Bag sync.** `online.js syncCharacter()` calls `load_character` and turns its rows into client items
(`itemFromNet`, each carrying its server id as `netId`); game.js `G.syncServer()` runs it on join and after
every loot claim that granted rows. Online the server wins every conflict: the bag becomes the server's
layout slot for slot (loot still waiting to be claimed is kept, anything else the server never confirmed
is dropped with a message), and worn gear, gold, protected slots and profession skills are the server's.
Against net.js's offline world the client stays the truth as before and only the slots are aligned
(`alignBag`: matched by netId, else the same item, then swapped into the server's slot), so `move_item`
names the same row on both sides; a move of an item the server doesn't know is local only.
**Crafting** calls `craft_item(recipe id, class)`; the server's item, quality and skill (0-500) replace the
local roll when it answers.

Raw HTTP, for tools and tests:

```
POST https://<ref>.supabase.co/rest/v1/rpc/buy_from_shop
apikey: <publishable key>
authorization: Bearer <user access token>
content-type: application/json
content-profile: aotd
accept-profile: aotd

{"p_buyer": "<character uuid>", "p_listing": 42}
```

## Offline mode

No config (or `?offline` in the URL) gives the same API backed by localStorage (`aotd.offline.v2`),
with items.js itself doing the item rules (`statViolation`, `canEquip`, `craft`, `salvage`, prices)
and story.js the quests. Every call is a transaction: on error the world rolls back. Each server gets
four bot neighbours (Grizelda, Pip, Cogsworth, Sella) who keep goods, an alchemist's bottles, a tailor's
cloth and a piece of gear on the shelves and price one shelf well over fair, because the story sends
you out to buy all of those (Stocktake's ink, the legendary chains); they restock whenever the street is
listed. Bots count as always present, so PvP and group invites can be tried against them. Two tabs share
channels through BroadcastChannel.

The offline world's copy of your character drifts from the client (its purse only hears of loot claims,
its bag keeps rows the client sold or shelved without a server id), and offline the client is the truth:
before a purchase `online.js trustClient` gives that copy the client's gold and clears the bag rows the
client no longer holds, so a stale copy cannot refuse a sale. Online this does nothing.

## Numbers to keep in step

Item numbers come from items.js through the generator, and the level curve from world.js, so they cannot
drift without the check failing (stack sizes, skill-ups, reward names, the legendary budget and the XP
table are all seeded config the check compares). The backend-only numbers live in the SQL and in `RULES` in net.js and are compared by the
check: capacity 128, stale seat 2 min, bag 50 (52 with the Bag of Holding On) / protected 6 / bank 80, PvP 60 s / 15 min / 30 s / 60
units, NPC 45 s / 12 h / 2x, 12 drops per claim, 20 per drop, gather slack 15, fixture kinds and
staff wages.

# Massive world: WoW-sized zones, real cities, buildings you buy

Tim's brief (2026-12-20): make the worlds, zones and cities "massive, like World of Warcraft". Cities have to look
like towns with stores. A player starts with no house; any building in a city can be bought with enough gold, and
an owner can rent it out to wandering NPCs or to other players.

Split of work: Codex makes the visual assets (models, textures, the look). This branch (`claude/aotd-massive-world`)
does the systems. New buildings use stand-in models from the existing set; the list of models Codex should make is at
the end of this file.

## 1. Sizes (js/scale.js is the single source)

| | before | now |
|---|---|---|
| field zone | 120 m square (HALF 60) | 1,280 m square (FIELD_HALF 640), ~3.5 min across on foot |
| safe plaza | r 11 | r 24 (PLAZA_R) |
| Brindlemarket | 60 x 52 m, 4 house plots | 600 x 480 m city (TOWN_HALF [300,240]), ~90 buildings |
| race capitals | a plaza with a few houses | a walled city of radius 150 (CAPITAL_R) around the plaza, ~40 buildings each |

The server mirrors every number through `aotd.zone_bounds(zone)` and `aotd.plaza_r()`: no size literal stays in SQL.
Positions become `double precision` on the server (float4 spacing at 640 m is 6e-5, larger than the 1e-5 tangency
epsilon), and the epsilon becomes relative.

## 2. Streaming (nothing far away costs anything)

- **Terrain**: the ground is cut into CHUNK (128 m) tiles, each with its own mesh and paint canvas, built when within
  VIEW_R of the camera focus and kept in a small LRU (rebuilt deterministically from the zone seed). Scatter
  (trees, grass, rocks) is generated per tile from the tile's own seed, so a tile looks the same every time.
- **Monsters**: zone generation still produces every camp (deterministic), but only camps within ACTIVE_R of the
  hero (or a party member / other player in the zone) are spawned and stepped. A spawned camp more than SLEEP_R from
  everyone and out of combat is put away (its dead members keep their respawn timers).
- **Collision and paths**: `outdoorSurface` gets a spatial hash (8 m cells) of circle *and oriented-box* blockers;
  every query touches only nearby cells. A* gets a larger node cap, keys that work to +-2048 m, and the path cache is
  an LRU. Long clicks route along roads first (road graph), then A* for the last stretch.
- **Aggro and AI**: monsters look for targets through a spatial grid of entities, not a scan of everything.

## 3. Zones at scale (js/zone.js)

Content density scales with area, not a fixed count per zone. Targets per km² (tune with the bots):
~110 camps, ~120 gathering nodes, champions ~8 per zone, world bosses unchanged. Level bands ripple outwards from the
plaza and along the roads, as in WoW: low-level camps near roads and town, harder ones in the wilds.
Zones get sub-areas: each field has 4-7 named **points of interest** (a farmstead, a ruined chapel, a mine, a camp
of a faction), each a cluster of set pieces with its own camps and quest givers spread out from the plaza.
Roads: a real road network (spline between the plaza, the exits, the POIs and dungeon entrances), with enough points
that pave ribbons stay smooth. Exits stay at the zone edges.

## 4. Cities (js/city.js, new)

`buildCity(cityId)` is deterministic and returns:

```
{ id, name, half: [hx, hz] | r, gates: [{to, x, z}], streets: [[x,z]...] polylines (main avenues, lanes),
  districts: [{id, name, x, z, r}],
  plots: [{ id: 'brindle_017', name: 'The Gilded Ladle', district, tier, x, z, w, d, rot, door: [x, z],
            price, rentDay, grid: [gw, gh], model }],
  civic: [{ id, kind: 'bank'|'smithy'|'guild'|'inn'|'auction'|'cellar'|'duel'|'gate'|'vendor'|'fountain', x, z, ... }],
  blockers: [{x, z, r}] and boxes: [{x, z, hw, hd, rot}] }
```

Brindlemarket districts: Market Square (centre: fountain, vendor, bank, auction notice board), Merchant Row (the
main avenue of shops), Craftsmen's Quarter (smithy, workshops), the Docks (river, warehouses), Old Town
(houses, small shops), Lantern Hill (grand houses). Capitals reuse the generator with the race's style and fewer plots.

Building tiers (prices tuned with tools/econ-sim.mjs against ~8,200 gold an hour at level 25):

| tier | footprint | shop floor (2026-12-20 bigger interiors; now by price, below) | price | rentDay (shop-day unit) | city rent a real day (x3) | tax a real day |
|---|---|---|---|---|---|---|
| stall | 6 x 5 | 12 x 10 (8 x 8) | 2,250 | 25 | 75 | 14 |
| small | 10 x 8 | 20 x 16 (12 x 10) | 5,400 | 60 | 180 | 32 |
| medium | 14 x 11 | 28 x 20 (16 x 12) | 27,000 | 300 | 900 | 162 |
| large | 20 x 14 | 36 x 26 (22 x 16) | 81,000 | 900 | 2,700 | 486 |
| grand | 28 x 20 | 48 x 34 (28 x 22) | 243,000 | 2,700 | 8,100 | 1,458 |

Bigger interiors (Tim, 2026-12-20: "make the shop interiors bigger too"): the shop floor is its own room and is now
much bigger than the building looks from the street. What came with it:
- a store holds at most 120 fixtures (shop.js MAX_FIXTURES, the server's place_fixture; was 60);
- the crowd grows with the floor (shop.js maxCustomers: 6 in a stall up to 16), customers on a big floor browse what
  is near them, and the walk to the till does not count against their patience in line; the floor plan (blocked
  cells, what the door reaches, access cells) is cached per layout, so a full grand house steps in ~0.01 ms;
- the town's spend per shop day grows more slowly past 20 fixtures and a little with the floor (economy.js
  townSpend; tools/econ-sim.mjs check 3f: a floor full of fixtures and endless stock takes at most stall 5,100 /
  small 8,700 / medium 9,700 / large 11,500 / grand 11,600 gold an hour, the grand house 1.44x an hour of level-25 play);
- neighbours' and NPC merchants' stores are furnished as aisles around the door (shop.js furnish, one fixture for
  every 24 cells, at most 72);
- shop-view.js repeats the stall's wall run along a bigger wall, hangs a lantern every ~11 m (six real lights go to
  the lanterns nearest the player), fits the shadow box to the room, and a floor too big to show whole at zoom 1.15
  is followed by the camera instead (kept inside the room);
- migration 20261221100000_aotd_bigger_interiors.sql grows every live building and store to the new floors (fixtures
  keep their cells) and raises the fixture cap.

Floors by price, stores that start nearly empty, layouts that move (Tim, 2026-12-20: "make the layouts better some
should be smaller or bigger based on the cost of the space. higher level ones should be larger as you go up. and the
fixures should have to be purchased so it starts empty or with just 1 shelf or something."):
- **The floor follows the price** (city.js `floorFor(tier, price)`, the one rule; plots, the generated
  `aotd.city_plots` data and the server's migration all take it from there). `TIERS[tier].grid` is the floor at the
  tier's list price (stall 12 x 10, small 18 x 14, medium 27 x 19, large 35 x 25, grand 44 x 31); every 5% a building
  costs above or below that price (district factors) adds or takes away `per` rows or columns (stall, small, medium 1;
  large 1.5; grand 2), whichever keeps the tier's shape. A pricier building never has a smaller floor in either
  direction and always has more cells, across every city (tools/logic.test.mjs, tools/backend-world.mjs):

  | tier | cheapest (price, where) | dearest (price, where) |
  |---|---|---|
  | stall | 10 x 9 (1,900, a capital) | 14 x 12 (2,700, Lantern Hill); docks / Old Town 11 x 9 (2,050), Market Square 14 x 11 (2,600) |
  | small | 16 x 13 (4,600, a capital) | 20 x 16 (6,500, Lantern Hill) |
  | medium | 25 x 18 (22,950, a capital) | 29 x 21 (32,400, Lantern Hill) |
  | large | 32 x 23 (68,850, a capital) | 38 x 28 (97,200, Lantern Hill) |
  | grand | 40 x 28 (206,550, a capital) | 48 x 34 (291,600, Lantern Hill) |

  The building panel and the Property page show each floor (cells, and how much bigger or smaller than yours).
- **A new store has one shelf and the checkout**, by the door (shop.js `starterLayout`: the shelf just left of the door
  three rows in, the till right of it two rows in; the server's `open_store` makes the same two). The till stays because
  NPC customers will not buy without one. Everything else is bought on the Build panel, at new prices (data.js FIXTURES
  = server `fixture_kinds`): shelf 150, fridge 300, produce bin 100, armor rack 200, checkout 250 (the server-only kinds:
  end-cap 180, produce stand 220, weapon rack 200, display case 450, decor 50). Taking one down refunds half; a move
  that leaves one outside the new floor refunds all of it. tools/econ-sim.mjs checks 4a-4c: a casual stall's purse
  holds a second shelf within its first session; furnishing the dearest grand house (120 fixtures, 19,650 gold) is
  ~6 hours of a level-25 player's kept gold; any full floor's fixtures pay themselves back at its ceiling in under 2 h.
- **Layouts move with the store** (shop.js `layoutShift`, server `aotd.fit_layout`): moving to a building with another
  floor shifts the whole layout as one (every fixture keeps its place against the others) so it is centred on the door
  with its front two rows from the front wall, never past a wall (a layout bigger than the floor keeps its back-left
  corner). What then lies outside the floor comes down: stock to the bag (bank when full), full cost refunded, the same
  on the server, the offline client (game.js setStore) and the net.js stand-in. Reopening a closed store in the very
  building it was closed in keeps the larger of the two floors. Online the client takes the floor from the server's
  house (load_character), never from the building's grid.
- migration 20261221110000_aotd_price_floors_and_fixtures.sql (live already has 090000, 090100 and 100000): sets every
  `aotd.city_plots` floor from the list of every (tier, price) the cities have; **floors only grow for existing stores**
  (a store whose building's floor shrank, a docks or capital stall at 11 x 9 or 10 x 9, keeps its 12 x 10 until it
  moves); moves every store's layout toward its door on its own floor (nothing comes down, no gold moves); sets the
  new fixture prices; replaces `open_store` (starter by the door, `fit_layout` on a move). Safe to run twice.

As built (D, 2026-12-20, real-day settlement): property money is charged once a real day at 3x the shop-day unit
(economy.js PROPERTY: realDaySecs 86400, dayMult 3, maxCatchupDays 7, starterDays 7). Prices are 90 rentDay units
(tools/econ-sim.mjs checks 3a-3e): buying your store pays back in ~37 real days, an NPC merchant in ~58, letting to
players at the city rent earns 82% of it a day; a 1 h/day casual's stall till takes 7.7x the stall rent and a 4 h/day
regular's 31x (nobody is evicted by normal play); a level-25 regular buys a small shop in half a day of play and a
grand house in ~18. District factors (city.js DISTRICT_FACTOR, market 1.15 ... docks 0.9, capitals 0.85) move price
and rent together. Brindlemarket has 352 buildings on 17 streets (90 left most of 600 x 480 m empty fields), each
capital ~85; plot ids are generation order (append streets only). city.js data shape is documented at the top of
js/city.js.

## 5. Property (client: js/property.js + ui-property.js; server: aotd.properties)

- Every city plot is a **property** with a stable id. Unowned property belongs to the city: it is **for sale** at
  its price, and the city also **rents** it by the shop day.
- A new character has **no house**. They can rent a building from the city (or from a player), or buy one.
- **Your store** is the one building you occupy (as owner or tenant): its stock, fixtures and staff live there.
  Moving shop moves fixtures and stock (fixtures over the new grid go back to the bag).
- An owner can own several buildings. For each one they don't occupy they choose:
  - **Empty** (costs property tax only),
  - **Rent to NPCs**: a wandering NPC merchant moves in and pays `rentDay * 0.7` a shop day; their shop opens there,
  - **Rent to players**: listed with an asking rent; a player who takes it pays that rent each shop day to the owner.
    Three unpaid days evicts the tenant; the owner can give notice (evicted after one shop day).
  - **Sell**: back to the city instantly at 60% of price, or listed for a player at an asking price.
- Property tax (the sink): `price * 0.002` a shop day per owned building. Settled with the shop (`settle_shop`).
- **Change (lead, 2026-12-20):** property money (rent, NPC rent, tax) is charged per real day (86,400 s) at 3x these
  per-shop-day amounts, at most 7 days at once; see "RPC contract" below for the exact rules.
- The server is authoritative for every gold move (buy, sell, rent, tax); the client shows and asks.

Server objects (new migration): `aotd.properties` (server_id, prop_id, city, tier, price, rent_day, owner_id,
occupant_id, mode in ('city','empty','npc','player_rent','owner'), asking_rent, asking_price, tenant_since,
rent_paid_until, notice_at), `aotd.houses.property_id`; `create_character` no longer makes a house; RPCs
`list_properties(city)`, `buy_property`, `sell_property`, `list_property_for_sale`, `buy_listed_property`,
`set_property_mode`, `rent_property`, `leave_property`, `give_notice`, and settlement inside `settle_shop`.
Existing characters keep their store: each existing house is mapped onto a Brindlemarket stall they now rent.

## 6. Multiplayer

Positions stay on the per-server channel (128 players). Remote players outside VIEW_R are not drawn.
Server movement checks keep their per-second credit; only the bounds and precision change.

## 7. Work owners on this branch (one owner per file area)

| area | files |
|---|---|
| A. collision, paths, simulation streaming | js/nav.js, js/fight.js, js/combat.js (aggro grid), the step/spawn part of js/game.js, new js/stream.js |
| B. terrain and scatter streaming | js/scenery.js, scenery-ground.js, scenery-scatter.js, scenery-detail.js, scenery-bake.js, scenery-worker.js |
| C. zones at scale | js/zone.js, js/world.js (POIs, data only) |
| D. cities and property (client) | new js/city.js, js/property.js, js/ui-property.js, the TOWN/house parts of js/game.js, syncHouses/city in js/main.js, js/online.js + js/net.js property calls, js/economy.js |
| E. server | supabase/migrations (new files only), tools/gen-field-terrain.mjs, tools/movement-check.mjs, tools/terrain-check.mjs, tools/backend-check, js/field-session.js |

Codex (visual assets) owns tools/art/, assets/, and the look of themes; this branch does not change those.

## 8. Models for Codex to make

City building shells, one per tier per style (Brindlemarket timber-and-plaster, plus each race capital's style):
stall, small shop, medium shop, large shop / warehouse, grand house. Each needs a door on +z, a sign board slot, and
a "For Sale" / "For Rent" sign variant. Plus: city wall segment + gate, fountain, bank, inn, market awnings, street
lamps, cobbled street decals, dock pieces.

Travel (js/travel.js, ui-travel.js) adds two more: **the Runaway Trolley** mount (a shopping trolley the hero stands on
the back of; now a box-and-cylinder placeholder built in ui-travel.js `makeTrolley()`; suggested
`assets/models/mount_trolley.glb`, ~1.1 m long, handle toward local -z, wheels at y = 0) and a **Loading Dock** prop for
the dock clerk to stand at (the clerk uses `staff_stocker` for now; a van or a pallet stack beside him would help).

## 9. Travel (js/travel.js)

Thirty zones of 1.28 km need more than walking. Before this, travel was the roads (E at an exit sign) and the world
map's click-to-travel to a *neighbouring* zone. Added:

- **The Runaway Trolley** (mount, key X, rebindable as "Ride the trolley"). 1.5 s standing still, out of combat, fields
  and Brindlemarket only. Speed x1.6 capped at **9.2 m/s** (walking is ~6.1), under the server's 9.5 m/s walking credit,
  so it works online with no server change. You fall off when hit, when you cast or attack, when combat starts, in
  PvP, and indoors/underground.
- **Horse paths** (docs/ROADS.md HORSES; they replaced the Loading Docks, and an old save's stamped docks count as found).
  Every town, hub and capital has a stable with a stablehand on free ground: `js/horse-sites.js`, written and checked by
  `node tools/horse-sites.mjs --write`, which also rewrites the same table in the migration. Run it after moving anything
  in a town. The five race capitals and Brindlemarket are known to all and free; any other place is found by walking onto its
  green. Fare `roads x (1 + ceil(level / 3))`. The rules are in `js/horse-paths.js` (no DOM), the ride in `js/travel.js`,
  the pictures in `js/ui-travel.js`, `js/horse-model.js` and `js/horse-stable.js`.
  The ride is about 10 s a zone and 45 s at most, shortened inside a zone behind a veil when it is long. It crosses borders
  with `G.cross(to, { from, ride: true })` when there is one, else `G.enter`.
- **Recall** (key T, and the button by the till): 6 s standing still, not in a fight, to the door of your shop, else a building
  you own or rent, else your studio flat. Ten minutes between two.
- Online the server decides (`20261225190000_aotd_horses.sql`: `horse_book`, `discover_place`, `ride_horse`,
  `recall_begin`, `recall_finish`). It moves the character to the other stable as soon as the ride is booked; the client
  sends no positions until it gets there (`G.fieldHold`), so nothing is ever restored.
- Checks: `tools/horses.test.mjs` (rules, the offline game, the server on PGlite) and `tools/horses-check.mjs` (the page).

## RPC contract

Server side of sections 1, 5 and 6 (owner: E). Migrations `supabase/migrations/20261221090000_aotd_massive_world.sql`
(schema, rules, RPCs) and `20261221090100_aotd_world_data.sql` (generated by `node aisle-of-the-damned/tools/gen-field-terrain.mjs --write`
from `js/scale.js`, `js/zone.js`, `js/city.js`; run it again after any of them changes). Every RPC is called through
PostgREST with named arguments, exactly as now (`call('name', { p_...: ... })`). Errors are Postgres exceptions with a
`PTnnn` code and a message the client can show as is. All gold moves happen on the server inside one transaction.

### Sizes and positions

- `aotd.zone_bounds(zone)` = `[hx, hz]`: `town` (Brindlemarket) `[300, 240]`, every field zone `[640, 640]`, anything else null.
  `aotd.plaza_r()` = 24. These mirror `js/scale.js`; `tools/backend-check.mjs` fails if they drift.
- Positions are `double precision` everywhere (characters, corpses, movement). The movement RPCs keep their names and
  argument names; their coordinate arguments are now float8:
  `heartbeat(p_character, p_x, p_y, p_z, p_zone)`, `field_heartbeat(p_character, p_zone, p_x, p_z, p_warned)`,
  `field_move(p_character, p_zone, p_x, p_z, p_warned, p_move)`,
  `field_path(p_character, p_zone, p_x, p_z, p_warned, p_move, p_points, p_gate text default null)`.
- **New `p_gate`** (optional): when walking into a private room (`p_zone` in `shop`, `visit`, `dungeon`, `duel`), pass the id of
  the door used: a property id (`'brindle_017'`) for a store or a visit, or a civic id (`'cellar'`, `'duel'`, a field
  dungeon id). Without it the server takes the nearest door of a matching kind within 9 m. The door must be within 9 m of
  the last accepted position and the walk from there to the door's exit point (to the door itself when the exit is more than 3 m away) must be clear. Leaving the room returns the
  player to that door's exit point: `plot.exit` if city.js gives one, else 1 m out of the door along the building's
  facing, `[door.x + sin(rot), door.z + cos(rot)]` (also civic doors with a footprint; a field dungeon exits at its
  entrance + (2, 2), a field store at the store, the Duel Post at the town spawn).
- Walking rules unchanged: 8 m credit refilled at 9.5 m/s, at most 32 bends and 8 KB per call, roads land within 3 m of
  their arrival point, the PvP safe plaza is r 24 around (0,0) in the five capitals' zones and the Middling Wood.
- Spawns come from data (`aotd.zone_spawns`, generated): a field's respawn is `zone.city ? [0, 4] : arrivalPoint(zone, null)`
  (as game.js); Brindlemarket's is `buildCity('brindlemarket').spawn` (fallback `[0, 2]`), also where a PvP death in town lands
  (within 4 m). Town arrival from the Middling Wood road is `city.arrival` if city.js gives one, else the gate to
  `middling_wood` moved 2 m towards (0,0).
- Saves from before the scale-up are converted once: field positions times 640/60, town positions to the town arrival
  point. A save inside a wall still resets to the zone's spawn on the next move (as before).

### Collision shapes (server = client, so nav.js must use exactly this)

- Circles `{x, z, r}` (r <= 12) and oriented boxes `{x, z, hw, hd, rot}` (half extents along the box's local x and z,
  `sqrt(hw² + hd²) <= 24`; city.js boxes longer than that are split into equal pieces by the generator). `rot` is radians
  as three.js `rotation.y`: local (lx, lz) is world `(x + lx·cos rot + lz·sin rot, z − lx·sin rot + lz·cos rot)`.
- A body (player) keeps 0.4 m from obstacles and from the edge in fields, 0 in town (as now); projectiles use 0.
- The rule is js/nav.js `outdoorSurface` (engineer A), which the server copies step for step: slack
  `s = max(1e-5, largest |coordinate| of the segment · 2.4e-7)`. A segment A→B is **blocked** by a circle if its distance
  to the centre is `< r + pad − s'`, by a box (a rounded rectangle of radius pad) if its distance to the rectangle is
  `< pad − s'`, where `s' = s` when the segment's nearest point is A and `s/2` otherwise; with pad 0 a box blocks when the
  segment meets the box shrunk by `s'`. Out of bounds: `|x| > hx − pad` or `|z| > hz − pad` (exactly) at either end.
  `tools/terrain-check.mjs` compares the SQL with nav.js on random segments in every zone.

### Property

A property is one city plot on one server. Ids, names, tiers, prices, rents, grids and doors come from
`buildCity(cityId).plots` (city ids: `brindlemarket` (the `town` zone) and the five capitals `crumbton`, `mulch_halls`,
`gearhold`, `snoutfall`, `wickhaven`, which live in their field zones). Every server (also ones made later by spill-over)
has a row for every plot.

Rules (also in `server_list().config.property`). **Property day = 86,400 s (one real day)**: property money is settled per
real day, not per 1,200 s shop day, so an offline player is not charged 72 shop days a day. Prices (`price`) and the
per-shop-day rents (`rent_day`, a player's `asking_rent`) come from city.js plots via `aotd.city_plots`; every per-day amount
is charged at **3 times** its shop-day value (`day_mult`):
- rent (tenant to the city, or tenant to the owner): `rent × 3` per real day, where rent is `rent_day` (city) or `asking_rent`
  (player); the first real day (`rent × 3`) is paid up front when renting;
- property tax per owned building: `max(1, round(price × 0.002 × 3))` per real day;
- an NPC tenant pays the owner `round(rent_day × 0.7 × 3)` per real day;
- 3 unpaid rent days evict the tenant; 3 unpaid tax days hand the building back to the city; notice evicts at the first
  real-day boundary at least 24 h after the notice;
- days are settled in whole real days, at most 7 at a time (`max_catchup`); time beyond that is not charged;
- selling back to the city pays `floor(price × 0.6)`; one character owns at most 12 buildings (PT409 'you own as many
  buildings as one character can').
- Auntie Brindle's starter stall (`claim_starter_stall`): the next `starter_days` (7) real days rent-free, once per character.
Shop NPC sales, wages and tips (`settle_store`, inside `settle_shop`) keep their shop-day timing.
A character has at most one **store** (the building it occupies, as owner or tenant).
Moving the store into another building takes its fixtures, stock and staff along; the whole layout moves toward the new
door (`aotd.fit_layout`, js/shop.js layoutShift, since 20261221110000); fixtures that then lie outside the new floor
are taken down, their stock goes to the bag (bank if full) and their full fixture cost is refunded. Leaving or losing a
building closes the store: it keeps its fixtures, stock and staff (no wages, no sales) until the character rents or buys again.

`prop` (the JSON of one property):
```
{ id, city, zone, name, district, tier, price, rent_day, grid: [w, h], door: [x, z],
  mode: 'city' | 'empty' | 'npc' | 'player_rent' | 'owner',
  owner_id, owner_name,                 // null: the city owns it
  occupant_id, occupant_name,           // the character whose store is inside (owner or tenant), else null
  occupant: 'owner' | 'tenant' | 'npc' | null, npc_name,
  house_id, store_name,                 // the store inside (null if none; NPC shops have none)
  for_sale, sale_price,                 // city: vacant city buildings at price; player: asking price
  for_rent, rent, rent_per_day,         // rent: per shop day (rent_day or asking rent); rent_per_day = rent × 3, charged per real day
  tax_per_day,                          // max(1, round(price × 0.002 × 3))
  tenant_since, notice_at, evict_at,
  mine: 'owner' | 'tenant' | null,      // the caller's relation
  unpaid_days, rent_credit, asking_rent, asking_price, settled_at, next_day_at }   // only for the owner and the occupant
```

| RPC | returns | notes |
|---|---|---|
| `list_properties(p_server bigint, p_city text default null)` | `{ server_id, city, rules, properties: [prop] }` | one call per city view (null: every city). Caller must be on the server (PT403 'join that server first'). `rules` = the config above. |
| `buy_property(p_character uuid, p_property text)` | `{ ok, property: prop, gold, store }` | buy a vacant city building at `price`. If the buyer has no store, it moves in (mode `owner`), else mode `empty`. A city tenant may buy the building it rents (it stays, as owner). |
| `sell_property(p_character uuid, p_property text)` | `{ ok, refund, property: prop, gold, store }` | owner sells to the city at 60%. A player tenant stays, now renting from the city; an NPC leaves; the owner's own store closes. |
| `list_property_for_sale(p_character uuid, p_property text, p_price bigint)` | `{ ok, property: prop }` | owner asks a price (1 to 1,000,000,000,000); `p_price` null takes it off the market. |
| `buy_listed_property(p_character uuid, p_property text, p_price bigint)` | `{ ok, paid, property: prop, gold, store }` | buy from a player at the asking price; `p_price` must equal it (PT409 'the price changed'). Tenants and NPCs stay with the building; the seller's own store closes; the buyer moves in if it has no store and the building is vacant. |
| `set_property_mode(p_character uuid, p_property text, p_mode text, p_rent bigint default null)` | `{ ok, property: prop, gold, store }` | owner only. `owner`: move your store in (an NPC leaves; a player tenant: PT409 'give your tenant notice first'); `empty`; `npc`; `player_rent` with `p_rent` 1 to 1,000,000,000 (changing the rent of a sitting tenant: notice first). `empty`/`npc`/`player_rent` while your own store is inside: PT409 'move your store out first'. |
| `rent_property(p_character uuid, p_property text, p_rent bigint default null)` | `{ ok, paid, property: prop, gold, store }` | rent a vacant city building (`rent_day`) or a vacant `player_rent` building (asking rent; paid to the owner). `p_rent`, if given, must equal the rent (PT409 'the rent changed'). The first real day (`rent × 3`, returned as `paid`) is paid now. The caller's store moves in (a building it rented before is given up; a building it owns and occupied becomes `empty`). Not your own building (PT409 'that is your own building: use set_property_mode'). |
| `leave_property(p_character uuid)` | `{ ok, property: prop, store: null }` | give up the building your store is in (a tenant just leaves, no refund; an owner's building becomes `empty`). PT404 'you have no store to leave'. |
| `give_notice(p_character uuid, p_property text)` | `{ ok, property: prop }` | owner of a `player_rent` building with a tenant; the tenant is evicted at the first real-day boundary at least 24 h later. PT409 'there is no tenant to give notice to' / 'your tenant already has notice'. |
| `claim_starter_stall(p_character uuid)` | `{ ok, paid: 0, days: 7, property: prop, gold, store }` | Auntie Brindle's corner stall ("Under the Floorboards", step s1): rents the caller the cheapest vacant Brindlemarket `stall` in district `market` (ties: lowest `prop_id`) from the city like `rent_property`, nothing charged, the next 7 real days paid (`config.property.starter_days`; after that, city rent). Once per character, ever (PT409 'Auntie Brindle has already given you a stall'); not with a store (PT409 'you already have a store'); PT403 'talk to Auntie Brindle first' until the character has taken up `main_a1_root_cellar` on the server (accepted or finished: `accept_quest` checks the level and that the earlier chapter was turned in); PT409 'no market stall is free'. Trust: the step inside the line is client-reported, so a client could claim right after accepting the line, before the talk; nothing else is gained. |
| `settle_properties(p_character uuid)` | `{ days, rent_paid, rent_income, npc_income, tax, evicted: [id], repossessed: [id], gold }` (days: real days) | settles every building the character owns and the one it occupies (also callable with no store). Anyone's settlement also settles the other party of that building, so an offline tenant still pays. |
| `settle_shop(p_character uuid, p_listings bigint[])` | as before, plus `property: <settle_properties result>` | runs `settle_properties` first. Raises PT404 'you have no store yet' when the character has no store: call `settle_properties` instead. |

Changed existing RPCs:
- `create_character` makes no house any more (`load_character(...).house` is null until the first rent or buy).
- `aotd.my_house` (behind every store RPC: `place_fixture`, `list_item`, `hire_staff`, ...) raises **PT404 'you have no store yet'**.
- `load_character` adds `property` (the prop the store is in, or null) and `properties` (every prop the character owns);
  `house` is null while the store is closed. A closed store is `closed_store`: the house JSON (`id`, `name`, `fixtures`,
  `listings`, `staff`, ...) plus `property_id` (the building it was in), `reason` ('evicted' | 'notice' | 'repossessed' |
  'sold' | 'left'), `at` (when) and `message` (one sentence to show as is; it ends with "Your fixtures, staff and stock
  wait packed up until you rent or buy again."). Stock on a closed store can be taken back with `unlist_item`.
  `starter_stall`: `{ property_id, claimed_at }` once Auntie Brindle's stall was claimed, else null.
- `list_houses(p_server)` lists open stores only and adds `property`, `city`, `door: [x, z]` to each.
- `list_shop` / `buy_from_shop` / `buy_at_price` on a closed store: PT404 'that store is closed'.
- `expand_house`: PT409 'buy or rent a bigger building to grow your store' (a store's grid is its building's).
- `place_fixture`: at most 120 fixtures a store (PT409 'the store is full of fixtures'; was 60), since
  `20261221100000_aotd_bigger_interiors.sql`, which also grew every `aotd.city_plots` grid to its tier's new floor and
  every store (open, or closed in a building) to its building's (fixtures keep their cells; grids allowed up to 64).
- Since `20261221110000_aotd_price_floors_and_fixtures.sql`: a building's grid follows its price (city.js floorFor); a
  first store (`open_store`, behind every rent / buy / move-in / claim_starter_stall) has one shelf and one checkout
  by the door; `place_fixture` charges the new `fixture_kinds` prices (shelf 150, fridge 300, bin 100, armor rack 200,
  checkout 250); a move shifts the layout toward the door and refunds what no longer fits in full.

Common errors: PT404 'no such building', PT409 'that building is not for sale' / 'that building is not for rent' /
'you already own that building', PT403 'you do not own that building', PT402 'not enough gold', PT400 'unknown mode',
PT400 'price must be 1 to 1,000,000,000,000', PT400 'rent must be 1 to 1,000,000,000'.


## Server asks, done

From D (client), 2026-12-20, answered by E (server) the same day:

1. Auntie Brindle's corner stall: `claim_starter_stall`, exactly as asked (see the RPC table). The step gate is "the character
   has taken up `main_a1_root_cellar` on the server" (steps inside a line are client-reported); once per character via
   `aotd.starter_claims`.
2. `load_character.closed_store` carries `id`, `property_id`, `name`, `reason` (also 'left' for leave_property), `at`, `message`.
3. `settle_properties(p_character)` online takes no other arguments; it works with no store.

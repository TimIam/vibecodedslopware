# Lumberjacking, Farming and yards: the contract

Tim, 2026-12-23: lumberjacking as a profession, better wood in harder zones, "just like mining"; wild plants that give
seeds and bulbs to plant at home; forage potatoes and plant them; apple trees that grow over time; catch a sheep or a cow
and bring it back to your yard; "the bigger the houses are, the bigger the yard you have".

**The rules are code, not this page:** `js/farming.js` (growth, watering, animals, yard sizes, `yardLayout`), `js/items.js`
(materials, `gather`, `SEED_CHANCE`, `GATHERING`, dishes `roast` and `crumble`, the wool blanket), `js/world.js`
(`GATHER.wood / crops / fruit`, `z.gather.wood / crops / fruit`). They are the foundation every part shares: do not change
a number or an id there on your own; tell the coordinator in your report if one is wrong.

## How it plays

- **Lumberjacking** (secondary, free to learn). Fellable trees stand in every field zone, wood tier = zone level band, like
  ore. Walk up, act: a few axe swings (about 2.5 s, cancelled by moving or being hit), the tree falls, wood goes in the bag, a stump stays
  until it regrows (60 s, as nodes do). Herbalism no longer gives wood. Characters who already know Herbalism are given
  Lumberjacking at the same skill, so nobody loses what they could gather.
  Every ordinary tree of the scenery can be felled the same way (`js/forest.js`: oak, birch, willow, spruce, apple, acacia, dead
  and burnt; not mushrooms, coral, cactus or crystal). It gives the wood of the nearest lumber tree and is back after 60 s. Its
  node is `{ plain: true, tree }`, outside `zone.nodes`; `js/forest-view.js` saws the scenery's own model through. No label
  floats over it, only the prompt, and only for who knows Lumberjacking. Trees inside towns are props and stay up.
  A tree is called what it looks like: the lumber trees are a Scots Pine, Mossy Linden, Ash Tree, Red Oak and Golden Birch
  (`js/wild.js` LUMBER). A wood is a grade of timber any tree of the zone may give, so its name is no species: Cratewood,
  Mossbark, Bonewood, Emberwood, Lanternwood. Ids are the old ones (`crate_pine` ...), and `was` in `js/items.js` and
  `js/world.js` is the name the database was seeded with.
- **Farming** (secondary, free to learn). In the wild: roots, crops and wild fruit trees, tiered the same way.
  They come up one by one, 12 m or more apart, never in beds or groups (Tim, 2026-12-30); `js/zone.js` strew() spreads them
  once the hills are there (`zone.sown` keeps the first planting, which the hills are fitted round). A climber (the snow
  pea) grows up a fence, wall, stone, lamp post, ice or rock (`node.on`), drawn on its real shape by `buildVine`.
  They give the crop, and at times its seed or sapling; picking wild herbs at times gives herb seeds.
- **The yard** is behind the building your store is in (the studio flat's when the store is packed): out of the shop's or
  the studio's **back door**, `G.mode = 'yard'`. Everyone has one; its size follows the building. Contents belong to the
  character. Beds take roots, seeds and herb seeds; tree holes take saplings. Plants grow in real time, online or not.
  Water once per growing (a quarter off the wait); dig in compost for two more. Trees keep bearing.
- **Livestock.** Buy a Livestock Lead (10g) from a supplier, walk up to a calm cow or sheep in Furrowfield or Millbrook
  Downs, act: it is on the lead and walks behind you, through gates and doors. In your yard it goes in the pasture. Feed it hay (2g) or any
  root or crop once a day: milk every 4 h, wool every 6 h, now and then compost. Hungry animals just stop making things; they never die.
- Crops, fruit and milk stock shop shelves, cook into ten new dishes, or feed the animals.

## Names shared between the parts

Node kinds in `zone.nodes`: `'tree'` (prof `lumberjacking`), `'crop'` and `'fruit'` (prof `farming`), beside `'herb' 'ore' 'mushroom'`.

Server calls (`aotd.*`, all `(p_character uuid, ...)`), the same names camelCased on the net object (`Net.farmState()`...), offline and online.
Every one returns the whole farm, `farm_state`'s shape, plus `got: [{ def, qty, item }]`, `skill`, `skill_up` where something came of it:

| RPC | args | does |
|---|---|---|
| `farm_state` | | `{ now, yard: { property, grid: [w, h], beds, trees, animals }, plots: [plot], animals: [animal] }`, times in ms |
| `farm_plant` | `p_kind 'bed'/'tree', p_slot int, p_item text` | takes one of the item from the bag, plants it (skill `req`) |
| `farm_water` | `p_kind, p_slot` | once per growing |
| `farm_compost` | `p_kind, p_slot` | takes one `farm_compost` |
| `farm_harvest` | `p_kind, p_slot` | ripe only; a bed is cleared, a tree starts its next fruit; Farming skill-up |
| `farm_uproot` | `p_kind, p_slot` | clears it, gives nothing |
| `farm_catch` | `p_animal 'cow'/'sheep'` | takes one `livestock_lead`; the animal is `state 'led'` |
| `farm_house` | `p_id, p_name text null` | the led animal into the first free pasture place, fed for a day |
| `farm_feed` | `p_id, p_item text` | takes one feed |
| `farm_collect` | `p_id` | milk or wool, perhaps compost; Farming skill-up |
| `farm_rename` / `farm_release` | `p_id, p_name` / `p_id` | |

Plot: `{ kind, slot, crop, planted_at, ready_at, grown, watered, compost, resting }`. Animal: `{ id, kind, name, state, slot, fed_until, ready_at, resting }`.
`resting` = past the present yard's room: frozen (the server moves its clocks on by the time it rested when it comes back).

Client state: `G.farm` = the last answer (offline too), `G.farmNow()` = the server's present time in ms, `G.farmCall(name, ...args)` →
promise of `{ ok, reason?, data? }`; it stores the answer in `G.farm`, puts `got` in the bag the way the other server-made items get there, and says what came of it.

## Who owns which files

| Part | New files | Edits |
|---|---|---|
| SERVER | `supabase/migrations/20261224180000_aotd_farming.sql`, `tools/gen-farming.mjs`, `tools/backend-farming.mjs` | `js/net.js`, `js/online.js`, `tools/backend-*.mjs` |
| WILD | `js/wild.js` (swing action, wild helpers), `tools/wild.test.mjs` | `js/zone.js`, `js/game.js` gather part, `js/main.js` node view and minimap, `js/questnav.js`, `js/vfx.js` node part |
| TREES art | `js/tree-models.js` | `js/chars.js` (swing pose, axe in hand), audio for the chop and the fall |
| CROPS art | `js/crop-models.js` | |
| ORCHARD art | `js/orchard-models.js` | |
| YARD | `js/yard.js` (mode, collision), `js/yard-view.js` | `js/game.js` enter/interactables for the mode, `js/shop-view.js` back door, `js/main.js` mode switch, camera, `js/scenery.js` lighting for the mode, `js/audio.js` ambience |
| FARM play | `js/farm-play.js`, `js/farm-view.js` (draws plots), `js/ui-farm.js`, `css/farm.css` | professions pages, tutorial, prompts |
| LIVESTOCK | `js/livestock.js`, `js/livestock-view.js` | `js/game.js` follow through doors, `js/fight.js` if needed |
| GOODS | icons, shelf models, dish models and portraits for the new items | `js/ui-icons*.js`, `js/dish-models.js`, `js/data.js` itemKind, supplies list, sounds, `docs/ITEMS.md`, econ and items checks |

Model factories, all synchronous, return a `THREE.Group` at the origin standing on y = 0, 1 unit = 1 m, front +z; geometry and materials cached and marked shared (see `js/mushroom-models.js`, `js/models.js` `keep`):

```js
// tree-models.js
buildChopTree(tier, seed)      // userData.fell(t): 0 standing .. 1 on the ground; userData.shake(k)
buildStump(tier, seed)         buildAxe()
// crop-models.js
buildBed({ watered, compost }) // farming.js BED size, soil in a wooden or stone edge
buildCrop(cropId, stage, seed) // a whole bed's planting, stage 0..4 (plotState), roots, crops and herbs
buildWildCrop(cropId, seed)    // a wild patch
// orchard-models.js
buildFruitTree(cropId, stage, { fruit: 0..1, grown }, seed)     // sapling 0 .. grown 4; fruit = how ripe the crop on it is
buildWildFruitTree(cropId, seed)     // userData.fruit: the group to hide once picked
// yard-view.js
buildYard({ scene, zone, hemi, sun, renderer, layout, race, tier, day })
// farm-view.js  syncFarm({ group, farm, layout, now })        livestock-view.js  syncAnimals({ group, G, dt, now })
```

Until a part you need exists, use a plain stand-in behind the same call in your own file (guarded dynamic import), so the parts drop together.
Nothing here may move the terrain the server mirrors: new nodes go on their own random stream after everything else, as the mushrooms do, and `node tools/gen-field-terrain.mjs` must still print "Matches".

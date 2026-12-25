# Swimming

What the owner asked for: "make swimming animations and ability to go in the water. Animations will need to be made for all open
world MOBS that are in a zone that has water. There should be water MOBS that you can fight in the water. Some mobs don't need
this because they don't go in the water, for instance the Brookside Wasp would never swim. Fish should evade if you leave the water."

## Rules (owner: RULES; everybody else reads these fields and never works them out again)

- `js/swim.js` (pure, no DOM, no three) decides everything. Water depth is `zone.water.depth(x, z)` (js/water.js): metres inside the
  waterline. Ponds, bays and city basins stay as they are now; only rivers and lakes can be swum.
- `WADE = 0.3`, `SWIM = 1.0`: up to SWIM a body wades (it walks, slower); past it, it swims.
- On every fighter: **`e.wet`** = depth where it is in the water (0 on land and on a bridge), **`e.swimming`** = boolean, with a little
  hysteresis so it does not flicker at the edge. Other players' figures, pets and townsfolk get the same two fields from the same function.
- Bridges: somebody who came over an end walks on the deck; somebody who is swimming when they reach the deck goes on under it
  (latched, `e.swimming` stays true). Nobody climbs a deck from the side or steps off its side.
- Swimming speed 0.7, wading 0.85. The trolley (mount) is put away on entering the water and cannot be called in it. Fishing needs dry
  feet. Every skill, attack, potion, stealth and cast works in the water. No breath, no drowning, no diving: swimming is at the surface.
- Every monster def has **`water`**, from a table by def id, then model, then family:
  - `'swim'`  goes in after you and swims (most beasts, folk, undead, slimes);
  - `'fly'`   wasps, moths, bats, crows, gulls, wisps, drakes: crosses over the water at its usual height, never swims, needs no clip;
  - `'avoid'` stays on land (things of stone, iron, fire, dust, paper: golems, forklifts, ember hounds, dust bunnies...): at the bank it
    looks for a way round, and gives up and evades as today when there is none (STUCK_EVADE);
  - `'fish'`  lives in the water: spawns, roams and fights only where depth >= 1.2, and **evades home at once (1 s of grace) when its
    target is not in the water**, also when somebody on land shoots it. It never shows itself on land.
- Livestock wade and swim only when they bolt.
- Server: a migration makes low walls (water) stop nobody. Old clients keep walking round; nothing else may loosen.

## Clips and pictures

- A model that can swim has a looping clip named **`swim`** (0.8 to 1.6 s) in its GLB, for moving. Standing still in the water plays the
  same clip at 0.45 speed. In the water `attack`, `hit`, `cast` and `death` play as they are unless the model brings `swim_attack`.
- `js/monanim.js` plays it when `e.swimming`. The body is lowered so the waterline (WATER_Y in js/scenery-ground.js) cuts it at
  **`userData.swimLine`**: height in metres above the model's origin at scale 1. It is in `js/swim-lines.js` (one row per model, sorted; every art owner adds only their own rows, so merges stay easy).
- A model without the clip must still look sane: `move` at 0.6 speed, lowered to 55 % of its height.
- The swim clip has to read from above at 38 degrees and 14 m: paddling paws, sculling arms, a wake; never a walk cycle in water.

## Water creatures (owner: FISH)

Six new models `mon_w_*` for the zones that have rivers or lakes, retinted per zone, two kinds in most zones, at the zone's levels, each
with a funny grocery / supermarket name and catches or other existing goods as loot. No quest may depend on them yet.

## Who owns what

| owner | files |
|---|---|
| RULES | js/swim.js, js/fight.js, js/steer.js, js/nav.js, js/game.js, js/world.js (`water` table), js/zone.js spawns, js/online.js, js/net.js, the migration, logic tests |
| HERO | js/chars.js, js/swim-view.js (new: sinking, splashes, ripples, wakes, wet sounds for everybody), js/main.js hooks, js/fp-body.js, js/audio.js, pets |
| MOBS-A | swim clips: every animal, insect, slime and plant monster (tools/art/mon_beasts.py, mon_critters.py, their GLBs) and js/monanim.js |
| MOBS-B | swim clips: folk, undead, cultists, imps, things (the other tools/art/mon_*.py, their GLBs); their rows in js/swim-lines.js |
| FISH | tools/art/mon_water.py, the six GLBs, their definitions in js/world-water.js (new), imported by js/world.js with one line |

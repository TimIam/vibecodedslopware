# Hills and cliffs

Asked for by Tim on 25 December 2026: cliff sides and better terrain, because the open world was flat. All thirty open-world zones have it: each has a plan in `tools/gen-land.mjs`. Dungeons, shops and yards are flat.

## How it works

- **Play stays flat.** Every rule, here and on the server, works on (x, z). Height is only drawn: `landOf(zone).at(x, z)` in `js/land.js` says how high the ground is.
- **A cliff is a wall.** Each one is a run of thin boxes in `zone.boxes` marked `cliff`, and the same boxes are in `aotd.terrain_box` on the server. They stop walking bodies, monsters, sight and spells from both sides. A slope stops nobody.
- **Things are placed at height 0 as before.** Just before the picture is made `js/land-view.js` lifts every object by the land under it, and puts it back afterwards. New views need to do nothing, as long as their objects sit in the scene at their own x and z. Set `userData.grounded = true` on something that must not be lifted. Never add the land's height to such an object yourself, or it is lifted twice and hangs in the air (Vane's stores did, 29 December 2026): `sunkIn` in `js/stand.js` says how far a building is let in. The scenery's own trees are already built at their height, so a copy of one (`js/wild-view.js` makePlain, for felling) is `grounded`; `tools/tree-ground.test.mjs` checks it.
- **Where the drawn ground is not at 0** without a hill (the sea's edge, a pond's shallows, a river's bank, the boards of a ferry's dock) is `js/footing.js`: `js/swim-view.js` stands every body on it, `lies` in `js/main.js` whatever is dropped. The rules still say 0 and dry.
- **What is drawn between two bodies** in the world's own metres (a cow's lead) sits at the scene's origin and is not lifted at all: it adds `riseOf` itself. Something that is built at its own height already must be `grounded`, or it is lifted twice; a building is not one of these, it is placed at `sunkIn` and lifted like the rest.
- **What a shader places** (sparks, rings, danger zones, grass near the camera) adds `landLift(xz)` from `js/land-lift.js`.
- **The ground, trees and props** are built at their height by `js/scenery.js`. `env.heightAt` leaves the hills out (water beds, knolls); `__ad.landAt` or `LANDV.at` gives the hill.
- **The rock** is `js/scenery-cliffs.js`. What stone each kind of zone has is in `LOOK` (colours, how thick its beds are, how rough, how much grows over it). A plain wall inside the hill keeps a low sun from shining through at the foot. Two things must stay true or holes show in it: two tiles build the very same points where they meet (`node tools/cliff-seams.mjs`), and the ground mesh takes its step behind the rock (`lip` in `js/scenery-ground.js`) but under the grass strip on the brow (`WIDE`).
- **What stands on a slope** (`js/stand.js`, checked in all zones by `tools/stand.test.mjs`): loose and low things (logs, carts, rocks) lie along it, a fence or wall climbs with it, and upright things (trees, signs, towers) stay upright and are let into the ground. Crop fields and parking bays are only laid where the whole of one is level (`FIELD_FALL`) and nothing stands in it (`js/solids.js`); set dressing keeps off steep banks.
- **Roads** along a hillside are cut level into it (`roads` in `js/land-data.js`, worked out by `tools/gen-land.mjs`). Only the drawn height changes, so this needs no migration.
- **Camera and clicks:** `LANDV.open` keeps the camera out of the hill and `LANDV.hit` finds the ground under the pointer.
- **Moves that are no walk** (a monster's or companion's charge, a slip, the Cart Golem's rush, a pull, whoever is summoned or splits off) are one step of many metres: `js/reach.js` says where they end, or that there is no way. Every kind of fighter goes through it (`w.dashTo`, `w.pullTo`, `w.placeBy`); never set `e.x` by hand for a new one.
- **Monsters** take the long way round a cliff, or give up and walk home. They do not notice you across one (`w.cliff`).
- **Jumping** (`js/leap.js`, asked for by Tim on 26 December 2026): a hero who jumps into a cliff goes over it. Down off any edge, however tall; up only where the step is no higher than a jump (`CLIMB`, 1.2 m), so a cliff that tapers away can be climbed at its low end. There is no falling damage and no stun, ever. Walking into an edge still stops him. He flies from where he stood to a free spot beyond the wall, so nobody ever stands inside one; where there is no such spot, or only a pen he could not walk out of, the edge holds. Only the hero does this: monsters and companions go round. How it looks, for him and for everybody else, is `js/leap-view.js`: whoever crosses an edge is drawn falling or hopping, not put there.
- **The server and jumps:** the rule at the top of `js/leap.js` is also `aotd.leap_clear`, word for word. Change both or neither. The places low enough to climb are `lows` in `js/land.js` and rows of `aotd.cliff_low`. A leap is one step of the walk the game sends, marked `[x, z, 1]`, and from the moment he sets off he is said to be where he will come down.
- **Maps:** the local map shades the hills and draws each cliff with strokes on the side it falls to; the minimap shows the edge.

## Shaping a zone

1. Add or change its entry in `PLANS` in `tools/gen-land.mjs` (hill count, size and height, which way the cliffs look, ridges, steps; the comment above `PLANS` says what each word does).
2. `node tools/gen-land.mjs <zone>` writes `js/land-data.js`. It fits the cliffs between what already stands there; nothing moves. A line about a building "too near a cliff" means that building has no level ground.
3. `LAND_MIGRATIONS` in `tools/gen-field-terrain.mjs` says which migration holds which zones. Add the zone to one that is not live yet (or make a new one, copied from the last, and name it in `LATER_MIGRATIONS` in `tools/backend-world.mjs`), then `node tools/gen-field-terrain.mjs --write` fills it in. Mark a migration `sent: true` the moment it is handed over to be released: it is never written again, and a zone in it that has to change goes into a new one.
4. `ZONES=<zone> node --test tools/land.test.mjs`, then `node tools/land-server.test.mjs <zone>`, then `node tools/land-check.mjs --zone <zone>` and `node --test tools/stand.test.mjs`.

Changing a zone's layout (camps, nodes, roads, props) can put something inside a cliff. `land.test.mjs` fails when that happens: run steps 2 and 3 again.

## Releasing

Game first, then the migration. The new game keeps out of the cliffs by itself; an old game against the new server would be pulled back at every cliff. Each migration moves characters and bodies that stand inside a cliff to the nearest free spot and can run twice.

The jumps are the other way round: `20261226060000_aotd_cliff_leaps.sql` first, then the game. Old games never send a leap and notice nothing; a new game on the old server would be pulled back after every one (on PvP servers, the only ones that check).

Height and blocking everywhere, in numbers: `node tools/height-sweep.mjs [--shard 1/4]` (no browser: spots, people, charges, pulls, summons in all zones; `--js` measures an older version) and `node tools/height-check.mjs [--shard 1/2] [--camera]` (the real picture: every figure and thing against the drawn triangles, or the camera turned all the way round). Tests: `node --test tools/reach.test.mjs tools/footing.test.mjs`.

Checks for the jumps: `node --test tools/leap.test.mjs tools/leap-view.test.mjs`, `node tools/leap-server.test.mjs`, `node tools/land-server.test.mjs [zone ...]` (the real game jumping at the real server) and `node tools/leap-shots.mjs --out <dir>` for pictures.

Check for what floats, is sunk or stands in a building: `node --test tools/ground.test.mjs`, and on a graphics card `node tools/ground-check.mjs --part 1/6` (to 6/6, about a minute each), which measures everything as it is drawn, in every zone and the town. What is meant to hang is in its `EXCEPT`, what Tim still has to decide in its `LEFT`.

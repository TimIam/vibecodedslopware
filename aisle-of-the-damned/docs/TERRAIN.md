# Hills and cliffs

Asked for by Tim on 25 December 2026: cliff sides and better terrain, because the open world was flat. Finished so far: Furrowfield. The other zones are flat until they get a plan of their own.

## How it works

- **Play stays flat.** Every rule, here and on the server, works on (x, z). Height is only drawn: `landOf(zone).at(x, z)` in `js/land.js` says how high the ground is.
- **A cliff is a wall.** Each one is a run of thin boxes in `zone.boxes` marked `cliff`, and the same boxes are in `aotd.terrain_box` on the server. They stop bodies, monsters, sight and spells from both sides. A slope stops nobody.
- **Things are placed at height 0 as before.** Just before the picture is made `js/land-view.js` lifts every object by the land under it, and puts it back afterwards. New views need to do nothing, as long as their objects sit in the scene at their own x and z. Set `userData.grounded = true` on something that must not be lifted.
- **What a shader places** (sparks, rings, danger zones, grass near the camera) adds `landLift(xz)` from `js/land-lift.js`.
- **The ground, trees and props** are built at their height by `js/scenery.js`. `env.heightAt` leaves the hills out (water beds, knolls); `__ad.landAt` or `LANDV.at` gives the hill.
- **The rock** is `js/scenery-cliffs.js`. Its colours for each kind of zone are in `LOOK`.
- **Camera and clicks:** `LANDV.open` keeps the camera out of the hill and `LANDV.hit` finds the ground under the pointer.
- **Monsters** take the long way round a cliff, or give up and walk home. They do not notice you across one (`w.cliff`).
- There is no falling damage, and no way to jump down a cliff.

## Shaping a zone

1. Add or change its entry in `PLANS` in `tools/gen-land.mjs` (hill count, size and height, which way the cliffs look).
2. `node tools/gen-land.mjs <zone>` writes `js/land-data.js`. It fits the cliffs between what already stands there; nothing moves. A line about a building "too near a cliff" means that building has no level ground.
3. `node tools/gen-field-terrain.mjs --write` puts the walls into the cliff migration. Once that migration is live, never rewrite it: point `LAND_MIGRATION` at a new file.
4. `node --test tools/land.test.mjs`, then `node tools/land-server.test.mjs`, then `node tools/land-check.mjs --zone <zone>`.

Changing a zone's layout (camps, nodes, roads, props) can put something inside a cliff. `land.test.mjs` fails when that happens: run steps 2 and 3 again.

## Releasing

Game first, then the migration. The new game keeps out of the cliffs by itself; an old game against the new server would be pulled back at every cliff. The migration moves characters and bodies that stand inside a cliff to the nearest free spot and can run twice.

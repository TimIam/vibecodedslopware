# Level 7, THE CASTLE: the level module (`js/levels3d/castle.js`)

The 3D twin of `the-endgame-is-me/js/levels/castle.js`'s `art` block. Same layout, same world positions; everything
that can change is drawn from `g.props`, `g.cs`, `g.ruins`, `g.water` every frame (a save mid-destruction, an old
save's `castle_stump`, a donjon with no base all draw). Nothing is written to `g`. Models: `assets/README-castle.md`
(`env_castle.glb`), the yard is the city set (`assets/README-city.md`), trees from `env.glb` / `env_forest.glb`.

## What it does

| part | what |
|---|---|
| `assets` | `env_castle.glb, env_city.glb, env_forest.glb, critter_city_folk.glb, critter_rat.glb` |
| `palette` | late afternoon: warm low sun `#ffe4b4`, hazy horizon, cool fill; `beyond` forest green. Effects: stone dust and chips (`dust, foot, clod, crack, leaves, grit: true`) |
| `cacheKey` | `'castle'`: the static scenery is the same for every game (one build, reused by attract cuts) |
| `chunk` | 1000 = one chunk (a few hundred instances of a dozen models) |
| `ground()` | one shader, no textures: the Level 1 meadow (deeper greens) with flower drifts; the worn dirt track beside the road south of the moat; flagstones 8 x 7 in brick bond over the whole castle rectangle x 40..280, y 64..344 (mortar, bevel, grime patches as 2D's `vnoise < 0.32`, darker footings under the 20 px curtain wall and under the keep, contact shade at the wall feet, moss in the joints by the walls); the cobbled road x 140..184 from y 397 south and on past the map; a stone footing under the kerbs; the moat's water painted where the engine's sheet is not (past the map's edges, under the drawbridge), same colours and ripples; shade on the grass at the foot of the walls |
| `decorate()` | `castle_drawbridge` (162, 387); `castle_kerb` every 16 px on both banks from x -112 to 432, skipping the bridge; `castle_keep_steps` (160, 184); `castle_sidewall` x 2.5 and 317.5 at y 425.5 and two more lengths past the bottom; two rows of town roofs (`city_house_n_1`, `_n_3`) at y 474 and 503 either side of the road; the wood: 7 rows north of y = -12, 5 columns down each side to past the moat (front row full pines with shadows, the rest `pine_far_*` / `oak_far_*`), 40 bushes on the tree line. Nothing but grass is placed inside the map |
| `grass()` | tufts on grass only (`grassy(x, y)`: off the paving, the moat, the road, the side walls), 30 / 26 / 22 px past the top / sides / bottom |
| `props` | table below |
| `critters`, `corpses` | the city module's `CITY_CRITTERS` / `CITY_CORPSES` (folk tinted by `c.col`, rats black or brown); own fallback: folk x1.2 tinted, rat rigid |
| `water` | engine sheet, moat colours; `cell()` returns 0 for value 2 inside x 144..180 (the drawbridge deck, not rubble) |
| `under()` | stores this frame's game, camera, aim point and wall-clock dt for the prop draw functions |
| `worldSync()` | ruins, topples and fallen-tower heaps, moat fill pieces, the keep door, flames on a flattened burning gate, the fountain's spout, `g.cs.dust` |
| `over()` | a flickering glow on each standing `city_lamp` (height 7.5); the king's armour glint (`floor(g.t * 2.3 + id) % 5 === 0`, as 2D) |

No `camera()`: the engine's default (the 2D window on `g.cam`, 52 degrees).

## Mapping: rules kind -> models

`st` = `''`, `__stage1` (hp < 67%), `__stage2` (hp < 34%). Every lookup falls back (`first(api, ...)`); a kind with
no model at all returns `false` from `draw` and gets the engine's box.

| kind | how | models |
|---|---|---|
| `castle_wall`, `castle_keep` | `draw` | core `castle_<wall\|keep>_<seed % 4 + 1><st>`; per side N, E, S, W (`rotation.y` = PI, PI/2, 0, -PI/2) by `edge()` (= castle.js `edges()`, rebuilt from `g.cs.cell`, `g.cs.orig`, `g.cs.base`): 1 -> `…_merlons` (`…_merlons__stage2` at stage 2), 2 -> `…_broken_<((gc*3 + gr*5) % 8) % 4 + 1>` (not on the north side). Side parts cast no shadow |
| `castle_gate` | engine path, `model` | `castle_gate<st>` while `up` (burning: the engine's char tint and flames); `down` / gone: nothing (2D draws nothing), flames from `worldSync` if still burning, `castle_ruin_big_*` x 0.71 if it left a ruin |
| `castle_tower` | `draw` | `castle_tower_cone` / `_flat` / `_flat40` (w 40) / `_banner` (+ `castle_banner`) / `_donjon`, + `st`. Donjon at height 34 while `g.cs.base` is up, else 0. Flat tops carry `castle_ballista` at 34 / 39, turned on the boss, kicked back 1.6 px for 0.3 s when a `bolt` in `g.shots` starts from that tower |
| `castle_base` | `draw` | no wedge cut: `castle_base`; else `castle_base_plinth` + `castle_base_wedge_<k>` while `cuts[k] > 0`, `castle_base_debris_<k>` once cut |
| `castle_plinth` | `draw` | `castle_plinth<st>` |
| `castle_stump` (old saves) | `draw` | `castle_stump`; with cut wedges: plinth + wedges / debris + `castle_stump_ring` |
| `castle_rubble` | engine path, `model` | `castle_rubble_big_<seed % 4 + 1>` if `seed % 5 === 0`, else `castle_rubble_<seed % 4 + 1>` (seeded yaw, shoved, carried: the engine's) |
| `city_house, city_shop, city_pub, city_inn, city_chapel, city_fountain, city_tent, city_stall, city_lamp, city_rubble` | the city module's `CITY_PROPS` laid over an own fallback of the same names | as `assets/README-city.md`: `n` / `w` by `p.w < 33`, scaled to the plot, stages, `__down` wrecks |
| `g.ruins` (`castle: true`) | `worldSync` | w <= 14: `castle_ruin_<seed % 4 + 1>` x `(w + 4) / 14`; else `castle_ruin_big_<seed % 2 + 1>` x `(w + 4) / 34` |
| `g.ruins` (yard buildings) | `worldSync` | `city_fountain__ruin`; `city_inn__ruin_<seed % 4 + 1>`, `city_chapel__ruin_<…>` (x w/40, z h/48); `city_house_<n\|w>__ruin` (x w/24 or w/42, z h/24); else `castle_ruin_big_*` stretched |
| `g.cs.topples`, `!hit` | `worldSync` | the tower's `__stage2` model turned about its foot toward `t.ang`, `e = (t / 0.42)^2`, by `e * PI/2`; the donjon pivots at height 34 and goes on to PI/2 + asin(34 / 57) so its top reaches the ground; banner follows; four dust puffs off the top |
| `g.cs.topples`, `hit` | `worldSync` | `castle_fallen_flat` / `_cone` / `_donjon` at `t.x, t.y`, `rotation.y = -t.ang` (the true angle, not 2D's sixteenths) |
| `g.water` value 2 outside x 144..180 | `worldSync` | `castle_moatfill_<1..3>` at the cell centre (hash of the cell, quarter-turn yaw) over the engine's rubble shading |
| keep door | `worldSync` | `castle_keep_door` at (160, 184) while keep cells (11, 11) and (12, 11) stand; fades with them |
| `g.cs.dust` | `worldSync` | soft puffs `#c4b594` rising 7 px/s, alpha `(1 - t / life) * 0.5` |

Fade: the kinds drawn by `draw` do the engine's test themselves (`fadeOf`: the sight line from the camera to the
boss's feet and back through the footprint box inflated 8 px in x, up to the model's top -> 30%; to the aim point ->
45%; eased at 9 / s). Tops used: wall 17.2, keep 25.2, towers 37 / 42 / 56, donjon 34 + 49, base 37.2, plinth 30.7.
Hit: instance colour x 1.9 while `hitT > 0`, 0.6 px jog while `hitT > 0.07`.

## How to stage (localhost page; `B = __bh3`, `P = await import('/the-endgame-is-me/js/props.js')`)

```js
await B.jump(7); B.freeze(true); B.step(5); const g = B.g, b = g.boss, cs = g.cs, at = (c, r) => cs.cell[r * 24 + c];
b.x = 160; b.y = 250; B.step(40);                         // move the boss: start (160, 420), yard, north (160, 40)
P.hitProp(g, at(4, 27), 250, 0);                           // wall block to stage 2 (150 -> stage 1, 9999 -> gone, ruin + rubble)
P.ignite(g, g.props.find(p => p.kind === 'castle_gate'));  // the gate burns 10 s, then is gone
const tw = cs.blocks.filter(p => p.kind === 'castle_tower');   // build order: NW NE SW SE W E N gateW gateE donjon
P.hitProp(g, tw[7], 800, 0);                               // stage 1; under 35% hp: the archers flee (evac)
P.hitProp(g, tw[8], 99999, 0.9); B.step(12);               // topple mid-fall; B.step(40) more: landed heap
for (let i = 0; i < 5; i++) P.hitProp(g, cs.base, 160, -Math.PI / 2 - 0.5);   // cut drum wedges (south-east side)
while (cs.base.state === 'up') P.hitProp(g, cs.base, 160, 0);                 // TIMBER: donjon topple, castle_plinth
P.hitProp(g, cs.plinth, 500, 0);                           // plinth stages; 3000: gone
P.fillWater(g, 60, 387, 3);                                // moat fill
P.knockDown(g, g.props.find(p => p.kind === 'city_inn'), 0.5);                // wreck + ruin
b.x = cs.king.x; b.y = cs.king.y + 10; B.step(30);         // the king is crushed
P.addProp(g, 'castle_stump', 90, 362, {});                 // an old save's stump
B.R.debugCam = { x: 160, y: 350, dist: 120, pitch: 0.7, h: 6 };   // close-up; null to give the camera back
```

The win (`cs.won`): raze past 90% with the keep tower and plinth down, then `B.step(300)`: about 65 blocks crumble.

## Verified (2026-12-07, headless Chrome, SwiftShader, 1280 x 720; every picture looked at, 2D beside it)

Start, yard and north of the keep against the 2D game at the same places, the west and east margins; wall and keep blocks at
stages 0 / 1 / 2 with breaches, runs knocked out (merlons, torn sides with rooms, ruins, rubble); gate burning and
gone; towers at stages 1 / 2, two topples mid-fall and landed (one along the wall, crushing it); drum cut 5 wedges
and all 16, donjon falling off the plinth, plinth stages and its ruin; old-save stump whole and cut; moat fill;
house stages, inn wreck and interior ruin, tent and stalls flattened; lamps, folk, rats, the king on the keep's
steps, crushed; the dither fade for wall, tower and keep; the win's collapse (169 ruins, 526 props).
`tools/check.mjs --level 7 --frames 1500`: 0 errors, 0 warnings, 0 mismatches. `tools/scenes.mjs --only level7`: no errors.

Cost (quality `low` here; shadow passes counted): static scenery 64 draw calls, 281 k triangles (1380 tufts; `high`
doubles the tufts); world3d batches 53 calls / 49 k at the start, 96 / 75 k with walls and buildings at mixed
stages, 80 / 78 k during the win's collapse. The frame total at the start is 685-730 calls and 1.38-1.5 M
triangles, of which about 540 calls and 1.1 M triangles are the 101 posted heroes and 17 pets (the stub meadow had
648 / 1.38 M): see "Needs from others".

## Engine edits

- `js/world3d.js`, `W3.sync`, one line after `part('props', …)`:
  `if (F.L3?.worldSync) part('level', () => F.L3.worldSync(g, api, dt, t));`
  A level hook called between world3d's `begin()` and `end()`. Needed because `ctx.world.put()` from a level's
  `under()` is wiped by `begin()` and from `over()` comes after `end()` uploaded the counts: neither is drawn.
  Additive and feature-detected (the city module uses it as well).

## Needs from others

- **core / world**: the crowd. This level posts 101 heroes and 17 pets from the first frame; each is its own
  skinned view with an outline and a shadow (about 540 draw calls, 1.1 M triangles), which alone is over the 300
  call aim. Needs instancing or an animation / outline LOD for posted (`u.state === 'post'`) units far from the boss.
- **world**: docs/engine-world.md says `ctx.world` works in `under/over`; it does not (see Engine edits). Either
  document `worldSync` or make `put()` outside `sync` count.
- **world**: units and critters are never dither-faded or cut away: a garrison posted north of a south-side tower
  is partly behind it (the towers fade for the boss and the aim point only).
- **shell**: the ending (`createEnding`, hearts, letterbox, captions) starts from this level's `'won'` event and is
  main3d.js's; nothing of it is in this module.

## Known gaps

- Eight 2D room looks are four models (`README-castle.md`); the north side's torn face is not drawn (never seen).
- The banner does not sway and the ballista has no crew; no archers on the walls (2D has none either).
- A burning gate knocked flat shows five flame tongues from `worldSync`, not the engine's glow / embers / smoke.
- The moat past the map's edges and under the drawbridge is painted on the (lit) ground, the map's part is the
  engine's unlit sheet: a slight change of tone at x = 0 and 320 under strong cloud shadow.
- The town past the bottom edge is two rows of two house models; no streets, no people there.
- Tower shadows fall on the yard as in life: the 2D drop shadows are 5 px, these are longer.
- If `city.js` fails to import, the own fallback mapping is used (same model names, no `fadeFor`).

## Review (2026-12-08, second pass by a fresh agent)

Played in 3D beside the 2D game (`stage.mjs` scenes `r0`..`r6` in the scratch folder, both pages on one server): nine
boss positions along the map; wall and keep stages and breaches; the gate burning and gone; tower stages, the archers
fleeing, two topples mid-fall and landed; the drum cut five wedges, TIMBER, the donjon down, the plinth's stages and
its ruin; the king on his steps and crushed; the win's collapse; close-ups of the gate, drawbridge, side wall, town,
ballista, donjon, fountain and the north wood. Layout, scale, states and events matched the 2D game; no placeholder
boxes, nothing floating or sinking, no page errors.

Found and fixed (all in `js/levels3d/castle.js`; no engine edits, no models rebuilt):

- **The chapel and the north-west house were ghosts for the whole level.** The city's `fadeFor` (`hidesSomeone`)
  fades a building when anyone alive stands in the strip its roof hides; here two garrisons are posted there from
  the first frame, so both buildings were dithered to 42% until those garrisons died. The yard's five building kinds
  now use `yardFade`: the same strip, but only heroes that are in the fight (`u.state !== 'post'`) and adds count.
  A posted garrison behind a house is hidden until it engages (2D shows it; the house reading as a house won).
- **Heroes fighting from behind a wall, the keep or a tower were hidden.** `fadeOf` now also fades a block or tower
  to 55% when a fighting hero or add stands in the strip it hides (`(top - 3) * 0.78` px north of it: the 52 degree
  camera). Staged with the raid stuck inside the south wall and the boss outside: wall and gate tower open up.
- **Every city folk wore the same olive tunic and every rat was brown.** The engine's `tintRoles` sets material
  colours, but critters are loaded as one merged mesh with baked vertex colours, so it does nothing for them. The
  module's `clip` hook now recolours the `cloth_main` / `fur` vertices once per pooled view (`recolour`, a geometry
  copy per colour, at most 6 + 2): the six `FOLK` tunics and black / brown rats, as 2D.

Checked after the fixes: `check.mjs --level 7 --frames 6000` twice, exit 0, 0 errors, 0 mismatches. The second run
logged one warning that is not this level's: `levels3d/city.js placed models that are not loaded (city_canal, …)`.

Busiest views (SwiftShader, quality `low`): yard with the raid engaged 740 calls / 1.45 M triangles; start 710 /
1.33 M; after the win with the heroes gone 331 / 0.51 M. The level itself is about 120 calls (64 static + 57 world).

Still open:

- Draw calls: over the 300 aim whenever the garrison is alive (101 heroes + pets, one skinned view each). Engine work.
- Critter corpses are not recoloured (the corpse view is built by the engine without the critter): a dead folk lies
  in the model's olive tunic.
- A posted garrison standing behind a yard building is not seen until it engages (see above).
- Rats are drawn at the city's x1.5 (9 px long beside a 6.5 px hero): big, kept the same as Level 6 on purpose.
- From the builder's list, unchanged: no banner sway or ballista crew, four room looks for eight, the flattened
  burning gate's simple flames, the slight tone step where the painted moat meets the engine's sheet at x = 0 / 320
  (mostly behind the side walls), the aim-point fade branch not staged (no cursor in the headless page).

Needs from others (added):

- **core (assets3d)**: `tintRoles` on merged models: `instantiate` could recolour baked `roleRanges` itself; then
  `recolour` here and the same gap in the city (and corpses) go away.
- **city / core**: the warning above (the city level decorated before `env_city.glb` had landed, seen once in a
  level 7 run, probably an attract or preload build).

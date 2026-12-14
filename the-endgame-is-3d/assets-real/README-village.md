# Level 4 "THE VILLAGES", real look: `env_village.glb`

The stylized-realism twin of `assets/env_village.glb` (docs/SPEC-REAL.md, Round 2). Built by
`blender-real/env_village.py` and its modules; procedural and seeded, a rebuild gives the same file. Never hand-edit
the GLB. The toon notes (`assets/README-village.md`) still hold for names, states, variants and footprints: this file
only says what is different. The villagers and the cart (`critter_villager`, `critter_cart`) are another agent's.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"      # run from the worktree root
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_village.py                 # build + export (~15 s)
"$B" ... env_village.py -- out <file.glb>            # export somewhere else, check it, then copy it into assets-real/
"$B" ... env_village.py -- preview <dir> [sets]      # + pictures: houses,ruins,small,street,each (default all but each)
"$B" ... env_village.py -- only cottage_1,well preview <dir> each       # build just those, no export: for tuning
node the-endgame-is-3d/tools/manifest.mjs                                # after every build
```

Every export prints a `CHECK` table: each object's box and triangles beside the toon twin's (read from both GLBs).

| module | what is in it |
|---|---|
| `env_village.py` | the 32 names, export, the check against the toon file, previews |
| `env_village_kit.py` | materials; `Bld` (faces with a role and a target colour, then smooth shading with hard arrises, weathering by material family, baked occlusion, clamp to 0.35..1); `Walls` (timbers, boards, coursed stone on the faces of a box); windows, doors, chimneys, tiles, ridge capping, barrels, wheels, sacks |
| `env_village_houses.py` | thatch, the four cottages and their ruins, the inn (two looks) and its four ruins |
| `env_village_props.py` | well, stalls, barrel, crate (standing and wrecked), the cart's wreck, garden bed, setts |

## What is in the file

32 objects, the toon twin's names, 30 meshes (`inn_3` / `inn_4` share the meshes of `inn_1` / `inn_2`, as there).
Origins are the centre of the rules footprint on the ground; a building's front faces three +Z; place with no
rotation. 3.05 MB (toon: 0.74 MB), 51 448 triangles in all (toon: 10 983), 45 materials, no textures, no UVs.

| object | tris | toon | what it is |
|---|---|---|---|
| `cottage_1..3` | 2 777–2 785 | 625 | Wattle and daub in an oak frame (posts, sill, rail, plate, braces standing 0.3 proud) on a course of fieldstones; a boarded door with strap hinges under an eyebrow in the thatch; two windows with glazing bars, board shutters and a window box in flower; a small gable window. **Thatch in three coats**: a thick eave course cut square with a hazel ligger, the main coat with a ragged butt edge, a block-cut ridge with a scalloped edge, liggers and cross rods, and a bound ridge roll; moss cushions. A coursed rubble chimney with a clay pot |
| `cottage_4` | 2 306 | 590 | The same without a chimney, plain wooden door and shutters |
| `cottage_n__down` | 817–981 | 260–310 | Two slabs of fallen thatch, the rafters that came down first in the gap between them, stumps of daub on their sill stones with wattle sticking up, corner post stumps, loose timbers, the door on its back, the chimney's stones. Under 3.2 high |
| `inn_1` / `inn_3`, `inn_2` / `inn_4` | 4 928, 4 906 | 812 | A rubble ground floor (stones in pillows on the south face, flat on the others) with dressed quoins, a double door, lit windows with green shutters and window boxes; joist ends carrying a jettied upper floor of plaster in an oak frame with a saltire in the middle bay; a hipped roof tile by tile (south, east, west), half-round capping on ridge and hips, fascia and soffit; a two-pot chimney; the sign (a tankard) on a bracket right of the door. 1/3: clay tiles, chimney east. 2/4: grey wooden shingles, chimney west |
| `inn_n__down` | 2 116–2 224 | 399 | The plan fallen open: floorboards with a couple missing, stumps of rubble wall block by block with the doorway gap, timber partitions, two beds (frame, mattress, blanket thrown back, pillow), the hearth with ash and embers, the L-shaped bar with mugs and barrels, a table and stool, a table on its side, fallen roof timbers, a few tiles. `n & 1` mirrors, `n >> 1` moves the clutter, as the toon one. Under 3.3 high |
| `well` | 1 122 | 280 | Three courses of pillowed stones, worn capstones, dark water, oak posts with braces and a cross beam, windlass with rope turns and an iron crank, a coopered bucket on the rim, a shingled roof with boarded gables and capping, moss at the foot |
| `well__down` | 565 | 210 | A broken ring of stones round the shaft, planks, a piece of the roof with its shingles, the bucket on its side |
| `stall_1..3` | 837–938 | 248 | A boarded counter, three trays of produce (apples, cheeses, loaves, cabbages, plums by variant), four posts and rails, a striped cloth that sags between them with a scalloped valance, a sack and a basket. Red/cream, blue/cream, green/yellow |
| `stall_n__down` | 454–469 | 172 | The cloth down in folds, splintered boards and posts, a tray, the goods rolled out to the south |
| `barrel` / `barrel__down` | 282 / 400 | 77 / 68 | Twelve staves with a belly, raised iron hoops, a head set in below the chime, a bung / loose bowed staves, two hoops, the head in three boards |
| `crate` / `crate__down` | 216 / 238 | 38 / 66 | Corner posts, three slats a side with the dark inside between, braces, a boarded lid / boards, apples, straw |
| `cart_wreck` | 813 | 206 | The bed broken in two across its bearers, a side rail with stakes, two spoked wheels with iron tyres, the axle, shafts, a sack, spilled hay |
| `garden_bed` | 483 | 62 | 24 x 16 of dug soil: five uneven ridges, clods along the edges |
| `cobbles_1`, `cobbles_2` | 270, 306 | 119, 98 | 15 / 17 rounded setts in a running bond |

Budgets: cottages are inside the house budget (1 500–4 000). **The inn is over it at 4.9 k** (it stands once a village,
at most two are in view; the roof alone is 1 300, the south stonework 450): say so if it must come down, the cheapest
cuts are the joist ends (150) and the upper shutters (110). `barrel__down` is 400 (budget 100–500).

Boxes against the toon twin (printed by every build): all within 0.25 except the inn (0.76 wider: capping on the
hips; its sign reaches 2.45 south of the footprint as the toon one does), the well (0.5 wider: the crank handle) and
the ruins (scatter of loose pieces, up to 1.0). Chimney tops are exactly the toon ones (the smoke's table in
`village.js`): cottages (+-6.4, 1.6 north, 21.4), none on `cottage_4`; inns (+-11, 2.6 north, 29.8). Roof sizes are
the ones the module's roof fire uses.

## Materials

Names are the toon roles where a role exists; paint and cloth colours that were all in `COLOR_0` on white `painted` /
`awning` materials are materials of their own now, so vertex colours stay in 0.35..1.

| family (engine) | materials |
|---|---|
| thatch | `thatch` #dcc282, `hay`, `rope` |
| plaster | `plaster` #e2d7ba, `painted_teal`, `painted_red`, `painted_blue`, `painted_green`, `painted_sign` |
| wood | `wood` #a98660 (boards), `wood_dark` #8c7257 (the oak frame; lighter than life, see below) |
| stone | `stone` #c2b8a2, `stone_dark` #928a7b (wall cores, ash) |
| roof | `roof` #b4694c (clay tiles, chimney pots), `roof_grey` #9b9382 (wooden shingles) |
| gloss | `window` (unlit panes), `water` |
| glow | `window_lit` (emissive #f0b050), `ember` (emissive) |
| metal, gold | `metal` (mugs), `metal_dark` (hoops, hinges, crank), `brass` (latches, the tankard on the sign) |
| cloth | `cloth`, `cloth_red`, `cloth_blue`, `cloth_green`, `awning_red`, `awning_blue`, `awning_green`, `awning_cream`, `awning_yellow` |
| leaf | `leaf`, `moss`, `cabbage`, `apple`, `goods_yellow`, `goods_bread`, `goods_purple`, `petal_white/yellow/pink/red/blue` (the petals double-sided) |
| ground | `soil`, `soil_dust` |

Not in this file any more: `painted`, `awning` (see above). New against the toon file: everything with a suffix,
`moss`, `hay`, `rope`, `apple`, `cabbage`, `goods_*`, `petal_*`, `soil_dust`. `village.js` and the engine tint or hide
nothing of this file by material name.

`COLOR_0` (float, linear) on every mesh: the part's own tone (each stone, board, tile, stave, straw column its own),
a damp foot, sky bleaching, streaks down the thatch and old grey straw, lichen and algae on stone and tiles, rain
streaks and a dirty foot on plaster, then ambient occlusion baked by ray casting with the ground as a floor. Plaster,
panes, embers and water take no baked occlusion (their only vertices sit in corners).

## The level module (`js/levels3d/village.js`), real look only

Three changes, all behind `REAL`; the rules read nothing of them.

1. **Light.** `env 0.8, hemiReal 0.5, sunReal 1.22, exposure 0.96` and `fill: ['#efe6d2', 3.4]` (the engine draws
   the fill at 0.4 of that, from the south-east, without shadows). The sun stands north-west of every house, so the
   fronts and the south roof slopes (what the camera sees) are in shade.
2. **Flower dabs.** The meadow shader's painted dabs shrink to specks (as `clearing.js` does) and each drift places
   three times the `flowers_n` clumps.
3. Nothing else: road, lanes, squares, yards, gardens, smoke and roof fire are as they were.

Toon unchanged, checked: a seeded map (`g.rng` set before the jump) shot in the toon look with this file and with
`HEAD`'s copy of it differs only at the boss and its name plate (random per run); everywhere else the difference is
the same as between two runs of one file (grass sway, smoke).

## Cost of the level picture (`tools/scenes.mjs --look real --gpu --only level4`, 1280 x 720)

| | calls | triangles |
|---|---|---|
| before (toon houses on real materials, 2026-12-14 morning) | 386 | 1.77 M |
| after (three runs; the map is random) | 372 / 382 / 393 | 2.00 / 2.09 / 2.05 M |
| toon look, before and after | 279 / 289 | 0.74 / 0.74 M |

The difference is not all this file: `env_forest`, `env_fen`, `critter_villager`, `critter_cow` and
`critter_city_folk` landed in `assets-real/` between the two measurements (the village draws the forest's far
trees). This file's own share, counted in a seeded village (9 cottages, the inn, the well, 2 stalls, 3 barrels in
view): 33.7 k triangles a pass against 7.4 k for the toon models, so **about +53 k with the shadow pass, plus about
7 k for the setts and garden beds and about 20 k for the extra flower clumps: +0.08 M, no draw calls** (the same
batches as before).

## How it was checked

- Blender previews of every object from the game's 52 degrees and from low, a staged street (`-- preview`).
- Names, boxes and triangles against the toon GLB by reading both files (`CHECK`): all 32 there.
- In the engine: `scenes.mjs --look real --gpu --only level4` (`"errors": []`); a `--run` scene with `R.debugCam`
  close on an inn, a cottage, the square, then the same village knocked down (`props.js knockDown`): every `__down`
  model shows; `check.mjs --url ...?look=real --level 4 --frames 2500`: exit 0, no errors, warnings, mismatches,
  nothing never drawn (it burns houses on the way).
- The toon look: `--only level4` with no errors, and the seeded comparison above.

## Weak spots

- **North faces are plain** (flat timbers, courses without relief, plain roof courses): the camera never sees them.
  A debug camera from the north does.
- The inn's east and west ground-floor stones are flat quads; from the game's camera they are edge-on.
- Thatch is smooth between its three butt edges: its straw is the engine's `thatch` surface, which fades with
  distance, so from the play camera a roof is three tones and an outline, not strands.
- The hip tiles fan toward the ridge (each course is cut evenly along its own length), most on the short east and
  west slopes.
- Ruins are low on detail next to the houses: the thatch slabs are plain sheets, daub stumps plain wedges.
- `window_lit` is flat ochre in daylight and darkens with the burn tint (baked props mix emissive into colour).
- Not shot: a burnt-out village close up, the cart's wreck, `stall_2` and `cottage_4` close up
  in the engine (they were looked at in the Blender previews only), the `?q=low` tier, a 40-man raid here.
- Painted flowers in the window boxes are small pyramids.

## Needs from the engine

Nothing is broken without these.

1. **A sun the houses can face.** `render3d.js` fixes the sun north-west and high; every building in the game shows
   the camera its shaded side. A palette key for the sun's direction (say south-west for the village and the city)
   would light fronts and south slopes and let the fill go back down and `wood_dark` back to a darker oak.
2. **Lit windows**: baked props (`world3d.js bakeRecord`) fold emissive into the vertex colour. A per-vertex glow
   (surface 16 exempt from the burn tint and added after lighting) would make `window_lit` and `ember` shine and bloom.
3. **Grass and flowers under houses and through ruins**: `decorate` and `grass` are built before the game exists,
   so tufts stand inside footprints and poke through the inn's floorboards. A `ctx.g` at build time (or a per-frame
   mask of footprints) would clear them.
4. **The fade** (`iFade` screen door) reads coarser on these models than on the toon ones because they are darker
   and more detailed; with MSAA on, alpha-to-coverage would soften it.
5. Roof fire and chimney smoke are the toon effects standing on the same roofs; they were not retuned.

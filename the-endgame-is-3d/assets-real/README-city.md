# The city set, real look: `env_city.glb`

The stylized-realism twin of `assets/env_city.glb` (Level 6 "INSIDE THE WALLS"; the castle level reuses the set for its
yard). `docs/SPEC-REAL.md` is the contract, `assets/README-city.md` says how every object is picked, scaled and placed:
all of that still holds, nothing about names, footprints, origins or states changed. Built by `blender-real/env_city.py`
and its modules; procedural and seeded. Never hand-edit the GLB.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_city.py                   # build, check, write (2-3 min)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_city.py -- out <file.glb> # write somewhere else
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_city.py -- only city_pub,cf_gate preview <dir> pubs,front
     # only: build the names that start so (no export). preview <dir> [sheets]: pictures from the game's 52 degrees and
     # from low down. Sheets: houses_n houses_w shops pubs big wrecks interiors tents stalls fountain walls south
     # southgate canal front front_dmg backdrop, or any object name
node the-endgame-is-3d/tools/manifest.mjs                                                                  # after the first build
```

The build writes `<out>.tmp.glb`, checks it against the toon twin (every name present, no node transforms, the same
footprint to within 1.6 px, 5 for scattered wreckage, about the same height) and only then moves it over the target.
`-- force` writes it anyway. Two builds in a row give the same bytes (md5 49a3d859…, 2026-12-14).

| module | what is in it |
|---|---|
| `env_city.py` | the list of objects, the check against the toon twin, previews |
| `env_city_kit.py` | materials, the mesh builder `K` (flat faces with their own vertices and tone, smooth lofts, mirrored twins, a warp for sagging ridges and leaning walls), the baked light, and the parts: masonry in courses, quoins, lapped tile roofs, thatch, conical caps, windows, doors, chimneys, barrels, crates, sacks, rubble heaps |
| `env_city_houses.py` | houses, shops, pubs, the inn, the chapel and their damage stages; wrecks, ruin rings, the inn's and the chapel's interiors |
| `env_city_street.py` | tents, stalls, the lamp, the fountain, rubble, ground marks, the canal, bridge, side walls, south wall |
| `env_city_castle.py` | the castle front (curtain, towers, gatehouse, crack stages, breaches, torn ends) and the keep behind it |

## What is in the file

The same 130 objects as the toon twin: **175 537 triangles** (toon 48 791), 43 materials, no textures, no UVs, **12.3 MB**
(toon 3.8 MB). Every object is a node with no transform, origin at the middle of its rules footprint on the ground,
street fronts facing south (three +Z).

What a building is made of now:

- **Stone** (houses, chapel, the inn's ground floor): walls laid in courses of blocks, each its own tone (the engine's
  stone surface does the grain), a darker plinth, dressed quoins standing proud at the corners, windows set back in
  stone surrounds with sills and lintels, glazing bars, shutters folded back on ledges.
- **Timber** (shops, pubs, the inn's upper floor): limewashed panels in an oak frame that stands 0.24 proud: sill
  beam, posts, the jetty beam carried on joist ends, wall plate, braces, studs under the windows, a framed gable.
- **Roofs**: slate, clay tile and shingle are lapped courses, every tile a quad with its lower edge lifted off the
  course below, its own tone (a tile keeps its tone through the damage stages), a few mossy ones, a shadowed step under
  each course, lapped ridge tiles, bargeboards and a fascia. Thatch is a thick soft coat in two laps with rounded
  shaggy eaves (shared vertices, smooth), a paler block-cut ridge with a scalloped edge, hazel liggers and cross rods,
  the cut ends at the verges. Ridges sag (each building its own amount).
- **Details**: stone chimneys with caps and clay pots, gabled dormers, plank doors with strap hinges and worn steps,
  the shop's small-paned window over a stall board with goods under a sagging striped awning, hanging signs on iron
  brackets, coopered barrels, the inn's lantern and bench, the chapel's lancets and rose window in stained glass, its
  buttresses, belfry louvres and slated spire.
- **Damage** (the same layout at every stage): stage 1 = three small holes in the roof, hairline cracks, a broken
  chimney on the inn, stones at the foot; stage 2 = a cave-in of about a sixth of the street slope running over the
  ridge with rafters and battens showing in a lit loft (not a black blot), the roof slumped and the walls leaning 2
  degrees, a bite out of one corner, fallen tiles, the shop's awning gone, the chapel's spire gone. Holes are ragged
  ellipses in one piece.
- **Castle front**: a battered foot, coursed masonry, a string course, a parapet carried out on corbels, merlons with
  cap stones, arrow loops in dressed surrounds, putlog holes; round towers shaded round (facets with radial normals),
  banners hung in folds from a pole; the gatehouse's moulded arch, plank doors with iron bands, a portcullis of real
  bars, torches. Crack stages add cracks, chips with a pale rim, broken merlons and stones at the foot. Breaches are
  hewn blocks lying in a low mound of dust and grit (low in the middle, the boss walks in over it).

Light is baked into `COLOR_0` per corner: ambient occlusion by ray casting (the ground as a floor), damp and dirt at
the foot of walls, a slight bleach on what faces the sky, a slow hue drift; kept in 0.35..1. Base colours are stored
1 / 0.8 brighter because `COLOR_0` is scaled by 0.8 (so lighter-than-nominal tones survive); the product is the colour
listed below.

## Materials

Flat things are single-sided (thin cloth is double-sided); round things carry custom normals. Surface family = what
`js/look3d.js` gives the name.

| material | colour | used for | family |
|---|---|---|---|
| `stone` / `stone_pale` / `stone_dark` | #a39b8c / #aaa08c / #7f796e | walls, quays, the castle / dressed stone: quoins, sills, copings, cap stones / plinths, flags, the broken core of a wall | stone |
| `grit` | #8e8778 | the dust a rubble fan lies in | stone |
| `crack` | #3b352f | cracks, chips, putlog holes, joints under paving | stone |
| `cobble` | #8b857a | the bridge deck | stone |
| `plaster` / `plaster_bare` | #d8cca9 / #9a8263 | limewashed panels / daub and lath where it fell off, the mound a wreck lies in | plaster |
| `wood` / `wood_dark` / `wood_rafter` | #80603f / #54412f / #9c7b54 | planks, doors, furniture, barrels / the oak frame, bargeboards / rafters and battens seen through a hole | wood |
| `roof_slate` | #5f6a76 | slate roofs, spires, turret caps | stone |
| `roof_tile` / `roof_shingle` | #9f6048 / #806c58 | clay tiles, chimney pots / the shops' shingles | roof |
| `thatch` / `thatch_old` | #9c8a60 / #75684b | the pubs' roofs, straw on the street / cut ends, the shade under a lap | thatch |
| `interior` / `interior_roof` | #39312b / #5a4b3c | doorways, belfry openings, the dark of a wreck / the loft seen through a hole in a roof | plaster |
| `window_glass` | #33424e | unlit panes (they mirror the sky) | gloss |
| `window_blue` `_red` `_gold` `_green` | | stained glass, and its shards in the chapel's ruin | gloss |
| `window_lit` | #f4c860, **emissive** #e8b850 | lit windows, the inn's lantern | glow |
| `lamp_glow` | #ffdc8a, **emissive** #ffc860 | street lamp panes (z 6.8..8.25: the engine's glow sprite stays at z 7.5), torch heads, hearth embers, the south gate's lanterns | glow |
| `iron` | #3f4046 | straps, grilles, the portcullis, lamp post, brackets | metal |
| `gold` / `bronze` | #d9b24a / #96702c | crowns, finials, candle stands / the bell, mugs, pots | gold |
| `cloth_red` `_blue` `_green` `_gold` `_cream` `_maroon` | #99392f #3f5c8a #4a7347 #b98f3c #cfc5a8 #662c23 | tents, awnings, banners, signs, blankets (double-sided) | cloth |
| `paint_teal` / `paint_red` | #4a756e / #8c3b30 | house shutters and one door / the gable house's shutters | plaster |
| `water` | #3a6670 | fountain, puddle, font, the canal's stand-in | gloss |
| `fruit_red` `_green` `_yellow`, `leaf`, `moss` | | wares, the flower box, moss on ruins and at the waterline | leaf |
| `basket` | #a98a55 | fruit baskets | thatch |

## What differs from the toon twin

- Sub-roles are their own materials now (`wood_dark`, `stone_pale`, `stone_dark`, `window_glass`, `crack`…) instead of
  tints of a parent: props are baked to one mesh by `world3d.js` and static scenery is folded by `render3d.js`, so the
  number of materials costs no draws. Toon's `metal` is `iron`; chapel glass moved from `cloth_*` to `window_*`.
- `city_puddle` is one plain `water` polygon (the module still recolours it); `city_drain` is a slab with a grating.
- `city_wall_side_*_arch`: the culvert's jambs and grille go down to z -3 (the ground is cut away there).
- `cf_tower_2`, `cf_tear_r`, the even-numbered interiors and `cf_tower_2__rubble` are true mirror images of their twins.
- Wrecks lie in a low mound; the wreckage is scattered differently from the toon one (inside the same plot).
- Triangles, per kind: narrow strip building 1 280..1 400 (stages 1 420..1 780), wide 2 030..2 220 (stages 2 120..2 880),
  inn 2 690 / chapel 2 500 (stages to 3 500), wrecks 370..770, ruin rings 480 / 660, interiors 1 530..1 600, tent 480..800,
  stall 580, lamp 256, rubble 92 / 132, fountain 680..760, canal 1 106, bridge 664, side wall tile 416 / 481, south ruin
  2 080, south gate 3 160, `cf_wall` 880..1 120, `cf_tower` 1 830..2 200, `cf_gate` 1 040..1 270, breaches 660..930, tear 750,
  backdrop 4 440. The full table is at the end.

## The level module (`js/levels3d/city.js`)

Every change is behind `REAL`; the toon picture and everything the rules read are as they were.

- **Light**: `env 0.9, hemiReal 0.6, sunReal 1.25, exposure 1.0, fill ['#f3dfc2', 3.2]`. The sun stands north-west,
  behind the rows as the camera sees them, so every street front is in shade; the fill light (from the south-east) is
  used as the warm bounce off the sunlit cobbles. Without it the fronts were black.
- **Water**: the canals' sheet is a green town canal (`#4f7f7c / #2b5257`), not turquoise.
- **Puddles** are a dark wet patch (`#4c4f4d`): the glossy surface brings the sky itself.
- **Trees and grass outside the walls**: the row at the wall stands as it is; the second row keeps half, the third a
  third of its trees (the real trees are four times the triangles); grass rate 0.012 instead of 0.024 (the engine plants
  four real tufts for one).

## Cost of the level picture

Seeded map (`createGame(4242)`), 1280 x 720, quality held at tier 4, `scenes.mjs --gpu`, the play camera at seven places
up the map. Before = the real look with the toon city models and the module as it was.

| boss at y | before: calls / triangles | after: calls / triangles |
|---|---|---|
| 1290 (start, south market) | 290 / 2.28 M | 250 / 1.94 M |
| 1100 | 260 / 1.96 M | 244 / 1.98 M |
| 900 | 272 / 2.14 M | 247 / 2.07 M |
| 700 | 308 / 2.18 M | 288 / 2.21 M |
| 500 | 296 / 2.15 M | 272 / 2.10 M |
| 300 | 262 / 1.90 M | 242 / 1.88 M |
| 130 (castle square) | 230 / 1.67 M | 213 / 1.57 M |

`scenes.mjs --only level6` (unseeded): before 325 calls / 2.31 M, after 289 / 2.12 M; toon 228 / 0.86 M (was 208 / 0.84 M on
another map). At y 900 the main pass draws 1.59 M and the shadow pass 0.48 M; of those about 0.69 M are the boss's fur
shells, 0.55 M the pines outside the walls (0.21 M of it their shadows), 0.22 M grass, and about 0.22 M all the
buildings in view with their shadows. The buildings are a draw each per model name in view, as before.

## How it was checked

- Blender previews of every sheet from the game's angle and from low down.
- Names, node transforms and boxes against the toon file (`env_city.py` `check`): 130 of 130, 0 problems.
- In the engine, real look, all with `"errors": []`: `--only level6`; a seeded walk (seven play-camera stops and seven
  close looks: a row of houses, the chapel, the market, a canal and bridge, the castle front, the side wall); a seeded
  damage run (every building near the castle at stage 1 and 2, 27 knocked down: wrecks, ruin rings, both interiors, the
  fountain's ruin; front cracks 0..4; the gate and a tower breached with tears and rubble; a causeway); tents and stalls
  trampled, a pub on fire, the south gate variant; `--only level7` (the castle level loads this file too).
- Toon look: the same seeded walk before and after the module changed. The seven play-camera stops draw the same calls
  and triangles to the digit (181 / 727 649 … 152 / 547 869) and differ by 0.09..0.63 of 255 on average (clouds, water
  and critters move between runs); `--only level6` builds the same 825 placements, 4 116 tufts, 29 pieces. (A third
  run of the unchanged module twenty minutes later drew 4..7 % fewer triangles at five of the stops: something outside
  this module changed in between; other agents were at work in the same folders.)

## Weak spots

- **Lit windows do not glow.** In a baked prop an emissive material is only a brighter colour (see below). They read
  as lit panes, not as light.
- **12.3 MB.** Every damage stage is a full model and flat faces do not share vertices. Not compressed, not quantized.
- From the play camera a roof is mostly its street slope seen face on; thatch has the least to show there (a ridge
  line, the lap, the eave) and reads as a big plain field next to the tiled roofs.
- Holes in thatch follow its grid (blocky up close).
- Cracks are dark ribbons lying on the wall, not cut into it; chips are flat patches.
- Masonry is tone per block on a flat face: no joints, no relief. Up close a wall is the engine's noise on big quads.
- The side walls' and the keep's far faces are single plain quads; the backdrop is coarse (it stands in the haze).
- Tent wrecks still have one layout per colour. No burnt meshes (the engine chars and removes, as before).

## Needs from the engine

Nothing is broken without these.

1. **Emission in baked props** (`world3d.js bakeRecord`): a vertex whose surface is `glow` could add its colour to
   the outgoing light in `patchReal` (`egSid > 15.5`), so `window_lit` and the lamp panes glow and bloom in the shade
   where every street front stands. Today they are lerped 60 % toward the emissive colour and then lit like plaster.
2. **The sun's direction** leaves every south-facing front in shade from the play camera. The module turns the fill
   light into a bounce to compensate; a per-level sun direction in the palette would do it properly.
3. **Scale-aware fade height** is still the `Scale3.valueOf` trick (`docs/level-city.md`, "Needs from others").
4. The glossy `water` material of a decal mirrors little at this camera angle: puddles are a flat dark patch. A wet
   look for the ground shader (darker, glossier where a mask says so) would beat decals.

## Every object (nominal size, before scaling)

x and depth are extents about the origin in world px (depth: - is south / the street side).

| object | x extent | depth (y) | height | tris | toon tris |
|---|---|---|---|---|---|
| `city_house_n_1` | -11.7 .. 11.8 | -12.2 .. 12.2 | 25.3 | 1284 | 252 |
| `city_house_n_1__stage1` | -11.7 .. 11.8 | -12.7 .. 12.2 | 25.3 | 1648 | 282 |
| `city_house_n_1__stage2` | -12.5 .. 11.7 | -13.6 .. 12.2 | 21.8 | 1665 | 379 |
| `city_house_n_2` | -12.2 .. 12.2 | -12.1 .. 11.7 | 24.4 | 1353 | 230 |
| `city_house_n_2__stage1` | -12.2 .. 12.2 | -13.5 .. 11.7 | 24.4 | 1729 | 262 |
| `city_house_n_2__stage2` | -11.8 .. 12.6 | -13.7 .. 11.7 | 21.3 | 1742 | 348 |
| `city_house_n_3` | -11.7 .. 11.8 | -12.2 .. 12.3 | 25.2 | 1336 | 240 |
| `city_house_n_3__stage1` | -11.7 .. 11.8 | -13.5 .. 12.3 | 25.2 | 1756 | 274 |
| `city_house_n_3__stage2` | -11.3 .. 12.6 | -13.0 .. 12.3 | 21.8 | 1751 | 360 |
| `city_shop_n_1` | -11.7 .. 11.8 | -11.9 .. 12.5 | 25.6 | 1316 | 262 |
| `city_shop_n_1__stage1` | -11.7 .. 11.8 | -12.5 .. 12.5 | 25.6 | 1730 | 290 |
| `city_shop_n_2` | -11.7 .. 11.8 | -11.9 .. 12.5 | 25.6 | 1316 | 262 |
| `city_shop_n_2__stage1` | -11.7 .. 11.8 | -12.5 .. 12.5 | 25.6 | 1730 | 290 |
| `city_shop_n_3` | -11.7 .. 11.8 | -11.9 .. 12.5 | 25.6 | 1316 | 262 |
| `city_shop_n_3__stage1` | -11.7 .. 11.8 | -12.5 .. 12.5 | 25.6 | 1730 | 290 |
| `city_shop_n_4` | -11.7 .. 11.8 | -11.9 .. 12.5 | 25.6 | 1316 | 262 |
| `city_shop_n_4__stage1` | -11.7 .. 11.8 | -12.5 .. 12.5 | 25.6 | 1730 | 290 |
| `city_shop_n__stage2` | -11.3 .. 12.6 | -12.9 .. 12.5 | 21.8 | 1680 | 390 |
| `city_pub_n` | -11.7 .. 11.7 | -12.6 .. 13.5 | 21.0 | 1456 | 282 |
| `city_pub_n__stage1` | -11.7 .. 11.7 | -12.6 .. 13.5 | 21.0 | 1430 | 313 |
| `city_pub_n__stage2` | -12.4 .. 11.4 | -12.6 .. 13.5 | 20.5 | 1471 | 412 |
| `city_shop_n__down` | -11.6 .. 11.0 | -12.5 .. 12.2 | 2.4 | 368 | 220 |
| `city_pub_n__down` | -11.9 .. 10.7 | -12.6 .. 12.5 | 2.9 | 436 | 256 |
| `city_house_n__ruin` | -11.9 .. 12.0 | -11.5 .. 11.5 | 3.7 | 484 | 270 |
| `city_house_w_1` | -20.7 .. 20.8 | -12.3 .. 12.2 | 25.6 | 2216 | 470 |
| `city_house_w_1__stage1` | -20.7 .. 20.8 | -13.6 .. 12.2 | 25.6 | 2866 | 499 |
| `city_house_w_1__stage2` | -21.5 .. 20.3 | -13.4 .. 12.2 | 21.9 | 2835 | 590 |
| `city_house_w_2` | -20.7 .. 20.8 | -12.2 .. 12.2 | 25.6 | 2174 | 400 |
| `city_house_w_2__stage1` | -20.7 .. 20.8 | -13.3 .. 12.2 | 25.6 | 2753 | 413 |
| `city_house_w_2__stage2` | -21.5 .. 20.3 | -13.3 .. 12.2 | 21.9 | 2722 | 499 |
| `city_house_w_3` | -20.7 .. 20.8 | -12.2 .. 12.3 | 25.3 | 2040 | 418 |
| `city_house_w_3__stage1` | -20.7 .. 20.8 | -13.1 .. 12.3 | 25.3 | 2722 | 451 |
| `city_house_w_3__stage2` | -21.5 .. 20.3 | -13.4 .. 12.3 | 21.9 | 2689 | 543 |
| `city_shop_w_1` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2027 | 417 |
| `city_shop_w_1__stage1` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2696 | 438 |
| `city_shop_w_2` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2027 | 417 |
| `city_shop_w_2__stage1` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2696 | 438 |
| `city_shop_w_3` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2027 | 417 |
| `city_shop_w_3__stage1` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2696 | 438 |
| `city_shop_w_4` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2027 | 417 |
| `city_shop_w_4__stage1` | -20.7 .. 20.8 | -12.0 .. 12.7 | 25.7 | 2696 | 438 |
| `city_shop_w__stage2` | -20.3 .. 21.6 | -12.9 .. 12.7 | 21.9 | 2594 | 535 |
| `city_pub_w` | -20.7 .. 20.7 | -12.6 .. 13.5 | 21.0 | 2220 | 408 |
| `city_pub_w__stage1` | -20.7 .. 20.7 | -12.6 .. 13.5 | 21.0 | 2159 | 440 |
| `city_pub_w__stage2` | -21.4 .. 20.6 | -12.8 .. 13.5 | 20.5 | 2140 | 536 |
| `city_shop_w__down` | -19.5 .. 20.3 | -11.8 .. 11.4 | 2.6 | 558 | 324 |
| `city_pub_w__down` | -19.9 .. 20.3 | -11.8 .. 12.1 | 2.9 | 574 | 364 |
| `city_house_w__ruin` | -21.0 .. 21.1 | -11.5 .. 11.5 | 3.7 | 664 | 330 |
| `city_inn` | -19.7 .. 19.8 | -24.0 .. 24.2 | 31.7 | 2692 | 588 |
| `city_chapel` | -20.2 .. 20.2 | -24.3 .. 23.7 | 46.1 | 2495 | 525 |
| `city_inn__stage1` | -19.7 .. 19.8 | -24.0 .. 24.2 | 31.5 | 3448 | 598 |
| `city_chapel__stage1` | -20.2 .. 20.2 | -25.0 .. 23.7 | 46.1 | 3270 | 568 |
| `city_inn__stage2` | -20.7 .. 19.3 | -24.5 .. 24.2 | 27.4 | 3290 | 674 |
| `city_chapel__stage2` | -20.6 .. 19.8 | -25.5 .. 23.7 | 29.1 | 3029 | 662 |
| `city_inn__down` | -19.7 .. 20.5 | -24.0 .. 22.7 | 2.6 | 766 | 464 |
| `city_inn__ruin_1` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.5 | 1601 | 486 |
| `city_inn__ruin_2` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.5 | 1601 | 486 |
| `city_inn__ruin_3` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.6 | 1551 | 546 |
| `city_inn__ruin_4` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.6 | 1551 | 546 |
| `city_chapel__ruin_1` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.8 | 1530 | 559 |
| `city_chapel__ruin_2` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.8 | 1530 | 559 |
| `city_chapel__ruin_3` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.8 | 1600 | 559 |
| `city_chapel__ruin_4` | -19.5 .. 19.5 | -23.5 .. 23.5 | 3.8 | 1600 | 559 |
| `city_fountain` | -8.8 .. 8.8 | -8.8 .. 8.8 | 8.3 | 682 | 150 |
| `city_fountain__stage1` | -8.8 .. 8.8 | -8.8 .. 11.3 | 8.3 | 743 | 234 |
| `city_fountain__stage2` | -8.8 .. 8.8 | -8.8 .. 11.3 | 8.3 | 757 | 272 |
| `city_fountain__ruin` | -8.9 .. 8.9 | -7.5 .. 8.9 | 2.6 | 324 | 172 |
| `city_tent_1` | -7.1 .. 7.0 | -5.1 .. 5.0 | 9.1 | 802 | 173 |
| `city_tent_1__down` | -7.9 .. 7.9 | -4.5 .. 4.5 | 1.2 | 132 | 84 |
| `city_tent_2` | -7.1 .. 7.0 | -5.1 .. 5.0 | 9.1 | 478 | 131 |
| `city_tent_2__down` | -7.9 .. 7.9 | -4.5 .. 4.5 | 1.2 | 132 | 84 |
| `city_tent_3` | -7.1 .. 7.0 | -5.1 .. 5.0 | 9.1 | 802 | 173 |
| `city_tent_3__down` | -7.9 .. 7.9 | -4.5 .. 5.2 | 1.2 | 132 | 84 |
| `city_tent_4` | -7.1 .. 7.0 | -5.1 .. 5.0 | 9.1 | 633 | 131 |
| `city_tent_4__down` | -7.9 .. 7.9 | -4.8 .. 6.0 | 1.2 | 132 | 84 |
| `city_stall` | -4.9 .. 4.8 | -2.8 .. 2.5 | 4.4 | 578 | 138 |
| `city_stall__down_1` | -5.2 .. 5.4 | -3.9 .. 2.9 | 0.9 | 282 | 116 |
| `city_stall__down_2` | -4.5 .. 4.5 | -4.4 .. 4.2 | 0.9 | 282 | 116 |
| `city_stall__down_3` | -4.6 .. 4.4 | -4.4 .. 4.1 | 0.9 | 282 | 116 |
| `city_lamp` | -1.0 .. 1.0 | -1.0 .. 1.0 | 9.3 | 256 | 44 |
| `city_rubble_1` | -3.6 .. 3.1 | -3.2 .. 3.1 | 2.6 | 92 | 52 |
| `city_rubble_2` | -3.8 .. 3.3 | -3.2 .. 3.2 | 2.9 | 92 | 52 |
| `city_rubble_3` | -3.3 .. 3.4 | -3.2 .. 3.8 | 2.9 | 92 | 52 |
| `city_rubble_4` | -3.3 .. 3.4 | -3.0 .. 3.5 | 3.1 | 92 | 52 |
| `city_rubble_big_1` | -4.7 .. 4.9 | -4.9 .. 4.5 | 3.4 | 132 | 72 |
| `city_rubble_big_2` | -4.9 .. 4.4 | -4.9 .. 4.4 | 3.5 | 132 | 72 |
| `city_rubble_big_3` | -4.0 .. 5.3 | -4.4 .. 4.5 | 2.9 | 132 | 72 |
| `city_rubble_big_4` | -5.2 .. 4.9 | -4.1 .. 4.5 | 3.3 | 132 | 72 |
| `city_drain` | -1.6 .. 1.6 | -1.6 .. 1.6 | 0.2 | 42 | 8 |
| `city_straw` | -2.0 .. 2.6 | -2.6 .. 2.0 | 0.1 | 22 | 14 |
| `city_puddle` | -1.7 .. 2.3 | -1.3 .. 1.4 | 0.0 | 10 | 8 |
| `city_canal` | -160.0 .. 160.0 | -11.4 .. 11.4 | 0.7 | 1106 | 766 |
| `city_canal_water` | -160.0 .. 160.0 | -9.0 .. 9.0 | -2.2 | 2 | 2 |
| `city_canal_fill_1` | -4.0 .. 4.0 | -3.8 .. 3.3 | 0.7 | 122 | 72 |
| `city_canal_fill_2` | -3.7 .. 3.3 | -3.8 .. 3.9 | 0.6 | 122 | 72 |
| `city_canal_fill_3` | -3.7 .. 3.7 | -4.1 .. 3.3 | 0.6 | 122 | 72 |
| `city_bridge` | -18.6 .. 18.6 | -12.4 .. 12.4 | 5.5 | 664 | 224 |
| `city_wall_side_w` | -3.1 .. 3.7 | -24.8 .. 24.8 | 23.2 | 416 | 162 |
| `city_wall_side_e` | -3.7 .. 3.1 | -24.8 .. 24.8 | 23.2 | 416 | 162 |
| `city_wall_side_w_arch` | -3.1 .. 3.4 | -24.8 .. 24.8 | 23.2 | 481 | 285 |
| `city_wall_side_e_arch` | -3.4 .. 3.1 | -24.8 .. 24.8 | 23.2 | 481 | 285 |
| `city_south_ruin` | -159.3 .. 160.4 | -8.3 .. 10.1 | 15.7 | 2077 | 1074 |
| `city_south_gate` | -160.0 .. 160.0 | -9.1 .. 8.6 | 26.5 | 3156 | 968 |
| `cf_wall` | -22.5 .. 22.5 | -38.6 .. -7.0 | 52.0 | 884 | 238 |
| `cf_tower_1` | -26.7 .. 25.0 | -41.7 .. -4.0 | 61.6 | 1828 | 528 |
| `cf_tower_2` | -25.0 .. 26.7 | -41.7 .. -4.0 | 61.6 | 1828 | 528 |
| `cf_gate` | -13.0 .. 13.0 | -39.7 .. -7.0 | 58.0 | 1036 | 357 |
| `cf_wall__stage1` | -22.5 .. 22.5 | -42.9 .. -7.0 | 52.0 | 935 | 278 |
| `cf_tower_1__stage1` | -26.7 .. 25.0 | -43.1 .. -4.0 | 61.6 | 1912 | 590 |
| `cf_tower_2__stage1` | -25.0 .. 26.7 | -43.1 .. -4.0 | 61.6 | 1912 | 590 |
| `cf_gate__stage1` | -13.0 .. 13.0 | -42.7 .. -7.0 | 58.0 | 1086 | 395 |
| `cf_wall__stage2` | -22.5 .. 22.5 | -44.0 .. -7.0 | 52.0 | 981 | 342 |
| `cf_tower_1__stage2` | -26.7 .. 25.0 | -44.9 .. -4.0 | 61.6 | 1958 | 622 |
| `cf_tower_2__stage2` | -25.0 .. 26.7 | -44.9 .. -4.0 | 61.6 | 1958 | 622 |
| `cf_gate__stage2` | -13.0 .. 13.0 | -44.1 .. -7.0 | 58.0 | 1130 | 439 |
| `cf_wall__stage3` | -22.5 .. 22.5 | -44.0 .. -7.0 | 52.0 | 1005 | 394 |
| `cf_tower_1__stage3` | -26.7 .. 25.0 | -44.3 .. -4.0 | 61.6 | 2092 | 710 |
| `cf_tower_2__stage3` | -25.0 .. 26.7 | -44.3 .. -4.0 | 61.6 | 2092 | 710 |
| `cf_gate__stage3` | -13.8 .. 13.6 | -44.1 .. -7.0 | 58.0 | 1162 | 491 |
| `cf_wall__stage4` | -23.5 .. 22.8 | -43.6 .. -7.0 | 52.0 | 1115 | 446 |
| `cf_tower_1__stage4` | -26.7 .. 25.6 | -45.0 .. -4.0 | 61.6 | 2200 | 824 |
| `cf_tower_2__stage4` | -25.6 .. 26.7 | -45.0 .. -4.0 | 61.6 | 2200 | 824 |
| `cf_gate__stage4` | -13.1 .. 13.0 | -44.0 .. -7.0 | 58.0 | 1268 | 577 |
| `cf_wall__rubble` | -24.6 .. 24.5 | -63.2 .. 2.2 | 3.0 | 790 | 850 |
| `cf_tower_1__rubble` | -28.1 .. 27.7 | -64.1 .. 3.5 | 3.2 | 928 | 1010 |
| `cf_tower_2__rubble` | -27.7 .. 28.1 | -64.1 .. 3.5 | 3.2 | 928 | 1010 |
| `cf_gate__rubble` | -16.0 .. 15.0 | -64.2 .. 3.9 | 3.1 | 660 | 650 |
| `cf_tear_l` | -0.6 .. 13.9 | -14.9 .. 16.3 | 46.0 | 751 | 118 |
| `cf_tear_r` | -13.9 .. 0.6 | -14.9 .. 16.3 | 46.0 | 751 | 118 |
| `city_castle_backdrop` | -175.0 .. 175.0 | 57.2 .. 128.0 | 150.9 | 4438 | 1561 |

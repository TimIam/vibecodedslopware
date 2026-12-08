# Level 7, THE CASTLE: assets (`env_castle.glb`)

Built by `blender/env_castle.py` (this file is written by the script: edit the text there, not here). Previews:
`blender/env_castle_stage.py`. Survey: `docs/survey/level-castle.md`.

```
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle.py                  # build + this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle_stage.py -- sheet <png> castle_tower_ 6
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_castle_stage.py -- stage <png> 272 [damaged]
```

`sheet` lays out every object whose name starts with one of the comma-separated prefixes, with a 6.5-tall hero dummy,
at the game's 52 degree camera. `stage` builds the whole castle the way `castle.js` does (it re-implements `edges()`)
and looks at it through the game camera with the 2D window's top at the given `cam.y`; `damaged` knocks out walls,
keep blocks, two towers and six drum wedges. **`stage()` in that script is the reference for how the parts go
together**; the rules below say the same thing in words.

There are **no critters and no other files** for this level: the castle introduces no critter kind (`city_folk`
and `rat` are the city's), the king and the Bone King are another agent's, and the yard's buildings, fountain,
tents, stalls and lamps are the city set (`env_city.glb`). Trees and bushes for the backdrop: `env.glb`.

## Conventions

- 1 unit = 1 world px. World x = Blender +X = three +X; world y (south) = Blender -Y = three +Z; up = three +Y.
  Every object's origin is **the centre of its footprint on the ground** (so place it at the prop's `x, y`), also
  for parts that float: the merlon strips, the drum wedges, the banner and the stump ring are authored *in place*
  relative to that origin and need no height offset. The exceptions are in the tables (`castle_tower_donjon`,
  `castle_ballista`, `castle_keep_door`, `castle_keep_steps`).
- A rotation about Blender Z is the same angle as three's `rotation.y`. A part "authored on the south side" goes to
  side N, E, S, W with `rotation.y = PI, PI/2, 0, -PI/2`. Something authored along +X goes to world angle `a`
  (`atan2(dy, dx)`, y south) with `rotation.y = -a`.
- **The masonry is loose quads on purpose.** Every wall is a dark mortar core 0.15 inside the footprint with one
  flat quad per stone floating on it; the gaps are the mortar lines and a missing quad is a knocked-out stone. Cracks,
  slits, doors and holes are more quads up to 0.5 in front of that. So: do **not** weld, do not recompute normals
  (round towers and roofs carry custom smooth normals), do not give these objects an inverted-hull outline (every
  stone would get one), and keep back-face culling on (all faces are wound outward; the previews cull too).
  The camera's near plane of 5 gives plenty of depth precision for the 0.07..0.15 steps.
- Colour = material base colour x `COLOR_0`. Materials by role:
  `stone` #bdb39b (all masonry; mortar, cracks, slits are dark vertex colours on it), `roof_lead` #6f8798 (keep and
  plinth roofs), `roof_slate` #5d7690 (corner tower cones), `roof_tile` #bb5a3c (the keep tower's cone), `wood`
  #8a5c36, `metal` #8d949c (portcullis, chains, studs), `gold` #ffd75a (finials, crowns), `cloth_red` #a82a20
  (banners), `moss` #7a9a45, `grit` #8a7c62 (ruin beds, heaps), `interior` #ffffff (rooms seen through breaches:
  the colour is entirely in the vertex colours, do not tint it), and two emissive ones that should stay unlit and
  may flicker: `window_lit` #f2c25a and `torch_glow` #ff9a3a.
- Hit flash, the 1 px hit shake, burn darkening (`castle_gate` only) and dither-fade are the engine's, per instance.
- Nothing here needs `rubble`/`burnt`/`down` models: castle blocks go `up -> gone` and leave a ruin (below); the gate
  burns by tint and is then gone (treat `state !== 'up'` as no model, keep the flames while `burning`).

## Heights (anchored to the rules' shot origins)

| thing | height | rules |
|---|---|---|
| wall walk / merlon tops | 14 / 17.2 | wall shots leave from z = 17 at `y + 5` |
| keep roof / merlon tops | 22 / 25.2 | |
| gate walk / merlon tops | 14 / 17.2 | |
| 30 px tower walk / merlon tops | 34 / 37.2 | tower shots leave from z = 37 at `y + 15` (the south rim) |
| 30 px cone tower: eave / tip of finial | 34 / 56.6 | same 37, just over the eave |
| 40 px tower walk / merlon tops | 39 / 42.2 | z = 42 at `y + 20` |
| plinth roof | 22 (level with the keep roof) | 2D `PLINTH = 12` |
| drum top / its merlon tops | 34 / 37.2 | 2D `BASE_LIFT = 26` -> **3D 34** |
| keep tower (donjon): own body 24, cone tip 49 | stands at 34, so lit loops at 42, tip at 83 | z = 42 at `y + 20` |

The keep tower's model has its origin at **its own foot**: draw it at height **34** (`BASE_TOP`) while `g.cs.base`
is up and at 0 if the base is gone (old saves). A topple with `t.lift` (the donjon's 26) pivots at 34 in 3D.

## Rules kind -> state / variant -> object

`st` = `hp / maxhp < 0.34 ? '__stage2' : hp / maxhp < 0.67 ? '__stage1' : ''` (castle.js stages 2 / 1 / 0).

| rules kind | which | object |
|---|---|---|
| `castle_wall` | `state 'up'`, variant `v = p.seed % 4` (0 mossy foot, 2 arrow slit, 1 and 3 plain) | `castle_wall_<v+1>` + `st` |
| | each side with edge 1 | + `castle_wall_merlons` (`castle_wall_merlons__stage2` when the block is at stage 2), rotated to that side |
| | each side with edge 2 | + `castle_wall_broken_<f+1>`, `f = ((gc*3 + gr*5) % 8) % 4`, rotated to that side |
| | gone | nothing; `castle_ruin_<seed % 4 + 1>` at the `g.ruins` entry |
| `castle_keep` | as the wall, `v = p.seed % 4` (1 has a lit window) | `castle_keep_<v+1>` + `st`, `castle_keep_merlons[__stage2]`, `castle_keep_broken_<f+1>` |
| `castle_gate` | up (edge mask is fixed, battlements N and S are baked in) | `castle_gate` + `st` |
| | burning | same model, darkened by the engine + flames |
| | `down` / gone | nothing (flames if still `burning`); `castle_ruin_big_*` scaled 0.71 if a ruin entry exists |
| `castle_tower` | `roof 'cone'`, 30 px (the four corners) | `castle_tower_cone` + `st` |
| | `roof 'flat'`, 30 px | `castle_tower_flat` + `st` |
| | `roof 'flat'`, 40 px (north) | `castle_tower_flat40` + `st` |
| | `banner: true` (the two gate towers; lit loop) | `castle_tower_banner` + `st`, + `castle_banner` at the same place |
| | `donjon: true` | `castle_tower_donjon` + `st` at height 34 (see above) |
| | toppling (`cs.topples`, `!t.hit`) | the same model (use `__stage2`), rotated about its foot toward `t.ang` |
| | fallen (`t.hit`) | `castle_fallen_flat` / `castle_fallen_cone` / `castle_fallen_donjon` at `t.x, t.y`, `rotation.y = -t.ang`; + `castle_ruin_big_<seed % 2 + 1>` at the ruin entry (scale 1.29 for the 40 px ones) |
| `castle_base` | up | `castle_base_plinth` + for k in 0..15: `castle_base_wedge_<k>` while `cuts[k] > 0` (or `cuts` undefined), else `castle_base_debris_<k>` |
| | up, simple / fallback | `castle_base` (plinth + whole drum in one mesh) |
| `castle_plinth` | up | `castle_plinth` + `st` (plinth with the drum's stone heaped on it) |
| | gone | `castle_ruin_big_*` scaled 1.29 |
| `castle_stump` (old saves) | up | `castle_stump`, or the `castle_base` parts by `p.cuts` + `castle_stump_ring` |
| `castle_rubble` | `down` (lying, shoved), `carried` | `castle_rubble_big_<seed % 4 + 1>` if `seed % 5 === 0`, else `castle_rubble_<seed % 4 + 1>` (give each a yaw from the seed) |
| | gone | nothing (splash is the engine's) |

### Blocks and the edge mask

A block is a core plus up to four side parts. The core never turns (its south face carries the slit, the moss, the
window and the breach hole; its north face is a plain quad because the camera never sees it). `castle.js edges(g, p)`
is not exported; rebuild it from `g.cs.cell` (see `edges()` in `env_castle_stage.py`). Per side, order N, E, S, W:

| edge | meaning | what to add on that side |
|---|---|---|
| 0 | joined to a standing block (or the gate, or the drum's base next to a keep block) | nothing: the cores tile flush, the 0.3 seam between two cores reads as one more mortar line |
| 1 | outer edge, or a standing outer tower | the merlon strip |
| 2 | the neighbour that stood there has fallen | the broken-side part: the wall in section, a dark torch-lit room, torn stones and a small spill (it reaches 2.5 px into the fallen neighbour's cell, under 1.5 high) |

So a straight run is core + 1 strip, an outside corner is core + 2 strips at right angles (they overlap in the
corner square with identical colours, no flicker), a wall end is core + strips + a broken side, and a lone block
gets all four. The strip has a low parapet and two merlons 5 apart, so strips tile along a run with even gaps.
The north side's broken part can be skipped (never visible). 220 blocks give about 220 cores + 300 side parts:
instance them per object name and re-key a block when its stage or any neighbour's state changes.

### The keep tower's base (`castle_base`)

`castle_base_wedge_<k>` is wedge k of the drum, already in its place: it spans world angles `k/16 .. (k+1)/16` of a
turn about the prop centre, `atan2(dy, dx)` with y south (wedge 0 is just south of east, wedge 4 is the first one
west of south). No rotation needed. Each wedge has its outer stones, parapet and one merlon, its slice of the walk
and its two radial cut faces (stone rim, dark room, a floor line, here and there a torch). When wedge k is cut show
`castle_base_debris_<k>` instead (stone lumps on the plinth roof, every third with a timber). The donjon keeps
standing at 34 on whatever is left, as in 2D. When all 16 are gone the rules swap the prop for `castle_plinth`.

## Composed at runtime (not models, or models to be placed by the level module)

- **Ground**: flagstone yard x 40..280, y 64..344 (also under every block: it shows when they fall), cobbled road
  x 140..183, y 396..452, grass elsewhere with a dirt track by the road (survey section 7). Not modelled.
- **Moat** (`g.water` value 1, y 378..396, full width): engine water. A cell with value 2 inside x 144..180 is the
  **drawbridge, not rubble**: place `castle_drawbridge` once at (162, 387) (deck top 0.7, sides hang to -1.6, four
  piles to -6 for a sunken water surface; it is low so the boss walks over it). A value-2 cell anywhere else gets
  `castle_moatfill_<1..3>` at the cell centre (6 x 6, top about +1, body down to -4), yaw by a hash of the cell.
- **Kerbs**: `castle_kerb` (16 x 3 x 1.1) tiled every 16 along both banks at y 376.5 and 397.5, skipping x 144..180.
- **City wall tops** by the road: `castle_sidewall` at (2.5, 425.5) and, turned half a turn, at (317.5, 425.5).
- **Ruins**: `castle_ruin_<1..4>` is 14 x 14 for a 10 x 10 block (`w + 4`); `castle_ruin_big_<1..2>` is 34 x 34 for a
  30 px tower. Scale by `(w + 4) / 14` or `(w + 4) / 34` (x and z separately for the yard's buildings if the city's
  own ruins are not used there). All are under 2.5 high: walked over.
- **Fallen towers**: origin at the tower's foot, lying along +X from 6 to `len` (+ roof shards and the finial
  beyond), 16 wide, under 4.5 high. They overlap whatever they fell on, like the 2D sprite.
- **Banners**: `castle_banner` is authored against a 30 px tower (origin = the tower's centre on the ground), so it
  goes at the tower's `x, y` and can be rotated with the tower during a topple. It is a 4 x 5 grid for a sway shader
  (pin z > 29).
- **Dressing with no state in `g`** (optional, all three used in the stage preview): `castle_ballista` (origin under
  its stand, faces +X) on flat tower tops at height 34 / 39, aimed at the boss, hidden when the tower is gone;
  `castle_keep_door` and `castle_keep_steps` at (160, 184), the keep's south face, where the king stands: hide the
  door when keep block (11, 11) or (12, 11) is not up; the steps are 1.8 high and can stay.
- **Backdrop**: not modelled. Beyond the map: grass and `env.glb` trees to the north, the side walls' line and
  city roofs to the south.
- **Occlusion**: the keep is 120 wide and 22 high and the keep tower reaches 83; the south wall is 17 and the gate
  towers 37. Dither-fade whatever stands between the camera and the boss.

## Budgets

Blocks 82..179 tris (budget 200), block parts 28..160, gate 464..534, towers 568..1038 (budget 1500), whole base
742 (stump 930), plinth 588..720, fallen towers 332..432, rubble 50 / 70, ruins 112 / 302. One file, about 2.0 MB
(every stone is its own quad with float vertex colours).

## Known gaps

- Eight 2D room features are four here (table + candle, bed, barrels + banner, hearth); the keep's broken side
  shows two floors of them.
- The gate has no burnt / wreck model (the rules never show one).
- No archers on the walls, no winch on the drawbridge; the ballista does not animate (rotate and nudge it in code).
- The yard's seven buildings' ruins: use the city's models or stretch `castle_ruin_big_*`.

## Every object in `env_castle.glb`

Generated by `blender/env_castle.py` (120 objects, 27373 triangles in all, file 2023 kB). Sizes are the mesh bounds in world px: x east, y **south** (Blender -Y), z up.

| object | what | footprint | bounds x | bounds y (south +) | height z | tris | materials | when |
|---|---|---|---|---|---|---|---|---|
| `castle_wall_1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.7 | -0.2..14.0 | 112 | stone moss | seed % 4 = 0 |
| `castle_wall_1__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.7 | -0.2..14.1 | 158 | stone moss interior torch_glow | seed % 4 = 0, hp < 67% |
| `castle_wall_1__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.7 | -0.2..14.1 | 177 | stone moss interior torch_glow | seed % 4 = 0, hp < 34% |
| `castle_wall_2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.0 | 82 | stone | seed % 4 = 1 |
| `castle_wall_2__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 128 | stone interior torch_glow | seed % 4 = 1, hp < 67% |
| `castle_wall_2__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 147 | stone interior torch_glow | seed % 4 = 1, hp < 34% |
| `castle_wall_3` | block | 10 x 10 | -5.0..5.0 | -5.0..5.2 | 0.0..14.0 | 86 | stone | seed % 4 = 2 |
| `castle_wall_3__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 132 | stone interior torch_glow | seed % 4 = 2, hp < 67% |
| `castle_wall_3__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 151 | stone interior torch_glow | seed % 4 = 2, hp < 34% |
| `castle_wall_4` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.0 | 82 | stone | seed % 4 = 3 |
| `castle_wall_4__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 128 | stone interior torch_glow | seed % 4 = 3, hp < 67% |
| `castle_wall_4__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..14.1 | 147 | stone interior torch_glow | seed % 4 = 3, hp < 34% |
| `castle_wall_merlons` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.7..5.0 | 13.9..17.2 | 30 | stone | edge mask 1 |
| `castle_wall_merlons__stage2` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.7..5.0 | 13.9..17.2 | 28 | stone | edge mask 1, block at stage 2 |
| `castle_wall_broken_1` | block part | 10 wide, on the south face, 1.5 proud | -5.4..5.6 | 4.0..7.3 | -0.3..14.2 | 122 | interior torch_glow stone | edge mask 2, room 1 |
| `castle_wall_broken_2` | block part | 10 wide, on the south face, 1.5 proud | -5.2..5.7 | 3.9..7.3 | -0.2..14.3 | 120 | interior torch_glow stone | edge mask 2, room 2 |
| `castle_wall_broken_3` | block part | 10 wide, on the south face, 1.5 proud | -5.6..5.6 | 3.7..7.5 | -0.3..14.1 | 130 | interior torch_glow stone | edge mask 2, room 3 |
| `castle_wall_broken_4` | block part | 10 wide, on the south face, 1.5 proud | -5.3..5.6 | 3.8..7.5 | -0.2..14.0 | 118 | interior torch_glow stone | edge mask 2, room 4 |
| `castle_keep_1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.0 | 108 | stone roof_lead | seed % 4 = 0 |
| `castle_keep_1__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 154 | stone roof_lead interior torch_glow | seed % 4 = 0, hp < 67% |
| `castle_keep_1__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 173 | stone roof_lead interior torch_glow | seed % 4 = 0, hp < 34% |
| `castle_keep_2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.2 | 0.0..22.0 | 114 | stone roof_lead window_lit | seed % 4 = 1 |
| `castle_keep_2__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 160 | stone roof_lead window_lit interior torch_glow | seed % 4 = 1, hp < 67% |
| `castle_keep_2__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 179 | stone roof_lead window_lit interior torch_glow | seed % 4 = 1, hp < 34% |
| `castle_keep_3` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.0 | 108 | stone roof_lead | seed % 4 = 2 |
| `castle_keep_3__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 154 | stone roof_lead interior torch_glow | seed % 4 = 2, hp < 67% |
| `castle_keep_3__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 173 | stone roof_lead interior torch_glow | seed % 4 = 2, hp < 34% |
| `castle_keep_4` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.0 | 108 | stone roof_lead | seed % 4 = 3 |
| `castle_keep_4__stage1` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 154 | stone roof_lead interior torch_glow | seed % 4 = 3, hp < 67% |
| `castle_keep_4__stage2` | block | 10 x 10 | -5.1..5.1 | -5.0..5.2 | 0.0..22.1 | 173 | stone roof_lead interior torch_glow | seed % 4 = 3, hp < 34% |
| `castle_keep_merlons` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.7..5.0 | 22.0..25.2 | 30 | stone | edge mask 1 |
| `castle_keep_merlons__stage2` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.7..5.0 | 22.0..25.2 | 28 | stone | edge mask 1, block at stage 2 |
| `castle_keep_broken_1` | block part | 10 wide, on the south face, 1.5 proud | -5.6..6.0 | 4.2..7.7 | -0.5..22.1 | 152 | interior torch_glow stone | edge mask 2, room 1 |
| `castle_keep_broken_2` | block part | 10 wide, on the south face, 1.5 proud | -5.6..5.5 | 3.9..7.7 | -0.4..22.4 | 160 | interior torch_glow stone | edge mask 2, room 2 |
| `castle_keep_broken_3` | block part | 10 wide, on the south face, 1.5 proud | -5.6..5.8 | 4.1..7.3 | -0.4..22.2 | 158 | interior torch_glow stone | edge mask 2, room 3 |
| `castle_keep_broken_4` | block part | 10 wide, on the south face, 1.5 proud | -5.2..5.6 | 3.8..7.3 | -0.3..22.6 | 150 | interior torch_glow stone | edge mask 2, room 4 |
| `castle_gate` | gate | 20 x 20 | -10.0..10.0 | -10.3..10.5 | 0.0..17.2 | 464 | stone wood metal | intact |
| `castle_gate__stage1` | gate | 20 x 20 | -10.1..10.1 | -10.3..10.5 | 0.0..17.2 | 500 | stone wood metal | hp < 67% |
| `castle_gate__stage2` | gate | 20 x 20 | -10.1..10.1 | -10.3..10.5 | 0.0..17.2 | 534 | stone wood metal | hp < 34% |
| `castle_tower_flat` | tower | 30 x 30 (dia 29) | -15.2..15.2 | -15.1..15.1 | -0.4..37.2 | 756 | stone moss wood metal | intact |
| `castle_tower_flat__stage1` | tower | 30 x 30 (dia 29) | -15.2..15.2 | -15.1..15.1 | -0.4..37.2 | 786 | stone moss wood metal | hp < 67% |
| `castle_tower_flat__stage2` | tower | 30 x 30 (dia 29) | -15.1..15.2 | -15.1..15.4 | -0.5..37.2 | 834 | stone interior torch_glow moss wood | hp < 34% |
| `castle_tower_flat40` | tower | 40 x 40 (dia 39) | -20.1..20.1 | -20.1..20.4 | -0.5..42.2 | 960 | stone moss wood metal | intact |
| `castle_tower_flat40__stage1` | tower | 40 x 40 (dia 39) | -20.1..20.1 | -20.1..20.4 | -0.5..42.2 | 990 | stone moss wood metal | hp < 67% |
| `castle_tower_flat40__stage2` | tower | 40 x 40 (dia 39) | -20.3..20.1 | -20.1..20.4 | -0.5..42.2 | 1038 | stone interior torch_glow moss wood | hp < 34% |
| `castle_tower_cone` | tower | 30 x 30 (dia 29, eave 32) | -16.2..16.2 | -16.2..16.2 | -0.5..56.6 | 720 | stone moss roof_slate gold | intact |
| `castle_tower_cone__stage1` | tower | 30 x 30 (dia 29, eave 32) | -16.2..16.2 | -16.2..16.2 | -0.5..56.6 | 750 | stone moss roof_slate gold | hp < 67% |
| `castle_tower_cone__stage2` | tower | 30 x 30 (dia 29, eave 32) | -16.2..16.2 | -16.2..16.2 | -0.5..56.6 | 816 | stone interior torch_glow moss roof_slate wood gold | hp < 34% |
| `castle_tower_banner` | tower | 30 x 30 (dia 29) | -15.2..15.2 | -15.1..15.1 | -0.4..37.2 | 758 | stone window_lit moss wood metal | intact |
| `castle_tower_banner__stage1` | tower | 30 x 30 (dia 29) | -15.2..15.2 | -15.1..15.1 | -0.4..37.2 | 788 | stone window_lit moss wood metal | hp < 67% |
| `castle_tower_banner__stage2` | tower | 30 x 30 (dia 29) | -15.1..15.2 | -15.1..15.4 | -0.5..37.2 | 836 | stone window_lit interior torch_glow moss wood | hp < 34% |
| `castle_tower_donjon` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..15.7 | 0.0..48.6 | 568 | stone window_lit roof_tile gold | intact |
| `castle_tower_donjon__stage1` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..15.7 | 0.0..48.6 | 598 | stone window_lit roof_tile gold | hp < 67% |
| `castle_tower_donjon__stage2` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..15.8 | -0.4..48.6 | 674 | stone window_lit interior torch_glow roof_tile wood gold | hp < 34% |
| `castle_fallen_flat` | heap | strip along +X from 6 to 51, 16 wide | 6.0..50.9 | -8.2..8.2 | -0.8..4.1 | 336 | grit stone | after a topple lands |
| `castle_fallen_cone` | heap | strip along +X from 6 to 57, 16 wide | 6.0..57.4 | -8.2..9.6 | -0.4..3.8 | 332 | grit stone roof_slate gold | after a topple lands |
| `castle_fallen_donjon` | heap | strip along +X from 6 to 69, 16 wide | 6.0..69.4 | -8.6..8.6 | -0.4..4.1 | 432 | grit stone roof_tile gold | after a topple lands |
| `castle_banner` | dressing | 8.5 wide, on a 30 px tower | -5.2..5.2 | 13.5..16.8 | 10.2..29.6 | 121 | wood cloth_red gold | towers with p.banner |
| `castle_base_plinth` | base part | 40 x 40 | -20.0..20.0 | -20.0..20.2 | 0.0..22.0 | 278 | stone window_lit roof_lead | the plinth under the drum |
| `castle_base_wedge_0` | base part | radius 19 slice | -0.0..19.0 | -0.2..7.3 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[0] > 0 |
| `castle_base_wedge_1` | base part | radius 19 slice | -0.0..17.6 | -0.0..13.4 | 22.0..37.2 | 47 | stone interior | shown while cuts[1] > 0 |
| `castle_base_wedge_2` | base part | radius 19 slice | -0.0..13.4 | -0.0..17.6 | 22.0..37.2 | 47 | stone interior torch_glow | shown while cuts[2] > 0 |
| `castle_base_wedge_3` | base part | radius 19 slice | -0.1..7.3 | -0.0..19.0 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[3] > 0 |
| `castle_base_wedge_4` | base part | radius 19 slice | -7.3..0.1 | -0.0..19.0 | 22.0..37.2 | 47 | stone interior | shown while cuts[4] > 0 |
| `castle_base_wedge_5` | base part | radius 19 slice | -13.4..0.0 | -0.0..17.6 | 22.0..37.2 | 47 | stone interior torch_glow | shown while cuts[5] > 0 |
| `castle_base_wedge_6` | base part | radius 19 slice | -17.6..0.0 | -0.0..13.4 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[6] > 0 |
| `castle_base_wedge_7` | base part | radius 19 slice | -19.0..0.0 | -0.1..7.3 | 22.0..37.2 | 47 | stone interior | shown while cuts[7] > 0 |
| `castle_base_wedge_8` | base part | radius 19 slice | -19.0..0.0 | -7.3..0.1 | 22.0..37.2 | 47 | stone interior torch_glow | shown while cuts[8] > 0 |
| `castle_base_wedge_9` | base part | radius 19 slice | -17.6..0.0 | -13.4..0.0 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[9] > 0 |
| `castle_base_wedge_10` | base part | radius 19 slice | -13.4..0.0 | -17.6..0.0 | 22.0..37.2 | 47 | stone interior | shown while cuts[10] > 0 |
| `castle_base_wedge_11` | base part | radius 19 slice | -7.3..0.2 | -19.0..0.0 | 22.0..37.2 | 47 | stone interior torch_glow | shown while cuts[11] > 0 |
| `castle_base_wedge_12` | base part | radius 19 slice | -0.2..7.3 | -19.0..0.0 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[12] > 0 |
| `castle_base_wedge_13` | base part | radius 19 slice | -0.0..13.4 | -17.6..0.0 | 22.0..37.2 | 47 | stone interior | shown while cuts[13] > 0 |
| `castle_base_wedge_14` | base part | radius 19 slice | -0.0..17.6 | -13.4..0.0 | 22.0..37.2 | 47 | stone interior torch_glow | shown while cuts[14] > 0 |
| `castle_base_wedge_15` | base part | radius 19 slice | -0.0..19.0 | -7.3..0.1 | 22.0..37.2 | 49 | stone interior torch_glow | shown while cuts[15] > 0 |
| `castle_base_debris_0` | base part | on the plinth roof | 10.9..20.5 | -1.5..7.6 | 21.3..25.3 | 60 | stone wood | shown once cuts[0] <= 0 |
| `castle_base_debris_1` | base part | on the plinth roof | 9.9..19.3 | 2.3..15.4 | 21.1..24.5 | 50 | stone | shown once cuts[1] <= 0 |
| `castle_base_debris_2` | base part | on the plinth roof | 4.3..15.7 | 8.7..17.8 | 21.0..24.5 | 50 | stone | shown once cuts[2] <= 0 |
| `castle_base_debris_3` | base part | on the plinth roof | 0.4..7.6 | 9.4..20.6 | 21.1..24.8 | 60 | stone wood | shown once cuts[3] <= 0 |
| `castle_base_debris_4` | base part | on the plinth roof | -7.4..1.9 | 9.4..20.7 | 21.2..24.4 | 50 | stone | shown once cuts[4] <= 0 |
| `castle_base_debris_5` | base part | on the plinth roof | -13.7..-4.8 | 8.6..21.0 | 21.3..24.5 | 50 | stone | shown once cuts[5] <= 0 |
| `castle_base_debris_6` | base part | on the plinth roof | -19.2..-9.2 | 4.9..13.7 | 21.1..25.2 | 60 | stone wood | shown once cuts[6] <= 0 |
| `castle_base_debris_7` | base part | on the plinth roof | -20.5..-10.4 | -1.7..7.0 | 21.1..24.7 | 50 | stone | shown once cuts[7] <= 0 |
| `castle_base_debris_8` | base part | on the plinth roof | -20.9..-9.9 | -7.9..0.9 | 21.1..24.8 | 50 | stone | shown once cuts[8] <= 0 |
| `castle_base_debris_9` | base part | on the plinth roof | -18.6..-7.6 | -13.0..-6.1 | 21.4..24.8 | 60 | stone wood | shown once cuts[9] <= 0 |
| `castle_base_debris_10` | base part | on the plinth roof | -14.4..-5.7 | -19.8..-8.6 | 21.2..24.4 | 50 | stone | shown once cuts[10] <= 0 |
| `castle_base_debris_11` | base part | on the plinth roof | -7.9..-0.2 | -20.5..-9.7 | 21.2..24.5 | 50 | stone | shown once cuts[11] <= 0 |
| `castle_base_debris_12` | base part | on the plinth roof | -0.4..6.2 | -20.7..-10.2 | 21.3..25.4 | 60 | stone wood | shown once cuts[12] <= 0 |
| `castle_base_debris_13` | base part | on the plinth roof | 4.9..14.0 | -19.1..-7.2 | 21.2..24.5 | 50 | stone | shown once cuts[13] <= 0 |
| `castle_base_debris_14` | base part | on the plinth roof | 7.9..19.7 | -13.8..-6.7 | 21.3..24.4 | 50 | stone | shown once cuts[14] <= 0 |
| `castle_base_debris_15` | base part | on the plinth roof | 11.4..20.4 | -7.0..0.2 | 21.3..25.1 | 60 | stone wood | shown once cuts[15] <= 0 |
| `castle_base` | base | 40 x 40 | -20.0..20.0 | -20.0..20.2 | 0.0..37.2 | 742 | stone window_lit roof_lead | whole (fallback when cuts are not drawn) |
| `castle_plinth` | plinth | 40 x 40 | -20.0..20.0 | -20.0..20.2 | 0.0..30.7 | 588 | stone window_lit roof_lead grit wood | intact |
| `castle_plinth__stage1` | plinth | 40 x 40 | -20.1..20.1 | -20.0..20.5 | 0.0..30.7 | 652 | stone roof_lead interior grit wood | hp < 67% |
| `castle_plinth__stage2` | plinth | 40 x 40 | -20.1..20.1 | -20.0..20.5 | 0.0..30.7 | 720 | stone roof_lead interior grit wood | hp < 34% |
| `castle_stump_ring` | base part | ring radius 13 | -13.0..13.0 | -12.7..12.7 | 34.0..39.7 | 124 | stone interior | old saves: on top of the base parts |
| `castle_stump` | base | r 19 (on its 40 x 40 plinth) | -20.1..20.1 | -20.0..20.5 | 0.0..39.7 | 930 | stone roof_lead interior | old saves only |
| `castle_rubble_1` | rubble | r 3 (7 x 5 pile) | -2.6..2.3 | -2.3..2.6 | -0.6..2.8 | 50 | stone | seed % 4 = 0, else |
| `castle_rubble_big_1` | rubble | r 3 (9 x 7 pile) | -3.1..3.8 | -3.3..2.7 | -0.6..3.4 | 70 | stone | seed % 4 = 0, seed % 5 = 0 |
| `castle_rubble_2` | rubble | r 3 (7 x 5 pile) | -3.4..2.3 | -3.4..3.1 | -0.7..3.1 | 50 | stone | seed % 4 = 1, else |
| `castle_rubble_big_2` | rubble | r 3 (9 x 7 pile) | -4.0..4.5 | -3.2..3.6 | -0.7..3.8 | 70 | stone | seed % 4 = 1, seed % 5 = 0 |
| `castle_rubble_3` | rubble | r 3 (7 x 5 pile) | -4.0..2.1 | -2.9..2.4 | -0.7..2.5 | 50 | stone | seed % 4 = 2, else |
| `castle_rubble_big_3` | rubble | r 3 (9 x 7 pile) | -2.8..3.2 | -2.9..2.8 | -0.9..3.4 | 70 | stone | seed % 4 = 2, seed % 5 = 0 |
| `castle_rubble_4` | rubble | r 3 (7 x 5 pile) | -3.0..2.4 | -2.3..2.2 | -0.5..3.0 | 50 | stone | seed % 4 = 3, else |
| `castle_rubble_big_4` | rubble | r 3 (9 x 7 pile) | -4.1..3.1 | -4.2..4.1 | -0.5..3.2 | 70 | stone | seed % 4 = 3, seed % 5 = 0 |
| `castle_ruin_1` | ruin | 14 x 14 (a 10 x 10 block) | -6.5..6.7 | -6.7..7.0 | -0.2..1.7 | 112 | grit stone | seed % 4 = 0 |
| `castle_ruin_2` | ruin | 14 x 14 (a 10 x 10 block) | -6.6..6.8 | -7.0..7.2 | -0.1..1.5 | 112 | grit stone | seed % 4 = 1 |
| `castle_ruin_3` | ruin | 14 x 14 (a 10 x 10 block) | -7.3..6.8 | -6.7..7.3 | -0.3..1.9 | 112 | grit stone | seed % 4 = 2 |
| `castle_ruin_4` | ruin | 14 x 14 (a 10 x 10 block) | -7.4..6.7 | -7.0..7.2 | -0.2..1.5 | 112 | grit stone | seed % 4 = 3 |
| `castle_ruin_big_1` | ruin | 34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40) | -16.9..16.6 | -17.5..16.0 | -0.5..2.2 | 302 | grit stone | seed % 2 = 0 |
| `castle_ruin_big_2` | ruin | 34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40) | -17.4..17.3 | -17.2..16.0 | -0.4..2.4 | 302 | grit stone | seed % 2 = 1 |
| `castle_drawbridge` | ground | 36 x 22 | -18.0..18.0 | -11.0..11.0 | -6.0..1.7 | 398 | wood metal | centre (162, 387); deck top 0.7 |
| `castle_kerb` | ground | 16 x 3 | -7.9..7.9 | -1.5..1.5 | 0.0..1.1 | 30 | stone | tile along y 375..378 and 396..399 |
| `castle_sidewall` | ground | 5 x 53 | -2.5..2.5 | -26.5..26.5 | 0.0..15.2 | 194 | stone | x 0..5, y 399..452; half a turn for x 315..320 |
| `castle_ballista` | dressing | 9 x 9 | -3.6..6.0 | -4.6..4.6 | 0.0..2.6 | 87 | wood metal | optional, on tower tops; faces +X |
| `castle_keep_door` | dressing | 23 wide relief | -11.7..11.7 | 0.1..0.8 | 0.0..17.8 | 117 | stone wood metal gold cloth_red | optional, at (160, 184) on the keep face |
| `castle_keep_steps` | dressing | 22 x 7.5 | -11.0..11.0 | 0.1..7.5 | 0.0..1.8 | 42 | stone | optional, at (160, 184); the king stands here |
| `castle_moatfill_1` | ground | 6 x 6 water cell | -3.9..3.6 | -4.1..4.1 | -4.0..1.2 | 70 | stone wood grit | g.water value 2 outside the drawbridge |
| `castle_moatfill_2` | ground | 6 x 6 water cell | -4.5..3.5 | -4.0..3.1 | -4.0..1.5 | 70 | stone wood grit | g.water value 2 outside the drawbridge |
| `castle_moatfill_3` | ground | 6 x 6 water cell | -4.5..3.0 | -3.0..3.0 | -4.0..1.8 | 70 | stone wood grit | g.water value 2 outside the drawbridge |

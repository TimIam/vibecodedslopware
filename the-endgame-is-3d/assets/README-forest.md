# Level 2 "The Low Wood": `env_forest.glb`

Built by `blender/env_forest.py` (imports `common.py` and the builders in `env.py`). Procedural and seeded; never
hand-edit the GLB. 326,812 bytes, 27 objects, 16 materials, 10,149 triangles in all. No critters, no adds: the wood has none.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_forest.py            # writes env_forest.glb (~5 s)
# previews (not used by the game); modes: forest_lineup | forest_states | forest_scene | fen_lineup | fen_scene
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_forest_stage.py -- forest_scene <out.png>
```

Conventions are env.glb's (see `README-env.md`): 1 unit = 1 world px, Blender +X → three +X, Blender −Y → three +Z
(south), up = three +Y; `COLOR_0` (near-white shading) × material `baseColorFactor`; no UVs, no textures; foliage
normals are bent on purpose (keep them, never `computeVertexNormals()`); every material is double-sided.

## What the forest uses from `env.glb` (not remade)

`pine_1..3`, `oak_1..3`, `bush_1..3` are the standing models of the rules' kinds `pine`, `oak`, `bush`. This file adds
the fourth look (`pine_4`, `oak_4`, `bush_4`) so `p.seed % 4` has four. Grass tufts and flowers from env.glb are fine as
extra floor dressing in the glades.

## Rules kind → state / variant → object

| rules kind | state | variant | object | file |
|---|---|---|---|---|
| `pine` | `up` | `p.seed % 4` = 0,1,2 | `pine_1`, `pine_2`, `pine_3` | env.glb |
| `pine` | `up` | `p.seed % 4` = 3 | `pine_4` | env_forest.glb |
| `pine` | `down` | `p.seed % 2` = 0,1 | `pine_1__down`, `pine_2__down` | env_forest.glb |
| `pine` | `gone` with `p.ash` (optional) | - | `pine__burnt` | env_forest.glb |
| `oak` | `up` | `p.seed % 4` = 0,1,2 / 3 | `oak_1..3` / `oak_4` | env.glb / env_forest.glb |
| `oak` | `down` | `p.seed % 2` | `oak_1__down`, `oak_2__down` | env_forest.glb |
| `oak` | `gone` with `p.ash` (optional) | - | `oak__burnt` | env_forest.glb |
| `bush` | `up` | `p.seed % 4` = 0,1,2 / 3 | `bush_1..3` / `bush_4` | env.glb / env_forest.glb |
| `bush` | `down` | `p.seed % 2` | `bush_1__down`, `bush_2__down` | env_forest.glb |
| `bush` | `gone` with `p.ash` (optional) | - | `bush__burnt` | env_forest.glb |

Note the two variant counts: 4 standing looks, 2 fallen looks (as in the 2D art: `seed % 4` and `seed % 2`).
Burning has no model: tint the instance toward `#1a120c` by `min(0.85, burnT / burnTime * 0.9)` (standing or down),
plus flames and smoke. `hitT` flash is dead code for trees (hp 1).

## Objects

Extents are in Blender axes: x (forward) min..max, y min..max, z (up) min..max, world px.

### Standing, fourth variants (origin: centre of the trunk on the ground)

| object | x | y | z | tris | materials | notes |
|---|---|---|---|---|---|---|
| `pine_4` | −7.0..7.0 | −6.9..6.9 | −0.3..21.1 | 697 | bark, leaf_pine | a shorter, fuller pine (env's `pine()` builder, 6 tiers) |
| `oak_4` | −6.5..5.9 | −5.7..7.1 | −0.3..14.9 | 2925 | bark, leaf | a small, leaning oak (env's `oak()` builder; as heavy as its siblings) |
| `bush_4` | −1.9..1.9 | −1.8..1.8 | −0.2..2.2 | 1020 | leaf_bush, petal_white, flower_center | white-blossomed bush |

Rules footprints are tiny (`r` 3 / 4 / 2: a trunk, not a crown) and nothing is solid. To match the 2D crowns (⌀ 12 /
14 / 7) and keep the fight readable in a strip 144 px deep, the preview scales standing pines and oaks to **0.72–0.86**
and bushes to 1.3–1.45 with a random yaw (`forest_scene`). That gives pines 16–24 tall with crowns ⌀ 10–13, oaks
12–20 tall. Trees between the camera and the boss still need world3d's dither fade.

### Knocked down (origin **at the stump = the prop's `p.x, p.y`**, lying along +X)

Rotate to the fall direction: `rotation.y = -p.fallA` (2D snaps to 8 ways; use the exact angle). Do not centre these
models and do not scale them with the standing tree's scale: their sizes are the 2D sizes (trunk 11 long, crown at
its far end). Low on purpose (units walk over them): the highest point is the pine crown's ridge.

| object | x | y | z | tris | materials | notes |
|---|---|---|---|---|---|---|
| `pine_1__down` | −1.4..18.0 | −4.8..4.3 | −0.2..4.0 | 427 | bark, wood_pale, leaf_pine | splintered stump at 0, trunk to x 11, skirts pressed flat, tip at x 18; trunk curves a little to one side |
| `pine_2__down` | −1.4..17.5 | −4.6..4.0 | −0.2..3.2 | 427 | same | curves the other way, slimmer crown |
| `oak_1__down` | −2.0..18.5 | −5.0..4.3 | −0.2..2.3 | 520 | bark, wood_pale, leaf | stump, forked trunk, crushed crown ⌀ 10.2 centred at x 13.4 |
| `oak_2__down` | −2.0..18.1 | −5.0..4.2 | −0.2..2.3 | 520 | same | crown ⌀ 9.6 |
| `bush_1__down` | −0.2..5.2 | −2.4..2.6 | −0.1..1.0 | 198 | bark, wood_pale, leaf_bush | snapped twigs at 0, a flat mat of leaves ⌀ 5 pushed 4 px along +X |
| `bush_2__down` | −0.2..5.9 | −2.1..2.5 | −0.1..0.9 | 198 | same | |

`wood_pale` (#d8c39a) is the fresh splintered wood of the 2D stump pixels: the jagged stump top, its splinters and
the broken end of the trunk. A fall tween is the engine's: tip the standing model about the stump toward `fallA` for
≈0.3 s, then swap to the `__down` instance.

### Burnt out (optional; origin at `p.x, p.y`, random yaw)

The rules remove a burnt prop (`state 'gone'`, `p.ash`) and push an ash disc of radius `p.r + 2` to `g.ashes`.
These sit on that disc so a burnt wood is not just bare ground. Not in the 2D art; drop them if they crowd.

| object | x | y | z | tris | materials | notes |
|---|---|---|---|---|---|---|
| `pine__burnt` | −3.4..3.7 | −3.6..3.6 | −0.2..3.4 | 113 | char, ash | charred stump with one tall spike, two burnt log ends, a low ash mound r 3.2 |
| `oak__burnt` | −4.4..3.7 | −3.6..4.2 | −0.2..2.9 | 117 | char, ash | wider stump, forked snag, ash mound r 3.9 |
| `bush__burnt` | −2.1..2.5 | −2.7..2.6 | −0.1..1.5 | 48 | char, ash | a few black twigs on an ash mound r 2.3 |

### Border wood (static scenery, never props; origin at the trunk)

Cheap trees for the rows beyond y < 16, y > 160 and past both ends of the 1440 strip (hundreds of them).

| object | x | y | z | tris | materials |
|---|---|---|---|---|---|
| `pine_far_1` | −6.3..6.1 | −5.7..6.1 | −0.3..27.0 | 295 | bark, leaf_pine |
| `pine_far_2` | −8.2..7.8 | −9.2..7.3 | −0.3..33.0 | 349 | bark, leaf_pine |
| `oak_far_1` | −9.4..9.6 | −8.0..8.7 | −0.3..22.1 | 590 | bark, leaf |
| `oak_far_2` | −11.5..11.5 | −11.2..9.9 | −0.4..26.4 | 590 | bark, leaf |

### Forest-floor dressing (static scenery; origin at the centre on the ground)

| object | x | y | z | tris | materials | notes |
|---|---|---|---|---|---|---|
| `fern_1` | −2.0..2.4 | −3.0..2.3 | ..1.4 | 80 | fern | rosette of 8 arching fronds. Instance; light flat like grass, no shadow |
| `fern_2` | −2.1..1.6 | −1.8..1.9 | ..1.1 | 60 | fern | small |
| `fern_3` | −3.2..2.8 | −2.8..3.6 | ..1.9 | 90 | fern | big |
| `mushrooms_1` | −1.0..0.6 | −1.5..0.8 | ..1.6 | 152 | mushroom_stem, mushroom_cap | four russet caps |
| `mushrooms_2` | −1.4..1.2 | −0.7..0.9 | ..1.4 | 190 | mushroom_stem, mushroom_cap2 | five small ochre caps |
| `log_mossy` | −7.1..7.1 | −1.5..2.6 | −0.4..3.1 | 199 | bark, wood_old, moss | an old log 14 long with a branch stub |
| `stump_mossy` | −2.9..3.4 | −3.2..3.3 | −0.4..2.2 | 188 | bark, wood_old, moss | an old stump with root flares |
| `root_1`, `root_2` | 6.2 / 4.8 long | ~2 | −0.3..1.2 | 55 | bark | a surface root arching out of the ground |
| `litter_1`, `litter_2` | ⌀ 5 / ⌀ 3.6 | | 0.05..0.2 | 28 / 18 | litter | fallen leaves, flat; per-leaf hue in COLOR_0 (gold, rust, brown, moss) |

Scale 1.0–1.6, random yaw. Keep logs, stumps and roots **outside the arena** (y < 16 or y > 160) or in the glades'
edges: they look solid and nothing in the rules is.

## Materials

| material | colour | used by |
|---|---|---|
| `bark`, `leaf`, `leaf_pine`, `leaf_bush`, `moss`, `petal_white`, `flower_center` | as env.glb | trees, bushes, logs |
| `wood_pale` | #d8c39a | fresh break: stump tops, splinters, trunk ends |
| `wood_old` | #a58560 | weathered end grain on the mossy log and stump |
| `char` / `ash` | #2e2621 / #6e665c | burnt remnants |
| `fern` | #5f9a4a | ferns (flat-lit foliage, like `grass`) |
| `litter` | #a07a40 | fallen leaves |
| `mushroom_cap` / `mushroom_cap2` / `mushroom_stem` | #c9633a / #e9bd62 / #f1e6cf | mushrooms |

## Notes for the level module (`js/levels3d/forest.js`)

- **Props**: iterate `g.props` (≈ 293: 188 trees + 105 bushes); model from the table above; random yaw and scale for
  standing trees hashed from `p.seed` (not for `__down`, see above). Diff by `p.state` yourself (`propsDirty` is
  consumed by the sim). Instance everything; per-instance colour carries the char tint.
- **Ground** (runtime, not in the GLB): 1440 × 180 plus the border, four dark greens `#22301b #2a3a20 #334526
  #3e5230` in soft washes from two noise octaves (÷26 and ÷8 px). In `forest_scene` they are multiplied by ≈ 2.3 so the
  wood is dim but the heroes still read; tune to the engine's light. Two deer trails, pure paint, 5 px wide, broken
  up, `#4a3d29` / `#5a4a32`: `cy(x) = 60 + k*60 + sin(x/70 + k*2.1)*18 + sin(x/23)*4` for k = 0, 1 (`forest_floor_paint`
  in `env_forest_stage.py` is a working copy). Leaf litter and moss flecks: scatter `litter_*`, `fern_*`,
  `mushrooms_*` (about one per 600 px² looked right), thicker along the trail edges.
- **Border wood**: 3–4 rows of `pine_far_*` / `oak_far_*` (about 60% pines, 11–18 px apart, scale 0.9–1.15, taller
  rows at the back) beyond y < 16 and past both ends; on the near side (y > 160) only ferns, bushes, mushrooms and
  roots, so nothing hides the bottom of the strip from the 52° camera. The far wall needs ~140 px of depth, the
  sides and bottom ~70 px (SPEC-FULL).
- **Mood**: a dim, closed wood. Sky/fog `#3d5e4a`-ish, cooler and lower light than the clearing; no canopy layer
  (`canopy: false`), no leash ring.
- **Glades** are not stored; they only show as gaps in `g.props`. The start glade is at (46, 98), r 40.
- **Effects that need no model**: leaf / needle bursts (`g.parts` kinds `leaf #4e7a32`, `needle #2e5a3a`), prop fire,
  smoke, ash decals (`g.ashes`).

## Budgets

Fallen trees 427–520 tris (above the 300 "stump" line, under the 900 building line: each replaces a 0.7–3k standing
tree, so a wrecked wood is far cheaper than a standing one). Burnt ≤ 117. Dressing ≤ 199. `oak_4` is 2.9k like the
env oaks; if the standing wood is too heavy (≈ 70 oaks), use `oak_far_*` (590) for props beyond the screen.

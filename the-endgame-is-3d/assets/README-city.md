# The city set: `env_city.glb`, `critter_city_folk.glb`, `critter_rat.glb`

Level 6 "INSIDE THE WALLS" (`city`); the castle level reuses this set for its yard. Built by `blender/env_city.py`
(scenery and props) and `blender/critters_city.py` (critters); previews by `blender/env_city_stage.py`. Procedural and
seeded: a rebuild gives the same meshes. Never hand-edit the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_city.py        # env_city.glb (~25 s)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_city.py [-- --preview <dir>]
# previews (not used by the game): sheets at the 52 degree game camera with a 6.5-tall dummy, and staged scenes
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_city_stage.py -- <mode> <out.png>
#   sheets: houses_n houses_w shops_n shops_w pubs big ruins market walls front_states breach
#   scenes: street  street_damaged  front [stage 0-4]  front_breach
```

| file | size | contents |
|---|---|---|
| `env_city.glb` | 3.79 MB | 130 objects, 48.8k triangles in all, 27 materials, no textures |
| `critter_city_folk.glb` | 59 kB | 638 tris, 7 bones, 4 clips |
| `critter_rat.glb` | 48 kB | 514 tris, 7 bones, 4 clips |

## Conventions

- 1 unit = 1 world px. World x = +X, world y (south) = Blender -Y = three +Z, up = three +Y. Street fronts face
  south (three +Z). Every object is a separate node with no transform.
- **Origin = the centre of the rules footprint on the ground** (`p.x, p.y`), not the bounding-box centre. Eaves,
  awnings, signs and foot rubble may stick out up to ~1.5 past the footprint; nothing else does.
- Faces are flat facets with their own vertices; colour is `baseColorFactor` x `COLOR_0`. `COLOR_0` is 0..1 and
  already holds tile/block variation, soft AO near the ground and hue drift, so keep `vertexColors` on. Round things
  (towers, barrels, fountain) carry custom smooth normals: do not call `computeVertexNormals()`.
- Materials are roles. To keep draw groups down, small sub-roles are folded into a parent by a `COLOR_0` tint:
  timber beams and doors are `wood`, window frames and dark stone are `stone`, unlit glass and roof holes / shadows
  are `interior`. A house is 6 groups, a shop 7.

| material | colour | used for |
|---|---|---|
| `stone` | #b1aca1 | house and chapel walls, chimneys, the castle front, walls, quays, rubble, ruins |
| `plaster` | #eadcb6 | timber-framed walls (shop, pub, inn) |
| `wood` | #8a6238 | beams, doors, furniture, barrels, poles |
| `roof_slate` / `roof_tile` / `roof_shingle` / `thatch` | #6f8399 / #bf6a45 / #8a7460 / #cfb565 | roofs: house (slate, tile), chapel (slate), inn (tile), shop (shingle), pub (thatch) |
| `interior` | #36444f | unlit windows; tinted warm-dark for holes, cracks, doorways |
| `window_lit` | #f4c860, **emissive** #e8b850 | lit windows, the inn's lantern |
| `lamp_glow` | #ffdc8a, **emissive** #ffc860 | street lamp lantern, gate torches, hearth embers, south gate lanterns |
| `paint_teal` | #4f8078 | house shutters and one door |
| `cloth_red` `cloth_blue` `cloth_green` `cloth_gold` `cloth_cream` `cloth_maroon` | #b53c30 #3f68a6 #4f8a48 #d2a233 #ece1c2 #742e22 | tents, awnings, banners, signs, stained glass, blankets |
| `water` | #3f7890 | fountain, canal water helper, puddle, font |
| `metal` / `gold` / `bronze` | #62626a / #f0c64a / #a87a24 | portcullis, lamp post / crowns, candle stands / the bell |
| `fruit_red` `fruit_green` `fruit_yellow` | | stall and tent wares |
| `moss` / `leaf` | #7a9a45 / #7bb35c | moss on quays and ruins / one flower box |
| `cobble` | #8b867c | the bridge deck (use it for the street ground too) |

Base colours in the file are stored 1/0.86 brighter than listed because `COLOR_0` is scaled by 0.86 (so highlights
survive the 0..1 range); the product is the colour listed.

## Buildings: how to pick and scale

Footprints vary per prop, so each kind comes in nominal sizes that are **scaled to the prop**:

```js
// kinds city_house, city_shop, city_pub (strip buildings, p.w 16-54, p.h 18 or 24)
const size = p.w < 33 ? 'n' : 'w';              // n = narrow, nominal 24 x 24; w = wide, nominal 42 x 24
const nomW = size === 'n' ? 24 : 42;
scale.x = p.w / nomW;  scale.z /*depth*/ = p.h / 24;  scale.y /*height*/ = 1;   // x 0.67-1.37, depth 0.75-1
// kinds city_inn, city_chapel: one model, nominal 40 x 48
scale.x = p.w / 40;  scale.z = p.h / 48;        // x 0.9-1.1, depth 0.83-1.08
// stage: stageOf(p) from city.js (0, 1 when hp < 67 %, 2 when hp < 34 %)
```

| rules kind | variant | state | object name |
|---|---|---|---|
| `city_house` | `p.v` (= `p.seed % 3`): 0 slate, 1 slate with the gable to the street (narrow) or dormers (wide), 2 tile | stage 0 / 1 / 2 | `city_house_<n\|w>_<v+1>`, `…__stage1`, `…__stage2` |
| `city_house` | (from `g.ruins`, any of house / shop / pub) | ruin | `city_house_<n\|w>__ruin` (scale like the building, from the ruin's `w`, `h`) |
| `city_shop` | awning colour `p.seed % 4`: red, blue, green, gold/maroon | stage 0 / 1 | `city_shop_<n\|w>_<a+1>`, `…__stage1` |
| `city_shop` | (all four: the awning is torn off) | stage 2 | `city_shop_<n\|w>__stage2` |
| `city_shop` | | `down` (wreck) | `city_shop_<n\|w>__down` |
| `city_pub` | | stage 0 / 1 / 2, `down` | `city_pub_<n\|w>`, `…__stage1`, `…__stage2`, `city_pub_<n\|w>__down` |
| `city_inn` | | stage 0 / 1 / 2, `down` | `city_inn`, `city_inn__stage1`, `city_inn__stage2`, `city_inn__down` |
| `city_inn` | ruin `seed % 4` (odd numbers are one layout, even its mirror; 1-2 and 3-4 differ) | ruin (interior) | `city_inn__ruin_1` .. `_4` |
| `city_chapel` | | stage 0 / 1 / 2 | `city_chapel`, `city_chapel__stage1`, `city_chapel__stage2` |
| `city_chapel` | ruin `seed % 4` | ruin (interior) | `city_chapel__ruin_1` .. `_4` |

- Heights (unscaled): house ridge 21.5 (chimney 24.7), shop 22, pub 20.5, inn ridge 27 (chimneys 31), chapel ridge 25
  with the bell tower to 46.5 (14 x 14 at the north-west corner, inside the footprint). Walls 10.5-15. If the streets
  read too hidden behind the rows, squash `scale.y` (0.8 still looks right); the dither-fade should do the rest.
- Burning: tint the instance dark by `burnT / burnTime`; burnt-out = remove (ash stamp), there is no burnt mesh.
- `down` wrecks (under 2.7 tall) and ruins (stubs 1-4.6 tall, interiors under 4.1) are flat on purpose: draw them
  without collision, under everybody. A knocked-down timber building shows its wreck **and** its ruin ring; the
  wreck is inset so they do not fight. Ruins do not include a floor for house/shop/pub (the level's dark foundation
  ground shows); inn and chapel interiors bring their own floor at z = 0.15.
- Stage 2 models lean about 2 degrees and slump; lit windows are part of the model (emissive), about 45 % of them.
- Roof damage: stage 1 is three missing tiles, stage 2 a cave-in of about a sixth of the street-side slope plus a
  few strays, each hole with a rafter showing (bigger holes read as black blots from the game camera).

## Market and street props

| rules kind | variant / state | object name | footprint | notes |
|---|---|---|---|---|
| `city_tent` | `p.v` 0-3, up | `city_tent_1` .. `_4` | 14 x 10, 8.2 tall | red, blue, green, gold/maroon stripes; open to the south with a counter |
| `city_tent` | `down` | `city_tent_<v+1>__down` | 16 x 9, 1.2 tall | flattened cloth + two poles; give it a yaw from the seed (2D has 3 layouts) |
| `city_stall` | up | `city_stall` | 10 x 6, 4.7 tall | crate of apples, barrel, box |
| `city_stall` | `down` | `city_stall__down_1` .. `_3` (`p.seed % 3`) | ~10 x 6, flat | planks and fruit |
| `city_lamp` | up (gone when touched) | `city_lamp` | r 1, 9.3 tall | emissive `lamp_glow` lantern at z 6.8-8.3: put the flicker light / glow sprite at z = 7.5 |
| `city_fountain` | stage 0 / 1 / 2 | `city_fountain`, `…__stage1`, `…__stage2` | r 8.6, basin 3, bowl 6.6 | spout particles from (0, 7.3); stage 2 has a lower water level |
| `city_fountain` | ruin (`round` in `g.ruins`) | `city_fountain__ruin` | r 8.8, 2.3 tall | |
| `city_rubble` | `p.seed % 4` | `city_rubble_1` .. `_4` | r 3, ~3 tall, 52 tris | pushable: instance it; any yaw |
| (castle) big rubble | `seed % 4` | `city_rubble_big_1` .. `_4` | r 4.4, ~4 tall, 72 tris | the 2D "big" flavour used by the castle level |
| ground decals | | `city_drain`, `city_straw`, `city_puddle` | ~3 x 3, flat at z 0.05 | the 160 seeded decals of `paintGround` (25 % puddle, 25 % straw, 10 % drain) |

## Canals, bridges, walls (static scenery, placed by the level module)

| object | size | place at (world) | notes |
|---|---|---|---|
| `city_canal` | 320 x 18 (+ 2.4 kerb each side), bed at z -6.5 | (160, (c.y0 + c.y1) / 2) for each of the six canals | quay walls, kerb stones 0.7 high on both banks, moss, two flights of steps. **The ground mesh must have a hole (or sit lower) over y0..y1** |
| `city_canal_water` | 320 x 18 quad at z -2.2 | same | a plain stand-in; replace with the engine's water (surface at z = -2.2) |
| `city_canal_fill_1..3` | 6 x 6, top at z -0.4..+0.4 | centre of each `g.water` cell with value 2 that is not under a bridge | the rubble causeway; pick by cell hash, yaw 0/90/180/270; rebuild when `g.waterDirty` |
| `city_bridge` | 36 x 24, deck at z 0.12, parapets 3 wide x 3.8 tall on the west and east edges, posts 5.5 | (b.x0 + 18, (c.y0 + c.y1) / 2) | flat deck (units stay on the plane); arch faces below on both sides |
| `city_wall_side_w`, `city_wall_side_e` | 6 x 49.5 tile, 20 tall + merlons to 23.2 on the outer edge | x = 3 (w) or 317 (e); tile every 49.5 in y | 4 tiles = 198 = the canal spacing. Put an arch tile centred on every canal (y = 213 + 198 k) and plain tiles between |
| `city_wall_side_w_arch`, `…_e_arch` | same, with the culvert and its grille | on each canal centre | |
| `city_south_ruin` | 320 x 14, stumps 7-16 tall | (160, 1343) when `!m.southWall` | broken bank, six wall stumps at x 14, 70, 118, 196, 251, 300, thrown blocks |
| `city_south_gate` | 320 x 14, 16 tall + merlons, gateposts 26.5 | (160, 1343) when `m.southWall` | 44-wide opening at x 138..182; it stands between the camera and the start, so fade it |
| `city_castle_backdrop` | 350 wide, y +58..+128 north of its origin, up to 151 tall | (160, 0) | inner curtain, keep, four towers; fills the view north of y = 0 (the boss walks off that way). The strip y -58..0 and the ground under the wall need a ground plane from the level |

## The castle front

The curtain wall is modelled as the 2D painting implies: **30 thick, standing on world y 44..74**, face at y = 74
(the props' collision foot and `iceWall().foot`), wall walk at z = 46, merlons to 52 (arrows leave from z 48 at
y 76). North of y 44 inside each footprint is empty: put ground there. Towers: r 17 drum centred 8 px off the prop
centre away from the gate, at world y 63 (so x 114 and 206), top at z 57, merlons to 61.6 (bolts leave from z 60).

| rules kind | which | state | object name | place at |
|---|---|---|---|---|
| `cf_wall` | all four (modelled 45 wide; `scale.x = p.w / 45` for the 52-wide ends) | crack stage `st` 0..4 | `cf_wall`, `cf_wall__stage1` .. `__stage4` | (p.x, p.y) = (.., 37) |
| `cf_tower` | west (`p.x < 160`) / east | `st` 0..4 | `cf_tower_1[__stageN]` / `cf_tower_2[__stageN]` | (p.x, 40) |
| `cf_gate` | | `st` 0..4 | `cf_gate`, `cf_gate__stage1` .. `__stage4` | (160, 37) |
| any | | gone = breached | `cf_wall__rubble` (scale.x as above), `cf_tower_1__rubble`, `cf_tower_2__rubble`, `cf_gate__rubble` | same as the piece |
| torn ends | where a breached piece meets a standing neighbour (or the map edge) | | `cf_tear_l` at (s.x0, 59), `cf_tear_r` at (s.x1, 59) | skip the side whose neighbour is down too (`openL` / `openR`) |

- `st = min(4, floor((1 - hp / maxhp) * 5))`. Stages add cracks, chips, broken merlons and stones at the foot.
- Breach rubble is a low fan (under 3.7 everywhere, lowest in the middle) reaching 30 px south of the foot
  and back through the passage: no collision, draw under the boss. The gate's has the split doors and the twisted
  portcullis, the towers' a broken ring and the fallen banner.
- Gate: torches (emissive) at x = 160 +- 11.6, y = 76, z = 22.4 for a flame / light; the tower's lit window is at z 9-15
  and its banner hangs z 20-43 on the south face. The gate piece is 51 tall with merlons to 58.
- Ice Floor up the wall: face plane y = 74 from z 0 to 46.

## Critters

Both: one skinned mesh, facing +X, origin at the feet, rigid skinning, 30 fps, every bone keyed every frame.

| file | size | bones | clips (length, pace) | tint |
|---|---|---|---|---|
| `critter_city_folk.glb` | 2.2 x 3.2 x 5.4 tall, 638 tris | `root body head arm_L arm_R leg_L leg_R` | `idle` 2.0 s loop; `walk` 0.6 s loop (12 px/s); `run` 0.4 s loop, **both arms thrown up** (use while `scared > 0`, 34 px/s); `death` 0.67 s, ends lying on its back = the corpse | tunic and cap are `cloth_main`: set to `FOLK[col]` = #7a3a2a #3a5a7a #5a6a2a #8a6a3a #6a3a6a #9a8a6a. Other roles: `skin hair cloth_dark leather eye cloth_trim` |
| `critter_rat.glb` | 6 long with the tail (body 3.4), 1.4 tall, 514 tris | `root body head tail1 tail2 legs_F legs_B` | `idle` 2.0 s loop (sniffs); `walk` 0.4 s loop (7 px/s); `run` 0.27 s loop, stretches (42 px/s); `death` 0.47 s, ends on its back, feet up = the corpse | `fur`: black #2a262a or brown #6a4a30 by `col`; `skin` (ears, feet, tail), `eye` |

Corpses: hold the last `death` frame; squashed = scale height to ~0.25; charred = darken. Both are small on purpose
(rules `r` 2 and 1): draw the folk at about x1.2 and the rat at x1.4 if they get lost at game size. Chickens are the
farms level's `critter_chicken.glb`.

## Notes for the level-module builder

- Runtime, not in the GLB: the street ground (cobbles, plaza flags, dark foundations under `m.foots`; `paintGround`
  can be baked to a texture) with the canal strips cut out; the water; fountain spout; lamp and torch glow / flicker;
  fire, smoke, ash stamps, dust and splinters; hit flash and the 1 px jog; the ground and passage north of y = 44.
- Trees and bushes: reuse `env.glb` (`oak_*`, `bush_*`); none are needed by the rules here.
- Everything by the hundred is light: rubble 52 tris, lamp 44, stall 138, tent 131-173, strip buildings 250-560.
- Known gaps: no separate burnt meshes (tint only); tent `down` has one layout per colour; the 52-wide wall is the
  45 one stretched; interiors are 490-560 tris (over the 400 ruin budget, there are at most 9 on a map);
  `city_inn__down` 464; `env_city.glb` is 3.8 MB because every damage stage is a full model.

## Every object (nominal size, before scaling)

x and depth are extents about the origin in world px (depth: - is south / the street side).

| object | x extent | depth (y) | height | tris | materials |
|---|---|---|---|---|---|
| `city_house_n_1` | -11.7 .. 11.7 | -12.0 .. 12.0 | 24.7 | 252 | stone, interior, roof_slate, window_lit, paint_teal, wood |
| `city_house_n_1__stage1` | -11.7 .. 11.7 | -13.4 .. 12.0 | 24.7 | 282 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_n_1__stage2` | -12.5 .. 12.0 | -13.2 .. 12.0 | 21.8 | 379 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_n_2` | -12.0 .. 12.0 | -12.0 .. 11.6 | 23.9 | 230 | stone, interior, roof_slate, window_lit, paint_teal |
| `city_house_n_2__stage1` | -12.0 .. 12.0 | -12.8 .. 11.6 | 23.9 | 262 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_n_2__stage2` | -11.6 .. 12.4 | -13.2 .. 11.6 | 21.3 | 348 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_n_3` | -11.7 .. 11.7 | -12.0 .. 12.0 | 24.7 | 240 | stone, interior, roof_tile, wood, window_lit, paint_teal |
| `city_house_n_3__stage1` | -11.7 .. 11.7 | -13.4 .. 12.0 | 24.7 | 274 | stone, interior, roof_tile, wood, window_lit, paint_teal |
| `city_house_n_3__stage2` | -11.3 .. 12.5 | -13.1 .. 12.0 | 21.8 | 360 | stone, interior, roof_tile, wood, window_lit, paint_teal |
| `city_shop_n_1` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 262 | plaster, interior, roof_shingle, wood, cloth_red, cloth_cream, window_lit |
| `city_shop_n_1__stage1` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 290 | plaster, interior, roof_shingle, wood, cloth_red, cloth_cream, window_lit |
| `city_shop_n_2` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 262 | plaster, interior, roof_shingle, wood, cloth_blue, cloth_cream, window_lit |
| `city_shop_n_2__stage1` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 290 | plaster, interior, roof_shingle, wood, cloth_blue, cloth_cream, window_lit |
| `city_shop_n_3` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 262 | plaster, interior, roof_shingle, wood, cloth_green, cloth_cream, window_lit |
| `city_shop_n_3__stage1` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 290 | plaster, interior, roof_shingle, wood, cloth_green, cloth_cream, window_lit |
| `city_shop_n_4` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 262 | plaster, interior, roof_shingle, wood, cloth_gold, cloth_maroon, window_lit |
| `city_shop_n_4__stage1` | -11.7 .. 11.7 | -11.9 .. 12.0 | 22.3 | 290 | plaster, interior, roof_shingle, wood, cloth_gold, cloth_maroon, window_lit |
| `city_shop_n__stage2` | -11.3 .. 12.5 | -12.9 .. 12.0 | 21.8 | 390 | plaster, interior, wood, roof_shingle, window_lit |
| `city_pub_n` | -11.7 .. 11.7 | -11.8 .. 12.3 | 20.8 | 282 | plaster, interior, thatch, wood, window_lit, cloth_gold |
| `city_pub_n__stage1` | -11.7 .. 11.7 | -11.8 .. 12.3 | 20.8 | 313 | plaster, interior, thatch, wood, window_lit, cloth_gold |
| `city_pub_n__stage2` | -12.4 .. 11.4 | -12.7 .. 12.3 | 20.3 | 412 | plaster, interior, wood, thatch, window_lit, cloth_gold |
| `city_shop_n__down` | -8.9 .. 10.5 | -10.8 .. 12.6 | 2.5 | 220 | roof_shingle, interior, plaster, wood, stone |
| `city_pub_n__down` | -11.9 .. 12.6 | -11.1 .. 12.1 | 2.6 | 256 | thatch, interior, plaster, wood, stone |
| `city_house_n__ruin` | -11.4 .. 11.4 | -11.4 .. 11.4 | 3.6 | 270 | stone, moss |
| `city_house_w_1` | -20.7 .. 20.7 | -12.1 .. 12.0 | 24.8 | 470 | stone, interior, roof_slate, paint_teal, window_lit, wood, leaf, cloth_red |
| `city_house_w_1__stage1` | -20.7 .. 20.7 | -12.9 .. 12.0 | 24.8 | 499 | stone, interior, roof_slate, wood, paint_teal, window_lit, leaf, cloth_red |
| `city_house_w_1__stage2` | -21.5 .. 20.3 | -13.7 .. 12.0 | 21.8 | 590 | stone, interior, roof_slate, wood, paint_teal, window_lit, leaf, cloth_red |
| `city_house_w_2` | -20.7 .. 20.7 | -12.0 .. 12.0 | 24.8 | 400 | stone, interior, roof_slate, window_lit, paint_teal |
| `city_house_w_2__stage1` | -20.7 .. 20.7 | -13.4 .. 12.0 | 24.8 | 413 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_w_2__stage2` | -21.5 .. 20.3 | -13.6 .. 12.0 | 21.8 | 499 | stone, interior, roof_slate, wood, window_lit, paint_teal |
| `city_house_w_3` | -20.7 .. 20.7 | -12.0 .. 12.0 | 24.8 | 418 | stone, interior, roof_tile, paint_teal, wood, window_lit |
| `city_house_w_3__stage1` | -20.7 .. 20.7 | -13.1 .. 12.0 | 24.8 | 451 | stone, interior, roof_tile, wood, paint_teal, window_lit |
| `city_house_w_3__stage2` | -21.5 .. 20.3 | -13.8 .. 12.0 | 21.8 | 543 | stone, interior, roof_tile, wood, paint_teal, window_lit |
| `city_shop_w_1` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 417 | plaster, interior, roof_shingle, wood, cloth_red, cloth_cream, window_lit |
| `city_shop_w_1__stage1` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 438 | plaster, interior, roof_shingle, wood, cloth_red, cloth_cream, window_lit |
| `city_shop_w_2` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 417 | plaster, interior, roof_shingle, window_lit, wood, cloth_blue, cloth_cream |
| `city_shop_w_2__stage1` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 438 | plaster, interior, roof_shingle, wood, cloth_blue, cloth_cream, window_lit |
| `city_shop_w_3` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 417 | plaster, interior, roof_shingle, wood, cloth_green, cloth_cream, window_lit |
| `city_shop_w_3__stage1` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 438 | plaster, interior, roof_shingle, wood, cloth_green, cloth_cream, window_lit |
| `city_shop_w_4` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 417 | plaster, interior, roof_shingle, window_lit, wood, cloth_gold, cloth_maroon |
| `city_shop_w_4__stage1` | -20.7 .. 20.7 | -11.9 .. 12.0 | 22.3 | 438 | plaster, interior, roof_shingle, wood, cloth_gold, cloth_maroon, window_lit |
| `city_shop_w__stage2` | -20.5 .. 21.5 | -12.9 .. 12.0 | 21.8 | 535 | plaster, interior, roof_shingle, wood, window_lit |
| `city_pub_w` | -20.7 .. 20.7 | -11.8 .. 12.3 | 20.8 | 408 | plaster, interior, thatch, wood, window_lit, cloth_gold |
| `city_pub_w__stage1` | -20.7 .. 20.7 | -11.8 .. 12.3 | 20.8 | 440 | plaster, interior, thatch, wood, window_lit, cloth_gold |
| `city_pub_w__stage2` | -21.4 .. 20.4 | -12.6 .. 12.3 | 20.3 | 536 | plaster, interior, thatch, wood, window_lit, cloth_gold |
| `city_shop_w__down` | -19.8 .. 21.3 | -11.4 .. 11.7 | 2.5 | 324 | roof_shingle, interior, plaster, wood, stone |
| `city_pub_w__down` | -20.6 .. 21.0 | -11.9 .. 12.7 | 2.6 | 364 | thatch, interior, plaster, wood, stone |
| `city_house_w__ruin` | -20.4 .. 20.4 | -11.4 .. 11.4 | 4.6 | 330 | stone, moss |
| `city_inn` | -19.7 .. 19.7 | -23.8 .. 24.0 | 30.9 | 588 | stone, plaster, interior, roof_tile, window_lit, wood, cloth_red |
| `city_chapel` | -20.0 .. 20.0 | -24.0 .. 23.6 | 46.5 | 525 | stone, interior, roof_slate, cloth_blue, cloth_red, wood, cloth_gold |
| `city_inn__stage1` | -19.7 .. 19.7 | -24.1 .. 24.0 | 30.9 | 598 | stone, plaster, interior, roof_tile, wood, window_lit, cloth_red |
| `city_chapel__stage1` | -20.0 .. 20.0 | -25.6 .. 23.6 | 46.5 | 568 | stone, interior, roof_slate, wood, cloth_blue, cloth_red, cloth_gold |
| `city_inn__stage2` | -20.7 .. 19.3 | -24.4 .. 24.0 | 27.3 | 674 | stone, plaster, interior, roof_tile, wood, window_lit, cloth_red |
| `city_chapel__stage2` | -20.4 .. 19.6 | -25.4 .. 23.6 | 29.0 | 662 | stone, interior, roof_slate, wood, cloth_blue, cloth_red, cloth_gold |
| `city_inn__down` | -19.6 .. 20.0 | -22.4 .. 25.3 | 2.7 | 464 | roof_tile, interior, plaster, wood, stone |
| `city_inn__ruin_1` | -19.4 .. 19.4 | -23.4 .. 23.4 | 3.5 | 486 | wood, stone, cloth_red, cloth_cream, cloth_blue, interior, lamp_glow |
| `city_inn__ruin_2` | -19.4 .. 19.4 | -23.4 .. 23.4 | 3.5 | 486 | wood, stone, cloth_red, cloth_cream, cloth_blue, interior, lamp_glow |
| `city_inn__ruin_3` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.2 | 546 | wood, stone, cloth_blue, cloth_cream, cloth_green, interior, lamp_glow |
| `city_inn__ruin_4` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.2 | 546 | wood, stone, cloth_blue, cloth_cream, cloth_green, interior, lamp_glow |
| `city_chapel__ruin_1` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.1 | 559 | stone, bronze, interior, cloth_cream, cloth_red, gold, wood, water, cloth_blue, cloth_gold, cloth_green |
| `city_chapel__ruin_2` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.1 | 559 | stone, bronze, interior, cloth_cream, cloth_red, gold, wood, water, cloth_blue, cloth_gold, cloth_green |
| `city_chapel__ruin_3` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.1 | 559 | stone, bronze, interior, cloth_cream, cloth_red, gold, wood, water, cloth_blue, cloth_gold, cloth_green |
| `city_chapel__ruin_4` | -19.4 .. 19.4 | -23.4 .. 23.4 | 4.1 | 559 | stone, bronze, interior, cloth_cream, cloth_red, gold, wood, water, cloth_blue, cloth_gold, cloth_green |
| `city_fountain` | -8.6 .. 8.6 | -8.6 .. 8.6 | 8.3 | 150 | stone, water |
| `city_fountain__stage1` | -8.6 .. 8.6 | -8.6 .. 11.7 | 8.3 | 234 | stone, water, interior |
| `city_fountain__stage2` | -8.6 .. 8.6 | -8.6 .. 11.3 | 8.3 | 272 | stone, water, interior |
| `city_fountain__ruin` | -8.8 .. 8.8 | -8.8 .. 8.8 | 2.3 | 172 | stone, water |
| `city_tent_1` | -7.0 .. 7.0 | -5.1 .. 5.0 | 8.2 | 173 | cloth_red, cloth_cream, wood, fruit_red, fruit_yellow, fruit_green |
| `city_tent_1__down` | -8.0 .. 8.0 | -4.5 .. 4.5 | 1.2 | 84 | cloth_red, cloth_cream, wood |
| `city_tent_2` | -7.0 .. 7.0 | -5.1 .. 5.0 | 8.2 | 131 | cloth_blue, cloth_cream, wood, cloth_red |
| `city_tent_2__down` | -8.0 .. 8.0 | -4.5 .. 4.5 | 1.2 | 84 | cloth_blue, cloth_cream, wood |
| `city_tent_3` | -7.0 .. 7.0 | -5.1 .. 5.0 | 8.2 | 173 | cloth_green, cloth_cream, wood, fruit_green, fruit_yellow, fruit_red |
| `city_tent_3__down` | -8.0 .. 8.0 | -4.5 .. 5.2 | 1.2 | 84 | cloth_green, cloth_cream, wood |
| `city_tent_4` | -7.0 .. 7.0 | -5.1 .. 5.0 | 8.2 | 131 | cloth_gold, cloth_maroon, wood, gold, bronze, cloth_cream |
| `city_tent_4__down` | -8.0 .. 8.0 | -4.9 .. 6.1 | 1.2 | 84 | cloth_gold, cloth_maroon, wood |
| `city_stall` | -4.8 .. 4.8 | -2.7 .. 2.2 | 4.7 | 138 | wood, interior, fruit_red, fruit_green, fruit_yellow |
| `city_stall__down_1` | -5.2 .. 5.4 | -3.9 .. 3.5 | 1.1 | 116 | wood, fruit_red, fruit_yellow, fruit_green |
| `city_stall__down_2` | -4.6 .. 4.1 | -3.0 .. 2.9 | 1.1 | 116 | wood, fruit_red, fruit_yellow, fruit_green |
| `city_stall__down_3` | -5.7 .. 5.7 | -3.5 .. 2.9 | 1.1 | 116 | wood, fruit_red, fruit_yellow, fruit_green |
| `city_lamp` | -1.0 .. 1.0 | -1.0 .. 1.0 | 9.3 | 44 | stone, metal, lamp_glow |
| `city_rubble_1` | -3.3 .. 3.4 | -3.2 .. 3.1 | 2.6 | 52 | stone |
| `city_rubble_2` | -3.4 .. 3.0 | -3.2 .. 2.7 | 2.9 | 52 | stone |
| `city_rubble_3` | -3.3 .. 3.4 | -3.2 .. 3.7 | 2.9 | 52 | stone |
| `city_rubble_4` | -2.8 .. 3.6 | -3.4 .. 3.0 | 3.2 | 52 | stone |
| `city_rubble_big_1` | -4.4 .. 4.4 | -4.2 .. 4.9 | 3.5 | 72 | stone |
| `city_rubble_big_2` | -4.1 .. 4.7 | -4.5 .. 4.8 | 3.8 | 72 | stone |
| `city_rubble_big_3` | -4.7 .. 4.9 | -4.2 .. 4.0 | 2.9 | 72 | stone |
| `city_rubble_big_4` | -4.6 .. 4.7 | -4.1 .. 4.1 | 3.3 | 72 | stone |
| `city_drain` | -1.6 .. 1.6 | -1.6 .. 1.6 | 0.1 | 8 | stone, interior |
| `city_straw` | -1.6 .. 2.6 | -2.6 .. 2.0 | 0.1 | 14 | thatch |
| `city_puddle` | -2.0 .. 2.3 | -1.5 .. 1.4 | 0.1 | 8 | water |
| `city_canal` | -160.0 .. 160.0 | -11.4 .. 11.4 | 0.7 | 766 | stone, moss, interior |
| `city_canal_water` | -160.0 .. 160.0 | -9.0 .. 9.0 | -2.2 | 2 | water |
| `city_canal_fill_1` | -3.6 .. 3.3 | -3.5 .. 3.2 | 0.4 | 72 | stone, wood |
| `city_canal_fill_2` | -3.7 .. 3.8 | -3.3 .. 3.8 | 0.4 | 72 | stone, wood |
| `city_canal_fill_3` | -3.5 .. 3.8 | -3.9 .. 3.6 | 0.4 | 72 | stone, wood |
| `city_bridge` | -18.4 .. 18.4 | -12.2 .. 12.2 | 5.5 | 224 | cobble, stone |
| `city_wall_side_w` | -3.0 .. 3.0 | -24.8 .. 24.8 | 23.2 | 162 | stone |
| `city_wall_side_e` | -3.0 .. 3.0 | -24.8 .. 24.8 | 23.2 | 162 | stone |
| `city_wall_side_w_arch` | -3.0 .. 3.3 | -24.8 .. 24.8 | 23.2 | 285 | stone, interior, metal |
| `city_wall_side_e_arch` | -3.3 .. 3.0 | -24.8 .. 24.8 | 23.2 | 285 | stone, interior, metal |
| `city_south_ruin` | -160.0 .. 160.0 | -8.6 .. 10.6 | 16.0 | 1074 | stone, moss |
| `city_south_gate` | -160.0 .. 160.0 | -8.9 .. 8.6 | 26.5 | 968 | stone, roof_slate, lamp_glow |
| `cf_wall` | -22.5 .. 22.5 | -38.6 .. -7.0 | 52.0 | 238 | stone, interior |
| `cf_tower_1` | -27.0 .. 25.0 | -42.0 .. -4.0 | 61.6 | 528 | stone, wood, cloth_red, gold, window_lit |
| `cf_tower_2` | -25.0 .. 27.0 | -42.0 .. -4.0 | 61.6 | 528 | stone, wood, cloth_red, gold, window_lit |
| `cf_gate` | -13.0 .. 13.0 | -40.0 .. -7.0 | 58.0 | 357 | stone, interior, wood, metal, cloth_red, gold, lamp_glow |
| `cf_wall__stage1` | -22.5 .. 22.5 | -43.9 .. -7.0 | 52.0 | 278 | stone, interior |
| `cf_tower_1__stage1` | -27.0 .. 25.0 | -43.5 .. -4.0 | 61.6 | 590 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_tower_2__stage1` | -25.0 .. 27.0 | -43.5 .. -4.0 | 61.6 | 590 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_gate__stage1` | -13.0 .. 13.0 | -41.9 .. -7.0 | 58.0 | 395 | stone, interior, wood, metal, cloth_red, gold, lamp_glow |
| `cf_wall__stage2` | -22.5 .. 22.5 | -43.6 .. -7.0 | 52.0 | 342 | stone, interior |
| `cf_tower_1__stage2` | -27.0 .. 25.0 | -44.1 .. -4.0 | 61.6 | 622 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_tower_2__stage2` | -25.0 .. 27.0 | -44.1 .. -4.0 | 61.6 | 622 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_gate__stage2` | -13.0 .. 13.0 | -43.8 .. -7.0 | 58.0 | 439 | stone, interior, wood, metal, cloth_red, gold, lamp_glow |
| `cf_wall__stage3` | -22.8 .. 22.5 | -43.6 .. -7.0 | 52.0 | 394 | stone, interior |
| `cf_tower_1__stage3` | -27.0 .. 25.0 | -44.3 .. -4.0 | 61.6 | 710 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_tower_2__stage3` | -25.0 .. 27.0 | -44.3 .. -4.0 | 61.6 | 710 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_gate__stage3` | -13.6 .. 13.3 | -42.9 .. -7.0 | 58.0 | 491 | stone, interior, wood, metal, cloth_red, gold, lamp_glow |
| `cf_wall__stage4` | -22.7 .. 22.5 | -43.8 .. -7.0 | 52.0 | 446 | stone, interior |
| `cf_tower_1__stage4` | -27.0 .. 25.0 | -45.3 .. -4.0 | 61.6 | 824 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_tower_2__stage4` | -25.0 .. 27.0 | -45.3 .. -4.0 | 61.6 | 824 | stone, wood, cloth_red, gold, window_lit, interior |
| `cf_gate__stage4` | -13.1 .. 13.4 | -43.6 .. -7.0 | 58.0 | 577 | stone, interior, wood, metal, cloth_red, gold, lamp_glow |
| `cf_wall__rubble` | -24.6 .. 24.2 | -62.1 .. 1.7 | 2.7 | 850 | stone, wood |
| `cf_tower_1__rubble` | -27.6 .. 27.1 | -64.9 .. 5.3 | 3.6 | 1010 | stone, wood, cloth_red |
| `cf_tower_2__rubble` | -27.6 .. 27.1 | -64.9 .. 5.3 | 3.6 | 1010 | stone, wood, cloth_red |
| `cf_gate__rubble` | -15.0 .. 14.5 | -64.6 .. -0.7 | 3.6 | 650 | stone, wood, metal |
| `cf_tear_l` | -0.6 .. 12.8 | -14.9 .. 15.7 | 46.0 | 118 | stone |
| `cf_tear_r` | -12.8 .. 0.6 | -14.9 .. 15.7 | 46.0 | 118 | stone |
| `city_castle_backdrop` | -175.0 .. 175.0 | 57.8 .. 128.0 | 151.3 | 1561 | stone, roof_slate, gold, window_lit, interior, wood, cloth_red |

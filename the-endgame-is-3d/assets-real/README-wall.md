# Level 5, THE CITY WALL, real look: `env_wall.glb`

The stylized-realism twin of `assets/env_wall.glb` (docs/SPEC-REAL.md, "Round 2"). Built by `blender-real/env_wall.py`
and its modules; procedural and seeded, a rebuild gives the same meshes. Never hand-edit the GLB. Read
`assets/README-wall.md` first: every name, footprint, origin, height the rules shoot from and placement rule in it
still holds. This file only says what is different.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- out <dir>
     # builds all ninety objects (about a minute), writes <dir>/env_wall.glb and checks it against the toon twin:
     # every name there, every box where the toon one is. Prints CHECK OK or what is wrong
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- install
     # the same, then copies the file into assets-real/ (only if the check passed) and rewrites this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- only wl_gate,wl_house_1 preview <dir> each
     # builds just those and renders them (no export): for tuning
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- preview <dir> [sheets]
     # sheets: wall,damage,breach,town,town2,ruins,small,moat,city,each. Pictures only
node the-endgame-is-3d/tools/manifest.mjs       # after a file is added to assets-real/
```

| module | what is in it |
|---|---|
| `env_wall.py` | the list of objects, export, the check against the toon file, previews |
| `env_wall_kit.py` | materials, the wall-face surfaces, the builder, masonry laid stone by stone (`ashlar`), boards, doors, windows, roofs laid slate by slate (`slope`, `cone`), thatch, the weathering paint |
| `env_wall_wall.py` | curtain, drum tower, gatehouse, their damage stages, breaches, broken ends, ivy, ballista, bolt |
| `env_wall_town.py` | cottage, stone house, barn, watchtower, hand cart, market stall, their ruins, the pushable rubble |
| `env_wall_moat.py` | rubble pads, bridge piles, reeds, lily pad, landing, chain post; the city houses, the spire, the keep |
| `env_wall_glb.py` | the last pass over the file: normals and colours stored smaller (see "The file") |
| `env_wall_readme.py` | writes this file |

`env_wall.glb`: **90 objects, 165917 triangles (toon: 38067), 7811312 bytes (7.45 MB)**.

## What it is made of

- **The wall is laid stone by stone.** Every face the camera can see is courses of ashlar: each stone a low block
  with bevelled joints, its own tone, one of three stone materials, a depth of its own (a few stand proud), some
  with a broken arris. Curtain, tower, gate and broken ends share their course heights, so the beds run on from one
  piece to the next. Curtains end on x = -20 and +20 exactly, the gatehouse on +-13; the drums are the toon radii
  (12, banner towers 11) on the toon centres. Plinths batter out into the moat as before (1.7 / 1.5 / 1.8).
- **Weathering is painted into `COLOR_0`**, by material family (`env_wall_kit.weathering`): a dark green damp foot
  with a ragged tide line where the wall stands in the moat, rain streaks under the string course and the merlons,
  one dark tongue under each drain spout and arrow-loop sill, pale lichen blooms above the damp, ochre lichen on what
  faces the sky, dirt splashed up the foot of the town's buildings, silvered wood, stained plaster, moss on old
  roofs. Then ambient occlusion is baked over it (ray cast, with the ground as a floor) and the result clamped to
  0.35..1.0.
- **Damage stages are the same wall, hurt.** Stage 1: two cracks that run down the joints, the stones along them
  started out of the face. Stage 2: four cracks, a merlon gone (a pale stump, two loose stones), two stones fallen out.
  Stage 3: six cracks, two merlons gone, and a hole in the facing: the rubble core shows, dark, with loose stones on
  its lip. The gate splinters its drawbridge instead, as in the toon twin (dark splits; two boards broken and the
  portcullis behind them; four boards, a hanging chain, a band gone). No stage-0 piece carries a mark that would
  repeat along the wall (no missing stones, no cracks).
- **Breaches** (`__stage4`): a low heap of mortar and small rubble under two dozen fallen ashlar blocks, bigger
  toward the two ends, the middle kept low (the boss walks over it); planks, iron and a bent piece of portcullis at
  the gate; two lumps of the drum with their facing still on at a tower. `wall_stub_l/r`: the standing wall's broken
  end, stepping down into the gap in three steps, faced on the south, its core bared on the side of the gap.
- **The town.** Cottages: an oak frame (sill, posts, plate, rail, braces, king post) round lime-washed daub on a
  course of field stone, small windows with a mullion and board shutters, a plank door on strap hinges, thatch in
  three coats with ragged edges and a cut eave, a ridge roll pinned by two hazel rods, a water butt or a stack of
  split logs by the door. Houses: coursed rubble with long-and-short quoins, windows in reveals under stone
  lintels, slates laid one by one, stone ridge tiles and gable copings, a chimney with two pots. Barns:
  weather-boards, braced double doors on strap hinges, a hay-loft dormer with hay in it, a hoist beam, rope and
  hook, shingles. Watchtowers: coursed rubble round a tapering drum, a door in a dressed surround, slates or
  shingles round the two skirts of the hat on rafter ends, a gilt ball.
- **Small things.** Carts have spoked wheels under iron tyres, plank beds, a load of real blocks or a heap of hay;
  stalls a boarded counter, wicker baskets of fruit, crates, sacks, a sagging striped awning with a scalloped
  valance. Ruins keep the plan of the house: charred sill beams, stumps of posts, footing stones, fallen timbers,
  scorched thatch or fallen panels of shingles on a floor of char and ash. All of it stays under 2.6 tall.
- **The moat.** Rubble pads are still square (grid-true) with a skirt to -2; piles are oak, grooved, one iron-bound,
  one rotten and splintered, weed at the water line; reeds are creased blades, the second kind bulrushes; the lily
  pad carries an open white flower.
- **The city behind.** Three houses at 600 to 900 triangles (they are drawn a hundred and more at a time): a jettied
  timber-framed house under clay tiles with a dormer and a shop window; a stone merchant's house, crow-stepped gable
  to the street, slated; a low old house, plaster and oak under brown thatch. The spire is a buttressed church tower
  with louvred belfry lights under a slated spire; the keep a great square tower with corbelled parapet and two
  round turrets under slate caps.
- **Ivy** (`wall_ivy_1/2`) is woody stems on the stone and leaf cards standing off it: material `leaf_card_ivy`,
  alpha-tested, the Level 1 atlas (`env_tex`, the BUSH tile), both faces modelled, normals bent out and up. These two
  objects are the only ones with UVs and the only reason the file embeds an image (0.26 MB).

## What differs from the toon twin

- Sizes: every box is within the tolerance the build checks (the larger of 1.6 px and 8 % of the object's size);
  most are within 0.5. The table has each one. Tops the rules or the module use are unchanged: curtain walk 30,
  parapet sill 31.6, merlon tops 36; gate walk 30.5, merlons 37; tower platform 36.5, sill 37.6, merlons 43.5.
- Materials: the same role names, greyer colours (the engine's light is strong and its grade lifts saturation), and
  two new ones: `rope` (ballista skeins and string, the barn's hoist rope, baskets) and `leaf_card_ivy`. `cloth_blue` / `cloth_green` are still the shutters. `window_lit` still has its emission. Thin things
  (`reed*`, `lily`, `petal_white`, `cloth_*`, `splinter`) are double-sided; everything else is single-sided.
- The backs of things the game's camera never sees are plain: the north side of the drums (a third of the way
  round), north roof slopes (courses, not single slates), north walls (one quad).
- `wl_timber_*` are two crossed beams with splintered ends (as the toon ones); `wl_block_*` one worn block with a
  tooled margin and the pieces that broke off it.

## The file (`env_wall_glb.quantize`)

After Blender's exporter and `env_util.patch_glb`, normals are rewritten as normalized int8 and vertex colours as
normalized uint8 (`KHR_mesh_quantization`, which three's GLTFLoader reads natively): 32 bytes a vertex become 20,
the file 11.4 MB -> 7.8 MB. Positions stay float32. Colours lose nothing that shows (255 steps over 0.35..1.0).
The check reads boxes from the accessors' min/max, which positions keep.

## The picture (`tools/scenes.mjs --gpu --only level5`, 1280 x 720, a 5-man in the street)

| | draw calls | triangles |
|---|---|---|
| toon look | 182 | 470115 |
| real look, toon scenery (before) | 274 | 1537002 |
| real look, this file (after) | 277 | 1981844 |

After is +3 draw calls and +0.44 M triangles on before (the round's allowance: 150 and 0.8 M). The scene is not
seeded: the party that walks in differs from run to run (12 units in the before run, 9 in the after run), which is
worth about 0.1 M either way. The seeded tour used for the checks (boss alone, at the gate) draws 224 calls and
1.96 M triangles in the real look.

The level's own share is what `api.put` draws: about thirty curtain, tower and gate sections in view with their
shadows, 150 to 180 city houses, fifteen to twenty buildings, reeds along the bank. Heroes, the boss and the grass
are the rest and are not this file's.

## The level module (`js/levels3d/wall.js`), real look only

Everything is behind `REAL`; the toon look draws as before.

- `palette`: `env 1.0, hemiReal 0.62, sunReal 1.08, exposure 0.95`. The wall's south face, the one the camera sees,
  is in its own shade all day (the sun stands north-west): it needs more sky light than Level 1's open meadow.
- `water`: still green-brown town water in place of the toon's blue.
- The ground shader's painted wildflower dabs are left out; `decorate` stands three times the `flowers_n` clumps in
  the fringe instead (78 drifts for 26).
- Each wall section is put with its own instance colour (a shade warmer or cooler, lighter or darker, by section
  number), so the 28 curtains are not one stamp; the hit flash multiplies it as before.
- Each city house, spire and the keep is put with its own instance colour (by its place), so three house models read
  as a town.

## Weak spots

- **The file is 7.8 MB** (the toon twin 2.8 MB). The five wall pieces each exist four times over (stages 0 to 3 are
  whole models, as the contract has them): 77 000 of the 166 000 triangles are the same masonry repeated. A stage
  overlay (cracks, hole and stumps drawn over the stage-0 piece) would bring the file under 4 MB, but it changes
  what the names mean.
- **Every curtain is the same stones.** 28 of the 36 sections are one model; the eye can find the same pale stone
  every 40 px. The module tints each section a shade differently and hangs ivy on half of them; a second and third
  curtain variant would do more, but the toon twin has no names for them.
- **The wall's face is in its own shade** (the sun stands north-west, the camera looks from the south). Its relief
  (stones standing proud, bevelled joints, splayed loops) is read from the baked occlusion and the stones' tones, not
  from light. See "Needs from the engine", 2.
- **Cracks** are dark strips standing 0.44 off the face, stepping down the joints. Seen along the wall from close
  they float; they are a little graphic next to the rest.
- **Ivy** uses the Level 1 bush-leaf tile (small pointed leaves, not ivy's), stands still, and in the wall's shade
  is duller than the bushes in the meadow.
- **The city behind** is three models, 150 to 180 of them in a picture, each tinted by the module. Their windows are
  flat panes; their side walls are plain. From the game's camera they read as a roofscape; a close camera finds them
  simple.
- **Drums are faced only where the game looks**: 230 degrees round the south; the rest is a plain smooth wall. A
  camera north of the wall would show it. The same for north roof slopes (plain courses) and north walls.
- **Banners, the keep's flag and the awnings are rigid.** Lit windows do not glow (see "Needs", 1).
- **Ruins** are boxes with eaten arrises on a flat floor of char; the engine's scorch and flames carry them.
- **Not verified**: low quality tiers, the walk-off and the cow scene in the real look, a breach of every kind
  (the tour shots cover two curtain breaches, damage stages on curtain, tower and gate, ruins, the filled moat).

## Needs from the engine

Nothing is broken without these.

1. **Lit windows.** `world3d.js bakeRecord` folds a material's emission into the vertex colour at 60 %, so
   `window_lit` is a pale yellow pane, in this file as in the toon one. A baked model that kept its emissive
   vertices bright (an `aGlow` attribute added to the fragment's emission, or those vertices drawn unlit) would let
   the town's and the city's windows glow and bloom.
2. **The sun's direction per level.** The palette sets the sun's colour and strength, not where it stands. Level 5's
   subject is a south face seen from the south, and the sun is behind it. A palette key for the sun's offset (say
   `sunFrom: [x, y, z]`, read where `SUN_OFF` is used) would let this level have a low sun from the south-west
   raking along the wall, and its stones would be lit instead of only occluded. The module compensates with
   `env 1.0, hemiReal 0.62`.
3. **The moat.** world3d draws the water as the toon sheet (flat colour cells, white dashes). The module can only
   give it colours (done: green-brown in the real look). It wants the real look's own water: the sky and the wall
   reflected, a soft edge at the bank, no cell pattern.
4. **Shadows per instance.** `api.put(name, t, { shadow })` decides for the whole batch at its first put. The far
   rows of the city (rows 5 to 11, some 80 houses) could go without shadows if the flag were per instance or if a
   name could have two batches; that is about 60 000 triangles a frame.
5. **`KHR_mesh_quantization`.** This file stores normals as int8 and colours as uint8 (see "The file"). three r187
   reads it; `bakeRecord` reads attributes through `fromBufferAttribute` / `getX`, which denormalize. A tool that
   reads raw `.array` values off this file's normals or colours would get integers.
6. **Ground.** `wall.js` leaves the painted flower dabs out in the real look. The puddles and the straw are still
   painted ellipses on the yard; they read as flat marks next to the modelled props.

## How it was checked

- The build's own check (`env_wall.py -- out`): all ninety toon names present, every box within tolerance: CHECK OK.
- Blender previews of every sheet from the game's 52 degrees and from low in front.
- `tools/scenes.mjs --look real --gpu --port 3303 --only level5`: `"errors": []`.
- A seeded tour (`--run`, `Math.random` replaced and `B.newRun()` before the jump, map key 609059267): start, old
  bridge, yard, gate, close on the gate, the wall, a cottage, a house, a barn, a watchtower, a stall, the city;
  damage stages 1 to 3 on curtains, a banner tower and the gate; two adjacent curtains breached with their stubs;
  a cottage, a barn, a stall and a cart knocked down; a causeway of filled cells. Real look: no errors, pictures
  looked at.
- The toon look, same tour, with the original `wall.js` and with the edited one: the same map, the same picture
  (the pixel differences between them are no larger than between two runs of the same code: water, clouds and
  wind run on the clock).
- `tools/check.mjs --url ".../?look=real" --level 5 --frames 900`: exit 0 (no page or console error, nothing in
  `g` never drawn).

## Objects

Footprint is the rules' collider (unchanged); size is the mesh's own box (x along the wall, y depth, z = its top).

| object | footprint | size x * y * z | tris | toon tris | materials | what it is |
|---|---|---|---|---|---|---|
| `wl_curtain` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.0 | 3068 | 468 | crack stone_dark stone stone_light moss | curtain |
| `wl_curtain__stage1` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.0 | 3130 | 484 | crack stone_dark stone stone_light moss | curtain |
| `wl_curtain__stage2` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.0 | 3242 | 501 | crack stone_dark stone stone_light moss | curtain |
| `wl_curtain__stage3` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.0 | 3842 | 605 | crack stone_dark stone stone_light moss | curtain |
| `wl_curtain__stage4` | 40 x 42 | 42 x 20 x 7.5 | 2118 | 286 | stone_dark stone stone_light | breached curtain: low rubble the boss walks over |
| `wl_curtain_postern` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.0 | 3524 | 645 | crack stone_dark stone stone_light brick moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage1` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.0 | 3580 | 663 | crack stone_dark stone stone_light brick moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage2` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.0 | 3700 | 681 | crack stone_dark stone stone_light brick moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage3` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.0 | 4302 | 796 | crack stone_dark stone stone_light brick moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage4` | 40 x 42 | 41 x 20 x 8.4 | 2118 | 286 | stone_dark stone stone_light | breached postern section |
| `wl_tower` | 24 x 42 | 29 x 29 x 43.5 | 4414 | 1144 | crack stone_dark stone stone_light moss | drum tower |
| `wl_tower__stage1` | 24 x 42 | 29 x 29 x 43.5 | 4458 | 1161 | crack stone_dark stone stone_light moss | drum tower |
| `wl_tower__stage2` | 24 x 42 | 29 x 29 x 43.5 | 4554 | 1178 | crack stone_dark stone stone_light moss | drum tower |
| `wl_tower__stage3` | 24 x 42 | 29 x 29 x 43.5 | 5122 | 1208 | crack stone_dark stone stone_light moss | drum tower |
| `wl_tower__stage4` | 24 x 42 | 25 x 21 x 6.5 | 2300 | 326 | stone_dark stone stone_light | breached tower: rubble and two lumps of the drum |
| `wl_tower_banner` | 22 x 42 | 27 x 27 x 43.5 | 4332 | 1096 | crack stone_dark stone stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage1` | 22 x 42 | 27 x 27 x 43.5 | 4382 | 1114 | crack stone_dark stone stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage2` | 22 x 42 | 27 x 27 x 43.5 | 4416 | 1131 | crack stone_dark stone stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage3` | 22 x 42 | 27 x 27 x 43.5 | 4882 | 1197 | crack stone_dark stone stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage4` | 22 x 42 | 23 x 21 x 7.9 | 2310 | 326 | stone_dark stone stone_light | breached gate tower |
| `wl_gate` | 26 x 42 | 26 x 21 x 37.0 | 3451 | 869 | crack stone_dark stone stone_light wood_light wood metal_dark cloth_red gold moss | gatehouse, raised drawbridge in the arch |
| `wl_gate__stage1` | 26 x 42 | 26 x 21 x 37.0 | 3484 | 892 | crack stone_dark stone stone_light wood_light wood metal_dark cloth_red gold moss | gatehouse, raised drawbridge in the arch |
| `wl_gate__stage2` | 26 x 42 | 26 x 21 x 37.0 | 3654 | 934 | crack stone_dark stone stone_light metal_dark wood_light wood splinter cloth_red gold moss | gatehouse, raised drawbridge in the arch; portcullis shows through the broken boards |
| `wl_gate__stage3` | 26 x 42 | 26 x 21 x 37.0 | 3704 | 955 | crack stone_dark stone stone_light metal_dark wood_light wood splinter cloth_red gold moss | gatehouse, raised drawbridge in the arch; portcullis shows through the broken boards |
| `wl_gate__stage4` | 26 x 42 | 28 x 20 x 7.1 | 2286 | 382 | stone_dark stone stone_light wood metal_dark wood_light wood_dark | breached gate: rubble, drawbridge planks, bent portcullis |
| `wall_ivy_1` | 7 wide, 15 tall | 8 x 2 x 15.1 | 686 | 160 | wood_light leaf_card_ivy | ivy for a standing curtain face (optional; hide it when the section is breached) |
| `wall_ivy_2` | 12 wide, 9 tall | 11 x 2 x 8.8 | 488 | 120 | wood_light leaf_card_ivy | ivy for a standing curtain face (optional; hide it when the section is breached) |
| `wall_stub_l` | 5 x 14, up to 28 tall | 6 x 16 x 28.8 | 2044 | 169 | stone stone_dark stone_light crack moss | broken wall end at the west side of a breach (omit when s.openL) |
| `wall_stub_r` | 5 x 14, up to 28 tall | 7 x 16 x 30.2 | 2270 | 169 | stone stone_light stone_dark crack moss | broken wall end at the east side of a breach (omit when s.openR) |
| `wl_cottage_1` | 18 x 12 | 21 x 16 x 16.6 | 2249 | 652 | plaster stone_light stone stone_dark crack wood_dark window_lit window_dark wood metal_dark cloth_blue thatch thatch_dark | thatched half-timbered cottage |
| `wl_cottage_2` | 18 x 12 | 21 x 15 x 18.8 | 2746 | 676 | plaster stone stone_dark stone_light crack wood_dark window_dark metal_dark window_lit cloth_green thatch thatch_dark roof_tile wood_light wood | thatched half-timbered cottage |
| `wl_cottage_3` | 18 x 12 | 21 x 15 x 16.6 | 2257 | 652 | plaster stone stone_dark crack stone_light wood_dark window_dark metal_dark window_lit cloth_blue thatch thatch_dark wood | thatched half-timbered cottage |
| `wl_cottage_4` | 18 x 12 | 21 x 15 x 18.8 | 2746 | 676 | plaster stone stone_dark crack stone_light wood_dark window_dark wood metal_dark window_lit cloth_green thatch thatch_dark roof_tile wood_light | thatched half-timbered cottage |
| `wl_cottage_1__down` | 18 x 12 | 19 x 14 x 2.5 | 1287 | 320 | char ash wood_dark stone stone_dark thatch_dark | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_2__down` | 18 x 12 | 19 x 14 x 2.4 | 1187 | 308 | char ash wood_dark stone stone_dark thatch_dark | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_3__down` | 18 x 12 | 19 x 14 x 2.3 | 1303 | 308 | char ash wood_dark stone_dark stone thatch_dark | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_4__down` | 18 x 12 | 19 x 14 x 2.4 | 1235 | 272 | char ash wood_dark stone stone_dark thatch_dark | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_house_1` | 20 x 14 | 23 x 17 x 23.0 | 3582 | 780 | window_lit crack wood_dark stone_light cloth_green metal_dark stone_dark stone roof_slate roof_tile | stone house, slate roof, chimney |
| `wl_house_2` | 20 x 14 | 23 x 18 x 23.0 | 3671 | 780 | window_lit crack wood_dark stone_light cloth_blue metal_dark stone stone_dark window_dark roof_slate roof_tile wood | stone house, slate roof, chimney |
| `wl_house_3` | 20 x 14 | 23 x 17 x 23.0 | 3498 | 780 | window_lit crack wood_dark stone_light cloth_green metal_dark stone stone_dark window_dark roof_slate roof_tile | stone house, slate roof, chimney |
| `wl_house_4` | 20 x 14 | 23 x 18 x 23.0 | 3617 | 780 | window_dark crack wood_dark stone_light cloth_blue metal_dark stone stone_dark window_lit wood roof_slate roof_tile | stone house, slate roof, chimney |
| `wl_barn_1` | 28 x 16 | 32 x 21 x 21.6 | 1983 | 736 | crack wood wood_light wood_dark stone stone_light stone_dark metal_dark roof_shingle thatch rope window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_2` | 28 x 16 | 32 x 21 x 21.6 | 1852 | 736 | crack wood wood_dark wood_light stone_dark stone stone_light metal_dark roof_shingle thatch rope window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_3` | 28 x 16 | 32 x 21 x 21.6 | 1985 | 736 | crack wood wood_light wood_dark stone_dark stone stone_light metal_dark roof_shingle thatch rope window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_4` | 28 x 16 | 32 x 21 x 21.6 | 1850 | 736 | crack wood wood_dark wood_light stone stone_dark stone_light metal_dark roof_shingle thatch rope window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_1__down` | 28 x 16 | 29 x 18 x 1.7 | 1177 | 304 | char ash wood_dark stone stone_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_2__down` | 28 x 16 | 29 x 18 x 1.6 | 1123 | 328 | char ash wood_dark stone roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_3__down` | 28 x 16 | 29 x 18 x 1.9 | 1317 | 364 | char ash wood_dark stone stone_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_4__down` | 28 x 16 | 29 x 17 x 2.0 | 1093 | 328 | char ash wood_dark stone_dark stone roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_watch_1` | circle r 7 | 18 x 18 x 30.8 | 2082 | 512 | window_lit crack stone_light window_dark stone_dark stone wood wood_dark metal_dark roof_shingle gold | round watchtower, shingle cone roof |
| `wl_watch_2` | circle r 7 | 18 x 18 x 30.8 | 2086 | 532 | window_lit crack stone_light window_dark stone stone_dark wood_dark wood metal_dark roof_slate gold | round watchtower, slate cone roof |
| `wl_watch_3` | circle r 7 | 18 x 18 x 30.8 | 2122 | 544 | window_lit crack stone_light window_dark stone stone_dark wood_dark wood metal_dark roof_shingle gold | round watchtower, shingle cone roof |
| `wl_watch_4` | circle r 7 | 18 x 18 x 30.8 | 2090 | 512 | window_lit crack stone_light window_dark stone stone_dark wood_dark metal_dark roof_slate gold | round watchtower, slate cone roof |
| `wl_cart_1` | circle r 4 | 11 x 7 x 5.4 | 894 | 252 | wood wood_dark wood_light metal_dark stone stone_light | hand cart, load of cut stone |
| `wl_cart_2` | circle r 4 | 11 x 7 x 5.8 | 812 | 244 | wood wood_light wood_dark metal_dark thatch | hand cart, load of hay |
| `wl_cart_1__down` | circle r 4 | 8 x 8 x 1.8 | 719 | 164 | char ash wood_dark metal_dark wood_light wood stone stone_light | smashed cart: a wheel, planks, the spilled load |
| `wl_cart_2__down` | circle r 4 | 8 x 7 x 1.8 | 619 | 148 | char ash wood_dark metal_dark wood_light wood thatch | smashed cart: a wheel, planks, the spilled load |
| `wl_stall_1` | 12 x 8 | 13 x 9 x 9.4 | 976 | 260 | wood_dark crack wood wood_light cloth_cream rope goods_orange goods_green goods_red cloth_red | market stall, red-and-cream awning |
| `wl_stall_2` | 12 x 8 | 13 x 9 x 9.4 | 978 | 260 | wood_dark crack wood wood_light cloth_cream rope goods_green goods_red goods_orange cloth_blue | market stall, blue-and-cream awning |
| `wl_stall_3` | 12 x 8 | 13 x 9 x 9.4 | 978 | 260 | wood_dark crack wood wood_light cloth_cream rope goods_red goods_orange goods_green cloth_green | market stall, green-and-cream awning |
| `wl_stall_1__down` | 12 x 8 | 11 x 8 x 1.3 | 387 | 184 | char ash wood wood_dark wood_light cloth_red cloth_cream goods_orange goods_green goods_red rope | flattened stall: the awning in a heap, spilled goods |
| `wl_stall_2__down` | 12 x 8 | 11 x 10 x 1.3 | 387 | 184 | char ash wood wood_dark wood_light cloth_blue cloth_cream goods_green goods_red goods_orange rope | flattened stall: the awning in a heap, spilled goods |
| `wl_stall_3__down` | 12 x 8 | 12 x 8 x 1.3 | 387 | 184 | char ash wood wood_dark wood_light cloth_green cloth_cream goods_red goods_orange goods_green rope | flattened stall: the awning in a heap, spilled goods |
| `wl_stones_1` | circle r 3 | 6 x 6 x 3.5 | 288 | 80 | stone stone_light stone_dark | heap of four broken stones |
| `wl_stones_2` | circle r 3 | 6 x 5 x 3.4 | 288 | 80 | stone stone_light stone_dark | heap of four broken stones |
| `wl_stones_3` | circle r 3 | 6 x 6 x 3.2 | 300 | 92 | stone stone_light stone_dark wood | heap of four broken stones and a stick |
| `wl_timber_1` | circle r 3 | 8 x 7 x 2.9 | 45 | 50 | wood wood_light splinter wood_dark | two crossed beams and a splinter |
| `wl_timber_2` | circle r 3 | 7 x 8 x 3.0 | 45 | 50 | wood wood_light splinter wood_dark | two crossed beams and a splinter |
| `wl_timber_3` | circle r 3 | 6 x 9 x 3.0 | 45 | 50 | wood wood_light splinter wood_dark | two crossed beams and a splinter |
| `wl_block_1` | circle r 3.5 | 7 x 7 x 4.4 | 244 | 26 | stone stone_dark stone_light | one cut ashlar block |
| `wl_block_2` | circle r 3.5 | 8 x 7 x 4.5 | 304 | 38 | stone stone_dark stone_light | one cut ashlar block |
| `wl_block_3` | circle r 3.5 | 8 x 7 x 4.5 | 244 | 26 | stone stone_dark stone_light | one cut ashlar block |
| `moat_fill_1` | 6 x 6 (one water cell) | 6 x 6 x 2.2 | 388 | 84 | stone_dark stone wood stone_light wood_dark | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_2` | 6 x 6 (one water cell) | 7 x 6 x 2.1 | 388 | 84 | stone_dark wood stone_light wood_dark stone | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_3` | 6 x 6 (one water cell) | 6 x 6 x 2.1 | 388 | 84 | stone_dark wood stone_light wood_dark stone | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_4` | 6 x 6 (one water cell) | 6 x 6 x 2.1 | 388 | 84 | stone_dark stone_light wood_dark stone wood | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `bridge_pile_1` | 2 across | 3 x 3 x 5.3 | 153 | 72 | wood_dark wood metal_dark moss | old bridge pile, 5.2 tall (3 more under the water line) |
| `bridge_pile_2` | 2 across | 3 x 3 x 4.4 | 138 | 84 | wood_dark wood wood_light splinter moss | old bridge pile, 3.6 tall (3 more under the water line) |
| `reeds_1` | ~2.5 across | 3 x 4 x 6.0 | 90 | 60 | reed | reeds plain, 4-6 tall (double-sided blades) |
| `reeds_2` | ~2.5 across | 3 x 4 x 5.6 | 212 | 128 | reed reed_head | reeds with brown heads, 4-6 tall (double-sided blades) |
| `lily_pad` | 3.2 x 2.5 | 3 x 2 x 0.7 | 77 | 29 | lily petal_white goods_orange | lily pad with a white bud, lies on the water |
| `drawbridge_landing` | 31 x 13 | 31 x 13 x 1.0 | 272 | 132 | stone_dark stone_light stone crack | cut-stone slab where the drawbridge lands, 0.85 tall; place at world (861, 77) |
| `chain_post` | 2 x 2 | 3 x 3 x 5.2 | 180 | 48 | stone metal_dark | drawbridge chain post, 5.2 tall; two of them at world (847, 72) and (874, 72) |
| `ballista` | 13.5 long x 11.5 wide | 14 x 12 x 3.8 | 508 | 222 | wood_dark metal_dark wood wood_light rope | tower ballista, 3.7 tall, loaded; faces +X, origin at the pivot: aim it with rotation.y |
| `ballista_bolt` | 11 long | 11 x 3 x 0.9 | 58 | 40 | wood metal_dark splinter | ballista bolt, iron head, three vanes; centred on its middle, +X = flight direction |
| `city_house_1` | 13 x 11 | 15 x 15 x 30.1 | 803 | 208 | stone plaster wood_dark roof_tile roof_shingle window_lit stone_dark cloth_green window_dark cloth_blue stone_light | backdrop house, 27 tall, tile roof |
| `city_house_2` | 15 x 12 | 16 x 13 x 34.8 | 866 | 130 | stone roof_slate stone_dark window_lit stone_light wood_dark roof_tile | backdrop house, 32 tall, slate roof |
| `city_house_3` | 12 x 12 | 15 x 15 x 27.1 | 609 | 208 | plaster thatch_dark wood_dark stone_dark window_dark cloth_green window_lit cloth_blue stone stone_light roof_tile | backdrop house, 24 tall, thatch roof |
| `city_spire` | 10 x 10 | 11 x 11 x 59.2 | 1358 | 96 | stone stone_light stone_dark window_lit crack wood_dark roof_slate gold | backdrop church spire, 59 tall, slate, gold tip, one lit window |
| `city_keep` | 32 x 22 | 44 x 28 x 67.0 | 4102 | 344 | stone stone_light stone_dark crack roof_slate window_lit window_dark wood_dark cloth_red | backdrop castle keep, 54 to the merlons, turrets to 67, flag to 63; stands behind the gate (world x 860) |

## Materials

| material | colour | surface |
|---|---|---|
| `crack` | #2c2722 | stone |
| `stone_dark` | #948a78 | stone |
| `stone` | #bcae93 | stone |
| `stone_light` | #cfc3a8 | stone |
| `moss` | #667a3c | leaf |
| `brick` | #99705c | stone |
| `cloth_red` | #8e3a30 | cloth |
| `gold` | #c3a24f | gold |
| `metal_dark` | #4d4d52 | metal |
| `wood_light` | #a69274 | wood |
| `wood` | #86694e | wood |
| `splinter` | #c9b792 | wood |
| `wood_dark` | #5e4838 | wood |
| `leaf_card_ivy` | the leaf atlas | leaf |
| `plaster` | #d4c9b0 | plaster |
| `window_lit` | #f0c56f, emissive #ffc860 x 1.2 | glow |
| `window_dark` | #2b333f | gloss |
| `cloth_blue` | #4a5e72 | cloth |
| `thatch` | #a59775 | thatch |
| `thatch_dark` | #82755c | thatch |
| `cloth_green` | #5a6c4a | cloth |
| `roof_tile` | #8f5c48 | roof |
| `char` | #27211b | stone |
| `ash` | #7b7369 | stone |
| `roof_slate` | #64615e | stone |
| `roof_shingle` | #7f6c5a | roof |
| `rope` | #9c8a64 | thatch |
| `cloth_cream` | #d3c9b1 | cloth |
| `goods_orange` | #b98242 | leaf |
| `goods_green` | #899b4e | leaf |
| `goods_red` | #9f4c3c | leaf |
| `reed` | #73884a | thatch |
| `reed_head` | #5b4327 | thatch |
| `lily` | #527c44 | leaf |
| `petal_white` | #e6e1d4 | leaf |

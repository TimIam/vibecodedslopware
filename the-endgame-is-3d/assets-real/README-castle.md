# Level 7, THE CASTLE, real look: `env_castle.glb`

The stylized-realism twin of `assets/env_castle.glb` (docs/SPEC-REAL.md, "Round 2"). Built by
`blender-real/env_castle.py`; this file is written by `blender-real/env_castle_readme.py` on every build (edit the text
there). All procedural and seeded: a rebuild gives the same file. Never hand-edit the GLB.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py                    # build, check against the toon twin, install, this README (3 s)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py -- out <file.glb>  # the same, somewhere else, no README
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py -- sheet <png> castle_tower_,castle_gate [cols] [pitch]
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_castle.py -- stage <png> [cam_y] [damaged] [pitch] [dist]
node the-endgame-is-3d/tools/manifest.mjs                                                                      # after the first build
```

`sheet` lays out every object whose name starts with one of the prefixes, a 7.5-tall figure by each. `stage` puts the
whole castle together the way `js/levels3d/castle.js` does in this look (`damaged`: walls, keep blocks, two towers
and six drum wedges knocked out). A build prints a line that starts `LIGHTS`: where every torch and lit window is.
**If it changed, paste it into `js/levels3d/castle.js` between the two `/*LIGHTS*/` marks** (the module puts its
glow points there).

| module | what is in it |
|---|---|
| `env_castle.py` | the object list, export, the check against the toon file, previews |
| `env_castle_kit.py` | the mesh builder, materials, `Wall` (bonded ashlar on any surface, with sockets, cracks, openings), broken stone, moss |
| `env_castle_blocks.py` | block faces, caps, battlements, torn sides and their rooms, whole blocks, the gate, arrow loops and lancets |
| `env_castle_towers.py` | round towers (shaft, flat top, cone roof), plinth, drum wedges, debris, mound, stump, fallen towers |
| `env_castle_dress.py` | rubble, ruins, moat fill, drawbridge, kerb, side wall, keep steps and door, banner, ballista |
| `env_castle_readme.py` | this text |

## What it is

A fortress of pale dressed limestone in late-afternoon light, not an interior: the curtain wall and the keep (220
blocks of 10 x 10), ten round towers, the gatehouse, the keep tower on its drum, and everything they turn into when
the boss brings them down. Every object of the toon file is here **under the same name, with the same origin,
heights and footprint** (the numbers are `blender/env_castle.py`'s: the rules shoot from them); `env_castle.py` checks
names and boxes against the toon GLB on every build. `assets/README-castle.md` still describes how the parts go
together; what is said there about "loose quads" does not apply to this file.

How the masonry is made (no textures): every stone is its own block, eight vertices: a face a little proud of the
wall, and four bevels back to the joint, dark at the root. Stones are laid in courses with broken joints; a block's
odd courses end in *half* a stone at each edge whose other half is drawn by the next block (same size, colour and
depth from one table per kind of wall), so a run of blocks shows no seam every 10 px. The engine's `stone` surface
puts the grain and the mottle on top. Damage is built, not painted: a knocked-out stone is a socket with reveals, a
crack runs down the joints (and splits a stone where it must), a breach is a hole through to a room with a torch
burning in it. Stage 2 of anything is its stage 1 and more (the same stones out, the same crack, the hole wider).

Vertex colours (`COLOR_0`, stored as bytes): each stone's own tint, damp and a green cast at a wall's foot, rain
streaks from the top, soot-dark joints and reveals, wear on steps and deck; in rooms the light of their torch, baked
(`interior` is white, its colour is all in the vertices).

## Materials

| material | colour | surface family | used for |
|---|---|---|---|
| `stone` | #c9bda5 | stone | all masonry, paving, rubble, the dark body inside a block |
| `grit` | #93866e | stone | ruin beds, mounds |
| `roof_slate` | #5c636e | stone | corner towers' cones |
| `roof_lead` | #84898d | roof | keep and plinth roofs, cone caps |
| `roof_tile` | #ad5e40 | roof | the keep tower's cone |
| `wood` | #806a52 | wood | doors, drawbridge, joists, ballista, banner poles |
| `metal` | #63676d | metal | portcullis, straps, studs, chains, brackets, cressets |
| `gold` | #d8b04e | gold | finials, crowns |
| `cloth_red` | #9a2a21 | cloth | banners |
| `moss` | #6b8a3c | leaf | cushions at wall feet |
| `interior` | white | plaster | rooms seen through breaches (vertex colours only: do not tint) |
| `hole` | #26201c | ground (matte) | the dark of loops, doorways and opened joints: **not in the toon file** |
| `window_lit` | #ecc27a, emits #ffc860 | glow | leaded glass, lit loops |
| `torch_glow` | #ff9a3a, emits #ff9a2a | glow | flames |

All single-sided (`doubleSided: false`), wound outwards. No UVs, no images.

## What differs from the toon twin

- **A block is built from parts in this look.** `castle.js` (real look only) draws `castle_<wall|keep>_cap_<1|2><st>`
  (the walk or the lead roof, and a dark body that casts the shadow) and, on every side that is an edge,
  `castle_<wall|keep>_face_<1..4><st>` turned to that side, with the same battlements and torn sides as the toon set.
  Sides that stand against another block get nothing: in the start view 124 block sides are drawn where the toon way
  draws 372. The
  south side's face is the toon block's variant (`seed % 4`: wall 3 has the arrow loop, wall 1 the mossy foot, keep 2
  the lit window, keep 4 a loop); the other sides take `((seed >> 2) + side) % 4`.
- `castle_<wall|keep>_<1..4><st>` (the whole blocks) are still in the file for anything that places blocks the toon
  way, but with the cheap masonry (one quad a stone): the module does not use them in this look.
- `castle_<wall|keep>_broken_<n>` covers its whole side (nothing is drawn behind it) and reaches 2.4 px out, not 1.5.
- One more real-only object: `castle_base_core`, the heart of the drum, drawn with the plinth once a wedge is cut
  (in the toon look the keep tower floats over the gap).
- The gate towers' lit loops are either side of the banner (the toon one is behind it).
- Battlements stand 0.42 px out on a row of corbels; tower feet are battered by 0.8 px; the keep door's torches and
  the gate's cressets stand 1 to 1.5 px proud. Debris, rubble, ruins and heaps are other seeded piles than the toon
  ones (same places and sizes). `env_castle.py` prints every box that is more than 2.6 px off the toon one: only
  four of the `castle_base_debris_<k>` piles are.
- Towers have full masonry on the 235 degrees the game camera can see and plain coursed stone round the back.

## The level module (`js/levels3d/castle.js`), real look only

Every change is behind `REAL`; the toon picture and everything the rules read are as they were (see "Checked").

- **Light.** The palette's sun is more golden (`#ffd6a0`), `sunReal 1.3`, `hemiReal 0.38`, `env 0.6`, `exposure 0.93`:
  the same hour, later in its light, so the walls' shade is deep enough for fire to show.
- **Torches and windows.** The engine bakes a prop's emission into its colour (they do not glow), so the module adds
  glow points where the models' lights are (`LIGHTS`, by model name, turned with the part): a guttering halo and a
  bright heart on each torch (the gate's two cressets, the keep door's two, one in every breach, torn room and cut
  drum wedge), a steady warm haze on lit glass (keep windows, the gate towers' and the keep tower's loops, the
  plinth's lancets). The gate's cressets go out when the gate burns.
- **Blocks from parts** (above); the battlements cast shadows on the walks in this look.
- **The banner stirs**: the whole cloth swings a few degrees about its pole (a prop batch cannot sway its vertices).
- **Ground**: the meadow's painted flower dabs become specks, as on Level 1. Flagstones, cobbles, the moat's banks
  are the toon shader's.

## Cost

Measured with the level alone (no heroes, no critters, the camera at four places: start, yard, north of the keep, the
west wall), real look, 1280 x 720, GPU; "before" is the same page given the toon `env_castle.glb` and the old module:

| view | before: calls / triangles | after: calls / triangles | added |
|---|---|---|---|
| start (boss at 160, 420) | 256 / 1 671 k | 258 / 1 842 k | +2 / +171 k |
| yard (160, 250) | 262 / 1 717 k | 262 / 1 963 k | 0 / +247 k |
| north (160, 60) | 244 / 1 651 k | 246 / 1 813 k | +2 / +162 k |
| west (60, 200) | 267 / 1 769 k | 267 / 2 011 k | 0 / +242 k |

With walls breached, a tower down and the gate burning: +160 k to +245 k, no more calls. `tools/scenes.mjs --look real
--gpu --only level7` (the garrison in the picture, 173 heroes): 781 calls, 3.45 M triangles, `"errors": []`
(the same scene with the toon scenery at the start of the round: 542 calls and 3.05 M with 169 heroes, before
the other real models of this round landed; the numbers in the table are the fair ones).

Where the castle's own triangles go at the start view (shadow pass counted, about 215 k of the 1 842 k; the rest is
the wood, the grass and the yard's city set):

| what | instances | triangles drawn |
|---|---|---|
| wall faces (no shadow) | 104 | 35 k |
| wall battlements | 104 | 33 k |
| wall caps | 84 | 28 k |
| keep faces, battlements, caps | 20 / 20 / 40 | 19 k |
| towers (2 cone, 2 flat, 2 banner, the keep tower) | 7 | 46 k |
| the keep tower's base | 1 | 11 k |
| the gate | 1 | 5 k |
| side walls (static, 6 lengths, 4 of them past the map) | 6 | 30 k |
| kerbs, drawbridge, banners, ballistas, door, steps | | 8 k |

The file is 5.9 MB (toon: 2.0 MB): 157 objects, most of them three times (stages), each stone eight vertices.

## Weak spots

- Flames are small spindles and the glow points are plain sprites: in full sun a torch is an orange disc, not light.
  Nothing the torches "light" is lit by them, except the rooms' baked colours.
- Round the back (the north 125 degrees) towers are plain coursed stone without joints; the gate's east and west
  sides are the cheap masonry (seen only if the wall beside the standing gate has fallen).
- Fallen towers are slabs of wall lying course on course on a rubble bed, with merlons or roof sheets beyond: they
  read as wreckage, not as that tower's recognisable roof.
- Rooms in torn sides are reliefs with four looks (table, bed, barrels, hearth), as in the toon set.
- The moat's water, the flagstones and the cobbles are the toon shaders (flat paint in real light).
- Every instance of a part has the same engine mottle (it is in the model's own space): four face variants a kind.
- The stage of a tower or the gate swaps the whole model (as in the toon set).
- The cone roofs have no dormers or ridge detail; the ballista has no crew and does not draw its cord.

## Needs from the engine

Nothing is broken without these.

1. **Emission in prop batches.** `world3d.js bakeRecord` folds a material's emission into its vertex colour (60%)
   and the batch material has none, so `window_lit` and `torch_glow` do not glow or bloom on anything drawn with
   `api.put` or as a prop. A per-vertex emission (the `aSurf` id 16 is already there: emit `diffuse * k` for it)
   would let the glass and flames bloom; the module's glow points could then be halved.
2. **Light from fire.** A cheap warm pool on the ground and walls round a torch (an additive decal, or a few
   unshadowed point lights at the top tier) would make the torches work on what stands near them.
3. **Sway in batches.** A banner drawn with `api.put` cannot use `sway()`; a per-batch vertex hook (or a `sway`
   option, pinned above a height) would let the cloth move instead of the whole banner swinging.
4. **The ground block can only paint colour.** A height or normal out of a level's ground shader would let paving
   joints and cobbles take the light.
5. **Water** in the real look: the moat is the brightest, flattest thing in this picture.
6. **Mottle per instance**: adding the instance's position to the surface noise for batched props would stop every
   copy of a wall face carrying the same blotches.

## Checked

- Blender: sheets of every group and the staged castle, whole and damaged, looked at.
- Names and boxes against the toon GLB (the script): 120 of 120 present; boxes within 2.6 px except the debris piles.
- Engine, real look: `scenes.mjs --look real --gpu --only level7`: `"errors": []`; `check.mjs --level 7 --frames 3000`
  on `?look=real`: exit 0, nothing missing; own staged scenes with `R.debugCam` (gate, wall, corner, keep and door,
  keep tower, drawbridge, tower top, side wall, from the north and the east) and a damage run (wall stages and a
  breach, a tower mid-fall and fallen, the gate burning, the keep torn open, five drum wedges cut, the keep tower
  down, the plinth's stages, an old save's stump, moat fill): no errors, pictures looked at.
- Toon look: the same two runs with the old module and with this one: draw calls and triangles equal to within the
  run-to-run noise (152 / 404 k at the start both times), pictures differ by less than two runs of the same code do
  (mean difference 1.1 to 4.4 of 255 against 1.5 to 3.4).

## Every object in `env_castle.glb`

157 objects, 127526 triangles in all, file 5905 kB. Sizes are the mesh bounds in world px: x east, y **south** (Blender -Y), z up.

| object | what | footprint | bounds x | bounds y (south +) | height z | tris | materials | when |
|---|---|---|---|---|---|---|---|---|
| `castle_wall_cap_1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 168 | stone | real look: the top and the body of a block, seed % 2 = 0, intact |
| `castle_wall_cap_1__stage1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 192 | stone hole | real look: the top and the body of a block, seed % 2 = 0, hp < 67% |
| `castle_wall_cap_1__stage2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 214 | stone wood interior hole | real look: the top and the body of a block, seed % 2 = 0, hp < 34% |
| `castle_wall_cap_2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 168 | stone | real look: the top and the body of a block, seed % 2 = 1, intact |
| `castle_wall_cap_2__stage1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 194 | stone hole | real look: the top and the body of a block, seed % 2 = 1, hp < 67% |
| `castle_wall_cap_2__stage2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 222 | stone wood interior hole | real look: the top and the body of a block, seed % 2 = 1, hp < 34% |
| `castle_wall_face_1` | block part | 10 wide, on the south face | -5.1..5.0 | 4.6..6.2 | 0.0..14.0 | 380 | stone moss | real look: one side of a block, variant 0, intact |
| `castle_wall_face_1__stage1` | block part | 10 wide, on the south face | -5.1..5.0 | 3.5..6.2 | 0.0..14.0 | 458 | torch_glow interior stone hole moss | real look: one side of a block, variant 0, hp < 67% |
| `castle_wall_face_1__stage2` | block part | 10 wide, on the south face | -5.1..5.0 | 3.5..6.2 | 0.0..14.0 | 488 | torch_glow interior stone hole moss | real look: one side of a block, variant 0, hp < 34% |
| `castle_wall_face_2` | block part | 10 wide, on the south face | -5.0..5.0 | 5.0..5.2 | 0.0..14.0 | 290 | stone | real look: one side of a block, variant 1, intact |
| `castle_wall_face_2__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.3..5.2 | 0.0..14.0 | 370 | torch_glow interior stone hole | real look: one side of a block, variant 1, hp < 67% |
| `castle_wall_face_2__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.3..5.2 | 0.0..14.0 | 348 | torch_glow interior stone hole | real look: one side of a block, variant 1, hp < 34% |
| `castle_wall_face_3` | block part | 10 wide, on the south face | -5.0..5.0 | 4.2..5.2 | 0.0..14.0 | 380 | stone hole | real look: one side of a block, variant 2, intact |
| `castle_wall_face_3__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.3..5.2 | 0.0..14.0 | 448 | stone hole torch_glow interior | real look: one side of a block, variant 2, hp < 67% |
| `castle_wall_face_3__stage2` | block part | 10 wide, on the south face | -5.0..5.1 | 3.3..5.2 | 0.0..14.0 | 486 | stone hole torch_glow interior | real look: one side of a block, variant 2, hp < 34% |
| `castle_wall_face_4` | block part | 10 wide, on the south face | -5.0..5.0 | 5.0..5.2 | 0.0..14.0 | 290 | stone | real look: one side of a block, variant 3, intact |
| `castle_wall_face_4__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.4..5.2 | 0.0..14.0 | 376 | torch_glow interior stone hole | real look: one side of a block, variant 3, hp < 67% |
| `castle_wall_face_4__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.4..5.4 | 0.0..14.0 | 400 | torch_glow interior stone hole | real look: one side of a block, variant 3, hp < 34% |
| `castle_wall_1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 320 | stone | seed % 4 = 0 |
| `castle_wall_1__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 344 | stone hole | seed % 4 = 0, hp < 67% |
| `castle_wall_1__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 366 | stone wood interior hole | seed % 4 = 0, hp < 34% |
| `castle_wall_2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 320 | stone | seed % 4 = 1 |
| `castle_wall_2__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 346 | stone hole | seed % 4 = 1, hp < 67% |
| `castle_wall_2__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 374 | stone wood interior hole | seed % 4 = 1, hp < 34% |
| `castle_wall_3` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 320 | stone | seed % 4 = 2 |
| `castle_wall_3__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 344 | stone hole | seed % 4 = 2, hp < 67% |
| `castle_wall_3__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 366 | stone wood interior hole | seed % 4 = 2, hp < 34% |
| `castle_wall_4` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 320 | stone | seed % 4 = 3 |
| `castle_wall_4__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.1 | 346 | stone hole | seed % 4 = 3, hp < 67% |
| `castle_wall_4__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..14.4 | 374 | stone wood interior hole | seed % 4 = 3, hp < 34% |
| `castle_wall_merlons` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.6..5.5 | 12.2..17.2 | 160 | stone | edge mask 1 |
| `castle_wall_merlons__stage2` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.6..5.5 | 12.2..17.2 | 154 | stone | edge mask 1, block at stage 2 |
| `castle_wall_broken_1` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.9 | -0.9..14.1 | 452 | stone interior torch_glow wood | edge mask 2, room 1 |
| `castle_wall_broken_2` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.6 | -0.9..14.3 | 462 | stone interior torch_glow wood | edge mask 2, room 2 |
| `castle_wall_broken_3` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.8 | -1.0..14.2 | 486 | stone interior torch_glow wood | edge mask 2, room 3 |
| `castle_wall_broken_4` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.7 | -0.8..14.5 | 426 | stone interior torch_glow wood | edge mask 2, room 4 |
| `castle_keep_cap_1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 38 | stone roof_lead | real look: the top and the body of a block, seed % 2 = 0, intact |
| `castle_keep_cap_1__stage1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 38 | stone roof_lead | real look: the top and the body of a block, seed % 2 = 0, hp < 67% |
| `castle_keep_cap_1__stage2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 52 | stone roof_lead interior wood | real look: the top and the body of a block, seed % 2 = 0, hp < 34% |
| `castle_keep_cap_2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 38 | stone roof_lead | real look: the top and the body of a block, seed % 2 = 1, intact |
| `castle_keep_cap_2__stage1` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 38 | stone roof_lead | real look: the top and the body of a block, seed % 2 = 1, hp < 67% |
| `castle_keep_cap_2__stage2` | block part | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 52 | stone roof_lead interior wood | real look: the top and the body of a block, seed % 2 = 1, hp < 34% |
| `castle_keep_face_1` | block part | 10 wide, on the south face | -5.0..5.0 | 5.0..5.2 | 0.0..22.0 | 430 | stone | real look: one side of a block, variant 0, intact |
| `castle_keep_face_1__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.6..5.2 | 0.0..22.0 | 532 | torch_glow interior stone hole | real look: one side of a block, variant 0, hp < 67% |
| `castle_keep_face_1__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.5..5.4 | 0.0..22.0 | 534 | torch_glow interior stone hole | real look: one side of a block, variant 0, hp < 34% |
| `castle_keep_face_2` | block part | 10 wide, on the south face | -5.0..5.0 | 4.3..5.4 | 0.0..22.0 | 529 | stone hole window_lit | real look: one side of a block, variant 1, intact |
| `castle_keep_face_2__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.4..5.4 | 0.0..22.0 | 589 | stone hole window_lit torch_glow interior | real look: one side of a block, variant 1, hp < 67% |
| `castle_keep_face_2__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.4..5.4 | 0.0..22.0 | 563 | stone hole window_lit torch_glow interior | real look: one side of a block, variant 1, hp < 34% |
| `castle_keep_face_3` | block part | 10 wide, on the south face | -5.0..5.0 | 5.0..5.2 | 0.0..22.0 | 430 | stone | real look: one side of a block, variant 2, intact |
| `castle_keep_face_3__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.5..5.2 | 0.0..22.0 | 530 | torch_glow interior stone hole | real look: one side of a block, variant 2, hp < 67% |
| `castle_keep_face_3__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.5..5.5 | 0.0..22.0 | 544 | torch_glow interior stone hole | real look: one side of a block, variant 2, hp < 34% |
| `castle_keep_face_4` | block part | 10 wide, on the south face | -5.0..5.0 | 4.2..5.2 | 0.0..22.0 | 508 | stone hole | real look: one side of a block, variant 3, intact |
| `castle_keep_face_4__stage1` | block part | 10 wide, on the south face | -5.0..5.0 | 3.5..5.2 | 0.0..22.0 | 622 | stone hole torch_glow interior | real look: one side of a block, variant 3, hp < 67% |
| `castle_keep_face_4__stage2` | block part | 10 wide, on the south face | -5.0..5.0 | 3.5..5.4 | 0.0..22.0 | 622 | stone hole torch_glow interior | real look: one side of a block, variant 3, hp < 34% |
| `castle_keep_1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 0 |
| `castle_keep_1__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 0, hp < 67% |
| `castle_keep_1__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 276 | stone roof_lead interior wood | seed % 4 = 0, hp < 34% |
| `castle_keep_2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 1 |
| `castle_keep_2__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 1, hp < 67% |
| `castle_keep_2__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 276 | stone roof_lead interior wood | seed % 4 = 1, hp < 34% |
| `castle_keep_3` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 2 |
| `castle_keep_3__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 2, hp < 67% |
| `castle_keep_3__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 276 | stone roof_lead interior wood | seed % 4 = 2, hp < 34% |
| `castle_keep_4` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 3 |
| `castle_keep_4__stage1` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.3 | 262 | stone roof_lead | seed % 4 = 3, hp < 67% |
| `castle_keep_4__stage2` | block | 10 x 10 | -5.0..5.0 | -5.0..5.0 | 0.0..22.5 | 276 | stone roof_lead interior wood | seed % 4 = 3, hp < 34% |
| `castle_keep_merlons` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.6..5.5 | 20.2..25.2 | 160 | stone | edge mask 1 |
| `castle_keep_merlons__stage2` | block part | 10 x 1.3 strip on the south edge | -5.0..5.0 | 3.6..5.5 | 20.2..25.2 | 150 | stone | edge mask 1, block at stage 2 |
| `castle_keep_broken_1` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.5 | -0.8..22.1 | 690 | stone interior torch_glow wood | edge mask 2, room 1 |
| `castle_keep_broken_2` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.8 | -1.2..22.4 | 732 | stone interior torch_glow wood | edge mask 2, room 2 |
| `castle_keep_broken_3` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.8 | -0.8..22.0 | 704 | stone interior torch_glow wood | edge mask 2, room 3 |
| `castle_keep_broken_4` | block part | 10 wide, on the south face, 2.4 proud | -5.0..5.0 | 2.7..7.9 | -1.0..22.2 | 658 | stone interior torch_glow wood | edge mask 2, room 4 |
| `castle_gate` | gate | 20 x 20 | -10.0..10.0 | -10.5..11.4 | 0.0..17.2 | 2639 | stone wood hole metal torch_glow | intact |
| `castle_gate__stage1` | gate | 20 x 20 | -10.0..10.0 | -10.5..11.4 | 0.0..17.2 | 2725 | stone hole wood metal torch_glow | hp < 67% |
| `castle_gate__stage2` | gate | 20 x 20 | -10.0..10.0 | -10.5..11.4 | 0.0..17.2 | 2705 | stone hole wood metal torch_glow | hp < 34% |
| `castle_tower_flat` | tower | 30 x 30 (dia 29) | -15.3..16.2 | -15.2..15.3 | 0.0..37.2 | 3526 | stone hole moss wood metal | intact |
| `castle_tower_flat__stage1` | tower | 30 x 30 (dia 29) | -15.3..16.2 | -15.2..15.3 | 0.0..37.2 | 3646 | stone hole moss wood metal | hp < 67% |
| `castle_tower_flat__stage2` | tower | 30 x 30 (dia 29) | -15.3..16.2 | -15.2..15.3 | -0.7..37.2 | 3683 | stone hole interior torch_glow moss wood | hp < 34% |
| `castle_tower_flat40` | tower | 40 x 40 (dia 39) | -21.3..20.4 | -20.3..21.1 | 0.0..42.2 | 4834 | stone hole moss wood metal | intact |
| `castle_tower_flat40__stage1` | tower | 40 x 40 (dia 39) | -21.3..20.4 | -20.3..21.1 | 0.0..42.2 | 5002 | stone hole moss wood metal | hp < 67% |
| `castle_tower_flat40__stage2` | tower | 40 x 40 (dia 39) | -20.8..20.4 | -20.3..21.2 | -0.5..42.2 | 5069 | stone hole interior torch_glow moss wood | hp < 34% |
| `castle_tower_cone` | tower | 30 x 30 (dia 29, eave 32) | -16.5..16.2 | -16.2..16.3 | 0.0..56.6 | 3206 | stone hole moss roof_slate roof_lead gold | intact |
| `castle_tower_cone__stage1` | tower | 30 x 30 (dia 29, eave 32) | -16.5..16.2 | -16.2..16.3 | 0.0..56.6 | 3332 | stone hole moss roof_slate roof_lead gold | hp < 67% |
| `castle_tower_cone__stage2` | tower | 30 x 30 (dia 29, eave 32) | -16.2..16.2 | -16.2..16.9 | -0.8..56.6 | 3504 | stone hole interior torch_glow moss roof_slate wood roof_lead gold | hp < 34% |
| `castle_tower_banner` | tower | 30 x 30 (dia 29) | -15.4..16.2 | -15.2..15.4 | 0.0..37.2 | 3512 | stone window_lit hole moss wood metal | intact |
| `castle_tower_banner__stage1` | tower | 30 x 30 (dia 29) | -15.4..16.2 | -15.2..15.4 | 0.0..37.2 | 3664 | stone window_lit hole moss wood metal | hp < 67% |
| `castle_tower_banner__stage2` | tower | 30 x 30 (dia 29) | -15.4..16.2 | -15.2..16.7 | -0.8..37.2 | 3721 | stone window_lit hole interior torch_glow moss wood | hp < 34% |
| `castle_tower_donjon` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..15.7 | 0.0..48.6 | 2328 | stone window_lit hole roof_tile roof_lead gold | intact |
| `castle_tower_donjon__stage1` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..15.7 | 0.0..48.6 | 2384 | stone window_lit hole roof_tile roof_lead gold | hp < 67% |
| `castle_tower_donjon__stage2` | tower | dia 28 on the 40 x 40 cell | -15.7..15.7 | -15.7..16.0 | -0.9..48.6 | 2450 | stone window_lit hole interior torch_glow roof_tile wood roof_lead gold | hp < 34% |
| `castle_fallen_flat` | heap | strip along +X from 6 to 51, 16 wide | 6.0..51.8 | -8.1..8.6 | -1.2..3.9 | 1536 | grit stone | after a topple lands |
| `castle_fallen_cone` | heap | strip along +X from 6 to 57, 16 wide | 6.0..57.3 | -8.1..8.1 | -1.0..3.8 | 1580 | grit stone roof_slate wood gold | after a topple lands |
| `castle_fallen_donjon` | heap | strip along +X from 6 to 69, 16 wide | 6.0..69.3 | -8.5..8.5 | -0.8..3.9 | 2014 | grit stone roof_tile wood gold | after a topple lands |
| `castle_banner` | dressing | 8.5 wide, on a 30 px tower | -5.9..5.9 | 13.9..16.6 | 10.2..29.7 | 429 | wood gold metal cloth_red | towers with p.banner |
| `castle_base_plinth` | base part | 40 x 40 | -20.3..20.3 | -20.0..20.4 | 0.0..22.4 | 2508 | stone hole window_lit roof_lead | the plinth under the drum |
| `castle_base_core` | base part | radius 7.4, on the plinth | -7.7..7.6 | -7.7..7.7 | 22.0..34.0 | 72 | stone | real look: the heart of the drum, shown with the plinth once a wedge is cut |
| `castle_base_wedge_0` | base part | radius 19 slice | -0.0..19.2 | -0.2..7.3 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[0] > 0 |
| `castle_base_wedge_1` | base part | radius 19 slice | -0.0..17.7 | -0.0..13.5 | 22.0..37.2 | 225 | stone interior wood | shown while cuts[1] > 0 |
| `castle_base_wedge_2` | base part | radius 19 slice | -0.0..13.5 | -0.0..17.7 | 22.0..37.2 | 225 | stone interior wood torch_glow | shown while cuts[2] > 0 |
| `castle_base_wedge_3` | base part | radius 19 slice | -0.1..7.3 | -0.0..19.2 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[3] > 0 |
| `castle_base_wedge_4` | base part | radius 19 slice | -7.3..0.1 | -0.0..19.2 | 22.0..37.2 | 225 | stone interior wood | shown while cuts[4] > 0 |
| `castle_base_wedge_5` | base part | radius 19 slice | -13.5..0.0 | -0.0..17.7 | 22.0..37.2 | 225 | stone interior wood torch_glow | shown while cuts[5] > 0 |
| `castle_base_wedge_6` | base part | radius 19 slice | -17.7..0.0 | -0.0..13.5 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[6] > 0 |
| `castle_base_wedge_7` | base part | radius 19 slice | -19.1..0.0 | -0.1..7.3 | 22.0..37.2 | 225 | stone interior wood | shown while cuts[7] > 0 |
| `castle_base_wedge_8` | base part | radius 19 slice | -19.2..0.0 | -7.3..0.1 | 22.0..37.2 | 225 | stone interior wood torch_glow | shown while cuts[8] > 0 |
| `castle_base_wedge_9` | base part | radius 19 slice | -17.7..0.0 | -13.5..0.0 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[9] > 0 |
| `castle_base_wedge_10` | base part | radius 19 slice | -13.5..0.0 | -17.7..0.0 | 22.0..37.2 | 225 | stone interior wood | shown while cuts[10] > 0 |
| `castle_base_wedge_11` | base part | radius 19 slice | -7.3..0.2 | -19.1..0.0 | 22.0..37.2 | 225 | stone interior wood torch_glow | shown while cuts[11] > 0 |
| `castle_base_wedge_12` | base part | radius 19 slice | -0.2..7.3 | -19.1..0.0 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[12] > 0 |
| `castle_base_wedge_13` | base part | radius 19 slice | -0.0..13.5 | -17.7..0.0 | 22.0..37.2 | 225 | stone interior wood | shown while cuts[13] > 0 |
| `castle_base_wedge_14` | base part | radius 19 slice | -0.0..17.7 | -13.5..0.0 | 22.0..37.2 | 225 | stone interior wood torch_glow | shown while cuts[14] > 0 |
| `castle_base_wedge_15` | base part | radius 19 slice | -0.0..19.2 | -7.3..0.1 | 22.0..37.2 | 227 | stone interior wood torch_glow | shown while cuts[15] > 0 |
| `castle_base_debris_0` | base part | on the plinth roof | 10.7..20.3 | -0.8..6.5 | 21.3..24.7 | 88 | stone wood | shown once cuts[0] <= 0 |
| `castle_base_debris_1` | base part | on the plinth roof | 7.7..20.4 | 5.5..10.4 | 21.4..24.4 | 76 | stone | shown once cuts[1] <= 0 |
| `castle_base_debris_2` | base part | on the plinth roof | 3.5..12.8 | 9.1..20.9 | 21.2..24.6 | 76 | stone | shown once cuts[2] <= 0 |
| `castle_base_debris_3` | base part | on the plinth roof | 0.4..7.0 | 10.2..20.9 | 21.0..24.8 | 80 | stone wood | shown once cuts[3] <= 0 |
| `castle_base_debris_4` | base part | on the plinth roof | -7.4..1.6 | 9.5..20.6 | 21.3..24.3 | 76 | stone | shown once cuts[4] <= 0 |
| `castle_base_debris_5` | base part | on the plinth roof | -14.7..-5.9 | 7.8..18.1 | 21.2..24.4 | 80 | stone | shown once cuts[5] <= 0 |
| `castle_base_debris_6` | base part | on the plinth roof | -17.9..-7.5 | 6.8..15.8 | 21.0..24.8 | 80 | stone wood | shown once cuts[6] <= 0 |
| `castle_base_debris_7` | base part | on the plinth roof | -20.4..-10.2 | -2.1..8.7 | 21.3..24.6 | 68 | stone | shown once cuts[7] <= 0 |
| `castle_base_debris_8` | base part | on the plinth roof | -20.6..-9.5 | -9.0..-0.0 | 21.0..24.8 | 72 | stone | shown once cuts[8] <= 0 |
| `castle_base_debris_9` | base part | on the plinth roof | -20.4..-8.2 | -14.0..-5.0 | 21.0..24.9 | 76 | stone wood | shown once cuts[9] <= 0 |
| `castle_base_debris_10` | base part | on the plinth roof | -14.1..-5.4 | -18.8..-8.7 | 21.4..24.3 | 80 | stone | shown once cuts[10] <= 0 |
| `castle_base_debris_11` | base part | on the plinth roof | -8.6..0.9 | -20.6..-9.9 | 21.2..24.4 | 76 | stone | shown once cuts[11] <= 0 |
| `castle_base_debris_12` | base part | on the plinth roof | -1.5..9.0 | -20.4..-10.0 | 21.3..24.7 | 84 | stone wood | shown once cuts[12] <= 0 |
| `castle_base_debris_13` | base part | on the plinth roof | 4.4..16.5 | -19.5..-6.9 | 20.9..25.1 | 72 | stone | shown once cuts[13] <= 0 |
| `castle_base_debris_14` | base part | on the plinth roof | 9.7..20.9 | -13.4..-4.6 | 21.2..24.8 | 72 | stone | shown once cuts[14] <= 0 |
| `castle_base_debris_15` | base part | on the plinth roof | 11.0..20.2 | -7.9..0.5 | 21.2..24.6 | 84 | stone wood | shown once cuts[15] <= 0 |
| `castle_base` | base | 40 x 40 | -20.3..20.3 | -20.0..20.4 | 0.0..37.2 | 5564 | stone hole window_lit roof_lead | whole (no wedge cut yet) |
| `castle_plinth` | plinth | 40 x 40 | -20.3..20.3 | -20.0..20.4 | 0.0..30.5 | 2884 | stone hole window_lit roof_lead grit wood | intact |
| `castle_plinth__stage1` | plinth | 40 x 40 | -20.3..20.3 | -20.0..20.4 | 0.0..30.5 | 2966 | stone hole roof_lead grit wood | hp < 67% |
| `castle_plinth__stage2` | plinth | 40 x 40 | -20.3..20.3 | -20.0..20.4 | 0.0..30.5 | 3072 | stone hole roof_lead grit wood | hp < 34% |
| `castle_stump_ring` | base part | ring radius 13 | -13.1..13.1 | -12.7..12.7 | 34.0..39.7 | 152 | stone interior | old saves: on top of the base parts |
| `castle_stump` | base | r 19 (on its 40 x 40 plinth) | -20.3..20.3 | -20.0..20.4 | 0.0..39.7 | 5798 | stone hole roof_lead interior | old saves only |
| `castle_rubble_1` | rubble | r 3 (7 x 5 pile) | -2.1..3.2 | -2.4..2.5 | -0.5..2.6 | 92 | stone | seed % 4 = 0, else |
| `castle_rubble_big_1` | rubble | r 3 (9 x 7 pile) | -4.1..3.2 | -3.5..4.2 | -0.8..3.4 | 122 | stone | seed % 4 = 0, seed % 5 = 0 |
| `castle_rubble_2` | rubble | r 3 (7 x 5 pile) | -3.2..2.0 | -2.7..2.9 | -0.5..2.8 | 92 | stone | seed % 4 = 1, else |
| `castle_rubble_big_2` | rubble | r 3 (9 x 7 pile) | -4.4..4.4 | -3.7..3.5 | -0.6..3.4 | 126 | stone | seed % 4 = 1, seed % 5 = 0 |
| `castle_rubble_3` | rubble | r 3 (7 x 5 pile) | -2.8..3.3 | -1.9..2.2 | -0.5..2.3 | 92 | stone | seed % 4 = 2, else |
| `castle_rubble_big_3` | rubble | r 3 (9 x 7 pile) | -4.3..3.2 | -3.4..3.8 | -0.6..3.2 | 130 | stone | seed % 4 = 2, seed % 5 = 0 |
| `castle_rubble_4` | rubble | r 3 (7 x 5 pile) | -3.0..3.1 | -1.8..2.4 | -0.4..2.7 | 88 | stone | seed % 4 = 3, else |
| `castle_rubble_big_4` | rubble | r 3 (9 x 7 pile) | -3.9..3.6 | -3.0..3.6 | -0.6..3.0 | 130 | stone | seed % 4 = 3, seed % 5 = 0 |
| `castle_ruin_1` | ruin | 14 x 14 (a 10 x 10 block) | -6.6..6.6 | -6.7..6.9 | -0.2..1.5 | 142 | grit stone | seed % 4 = 0 |
| `castle_ruin_2` | ruin | 14 x 14 (a 10 x 10 block) | -6.6..6.7 | -7.0..7.2 | -0.2..1.4 | 146 | grit stone | seed % 4 = 1 |
| `castle_ruin_3` | ruin | 14 x 14 (a 10 x 10 block) | -7.2..6.2 | -6.7..7.3 | -0.1..1.2 | 134 | grit stone | seed % 4 = 2 |
| `castle_ruin_4` | ruin | 14 x 14 (a 10 x 10 block) | -7.4..6.7 | -7.0..7.2 | -0.1..1.4 | 138 | grit stone | seed % 4 = 3 |
| `castle_ruin_big_1` | ruin | 34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40) | -16.1..16.7 | -17.5..16.0 | -0.3..1.7 | 470 | grit stone wood | seed % 2 = 0 |
| `castle_ruin_big_2` | ruin | 34 x 34 (a 30 x 30 tower; scale 1.29 for 40 x 40) | -17.3..16.4 | -16.5..16.8 | -0.3..1.9 | 442 | grit stone wood | seed % 2 = 1 |
| `castle_drawbridge` | ground | 36 x 22 | -18.1..18.1 | -11.0..11.0 | -6.0..1.8 | 762 | wood metal | centre (162, 387); deck top 0.7 |
| `castle_kerb` | ground | 16 x 3 | -8.0..8.0 | -1.5..1.5 | 0.0..1.1 | 42 | stone | tiled along y 375..378 and 396..399 |
| `castle_sidewall` | ground | 5 x 53 | -2.5..3.0 | -26.5..26.7 | 0.0..15.2 | 2514 | stone hole | x 0..5, y 399..452; half a turn for x 315..320 |
| `castle_ballista` | dressing | 9 x 9 | -3.6..6.0 | -4.7..4.7 | 0.0..2.7 | 236 | wood metal | on flat tower tops; faces +X |
| `castle_keep_door` | dressing | 23 wide relief | -11.8..11.8 | -0.0..1.5 | 0.0..17.8 | 576 | stone wood hole metal gold torch_glow cloth_red | at (160, 184) on the keep face |
| `castle_keep_steps` | dressing | 22 x 7.5 | -11.0..11.0 | -0.0..7.6 | 0.0..1.8 | 296 | stone | at (160, 184); the king stands here |
| `castle_moatfill_1` | ground | 6 x 6 water cell | -4.0..3.0 | -3.0..3.5 | -4.0..0.8 | 88 | stone wood grit | g.water value 2 outside the drawbridge |
| `castle_moatfill_2` | ground | 6 x 6 water cell | -3.9..3.3 | -3.5..3.8 | -4.0..0.8 | 88 | stone wood grit | g.water value 2 outside the drawbridge |
| `castle_moatfill_3` | ground | 6 x 6 water cell | -3.7..3.0 | -3.6..3.8 | -4.0..0.9 | 88 | stone wood grit | g.water value 2 outside the drawbridge |

## Lights

Where the torches (1) and lit windows (0) are, per object: x east, y south, height, kind. The same table is in `js/levels3d/castle.js`.

- `castle_base`: (-15.0, 20.2, 12.1, 0), (15.0, 20.2, 12.1, 0)
- `castle_base_plinth`: (-15.0, 20.2, 12.1, 0), (15.0, 20.2, 12.1, 0)
- `castle_base_wedge_0`: (7.7, -0.5, 30.1, 1)
- `castle_base_wedge_11`: (0.5, -7.7, 30.1, 1)
- `castle_base_wedge_12`: (-0.5, -7.7, 30.1, 1)
- `castle_base_wedge_14`: (7.3, -2.5, 30.1, 1)
- `castle_base_wedge_15`: (6.9, -3.4, 30.1, 1)
- `castle_base_wedge_2`: (2.5, 7.3, 30.1, 1)
- `castle_base_wedge_3`: (3.4, 6.9, 30.1, 1)
- `castle_base_wedge_5`: (-5.8, 5.1, 30.1, 1)
- `castle_base_wedge_6`: (-5.1, 5.8, 30.1, 1)
- `castle_base_wedge_8`: (-6.9, -3.4, 30.1, 1)
- `castle_base_wedge_9`: (-7.3, -2.5, 30.1, 1)
- `castle_gate`: (-9.0, 10.9, 8.3, 1), (9.0, 10.9, 8.3, 1)
- `castle_gate__stage1`: (-9.0, 10.9, 8.3, 1), (9.0, 10.9, 8.3, 1)
- `castle_gate__stage2`: (-9.0, 10.9, 8.3, 1), (9.0, 10.9, 8.3, 1)
- `castle_keep_broken_1`: (2.2, 3.2, 5.1, 1), (-2.2, 3.2, 15.7, 1)
- `castle_keep_broken_2`: (-2.2, 3.2, 5.2, 1), (2.3, 3.2, 15.0, 1)
- `castle_keep_broken_3`: (2.3, 3.2, 4.5, 1), (0.0, 3.2, 12.3, 1)
- `castle_keep_broken_4`: (0.0, 3.2, 1.8, 1), (2.2, 3.2, 15.6, 1)
- `castle_keep_door`: (-6.8, 1.0, 8.3, 1), (6.8, 1.0, 8.3, 1)
- `castle_keep_face_1__stage1`: (-1.4, 4.0, 9.8, 1)
- `castle_keep_face_1__stage2`: (-1.4, 4.0, 9.8, 1)
- `castle_keep_face_2`: (0.0, 5.3, 13.6, 0)
- `castle_keep_face_2__stage1`: (0.0, 5.3, 13.6, 0), (-0.6, 4.0, 6.2, 1)
- `castle_keep_face_2__stage2`: (0.0, 5.3, 13.6, 0), (-0.6, 4.0, 6.2, 1)
- `castle_keep_face_3__stage1`: (1.1, 4.0, 7.9, 1)
- `castle_keep_face_3__stage2`: (1.1, 4.0, 7.9, 1)
- `castle_keep_face_4__stage1`: (1.0, 4.0, 6.5, 1)
- `castle_keep_face_4__stage2`: (1.0, 4.0, 6.5, 1)
- `castle_plinth`: (-15.0, 20.2, 12.1, 0), (15.0, 20.2, 12.1, 0)
- `castle_tower_banner`: (11.7, 8.9, 18.1, 0), (-11.7, 8.9, 18.1, 0)
- `castle_tower_banner__stage1`: (11.7, 8.9, 18.1, 0), (-11.7, 8.9, 18.1, 0)
- `castle_tower_banner__stage2`: (11.7, 8.9, 18.1, 0), (-11.7, 8.9, 18.1, 0), (-6.4, 12.3, 6.0, 1)
- `castle_tower_cone__stage2`: (-6.4, 12.3, 6.0, 1)
- `castle_tower_donjon`: (0.0, 14.2, 7.2, 0), (10.7, 9.4, 7.2, 0), (-10.7, 9.4, 7.2, 0)
- `castle_tower_donjon__stage1`: (0.0, 14.2, 7.2, 0), (10.7, 9.4, 7.2, 0), (-10.7, 9.4, 7.2, 0)
- `castle_tower_donjon__stage2`: (0.0, 14.2, 7.2, 0), (10.7, 9.4, 7.2, 0), (-6.2, 11.9, 6.0, 1)
- `castle_tower_flat40__stage2`: (-9.3, 16.4, 6.0, 1)
- `castle_tower_flat__stage2`: (-6.4, 12.3, 6.0, 1)
- `castle_wall_broken_1`: (2.2, 3.2, 5.1, 1)
- `castle_wall_broken_2`: (-2.2, 3.2, 5.2, 1)
- `castle_wall_broken_3`: (2.3, 3.2, 4.5, 1)
- `castle_wall_broken_4`: (0.0, 3.2, 1.8, 1)
- `castle_wall_face_1__stage1`: (1.2, 4.0, 6.2, 1)
- `castle_wall_face_1__stage2`: (1.2, 4.0, 6.2, 1)
- `castle_wall_face_2__stage1`: (-1.8, 4.0, 7.0, 1)
- `castle_wall_face_2__stage2`: (-1.8, 4.0, 7.0, 1)
- `castle_wall_face_3__stage1`: (2.2, 4.0, 6.4, 1)
- `castle_wall_face_3__stage2`: (2.2, 4.0, 6.4, 1)
- `castle_wall_face_4__stage1`: (-0.6, 4.0, 5.7, 1)
- `castle_wall_face_4__stage2`: (-0.6, 4.0, 5.7, 1)

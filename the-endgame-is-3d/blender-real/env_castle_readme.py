# Writes assets-real/README-castle.md (called by env_castle.py after a build: edit the text here, not there).

import os
import common_real as CR

HEAD = r'''# Level 7, THE CASTLE, real look: `env_castle.glb`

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
'''


def write(rows, size, lights):
    total = sum(r[4] for r in rows)
    lines = [HEAD.rstrip('\n'), '', '## Every object in `env_castle.glb`', '',
             '%d objects, %d triangles in all, file %.0f kB. Sizes are the mesh bounds in world px: x east, y **south** '
             '(Blender -Y), z up.' % (len(rows), total, size / 1024), '',
             '| object | what | footprint | bounds x | bounds y (south +) | height z | tris | materials | when |',
             '|---|---|---|---|---|---|---|---|---|']
    for name, group, foot, b, t, mats, note in rows:
        lines.append('| `%s` | %s | %s | %.1f..%.1f | %.1f..%.1f | %.1f..%.1f | %d | %s | %s |' % (
            name, group, foot, b[0], b[1], -b[3], -b[2], b[4], b[5], t, ' '.join(mats), note))
    lines += ['', '## Lights', '',
              'Where the torches (1) and lit windows (0) are, per object: x east, y south, height, kind. The same table is in '
              '`js/levels3d/castle.js`.', '']
    for name in sorted(lights):
        if lights[name]:
            lines.append('- `%s`: %s' % (name, ', '.join('(%.1f, %.1f, %.1f, %d)' % tuple(p) for p in lights[name])))
    with open(os.path.join(CR.ASSETS_REAL, 'README-castle.md'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines) + '\n')

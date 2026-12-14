# Level 3, THE FARMS, real look: `env_farms.glb`

The stylized-realism twin of `assets/env_farms.glb` (docs/SPEC-REAL.md, Round 2). Built by `blender-real/env_farms.py`
and its modules; procedural and seeded, never hand-edit the GLB. The toon notes (`assets/README-farms.md`,
`docs/level-farms.md`) still hold for names, footprints, which way things face and how the level uses them.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_farms.py                 # build, check, install (~25 s)
"$B" ... env_farms.py -- out <file.glb>                       # build and check, write there instead
"$B" ... env_farms.py -- preview <dir> [barns,huts,downs,small,mill,farm]      # + pictures (not used by the game)
"$B" ... env_farms.py -- only barn_1,hay_2 preview <dir> each                  # just those, no export: for tuning
node the-endgame-is-3d/tools/manifest.mjs                                      # after a build
```

The script writes to a temporary folder, reads the file back and compares it with the toon twin (the same 45 names
and nothing else, every box within 2%, no skins or clips, the rigid animals' triangles and colours equal to the
animal files'), and only then copies it into `assets-real/`. A failed check leaves `assets-real/` alone.

| module | what is in it |
|---|---|
| `env_farms.py` | role colours, the toon boxes (read from the toon GLB), build list, fit, check, install, previews |
| `env_farms_kit.py` | `K` (bmesh builder with per-corner colour and shading normals), the hipped roof `Hip`, shingles, ridge and hip caps, thatch coats, block ridge, round thatch, liggers, board walls, fieldstone courses, door leaves, openings, the weather pass, AO |
| `env_farms_build.py` | barn 1-3, the loft, weathervane, ladder, barrel, wheel, sacks; the farmhouse 1-2; all five wrecks |
| `env_farms_crops.py` | wheat, cabbages, haycocks, fence, scarecrow, the two far-field rows, and their flattened states |
| `env_farms_mill.py` | windmill and sails |
| `env_farms_critters.py` | the four rigid animal poses, baked from the critter GLBs |

## What is in the file

45 objects, 2.10 MB, 37 021 triangles (toon: 9 188). Same names, each scaled per axis onto its toon twin's box (how
far the build was off before that: barns and farmhouses up to 7%, the mill 10%, hay, fence and standing crops up to
17%, the flattened fence and crops up to 35%; the build prints it as `fit`), origin on the ground in the middle of the rules'
footprint, doors to the south. No textures, no UVs. Every material is double-sided, as in the toon file.

| object | tris | toon | what it is |
|---|---|---|---|
| `barn_1` | 3 739 | 742 | Oak-framed barn on a fieldstone footing: every wall board its own, posts, sills, girts and braces proud of them, two windows (one shuttered), ledged-and-braced double doors with strap hinges, barred. Sagging hipped roof of split shingles (each its own, ragged, mossy), board caps on ridge and hips, moss cushions, iron weathervane. A boarded loft stands out over the door on brackets: hatch with hay, hoist beam, rope and hook, its own shingled gable. A ladder and a rain butt against the wall |
| `barn_2` | 3 903 | 781 | The same with the doors standing open (boarded both sides) on a dim threshing floor: packed earth, hay heaps, posts; straw over the sill, a hayfork against the jamb, a sack |
| `barn_3` | 3 200 | 640 | Thatched: three thick coats with ragged butt edges, soft at the hips, a block ridge with scalloped edge, hazel liggers and cross spars, crow sticks. Cart wheel, barrel, sacks |
| `barn_N__down` | 1 631 / 1 610 / 1 428 | 364 / 302 / 354 | Walkable wreck, nothing above 2.7: the roof down as a flattened ridge broken across by a crack, shingles askew and missing over a dark sheet, rafters and the snapped ridge beam in the break, purlins across, splintered board stubs and post stumps, breached footing and tumbled stones, the doors lying in front (2: hay) |
| `hut_1`, `hut_2` | 2 046 / 1 882 | 498 / 462 | Round daub farmhouse on a ring of fieldstones, wattle showing where daub has fallen, oak door frame and step, plank door standing open, window with shutter, firewood stacked under the eave, a bucket. Thatch in three (two) coats bound with hazel rods and crossed pegs, the knot at the smoke hole at 18.9 where the toon one is (hut_1 leans (0.5, 0.2), hut_2 (-0.45, 0.3)). 2: moss on the north side |
| `hut_N__down` | 789 / 756 | 221 | Slumped thatch heap with slabs of the old coats, broken daub stubs with wattle stakes, kicked-out stones, roof poles, the door |
| `hay_1..3` | 539 / 534 / 542 | 106 | Haycock combed down in three layers with ragged hems, pole, two straw ropes over the top weighted with stones |
| `hay_N__down` | 227 | 49 | Ragged low mat, wisps every way, the pole and a stone in it |
| `fence_1..2` | 148 | 44 | Two riven posts with pointed heads, two split rails on their south faces. Posts at x -2 / +2 as before |
| `fence_N__down` | 268 | 46 | Snapped rails with splintered ends, a post broken off, one lying |
| `wheat_1..4` | 220 | 56 | 24 thin straws with long nodding ears and awns in three drills, ten leaves. **One mesh, one material** (farms.js needs that for its swaying batches) |
| `wheat_N__down` | 53 | 16 | Straws pressed flat along +X on a mat of broken straw |
| `cabbage_1..4` | 180 | 40 | Tight pale head, three wrapper leaves, seven dished outer leaves with pale midribs |
| `cabbage_N__down` | 71 | 29 | Burst head, torn leaves thrown toward +X |
| `scarecrow` | 762 | 164 | Cross of poles, patched coat with rope belt and ragged hem, sleeves with straw cuffs, sack head with button eyes, floppy straw hat |
| `field_wheat_row` | 462 | 144 | 26 straws and ten leaves, **every sheet with two faces** (see below) |
| `field_cabbage_row` | 426 | 114 | Three cabbages 8 apart |
| `windmill` | 1 671 | 284 | Tower mill: lime render over rubble (stone showing at the foot and in six patches), stone course, door up two steps, three framed windows, curb, thatched cap with liggers and finial, windshaft |
| `windmill_sails` | 822 | 76 | Four stocks with lath lattices and sailcloth (two spread, two reefed half-way with the roll), hub with iron band. Node at the hub, glTF translation (0, 25, 7.6), as before |
| `corpse_cow`, `corpse_pig`, `corpse_chicken`, `chicken_rigid` | 2 732 / 1 580 / 1 179 / 1 179 | 892 / 784 / 468 / 468 | Baked from `assets-real/critter_cow.glb`, `critter_pig.glb`, `critter_chicken.glb` (the animals agent's final files of 10:08 on 2026-12-14): the last frame of `death`, and the hen's rest pose. Same triangles, same material names and colours as those files; **not** fitted to the toon boxes (the animals' own size and origin) |

## Materials

| material | colour | family | used by |
|---|---|---|---|
| `wood` | #ac9070 | wood | boards, rails, door leaves, shutters, ladder, barrel, cut log ends |
| `wood_dark` | #7c624a | wood | frames, posts, beams, liggers, stocks, the sheet behind boards and under roofs |
| `wood_wattle` | #8d7354 | wood | wattle where daub has fallen (new) |
| `roof` | #b4a38e | roof | split shingles |
| `thatch` | #cdb678 | thatch | barn 3, farmhouse, mill cap, scarecrow's hat |
| `plaster` | #ddd0b2 | plaster | daub walls, the mill's render |
| `stone`, `stone_dark` | #cbc0a8, #a79e8e | stone | footings, steps, rope stones (Level 1's colours) |
| `hole` | #1a130d | ground | doorways, window and hatch recesses |
| `soil` | #7a5f46 | ground | the floor under a wreck, the threshing floor (new; the toon wrecks used `hole`) |
| `hay` / `wheat` / `rope` | #e4cf88 / #dcbf68 / #a8936a | thatch | `rope` is new |
| `cabbage` / `moss` | #aecb7a / #6b8a3c | leaf | |
| `metal_dark` | #565860 | metal | hinges, weathervane, hook, keeps |
| `water` | #3b4a4a | gloss | rain butt, bucket (new) |
| `cloth_main`, `cloth_trim` | #9c5642, #dacfb2 | cloth | scarecrow's coat; sack head, sacks, sailcloth. Not class-tinted |
| the animals' | as in their files | | Blender's `.001` numbers are taken off the names again (`eye`, `hoof`, `eye_hi`, `nostril` appear once per animal in the JSON, each with its own colour) |

`COLOR_0` on everything (0.35-1.0): a tint per board, shingle, stone and coat; baked ambient occlusion with the ground
as a floor (at 0.72 of nominal strength, see weak spots); a damp foot, bleached tops, blotches, a green cast low down
and on north faces. Crops carry root-to-ear gradients instead of AO.

**Crops are single sheets that look south-up, with shading normals bent to the sky**, so a field lights like the
ground under it. That needs them drawn double-sided (world3d's prop batches and farms.js already do) and seen from
the south. `field_wheat_row` is the exception: the village sets it out turned half a turn as often as not, so each
of its sheets has a second face 0.03 behind the first looking north with the same normal; it is right from both
sides, in a single- or double-sided material.

## What differs from the toon twin

- Materials added: `wood_wattle`, `stone_dark`, `soil`, `rope`, `water`; `cloth_trim` and `moss` now also on the
  barns; the animals' materials are the real animals' (`nostril`, `ear_in`, `skin_udder`, `skin_ear`, `beak_leg` new).
- Wreck floors are `soil`, not `hole` (a lit black floor reads as a hole in the real look).
- The loft over the barn door stands out to the eave line on brackets (the toon dormer sat back in the roof).
- Node order in the file is the exporter's (the engine finds objects by name).

## `js/levels3d/farms.js` (all behind `REAL`; the rules read none of it)

- Palette: `hemi: ['#dce8f2', '#b3a27a', 1.16], env: 1.0, hemiReal: 0.74, sunReal: 1.22, exposure: 1.0`. The sun is
  north-west and behind everything; with the defaults the south walls and roofs were near black, and the green ground
  bounce turned wood and hay olive.
- Ground: the painted flower dabs are specks (as in the Clearing) and the plan sets out three times the modelled
  flower clumps; a straw-and-chaff tint between the rows of wheat fields.
- `COW_WHITE.fur` is `#cfc7b3` (the engine owner's request: the white coat burnt out).

## Numbers (`tools/scenes.mjs --gpu --only level3`, 1280 x 720; the map and the party are random per run)

| look | before | after |
|---|---|---|
| real | 350 calls, 2.00 M triangles | 354-374 calls, 2.29-2.36 M (five runs) |
| toon | 240 calls, 0.72 M | 234-257 calls, 0.66-0.76 M |

About +0.3 M triangles; no draw calls of the scenery's own (each model is still one baked batch; the spread in calls
is heroes and animals). The same seeded scene (`B.g.rng = makeRng(12345)`) in the toon look gave 205 calls and
698 331 triangles before the module was touched and again with the final module.

## How it was checked

- Blender previews of every object (side, the game's 52 degrees, three-quarter) and a staged farm.
- In the engine, real look: `--only level3` (`"errors": []`), and seeded custom scenes (`--run`) with `R.debugCam` on
  a shingled and a thatched barn, the farmhouse, wheat, cabbages, hay, fence, a mill, a scarecrow, then the same farm
  half knocked down and half alight (every wreck seen), a white cow, hens, corpses plain and charred.
- Toon look: `--only level3` and the seeded scene before and after (`"errors": []`, same counts, same picture; two
  runs of the same toon scene differ by 1-50% of pixels on their own: boss name, wind, animals).
- Names and boxes against the toon file by the build's own check; the rigid animals against the critter files.

## Weak spots

- **Shaded fronts.** The camera looks at the unlit side of every building. Albedos are lighter than natural and the
  baked AO is shallow to keep fronts readable; in sun (west walls) boards and thatch are a little pale.
- Thatch is smooth coats that rely on the engine's straw grain; very close it is cushion-like. Barn 3's coats do not
  break round the loft (the loft pokes through).
- Wrecks are flat by rule (walkable, under 3): from the game camera the barn's reads as a littered floor more than
  a ruin. Shingled wrecks are bright in full sun.
- Wheat is 220 triangles a clump and the far row 462 (the brief said "as grass tufts"); about 100 clumps and 200
  rows are in a view, without shadows. Seen from the north (debug cameras only) clumps go dark; the row does not.
- Doors and windows are shallow dark recesses, not rooms; only barn 2 has an inside.
- The windmill is 2 500 triangles with its sails, well under the landmark budget: plain beside the barns close up.
- Cabbages still do not sway; the far farmsteads' barns are the same three models.

## Needs from the engine

Nothing is broken without these.

1. **Rebuild this file whenever the farm animals change** (`env_farms.py` reads `assets-real/critter_*.glb`, or the
   toon ones if a real one is missing; the build prints which).
2. A white cow's skinned corpse (the first second or so, before the rigid `corpse_cow` takes over) was not checked
   for its coat; the rigid corpse is always the brown cow, as in the toon look.
3. A level that builds before `env_farms.glb` lands draws no far fields until it is rebuilt; triangle counts of the
   same scene differ run to run because of it (toon and real).
4. `ctx.sway` on prop batches would let world3d draw standing wheat itself (the old note in `docs/level-farms.md`).
5. Shadows: crops cast none. A cheap blob or a darker ground under wheat would seat the fields better.

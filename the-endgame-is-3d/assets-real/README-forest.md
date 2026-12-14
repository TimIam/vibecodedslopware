# Level 2 "The Low Wood", real look: `env_forest.glb`

The stylized-realism twin of `assets/env_forest.glb` (docs/SPEC-REAL.md, Round 2). Built by
`blender-real/env_forest.py` and its modules; procedural and seeded. Never hand-edit the GLB.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest.py                    # env_forest.glb (well under a minute)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest.py -- out <file.glb>  # somewhere else first
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest.py -- preview <dir> [sets]
     # sets: trees,down,burnt,floor,scene,each (default all but each); pictures only
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest.py -- only fern_1,pine_far_1 preview <dir> each
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_forest_tex.py -- <file.png>   # the floor atlas alone
node the-endgame-is-3d/tools/manifest.mjs                                                                     # after every build
```

| module | what is in it |
|---|---|
| `env_forest.py` | materials, every object's parameters and its toon box, export, previews |
| `env_forest_parts.py` | the builders Level 1 did not have: border trees (`pine_lite`, `oak_lite`), fallen and burnt states, ferns, mushrooms, litter, log, stump, roots; `fit_box` (puts a mesh in the toon twin's box without moving its origin); `opaque_uv`; a card material for a second image |
| `env_forest_tex.py` | `forest_atlas`, 512², four 256 px tiles: FERN, FERN_B (a broad young frond), FERN_DRY, LITTER (fallen oak leaves, needles, a twig) |
| from Level 1, read-only | `common_real`, `env_util` (`patch_glb`), `env_tex` (the leaf atlas), `env_trees` (`pine`, `oak`, `bush`, `Foliage`), `env_rocks` (`cushions`) |

## What is in the file

The same 27 objects as the toon twin, same names, each a node at the origin. Every box equals the toon twin's to
0.01 (checked by reading both GLBs' JSON); origins are where the toon ones are: standing trees at the trunk on the
ground, **fallen ones at the stump, lying along +X**, floor dressing at its middle. 18 268 triangles in all (toon
10 149), 1.31 MB, two embedded images (0.26 + 0.3 MB).

| object | tris | toon | materials | what it is |
|---|---|---|---|---|
| `pine_4` | 2 690 | 697 | bark, leaf_card_pine | Level 1's spruce builder: shorter, full to the ground |
| `oak_4` | 2 321 | 2 925 | bark, leaf, leaf_card | Level 1's oak builder: small, leaning, 14 leaf masses |
| `bush_4` | 760 | 1 020 | leaf_card_bush, petal_white, flower_center, bark | two domes, fourteen white blossoms |
| `pine_1__down`, `pine_2__down` | 1 323 / 1 355 | 427 | bark, wood_pale, leaf_card_pine | splintered stump, the trunk on the ground (torn end by the stump, three bare stubs), boughs standing off it: the ones underneath pressed flat, the upper ones still reaching up |
| `oak_1__down`, `oak_2__down` | 1 282 | 520 | bark, wood_pale, leaf, leaf_card | stump, a stout trunk that forks into three limbs, the crown a low heap of eleven flattened leaf masses, two snapped limbs standing out of it |
| `bush_1__down`, `bush_2__down` | 232 / 216 | 198 | leaf_card_bush, bark, wood_pale | snapped twigs at the root, a low mat of leaf cards pushed along +X |
| `pine__burnt`, `oak__burnt`, `bush__burnt` | 447 / 482 / 305 | 113 / 117 / 48 | char, ash | charred stump with a hollow top and one to three snags, two burnt log ends, charcoal lumps, a low lumpy ash mound (bush: seven black twigs) |
| `pine_far_1`, `pine_far_2` | 802 / 858 | 295 / 349 | bark, leaf_card_pine | border spruces: a six-sided trunk, boughs of two fins, the short ones one segment long, no sprays |
| `oak_far_1`, `oak_far_2` | 709 / 784 | 590 | bark, leaf_card | border oaks: eight-sided trunk, three or four limbs, 12–13 leaf masses of ten big cards, one dark heart for the whole crown **in the card material** (every corner on one opaque texel of the atlas: `opaque_uv`), so the tree is two meshes |
| `fern_1..3` | 144 / 96 / 176 | 80 / 60 / 90 | leaf_card_fern | rosettes of 8 / 6 / 9 arching fronds, each the FERN tile on a strip folded along its midrib, two segments long; every third frond a young broad one; one or two brown fronds of last year lying under fern_1 and fern_3 |
| `mushrooms_1`, `mushrooms_2` | 332 / 415 | 152 / 190 | mushroom_stem, mushroom_cap(2) | four russet / five flat ochre toadstools: a stem that swells at the foot, a domed cap, a gilled underside (in the stem material, darkened) |
| `log_mossy` | 519 | 199 | bark, wood_old, moss | 14 long: knotty bark with a green stain along its back, sawn end with growth rings and a rotten heart, a torn far end, a broken branch stub, seven moss cushions |
| `stump_mossy` | 530 | 188 | bark, wood_old, moss | buttressed old stump, six roots running out into the ground, weathered top with a hollow, moss on top and in the roots' laps |
| `root_1`, `root_2` | 98 | 55 | bark | a surface root arching out of the ground and back, a rootlet leaving it |
| `litter_1`, `litter_2` | 8 / 4 | 28 / 18 | leaf_card_litter | four / two cards of the LITTER tile lying on the ground, each a little tilted (one face: seen from above only) |

Materials `bark`, `leaf`, `moss`, `leaf_card*`, `petal_white`, `flower_center` are env.glb's (same names, same
colours). New: `wood_pale` #d6c096 (fresh torn wood), `wood_old` #a8906e, `char` #3d342d, `ash` #5f5a52 (both in the
stone family), `mushroom_cap` #b9623c, `mushroom_cap2` #d8b262, `mushroom_stem` #e6dcc4 (wood family by the engine's
rule), `leaf_card_fern` and `leaf_card_litter` (white, on `forest_atlas`). Everything is single-sided except the
petals. `COLOR_0` on every mesh (0.35–1.0): bark streaks and damp feet, growth rings, cracked char with silvered
patches, cinders in the ash, sky visibility on crowns, root-to-tip on fronds.

## What differs from the toon twin

- Foliage is leaf cards: `leaf_pine`, `leaf_bush`, `fern`, `litter` are not in this file (`leaf` is, as the oaks'
  hearts). `js/levels3d/forest.js` names no material, so nothing breaks.
- Two images. The fallen trees and every standing one use only `leaf_atlas` (world3d bakes props with one card
  texture a model); `forest_atlas` is on the ferns and the litter, which are placed scenery.
- Triangles per object as in the table. Burnt and fallen states are 2–4× the toon ones; they are drawn a few dozen
  at a time.

## The level module (`js/levels3d/forest.js`), real look only

Every change is behind `REAL`; the toon branches are the old text (toon `level2` before and after: same build report,
18 batches, 3 013 placed, 102 pieces, and the same scenery in the picture; the heroes differ from run to run).

- Light: `env 1.0, hemiReal 0.66, sunReal 1.3, exposure 1.06`.
- Tree tints near white (the leaves' colours are in the atlas; the toon tints dimmed the wood a second time); the
  border rows only cool toward the back instead of darkening; ferns and deadwood are not multiplied down.
- Floor paint lifted and less saturated; the shade round the strip's edge 0.4 instead of 0.7; the painted leaf dabs
  smaller and fainter, with `litter_n` cards lying where 16% of the floor cells had nothing (3 075 placed against
  3 013).

## The level's picture (`tools/scenes.mjs --gpu --only level2`, 1280×720)

| | draw calls | triangles |
|---|---|---|
| toon | 220–224 | 1.10 M |
| real look before this file (toon border wood and floor on real materials) | 254 | 1.90 M |
| real look now | 262–264 | 2.33–2.36 M |

That is +10 calls and +0.45 M triangles; most of it is the border wood (several hundred trees at 700–860 triangles,
where the toon ones were 295–590), drawn whole per 512 px chunk and again for the three near rows' shadows.

## Weak spots

- The border oaks are coarse from near: ten big cards a leaf mass and one heart. They are made for the back rows.
- A fallen pine from straight above is a row of broad fronds either side of the trunk: the PINE tile is a whole bough.
- Torn stump tops are faceted pale wood; they read at game size, not in a close shot.
- The ash mound is a plain low dome; the engine's scorch decal does the rest.
- Mushrooms keep the toon footprint, so a toadstool is knee-high to a hero.
- The LITTER tile is one picture: four cards of it show the same fifteen leaves turned about.
- Fronds are two segments: a fern seen from the side has a kink, not a curve.
- No LOD models. Standing props are still (world3d's prop material has no wind).

## Needs from the engine

Nothing is broken without these.

1. **Chunks.** With `chunk: 512` a large share of the border wood is drawn whenever any of it is on screen (not
   measured: two or three of the strip's chunks are in view at a time). A smaller chunk for the border groups, or
   LOD models, would take triangles off this level in either look.
2. **Wind on props.** `ctx.sway` works on placed scenery (the ferns use it); the standing trees are world3d props and
   their baked card material has no sway, so the wood stands still while the ferns move.
3. **A second card texture per baked prop** is not needed today; if a fallen tree should ever carry ferns or litter
   it would be.
4. The far hills and sky dome behind the border wood are the toon ones (docs/real-look.md, known gaps).

## How it was checked

- Blender previews of every row from the side and from the game's 52°, and a staged corner of the wood (`preview`).
- Names and boxes against the toon file (`check.mjs` in the scratch folder: 27 of 27, worst difference 0.005).
- In the engine: `scenes.mjs --look real --gpu --only level2` (`"errors": []`), and a `--run` scene with the breath
  used on the wood and `R.debugCam` close on the fight, low along the floor, at the far edge, on a fallen oak and
  on two burnt stumps. Toon `level2` before and after.

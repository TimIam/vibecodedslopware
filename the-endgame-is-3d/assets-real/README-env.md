# The Clearing's scenery, real look: `env.glb`

The stylized-realism twin of `assets/env.glb` (docs/SPEC-REAL.md). Built by `blender-real/env.py` and its modules; all
procedural and seeded, a rebuild gives the same bytes. Never hand-edit the GLB.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env.py                       # env.glb (~7 s)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env.py -- preview <dir> [sets]
     # sets: trees,stones,small,grove,each (default trees,stones,small,grove); pictures only, not used by the game
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env.py -- only pine_1,oak_2 preview <dir> trees
     # builds just those and does not export: for tuning
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_tex.py -- <file.png>     # the leaf atlas alone
node the-endgame-is-3d/tools/manifest.mjs                                                                 # after every build
```

| module | what is in it |
|---|---|
| `env.py` | materials, each object's parameters and its toon box, export, previews |
| `env_util.py` | noise, tubes and lathes, colour and normal helpers, the card material, `patch_glb` (see "The file") |
| `env_tex.py` | the 512² leaf-card atlas, painted with numpy: two oak clusters, a conifer bough, a shrub spray |
| `env_trees.py` | pines, oaks, bushes, rockB's sapling, the `Foliage` builder (cards with both faces and bent normals) |
| `env_rocks.py` | the two boulders, the standing stones, the cairn, moss cushions, lichen rosettes |
| `env_ground.py` | wildflower clumps, grass tufts |

## What is in the file

The same twenty objects as the toon twin, same names, each a node at the origin with its origin on the ground. Every
box was scaled onto the toon twin's (sizes are equal to within 2.1%; stones and trunks are sunk as the toon ones are).

| object | size x × y(up) × z | tris | toon tris | what it is |
|---|---|---|---|---|
| `rockA` | 10.8 × 7.55 × 8.92 | 1 538 | 1 451 | ROCK. A broad fractured granite boulder, a cap of moss cushions, a slab that split off leaning on it, rubble, a grass tuft and two daisies in the moss, lichen crusts |
| `rockB` | 9.22 × 7.86 × 8.25 | 1 591 | 2 765 | OTHER ROCK. A taller boulder split in two by frost, the halves leaning apart, moss cushions on their shoulders, lichen, a sapling growing out of the crack |
| `stone_tall` | 2.61 × 6.55 × 1.05 | 772 | 1 280 | Menhir: a hewn slab (broad face along X), chamfered arrises, a slanted broken top, rain grooves, leaning, sunk 0.35, moss at the foot and a little on top, lichen rosettes |
| `stone_short` | 2.5 × 4.72 × 1.03 | 580 | 1 280 | The same, shorter, leaning the other way |
| `cairn` | 4.28 × 3.88 × 3.54 | 656 | 560 | Nine flat river stones (three bedded in the grass, six stacked on them, each a little askew), two pebbles, moss round the lowest |
| `pine_1..3` | 13.8 × 23.8 × 14.1 / 13.8 × 28.7 × 14.1 / 17.6 × 32.6 × 16.7 | 3 314 / 3 354 / 3 982 | 697–913 | Spruces: a tapering trunk with root flare and dead stubs, whorls of drooping boughs (see "Leaf cards"). 1: young and full to the ground. 2: tall, bare-legged, leaning. 3: old, broad, a bent leader, gaps where boughs are missing |
| `oak_1..3` | 14.9 × 16.8 × 14.3 / 17.1 × 20.3 × 17.2 / 19.3 × 23.3 × 18.6 | 3 001 / 3 336 / 4 079 | 3 065 | Oaks: a buttressed trunk that forks into 3–4 limbs and a leader, a branch into every leaf mass, 17–26 leaf masses with gaps between. 1: squat, forked low. 2: round. 3: tall, a notch in the crown and a low side limb with its own foliage |
| `bush_1..3` | about 3–4 across, 2.1–2.5 tall | 428 / 596 / 548 | 700–1 020 | Leafy shrubs: a fan of twigs, small-leaf cards over one dome (two for bush_2). bush_3 carries twelve pink blossoms |
| `flowers_1..3` | about 2 × 0.9 × 1.5–2 | 144 / 124 / 124 | ~260 | Five wildflowers on thin leaning stems and four basal leaves: white (seven petals), pale yellow, soft pink |
| `grass_tuft_1..3` | as the toon tufts | 60 / 42 / 78 | 65 / 45 / 90 | 10 / 7 / 13 thin curved blades, dark at the root, pale (some dry) at the tip |

File: 1.38 MB, of which the atlas is 0.26 MB.

## Materials

| material | colour | used by | surface family |
|---|---|---|---|
| `stone` | #cbc0a8 | boulders, menhirs, cairn | stone |
| `stone_dark` | #a79e8e | a few of the cairn's stones, pebbles | stone |
| `moss` | #6b8a3c | cushions on the boulders, moss at the stones' feet and tops | leaf |
| `lichen` | #b9b68c | round crusts on the boulders and menhirs (six-sided patches pressed onto the surface) | leaf |
| `bark` | #9c8872 | trunks, limbs, bush twigs, the sapling | wood |
| `leaf` | #5d8a3e | the dark heart inside each oak leaf mass, the sapling's leaves | leaf |
| `leaf_card` | atlas | oak crowns | leaf, **textured, alpha-tested** |
| `leaf_card_pine` | atlas | pine boughs | same |
| `leaf_card_bush` | atlas | bushes | same |
| `grass` | #86b052 | tufts, flower stems and leaves, rockA's tuft | leaf |
| `petal_white` / `petal_yellow` / `petal_pink` | #efeadc / #e9d27a / #e3a7b6 | flowers, bush_3's blossoms, rockA's daisies | leaf, **double-sided** |
| `flower_center` | #d9a136 | flower centres | leaf, double-sided |

Everything else is single-sided (`doubleSided: false`): solids are closed, and thin things are built with both faces.

Every mesh has `COLOR_0`: baked ambient occlusion on wood and stone (with the ground as a floor), a damp dark foot and
a bleached top, rain streaks and painted lichen and algae blooms on stone, dirt in the fracture lines, a green stain
where stone meets moss; on foliage the sky each card can see past the crown's other leaf masses (dark inside and
underneath, bright outside and on top), a tint per leaf mass or bough, lighter tips on the pines; root-to-tip on grass.
Values are kept in 0.35–1.0.

### Leaf cards

- One embedded image, `leaf_atlas` (512², RGBA, PNG), four 256 px tiles: OAK_A, OAK_B (a twig of lobed leaves), PINE
  (a bough seen from above, stem up the middle), BUSH (small pointed leaves on twigs). The leaves' own colours are in
  the picture; the three card materials are white and only select the surface. `alphaMode: MASK`, `alphaCutoff: 0.4`.
  UVs are inset 5 px from each tile's edge; clear texels carry the tile's mean leaf colour, so mips do not go dark.
- **Every card has both faces** and the card materials are single-sided. Both faces carry the same shading normal
  (bent away from the crown's middle and up), so a crown shades as one soft volume from every side. A double-sided
  material would flip that normal on back faces and half the cards would go dark: keep them `FrontSide`.
- Oaks: 24–28 flat cards on the outer side of each leaf mass. Pines: each bough is the PINE tile folded along its stem
  into a shallow roof (two fins) with a third fin hanging under the longer ones, bent along its droop; long boughs
  carry two side sprays. Bushes: cards folded once along their middle.
- Only the card primitives have `TEXCOORD_0`.

## What differs from the toon twin

- Foliage moved from `leaf`, `leaf_pine`, `leaf_bush` solid blobs to `leaf_card`, `leaf_card_pine`, `leaf_card_bush`
  cards. `leaf` is still on the oaks (hearts) and rockB; `leaf_pine` and `leaf_bush` are not in this file.
- `rockA`, `rockB`, `cairn` also use `lichen` / `stone_dark`; bushes also use `bark`.
- Materials are single-sided except petals and flower centres (the toon file is double-sided throughout).
- The oaks' crowns sit where their own limbs put them: oak_1's and oak_3's boxes are shifted up to 1.25 sideways
  against the toon ones (same sizes).
- Triangles: pines are about 4.5× the toon ones, oaks the same, stones and bushes lighter. Level 1's `fight` scene
  draws 2.54 M triangles in 329 calls in the real look against 1.04 M in 174 in the toon look (measured with
  `tools/scenes.mjs --gpu`, all real assets of 2026-12-14 present).

## The file (`env_util.patch_glb`)

After Blender's exporter the GLB is rewritten: card materials are forced to MASK / cutoff / single-sided, every other
material's `doubleSided` is the Blender material's, vertices that are equal in every attribute are merged (a card's
two faces share theirs; this halves the file), and `TEXCOORD_0` is dropped from everything that is not a card.

## Needs from the engine

Nothing is broken without these; they are what would make the models look their best.

1. **Light on the shaded side.** The sun is behind the scenery as the game camera sees it, and the real look's fill
   is low (hemisphere × 0.3, environment 0.5), so trunks, stone faces and the undersides of boughs went near black
   with natural albedos. Bark and stone were lightened to compensate (they are a little pale where the sun does hit
   them). A touch more sky or bounce light would let them come back down.
2. **Leaf cards as authored**: `FrontSide`, `alphaTest` from the file, normals untouched (no `computeVertexNormals`,
   no flipping). If MSAA is on, `alphaToCoverage` on `leaf_card*` would soften the edges; far trees thin a little as
   the atlas mips down.
3. **Draw calls.** A tree is now two meshes (the folded plain one and its cards), each drawn again for shadows:
   `fight` went from 174 to 329 calls. The far forest rows already cast no shadows; if calls matter they could also
   be thinned further or keep the toon twins.
4. **Triangles.** 314 trees are placed in Level 1 (178 pines, 136 oaks). If 2.5 M is too many, the cheapest cut is
   the far rows; there are no LOD models in this file.
5. **Wind.** `clearing.js` places trees with a plain `ctx.place`, so crowns stand still in Level 1. `ctx.sway(mat, h)`
   on the `leaf_card*` materials would work as it does in the forest level (cards are ordinary geometry).
6. **Grass.** Tufts are single-sided with both faces modelled, normals up. The engine's density and its sway
   height (2.2) suit them as they are; they are a little finer than the toon tufts, so a denser scatter would
   read well in the real look if the frame budget allows.
7. **Ground flower dabs.** The meadow shader's painted flower dabs read as flat pale discs from a low camera next to
   the modelled clumps; in the real look more `flowers_n` clumps in their place would look better.

## How it was checked

- Blender previews of every object from the side and from the game's 52°, and a staged grove (`-- preview`).
- In the engine: `tools/scenes.mjs --look real --gpu --only title,start,fight,close,corpses` (all `"errors": []`),
  and a custom scene (`--run`) with `R.debugCam` low across the meadow, at the tree line, the henge, both rocks, the
  south bushes. The harness's `title` scene is drawn from the play camera, not the title's low shot.
- Names and boxes against the toon file by reading both GLBs' JSON: all twenty present, sizes within 2.1%.

# Level 4 "THE VILLAGES": `env_village.glb`, `critter_villager.glb`, `critter_cart.glb`

Built by `blender/env_village.py` (static scenery and prop states) and `blender/critters_village.py` (the two rigged
critters; it imports the builder from `env_village.py`). Procedural and seeded: a rebuild gives the same meshes. Never
hand-edit the GLBs. Rules reference: `docs/survey/level-village.md`.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"      # run from the worktree root
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_village.py        # env_village.glb (~2 s)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_village.py   # both critters
#   ... critters_village.py -- --only villager      (or cart)
#   ... critters_village.py -- --preview <dir>      villager_turn/poses.png, cart_turn/poses.png (variants + key poses)

# previews (not used by the game); VILLAGE_CULL=1 in the environment turns backface culling on (winding check)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_village_stage.py -- lineup <dir>
#   -> village_cottages.png, village_inns.png, village_small.png: every object, states side by side, 52 degrees down,
#      with a 6.5-tall hero-sized dummy
"$B" ... env_village_stage.py -- sheet <out.png> "well,well__down;stall_1,stall_1__down" [pitch] [WxH]
"$B" ... env_village_stage.py -- street <out.png> [WxH]   # village 0 laid out like village.js, the game's 320-px window
```

| file | size | objects | triangles |
|---|---|---|---|
| `env_village.glb` | 735 kB | 32 objects (30 meshes: `inn_3`/`inn_4` reuse the meshes of `inn_1`/`inn_2`) | 10 983 in all |
| `critter_villager.glb` | 82 kB | 1 armature + 1 skinned mesh, 7 bones, 4 clips | 827 |
| `critter_cart.glb` | 112 kB | 1 armature + 1 skinned mesh, 10 bones, 4 clips | 892 (all three loads; 600 + one load drawn) |

## Conventions

- 1 unit = 1 world px. Blender (x, y, z) -> three (x, z, -y). **Every object's origin is the centre of its rules
  footprint on the ground** (`p.x`, `p.y`), not the centre of its bounding box. A building's front is its south face
  (three +Z), as in the 2D art, so place props with **no rotation**: `position = (p.x, 0, p.y)`.
- No textures, no UVs. `COLOR_0` (float, linear) x material `baseColorFactor`, as in `env.glb`: keep `vertexColors`
  on. `COLOR_0` holds ground-contact shading, a little noise, per-plank / per-stone / per-shingle variation and, on
  the roles marked *white* below, the whole colour.
- Everything is wound outward by construction (checked with culling on). Decal quads (window frames, timbers, door)
  sit 0.1-0.3 off the wall and are single-sided. Most boxes have no bottom face.
- Not seen by the game camera and therefore plain: the north walls.

### Materials (role -> base colour)

| role | base | used for |
|---|---|---|
| `thatch` | #d9b862 | cottage roofs (two tones by variant, in COLOR_0), ruin slabs, hay in the wreck |
| `plaster` | #f0e4c6 | cottage daub (two tones by variant), ruin rim and dust |
| `wood` | #8a5a32 | timbers, planks, counters, barrels, crates, cart wreck (same role and colour as `props.glb`) |
| `stone` | #b8b09a | footings, chimneys, the well, inn ruin stubs, cobbles (same as `props.glb`) |
| `roof` | #b5593f | inn and well shingles (variant 2 is grey-brown through COLOR_0), chimney pots |
| `window` | #2e2a33 | unlit panes (cottage variants 1, 3, 4) |
| `window_lit` | #ffd27a, **emissive** #ffb84a x1.2 | lit panes (cottage variant 2, every inn window) |
| `ember` | #ff9a3a, **emissive** | the hearth in the inn ruin |
| `metal` | #c9ccd4 | barrel hoops, well crank, sign chains, mugs (dark through COLOR_0) |
| `brass` | #c8a050 | latches, the gold mark on the inn sign |
| `painted` | *white* | doors, shutters, window-box flowers, stall goods, blankets, spilled goods |
| `awning` | *white* | stall cloth, standing and collapsed (the stripes are in COLOR_0) |
| `cloth` | #e9dfc4 | sheets, pillow, rope, the sack in the wreck |
| `water` | #22343c | the well shaft |
| `soil` | #6a4c2e | `garden_bed` |
| `leaf` | #7bb35c | window-box greenery, moss at the well's foot (same as `env.glb`) |

## env_village.glb

Sizes are X x depth x height. "Footprint" is the rules' collision shape; the model's foot matches it exactly.

| object | tris | footprint | model size | notes |
|---|---|---|---|---|
| `cottage_1..4` | 625 (590 for 4) | 20 x 12 | roof 22.3 x 14.0; walls to 7.9, ridge 17.4 (roll to 18.3), chimney 21.4 | half-timbered daub, round thatch with a bound ridge roll and an eyebrow over the door, two windows with shutters and flower boxes, stone footing and doorstep (0.75 south of the footprint). Roof overhang: 1.2 east/west, 0.7 south, 1.3 north |
| `cottage_1..4__down` | 310 (260 for 4) | n/a (walkable) | about 22 x 18, **under 3.1 high** | two fallen thatch slabs split by a dark crack, crumbled daub rim, corner stumps, loose timbers, the door flat on the ground to the south, the chimney's stones (none for 4) |
| `inn_1..4` | 812 | 32 x 18 | roof 34.2 x 20; eave 13.5, ridge 25.2 (capping 25.8), chimney 29.8 | two plank storeys with a jetty beam, hipped shingle roof in five courses, double door, six lit windows south (+2 each side), flower boxes, two-pot chimney, the hanging sign on a bracket right of the door (it reaches 2.5 south of the footprint) |
| `inn_1..4__down` | 399 | n/a (walkable) | 33.3 x 19.3, **under 3.4 high** | the plan fallen open: floorboards, stone wall stubs with a doorway gap south, two bedrooms at the back (beds with red / blue / green blankets), hearth with glowing embers in the west wall, L-shaped bar with mugs and two barrels east, a rolled barrel, a table and stool, a table on its side, two fallen roof timbers |
| `well` | 280 | circle r 4 | drum 8 across x 5 high; roof 9.8 x 5.8 from 10 to 13 | coursed stone drum, dark water, two posts, windlass with rope and iron crank, bucket on the rim, little pitched shingle roof, moss at the foot |
| `well__down` | 210 | n/a | about 14 x 12, under 2 high | broken ring of stones round the dark shaft, three planks across the south side, a piece of the roof, the bucket on its side |
| `stall_1..3` | 248 | 12 x 6 | awning 15 x 6.4, front edge at 7.3-8.3, back edge 9.9; counter 12 x 3.4 x 3.3 at the south of the footprint | plank counter with three trays of goods, four posts, striped awning with a scalloped valance |
| `stall_1..3__down` | 172 | n/a | about 16 x 10, under 1.3 high | the cloth collapsed in a ragged oval with diagonal stripes, splintered planks and posts, seven goods spilled along the south edge |
| `barrel` | 77 | circle r 2 | 4 across x 5.3 | staves, two iron hoops, lid |
| `barrel__down` | 68 | n/a | about 8.6 x 6.8, under 0.7 | five loose staves, a hoop, the lid |
| `crate` | 38 | circle r 2 | 4 x 4 x 4 | pale lid, braced sides |
| `crate__down` | 66 | n/a | about 8.5 x 6, under 0.7 | five boards, four spilled apples |
| `cart_wreck` | 206 | n/a (corpse) | 10.3 x 5.8 x 2.8 | the cart's corpse (no horse, as in 2D): broken bed, two wheels, a spilled sack and hay, the shafts |
| `garden_bed` | 62 | n/a (ground) | 24 x 16 x 0.55 | dug soil with five furrow ridges running east-west |
| `cobbles_1`, `cobbles_2` | 119, 98 | n/a (ground) | about 9.2 x 6.4 x 0.4 | patches of rounded setts in a running bond |

### rules kind -> state / variant -> object name

No village kind has damage stages or a fall direction in the 2D game (`fallA` is ignored by all six painters): it is
`up`, then `down`, then gone (burnt out: only the scorch from `g.ashes`).

| rules kind | `p.state` | variant | object |
|---|---|---|---|
| `cottage` | `up` | `v = p.seed % 4` | `cottage_<v+1>` |
| `cottage` | `down` | `v = p.seed % 4` | `cottage_<v+1>__down` |
| `inn` | `up` | `v = p.seed % 4` | `inn_<v+1>` (the 2D look is `seed % 2`; `inn_3` = `inn_1`, `inn_4` = `inn_2`, so `seed % 4` gives the same building and one index serves both states) |
| `inn` | `down` | `v = p.seed % 4` | `inn_<v+1>__down` (`v & 1` mirrors the plan east-west, `v >> 1` moves the clutter, as `paintInterior` does) |
| `well` | `up` / `down` | none | `well` / `well__down` |
| `stall` | `up` / `down` | `v = p.seed % 3` | `stall_<v+1>` / `stall_<v+1>__down` |
| `barrel` | `up` / `down` | none | `barrel` / `barrel__down` |
| `crate` | `up` / `down` | none | `crate` / `crate__down` |
| corpse of critter `cart` | | none | `cart_wreck` |
| `m.gardens[i]` | | | `garden_bed` at the rect's centre |
| `m.squares[i]` | | | `cobbles_1` / `cobbles_2` scattered inside the ellipse |

Variants, exactly as the 2D art keys them:

| cottage | thatch | daub | door (side, colour) | windows | chimney |
|---|---|---|---|---|---|
| `cottage_1` (v 0) | gold | cream | east, teal | dark | east |
| `cottage_2` (v 1) | amber | cream | east, red | **lit** | west |
| `cottage_3` (v 2) | gold | ochre | west, blue | dark | east |
| `cottage_4` (v 3) | amber | ochre | west, plain wood | dark | **none** |

`inn_1` / `inn_3`: red-brown shingles, chimney east. `inn_2` / `inn_4`: grey-brown shingles, chimney west.
`stall_1` red and cream, `stall_2` blue and cream, `stall_3` green and yellow; the goods change with the variant.

### Chimney tops (for the smoke: on while `state === 'up' && !p.burning`)

Offsets from the prop's position: east (+x), **north** (world -y), height.

| object | dx | north | height |
|---|---|---|---|
| `cottage_1`, `cottage_3` | +6.4 | 1.6 | 21.4 |
| `cottage_2` | -6.4 | 1.6 | 21.4 |
| `cottage_4` | none | | |
| `inn_1`, `inn_3` | +11.0 | 2.6 | 29.8 |
| `inn_2`, `inn_4` | -11.0 | 2.6 | 29.8 |

## critter_villager.glb (`villager`)

A round-headed, big-eyed little countryman built like the heroes: 6.2 tall (6.7 with the hat), collision r 1.5. He
faces +X; origin at his feet. Give him the same draw scale as the heroes. One skinned mesh (rigid skinning), 7 bones:
`root > body > head, arm_L, arm_R, leg_L, leg_R`.

| role | base | what | what the engine does with it |
|---|---|---|---|
| `cloth_main` | #b89a68 | tunic and sleeves | tint by `seed % 6`. 2D `TUNIC` is #7a6a4a #5a6a3a #8a5a3a #6a5a7a #9a8a6a #4a5a6a; a brighter set that suits this look: #c9a66b #7d9a5a #c2704e #8f7aa8 #d8c9a0 #6f8fa8 |
| `hair` | #6e4a2a | hair cap and knot | tint by `seed % 5`. 2D `HAIR`: #2a1d14 #6e4a2a #c8a064 #3a2a1a #8a8a80 |
| `hat` | #d8b866 | straw hat (red band in COLOR_0) | **show only when `seed % 4 === 0`** |
| `basket` | #c8a064 | a basket of apples in the right hand | show one of `basket` / `tool` when `seed % 3 === 0` **and he is not running** (2D rule); otherwise hide both |
| `tool` | #8a5a36 | a hoe in the right hand | as above |
| `cloth_trim` | #efe6cc | apron | |
| `cloth_dark` | #5a4a3c | trousers | |
| `leather` | #7a4e2c | shoes, belt | |
| `skin` | #f0c29c | head, hands, nose | |
| `eye`, `eye_hi` | #1d1712, white emissive | eyes and mouth, catch-lights | as the heroes (shut / inked on corpses) |

Hiding by role is the `imp` flame mechanism: if the skinned parts are merged, keep `hat`, `basket`, `tool`,
`cloth_main` and `hair` as their own groups (`mergeSkinnedParts(scene, { keep: [...] })`).

| clip | length | loop | use |
|---|---|---|---|
| `idle` | 2.0 s | yes | standing, breathing, looking about |
| `walk` | 0.8 s | yes | wandering (`c.moving`, rules speed 7 px/s; the feet match about 3 px/s, so `timeScale` about 2) |
| `run` | 0.5 s | yes | **the panic run**: both arms thrown up and waving, two waves a cycle. Play when `c.scared > 0` or the boss is within 40 px (the 2D draw code computes it that way; it is not stored). Rules flee speed 20 px/s; the feet match about 7 px/s: clamp `timeScale` to about 2.5 and accept some slide, as for the heroes |
| `death` | 1.0 s | no, holds | arms fly up, he topples backward and lies flat on his back (head toward -X), one small bounce |

Corpse: the last frame of `death` (flat, 1.3 high). The rules add `squish` (flatten and a blood pool) and `charred`.
2D picks the corpse's tunic colour from `c.x`, not from the living seed (survey, risk 10).

## critter_cart.glb (`cart`)

One critter = a two-wheeled farm cart **and** the stocky brown horse that pulls it. Faces +X. **The origin is under
the shafts, midway**, where the rules' collision circle (r 4) sits: the cart is at x -8.7..-2.6, the horse at
x 1.2..9.4. 18.1 long, 6.2 wide over the wheels, 7.1 tall at the ears, the hay load tops out at 6.0. One skinned mesh,
10 bones: `root > body > neck, tail, leg_FL, leg_FR, leg_HL, leg_HR` and `root > cart > wheels`.

| role | base | what |
|---|---|---|
| `load_sacks` | #d6c496 | three sacks: **show when `c.seed % 3 === 0`** |
| `load_hay` | #d8c068 | a heaped hay load: `c.seed % 3 === 1` |
| `load_barrels` | #835233 | three barrels: `c.seed % 3 === 2` |
| `fur`, `mane`, `sock`, `hoof`, `muzzle`, `eye`, `leather` | as `horse.glb` | the horse (always brown in 2D) and its collar |
| `wood` | #8a5a32 | cart bed, boards, shafts, wheels |

All three loads are in the mesh and overlap: **two of the three load roles must be hidden** (keep them as separate
groups when merging, like the villager's hat). Triangles: 600 without a load, + 102 / 64 / 126.

| clip | length | loop | use |
|---|---|---|---|
| `idle` | 2.4 s | yes | parked: the horse breathes, lowers its head, flicks its tail |
| `walk` | 0.8 s | yes | a four-beat plod; the wheels turn 90 degrees a cycle = 3.1 px, so the natural pace is about 4 px/s (rules speed 2) |
| `run` | 0.4 s | yes | bolting: a bounding canter, the cart rattles and bounces; the wheels turn 270 degrees a cycle = 9.4 px, natural pace 23.6 px/s (rules flee speed 24): `timeScale = speed / 23.6` keeps the wheels from sliding |
| `death` | 0.9 s | no, holds | the horse goes down on its side and the cart tips over. Optional: the 2D game swaps at once to the wreck |

Corpse: **`cart_wreck` in `env_village.glb`** (not the death pose). The cart only ever has `fx` until it has moved;
then use `c.face` and smooth the yaw (the flee weave would shake an 18-px rig).

## The loose horse (`horse`): reuse `horse.glb`

Not rebuilt here. For the untacked village horse hide the roles `cloth_trim` (blanket), `leather` (saddle, girth,
bridle) and `brass` (stirrups, saddle horn). Coat: tint `fur` #c8b8a0 (and `muzzle` / `mane` a grey-brown) when
`c.seed % 3 === 0`, else leave the chestnut. Clips there: `idle`, `gallop`, `death`. Carcass: the last frame of its
`death` (on its side; 2D draws it on its back, always brown).

## Notes for the level-module builder (`js/levels3d/village.js`)

- **Ground is composed at runtime**, nothing of it is in the GLB except the dressing pieces:
  grass; the five worn greens (`m.greens`, ellipses 105 x 62); the main road (13 wide, `roadY(x)`) and the five lanes
  (11 wide, `lane(cx, y)`), both from the formulas in the survey section 2 (they are not on `g.map`); the cobbled
  squares (`m.squares`, ellipses 26 x 16); the gardens (`m.gardens`).
  The preview's `street()` in `env_village_stage.py` is a working copy: road dirt #b39466 -> #d6bd8c, worn green
  toward #b9b070, a flat grey-brown #8a8272 under the cobbles.
- **Cobbles**: instance `cobbles_1` / `cobbles_2` on a staggered grid inside each square's ellipse: 8.4 px apart in x,
  5.6 in y, every other row shifted 4.2, alternate the two and turn every other one 180 degrees (about 30 a square,
  3.3k triangles). They are 0.4 high; paint the ground under them stone-grey so the gaps read as joints.
- **Gardens**: one `garden_bed` at the centre of each `m.gardens` rect (they are all 24 x 16: no scaling). The
  cabbages and the fence ring are farms kinds (`env_farms.glb`).
- **Trees and bushes** (`oak`, `pine`, `bush` props): the Level 1 models in `env.glb` (`README-env.md`).
- **Height hides things.** The inn is 25 to the ridge (30 with the chimney), a cottage 17-21. From the 52-degree
  camera a building hides about 1.3 px of ground behind it for every px of height. Give `cottage` and `inn` (and
  `well`, `stall`) the dither fade when they stand between the camera and the boss or the aim point.
- **Ruins are walked over** (not solid, drawn under everybody in 2D). They are kept under 3.4 high (the inn's wall
  stubs; everything else is under 3.1), so a 6.5-tall hero stands clear of them.
- Burning: darken with the instance colour as planned. `window_lit` and `ember` are emissive and will not darken:
  if that looks wrong on a burning inn, swap them for `window` while `p.burning`.
- The well is flammable in the rules and burns away to ash like the rest.
- `barrel__down` and `crate__down` may take a seeded yaw for variety; the building ruins must not be turned (they
  sit on the footprint).
- Hit flash, burn tint, flames, smoke, scorch decals, debris bursts, chimney smoke, blood pools, feather clouds: engine
  effects, nothing in the GLBs.
- Bolting carts and horses leave the map (x -30..w+30): extend the ground past the 1860 x 180 rectangle.

## Needs from others

- `horse.glb` has no `walk` clip (`blender/riders.py` is not mine): for the loose horse's slow wander (5 px/s) play
  `gallop` at `timeScale` about 0.35, or add a walk there.
- Farms kinds used on this level (`cabbage`, `fence`, `hay`, `chicken`) come from the farms assets.

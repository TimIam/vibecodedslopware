# Level 3, THE FARMS: `env_farms.glb`, `critter_cow.glb`, `critter_pig.glb`, `critter_chicken.glb`

Built by `blender/env_farms.py` (static models) and `blender/critters_farms.py` (rigged animals). Everything is
procedural and seeded: a rebuild gives the same meshes. Never hand-edit the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_farms.py [-- --preview <dir> --only cow,pig,chicken]
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_farms.py      # env_farms.glb (imports critters_farms for the corpses)

# previews (not used by the game)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_farms_stage.py -- lineup <out.png>   # built in memory, toon look
"$B" ... env_farms_stage.py -- glb <out.png>                    # re-imports env_farms.glb (import check) and lines it up
"$B" ... env_farms_stage.py -- close <out.png> barn_1,barn_1__down [dist] [pitch] [targetZ]
"$B" ... env_farms_stage.py -- farm <out.png> [1920x1080] [wreck]   # one 320 x 180 screen of a farm at the game camera
```

| file | bytes | what |
|---|---|---|
| `env_farms.glb` | 602 436 | 45 static objects: every farm prop kind in every state, off-map dressing, rigid corpses |
| `critter_cow.glb` | 99 248 | one skinned mesh, 892 tris, 9 bones, 5 clips |
| `critter_pig.glb` | 84 544 | one skinned mesh, 784 tris, 9 bones, 5 clips |
| `critter_chicken.glb` | 61 204 | one skinned mesh, 468 tris, 8 bones, 5 clips |

The bone cow and bone pig (`skel_cow`, `skel_pig`) are adds: `add_skel_cow.glb` / `add_skel_pig.glb` from
`blender/adds.py`, documented in `README-adds.md`. Oaks and bushes of the hedgerow are the Level 1 / Level 2 kinds
(`oak_1..3`, `bush_1..3`, see `README-env.md` and the forest README); nothing here remakes them.

## Conventions

- 1 unit = 1 world px. Blender +X = world x, Blender -Y = world y (south), so in three.js: x = world x, z = world y.
  Every object sits at the origin with its **origin at the centre of the rules' footprint on the ground**.
- A building's front (door) faces world **south** (three +Z). The 2D data has no facing; to turn a door to the cart
  track use yaw pi when `trackY(p.x) < p.y` (the footprints are symmetric, so collisions do not change).
- Colour: `COLOR_0` (plank/course/streak tints, ground AO, 0.55-1.2) times the material's `baseColorFactor`.
  No textures, no UVs. Keep the GLB normals.
- **Crops, loose straw and the flat `__down` meshes use single-sided sheets facing up / toward the south camera.**
  Draw `wheat*`, `cabbage*`, `hay*__down`, `field_*` double-sided and without an inverted-hull outline.
- Materials (shared, by role):

| material | colour | used by |
|---|---|---|
| `wood` | #b07a4a | planks, rails, door leaves, shutters (2D PLANK) |
| `wood_dark` | #6e4930 | posts, frames, braces, beams, loose timbers |
| `roof` | #a39088 | barn shingles (2D SHINGLE), mossy patches by COLOR_0 |
| `thatch` | #d2b468 | barn 3 roof, hut roof, windmill cap, scarecrow hat |
| `plaster` | #cdae82 | the hut's mud wall, the windmill tower (2D MUD) |
| `stone` | #c2b79c | footings, door steps |
| `hole` | #1c140e | doorways, windows, the floor under a wreck. Not lit by fire tint; keep it dark |
| `hay` | #eed67e | haystacks, loose straw, hay in the loft |
| `wheat` | #f0cf5e | wheat (COLOR_0: green-gold foot, pale ear) |
| `cabbage` | #86b85a | cabbages (COLOR_0: dark outer leaves, pale heart) |
| `moss` | #7a9a45 | moss on hut 2 |
| `metal_dark` | #4a4a52 | weathervane |
| `cloth_main`, `cloth_trim` | #b8553a, #e8dcc0 | scarecrow coat / sack head, windmill sail cloth. **Not** class-tinted: if the engine tints `cloth_main` globally, exclude `scarecrow` |
| cow: `fur fur_spot fur_head fur_dark muzzle horn hoof eye eye_hi` | see coats below | `critter_cow.glb`, `corpse_cow` |
| pig: `skin snout hoof eye eye_hi` | #f4b0a8, #de8c88, #4a3028 | `critter_pig.glb`, `corpse_pig` |
| hen: `feather feather_dark comb beak eye` | #f6f1e2, #d2c9b2, #d8473a, #e8b83a | `critter_chicken.glb`, `corpse_chicken`, `chicken_rigid` |

## Rules kind -> state / variant -> object name

Variant = `p.seed % n + 1`. `up` is the intact model. `gone` shows nothing (plus the scorch decal from `g.ashes` when
`p.ash`). Burning is a tint toward #1a120c by `burnT / burnTime` on whichever model is showing, plus flames and smoke.

| rules kind | n | `up` | `down` | notes |
|---|---|---|---|---|
| `barn` | 3 | `barn_1`, `barn_2`, `barn_3` | `barn_1__down`, `barn_2__down`, `barn_3__down` | 1 = shingle + closed X-braced doors, 2 = shingle + doors open on a dark inside with straw, 3 = thatch + closed doors (the 2D `seed % 3` = 0, 1, 2) |
| `hut` | 2 | `hut_1`, `hut_2` | `hut_1__down`, `hut_2__down` | 1 = three thatch tiers, window south-east; 2 = two tiers, moss, window south-west |
| `hay` | 3 | `hay_1`, `hay_2`, `hay_3` | `hay_1__down` .. `hay_3__down` | scatter is longer along local +X: yaw it to `fallA` if wanted |
| `fence` | 2 | `fence_1`, `fence_2` | `fence_1__down`, `fence_2__down` | runs along X. `p.vert` (`p.w < p.h`): yaw pi/2 |
| `wheat` | 4 | `wheat_1` .. `wheat_4` | `wheat_1__down` .. `wheat_4__down` | `__down` lies along local **+X**: yaw the instance by `-p.fallA` (three `rotation.y`) |
| `cabbage` | 4 | `cabbage_1` .. `cabbage_4` | `cabbage_1__down` .. `cabbage_4__down` | `__down` is thrown 0.8 toward local +X: yaw by `-p.fallA` |
| `oak`, `bush` | | Level 1 / 2 models | Level 2 states | not in this file |

| critter | live | corpse | notes |
|---|---|---|---|
| `cow` | `critter_cow.glb` | last frame of `death`, or rigid `corpse_cow` in `env_farms.glb` | coat by `c.seed % 3 === 0` (table below) |
| `pig` | `critter_pig.glb` | last frame of `death`, or rigid `corpse_pig` | |
| `chicken` | `critter_chicken.glb`, or rigid `chicken_rigid` (standing) for instancing with a hop | last frame of `death`, or rigid `corpse_chicken` | also used by village, wall and city |

No `burnt` / `ruin` / `stage` models: the rules show none (a burnt building goes straight to `gone` + scorch; barn and
hut only flash white when hit).

## env_farms.glb objects

Size is X x Y(depth, world y) x height. Footprint is the rules' collision shape.

| object | rules footprint | size | tris | materials |
|---|---|---|---|---|
| `barn_1` | 34 x 18 | 37.4 x 22.5 x 23 (ridge; weathervane to 26.3). Walls 11, eaves overhang 1.7, loft dormer over the door | 742 | wood, wood_dark, roof, stone, hole, hay, metal_dark |
| `barn_2` | 34 x 18 | same; open door leaves reach 3.3 south of the wall, straw on the sill | 781 | same |
| `barn_3` | 34 x 18 | 38.2 x 22.9 x 23.5, thatch with crow sticks on the ridge | 640 | wood, wood_dark, thatch, stone, hole, hay |
| `barn_1__down` / `_2` / `_3` | 34 x 18 (walkable) | 34 x 20 x 2.6-2.8: roof in two cracked slabs on a dark floor, plank stubs, footing, 4 loose timbers | 364 / 302 / 354 | wood, wood_dark, roof or thatch, stone, hole (+ hay on 2) |
| `hut_1` | r 8 | drum r 7.3 x 8.4 tall, eave r 10.6 at 6.7, apex 17.6, topknot 18.9 | 498 | plaster, thatch, wood_dark, hole, stone |
| `hut_2` | r 8 | same drum, eave r 10.4, two tiers | 462 | + moss |
| `hut_1__down` / `_2` | r 8 (walkable) | 15.4 x 16.8 x 2.9: thatch heap in a broken ring of wall stubs, poles, door step | 221 | plaster, thatch, wood_dark, hole, stone |
| `hay_1` / `_2` / `_3` | r 4 | 9 across x 7.6 / 8.3 / 6.9 tall, pole poking out of the top | 106 | hay, wood_dark |
| `hay_1__down` .. `_3` | r 4 | 12.5 x 8 x 0.6 | 49 | hay |
| `fence_1` / `_2` | 8 x 2 | 8 x 0.8 x 3.6 / 3.9: posts at x = -2 and +2, two rails | 44 | wood, wood_dark |
| `fence_1__down` / `_2` | 8 x 2 | 7 x 6 x 1.25: three rails on the ground, one post stub | 46 | wood, wood_dark |
| `wheat_1` .. `_4` | r 2 | about 7.5 x 4 x 5: 7 stalks with fat ears, wider along the row (x) | 56 | wheat |
| `wheat_1__down` .. `_4` | r 2 | 5.2 x 4.6 x 0.3 | 16 | wheat |
| `cabbage_1` .. `_4` | r 2 | 5 x 5 x 2.4 | 40 | cabbage |
| `cabbage_1__down` .. `_4` | r 2 | 5 x 4 x 0.6 | 29 | cabbage |
| `corpse_cow` | - | 12.8 x 7.9 x 4.7, on her back, legs in the air | 892 | cow materials |
| `corpse_pig` | - | 7.3 x 4.4 x 3.4 | 784 | pig materials |
| `corpse_chicken` | - | 3.2 x 4.1 x 2.9 | 468 | hen materials |
| `chicken_rigid` | r 1.5 | 4.3 x 2.3 x 4.0, standing, faces +X | 468 | hen materials |
| `scarecrow` (scenery) | - | 8 x 4 x 9.5 | 164 | wood_dark, cloth_main, cloth_trim, hay, thatch |
| `field_wheat_row` (scenery) | - | 24 x 2.4 x 5.1: 18 stalks in one row | 144 | wheat |
| `field_cabbage_row` (scenery) | - | 21 x 5 x 2.5: three cabbages 8 apart | 114 | cabbage |
| `windmill` (scenery) | - | tower r 7.2, 33.5 tall, door south | 284 | plaster, wood_dark, thatch, hole, stone |
| `windmill_sails` (scenery) | - | 36 across; **node placed at the hub** (Blender (0, -7.6, 25) = three (0, 25, 7.6)) | 76 | wood_dark, cloth_trim |

Total 9 188 triangles in the file (6 576 without the four rigid critter poses). A full map (8 barns, 8 huts, 24 hay, 96 fence, 350 wheat, 200 cabbage) is about
45 k triangles standing.

## Critters

All face +X, origin between the feet, clips in place (no root travel), 30 fps. Looping clips loop cleanly; `death`
ends on the corpse pose and is held.

| file | size (L x W x H) | rules r | tris | bones |
|---|---|---|---|---|
| `critter_cow.glb` | 11.4 x 4.5 x 7.4 (back at 5.8) | 3.5 | 892 | 9: `root, body, neck, head, tail, leg_FL, leg_FR, leg_HL, leg_HR` |
| `critter_pig.glb` | 7.6 x 3.3 x 3.9 | 2.5 | 784 | 9: same names |
| `critter_chicken.glb` | 4.3 x 2.3 x 4.0 (15% over life size so it reads) | 1.5 | 468 | 8: `root, body, head, tail, wing_L, wing_R, leg_L, leg_R` |

| clip | cow | pig | chicken | use |
|---|---|---|---|---|
| `idle` | 3.0 s loop | 3.0 s loop | 2.0 s loop (head jerks) | standing |
| `graze` | 3.0 s loop (head down, chewing) | 3.0 s loop (rooting) | - | optional idle variant while `!c.moving`, e.g. by `sin(g.t * 0.5 + c.seed) > 0` |
| `peck` | - | - | 1.333 s loop (two pecks) | the 2D gate: standing and `sin(g.t * 3 + c.seed) > 0.4` |
| `walk` | 0.8 s loop | 0.533 s loop | 0.333 s loop | one loop = two steps. Drive the phase from `c.walk` (one loop per 2 units of `c.walk`), not from time |
| `run` | 0.4 s loop (gallop, tail up) | 0.333 s loop | 0.267 s loop (wings flapping) | while `c.scared > 0`; same phase source (the 2D rate is x1.4) |
| `death` | 0.867 s once | 0.867 s once | 0.667 s once | stagger, roll over, one bounce; hold the last frame as the corpse |

Cow coats: recolour four materials per instance (clone the materials; the corpse can keep the coat if you match it
to the critter that died, otherwise brown as in 2D).

| coat | when | `fur` | `fur_head` | `fur_spot` | `fur_dark` |
|---|---|---|---|---|---|
| brown (the GLB's own colours) | `c.seed % 3 !== 0` | #a06a43 | #a06a43 | #f0e8d4 | #4a2c1c |
| black-and-white | `c.seed % 3 === 0` | #ece6d6 | #2a2420 | #2a2420 | #2a2420 |

Corpse looks: `charred` = swap every material for charcoal (#221c17, COLOR_0 kept) + the ember; `squish` = scale the
corpse to about (1.45, 0.4, 1.45) (the 2D sprite is drawn 1.45 x 0.6) + the blood decal; the 30-40 s fade is the engine's.

## Notes for the level-module builder

- **Ground is not in the GLB.** Build it at runtime from `g.map.fields / yards / spurs` and `trackY(x) = 98 +
  sin(x/95)*20 + sin(x/37 + 1)*4`: meadow washes (#5f913f -> #7fb04e -> #a4cb62), yards as soft dirt ellipses
  `rx 46, ry 22` (#b39466 -> #d2b888), fields as east-west furrows in three browns (#6b4a30, #8a6440, #7a583a; a
  2.33 px period lines up with the crop rows every 7 px) with a soft grassy headland, the track about 9 px wide with
  a grassy crown, spurs the same. `env_farms_stage.py` `farm()` has a working Python version of exactly this
  (`ground_col`). Scorch decals from `g.ashes` go on top.
- **Crops**: one `InstancedMesh` per (kind, variant, state). Keep crop yaw within about +-0.15 rad while standing
  (the tuft is wider along the row and the blades face south-up); for `down` yaw by `-fallA`. Standing wheat is 5
  tall: heroes (6.5) wade through it chest-deep, chickens disappear in it. Wind sway: bend by `(y / 5)^2`.
- **Fence**: segments are 8 apart and each has posts at -2 / +2, so a run has evenly spaced posts and the gate gap
  (16 px) ends cleanly on rail ends. Alternate `fence_1` / `fence_2` by seed. Fences are not solid: no collision.
- **Buildings**: the barn (23 to the ridge) and hut (18) hide what is north of them from the 52 degree camera: use the
  dither fade when the boss, a hero or the aim point is behind one. The hut's chimney wisp starts at local
  (lean, 18.9): `hut_1` (0.5, 18.9, -0.2), `hut_2` (-0.45, 18.9, -0.3) in three coordinates. Wrecks are at most 2.9
  tall and lie inside the footprint (one barn timber and the open-door straw poke up to 2 px south).
- **`down` tween**: for hay, fences and crops a quick squash to the `__down` mesh reads well; for the barn and hut
  swap at the `collapse` sound under a burst of `leaves` particles (16 of them hide the pop).
- **Off-map dressing** (the 2D game shows nothing beyond y < 0 and y > 160): `field_wheat_row` / `field_cabbage_row`
  tiled every 7 px in y (and 24 / 24 px in x) make cheap far fields that are never trampled; `scarecrow` in them;
  `windmill` + `windmill_sails` on the skyline about 100 px north of the map (spin the sails about three's Z at the
  hub, about 0.4 rad/s, faster with the map wind); hedgerow oaks and bushes from `env.glb`.
- Chickens in other levels (village, wall, city) use the same `critter_chicken.glb` / `chicken_rigid`.

## Needs from others

- Nothing blocking. `add_skel_cow.glb` / `add_skel_pig.glb` come from the adds agent and are proportioned to the same
  11 x 4 x 7 / 7 x 3.5 x 4 boxes as these animals.

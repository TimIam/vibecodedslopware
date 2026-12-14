# Adds, the real look: add_<kind>.glb

The twelve creatures the boss and its necromancers raise, in the stylized-realism look (`docs/SPEC-REAL.md`, Round 2).
Built by `blender-real/adds.py` (no hand edits) with `adds_kit.py` (builder, finisher, previews), `adds_bones.py` (the
human skeleton, its rig and clips), `adds_gear.py` (what each skeleton wears and carries), `adds_beasts.py` (cow, pig,
gnasher, spitter), `adds_necro.py` (the necromancer, his rig and clips), `adds_readme.py` (this file, generated from
the GLBs on disk). They are drop-in twins of `assets/add_<kind>.glb`; `assets/README-adds.md` is the contract and
still describes the clips, the hit frames and which rules kind plays what.

Rebuild from the worktree root:

    B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/adds.py -- --out <scratch dir> --install --readme
    # only some: add --only gnasher,necro     stills: add --shots <dir> (per kind: _close.png, _poses.png)
    node the-endgame-is-3d/tools/manifest.mjs

The script never writes straight into `assets-real/`: each file goes to `--out`, is read back and compared with its
toon twin (skin joints in order, bone hierarchy, clip names and lengths, socket names and the bones they hang on,
object names, one mesh), and only a file that matches is copied in by `--install`.

## Files

| file | what | size L x W x H (toon) | tris | materials | bones | bytes | matches toon twin |
|---|---|---|---|---|---|---|---|
| `add_gnasher.glb` | a small shaggy brute, all underbite: the boss's own breed the size of a dog. Horn nubs, small yellow eyes under a heavy brow, a fence of teeth and two tusks, a mane of locks, clawed paws | 6.1 x 4.4 x 4.4 (5.9 x 4.4 x 4.7) | 2386 | 12 | 11 | 217200 | yes |
| `add_spitter.glb` | a rooted pod that spits: a ribbed gourd of a body, a snout ending in thick wet lips ringed with thorns, veined cheek sacs, two eyes on stalks with heavy lids, a sprout, sepals and roots | 7.3 x 7.4 x 6.0 (7.1 x 7.1 x 6.0) | 2198 | 14 | 12 | 223816 | yes |
| `add_necro.glb` | the necromancer: a tall gaunt figure in rotten aubergine robes, a deep cowl with only the dark and two green lights in it, bone hands, a crooked staff with a light in a claw of twigs, a skull on the belt cord | 4.2 x 4.4 x 8.3 (7.4 x 4.9 x 8.0) | 2592 | 12 | 11 | 257336 | yes |
| `add_skeleton.glb` | a dead villager: flat cap, red neckerchief, what is left of his trousers on a rope, one shoe | 1.6 x 2.7 x 6.5 (2.4 x 2.7 x 5.7) | 2900 | 11 | 11 | 289220 | yes |
| `add_skel_tank.glb` | from a warrior: dented helm with a nasal and the stump of a crest, rusted mail shirt, a gorget and one two-lame pauldron, the round board shield (iron rim and boss, old red paint) on the left forearm | 2.1 x 3.4 x 7.1 (2.7 x 3.4 x 6.1) | 2868 | 12 | 11 | 298788 | yes |
| `add_skel_melee.glb` | from a rogue / berserker / paladin: red headband with tails, a broad notched blade with the point snapped off, a leather pauldron and baldric, belt and torn kilt, a bracer | 4.1 x 3.9 x 6.5 (4.4 x 3.0 x 5.4) | 2968 | 13 | 11 | 306876 | yes |
| `add_skel_caster.glb` | from a mage / warlock / hunter: a rotten blue robe open down the breastbone, hood up, rope belt, a gnarled staff with a purple light in its claw | 6.2 x 4.1 x 6.7 (5.5 x 3.1 x 5.7) | 2592 | 9 | 11 | 269688 | yes |
| `add_skel_healer.glb` | from a priest / druid: a rotten green robe, a wreath gone half dry, a gold stole, a green light over the open left hand | 2.5 x 3.5 x 6.5 (2.7 x 3.1 x 5.5) | 2810 | 12 | 11 | 294124 | yes |
| `add_skel_rider.glb` | the Weird Guy's skeleton: his wide felt hat with the teal band, the teal scarf with its tail down the back, a leather apron, riding boots, a big knife | 3.1 x 2.9 x 6.8 (3.3 x 3.3 x 6.0) | 2948 | 15 | 11 | 323892 | yes |
| `add_skel_king.glb` | the Bone King: a tarnished crown (one point gone, two bent) with the red stone, rags of ermine on the shoulders, the red cape in tatters, the chain of office on the ribs | 1.9 x 2.7 x 6.9 (2.8 x 3.0 x 6.2) | 2998 | 13 | 11 | 320848 | yes |
| `add_skel_cow.glb` | a cow in bones: horns, tall spines over the shoulders, a barrel of ribs, hip hooks, cloven hooves, her collar and dented brass bell | 10.5 x 3.2 x 7.0 (10.5 x 3.1 x 7.0) | 2376 | 10 | 10 | 251604 | yes |
| `add_skel_pig.glb` | a pig in bones: a big wedge of a skull with a flat snout, tusks, a deep barrel, a tail that kept its curl, the apple | 7.6 x 2.5 x 4.0 (7.3 x 2.9 x 3.8) | 2296 | 9 | 10 | 244548 | yes |

Budget (SPEC-REAL, Round 2): 2 000 to 3 000 triangles each. Sum of the twelve: 31932 (toon: 14100).

## Layout (as the toon files)

One skinned mesh `add_<kind>` on one armature `add_<kind>_rig`, facing +X, +Z up in Blender, origin on the ground under
the middle, 1 unit = 1 world px. `COLOR_0` carries each part's tint, a ground-to-top gradient, blotches, rust on iron,
tarnish on gold, dust on cloth near the ground and baked ambient occlusion (0.36 to 1.0); on bone the occlusion is
tinted, so the hollows are dirty and the high spots old ivory (`bone` is `#d0c096`, not white). No UVs, no textures,
no `fur_len`. Nothing is double-sided: cloth, hats and mail are solid shells.

## Rigs

- **Bone names, order and hierarchy are the toon ones in every file** (checked from the GLB JSON). The cow, the pig, the
  gnasher and the spitter stand on the toon armatures unchanged: `blender/adds.py` is imported and builds the rig, every
  clip and the sockets; only the mesh is new.
- **The seven human skeletons** share one rig with the toon names, moved to adult proportions (the toon rig is built
  round a head a third of the figure): 6.5 to the crown, hip joints at half the height, a skull 1.2 times life size
  and every bone about 1.45 times as thick as life so they still read at 14 px. Rest positions: `hips` 3.3, `chest`
  3.85, `head` 5.42 (the atlas), `jaw` 5.56 (the hinge), `arm_*` 4.98 / y 1.06, `hand_*` 3.9 (the elbow), `leg_*` 3.2
  / y 0.5. The clips are the toon keys (`adds_bones.human_clips`): rotations unchanged, offsets scaled with the
  height, the rise from deeper, the crumble's pile laid out again for the longer bones. Same names, lengths, loops
  and hit frames.
- **The necromancer** has the toon names on a grown figure's proportions (the toon one is a hood as wide as its
  shoulders): `hips` 3.7, `chest` 4.6, `head` 6.3, `arm_*` 5.95 / y 1.2, `hand_*` 4.7, `leg_*` 3.5, `robe` 0.02. Hood
  top 7.9, its fallen peak and the staff's claw 8.3. Clips: the toon keys re-fitted (`adds_necro.clips`).
- Skinning: bone is rigid, one bone per piece (the death clips take a skeleton apart bone by bone). Cloth, mail and
  the gnasher's and spitter's bodies are blended (waist, shoulders, elbows, hems toward the legs, neck, leg tops).
- Weapons are modelled where the idle stance holds them and carried back to the bind pose: the staffs are planted
  upright on the ground at idle and lean in the bind pose. Judge them in the clips.

## Clips (24 fps): names and lengths as the toon files

| file | clips (frames) |
|---|---|
| `add_gnasher` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-12 loop |
| `add_spitter` | attack 0-10, cast 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_necro` | attack 0-10, cast 0-12, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skeleton` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_tank` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_melee` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_caster` | attack 0-10, cast 0-12, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_healer` | attack 0-10, cast 0-12, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_rider` | attack 0-10, death 0-20, idle 0-48 loop, leap 0-6, run 0-12 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_king` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_cow` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-24 loop |
| `add_skel_pig` | attack 0-10, death 0-20, idle 0-48 loop, spawn 0-20, walk 0-12 loop |

Hit frames (unchanged):

- `gnasher`: jaws snap shut at frame 3 (0.125 s), wide open at frame 1.
- `spitter`: the glob leaves the lips at frame 3 (0.125 s), cheeks full at frame 1.
- `necro`: `attack` = RISE, staff and hand at the top at frame 3 (0.125 s); `cast` = soul steal, hand thrown at frame 3.
- `skeleton`: both hands claw and the jaw snaps at frame 3 (0.125 s).
- `skel_tank`: shield bash lands at frame 3 (0.125 s).
- `skel_melee`: the blade comes down at frame 3 (0.125 s).
- `skel_caster`: `attack` and `cast` are the same move: staff thrust, bolt leaves at frame 3 (0.125 s).
- `skel_healer`: `attack` and `cast` are the same move: the light is held high at frame 3 (0.125 s).
- `skel_rider`: knife comes down at frame 3 (0.125 s); `leap` lasts 0.25 s (rules: 0.22 s), knife down on landing.
- `skel_king`: he only heels; `attack` is a feeble two-handed grab, frame 3.
- `skel_cow`: bite: the jaw drops and the head pushes forward at frame 3, shut at frame 5.
- `skel_pig`: bite: the jaw drops and the head pushes forward at frame 3, shut at frame 5.

`spawn` rises out of the ground (the humans from 7.4 below, the necromancer 9.6), `death` crumbles, flips, deflates
or falls flat as in the toon files. In the crumble the long bones end lying on their sides; a blade or a staff may
end standing in the pile.

## Sockets

| file | node | parent bone | where |
|---|---|---|---|
| `add_necro` | `pip_1`, `pip_2` | `root` | 8.6 up, 0.8 left / right: as the toon file (the hood top is 7.9) |
| `add_necro` | `tip` | `hand_R` | the staff light: at idle 7.7 up, 0.8 forward, 1.7 to his right |
| `add_skel_caster` | `tip` | `hand_R` | the staff light: at idle 7.4 up, 1.2 forward, 1.6 to its right |
| `add_skel_healer` | `tip` | `hand_L` | the light over the left hand: at idle 4.2 up, 1.7 forward, 1.55 to its left |
| `add_gnasher` | `mouth` | `head` | the toon rig's (2.9 forward, 2.4 up) |
| `add_spitter` | `mouth` | `head` | the toon rig's (2.9 forward, 3.3 up) |

The three `tip` sockets sit in the middle of their lights (checked in the GLBs: socket position at rest = centre of
the light's mesh) and are not rotated. **The toon twins' `tip` sockets do not**: `blender/adds.py` places them while
the armature is already posed by the idle clip, so at rest they are about 3 units off their lights and carry a
rotation. Code written against the toon offset would be wrong here.

## Materials (roles; the name decides the surface, `js/look3d.js`)

- `gnasher`: `fur`, `fur_belly`, `nose`, `eye`, `pupil`, `fur_dark`, `horn`, `tooth`, `mouth`, `tongue`, `skin_gum`, `claw`
- `spitter`: `skin_pod`, `skin_pod_dark`, `lip`, `mouth`, `glow_spit`, `horn_thorn`, `skin_sac`, `sclera`, `eye`, `pupil`, `skin_wart`, `leaf`, `leaf_dark`, `root`
- `necro`: `wood`, `staff_tip`, `robe`, `robe_dark`, `rope`, `bone`, `socket`, `tooth`, `shade`, `glow_eye`, `robe_rag`, `shoe`
- `skeleton`: `bone`, `socket`, `glow_socket`, `tooth`, `shade`, `cloth`, `cloth_trim`, `rope`, `cloth_patch`, `leather`, `leather_dark`
- `skel_tank`: `bone`, `socket`, `glow_socket`, `tooth`, `metal`, `metal_dark`, `cloth_trim`, `metal_mail`, `belt`, `wood_shield`, `paint_shield`, `strap`
- `skel_melee`: `leather_dark`, `metal_dark`, `blade`, `bone`, `socket`, `glow_socket`, `tooth`, `shade`, `cloth_trim`, `leather`, `strap`, `belt`, `cloth_rag`
- `skel_caster`: `staff`, `staff_tip`, `bone`, `socket`, `glow_socket`, `tooth`, `robe`, `rope`, `robe_dark`
- `skel_healer`: `bone`, `socket`, `glow_socket`, `tooth`, `robe`, `rope`, `robe_dark`, `wood`, `leaf_dry`, `leaf`, `gold`, `hand_light`
- `skel_rider`: `leather_dark`, `metal_dark`, `blade`, `bone`, `socket`, `glow_socket`, `tooth`, `shade`, `hat`, `hat_band`, `cloth_scarf`, `belt`, `gold_dark`, `leather`, `boots`
- `skel_king`: `bone`, `socket`, `glow_socket`, `tooth`, `shade`, `gold`, `gold_hi`, `gem`, `cape`, `ermine`, `ermine_spot`, `gold_dark`, `cape_in`
- `skel_cow`: `bone`, `shade`, `hoof`, `socket`, `glow_socket`, `tooth`, `horn`, `leather`, `brass`, `brass_dark`
- `skel_pig`: `bone`, `shade`, `hoof`, `socket`, `glow_socket`, `tooth`, `apple`, `wood`, `leaf`

- Kept from the toon files because the engine reads them: the gnasher's `fur`, `fur_belly`, `fur_dark` (tinted from
  the boss's coat ramp by `bakedTint`: the modelled shading survives, the mean becomes the ramp colour) and every
  emissive role, which stays its own draw: `glow_socket` (strength 2.2), `glow_eye` (2.6), `glow_spit` (2.0),
  `staff_tip` (caster purple 2.4, necromancer green 1.4), `hand_light` (2.4).
- Renamed against the toon files, to land in a surface family: the spitter's `blob*` are `skin_pod`, `skin_pod_dark`,
  `skin_sac`, `skin_wart` (skin), its `eye_white` is `sclera`, with a new `eye` (iris) and `horn_thorn`; the tank's
  shield face `cloth_trim` is `paint_shield` on `wood_shield`; mail is `metal_mail`; blades are `blade`; the rider's
  scarf is `cloth_scarf`. `hand_light` falls in the skin family by its name (it is emissive, so it hardly matters).
- `shade` (ground family, matte dark): the inside of the rib cage of the bare skeletons, the cow and the pig (the
  ribs read as bars on a mass, not as wire), and the void in the necromancer's cowl and sleeves.

## What differs from the toon twins

- Taller and narrower: the human skeletons are 6.5 to 7.1 tall (toon 5.4 to 6.2) and the necromancer is a man's
  width (4.4, toon 4.9 with a 3.2 wide hood). Footprints as the rules have them (r 2 / 2.5 / 3).
- `skel_tank` has no weapon in the right hand, as the toon one: it bashes with the shield.
- `skel_king` wears no breastplate (toon: a gold one): crown, ermine, cape, chain. `gold_hi` is still the crown tips.
- The spitter's eyes are smaller (0.6 across on a 7 wide pod; toon 1.0).
- Material lists are longer (9 to 15 roles; the engine merges all but the emissive ones into one draw).

## Checked

- Every file against its toon twin from the GLB JSON (see the last column above).
- In the engine, real look, `tools/scenes.mjs --look real --gpu --run blender-real/adds_scene.js`: all twelve spawned beside the boss,
  idle, walking, attacking / casting, dead (the death copy), close and at the game's own camera: `"errors": []`,
  nothing missing, every kind loaded from `assets-real/`. The same scene in the toon look for comparison.
- Draw cost of that scene (boss + 12 adds on Level 1, 1280 x 720): 294 calls, 1.985 M triangles in the real look. An
  add is one draw plus one per emissive role, as its toon twin; the twelve together are 32 k triangles (toon 14 k).

## Weak spots

- At the game's own camera an add is 10 to 14 px tall. The robed ones, the tank (shield), the rider (hat), the king
  (cape), the gnasher and the spitter read by colour and mass; the bare skeleton and the bone blade are faint against
  light grass (pale thin shapes, no outline): fatter bones would stop looking like bones.
- One-bone legs (the toon rig has no knee): the skeletons walk stiff-legged. One-bone legs on the cow and the pig
  too: the drawn joints do not bend.
- The pig stands on the cow rig squashed, as in the toon file: long in the leg for a pig.
- Cloth is not simulated: capes, robes and the scarf swing only with the bones they are weighted to. In the crumble
  robes and mail stretch between the falling bones and end as a heap.
- The gnasher's coat is modelled locks, not shells: beside the boss's shell fur it is coarser.
- Mail is a plain shell with a faint ring pattern in the vertex colours; no links.
- `death` leaves a few parts a hair into the ground, as the toon clips do.

## Needs from the engine

Nothing is required: the files load and play through the existing add path. Would help:

- `world3d.js` draws the caster's and the healer's cast flash at a fixed 5.6 up and 1.5 forward. The lights are at
  the `tip` sockets (`v.tipO`, already looked up): use it for those two kinds as for the necromancer.
- Adds are drawn at scale 1 and heroes at 1.15. A raised hero's skeleton is 6.5 against his 7.4: fine as it is; if
  they should stand eye to eye, `ADD_DEFAULTS.skel_* = { scale: 1.1 }`.
- The necromancer's `staff_tip` is authored dim (1.4) because the engine adds its own glow while he casts.

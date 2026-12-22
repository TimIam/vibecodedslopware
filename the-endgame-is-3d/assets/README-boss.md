# boss.glb: the modular forest beast

Written by `the-endgame-is-3d/blender/boss.py` on every build; do not edit by hand. Nothing in the GLB was made by
hand. The rig, the plug-in interface for look options, the attachment frames and what the engine must do are in
`the-endgame-is-3d/docs/boss-rig.md`.

File: 2365728 bytes (2310 KB). 43 meshes, 53 bones (44 deform), 26 clips.

## Rebuild and preview

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/boss.py [-- --out <glb>]
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --out <dir> [--only turn,slots,poses,legs,game,report] [--look head=2,legs=1,cow=1]
```

## Meshes

Every mesh is skinned to the one armature `Boss`. Show `core` plus, for each slot, the mesh whose index is
`look[slot]`; a `limbs_*` mesh also carries `__legs<j>` and shows only when `j == look.legs`. Units: 1 = 1 world px;
the boss faces +X, Blender +Z up, its left is Blender +Y (three -Z).

Default look (`core`, `head_0_snout`, `horns_0_bull`, `neck_0_bare`, `back_0_shag`, `tail_0_tuft`, `limbs_0_claws__legs0`, `legs_0_four`): **8313 triangles** (budget 9000).

| mesh | triangles | materials | bones it rides | size x, y, z | built by |
|---|---|---|---|---|---|
| `core` | 2357 | fur fur_spot | body spine neck head coat leg_FL_up leg_FL_low ... (13) | 20.1 x 15.6 x 11.3 | boss.py |
| `head_0_snout` | 1944 | fur fur_spot skin nose horn eye sclera pupil glint mouth | body spine neck head jaw ear_L leg_FL_up ... (9) | 11.4 x 12.1 x 9.1 | boss.py |
| `head_1_cyclops` | 1113 | fur fur_spot skin nose horn eye sclera pupil glint mouth | body spine neck head jaw ear_L leg_FL_up ... (9) | 11.3 x 12.0 x 9.1 | boss_parts/heads_horns.py |
| `head_2_croc` | 1186 | fur fur_spot nose eye sclera pupil glint mouth tooth | body spine neck head jaw ear_L leg_FL_up ... (9) | 15.3 x 12.0 x 7.2 | boss_parts/heads_horns.py |
| `head_3_turtle` | 1059 | fur fur_spot eye sclera pupil glint mouth beak | body spine neck head jaw ear_L leg_FL_up ... (9) | 13.3 x 12.0 x 8.1 | boss_parts/heads_horns.py |
| `head_4_bird` | 1185 | fur fur_spot nose eye sclera pupil glint mouth beak_yellow | body spine neck head jaw ear_L leg_FL_up ... (9) | 17.7 x 12.0 x 8.1 | boss_parts/heads_horns.py |
| `head_5_booper` | 1179 | fur fur_spot nose eye sclera pupil glint mouth muzzle | body spine neck head jaw ear_L leg_FL_up ... (9) | 11.4 x 12.0 x 8.1 | boss_parts/heads_horns.py |
| `horns_0_bull` | 460 | fur fur_spot horn | head | 5.9 x 16.0 x 5.5 | boss_parts/default_parts.py |
| `horns_1_ram` | 768 | fur fur_spot horn | head | 6.5 x 14.5 x 5.8 | boss_parts/heads_horns.py |
| `horns_2_antlers` | 632 | fur fur_spot horn | head | 8.1 x 20.9 x 8.0 | boss_parts/heads_horns.py |
| `horns_4_short` | 376 | fur fur_spot horn | head | 2.8 x 12.4 x 3.7 | boss_parts/heads_horns.py |
| `neck_0_bare` | 864 | fur fur_spot | body spine neck coat | 5.9 x 16.9 x 11.7 | boss.py |
| `neck_1_mane` | 1151 | fur fur_spot | spine neck coat | 10.1 x 18.1 x 19.0 | boss_parts/neck_back.py |
| `neck_2_collar` | 735 | leather spike metal | spine neck | 2.1 x 15.4 x 13.5 | boss_parts/neck_back.py |
| `neck_3_long` | 1026 | fur fur_spot | body spine neck head coat | 9.1 x 16.9 x 11.6 | boss_parts/neck_back.py |
| `neck_4_frill` | 637 | fur fur_spot frill frill_stripe | body spine neck head coat | 5.5 x 19.1 x 15.9 | boss_parts/neck_back.py |
| `back_0_shag` | 1045 | fur fur_spot moss leaf | body spine coat | 15.4 x 15.3 x 11.8 | boss.py |
| `back_1_plates` | 1134 | fur fur_spot plate plate_light | body spine coat | 15.2 x 15.3 x 13.1 | boss_parts/neck_back.py |
| `back_2_shell` | 768 | shell shell_seam | body spine | 13.6 x 12.2 x 7.8 | boss_parts/neck_back.py |
| `back_3_mushrooms` | 1168 | fur fur_spot moss cap cap_dot stem | body spine coat | 15.6 x 15.2 x 14.0 | boss_parts/neck_back.py |
| `back_4_batwings` | 1172 | fur fur_spot claw wing wing_bone | body spine coat wing_L wing_R | 16.7 x 30.3 x 12.9 | boss_parts/neck_back.py |
| `tail_0_tuft` | 523 | fur fur_spot | body tail1 tail2 tail3 | 8.9 x 2.9 x 4.6 | boss_parts/default_parts.py |
| `tail_1_club` | 547 | fur fur_spot horn club | body tail1 tail2 tail3 | 14.3 x 8.8 x 6.9 | boss_parts/tail_limbs.py |
| `tail_2_stinger` | 531 | fur fur_spot sting | body tail1 tail2 tail3 | 11.1 x 2.8 x 10.2 | boss_parts/tail_limbs.py |
| `tail_3_whip` | 332 | fur fur_spot | body tail1 tail2 tail3 | 15.6 x 4.7 x 4.3 | boss_parts/tail_limbs.py |
| `tail_4_fox` | 1100 | fur fur_spot tail_tip | body tail1 tail2 tail3 | 15.6 x 7.2 x 6.6 | boss_parts/tail_limbs.py |
| `tail_5_switch` | 543 | fur fur_spot | body tail1 tail2 tail3 | 14.2 x 5.8 x 10.1 | boss_parts/tail_limbs.py |
| `limbs_0_claws__legs0` | 264 | claw | paw_FL paw_BL paw_FR paw_BR | 11.0 x 10.6 x 1.0 | boss_parts/default_parts.py |
| `limbs_0_claws__legs1` | 396 | claw | paw_FL paw_BL paw_ML paw_FR paw_BR paw_MR | 10.9 x 16.4 x 0.9 | boss_parts/default_parts.py |
| `limbs_0_claws__legs2` | 528 | claw | paw_FL paw_BL paw_NL paw_OL paw_FR paw_BR paw_NR paw_OR | 10.7 x 16.1 x 0.7 | boss_parts/default_parts.py |
| `limbs_1_hooves__legs0` | 640 | hoof | paw_FL paw_BL paw_FR paw_BR | 13.2 x 12.0 x 2.0 | boss_parts/tail_limbs.py |
| `limbs_1_hooves__legs1` | 672 | hoof | paw_FL paw_BL paw_ML paw_FR paw_BR paw_MR | 12.5 x 17.5 x 1.7 | boss_parts/tail_limbs.py |
| `limbs_1_hooves__legs2` | 768 | hoof | paw_FL paw_BL paw_NL paw_OL paw_FR paw_BR paw_NR paw_OR | 12.2 x 16.9 x 1.4 | boss_parts/tail_limbs.py |
| `limbs_2_talons__legs0` | 576 | talon | paw_FL paw_BL paw_FR paw_BR | 14.4 x 17.2 x 1.5 | boss_parts/tail_limbs.py |
| `limbs_2_talons__legs1` | 864 | talon | paw_FL paw_BL paw_ML paw_FR paw_BR paw_MR | 13.8 x 22.1 x 1.3 | boss_parts/tail_limbs.py |
| `limbs_2_talons__legs2` | 768 | talon | paw_FL paw_BL paw_NL paw_OL paw_FR paw_BR paw_NR paw_OR | 13.3 x 20.9 x 1.1 | boss_parts/tail_limbs.py |
| `limbs_3_tentacles__legs0` | 824 | tentacle | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (14) | 25.5 x 24.0 x 9.7 | boss_parts/tail_limbs.py |
| `limbs_3_tentacles__legs1` | 1080 | tentacle | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (20) | 23.3 x 30.8 x 9.5 | boss_parts/tail_limbs.py |
| `limbs_3_tentacles__legs2` | 1024 | tentacle | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (26) | 21.1 x 26.9 x 9.4 | boss_parts/tail_limbs.py |
| `legs_0_four` | 856 | fur fur_spot | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (14) | 14.6 x 12.0 x 6.7 | boss.py |
| `legs_1_six` | 804 | fur fur_spot | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (20) | 13.8 x 17.4 x 9.1 | boss_parts/legs.py |
| `legs_2_eight` | 1072 | fur fur_spot | body spine leg_FL_up leg_FL_low paw_FL leg_BL_up leg_BL_low ... (26) | 13.4 x 16.9 x 9.0 | boss_parts/legs.py |
| `legs_3_none` | 280 | fur fur_spot skin | body spine slug | 20.4 x 10.9 x 6.1 | boss_parts/legs.py |

Not in this build (the engine must cope with a missing mesh): `horns_3_none`.
`horns_3_none` never exists (it is nothing).

### Materials

Base colour is `baseColorFactor`; `COLOR_0` is a shade multiplier three multiplies in. `fur` and `fur_spot` are the
same colour: for Cow Skin tint `fur` to the white coat and `fur_spot` to the patch colour; otherwise tint both to
the coat.

| material | colour | used by |
|---|---|---|
| `fur` | #d29a66 | core head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (29 meshes) |
| `fur_spot` | #d29a66 | core head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (29 meshes) |
| `skin` | #d8b088 | head_0_snout head_1_cyclops legs_3_none |
| `nose` | #3a2620 | head_0_snout head_1_cyclops head_2_croc head_4_bird head_5_booper |
| `horn` | #efe0bc | head_0_snout head_1_cyclops horns_0_bull horns_1_ram horns_2_antlers ... (7 meshes) |
| `claw` | #e9dcc0 | back_4_batwings limbs_0_claws__legs0 limbs_0_claws__legs1 limbs_0_claws__legs2 |
| `eye` | #ffcf3a | head_0_snout head_1_cyclops head_2_croc head_3_turtle head_4_bird head_5_booper |
| `sclera` | #f6ecd2 | head_0_snout head_1_cyclops head_2_croc head_3_turtle head_4_bird head_5_booper |
| `pupil` | #1d1410 | head_0_snout head_1_cyclops head_2_croc head_3_turtle head_4_bird head_5_booper |
| `glint` | #ffffff | head_0_snout head_1_cyclops head_2_croc head_3_turtle head_4_bird head_5_booper |
| `mouth` | #b4443a | head_0_snout head_1_cyclops head_2_croc head_3_turtle head_4_bird head_5_booper |
| `moss` | #7fa04a | back_0_shag back_3_mushrooms |
| `leaf` | #a7c957 | back_0_shag |
| `tooth` | #efe6cc | head_2_croc |
| `beak` | #a9aea8 | head_3_turtle |
| `beak_yellow` | #f5c531 | head_4_bird |
| `muzzle` | #f3bcc2 | head_5_booper |
| `leather` | #3a2618 | neck_2_collar |
| `spike` | #e6d9b8 | neck_2_collar |
| `metal` | #d9b24a | neck_2_collar |
| `frill` | #d8673f | neck_4_frill |
| `frill_stripe` | #7e2a18 | neck_4_frill |
| `plate` | #8fb3c4 | back_1_plates |
| `plate_light` | #c7e3ee | back_1_plates |
| `shell` | #77843f | back_2_shell |
| `shell_seam` | #36401c | back_2_shell |
| `cap` | #d0432f | back_3_mushrooms |
| `cap_dot` | #f2efe2 | back_3_mushrooms |
| `stem` | #efe6cf | back_3_mushrooms |
| `wing` | #5a3d68 | back_4_batwings |
| `wing_bone` | #2a1a33 | back_4_batwings |
| `club` | #a8977a | tail_1_club |
| `sting` | #d8473a | tail_2_stinger |
| `tail_tip` | #f2efe2 | tail_4_fox |
| `hoof` | #2a2420 | limbs_1_hooves__legs0 limbs_1_hooves__legs1 limbs_1_hooves__legs2 |
| `talon` | #e8c86a | limbs_2_talons__legs0 limbs_2_talons__legs1 limbs_2_talons__legs2 |
| `tentacle` | #93619f | limbs_3_tentacles__legs0 limbs_3_tentacles__legs1 limbs_3_tentacles__legs2 |

## Bones (53)

Rest positions in GLB units, Blender axes (three: x, z, -y).

| bone | parent | head (x, y, z) | notes |
|---|---|---|---|
| `root` | none | (0.00, 0.00, 0.00) | at the origin. Only `death` rotates and moves it. |
| `body` | root | (-5.10, 0.00, 8.50) | hips. Pivots at the haunches, so `stomp` rears up about the back legs. |
| `spine` | body | (0.85, 0.00, 8.93) | chest and shoulders |
| `neck` | spine | (5.95, 0.00, 9.78) |  |
| `head` | neck | (8.16, 0.00, 9.69) | For Long neck (neck 3) the engine copies the position of `head_long` onto it (see docs/boss-rig.md). |
| `jaw` | head | (9.36, 0.00, 7.48) | lower jaw. Opening tips it down. |
| `mouth` | head | (16.18, 0.00, 7.28) | not a deform bone: the default snout's mouth tip (same place as `mouth_0`; kept for the demo engine). |
| `ear_L` | head | (8.16, 3.01, 10.99) | droopy ears (`ear_R` mirrors) |
| `tail1` | body | (-8.67, 0.00, 9.35) | `tail1` > `tail2` > `tail3` |
| `coat` | body | (-1.28, 0.00, 8.33) | the outer half of each fur lock rides it partly; moves in `death`, `walk`, `shake`, `fall`, `land` and a few more. The engine never touches it. |
| `tail2` | tail1 | (-11.05, 0.00, 10.37) |  |
| `tail3` | tail2 | (-13.26, 0.00, 10.20) |  |
| `leg_FL_up` | spine | (4.25, 3.99, 7.31) | front pair (all leg counts); the right one swipes; `leg_FR_up` mirrors |
| `leg_FL_low` | leg_FL_up | (2.89, 4.16, 4.08) | front pair (all leg counts); the right one swipes; `leg_FR_low` mirrors |
| `paw_FL` | leg_FL_low | (4.42, 4.25, 1.28) | front pair (all leg counts); the right one swipes; `paw_FR` mirrors |
| `leg_BL_up` | body | (-5.44, 3.91, 7.31) | back pair (all leg counts); `leg_BR_up` mirrors |
| `leg_BL_low` | leg_BL_up | (-3.91, 4.08, 4.16) | back pair (all leg counts); `leg_BR_low` mirrors |
| `paw_BL` | leg_BL_low | (-5.36, 4.08, 1.28) | back pair (all leg counts); `paw_BR` mirrors |
| `wing_L` | spine | (1.28, 2.21, 11.22) | wings (back 4), hinged on top of the shoulders; rest = half open. Keyed in most clips (`wing_R` mirrors). |
| `slug` | body | (-1.70, 0.00, 2.55) | the slug foot of legs 3 (None): slides fore and aft in `walk`, `evade_run`, `charge_run`, `pinned`. |
| `leg_ML_up` | body | (-0.60, 4.08, 7.14) | middle pair of six legs; `leg_MR_up` mirrors |
| `leg_ML_low` | leg_ML_up | (-0.60, 7.14, 6.12) | middle pair of six legs; `leg_MR_low` mirrors |
| `paw_ML` | leg_ML_low | (-0.43, 7.31, 1.28) | middle pair of six legs; `paw_MR` mirrors |
| `leg_NL_up` | spine | (1.11, 4.08, 7.14) | second pair of eight legs; `leg_NR_up` mirrors |
| `leg_NL_low` | leg_NL_up | (1.11, 7.14, 6.12) | second pair of eight legs; `leg_NR_low` mirrors |
| `paw_NL` | leg_NL_low | (1.28, 7.31, 1.28) | second pair of eight legs; `paw_NR` mirrors |
| `leg_OL_up` | body | (-2.21, 4.08, 7.14) | third pair of eight legs; `leg_OR_up` mirrors |
| `leg_OL_low` | leg_OL_up | (-2.21, 7.14, 6.12) | third pair of eight legs; `leg_OR_low` mirrors |
| `paw_OL` | leg_OL_low | (-2.04, 7.31, 1.28) | third pair of eight legs; `paw_OR` mirrors |
| `mouth_0` | head | (16.18, 0.00, 7.28) | not a deform bone: the mouth tip of head 0 (snout) |
| `mouth_1` | head | (16.18, 0.00, 7.28) | not a deform bone: the mouth tip of head 1 (cyclops) |
| `mouth_2` | head | (20.80, 0.00, 7.88) | not a deform bone: the mouth tip of head 2 (croc) |
| `mouth_3` | head | (18.39, 0.00, 7.48) | not a deform bone: the mouth tip of head 3 (turtle) |
| `mouth_4` | head | (22.50, 0.00, 7.78) | not a deform bone: the mouth tip of head 4 (bird) |
| `mouth_5` | head | (17.19, 0.00, 7.58) | not a deform bone: the mouth tip of head 5 (booper) |
| `head_long` | neck | (11.73, 0.00, 11.90) | not a deform bone, never animated: where `head` goes for Long neck. |

L means the boss's left, Blender +Y; every `_L` / `*L_*` bone has an `_R` twin at -Y.

## Clips (26)

Keyed every frame at 30 fps, exported sampled, linear. In place: the root does not travel. Every clip has a
rotation track for every animated bone (all ten legs, wings, slug), translation only for `root`, `body`, `coat`,
`slug` and scale only for `coat`; no other translation or scale tracks exist. Hit = seconds from the start of the
clip to the moment the ability lands (`wind` in world.js ABIL).

| clip | length | loop | hit | what |
|---|---|---|---|---|
| `idle` | 2.400 s (72 f) | yes | - | One slow breath, a look around, a left-ear flick at about 1.5-1.8 s, a lazy tail sway. |
| `walk` | 0.600 s (18 f) | yes | - | Four-beat walk with no foot sliding at 23 px/s (BOSS_SPEED): one cycle covers 13.8 px. Play at timeScale = speed / 23. |
| `swipe` | 0.500 s (15 f) | no | 0.22 | The right forepaw rears up and out (0-0.12), then rakes across the front right to left; dead ahead at the hit; swept through by 0.36; at rest by 0.5. |
| `stomp` | 1.300 s (39 f) | no | 0.85 | Rears up on the hind legs (0-0.55), hangs and trembles, drops; both forepaws land at the hit, squash through the 0.2 dur; settles by 1.3. |
| `breath` | 2.400 s (72 f) | no | 0.45 | Inhale (0-0.45); fire from 0.45 to 2.15 with the head thrust forward and the jaw wide; closes by 2.4. |
| `roar` | 1.000 s (30 f) | no | 0.35 | Gathers low (0-0.35), throws the head up with the jaw wide and shakes it to 0.8; settles by 1.0. |
| `shake` | 0.300 s (9 f) | yes | 0.00 | Wet-dog shimmy that throws the rider: starts and ends at rest, so it can repeat every Space press. |
| `hit` | 0.333 s (10 f) | no | - | A flinch: peak at 0.05, at rest by 0.33. |
| `evade_run` | 0.600 s (18 f) | yes | - | The sulky bounding gallop home on EVADE, authored at 25.3 px/s (15.2 px a cycle). |
| `death` | 1.800 s (54 f) | no | - | Staggers, sags, flops onto its right side; the last frame is the corpse pose (clamp). |
| `tail` | 0.733 s (22 f) | no | 0.30 | Tail Sweep, even strikes: cocks the tail to the left (0-0.15), whips it across behind to the right, dead astern at the hit; holds to 0.5, at rest by 0.75. Re-enter at 0.15 with tail_b. |
| `tail_b` | 0.733 s (22 f) | no | 0.30 | Tail Sweep, odd strikes: the mirror image of tail. tail(0.46) = tail_b(0.15) and the reverse. |
| `summon` | 1.000 s (30 f) | no | 0.50 | Call Adds: forepaws up (0-0.36), stamped down at the hit, bellows at the ground ahead with the tail up to 0.8; at rest by 1.0. |
| `beam_wind` | 0.900 s (27 f) | no | 0.90 | Lightning Beam charge: braces low, chin tucked, trembling harder; snaps into the firing pose over 0.72-0.9. Its last frame is beam_hold frame 0. |
| `beam_hold` | 0.400 s (12 f) | yes | - | Lightning Beam firing (loop while b.act.fired, 1.4 s): head thrust forward and level, jaw wide, shuddering. The beam starts at the mouth bone. |
| `ice` | 0.667 s (20 f) | no | 0.30 | Ice Floor: the left forepaw lifts and stamps at the hit, head dipping to it; leans on it through the 0.2 dur; at rest by 0.65. |
| `charge_wind` | 0.333 s (10 f) | no | 0.35 | Stun Charge wind-up: sinks back on the haunches, horns down, one rake of the right forepaw. Hold the last frame if the run starts late. |
| `charge_run` | 0.300 s (9 f) | yes | - | Stun Charge run (out and back), a flat-out gallop for 150 px/s; the feet do not lock to the ground at that speed. |
| `charge_leap` | 0.500 s (15 f) | no | - | The leap home (last level). Normalised: clip time = 0.5 * leap progress (b.act.jt / T); the engine lifts the model by b.act.z. Ends in the first pose of land. |
| `haste` | 0.467 s (14 f) | no | 0.00 | Zoomies: a quick buck and shake-off, at rest by 0.45. Can be layered or played once on cast. |
| `pinned` | 0.800 s (24 f) | yes | - | Pinned by a ballista bolt: heaving and scrabbling against it, head thrashing. |
| `stunned` | 1.600 s (48 f) | yes | - | Stunned (b.stunT): splayed and sagging, the head lolling in a slow circle. |
| `fall` | 0.400 s (12 f) | yes | - | Dropping in from the sky (while b.z > 0): belly down, legs paddling, fur and ears streaming up. |
| `land` | 0.600 s (18 f) | no | 0.00 | Touchdown (start it when b.z reaches 0, and after charge_leap): flat by 0.07, one bounce, at rest by 0.55. |
| `carry` | 0.600 s (18 f) | yes | - | Walk while carrying something in the jaws: same cycle as walk, head high and steady, jaw clamped at 15 degrees. |
| `carry_idle` | 2.400 s (72 f) | yes | - | Idle while carrying: same cycle as idle, jaw clamped at 15 degrees. |

## Attachment frames

Design units (what plug-ins author in) and GLB units at rest.

| what | design | GLB |
|---|---|---|
| neck seam centre (radius 4.23 / 3.60) | (9.01, 0.09, 10.36) | (7.64, 0.08, 8.78) |
| head pivot (`head` bone) | (9.60, 0.00, 11.40) | (8.16, 0.00, 9.69) |
| long-neck head pivot (`head_long`) | (13.80, 0.00, 14.00) | (11.73, 0.00, 11.90) |
| skull centre (radius 3.3 / 3.31) | (10.60, 0.00, 11.40) | (9.16, 0.00, 9.69) |
| default mouth tip | (17.60, 0.00, 9.00) | (16.18, 0.00, 7.28) |
| eye centre, left | (12.22, 1.43, 12.56) | (10.79, 1.43, 10.85) |
| horn root, left | (8.70, 2.00, 14.20) | (7.26, 2.01, 12.50) |
| tail root | (-9.40, 0.00, 10.60) | (-7.99, 0.00, 9.01) |
| saddle (weak spot) top | (-1.50, 0.00, 14.58) | (-1.28, 0.00, 12.39) |
| wing hinge, left | (1.50, 2.60, 13.20) | (1.28, 2.21, 11.22) |
| wing bone tip, left | (-1.50, 9.50, 16.00) | (-1.28, 8.07, 13.60) |
| paw FL, legs 0 (size 1.00) | (6.00, 5.00, 1.05) | (5.10, 4.25, 0.89) |
| paw BL, legs 0 (size 1.00) | (-5.60, 4.80, 1.05) | (-4.76, 4.08, 0.89) |
| paw FL, legs 1 (size 0.86) | (6.00, 5.00, 0.90) | (5.10, 4.25, 0.77) |
| paw ML, legs 1 (size 0.86) | (0.30, 8.60, 0.90) | (0.26, 7.31, 0.77) |
| paw BL, legs 1 (size 0.86) | (-5.60, 4.80, 0.90) | (-4.76, 4.08, 0.77) |
| paw FL, legs 2 (size 0.72) | (6.00, 5.00, 0.76) | (5.10, 4.25, 0.64) |
| paw NL, legs 2 (size 0.72) | (2.30, 8.60, 0.76) | (1.96, 7.31, 0.64) |
| paw OL, legs 2 (size 0.72) | (-1.60, 8.60, 0.76) | (-1.36, 7.31, 0.64) |
| paw BL, legs 2 (size 0.72) | (-5.60, 4.80, 0.76) | (-4.76, 4.08, 0.64) |

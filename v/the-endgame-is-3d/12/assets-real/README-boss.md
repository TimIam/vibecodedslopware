# boss.glb (real look): the forest beast in stylized realism

Written by `the-endgame-is-3d/blender-real/boss.py` on every build; do not edit by hand. The twin of
`assets/boss.glb`: the same armature, clips, mesh node names, extras and sockets (contract:
`docs/boss-rig.md`, `assets/README-boss.md`), so `js/boss3d.js` runs it unchanged. Art contract: `docs/SPEC-REAL.md`.

File: 8249152 bytes (8056 KB). 43 meshes, 53 bones, 26 clips.

## What it is

A huge shaggy forest beast, part highland bull, part bear: a deep chest hung between short pillar legs, a hump
over the shoulders sloping to a round rump, a broad skull with a brow ridge over small amber eyes, a long heavy
snout with a wet nose leather, tusks from the lower jaw, ridged horns with dark worn tips, heavy four-toed paws
with claws, and the moss saddle with its sprout on the back.

- **Body** (`core`, `head_0_snout`, `legs_0_four`): one surface sculpted from signed-distance primitives
  (`boss_parts_real/body.py`: ribcage, barrel, rump, hump, neck crest, brisket, dewlap, shoulder blades, upper
  arms, triceps, forearms, wrists, haunches, thighs, stifles, gaskins, hocks, heels, paws with toes, skull, poll,
  cheek bones, snout, bridge, flews, brow ridges, orbits, the roof of the mouth), meshed with surface nets and
  decimated; then dealt out to the three meshes along shared edges, as the toon body is, so the default look has no
  seam and the core is closed under any other head or legs. The legs are cut at the elbow and the stifle (z 5.3
  design units; the toon cut is at 6.9), so the core keeps the upper arms and thighs.
- **Skinning**: up to 4 influences; torso bones by distance, the head rigid ahead of the neck (eyes, teeth and
  horns do not slide on it), each leg blended over shoulder / hip, elbow / stifle and wrist / hock; the jaw blends
  into the head at its hinge; ears blend at the root; hanks ride the `coat` bone at their ends as the toon locks do.
- **Coat**: `fur` and `fur_spot` carry `fur_len` = 1.45 (material extras) and every mesh that wears them has a UV
  map: u = fur length as a share of `fur_len` (1 on the back, hump, neck and flanks; shorter down the legs; about
  0.1 on the muzzle; 0 on lids, lips and caps), v = how much it hangs (0.25 on top of the back, 1 under the belly).
  The big shapes are modelled as **hanks** (`boss_parts_real/coat.py`): one to three slender strands that leave
  the coat together, wind round each other and taper to points of their own (45 triangles a strand): the skirt
  and belly fringe (`core`), the shag over
  the hump and shoulders (`core`), the mane and chest bib (`neck_0_bare`), the back (`back_0_shag`), forelock,
  cheek ruffs, beard, brow tufts and ear fringes (`head_0_snout`), elbow and hock feathers and fetlocks
  (`legs_0_four`), the tail fringe and tassel (`tail_0_tuft`), a collar at each horn root (`horns_0_bull`).
- **Vertex colours** (`COLOR_0`, linear, 0.34 to 1): baked ambient occlusion (`common_real.bake_ao` over the
  default look; each other part against the core) times the coat shade: darker underside and legs, sun-bleached
  topline, mottling, a paler muzzle, dark rims to the eyes, nose and lips, mud on the paws; hanks run from a shaded
  root to a bleached end; horns are stained at the root, ridged, dark at the tip.
- **The other look options** (round 2) are `boss_parts_real/{heads,horns,necks,backs,tails,limbs,legs}.py`:
  every part of `blender/boss_parts/` made again for this look under the same name, bones and mouth tip,
  none over 6 000 triangles. See "The other look options" below.

## Rebuild

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender-real/boss.py [-- --out <glb>] [--preview <dir> --only turn,face,poses,slots,small]
node the-endgame-is-3d/tools/manifest.mjs
```

Under a minute (the body surface and every sculpted part are cached in the temp folder by the hash of their
source; `--no-cache` rebuilds them: about three minutes). Looking at one look close up:
`--preview <dir> --only look --look "head=2,horns=1;neck=3" --views face,front,hero,rear,top,side,feet,tail [--pose roar:0.45]`;
`--slots head,neck` limits the slot sheets; `--mods heads,tails` builds only those real part modules (the rest
fall back to the toon code). `--out` elsewhere writes the README next to that file. The script runs `blender/boss.py` section by section in
its own namespace for the rig, the part modules, the clips and the exporter, so a change there is picked up here;
it stops if that script's sections are renamed.

## Checked against the toon twin on this build

- clips: names: same
- clips: lengths: same
- skin joints: same
- mesh nodes: same
- bone rest positions: same
- mesh extras: same
- rig extras: same
- animation channels: same

## Meshes

Default look (`core`, `head_0_snout`, `horns_0_bull`, `neck_0_bare`, `back_0_shag`, `tail_0_tuft`, `limbs_0_claws__legs0`, `legs_0_four`): **46868 triangles** (budget 35 000 to 50 000).

| mesh | triangles | toon twin | materials | fur UV | built by |
|---|---|---|---|---|---|
| `core` | 17445 | 2357 | fur fur_spot | yes | blender-real/boss.py |
| `head_0_snout` | 11637 | 2116 | fur fur_spot nose eye sclera pupil glint mouth tooth tongue | yes | blender-real/boss.py |
| `head_1_cyclops` | 5954 | 1041 | fur fur_spot nose eye sclera pupil glint mouth tooth tongue | yes | blender-real/boss_parts_real/heads.py |
| `head_2_croc` | 5666 | 1110 | fur fur_spot eye sclera pupil glint mouth tooth tongue | yes | blender-real/boss_parts_real/heads.py |
| `head_3_turtle` | 5880 | 911 | fur fur_spot eye sclera pupil glint mouth tongue beak | yes | blender-real/boss_parts_real/heads.py |
| `head_4_bird` | 5901 | 1037 | fur fur_spot eye sclera pupil glint mouth tongue beak_yellow | yes | blender-real/boss_parts_real/heads.py |
| `head_5_booper` | 5946 | 1091 | fur fur_spot eye sclera pupil glint mouth tongue muzzle | yes | blender-real/boss_parts_real/heads.py |
| `horns_0_bull` | 1366 | 460 | fur fur_spot horn | yes | blender-real/boss_parts_real/parts.py |
| `horns_1_ram` | 2774 | 768 | fur fur_spot horn | yes | blender-real/boss_parts_real/horns.py |
| `horns_2_antlers` | 1892 | 632 | fur fur_spot horn | yes | blender-real/boss_parts_real/horns.py |
| `horns_4_short` | 1226 | 376 | fur fur_spot horn | yes | blender-real/boss_parts_real/horns.py |
| `neck_0_bare` | 3645 | 864 | fur fur_spot | yes | blender-real/boss.py |
| `neck_1_mane` | 5040 | 1151 | fur fur_spot | yes | blender-real/boss_parts_real/necks.py |
| `neck_2_collar` | 4411 | 735 | fur fur_spot leather spike metal | yes | blender-real/boss_parts_real/necks.py |
| `neck_3_long` | 4258 | 1026 | fur fur_spot | yes | blender-real/boss_parts_real/necks.py |
| `neck_4_frill` | 4042 | 637 | fur fur_spot frill frill_stripe | yes | blender-real/boss_parts_real/necks.py |
| `back_0_shag` | 2370 | 1045 | fur fur_spot moss leaf | yes | blender-real/boss.py |
| `back_1_plates` | 4590 | 1134 | fur fur_spot plate plate_light | yes | blender-real/boss_parts_real/backs.py |
| `back_2_shell` | 4316 | 768 | fur fur_spot shell shell_seam | yes | blender-real/boss_parts_real/backs.py |
| `back_3_mushrooms` | 5482 | 1168 | fur fur_spot moss cap cap_dot stem | yes | blender-real/boss_parts_real/backs.py |
| `back_4_batwings` | 5543 | 1172 | fur fur_spot claw wing wing_bone | yes | blender-real/boss_parts_real/backs.py |
| `tail_0_tuft` | 1537 | 523 | fur fur_spot | yes | blender-real/boss_parts_real/parts.py |
| `tail_1_club` | 3375 | 547 | fur fur_spot horn club | yes | blender-real/boss_parts_real/tails.py |
| `tail_2_stinger` | 1594 | 531 | fur fur_spot sting | yes | blender-real/boss_parts_real/tails.py |
| `tail_3_whip` | 975 | 332 | fur fur_spot | yes | blender-real/boss_parts_real/tails.py |
| `tail_4_fox` | 4950 | 1100 | fur fur_spot tail_tip | yes | blender-real/boss_parts_real/tails.py |
| `tail_5_switch` | 1736 | 543 | fur fur_spot | yes | blender-real/boss_parts_real/tails.py |
| `limbs_0_claws__legs0` | 1120 | 264 | claw | - | blender-real/boss_parts_real/parts.py |
| `limbs_0_claws__legs1` | 1680 | 396 | claw | - | blender-real/boss_parts_real/parts.py |
| `limbs_0_claws__legs2` | 2240 | 528 | claw | - | blender-real/boss_parts_real/parts.py |
| `limbs_1_hooves__legs0` | 1920 | 640 | hoof | - | blender-real/boss_parts_real/limbs.py |
| `limbs_1_hooves__legs1` | 2520 | 672 | hoof | - | blender-real/boss_parts_real/limbs.py |
| `limbs_1_hooves__legs2` | 2880 | 768 | hoof | - | blender-real/boss_parts_real/limbs.py |
| `limbs_2_talons__legs0` | 3744 | 576 | talon | - | blender-real/boss_parts_real/limbs.py |
| `limbs_2_talons__legs1` | 4608 | 864 | talon | - | blender-real/boss_parts_real/limbs.py |
| `limbs_2_talons__legs2` | 3520 | 768 | talon | - | blender-real/boss_parts_real/limbs.py |
| `limbs_3_tentacles__legs0` | 4320 | 824 | tentacle | - | blender-real/boss_parts_real/limbs.py |
| `limbs_3_tentacles__legs1` | 3756 | 1080 | tentacle | - | blender-real/boss_parts_real/limbs.py |
| `limbs_3_tentacles__legs2` | 3512 | 1024 | tentacle | - | blender-real/boss_parts_real/limbs.py |
| `legs_0_four` | 7748 | 856 | fur fur_spot skin | yes | blender-real/boss.py |
| `legs_1_six` | 4660 | 804 | fur fur_spot | yes | blender-real/boss_parts_real/legs.py |
| `legs_2_eight` | 5420 | 1072 | fur fur_spot | yes | blender-real/boss_parts_real/legs.py |
| `legs_3_none` | 2886 | 280 | fur fur_spot skin | yes | blender-real/boss_parts_real/legs.py |

### The other look options

How they are made (`boss_parts_real/kit.py` is what they share: sculpting with a disk cache, tubes with their own
cross-sections, mesh splitting along a line, eyes, scutes, colours):

- **Heads** (`heads.py`): each is the beast's own skull with another face. The head's surface is sculpted again
  from the body's own field (the default snout cut away, the new face blended in), so brow, cheek and muzzle are one
  surface; behind x = 9.8 (design) the faces are the body's own and share the neck seam with the core, as the default
  head does. Real eyes (`kit.eye`), the default ears, two ruff hanks a side. Upper halves ride `head`, lower halves
  `jaw` (blended at the hinge); mouth tips are the toon ones.
  `head_1_cyclops`: a higher, wider cranium, ONE orbit in the middle under one brow ridge, an eye twice the default
  size; the default snout, jaw, nose and tusks at fewer triangles. `head_2_croc`: a long flat snout pinched behind
  its end, lips swelling over the big teeth, eyes with slit pupils in turrets on top of the head, keeled scutes down
  the snout, 60 teeth; the snout is bare scaled hide but stays `fur` (u = 0), so it takes the coat colour as in 2D.
  `head_3_turtle`: a snapping turtle's hooked horn shield (`beak`) over a blunt furred face, a ridge down its
  middle, a notch behind the hook, growth bands in `COLOR_0`. `head_4_bird`: a wader's long bill
  (`beak_yellow`), culmen ridge, nostril grooves, dark tip; a crest of five hanks. Both have round dark eyes.
  `head_5_booper`: a cow's broad bare muzzle pad (`muzzle`) with comma nostrils and a groove down the lip, cut from
  the same surface as the furred skull along a clean line; default eyes; chin whiskers.
- **Horns** (`horns.py`): `horns_1_ram` a keeled 1.3-turn spiral with a growth ring every second edge loop, a flat
  front face, dark grooves; `horns_2_antlers` a burr, a beam and five tines, rough brown beams with polished
  points; `horns_4_short` stubby, ringed at the root, the last quarter dark. All have the bull horns' fur collar.
- **Necks** (`necks.py`): `neck_1_mane` a sleeve of full-length shell fur round the neck and shoulders under 36
  dark hanks in three rows and a bib; `neck_2_collar` a strap with raised stitched edges, nine iron spikes on
  riveted plates, a brass tag on a ring, the fur squeezed out over both edges; `neck_3_long` sculpted in the long
  pose (crest, windpipe, neck muscles, the back of the skull), a mane down the nape, the default ruff kept at the
  shoulders: it is stored folded (long=True), so it has no baked AO; `neck_4_frill` a pleated, scalloped, scaled
  membrane (two-sided) between 13 cartilage rods that end in points, on a fleshy root.
- **Backs** (`backs.py`): `back_1_plates` five fluted leaf plates with chipped edges and a paler middle
  (`plate_light`), each in a mound of hide with hanks, knobs of bone between; `back_2_shell` 39 scutes stepped in
  growth rings between grooved seams, a flaring rim with a lip, the coat pressed out under it; `back_3_mushrooms`
  five fly agarics (open, flat, young) and three small ones with bulb, skirt, gills, wavy caps and flaking warts,
  moss cushions; `back_4_batwings` arm, forearm, three knuckled fingers and a thumb claw per wing, the membrane in
  five sagging, scalloped, veined panels (two-sided), fur over the shoulder.
- **Tails** (`tails.py`): `tail_1_club` a sculpted mass of knobbed, cracked bone with ten curved horn spikes on
  bosses; `tail_2_stinger` eight keeled joints that lap over each other, bristles at the joints, a bulb drawn out
  into a hook; `tail_3_whip` fur thinning to ringed bare hide and a dark lash; `tail_4_fox` a lumpy plume under
  full-length shell fur and 33 hanks, white tip (`tail_tip`); `tail_5_switch` knuckled, with a long dark tuft
  (`fur_spot`).
- **Limbs** (`limbs.py`, once per paw for four, six and eight legs): `limbs_1_hooves` a sculpted cloven hoof
  (cleft, heel bulbs, slanted coronet, growth rings, worn edge) and two dewclaws; `limbs_2_talons` three scaled
  toes forward and one behind (two with eight legs), knuckles, hooked claws; `limbs_3_tentacles` (hides the legs)
  an octopus arm from the hip to a curled tip, mottled above, pale below, suckers under the part on the ground.
- **Legs** (`legs.py`): `legs_1_six`, `legs_2_eight`: the front and back pairs are the default lower legs
  sculpted again from `body.py`'s own muscles and paws at fewer triangles and drawn thinner (the rig's LEG_SCALE);
  the inner pairs are splayed legs of the same build (thigh out of the flank, knee, shin, calf, hock, the same
  four-toed paw); all skinned over hip, knee and ankle, with a tuft at the knee and a fetlock. `legs_3_none`: a
  slug's foot that swallows the leg stumps, folded where it bunches, a ruffled skirt on the ground trailing to a
  point, the coat thinning to bare mottled `skin` along a ragged line.

### Materials

The name decides the surface in the engine (`js/look3d.js`). `fur`, `fur_spot` and `tail_tip` carry `fur_len`.

| material | colour | surface | used by |
|---|---|---|---|
| `fur` | #c48f55 | fur | core head_0_snout head_1_cyclops head_2_croc ... (31 meshes) |
| `fur_spot` | #c48f55 | fur | core head_0_snout head_1_cyclops head_2_croc ... (31 meshes) |
| `skin` | #8a6a56 | skin | legs_0_four legs_3_none |
| `nose` | #4a3b38 | gloss | head_0_snout head_1_cyclops |
| `horn` | #dccba0 | bone | horns_0_bull horns_1_ram horns_2_antlers horns_4_short tail_1_club |
| `claw` | #c9bc9e | bone | back_4_batwings limbs_0_claws__legs0 limbs_0_claws__legs1 limbs_0_claws__legs2 |
| `eye` | #d49a32 | gloss | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `sclera` | #d8cfbb | gloss | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `pupil` | #1c1613 | gloss | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `glint` | #fff6e0 | glow | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `mouth` | #8f3f3a | gloss | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `moss` | #5d7a38 | leaf | back_0_shag back_3_mushrooms |
| `leaf` | #86a548 | leaf | back_0_shag |
| `tooth` | #d9cfb2 | bone | head_0_snout head_1_cyclops head_2_croc |
| `tongue` | #b56a66 | gloss | head_0_snout head_1_cyclops head_2_croc head_3_turtle ... (6 meshes) |
| `beak` | #96907e | bone | head_3_turtle |
| `beak_yellow` | #c7a03a | bone | head_4_bird |
| `muzzle` | #c59a98 | skin | head_5_booper |
| `leather` | #4a3526 | leather | neck_2_collar |
| `spike` | #cdc2a4 | metal | neck_2_collar |
| `metal` | #b09a6c | metal | neck_2_collar |
| `frill` | #b3603f | fur | neck_4_frill |
| `frill_stripe` | #6c2f20 | fur | neck_4_frill |
| `plate` | #7f8a8c | bone | back_1_plates |
| `plate_light` | #aab2ac | bone | back_1_plates |
| `shell` | #66703a | stone | back_2_shell |
| `shell_seam` | #3b4224 | stone | back_2_shell |
| `cap` | #a53d2e | cloth | back_3_mushrooms |
| `cap_dot` | #d8d2c2 | cloth | back_3_mushrooms |
| `stem` | #cdc4ac | wood | back_3_mushrooms |
| `wing` | #5c4962 | skin | back_4_batwings |
| `wing_bone` | #34283a | bone | back_4_batwings |
| `club` | #8b7c66 | wood | tail_1_club |
| `sting` | #a5443b | metal | tail_2_stinger |
| `tail_tip` | #d8d2c4 | fur | tail_4_fox |
| `hoof` | #3b342f | bone | limbs_1_hooves__legs0 limbs_1_hooves__legs1 limbs_1_hooves__legs2 |
| `talon` | #b7a268 | bone | limbs_2_talons__legs0 limbs_2_talons__legs1 limbs_2_talons__legs2 |
| `tentacle` | #7b5c86 | skin | limbs_3_tentacles__legs0 limbs_3_tentacles__legs1 limbs_3_tentacles__legs2 |

## What differs from the toon twin

- Geometry, materials (same role names, real colours; two more: `tooth` for the tusks and teeth, which were `horn`,
  and `tongue`), a UV map on furred meshes, `fur_len` on the fur materials, `look: "real"` on the armature node.
- The default eyes are smaller (radius 0.58 design units against 1.08) and sit further out under the brow, at
  (12.50, +-1.59, 12.01) design. The other heads seat their own eyes on their own skulls.
- Which materials a part wears: every head has `eye`, `tooth` or `tongue` where the toon one had not; the turtle and
  bird no longer use `nose`; the cyclops no longer uses `skin` or `horn`. No material name is new in round 2.
- The legs mesh starts at the elbow / stifle, not above it; the core carries the upper legs.
- Bones, rest positions, clips, hit frames, mesh names, extras, mouth sockets, `head_long`: the same (see above).

## Known weak spots

- Without the engine's shell fur (Blender previews, or a quality tier that hides the shells) the hanks are bare
  tapering strands and read as quills; the model is made for the shells.
- The body under the coat is smooth: masses and joints, no fine muscle cuts, no pads under the paws, plain teeth.
- The eyes are small by request and go dark when the face is in shadow.
- In `death` the `coat` bone squeezes the hank ends in (the toon clip does that to drape its locks), which thins
  the hanks; ambient occlusion is baked in the rest pose (the lip keeps a faint mark where each tusk rests).
- The other look options: beaks, hooves, the club and the slug are sculpted and decimated, so their edges are soft
  (no hard cutting edges); the croc's scales are vertex colours and 44 scutes, not a full scale pattern; the Long
  neck is a thick trunk and has no baked AO; the frill and the wings are rigid sheets (no flex in the clips); talons
  and hooves sit over the default paw's toes rather than replacing them; the inner legs of six and eight legs
  leave the flank without a shoulder; the tentacles' suckers only show where the tip curls up.
- `legs_1_six` / `legs_2_eight` front and back legs are thinner than the core's stumps they hang from (the rig
  scales paws by 0.86 / 0.72): the step is under the skirt and the stump's fur.

## Needs from the engine

- **The UV map is in glTF space**: `TEXCOORD_0.x` = fur length share, `TEXCOORD_0.y` = hang, as `js/fur3d.js` reads
  them (in Blender the map holds 1 - hang, because the exporter flips v). Meshes without fur have no useful UVs.
- **Shell fur draws on the hanks too** (they wear `fur`, u about 0.4 at the root to 0.15 at the end), which is what
  makes them read as hair in the engine. In Blender previews, with no shells, they look like quills.
- **The coat is dark on its shadow side**: the shell shader takes the skin down to 0.42 under the coat and the
  scene shadows and AO come on top, so the side away from the sun goes near black. The vertex colours are already
  light (0.9 mid coat, AO strength 0.42); a little more fill or a higher floor in the shell ramp would show the face
  when the sun is behind the boss.
- **A white coat** (Cow Skin, or the palest fur colour) comes out blue-grey for the same reason: the white is
  shaded down inside the coat and lit by the sky.
- **Horns and claws** (bone family) pick up the green of the ground and the blue of the sky in shade and lose
  their own ivory and their dark tips (the tips are in `COLOR_0`, down to 0.4). Less environment on bone would help.
- **Fur under caps**: the fans that close the core under the default head and legs have u = 0 (neck) and 0.45
  (leg stumps), so nothing pokes through the head; nothing to do unless shells are made thicker than `fur_len`.
- **`tooth` and `tongue`** are new role names (bone and gloss families by the table, so they already map).
- **`glint`** is in the glow family and has a small emission (0.3): if the bloom makes the eye catch-lights flare,
  drop the emission for the role or tell me to remove the two spheres.
- **Seat height**: the bare hump tops out at about 14.6 model units (the toon back at 12.9), the hanks on it a little higher; `SEAT_MAX` is 15.6.
- **Role names kept from the toon twin that fall in the wrong family** (names are the contract, so they are
  unchanged): `club` (the tail club is bone, but the prefix is wood: grain on it), `sting` (chitin, comes out as
  metal), `cap` / `cap_dot` (toadstool caps and warts: cloth weave; `mushroom` is leaf) and `stem` (toadstool
  stems and gills: wood). An exact-name rule for the boss, or leave to rename them (`bone_club`, `claw_sting`,
  `mushroom_cap`, `mushroom_dot`, `mushroom_stem`), would fix it.
- **Two-sided sheets** (`frill`, `wing`) are modelled with both sides (0.1 to 0.14 apart), so they need no
  DoubleSide. The frill is in the fur family without `fur_len`: no shells grow on it.
- **`beak`, `beak_yellow`, `plate`, `hoof`, `talon`** (bone) take a strong blue from the sky on top; their own
  colour and the bands in `COLOR_0` read best with less environment on bone (as for horns, above). `plate` and
  `beak` were made less blue here for that reason (#7f8a8c, #96907e).
- **Seat height**: the highest point of each back in the bind pose, model units: shell 15.5, wings 16.3 (the wrist),
  toadstool caps 17.0, plate tips 17.9 (default back: 15.9 at the sprout; `SEAT_MAX` is 15.6).
- `sclera` now shows round the dark iris of the turtle and bird eyes (`eye` with a dark `COLOR_0`); all heads
  use `eye`, `sclera`, `pupil`, `glint` as the default head does.
- Coat tint and Cow Skin work as before: `fur` and `fur_spot` are one colour (#c48f55, the light end) and
  `COLOR_0` shades it; a third of the coat faces are `fur_spot`.

# Heroes, the real look: hero_<class>.glb

The nine hero classes in the stylized-realism look (`docs/SPEC-REAL.md`). Built by `blender-real/heroes.py` with the kit
in `blender-real/heroes_kit.py` (no hand edits). They are drop-in twins of `assets/hero_<class>.glb`
(`assets/README-heroes.md` is the contract): same file names, armature `hero_rig`, the same ten bones, the same nine
clips at the same lengths and hit frames, origin at the feet, facing +X, weapons in the same hands.

Rebuild from the worktree root:

    "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender-real/heroes.py
    # only some:      ... heroes.py -- mage warlock
    # with stills:    ... heroes.py -- --shots <dir> [--poses [clip,clip]] [--noexport] [--stats]
    node the-endgame-is-3d/tools/manifest.mjs

Preview renders from the GLBs (re-imports every file, so it doubles as an import check; writes `import_report.json`):

    blender --background --factory-startup --python the-endgame-is-3d/blender-real/heroes_preview.py -- <outdir> [lineup|poses|all] [clip,clip]

`lineup` gives all nine from the front, the back, and small from the game's camera (52 degrees up, a hero about 35 px
tall, also enlarged four times); `poses` gives one sheet per clip with all nine at its key frame.

## Layout

Each file holds one skinned mesh `hero_<class>` and one armature `hero_rig`, as the toon files do. One mesh, 12 to 18
materials (the engine merges them into one draw, `mergeSkinnedParts`). `COLOR_0` carries each part's tint, a
ground-to-top gradient, uneven dye, road dust below the knee and baked ambient occlusion (0.36 to 1.0). No UVs, no
textures. Nothing is double-sided: cloth has real thickness, because the merged hero is drawn front faces only.

## Rig

The toon rig's ten bones, same names and hierarchy, moved to adult proportions, **plus two**: `shin_L` (child of
`leg_L`) and `shin_R` (child of `leg_R`), a knee. Every clip keys all twelve bones (rotation, location, scale) on every
key, so nothing is left stale in a cross-fade.

`root` (feet) > `hips` > `chest` > `head`, `arm_L` > `hand_L`, `arm_R` > `hand_R`; `hips` > `leg_L` > `shin_L`,
`leg_R` > `shin_R`. `hand_*` is the forearm and the hand (its pivot is the elbow), as in the toon rig; weapons, the
shield and the bow ride on it rigidly.

Skinning is smooth: weights are functions of the rest position, blended across the waist, the neck, the shoulders,
the elbows, the hips and the knees (up to 4 influences). Skirts and robes follow the hips at the waist and more and
more of each leg toward the hem; capes follow the chest, then the hips, then a little of the legs.

Proportions: about 6.3 heads tall, 6.4 to the top of the skull (the warrior 1.08 times that, as in the toon look);
crotch at 46 % of the height, shoulders about 2.6 wide, hands and boots a little oversized. With hats: warrior 7.95
(the crest), priest 7.5, druid 8.5 (antler tips), mage 8.1, warlock 6.95, hunter 7.3, paladin and berserker 6.6 to
6.75, rogue 6.7. The engine's 1.15 still applies on top.

## Clips (24 fps): unchanged names, lengths, loops and hit frames

| clip | frames | loop | what changed against the toon clip |
|---|---|---|---|
| idle | 0–48 | yes | the same breath and sway, smaller |
| walk | 0–24 | yes | a real stride: the knee bends as the leg swings through; staff and shield arms stay quiet |
| run | 0–16 | yes | still the panic run (leaning, arms flung up); knees lift; staff classes carry the staff upright and flail one arm; long robes take shorter strides so the heels stay under the hem |
| attack_melee | 0–18 | no | the blow lands on frame 9 (dual wielders on 7 and 10), now with a step and the weight behind it |
| attack_ranged | 0–20 | no | hunter: the bow comes up, drawn to the cheek on 10, loosed on 12. Others: a thrust of the staff and an open palm on 9 |
| cast | 0–24 | yes | left hand out, staff held up, a small float |
| heal | 0–24 | yes | arms raised wide, face up |
| stunned | 0–24 | yes | head and chest wobble, knees soft; staff classes lean on the staff |
| death | 0–24 | no | knocked flat on the back by frame 14, a small bounce, still. The forearms roll so weapons lie on the ground; the warrior's shield arm is solved so the shield ends face up. The root sits 0.58 to 0.72 up (times the figure's scale): the depth of the back |

The idle stance (the base pose added under every key) is per class (`heroes_kit.base_pose`): weapons are modelled as
they should sit in that stance and carried back to the bind pose, so a staff is planted upright on the ground at idle
and looks odd in the bind pose (it lies forward): do not judge the bind pose.

## Materials (roles; the name decides the surface, `js/look3d.js`)

- `cloth_main`: the class colour, authored exactly at the 2D PAL hex (warrior `#a9b4c2`, priest `#f2efe2`, druid
  `#e8892e`, rogue `#e8d23a`, berserker `#d8473a`, paladin `#ee8fbf`, mage `#5b8cff`, warlock `#a463e0`, hunter
  `#58b84a`). It is always cloth: tabards, robes, hoods, cloaks, the kilt.
- `cloth_trim`, `cloth_dark`, `cloth_under` (cloth); `skin`, `skin_lip` (skin); `hair`, `hair_crest`, `fur`, `feather`
  (fur family); `leather`, `leather_dark`, `leather_grip`, `belt`, `strap`, `boots` (leather); `metal`, `metal_dark`,
  `metal_mail`, `blade` (metal); `gold`; `wood`, `staff` (wood); `horn`, `bone`; `leaf`, `leaf_dark`; `rope` (thatch);
  `painted_shield`, `painted_trim`, `paint_war` (plaster: the shield's quarters, war paint); `shadow_visor` (ground: a
  matte black for the helm's sight and breaths, the skull's sockets).
- Eyes: `sclera` and `eye` (gloss), about life size (the white 0.17 wide on a 0.86 wide head). **No `eye_hi`**, no
  `blush`, no `mouth`: the engine's `closeEyes` finds nothing to fold away, squashes `eye` to a slit and inks
  `sclera`, which is right. The warrior has no eyes (closed helm).
- Glows, emission set (strength 2.0 to 2.2): `glow_frost` (the mage's crystal), `glow_shadow` (the warlock's orb),
  `glow_holy` (the priest's staff heart and mitre gem, the paladin's circlet gem and hammer), `glow_nature` (the
  druid's bud).

Class-coloured **metal** was not used: the paladin's pink is the tabard and the cape (cloth), his plate is steel
with gilt (`gold`) pauldrons, trims and bands. Pink enamel as `metal*` would reflect the sky and read steel, and as
`cloth_main` it would get a weave on a hard plate; a pink tabard over the plate reads best small.

## The classes

| class | triangles | materials | what he is | against the toon twin |
|---|---|---|---|---|
| warrior | 6 110 | 16 | full plate over mail (cuirass, fauld, tassets, pauldrons with lames, couters, vambraces, cuisses, knee cops, greaves, sabatons), a closed helm with a dark sight, brow band, comb and a red horsehair crest, a steel-grey tabard with a red hem, belt and pouch, a round shield (painted quarters, steel rim, boss, rivets) on the left forearm, a broadsword | no face (the helm is closed); the shield is strapped to the forearm, turned to the front |
| priest | 5 490 | 12 | white alb to the ankles with a gold hem band, a wide gold-bordered chasuble with orphreys front and back, a stole, a mitre with a glowing gem and lappets, a tall gilt staff with a sun disc and a glowing heart | the halo is gone (the staff's sun and the mitre's gem glow instead); a tall staff, not a short wand |
| druid | 6 246 | 18 | a hide hood with big antlers and a fringe of leaves, an orange tunic to the knee with a short cape of the same cloth under two rows of leaves, rope belt, pouches, herbs, leather bracers, fur-cuffed boots, a beard, a gnarled crook holding a glowing bud | hooded, bearded |
| rogue | 5 734 | 16 | a deep yellow hood with a tail, cowl and short ragged cloak, a wound scarf mask to the eyes, dark leathers with a boiled-leather chest, a baldric of throwing knives, a yellow sash, pouches, bracers, two sheaths crossed on the back, a dagger in each hand | the mask and hair are one scarf (`cloth_dark`) |
| berserker | 6 908 | 18 | bare chest and arms, a shaggy fur mantle, a crossed harness on a ring, red arm bands, a red war-kilt with hide aprons under a studded belt, fur-cuffed boots, red hair swept back in locks, a beard, war paint, an axe in each hand | no headband; the red is the kilt, the arm bands and the hair |
| paladin | 6 984 | 17 | steel plate with gilt pauldrons, couters, knee cops and bands, a long pink tabard with gold borders and a sun, a pink cape with gold borders, fair hair to the shoulders under a gold circlet with a glowing gem, a great war hammer with gilt bands and glowing roundels | the cape's pink is dyed rosier than the hex (see "Needs from the engine", 2) |
| mage | 5 984 | 17 | a tall bent hat with a wavy brim, band and buckle, a blue robe with bell sleeves open over a pale under-robe between bands of trim, a dark shoulder cape with a scalloped pale edge and a clasp, belt, pouches, a spell book, grey hair and a long beard, a staff whose iron claw cradles the frost crystal | bearded and grey |
| warlock | 5 522 | 17 | a deep purple hood with wide curling horns, a purple mantle with a tattered dark edge and bone spikes, a purple robe with ragged hem over a dark under-robe, a skull, finger bones and a pouch at the belt, a goatee, a black staff with three talons round the shadow orb | pale skin, a face in the hood |
| hunter | 6 320 | 18 | a feathered pointed cap, a green tunic and skirt, a green cloak with a cowl, a quiver of fletched arrows across the back, baldric, belt, pouches, linen sleeves and bracers, tall boots, a recurved longbow in the left hand, a glove on the right | no scarf (the cowl); the feather is russet |

All inside the 4 000 to 7 000 budget. A 40-man raid is about 250 000 triangles of heroes.

## How the script is put together

- `heroes_kit.py`: the rig, the weight functions, `Body` (lofts, tubes, lathes, ribbons, sheets with thickness, each
  part weighted by a bone name or by a function of position), the shared anatomy (`torso`, `arm_tube`, `leg_tube`,
  `boot`, `fist`, `open_hand`, `head`, `neck`, `hair_cap`: layers pushed out from the same centre lines, so a sleeve
  never parts from its arm when it bends), `base_pose` / `clips_for` / `make_clip`, and `finish` (sharp edges on hard
  materials, vertex colours, AO, the rig and the clips).
- `heroes.py`: palettes, gear (belts, pouches, baldrics, skirts, hanging panels, mantles, hoods, pauldrons), weapons,
  one `build_<class>` each, export, look-dev stills.
- **Design space.** The builders work in a space where the legs are short (crotch at 2.7 of 6.4). `finish` stretches
  everything weighted to the hips and legs by 1.17 below z = 2.9, lifts the rest by the same amount and scales the
  figure back to 6.4. Coordinates in `heroes.py` are in that design space, not in final units.
- Tuning spots: `BUILDS` (shoulder width, depth, limb bulk per class), `SCALE`, `LIE` (how high a body lies),
  `base_pose` (the stance, and with it how every weapon sits), `clips_for`, `LEG_K`.

## Not done, weak spots

- One head and one face for everyone (the brow, the nose and the beard vary); no women.
- No wrist, finger, jaw or cloth bones: a weapon keeps one angle to its forearm, so a sword ends its cut pointing up
  and forward rather than down, and a staff held overhead in the panic run is stiff. Capes and robes do not swing.
- The hunter's string does not draw and no arrow is nocked (the engine draws the shot).
- Feet are rigid with the shin; at the engine's walk speed (the clip plays up to 2.4 times) nobody will see it.
- Hair is a cap and a few slabs; fur mantles are modelled tufts, not shells (no `fur_len` on any hero material).
- Close up they are clean low-poly forms that rely on the engine's procedural surfaces; they are made for the game
  camera and the portrait, not for a full-screen cinematic.

## Needs from the engine

1. **Bloom on sun glints.** Polished plate at the mirror angle (the paladin's forearm and pauldrons, sometimes the
   warrior's helm) blows out to white and blooms like a lamp. A higher bloom threshold, or a clamp on the specular of
   `metal` / `gold` on heroes, would fix it. The gauntlets are rounded here to keep the glint small.
2. **Pink in the shade.** Under the blue sky fill, a pink back turned from the sun reads violet, the warlock's colour.
   The paladin's cape is therefore dyed rosier in its vertex colours (`cloth_main` times (1.0, 0.84, 0.7)); his
   tabard is the plain hex. A warmer or weaker sky fill on `cloth` would let the cape go back to the hex.
3. **`classTint`** does nothing to a merged hero (by design): the class colour is what is authored here. If heroes
   ever get `bakedTint`, the cape's rosier dye would be averaged into the mean: check the paladin.
4. **PACE.hero** (3.4): the new walk covers about 6 world px a cycle at scale 1.15 (longer legs). Raising
   `PACE.hero` to about 6 makes the feet match the ground at low speeds; at the heroes' real speeds the clip is at
   its 2.4 cap either way.
5. **Heights.** Crests, antlers, hats and staffs reach 7.5 to 8.5 (times 1.15); anything the engine floats over a
   hero's head at a fixed height (afk marks, stun stars, names) may want a per-class or a higher offset. The stun
   stars were made for a head at about 4.7; the head is now at about 5.9 of 6.4 (the warrior's 6.4 of 6.9).
6. The Humanstiary portrait (`js/portrait3d.js`) frames the toon heads, which were half the figure; the real head
   is a sixth of it: the portrait camera may want to come closer in the real look.
7. `shin_L` / `shin_R` are new joints. Nothing in the engine names hero bones today; if something starts to, they
   are there.

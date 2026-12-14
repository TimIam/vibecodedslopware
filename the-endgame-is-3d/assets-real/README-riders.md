# The horse rider, his horse, and the pets: the real look

The stylized-realism twins of `assets/rider.glb`, `horse.glb`, `pet.glb`, `voidwalker.glb` and `imp.glb`
(`docs/SPEC-REAL.md`). The contract is `assets/README-riders.md`: everything it says about rigs, clips, sockets,
origins and how the engine uses them holds for these files too. This page lists only what is in the real files and
what differs.

Built by `blender-real/riders.py` (no hand edits). From the worktree root:

    "C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender-real/riders.py
    # only some:            ... riders.py -- --only rider,horse
    # with preview sheets:  ... riders.py -- --preview <dir>   (turnarounds, key poses of every clip, close-ups, and the
    #                       rider re-imported from the GLBs and seated on the horse's `seat`: also an export check)
    node the-endgame-is-3d/tools/manifest.mjs

The models are in `riders_horse.py`, `riders_rider.py` and `riders_pets.py`; `riders_kit.py` is the kit they share:
the toon script's rig and clip code (copied unchanged), parts lofted from cross-sections with a weight function of
position (every joint blended, at most 4 bones a vertex), faces buried inside other parts culled, normals blended
where the parts of one body meet, COLOR_0 = tint x gradient x baked AO (`common_real.bake_ao`).

| file | what | tris | bones | size |
|---|---|---|---|---|
| `rider.glb` | a lean veteran swordsman: tan leather jerkin with split skirts, bracers, tall boots, a tan cloak from the collar, teal neck wrap, greying hair, moustache and cropped beard, a longsword, an empty scabbard | 5 216 | 13 | 6.6 tall |
| `horse.glb` | a sturdy bay: black mane, tail and lower legs, two white hind socks, a blaze; saddle, teal blanket, girth, stirrups, bedroll, bridle and reins | 4 779 | 14 | 8.2 long, 6.9 at the ears |
| `pet.glb` | the hunter's beast: a deep-chested wolf-bear of a dog, brown, pale chest and belly, dark legs, a ruff of fur locks, a brush tail with a pale tip | 2 827 | 8 | 5.0 long with the tail, 2.96 tall |
| `voidwalker.glb` | a hunched indigo shadow demon thinning to torn smoke, clawed forearms to the ground, horns, two cold eyes, a violet core behind dark ribs | 2 421 | 7 | 4.1 tall |
| `imp.glb` | a wiry red fiend: bat ears, horns, a grin of teeth, crouched dog-legs, a whip tail with a barb, fire in the right hand | 1 902 | 8 | 2.85 tall |

Checked against the toon GLBs with a script (JSON chunks compared): the same node names (`rider` + `rider_mesh` …),
the same bone names and hierarchy, the same clip names and lengths, every clip keying every bone (rotation,
translation, scale), the same empties (`seat` on the horse's `saddle` bone, `hand` on the imp's `arm_R`).

## What differs from the toon twins

- **No bones added.** Bone rest positions moved to the new proportions; every clip was re-fitted, with the same key
  frames (rider stab 0.3 s into `attack`, pet bite 0.3 s, voidwalker haymaker 0.33 s, imp throw 0.43 s).
- **rider**: the heroes' proportions (`heroes_kit.py`: hips 3.05, shoulders 4.93, head centre 5.93). No hat. The
  toon's scarf is now the cloak: it rides the `scarf` bone (pivot at the collar), so it streams behind him in `ride`.
  `ride` drops the root 2.80 (the toon: 2.42) so his seat is still the origin; the thighs lie on the saddle flaps and
  the lower legs hang down the horse's sides. `climb` and `attack` keep his hips where the toon's are and sit 0.25
  higher. `death`'s kneel is fitted to the ground. The blade is 3.2 long from the guard (the toon's 2.7) and still
  points forward and down from the right fist at rest.
- **horse**: modelled, then scaled by 0.968 so the `seat` is exactly 4.81 above the ground, as the toon's. Ears 6.9
  high (toon 6.6), 8.2 long (toon 8.8). The legs bend where a horse's do: `leg_F*` hangs from the elbow to the knee,
  `shin_F*` is the cannon and hoof; `leg_H*` runs from the stifle back to the hock, `shin_H*` down from it. `gallop`
  is new: hind, hind, fore, fore, then all four off the ground; the root height is fitted so the lowest hoof stands
  on the ground while any leg is in its stance. In `gallop` the tail streams back (the toon's tucked under).
- **pet**: the legs are still one bone each, so the bend of a dog's leg is modelled in and they swing from the
  shoulder and hip (pivot 1.5 up; the toon's 1.0). With its tail it is 5.0 long (the toon 4.35): the trunk and head
  alone are 3.9.
- **voidwalker**: the `fist_*` bones are now the whole forearm and hand, hinged at the elbow. No `glint` material.
- **imp**: the right arm is bent up with the palm open, so the `hand` empty (where the fireball leaves) is at
  (0.48, -0.62, 1.50) at rest, higher than the toon's.

## Materials (names decide the surface: SPEC-REAL.md)

- rider: `cloth_main` (the cloak and its rolled hood: tan, his colour), `cloth_trim` (teal neck wrap), `cloth_dark`
  (breeches), `leather` (jerkin, sleeves, skirts), `leather_dark` (bracers, gloves, spaulder, scabbard, soles),
  `leather_grip`, `belt`, `boots`, `skin`, `skin_lip`, `hair` (hair, brows, moustache, beard), `sclera`, `eye`
  (exactly the two irises), `brass`, `iron` (crossguard), `blade`. Gone: `hat`, `metal`.
- horse: `fur`, `fur_sock` (socks and blaze: the toon's `sock` would be read as leather), `mane` (mane, tail,
  fetlock feathers), `hoof`, `muzzle`, `nostril`, `ear_in`, `eye`, `eye_hi`, `saddle`, `strap` (girth, stirrup
  leathers, bridle, reins), `cloth_trim` (blanket), `cloth_roll` (bedroll), `brass`, `iron` (stirrups). Gone:
  `leather`, `sock`.
- pet: `fur` (class brown), `fur_light`, `fur_dark`, `ear_in`, `nose`, `eye`, `eye_hi`: the toon's roles.
- voidwalker: `void`, `void_hi`, `void_dark`, `horn`, `claw`, `glow` (emissive: exactly the two eyes), `void_glow`
  (emissive core).
- imp: `skin`, `skin_belly` (the toon's `belly` would be read as fur), `skin_ear`, `horn`, `claw`, `teeth`, `mouth`,
  `glow` (emissive: exactly the two eyes), **`flame`** (emissive, its own material: the engine hides and shows it).

No `fur_len` anywhere: these files are merged by the engine (`MERGED` in `assets3d.js`), so manes, tails, the ruff and
hair are modelled locks. COLOR_0: baked AO, tints per part (leather wear, the horse's black points, hem dirt on the
cloak and blanket, dust toward the feet), kept above 0.35.

## Checked

- Blender: `--preview` sheets of every model from eight sides and the key poses of every clip, and `mounted.png`
  (both GLBs imported again, the rider parented to `seat`, galloping and standing).
- Engine: `tools/scenes.mjs --look real --gpu --only rider,climb,fight,close,lineup,riders`: `"errors": []` in all
  six; plus close shots of the mounted rider and of the three pets standing with the hunter and the warlock.

## Weak spots

- Low polygon counts show as facets close up (the voidwalker's gloss shows them most).
- The pet is the plainest of the five: stiff one-bone legs, a ruff that reads as lumps close up.
- The cloak is one bone: at the gallop it streams as one sheet, and when he lies down it lies flat.
- No foot bones: riding, the toes point slightly down, and the feet hang beside the stirrups, not in them.
- The reins end at the pommel (they must hang right on a riderless horse too): his rein hand holds nothing.
- The horse has no fetlock joint: the pastern and hoof are rigid with the cannon.

## Needs from the engine

- **Climbing on the real boss:** the boss's shell fur is deeper than the toon coat, so the rider lying in `climb` is
  half buried (he reads better in `attack`, kneeling). `render3d.js` syncRider lifts him by a fixed 0.4 + 0.5: for the
  real boss that wants about 0.6 more, or `boss.onBack` could add the coat's `fur_len` under him.
- Nothing else: the seat, the flame, the dead-eye roles (`eye`, `sclera`, `glow`, `eye_hi`) work as they are.

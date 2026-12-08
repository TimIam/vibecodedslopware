# Boss parts: neck and back

Module: `blender/boss_parts/neck_back.py` (plug-in for `blender/boss.py`; contract in `docs/boss-rig.md`). It defines
all four non-default neck options and all four non-default back options, so `boss.py`'s two placeholders
(`neck_3_long`, `back_4_batwings`) are gone from `assets/boss.glb`.

Sizes below are design units (GLB = x 0.85). Triangles are from the build of 2026-12-07.

## Parts

| mesh | tris | materials | bones | what it is |
|---|---|---|---|---|
| `neck_1_mane` | 1151 | fur fur_spot | spine neck coat | Lion mane: 9 big locks in a ring at x 7.7 standing out round the face, 11 longer ones at x 6.4 leaning back, a cape of 6 lying over the shoulders (x 4.9), 2 bib locks under the chin. Dark through COLOR_0 (0.30 to 0.50 of the coat; the 2D mane is 1 to 2 ramp steps down). Replaces the default ruff. Radius about 10.6 round the neck line |
| `neck_2_collar` | 735 | leather spike metal | spine neck | A leather band round the neck at x 7.2 (2.5 wide, fitted to the neck's cross-section, paler welts on both rims), 9 bone spikes round it at 0, +-36, +-72, +-108, +-144 degrees from the top (3.3 long at the sides, 2.9 elsewhere) each on a brass stud, a brass tag under the chin. No ruff (it hid the band) |
| `neck_3_long` | 1026 | fur fur_spot | body spine neck head coat | Long neck. A 10-sided furred tube from inside the shoulders (radius 4.6) through a 2.7 waist into the back of the moved head, a ball that closes the back of the skull (the head mesh is open at its seam), 5 crest locks down the nape, 2 under the jaw, and the rear ring of the default ruff round the shoulders |
| `neck_4_frill` | 637 | fur fur_spot frill frill_stripe | body spine neck head coat | Frilled-lizard fan behind the head, rooted at x 8.1, tipped 34 degrees back, +-128 degrees round the neck (open under the chin): 13 dark ribs (`frill_stripe`) ending in points past the rim, orange pleated membrane (`frill`) between them, rim cupped forward. Up to 6.3 long. Thin double-sided sheets. Plus the rear ring of the ruff (light locks) behind it. Span about 22 wide, top at z 19 |
| `back_1_plates` | 1134 | fur fur_spot plate plate_light | body spine coat | Five stegosaur plates on the spine line at x -10.0, -6.9, -3.7, -0.5, 2.7, biggest in the middle (6.2 high, 3.6 long, 2.6 thick; ends 81 %), flat-shaded, a pale centre panel (`plate_light`) on both faces, alternately tipped 4 degrees left / right. Each rigid on the torso weights at its foot. The default back locks are kept off the spine line; 10 short locks round the plate feet. No moss saddle |
| `back_2_shell` | 768 | shell shell_seam | body spine | Tortoise shell: plan ellipse centre x -3.3, 16 long, 14.3 wide, apex about z 18, rim sagging to z 10.3 at the flanks. 5 vertebral + 12 costal scutes (brick offset) + 22 darker marginals, each a pillow (`shell`) standing out of the seam surface (`shell_seam`), a lip under the rim. One weight for every vertex (body 0.62, spine 0.38): it never bends, as in 2D. No fur, no moss; it hovers at least 0.45 over the bare hide, and the core's shoulder locks lie over its front edge |
| `back_3_mushrooms` | 1168 | fur fur_spot moss cap cap_dot stem | body spine coat | Five fly agarics at the 2D places (x, y, cap radius): (-6.6, 2.9, 2.5), (-2.0, -3.4, 2.1), (-9.0, -2.9, 1.8), (1.2, 3.8, 1.7), (-3.6, 0, 1.9), stalks 2.2 to 4.4, 5 white dots each, two babies, a moss pad at each foot, the default back locks (light) wherever no stalk stands. Each mushroom is rigid (torso weights at its foot, 20 % `coat`) |
| `back_4_batwings` | 1172 | fur fur_spot claw wing wing_bone | body spine coat wing_L wing_R | A bat wing per wing bone: arm (shoulder, elbow, wrist), thumb claw (`claw`), three fingers from the wrist, scalloped membrane (`wing`, double-sided sheet) to the finger tips and back to the hide. Tips reach abs(y) 18, x -15, z 19 at rest. Rigid on `wing_L` / `wing_R` except the shoulder (spine 0.6) and the membrane's inner corner (body 0.75), so the membrane stretches from the hide when the wing moves. Plus the default back coat (full locks, clear of the wing roots) and two locks over the bald saddle |

All are under the 1200 budget. `OVER BUDGET`, `UNWEIGHTED`, `PLUGIN ... FAILED` do not appear in the build log.

## New material roles (base colour; the engine should map them like any other role)

`leather` #3a2618, `spike` #e6d9b8, `metal` #d9b24a (brass), `frill` #d8673f, `frill_stripe` #7e2a18,
`plate` #8fb3c4, `plate_light` #c7e3ee, `shell` #77843f, `shell_seam` #36401c, `cap` #d0432f, `cap_dot` #f2efe2,
`stem` #efe6cf, `wing` #5a3d68, `wing_bone` #2a1a33. Existing roles used: `fur`, `fur_spot`, `moss`, `claw`.
None of the new roles takes the coat tint. COLOR_0 shades all of them (multiply it in, as for fur).

## What the engine must do

- Nothing new beyond `docs/boss-rig.md`: the visibility filter (1.1) and, for `look.neck === 3`, the one-off
  `head.position.copy(head_long.position)` (1.2). `neck_3_long` is authored in that pose with `long=True`; without the
  bone move its head end sits collapsed inside the shoulders (harmless, but the neck is not there).
- Coat tint and Cow Skin: the mane, the long neck, the ruff rings and every kept back lock are `fur` / `fur_spot`, so
  they follow the coat and take patches by themselves. The mane's darkness is in COLOR_0, so it stays darker than any
  picked coat (on Cow Skin it is a grey mane with dark patches).
- Double-sided sheets (frill, wing membrane) are two layers of faces 0.14 / 0.16 apart with their own normals: render
  them single-sided like everything else; the inverted-hull outline works on them.
- Rider / sigil height: raycast the visible meshes as planned. Tops (design z): shell 18, plates 19 (the rider
  would sit on a plate tip: better to cast against `core` + shell only, or clamp to about 18), mushrooms about 20,
  wing wrists 17.
- The wings are driven only by the existing `wing_L` / `wing_R` tracks.

## Checked (renders in the scratch folder, not kept)

- Turnaround of each of the eight on the default body; `slot_neck.png`, `slot_back.png`.
- Mixed looks: croc + antlers + frill + plates + club; bird + ram + long neck + shell + no legs; booper + short
  horns + mane + mushrooms + six legs + cow; cyclops + no horns + collar + wings + tentacles.
- Clips `walk, swipe, roar, tail, death, stomp, evade_run, charge_run, idle, breath` on several of them: no tearing;
  the long neck bends smoothly; the frill tips back with the head in `roar`; wings spread in `roar`, sweep back in
  `charge_run`, go limp in `death`.
- `game.png` (game scale): plates, shell, mushrooms, wings, collar spikes, frill and the dark mane read; the long
  neck is the subtlest (the head only moves 4.2 forward, 2.6 up).

## Known gaps

- Antlers (`horns_2`) pass through the top of the frill; the mane's top locks touch the antler beams. Not fixed
  (would need per-combination geometry).
- The frill (radius about 11.2) and the mane (10.6) go a little over the 10 envelope of rig doc 3.3.
- The shell's front edge sits in the shoulder fur (core's shoulder locks and the default ruff lie over it); the
  flank locks hang out from under its rim. Intended, but it is overlap, not a fitted seam.
- With `neck_2_collar` the neck has no ruff, so the head's own cheek ruffs are the only fur at the join.
- `boss_preview.py` was the only viewer used; nothing was looked at in the three.js engine.
- Not every pairing of the 8 parts with every head, horn, tail and limb option was rendered: four mixed looks were.

## Rebuild / test

```
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss.py -- --out <scratch>/boss.glb --modules neck_back
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --glb <scratch>/boss.glb \
     --out <scratch>/prev --only turn,slots,poses --slots neck,back --look neck=4,back=2 --clips walk,roar
```

Helpers in the module that other part authors may copy: `sheet()` (thin double-sided membrane with proper normals),
`facet()` (flat-shaded hard piece), `revolve()` (lathe a profile round any axis).

# Boss parts: heads and horns

Module `blender/boss_parts/heads_horns.py` (imported by `boss.py`; contract in `docs/boss-rig.md`). Eight meshes in
`assets/boss.glb`. `horns_3_none` has no mesh by design.

## Parts

Triangles as printed by `boss.py`. Mouth tip = what the builder returns (design units) and where bone `mouth_<i>`
ends up in the GLB at rest (`README-boss.md`).

| mesh | tris | materials | mouth tip (design) | `mouth_<i>` (GLB) | what it is |
|---|---|---|---|---|---|
| `head_1_cyclops` | 1041 | fur fur_spot skin nose horn sclera pupil glint mouth | (17.6, 0, 9.0) | (16.18, 0, 7.28) | default skull + a higher, wider cranium dome; ONE eye in the middle of the brow at (12.45, 0, 13.1), 1.9 x the default eye (2D: twice the radius), white + dark pupil, one frowning brow in two locks; default snout, jaw, tusks, nose (lighter copies) |
| `head_2_croc` | 1110 | fur fur_spot nose eye sclera pupil glint mouth tooth | (22.2, 0, 9.6) | (20.80, 0, 7.88) | long flat tapering snout to x 22.9 in the lighter coat shade, nostril bulge at the tip; 14 upper teeth (down, on `head`) and 12 lower (up, on `jaw`) interleaved along the edges; amber eyes on knobs, back, wide and high |
| `head_3_turtle` | 911 | fur fur_spot sclera pupil glint mouth beak | (19.8, 0, 9.2) | (18.39, 0, 7.48) | squat grey beak as wide as the skull, hooked tip to x 20.55, dark last third; round white eyes with dark pupils set out on the sides |
| `head_4_bird` | 1037 | fur fur_spot nose sclera pupil glint mouth beak_yellow | (23.9, 0, 9.5) | (22.50, 0, 7.78) | long straight pointed yellow beak to x 24.6, orange tip, nostril slits; eyes as the turtle |
| `head_5_booper` | 1091 | fur fur_spot nose eye sclera pupil glint mouth muzzle | (18.6, 0, 9.3) | (17.19, 0, 7.58) | big round pink cow muzzle, wider than long (half-width 3.5), two dark nostrils on the front top, pink lower lip on the jaw; default amber eyes |
| `horns_1_ram` | 768 | fur fur_spot horn | | | 1.3-turn ridged spiral beside each temple: out of the crown, back and down round the ear, forward and up, tip flicking out. The spiral plane leans out at the top so it reads as a ring from the game camera and from the side |
| `horns_2_antlers` | 632 | fur fur_spot horn | | | beam out, up and back to (3.5, +-10.2, 20.2); brow tine forward, two tines up off the beam |
| `horns_4_short` | 376 | fur fur_spot horn | | | stubby blunt cow horns straight out sideways, a little up and forward, to (9.75, +-6.2, 16.2); the last quarter darker |

## Attachment notes

- **Heads** start from `B.skull(cut_x=12.4)` (cyclops: the whole `B.skull()`), so they join `core` at the neck seam
  with the default head's own faces and weights; Long neck works unchanged (checked `head=4, neck=3`).
- Upper halves (beak top, muzzle, upper teeth, roof of the mouth) are rigid on `head`; lower halves (lower beak / jaw,
  lower teeth, tongue plate) rigid on `jaw`, pivoting about the default jaw pivot. Ears ride `ear_L` / `ear_R`; one
  cheek lock a side is 0.6 `head` / 0.4 `neck`.
- Every head leaves the crown at (8.7, +-2.0, 14.2) clear; all horns root there with the default fur band, so any head
  takes any horns (rendered: cyclops+ram, croc+short, croc+antlers, turtle+antlers, turtle+short, bird+ram+long neck,
  bird+antlers, booper+short, booper+ram).
- Eyes: normal eyes are the default size (`B.EK` = 0.72) via a cheaper copy of `B.eye` (about 150 triangles instead of
  400). Croc and Booper keep amber eyes; turtle and bird have white + dark pupil (2D). Only the cyclops eye is bigger.
- Horns are rigid on `head`. The ram curl wraps the ear: the ear can brush the inside of the curl in `shake`.
- Sizes: bird beak tip x 24.6 (envelope 25); antlers reach |y| 10.4, z 21.2 design units before the head scale
  (the tine tops are 1.2 over the z 20 envelope; they clear everything in the clips checked).

## What the engine must do

- Nothing special: the visibility filter of boss-rig 1.1 and `mouth_<look.head>` (1.3) cover these parts.
- New role materials (base colour in the GLB; do not tint with the coat): `beak` #a9aea8, `beak_yellow` #f5c531,
  `muzzle` #f3bcc2, `tooth` #efe6cc. Existing roles reused: `horn` (all horns, cyclops tusks), `nose` (nostrils),
  `mouth`, `sclera`, `eye`, `pupil`, `glint`, `skin` (cyclops muzzle patch).
- `COLOR_0` carries the darker beak tips, the ram's growth rings, the horn tip shades and the muzzle shading: keep
  vertex colours on for these materials.
- The croc snout is `fur` with `spots=False`: it takes the coat tint (white under Cow Skin) but never a patch, as in 2D.

## Verified

Built with `boss.py` (no part over budget, none failed), re-imported with `boss_preview.py` (asserts pass), and looked
at: every option on the default body (game 3/4, side, front, top, face close-up), mouth open in `roar`, mixed
looks in `walk`, `swipe`, `roar`, `tail`, `breath`, `death`, and Cow Skin. Not yet seen in the game itself (needs
the look filter in `boss3d.js`).

## Known gaps

- Heads are about half the default head's triangles (budget 1200 against its 2116): fewer cheek locks, one crown
  lock, simpler eyes. Fine at game size; visibly simpler in a close portrait.
- The inside of the mouths is two flat red plates.
- Antlers are true to the 2D span (wide, swept back); from straight ahead they read as a wide V.

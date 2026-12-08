# Boss parts: tails and limbs

Module: `blender/boss_parts/tail_limbs.py` (plug-in for `blender/boss.py`; contract in `docs/boss-rig.md`). Eight
options, 14 meshes in `assets/boss.glb`. Nothing here needs engine code beyond what `boss-rig.md` section 1 already
asks for (the visibility filter with `hide_legs`, role tints).

The 2D game draws these from straight above (`docs/survey/render.md` 4.3); plan-view sizes follow it, heights are
invented. Coordinates below are design units (GLB = x 0.85).

## Tails (bones `body`, `tail1..3`; root at (-9.4, 0, 10.6))

All five start on the default tail path and are weighted along the bone chain by arc length (`B.tail_w`), so `idle`,
`walk`, `tail` / `tail_b`, `summon`, `death` move them like the default tail. Everything past the last bone
(x < about -17) is rigid on `tail3`: long tails sweep wide in `tail`.

| mesh | triangles | materials | reach (x, |y|, z) | what it is |
|---|---|---|---|---|
| `tail_1_club` | 547 | fur, fur_spot, `club`, horn | x to -26.5, 5.2, 6.5..14.5 | thin furred stalk, a fur ruff, a bone ball r 3.3 at (-21.2, 0, 10) with 10 horn spikes (six round the middle as in 2D, three on top, one below) |
| `tail_2_stinger` | 531 | fur, fur_spot, `sting` | x to -22.5, 1.8, up to z 19.6 | scorpion tail: eight beads (alternating light / dark coat, dark joints) arching up and forward over the rump, a red bulb and a hooked point aimed ahead and down. 2D curls it sideways; a top-down curl is flat from the 3/4 camera, so it arches up instead |
| `tail_3_whip` | 332 | fur, fur_spot | x to -28, 2.8, 8..13 | long thin S-curve (radius 1.1 -> 0.34), the last quarter dark, a small dark cracker at the tip |
| `tail_4_fox` | 1100 | fur, fur_spot, `tail_tip` | x to -27.5, 4.3, 9..17 | fat brush (core radius 3.9) raised a little, ragged fur locks lying back along it, white tip (`tail_tip`, about the last third) with white locks whose roots overlap the coat |
| `tail_5_switch` | 543 | fur, fur_spot | x to -24, 3.4, 1..12.8 | thin cow tail that goes back and droops, ending in a dark shaggy tuft that hangs to z about 1 (just clear of the ground) |

Notes:

- `tail_2_stinger` tops out at z 19.6 and `tail_5_switch` hangs to z 1: both outside the rig doc's tail envelope
  (z 6..17). Checked against the default back, the placeholder bat wings and the antlers: no clash (the sting stays
  behind x -15). If the back-height grid is built from visible meshes, **exclude `tail_*`** or the sigil could jump
  to the sting; the rider sits at x about -1.5 so it is not affected.
- `tail_5_switch`: the tuft is **`fur_spot` only** (2D: the spot ramp), with a dark `COLOR_0` (0.18..0.3). With Cow
  Skin it takes the patch colour (near black, or the picked fur colour); without, it is the coat colour, dark. 2D
  shows a near-black tuft on a brown coat too (`COW_DARK` when no fur colour is picked); the dark vertex shade gives
  nearly that. Nothing for the engine to do.
- `tail_4_fox`'s white tip is its own role `tail_tip`: do **not** tint it with the coat (2D: fixed `#f2efe2`).
- Coat pieces use `fur` with cow patches as usual (`fur_spot` picked by the builder).

## Limbs (one mesh per leg count: `...__legs0`, `__legs1`, `__legs2`)

| mesh | triangles (4 / 6 / 8 legs) | material | what it is |
|---|---|---|---|
| `limbs_1_hooves` | 640 / 672 / 768 | `hoof` | a cloven hoof: two dark horn toes capping the front of each paw, flat soles, rigid on the paw bone |
| `limbs_2_talons` | 576 / 864 / 768 | `talon` | bird toes fanning from each paw: three (ahead-in, ahead-out, out) with four and six legs, two with eight (as 2D); yellow, knuckled, each ending in a dark hooked claw (vertex shade); rigid on the paw bone |
| `limbs_3_tentacles` | 824 / 1080 / 1024 | `tentacle` | **replaces the whole leg** (`HIDES_LEGS`, mesh extras `hide_legs: 1`): a tentacle buried in the body at the hip, bowing out past the fur skirt, down to the ground at the foot, then running out along the ground in an S and curling up at the tip. Weighted `parent -> leg_up -> leg_low -> paw`, so every clip's leg motion drives it; the part on the ground rides the paw bone (it lifts and swings with the foot: that is the wriggle). Dark blotches and a shaded underside are vertex colours |

- Hooves and talons sit on the paws of `legs_0_four` / `legs_1_six` / `legs_2_eight`, scaled by `paw.s`
  (1, 0.86, 0.72). The fur paw stays (2D shrinks the talon paw a little; here it does not).
- Tentacles: front pair runs ahead and out, back pair behind and out, inner pairs straight out; the F and B
  tentacles touch down 1.3 wider than the paws would. Tips reach |y| about 14 (four legs), 18 (six), 16 (eight) in
  design units: wider than any other limb style. With `legs = 3` (None) nothing shows, as for all limbs.
- Engine: when a visible limbs mesh has `userData.hide_legs`, hide every `legs_*` mesh (boss-rig.md 1.1). Without
  that the furry legs show through the tentacles.

## New material roles

| role | colour | notes |
|---|---|---|
| `club` | `#a8977a` | bone ball of the club; fixed colour |
| `sting` | `#d8473a` | fixed colour |
| `tail_tip` | `#f2efe2` | fox brush tip; fixed, never the coat tint |
| `hoof` | `#2a2420` | fixed |
| `talon` | `#e8c86a` | fixed; claw tips darkened by `COLOR_0` |
| `tentacle` | `#93619f` | fixed; spots `#4e2c5a` and underside `#7a4a8a` are `COLOR_0` |

`horn` (club spikes) already exists. All of these keep their base colour whatever `look.fur` / `look.cow` say.

## How it was checked

```
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss.py -- --out <scratch>/boss.glb --modules tail_limbs,legs
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --glb <scratch>/boss.glb --out <scratch>/p \
     --only slots,turn,poses,legs --slots tail,limbs --clips walk,swipe,roar,tail,death --look tail=2,limbs=3,legs=1
```

Looked at: `slot_tail.png`, `slot_limbs.png`; turnarounds of fox + hooves, switch + tentacles, club + tentacles,
switch + hooves with Cow Skin, and bird head + antlers + bat wings + stinger + tentacles on eight legs; pose sheets
(`idle walk swipe roar tail stomp death charge_run`) for stinger + talons, whip + hooves on six legs, fox +
tentacles; `legs.png` (walk on four / six / eight / none) for hooves, talons, tentacles. No `OVER BUDGET`,
`UNWEIGHTED` or `FAILED` lines for these parts; the final build without `--out` wrote them into `assets/boss.glb`.
Not looked at in the game itself (needs the boss3d visibility filter).

## Known gaps

- Tentacles are 5 to 8 sided tubes with one ring per control point: the tip curl is a little angular close up.
- The cloven split of the hooves is hard to see at game size; they read as dark hooves.
- The whip's rigid outer half does not lag behind the swing (no bones past `tail3`).
- The tentacle wriggle is only the leg animation; the 2D sine wriggle while standing still would need a vertex
  shader or extra bones.

# The animal critters: the real look

The stylized-realism twins (`docs/SPEC-REAL.md`) of seven toon files, same names:

| file | level | what | tris (toon) | bones | size: long x wide x high (toon) |
|---|---|---|---|---|---|
| `critter_cow.glb` | 3 farms | a dairy cow: deep barrel, square bony quarters, long face, wet nose, short up-curved horns, ears out sideways, udder, tail with a dark switch; brown with cream patches | 2 732 (892) | 9 | 11.2 x 4.0 x 7.1 (11.4 x 4.5 x 7.4) |
| `critter_pig.glb` | 3 farms | a farmyard sow: low barrel, hams and jowls, snout with a flat disc, ears folded forward, corkscrew tail, split trotters, mud to the belly | 1 580 (784) | 9 | 7.4 x 3.2 x 3.7 (7.6 x 3.3 x 3.9) |
| `critter_chicken.glb` | 3 farms (also wall, city) | a white hen: serrated comb, wattles, folded wings over grey flight feathers, tented tail, scaly legs with toes | 1 179 (468) | 8 | 4.1 x 2.0 x 3.9 (4.3 x 2.3 x 4.0) |
| `critter_rat.glb` | 6 city, 7 castle | a plump street rat: hunched back, whiskered snout, round bare ears, pink paws, long ringed tail | 960 (514) | 7 | 6.0 x 1.6 x 1.4 (6.0 x 1.6 x 1.4) |
| `critter_evil_cow.glb` | 5 wall | the cow, a third bigger, black and white, a brass bell on a red collar; built in two halves that meet on x = 0, each closed by a glowing `cow_core` face | 3 013 (854) | 9 | 14.9 x 5.4 x 9.8 (15.3 x 5.3 x 9.6) |
| `critter_fen_steer.glb` | 8 fen | a thick-necked, humped black-and-white steer with a white-rimmed stare, wide stub horns, and an oak powder keg (iron hoops, a red band, a fuse and a spark) in a leather harness | 3 052 (882) | 8 | 10.8 x 4.1 x 8.2 (11.2 x 4.0 x 8.4) |
| `critter_fen_mino.glb` | 8 fen | the Minotaur: bull's head low between huge shoulders, nose ring, small burning eyes, horns out and up, a dark shag mane, bare arms with bracers, loincloth and studded belt, bull's hind legs on cloven hooves, a long axe with one crescent blade | 5 892 (1 328) | 12 | 11.6 x 12.7 x 25.7 (11.2 x 12.3 x 25.5) |

Each file was compared with its toon twin by script before it was installed (`critters_animals_kit.py finish()`
reads both GLBs' JSON): the same scene root and mesh node names (`cow` + `cow_mesh` …), the same bone names and
parents, the same clip names and lengths, every clip keying every bone (translation, rotation, scale), the same
empties (`hand` on the Minotaur's `hand_R`). A file that fails the comparison is left in the stage folder and not
copied here.

## How to rebuild

From the worktree root (each script builds in a stage folder, checks, then copies into `assets-real/`):

    B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/critters_farms.py   # cow, pig, chicken
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/critters_wall.py    # evil_cow, rat
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/critters_fen.py     # steer, mino
    #   options after `--`: --only cow,pig   --preview <dir> (turnaround, clip poses, close-ups per animal)
    #                       --stage <dir>    --no-install    (critters_farms.py: --statics, with --preview)
    node the-endgame-is-3d/tools/manifest.mjs

`critters_animals_kit.py` is the kit they share. It stands on `riders_kit.py` (imported read-only: lofted parts,
weight functions blended across every joint, buried faces culled, normals blended where parts meet, COLOR_0 = tint x
gradient x baked AO, the toon scripts' rig and clip code) and adds: `Trunk` / `Snout` (bodies and heads as tables of
cross-sections), `two_tone()` (cuts a part along the outline of a coat patch so the patch is its own material with a
clean edge), `Bovine` (one head of cattle from parameters: the cow, the Evil Cow and the steer are the same
builder), `gait()` / `stand()` / `settle()` (planted hooves: every frame of a walk is lifted so its lowest hoof is on
the ground), `finish()` (export, compare with the toon twin, install), `preview()`.

The rat is built by `critters_wall.py` here (the toon one comes from `blender/critters_city.py`, together with the
townsfolk, who are another script's).

## What is the same as the toon twins

Armature and bone names, hierarchy, clip names and lengths, origin on the ground under the body, facing +X, scale,
sizes within a few percent, and:

- cow: the four coat roles the farms recolour (`fur`, `fur_spot`, `fur_head`, `fur_dark`): the white cow comes out
  white with dark patches and a dark head.
- rat: the coat is the one material `fur` (the city and the castle repaint that role black or brown); its rest pose
  is the rat standing (the castle draws it rigid from the rest pose).
- Evil Cow: everything in front of x = 0 hangs from `front` (and `head`, `leg_F*`), everything behind from `rear`
  (`tail`, `leg_H*`); `cow_core` is emissive and its own material; `float` and `split` as the toon's (halves 14 apart
  each way and 4.2 up at the end of `split`).
- steer: `spark` is emissive, its own material, rides `body` (fen.js finds it by role); the keg's top is 7.4 up and
  the spark 8.1 (the toon's 8.15).
- Minotaur: bones at the toon's rest positions exactly, so the toon's nine clips are used as written; `glow` is
  exactly the two eyes (emissive); the `hand` empty at the right fist (3.3, -4.9, 11.7); the axe is skinned to
  `hand_R`; the blow of `swing` lands on frame 7 (0.22 s) as before.

## What differs

- **No bones added.** The legs of the cattle, the pig and the hen are still one bone each: the bend of the knee,
  hock and fetlock is modelled in, and the leg swings from the elbow (3.55 up on the cow) or the hip (3.95).
  Bone rest positions moved to the new proportions on all but the Minotaur and the rat.
- **Walks are new** (cow, pig, Evil Cow, steer): a four-beat walk, each hoof on the ground for about two thirds of
  the stride and sweeping back at a steady speed, the body's height fitted to the standing legs, the weight rolling
  from side to side, the head nodding as each forefoot lands. `run` is a two-beat gallop fitted the same way.
- cow `graze`: the forehand drops between scissored forelegs and the neck slopes down (the toon bent the neck only).
  `death` ends on her side (roll 96 degrees), not on her back with her legs in the air.
- Evil Cow: the `head` bone pivots at the base of the neck (2.75 forward, 4.6 up, before the 1.33 scale), so `idle`
  lowers the whole neck; she lowers her head and chews but her nose does not reach the grass. In `walk` the two
  halves roll together (the toon rolled them against each other): the cut stays shut.
- steer: the keg is wood (`wood_keg`) with a painted band (`paint_red`): the toon's red `bomb` would be read as
  steel. `bomb` is now only the iron bung, `bomb_band` the hoops.
- Minotaur: `walk`, `charge`, `run` and `wind` are lifted to the ground frame by frame (the toon sank 0.3 to 1.3).
  His colours are the ones fen.js `MINO_TINT` asks for, baked in (that tint cannot reach a merged mesh).
- hen: 4.1 long (toon 4.3). No change to how it is used.

## Materials (the name decides the surface)

- cow: `fur`, `fur_spot`, `fur_head`, `fur_dark` (tail switch), `muzzle`, `skin_udder`, `horn`, `hoof`, `ear_in`,
  `nostril` (nostrils and mouth line: plain matte), `eye` (exactly the two eyes), `eye_hi` (emissive).
- pig: `skin`, `snout`, `skin_ear`, `hoof`, `nostril`, `eye`, `eye_hi`.
- hen: `feather`, `feather_dark`, `comb` (comb and wattles), `beak`, `beak_leg` (shanks and toes), `eye`.
- rat: `fur`, `skin` (nose, paws, tail), `skin_ear`, `hair_whisker`, `tooth`, `eye`.
- Evil Cow: `fur_light`, `fur_dark`, `nose`, `skin_udder`, `horn`, `hoof`, `ear_in`, `nostril`, `eye`, `eye_hi`,
  `cloth_red` (collar), `gold` (bell), `cow_core` (emissive).
- steer: `fur`, `fur_spot`, `nose`, `skin_udder`, `horn`, `hoof`, `ear_in`, `nostril`, `eye`, `sclera`, `wood_keg`,
  `paint_red`, `bomb`, `bomb_band`, `leather`, `fuse`, `spark` (emissive).
- Minotaur: `fur`, `fur_dark`, `skin`, `cloth`, `leather`, `horn`, `hoof`, `nose`, `nostril`, `ear_in`, `tooth`,
  `brass`, `wood`, `metal`, `metal_dark`, `glow` (emissive).

No `fur_len` anywhere (the engine merges these files): manes, forelocks, tail switches, feathers and the Minotaur's
shag are modelled locks. COLOR_0 is baked AO x tint x gradient, kept above 0.35.

## Checked

- Blender: `--preview` sheets of all seven (eight sides, the key frames of every clip, close-ups).
- Engine, real look, `tools/scenes.mjs --look real --gpu`: `--only level3,level5,level6,level7,level8`:
  `"errors": []` in all five (calls / triangles of the level picture with everything of Round 2 that was installed
  at the time: level3 367 / 2.29 M, level5 263 / 1.76 M, level6 290 / 2.15 M, level7 807 / 3.46 M, level8 132 /
  1.47 M). Close `--run` scenes with `B.R.debugCam`: cows (both coats), pigs and hens on the farm; rats (both
  colours) in the city; the Evil Cow standing, walking, and her cutscene (rise, split, the core showing, fade); four
  steers and the Minotaur in the fen. No errors in any.
- Cost: an animal is still one skinned draw plus one group per emissive material, as its toon twin is. Level 3 shows
  about a dozen animals at once: about 20 000 triangles more than the toon animals, per pass.
- Not seen in the engine, only in the Blender sheets: the steers' dance clips (the scene tool could not hold a
  steer in `dance`), the Minotaur's `swing`, `roar`, `wind`, `charge`, `laugh` and `death`, the hen's and the pig's
  `death`.

## Weak spots

- One-bone legs: no knee or hock bends in the walk; the forelegs swing as pendulums. Close up the meshes are faceted
  (budget), and patch outlines are straight segments from mesh edge to mesh edge.
- Evil Cow 3 013 and steer 3 052 triangles: a hair over the 3 000 budget. The hen is at the top of hers.
- The Minotaur's loincloth rides the hips rigidly: in `charge` and `death` the thighs come through it. His mane is
  chunky locks, his hands are fists with four finger rolls, the axe blade has no bevel.
- The pig is plain: no bristles, no teats. The rat's coat is smooth.
- The steer dancing is the cow reared up on stiff legs: it reads as a joke, not as anatomy.

## Needs from the engine (or from another set's owner)

1. **Rebuild `env_farms.glb` after these files.** Its rigid `chicken_rigid`, `corpse_chicken`, `corpse_cow`,
   `corpse_pig` are baked from `assets-real/critter_*.glb` by `blender-real/env_farms_critters.py`; the copy that was
   installed while I worked held a first draft of the cow and the toon pig and hen. Until it is rebuilt the game's
   hens are the toon hens (the game draws hens from `chicken_rigid` whenever it exists) and a cow's body changes shape
   1.2 s after she falls. `critters_farms.py static_poses(coll)` builds the same four meshes without the GLBs.
2. **The white cow blows out**: `js/levels3d/farms.js COW_WHITE.fur = '#ece6d6'` is near white under the real sun.
   About `#cfc7b3` in the real look would match the Evil Cow's `fur_light` (`#d4ccb8`).
3. **The Minotaur in the dark**: from the game camera he reads; from a low camera in the real look he is nearly
   black above the knees (the toon look shows him lit). `MINO_TINT` (no `bakedTint`) never reached a merged mesh in
   either look; the model now carries those colours itself.
4. Nothing else. No `js/` file was touched.

# The people, the real look: critter_villager.glb, critter_cart.glb, critter_city_folk.glb, hero_king.glb

Round 2 of `docs/SPEC-REAL.md`. Drop-in twins of the toon files of the same names (`assets/README-village.md`,
`README-city.md`, `README-adds.md` are the contract). Built with no hand edits by:

| script | writes | builds on (imported, read-only) |
|---|---|---|
| `blender-real/critters_people.py` | `critter_villager.glb`, `critter_city_folk.glb`, and runs the cart | `people_kit.py` → `heroes_kit.py` |
| `blender-real/critters_cart.py` | `critter_cart.glb` | `riders_kit.py`, `riders_horse.py` (the Level 1 horse's tables) |
| `blender-real/king.py` | `hero_king.glb` | `people_kit.py` → `heroes_kit.py` |
| `blender-real/people_kit.py` | (module) the gear helpers copied from `heroes.py`, light anatomy (`head_lite`, `hair_cap_lite`, `boot_lite`, `limb_seg` …), `finish_fig`, `make_clips`, stills | `heroes_kit.py` |

Rebuild from the worktree root (export to a scratch folder, check, then copy: other agents shoot from `assets-real/`):

    B="C:\Program Files\Blender Foundation\Blender 5.1\blender.exe"
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/critters_people.py -- [villager city_folk cart] --out <dir> [--shots <dir>]
    "$B" --background --factory-startup --python the-endgame-is-3d/blender-real/king.py -- --out <dir> [--shots <dir>]
    node the-endgame-is-3d/tools/manifest.mjs

Without `--out` they write straight into `assets-real/`. `--shots` renders look-dev stills (turnaround with the game
camera's view, face, key poses, the villager's and the cart's variants).

## What is in each file

| file | triangles | bones | materials | size (x, y, z) | what |
|---|---|---|---|---|---|
| `critter_villager.glb` | 3 109 in the file; 2 495 to 2 771 drawn (hat 276, basket 268, hoe 60 are shown by seed) | 12 | 17 | 3.2 × 3.3 × 6.0 (6.3 with the hat or the hoe) | a countryman: belted tunic with rolled sleeves, linen apron, a wool hood thrown back on the shoulders, hose, cross-gartered leg wraps, ankle shoes, a knife at the hip |
| `critter_city_folk.glb` | 2 981 | 12 | 13 | 2.6 × 3.3 × 5.3 (5.9 with the feather) | a burgher: knee-length cote with pale hem, cuffs and placket, a short shoulder cape and a soft feathered cap of the same cloth, linen collar, belt with a purse, hose, pointed shoes, a trimmed beard |
| `critter_cart.glb` | 3 488 in the file; 2 695 + one load (sacks 232, hay 204, barrels 357) drawn | 15 | 15 | 18.1 × 6.4 × 7.1 | a two-wheeled farm cart and its draught horse in collar, pad, bridle with blinkers and reins |
| `hero_king.glb` | 6 770 | 12 | 18 | 5.0 × 4.8 × 8.2 (the crown's cross; the head's top 6.9) | the King: arched crown on an ermine roll, ermine cape with its tails, collar of office, crimson mantle with a train, gilt cuirass, fauld, vambraces, gauntlets and sabatons over a skirt of cloth of gold, a sword of state |

Each is one armature and one skinned mesh, `COLOR_0` (part tints, ground-to-top gradient, uneven dye, dust at the
hems, baked ambient occlusion), no UVs, no textures, no emission, nothing double-sided, no `fur_len`. Origin, facing
(+X) and names as the toon twins: armature / mesh `villager` / `villager_mesh`, `city_folk` / `city_folk_mesh`,
`cart` / `cart_mesh`, `hero_rig` / `hero_king`.

## Rigs: the toon bones, plus

- **villager, city_folk**: the heroes' twelve bones with `hips` exported as **`body`**: `root > body > chest > head,
  arm_L > hand_L, arm_R > hand_R`; `body > leg_L > shin_L, leg_R > shin_R`. Added to the toon's seven: `chest`,
  `hand_L`, `hand_R` (the forearms), `shin_L`, `shin_R`. `head` and the arms now hang from `chest`, and the townsman's
  legs from `body` (the toon's hung from `root`). Smooth skinning by the heroes' weight functions.
- **cart**: `root > body > neck > head; body > tail, leg_FL > shin_FL, leg_FR > shin_FR, leg_HL > shin_HL, leg_HR >
  shin_HR; root > cart > wheels`. Added to the toon's ten: `head` and the four shins (the joints of `horse.glb`).
- **king**: `hero_rig` exactly as the nine real heroes (the toon ten plus `shin_L`, `shin_R`), 1.08 times a hero.

Every clip keys every bone (rotation, location, scale) and every file's JSON was compared with its toon twin: bone
names, clip names and lengths, node names all present.

## Clips: toon names and lengths

| file | clips (seconds) |
|---|---|
| villager (30 fps) | `idle` 2.0 loop, `walk` 0.8 loop, `run` 0.5 loop (the panic run: both arms thrown up and waving, two waves a stride), `death` 1.0 (knocked back, flat on his back, head toward -X, a bounce; the last frame is the corpse) |
| city_folk (30 fps) | `idle` 2.0, `walk` 0.6, `run` 0.4 (arms up), `death` 0.667 |
| cart (30 fps) | `idle` 2.4 (the horse lowers its head, flicks its tail), `walk` 0.8 (four-beat plod, knees fold, the body height fitted to the lowest hoof; wheels a quarter turn = 3.1 px), `run` 0.4 (the Level 1 gallop, the cart bouncing; wheels three quarters of a turn = 9.4 px, 23.6 px/s as the toon), `death` 0.9 (horse on its side, cart tipped) |
| king (24 fps) | the heroes' nine at their lengths and `cower` 1.0 loop. He carries the sword as the staff classes carry a staff, so `run`, `heal`, `stunned`, `death` are theirs; `idle` frets (looks about, the hand at his belt restless), `walk` is a heavy roll, `attack_melee` brandishes the sword, `attack_ranged` points, `cast` wards the beast off, `cower` crouches low behind the sword with the left arm over the crown |

The wheels keep eight spokes on sixteen felloes, so the wheel clips still loop.

## Roles the levels use

- **villager**: `cloth_main` (tunic, sleeves) is authored at `#b89a68` and `hair` at `#6e4a2a`, **the toon file's
  values**, because `js/levels3d/village.js` swaps them by ratio (`V_CLOTH`, `V_HAIR`): do not change either side
  alone. `hat` (a straw hat), `basket` (a basket of apples hanging from the right fist), `tool` (a hoe upright in
  it, standing on the ground) are each one role, hidden by seed as before. Others: `skin`, `skin_lip`, `sclera`,
  `eye`, `cloth_trim` (apron), `cloth_dark` (hose), `cloth_hood`, `cloth_wrap`, `leather`, `leather_dark`, `strap`,
  `metal_dark`.
- **city_folk**: `cloth_main` is the cote, the shoulder cape (a darker dye in `COLOR_0`) and the cap: the levels
  repaint it to `FOLK[col]` by its mean, the shading stays. Others: `cloth_trim`, `cloth_dark` (cap roll),
  `cloth_hose`, `leather`, `leather_dark`, `gold`, `feather`, `hair`, the face roles.
- **cart**: `load_sacks`, `load_hay`, `load_barrels` as before (their ambient occlusion is baked one load at a time).
  The horse: `fur`, `fur_sock` (the toon's `sock`: renamed so it is fur, not leather, in the real look), `mane`,
  `hoof`, `muzzle`, `eye`; harness `leather`, `leather_dark`, `metal_dark`, `brass`; `wood`, `wood_dark`.
- **king**: `cloth_main` (`#ffd75a`, PAL.gold) is now the **skirt and sleeves of cloth of gold**; the plate is `gold`
  (so it is polished metal in the real look), with `gold_dark` (belt, soles) and `gold_hi` (crown pearls and cross,
  the cuirass's ridge, belt boss, sword knobs: where a glint belongs). `cape` (mantle, the crown's velvet), `ermine`,
  `ermine_spot`, `gem`, `gem_blue`, `hair` (white), `skin`, `skin_lip`, `sclera`, `eye`, `cloth_trim`, `blade`,
  `leather_grip`, `metal_dark`. Gone with the toon face: `eye_hi`, `blush`, `mouth`.

People follow the heroes: `sclera` + `eye`, no `eye_hi`, life-size eyes. The horse has no `eye_hi` either.

## Checked (2026-12-14, dev server on 3303, `--look real --gpu`)

- `tools/scenes.mjs --only level4,level6,level7`: `"errors": []` in the real look and in the toon look.
- Staged close scenes (`--run`): villagers in six tunics and five hair colours with hat, basket and hoe; the panic
  run; plain, squashed and charred bodies; carts with each load, standing and bolting; townsfolk in the six `FOLK`
  colours, their bodies; the King idle, cowering, crushed; the Humanstiary portraits of all four
  (`portrait3d.thingPortrait`): all drawn, no errors.
- Cost, the level scene with the toon twins served in place of these four files and then with them (same scene):
  Level 4 1.990 M → 2.025 M triangles, Level 6 2.448 M → 2.538 M, Level 7 3.358 M → 3.421 M. Draw calls: none
  added (each is one merged skinned mesh, as its twin; the counts differ run to run by what the raid is doing).

## Weak spots

- One villager and one townsman: every one of them is the same man in another colour. No women, no children.
- `tool` is one role and so one surface: the hoe's haft is brown-tinted metal, not wood (see needs, 1).
- The townsman's corpse lies in the file's own olive cote (the levels do not repaint corpses: as the toon).
- No cloth bones. The King's cape and mantle are weighted to chest, hips and a little to the arms and legs: arms
  raised high (`run`, `heal`, `cower`) pass through the ermine cape's edge; lying dead the mantle's sides stand up
  beside him until the engine squashes the corpse. The train is rigid and slides with him.
- The sword keeps one angle to the forearm (no wrist bone): in `walk` its point skims the ground.
- The cart's shafts and reins belong to the cart and the horse bounces between them: at a gallop the shafts slide
  a little in the tugs. `death` is the toon's simple topple (the level shows `cart_wreck` at once).
- Light heads (about 450 triangles against the heroes' 1 000): fine at game size and in the portrait, plain in a
  close-up. The King has the heroes' full head.
- The Level 6 camera stands far off and the evening is dim: townsfolk are a dozen pixels of colour there.

## Needs from the engine

1. **A second hidden role for the hoe's haft** in `village.js villagerLook` (hide `staff_tool` wherever `tool` is
   hidden): the haft could then be wood. Until then the whole hoe is `tool`, and nothing breaks.
2. **Walk pace** (`village.js paced(v, c, 'walk', 2)` / `'run', 3`): one loop per 2 / 3 px was set for the toon's
   short legs. These legs are longer (an estimate, not measured: about twice the ground a cycle); a stride near 4
   and 6 should stop the feet skating.
3. **Heights over the King**: the crown's cross is at 8.2 (times 1.15); anything floated over his head at the toon
   height (7.5) sits in the crown. In `cower` he is about 2 lower.
4. Nothing reads `gold_hi` yet (`assets/README-adds.md` suggests the 2D glint there): the role is still there.
5. If corpses of merged critters get repainted one day (`CITY_CORPSES`), `cloth_main` here takes it as the living do.

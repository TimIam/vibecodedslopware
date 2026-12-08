# boss.glb: the forest beast

Built by `the-endgame-is-3d/blender/boss.py`. Nothing in the GLB was made by hand. It is a big, shaggy, slightly
sad-eyed forest beast in the 2D boss's default look:

- long snout with a big dark nose
- bull horns that sweep out and forward
- a bare neck and a shaggy back: about 60 long, round-tipped fur locks of varied length, scattered (no rows) in layers:
  long locks hanging down the flanks, the back, shorter locks over the shoulders and a thick ruff round the front of
  the shoulders that frames the bare neck. Each lock runs from a dark root (#5a3a22) through the mid coat (#a8714a) to
  a warm light tip (#d29a66), in COLOR_0, so the toon steps paint it in bands. The locks are shaded smooth, with their
  normals leant towards the coat under them (custom normals in the GLB), so the coat shades as one soft mass instead of
  folded-paper facets
- a tufted tail
- clawed paws on four stubby legs
- big round eyes (cream white, amber iris, dark pupil, two white catch-lights) under heavy frowning lids and bushy
  brows, set clear of the horns, whose roots sit back and up on the crown
- a pale tan muzzle patch (lower snout and chin) that fades in from a darker tan where it meets the head, so the snout
  reads apart from the head at game scale
- a small underbite with two tusks
- a bald mossy patch on its back with a two-leaf sprout

## Rebuild

From the worktree root:

```
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python the-endgame-is-3d/blender/boss.py
```

The build takes about 2 s and writes `the-endgame-is-3d/assets/boss.glb`. Options after `--`: `--out <glb>`, and
`--blend <file.blend>` to save the scene for inspection. With `BOSS_DEBUG=1` set, it prints every frame where a leg
cannot reach its foot target.

### Check and preview

```
blender --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --out <dir> [--only turn,poses,game,report]
```

The preview script re-imports the GLB into an empty scene. It fails if any clip is missing, and it prints the bone,
triangle and material counts. It then renders Eevee sheets with the toon preview materials from `common.py`:

- `turnaround.png`
- `poses_1.png` and `poses_2.png`: 4 key times per clip
- `game.png`: the boss at demo-camera scale
- `report`: prints where the paw, forepaws and mouth are at the hit frames

## Size, axes, mesh

- Units: 1 unit = 1 world px. Origin on the ground under the middle of the body. The boss faces +X, Blender +Z is up,
  and its left side is Blender +Y (three −Z). In three, set `rotation.y = -g.boss.face`.
- Size: about 26 from nose to rump and 33.5 overall (from the horn tips to the tail tuft), 17 wide, about 14 at the
  shoulder fur and 16.5 at the horn tips.
- Mesh: one skinned mesh, `BossMesh`, 8.3k triangles, under the armature node `Boss`. It has 12 primitives, one per
  material.
- Every part is wound outwards (the horns, tail and fur locks used to be wound inside out, which hid them from the
  engine's inverted-hull outline; they now get the ink line too).
- Vertex data: `POSITION`, `NORMAL`, `COLOR_0`, `JOINTS_0`, `WEIGHTS_0`, with at most 4 influences per vertex.

### Materials

Each material's base colour is exported as `baseColorFactor`. `COLOR_0` holds a shade multiplier that three multiplies
in. On `fur` it is relative to the light tip colour and slightly warm (about 0.38–1.0): dark lock roots, the mid coat
on the body, ears, tail and socks, the light tip colour at the lock ends. On other materials it is grey.

| material | colour | what |
|---|---|---|
| `fur` | #d29a66 | the whole coat, at its lightest (the lock tips; the body shows about #a8714a). To recolour for the picked fur, set this colour to the picked colour's light shade; COLOR_0 keeps the shading. |
| `skin` | #d8b088 | the muzzle patch and chin. COLOR_0 runs from about 0.74 at the edge (≈ #c9a27a) to 1.0 at the front. |
| `nose` | #3a2620 | the big nose |
| `horn` | #efe0bc | horns and tusks (tips darker via COLOR_0) |
| `claw` | #e9dcc0 | 12 claws |
| `sclera` | #f6ecd2 | the cream eye whites |
| `eye` | #ffcf3a | amber irises |
| `pupil` | #1d1410 | pupils |
| `glint` | #ffffff | eye catch-lights (two per eye). Keep them unlit or bright, no outline. |
| `mouth` | #b4443a | inside of the mouth and the tongue. Only seen when the jaw opens. |
| `moss` | #7fa04a | the mossy saddle on the back |
| `leaf` | #a7c957 | the sprout |

## Bones (25)

| bone | parent | notes |
|---|---|---|
| `root` | none | at the origin. Only `death` rotates and moves it. |
| `body` | root | hips. Pivots at the haunches, so `stomp` rears up about the back legs. |
| `spine` | body | chest and shoulders |
| `neck` | spine | |
| `head` | neck | |
| `jaw` | head | lower jaw, tusks, tongue and beard. Opening tips it down. |
| `mouth` | head | **The fire-breath origin.** Sits at the snout tip between the jaws, rest position Blender (16.18, 0, 7.28) = three (16.18, 7.28, 0). It is not a deform bone. Use its world position, and take the direction from `g.boss.face` (or the head's forward). |
| `ear_L`, `ear_R` | head | droopy ears |
| `tail1`, `tail2`, `tail3` | body | the tuft rides `tail3` |
| `coat` | body | The outer half of each fur lock rides it partly (up to 0.85 at a flank lock's tip). It is still in every clip except `death` (it drops the lock ends towards the ground and tucks them in, location and scale keys) and a small bounce in `walk` and swish in `shake`. Nothing in the engine needs to touch it. |
| `leg_FL_up`, `leg_FL_low`, `paw_FL` | spine | front left. Claws ride the paw. |
| `leg_FR_up`, `leg_FR_low`, `paw_FR` | spine | front right. This is the swiping paw. |
| `leg_BL_up`, `leg_BL_low`, `paw_BL` | body | back left |
| `leg_BR_up`, `leg_BR_low`, `paw_BR` | body | back right |

L means the boss's left, Blender +Y.

## Clips

Every clip is keyed every frame at 30 fps and exported sampled, with linear interpolation. All clips are in place: the
root does not travel, except for a short slump in `death`. Hit times are measured from the start of the clip, which is
the moment of the cast (`b.act` starts with `t = 0`). They match `ABIL` in world.js:

- **swipe:** wind 0.22, dur 0.14
- **stomp:** wind 0.85, dur 0.2
- **breath:** wind 0.45, dur 1.7
- **roar:** wind 0.35, dur 0.45
- **shake:** wind 0, dur 0.3

| clip | length | loop | timing |
|---|---|---|---|
| `idle` | 2.4 s (72 f) | yes | One slow breath, a look around, a left-ear flick at about 1.5–1.8 s, a lazy tail sway. |
| `walk` | 0.6 s (18 f) | yes | Four-beat walk with no foot sliding at **23 px/s** (BOSS_SPEED): one cycle covers 13.8 px. Play at `timeScale = speed / 23`. |
| `swipe` | 0.5 s (15 f) | no | The right forepaw rears up and out to the right (0–0.12), then rakes across the front from right to left. **Hit 0.22 s:** the paw is straight ahead of the face, the middle of the 2.0 rad arc. It has swept through by 0.32–0.36, where the act ends. Back to rest by 0.5; cut from 0.36 on if needed. The rear clips the 0.7 s cooldown. |
| `stomp` | 1.3 s (39 f) | no | Rears up on the hind legs (0–0.55), hangs and trembles (0.55–0.72), then drops. **Hit 0.85 s:** both forepaws land, with a squash through the 0.2 s dur to 1.05. Settles by 1.3. |
| `breath` | 2.4 s (72 f) | no | Inhale with the chest up and the head back (0–0.45). **Fire 0.45 s:** the head thrusts forward, the jaw is wide by 0.5 and holds with a slow sway and jaw flutter until **2.15**. Closes by 2.4. The fire comes from the `mouth` bone. |
| `roar` | 1.0 s (30 f) | no | Gathers low with the head down (0–0.35). **Roar 0.35 s:** throws the head up with the jaw wide, then shakes it (to 0.8). Settles by 1.0. |
| `shake` | 0.3 s (9 f) | yes | Wet-dog shimmy to throw the rider: 3 roll swings with the head, ears and tail whipping. Starts and ends at rest, so it can repeat on every Space press (cooldown 0.32). The hit is at 0 (wind 0). |
| `hit` | 0.333 s (10 f) | no | A flinch: head jerks back, ears pin. Peak at 0.05, back to rest by 0.33. Layer it over others or play on `b.flash`. |
| `evade_run` | 0.6 s (18 f) | yes | The sulky bounding gallop home on EVADE (1.1 × speed, 25.3 px/s), rocking, ears flapping, mouth open. 15.2 px per cycle. |
| `death` | 1.8 s (54 f) | no, clamp | Staggers back (0–0.4), sags onto its haunches (0.3–0.8), then flops over onto its right side (0.75–1.2) with a little bounce. The coat goes limp as it flops (the `coat` bone lays the locks down onto the body), the legs stick out stiff with the upper pair raised, and the back-left leg gives a last twitch at 1.5–1.75. The last frame is the corpse pose: hold it (`clampWhenFinished`). |

## Notes for the renderer

- **Weak spot:** the 2D game draws the rider's weak-spot sigil 4 px behind the centre on the back. The bald mossy
  saddle is centred at Blender x ≈ −1.3 on top of the back (z ≈ 12.5) and is a natural place for it.
- **Outlines:** the preview uses an inverted-hull outline 0.22 thick in dark brown #2a1a14. The thin sprout leaves get
  a heavy rim from that; drop the outline on `leaf` if it looks noisy.
- **Stomp tremble:** the 2D boss lifts its sprite 3 px while winding a stomp. The 3D clip rears much higher, so don't
  add extra lift.

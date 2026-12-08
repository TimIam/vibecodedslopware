# The modular boss rig

`assets/boss.glb` holds one armature (`Boss`, 53 bones), 26 clips and one skinned mesh per look option. Built by
`blender/boss.py` + the modules in `blender/boss_parts/`. `assets/README-boss.md` is generated on every build and is
the exact list of meshes (triangles, materials, bones), bones (rest positions) and clips (length, hit time); this file
is the contract: what the engine must do, and how to write a part.

- [1. For the engine](#1-for-the-engine-boss3djs)
- [2. For part authors](#2-for-part-authors-blenderboss_parts)
- [3. Slots: where each attaches, how big it may be](#3-slots)
- [4. Clips](#4-clips)
- [5. Build, preview, verify](#5-build-preview-verify)
- [6. Known gaps / needs from others](#6-known-gaps--needs-from-others)

## 1. For the engine (`boss3d.js`)

### 1.1 Which meshes to show

Mesh node names: `core`, `<slot>_<index>_<name>` (slots `head horns neck back tail legs`), and for limbs
`limbs_<index>_<name>__legs<j>` (one per leg count j = 0 four, 1 six, 2 eight). Each mesh node also carries
`userData` (glTF extras): `{ slot, index }`, plus `legs: j` on limbs meshes, `hide_legs: 1` on limb styles that
replace the whole leg (tentacles), `placeholder: 1` on stand-ins.

```js
const RX = /^(head|horns|neck|back|tail|limbs|legs)_(\d+)_[a-z0-9]+(?:__legs(\d+))?$/;
let hideLegs = false;
root.traverse(o => {
  if (!o.isMesh) return;
  const m = RX.exec(o.name);
  if (!m) return;                                   // core (and anything unknown) stays visible
  let vis = +m[2] === (look[m[1]] | 0);
  if (vis && m[3] !== undefined) vis = +m[3] === (look.legs | 0);
  o.visible = vis;
  if (vis && o.userData.hide_legs) hideLegs = true;
});
if (hideLegs) root.traverse(o => { if (o.isMesh && o.name.startsWith('legs_')) o.visible = false; });
```

- `look.legs === 3` (None): no `limbs_*` mesh matches (there is no `__legs3`), `legs_3_none` (a slug's foot) shows.
  **No body drop is needed**: the foot fills the gap under the belly and the boss keeps its height, so the rider, the
  sigil and every effect height stay as they are.
- A missing mesh is normal (`horns_3_none` never exists; options not built yet): show nothing for that slot.
- The default look is `rig.default` (see 1.5): `core, head_0_snout, horns_0_bull, neck_0_bare, back_0_shag,
  tail_0_tuft, limbs_0_claws__legs0, legs_0_four`. Rendered against the demo's fused boss it differs in under 0.4 %
  of pixels (outline anti-aliasing).
- Until this filter exists the demo engine shows **every** part at once (it clones the whole scene).
- Outlines: every mesh is closed or closes against `core` along shared edges; build the inverted hull per mesh.

### 1.2 Long neck (`look.neck === 3`)

The head, and everything weighted to it (head mesh, horns, mouth bones), moves forward and up. Mechanism: bone
`head_long` (child of `neck`, like `head`; never animated, not a deform bone) sits where the head goes.

```js
const head = root.getObjectByName('head'), to = root.getObjectByName('head_long');
if (look.neck === 3 && head && to) head.position.copy(to.position);     // once, when the view is built
```

Once is enough: `boss.py` strips every translation track except `root`, `body`, `coat`, `slug` (and every scale
track except `coat`), so the mixer never writes `head.position`. Do it on the clone that belongs to that look (views
are keyed by look, so there is nothing to undo). The offset is (3.57, 0, 2.21) GLB units = three (3.57, 2.21, 0) in
armature space. `neck_3_long` is modelled to fill the gap in that pose.

### 1.3 Mouth

`mouth_<i>` (i = `look.head`, 0..5) is a non-deform child of `head` at the mouth tip of head i: fire, the beam and
carried things start there. All six always exist (a head that is not built yet reports the default tip). `mouth` is
the same point as `mouth_0`, kept for the demo engine.

### 1.4 Coat colour and Cow Skin

Materials `fur` and `fur_spot` have the same base colour. Normal: tint both to the coat. `look.cow`: tint `fur` to the
white coat (`COW_WHITE`) and `fur_spot` to the patch colour (`look.fur` ramp, or `COW_DARK`). About a third of the
coat faces (body, locks, legs, tail, head, mane...) are `fur_spot`, picked by 3D blobs in boss space. Any part that
uses `fur` gets patches automatically. `COLOR_0` on fur is a shade relative to the lock tips (dark roots), so a white
coat needs a light tint.

### 1.5 Rig data in the file

`root.getObjectByName('Boss').userData.rig`:

```
{ version: 2, default: "core,head_0_snout,...", mouth: { "0": "mouth_0", ... },
  long_neck: { neck: 3, bone: "head", copy_position_of: "head_long" },
  legs: { "0": "F,B", "1": "F,M,B", "2": "F,N,O,B" },
  clips: { tail: { len: 0.7333, loop: 0, hit: 0.3 }, ... },      // hit -1 = none
  carry_jaw_deg: 15 }
```

### 1.6 Bones the engine may care about

`root > body > spine > neck > head > { jaw, mouth, mouth_0..5, ear_L, ear_R }`, `neck > head_long`,
`body > { tail1 > tail2 > tail3, coat, slug }`, `spine > { wing_L, wing_R }`. Ten legs, each
`leg_<P><S>_up > leg_<P><S>_low > paw_<P><S>`, P in `F N M O B` (front to back), S in `L R`: F and B are the
default pairs (all leg counts), M the middle pair of six legs, N and O the inner pairs of eight. F and N hang from
`spine`, M, O and B from `body`. Every clip animates all ten; legs a look does not show animate unseen.
Nothing needs hiding or scaling by bone.

## 2. For part authors (`blender/boss_parts/`)

Write **one module** in `blender/boss_parts/` (any file name; you own it). `boss.py` imports every module there and
builds each entry of

```python
PARTS = { 'horns_1_ram': build_fn, ... }        # names: boss_parts.ALL_NAMES, exactly
```

into its own mesh. A module that fails to import, or a part that throws, is logged (`PLUGIN ... FAILED`, with the
traceback) and left out; everything else still builds. The same name in two modules: the alphabetically later module
wins. `boss.py`'s two placeholders (`back_4_batwings`, `neck_3_long`) vanish as soon as a module defines those names.

Names (index = place in `LOOKS`): head `snout cyclops croc turtle bird booper`; horns `bull ram antlers none short`
(do not build `horns_3_none`); neck `bare mane collar long frill`; back `shag plates shell mushrooms batwings`; tail
`tuft club stinger whip fox switch`; limbs `claws hooves talons tentacles`; legs `four six eight none`.

### 2.1 Coordinates

Author in **design units**: +X ahead, +Y the boss's left, +Z up, origin on the ground under the body. On the way out
everything is multiplied by 0.85, and before that every vertex is scaled 1.18 about the head pivot (9.6, 0, 11.4) *by
its head weight* (sum of weights on `head`, `jaw`, `ear_L`, `ear_R`). So model head things at the size of the
numbers in section 3 and they come out a size up, like the default head. `B.to_final(p, weights)` tells you where a
design point lands in the GLB.

### 2.2 The builder `B`

`build_fn(B)`; geometry goes into the mesh named after the part.

| call | what |
|---|---|
| `B.add(verts, faces, material, weight, color=1.0, normals=None, fix_winding=True, spots=True, long=False)` | adds one piece. `verts` list of Vector / tuples; `faces` index tuples (tris or quads); `weight` a dict `{bone: w}` for the whole piece, a list of dicts (per vertex) or `fn(co) -> dict` (at most 4 kept; a vertex with none raises); `color` a float / (r, g, b) or `fn(i, co)`: the COLOR_0 shade (on `fur` a float is relative to the mid coat: body 0.84, darker = shadow); `spots=False` keeps fur out of the cow patches; `long=True` see 3.3 |
| `B.mat(name, hex, rough=0.85)` | get or make a role material. Existing: `fur fur_spot skin nose horn claw eye sclera pupil glint mouth moss leaf` (+ `wing wing_bone` while the placeholder wings exist). New roles are fine: name them by role (`plate`, `shell`, `shell_seam`, `beak`, `leather`, `spike`, `cap`, `cap_dot`, `tentacle` ...) and list them in your report so the engine can map them |
| `B.sphere(center, semi, seg=10, rings=7, rot=None)` | ellipsoid -> (verts, faces); `2 * seg * (rings - 1)` triangles |
| `B.sweep(points, radius_fn(t), sides=7, flat=1.0, up, cap_tip=True)` | tapered tube -> (verts, faces, ts); t 0..1 along it |
| `B.catmull(points, per=4)` | smooth polyline through points |
| `B.clump(root, dirn, length, width, droop, wts, shade, curl, nrm, thick, sides=5, big=False, twist, root_k, coat, mat_name='fur', long=False)` | one fur lock (35 triangles; 54 with `sides=6, big=True`) |
| `B.shag(kind, keep=None, cheap=False)` | re-lays the default coat's locks of layer `'flank' 'back' 'shoulder' 'ruff'` into your part; `keep(lock)` filters (`lock['at']` root point, `lock['angle']` degrees round the body); `cheap` = 35-triangle locks. Counts: flank 17, back 13, shoulder 12, ruff 16 |
| `B.moss_saddle()` | the mossy weak spot and sprout (about 340 triangles) |
| `B.torso_w(p, allow=('body','spine','neck','head'))`, `B.norm_w(w, keep=4)`, `B.tail_w(t)`, `B.body_w(p)` | weights: by distance to the torso bones; normalise; along the tail (t 0 rump .. 1 tip: body, tail1, tail2, tail3); the fused body's own |
| `B.HEAD` | `{'head': 1}` |
| `B.cast(origin, dir)`, `B.surface(x, angle_deg)`, `B.top(x, y)` | rays onto the bare default body (no fur): hit tuple; (point, normal) at station x, angle from the top of the back (+90 = left flank); (point, normal) straight down |
| `B.skull(cut_x=None, bulge=0.9)`, `B.snout_jaw()`, `B.eye(E, sy, k=B.EK, look=None, lid=True)`, `B.eye_centre(sy)`, `B.brow(E, sy)`, `B.ears()`, `B.crown_tuft()`, `B.cheek_ruffs()` | the default head in pieces (3.1) |
| `B.joints(L)`, `B.leg_bones(L)`, `B.leg_parent(L)`, `B.paws(legs)`, `B.sock_shade` | leg L (`'FL'`, `'MR'` ...): rest (hip, knee, ankle, toe); bone names (up, low, paw); `'spine'`/`'body'`; the Paw frames of a leg count; the leg colour fn |
| `B.A` | dict of the attachment frames of section 3 |
| `B.V, B.lerp, B.clamp, B.smooth01, B.frame_from, B.GRAV, B.BACK, B.Vector, B.Matrix, B.Euler, B.Quaternion, B.spot(p), B.hp(p), B.LONG, B.bone_head(n), B.bone_tail(n)` | small things |

Rules: wind faces outwards (`fix_winding` does it for closed pieces; pass `False` for open sheets and give both
sides); no textures, no UVs; smooth shading; keep each part **<= 1200 triangles** (the build prints `OVER BUDGET`);
weights only to the deform bones listed in `README-boss.md`.

### 2.3 A worked example: `boss_parts/default_parts.py`

Three default parts go through the interface: `horns_0_bull` (rigid on one bone), `tail_0_tuft` (weights along a
chain + locks), `limbs_0_claws` (per paw). The horns, whole:

```python
def horns_bull(B):
    for sy in (1, -1):
        pts = B.catmull([(8.7, 2.0 * sy, 14.2), (8.9, 4.5 * sy, 14.9), (9.9, 6.6 * sy, 15.9),
                         (11.6, 7.4 * sy, 17.2), (13.1, 6.5 * sy, 18.3)], 3)
        v, f, ts = B.sweep(pts, lambda t: 1.35 * (1 - t) ** 0.8 + 0.12, 7)
        B.add(v, f, 'horn', B.HEAD, lambda i, co, ts=ts: B.lerp(1.0, 0.68, B.smooth01(0.55, 1.0, ts[i])))
        v, f = B.sphere((8.8, 2.4 * sy, 14.1), (1.25, 1.1, 0.9), 8, 5)      # fur band round the root
        B.add(v, f, 'fur', B.HEAD, 0.85)

PARTS = {'horns_0_bull': horns_bull}
```

`boss_parts/legs.py` is a second example (legs along bones, the slug).

### 2.4 Special signatures

- **head**: `build_fn(B)` must `return {'mouth': (x, y, z)}`: the mouth tip in design units (between the jaws at the
  front; default (17.6, 0, 9.0)). It becomes bone `mouth_<i>`.
- **limbs**: `build_fn(B, paw)`, called once per paw for four, six and eight legs (three meshes come out). `paw`:
  `.L` ('FL'...), `.pair` (F N M O B), `.side` (+1 left, -1 right), `.legs` (0/1/2), `.s` (size: 1, 0.86, 0.72),
  `.c` (paw centre), `.semi` (paw ellipsoid radii), `.tip_x` (front edge), `.bone` (paw bone), `.low`, `.up`,
  `.parent`, `.hip .knee .ankle .toe` (rest joints), `.n` (leg count), `.index` (0 = front pair). Scale everything
  by `paw.s`. A style that replaces the whole leg (tentacles): add `HIDES_LEGS = {'limbs_3_tentacles'}` to the
  module; the legs mesh is then hidden and you build from `paw.hip` down, weighted `up -> low -> bone`.

## 3. Slots

Design units throughout (GLB = x 0.85; head things x 1.18 about the head pivot first; README-boss.md has both).

### 3.1 head: on bones `head`, `jaw`, `ear_L`, `ear_R` (+ `neck` for a soft join)

- Joins `core` at the **neck seam**: a ring centred (9.0, 0.1, 10.4), radius about 4.2, in the plane x = 9. The core
  is closed there by a low dome (0.7 forward). A head must cover that ring: start at or behind x = 9.
- Head pivot (9.6, 0, 11.4). Default skull: a ball centre (10.6, 0, 11.4) radius 3.3; snout to x = 18.3; jaw pivot
  (10.8, 0, 9.2): geometry on `jaw` swings down about it (up to 48 degrees in `roar`), so keep upper and lower
  halves separate. Eyes at (12.22, +-1.43, 12.56), eye scale `B.EK = 0.72` (Tim asked for the smaller eyes: keep it for
  normal eyes). Ears: bones `ear_L` (9.6, 3.0, 12.7) -> (9.4, 5.6, 11.6).
- Envelope: x 8.5 .. 25 (bird beak), |y| <= 5, z 7 .. 15.5. Horns sit on the crown at (8.7, +-2.0, 14.2): leave it
  clear.
- Shortcut for the 2D heads (same skull, other muzzle): `B.skull(cut_x=12.4)` gives the default fur skull with the
  snout cut off and closed by a blunt fan; then your muzzle / beak, `B.eye(...)`, `B.brow`, `B.ears()`,
  `B.crown_tuft()`, `B.cheek_ruffs()` (hides the neck join). `B.skull()` + `B.snout_jaw()` is the whole default.
  Rough triangle costs: full skull ~500, an eye ~400, ears ~160, cheek ruffs ~140, crown tuft ~105.

### 3.2 horns: rigid on `head`

Roots (8.7, +-2.0, 14.2) on the crown, behind and above the eyes (so they clear the eyes from the game camera).
Default span |y| <= 7.4, top z 18.3. Envelope |y| <= 13, z <= 20, x 2 .. 14.

### 3.3 neck: on `spine`, `neck` (and `head` for Long neck)

- `neck_0_bare` is the default **ruff**: 16 locks in two rings at x = 6.3 and 7.3 round the front of the shoulders.
  Another neck option replaces it: re-lay it with `B.shag('ruff')` if you want it (864 triangles; `cheap=True` 560).
- The neck runs from the shoulders (x about 6, radius about 4.5) to the head pivot. Mane / collar / frill envelope:
  x 2 .. 10, radius <= 10 about the line (5, 0, 10.5) -> (9, 0, 11.3); rigid on `neck` or `B.torso_w`.
- **Long neck**: the engine moves the `head` bone by `B.LONG` = (4.2, 0, 2.6) (1.2). Model the neck **in that long
  pose**, from the shoulders to the moved head pivot (13.8, 0, 14.0), weights ramping `spine -> neck -> head`, and
  pass `long=True` to `B.add` / `B.clump`: each vertex is then moved back by its head weight x LONG, so it lands
  right once the engine moves the bone. See `placeholder_long_neck` in boss.py (a 9-sided tube radius 3.5 -> 3.0).
  The preview applies the offset for `--look neck=3`.

### 3.4 back: on `body`, `spine` (`B.torso_w(p, ('body', 'spine'))`), `coat`, `wing_L`, `wing_R`

- `back_0_shag` = the 13 'back' locks (top of the torso, within 66 degrees of the spine line, x -11.2 .. 4.0) + the
  moss saddle. The flank skirt and shoulder locks stay in `core`. So another back option starts from a **bald back**:
  re-lay what you want with `B.shag('back', keep=..., cheap=True)` (455 triangles all 13) and `B.moss_saddle()`.
- Bare back height: `B.top(x, y)`; the saddle top is (-1.5, 0, 14.6); the spine line runs about z 13.5 (rump, x -10)
  to 15.2 (shoulders, x 3). Lock tops stand about 1.5 above the skin. The rider and the sigil sit on whatever is
  highest here (the engine raycasts visible meshes).
- Envelope: x -12 .. 5, |y| <= 7.5 (shell rim), z <= 19; wings below.
- **Bat wings**: bones `wing_L` (1.5, 2.6, 13.2) -> (-1.5, 9.5, 16.0) and `wing_R` (mirror), children of `spine`.
  Rest = half open: out, a little back and up. Model the wing along the bone, membrane fanning back from it (2D: tips
  reach 18.5 px out and 14 px behind the centre: about |y| 20, x -15 in design units); weight it rigid on the wing
  bone, the root blended to `spine`. Keyed in every clip: slow fold in `idle`, bob in `walk`, thrown wide in `roar`,
  one beat a stride in `evade_run`, swept back in `charge_run`, limp in `death`. A membrane is an open sheet: give
  both windings, `fix_winding=False`.

### 3.5 tail: on `body` (root), `tail1`, `tail2`, `tail3`

Root (-9.4, 0, 10.6) on the rump. Bones: tail1 (-10.2, 0, 11) -> (-13, 0, 12.2) -> tail2 -> (-15.6, 0, 12.0) ->
tail3 -> (-17.2, 0, 10.8). Default path `B.A['tail_path']`, radius 1.25 -> 0.75, tuft to x about -20. Weights
`B.tail_w(t)`; anything past the last bone rigid on `tail3`. Envelope: x >= -27, |y| <= 5 (stinger curl), z 6 .. 17.
The `tail` clip swings the three bones up to 46 + 40 + 36 degrees sideways: long tails sweep wide.

### 3.6 limbs and legs

- Paw centres (four legs, size 1): front (6.0, +-5.0, 1.05), back (-5.6, +-4.8, 1.05), radii (2.3, 2.0, 1.1), front
  edge x + 2.15 / 2.05. Six legs: sizes x 0.86, extra pair M at (0.3, +-8.6, 0.90). Eight: x 0.72, N at
  (2.3, +-8.6, 0.76), O at (-1.6, +-8.6, 0.76). Inner pairs are splayed (hip (x, 4.8, 8.4), knee (x, 8.4, 7.2), ankle
  (x + 0.2, 8.6, 1.5)), knees out past the fur skirt.
- `legs_0_four` is cut from the fused body (so the default has no seam); `legs_1_six` / `legs_2_eight` are closed
  tubes along the bones + paw ellipsoids; `legs_3_none` is the slug foot on `body`, `spine`, `slug`.
- The core is capped where the four default legs leave it (rings radius about 3.1 at z about 6, under the skirt).

## 4. Clips

Table with lengths and notes: `assets/README-boss.md`. Summary (hit = seconds from clip start):

| ability / state | clip(s) | how to drive |
|---|---|---|
| swipe, stomp, breath, roar, shake, hit, idle, walk, evade_run, death | as the demo | unchanged; hits 0.22, 0.85, 0.45, 0.35, 0 |
| tail | `tail` (even strikes), `tail_b` (odd, mirrored) | clip time = `a.t`; hit 0.30. On a repeat the act rewinds to 0.15: switch to the other clip at 0.15 (`a.n % 2 ? 'tail_b' : 'tail'`); `tail(0.46)` = `tail_b(0.15)` so there is no pop. `tail` sweeps from the boss's left to its right |
| summon | `summon` | time = `a.t`; stamp + bellow at 0.50, held to 0.8 |
| beam | `beam_wind` then `beam_hold` (loop) | `beam_wind` time = `a.t` (0.9 s, its last frame = `beam_hold` frame 0); loop `beam_hold` while `a.fired`; beam origin `mouth_<i>` |
| ice | `ice` | time = `a.t`; left forepaw stamps at 0.30 |
| charge | `charge_wind`, `charge_run` (loop), `charge_leap` | wind-up: time = `a.t` (0.333 s, hold the last frame); running out and back: `charge_run` at timeScale 1; leap (`a.from` set): `charge_leap` at time `0.5 * a.jt / T`, model lifted by `a.z`; then `land` |
| haste | `haste` | one shot on cast (0.47 s) |
| `b.pinned` | `pinned` (loop 0.8 s) | |
| `b.stunT` | `stunned` (loop 1.6 s) | |
| drop-in | `fall` (loop) then `land` | `fall` while `b.z > 0`; `land` from the frame it touches (squash at 0.07, rest by 0.55) |
| `b.carry` | `carry` instead of `walk`, `carry_idle` instead of `idle` | same lengths and phases as walk / idle (swap at the same time); jaw fixed at 15 degrees; put the thing at `mouth_<i>` |

All 26 clips solve all ten legs, key the wings and the slug bone, and work with every leg option (checked in the
preview's `legs.png` / `legs_clips.png`).

## 5. Build, preview, verify

```
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss.py -- --out <scratch>/boss.glb   # ~7 s
"$B" --background --factory-startup --python the-endgame-is-3d/blender/boss_preview.py -- --glb <scratch>/boss.glb \
     --out <scratch>/prev --only turn,slots --slots head,horns --look head=2,horns=1
```

- **While you iterate, build to your own scratch folder with `--out`** (several agents build at once; the README is
  then written next to that GLB). Build without `--out` only when your module is done: it rewrites
  `assets/boss.glb` and `assets/README-boss.md` with every module present.
- `boss.py` options: `--out`, `--blend <file>`, `--no-readme`, `--no-plugins`, `--modules a,b` (only those modules +
  default_parts). It prints `PART <name> <tris> <materials>` per mesh, `OVER BUDGET`, `PLUGIN ... FAILED`,
  `UNWEIGHTED`. `BOSS_DEBUG=1` prints frames where a foot is out of reach.
- `boss_preview.py --only`: `turn` (turnaround of `--look`), `slots` (`slot_<slot>.png`, a row per option, `--slots`
  to limit), `poses` (`--clips`), `legs`, `cow`, `game`, `report`, `compare` (`--before old.glb`).
  `--look head=1,horns=2,neck=3,back=4,tail=0,limbs=0,legs=2,cow=1`. It asserts clips, bones and default meshes.
- Measured for this build: default look 8485 triangles (core 2357, head 2116, neck 864, back 1045, legs 856, horns
  460, tail 523, claws 264); legs_1_six 804, legs_2_eight 1072, legs_3_none 280, claws 396 / 528 for six / eight;
  file 1.31 MB (meshes 0.54, animation 0.46, JSON 0.33).

## 6. Known gaps / needs from others

- **Engine (boss3d.js)**: the visibility filter (1.1), the Long-neck copy (1.2), `mouth_<i>` (1.3), tinting
  `fur_spot` (1.4: today's tint is by role `fur` only, so a coloured coat would leave patches brown), new clip hooks
  (4), back-height grid from visible meshes only.
- `back_4_batwings` and `neck_3_long` in the file are **placeholders** from boss.py; the neck+back module should
  define both names.
- With six / eight legs the inner pairs show mostly as knees and paws past the fur skirt from the game camera; the
  F and B pairs share their animation with four legs.
- `charge_run` does not foot-lock at 150 px/s (stride capped by leg reach).
- No clip for the vortex exit (engine: spin + `b.scale`) or the ending's rock pat.
- File size will grow by about 45 KB per 1000-triangle part.

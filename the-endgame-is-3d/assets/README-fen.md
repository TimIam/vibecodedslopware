# The secret level (the fen): `env_fen.glb`, `critter_fen_steer.glb`, `critter_fen_mino.glb`

Built by `blender/env_fen.py` (static; imports `common.py`, `env.py`, and two builders from `env_forest.py`) and
`blender/critters_fen.py` (rigged; uses the part kit, clip and export helpers of `riders.py` as a library).
Procedural; never hand-edit the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_fen.py                 # env_fen.glb
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_fen.py            # both critters
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_fen.py -- --preview <dir> [--only steer,mino]
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_forest_stage.py -- fen_scene <out.png>   # or fen_lineup
```

| file | bytes | triangles | notes |
|---|---|---|---|
| `env_fen.glb` | 73,136 | 1,224 (15 objects, 13 materials) | marsh scatter, crater |
| `critter_fen_steer.glb` | 99,764 | 882, 8 bones, 6 clips | the Suicide Steer (also the evil cow's body) |
| `critter_fen_mino.glb` | 171,040 | 1,328, 12 bones, 9 clips | the Minotaur with his axe |

Conventions as in `README-env.md` / `README-riders.md`: 1 unit = 1 world px, models face **+X**, origin at the feet,
`COLOR_0` × `baseColorFactor`, no UVs, 30 fps clips, in place (no root travel), one skinned mesh per critter.

The fen has **no props** in the rules (`g.props` is empty), so there is no prop table. Rules kind → model:

| rules thing | model |
|---|---|
| critter `fen_steer` | `critter_fen_steer.glb` |
| critter `fen_mino` | `critter_fen_mino.glb` |
| `g.craters[]` entry | `crater_1` / `crater_2` (by `k.seed % 2`) + `crater_pool` |
| the 2D ground's painted pads, reeds, bog cotton | `lily_pad_*`, `reed_*`, `bulrush_*`, `bog_cotton` |

## env_fen.glb

Extents in Blender axes (x, y, z = up), world px. **Water surface is z = 0**; land should sit ≈ 1 px above it.

| object | size | tris | materials | notes |
|---|---|---|---|---|
| `lily_pad_1` | ⌀ 3.2, z 0.07–0.13 | 27 | lily_pad | flat notched leaf. On water cells only; random yaw, scale 0.9–1.2 |
| `lily_pad_2` | ⌀ 4.6 | 27 | lily_pad | |
| `lily_pad_flower` | ⌀ 4.2, z ..0.9 | 75 | lily_pad, petal_lilac, flower_center | a pad with a pale lilac water lily; ~15% of pads |
| `reed_1` / `reed_2` / `reed_3` | ⌀ 3.5 × 5.7 / ⌀ 3 × 3.9 / ⌀ 5.5 × 6.5 tall | 40 / 30 / 55 | reed (, bulrush unused) | blade clumps for land cells (and the water's edge). Sway like grass: bend by `(y / height)²` |
| `bulrush_1` / `bulrush_2` | ⌀ 3 × 6.4 / ⌀ 3 × 8.0 tall | 89 / 84 | reed, bulrush | reeds with brown seed heads; ~20% of reed clumps |
| `bog_cotton` | ⌀ 2 × 2.7 tall | 65 | sedge, cotton | five white tufts on thin stalks; ~6% of land points |
| `sedge_tussock` | ⌀ 5 × 2.5 tall | 81 | sedge | grassy hummock (ours; not in 2D). On land |
| `fen_stump` | ⌀ 5 × 2.5 tall | 188 | bark_wet, wood_rot, moss_wet | rotten stump (ours). Sparse, on land |
| `fen_log` | 10 × 3 × 2.0 tall (0.8 below z 0) | 199 | same | half-sunk log (ours). Sparse; fine across a bank |
| `crater_1` / `crater_2` | rim radius **8** (clods out to ~10), z 0.03–0.8 | 114 | mud_rim, mud | ragged ring of thrown-up mud round a dark bowl. **Scale by `k.r / 8`** (k.r is 7–9), yaw from `k.seed`. Round, as the rule circle is (the 2D ellipse was a top-down cue). Nothing goes below z 0 |
| `crater_pool` | ⌀ 11.2 (= 0.7 × 8 radius), z 0.2 | 36 | water_dark | the pool that seeps in: scale by `(k.r / 8) × (0.1 + 0.6 × min(1, k.t / 2)) / 0.7`. COLOR_0 carries pale glints; scroll or flicker them if you like |

Nothing here is solid. Reeds and bulrushes are up to 8 tall but thin, so they do not hide steers.
`sedge_tussock`, `fen_stump`, `fen_log` are our additions for a little relief in an otherwise flat endless marsh;
keep them rare (the scene preview uses ~3% of land points) or leave them out.

Materials: `lily_pad #4f8a3c`, `petal_lilac #d8c0e0`, `flower_center #f2b53c`, `reed #86a548`, `bulrush #5e3f26`,
`sedge #5a7434`, `cotton #ecebdc`, `bark_wet #4a3a2c`, `wood_rot #8a7458`, `moss_wet #6a8a3e`, `mud_rim #5a4028`,
`mud #35271a`, `water_dark #1f3c40`. They are brighter than the 2D pixels on purpose: the level's darkness (a pool
of light round the boss, `rgb(4,6,12)` beyond ~170 px) brings them back down.

## critter_fen_steer.glb — the Suicide Steer

A small round black-and-white steer: black head and socks, small eyes (shrunk by the level agent: big ones read as bugged out), pink muzzle, stubby pale horns, a hint
of pink udder (the level's joke), and **a red powder keg strapped to its back with a lit fuse**. The keg is our
addition (2D has no tell): it says "this one explodes" at game size and gives the 0.12 s fuse something to flash.

- Size: x −4.5..6.7 (11.2 long), y ±2.0, 6.0 at the shoulder, 6.7 at the horn tips, 8.4 at the fuse spark.
  Rules radius 3.5.
- Armature `fen_steer`, 8 bones: `root > body > head, tail, leg_FL, leg_FR, leg_HL, leg_HR`. Mesh `fen_steer_mesh`.
- Materials: `fur #ece6d6` (white coat), `fur_spot #2a2420` (patches, head, socks, tail tuft), `nose #e0a8a0`
  (muzzle, udder), `horn`, `hoof`, `sclera`, `eye`, and the keg: `bomb #b53a2a`, `bomb_band`, `leather` (girth),
  `fuse`, `spark` (emissive #ffb02a).
- **Plain cow**: hide the material groups `bomb, bomb_band, leather, fuse, spark` (as the imp's `flame` is hidden)
  and you have the evil cow for the wall level. Recolour `fur` / `fur_spot` for other cattle.

| clip | length | loop | what |
|---|---|---|---|
| `idle` | 2.0 s | yes | breathing, head sway, tail swish |
| `walk` | 0.6 s | yes | plodding diagonal walk, ≈ 5.4 px per cycle: authored for **9 px/s** (`timeScale = speed / 9`; the rules walk it at 9.7–16 px/s, ×0.7 in shallows) |
| `run` | 0.4 s | yes | head down, bounding; authored for ≈ 17 px/s (late waves, if you prefer it to a fast walk) |
| `death` | 0.3 s | no | **not a corpse** (the rules leave none): it digs in, then swells rigid (body ×1.38), legs splayed. Play it from `selfBoom` / the 0.12 s fuse, cut to the blast |
| `dance_solo` | 1.0 s | yes | boss dead: reared up on the hind legs (≈ 11 tall), right foreleg flung up over the horns, left foreleg straight out, bobbing and swaying ±0.6 |
| `dance_pair` | 0.5 s | yes | the same without sway, leaning in a little: for two steers 12 px apart facing each other (`fx` 1 / −1); the outstretched hooves meet in the middle |

Facing: the rules give only `c.fx`; use the direction to the boss (`atan2(b.y − c.y, b.x − c.x)`, smoothed), and
±X by `fx` for dancers. Hit flash: tint white 0.7 while `hitT > 0`.

**The cow scene's split** (wall level, N18): the mesh is one piece. Draw it twice with a clipping plane through
its length (three's `clippingPlanes`, plane normal ±Z in model space) and move the halves 14 px apart.

## critter_fen_mino.glb — the Minotaur

"Four heroes tall": **25.5 to the horn tips**, shoulders 8.8 wide (12.3 with the arms), horn span 10.4, rules
radius 6. A shaggy dark bull's head set low between heavy shoulders, long face, pale pink muzzle with a brass ring,
small **red glowing eyes**, pale horns out then up; bare leathery arms, fur torso, digitigrade fur legs, black hooves,
a dull red loincloth on a wide belt, a tufted tail. The axe is part of the mesh, skinned to `hand_R`: haft 15 long,
iron collar, a broad crescent blade (6.7 tall) toward +X, a back spike; upright at rest, blade beside his head.

- Armature `fen_mino`, **12 bones** (an add's budget, not a critter's: he is the level's boss and there is one):
  `root > hips > chest > head`, `chest > arm_L > hand_L`, `chest > arm_R > hand_R`, `hips > leg_L > shin_L`,
  `hips > leg_R > shin_R`. `hand_*` is the forearm and fist. Mesh `fen_mino_mesh`, 1,328 tris.
- Marker empty **`hand`** on `hand_R` at the right fist (3.3, 11.7 up, 4.9 to his right), axis-aligned at rest.
- Materials: `fur #5e3c28`, `fur_dark #38221a` (mane, brow, tail tuft), `skin #a8744e` (arms), `cloth #6a2c20`
  (loincloth), `leather` (belt, bracers), `brass` (buckle, nose ring, pommel), `horn`, `hoof`, `nose`, `eye`
  (nostrils), `glow` (eyes, emissive #ff3a1a ×4), `wood`, `metal`, `metal_dark`.

| clip | length | loop | drive it from | what |
|---|---|---|---|---|
| `idle` | 2.0 s | yes | `chase` in reach, between swings; gloat fallback | breathing, a slow look round |
| `walk` | 0.8 s | yes | `enter`, `chase` while `c.moving` | heavy stride, ≈ 13.5 px per cycle: authored for **17 px/s** (`enter` is ×1.3; ×0.75 in shallows) |
| `swing` | 0.5 s | no | `m.atk` 0 → 0.5: set the clip time to `m.atk` | axe back (0.10 s), over the top (0.17), **down at 0.23** (rules strike at 0.22), through (0.37), recover. He steps and leans into it; the blade comes down in front of him |
| `wind` | 0.8 s | yes | `state 'wind'` | crouched, horns lowered, the left hoof pawing back twice per loop. Add the red pulse tint `#ff3a1a` × (0.3 + 0.3 sin 20t) |
| `charge` | 0.33 s | yes | `state 'charge'` | horns first, torso pitched forward, the axe trailing low. `run` is the same clip under the contract's name |
| `roar` | 1.2 s | no (holds) | `state 'roar'`: clip time = `m.t` | 0–0.6 s dips then rears; from 0.5 s the axe is held overhead, head thrown back, both arms up, shaking. The ring goes out at 0.6 s. Same red pulse |
| `laugh` | 0.67 s | yes | `state 'gloat'` | head back, belly shaking, left fist on the hip |
| `death` | 1.2 s | no (holds) | optional, for `g.scene.kind === 'mino'` | staggers, drops to his knees, slumps over the axe |

Facing is `c.face` (radians): `rotation.y = -c.face`. Hit flash: white 0.6 while `hitT > 0`. Health bar: 24 × 2 px
`#e8402a` at `c.y − 34` on the overlay (≈ 30 units above his feet in 3D). The melt (cutscene `'mino'`, 0–2.2 s): he
is no longer a critter; draw the model at `g.scene.x, y` facing south (`rotation.y = -π/2`), either frozen on
`idle` frame 0 as 2D does or on the end of `death`, sink it through the ground with a clip plane (visible height
`1 − 0.8k`), fade `1 − k`, wash `#b04aff` at `0.7k`.

## Notes for the level module (`js/levels3d/fen.js`), things composed at runtime

- **Ground and water** are not in the GLB: build them from `g.map.marsh.a` (180 × 120 cells of 4 px, 1 = water,
  wraps both ways; read with wrapped indices). Land ≈ 1 px above a dark water plane at 0, a soft bank that follows
  the grid closely (wading is a rule: ±2 px at most). Palettes: land `#171d11 #1e2714 #263119 #2f3b1e`, water
  `#12303a #163842 #1b414c #224c58`; the preview multiplies them by ≈ 2.6 / 2.0 before its darkness. Tile it round
  the boss (the map is endless; coordinates are unbounded).
- **Scatter** (static, tileable over the 720 × 480 tile, any hash; exact 2D positions are not a rule): about one
  point per 60 px²; on water 25% a pad (15% of those `lily_pad_flower`); on land 50% a reed clump (20% of those a
  `bulrush_*`), 6% `bog_cotton`. Nothing within 26 px of the start (360, 240), which is forced to land anyway.
  Draw the scatter at the wrap offsets in view.
- **Craters**: up to 90 live; instance `crater_*` + `crater_pool` per `g.craters[]` entry as described above. They
  wrap with the world (`wrapWorld` shifts them by ±720 / ±480): never tween across a jump.
- **No models needed** for: the blast (ring, flame / dust / mud particles, a flash and light of your own), the
  vortex and motes, the darkness, will-o'-the-wisps, roar ring, splashes, steam, the boss's drop-in.
- Steers must read in the dim band 100–170 px from the boss: the white coat, the red keg and the emissive spark are
  there for that. The Minotaur's eyes are emissive.
- Key scenery on `g.map.level.id === 'fen'`, not `g.map.n` (it stays 5).

## Known gaps

- The Minotaur is 12 bones / 1.3k tris, over the critter line (10 / 900), on purpose (see above).
- In `charge` the trailing axe blade dips to about ground level behind his right leg.
- No separate corpse models: neither critter leaves one in the rules.
- The steer cannot split by itself (see the clip-plane note).

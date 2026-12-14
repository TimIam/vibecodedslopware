# The secret level (the fen), real look: `env_fen.glb`

The stylized-realism twin of `assets/env_fen.glb` (docs/SPEC-REAL.md, Round 2). Built by `blender-real/env_fen.py`
(the wood comes from `env_forest_parts.py`); procedural and seeded. Never hand-edit the GLB. The fen's creatures
(`critter_fen_mino`, `critter_fen_steer`, `critter_evil_cow`) are another agent's files.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_fen.py                    # env_fen.glb (a few seconds)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_fen.py -- out <file.glb>  # somewhere else first
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_fen.py -- preview <dir>   # rows and a staged bank
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_fen.py -- only reed_1,crater_1 preview <dir>
node the-endgame-is-3d/tools/manifest.mjs                                                                  # after every build
```

## What is in the file

The same 15 objects as the toon twin, same names, each a node at the origin, **water surface at z = 0**. Every box
equals the toon twin's to 0.01. 3 038 triangles in all (toon 1 224), 130 kB. **No textures and no UVs**:
`js/levels3d/fen.js` bakes every plant of a chunk into one mesh by vertex colour, so leaf cards would be lost; blades,
pads and petals are geometry, built with both faces carrying one upward-leaning normal (as Level 1's grass).

| object | tris | toon | materials | what it is |
|---|---|---|---|---|
| `lily_pad_1`, `lily_pad_2` | 42 | 27 | lily_pad | a round floating leaf, a notch to the middle, a rim just lifted and a little wavy, pale veins fanning out (vertex colour). One face (seen from above) |
| `lily_pad_flower` | 146 | 75 | lily_pad, petal_lilac, flower_center | the pad with a water lily: three rings of pointed petals (9, 7, 5), cupped more toward the yellow heart |
| `reed_1..3` | 108 / 70 / 152 | 40 / 30 / 55 | reed | 8 / 7 / 11 long blades, green at the wet foot, straw toward the tip, a quarter of them dry; reed_1 and reed_3 carry two / three flowering stems with a nodding plume |
| `bulrush_1`, `bulrush_2` | 158 / 232 | 89 / 84 | reed, bulrush | five blades and two / three stalks with the brown velvet club and its spike |
| `bog_cotton` | 185 | 65 | sedge, cotton | five thin stalks, each a white tuft that hangs downwind, sedge blades at the foot |
| `sedge_tussock` | 200 | 81 | sedge | a low mound of dead thatch, sixteen blades arching out of it all round |
| `fen_stump` | 495 | 188 | bark_wet, wood_rot, moss_wet | the forest's old stump in wet colours: six roots, a rotten hollow top, moss cushions |
| `fen_log` | 484 | 199 | bark_wet, wood_rot, moss_wet | the forest's log, 10 long, sunk 0.85 below z 0, growth rings on its sawn end, moss cushions |
| `crater_1`, `crater_2` | 338 | 114 | mud_rim, mud | rim radius **8** (scale by `k.r / 8` as before): a ragged ring of thrown-up peat (18 sides, 6 rings, each side its own reach and height), a dark bowl, seven clods outside. Nothing below z 0.03 |
| `crater_pool` | 48 | 36 | water_dark | the pool: a flat disc ⌀ 11 at z 0.2, paler streaks in its vertex colours (0.5–1.0: no values over 1 as the toon one had) |

Materials and the surface the engine gives them: `lily_pad` #4f7d3a (gloss: wet), `petal_lilac` #d9c6e2 and
`flower_center` #e0aa3a (leaf), `reed` #b4b878, `bulrush` #6b4a30, `sedge` #7a8f48 (thatch), `cotton` #e9e6d6 (fur),
`bark_wet` #5c4a3a, `wood_rot` #8f7a5e (wood), `moss_wet` #647f3a (leaf), `mud_rim` #6a5138, `mud` #47382a (ground),
`water_dark` #274a50 (gloss). All single-sided. The reed green is in the vertex colours (the material is the pale
straw of the plumes).

## The level module (`js/levels3d/fen.js`), real look only

Every change is behind `REAL`; the toon text is untouched (toon `level8` before and after: the same look; the marsh's
seed, and so its shape, differs from run to run).

- Light: `env 1.0, hemiReal 0.8, sunReal 1.5, exposure 1.2`. The night sky gives the environment map almost nothing,
  so the moon and the sky light carry the marsh.
- **Water.** It is the ground's own plane (the rules' grid is its mask: wading is a rule), and the ground shader's
  hook only sets colour. In the real look the painted glint lines are left out and the wetness is added in the
  ground's `light` hook (`WATER_LIGHT`): the earth-lit colour is taken down 38%, the night sky is mirrored by Fresnel
  (`getIBLRadiance`), and the moon glitters on two crossing trains of small ripples: in patches, where a breath of
  wind roughens the water, fading to a sheen where the ripples are smaller than a pixel, and lost with distance from
  the boss as everything is (a `uFenBoss` uniform, set in `under`).
- **Scatter.** The two scatter materials are single-sided (the real models carry both faces) and take each vertex's
  surface from its material (`aSurf`, `vsurf`): wet pads, straw reeds, bark, moss, cotton.
- The bog's paint, the mist, the wisps, the dark sheet, the blasts and both critters' code are as they were.

## The level's picture (`tools/scenes.mjs --gpu --only level8`, 1280×720)

| | draw calls | triangles |
|---|---|---|
| toon | 91–105 | 0.34–0.35 M |
| real look before this file (toon scatter on real materials) | 133 | 1.12 M |
| real look now | 126–128 | 1.38–1.44 M |

That is no more calls and +0.3 M triangles (the scatter is 2.5× the toon one's triangles and four tiles of it are
drawn). The runs differ by map seed and by which critter files were real at the time.

## Weak spots

- The water has no surface of its own: no refraction, no depth, and the glitter is not shadowed (the boss's shadow
  falls on the diffuse only). The engine's ground bump and speckle run under it; the darkened diffuse hides most of it.
- The moon's glitter is strongest toward the left of the screen (the moon stands north-west), by the mirror angle.
- Reed plumes are two crossed leaf shapes; from near they are diamonds.
- The crater's rim is 18 flat-ish sides; the pool is a flat disc with a hard edge.
- Lily pads are flat fans: a low debug camera sees no thickness.
- Not looked at in the real look: the Minotaur's melt cutscene, a full ten waves with ninety craters.

## Needs from the engine

Nothing is broken without these.

1. **A wet hook for ground shaders**: roughness (and a normal) per fragment from the level's block, or a
   `spec.wet` value, so water painted on the ground plane is lit as water by the engine (reflection, shadowed
   highlight) instead of by hand after the fact; and no ground bump or speckle where it is wet.
2. **The dark sheet** (`darkMesh`) is blended before tone mapping; bright things (glow sprites, glitter) are dimmed
   less than in the toon look. A level hook after the post chain, or an exposure-aware sheet, would match 2D better.
3. The scatter is merged by vertex colour with no UVs, so the fen cannot use leaf cards. If cards are wanted here,
   the merge needs UVs and a card flag as world3d's `bakeRecord` has.

## How it was checked

- Blender previews of every row and a staged bank (`preview`).
- Names and boxes against the toon file (15 of 15, worst difference 0.005).
- In the engine: `scenes.mjs --look real --gpu --only level8` (`"errors": []`), and `--run` scenes with
  `R.debugCam` close on the boss in a pool, low across a bank, and on two craters pushed into `g.craters` (one
  filled, one filling). Toon `level8` before and after.

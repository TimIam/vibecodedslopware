# Loot and projectiles, real look: `props.glb`

The stylized-realism twin of `assets/props.glb` (docs/SPEC-REAL.md). Built by `blender-real/props.py` (helpers from
`env_util.py`; the gravestone borrows moss and grass from `env_rocks.py` / `env_ground.py`). Procedural and seeded: a
rebuild gives the same bytes. No textures.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/props.py                    # props.glb (~3 s)
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/props.py -- preview <dir>   # + pictures
node the-endgame-is-3d/tools/manifest.mjs
```

## What is in the file

The same twelve objects as the toon twin, same names, boxes (scaled onto the toon ones: equal to within 0.5%), origins
and facing. Loot lies as it fell (helm and boots stand), origin on the ground in the middle, long axis along +X. The
three projectiles are centred on their middle and fly toward +X.

| object | size x × y(up) × z | tris | toon tris | what it is |
|---|---|---|---|---|
| `sword` | 4.38 × 0.4 × 1.7 | 434 | 74 | An arming sword, point +X: a fullered steel blade with a ricasso, a brass cross with flared ends, a leather-bound grip, a wheel pommel |
| `axe` | 4.44 × 0.34 × 1.79 | 308 | 118 | A bearded war axe, head at +X, bit toward −Z in three: a curved haft with a swell and a leather grip, a head thick at the eye and drawn to an edge, iron langets and wedge |
| `helm` | 2.82 × 2.73 × 2.76 | 556 | 486 | A spangenhelm on its rim, nasal toward +X: steel skull, brass brow band and comb, cheek plates and a neck guard, dark inside, a red horsehair crest |
| `shield` | 3.16 × 0.64 × 2.42 | 318 | 284 | A heater shield face up, point +X: bowed boards under red linen, a brass rim, boss and band, the wood showing at the edge |
| `chest` | 2.84 × 0.81 × 3.14 | 492 | 702 | The chest **armour** (the rules' "PLATE CHEST!"), not a box: a steel breastplate face up, neck toward −X, a ridge down the middle, rolled brass at the neck and arm holes, two lames of fauld, leather shoulder straps with buckles |
| `staff` | 5.3 × 0.86 × 1.03 | 327 | 206 | A gnarled staff, head at +X: twisted wood, a leather grip, a brass shoe, three roots curled round a sea-green stone (faceted, emissive) |
| `boots` | 1.8 × 1.4 × 2.2 | 472 | 292 | A pair of riding boots, toes +X: soft legs, turned-down cuffs, rounded toes, stacked heels |
| `coin` | 0.8 × 0.1 × 0.8 | 80 | 44 | A gold piece with a raised rim and a struck boss |
| `arrow` | 4.08 × 0.52 × 0.5 | 73 | 27 | **Centred.** An ash shaft, a forged leaf head on a socket at +X, three feather vanes and a nock at −X |
| `frost_bolt` | 3.04 × 1.0 × 0.97 | 144 | 168 | **Centred.** A long six-sided shard of ice, a brighter core showing at its point and tail, six splinters torn off behind |
| `shadow_bolt` | 3.18 × 1.6 × 1.6 | 362 | 296 | **Centred.** A dark heart with three ribbons of violet shadow wound round it, streaming back into a tail |
| `gravestone` | 3.1 × 3.6 × 2.92 | 461 | 232 | A weathered headstone, face and cross toward +X: a round-topped slab leaning back on a plinth, a corner broken off, the cross proud of a darker panel, moss on its head and plinth, a grassed mound over the grave |

File: 0.2 MB.

## Materials

| material | colour | used by | surface family |
|---|---|---|---|
| `metal` | #bfc2c9 | blade, axe head, helm, breastplate, arrowhead | metal |
| `metal_dark` | #666a74 | inside of the helm, the breastplate's turned edge and lower lame, the axe's langets | metal |
| `gold` | #e6bd58 | cross and pommel, helm bands, shield rim and boss, rolled edges, buckles, the staff's shoe, the coin | gold |
| `wood` | #7e5a3a | axe haft, staff, arrow shaft, the shield's edge and back | wood |
| `leather` | #6c4a30 | grips, straps, boots | leather |
| `leather_light` | #96694a | boot cuffs | leather |
| `leather_sole` | #3d2e24 | boot soles and heels, the dark inside the boot | leather |
| `cloth_red` | #a5382f | shield face, helm crest | cloth |
| `feather` | #e6e0d0 | arrow vanes (**double-sided**, single faces) | fur |
| `gem` | #7fe0d0, emissive #7fe0d0 × 0.6 | the staff's stone | gloss |
| `frost` | #bfe6ff, emissive #9fd8ff × 1.5 | frost bolt | gloss |
| `frost_core` | white, emissive #e8f8ff × 3 | frost bolt's core | glow |
| `shadow` | #5a2f86, emissive #7a3fc0 × 1.2 | shadow bolt's ribbons | ground (see below) |
| `shadow_core` | #1b0f2a, emissive #2a1240 × 0.4 | shadow bolt's heart | ground |
| `stone` | #c3b9a3 | gravestone | stone |
| `stone_dark` | #8f887a | the gravestone's sunk panel | stone |
| `moss`, `grass` | #6b8a3c, #86b052 | the gravestone's moss, mound and grass | leaf |

Emission is as the toon twin authored it. `COLOR_0` on the loot carries baked ambient occlusion (the ground as a floor),
edge wear from the mesh's own curvature (convex arrises rubbed bright, inside corners dirty), a little unevenness per
material and a darker underside; the bolts are plain white. Hard edges are split (blades, plate edges, cut stone).

## What differs from the toon twin

- Boot soles are `leather_sole`, not `metal_dark` (which is polished steel in the real look).
- New roles: `leather` on the axe, staff and breastplate, `gold` on the staff, `wood` on the shield, `grass` on the
  gravestone. The toon `leather_light` is kept for the cuffs.
- The shield's gold cross became a boss on a band; the helm's eye slits became an open face with a nasal and a dark
  inside.
- The frost bolt's core and the shadow bolt's heart can be seen (in the toon file they are hidden inside the shell).
- Single-sided materials except `feather`.

## Needs from the engine

1. `shadow` and `shadow_core` match the `shadow` prefix of the **ground** family in `look3d.js` RULES (matte earth),
   and `frost` is in gloss but `frost_core` in glow. The bolts still glow through their emission, but if the shadow
   bolt should be drawn as a glow, the rules need `shadow_core`/`shadow` (or a `shadow_bolt` test) ahead of `ground`.
2. With the real look's bloom the frost bolt (emissive × 1.5 and × 3, as authored) whites out when the camera is
   close: its facets only show at a distance. Lower the strengths in the engine if that matters.
3. The coin is 80 triangles (the toon one is 44): a boss's hoard is 26–36 of them.

## How it was checked

- Blender previews from the game's 52° and from low down (`-- preview`).
- In the engine (`tools/scenes.mjs --look real --gpu --run <custom scene>`): a raid's arrows and frost bolts caught in
  the air, then the boss killed and its loot looked at piece by piece; `"errors": []`.
- Names and boxes against the toon file by reading both GLBs' JSON: all twelve present, sizes within 0.5%.
- Not seen in the engine: `shadow_bolt` (no warlock cast one in the run) and `gravestone` (nothing in Level 1 places
  it).

# Level 5, THE CITY WALL: `env_wall.glb`, `critter_evil_cow.glb`

Written by `blender/env_wall.py` (this file is regenerated on every build; the critter section is written by
`blender/critters_wall.py`). Everything is procedural and seeded: a rebuild gives the same meshes. Never hand-edit
the GLBs.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_wall.py        # env_wall.glb + this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_wall.py   # critter_evil_cow.glb
# previews (not used by the game): sheets = curtain,tower,gate,buildings,small,city,scene,scene2 (default all)
"$B" --background --factory-startup --python the-endgame-is-3d/blender/env_wall_stage.py -- <outdir> [sheets]
"$B" --background --factory-startup --python the-endgame-is-3d/blender/critters_wall.py -- --preview <outdir>
```

`env_wall.glb`: **90 objects, 38067 triangles, 2766164 bytes (2.64 MB)**. Each object is a separate node at
the origin; pick them by name and instance them. `env_wall_stage.py` `scene()` is a working Python copy of how the
level goes together (wall ring, stubs, ballistae, town, moat dressing, the city behind).

## Conventions

- 1 unit = 1 world px. World x -> three X, world y (south) -> three Z, up = three Y. A model's 2D front (its south
  face) looks toward +Z in three (Blender -Y): place everything with `rotation.y = 0` unless a note says otherwise.
- Origin = centre of the rules' footprint, on the ground (`p.x, p.y` goes straight in). Exceptions:
  `ballista_bolt` is centred on its middle and points along +X; `ballista` has its origin at its pivot and points
  along +X; `wall_stub_l/r`, `wall_ivy_*` (see the wall notes).
- Each object has one primitive per material it uses (2..10, see the table). If that is too many instanced batches,
  bake `material.color` into the vertex colours on load and draw each model with one toon material (keep
  `window_lit` apart: it is emissive).
- Colour: role-named materials with a plain base colour x `COLOR_0` (near-white shading: top light, ground AO, soft
  mottling, a green damp band at the wall's foot). No textures, no UVs. Masonry, wood and roofs are flat shaded on
  purpose; drums, cone roofs, thatch lumps and moss are smooth.
- Scale. Footprints are the rules' footprints exactly (they are the colliders); heights follow SPEC-FULL, a little
  squat because these footprints are small: cottage walls 8.6 / ridge 16.8 (chimney 18.4), house 9.6 / 19 (chimney
  23), barn 10 / 21.5, watchtower 17 + hat = 30.8, stall 9.3, cart 5.5..5.8. Roofs overhang the footprint by 1..2.
- Everything a unit walks over is low: ruins (`__down`) at most 2.6, breaches at most ~3 in the middle of the gap
  (up to 8.7 at the two ends), the landing 0.85, moat fill 2.1.

## The table: rules kind -> state / variant -> object

`v(n) = p.seed % n + 1`.

| rules kind | which | state | object |
|---|---|---|---|
| `wl_curtain` | a plain section | `up`, stage 0 / 1 / 2 / 3 | `wl_curtain`, `wl_curtain__stage1`, `__stage2`, `__stage3` |
| | | breached (not `up`) | `wl_curtain__stage4` (+ `wall_stub_l`, `wall_stub_r`, see below) |
| `wl_curtain` | `s.postern` (section 9) | stage 0..3 / breached | `wl_curtain_postern`, `wl_curtain_postern__stage1..3`, `wl_curtain_postern__stage4` |
| `wl_tower` | plain (`p.w` 24) | stage 0..3 / breached | `wl_tower`, `wl_tower__stage1..3`, `wl_tower__stage4` |
| `wl_tower` | `s.banner` (`p.w` 22, the two at the gate) | stage 0..3 / breached | `wl_tower_banner`, `wl_tower_banner__stage1..3`, `wl_tower_banner__stage4` |
| `wl_gate` | | stage 0..3 / breached | `wl_gate`, `wl_gate__stage1..3`, `wl_gate__stage4` |
| `wl_cottage` | | `up` | `wl_cottage_<v(4)>` |
| | | `down` (burnable ruin) | `wl_cottage_<v(4)>__down` |
| `wl_house` | | `up` | `wl_house_<v(4)>` (no ruin: `up` -> `gone`, leaves 3 `wl_stones`) |
| `wl_barn` | | `up` / `down` | `wl_barn_<v(4)>` / `wl_barn_<v(4)>__down` |
| `wl_watch` | | `up` | `wl_watch_<v(4)>` (2 and 4 slate, 1 and 3 shingle, as in 2D; no ruin, leaves 3 `wl_block`) |
| `wl_cart` | | `up` / `down` | `wl_cart_<v(2)>` (1 cut stone, 2 hay, as in 2D) / `wl_cart_<v(2)>__down` |
| `wl_stall` | | `up` / `down` | `wl_stall_<v(3)>` (1 red, 2 blue, 3 green, as in 2D) / `wl_stall_<v(3)>__down` |
| `wl_stones` | | `down` (their only state), `carried` | `wl_stones_<v(3)>` (3 has the stick) |
| `wl_timber` | | `down`, `carried` | `wl_timber_<v(3)>` |
| `wl_block` | | `down`, `carried` | `wl_block_<v(3)>` |
| critter `evil_cow` | | | `critter_evil_cow.glb` |
| critter `chicken` | | | not here: the farms set |

The 2D picks a ruin's look with `seed % 3`; here a ruin uses the same variant number as its intact model, so one
rule (`v(n)`) serves both states. `gone` shows nothing (the engine's scorch decal from `g.ashes`). There is no
`burnt` model: darken the instance by `burnT / burnTime` as the 2D does, for intact and `__down` alike.

Wall stage (the 2D's `stageOf`, not exported by the rules; read it through `g.map.wall[i].prop`, never by scanning
`g.props`): `p.state !== 'up'` -> 4; else with `f = p.hp / p.maxhp`: `> 0.8` -> 0, `> 0.55` -> 1, `> 0.3` -> 2,
else 3.

## The wall

The rules' prop is `P.addProp(g, kind, (x0 + x1) / 2, 21, { w: x1 - x0, h: 42 })`: a rect over world y 0..42. The
models share that origin, so **put a section at `(p.x, 21)`**; its south face (the one the boss bashes) is then on
world y 42 and the wall body runs north to y 28. Nothing is modelled north of the back parapet: the city behind is
yours to dress (see "The city behind").

| piece | nominal width | scale x | face (world y) | walk / platform | parapet sill | merlon tops | rules' shot height |
|---|---|---|---|---|---|---|---|
| `wl_curtain*` | 40 | `p.w / 40` (0.925 .. 1.075) | 42, foot batters out to 43.7 (moss to 44) | 30 | 31.6 | 36 | 32 |
| `wl_gate*` | 26 | 1 | 44 (2 proud), foot to 45.5 (moss to 47) | 30.5 | 32.2 | 37 | 32 |
| `wl_tower*` | 24 | 1 | drum r 12 centred on world y 33: front at 45, foot ring to 46.8 (moss to 48) | 36.5 | 37.6 | 43.5 | 38 |
| `wl_tower_banner*` | 22 | 1 | drum r 11 centred on world y 34: front at 45 | 36.5 | 37.6 | 43.5 | 38 |

- Shots leave from `(shooter.x, 40, 32 | 38)`: that is the parapet line at chest height on the curtain and gate,
  and just above the crenel sill on the towers. Nobody is modelled on the wall (nobody is drawn in 2D).
- The towers stand 3 px proud of the curtain face, into the moat (the boss's snout can touch them; its collider
  stops at y 42 + its radius).
- Damage stages are whole models (same origin, swap the instance): stage 1 two cracks; stage 2 four cracks and a
  merlon knocked off (pale stump); stage 3 six cracks, two merlons off and a hole in the face showing the dark
  core. The gate instead splinters its drawbridge: stage 1 dark splits; stage 2 two boards broken, the portcullis
  shows; stage 3 four boards broken, one chain hanging, a band gone. `hitT` flash and the far-bank "does not count"
  spark are the engine's.
- **Breach (stage 4)** = a low carpet of rubble across the section (it spills 3.5 px into the moat and 4 px behind
  the wall line; at most ~3 tall in the middle so the boss walks through, higher at the two ends), blocks, and for
  the gate planks and a bent bit of portcullis, for towers two lumps of drum. Scale x like the standing piece.
  The broken wall ends are separate so that a side whose neighbour is also down has none:
  `wall_stub_l` goes at `(p.x - p.w / 2, 21)` unless `s.openL` (or `s.prev` is breached), `wall_stub_r` at
  `(p.x + p.w / 2, 21)` unless `s.openR`. Do not scale them. They step down into the gap (27 -> 18 -> 9 tall,
  5.2 wide), so a 22-wide tower breach keeps an 11.6 px clear gap.
- `ballista` (an invention: 2D only has the sound and the bolt): one per standing tower, at the tower's drum centre
  on the platform: three position `(p.x, 36.5, 33)` for `wl_tower`, `(p.x, 36.5, 34)` for `wl_tower_banner`. It
  points along +X; `rotation.y = -atan2(dy, dx)` toward its target (resting: south, `rotation.y = -PI / 2`). Hide
  it at stage 4. No clip: a recoil is a few px of translation along its own -X if you want one.
- `ballista_bolt`: the `bolt` shot, stuck shaft and pin (11 long; the arrow is `arrow` in `props.glb`).
- The banner on the gate towers is part of the mesh (no sway). The gate has a small red shield over its keystone.
- `wall_ivy_1/2` are optional dressing so the 28 identical curtains do not look stamped: origin on the face's foot
  line, place at `(x, 42)` on a standing curtain (hash on the section index; hide on stage 4).
- The 2D bends the wall as a drum; these are straight pieces. If you bend, do it in the vertex shader about the
  boss's x and keep it 1:1 near the boss (survey, risk 1).

## Things the level module composes at runtime (not in the GLB)

- **Ground**: scarp under the wall (y < 42), the moat bed, the muddy bank (y 72..76), the yard / grass split at
  y ~140..147, three ploughed plots, the cobbled high street along `roadY(x)` +/- 6 with kerbs, the gate lane
  (`gateLaneX`, half-width 7) and the old-bridge lane (`oldLaneX`, half-width 5), house paths from `m.paths`,
  puddles / straw / fringe flowers, scorch from `g.ashes`. The Level 1 trees, bushes, flowers and grass tufts in
  `env.glb` fit the fringe (y > 144).
- **Water**: from `g.water.a`, y 42..72, grid-true 6 px cells. A filled cell (value 2) gets one `moat_fill_1..4`
  (hash the cell) at the cell centre: the model is a square pad on purpose so a causeway reads cell by cell. Its
  origin is the water surface: top at +2.1, skirt down to -2 (put the water plane anywhere in between; the previews
  use -1.2). Rebuild on `g.waterDirty`.
- **Old bridge**: `bridge_pile_1` (5.2 tall) / `bridge_pile_2` (broken, 4.6) at world `(300 + dx, y)` for
  `(-8, 49), (7, 50), (-9, 61), (8, 62), (2, 56)`; origin at the water line, 3 px more below it.
- **Bank**: `reeds_1/2` along y ~70.5 where the cell at y 70 is still water (16 % of columns in 2D; remove one when
  its cell is filled); `lily_pad` at y 54..68, up to 6. Both are thin double-sided geometry: no outline, no shadow,
  sway in the shader.
- **Drawbridge landing**: `drawbridge_landing` at `(861, 77)`, `chain_post` at `(847, 72)` and `(874, 72)`.
- **The city behind** (backdrop, never colliding): `city_house_1..3` (tile / slate / thatch-brown roofs, 26..34
  tall, lamp-lit windows on the south side), `city_spire` (59 tall; one every 150..240 px from x 90 in 2D),
  `city_keep` (32 wide, 54 to its merlons, turrets to 67; once, behind the gate at x 860). The camera looks over
  the wall and sees the ground from about y 5 northward, so fill y 24 .. -110 with rows of houses about 18 px apart,
  seeded from `m.key`, scaled 0.95..1.2, tiled every 1284 px like the wall, on a dark street ground; fog them.
  Through a breach the first row and its lit windows are what shows (the 2D's "dark street inside").
- **Ring**: every static thing above is placed at `x + 1284 * round((ref - x) / 1284)`.
- **Effects** (engine): hit flash, breach dust and `rock2` chunks, arrows, the cow cutscene's streams / crater /
  ball / motes, flames and smoke on burning props, the ice folded up the wall face.

## Objects

Footprint is the rules' collider; size is the mesh's own bounding box (x along the wall, y depth, z height).

| object | footprint | size x * y * z | tris | materials | notes |
|---|---|---|---|---|---|
| `wl_curtain` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.1 | 468 | stone stone_light crack stone_dark moss | curtain |
| `wl_curtain__stage1` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.1 | 484 | stone stone_light crack stone_dark moss | curtain |
| `wl_curtain__stage2` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.1 | 501 | stone stone_light crack stone_dark moss | curtain |
| `wl_curtain__stage3` | 40 x 42 (scale x to p.w) | 40 x 16 x 36.1 | 605 | stone stone_light crack stone_dark moss | curtain |
| `wl_curtain__stage4` | 40 x 42 | 39 x 20 x 6.5 | 286 | stone stone_dark stone_light | breached curtain: low rubble the boss walks over |
| `wl_curtain_postern` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.1 | 645 | stone stone_light brick crack stone_dark moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage1` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.1 | 663 | stone stone_light brick crack stone_dark moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage2` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.1 | 681 | stone stone_light brick crack stone_dark moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage3` | 40 x 42 (scale x to p.w) | 41 x 16 x 36.0 | 796 | stone stone_light brick crack stone_dark moss | curtain, bricked-up postern arch |
| `wl_curtain_postern__stage4` | 40 x 42 | 40 x 20 x 8.6 | 286 | stone stone_dark stone_light | breached postern section |
| `wl_tower` | 24 x 42 | 29 x 29 x 43.5 | 1144 | stone crack stone_light moss | drum tower |
| `wl_tower__stage1` | 24 x 42 | 29 x 29 x 43.5 | 1161 | stone crack stone_light moss | drum tower |
| `wl_tower__stage2` | 24 x 42 | 29 x 29 x 43.5 | 1178 | stone crack stone_light moss | drum tower |
| `wl_tower__stage3` | 24 x 42 | 29 x 30 x 43.5 | 1208 | stone crack stone_light moss stone_dark | drum tower |
| `wl_tower__stage4` | 24 x 42 | 24 x 21 x 5.7 | 326 | stone stone_dark stone_light | breached tower: rubble and two lumps of the drum |
| `wl_tower_banner` | 22 x 42 | 26 x 26 x 43.5 | 1096 | stone crack stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage1` | 22 x 42 | 26 x 26 x 43.5 | 1114 | stone crack stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage2` | 22 x 42 | 26 x 27 x 43.5 | 1131 | stone crack stone_light cloth_red gold metal_dark moss | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage3` | 22 x 42 | 26 x 27 x 43.5 | 1197 | stone crack stone_light cloth_red gold metal_dark moss stone_dark | drum tower, red banner (the two at the gate) |
| `wl_tower_banner__stage4` | 22 x 42 | 25 x 21 x 7.9 | 326 | stone stone_dark stone_light | breached gate tower |
| `wl_gate` | 26 x 42 | 26 x 22 x 37.1 | 869 | stone stone_light stone_dark crack wood_light wood metal_dark cloth_red gold moss | gatehouse, raised drawbridge in the arch |
| `wl_gate__stage1` | 26 x 42 | 26 x 22 x 37.1 | 892 | stone stone_light stone_dark crack wood_light wood metal_dark cloth_red gold moss | gatehouse, raised drawbridge in the arch |
| `wl_gate__stage2` | 26 x 42 | 28 x 22 x 37.1 | 934 | stone stone_light stone_dark crack metal_dark wood_light wood splinter cloth_red gold moss | gatehouse, raised drawbridge in the arch; portcullis shows through the broken boards |
| `wl_gate__stage3` | 26 x 42 | 28 x 22 x 37.1 | 955 | stone stone_light stone_dark crack metal_dark wood_light wood splinter cloth_red gold moss | gatehouse, raised drawbridge in the arch; portcullis shows through the broken boards |
| `wl_gate__stage4` | 26 x 42 | 25 x 20 x 6.3 | 382 | stone stone_dark stone_light wood_light wood metal_dark | breached gate: rubble, drawbridge planks, bent portcullis |
| `wall_ivy_1` | 7 wide, 15 tall | 7 x 3 x 15.2 | 160 | moss | ivy for a standing curtain face (optional; hide it when the section is breached) |
| `wall_ivy_2` | 12 wide, 9 tall | 11 x 4 x 8.3 | 120 | moss | ivy for a standing curtain face (optional; hide it when the section is breached) |
| `wall_stub_l` | 5 x 14, up to 28 tall | 6 x 16 x 29.0 | 169 | stone stone_light crack | broken wall end at the west side of a breach (omit when s.openL) |
| `wall_stub_r` | 5 x 14, up to 28 tall | 7 x 16 x 30.3 | 169 | stone stone_light crack | broken wall end at the east side of a breach (omit when s.openR) |
| `wl_cottage_1` | 18 x 12 | 22 x 16 x 16.8 | 652 | plaster stone wood_dark wood gold window_lit cloth_blue window_dark thatch thatch_dark | thatched half-timbered cottage |
| `wl_cottage_2` | 18 x 12 | 22 x 16 x 18.4 | 676 | plaster stone wood_dark wood gold window_lit cloth_green window_dark thatch thatch_dark stone_light | thatched half-timbered cottage |
| `wl_cottage_3` | 18 x 12 | 22 x 15 x 16.8 | 652 | plaster stone wood_dark wood gold window_lit cloth_blue window_dark thatch thatch_dark | thatched half-timbered cottage |
| `wl_cottage_4` | 18 x 12 | 22 x 15 x 18.4 | 676 | plaster stone wood_dark wood gold window_lit cloth_green window_dark thatch thatch_dark stone_light | thatched half-timbered cottage |
| `wl_cottage_1__down` | 18 x 12 | 19 x 13 x 2.2 | 320 | char ash wood_dark thatch_dark stone | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_2__down` | 18 x 12 | 20 x 14 x 2.3 | 308 | char ash wood_dark thatch_dark stone | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_3__down` | 18 x 12 | 20 x 14 x 2.5 | 308 | char ash wood_dark thatch_dark stone | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_cottage_4__down` | 18 x 12 | 19 x 13 x 2.5 | 272 | char ash wood_dark thatch_dark stone | burnt-out cottage: sill beams, fallen timbers, scorched thatch (max 2.6 tall) |
| `wl_house_1` | 20 x 14 | 23 x 17 x 23.0 | 780 | stone wood_dark stone_light gold window_lit cloth_green roof_slate stone_dark roof_tile | stone house, slate roof, chimney |
| `wl_house_2` | 20 x 14 | 23 x 17 x 23.0 | 780 | stone wood_dark stone_light gold window_lit cloth_blue window_dark roof_slate stone_dark roof_tile | stone house, slate roof, chimney |
| `wl_house_3` | 20 x 14 | 23 x 17 x 23.0 | 780 | stone wood_dark stone_light gold window_lit cloth_green window_dark roof_slate stone_dark roof_tile | stone house, slate roof, chimney |
| `wl_house_4` | 20 x 14 | 23 x 17 x 23.0 | 780 | stone wood_dark stone_light gold window_dark cloth_blue window_lit roof_slate stone_dark roof_tile | stone house, slate roof, chimney |
| `wl_barn_1` | 28 x 16 | 32 x 20 x 21.5 | 736 | wood stone wood_dark wood_light crack roof_shingle window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_2` | 28 x 16 | 32 x 20 x 21.5 | 736 | wood stone wood_dark wood_light crack roof_shingle window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_3` | 28 x 16 | 32 x 20 x 21.5 | 736 | wood stone wood_dark wood_light crack roof_shingle window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_4` | 28 x 16 | 32 x 20 x 21.5 | 736 | wood stone wood_dark wood_light crack roof_shingle window_dark | plank barn, shingle roof, hay-loft dormer |
| `wl_barn_1__down` | 28 x 16 | 29 x 20 x 2.6 | 304 | char ash wood_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_2__down` | 28 x 16 | 31 x 17 x 2.2 | 328 | char ash wood_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_3__down` | 28 x 16 | 29 x 19 x 2.6 | 364 | char ash wood_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_barn_4__down` | 28 x 16 | 29 x 17 x 2.3 | 328 | char ash wood_dark roof_shingle thatch | burnt-out barn (max 2.6 tall) |
| `wl_watch_1` | circle r 7 | 17 x 17 x 30.8 | 512 | stone_dark stone stone_light roof_shingle gold wood_dark window_lit window_dark | round watchtower, shingle cone roof |
| `wl_watch_2` | circle r 7 | 17 x 17 x 30.8 | 532 | stone_dark stone stone_light roof_slate gold wood_dark window_lit window_dark | round watchtower, slate cone roof |
| `wl_watch_3` | circle r 7 | 17 x 17 x 30.8 | 544 | stone_dark stone stone_light roof_shingle gold wood_dark window_lit window_dark | round watchtower, shingle cone roof |
| `wl_watch_4` | circle r 7 | 17 x 17 x 30.8 | 512 | stone_dark stone stone_light roof_slate gold wood_dark window_lit window_dark | round watchtower, slate cone roof |
| `wl_cart_1` | circle r 4 | 11 x 6 x 5.5 | 252 | wood wood_light wood_dark stone stone_light | hand cart, load of cut stone |
| `wl_cart_2` | circle r 4 | 11 x 6 x 5.8 | 244 | wood wood_light wood_dark thatch | hand cart, load of hay |
| `wl_cart_1__down` | circle r 4 | 8 x 7 x 2.0 | 164 | char ash wood_dark wood_light wood stone stone_light | smashed cart: a wheel, planks, the spilled load |
| `wl_cart_2__down` | circle r 4 | 8 x 7 x 1.9 | 148 | char ash wood_dark wood_light wood thatch | smashed cart: a wheel, planks, the spilled load |
| `wl_stall_1` | 12 x 8 | 13 x 9 x 9.3 | 260 | wood_dark wood wood_light goods_orange goods_green goods_red cloth_cream cloth_red | market stall, red-and-cream awning |
| `wl_stall_2` | 12 x 8 | 13 x 9 x 9.3 | 260 | wood_dark wood wood_light goods_green goods_red goods_orange cloth_cream cloth_blue | market stall, blue-and-cream awning |
| `wl_stall_3` | 12 x 8 | 13 x 9 x 9.3 | 260 | wood_dark wood wood_light goods_red goods_orange goods_green cloth_cream cloth_green | market stall, green-and-cream awning |
| `wl_stall_1__down` | 12 x 8 | 12 x 8 x 1.5 | 184 | char ash wood wood_dark wood_light cloth_red cloth_cream goods_orange goods_green goods_red | flattened stall: the awning in a heap, spilled goods |
| `wl_stall_2__down` | 12 x 8 | 12 x 9 x 1.4 | 184 | char ash wood wood_dark wood_light cloth_blue cloth_cream goods_green goods_red goods_orange | flattened stall: the awning in a heap, spilled goods |
| `wl_stall_3__down` | 12 x 8 | 11 x 8 x 1.5 | 184 | char ash wood wood_dark wood_light cloth_green cloth_cream goods_red goods_orange goods_green | flattened stall: the awning in a heap, spilled goods |
| `wl_stones_1` | circle r 3 | 5 x 5 x 3.2 | 80 | stone stone_light | heap of four broken stones |
| `wl_stones_2` | circle r 3 | 5 x 5 x 3.1 | 80 | stone stone_light | heap of four broken stones |
| `wl_stones_3` | circle r 3 | 6 x 6 x 3.3 | 92 | stone stone_light wood | heap of four broken stones and a stick |
| `wl_timber_1` | circle r 3 | 8 x 7 x 2.9 | 50 | wood wood_light splinter | two crossed beams and a splinter |
| `wl_timber_2` | circle r 3 | 7 x 8 x 3.0 | 50 | wood wood_light splinter | two crossed beams and a splinter |
| `wl_timber_3` | circle r 3 | 6 x 8 x 3.0 | 50 | wood wood_light splinter | two crossed beams and a splinter |
| `wl_block_1` | circle r 3.5 | 7 x 7 x 5.1 | 26 | stone stone_dark stone_light | one cut ashlar block |
| `wl_block_2` | circle r 3.5 | 9 x 7 x 4.8 | 38 | stone stone_dark stone_light | one cut ashlar block |
| `wl_block_3` | circle r 3.5 | 8 x 8 x 5.1 | 26 | stone stone_dark stone_light | one cut ashlar block |
| `moat_fill_1` | 6 x 6 (one water cell) | 6 x 6 x 2.0 | 84 | stone_dark stone wood stone_light wood_dark | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_2` | 6 x 6 (one water cell) | 6 x 6 x 2.1 | 84 | stone_dark wood stone_light wood_dark stone | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_3` | 6 x 6 (one water cell) | 6 x 6 x 2.2 | 84 | stone_dark wood stone_light wood_dark stone | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `moat_fill_4` | 6 x 6 (one water cell) | 6 x 6 x 2.1 | 84 | stone_dark stone_light wood_dark stone wood | rubble pad for a filled cell (g.water.a == 2); top at +1.7, skirt down to -2 under the water |
| `bridge_pile_1` | 2 across | 4 x 3 x 5.2 | 72 | wood_dark wood moss | old bridge pile, 5.2 tall (3 more under the water line) |
| `bridge_pile_2` | 2 across | 4 x 3 x 4.6 | 84 | wood_dark wood moss splinter | old bridge pile, 3.6 tall (3 more under the water line) |
| `reeds_1` | ~2.5 across | 3 x 3 x 5.7 | 60 | reed | reeds plain, 4-6 tall (double-sided blades) |
| `reeds_2` | ~2.5 across | 2 x 4 x 5.7 | 128 | reed reed_head | reeds with brown heads, 4-6 tall (double-sided blades) |
| `lily_pad` | 3.2 x 2.5 | 3 x 2 x 0.8 | 29 | lily petal_white | lily pad with a white bud, lies on the water |
| `drawbridge_landing` | 31 x 13 | 31 x 13 x 0.9 | 132 | stone stone_dark | cut-stone slab where the drawbridge lands, 0.85 tall; place at world (861, 77) |
| `chain_post` | 2 x 2 | 3 x 3 x 5.2 | 48 | stone stone_light metal_dark | drawbridge chain post, 5.2 tall; two of them at world (847, 72) and (874, 72) |
| `ballista` | 13.5 long x 11.5 wide | 14 x 12 x 3.8 | 222 | wood_dark wood wood_light splinter metal_dark | tower ballista, 3.7 tall, loaded; faces +X, origin at the pivot: aim it with rotation.y |
| `ballista_bolt` | 11 long | 11 x 3 x 0.9 | 40 | wood metal_dark splinter | ballista bolt, iron head, three vanes; centred on its middle, +X = flight direction |
| `city_house_1` | 13 x 11 | 15 x 14 x 29.2 | 208 | plaster roof_tile wood_dark window_lit window_dark stone stone_light | backdrop house, 27 tall, tile roof |
| `city_house_2` | 15 x 12 | 17 x 14 x 34.2 | 130 | stone roof_slate window_lit stone_light | backdrop house, 32 tall, slate roof |
| `city_house_3` | 12 x 12 | 14 x 16 x 26.2 | 208 | plaster thatch_dark wood_dark window_dark window_lit stone stone_light | backdrop house, 24 tall, thatch roof |
| `city_spire` | 10 x 10 | 10 x 10 x 59.2 | 96 | stone window_lit stone_light roof_slate gold | backdrop church spire, 59 tall, slate, gold tip, one lit window |
| `city_keep` | 32 x 22 | 43 x 28 x 67.0 | 344 | stone stone_light crack roof_slate window_lit window_dark wood_dark cloth_red | backdrop castle keep, 54 to the merlons, turrets to 67, flag to 63; stands behind the gate (world x 860) |

Budgets: towers and gates <= 1500 (max here 1.3k), buildings <= 900, ruins <= 400, stalls / carts / rubble <= 300,
breaches <= 400. The curtain is not named in the contract; it is kept under the building budget.

## Materials

| material | colour | |
|---|---|---|
| `stone` | #bdb196 |  |
| `stone_light` | #ddd2b4 |  |
| `stone_dark` | #8d8672 |  |
| `crack` | #3a322a |  |
| `moss` | #7a9a45 |  |
| `brick` | #a9765c |  |
| `wood` | #8f6238 |  |
| `wood_dark` | #5c3c24 |  |
| `wood_light` | #b98d55 |  |
| `splinter` | #e6d3a6 |  |
| `thatch` | #d6b560 |  |
| `thatch_dark` | #a88844 |  |
| `plaster` | #eadcb9 |  |
| `roof_slate` | #66728a |  |
| `roof_shingle` | #a8603e |  |
| `roof_tile` | #bd5c3c |  |
| `metal_dark` | #55565f |  |
| `gold` | #e8c050 |  |
| `cloth_red` | #b23a2c |  |
| `cloth_cream` | #f4ecd2 |  |
| `cloth_blue` | #3f73a6 |  |
| `cloth_green` | #5f9440 |  |
| `window_lit` | #ffd878 | emissive #ffc860 x 1.2 |
| `window_dark` | #3d4a5c |  |
| `char` | #2e2822 |  |
| `ash` | #7d756a |  |
| `reed` | #86a04a |  |
| `reed_head` | #6a4e2c |  |
| `lily` | #5f9a4c |  |
| `petal_white` | #fbf6ea |  |
| `goods_orange` | #e0a040 |  |
| `goods_green` | #a8c050 |  |
| `goods_red` | #c85a3a |  |

`window_lit` is the only emissive one (keep it out of tint flashes, as the engine does for emissives). `crack` is
the near-black used for arrow slits, cracks, the hole's core and the dark under overhangs. `stone` here is a warm
limestone a little greyer than the Clearing's henge stone; if the engine special-cases `stone` by name for the
henge glow, key that on the level, not the name.

<!-- critter:begin (written by blender/critters_wall.py) -->
## critter_evil_cow.glb

`blender/critters_wall.py` (add `-- --preview <dir>` for pose sheets). **1090 triangles, 9 bones, one skinned mesh**
(`evil_cow_mesh` on armature `evil_cow`), 128084 bytes. Faces +X, origin on the ground under her middle.
Size: x -6.7..8.5 (15.3 long), y -2.7..2.7, 9.6 tall at the horn tips, about 7.9 at the back. The rules' critter is
`evil_cow` (`r 3.5`): draw her at scale 1.

Bones: `root > front > head, leg_FL, leg_FR` and `root > rear > tail, leg_HL, leg_HR`.
Materials: `fur_light` #f1ebdc (hide), `fur_dark` #2f2824 (patches, head, stockings, tail tuft), `nose` #e6aaa2
(muzzle, udder, inner ears), `horn`, `hoof`, `eye`, `eye_hi` (emissive glint), `cloth_red` (collar), `gold` (bell),
`cow_core` #3a5aff **emissive** (the cut faces; hidden inside her until the halves part).

| clip | frames (30 fps) | length | |
|---|---|---|---|
| `idle` | 90 | 3.00 s | loop |
| `walk` | 36 | 1.20 s | loop |
| `run` | 15 | 0.50 s | loop |
| `death` | 36 | 1.20 s | one-shot, holds the last pose |
| `float` | 30 | 1.00 s | loop |
| `split` | 48 | 1.60 s | one-shot, holds the last pose |

- `idle`: breathes, lowers her head to graze and chews, tail swishes.
- `walk`: slow four-beat amble authored for the rules' 3 px/s (one cycle is about 4 px); scale `timeScale` by speed.
- `run`: a heavy canter. The rules never make her run (`flee 0`, `fear 0`); it is there because the contract asks.
- `death`: a startled hop, then over on her side. The rules give her **no corpse** (`noCorpse`): killing her starts
  the cutscene instead, so `death` is only a fallback.
- `float`: hanging in the air, legs dangling. In place: the engine does the lifting.
- `split`: starts from the float pose; `front` moves +14 px along her +X and `rear` -14 px, both 4.2 up, legs
  paddling. The two halves are closed by the blue `cow_core` caps, so the glow shows as soon as they part.

**The cow cutscene** (`g.scene.kind === 'cow'`, timings from the survey, section 6), with this model:

| t (s) | 2D | 3D with this GLB |
|---|---|---|
| 0 .. 1.4 | the sprite rises 22 px | play `float` (loop), lift the whole model `22 * min(1, t / 1.4)` |
| 1.4 .. 2.1 | hangs, shivering | keep `float`, add a 1 px sideways jitter at 30 Hz |
| 2.1 .. 3.7 | splits, halves fade to 10% | play `split` once (1.6 s: it is exactly this window), fade opacity `1 - 0.9 * k` |
| 3.6 + | the vortex takes the boss | hide her |

In 2D the sprite always faces the camera side-on and the halves part left and right on screen. Give the model
`rotation.y = 0` (or pi if `fx < 0`) for the scene, whatever she was doing, so the halves part across the screen.
The energy streams, the crater, the glowing ball and the motes are engine effects (not in this file).
<!-- critter:end -->

## Not built / needs from others

- `chicken` (critter and corpses): the farms set. `arrow`: `props.glb`.
- Archers on the wall (optional in the survey, not in 2D): not modelled.
- No collapse animation: wall, house and watchtower go `up` -> gone in one step in the rules; a fall has to be an
  engine tween on a kept-alive instance plus dust.

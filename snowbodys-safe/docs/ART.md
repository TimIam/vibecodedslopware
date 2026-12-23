# Making a prop

One command builds, checks and photographs: `node tools/art/make.mjs <name>` (add `--mood night-market|aurora|dawn|moonlit`,
`--close`, `--angles 30,150`, `--no-view`). It prints the PNG path: **open it and be harsh**, three rounds at least. The job queue is
handled for you. Practise without touching `assets/`: set `KIT_OUT=<scratch folder>` for the command.

- `tools/art/sculta/<name>.sculta` (optional): hard shapes. Z up, metres, floor at z = 0, **front faces -Y** (that becomes +Z in the game).
  A Sculta material is the game's material name plus the base colour: `mat("srf_paint", color=(0.2,0.36,0.5))`.
  `_common.sculta` gives every file `bb` / `bt` / `bv` (box bevelled everywhere / top rim / uprights) and `rod`, `rodx`, `rody`.
- `tools/art/props/<name>.py`: paint, snow, export. Never edit a GLB by hand; never edit `kit.py` for one prop.

## Worked example: a mailbox (shortened; the full pair is in the tree as `mailbox_example`)

`sculta/mailbox_example.sculta`
```
post = bb(0.11,0.11,1.02) | move(0,0,0.49) | mat("srf_wood", color=(0.47,0.33,0.23))
arm = bb(0.10,0.56,0.09) | move(0,-0.04,0.98) | mat("srf_wood", color=(0.50,0.35,0.24))
_round = cyl(0.13,0.54,segs=18,axis=y) | move(0,-0.04,1.18)
_low = box(0.26,0.54,0.14) | move(0,-0.04,1.10)
tin = _round | add(_low) | bevel(sharp,0.008) | mat("srf_paint", color=(0.20,0.36,0.50))
flag = bb(0.012,0.17,0.075,0.003) | add(box(0.012,0.028,0.2), at=(0,0.075,-0.07)) | move(0.145,-0.02,1.30) | mat("srf_paint", color=(0.78,0.16,0.10))
```
`props/mailbox_example.py`
```python
from kit import *
p = Prop('mailbox_example', kind='repeat', seed=4)      # repeat 1.2k tris, prop 3k, hero 12k
a = p.sculta()                                          # {'post': object, 'arm': ..., 'tin': ...}
p.paint([a['post'], a['arm']], wear=.5, dirt=.6)
p.paint(a['tin'], top='#46708f', wear=.6)
p.snow_cap(depth=.09)                                   # on everything the sky can see
p.snow_drift(a['post'], height=.2, reach=.5)
p.finish()                                              # bakes AO, joins, fits the budget, writes assets/props/<name>.glb
```
Then `node tools/art/make.mjs mailbox_example --close`. More to copy: `lantern_post` (Sculta), `snowman`, `fence_rail`, `snow_pile` (Python only), `trees.py`.

## The kit (full signatures and docstrings in `tools/art/kit.py`)

| Call | For |
|---|---|
| `p.box(size, mat, color, at=, rot=, bevel=, wonky=)` `p.cyl(r, h, ...)` `p.lathe([(r,z)..], ...)` `p.tube(points, r or [r..], ...)` `p.blob(r, ...)` `p.mesh(verts, faces, ...)` `p.nails(points)` `p.icicles(a, b, n, length)` | parts straight from Python |
| `p.place` `p.copy(ob, at, rot, s)` `p.bend(objs, fn)` `p.tess(objs, size)` `p.bevel(objs, w)` `p.drop(ob)` | arranging. Nothing hand-made is perfectly straight: `wonky`, `bend` |
| `p.paint(objs, color=, top=, bottom=, wear=, dirt=, vary=, grain=, fn=)` | hue shifts, worn edges, grime. Defaults are already decent |
| `p.snow_cap(objs, depth=, overhang=, angle=, patchy=, under=, tris=)` | roof .14 to .2, car .1, bench .08, rail .06, twig .03 |
| `p.snow_drift(objs, height=, reach=)` `p.snow_lumps([(x,y,z,r)..])` | snow against the foot; heaps, forts |

- Snow lies only where the sky sees it, exactly. If one part shelters another and it looks odd, cap them in separate calls (see `lantern_post`).
- Snow takes whatever is left of the budget. Give hard parts about 60 %, or pass `tris=` per cap. Steep roofs: `angle=65`.
- Lone big faces get muddy AO: `p.tess(ob, .8)` gives it vertices. Glowing things: `glow_ffb35c`; real light comes from the level.
- **Colour is yours, material is the library's:** final = vertex colour x tile, and a tile averages 1. Paint real colours, not white. Snow stays `SNOW`.
- Names: `srf_x` (UVs in metres, made for you: U along wood, V up otherwise), `srfw_x` (projected: rocks, organic), `team`, `team2`,
  `team_knit` or any `team_<surface>` (paint it white or grey), `glow_rrggbb`, `glass`. **At most 4 a prop**, snow included: reuse `srf_wood` for twigs, coal, carrots.
- `prop_check.mjs` must say ok. Origin is the floor centre; `finish(off_centre=True)` only if you mean it.
- Collision is the level's, not the model's: tell the level owner the sizes. Waist-high cover is 0.9 to 1.2 m **with** its snow.

## Shared props that exist

| Name | Size w x h x d | Suggested collider, notes |
|---|---|---|
| `pine_a` full spruce | 3.9 x 7.7 x 4.1 | cyl r 1.1, h 7 (outer 0.8 m of boughs is soft) |
| `pine_b` tall snow ghost | 3.2 x 10.3 x 3.2 | cyl r .9, h 9 |
| `pine_c` squat, bowed to +X | 2.9 x 4.2 x 2.8 | cyl r .9, h 3.4 |
| `pine_far` 150 triangles | 3.7 x 7.4 x 3.5 | backdrop, 40 m and more |
| `snow_pile` | 2.8 x 1.1 x 1.9 | box 1.05 x .48 x .6 (half sizes); crouch cover |
| `snowman` scarf in team colour | 1.7 x 2.0 x 1.4 | cyl r .46, h 1.75 |
| `fence_rail` repeats every 2.4 m along X | 2.4 x 1.4 x 1.0 | box 1.2 x .55 x .08; balls pass the gaps to the eye, not to the collider |
| `lantern_post` | 1.6 x 3.2 x 1.5 | cyl r .16, h 3 at x -.30; lamp at (.40, 2.17, 0) for a point light |

Vary `ry` always and `s` between .85 and 1.2 for trees, so nobody sees the same one twice.

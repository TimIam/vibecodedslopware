# The Endgame is 3D, real look, Level 5: writes assets-real/README-wall.md from the build (called by env_wall.py
# `-- install`). The tables are made from the objects just built and from both GLBs; the prose is here.

import env_util as U
import env_wall_kit as KIT

# measured with tools/scenes.mjs --gpu --port 3303 --only level5 (the level's own staged picture, 1280 x 720): see
# "The picture" below. Update by hand after measuring.
PICTURE = dict(toon_calls=182, toon_tris=470115, before_calls=274, before_tris=1537002, after_calls=277, after_tris=1981844)

TEXT = r'''# Level 5, THE CITY WALL, real look: `env_wall.glb`

The stylized-realism twin of `assets/env_wall.glb` (docs/SPEC-REAL.md, "Round 2"). Built by `blender-real/env_wall.py`
and its modules; procedural and seeded, a rebuild gives the same meshes. Never hand-edit the GLB. Read
`assets/README-wall.md` first: every name, footprint, origin, height the rules shoot from and placement rule in it
still holds. This file only says what is different.

```sh
B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- out <dir>
     # builds all ninety objects (about a minute), writes <dir>/env_wall.glb and checks it against the toon twin:
     # every name there, every box where the toon one is. Prints CHECK OK or what is wrong
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- install
     # the same, then copies the file into assets-real/ (only if the check passed) and rewrites this README
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- only wl_gate,wl_house_1 preview <dir> each
     # builds just those and renders them (no export): for tuning
"$B" --background --factory-startup --python the-endgame-is-3d/blender-real/env_wall.py -- preview <dir> [sheets]
     # sheets: wall,damage,breach,town,town2,ruins,small,moat,city,each. Pictures only
node the-endgame-is-3d/tools/manifest.mjs       # after a file is added to assets-real/
```

| module | what is in it |
|---|---|
| `env_wall.py` | the list of objects, export, the check against the toon file, previews |
| `env_wall_kit.py` | materials, the wall-face surfaces, the builder, masonry laid stone by stone (`ashlar`), boards, doors, windows, roofs laid slate by slate (`slope`, `cone`), thatch, the weathering paint |
| `env_wall_wall.py` | curtain, drum tower, gatehouse, their damage stages, breaches, broken ends, ivy, ballista, bolt |
| `env_wall_town.py` | cottage, stone house, barn, watchtower, hand cart, market stall, their ruins, the pushable rubble |
| `env_wall_moat.py` | rubble pads, bridge piles, reeds, lily pad, landing, chain post; the city houses, the spire, the keep |
| `env_wall_glb.py` | the last pass over the file: normals and colours stored smaller (see "The file") |
| `env_wall_readme.py` | writes this file |

`env_wall.glb`: **@@N@@ objects, @@TRIS@@ triangles (toon: @@TTRIS@@), @@BYTES@@ bytes (@@MB@@ MB)**.

## What it is made of

- **The wall is laid stone by stone.** Every face the camera can see is courses of ashlar: each stone a low block
  with bevelled joints, its own tone, one of three stone materials, a depth of its own (a few stand proud), some
  with a broken arris. Curtain, tower, gate and broken ends share their course heights, so the beds run on from one
  piece to the next. Curtains end on x = -20 and +20 exactly, the gatehouse on +-13; the drums are the toon radii
  (12, banner towers 11) on the toon centres. Plinths batter out into the moat as before (1.7 / 1.5 / 1.8).
- **Weathering is painted into `COLOR_0`**, by material family (`env_wall_kit.weathering`): a dark green damp foot
  with a ragged tide line where the wall stands in the moat, rain streaks under the string course and the merlons,
  one dark tongue under each drain spout and arrow-loop sill, pale lichen blooms above the damp, ochre lichen on what
  faces the sky, dirt splashed up the foot of the town's buildings, silvered wood, stained plaster, moss on old
  roofs. Then ambient occlusion is baked over it (ray cast, with the ground as a floor) and the result clamped to
  0.35..1.0.
- **Damage stages are the same wall, hurt.** Stage 1: two cracks that run down the joints, the stones along them
  started out of the face. Stage 2: four cracks, a merlon gone (a pale stump, two loose stones), two stones fallen out.
  Stage 3: six cracks, two merlons gone, and a hole in the facing: the rubble core shows, dark, with loose stones on
  its lip. The gate splinters its drawbridge instead, as in the toon twin (dark splits; two boards broken and the
  portcullis behind them; four boards, a hanging chain, a band gone). No stage-0 piece carries a mark that would
  repeat along the wall (no missing stones, no cracks).
- **Breaches** (`__stage4`): a low heap of mortar and small rubble under two dozen fallen ashlar blocks, bigger
  toward the two ends, the middle kept low (the boss walks over it); planks, iron and a bent piece of portcullis at
  the gate; two lumps of the drum with their facing still on at a tower. `wall_stub_l/r`: the standing wall's broken
  end, stepping down into the gap in three steps, faced on the south, its core bared on the side of the gap.
- **The town.** Cottages: an oak frame (sill, posts, plate, rail, braces, king post) round lime-washed daub on a
  course of field stone, small windows with a mullion and board shutters, a plank door on strap hinges, thatch in
  three coats with ragged edges and a cut eave, a ridge roll pinned by two hazel rods, a water butt or a stack of
  split logs by the door. Houses: coursed rubble with long-and-short quoins, windows in reveals under stone
  lintels, slates laid one by one, stone ridge tiles and gable copings, a chimney with two pots. Barns:
  weather-boards, braced double doors on strap hinges, a hay-loft dormer with hay in it, a hoist beam, rope and
  hook, shingles. Watchtowers: coursed rubble round a tapering drum, a door in a dressed surround, slates or
  shingles round the two skirts of the hat on rafter ends, a gilt ball.
- **Small things.** Carts have spoked wheels under iron tyres, plank beds, a load of real blocks or a heap of hay;
  stalls a boarded counter, wicker baskets of fruit, crates, sacks, a sagging striped awning with a scalloped
  valance. Ruins keep the plan of the house: charred sill beams, stumps of posts, footing stones, fallen timbers,
  scorched thatch or fallen panels of shingles on a floor of char and ash. All of it stays under 2.6 tall.
- **The moat.** Rubble pads are still square (grid-true) with a skirt to -2; piles are oak, grooved, one iron-bound,
  one rotten and splintered, weed at the water line; reeds are creased blades, the second kind bulrushes; the lily
  pad carries an open white flower.
- **The city behind.** Three houses at 600 to 900 triangles (they are drawn a hundred and more at a time): a jettied
  timber-framed house under clay tiles with a dormer and a shop window; a stone merchant's house, crow-stepped gable
  to the street, slated; a low old house, plaster and oak under brown thatch. The spire is a buttressed church tower
  with louvred belfry lights under a slated spire; the keep a great square tower with corbelled parapet and two
  round turrets under slate caps.
- **Ivy** (`wall_ivy_1/2`) is woody stems on the stone and leaf cards standing off it: material `leaf_card_ivy`,
  alpha-tested, the Level 1 atlas (`env_tex`, the BUSH tile), both faces modelled, normals bent out and up. These two
  objects are the only ones with UVs and the only reason the file embeds an image (0.26 MB).

## What differs from the toon twin

- Sizes: every box is within the tolerance the build checks (the larger of 1.6 px and 8 % of the object's size);
  most are within 0.5. The table has each one. Tops the rules or the module use are unchanged: curtain walk 30,
  parapet sill 31.6, merlon tops 36; gate walk 30.5, merlons 37; tower platform 36.5, sill 37.6, merlons 43.5.
- Materials: the same role names, greyer colours (the engine's light is strong and its grade lifts saturation), and
  two new ones: `rope` (ballista skeins and string, the barn's hoist rope, baskets) and `leaf_card_ivy`. `cloth_blue` / `cloth_green` are still the shutters. `window_lit` still has its emission. Thin things
  (`reed*`, `lily`, `petal_white`, `cloth_*`, `splinter`) are double-sided; everything else is single-sided.
- The backs of things the game's camera never sees are plain: the north side of the drums (a third of the way
  round), north roof slopes (courses, not single slates), north walls (one quad).
- `wl_timber_*` are two crossed beams with splintered ends (as the toon ones); `wl_block_*` one worn block with a
  tooled margin and the pieces that broke off it.

## The file (`env_wall_glb.quantize`)

After Blender's exporter and `env_util.patch_glb`, normals are rewritten as normalized int8 and vertex colours as
normalized uint8 (`KHR_mesh_quantization`, which three's GLTFLoader reads natively): 32 bytes a vertex become 20,
the file 11.4 MB -> 7.8 MB. Positions stay float32. Colours lose nothing that shows (255 steps over 0.35..1.0).
The check reads boxes from the accessors' min/max, which positions keep.

## The picture (`tools/scenes.mjs --gpu --only level5`, 1280 x 720, a 5-man in the street)

| | draw calls | triangles |
|---|---|---|
| toon look | @@TC@@ | @@TT@@ |
| real look, toon scenery (before) | @@BC@@ | @@BT@@ |
| real look, this file (after) | @@AC@@ | @@AT@@ |

After is +3 draw calls and +0.44 M triangles on before (the round's allowance: 150 and 0.8 M). The scene is not
seeded: the party that walks in differs from run to run (12 units in the before run, 9 in the after run), which is
worth about 0.1 M either way. The seeded tour used for the checks (boss alone, at the gate) draws 224 calls and
1.96 M triangles in the real look.

The level's own share is what `api.put` draws: about thirty curtain, tower and gate sections in view with their
shadows, 150 to 180 city houses, fifteen to twenty buildings, reeds along the bank. Heroes, the boss and the grass
are the rest and are not this file's.

## The level module (`js/levels3d/wall.js`), real look only

Everything is behind `REAL`; the toon look draws as before.

- `palette`: `env 1.0, hemiReal 0.62, sunReal 1.08, exposure 0.95`. The wall's south face, the one the camera sees,
  is in its own shade all day (the sun stands north-west): it needs more sky light than Level 1's open meadow.
- `water`: still green-brown town water in place of the toon's blue.
- The ground shader's painted wildflower dabs are left out; `decorate` stands three times the `flowers_n` clumps in
  the fringe instead (78 drifts for 26).
- Each wall section is put with its own instance colour (a shade warmer or cooler, lighter or darker, by section
  number), so the 28 curtains are not one stamp; the hit flash multiplies it as before.
- Each city house, spire and the keep is put with its own instance colour (by its place), so three house models read
  as a town.

## Weak spots

@@WEAK@@

## Needs from the engine

@@NEEDS@@

## How it was checked

- The build's own check (`env_wall.py -- out`): all ninety toon names present, every box within tolerance: CHECK OK.
- Blender previews of every sheet from the game's 52 degrees and from low in front.
- `tools/scenes.mjs --look real --gpu --port 3303 --only level5`: `"errors": []`.
- A seeded tour (`--run`, `Math.random` replaced and `B.newRun()` before the jump, map key 609059267): start, old
  bridge, yard, gate, close on the gate, the wall, a cottage, a house, a barn, a watchtower, a stall, the city;
  damage stages 1 to 3 on curtains, a banner tower and the gate; two adjacent curtains breached with their stubs;
  a cottage, a barn, a stall and a cart knocked down; a causeway of filled cells. Real look: no errors, pictures
  looked at.
- The toon look, same tour, with the original `wall.js` and with the edited one: the same map, the same picture
  (the pixel differences between them are no larger than between two runs of the same code: water, clouds and
  wind run on the clock).
- `tools/check.mjs --url ".../?look=real" --level 5 --frames 900`: exit 0 (no page or console error, nothing in
  `g` never drawn).

## Objects

Footprint is the rules' collider (unchanged); size is the mesh's own box (x along the wall, y depth, z = its top).

| object | footprint | size x * y * z | tris | toon tris | materials | what it is |
|---|---|---|---|---|---|---|
@@ROWS@@

## Materials

| material | colour | surface |
|---|---|---|
@@MATS@@
'''

WEAK = '''- **The file is 7.8 MB** (the toon twin 2.8 MB). The five wall pieces each exist four times over (stages 0 to 3 are
  whole models, as the contract has them): 77 000 of the 166 000 triangles are the same masonry repeated. A stage
  overlay (cracks, hole and stumps drawn over the stage-0 piece) would bring the file under 4 MB, but it changes
  what the names mean.
- **Every curtain is the same stones.** 28 of the 36 sections are one model; the eye can find the same pale stone
  every 40 px. The module tints each section a shade differently and hangs ivy on half of them; a second and third
  curtain variant would do more, but the toon twin has no names for them.
- **The wall's face is in its own shade** (the sun stands north-west, the camera looks from the south). Its relief
  (stones standing proud, bevelled joints, splayed loops) is read from the baked occlusion and the stones' tones, not
  from light. See "Needs from the engine", 2.
- **Cracks** are dark strips standing 0.44 off the face, stepping down the joints. Seen along the wall from close
  they float; they are a little graphic next to the rest.
- **Ivy** uses the Level 1 bush-leaf tile (small pointed leaves, not ivy's), stands still, and in the wall's shade
  is duller than the bushes in the meadow.
- **The city behind** is three models, 150 to 180 of them in a picture, each tinted by the module. Their windows are
  flat panes; their side walls are plain. From the game's camera they read as a roofscape; a close camera finds them
  simple.
- **Drums are faced only where the game looks**: 230 degrees round the south; the rest is a plain smooth wall. A
  camera north of the wall would show it. The same for north roof slopes (plain courses) and north walls.
- **Banners, the keep's flag and the awnings are rigid.** Lit windows do not glow (see "Needs", 1).
- **Ruins** are boxes with eaten arrises on a flat floor of char; the engine's scorch and flames carry them.
- **Not verified**: low quality tiers, the walk-off and the cow scene in the real look, a breach of every kind
  (the tour shots cover two curtain breaches, damage stages on curtain, tower and gate, ruins, the filled moat).'''
NEEDS = '''Nothing is broken without these.

1. **Lit windows.** `world3d.js bakeRecord` folds a material's emission into the vertex colour at 60 %, so
   `window_lit` is a pale yellow pane, in this file as in the toon one. A baked model that kept its emissive
   vertices bright (an `aGlow` attribute added to the fragment's emission, or those vertices drawn unlit) would let
   the town's and the city's windows glow and bloom.
2. **The sun's direction per level.** The palette sets the sun's colour and strength, not where it stands. Level 5's
   subject is a south face seen from the south, and the sun is behind it. A palette key for the sun's offset (say
   `sunFrom: [x, y, z]`, read where `SUN_OFF` is used) would let this level have a low sun from the south-west
   raking along the wall, and its stones would be lit instead of only occluded. The module compensates with
   `env 1.0, hemiReal 0.62`.
3. **The moat.** world3d draws the water as the toon sheet (flat colour cells, white dashes). The module can only
   give it colours (done: green-brown in the real look). It wants the real look's own water: the sky and the wall
   reflected, a soft edge at the bank, no cell pattern.
4. **Shadows per instance.** `api.put(name, t, { shadow })` decides for the whole batch at its first put. The far
   rows of the city (rows 5 to 11, some 80 houses) could go without shadows if the flag were per instance or if a
   name could have two batches; that is about 60 000 triangles a frame.
5. **`KHR_mesh_quantization`.** This file stores normals as int8 and colours as uint8 (see "The file"). three r187
   reads it; `bakeRecord` reads attributes through `fromBufferAttribute` / `getX`, which denormalize. A tool that
   reads raw `.array` values off this file's normals or colours would get integers.
6. **Ground.** `wall.js` leaves the painted flower dabs out in the real look. The puddles and the straw are still
   painted ellipses on the yard; they read as flat marks next to the modelled props.'''


def write(path, objs, toon, real, size):
    rows = []
    total = ttotal = 0
    for o in objs:
        lo, hi = U.bounds(o)
        foot, note = KIT.INFO.get(o.name, ('', ''))
        t = U.tri_count(o)
        tt = toon.get(o.name, (0, 0, 0, []))[2]
        total += t
        ttotal += tt
        rows.append('| `%s` | %s | %.0f x %.0f x %.1f | %d | %d | %s | %s |' % (
            o.name, foot, hi.x - lo.x, hi.y - lo.y, hi.z, t, tt, ' '.join(m.name for m in o.data.materials), note))
    import common_real as CR
    names = []
    for o in objs:
        for m in o.data.materials:
            if m.name not in names:
                names.append(m.name)
    mats = '\n'.join('| `%s` | %s | %s |' % (n, KIT.PAL.get(n, 'the leaf atlas') + (', emissive %s x %.1f' % KIT.EMIT[n] if n in KIT.EMIT else ''),
                                             CR.surface_of(n)) for n in names)
    P = PICTURE
    text = TEXT
    for k, v in (('@@ROWS@@', '\n'.join(rows)), ('@@MATS@@', mats), ('@@N@@', str(len(objs))), ('@@TRIS@@', str(total)), ('@@TTRIS@@', str(ttotal)),
                 ('@@BYTES@@', str(size)), ('@@MB@@', '%.2f' % (size / 1048576)), ('@@TC@@', str(P['toon_calls'])), ('@@TT@@', str(P['toon_tris'])),
                 ('@@BC@@', str(P['before_calls'])), ('@@BT@@', str(P['before_tris'])), ('@@AC@@', str(P['after_calls'])), ('@@AT@@', str(P['after_tris'])),
                 ('@@WEAK@@', WEAK), ('@@NEEDS@@', NEEDS)):
        text = text.replace(k, v)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)
    print('WROTE', path)

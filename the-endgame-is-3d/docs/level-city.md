# Level 6, INSIDE THE WALLS: `js/levels3d/city.js`

The 3D twin of `the-endgame-is-me/js/levels/city.js`'s `art` block. It reads the rules' map (`g.map.canals`,
`plazas`, `foots`, `front`, `southWall`), `g.props`, `g.ruins`, `g.water` as they are; nothing is re-rolled and
nothing is written to `g`. Constants the 2D file does not export (`CANALS` y values, canal depth 18, the front's
`face 30 / bot 74`) are copied at the top of the module.

Look: a walled town late in the afternoon. Warm cobbles and pale plaza flags, a low amber sun with lilac shade,
lamps and gate torches already lit, sunken blue-green canals, green country and pines over the side walls, the
keep behind the castle front.

## What the module does

| hook | what |
|---|---|
| `assets` | `env_city.glb`, `critter_city_folk.glb`, `critter_rat.glb`, `critter_chicken.glb`, `env_farms.glb` (the hens' `chicken_rigid` and `corpse_chicken`). Trees, bushes and flowers come from `env.glb` (boot) |
| `chunk` | 4096: the whole map is one chunk (see Review: with 960 the middle of the town drew both chunks) |
| `palette` | background, fog, sky, hemi, sun, fill for the evening; `cloudShadows 0.7`; fx colours `dust, foot, clod, crack, leaves, grit: true` (stone dust and chips, a shade warmer than fx3d's built-in city set) |
| `ground()` | one shader. Canal strips are **discarded** (x -330..650) so the canal models show below street level. Cobbles (5 x 3 stones in courses, as 2D), flagstones (8 x 7) on `m.plazas`, dark plots under `m.foots` grown by 1 px, a pale kerb course along both banks of each canal, grime, moss in damp joints, warm pools of light, shade at the foot of the side walls and of the castle face, trodden earth through the broken south wall (not when `m.southWall`) and a road out of it, the yard north of the wall, meadow (`MEADOW_GLSL`) outside the walls. Plazas and plots come from a mask texture (`ctx.mask`, 2 px cells, r = plaza, g = plot) |
| `decorate()` | static, instanced: `city_canal` x 3 per canal (the town and 320 px beyond each side wall) with `city_canal_water` outside the walls; `city_bridge` per `c.bridges`; side wall tiles every 49.5 px with the `_arch` tile over each canal; `city_south_ruin` (when not `m.southWall`); `city_castle_backdrop` at (160, 0); three more `cf_wall` each side so the curtain runs on past the corners; the 160 seeded ground marks of the 2D `ground()` at the same spots (`city_puddle`, `city_straw`, `city_drain`); outside the walls three loose rows of pines and a few oaks, bushes and flowers, low things only south of the map (the camera looks in from there), a row of trees behind the keep |
| `grass()` | tufts only outside the walls (not in the canals' outflow, on the road, or by the castle) |
| `props` | `CITY_PROPS`, below |
| `critters`, `corpses` | `CITY_CRITTERS`, `CITY_CORPSES`, below |
| `water` | the engine's sheet at h = -1.6 in canal colours. `cell()` turns the row either side of a canal into water (the sheet runs in under the quay walls) and the cells under a bridge into water (the rules call them filled; the bridge is its own model) |
| `worldSync(g, api, dt, t)` | per-frame instances (world3d calls it between its batches' begin and end; `api.put` from `under()`/`over()` is too early/late): ruins, breaches, canal fills, gate torch flames, the south gate |
| `over()` | lamp glow and flicker, torch glow, the fountain's spout |

Exports for the castle level (which reuses the set): `CITY_PROPS`, `CITY_CRITTERS`, `CITY_CORPSES`, `FOLK`,
`FRONT`, `stageOf(p)`, `crackOf(p)`, `drawRuins(g, api)`, `drawBreaches(g, api)`, `hidesSomeone(p, g, reach)`,
`paintRoles(v, key, { role: hex })` (recolours a merged critter view by role; call it from a critter spec's `clip`).

## Props

Buildings are scaled to the prop: strip buildings (`city_house / shop / pub`) `x = p.w / 24` (narrow, `p.w < 33`) or
`p.w / 42` (wide), depth `p.h / 24`; inn and chapel `x = p.w / 40`, depth `p.h / 48`. Height is `BUILDING_H = 0.88`
of the model so the streets stay readable. `yaw: 0` everywhere (fronts face south).

| kind | state | model |
|---|---|---|
| `city_house` | up, `stageOf` 0 / 1 / 2 | `city_house_<n\|w>_<p.v + 1>` + `__stage1` / `__stage2` |
| | gone (it leaves a ruin, see below) | nothing |
| `city_shop` | up 0 / 1 | `city_shop_<n\|w>_<seed % 4 + 1>` + `__stage1` |
| | up 2 | `city_shop_<n\|w>__stage2` |
| | down | `city_shop_<n\|w>__down` |
| `city_pub` | up 0 / 1 / 2, down | `city_pub_<n\|w>` + `__stageN`, `city_pub_<n\|w>__down` |
| `city_inn` | up 0 / 1 / 2, down | `city_inn` + `__stageN`, `city_inn__down` |
| `city_chapel` | up 0 / 1 / 2 | `city_chapel` + `__stageN` |
| `city_fountain` | up 0 / 1 / 2 | `city_fountain` + `__stageN` |
| `city_tent` | up, down | `city_tent_<p.v + 1>`, `…__down` (yaw 0 / 0.5 / -0.45 by seed) |
| `city_stall` | up, down | `city_stall`, `city_stall__down_<seed % 3 + 1>` |
| `city_lamp` | up | `city_lamp` (glow at h 7.5 in `over`) |
| `city_rubble` | down, carried | `city_rubble_<seed % 4 + 1>`, seeded yaw |
| `cf_wall` | up, `crackOf` 0..4 | `cf_wall` + `__stage1..4`, `x = p.w / 45` |
| `cf_tower` | up 0..4 | `cf_tower_1` (west, `p.x < 160`) / `cf_tower_2` + `__stageN` |
| `cf_gate` | up 0..4 | `cf_gate` + `__stageN` |

Burning (shop, pub, inn, tent, stall, and their wrecks): the engine's charring and flames; burnt out = gone with the
engine's scorch (there are no burnt meshes). Timber buildings squash into their wreck (the engine's 0.34 s fall).
`fade: false` on the fountain, tents, stalls, lamps, rubble and the castle front; buildings keep the engine's fade
for the boss and the aim point and add `fadeFor`: a building with a living hero or add in the strip its roof hides
(its plot and 11 px north of it, 15 for inn and chapel) fades to 0.42.

Drawn in `worldSync` (not props any more):

| what | when | model, place |
|---|---|---|
| house / shop / pub ruin | entry in `g.ruins` | `city_house_<n\|w>__ruin`, scaled like the building from the ruin's `w, h` |
| inn / chapel interior | entry in `g.ruins` | `city_inn__ruin_<seed % 4 + 1>` / `city_chapel__ruin_<…>`, `x = w / 40`, depth `h / 48` |
| fountain ruin | `r.round` | `city_fountain__ruin` |
| breach | `m.front[i].prop.state !== 'up'` | `cf_wall__rubble` (x = p.w / 45), `cf_tower_1\|2__rubble`, `cf_gate__rubble` at the piece; `cf_tear_l` at (s.x0, 59) and `cf_tear_r` at (s.x1, 59) unless that neighbour is down too |
| canal causeway | `g.water` cell = 2 inside a canal, not under a bridge | `city_canal_fill_1..3` by cell hash, quarter-turn yaw |
| gate torches | gate standing | flames at (160 +- 11.6, 76.6), base 22.6; glow in `over` |
| south gate | `m.southWall` (boss came by the portal) | `city_south_gate` at (160, 1343), fading to 0.4 while `boss.y > 1296` |

## Critters

| kind | spec |
|---|---|
| `city_folk` | scale 1.3; tunic and cap in `FOLK[c.col]` (a little deeper), one pooled view per colour. The engine's `tintRoles` cannot reach a merged body, so the spec's `clip` hook calls `paintRoles`, which gives the view a copy of the geometry with the `cloth_main` vertices repainted (one colour buffer per colour, shared). Clips by the engine: `run` (arms up) when scared |
| `rat` | skinned, not rigid (so it scurries): scale 1.5, `fur` repainted black `#2a262a` / brown `#6a4a30` by `c.col` the same way |
| `chicken` | the engine's default (rigid `chicken_rigid`, `corpse_chicken`) |

Corpses: the critters' `death` clip held (engine), scaled the same. A dead townsman is drawn in the model's own
(olive) tunic, drained by the engine: the corpse path has no hook for a view (2D picks a corpse's tunic from its x
anyway, not from the one it wore).

## How to stage things (dev server on localhost)

```js
const B = __bh3, P = await import('/the-endgame-is-me/js/props.js'), T = (await B.world()).TEST;
await B.jump(6); B.freeze(true); const g = B.g, b = g.boss, m = g.map;
b.x = 160; b.y = 150; B.step(40);                                   // the castle square (start is y 1316)
// damage stages; wrecks, ruins, interiors; fire
for (const p of g.props) if (/city_(house|shop|pub|inn|chapel)/.test(p.kind) && p.y < 190) p.hp = p.maxhp * 0.25;
for (const p of g.props) if (p.kind === 'city_shop' && p.y < 190) P.knockDown(g, p, 0);     // wreck + ruin ring
P.ignite(g, g.props.find(p => p.kind === 'city_inn'));  B.step(120);
// castle front: cracks 0..4, then a breach and the walk-off
m.front.forEach((s, i) => s.prop.hp = s.prop.maxhp * [1, .75, .55, .35, .15, .55, .9][i]);
const gate = m.front[3].prop; gate.hp = 0; P.knockDown(g, gate, 0); B.step(30);              // banner, rubble, tears
b.x = 160; b.y = 84; B.step(120, { ay: -1 });                                                // INTO THE CASTLE
// a causeway: fill water cells, or shove rubble in
for (let x = 118; x < 152; x += 4) for (let y = 1196; y < 1212; y += 5) P.fillWater(g, x, y, 2);
// the wall shooting, a pin: T.spawnRaid(g, 40, true); b.pinned = 9; b.pin = { lx: -2, ly: 1, a: 1.4, t: 0 };
// the south gate: g.map.southWall = true; B.R.rebuild();
```

Canals at y 1194, 996, 798, 600, 402, 204 (18 deep); bridges per the survey. Close looks:
`B.R.debugCam = { x, y, dist, pitch, h, yaw }`.

## Verified (2026-12-07, headless Chrome on SwiftShader, 1280 x 720, pictures looked at)

Against the 2D game on the same seeded map (same `g.rng` in both pages): the start and the south market, each canal
and its bridges, the bands, a chapel block, the castle square and front. Every building kind at stages 0, 1, 2;
wrecks, ruin rings, the inn interior, the fountain's ruin; tents and stalls up, flat and burning; scorches; lamps
gone; front cracks 0..4; breaches of gate, tower and wall with tears, the banner and the walk-off; a rubble
causeway; folk, rat, hen and their bodies; a 40-man raid; the pin; the south gate variant; both fades.
`tools/check.mjs --level 6 --frames 1500`: exit 0, no errors, warnings or mismatches.

Cost as first built (superseded by the numbers under Review; empty streets, walking the map): 164 to 252 draw calls, 0.47 to 0.87 M triangles; world3d's batches are 32
to 58 of those calls. Busiest view found (a 40-man raid staged at the y 600 canal, both chunks in view): 468
calls, 1.31 M triangles; 45 heroes and their pets are about 220 of those calls. Level build 5 to 19 ms.

## Engine edits

- `js/world3d.js`, `syncProps`, one added statement after the boss / aim fade test: a prop spec may give
  `fadeFor(p, g, api) → 0..1`; the lower of it and the engine's own target wins. Additive: nothing changes for a
  kind without `fadeFor`. Used here for buildings that hide heroes.

## Needs from others

- world3d: `top = tall * val(spec.scale ?? 1, p, g)` (fade test) is NaN when `scale` is an array, which makes the
  prop fade as if it were infinitely tall. The module works round it with an array whose `valueOf()` is its height
  scale (`Scale3`); `Array.isArray(sc) ? sc[1] : sc` there would let that go.
- (Not needed after all: nobody wades. Canal water is solid in the rules, `unstuck()` pushes the boss and heroes
  out of it, and heroes cross on bridges and causeways. Only a test that teleports a unit into a canal shows it
  standing over the water.)
- world3d / assets3d: `critters[kind].tintRoles` does nothing for a merged skinned critter (the role colours are
  baked into vertex colours). This module repaints the geometry itself (`paintRoles`); `castle.js` sets `tintRoles`
  on `city_folk` and will get olive folk until it does the same (it can import `CITY_CRITTERS` or `paintRoles`).
- world3d: critter corpses have no per-view hook, so a corpse cannot take its critter's colour.
- fx: the Ice Floor's fold up the castle face (`iceWall`: foot y 74, top h 46) is not drawn by this module.
- Draw calls in a big raid are the heroes' (one view each, with outline and shadow), not the scenery's.

## Known gaps

- Hit feedback is the engine's bright flash; the 2D 1 px jog of a struck building is not done.
- A stone house, a chapel or a front piece is gone in one frame (as in 2D); only the rules' dust and splinters
  cover it. No collapse animation.
- Lit windows are part of the models (emissive mixed into the baked colour); they do not flicker. No real lights:
  lamps and torches are glow sprites.
- The static south ruin does not fade (its stumps hide at most ~12 px north of y 1336, outside the arena); the
  castle backdrop and the extra curtain walls are scenery only.
- Tent wrecks have one layout per colour (yawed by seed) where 2D has three.
- Hero fade is by plan position only (anyone alive behind a roof), so a full raid in the back streets dithers a
  lot of roofs at once.
- Puddle decals are re-coloured in the module (muted from the model's canal blue).

## Review (2026-12-08, second pass by a fresh agent)

Played in 3D beside the 2D game on the same seeded maps (seeds 4242 and 100; headless Chrome, SwiftShader,
1280 x 720): eleven places from the south gate to the castle front; every building kind at stages 0, 1, 2 (narrow
and wide), a chapel and its interior, wrecks standing, burning and burnt out, ruin rings, the inn interior, the
fountain ruin; tents and stalls trampled and burning, lamps gone; front cracks 0 to 4, the hit flash, breaches of
a wall, a tower and an end wall with the torn ends, the walk-off through a wall breach; a causeway, a carried
block, arrows in the hide and on the ground; 25- and 40-man raids; the south gate variant; the bot for 6000 frames.

Found and fixed:

- **Townsfolk and rats were all one colour.** `tintRoles` is a no-op on merged critters, so all 51 folk wore the
  model's olive tunic and every rat was the same brown, where 2D has six tunics and two coats. Fixed in the module
  (`paintRoles`, above). Checked close up: six tunics, black and brown rats, colours kept across view reuse.
- **Damaged roofs read as black blots.** Stage 2 opened more than a third of the street-side slope (plus ragged
  half tiles) onto a near-black underlay; from the game camera a hit street looked like broken geometry, not
  broken roofs. `blender/env_city.py` `roof_holes`: the cave-in is now about a sixth of the slope (the size of the
  2D sprite's 9 x 6 hole), fewer stray holes and ragged tiles, and every hole shows a stouter, lighter rafter.
  `env_city.glb` rebuilt (130 objects, 48.8k triangles, the damaged building rows of `assets/README-city.md`
  updated), manifest rewritten.
- **The asset build was not repeatable.** `roof_holes` walked a Python set of tuples holding strings, whose order
  changes per run, so two builds differed by a few triangles. It walks it sorted now; two builds in a row give the
  same file (same md5).
- **Draw calls in the middle of the town.** With `chunk: 960` any view between y 340 and 700 drew both chunks:
  234 to 245 calls in an empty street against 174 to 182 at the ends. One chunk: 170 to 193 everywhere; the ends
  pay 0.2 to 0.35 M triangles more (0.83 to 0.87 M everywhere now).
- **The doc's wading gap was not real** (see Needs from others): the boss stops at the bank, and a 25-man raid
  fought along a canal for 900 frames never had a hero in the water.

Looked at and left alone (not faults): the arrow slits lean at the sides of the picture (perspective on a tall
wall under a pitched camera); buildings hide the 15 px of street north of them, which the boss fade and the hero
fade (`fadeFor`) open up, both seen working in raids; the gate banner text covers the gate for 4 s as in 2D.

Numbers now: empty streets 170 to 193 draw calls, 0.83 to 0.87 M triangles. Busiest view found (68 heroes and
pets from a 40-man on top of a 25-man, at the y 600 canal): **440 calls, 1.39 M triangles** (was 492); about 250
of the calls are the units. `check.mjs --level 6 --frames 6000`: exit 0, no errors, warnings or mismatches; again
for 1500 frames after the last change.

Still open:

- Raids go over the 300-call aim; that is the heroes (a view, an outline and a shadow each), not this level.
- A dead townsman's tunic is the model's olive, not the colour he wore (no hook; see Needs from others).
- The Ice Floor's fold up the castle face is not drawn (fx).
- Stone buildings and front pieces vanish in one frame, as in 2D; the 2D 1 px jog on a hit is not done.
- Heroes arrive at the edges of the 2D window, which the 3D camera shows inside the picture at the top: on a
  north-edge arrival they appear in the street about a fifth of the way down the screen (engine-wide).
- The static south ruin does not fade (it stands outside the arena). Tent wrecks: one layout per colour.
- Not staged: a 40-man raid at the castle front with the ballista pinning the boss was only seen in the builder's
  pictures; the low-quality path and other aspect ratios were not looked at.


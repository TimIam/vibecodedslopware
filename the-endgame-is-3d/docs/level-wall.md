# Level 5, THE CITY WALL: `js/levels3d/wall.js`

Owner file: `js/levels3d/wall.js` (no asset was rebuilt; no engine file edited). Read with `docs/survey/level-wall.md`
(what the 2D level is) and `assets/README-wall.md` (the models).

## What the module does

Nothing re-runs the 2D build. The layout is read off `g` (`g.map.wall`, `g.map.paths`, `g.map.key`, `g.water`,
`g.props`, `g.shots`, `g.scene`) and off the 2D art's own formulas copied into the module (`roadY`, `gateLaneX`,
`oldLaneX`, the three plots, the old bridge's piles, the spire spacing of `paintRoofs`). The map is a ring in x.

| hook | what |
|---|---|
| `assets` | `env_wall.glb`, `critter_evil_cow.glb`, `critter_chicken.glb`, `env_farms.glb` (hens' `chicken_rigid` / `corpse_chicken`, and hay, wheat rows, scarecrow for the far fields). Trees, bushes, flowers, tufts: `env.glb` |
| `palette` | warm late afternoon over limestone: sky, fog, hemi, sun, fill; `cloudShadows 0.8`; effects: `dust`, `foot`, `clod`, `crack`, `leaves` (chips of stone and straw), `grit: true` |
| `cacheKey` | `'wall:' + m.key` |
| `ground` | returns its own toon **Material** (so it does its own fade north and south). Periodic in x (`mod(p.x, 1284)`). North to south: the city's dark cobbled streets (y < 28), scarp (to 42), moat bed (42..72), muddy bank with grass over its edge (72..78), trodden yard with grass patches, puddles and straw, the cobbled high street on `roadY(x)` ± 6 with kerbs, the gate lane (half-width 7) and old-bridge lane (5), house paths, the meadow fringe (edge at y ≈ 143, wandering) with wildflower drifts, the three ploughed plots; past the map: a verge, then six far fields (meadow, wheat, plough by turns, 214 px each), then woods colour |
| mask | `buildMask`: a 642 × 90 `DataTexture` per map (r = house paths from `m.paths`, g = grass: fringe + town patches from a value noise that wraps at 1284). The shader samples g through a domain warp so edges are organic. Disposed in `dispose` |
| `grass` | `ctx.scatterGrass` where the mask is green, less street, lanes, paths, plots, wheat and plough (`rate 0.05`: about 2500 tufts a lap on low quality, 5000 on high) |
| `decorate` | builds **lists**, not meshes (`ctx.state.buckets`, 20 buckets round the ring): the city behind the wall, bridge piles, drawbridge landing and chain posts, fringe flowers, verge bushes and oaks, field baulks, wheat rows, hay, scarecrows, woods |
| `under` | notes which built level a game stands in (`stateOf`) |
| `worldSync(g, api, dt, t)` | (world3d's hook between its `begin()` and `end()`) draws everything dynamic and all the listed dressing with `api.put` (one draw call per model + one for its shadow): see below |
| `camera` | only the fog: `near = dist × 0.98`, `far = dist × 3.1` (a haze over the roofs) |
| `water` | colours only (`shallow #5c97a6`, `deep #2c5c74`, `foam #dcece6`); world3d draws the sheet from `g.water` |
| `dispose` | frees the mask |

### `worldSync`, in order

1. **The wall**, from `g.map.wall` (never from `g.props`: a breached section is `gone`, which world3d skips, and may
   be compacted away). Section centre and width from `x0/x1` clipped to 0..1284, placed at the lap nearest the camera
   (`near()`), at world y 21. `stageOf` is the 2D's (hp/maxhp > 0.8 → 0, > 0.55 → 1, > 0.3 → 2, else 3; not `up` → 4).
   Curtains are scaled in x by `w / 40`. `p.hitT` brightens the instance (× up to 1.9). When a section goes from
   standing to breached between two frames it **falls for 0.5 s**: the last standing look sinks and shakes in puffs
   of dust (`fx.layers.NORM`) while the rubble rises (not on the first frame of a game, so a loaded save shows its
   holes at once). Breach = `…__stage4` + `wall_stub_l` unless `stageOf(m.wall[s.prev]) ≥ 4` + `wall_stub_r` unless
   the next is down (computed here: `s.openL / s.openR` are only ever set by the 2D renderer).
2. **Ballista** on every standing tower at `(x, 36.5, 33)` (banner towers 34), scale 0.9: rests looking south, turns
   to the boss within 250 px (not during a lull, a scene or the walk-off), kicks back 2 px for 0.3 s when a `bolt`
   in `g.shots` has just left from its x.
3. **Ivy** (`wall_ivy_1/2`) on about half the standing curtains, by `hash(s.i, 77)`.
4. **Listed dressing** in the buckets the camera sees (`api.seen`), culled north and south by each thing's height.
   City houses of the first three rows whose x lies behind a breach sink with the wall and are then left out, so a
   breach opens on a street going north (the 2D's "dark street inside"; the walk-off goes up it).
5. **Moat**: `moat_fill_1..4` on every cell that is 2 (hashed by cell, turned in quarter turns, grid-true: world3d's
   stones shader shows under them); `reeds_1/2` at the 2D's columns (`hash(x mod 1284, 41) ≤ 0.16`) while the cell at
   y 70 is water, swaying; `lily_pad`s about every 42 px while their cell is water; the wall's shadow on the water
   (soft dark splats along y 46.5).
6. **Houses and watchtowers** (`up → gone` in one step, no ruin): the standing model sinks for 0.32 s.
7. **The Evil Cow's cutscene** (`g.scene.kind === 'cow'`): a view of `critter_evil_cow` at `(sc.x, sc.y)`, side-on,
   lifted `22 × min(1, t / 1.4) + 6`, clip `float`; 1.4..2.1 s a 1 px shiver at 30 Hz; from 2.1 s clip `split`
   pinned to `t − 2.1`, opacity `1 − 0.9 k`; gone at 3.72 s. A ground shadow under her. The pit, streams, ball and
   motes are fx3d's.

## Mapping tables

Wall (drawn by the module; `props.wl_curtain / wl_tower / wl_gate = { hide: true }`):

| section | stage 0 | 1..3 | breached |
|---|---|---|---|
| `wl_curtain` | `wl_curtain` | `wl_curtain__stage1..3` | `wl_curtain__stage4` |
| `wl_curtain`, `s.postern` | `wl_curtain_postern` | `wl_curtain_postern__stage1..3` | `wl_curtain_postern__stage4` |
| `wl_tower` | `wl_tower` | `wl_tower__stage1..3` | `wl_tower__stage4` |
| `wl_tower`, `s.banner` | `wl_tower_banner` | `wl_tower_banner__stage1..3` | `wl_tower_banner__stage4` |
| `wl_gate` | `wl_gate` | `wl_gate__stage1..3` | `wl_gate__stage4` |

Props drawn by world3d, found by name (`v = p.seed % n + 1`):

| kind | up | down | gone | spec |
|---|---|---|---|---|
| `wl_cottage` | `wl_cottage_<v4>` | `wl_cottage_<v>__down` | scorch | hurt tint, squash, `downYaw 0` |
| `wl_house` | `wl_house_<v4>` | (none) | sinks 0.32 s (module), leaves `wl_stones` | hurt tint |
| `wl_barn` | `wl_barn_<v4>` | `wl_barn_<v>__down` | scorch | hurt tint, squash, `downYaw 0` |
| `wl_watch` | `wl_watch_<v4>` | (none) | sinks 0.32 s (module), leaves `wl_block` | hurt tint |
| `wl_cart` | `wl_cart_<v2>` (1 stone, 2 hay) | `wl_cart_<v>__down` | scorch | squash, `downYaw 0`, no fade |
| `wl_stall` | `wl_stall_<v3>` (red, blue, green) | `wl_stall_<v>__down` | scorch | squash, `downYaw 0` |
| `wl_stones`, `wl_timber`, `wl_block` | | `wl_<kind>_<v3>` (also carried, at the boss's mouth) | | world3d defaults (seeded yaw) |

Hurt tint: from 30% damage the building goes grey in three steps (the 2D draws ink cracks). Burning, charring,
flames, the hit flash, the dither fade in front of the boss: world3d.

Critters: `chicken` (world3d default: `chicken_rigid`, `corpse_chicken`); `evil_cow` → `critter_evil_cow.glb`,
`{ yaw: 'fx', yawRate: 4, stride: 4 }`. Nobody stands on the wall: the 2D draws no defenders, the shots just leave
the parapet, so none are drawn here either.

Static dressing (all through `api.put`): `city_house_1..3` in twelve rows from y 9 to −195 (seeded by `m.key % 997`,
scale 0.95..1.2, a few turned a quarter), `city_spire` every 150..240 px from x 90 as `paintRoofs`, `city_keep` at
(899, −36) × 1.15 (see Review), `bridge_pile_1/2` at the five 2D spots round x 300, `drawbridge_landing` (861, 77), `chain_post`
(847, 72) and (874, 72), `flowers_1..3` in the fringe, `bush_1..3` / `oak_1..3` on the verge (y 190..203, none in
front of the boss's way in at x 70) and in the baulks every 214 px, `field_wheat_row`, `hay_1..3`, `scarecrow`,
`pine_1..3` woods at y 280+.

## How to stage (page on localhost)

```js
const B = __bh3, P = await import('/the-endgame-is-me/js/props.js');
await B.jump(5); B.freeze(true); const g = B.g, b = g.boss; g.entering = null; g.lull = true;
b.x = 861; b.y = 104; B.step(60);                              // landmarks: start 70, old bridge 300, mason's yard 600,
                                                               // gate 861, plots 160 / 520 / 1100, the join 1270
const sec = i => g.map.wall.find(s => s.i === i);              // 1..36; 25 = gate, 24 / 26 = banner towers, 9 = postern
const p = sec(23).prop; p.hp = p.lastHp = p.maxhp * 0.4;       // damage stage (0.7 → 1, 0.4 → 2, 0.2 → 3)
b.y = 60; p.hp = 0; P.knockDown(g, p, 0); B.step(8);           // breach: step 8 = mid-fall, 60 = settled
b.x = p.x; b.y = 47; B.step(40);                               // walk-off through it
P.ignite(g, prop); P.knockDown(g, prop, 0);                    // fire / ruin (cottage, barn, cart, stall) / sink (house, watch)
P.fillWater(g, x, 69, 2);                                      // filled moat cells
rubble.state = 'carried'; b.carry = rubble;                    // rubble in the mouth
b.y = 100; B.step(240);                                        // arrows (within 96 px of the wall walk)
b.y = 142; B.step(700);                                        // a ballista bolt (every 11 s), then b.pinned
const cow = P.addCritter(g, 'evil_cow', 640, 118, { fx: -1 }); g.lvlCow = cow; g.map.cowGone = true;   // her, alive
g.scene = { kind: 'cow', t: 0, x: 640, y: 118, seed: 1 }; B.step(n);   // the scene: look at t 0.9, 1.8, 2.7, 3.3 (ends 6.2: next level)
B.R.debugCam = { x: 861, y: 60, dist: 150, pitch: 0.5, h: 14 }; B.shot();   // a close look; null to give it back
__w3d.debug();                                                 // batches, calls, tris of world3d this frame
```

## Verified (2026-12-07, headless Chrome on SwiftShader, 1280 × 720, pictures looked at)

Start, old bridge (postern above it, piles, lane), mason's yard, gate (landing, chain posts, banners, keep behind),
plots, the join at x 1270 (two laps drawn, no gap); damage stages 1..3 on curtain, tower, gate; breaches of gate,
curtains and a banner tower with stubs and the street behind; fires, ruins, sinking houses, grey hurt tint; filled
cells, reeds, lily pads, carried timber; arrows, a bolt, the pin; the cow alive and her scene at five times; the
walk-off. 2D reference shots of the same landmarks for the look (different seed: the layout comes off `g`, so it is
the same by construction). `tools/check.mjs --level 5 --frames 1500`: exit 0, no errors, nothing never drawn.

Cost, busiest views seen (5-man fighting at the gate, shots flying): **174..200 draw calls, 0.43..0.47 M
triangles** for the whole frame (world3d's batches: 65..100 calls, 60..140 k triangles). Level build 10 ms warm
(ground 3.6, decorate 0.8, grass 5.3); the first build of a session measured up to 0.29 s on a loaded machine.

## Engine edits

None. The module needs world3d's `worldSync` hook (`if (F.L3?.worldSync) part('level', …)` in `W3.sync`, added by
another level agent): `api.put` only counts between world3d's `begin()` and `end()`, so `under()` / `over()` cannot
use it, whatever `docs/engine-world.md` §5 says.

## Needs from others

- **world agent**: keep `worldSync(g, api, dt, t)`; document it. `window_lit` is baked into vertex colour (60%), so
  the city's and the houses' lamp-lit windows do not glow.
- **boss agent**: the cow scene needs `b.scale` (1 → 0 from 3.6 s) and the spin honoured (not checked here).
- **fx agent**: Ice Floor is not folded up the wall face (`level.iceWall`); the streams of the cow scene start at
  height 27.4, which is where this module hangs her.

## Known gaps

- The wall is straight: the 2D's turning-drum projection (wall and roofs curving away to both sides) is not
  imitated. The hitboxes are straight, so this is the honest shape.
- The page is letterboxed to 16:9, where the camera sees ground from y −76 to 207: city rows north of about −115 and
  everything south of the verge (fields, woods) are only there for other framings and are culled.
- Buildings have no crack decals, only the grey tint. Houses and watchtowers sink rather than crumble.
- The moat is flat (the engine's ground is one plane): water sheet, bed painted under it, no sunk banks.
- Before the first lap is done the 2D camera stops at x 0; here the ring is always drawn, so the far end of the
  lap shows west of the start.
- Reeds and lily pads are instanced rigidly (a per-instance sway of the whole clump, no shader bend).
- Hero spawn points come from the 2D window: heroes can be seen walking in at the picture's sides (survey, risk 14).

## Review (2026-12-07, second pass by a fresh agent)

Method: 2D and 3D on the same seed (`Math.random` replaced by a fixed mulberry32 before `newRun`, so `g.map.key` and
every prop are identical: key 609059267, 114 props), boss put at the same spots, pictures of both looked at side by
side: start (70), old bridge (300), 450, mason's yard (600), gate (861), 1000, plot (1100), the join (1270), and a
second lap (1584). Events staged in both: damage stages on curtain, tower, gate; breaches (two adjacent curtains, the
gate, both banner towers, the tower over the join, section 27); the walk-off; fire, ruin, sinking house and
watchtower, scorches; a causeway of filled cells, a carried block; arrows, the bolt, the pin; the cow alive and her
scene at six times; a 40-man raid plus a 5-man at the gate. Scripts and pictures: scratch `lv-wall/rev/` (`pre.js` +
`a.js` … `i.js`, run with `../stage.mjs`, `--2d` for the 2D page).

### Found and fixed (all in `js/levels3d/wall.js`)

1. **The walk-off was hidden.** The boss goes north through the breach exactly where the HUD draws `INTO THE CITY`,
   and his last second (to y −51) took him inside the keep. Now `camera()` follows him north while `g.walkoff` is set
   (`cam.z -= clamp(68 − b.y, 0, 110)`, eased; `g.cam` untouched, nobody aims then), so he stays below the banner and
   is seen walking up the street. For that street: houses and spires of the first **five** rows (was three, spires
   never) go down with a breach, in a lane at least 40 px wide; the city has twelve rows (was nine) so the higher
   view is full of roofs.
2. **The keep stood in the gate's lane.** It is now at (899, −36): just east of the gate's axis, still the tallest
   thing behind the gatehouse. It goes down only when section 26 or 27 (right in front of it) is breached.
3. **Fires barely showed.** world3d stands most tongues inside the building, where the roof hides them (one or two
   small flames on a barn whose 2D roof is alight). `worldSync` adds tongues on the ridge and the south slope of
   burning cottages, barns, stalls and carts (`FIRE` table, `api.flame`), 2 to 9 a building.
4. **A stall shut inside a house.** The two fixed stalls by the gate lane are placed after the random buildings;
   with this seed a house stands on one (2D sorts the stall in front). `props.wl_stall / wl_cart.draw` shows such a
   stall against the building's south wall while both stand (it cannot be trampled there anyway: the house is solid).
5. **Heroes lost behind houses.** `fadeFor` on cottage, house, barn and watchtower: a building with a living hero in
   the strip its roof hides dither-fades to 0.42 (the city level's rule).

### Checked and found right

Layout (every building, stall, cart, rubble lump, path, plot, lane and filled cell matches 2D on the same seed);
stages 1..3 and the hole; breach rubble, stubs (none between two adjacent breaches), the 0.5 s fall; wrap at the join
and on lap two; grid-true causeway; carried rubble; shots leave the parapet; the pin; the cow's rise, shiver, split
and fade over fx's pit, and the boss does shrink into it (`b.scale` honoured; the spin was not judged from stills); no placeholder boxes, no console
errors or warnings from this level. `check.mjs --level 5 --frames 6000`: exit 0, nothing never drawn.

Cost: empty street 128..151 draw calls / 0.19..0.35 M triangles; **busiest view (40-man + 5-man at the gate, shots
flying): 362 calls, 0.82 M triangles**, of which world3d's batches (the whole level) are 88 calls / 0.21 M; the rest
is 50 heroes.

### Still open

- The wall reads lower than in 2D (about 16% of the picture's height against 24%): heights are tied to the shot
  heights, and the camera looks down at 52°. Not changed.
- HUD banners (`THE WALL IS DOWN`, raid announcements) lie over the wall for 4 s, as in 2D; the breach itself is
  under the text while it shows.
- The city behind is sunlit and colourful where the 2D skyline is a dark silhouette: a look choice, kept.
- Smoke from fires is thin next to the 2D's clouds (`g.smoke` is world3d's). Scorches are soft round blots, not the
  2D's footprint-shaped speckle.
- The builder's gaps stand: straight wall, grey hurt tint instead of cracks, windows do not glow, flat moat, no Ice
  Floor fold on the wall face, the ring drawn before the first lap is done.
- The boss looks smaller against the houses than the 2D sprite does (boss agent's scale; houses are 17..21 tall here
  against 2D's 11..14).

### Needs from others (added)

- **world agent**: flames inside a building's volume are wasted (see 3); standing them on the model's top would fix
  every level. Thicker `g.smoke` clouds.
- **shell / hud**: nothing needed; noted only that the level banner sits over the north 40 px of the map in the 3D
  framing.

### Engine edits

None.

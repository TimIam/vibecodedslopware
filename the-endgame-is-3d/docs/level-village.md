# Level 4, THE VILLAGES: `js/levels3d/village.js`

Owner file: `js/levels3d/village.js` (replaces the stub). Nothing else was edited. Rules reference:
`docs/survey/level-village.md`; models: `assets/README-village.md`.

The level is the 2D one seen in 3D: every prop and critter is drawn by `world3d.js` from `g.props` / `g.critters`
at its rules position, so the layout is the rules' own. The module adds what the rules do not hold: the ground, the
dressing beyond the playfield, the chimney smoke, and per-seed looks for the three critters.

## What the module does

| hook | what |
|---|---|
| `assets` | `env_village, env_farms` (cabbage, fence, hay, field rows, scarecrow), `env_forest` (4th tree looks, fallen and burnt trees, far trees), `critter_villager, critter_cart, critter_chicken`. `env.glb` and `horse.glb` load at boot |
| `chunk` | 512 (the map is one row of chunks; two are in view) |
| `palette` | a warm hazy afternoon: sky, fog, hemi, sun `#ffecc4`, `beyond` `#3f6638`; dust / foot / clod / crack / leaves for fx3d |
| `ground` | one shader, no baked mask: meadow (`MEADOW_GLSL` with a hay-meadow palette), the five worn greens (`m.squares` centres, 105 x 62), the main road (13 wide on `roadY(x)`) and the five lanes (11 wide on `lane(cx, y)`) with two wheel ruts, a pale crown, pebbles, a ragged verge and rounded crossroads corners, the cobbled squares (`m.squares`: a stone-grey sett pattern under the cobble models, breaking into dirt at the rim), the dug gardens (`m.gardens`, up to 12), wildflower drifts off the roads, the field strips north of the map, and the **yard texture** |
| yard texture | `ctx.state.yard`, RGBA 930 x 90 (2 px cells), empty at build. `under()` paints it the first time it sees the game (`paintYards`): R = bare earth (an apron at each cottage / inn door, at the stalls and round the well, and a footpath from each door to the main road or the lane, only where the straight walk is clear of other houses and gardens), G = soft shade at the foot of the walls. Disposed in `dispose()` |
| `decorate` | `cobbles_1/2` on the staggered grid of the README inside each square; a `garden_bed` per `m.gardens` rect; flower clumps in drifts on the open meadow; **north**: 16 field strips 124 wide (wheat rows, hay meadow, cabbage rows with a scarecrow and a rail fence, a copse) between hedges, a broken hedge along the edge, four rows of far trees to y = -140; **south**: a low broken hedge, rail fence and flowers at y 188, small far trees from y 214; **ends**: trees and bushes either side of the road, which runs on. Lanes are kept clear |
| `grass` | `scatterGrass` at rate 0.02: none on roads, cobbles, gardens, crop strips and under the woods, thin on the greens |
| `props` | see the table |
| `critters`, `corpses` | see below |
| `under` | paints the yards once per game |
| `over` | roof fire on burning houses (`roofFire`, see Review); chimney smoke: 5 (cottage) or 7 (inn) pale puffs on `fx.layers.NORM` from the chimney tops of the README, leaning with `g.map.wind`, while `state === 'up' && !burning` (none for the fourth cottage look) |

`roadY`, `VILLAGES`, `lane` are copied verbatim from the 2D `village.js` (private there, not on `g.map`): keep them in
step if the 2D file ever changes.

## Mapping: props

All by the engine's name resolution; the module only pins yaw 0 and `fall: 'squash'` for the buildings and scales
the bushes (the 2D bush is a 7 px disc).

| rules kind | up | down | burnt out | notes |
|---|---|---|---|---|
| `cottage` | `cottage_<seed % 4 + 1>` | `cottage_<v>__down` | gone + scorch | dither-fades in front of the boss / aim, and for whoever its roof hides (`fadeFor`, see Review); so does the inn |
| `inn` | `inn_<seed % 4 + 1>` (2 looks) | `inn_<v>__down` (4 plans) | gone + scorch | |
| `well` | `well` | `well__down` | gone + scorch | |
| `stall` | `stall_<seed % 3 + 1>` | `stall_<v>__down` | gone + scorch | |
| `barrel`, `crate` | same name | `__down`, seeded yaw | gone + scorch | |
| `cabbage` | `cabbage_1..4` | `cabbage_n__down` | | farms |
| `fence` | `fence_1..2`, turned when `p.w < p.h` | `fence_n__down` | | farms |
| `hay` | `hay_1..3` | `hay_n__down` | | farms |
| `oak`, `pine` | `oak_1..4`, `pine_1..4` | `__down` along `fallA` | `__burnt` stump | env + env_forest |
| `bush` | `bush_1..4` at scale 1.75-2.25 | `bush_n__down` | `bush__burnt` | |

Hit flash, charring, flames, smoke, scorch decals: engine. No grey boxes remain (checked: `__w3d.debug().batches`
lists only model names).

## Mapping: critters and corpses

The skinned critters arrive merged into one mesh (`mergeSkinnedParts`), so roles cannot be hidden or tinted by
material. `variantGeo()` makes, per look, a geometry that shares the vertex buffers, leaves the hidden roles'
triangles out of the index and rewrites the baked colour of the tinted roles (from `geometry.userData.roleRanges`).
Each of the three kinds has `sync` (it draws its own view through `api.view / fromModel / animate / tintView`, pool
kinds `vlg:<kind>` and `vlg:<kind>:dead`).

| kind | model | look | clips |
|---|---|---|---|
| `villager` | `critter_villager`, scale 1.15 | tunic `seed % 6`, hair `seed % 5`, hat if `seed % 4 === 0`, basket (`seed` odd) or hoe if `seed % 3 === 0` and not running | `run` (arms up) when `c.scared > 0` or the boss is within 40 px (the 2D rule), `walk`, `idle`; walk and run pinned to `c.walk` |
| `cart` | `critter_cart` | one load by `seed % 3` (sacks, hay, barrels) | `idle`; `walk`; `run` at `pace / 23.6` when bolting. Yaw follows `c.face` slowly (rate 2.4) so the flee weave does not shake it |
| `horse` | `horse.glb`, scale 1.08, tack hidden (`cloth_trim, leather, brass`) | grey when `seed % 3 === 0` | `idle`; `walk` (made in the module, see Review) for the wander; `gallop` at `pace / 18` when bolting |
| `chicken` | engine default (`chicken_rigid`) at scale 1.35 | | |
| corpse `villager` | `death` clip held, squish / charred / fade as the engine does | **wears what it wore alive** (2D hashes the tunic from x) | |
| corpse `horse` | `horse.glb` `death` held | **a grey stays grey** (2D: always brown) | |
| corpse `cart` | `cart_wreck` at once, no horse (as 2D) | | |

A body's seed is found from the dead critter that lay nearest (`seedOfBody`; the module notes every living villager,
cart and horse it is asked to draw).

## How to stage things (in the page, localhost)

```js
const B = __bh3, P = await import('/the-endgame-is-me/js/props.js'), T = (await B.world()).TEST;
B.newRun(); B.freeze(true); await B.jump(4); const g = B.g;
// same map in 2D and 3D: set g.rng to the same seeded function in both pages before the jump
const at = (x, y) => { g.boss.x = x; g.boss.y = y; g.cam.x = Math.max(0, Math.min(g.map.w - 320, x - 160)); B.step(2); };
at(36, 100);            // start.   Villages: at(230,103) at(615,88) at(1000,104) at(1385,90) at(1720,92); end: at(1820,92)
for (const p of g.props) if (Math.abs(p.x - 615) < 110 && p.state === 'up') P.knockDown(g, p, 0.6);   // ruins
for (const p of g.props) if (Math.abs(p.x - 1000) < 110) P.ignite(g, p);  B.step(90);                 // fire; B.step(700): scorches
const c = g.critters.find(c => c.kind === 'cart'); P.hurtCritter(g, c, 999, 'melee'); B.step(3);      // wreck ('fire': charred)
B.step(60, { ax: 1, ay: 0 });                            // walk at a village: villagers panic, carts and horses bolt
T.spawnRaid(g, 40, true);                                // the big one
B.R.debugCam = { x: 232, y: 100, dist: 80, pitch: 0.7, h: 2, yaw: 0 };                               // a close look
```

## Verified (2026-12-07, headless Chrome on SwiftShader, 1280 x 720; pictures looked at)

- 2D against 3D with the same seeded map (seeds 12345 and 777) at the start, village 1 and the east end: the same
  houses, inns, stalls, wells, gardens, carts and horses in the same places; variants agree (stall colours, inn roof).
- Every kind up, knocked down, burning, ruins burning, burnt out to scorches; close-ups of the square, the inn and
  its ruin, a cottage ruin, cart, grey horse, villagers (tunics, hair, hat, basket), panic run, cart wreck, horse
  and villager bodies (plain, squashed, charred), bolting carts.
- The inn dither-fades with the boss behind it.
- `tools/check.mjs --level 4 --frames 1500`: exit 0, no errors, warnings or mismatches. `scenes.mjs --only level4`:
  no errors.
- Cost: an idle village 233 draw calls / 0.81 M triangles at `q=high` (static scenery: 86 calls, about 0.6 M, of
  which grass about 0.3 M); a 40-man raid in a burning village 406 calls / 1.29 M (the 48 heroes are about 3 calls
  each). Build: `ground + decorate + grass` about 8-12 ms.

## Engine edits

None.

## Needs from others

- **riders / horse.glb**: a `walk` clip. Until then the loose horse's wander uses the walk made in `horseWalkClip()` (Review); a real clip named `walk` takes over by itself.
- **core / shell**: `check.mjs` reports the warning "levels3d/village.js placed models that are not loaded" (the same for city.js): a level is built once before its files have landed (the title's attract games) and rebuilt after. Harmless, but it is a build wasted.
- **world3d**: a way to hide / tint roles of merged critters would replace `variantGeo` here (the same need exists
  for any critter with optional parts). `api` in a spec's `sync` has no `count()`: nothing is counted for the
  villager, cart and horse views beyond the engine's own `critter` tick.
- **core**: `decorate` and `grass` do not know the game, so nothing static can be placed against a house; the yard
  texture is the workaround. A `ctx.g` at build time would allow woodpiles, washing lines and the like.

## Known gaps

- Lit inn and cottage windows do not glow at dusk (the level is flat daylight, as in 2D) and stay lit while the
  building chars (baked props mix emissive into the colour).
- Grass tufts are scattered without knowing the houses: a few stand inside walls (hidden) and may poke through a
  ruin's floor (they are thinned on the greens).
- A footpath is only drawn when the straight walk is free, so some houses have only their door apron.
- Carts and horses turn smoothly rather than snapping left / right as in 2D; a cart that has never moved faces
  `fx`.
- The villager's corpse tunic and the grey horse's carcass differ from 2D on purpose (see the table).
- The 40-man view is over the 300-call aim because of the heroes, not the level.

## Review (2026-12-08, second pair of eyes)

Method: the same seeded map (seed 12345) in the 2D page and the 3D page side by side at eleven places (the start,
the five villages, the four stretches between them, the east end), then every event staged in both: walking into a
village (panic, bolting carts), the boss behind an inn and behind a cottage, a village knocked flat, a village on
fire (1 s, 4 s, 7 s, burnt out), ruins on fire, every critter killed by melee and by fire, the 25-man and the 40-man.
Close-ups of the villagers, a cart, a loose horse standing and wandering, a hen, the well, the stalls, the bodies,
the inn's ruin. All pictures looked at. Scripts and contact sheets: `<scratch>/lv-village/rev/` (`run.mjs` scenes
`a.js … g.js`, `sheet.mjs` lays 2D and 3D shots side by side).

### Found: fine as built

Layout (houses, inns, stalls, wells, gardens, hay, barrels, carts, horses: same places, same variants), ground
(road, lanes, squares, greens, gardens), dressing beyond the edges on all four sides, no placeholder boxes, ruins
of every kind, scorches, bodies (plain, squashed, charred), the cart wreck, villager looks and the panic run,
bolting carts, the engine's fade for the boss. No page errors or warnings in any run.

### Found and fixed (all in `js/levels3d/village.js`)

| what was wrong | fix |
|---|---|
| **A burning village read as a few sparks.** The engine stands its flame tongues inside a prop's footprint, which for a house is indoors: most were behind the walls and under the roof. In 2D a burning cottage is covered in flecks; this is the level's verb (TORCH THE INNS) | `roofFire()` in `over()`: tongues on the roof itself (south slope and ridge of the hipped roof, from the README's sizes) for standing, burning `cottage`, `inn`, `stall`, `well`: few at first, more as the fire takes hold, dying with the engine's own curve; one soft glow each. Through `ctx.world.flame`, so they are in the same instanced layer (no extra draw calls) |
| **Heroes behind a house could not be seen.** The engine fades a house only for the boss and the aim point; a 5-man standing north of a cottage was hidden by its roof (survey risk 4) | `props.cottage / inn .fadeFor` → `roofHides()`: a living hero or add in the strip the roof hides (8 px north of a cottage, 11 of an inn) fades the house to 42% |
| **The horse tied up behind an inn was invisible** when the inn is on the north side of the road (2 of 5 inns with seed 12345): in 2D it shows over the roof line; in 3D the roof covers it, so a 250-point target could not be seen | the same `roofHides()`: a living horse, cart or villager in that strip fades the house to 55%, but only while the boss is within 120 px in x (an inn standing half see-through all level long looked broken) |
| **The loose horse floated.** Its wander (5 px/s) was the gallop at 0.3 speed: legs tucked, drifting | `horseWalkClip()` makes a four-beat walk from the rig's rest pose (legs swing about the model's sideways axis, lower legs fold on the way forward, neck nods) and `horseRec()` gives the loose horses a **copy** of the riders' record with that clip added; `models.horse` itself is untouched, and nothing is made if `horse.glb` ever ships a `walk` |
| **Hens were lost in the meadow** (about 8 screen px against 15 in 2D, where they are white on dark grass) | `critters.chicken = { scale: 1.35 }` |

### Still open

- Lit windows stay lit while a house chars (baked props mix emissive into the colour; an engine matter).
- Grass tufts are placed without knowing the houses; none was seen through a ruin in the shots, but it can happen.
- Scorches are the engine's soft black blobs, heavier than the 2D stamps; `bush__burnt` at this level's bush scale
  looks like a dark boulder for the last seconds of its fire.
- The level title and the raid banner are drawn over the top third of the field (hud.js, shell).
- The dither fade also fires for the aim point behind a house (engine default, left on: it helps aiming at what is
  behind).
- The made walk is plain (no body bob, no head carriage); a real clip from the riders' file would replace it by
  itself.
- Trees do not fade for heroes behind them (only for the boss): thin, brief, left alone.

### After the fixes

- `tools/check.mjs --level 4 --frames 6000`: exit 0, no page errors, no mismatches, nothing never drawn (one
  warning, not the level's: see Needs from others). `scenes.mjs --only level4`: no errors. `?q=low`: no errors.
- Busiest view measured (a 40-man raid in a burning village, 1280 x 720): 403 draw calls / 1.27 M triangles at
  `q=high` (1.05 M at `q=low`); the same village idle: 224 / 0.89 M. world3d's share is 52 calls / 91 k; the 40
  heroes and their pets are the 180 calls over the idle figure. The roof fire adds no calls.

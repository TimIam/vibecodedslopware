# Survey: Level 2 "The Low Wood" (forest.js) and the secret level "The Udderly Secret Level" (fen.js)

Sources (all under `the-endgame-is-me/js/`): `levels/forest.js` (133 lines), `levels/fen.js` (530), `props.js`,
`world.js`, `render.js`, `levels/farms.js` (cow sprite), `levels/wall.js` (the way in), `smoke.js`. Line numbers are as
of branch `endgame-3d` on 2026-12-07. World units are 2D px; the 3D port uses 1 px = 1 three unit, world x → X,
world y → Z (SPEC.md).

Shared facts both levels rely on:

- `loadLevel` (world.js:344) calls `L.build(g, g.rng, P)` and merges the result into `g.map` with
  `{ n, level: L, mode, name, theme: { id, name } }`; `m.arena = { x0: 5, y0: 16, x1: m.w - 5, y1: m.h - 20 }`.
- Props: `addProp` (props.js:32) gives `{ id, kind, x, y, r, w, h, hp, maxhp, state, burning, burnT, paid, seed, fallA,
  hitT, vx, vy, broken }`. States: `'up'`, `'down'`, `'gone'` (plus `'carried'`, not used here). `hitT` is 0.12 s after a
  hit. `p.ash = true` when burnt away.
- Critters: `addCritter` (props.js:305) gives `{ id, kind, x, y, hx, hy, hp, r, dead, gone, walk, fx (±1), moving, tx, ty,
  scared, hitT, seed }`. Dead critters are filtered out of `g.critters` the same step (props.js:385).
- 2D draw order (render.js:88-160): ground → ash stamps → water → `art.under` → ice → ground fires → telegraphs →
  corpses → rings → y-sorted list (units, adds, props, loot, critters, fireballs, boss) → `art.over` → beams, bolts →
  `drawScene` → slash → particles → smoke → steam → ghosts → texts/barks → HUD. Props in state `'down'` sort at
  `p.y - 40` (always under everybody); standing props sort at their foot `p.y`.
- Particle colours (`PAL`, art.js:3-17): `needle #2e5a3a`, `leaf #4e7a32`, `splinter #c8a070`, `dust #b4a27c`,
  `splash #9fd0e8`, `blood #a3201a`, flame `fire3 #fff07a → fire2 #ffa22b → fire1 #d64a18` by age, `fire0 #7a1a0e`.
  A particle is one pixel; `dust` and `heal` fade with age (render.js:1340).
- Rings (`g.rings`, render.js:920): `{ x, y, r, max, t, col }`, life 0.45 s, radius eases out from `r` to `max`.
  `col: 'dust'` = two rings `#b4a27c` (alpha 0.9→0) and `PAL.dirt3` at 0.8 radius; any other `col` (here `'roar'`) = two
  cream `#f4ecd2` rings (0.8 and 0.45 alpha, the inner at 0.7 radius).
- Ash (`g.ashes`: `{ x, y, r, w, h, seed }`, render.js:289): a disc of radius `r` stamped once into the ground layer,
  75% filled, pixels `#2a241e` / `#1c1814`, 8% `#5a5248`. render3d.js already loops `g.ashes` (line 1855).
- Flames on a burning prop (render.js:325): `n = min(16, 3 + floor(w/2))` 1×1 or 1×2 px licks, redrawn at 12 fps, across
  a width `w = p.r*2 + 4`, top at `p.y - 9` when standing and `p.y - 2` when down, colours fire1/2/3. Smoke comes from
  smoke.js (every burning prop puffs; fresh ash smoulders 4-8 s) and drifts with `g.map.wind` (`{ ang, spd 6-15, x, y }`,
  never downward).

---

# PART A. Level 2: THE LOW WOOD (`forest.js`)

## A1. Identity

| field | value |
|---|---|
| `n` / `id` | 2 / `'forest'` |
| `name` / `sub` | `THE LOW WOOD` / `WRECK THE TREES. VENGEANCE FILLS, CHAOS RISES.` |
| `mode` | `'chaos'` |
| map | `w: 1440, h: 180`, `scroll: 'x'` (camera x = `clamp(boss.x - 160, 0, 1120)`, y fixed 0) |
| start | `{ x: 46, y: 98, face: 0 }` (boss placed there directly, no walk-in, no drop) |
| arena | x 5..1435, y 16..160 |
| heroes | yes: dungeon parties and riders all level; 25-man when Chaos ≥ 50%; 40-man (final) at 100% (world.js:1526-1535) |
| ends | Chaos reaches 100% → `g.dir.final = true`, 40-man spawns → wiped (or escaped) → `mapCleared` → banner `LEVEL CLEARED` → Hoard opens after 4.5 s once no hero is on screen, 9 s at most (world.js:449-456) |
| HUD line | no `hud()` of its own. Default (render.js:1557): `LV 2  CHAOS nn%  RAID AT 50` → `…BIG ONE AT 100` → `BEAT THE 40-MAN` (red) → `LEVEL CLEARED`; line 2 is `VENGEANCE X1.00`; plus the Chaos meter (42×4 px ink bar, orange fill `Math.round(40*min(1,g.chaos))`, red at 100%, cream tick at half) |
| art flags | `canopy: false`, `theme: { leash: false }`, no `decorate`, `under`, `over`, `update`, critters or adds |

`m.chaosNeed = max(1, 0.55 × Σ value.chaos)`. Measured for seeds 1-3: ≈ 125-126, so 100% needs a bit over half the
wood wrecked.

## A2. Map build (`build`, forest.js:25-34)

All positions are random from `g.rng`; only the counts, bounds and the start glade are fixed.

1. Glades (no trees inside): `glade[0] = { x: 46, y: 98, r: 40 }` (the start, fixed), then 8 random
   `{ x: 160 + rng*1240, y: 40 + rng*110, r: 18 + rng*14 }`. Glades are not stored on `g.map`; they only show as gaps.
2. Trees: `scatter(rng, 188, 12, 22, 1428, 158, gap 13, glade)` (rejection sampling, up to 188×30 tries, min spacing
   13 px, none within a glade radius). Each tree is `'pine'` with probability 0.6, else `'oak'`.
   Measured: always 188 trees (seed 1: 122 pine / 66 oak; seed 2: 112 / 76; seed 3: 110 / 78).
3. Bushes: `scatter(rng, 105, same box, gap 7, avoid = start glade + every tree with r 6)` → 105 bushes. Bushes do go into
   the 8 random glades.
4. Returns `{ w: 1440, h: 180, scroll: 'x', start }`. Nothing else is stored on `g.map` or `g.lvl`; no water, no roads in
   the sim.

To rebuild in 3D: iterate `g.props` after load. Everything needed is `p.kind`, `p.x`, `p.y`, `p.seed` (variant =
`p.seed % 4` for standing sprites, `% 2` for fallen). Total ≈ 293 props, so instance them.

`scatter` is exported and reused by wall.js; `canopy`, `drawTree`, `drawFallen`, `kinds` are exported (other levels
draw their trees with `drawTree(ctx, p, g, h, kind)`).

## A3. Prop kinds (forest.js:6-11, defaults props.js:11-14)

All three share `TREE = { flammable: true, burnTime: 7, spread: 0.25 }`, `hp: 1`, `solid: false`, `push: false`,
`breaks: true`, no rubble.

| kind | `r` | `slow` / `slowR` | `burnTime` | `leaves` (particle) | value pts / venge / chaos |
|---|---|---|---|---|---|
| `pine` | 3 | 0.45 / 9 | 7 | `'needle'` | 120 / 0.12 / 1 |
| `oak` | 4 | 0.45 / 10 | 8 | `'leaf'` | 150 / 0.14 / 1.2 |
| `bush` | 2 | 0.25 / 5 | 3 | `'leaf'` | 30 / 0.04 / 0.25 |

Rules the renderer must reflect:

- **Standing (`state 'up'`)**. Not solid: the boss walks through, and `bossTouch` (props.js:197) knocks down any standing
  prop it overlaps (`touches(p, b.x, b.y, b.r - 1)`) while moving, with `fallA = atan2(my, mx) ± 0.4 rad`. Any hit
  (swipe, stomp, charge, fireball) kills it (hp 1): `fallA` = direction from the hit centre to the tree.
  Heroes within `slowR` of a standing tree move at `1 - slow` (0.55 near trees, 0.75 near bushes, world.js:1957).
- **Knocked down (`state 'down'`, `broken: true`, `hp 0`)**: stays lying along `fallA`, still flammable. On the knock: 7
  particles of the `leaves` kind, speed 15-50 px/s, life 0.5 s, from `(p.x, p.y - 2)`; sound `crunch`; a floating `+pts`.
- **Burning (`p.burning`, `p.burnT` 0 → `burnTime`)**, standing or fallen: darkens (below), flames, smoke, spreads
  (each step chance `spread*dt*4` to try neighbours within `p.r*2 + 10` px, each 25%), hurts heroes within 4 px (20/s).
- **Burnt out**: `state 'gone'`, `p.ash = true`, an entry pushed to `g.ashes` with `r = p.r + 2` (pine 5, oak 6, bush 4).
- **`hitT > 0`** (0.12 s): only reachable for a standing tree in theory, since hp 1 falls on the first hit; the flash
  exists in the art (white tint, alpha 0.6) but will rarely if ever show. Low priority.

2D art, standing (`drawTree`, forest.js:82-103). Top-down canopies, no visible height except a 3 px trunk stub:

- Variant `v = p.seed % 4` (4 lump patterns per kind). Canopy radius `big`: pine 6, oak 7, bush 3.4. Sprite `S×S` with
  `S = ceil(big*2 + 6)`: pine 18, oak 20, bush 13.
- `canopy()`: a lumpy disc (radius jitter ±17.5% of R, `lumps` angular steps), 4 tones lit from the top left, ink edge
  `#0e140c`, per-pixel dither.
  - pine: two stacked discs (outer R 6 with `PINE`, inner R 3.72 offset (-0.5, -0.5) with the palette shifted one step
    lighter plus `#4a7e52`), and one pale tip pixel `#6a9a62` at the centre. Reads as a cone seen from above.
  - oak: one disc R 7, `OAK`, 6 lumps. bush: one disc R 3.4, `BUSH`, 5 lumps.
  - `PINE = #12261a, #1b3a26, #265034, #356842`; `OAK = #1e3216, #2c4a1e, #3e6428, #56803a`;
    `BUSH = #24361a, #34501f, #466a2a, #5e8a38`.
- Shadow: a rect `#05080a` alpha 0.35, `(big*2 - 1)` wide × 3 tall at the foot. Trunk: 1×3 px `#3a2618` at
  `(x, y-3)` (not for bushes). Sprite drawn with its bottom about 3 px below the foot, i.e. the canopy is centred roughly
  `S/2 - 3` px above `p.y` (pine ≈ 6 px, oak ≈ 7, bush ≈ 2.5).
- Burning: the sprite tinted `#1a120c` over itself at alpha `min(0.85, burnT / burnTime * 0.9)` (goes to near-black char).

2D art, fallen (`drawFallen`, forest.js:107-124):

- Direction snapped to 8 ways: `a8 = round(fallA / TAU * 8) % 8`. Variant `p.seed % 2`.
- Trunk (pine, oak): `L = 11` px long from the stump at `(p.x, p.y)` along the fall direction, 1 px wide and 2 px thick,
  `#5a3a22` with every third pixel `#6e4a2a`, ink outline `#0e140c`. Bush: no trunk, `L = 3`.
- Crown: one `canopy` disc of radius `0.85 × big'` (`big'`: pine 5, oak 6, bush 3 → 4.25 / 5.1 / 2.55) centred at
  `L + 0.4*big'` along the trunk (pine 13 px from the stump, oak 13.4, bush 4.2), same palettes.
- Splinters at the stump: two pixels `#d8c39a`.
- Burning: same `#1a120c` darkening.

## A4. Critters

None. (No animals in the wood.)

## A5. Adds / special units

None of its own. Heroes, raids and riders are the standard ones already in the 3D demo.

## A6. `update` / scripted events

No `update`, no cutscenes, no timers. Everything is the generic chaos-mode flow: Vengeance (`g.mult`) rises with each
wrecked prop and drains after 4 s without wrecking (world.js:593-596); floating `CHAOS 50%` / `CHAOS 100%` gold texts
over the boss (world.js:473-474).

## A7. Art: ground, theme, lighting

- `makeGround` fills `PAL.grass1` then `ground()` (forest.js:40-62) paints every pixel of 1440×180:
  - Forest floor, 4 dark greens by noise (two octaves `vnoise(x/26, y/26)*0.55 + vnoise(x/8+30, y/8)*0.3` + hash + a
    checker dither): `#22301b` (darkest), `#2a3a20`, `#334526`, `#3e5230`.
  - **Two deer trails** (pure paint, no rule effect), k = 0, 1: centre line
    `cy(x) = 60 + k*60 + sin(x/70 + k*2.1)*18 + sin(x/23)*4`, 5 px wide, broken up (75% coverage at the centre, 45% at
    ±2), colours `#4a3d29` / `#5a4a32`. They run the whole 1440 px; the start (46, 98) sits between them.
  - Leaf litter and moss: `m.w * 3` = 4320 single pixels at hashed positions, 20% moss `#4e6a2e`, the rest litter
    `#5a4a2a`, `#6e5a32`, `#4a3a22`, `#7a6a3a`.
- No `decorate`, `under`, `over`. `canopy: false` (no overhead foreground layer). `theme.leash: false` (no leash ring).
- No weather or darkness. Mood is a dim, closed wood: the ground is much darker than Level 1's meadow.
- Wind: `g.map.wind` (smoke.js `pickWind`) only moves smoke.

## A8. 3D asset list (forest)

| # | asset | type | size (world px) | variants | states / animation |
|---|---|---|---|---|---|
| F1 | `pine` standing | destructible prop | canopy ⌀ 12 (2D); suggest 22-30 tall, ⌀ 11-13 so its footprint matches `r 3` + crown 6 | 4 by `seed % 4` (env.glb has `pine_1..3`; add one or reuse with yaw/scale from seed) | up; burning (char tint 0→0.85 over 7 s + flames + smoke). Optional sway. No clips needed |
| F2 | `oak` standing | destructible prop | canopy ⌀ 14; suggest 18-24 tall, crown ⌀ 14 | 4 (`oak_1..3` exist) | same, burn 8 s |
| F3 | `bush` | destructible prop | ⌀ 7; ~4-5 tall | 4 (`bush_1..3` exist) | same, burn 3 s |
| F4 | fallen pine | prop state | trunk 11 long + crown ⌀ 8.5 at the far end; total ≈ 17 long | 2 | static; rotate to `fallA` (2D snaps to 8 ways; 3D can use the exact angle). A short fall tween (≈0.3 s tip-over from upright) on the `up → down` change is a 3D-side nicety, not a rule. Burning tint as above |
| F5 | fallen oak | prop state | trunk 11 + crown ⌀ 10 | 2 | same |
| F6 | flattened bush | prop state | ⌀ 5, shifted 4 px along `fallA`, squashed | 2 | same |
| F7 | stump + splinters | part of F4/F5 | 2-3 px | - | pale wood `#d8c39a` at `(p.x, p.y)` |
| F8 | forest floor | ground | 1440 × 180 plus a border | 1 | texture/vertex colours from the A7 palette; two deer trails from the `cy(x)` formula; litter/moss flecks; small ferns/roots as set dressing outside the arena |
| F9 | border wood | static scenery | rows of pines/oaks beyond y < 16 and y > 160 and past both ends | reuse F1/F2 | not in `g.props`, never burn; purely to close the horizon |
| F10 | leaf/needle burst | effect | 7 particles | needle `#2e5a3a`, leaf `#4e7a32` | from `g.parts` (`kind 'needle'`/`'leaf'`) |
| F11 | prop fire + char | effect | per burning prop | - | reuse the demo's fire; tint by `burnT / burnTime` |
| F12 | ash patch | decal | ⌀ 8-12 | by `seed` | from `g.ashes` (already handled in render3d.js:1855) |

Count: 3 standing models × up to 4 variants (mostly existing), 3 fallen models × 2, 1 ground, plus 3 effects that exist.

## A9. Risks / open questions (forest)

- **Occlusion.** 2D shows canopies from straight above, so nothing ever hides a hero. In a 3/4 view 188 trees 20-30 px
  tall will hide heroes, telegraphs and loot behind them in a strip only 144 px deep. Options: keep trees short and
  crowns small (closer to the 2D footprint), fade trees between camera and boss/heroes, or dither the crowns near
  units. Needs a decision before modelling heights.
- **Camera on a 1440-wide strip.** `g.cam.x` scrolls 0..1120; the 3D camera has to follow in X with the same clamp or
  aiming and off-screen spawns (heroes ride in from the edges; `onScreen` tests use `g.cam`) will feel wrong.
- **Fallen trees sort under everything in 2D** (`sy = p.y - 40`). In 3D they are real geometry: units will stand in
  trunks/crowns. Keep fallen models flat (≤ 2 px high) or accept the overlap.
- **Tree count and state churn**: ~293 props that each change model once or twice (up → down → gone) and may burn.
  Use instancing with per-instance colour for the char tint, and rebuild on `g.propsDirty`-style changes (note
  `propsDirty` is consumed by the sim's grid, so the 3D side must diff by `p.state` itself).
- `drawTree` sizes are radii of a top-down disc; there is no 2D height to copy. Heights are an art call.
- `hitT` flash on trees is effectively dead code here (hp 1).
- The glades are not stored; the 3D ground cannot mark them except by reading where props are missing.

---

# PART B. The secret level: THE UDDERLY SECRET LEVEL (`fen.js`)

## B1. Identity

| field | value |
|---|---|
| `n` / `id` | declared `n: 5`, `id: 'fen'`; it is `SECRET` in levels/index.js, last in `LEVELS`, not in `CAMPAIGN`. While in it `g.map.n` stays **5** and `g.map.label = '??'` (HUD shows `LV ??`) |
| `name` / `sub` | `THE UDDERLY SECRET LEVEL` / `SOMETHING IS MOOING IN THE DARK` |
| `mode` | `'timed'`, `noHeroes: true` (director returns early: no parties at all), `secret: true` (not counted as beaten, no counts) |
| map | one tile `MW 720 × MH 480`, `scroll: 'xy'`, `wrapW: 720`, `wrapH: 480`, `looped: true`: endless both ways. Arena is ±Infinity. Camera: `x = boss.x - 160`, `y = boss.y - 98` (unclamped, world.js:375-376) |
| start | `{ x: 360, y: 240, face: -π/2 }` |
| way in | City Wall (wall.js:231-262): after 2.55 laps an `evil_cow` critter stands on the path; killing her runs `scene 'cow'` (6.2 s), then `nextMap(g, SECRET, { label: '??', banner: [...], drop: true })` |
| arrival | `g.entering = { drop: true }`, `boss.z = 90` falling as `90*(1 - t/0.85)²`; on landing `g.shake = 0.6`, a dust ring (r 4 → 34) and 30 dust particles; control returns 0.5 s later (world.js:790-803) |
| ends | 10 waves of steers, then the Minotaur; when he dies `scene 'mino'` (6 s) and the boss drops into level 6 (city) with `g.viaPortal = true`, banner `LEVEL 6: …` / `COW SKIN UNLOCKED IN PHENOTYPE`, event `cowunlock`. No Hoard between |
| HUD line (`hud`, fen.js:274) | `SOMETHING IS COMING` (before wave 1) → `WAVE n/10` → `MINOTAUR nn%` → `THE SWAMP TAKES HIM` |
| music | stage `'secret'` (main.js:124) |
| thoughts | 25 own boss thoughts (`SQUELCH`, `WET FEET`, …, fen.js:521-524) |
| death | game-over lines differ (main.js:323-338); steers dance, the Minotaur gloats (B4/B5) |

## B2. Map build (`build`, fen.js:180-195)

- Grid `MARSH`: `CS = 4` px cells, `COLS 180 × ROWS 120`. `g.map.marsh = { cols, rows, a: Uint8Array }`, `a[r*cols+c]`:
  **1 = shallow water, 0 = land**. Also `g.map.seed = floor(rng()*1000)`.
- Field: three octaves of tileable value noise `vnp` (periods 12×8, 36×24, 90×60 lattice cells; weights 0.6/0.3/0.1),
  thresholded at the 60th percentile, so ~40% water (measured 0.394-0.399). Then every cell within 26 px of the start
  is forced to land.
- Random: the noise seed only. Fixed: tile size, start, water share. The grid wraps: read it with
  `wrap(floor(y/4), 120) * 180 + wrap(floor(x/4), 180)` (`shallowAt`, fen.js:196).
- State set at build: `g.fen = { wave: 0, waveT: 4, pause: true, booms: [], minoDown: null, mino: false, done: false }`,
  `g.craters = []`. No props, no `g.water` (the marsh is its own grid, not `makeWater`).
- Sim hooks that read the map:
  - `bossSlow(g, x, y)`: inside any crater radius → `MUD 0.55`; else shallow → `WADE 0.6`; else 1.
  - `wet(g, x, y)`: shallow, or inside a crater's flooded core
    (`hypot(dx, dy*1.3)/k.r < 0.6*min(1, k.t/2) + 0.1`). Fireballs landing in wet turn to steam (world.js:1312).
  - Steers move at ×0.7 in shallows, the Minotaur at ×0.75.
- `wrapWorld` (world.js:953-966) shifts critters, craters, parts, rings, fires, `g.fen.booms` etc. by ±720 / ±480 so
  they stay within half a tile of the boss. The boss's own coordinates are never wrapped and grow without bound.

## B3. Prop kinds

None. (`g.props` is empty; nothing burns except ground fire from the breath.)

Craters are not props but persistent ground marks: `g.craters[] = { x, y, r: 7 + rng*2, seed, t }` (`t` counts up from
the blast), capped at 90 (oldest dropped).

## B4. Critters

### `fen_steer`: the Suicide Steer (fen.js:34, 41-50)

| field | value |
|---|---|
| def | `r: 3.5`, `hp: 50`, `spd/flee/fear: 0`, `noCorpse: true`, `trample: true`, `bits: 'blood'`, `cry: 'moo'`, value 120 pts / 0.08 venge / 0 chaos, own `ai` |
| speed | `(9 + 0.7 × wave) px/s` (9.7 at wave 1, 16 at wave 10), ×0.7 in shallows, with a sinusoidal weave of ±0.35 |
| behaviour | walks straight at the boss; `c.moving = true`, `c.walk += sp*dt*0.5`, `c.fx = ±1` toward the boss. Keeps 6 px from other steers. When within `b.r + 3.5 + 4` of the boss it sets `c.selfBoom = true` and kills itself |
| death | any death calls `onDie` → `g.fen.booms.push({ x, y, t })` with fuse `0.12` s (0 if `selfBoom`). The boss walking onto one tramples it (999 dmg) → also a boom. A fireball sets it off on the spot (world.js:1331). 6 blood particles and a `+120` text on death; **no corpse** |
| boss dead | `steerDance`: stops, `c.dance = { t, partner? }`; pairs within 16 px are placed exactly 12 px apart on one y, facing each other (`fx 1` / `-1`) |

2D look (`drawSteer` → farms.js `drawCow` with `seed: 0` → `COW_PAL2`, the black-and-white cow):

- Sprite map 13 × 6 px + 1 px ink ring (`INK #14100c`) = 15 × 8, facing right, mirrored for `fx < 0`. Two walk frames
  (legs shift), frame = `floor(c.walk) % 2` while moving, 1 px bob on frame 1. Feet at `c.y`, 1 px shadow under.
- Colours (`COW_PAL2`): back/light `L #ece6d6`, body `B #d4ccba`, belly shade `D #9a9284`, patches `W #2a2420`, head
  `H #2a2420` (black head), horns `h #e6d9b8`, eye ink, nose `n #e0a8a0`, legs `l #3a2418`, tail `t #4a2c1c`.
- Shape row by row: two horn pixels on top of the head; a long body 9 px with two dark patches near the shoulder; head
  3 px at the front with a pink 2 px muzzle; tail pixel at the back; four 1 px legs.
- Hit flash: white tint alpha 0.7 while `hitT > 0`.
- Dancer (`drawDancer`, fen.js:389): an upright steer, sprite 11 × 16 + ring = 13 × 18, two frames at 4 fps
  (`floor(t*4) % 2`), bobbing 1 px at 8 fps; standing on hind legs, tail hanging behind, a hint of pink udder (`nn`)
  between the legs, near foreleg flung up over the horns, far foreleg held straight out 4 px in front (partners' hooves
  meet in the middle). Alone it sways ±1 px; with a partner no sway. Shadow 5×1 px.

### `fen_mino`: see B5 (it is registered as a critter).

## B5. Special units and effects

### The Minotaur (`fen_mino`, fen.js:26, 36, 98-166)

Stats (`MINO`): `r: 6`, base hp `2*10*110 = 2200`; spawned with `hp = 2200 × (1 + 4×0.28) × (1 + 0.6×ng)` = **4664** at
NG0 (`c.maxhp` set too). `noCorpse`, `trample: false`, `cry: 'minohurt'`, value 8000 pts / 1 venge. Solid to the boss
(pushed out to `b.r + 6` except while charging). A steer blast does 120 to him. Damage to the boss is ×`ngK = 1 + 0.4×ng`.

State lives in `c.mino = { state, t, chargeT, roarT, swingT, atk, dir, hit, roared, gloatT, laugh, laughed, taunt }`,
plus `c.face` (radians), `c.fx`, `c.moving`, `c.walk`.

| state | what happens | renderer needs |
|---|---|---|
| `enter` | walks at the boss at `17 × 1.3` px/s until within 90 px or 6 s; then `minoroar` sound → `chase`. Spawns at `(b.x ± 150, b.y - 90)` (off screen) | walk |
| `chase` | walks at 17 px/s until within `b.r + 6 + 6 - 1`; then faces the boss and swings every `swingT 1.3` s | walk / idle |
| swing (`m.atk` 0 → 0.5 s, any state but usually chase) | lands at `strike 0.22` s if the boss is within `b.r + 6 + 9`: `210` dmg, sound `bite`, shake 0.12. Sound `whoosh` at the start | 4-frame swing, frame = `floor(atk/0.5*4)`: axe back (-2.4 rad), over the top (-3.0), down (1.35), through (0.55); he steps into it and leans |
| `wind` (0.8 s) | every 7 s (×0.8-1.2) when 34 < d < 140: locks `m.dir`, paws the ground, dust particles behind him | 1 px jitter at 12 fps, sprite 1 px lower, red tint `#ff3a1a` pulsing `0.3 + 0.3 sin(20t)` |
| `charge` (0.9 s) | runs along `m.dir` at 125 px/s (≈112 px), splash particles; on contact (`< b.r + 6 + 2`): `660` dmg, stun 1.5 s, boss knocked 10 px, shake 0.5, text `STUNNED` (gold) | fast walk cycle (`walk / 2`), horns down |
| `roar` (0.6 s wind + 0.6 s) | every 11 s (×0.8-1.2) when within 120: text `RAAAAWR` (red) at start; at 0.6 s a ring `{ r: 6, max: 120, col: 'roar' }`, shake 0.3, boss slowed 4 s (`SLOWED 0.45` on walking and turning) with text `SLOWED` (frost colour), sound `minoroar` | swing frame 1 held (axe overhead), same red pulse |
| `gloat` (boss dead, only while on screen) | `m.laugh` accumulates; after 0.3 s text `HAR HAR HAR`, then a taunt from `MINO_TAUNTS` (10 lines) every 1.7 s, all red, at `(c.x, c.y - 30)` | comment says "the art shakes him with laughter", but `drawMino` does **not** read `m.laugh`: he just stands (walk frame 0). A laugh clip is optional polish |
| hit | `c.hitT` 0.12 s | white tint alpha 0.6 |
| always | health bar over his head: 24 × 2 px `#e8402a` on ink, at `c.y - 34` | billboard bar or HUD overlay |

2D look (`paintMino`, fen.js:416-489): a procedural 3D stick-and-capsule figure already described in 3D, which is the
model spec. Coordinates: `f` forward, `r` to his right, `z` up, in px. Sprite 44×44, feet at (22, 38). 8 facings
(`dir = round(face / 45°)`), poses `walk` ×4 frames (`STRIDE = [0, 1, 0, -1]` × 2.6 px, bob -0.6 on odd frames; frame 0
is the idle) and `atk` ×4.

- Height: hips z 9, shoulders z 16.4-16.6, head centre z ≈ 19.6-20, horn tips z ≈ 25. About **25 px tall**, shoulders
  ±4.2 (8.4 wide, 11 with arms), horn span ±5.2 (10.4). Heroes are ~6 px: "four heroes tall".
- Legs: fur capsules radius 1.5 / 1.3, digitigrade knee at z 4.6 slightly forward; black hooves (radius 1.1).
- Loincloth: capsule radius 2.7 from z 10.4 to 6.6. Torso: two fur capsules radius 2.5 from hips (±1.8) to shoulders
  (±2.2), plus a shoulder bar radius 1.7 across ±3.6: broad across, shallow front to back.
- Arms: bare skin, radius 1.4 / 1.3, hands 1.2. Left arm swings with the walk. Right arm carries the axe upright at
  rest (hand at f 1.4, r 5, z 10.5; haft nearly vertical).
- Axe: wooden haft radius 0.85, from 2 px below the hand to 13 px above (15 long); iron collar from 10 to 13.6; a
  broad crescent blade radius 2.2 reaching 4.4 px forward of the haft tip, a small back spike 1.8 px.
- Head: a bull's, long in the face, low between the shoulders: fur capsule radius 2.3 from f -0.8 to +1.8; pale pink
  muzzle radius 1.4 out to f +3.1; two red eyes `#ff3a1a` (radius 0.55) at ±1.15; ears; horns from the temples out to
  ±4.4 then up and slightly forward to ±5.2, z +5.2 above the head, radius 0.85 → 0.7.
- Palette `MP` (dark, mid, light): fur `#3e2616 #5a3a24 #74503a`; skin `#6a4228 #8a5a3a #a8744e`; cloth
  `#2a1a10 #4a2c18 #66402a`; horn `#a89878 #e8dcc0 #fff4dc`; hoof `#0e0a06 #1a120c #2a1e14`; wood
  `#5a3a1e #8e6436 #b8884a`; iron `#4a5060 #6a7080 #aeb4c0`; eye `#ff3a1a`; nose `#c88a7a` / `#e0a898`. Ink outline.
- Shadow: 13×3 px `#05080a` alpha 0.4.

### Blast (`g.fen.booms` → fen.js:228-243). `BOOM = { r: 40, boss: 330, fuse: 0.12, crater: 7, shake: 0.15, maxShake: 1 }`

When a boom's `t` runs out, in this order: `g.shake += 0.15` (capped at 1; chains stack); sound `boom`; ring
`{ r: 3, max: 40, col: 'dust' }`; 18 particles, speed 20-80 px/s, life 0.5 s, two thirds `'flame'`, one third `'dust'`;
6 mud clods colour `#4a3420`, speed 40, thrown up (`vy - 20`), life 0.7 s; boss within `40 + 0.3*b.r` takes 330
(`g.lastBlow = 'steer'`); every critter within 40 takes 1e6 (the Minotaur 120), so steers chain 0.12 s apart; a crater
is added. There is no drawn fireball sprite in 2D: the blast is only the ring, the particles and the shake.

### Craters (`under`, fen.js:319-329)

An ellipse `R = round(k.r)` (7-9) wide and `R/1.3` deep (y squashed), ragged edge (±12.5% noise by `k.seed`):
rim `#3a2a1a` (outer 20%), mud `#2a1e12`, and a pool that grows from 10% to 70% of the radius over the first 2 s
(`fill = min(1, k.t/2)`), water `#1a3032` with moving glints `#2a4a4a` (pattern steps twice a second).
Drawn under everything. The rule radius (`MUD` slow) is the full `k.r` circle, not the ellipse.

## B6. `update` (fen.js:222-272) and the cutscenes

Skipped entirely while `g.scene` is set.

Wave script (`g.fen`):

1. Start: `pause: true`, `waveT: 4`. HUD `SOMETHING IS COMING`.
2. `waveT ≤ 0` in a pause → `wave++`, `waveT = 32`, `pause = false`, `spawnWave`: `3 + 2×wave` steers (5, 7, … 23;
   140 in total) on an ellipse round the boss, radius 190-240 px in x, ×0.75 in y, i.e. just off screen all round.
   Banner `WAVE n OF 10` with sub `SUICIDE STEERS. KEEP THEM APART.` (wave 1), `MORE OF THEM`, or
   `THE LAST OF THE HERD` (wave 10), 2.4 s. Sound `moo`.
3. Wave ends when no steers are left **or** 32 s pass → `pause = true`, `waveT = 3` (so waves can overlap).
4. After wave 10, once no steer is alive: `f.mino = true`, the Minotaur spawns at `(b.x ± 150, b.y - 90)`, banner
   `THE MINOTAUR` / `FOUR HEROES TALL. HE DOES NOT LIKE YOU.` (4 s), sound `minoroar`.
5. Minotaur dead → `onDie` sets `f.minoDown = { x, y }` → next update: `f.done = true`, score `+round(5000 × g.mult)`,
   `api.scene(g, 'mino', x, y)`.

Cutscene `'mino'` (`SCENE.mino = { suck: 3.4, end: 6 }`; sim world.js:913-946, drawing render.js:1468-1516).
`g.scene = { kind: 'mino', t, x, y, seed }`; boss controls off, `g.lull = true`, event `minodie` (a 2.4 s falling growl).

| time | what is drawn |
|---|---|
| 0 → 2.2 s | the Minotaur (south-facing idle sprite, `h.minoSprite`) at the spot he died, cut off from the bottom: visible height `1 - 0.8k` (`k = t/2.2`), alpha `1 - k`, with a purple `#b04aff` tint at alpha `0.7k`: he melts down into a puddle of purple light. (He is no longer a critter; draw him from `g.scene.x, y`.) He stays, almost invisible, until 3.4 s |
| 0.2 s → end | purple motes `#b04aff`, one on 90% of sim steps, born 6-32 px out on an ellipse (y × 0.6), spiralling inward and up, life 0.7 s |
| 1.8 → 3.2 s | the vortex opens: an ellipse on the ground of radius `4 + 14×open` px (18 at full), y squashed by 1.7, bands rotating at 3 rad/s: rim `#f0c0ff`, then `#b04aff` / `#5a1a8a` spiral arms, core `#200a30`; in the middle a glowing ball: a square of side `2×br - 1` (`br = 2 + round(2×open + sin 8t)`) in `#f0c0ff` with a white 2×2 centre and a pulsing `#b04aff` ring at `br + 3` |
| 3.4 → 5.6 s | the boss is dragged to the centre (speed factor `1 + 6k`), spins (`face += dt × (3 + 14k)`), shrinks (`b.scale = 1 - k`), tinted purple at alpha `0.5 × (1 - scale)`; event `vortex` once. Shake ≥ 0.15 (0.04 before) |
| 6 s | `nextMap(g, null, { drop: true, banner: null })`: level 6, boss falls from `z = 90` |

Cutscene `'cow'` (the way in, played on the wall level, `SCENE.cow = { suck: 3.6, end: 6.2 }`): the same pit in blue
(`#0a1040 #1a2a9a #3a5aff #a8c0ff`, opens 2.2 → 3.4 s, spins at 1.5 rad/s); the cow sprite rises 22 px over 1.4 s,
shivers 1.4-2.1 s, splits into two halves that drift 14 px apart and fade (2.1-3.7 s) while six wobbling streams of
blue light pour down from it onto a 20×6 glow. Blue motes from 2 s. It belongs to the wall survey, but the cow model
and the vortex effect are shared with this level.

Boss death here: `g.boss.dead` → every steer dances (B4), the Minotaur gloats (B5).

## B7. Art: ground, under, over, lighting

- `ground()` (fen.js:289-316) paints the 720×480 tile so that its edges meet (all writes go through `wrap`):
  - Each pixel is water or land from the marsh grid, with soft edges (30% of pixels take the kind of a cell 2 px away
    diagonally). 4 tones by tileable noise: `LAND = #171d11, #1e2714, #263119, #2f3b1e`;
    `WATER = #12303a, #163842, #1b414c, #224c58`.
  - 5760 scatter points (`w*h/60`), by hash:
    - on water, 25%: a **lily pad**, a disc of radius 1-2 px with a notch at the top, `PAD` greens `#2e5224` / `#3e6a2e`
      (`#1e3a1a` unused); 15% of pads carry a pale lilac flower pixel `#d8c0e0`.
    - on land, 50%: a **reed/sedge**, a 1 px stalk 2-5 px tall, leaning 1 px above the third pixel, `REED = #2a3a1a,
      #3a4e22` with tip `#52682c`; 20% have a 2 px brown seed head `#3a2a1a` (a bulrush).
    - on land, 6%: a pixel of **bog cotton** `#9aa08a`.
  - It also hangs `h.minoSprite` and `h.minoPad` on the art helpers for the cutscene.
- `under()`: the craters (B5).
- `over()` (fen.js:332-343): **darkness**. A radial gradient centred on the boss, colour `rgb(4,6,12)`: alpha 0 out to
  30 px, 0.45 at 100 px, 0.78 from 170 px outward, over the whole screen. It is drawn after the y-sorted list, so it
  dims the ground, craters, rings, steers and the Minotaur; particles, smoke, steam, the cutscene, texts and the HUD
  are drawn after it and stay at full brightness.
  Plus 7 **will-o'-the-wisps**: screen-space (not world-space) points at
  `x = (hash(i,1)×320 + sin(0.4t + i)×30) mod 320`, `y = 20 + hash(i,2)×140 + cos(0.6t + 2i)×10`, colour `#a8ffd8`,
  alpha `0.35 + 0.35 sin(3t + i)`, each with a fainter 3 px plus-shaped glow.
- No canopy, no leash, no weather. Background behind the tile is never visible (it tiles for ever).

## B8. 3D asset list (fen)

| # | asset | type | size (world px) | variants | states / animation |
|---|---|---|---|---|---|
| N1 | marsh ground tile | ground | 720 × 480, tiled 2×2 or 3×3 round the boss, or one mesh re-centred each frame with UVs offset by `boss mod tile` | built at runtime from `g.map.marsh.a` (180×120) + `g.map.seed` | land slightly raised (≈1 px) over a dark water plane; soft bank; palettes from B7. Slow water shimmer |
| N2 | lily pad | static scatter | ⌀ 3-5, flat | 2 sizes, 15% with a lilac flower | positions from the `ground()` hash loop (or any tileable scatter on wet cells). Gentle bob optional |
| N3 | reed / sedge clump | static scatter | 2-6 tall (suggest 4-8 in 3D) | plain, and with a brown bulrush head (20%) | on land cells; sway |
| N4 | bog cotton tuft | static scatter | 1-2 | 1 | on land |
| N5 | Suicide Steer | critter | 2D 13 long × 6 tall, `r 3.5`; suggest ~11 long, ~6 at the shoulder | 1 (black-and-white, black head, small horns, pink muzzle) | clips: `walk` (speed from `c.walk`), `idle`, `dance_solo`, `dance_pair` (upright on hind legs, one foreleg over the head, the other held out 4 px to meet a partner 12 px away). Hit flash. No corpse, no death clip (it explodes). A fuse/tick tell (e.g. a swelling pulse in the 0.12 s before the boom, or a small bomb strapped on) is an addition, not in 2D |
| N6 | Minotaur | boss-scale critter | 25 tall to the horn tips, 11 wide, `r 6`; horn span 10.4 | 1 | clips: `idle`, `walk`, `swing` (0.5 s, hit at 0.22 s), `wind` (paw the ground, horns down, 0.8 s loop), `charge` (run, 0.9 s), `roar` (0.6 s raise + 0.6 s hold, axe overhead), `laugh` (optional), no death clip needed if the melt is a shader (N9). Emissive red eyes. Red pulse tint in `wind` and `roar`. Bone/empty at the right hand for the axe |
| N7 | Minotaur's axe | attached prop | haft 15, crescent blade ~6 × 4.5 | 1 | part of N6 (or separate node on the hand bone) |
| N8 | Minotaur health bar | UI | 24 × 2 | - | overlay at `c.y - 34` equivalent, `c.hp / c.maxhp` |
| N9 | Minotaur melt | effect | - | - | from `g.scene` t 0-2.2 s: sink/clip from the bottom to 20% height, fade out, purple `#b04aff` wash |
| N10 | vortex / pit with glowing ball | effect (shared with the cow scene) | ⌀ 8 → 36, ellipse | purple (mino) and blue (cow) palettes | shader disc with rotating spiral bands, opens over 1.4 s (1.2 s blue), pulsing core light |
| N11 | vortex motes | effect | points | purple / blue | from `g.parts` (colour is a hex string in `p.kind`) |
| N12 | boss pulled in | effect | - | - | `g.boss.scale` 1 → 0 with spin and colour tint; boss drop-in from `g.boss.z` (90 → 0) with landing ring |
| N13 | steer blast | effect | radius 40 | - | dust ring (`g.rings`, `col 'dust'`), flame/dust/mud particles from `g.parts`; a flash/fireball and a point light are 3D additions. Shake from `g.shake` |
| N14 | crater | ground decal / dent | ⌀ 14-18 | by `k.seed` | mud rim `#3a2a1a`, mud `#2a1e12`, a pool that grows for 2 s (`k.t`), water `#1a3032` with glints. Up to 90 live |
| N15 | darkness | lighting / post | 30 → 170 px falloff round the boss | - | low ambient + a pool of light on the boss, or a screen-space vignette centred on the boss's projected position; fog `rgb(4,6,12)` |
| N16 | will-o'-the-wisps | effect | 7 points with glow | `#a8ffd8` | drifting, pulsing; screen-space in 2D |
| N17 | roar ring, splash, dust, steam | effects | ring to 120 | cream | all from `g.rings` / `g.parts` / `g.steam`, already in the demo's fx |
| N18 | evil cow | critter (wall level) | same model as N5 | - | `idle`/`walk`; the rise-and-split in the cow scene (a model that can split down the middle, or two half meshes) |

Count: 2 rigged characters (steer, Minotaur with axe), 3 small scatter models (pad, reed ×2 variants, bog cotton),
1 runtime ground, and about 7 runtime effects (crater, blast, vortex, melt, darkness, wisps, health bar). The steer
model also serves the evil cow and, recoloured with `COW_PAL` (brown), the farm cows.

## B9. Risks / open questions (fen)

- **Endless wrap.** Coordinates are unbounded and objects jump by ±720 / ±480 when they cross half a tile from the
  boss (`wrapAxis`). The 3D scene must (a) draw the ground relative to the boss with wrapped sampling of `marsh.a`,
  (b) not interpolate object positions across a wrap jump (a mesh would streak across the view), and (c) keep the
  camera on the boss with no clamps. Camera far plane/fog must hide the tile repetition (the darkness helps: nothing
  past ~170 px is readable anyway).
- **Darkness is a screen-space overlay centred on the boss** and it does not dim particles, texts or the HUD. A real
  light gives a different read (the Minotaur's red eyes and blasts could glow, which is better), but enemies must stay
  as visible as in 2D at 100-170 px: steers approach from 190-240 px and the player has to see them coming in the
  0.45-0.78 dim band. Tune so black-and-white steers still read at the screen edge.
- **Screen size dependence.** Wave spawn radii (190-240 × 0.75) and the Minotaur's gloat test (`g.cam` ± 320×180) assume
  the 2D screen. A 3/4 camera sees a different footprint: steers may pop in on screen at the top (far) edge or
  spawn far outside at the bottom. Camera framing should cover at least 320×180 world px around the boss and
  preferably hide the far edge in fog.
- **Water is a rule, not just a look**: 4 px cells decide boss speed (0.6), steer speed, and where fireballs fizzle.
  The 3D bank line must follow the grid closely (2D softens edges by only ±2 px) or wading will feel wrong.
- **Craters**: the rule circle is `k.r` but the art is an ellipse squashed in y (a top-down perspective cue). In 3D
  draw a round crater of radius `k.r`; the flooded core for `wet()` is likewise elliptical in the sim.
- **No explosion sprite exists**; the 2D blast is a ring, 24 pixels and a shake. The 3D version needs an invented
  fireball/flash that still makes chain order (0.12 s apart) readable.
- **Steers have no facing angle**, only `c.fx` (±1). A 3D steer needs a yaw: use the direction to the boss
  (`atan2(b.y - c.y, b.x - c.x)`, which is what the AI walks along) and smooth it; dancers face ±X by `fx`.
- **The Minotaur's facing** is `c.face` (continuous radians; 2D snaps to 8). His clips must be driven from
  `c.mino.state`, `c.mino.atk` (swing phase 0-0.5), `c.moving`, `c.walk`; `m.t` is the time in the current state.
  During `roar` 2D reuses swing frame 1.
- **Minotaur melt is a sprite crop** (cut from the bottom + alpha + tint). In 3D: sink him through the ground plane
  with a clip plane, or scale Y to 0.2 while dissolving. He is drawn from `g.scene`, not from `g.critters` (already
  removed), facing south (toward the camera) regardless of how he died.
- **`h.minoSprite` / `h.cowSprite` are hung on the 2D art helper by `ground()`**; the 3D side cannot rely on that and
  must own its cutscene models.
- **Dancing steers and the gloating Minotaur only appear after the boss dies**, during the ≈4 s before the game-over
  card: small payoff, but it is the level's joke; keep at least the upright dance pose.
- Will-o'-the-wisps are fixed to the screen in 2D; in 3D decide between world-space wisps over the water (nicer) and
  screen-space (faithful).
- `g.map.n` is 5 in the fen, so anything keyed on `g.map.n` for scenery must key on `g.map.level.id === 'fen'` instead.
- Lily pads/reeds are baked into the 2D ground with a hash loop over indices; reproducing the exact positions needs the
  same `hash` from render.js (`H_ART.hash`), which is not exported for import. Matching positions is not a rule, so a
  3D-side tileable scatter on the same wet/dry cells is enough.

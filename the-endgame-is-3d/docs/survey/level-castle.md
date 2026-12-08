# Survey: Level 7, THE CASTLE (`the-endgame-is-me/js/levels/castle.js`) and the ending

Read-only survey for the 3D port. Paths are relative to `the-endgame-is-me/js/`. Line refs are `file:line`.
Coordinates are world px (x right, y south). "Lift" is how many px a 2D sprite is drawn above its footprint, i.e. its height.

Shared with the city level (imported at castle.js:23 from `levels/city.js`): `INK`, `STONEP`, `ROOF_PAL`, `rubbleSprite`,
`steerHeroes`, `paintGround`, `fillZone`, `sideWall`, `cityHensAndRats` (`shade` is imported but unused). The courtyard
also uses city prop kinds and critters; they are summarised here but owned by the city survey.

---

## 1. Identity

| field | value | ref |
|---|---|---|
| `n` | 7 (last of `CAMPAIGN`, levels/index.js:24) | castle.js:1154 |
| `id` | `'castle'` | |
| `name` | `THE CASTLE` | |
| `sub` | `BRING IT DOWN. ALL OF IT.` | |
| `mode` | `'timed'` (no Chaos meter; level ends itself with `api.win`) | |
| map | `MW = 320`, `MH = 452` (castle.js:30) | |
| scroll | `'y'` only. `g.cam.x = 0`, `g.cam.y = clamp(b.y - 98, 0, 272)` (world.js:372-378) | castle.js:217 |
| start | `{ x: 160, y: 420, face: -PI/2 }` (on the road south of the moat, facing north). No `m.enter`, boss is just placed | castle.js:217 |
| arena | `m.arena = { x0: 5, y0: 16, x1: 315, y1: 432 }` (world.js:352) | |
| `g.map` extras | `canals: [{ y0: 378, y1: 396, bridges: [{x0:144,x1:180}], cross: [162] }]` (fed to `steerHeroes`) | castle.js:216 |
| level hooks | `update, hud, hudWon, shooters, surface` | castle.js:1157 |
| art | `{ ground, under, over, props: {…8 castle kinds}, canopy: false, theme: { leash: false } }`. No `decorate`, no critter/corpse/add art of its own. `theme.leash` is not read anywhere in render.js | castle.js:1158 |

How it ends: `update` calls `api.win(g)` once `castleShare(g)` shows **more than 90%** (`WIN_PCT = 90`, tested as
`Math.floor(share*100 + 1e-6) > 90`) **and** the keep's tower is down **and** the plinth it stood on is down
(`keepStands(cs)` false). Then `winGame` (world.js:1856): `g.won = true`, banner `THE KINGDOM IS RUBBLE` /
`EVERY HERO LEFT IS RUNNING. YOU WIN.` (7 s), all heroes flee, and after `g.winT > 6` the `'won'` event fires →
main.js `gameWon()` → the ending scene (section 6.8).

HUD goal line (drawn as `LV 7  <goal>` by `drawHud`, render.js:1557-1562; a line wider than 136 px gets its backing
stretched), from `hud(g)` castle.js:499-505:

- keep standing, not past the line: `CASTLE {pct}%  GOAL >90%`
- keep standing, past the line: `SEIZE YOUR VENGEANCE! DESTROY THE KEEP!`
- keep down, not past: `CASTLE {pct}%  KEEP DOWN  GOAL >90%`
- keep down, past (one frame before win): `CASTLE {pct}%  KEEP DOWN`
- won (`hudWon`): `YOU WIN  CASTLE {pct}%` (keeps climbing while the rest crumbles)

The percentage is uncapped (everything razed = 323%).

---

## 2. Map build (`build(g, rng)`, castle.js:160-218)

### 2.1 Constants

```
X0 = 40, Y0 = 64, C = 10, COLS = 24, ROWS = 28     // castle grid: x 40..280, y 64..344 (240 x 280 px)
MOAT = { y0: 378, y1: 396 }, BRIDGE = { x0: 144, x1: 180 }
KEEP = { c0: 6, c1: 17, r0: 4, r1: 11 }             // x 100..220, y 104..184 (12 x 8 cells)
GATE = { c: 11, r: 26, n: 2 }                       // centre (160, 334), 20 x 20
MIDX = 160, MIDY = 204
```

A grid cell (c, r) covers x `X0 + c*C .. +10`, y `Y0 + r*C .. +10`. A block of n cells at (c, r) is a prop centred at
`(X0 + c*C + n*5, Y0 + r*C + n*5)` with `w = h = 10*n` and extra fields `castle: true, gc: c, gr: r, gn: n`.

### 2.2 Everything is fixed except small things

Fixed (no rng): all castle blocks, towers, gate, the 7 yard buildings (position and size), fountain, tent/stall/lamp
positions, moat, bridge. Random (from `rng`/`g.rng`): each prop's `seed` (drives art variant `seed % 4`, building
`v = seed % 3`), tent colour `v = floor(rng()*4)`, the 16 `city_folk` positions and `col` (0..5), the 10 rats, and
later the garrison compositions. **Rebuild the scene from `g.props` / `g.cs` at runtime, never from the constants
alone** (a save can be mid-destruction, and old saves can hold `castle_stump`).

### 2.3 Castle blocks (all in `g.cs.blocks`, indexed by cell in `g.cs.cell[r*COLS + c]`; `g.cs.orig[k] = 1` where stone ever stood)

Towers, in build order (`TOWERS`, castle.js:47-52). Centre and size computed from the table:

| # | cells (c, r, n) | centre | size | roof | flags |
|---|---|---|---|---|---|
| 1 | -1, -1, 3 | (45, 69) | 30 | cone | NW corner |
| 2 | 22, -1, 3 | (275, 69) | 30 | cone | NE corner |
| 3 | -1, 26, 3 | (45, 339) | 30 | cone | SW corner |
| 4 | 22, 26, 3 | (275, 339) | 30 | cone | SE corner |
| 5 | -1, 12, 3 | (45, 199) | 30 | flat | W mid-wall |
| 6 | 22, 12, 3 | (275, 199) | 30 | flat | E mid-wall |
| 7 | 10, -1, 4 | (160, 74) | **40** | flat | N mid-wall (bigger) |
| 8 | 8, 26, 3 | (135, 339) | 30 | flat | `banner: true`, gate tower W |
| 9 | 13, 26, 3 | (185, 339) | 30 | flat | `banner: true`, gate tower E |
| 10 | 10, 6, 4 | (160, 144) | 40 | cone | `donjon: true` (the keep's tower) |

- For the donjon a `castle_base` (40 x 40, same footprint) is added first → `cs.base`; then the `castle_tower` with
  `{ donjon: true, hp: 800 (maxhp 800), paid: 0.5, sortY: 0.5 }` → `cs.donjon`. Both sit in the same cells; `cs.cell`
  ends up pointing at the tower (written last).
- `castle_gate` at cells (11..12, 26..27), centre (160, 334), between towers 8 and 9.
- Then every still-free cell: `castle_keep` if inside `KEEP`, else `castle_wall` if `r < 2 || r >= 26 || c < 2 || c >= 22`
  (curtain wall two cells = 20 px thick). Counts (computed): **140 `castle_wall`** blocks forming **70 wall segments**
  (a segment = the 2 blocks across the thickness; `wallSeg(p)` = `'N'+gc`, `'S'+gc`, `'W'+gr`, `'E'+gr`), **80
  `castle_keep`** blocks (the 12 x 8 keep minus the 4 x 4 donjon footprint).
- `cs.total` = sum of block maxhp = 85 040.

### 2.4 Courtyard (city kinds; `bld(kind, x, y, w, h)` takes the top-left corner; hp scaled by `sqrt(w*h / (d.w*d.h))`, `p.v = p.seed % 3`)

| kind | top-left | w x h | centre | hp |
|---|---|---|---|---|
| `city_chapel` | 206, 186 | 42 x 48 | (227, 210) | 574 |
| `city_shop` | 62, 92 | 30 x 24 | (77, 104) | 204 |
| `city_shop` | 62, 120 | 30 x 24 | (77, 132) | 204 |
| `city_pub` | 228, 92 | 30 x 24 | (243, 104) | 220 |
| `city_house` | 62, 256 | 34 x 24 | (79, 268) | 319 |
| `city_house` | 62, 284 | 34 x 22 | (79, 295) | 306 |
| `city_inn` | 216, 262 | 40 x 44 | (236, 284) | 364 |

These 7 are `cs.houses` (each worth 3%).

- `city_fountain` at (116, 214).
- `city_tent` x5 at (80,196) (80,222) (148,284) (176,284) (176,210), random `v` 0..3.
- `city_stall` x5 at (100,296) (130,298) (196,300) (150,210) (190,236).
- `city_lamp` x4 in the yard at (100,250) (220,250) (140,320) (180,320); x4 on the road outside at (136,408) (188,408)
  (136,428) (188,428).
- `city_folk` critters: 10 in the yard (x 100..220, y 200..310), 6 on the road side (x 30..290, y 402..428), `col` 0..5.
- Rats: `cityHensAndRats(g, rng, P, foots, false, 10)` → 10 `rat` critters at the south foot (`y = p.y + p.h/2 + 2`)
  of random solid rectangular props (walls, keep, buildings), `col` 0 or 1. No hens.

### 2.5 Water

`g.water = P.makeWater(320, 452)` (cell size 6 → 54 x 76 cells). `setWater(…, 0, 378, 320, 395, 1)`: the moat, a
full-width strip, cell rows 63..65 (y 378..396). `setWater(…, 144, 378, 179, 395, 2)`: the drawbridge, columns 24..29
(x 144..180), stored as value **2** ("filled, walkable"). So **cell value 2 inside x 144..180 is the drawbridge, not
rubble**; the 2D game paints rubble there in `drawWater` and then covers it with the drawbridge sprite in `under()`.
Value 2 anywhere else = moat filled with shoved rubble / a fallen tower (`P.fillWater`, sets `g.waterDirty`).
The moat cuts the map off completely except at the bridge (until filled).

### 2.6 `g.cs` (the castle state; everything a renderer needs lives here or on the props)

```
cell[], orig (Uint8Array), blocks[], total,
topples[]  { x, y, ang, len (46 | 58 donjon), t, hit, seed, roof, donjon, r (w/2 | 14 donjon), lift (0 | 26 donjon) }
falls[]    (unused), dust[] { x, y, vx, vy, t, life }, chips[] (transient, consumed each step)
won, crumbleT, share, shareV, hintT, keepSaid, kingSaid, kingDone
fallen[]   (towers waiting for towerFell), garrisons[], raid, king, manned
base (castle_base prop), donjon (castle_tower prop), plinth (castle_plinth prop or null), houses[]
openT, open[] (breach list for hero steering)
```

`g.ruins[]`: `{ x, y, w, h, seed, castle: true }` for each fallen castle block/tower/plinth; city buildings add
`{ x, y, w, h, round, seed, kind }` (city.js:71).

---

## 3. Prop kinds (`kinds`, castle.js:59-74)

Common prop fields (props.js:35): `id, kind, x, y, r, w, h, hp, maxhp, state ('up' | 'down' | 'gone' | 'carried'),
burning, burnT, paid, seed, fallA, hitT, vx, vy, broken`. `hitT` is set to 0.12 on a hit and counts down; 2D draws the
sprite shifted 1 px right while `hitT > 0.07` and a 50% white overlay while `hitT > 0`.
Damage stage everywhere: `st = hp/maxhp < 0.34 ? 2 : < 0.67 ? 1 : 0`.
`BLOCK = { solid: true, rubble: 'castle_rubble', rubbleN: 1, w: 10, h: 10, onDown: blockDown }`. None is knockable in
the tree sense; a non-flammable kind goes `up → gone` in `knockDown` (props.js:107).

Palettes: `STONEP = ['#3a3a35','#55564f','#6b6c63','#8f8f84','#aeac9b','#c8c5b2']` (dark → light), `INK = '#14100c'`,
`ROOF_PAL.slate = ['#1e2630','#2c3744','#3c4a59','#4f6072','#66798c','#8496a8']`,
`ROOF_PAL.tile = ['#3a1610','#5a2218','#7a3020','#9a4028','#b85834','#d47a4c']`, `MOSS '#4f6a32'`, `SLIT '#0e0b08'`,
`LITW '#e8b850'` (lit window), keep lead roof `#3e4650 / #454e58 / #525c66`, cracks `#1c1814`, chips `#2a2620`.
Interior rooms (`ROOM`): dark `#0c0a08`, ceiling `#15110e`, back wall `#211c18 / #2b2520 / #383029`, torch glow
`#5c4426 / #80602f`, flame `#ff9a2a / #ffe07a`, keep floor planks `#2c2118 / #4c3825 / #644e33`, wall floor flags
`#24211e / #39352f / #4a453d`, wood `#4a3220 / #6a4426 / #8a5c34`, steel `#d8dce0`, cloth `#8a1e18`, linen `#d8d0b8`,
window sky `#7a94aa`, books `#8a2a22 #2a5a8a #c8962a #3a6a3a`.

### 3.1 `castle_wall`

- 10 x 10, hp 340, solid, lift 7. Value pts 110, venge 0.05, chaos 1. Share: 1% per segment, split over its 2 blocks.
- 2D (`blockSprite`, castle.js:605): a 10 x 10 top (the wall walk: flagstones, courses 3 px, joints every 5 px,
  `STONEP[1..3]`) and below it a 7 px south face of ashlar (courses 3 px, lit from the left, 1 px ink line top and
  bottom). Drop shadow: 30% `#05080a` rect offset (+3, +2).
- Per-side edge mask from `edges(g, p)` (castle.js:519), order N, E, S, W: **0** joined to a standing neighbour block
  (incl. the gate), **1** outer edge → battlements (merlons 2 px on / 2 px off: `STONEP[4]` over `STONEP[5]`, gaps ink),
  **2** broken (a neighbour that used to stand has fallen). A standing outer tower as neighbour counts as 1. So
  battlements appear on both the outside and the courtyard side of the 2-thick wall, and where a neighbour falls the
  shared side becomes a ragged bite (1..3 px) and, on the south side, the whole face opens to show the room inside.
- Variants `v = seed % 4`: v 0 has 2 moss pixels at the foot, v 2 has a 1 x 3 arrow slit in the face.
- Damage: stage 1: 1 crack down the face, 4 chips on the walk, a breach hole in the face (radius 1.8) if the south
  side is an outer edge; stage 2: 2 cracks, 6 chips, 3 battlement pixels knocked off, a ~2 px hole through the walk
  showing the floor below, breach radius 2.6. Through any hole: the interior room (see 3.9).
- Shoots arrows (section 5.3).

### 3.2 `castle_keep`

- 10 x 10, hp 210, solid, lift 12. Value pts 140, venge 0.06, chaos 1. Share 1% each (80 blocks).
- Same builder as the wall but the top is a lead roof (blue-grey `#525c66` with `#454e58` seams every 4 px and
  `#3e4650` flecks), the face is 12 px tall, v 1 has a 2 x 5 slit with a lit pixel (`LITW`). Battlements on outer
  edges as for walls. Breach radius 2.5 (stage 1) / 3.7 (stage 2). Interior floor is planks.
- Edge next to the donjon tower cell: 0 while `cs.base` is up, 2 once it is gone.

### 3.3 `castle_gate`

- 20 x 20, hp 1040, solid, **flammable**, `burnTime: 10`, lift 7. Value pts 600, venge 0.3, chaos 2. Share 2%.
- 2D: mask fixed `[1, 0, 1, 0]` (battlements N and S). The 7 px face holds a pointed arch 14 px wide: ink frame, shut
  doors of planks `#5a3a22` with `#2a1a0e` gaps every 3 px, portcullis bars `#6b6c63` every 3 px over them.
- States: damage stages 1/2 (cracks, chips only; no holes: `topHole`/`open` are off for the gate). **Burning**: sprite
  darkened with `#1a120c` at alpha `min(0.85, burnT/10)` plus the generic `drawFlames`; after 10 s burning it is
  `gone` with `p.ash = true` and an entry in `g.ashes` (scorch mark) but **no** ruin entry (burning does not call
  `onDown`). Knocked down by damage: `state = 'down'` (because flammable), `blockDown` adds a ruin; `drawBlock` draws
  nothing for a non-`up` gate, so "down" looks the same as gone (it can still be set alight: flames on an empty plot).
- The gate is the only way in until a wall segment is breached. It never opens.

### 3.4 `castle_tower` (outer towers, 9 of them)

- 30 x 30 (the north one 40 x 40), hp 2000, solid, `rubbleN: 4`, lift 16 (+8 for a cone roof). Value pts 900,
  venge 0.35, chaos 4. Share 10% each. `onDown: towerDown`, `onHit: towerHit` (only swallows hits for the donjon).
- Fields: `roof ('cone' | 'flat')`, `banner`, `donjon`, `evac` (set once under 35% hp), `fallA` (direction it falls).
- 2D (`towerSprite`, castle.js:689; `drawTower`, castle.js:1020): a stone cylinder radius `w/2 - 1`, body 16 px tall,
  shaded in 4 vertical bands left (light, `STONEP[4]`) to right (dark, `STONEP[1]`), mortar courses every 3 px, ink
  outline. A 2 x 4 slit at 45% height.
  - `flat`: top disc with a crenellated rim 2.5 px wide (alternating `STONEP[5]`/`[3]` and `[1]`), radial flagstones,
    a 3 x 3 trapdoor `#4a3a2a` in the middle.
  - `cone`: a slate cone (`ROOF_PAL.slate`) rising 8 px above the top disc, lit from the upper left, gold finial pixel
    `#c8962a` on the tip.
  - `banner`: an 8 x 11 red banner `#8a1e18` (lit edge `#a82a20`) hanging on the south face from 60% down the top
    disc, with a small gold crown device `#ffd75a`, swallow-tailed; the slit is lit.
  - Elliptical drop shadow at the foot, offset +5 px.
- Damage: stage 1: 3 cracks down the body; stage 2: 5 cracks, a 6 x 4 black hole stove into the roof/walk with two
  broken rafters `#5a3a22`, and a 6 x 5 bite out of the masonry low on the left showing a torch-lit stair.
- Destroyed: `state = 'gone'`; ruin footprint; 4 `castle_rubble`; a **topple** (section 6.4): 0.42 s of falling along
  `fallA`, then a permanent fallen-tower heap of length 46 lying on the ground from the footprint outward.
- Shoots arrows and ballista bolts; after `evac` only bolts (section 5.3).

### 3.5 `castle_tower` with `donjon: true` (the keep's tower)

- Footprint 40 x 40 but drawn **narrower**: `DONJON_W = 28` diameter, `DONJON_L = 22` tall, cone roof in **red tile**
  (`ROOF_PAL.tile`) with a gold finial `#ffd75a`, lit slit. hp/maxhp 800 but it **cannot be hit** while `cs.base` is
  up (`towerHit` returns true: no damage, no `hitT`). `paid: 0.5`. Share 45%, paid only when it has fallen.
- Drawn standing on top of the drum: its foot is at height `BASE_LIFT = 26` over the ground (`onDrum`); on the ground
  if the base is gone (old saves only). No shadow of its own. `sortY: 0.5` so it sorts just after the base.
- Falls only via `chopDrum` (section 6.5): topple with `len 58`, `r 14`, `lift 26` (its foot stays up on the plinth
  while the top comes down).
- It is in `shooters()` like any tower (`h = 16 + 20 + 6 = 42`, at y + 20): arrows and bolts.

### 3.6 `castle_base` (plinth + drum under the keep's tower) → `cs.base`

- 40 x 40, solid, hp 800 (for show: `p.hp = maxhp * remaining wedge hp / (16*150)`), `rubbleN: 4`, lift 26. Value pts
  450, venge 0.175, chaos 2. Share 0. `onHit: baseHit`.
- Geometry: a square **plinth** 40 x 40 and `PLINTH = 12` tall (top is keep lead roof with an ink border, face is
  ashlar with two lit 2 x 5 slits at x 4 and x 34), carrying a round **drum** radius `DRUM_R = 19`, `DRUM = 14` tall
  (same stone shading as a tower, crenellated rim, flagstone top), centred on the plinth.
- State the renderer must show: `p.cuts` (array of `SECT = 16` numbers, each starts at `SECT_HP = 150`; a wedge is
  **gone when `cuts[k] <= 0`**; may be undefined = all intact), `p.lastCut`, `p.felled`, `hitT`.
  Wedge k spans angles `k/16*TAU .. (k+1)/16*TAU` measured with `atan2(dy, dx)` in world space (0 = +x/east,
  PI/2 = +y/south) about the prop centre.
- 2D (`drumSprite`, castle.js:907; `drawBase`, castle.js:1004): one cached sprite per 16-bit mask. A cut wedge removes
  that slice of the drum (top and face). Where a cut exposes the inside and drum remains behind it, the keep's rooms
  show (4 rooms of 10 x 14 bent round the cylinder). Ragged dark edge where the cut starts. Under each cut wedge a
  mound of drum debris lies on the plinth roof (`drumDebris`: gravel `STONEP` + `#2a2620`, ~5 lumps per wedge,
  a timber `#6e4a2a / #5a3a22` every third wedge), spilling to `R + 4`, clipped to the plinth square. Shadow: 30% dark
  40 x 40 rect offset (+6, +3).
- Gone when all 16 wedges are cut: replaced by `castle_plinth`.

### 3.7 `castle_plinth` → `cs.plinth` (created by `addPlinth` when the tower is felled, `sortY: 20`)

- 40 x 40, solid, hp 1100, rubble `castle_rubble` x 10, value pts 300, venge 0.1. Share **15%, counted by damage**
  (`SHARE.plinth * (maxhp - hp)/maxhp`). `onDown: plinthDown`.
- 2D (`plinthSprite`, castle.js:844): the same square plinth, with a ragged round mound of the drum's stone heaped on
  its roof (`HEAP = 10` px high, radius ~17, ~34 lumps with ink outlines, 3 timbers 10 px long). Stages 1/2: 4/8
  cracks down the face and chunks out of the roof edge, slits go dark.
- Down: `plinthDown` pushes a 40 x 40 ruin, 10 more `castle_rubble` on a ring radius 14..28, 14 dust puffs, shake 0.45.
  (Plus the 10 from `rubbleN`: 20 rubble in all.)

### 3.8 `castle_stump` (old saves only) and `castle_rubble`

- `castle_stump`: `r: 19` (round), solid, hp 1400, rubble x 6. Draw = `drumSprite(mask, stump = true, back = p.back)`:
  the base as above plus 5 cracks and, on top, a broken ring of the tower's own wall (`STUB = 6` px high, radius 13,
  jagged top), complete on the uncut side. `stumpDown` → `addPlinth`, 18 dust, shake 0.5. Support it with the base
  model plus a stub ring; low priority.
- `castle_rubble`: `r: 3`, `push: true` (starts in state `'down'`, the boss shoves it: `vx, vy`; can be picked up:
  `state 'carried'`, drawn in the boss's mouth by `drawCarried`), `fill: 2` (fills moat cells when it slides into
  water, then `gone` with a splash). 2D: `rubbleSprite(h, seed % 4, big = seed % 5 === 0)`: 5 (7 if big) grey lumps
  1..2 px with ink outlines in a 9 x 7 (11 x 9) sprite, drawn at (x - 4, y - 3). 4 variants x 2 sizes.

### 3.9 Interior rooms (seen through breaches; `paintRoom`, castle.js:539)

Which room: `roomOf(p) = ((gc*3 + gr*5) % 8) * 2 + (gc % 3 === 0 ? 1 : 0)`; the low bit adds a cross-wall at the
left. Eight features (tall version, in the keep; the wall version is a 5 px strip of the same idea): 0 table with a
candle + wall torch, 1 doorway lit from beyond, 2 bed (red blanket, linen pillow) under a window, 3 bookshelves,
4 barrels under a red-and-gold banner, 5 a burning hearth, 6 a stair going up + torch, 7 armoury (two spears, a blue
shield, torch). All dark, torch-lit. This is pure dressing: in 3D a handful of interior "room box" inserts chosen by
the same formula is enough.

### 3.10 City kinds used in the yard (defs city.js:49-62; art city.js:429-760; full detail in the city survey)

| kind | size | hp (def) | flags | states / look |
|---|---|---|---|---|
| `city_house` | def 30 x 24 (here 34 x 24, 34 x 22) | 300 | solid, stone (`STONE`), rubble `city_rubble` x 2, `onDown: ruinOf` | roof seen from above filling the plot (slate, or tile when `v === 2`), a 7 px front wall on the south with door and windows, chimney. Stages 0..2 (`paintDamage`). Down → `gone`, leaves a ruin (`ruinSprite`: wall stubs round the plot) |
| `city_chapel` | 42 x 48 here | 560 | solid stone, rubble x 4 | slate roof, 9 px front, 14 x 14 bell tower at the west end with a pyramid roof and gold finial. Ruin shows the interior (flagstones, pews, altar, broken glass: `paintInterior`) |
| `city_shop` | 30 x 24 here | 190 | solid, **flammable** (`TIMBER`), burnTime 9 | shingle roof, plaster front, shop awning. Down → state `'down'`: `wreckSprite` (roof patches, beams, plaster bits over the plot), can still burn; burnt → gone + ash |
| `city_pub` | 30 x 24 | 220 | solid, flammable, burnTime 8, spread 0.4 | thatch roof, hanging sign `#c8962a` |
| `city_inn` | 40 x 44 here | 380 | solid, flammable, burnTime 12, rubble x 3 | tile roof, two chimneys, sign `#8a2a22`; ruin shows interior |
| `city_fountain` | r 8 | 260 | solid stone, rubble x 3 | 18 px stone basin, water `#2e5a72 / #346680`, animated spout (4 pixels `#bfe8ff / #7fc0e0` at 6 fps); stage > 0: two cracks; round ruin ring |
| `city_tent` | 14 x 10 | 1 | flammable, burnTime 3 | striped ridge tent, 4 colourways `TENT` = red/cream `#a8302a/#e2d6b8`, blue/cream `#2e5a9a`, green/cream `#3e7a3a/#e8dcb8`, gold/maroon `#c8962a/#6a2a1e`; down = flattened striped cloth 16 x 8 |
| `city_stall` | 10 x 6 | 1 | flammable, burnTime 3 | two crates and a barrel with apples; down = scattered planks and fruit |
| `city_lamp` | r 1.5 | 1 | not solid, not flammable | 6 px ink post, 3 x 3 lantern head, flickering flame pixel `#f4c860 / #e8a040`, faint 7 x 6 glow `#ffd070` alpha 0.12; down → gone |

Burn tint for these: `#1a120c` at alpha `min(0.85, burnT/burnTime * 0.95)`; white flash on `hitT`.

---

## 4. Critters (none of its own; city.js:64-68)

| kind | def | behaviour | 2D look | corpse |
|---|---|---|---|---|
| `city_folk` | `human: true, r 2, hp 15, spd 12, flee 34, fear 44, raise: 'skeleton'`, value pts 35 | generic critter AI (props.js `updateCritters`): wanders, `scared > 0` / `bolting` flees the boss; fields `x, y, fx, moving, walk, scared, hitT, col` | 3 px wide, 4 tall: 2 ink feet (2 run frames), 3 x 2 tunic in `FOLK[col]` = `#7a3a2a #3a5a7a #5a6a2a #8a6a3a #6a3a6a #9a8a6a`, skin head `#e8b48a`; **arms thrown up** (2 skin pixels above the head, alternating) while scared/bolting; white when `hitT > 0` | `drawFolkBody`: 5 px blood line `#7a1a14`, 3 px tunic lying flat, 1 skin pixel |
| `rat` | `r 1, hp 4, spd 7, flee 42, fear 30`, value pts 15 | scurries along wall feet | 3 x 1 body + head, ear, pink tail `#c98a8a`; black `#1c1a1c/#3a363a` or brown `#5a3c26/#7a5636` (`col`); stretches 1 px when running | body line, pink feet up, 1 blood pixel `#a3201a` |

16 folk and 10 rats in all.

---

## 5. Special units

### 5.1 The king (`api.king` → `spawnKing`, world.js:1703; `CLASS.king`, world.js:131)

- One unit, own party (`p.king = true`, type `'dungeon'`, `p.post`). `cls: 'king'`, `role: 'king'`, `col: 'gold'`,
  **hp 30**, spd 14, no damage, never fights (`engage` skips him). `u.king = true`, `u.state = 'post'`,
  `u.post = { x: 160, y: 190 }` (on the keep's south steps: `ky = Y0 + 12*C = 184`, post at `ky + 6`).
- Behaviour (world.js:2027-2038): stands at his post. When the boss is within 70 px he shuffles directly away from it
  (step `(70 - db) * 0.6`), clamped to post ±34 px in x and ±22 px in y; within 44 px he barks from
  `BARK.king = ['GUARDS!', 'NOT THE FACE', 'I AM THE KING', 'SOMEONE DO SOMETHING', 'MY ARMOUR!', 'I PAY YOU PEOPLE', 'PROTECT ME']`.
  After the win he flees like everyone (`sendHome`); `k.gone` also ends his part.
- Dies to anything: stomp, swipe, fire, a toppling tower, trample, and `updateKing` (castle.js:293) kills him the moment
  he is within `b.r + 3.5` of the boss. On death (`cs.kingDone`): score `+round(5000 * g.mult)`, gold text `+N` at
  (x, y - 12), 18 particles (`spark`, every third `blood`), sound `crunch`, banner `THE KING IS CRUSHED` /
  `+N. THE ARMOUR WAS MOSTLY GOLD LEAF.` (4 s). Achievements `REGICIDE`, `SHAH_FLOOR_MAT`.
- 2D look (`drawUnit`, render.js:1015-1025): a hero sprite 3 px wide and **3 px tall** (as tall as a tank), body gold,
  skin head, a red cape `#8a1e18` 1 x 3 behind him plus a cape pixel at the heel, darker gold side `#c8962a`, highlight
  `#fff2b0`, a white glint pixel that flashes when `floor(g.t*2.3 + u.id) % 5 === 0`, and a 3-point gold crown with a
  red stone `#e0403a` two rows above the head.
- Corpse: the generic hero corpse (`drawCorpse`, render.js:1256) in gold: a 3 px gold bar, skin pixel, blood; squashed
  variant gets a blood pool.
- Can be raised by the Necromancer ability as add `skel_king` (`BONE KING`, hp 60, r 2, spd 22, dmg 0, world.js:102):
  a trophy that just heels the boss. Sprite 5 x 5 (render.js:1136): crown `Y C Y` (gold, red stone), bone skull, gold
  plate with red cape column on one side, bone legs, same white glint.

### 5.2 The garrison (`manCastle`, castle.js:241, run on the first `update`; `api.garrison` → world.js:1677)

Ordinary heroes (the classes, pets and 3D models from Level 1) standing at posts in a loose block
(`u.state = 'post'`, `u.post`), facing the boss's side. They engage when the boss comes within `guard` px of any of
them or they are hit, then fight with no leash.

| group | where | size | guard | power |
|---|---|---|---|---|
| one per outer tower (9) | `freeSpot` near `tower centre + dir-to-(160,204) * (w/2 + 16)`, courtyard side, `p.tower = t` | 5 | 52 | 1.6 |
| bridge landing | near (162, 360) (outside the gate, north of the moat) | 5 | 52 | default (~2.68) |
| west wall | near (74, 258), in the yard | 5 | 52 | default |
| east wall | near (246, 150), in the yard | 5 | 52 | default |
| `cs.raid`: the 40-man | (160, 206), 8 columns x 5 rows, spacing 5 x 4 | 40 | 58 | 2 |

5-man block: 3 columns, spacing 6 x 4.8. Warlocks (and hunters in 5-mans) bring pets, also posted.
- `towerFell` (castle.js:281): when a tower with a garrison falls, members within `w/2 + 22` of it die (9999), the
  rest `scatter` (flee); bark `RUN!!!` or `NOPE`; gold text `GARRISON CRUSHED` / `GARRISON ROUTED` at (t.x, t.y - 22).
- `evacuate` (castle.js:267): an outer tower under 35% hp sets `t.evac = true` once: 3 hunters without pets appear at
  the tower's foot (`comp: ['hunter' x3]`, guard 400 = effectively engaged at once, spread 4), bark
  `ABANDON THE TOWER!`, gold text `THE ARCHERS FLEE THE TOWER` at (t.x, t.y - 26). The tower then shoots bolts only.
- The director still sends 5-mans and riders all level, and in `'timed'` mode a raid when none is up, 55 s in and
  every 110 s (25, then 40 on every third: world.js:1530).

### 5.3 The castle shoots back (`shooters(g)`, castle.js:1137; sim in world.js:812-910)

- Every standing `castle_tower`: `{ x: p.x, y: p.y + p.h/2, h: 16 + p.h/2 + 6, kind: p.evac ? 'bolt' : 'both' }`
  (h = 37 for a 30 px tower, 42 for a 40 px one).
- Every standing `castle_wall` within 100 px of the boss on both axes: `{ x: p.x, y: p.y + 5, h: 17, kind: 'arrow' }`.
- `SHOT.arrow = { spd 115, grav 240, dmg 9, every 0.5, spread 0.2, range 96, stick 4, lie 9 }`,
  `SHOT.bolt = { spd 80, grav 130, dmg 380, every 11, spread 0.14, range 230, pin 10, lie 14 }`. Arrows when the
  nearest shooter is closer than 96; bolts only when the nearest is 96 or further.
- In flight: `g.shots[] { kind, x, y, z, vx, vy, vz, a, t }`: **a true 3D arc already** (z = height, starts at the
  shooter's `h`). 2D draws a ground shadow and the shaft raised by z. Arrow: 4 px, head `#c8ccd4`, shaft `#8a5a36`,
  fletching `#e8e0cc`. Bolt: 11 px with a 3 px ink outline, iron head `#aeb4c0`, shaft `#7a5232`, fletching `#e8e0cc`.
- Hits: arrows stick in the boss (`b.arrows[] { lx, ly, a, t, life: 4 }` in the boss's frame, max 14; 4 px shaft
  `#6e4a2a` with pale end, fades in the last 0.5 s). A bolt pins the boss: `b.pinned = 10`, `b.pin = { lx, ly, a }`,
  red text `PINNED! ROAR TO TEAR FREE`, the boss struggles (`b.struggle`, dust puffs) until 10 s pass or it Roars
  (cream text `FREE`); drawn as a thick shaft through the body into the ground, in two halves under/over the boss
  (`drawPin`, render.js:1405).
- Misses: `g.stuck[]`. `surface()` (castle.js:1148): `'water'` in the open moat (splash particles only), `'hard'`
  inside x 36..284, y 60..348 (arrows clatter: `flat: true`, slide and spin 0.35 s, lie 9 s; 2 sparks), `'soft'`
  elsewhere (stick in at their pitch: `{ a, pitch }`; bolts buried a third, dust, shake 0.18). Fade over the last 1 s.
- Sounds: `bow`, `ballista`, `thunk`, `pinned`, `clatter`, `boltland`.
- No siege machine or archer is drawn on the walls in 2D; shots simply leave the wall top. A 3D port may add a
  ballista model on each tower top and tiny archers on the walk as dressing, but nothing in `g` describes them
  (aim them at `g.boss`; recoil when a new entry with that origin appears in `g.shots`).

---

## 6. `update(g, dt, api)` (castle.js:429-497) and scripted events

No cutscene (`g.scene` is never set here). In order each step:

1. **Man the castle** once (`cs.manned`), section 5.2.
2. **Banner** 4.5 s after the level starts (`g.t - g.levelT0 > 4.5`, once: `cs.kingSaid`): `THE KING IS AT HOME` /
   `GOLD ARMOUR. VERY SHINY. VERY THIN.` (3.4 s).
3. **Hero steering**: `steerHeroes(g, dt, g.map.canals)` slides heroes along the moat bank to the bridge or a filled
   run; `steerThroughWalls` walks heroes on the wrong side of the curtain wall round the outside (corners `RING`:
   (301,42) (301,366) (19,366) (19,42)) to the nearest breach (`openings(g)`: runs of columns/rows where both blocks
   of the wall's thickness are down) and through it. Pure sim; nothing to draw. Note the **gate is not an opening**.
4. `towerFell` for each newly fallen tower; `evacuate`; `updateKing`.
5. **Topples** (`cs.topples`, pushed by `towerDown`):
   - `t.t` 0 → 0.42 s: the tower is in the air. 2D `over()` (castle.js:1111) draws `n = ceil(len/3)` stacked discs from
     the foot to the top: with `e = (t/0.42)^2`, disc i is at ground distance `(i/n)*len*e` along `ang` and height
     `(1 - e)*(16 + i*0.6)*(i/n) + lift*(1 - e*i/n)`; radius `max(3, r - 2 - i*0.12)`; grey `STONEP[2|3]` with an ink
     ring and a light blob upper-left; the last disc is the roof colour (`#4f6072` slate cone, `#9a4028` donjon tile,
     `STONEP[4]` flat). In effect: **a rigid cylinder rotating from upright to flat about its foot in 0.42 s with
     quadratic ease-in** (the donjon pivots at height 26 on the plinth and its foot slides down).
   - at 0.42 s (`t.hit = true`): shake 0.55, sound `collapse`. Along the line from `r*0.6` to `len` every 4 px: solid
     props touched (radius 7) take 420 (520 donjon) with direction `ang`, non-solid ones are knocked down, units
     within 9 take 180, 2 `dust`/`splinter` particles per step. `castle_rubble` every 9 px from 35% of `len` to the
     end. If the point at 85% of `len` is in open water: `fillWater(…, 3)` (a tower felled across the moat bridges it).
   - afterwards, forever: the fallen-tower heap (`fallenTower`, castle.js:777, drawn in `under()`), **angle quantised to
     1/16 turn**: blocks 2..3 px in a strip from the foot to `len`, 14 px wide tapering to 10, ink shadows, and for a
     cone roof 9 roof-tile shards at the far end plus the finial pixel 4 px beyond. 3 seeds.
   - A felled tower can knock the next one down: chain topples.
6. **Dust** (`cs.dust`, max 60): squares `#b4a27c`, size `2 + t*4` px, alpha `(1 - t/life)*0.5`, drifting with
   velocity damped by 0.96 per step. From `blockDown` (6 per block, life 0.8..1.4), `plinthDown` (14), `stumpDown` (18).
7. **Chopping the drum** (`baseHit` castle.js:117, `chopDrum` castle.js:137): a hit on `castle_base` with travel
   direction `ang` damages the wedge facing the attacker (`sectorOf(ang + PI)`), or the nearest wedge still standing
   (searching outward ±1..8). Per hit: 3 `dust`/`splinter` particles from the drum rim at that wedge (at height
   `PLINTH`), sound `thump`; when a wedge breaks: 10 particles, `crunch`, shake 0.15, `p.lastCut = k`. When all 16
   are gone (2400 damage in all): `p.felled = true`; the base is knocked down toward the middle of the last wedge
   cut (`ang = (lastCut + 0.5)/16 * TAU`), `castle_plinth` is added, the donjon tower is knocked down the same way
   (topple, 45% paid), shake 0.6, gold text `TIMBER!` at (x, y - 46) for 2.2 s.
8. **Win test**: `cs.share = castleShare(g)` = Σ share x `downFrac` (blocks count by hp lost, the donjon only once
   fallen, plinth by hp lost). `SHARE = { tower: 0.10, keepTower: 0.45, plinth: 0.15, base: 0, house: 0.03,
   wallSeg: 0.01, gate: 0.02, keep: 0.01 }`; totals: towers 90%, keep tower 45%, plinth 15%, buildings 21%, walls 70%,
   gate 2%, keep blocks 80% = 323%.
   - past 90% and keep down → `cs.won = true; api.win(g)`.
   - past 90% with the keep up → banner `SEIZE YOUR VENGEANCE!` / `DESTROY THE KEEP!` (3.6 s), repeated every 25 s.
   - keep down but not past 90% (once) → banner `THE KEEP TOWER IS DOWN` /
     `NOW THE REST. {pct}% DOWN, MORE THAN 90% WINS.`
9. **After the win** (`cs.won`): every 0.09 s one random standing castle block is knocked down at a random angle
   (towers topple, blocks puff dust and leave ruins and rubble). The scene changes ~6 s later, so about 65 blocks
   go; the castle visibly collapses behind the fleeing heroes. All banners here are ordinary `g.banner`.

### 6.8 How the game ends from here

- `winGame` (world.js:1856): `g.won`, `g.winT = 0`, `g.dir.final = true`, achievements (`LEVEL_7`, NG+ ones), banner,
  `g.events.push('clear')`, `sendHome` (all heroes `flee` to the nearest edge of the **2D view**, riders `leave`).
  Wall shots stop (`!g.won`). At `g.winT > 6`: `g.events.push('won')` once.
- main.js:782 `'won'` → `gameWon()` (main.js:365): save cleared, New Game+ unlocked, music scene `'ending'`,
  `mode = 'ending'`, `ending = createEnding(g.look)`.
- `createEnding(look)` (world.js:3203): **a fresh Level 1 game** `createGame(11, look)` (seed 11: The Clearing, rocks A
  and B, the henge), nobody spawns (`dir.final`). Boss starts off the lower right at `(W - 8, H - 26) = (312, 154)`,
  face `1.2 PI`. `e.end = { wp: [{250,134}, {B.x+40, B.y+22}], t, phase, caption, capT, hearts: [], at, done: false,
  side, patT, heartT }`.
- `endingStep(e, dt)` (world.js:3212) drives the normal `step` with synthetic input. Phases:
  1. `walk`: a slow amble (pace 0.55 then 0.7) via the waypoints to rock B. Captions by time, `ENDING_LINES`:
     0 s `THE KINGDOM IS RUBBLE.`, 2.8 s `THE HEROES HAVE ALL LOGGED OFF.`, 5.6 s `AND AT LAST, THE LONG WALK HOME.`
  2. `other` (arrived at B, stands `B.x + 15, B.y + 3`): caption `OTHER ROCK!`, 6 hearts, a Shake, sound `buy`; looks
     at B for 2.6 s.
  3. `cross`: caption `NOW, WHERE IS...`, runs to A with `b.haste = 0.5` (zoomies).
  4. `rock`: caption `ROCK!!`, 9 hearts, Shake, `buy`; looks at A 2.6 s.
  5. `home` (loops forever): caption `TOGETHER AGAIN. AS IT SHOULD BE.`; the boss dashes between the rocks at
     `haste.boost = 3.2`, patting each (0.22 s pause, 4 hearts, Shake), plus one heart every 0.11 s; after 5.5 s the
     caption becomes `THE END. (LUMBER ON, BOSS!)`.
  Hearts: `{ x, y, vx, t }`, spawn within ±9 px of the boss at y - 8..-14 (staggered by 0.18 s via negative `t`),
  rise 9 px/s, drift `vx` ±4, live 2.4 s, fade over the last 0.8 s. 2D heart: 5 x 5 px, `#e2486a` with a `#ffd0dc`
  highlight and ink outline (main.js:791-800). Texts, barks, banners and thoughts are cleared every step; hp is held full.
- Presentation (`paintEnding`, main.js:792): the bare scene (no HUD), letterbox bars `#0a0806` sliding in over 1.2 s
  (16 px top, 22 px bottom of 180), a warm wash `#ff9a4a` at alpha `min(0.32, t*0.012)`, the caption typed out at
  28 chars/s centred at y = H - 15 in cream, `CLICK TO SKIP` top right after 2 s (grey `#6b665c`), and in `home`,
  `ANY KEY TO CONTINUE...` bottom right fading in 5 s into the loop (`ENDING_PROMPT = 5`, over 1.5 s).
- Input (`endingDone`, main.js:379): before `home`, a press after 1 s jumps to `home` (boss placed between the rocks,
  facing south); in `home`, a press after 0.5 s → `showWon()`: `mode = 'won'`, the DOM card `#won` (score, time,
  best, New Game+), while the ending keeps looping behind it with only the warm wash (no bars or caption).
- For the 3D port: the ending is the existing 3D Level 1 scene driven by `createEnding`/`endingStep` instead of
  `step`, plus heart sprites, letterbox, caption and wash on the overlay. `main3d.js` currently replaces this point
  with the "DEMO COMPLETE" panel, so the whole `ending` / `won` flow has to be ported from main.js.

---

## 7. Art: ground, under, over, lighting

`canopy: false` (no tree canopy layer), no `decorate`, no weather of its own, no night tint. Ground is one 320 x 452
picture built once (`makeGround` → `ground()`, castle.js:1048).

### `ground(ctx, m, h)`

- **Courtyard and everything under the castle** (x 40..280, y 64..344): zone 1 flagstones from `paintGround`
  (city.js:794): slabs 8 x 7 px in a brick bond, mortar `#33302a`, slab colours
  `FLAG = #4e4a42 #5e594f #6a6559 #777164 #847d6e`, darker "grime" patches from `vnoise(x/22, y/22) < 0.32`. This is
  also what shows under fallen blocks (beneath the ruin sprites).
- **Road** (x 140..183, y 396..452, south of the moat): zone 0 cobbles: stones 5 x 3 px,
  `COBBLE = #3c3933 #48443c #534e45 #5e584d #6a6356`, mortar `#33302a`; 1 px dark edge lines `#2a2723` at x 140 and
  x 183 from y 399 down.
- **Grass** everywhere else (north strip y 0..64, the 40 px margins west and east, the 34 px berm between wall and
  moat y 344..378 including in front of the gate, and both sides of the road): `GRASS = #24331d #2c3e23 #364b2a
  #425a31` from two octaves of value noise + checker dither; 400 hashed tufts `#56763a / #6c8f46`, every 7th with a
  flower pixel above it (`#f4ecd2` cream or `#e8d23a` yellow). South of the moat a worn **dirt track** speckles the
  grass beside the road (within ~30 px of x = 162, wandering `sin(y/20)*4`, denser near the middle):
  `DIRT = #3f3222 #54432d #6a5538`.
- **Moat banks**: two 3 px kerb strips, y 375..377 and 396..398, full width: `#8d8878` with a `#6e6a5e` outer line
  and `#3a3833` joints every 8 px.
- **City wall tops** down both map edges south of the moat (`sideWall`): x 0..4 and x 315..319, y 399..452, stone
  `STONEP[3/4]`, merlons on the inner column (3 on / 3 off), a 2 px shadow beside them. (The level sits inside the
  city's walls; the castle front seen from level 6 is `castleFront` in city.js.)
- Nothing is painted for "distant hills"; the north edge is plain grass to y = 0.

### Water (`drawWater`, render.js:302), drawn after the ground

Open cells: 6 px checker `#2a4a5e / #2e5266`, a 2 x 1 ripple glint `#5f8ea6` on ~20% of cells re-rolled 3 times a
second, a 1 px dark lip `#16262e` on the north bank. Filled cells: 6 rubble bits (`#6b6c63 #55564f #7a5a3a #8f8f84
#5a3d29 #3f403a`) under a 35% dark-blue veil.

### `under(ctx, g, h)` (below every sprite)

- **Drawbridge**: sprite 36 x 22 at (144, 376): planks running north-south, `#7a5030` (west half) / `#6a4428` (east
  half), dark gaps `#3a2414` every 4 px, cross battens `#5a3a22` every 6 px with iron studs `#a9b4c2` near each edge,
  ink side rails and south edge, two chains `#55564f` (dotted lines 3 px in from each side). Static; always down.
- **Ruins**: for every `g.ruins` entry (castle blocks *and* the yard's city buildings: the castle's `under` uses
  `ruinField` for all of them, not the city's `ruinSprite`): a footprint `w + 4` x `h + 4` of grit
  (`#3a342b / #4a4236`, ~55% coverage, ragged edge) with `w*h/14` small broken stones (`STONEP[2..4]`, 1..2 px, dark
  shadow `#1c1814`). 4 variants (`seed % 4`).
- **Fallen towers** (`cs.topples` with `hit`), section 6.5.

### `over(ctx, g, h)` (above every sprite)

Towers in mid-fall and `cs.dust` (section 6.5, 6.6).

### Draw order facts

Props sort by `p.y + p.h/2 + (p.sortY || 0)` (their south edge); `down` props sort at `y - 40` (under everybody).
Units behind a wall are hidden by its face only as far as the sprite's lift reaches. Generic `drawFlames` runs on any
burning prop. Scorch marks: `g.ashes` stamped into a persistent ground layer.

---

## 8. 3D asset list

Sizes are world px (1 px = 1 three unit). **Heights are anchored to the sim**: wall shooters fire from z = 17 and
tower shooters from z = 37 (42 for a 40 px tower), so wall walks should sit near 14..17 and tower tops near 34..40 or
arrows will leave from thin air. 2D lifts (7 / 12 / 16) are foreshortened and too low for a 3/4 camera. Footprints
must stay exact (collision is the 2D rectangle).

| # | asset | kind / source | footprint x height | variants | states (swap or morph) | animation |
|---|---|---|---|---|---|---|
| 1 | Curtain wall block | `castle_wall` | 10 x 10 x ~15 | 4 (`seed % 4`: plain, moss, slit, plain) | damage 0/1/2; per-side edge 0 joined / 1 battlement / 2 broken → build modular: core block + 4 optional merlon strips + 4 optional broken-edge caps; breach insert showing a room | none (hit flash + 1 px shake in engine) |
| 2 | Keep block | `castle_keep` | 10 x 10 x ~24, lead roof top | 4 (v 1 lit slit) | as wall; neighbour-of-donjon rule | none |
| 3 | Room inserts | `paintRoom` | fit inside a wall block (~8 x 6 x 8) and a keep block (~8 x 6 x 12) | 8 features x optional cross-wall | static, dark, emissive torch/hearth | optional torch flicker (shader) |
| 4 | Gatehouse | `castle_gate` | 20 x 20 x ~15 (arch, shut doors, portcullis, battlements N + S) | 1 | damage 0/1/2; burning (darken + flames); gone | none |
| 5 | Round tower, flat top | `castle_tower` roof `flat` | dia 29 (and one dia 39) x ~36, crenellated walk, trapdoor | sizes 30 and 40; `banner` on/off (red banner with gold crown, south face) | damage 0/1/2 (cracks; stove-in top + bite in wall) | topple (engine: rigid rotate 0 → 90 deg in 0.42 s, ease-in quad, about the foot along `fallA`); banner sway optional |
| 6 | Round tower, cone roof | `castle_tower` roof `cone` | dia 29 x ~36 + slate cone ~14, gold finial | 1 (4 corners) | damage 0/1/2 | topple |
| 7 | Keep tower (donjon) | `castle_tower` + `donjon` | dia 28 x ~40 + red tile cone ~16, gold finial, lit slit; stands on the drum | 1 | damage stages exist but are unreachable in practice (cannot be hit while the drum stands) | topple from height (pivot on the plinth top, `lift`) |
| 8 | Plinth | part of `castle_base` and `castle_plinth` | 40 x 40 x ~22, lead roof top, two lit slits | 1 | clean (under drum) / damage 1 / 2 (cracks, chipped roof edge, dark slits) | none |
| 9 | Drum, 16 wedges | `castle_base` | radius 19 x ~22, crenellated rim; **16 separate wedge meshes** (22.5 deg each, wedge k centred at `(k + 0.5)/16 * TAU`) + inner core showing rooms | 1 | each wedge shown while `cuts[k] > 0`; per cut wedge a debris mound on the plinth roof | chip burst particles per hit (engine) |
| 10 | Drum-rubble heap | on `castle_plinth` | mound radius ~17 x ~10 high, stone lumps + 3 timbers | 1 | present for the whole life of the plinth | none |
| 11 | Tower stub ring | `castle_stump` (old saves) | ring radius 13 x 6, jagged | 1 | optional / low priority | none |
| 12 | Castle rubble | `castle_rubble` | r 3 (pile ~7 x 5 x 3), big ~9 x 7 x 4 | 4 x 2 sizes | on ground, sliding (`vx, vy`), carried in the boss's mouth, gone (splash) | none |
| 13 | Ruin footprint | `g.ruins` | decal/low mesh: 14 x 14, 24 x 24, 34 x 34, 44 x 44 and building sizes (generate procedurally from `w, h, seed`) | 4 | static | none |
| 14 | Fallen tower heap | `cs.topples` after `hit` | strip 46 (58) long x 14 wide x ~4 high, rotated to `ang` (2D snaps to 16ths; 3D can use the true angle) | flat / slate cone shards / tile cone shards; 3 seeds | static | none |
| 15 | Drawbridge | `under()` | 36 x 22 deck + 2 chains up to the gate towers | 1 | static | none |
| 16 | Moat water | `g.water` v 1 | strip 320 x 18, banks 3 px each side | 1 | animated surface; cells with v 2 outside x 144..180 = rubble fill (item 17) | ripple shader |
| 17 | Moat rubble fill | `g.water` v 2 | per 6 x 6 cell causeway piece | 2..3 | appears as cells fill (`g.waterDirty`) | none |
| 18 | Ground | `ground()` | 320 x 452: flagstone yard 240 x 280, cobbled road 44 x 56, grass, dirt track, kerbs | 1 (procedural texture or tiles) | scorch decals from `g.ashes` | grass sway outside the walls |
| 19 | City side-wall tops | `sideWall` | 2 strips 5 x 53 (x 0..5, 315..320, y 399..452), crenellated, taller than the road | 1 | static | none |
| 20 | Backdrop | not in 2D | beyond y < 0 and the map edges: something to look at from a 3/4 camera (hills / sky / city roofs to the south) | 1 | static | clouds |
| 21 | Yard buildings | `city_house` x2, `city_shop` x2, `city_pub`, `city_inn`, `city_chapel` | see 2.4 (walls ~12..16 high + roofs; chapel bell tower) | per city survey (`v = seed % 3`) | damage 0/1/2, burning, wreck (timber ones, state `down`), ruin | none (flames in engine) |
| 22 | Yard dressing | `city_fountain`, `city_tent` (4 colours), `city_stall`, `city_lamp` | r 8; 14 x 10; 10 x 6; post 6..8 high | per city survey | up / down / burning / gone | fountain spout, lamp flicker |
| 23 | Townsfolk | `city_folk` | ~5 tall | 6 tunic colours | alive, scared (arms up), corpse | idle, walk, run_panic, death |
| 24 | Rat | `rat` | ~3 long | 2 colours | alive, corpse | scurry, idle |
| 25 | The king | unit `cls: 'king'` | ~7 tall (a little taller/stouter than a hero), gold plate, crown with red stone, red cape | 1 | alive, fleeing, dead (flattened: gold-leaf pancake), glint | idle (fretting), walk (shuffle away), cower, death/squash |
| 26 | Bone King | add `skel_king` | ~6 tall skeleton with crown, gold plate, cape | 1 | follows the boss | idle, walk |
| 27 | Arrow / ballista bolt | `g.shots`, `g.stuck`, `b.arrows`, `b.pin` | arrow ~4 long, bolt ~11 long with iron head | 2 | flying (orient along velocity incl. `vz`), stuck in ground at `pitch`, lying flat and spinning, stuck in the boss, pin through the boss | none |
| 28 | Ballista + wall archers (dressing) | not in `g` | ballista ~8 on each tower top; archers optional | 1 | hidden when the tower has `evac` (archers) / is gone | fire recoil |
| 29 | Effects | `cs.dust`, parts `dust` / `splinter` / `spark` / `blood` / `splash`, flames, `TIMBER!` text | dust puffs `#b4a27c` growing 2 → 6+ px | engine | per section 6 | engine particles |
| 30 | Ending | reuse Level 1 scene | hearts (5 px, `#e2486a`), letterbox, caption, warm wash `#ff9a4a` | 1 | phases of `e.end` | boss reuses walk / shake; "pat" = shake |

Heroes, pets, riders, boss: existing Level 1 GLBs (garrisons are ordinary heroes; the evacuated archers are hunters).

Rough count: **14 new castle-specific models** (items 1-12, 14, 15), **1 new character** (king) **+ 1 add** (Bone
King), 2 projectile models, ~4 procedural/engine pieces (ruins, moat, ground, side walls, backdrop), and the city set
shared with level 6 (7 building types + 4 dressing props + 2 critters).

Instance counts at level start: 140 wall blocks, 80 keep blocks, 9 outer towers, 1 donjon, 1 base, 1 gate, 7
buildings, 5 tents, 5 stalls, 8 lamps, 1 fountain, 16 folk, 10 rats, ~101 posted heroes (12 x 5 + 40 + king) plus pets.

---

## 9. Risks and open questions

1. **Per-block walls with neighbour-dependent looks.** 220 blocks each need the edge mask recomputed when a neighbour
   changes (2D re-keys a cached sprite every frame from `edges()`). In 3D: instanced modular parts, updated when
   `g.propsDirty` or a block's stage/state changes. `edges` and `standing` are not exported from castle.js; reimplement
   them on the 3D side from `g.cs.cell`, `g.cs.orig`, `g.cs.base` (rules in 3.1), or derive from `g.props`
   (`gc`, `gr`, `gn`, `castle`).
2. **Occlusion.** In 2D you see over everything; in a 3/4 camera a 15-high south wall and 36-high towers hide the yard
   behind them, the heroes posted at tower feet, and the boss when it is north of a wall. The keep (24 high, 120 wide)
   hides the area north of it, where the north tower and wall still have to be wrecked. Needs a steeper pitch on this
   level, cut-away/fade of walls between camera and boss, or an X-ray silhouette. The king stands directly south of
   the keep, so he is fine.
3. **Heights vs the sim.** Shot origins use fixed heights (17 wall, 37/42 towers) and `SHOT_TALL = 15`; the donjon
   draws at lift 26 + 22. Pick 3D heights to match the shot origins, not the 2D lifts.
4. **The donjon is narrower than its footprint** (dia 28 on a 40 x 40 cell block), stands on the drum (dia 38) on the
   plinth (40 x 40). Collision is the 40 x 40 square for base, tower and plinth alike. `cs.cell` for those 16 cells
   points at the tower, not the base.
5. **Wedge cuts**: 65 536 masks in 2D via cached sprites; 3D needs the 16-wedge model. The 2D "rooms inside the drum"
   is an image bent round a cylinder: replace with a dark inner core with a few lit details. Wedge angles are world
   angles with y pointing south; with world y → three Z, a wedge at angle a sits at `(cos a, sin a)` in X/Z; mind the
   `rotation.y = -angle` convention from SPEC.md.
6. **Topple**: `over()` fakes a falling cylinder with stacked discs and a fake lift. In 3D rotate the real tower mesh
   about its foot toward `fallA` over 0.42 s (`e = k^2`), then swap to the heap. The prop is already `gone` when the
   topple starts, so the animation must be driven from `cs.topples` (`t.hit === false`), not from the prop. Match the
   donjon's `lift`. The heap's 2D angle snaps to 16ths; damage uses the true `ang`, so use the true angle.
   Topples are never removed from `cs.topples`.
7. **Gate "down" state**: flammable, so `knockDown` leaves it in state `'down'` (still in `g.props`, still ignitable,
   2D draws nothing but flames). Treat `state !== 'up'` as gone for the model, keep flames if `burning`.
8. **Drawbridge is water value 2.** A generic "filled cell = rubble" 3D water renderer will pave the bridge with
   rubble; special-case x 144..180 (`g.map.canals[0].bridges`).
9. **The yard's ruins** use the castle's `ruinField` look, not the city's interior ruins, because `art.under` is per
   level. Decide whether 3D follows that or reuses the city's nicer ruins (visual-only difference).
10. **2D view coupling in the sim.** Heroes flee to the nearest edge of the 320 x 180 2D view (`nearestExit`,
    world.js:1876, uses the sim's own `g.cam`), spawn at view edges, and several checks use `visible(u)`. The sim keeps
    `g.cam` itself (`updateCam`), so rules are unchanged, but a 3D camera that shows more than that window will show
    heroes popping in/out at invisible lines; one that shows less hides fights. Frame roughly the 2D window
    (x 0..320 fixed, 180 px of y around `b.y - 8`).
11. **Scale of the crowd.** ~101 posted heroes + pets from the first frame, plus director parties and up to 60 dust,
    ~70 stuck shots, hundreds of rubble props (`g.props` is pruned only past 1500). Instancing and animation LOD
    are needed; the Level 1 renderer was sized for a 5-man and a 40-man.
12. **After-win collapse** happens for only ~6 s before the scene cuts to the ending; make sure block removal + dust +
    topples are cheap enough to run ~11 per second.
13. **No per-level lighting data.** The 2D castle has no time of day; interiors are "torch-lit dark", windows are lit
    (`LITW`). Lighting mood (late-afternoon siege? overcast?) is a free art decision; the ending adds its own warm
    wash.
14. **Ballista/archers are invisible in 2D.** Adding them is new content with no state in `g`; `t.evac` and
    `p.state` are the only hooks. Open question whether to add them at all.
15. **Old saves**: `castle_stump` may exist; `cs.plinth` may be found late by `setShares`; a donjon tower can stand on
    the ground with no base. Handle gracefully (fallback models), do not assume a fresh build.
16. **HUD line width**: `SEIZE YOUR VENGEANCE! DESTROY THE KEEP!` overflows the usual 136 px backing; the copied
    `drawHud` must keep the stretch branch (render.js:1562).
17. **Ending flow is not in main3d.js**: `createEnding`, `endingStep`, `endingDone`, `showWon`, `paintEnding` and the
    `#won` card all live in the 2D main.js and need 3D counterparts; `newGamePlus` follows from the card.

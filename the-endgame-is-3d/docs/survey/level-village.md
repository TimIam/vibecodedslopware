# Survey: Level 4, THE VILLAGES (`the-endgame-is-me/js/levels/village.js`)

Read-only survey for the 3D port. All paths relative to `the-endgame-is-me/js/`. Line refs are `file:line`.
World px = three units (SPEC.md): world x -> X, world y -> Z, height -> +Y. "North" = smaller y = away from camera.

The level module is 438 lines and has **no `adds`, no `hud`, no `decorate`/`under`/`over`, no water, no cutscenes**.
It borrows prop kinds, critters, painters and palettes from `forest.js` (level 2) and `farms.js` (level 3), and the inn's
ruin from `city.js`. Those borrowed things are listed here only as far as this level uses them; their own surveys are the
authority.

---

## 1. Identity (`village.js:426-438`)

| field | value |
|---|---|
| `n` | 4 |
| `id` | `'village'` (ends up as `g.map.theme.id`; `g.map.id` is undefined, `world.js:350`) |
| `name` | `THE VILLAGES` |
| `sub` | `FLATTEN THE COTTAGES. TORCH THE INNS. THE CARTS WILL RUN.` |
| `mode` | `'chaos'`, with `chaosK: 0.525` (default is 0.55) |
| map | `w: 1860, h: 180`, `scroll: 'x'` |
| start | `{ x: 36, y: Math.round(roadY(36)) = 100, face: 0 }` (boss faces +x, east) |
| arena | `{ x0: 5, y0: 16, x1: 1855, y1: 160 }` (`world.js:352`) |
| art flags | `canopy: false`, `theme: { leash: false }` (no reader of `theme.leash` found by grep in `js/*.js`; treat as "no henge/leash ring") |

**How it ends** (generic chaos mode, nothing level-specific): `m.chaosNeed = total chaos value of every prop and critter
x 0.525` (`world.js:354-357`; measured 88-97 over four seeds). `addChaos` (`world.js:469-475`) raises `g.chaos`
(capped 1.25); floating texts `CHAOS 50%` / `CHAOS 100%` in gold. `director` (`world.js:1526-1536`): 5-mans and riders
all level (up to 2 riders since `n > 2`), a 25-man raid at `g.chaos >= 0.5` (again every 80 s), the 40-man at
`g.chaos >= 1` (`d.final = true`). Wiping the final raid calls `mapCleared` (`world.js:1813, 1834`): banner
`LEVEL CLEARED`, `g.clear = { t: 0 }`, then `g.store = true` after 4.5-9 s (`world.js:449-456`).

**HUD line** (`render.js:1557-1570`, no `hud()` of its own): `LV 4  CHAOS nn%  RAID AT 50` below 50 %, then
`LV 4  CHAOS nn%  BIG ONE AT 100`, then `LV 4  BEAT THE 40-MAN` (red) once `g.dir.final`, then `LEVEL CLEARED`.
Second line label is `VENGEANCE X1.00`. The Chaos meter bar (42x4 px, orange, red at 100 %, cream tick at the middle)
is drawn by the same `drawHud`, so the copied HUD overlay already covers it.

Camera in 2D: follows `b.x - 160` clamped to `0..m.w - 320`, y fixed (`world.js:372-379`). The whole 180 px height is
always on screen; the 3D camera must keep the full y range 16..160 readable while tracking x.

---

## 2. Map build (`village.js:38-123`)

Curves (fixed, not random; needed at runtime to rebuild the roads because they are **not stored on `g.map`**):

```js
const roadY = x => 96 + Math.sin(x / 140) * 9 + Math.sin(x / 47) * 2;   // east-west main road centre line
const VILLAGES = [230, 615, 1000, 1385, 1720];                         // five crossroads (the header comment says three)
const lane = (cx, y) => cx + Math.sin(y / 23 + cx) * 3;                // north-south lane through village cx
```
These three are module-private (not exported). The 3D side must copy them verbatim (same trick as `leashRing` for
level 1). Square centres measured: (230,103) (615,88.4) (1000,104.1) (1385,90.1) (1720,91.7).

**Stored on `g.map`** (returned by `build`): `w, h, scroll, start, gardens, squares, greens`.
- `squares[i] = { x: cx, y: roadY(cx), rx: 26, ry: 16 }` - cobbled ellipse at each crossroads (5, fixed).
- `greens[i] = { x: cx, y: roadY(cx), rx: 105, ry: 62 }` - worn-grass ellipse round each village (5, fixed).
- `gardens[] = { x0, y0, x1, y1 }` - dug cabbage patches, each 24 x 16 px (random count, measured 1-7).
- `g.lvlCarts = new Map()` - bookkeeping for `update` (section 6). Nothing goes on `g.lvl`. `g.water` stays null.

**Reserved rectangles** (`Occupancy`, `farms.js:44-52`): start box (x 10..66, y 80..120), the main road as 8 px tiles
(+-8 of `roadY`), each lane as 8 px tiles (+-8 of `lane`). Nothing is placed on roads.

`tryPlace(kind, x0,y0,x1,y1, pad, n=40)`: up to n random spots in the box; rejects if outside x 6..w-6 or y 22..158, or
if the footprint plus a roof allowance above it (`up` = 12 px inn, 8 px cottage, 2 px others, to the north) overlaps a
taken rect. So counts vary per seed and a placement can fail (an inn was missing in 3 of 4 seeds tried).

**Per village** (cx, cy = roadY(cx)), in this rng order:
1. `well` at fixed `(cx + 12, cy - 9)` (north-east corner of the square).
2. `innQ = floor(rng()*4)` picks the inn's quadrant among `[-1,-1],[1,-1],[-1,1],[1,1]` (sx, sy).
3. For each quadrant: if it is the inn's, `tryPlace('inn')` in x `cx-46..cx-22` or `cx+22..cx+46`, y `cy-34..cy-22`
   or `cy+22..cy+34` (pad 3, 80 tries). With the inn: 4 tries of `barrel` (60 %) / `crate` (40 %) in a 10 x 18 box at
   `inn.x + sx*20 +-5, inn.y-6..inn.y+12` (outer end of the inn), and a `horse` critter at `(inn.x - sx*4, inn.y + sy*16)`.
   Then **2 cottages per quadrant** (8 per village) in x `cx-100..cx-22` / `cx+22..cx+100`, y `cy-70..cy-20` /
   `cy+20..cy+60` (pad 4). Per cottage: 75 % chance of 1-2 `chicken` in the yard on the road side
   (`c.y +- 12`); 55 % chance of a 24 x 16 cabbage garden behind it (north cottages: `c.y - 36`; south: `c.y + 15`),
   filled with `cabbage` props on a 6 px grid (x at +4, +10, +16 and y at +4, +10: always 6 per garden, jitter
   +-0.5), ringed by `fenceRing` 2 px outside (8 px `fence` segments, gate gap on the side facing the cottage: `'b'`
   for north gardens, `'t'` for south; always 9 segments per garden: 3 on the far side, 2 either side of the gate,
   2 on each end).
4. 3 `stall`s round the square: k=0 west `(cx - (20..34), cy - 16 +-2)`, k=1 east north side, k=2 east south side
   `(cx + (20..34), cy + 16 +-2)`; skipped if not free.
5. Critters: `cart` on the main road west of the village `(cx - 60..80, roadY(cx-70) + 1)`; `cart` on the lane south
   `(lane(cx, cy+45) + 1, cy + 45..55)`; a third `cart` east `(cx + 70..90, roadY(cx+80) - 1)` except village index 1.
   6 `villager`s in the square (`cx +-25, cy +-12`). 3 `chicken`s at `cx +-(30..70), cy +-(14..24)`.
6. 2 `hay` stacks anywhere in `cx - 110..cx + 110`, y 24..156 (one random point each, 40 tries).

**Between villages**: 4 fixed loose `horse`s at x 420, 810, 1190, 1560, alternating `roadY(x) + 12` / `- 12`.

**Fill**: `scatter(rng, 105, 10, 22, w-10, h-22, 16, avoid)` (`forest.js:14`): up to 105 points >= 16 px apart, away
from every non-road taken rect (radius = half its longer side + 5) and not within 4 px of any rect. Within 70 px (in x)
of a village centre -> `bush`; elsewhere 50 % `oak`, 25 % `pine`, 25 % `bush`.

**Measured totals** (seeds 1, 2, 3, 12345): well 5; cottage 37-39; inn 4-5; stall 8-12; barrel 5-10; crate 2-6;
hay 9-10; cabbage 6-42; fence 9-63; bush 27-36; oak 26-34; pine 9-16. Critters: villager 30; cart 14; horse 8-9;
chicken 52-62. About 250-320 props and about 105 critters.

**Random vs fixed**: fixed = map size, start, roads/lanes, village centres, squares, greens, wells, the 4 road horses.
Everything else comes from `g.rng`. The 3D scene must read positions from `g.props` / `g.critters` and
`g.map.{squares,greens,gardens}`, and recompute the roads from the three formulas above.

---

## 3. Prop kinds

Defaults (`props.js:11-14`): `r: 3, hp: 1, solid: false, flammable: false, burnTime: 6, spread: 0.2`. Runtime fields per
prop (`props.js:35`): `id, kind, x, y, r, w, h, hp, maxhp, state ('up' | 'down' | 'gone'), burning, burnT, paid, seed
(0..1e6), fallA, hitT, vx, vy, broken`, later `ash`, `bashT`. `(x, y)` is the **centre** of the footprint.

Generic state rules the renderer must show (same for every kind here):
- **`hitT`** 0.12 s after a hit that did not kill: sprite overlaid white at alpha 0.6 (`farms.js:162`).
- **`burning`**: sprite darkened toward `#1a120c`, alpha `min(0.85, burnT / burnTime * 0.95)` (`farms.js:161`), plus
  `drawFlames` (`render.js:327-337`): `n = min(16, 3 + floor(w/2))` 1x1 / 1x2 px flecks (`#d64a18`, `#ffa22b`,
  `#fff07a`) re-rolled at 12 Hz across the width `w` (or `2r + 4`), in a 5 px band whose top is `p.y - (h/2 + 3)` for a
  standing rectangle, `p.y - 9` for a standing round prop, `p.y - 2` when down. Also `'flame'` particles
  (`props.js:226`) and drifting smoke clouds from `smoke.js` (wind = `g.map.wind`, picked per map, never downward).
  Burning hurts heroes within 4 px (20/s) and spreads (`props.js:222-224`).
- **burnt out** (`burnT >= burnTime`): `state = 'gone'`, `p.ash = true`, and `g.ashes.push({ x, y, r, w, h, seed })`
  (`props.js:228-233`); the 2D renderer stamps a scorch patch once into the ground layer (`render.js:288-298`):
  footprint rectangle `w+2 x h+2` (or disc of `r`), 75 % coverage, colours `#2a241e`, `#1c1814`, flecks `#5a5248`.
- **knocked down** (`knockDown`, `props.js:107-124`): flammable kinds go to `state: 'down'` (all kinds on this level
  are flammable, so nothing vanishes on knock-down), `fallA` = direction of the blow, `hp = 0`, 16 (solid) or 7
  particles of the kind's `leaves` colour, `g.shake >= 0.2` for solid ones, sound `collapse` / `crunch`.
  A `down` prop is no longer solid, does not slow, can still be set alight (then burns away to ash), and is drawn
  **under everybody** (sort key `p.y - 40`, `render.js:121`).
- Non-solid kinds (`stall`, `barrel`, `crate`, `hay`, `cabbage`, `fence`, trees) are knocked down just by the boss
  walking through them (`props.js:197-198`). Solid kinds are bashed for `b.bash || 45` every 0.4 s while walked into.
- **There are no intermediate hp stages** in the 2D art: up, (flash), (burning tint), down, gone. A 3D port may add a
  damage lean/crack from `hp / maxhp` but the game has none.
- Scoring note: the file's header comment (half for flattening, half for burning) is out of date; `props.js:5-7` pays
  the whole value the first time. Not a rendering matter, but the floating `+pts` text is cream for a knock-down and
  flame-coloured for a burn (`props.js:100`).

### Kinds registered by this level (`village.js:15-24`)

| kind | footprint | hp | solid | flammable | burnTime | spread | other | particle colour (`leaves`) | value pts / venge / chaos |
|---|---|---|---|---|---|---|---|---|---|
| `cottage` | rect `w 20, h 12` | 160 | yes | yes | 9 | 0.3 | | `#c4a858` | 200 / 0.16 / 1.8 |
| `inn` | rect `w 32, h 18` | 360 | yes | yes | 13 | 0.3 | | `#8a5a36` | 450 / 0.3 / 3.5 |
| `well` | circle `r 4` | 140 | yes | yes | 5 | 0.1 | | `#aeac9b` | 120 / 0.1 / 0.6 |
| `stall` | rect `w 12, h 6` | 1 | no | yes | 4 | 0.3 | `slow 0.3` within `slowR 7` | `#d8473a` | 40 / 0.04 / 0.35 |
| `barrel` | circle `r 2` | 1 | no | yes | 4 | 0.3 | | `#8a5a36` | 15 / 0.01 / 0.1 |
| `crate` | circle `r 2` | 1 | no | yes | 4 | 0.3 | | `#b08a5a` | 15 / 0.01 / 0.1 |

Shared palettes (`farms.js:10, 166-172`), dark to light:
`INK #14100c`; `THATCH #3a2c14 #5e4a22 #83692e #a88a40 #ccb05a`; `SHINGLE #2a2420 #4a4038 #62564a #7a6c5a #96866e`;
`PLANK #2e1c12 #4a2e1c #5e3b24 #74492c #8a5a36`; `DAUB #6e6450 #a89c80 #c8bc9e #ded4b8 #eee6cc`.
Village-only: `THATCH2 #3e2e14 #644c22 #8a6c30 #ae9040 #d0b45c`; `DAUB2 #6a5e48 #9c8c6c #bcac88 #d4c6a0 #e6dab8`;
`STONE #2f302c #55564f #7f7f74 #aeac9b #d2cfbd`.

All building sprites are "seen from the south and a little above": a roof band over a front (south) wall
(`paintHouse`, `farms.js:177-226`). The sprite's bottom row sits at the footprint's south edge (`base = p.y + h/2`)
and the roof rises north/up over the footprint. Every standing building gets a flat shadow `#05080a` alpha 0.32
offset to the south-east (`farms.js:262`).

#### cottage (`village.js:142-156`), variant `v = p.seed % 4`
- Standing sprite 22 wide x 18 tall: thatch roof 11 rows (`RH`), wall 7 rows (`WH`). Roof: hipped, rounded corners,
  a bound ridge roll about a third of the way down, dark eave row. Wall: half-timbered: dark frame `#4a2e1c` at both
  ends, at posts x = 7 and 14, a mid rail and a sill, daub panels between.
- By variant: roof palette `v & 1 ? THATCH2 : THATCH`; daub `v > 1 ? DAUB2 : DAUB`; door (3 x 5, plank `#5e3b24`,
  brass latch `#c8a64a`) on the left (`v & 2`) or right; two 2x2 windows on the other side; windows lit amber
  `#e8b048` only for `v === 1`, otherwise dark `#1a1410`; stone chimney (4 px wide, `#7f7f74` / `#aeac9b`) at sprite
  x 4 (`v & 1`) or x 16, **none for `v === 3`**.
- Chimney smoke (`village.js:158-164`) while `state === 'up' && !p.burning` and `v !== 3`: one or two 1 px puffs
  `#b8b0a0` at alpha 0.4 climbing 0-6 px above the chimney on a 7-step cycle at 2 steps/s
  (`t = floor(g.t * 2 + seed) % 7`).
- Shadow: 22 x 9 px, 3 px east of the sprite, covering the wall rows.
- Down sprite (`paintRuin`, `farms.js:229-259`, thatch mode): 22 x 16 flat heap covering the footprint: the roof
  fallen in two thatch slabs split by a jagged dark crack (`#1a120c`) running roughly NW-SE, small holes, a crumbled
  rim of daub wall (always `DAUB`) round the outer 20 %, four loose timbers (`PLANK[3]`/`[4]`, 5-11 px long) sticking
  out. 4 variants (`v`). **Not directional**: `fallA` is ignored.

#### inn (`village.js:166-201`), standing variant `v = p.seed % 2`, ruin variant `iv = p.seed % 4`
- Standing sprite 34 wide x 27 tall: shingle roof 14 rows (hip 0.6, light ridge line), plank wall 13 rows = two storeys.
  Roof palette `v ? SHINGLE` (grey-brown) `:` red-brown `#2a1c18 #4a2e26 #643c30 #7c4c3a #985e46`. Plank wall in
  `PLANK` with a dark board line every 3 px. Central door 5 x 6. Six 3x2 windows, **all lit** `#e8b048`: four upstairs
  (x 4, 10, W-13, W-7), two downstairs (x 5, W-8). A dark beam (`PLANK[0]`) between the floors. A hanging sign on a
  bracket just right of the door: 5 x 4 ink board, `PLANK[3]` face, one gold `#ffd75a` mark. Chimney at sprite x 5
  (`v`) or x 27. Same chimney smoke as the cottage (always, while up and not burning).
- Shadow 34 x 16, 4 px east.
- Down sprite (34 x 23): **the building falls open and shows its interior** (`paintInterior(c, 0, 0, W, Hh, 'inn', iv,
  hash)`, `city.js:506-640`): broken stone wall stubs round the edge with a doorway gap in the south wall; floorboards
  (`#44301e #4a3420 #523a24`, dark seams `#2e1e12`, a few holes); the back 40 % is two bedrooms split by a timber
  partition, each with a bed (cream sheets `#d8ccb0`/`#f0e8d0`, blanket `#8a2a22`, `#3a5a7a` or `#3e7a3a`) and a
  chair; the front is the taproom: a stone hearth in the west wall with embers (`#e8702a`, `#ffd75a`, `#a8301a`),
  an L-shaped bar on the east side with mugs, 2 barrels behind it and one rolled into the room, a table with chairs,
  a second table on its side, 3 loose stones. `iv & 1` mirrors the plan left-right, `iv >> 1` moves the clutter.
  Furniture wood `#3a2414 #6a4628 #8a6238 #a8804a #c8a060`. On top: two fallen roof timbers (9-14 px, `PLANK[3]/[4]`).
  Not directional.

#### well (`village.js:204-240`), no variants
- Standing sprite 13 x 16, drawn from `p.x - 6, p.y - 12`: a round stone drum 11 px across and about 6 px high in
  coursed `STONE` blocks, lit from the west, dark water `#0e1418` down the shaft; two timber posts (2 x 7 px) either
  side carrying a little pitched shingle roof 5 rows high (9 px wide at the eaves), a cross beam (`PLANK[1]`) and a
  3 px rope `#c8b48a` hanging in the middle. Total height about 12 px above the ground. Shadow 11 x 3.
- Down sprite 15 x 10: a broken ring of stones (16 positions on a 5.5 x 3 ellipse, about 30 % missing) round the
  dark shaft, three planks lying across the south side.
- It is `flammable` with `burnTime 5`, `spread 0.1`: it darkens and burns away to ash like the rest (stone and all).

#### stall (`village.js:243-278`), variant `v = p.seed % 3`
- Awning colour pairs `AWN`: red/cream `#d8473a`/`#f4ecd2`, blue/cream `#3a6ab0`/`#f4ecd2`, green/yellow
  `#4a8a3a`/`#e8d23a`. Goods `GOODS`: `#d8473a #e8b83a #6e9a44 #c8a064 #a463e0`.
- Standing sprite 15 x 12 at `p.x - 7, p.y - 8`: a plank counter (13 x 6, `PLANK[3]` top, `PLANK[1]` front) with ten
  1 px goods along it, two dark corner posts, under a striped awning 15 wide x 7 rows (2 px stripes, a darker
  valance on rows 5-6: `#8a2a22` / `#b8ac94`, scalloped bottom edge). Shadow 13 x 2.
- Down sprite 15 x 9: the awning cloth collapsed in a ragged ellipse with diagonal stripes of the same pair (darker
  rim `#7a2420` / `#9a8e78`), seven goods spilled along the south edge.

#### barrel / crate (`village.js:280-305`), one draw function, no variants
- Barrel standing 7 x 8: staves in `PLANK` shades lit from the west, two iron hoops `#3a3430` (rows 3 and 6), a lid
  `#5e3b24` / `#a06a43` / `#835233`. Crate standing 7 x 7: lid `#c8a46c` with highlight `#e0c48c`, sides `#a07a48`,
  bracing `#7a5a34`. Shadow 5 x 1. About 4 px wide x 5-6 px tall in the world.
- Down sprite 9 x 6: six loose 2 px staves/boards (`PLANK[3]` barrel, `#b08a5a` crate); the barrel also leaves a
  3 px hoop `#3a3430`.

### Kinds used here but owned by other levels

| kind | from | defs | 2D look (brief) |
|---|---|---|---|
| `cabbage` | `farms.js:19` | `r 2`, hp 1, not solid, flammable, `burnTime 4`, `spread 0.3`, `slow 0.3` `slowR 4`, leaves `#6e9a44`, 10 pts / chaos 0.07 | 7 x 6 round head, `CABB #1e3216 #2e4a22 #4f7a34 #6e9a44 #9cc46a`, 4 variants; down = 9 scattered leaf pixels shifted along `fallA` (8 directions, 2 variants) (`farms.js:361-396`) |
| `fence` | `farms.js:21` | `r 1`, placed with `{ w: 8, h: 2 }` or `{ w: 2, h: 8, vert: true }`, hp 1, flammable, `burnTime 3`, leaves `#8a5a36`, 5 pts | two rails between posts (10 x 6 horizontal, 4 x 12 vertical), `PLANK[3]/[4]`; down = 3 splinters, 2 variants (`farms.js:398-424`). Orientation from `p.w < p.h`. |
| `hay` | `farms.js:20` | `r 4`, hp 1, flammable, `burnTime 5`, `spread 0.6`, `slow 0.4` `slowR 6`, leaves `#c4a858`, 40 pts / chaos 0.4 | lumpy 9 px haystack dome, `HAY #5a4a1a #8a7430 #b49c48 #d8c068 #f0dc8c`, 3 variants; down = 26 scattered straws over 13 x 8 (`farms.js:336-357`) |
| `oak`, `pine`, `bush` | `forest.js:6-11` | oak `r 4` slow 0.45/10 burn 8, 150 pts, chaos 1.2; pine `r 3` slow 0.45/9 burn 7, 120 pts, chaos 1; bush `r 2` slow 0.25/5 burn 3, 30 pts, chaos 0.25; all hp 1, not solid | top-down canopy discs (oak R 7, pine R 6 with a second ring, bush R 3.4), 4 variants; fallen = trunk 11 px along `fallA` (8 directions) with a squashed crown (`forest.js:82-124`). SPEC.md already has `pine_1..3`, `oak_1..3`, `bush_1..3` in `env.glb`. |

---

## 4. Critters

Defaults (`props.js:15`): `r 2, hp 30, spd 20, flee 40, fear 50, trample: true, leaves: false`. Runtime fields
(`props.js:305-311`): `id, kind, x, y, hx, hy (home), hp, r, dead, gone, walk (gait phase), fx (+1/-1 facing),
moving, tx, ty (wander target), scared (s), hitT, seed`, later `face` (atan2 of last move), `bolting`, `zapT`, `slowed`.

Behaviour (`props.js:347-386`), same for all three kinds:
- **wander**: idle at home, now and then (`0.4/s`) picks a target within +-15 x, +-10 y of `(hx, hy)` and walks there
  at `spd`; `moving` false on arrival.
- **flee**: when the boss is within `fear` px, or `scared > 0` (4 s after being hurt): runs directly away at `flee`
  px/s with a sinusoidal weave (`sin(g.t*3 + seed) * 0.4`). `walk += flee * dt * 0.5`.
- **`leaves: true` (cart, horse)**: the first time it flees it sets `bolting = true` and never stops; it may leave the
  map (clamp relaxed to -30..w+30) and is removed with `gone = true` at 20 px outside. **Bolted = no score.**
- Trampled (boss body overlap, `props.js:207-210`) = 999 melee damage. `hitT` 0.12 s white flash (alpha 0.7).
- Held by the beam (`c.zapT > g.t`): frozen, drawn flickering white / black with an x-ray skeleton (`render.js:1219-1249`).
- Kept out of standing solid props by `solidPush`.

| kind | r | hp | spd | flee | fear | flags | cry | value pts / venge / chaos |
|---|---|---|---|---|---|---|---|---|
| `cart` (`village.js:27`) | 4 | 60 | 2 | 24 | 55 | `leaves: true`, `bits: '#8a5a36'` | `neigh` | 300 / 0.15 / 0.6 |
| `horse` (`village.js:28`) | 3 | 45 | 5 | 30 | 50 | `leaves: true`, `bits: 'blood'` | `neigh` | 250 / 0.12 / 0.5 |
| `villager` (`village.js:29`) | 1.5 | 15 | 7 | 20 | 40 | `human: true`, `raise: 'skeleton'` | default `kill` | 80 / 0.06 / 0.2 |
| `chicken` (`farms.js:29`) | 1.5 | 10 | 10 | 30 | 34 | `bits: 'cream'`, `feathers: true` | default | 60 / 0.05 / 0.12 |

#### horse (`village.js:309-330`)
- Side-on sprite 10 x 6 px (+1 px ink ring), facing right, mirrored when `c.fx < 0`. Rows (`HORSE[0]`):
  `......mm..` / `t.....mHH.` / `tHHHHHHHed` / `.hHHHHh...` / `.L.L..L.L.` / `.L.L..L.L.`; frame 1 swaps the leg rows.
- Palette `HORSE_PAL`: body `H #7a5236`, belly `h #5a3d29`, mane/tail `m`,`t #1a120c`, muzzle `d #3a281b`, legs
  `L #3a281b`, eye ink. Grey variant when `seed % 3 === 0` (`HORSE_PAL2`): `H #c8b8a0`, `h #9a8a74`, `L #6a5e50`.
- Animation: 2 leg frames, `fr = c.moving ? floor(c.walk * 1.5) % 2 : 0`, the sprite bobs up 1 px on frame 1.
  Shadow 9 x 1, alpha 0.35. No rider, no tack.

#### cart (`village.js:316-338`)
- One critter = a cart **and** the horse pulling it: sprite 18 x 6. `cartRows` puts a 7 px cart to the left (behind)
  and the same horse frames to the right, joined by a shaft pixel `-` (`#4a2e1c`) on row 3. The horse is always the
  brown `HORSE_PAL`.
- Cart: two rows of load, a 7 px plank bed (`P #74492c`, `p #4a2e1c`), one wheel under it (`W #2a1c12` rim,
  `w #a08a6a` hub). Load by `c.seed % 3` (`CART_LOADS`): sacks (`S #c8b48a`, `s #a08a64`), hay (`Y #d8c068`,
  `y #b49c48`), barrels (`B #835233`, `b #5e3b24`).
- Same 2-frame leg cycle and bob as the horse; the wheel does not animate. Shadow 17 x 1. The collision circle
  (`r 4`) is centred on the whole sprite, i.e. roughly on the shaft between cart and horse.
- A `cart` only ever faces left or right (`fx`); `c.face` exists (true heading) and a 3D model should use it.

#### villager (`village.js:340-356`)
- Hero-scale pixel figure 3 px wide, about 4-5 px tall: two ink feet (alternating when walking), a 3 x 2 tunic in
  `TUNIC[seed % 6]` = `#7a6a4a #5a6a3a #8a5a3a #6a5a7a #9a8a6a #4a5a6a`, a skin head pixel `#e8b48a`, a hair pixel
  on the back of the head in `HAIR[seed % 5]` = `#2a1d14 #6e4a2a #c8a064 #3a2a1a #8a8a80`; `seed % 4 === 0` adds a
  hat/hair pixel on top.
- `run = c.scared > 0 || dist(boss) < 40`: the feet step twice as fast and **both arms are thrown up and wave**
  (two skin pixels at x +-2 alternating height at 8 Hz). Not running and `seed % 3 === 0`: carries a basket or tool
  (1 px, `#c8a064` or `#8a5a36`) in the hand on the facing side.
- Shadow 3 x 1 `rgba(8,10,6,.4)`. Whole figure white while `hitT > 0`.
- Counts as a human kill (`critterDown` -> `humanDown`, `world.js:3116-3124`, achievements).

#### chicken (`farms.js:440-459`), used here in yards and round the squares
- 4 x 5 white hen: comb `#d8473a`, body `#f2efe2` / `#c8c0ac`, beak/legs `#e8b83a`; 2 walk frames plus a peck frame
  when idle. Dies in a 16-particle feather cloud (embers if burnt), `props.js:338-343`.

### Corpses

`g.corpses[] = { u: null, critter: kind, x, y, cls: null, t, fx, charred?, squish?, charAt? }`. Drawn flat under
everything (`render.js:99`), alpha 0.85, fading out from `t = 30` to removal at `t = 40` s (`world.js:2466-2467`).
`squish` (killed by melee/trample): a blood pool `#a3201a` (9 x 3 px) under it and the body scaled 1.45 x 0.6.
`charred` (killed by fire/beam, or a corpse later caught in ground fire, `world.js:2444`): none of this level's corpse
painters has `.charred`, so the generic `charredArt` (`render.js:1205-1216`) applies: tinted `#1c1814` at 0.9, 20 %
grey ash flecks (`#4a463e`, `#6a655a`), a few `#d64a18` embers for the first 6 s.

- **villager** (`village.js:368-372`): a 3 px tunic bar (colour `TUNIC[(c.x * 7 | 0) % 6]`, **not** the colour it wore
  alive), a skin pixel at one end, two blood pixels under it. Pushed by `hurtCritter` with `charred` / `squish` set.
  A necromancer can raise it as the stock `skeleton` add (`world.js:95`, art `render.js:1129`).
- **horse** (`HORSE_DEAD`, `village.js:358`): on its back, four legs in the air, 10 x 5, blood `r #a3201a` beneath.
  Always the brown palette (`DEAD_PAL`), even for a grey horse.
- **cart** (`CART_WRECK`, `village.js:359`): 9 x 5 heap of broken planks, a spilled sack and hay pixel, two wheels,
  one blood pixel. **No horse in the wreck.**
- cart and horse corpses come from the level's `update`, not from `hurtCritter` (section 6), so they have **no
  `charred` or `squish` flag at birth** (a horse burnt to death lies there unburnt unless ground fire later chars it).
- chicken: `HEN_DEAD` from `farms.js:463`.

---

## 5. Adds / special units

None. `village.js` exports no `adds`, calls no `api.garrison`, `api.king`, `api.scene`. No bosses, siege machines,
shooters or projectiles of its own. The heroes are the ordinary director waves (section 1). The only add that can
appear because of this level's content is the stock `skeleton` (`world.js:95`: hp 80, r 2, spd 30, dmg 14) raised
from villager corpses by a Necromancer add, if the player owns that upgrade; it is not level-specific art.

---

## 6. `update(g)` (`village.js:126-134`) and scripted events

```js
function update(g) {
  const seen = (g.lvlCarts ||= new Map());
  for (const c of g.critters) if (c.kind === 'cart' || c.kind === 'horse') seen.set(c.id, c);
  for (const [id, c] of seen) {
    if (!c.dead && !c.gone) continue;
    seen.delete(id);
    if (c.dead) g.corpses.push({ u: null, critter: c.kind, x: c.x, y: c.y, cls: null, t: 0, fx: c.fx });
  }
}
```
That is all of it. Carts and horses have `leaves: true`, which makes `hurtCritter` skip their corpse
(`props.js:333`); this hook notices one that died (rather than bolted off the map, `c.gone`) and leaves the wreck or
carcass. Called every step from `world.js:424` with `(g, dt, LAPI)`; it ignores `dt` and the api.

No timers, no cutscenes, no secret entrance, no cow, no minotaur, no `g.lvl` use, no `g.scene`. The only "scripted"
beats are the generic chaos-mode ones: `CHAOS 50%` / `CHAOS 100%` texts, the raids, `LEVEL CLEARED`.

---

## 7. Art (`village.js:374-437`)

`art = { ground, props: { cottage, inn, well, stall, barrel, crate }, critters: { cart, horse, villager },
corpses: { cart, horse, villager }, canopy: false, theme: { leash: false } }`.
No `decorate`, `under`, `over`, `adds`. No weather, no lighting pass, no day/night: flat daylight. Screen clear colour
behind the map is `PAL.night #141a12`. The only atmosphere is chimney smoke, burn smoke (`smoke.js`, per-map wind)
and the flat south-east shadows.

`ground(ctx, m, h)` paints the whole 1860 x 180 world once, in this order (later layers overwrite):
1. **Grass**: per pixel, two octaves of value noise plus hash plus a checker dither into
   `GRASS = #30462a #384f2e #415a34 #4c663a`.
2. **Speckle**: `m.w * 2` = 3720 single pixels: 5 % yellow flowers `#e8d23a`, 4 % cream `#f4ecd2`, 3 % blue
   `#9fb8ff`, 48 % light tuft `#5a7a3c`, 40 % dark tuft `#2a3c22`. Uniform over the map (also on what becomes road).
3. **Village greens** (`m.greens`, 210 x 124 ellipses): worn earth pixels `#4a4a2c` / `#55502e`, densest at the
   centre (about 45 % of pixels) thinning to 15 % at a noisy edge.
4. **Roads**: the main road, 13 px wide (+-6 of `roadY(x)`), for every x; then the five lanes, 11 px wide (+-5 of
   `lane(cx, y)`), full map height. Packed dirt `#5a4a32` (30 %), `#665438` (50 %), `#74603f` (20 %); two **wheel
   ruts** 2.5 px either side of the centre line in `#4a3a26` / `#54422c`; 3 % pale stones `#8a8a7a`; the outermost
   pixel each side is dropped 45 % of the time for a ragged grassy edge.
5. **Cobbled squares** (`m.squares`, 52 x 32 ellipses, slightly ragged edge): cobbles 3 px wide x 2 px tall in a
   running bond; seams `#4a443a` (`#55463a` near the rim); stones `#6e685a` (30 %), `#7a7464` (45 %), `#857e6c`
   (20 %), `#6a5a42` (5 %); a lit top-left pixel `#958e7a` on most; the rim (d > 0.8) breaks up into road dirt
   `#665438`. The squares are painted over the crossroads, so road ruts stop at the cobbles.
6. **Gardens** (`m.gardens` rects): dug earth in rows 3 px apart: furrow line `#3a2a1a`, soil `#5a4228` / `#4c3822`.

Draw order in 2D (`render.js:87-132`): ground -> ash stamps -> fires/telegraphs -> corpses -> rings -> one y-sorted
list (heroes, adds, props, loot, critters, boss) -> beams/bolts/texts. Standing props sort by their south edge
(`p.y + h/2`), fallen ones by `p.y - 40`.

---

## 8. 3D asset list

Sizes are suggestions in world px (= three units / Blender metres), a little taller than the 2D sprites so they read
from the 3/4 camera. Footprints must match the collision shapes exactly; height is free. "Var" = variants keyed on
`p.seed` exactly as the 2D art does, so the same seed gives the same building.

| # | asset | type | size (x by z by height) | variants | states / what the engine drives | animation |
|---|---|---|---|---|---|---|
| 1 | `cottage` | destructible prop | 20 x 12 footprint (roof may overhang 1-2); walls 7-8, thatch ridge at 15-16 | 4 (`seed % 4`): 2 thatch tones x 2 daub tones; door left/right; chimney W / E / none (`v === 3`); lit windows only `v === 1` | up; hit flash (0.12 s); burning (darken by `burnT / 9`, flames, smoke); down -> `cottage_ruin`; gone + ash decal | none (static). Optional short collapse tween in engine |
| 2 | `cottage_ruin` | prop state | 22 x 16 flat heap, 2-3 high | 4 (`seed % 4`) or 1 mesh with seeded rotation/timbers | lies under units; can burn; then gone + ash | none |
| 3 | `inn` | destructible prop | 32 x 18 footprint; two storeys, eave at 13-14, ridge at 24-26 | 2 (`seed % 2`): red-brown or grey shingles, chimney side | as cottage (`burnTime 13`); all windows emissive `#e8b048`; hanging sign right of the door | optional: sign swing (engine) |
| 4 | `inn_ruin` | prop state | 34 x 23 open floor plan, wall stubs 2-4 high | 4 (`seed % 4`: mirror, clutter) or 2 + mirror | interior: 2 beds, bar, 3 barrels, hearth with embers, tables, chairs, 2 fallen beams | none |
| 5 | `well` | destructible prop | drum 8 across (r 4), 5-6 high; posts + roof to 12 | 1 | up / hit / burning / down / gone | none (optional bucket sway) |
| 6 | `well_ruin` | prop state | 12 x 8 ring of stones, 1-2 high, dark shaft disc, 3 planks | 1 | | none |
| 7 | `stall` | destructible prop | 12 x 6 footprint (awning 15 wide), counter 3-4 high, awning top at 8-9 | 3 awning colour pairs (`seed % 3`) as material swaps; goods colours | up / burning / down / gone (hp 1: no hit state in practice) | optional awning flutter via the existing sway shader |
| 8 | `stall_ruin` | prop state | 15 x 9 collapsed striped cloth, 1 high, spilled goods | 3 colours | | none |
| 9 | `barrel` | destructible prop | 4 across, 5-6 high | 1 | up / burning / down (loose staves + hoop, 9 x 6) / gone | none |
| 10 | `crate` | destructible prop | 4 x 4 x 4-5 | 1 | up / burning / down (loose boards) / gone | none |
| 11 | `cabbage` (shared, farms) | destructible prop | 4-5 across, 3 high | 2-4 | up / down (scattered leaves, lean along `fallA`) / burning / gone | none; instanced (up to about 45 here) |
| 12 | `fence_segment` (shared, farms) | destructible prop | 8 long x 2 x 4 high; rotate 90 deg when `p.w < p.h` | 1 (+ 2 broken) | up / down (splinters) / burning / gone | none; instanced (up to about 65 here) |
| 13 | `haystack` (shared, farms) | destructible prop | 8 across (r 4), 6-7 high | 3 | up / down (scattered straw 13 x 8) / burning (`spread 0.6`) / gone | none |
| 14 | `oak`, `pine`, `bush` (shared, exist in `env.glb`) | destructible prop | per SPEC.md (pines 22-34, oaks 18-26); collision r 4 / 3 / 2 | existing `_1..3` | up; **down = toppled along `p.fallA`** (8 directions in 2D); burning; gone | fall tween in engine |
| 15 | `horse_loose` | critter | 9-10 long, 6-7 at the withers; collision r 3 | 2 coats: brown `#7a5236`, grey `#c8b8a0` when `seed % 3 === 0` | idle / walk (`spd 5`) / bolt (`flee 30`, leaves the map); hit flash; zapped | clips: `idle`, `walk`, `gallop`, `death`. The existing `horse.glb` (idle, gallop, death) can be reused untacked if a `walk` is added or `gallop` is slowed |
| 16 | `horse_carcass` | corpse | 10 x 5, on its back, legs up; blood pool | brown only in 2D | fades 30-40 s; charred tint; squish never set | none (or last frame of `death`) |
| 17 | `cart` | critter (cart + harnessed horse as one unit) | about 18 long x 6 wide; cart bed 7 x 5, 5 high with load; collision r 4 at the middle | 3 loads (`seed % 3`): sacks, hay, barrels; horse always brown | parked (barely moves, `spd 2`) / bolt (`flee 24`); heading from `c.face`; hit flash | horse `idle` / `gallop`; wheel spin by distance (`c.walk`) in engine; cart bob |
| 18 | `cart_wreck` | corpse | 9 x 5, 2-3 high: broken bed, two wheels, spilled sack/hay | 1 (2D ignores the load) | appears where a cart died (from `update`), fades 30-40 s | none |
| 19 | `villager` | critter | 6-7 tall (hero scale), collision r 1.5 | tunic 6 colours (`seed % 6`), hair 5 (`seed % 5`), hat/top-knot if `seed % 4 === 0`, basket or tool in hand if `seed % 3 === 0` (two prop colours) | wander / flee with arms up; hit flash; zapped | clips: `idle`, `walk`, `panic_run` (arms waving, 8 Hz in 2D), `death`. One rig, colours by material tint. Up to 30 alive |
| 20 | `villager_corpse` | corpse | 3-4 long, flat | tunic tint (2D picks it from `c.x`, not from the living colour) | squish (blood pool, flattened) / charred / fade | none |
| 21 | `chicken` (shared, farms) | critter | 3-4 long, 3 tall | 1 | wander / peck / flee; feather burst on death | `idle`, `peck`, `run` |
| 22 | village ground | static scenery | 1860 x 180 plane | n/a | grass + speckle; 5 worn greens; main road strip (13 wide) + 5 lanes (11 wide) with ruts; 5 cobbled ellipses (52 x 32); garden soil rects from `m.gardens` | none. Either a generated splat/vertex-colour texture built at runtime from the formulas and `g.map`, or ribbon meshes + decals over the existing grass ground |
| 23 | chimney smoke | effect | puffs rising 6-10 above each chimney | n/a | on while `state === 'up' && !burning` (cottage also needs `seed % 4 !== 3`) | particles (engine) |
| 24 | prop fire + scorch | effect | flames across the footprint, band top at `h/2 + 3`; scorch decal = footprint + 1 | n/a | `p.burning`, `p.burnT / burnTime`; decal per `g.ashes` entry | reuse level-1 fire shader; smoke from `g.smoke.clouds` if mirrored |
| 25 | knock-down debris burst | effect | 16 (solid) / 7 particles in the kind's `leaves` colour | n/a | mirror `g.parts` (kind is a hex colour string, or `'leaf'` / `'needle'` / `'splinter'`) | particles (engine) |
| 26 | blood pool / feather cloud | effect | pool 9 x 3 under squished corpses; 16 feathers per hen | n/a | `c.squish`; `g.parts` with `float: true` | reuse |

New models to build for this level: **12 static/destructible meshes** (cottage, cottage_ruin, inn, inn_ruin, well,
well_ruin, stall, stall_ruin, barrel, crate, cart body with 3 loads, cart_wreck) + **1 new rigged character**
(villager) + **loose-horse reuse** of `horse.glb` (a second coat material and a walk clip) + horse carcass pose.
Shared with the farms/forest surveys: cabbage, fence, haystack, chicken, oak, pine, bush. Plus the ground build and
4 engine effects. Counting every row above: 26.

---

## 9. Risks and open questions for the 3D port

1. **Roads are not in `g`.** `roadY`, `VILLAGES` and `lane` are module-private constants in `village.js`; the 3D side
   has to duplicate them (and keep them in step if the 2D file changes). Squares, greens and gardens are on `g.map`.
2. **Front-only buildings.** `paintHouse` draws only a roof and the south wall. North, east and west faces, the back
   of the inn and the true roof shape have to be invented. Doors always face south in 2D, whichever side of the
   road the house is on; a 3D village would look better with doors turned to the road, but the footprint is an
   axis-aligned 20 x 12 / 32 x 18 rectangle and must stay so (collision, `tryPlace` spacing). Decide: keep all doors
   south (faithful) or flip north-row houses by 180 deg (footprint unchanged, symmetric).
3. **Roof allowance is only to the north.** Placement keeps 8 / 12 px clear above (north of) a cottage / inn for the
   drawn roof, and nothing on the other sides beyond `pad` 3-4. A 3D roof overhanging east/west/south by more than
   about 2 px will poke into neighbours, stalls, fences and the road.
4. **Height hides things from a 3/4 camera.** In 2D the building "height" is at most 15 px of sprite above the
   footprint. Villagers, hens and heroes north of an inn (ridge at 24+) will be hidden behind it; the 2D game shows
   them by y-sort only when they are south of the base. Keep roofs low, or fade/cut away buildings that cover the
   boss or units.
5. **Ruins are flat and walkable.** A `down` building is not solid, and everyone (boss included) walks over it and is
   drawn on top (`sortY = p.y - 40`). Ruin meshes must stay very low (2-4 px) or units will clip through wall stubs
   and beams. The inn's "fallen open" interior is a top-down plan: in 3D it is a floor with low wall stubs and tiny
   furniture, effectively a diorama; much of the 2D joke (seeing the beds and the bar) depends on the top view.
6. **No collapse direction, no damage stages.** `fallA` is set but ignored by all six village painters; the swap
   up -> ruin is instantaneous with a particle burst and shake. Any 3D collapse animation is new and must not delay
   the collision change (it is immediate in the rules).
7. **Stone burns.** The well is `flammable` and burns to an ash patch in 5 s. Looks odd in a more literal 3D; keep
   it (rules) but perhaps burn the roof and leave the scorch.
8. **Burnt = gone.** A burnt-out prop disappears completely and leaves only the stamped scorch (`g.ashes`, never
   removed, persistent ground decals; one per prop, so up to about 300). Use an instanced decal layer or paint into a
   ground render target as 2D does.
9. **The cart is one critter.** Horse and cart are one sprite, one circle (`r 4`) centred between them, facing only
   left/right (`fx`). In 3D it needs a real heading (`c.face`, only set once it has moved; use `fx` before that) and
   it turns on the spot with the weave term (`sin(g.t*3 + seed) * 0.4`), which will look like a violent wobble on an
   18 px rig: smooth the yaw. When it dies, the 2D wreck has no horse at all.
10. **Corpse mismatches to decide on**: the grey horse's carcass is brown; the villager's corpse tunic colour is
    hashed from `c.x`, not its living `seed`; cart/horse corpses are born without `charred` / `squish`. A 3D port can
    quietly fix the first two (the corpse object carries no `seed`, though: only `critter, x, y, fx`), so a faithful
    colour match needs a side table keyed on the critter id kept by the renderer.
11. **Bolting critters leave the map** (to x -30..w+30, y -30..h+30) before `gone`. The 3D ground/backdrop must extend
    past the 1860 x 180 rectangle, and the y range beyond 14..162 is otherwise never used.
12. **Villager panic is renderer-side**: `run` is computed in the draw function from `c.scared` and distance to the
    boss (< 40), not stored. The 3D renderer must recompute it the same way. The game's flee trigger is `fear 40` too.
13. **Pixel tricks with no 3D meaning**: the per-pixel white hit flash and burn darkening via `tinted` sprites
    (use emissive/colour lerp on the material); the beam's x-ray skeleton flicker for critters (`zapped`); the
    1 px chimney puffs; cobbles as a 3 x 2 px bond; ground speckle flowers scattered uniformly even across roads
    (step 2 is painted before the roads, so in fact roads cover them; flowers in 3D should avoid roads, squares and
    gardens).
14. **Shadow direction.** 2D shadows are flat rectangles to the south-east; SPEC.md puts the key light upper left,
    which agrees. Keep one light direction across levels.
15. **Instance counts.** About 300 props and 105 critters over 1860 px, only 320 px visible in 2D. Cull by camera x
    (2D uses `onScreen(x, y, 40)`), instance fences/cabbages/bushes, and pool the 52-62 chickens.
16. **`g.map.id` is undefined**; identify the level by `g.map.level.id === 'village'` or `g.map.theme.id`.

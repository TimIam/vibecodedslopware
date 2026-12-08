# Survey: Level 3, THE FARMS (`the-endgame-is-me/js/levels/farms.js`)

Read-only survey for the 3D port. Paths are relative to `the-endgame-is-me/js/`. `farms.js` is 588 lines; it has **no
`update`, no `hud`, no `decorate`, no `under`/`over`, no water, no scripted scenes**. Everything dynamic comes from the
generic engine (`props.js`, `world.js`), so the 3D side only has to mirror `g.props`, `g.critters`, `g.corpses`,
`g.adds`, `g.ashes`, `g.parts` and paint the ground from `g.map.fields / yards / spurs`.

## 1. Identity

| field | value | where |
|---|---|---|
| `n` | 3 | farms.js:574 |
| `id` | `'farms'` (also `g.map.theme.id`) | farms.js:574, world.js:350 |
| `name` | `THE FARMS` | farms.js:574 |
| `sub` | `TRAMPLE THE CROPS. BURN THE BARNS. SCATTER THE HERDS.` | farms.js:574 |
| `mode` | `'chaos'`, `chaosK: 0.52` (default is 0.55) | farms.js:574, world.js:357 |
| map | `w: 1710, h: 180`, `scroll: 'x'` | farms.js:75, 129 |
| start | `{ x: 40, y: Math.round(trackY(40)), face: 0 }` = (40, 109), facing +x (east) | farms.js:75 |
| arena | `m.arena = { x0: 5, y0: 16, x1: w - 5, y1: h - 20 }` = x 5..1705, y 16..160 | world.js:353 |
| camera (2D) | `cam.x → clamp(boss.x - 160, 0, 1390)`, `cam.y = 0`, eased `1 - exp(-6 dt)` | world.js:372-379 |
| theme | `art.theme = { leash: false }`, `art.canopy = false` (no foreground tree border) | farms.js:583 |

How it ends (generic chaos mode, world.js:1526-1535, 1835-1843): `g.chaos` rises by `value.chaos / g.map.chaosNeed`
for everything wrecked (`chaosNeed = 0.52 × Σ value.chaos` of all props and critters at load). At `g.chaos >= 0.5` a
25-man raid comes (again every 80 s while it stays above), at `g.chaos >= 1` `g.dir.final = true` and the 40-man comes.
Finishing that party calls `mapCleared` → `g.clear = { t: 0 }`, banner `LEVEL CLEARED`. Texts `CHAOS 50%` / `CHAOS 100%`
float over the boss in gold. 5-mans and horse guys (up to 2 at once since `map.n > 2`) arrive all level.

HUD line (render.js:1557-1570, no level `hud`): `LV 3  CHAOS nn%  RAID AT 50` → `LV 3  CHAOS nn%  BIG ONE AT 100` →
`LV 3  BEAT THE 40-MAN` (red) → `LV 3  LEVEL CLEARED`. Line 2 reads `VENGEANCE Xn.nn`. A 42×4 Chaos bar sits right of
`HOARD n` (orange `PAL.orange`, red at 100%, a cream tick at half). The 3D HUD copy must draw this bar (Level 1 never did).

## 2. Map build (`build(g, rng, P)`, farms.js:74-130)

Everything is laid out along one cart track. **Fixed**: the track, 8 farms, alternating sides, the counts per farm.
**Random** (`g.rng`, so saves/seeds reproduce): each farm's x jitter, flip, field sizes, crop types, cow/chicken spots,
hay count, the hedgerow scatter. The 3D view should not re-run any of this; read the results from `g`.

- **Track centre line**: `trackY(x) = 98 + sin(x/95)·20 + sin(x/37 + 1)·4` (farms.js:41; module-private, copy the
  formula). Range about y 74..122. Kept clear by 171 `occ` rects (10 px wide, ±6 px), crops skip `|y - trackY(x)| < 8`,
  trees/bushes skip `< 10`.
- **Start pad**: `occ.take(14, 87, 70, 131, 'start')` (nothing placed there).
- **8 farms**, `i = 0..7`: `cx = 160 + i·205 + (rng − 0.5)·30` (so about 145..1610), `up = i % 2 === 0` (farm 0, 2,
  4, 6 have the yard north of the track, 1, 3, 5, 7 south). `ty = trackY(cx)`.
  - yard centre `yy = up ? clamp(ty − 50, 40, 60) : clamp(ty + 46, 128, 146)`; `flip = ±1` (50/50).
  - **barn** at `(cx + flip·20, yy + (up ? −4 : 2))`; **hut** at `(cx − flip·24, yy + (up ? 8 : −6))`.
  - `yards.push({ x: cx, y: yy, rx: 46, ry: 22 })` (ellipse of trodden earth).
  - `spurs.push({ x0: cx ± 5, y0: ty, x1: cx, y1: yy + (up ? 8 : −8) })` (a side path from the track to the yard).
  - **pen** 34 × 24 px beside the barn, away from the hut: `px0 = barn.x + flip·23 − (flip < 0 ? 34 : 0)`,
    `py0 = up ? clamp(barn.y − 8, 24, 40) : clamp(barn.y − 14, 112, 136)`. If free: `fenceRing(...)` with the gate on the
    track side (`'b'` when up, `'t'` when down) = **12 `fence` props** (6 horizontal: 4 on the closed long side, 2 on
    the gate side with a 16 px gap in the middle; 6 vertical: 3 per short side), and **2 pigs** at
    `(px0 + 8, py0 + 9)` and `(px0 + 22, py0 + 15)`. If the pen does not fit, no fence and the 2 pigs go loose by the barn.
  - **2 cows** on the grass between track and yard: `x = cx ± 35`, `y ≈ ty ∓ 24 (± 3)`.
  - **4 chickens** in the yard: `x = cx ± 20`, `y = yy + (up ? 12 : −12) ± 4`.
  - **2 or 3 haystacks** (50% chance of the third) in a row on the track side of the barn:
    `(barn.x − flip·(2 + k·9), barn.y + (up ? 15 : −15) ± 1.5)`, skipped if occupied.
  - **big field** across the track from the yard: `fw = 70..90`, `fh = 34..42`, x0 = `cx − fw/2 ± 15`,
    `y0 = up ? clamp(ty + 12, 100, 180) : clamp(ty − 12 − fh, 18, 90)`, `y1 = min(y0 + fh, 160)`; crop wheat 65% / cabbage 35%.
  - **small field** on the yard's side: `x0 = cx + (flip > 0 ? −86 : 54)`, 36..46 wide, `y 20..48` (up) or `120..150`
    (down); cabbage/wheat 50/50; dropped if it overlaps anything (pad 3).
- **Sowing** (`sow`, farms.js:64-72): rows every 7 px in y, plants every 8 px in x, alternate rows offset 2 px, jitter
  ±1 x / ±0.75 y; skipped within 8 px of the track and inside any non-field rect (+2). Each plant is its own prop
  (`wheat` or `cabbage`). Roughly 45-60 plants per big field, 16-25 per small one: **about 450-600 crop props**.
- **Hedgerow**: `scatter(rng, 39, 10, 20, w − 10, h − 22, 22, avoid)` (forest.js:15) → up to 39 spots at least 22 px
  apart, away from every non-track rect; each is `oak` (30%) or `bush` (70%) (kinds from forest.js: Level 2's survey
  covers their states and art).
- Returned and kept on `g.map`: `w, h, scroll, start, fields[], yards[], spurs[]`.
  `fields[i] = { x0, y0, x1, y1, crop: 'wheat' | 'cabbage' }`. Nothing is stored on `g.lvl`. `g.water` stays `null`.

Totals: 8 barns, 8 huts, 16-24 hay, ≤ 96 fence segments, ~500 crops, ≤ 39 oak/bush, 16 cows, 16 pigs, 32 chickens.
(About 700 props: under the 1500 purge threshold in props.js:243, so `g.props` indices are stable but still key
3D instances by `p.id`.)

## 3. Prop kinds (farms.js:15-24; defaults props.js:11-14)

Shared prop fields (props.js:35-36): `id, kind, x, y, r, w, h, hp, maxhp, state ('up' | 'down' | 'gone'), burning,
burnT, paid, seed (0..1e6), fallA, hitT (0.12 s white flash when hit), vx, vy, broken, ash`. Collision: rectangle
`w × h` centred on (x, y) when `w` is set, else circle `r`.

| kind | shape | hp | solid | flammable / burnTime / spread | slow (radius) | value pts / venge / chaos | particle colour (`leaves`) |
|---|---|---|---|---|---|---|---|
| `wheat` | r 2 | 1 | no | yes / 3 s / 0.45 | 0.3 (4 px) | 8 / 0.005 / 0.07 | `#c8a64a` |
| `cabbage` | r 2 | 1 | no | yes / 4 s / 0.3 | 0.3 (4 px) | 10 / 0.005 / 0.07 | `#6e9a44` |
| `hay` | r 4 | 1 | no | yes / 5 s / 0.6 | 0.4 (6 px) | 40 / 0.03 / 0.4 | `#c4a858` |
| `fence` | 8 × 2 (or 2 × 8 with `vert: true`) | 1 | no | yes / 3 s / 0.3 | none | 5 / 0.004 / 0.04 | `#8a5a36` |
| `barn` | 34 × 18 | 300 | **yes** | yes / 11 s / 0.3 | none | 260 / 0.2 / 2.4 | `#8a5a36` |
| `hut` | r 8 | 180 | **yes** | yes / 9 s / 0.3 | none | 180 / 0.15 / 1.6 | `#a4845a` |

State machine, the same for all six (props.js:101-241):

- `up` → **`down`** by `knockDown(g, p, ang)`: non-solid ones the moment the boss walks onto them (`bossTouch`,
  `fallA = move direction ± 0.4 rad`), or any damage zone (swipe, stomp…); solid ones when `hp` reaches 0 (walking
  into one bashes it for 45 every 0.4 s, `g.shake ≥ 0.1`). On the fall: 7 particles (16 for solid) of the `leaves`
  colour, speed 15-50 px/s, life 0.5 s, from (x, y − 2); sound `crunch` (`collapse` + `g.shake ≥ 0.2` for solid).
  A `down` barn/hut is no longer solid (walk over it). `fallA` is only *drawn* for crops.
- `burning = true` (from `up` or `down`): `burnT` counts up; a flame particle (`'flame'`, rising 12-26 px/s, life
  0.5-0.9 s) about 15 times a second across its width; fire jumps to flammable neighbours within about
  `(w or 2r) + 10` px; heroes touching it take 20 dps. 2D look while burning: the sprite is overlaid with `#1a120c`
  at alpha `min(0.85, burnT / burnTime × 0.95)` (crops: without the 0.95), plus `drawFlames` (render.js:325-335):
  `min(16, 3 + w/2)` 1×1 or 1×2 px flames re-rolled at 12 fps, colours `#d64a18 / #ffa22b / #fff07a`, in a 5 px band at
  `y − (h/2 + 3)` (rect, up), `y − 9` (round, up) or `y − 2` (down). Smoke clouds come from smoke.js and drift with the
  map's wind.
- `burnT >= burnTime` → **`gone`**, `p.ash = true`, and `g.ashes.push({ x, y, r, w, h, seed })` (r = max(w, h)/2 for
  rects, `r + 2` for round). The renderer stamps each ash once into a persistent ground layer (render.js:289-299):
  a rect `(w + 2) × (h + 2)` or a disc of radius r, 75% filled with `#2a241e` / `#1c1814`, 8% flecks `#5a5248`.
  A standing building burnt goes straight to `gone` + ash: it never shows its ruin.
- Hit flash: `hitT > 0` → sprite overlaid white at alpha 0.6 (only matters for barn and hut, which survive hits).
- Draw order: `down` props sort at `y − 40` (under everybody); `up` props sort at their south edge
  `y + h/2` (rects) or `y` (round) (render.js:120).

### 2D art per kind (all sprites cached, lit from the upper left, inked `#14100c`)

Palettes (dark → light): `THATCH #3a2c14 #5e4a22 #83692e #a88a40 #ccb05a`; `SHINGLE #2a2420 #4a4038 #62564a #7a6c5a
#96866e`; `PLANK #2e1c12 #4a2e1c #5e3b24 #74492c #8a5a36`; `MUD #4a3420 #6a4c30 #86643e #a4845a #bea072`;
`HUT_THATCH #2e2210 #4e3a1a #6e5426 #8e7234 #ae9248`; `HAY #5a4a1a #8a7430 #b49c48 #d8c068 #f0dc8c`;
`WHEAT #6e5a24 #977a30 #b89838 #d6b84c #ecd472`; `CABB #1e3216 #2e4a22 #4f7a34 #6e9a44 #9cc46a`.

- **barn** (`drawBarn`, farms.js:270-282; `paintHouse` 177-226). Seen from the south and a little above: a 36 × 25
  sprite, 17 rows of hipped roof over 8 rows of front wall; drawn from `x − 18`, bottom at `y + 9` (so it stands 6 px
  above its 18 px footprint). Ridge roll at row 6, eave shadow row. Wall: vertical planks (every third column dark),
  one dark 2 × 2 window at the left, a door 8 wide × 6 high in the middle. Shadow: a `#05080a` rect at alpha 0.32,
  36 × 10, offset 3 px east. Variants `v = p.seed % 3`: **0** shingle roof, closed X-braced barn doors (`PLANK[4]`
  diagonals); **1** shingle roof, doors open (black `#120c08` inside, straw `#7e6430` on the sill); **2** thatch roof,
  closed X-braced doors.
  **Down** (`paintRuin` 229-259): a 36 × 22 flat heap at the same spot: the roof (same palette as the variant) lying
  in two slabs split by a jagged diagonal crack (`#1a120c`), a ragged ring of plank wall round the edge, a few holes,
  and 4 loose timbers 5-11 px long (`PLANK[3..4]`) at random angles. No shadow.
- **hut** (`drawHut`/`paintHut`, 285-334). The farmhouse: a round mud drum 7 rows tall (about 15 px across, `MUD`)
  under a thatch cone (apex 1 px wide, eave ellipse 20 × 7 px, radial streaks, darker fringe), a black doorway 3 × 3 at
  the front, one dark window pixel pair on the left. Sprite 21 × 23 drawn from `(x − 10, y − 16)`; shadow 19 × 7 at
  alpha 0.28 offset 4 px east. `v = p.seed % 2` only changes the streak noise. **Smoke wisp** while `up` and not
  burning: 1-2 px of `#b8b0a0` at alpha 0.45 rising 0-5 px above the apex on a 6-frame loop at 2 fps, phase `p.seed`.
  **Down**: a 21 × 14 heap: a lumpy thatch disc radius 5.8 (`HUT_THATCH`) inside a broken ring of mud wall stubs
  (14 positions on an 8 × 5 ellipse, about 35% missing), drawn from `(x − 10, y − 7)`.
- **hay** (`drawHay`, 336-356). `up`: a lumpy dome 11 × 10 (disc radius 4.4, `HAY`), three bright straws on top, a
  dark base line; shadow 9 × 2. Variants `seed % 3` (lump noise). **Down**: 26 loose straws scattered in a 13 × 8
  ellipse.
- **wheat / cabbage** (`drawCrop`, 359-395). `up`, variants `seed % 4`: wheat = 4 stalks 3-5 px tall, each with a
  pale ear on top, 7 × 7 sprite standing on (x, y), **no shadow**; cabbage = a 6 × 5 leafy ball with a dark green ink
  ring (`#16220e`), 1 px shadow. **Down** (trampled): quantised to 8 directions from `p.fallA`: wheat = 3 parallel
  4 px stalks lying along the direction of travel, ear at the far end; cabbage = 9 scattered leaf pixels shifted
  0.8 px that way. Burn darkening as above.
- **fence** (`drawFence`, 398-424; exported, the City Wall level reuses it). Horizontal (`p.w > p.h`): 10 × 6 sprite,
  two posts 4 px tall (`PLANK[4]`) and two rails (`PLANK[3]`) with gaps you can see through, a 1 px shadow line.
  Vertical (`p.vert`, `p.w < p.h`): a 3 px wide, 12 px tall post-and-rail seen end on, shadow on the east. **Down**
  (`seed % 2`): three splinters 3-5 px long at random angles in an 11 × 9 patch.

## 4. Critters (farms.js:26-30, 426-488; engine props.js:310-381)

Critter fields: `id, kind, x, y, hx, hy (home), hp, r, dead, gone, walk (gait counter), fx (±1), face (atan2 of the
last move; undefined until it first moves), moving, tx, ty (wander target), scared (s left), hitT, seed, zapT`.

| kind | r | hp | wander spd | flee spd | fear radius | value pts / venge / chaos | extras |
|---|---|---|---|---|---|---|---|
| `cow` | 3.5 | 60 | 6 | 17 | 42 | 200 / 0.15 / 0.6 | `raise: 'skel_cow'`, `cry: 'kill'` |
| `pig` | 2.5 | 40 | 8 | 21 | 40 | 150 / 0.1 / 0.4 | `raise: 'skel_pig'` |
| `chicken` | 1.5 | 10 | 10 | 30 | 34 | 60 / 0.05 / 0.12 | `bits: 'cream'`, `feathers: true` |

Behaviour (generic): **graze** = stand still, then (0.4/s chance) walk at `spd` to a spot within ±15 x / ±10 y of
home; **flee** = when the boss is within `fear` px or for 4 s after being hurt (`scared`; Roar sets 5 s in range):
run straight away from the boss at `flee` px/s with a ±0.4 weave. Pushed out of solid props only (barns, huts); fences are not solid, so
a pig walks or runs straight through a standing pen fence without knocking it down (critters never damage props).
Clamped to x 4..1706, y 14..162. All three have
`trample: true`: the boss touching one kills it (999 damage, cause `'melee'`).

2D look: character maps facing right, mirrored when `fx < 0`, ringed in ink, 2 walk frames (legs swap; 1 px bob on
frame 1), frame rate from `c.walk` (×1.4 when scared), 1 px shadow, white flash at alpha 0.7 while `hitT > 0`. While
the Beam holds one (`c.zapT > g.t`) it flickers white / black x-ray skeleton (render.js:1217-1254).

- **cow**: 13 × 6 px. Horns `#e6d9b8`, back `#a06a43`, body `#835233`, belly `#5a3622`, white patches `#e8e0cc`,
  pink nose `#d89a84`, dark legs `#3a2418`, tail `#4a2c1c`. Every third cow (`c.seed % 3 === 0`) is a **white cow
  with black patches** (`COW_PAL2`: `#ece6d6 / #d4ccba / #9a9284`, patches and head `#2a2420`).
- **pig**: 10 × 6 px, pinks `#f4b4b0 / #e2948e / #b86a66`, ear `#c06a72`, snout `#c87a7a`, curly tail pixel.
- **chicken**: 4 × 5 px, white `#f2efe2`, grey `#c8c0ac`, red comb `#d8473a`, yellow beak and legs `#e8b83a`. When
  standing it sometimes **pecks** (`HEN_PECK` frame: head down) gated by `sin(g.t·3 + seed) > 0.4`.

Death (`hurtCritter`, props.js:321-349): `+pts` text in cream, 6 particles of `d.bits || 'blood'` (chicken: cream),
sound `kill`, and a corpse `{ critter: kind, x, y, t: 0, fx, charred, squish }` in `g.corpses` (lives 40 s, fades over
the last 10). `charred` when killed by fire or the beam (or later when fire touches the corpse: `charAt`); `squish`
when trampled/clawed. **Chicken**: also 16 feather particles (`float: true`; `#f2efe2` 70% / `#c8c0ac` 30%, or
`ember`/`flame` if burnt) that puff into a 10 × 8 px cloud and sink over 3.4-4.6 s (world.js:2449-2459).

Corpse art (farms.js:461-488): on its side, legs in the air, a red (`#a3201a`) pool underneath: cow 13 × 6, pig
10 × 5, hen 5 × 4. `squish` adds a wider blood pool and draws the body scaled 1.45 × 0.6 (render.js:1260-1281).
`charred`: the same map recoloured to charcoal by brightness (`#15110d #221c17 #2e2620 #3d352d #565048`), blood to
soot, and a single `#ff9a2e` ember blinking for 6 s. Note: the cow corpse always uses the **brown** palette, even for
a white cow.

## 5. Adds (farms.js:33-36, 490-513; engine world.js:2580-2858)

Only made by the player's own Necromancer add (`necro`, a level of the Call Adds ability) from a cow or pig corpse
within `NECRO_RANGE` 90 (lowest priority: hero corpses first). Chickens raise nothing. Raising removes the corpse,
shows `RISE` in green, 12 `heal` particles, event `rise`, and unlocks the achievement `ABOMINATION`.

| kind | name | hp | r | spd | dmg | rate (s) | reach | sense |
|---|---|---|---|---|---|---|---|---|
| `skel_cow` | `BONE COW` | 150 | 3 | 24 | 24 | 1.2 | 4 | 70 |
| `skel_pig` | `BONE PIG` | 90 | 2.5 | 36 | 12 | 0.7 | 3 | 70 |

They fight for the boss: plain melee adds (walk to the nearest hero in `sense`, bite for `dmg`, event `bite`,
`a.swing = 0.2`), heel to the boss when idle, never stray more than 95 px from it, and **crumble** (8 `bone`
particles) when their necromancer dies. Add fields: `x, y, hp, maxhp, r, walk, moving, fx, hit (flash), swing,
owner, t`. No projectiles.

2D look (`drawSkel`): the cow and pig as skeletons in bone `#e8e2cc / #b8b09a`, skull `#f2efe2`, a rib cage you can
see through (`x` = `#2a2420` gaps), horns `#a8977a` on the cow, a **green eye socket** `#7cff8a`; the whole sprite
flashes green at alpha 0.5 one frame in five (6 fps, phased by `a.id`). 2 walk frames + a **bite** frame (jaw dropped
and pushed forward) while `a.swing > 0`. White flash on `a.hit > 0`. The generic `drawAdd` adds a ground shadow and a
5 px gold health bar 7 px above when hurt.

## 6. update / scripted events

None. The level has no `update`, no timers, no secret, no cutscene. (The cow sprite and palettes are exported at
farms.js:588 for the City Wall's cow and the secret level's steers; those belong to those surveys.)

## 7. Art

- **`ground(ctx, m, h)`** (farms.js:517-571), painted once into a 1710 × 180 canvas, in this order:
  1. Meadow: per-pixel value noise (`vnoise(x/30, y/30)·0.55 + vnoise(x/9 + 40, y/9)·0.3 + hash·0.2`, checker dither)
     over 4 greens `#2e4224 #364c29 #3f562f #4a6336`.
  2. 3420 single-pixel tufts/flowers at hashed spots: yellow `#e8d23a` 6%, cream `#f4ecd2` 4%, pink `#ee8fbf` 3%,
     light tuft `#56763a` 47%, dark tuft `#26381e` 40%.
  3. **Yards** (`m.yards`): a noisy ellipse `rx 46, ry 22` of trodden earth `#5e4c32` (flecks `#4a3a26`, `#6e5a3c`)
     with a 20% grassy rim `#4a5230 / #55502e`.
  4. **Fields** (`m.fields`): furrows running east-west with a 3-row period: row 0 dark `#3a2a1a`, row 1
     `#5a4228 / #644a2c`, row 2 `#4c3822 / #56402a`; stubble flecks `#8a7434` (wheat, 18%) or `#3e5a2a` (cabbage, 10%);
     a 1 px headland `#3e4e28 / #4a3a24`; nothing painted within 5 px of the track.
  5. **Cart track** along `trackY(x)`: two ruts at `cy ± 2` (`#4a3a26 / #3e3020`), worn earth `#5a4a30 / #665438` at
     55% cover in the outer bands (|dy| 3..4) and 25% of the crown, so a grassy crown shows between the ruts. Total
     width 9 px.
  6. **Spurs** (`m.spurs`): the same two ruts 4 px apart with a worn centre, from (x0, y0) on the track to (x1, y1) in
     the yard, wobbling sideways `sin(t·5 + x0)·3`.
- `decorate`, `under`, `over`: none. `canopy: false`. No weather, no lighting change: plain daylight, the standard
  south-east drop shadows (`#05080a` at alpha 0.25-0.35), smoke by the map wind.
- Scorch: `g.ashes` stamped into a second persistent layer over the ground (section 3).

## 8. 3D asset list

Sizes in world px (1 px = 1 unit). Collision footprints must not change; heights are free. Suggested scale follows
SPEC.md (heroes 6-7 tall, boss 15 at the shoulder), so things are a little larger than the 2D sprites.

| # | asset | kind | size (L × W × H) | variants | states the engine must show | clips |
|---|---|---|---|---|---|---|
| 1 | `barn` | destructible | 34 × 18 footprint, walls 9, ridge 17 | 3 by `seed % 3`: shingle + closed X doors, shingle + open doors (dark inside, straw), thatch + closed doors | up; hit flash; burning (darken to `#1a120c` by `burnT/11` + flames + smoke); down = `barn_ruin`; gone + scorch decal | none (optional short collapse tween) |
| 2 | `barn_ruin` | static | 36 × 22 × 3 | shingle / thatch | two roof slabs, cracked, wall stubs, 4 loose timbers; can burn | none |
| 3 | `hut` | destructible | drum 15 across × 7 tall, cone to 15, eave 20 across | 2 (thatch streaks; or one + random yaw) | as barn (burnTime 9) + chimney smoke wisp from the apex when not burning | none |
| 4 | `hut_ruin` | static | 20 × 14 × 3 | 1-2 | thatch heap in a broken mud ring | none |
| 5 | `haystack` | destructible | 9 across × 6 tall dome | 3 | up; burning; down = `hay_scatter` | none |
| 6 | `hay_scatter` | static | 13 × 8 × 0.5 | 2 | flat loose straw | none |
| 7 | `wheat_clump` | destructible, **instanced** (~350) | 4 × 3 × 6 | 4 | up (sways in wind); down = flattened along `fallA` (rotate + squash, or a `wheat_flat` mesh); burning tint | none (shader sway) |
| 8 | `cabbage` | destructible, **instanced** (~200) | 5 × 5 × 3 | 4 | up; down = `cabbage_flat` (torn leaves, offset along `fallA`); burning tint | none |
| 9 | `fence_segment` | destructible, instanced (≤ 96) | 8 long × 1 × 4, two posts two rails | 1 (rotate 90° when `p.vert`) | up; down = `fence_broken` (3 splinters); burning | none |
| 10 | `cow` | critter | 11 × 4 × 7 | 2 coats: brown with cream patches, white with black patches (`seed % 3 === 0`) | walk/graze, run (flee), hit flash, beam zap | idle, graze, walk, run, death |
| 11 | `pig` | critter | 7 × 3.5 × 4 | 1 | same | idle, walk, run, death |
| 12 | `chicken` | critter | 3 × 2 × 3 | 1 | same + peck | idle, peck, walk, run |
| 13 | corpses: `cow_dead`, `pig_dead`, `chicken_dead` | static (or the death clip's last pose) | as the animal, on its side, legs up | normal / charred (charcoal material) / squished (scale 1.45 × 0.6 on the ground + blood decal) | fade out from 30 s to 40 s; ember for 6 s after charring | none |
| 14 | `skel_cow` | add | 11 × 4 × 7 | 1 | walk, bite on `a.swing > 0`, hit flash, green socket glow flicker, health bar | idle, walk, bite, crumble |
| 15 | `skel_pig` | add | 7 × 3.5 × 4 | 1 | same | idle, walk, bite, crumble |
| 16 | `oak_1..3`, `bush_1..3` | destructible (forest kinds) | already in `env.glb` | reuse | need Level 2's fallen/burning treatment | none |
| 17 | ground: `farms_ground` | runtime texture / mesh | 1710 × 180 plane (+ margin beyond the edges) | built at load from `m.fields`, `m.yards`, `m.spurs`, `trackY` | meadow, yards, furrowed fields, rutted track, spurs; scorch decals from `g.ashes` | none |
| 18 | effects (three.js, no GLB) | effect | - | - | feather puff (16 `float` parts), `leaves`-coloured debris parts (hex colours as `p.kind`), flames on burning props, chimney wisp, blood/cream bits, bone crumble, `RISE` heal sparkle | - |

Model count: **9 scenery/prop models with 6 wreck models (rows 1-9), 3 animals + 3 corpses, 2 bone adds** = 23 meshes
in about 12 GLB-worthy assets, 5 of them rigged (cow, pig, chicken, skel_cow, skel_pig; the bone adds can share the
cow and pig rigs).

## 9. Risks and open questions

- **Prop count.** ~500 crops + ~96 fences, each with its own state, burn timer and fall angle. Use `InstancedMesh`
  per (kind, variant, state) with per-instance colour for the burn darkening, rebuilt only when `g.propsDirty` or a
  state changes; key by `p.id`. Flames/smoke for dozens of burning crops at once need a pooled particle system.
- **2D buildings are drawn as a south elevation** standing 6 px above their footprint, with the door facing south
  (the camera). In 3D the barn door should face the track: north for `up` farms, south for the others; the 2D data
  has no facing, so derive it from `Math.sign(trackY(p.x) − p.y)`. Same for the hut doorway. A barn 17 tall hides
  whatever is north of it from a 3/4 camera (2 px pigs in a pen behind a barn on `down` farms): consider fading
  buildings that cover the boss or heroes.
- **The level is 1710 px long and scrolls.** The Level 1 camera frames the whole 320 × 180 field; here the camera has
  to follow `g.cam.x` (or the boss) while still showing the full 180 px depth, and the world needs dressing beyond
  y < 0, y > 180 and both ends (the 2D game simply shows nothing there). Heroes walk in from off-map edges.
- **Ground is a per-pixel painting** from noise; `trackY` and the paint helpers are module-private. Either re-create
  it as a canvas texture on the 3D side with the same formulas (crisp at 1 px = 1 texel will look pixelated next to
  smooth models) or rebuild it as painterly geometry/decals from `fields / yards / spurs`. Field furrows run east-west
  with a 3 px period; crop rows sit every 7 px, so furrows and plants do not line up exactly in 2D either.
- **Scorch marks** are stamped into a persistent 2D layer from `g.ashes` (rect for barns/fences, disc otherwise) and
  flagged `a.stamped` by the 2D renderer; the 3D side must track its own "seen" set rather than that flag.
- **`fallA`** is quantised to 8 directions in 2D and only drawn for crops; in 3D use it continuously (and for fences
  and haystacks too, if wanted). Barn/hut ruins ignore it.
- **Draw-order trick:** fallen props sort at `y − 40` so they are always under units; in 3D they are simply flat on
  the ground, but keep wrecks low (≤ 3 px) because a `down` building is walkable and heroes/boss stand on it.
- **Critter facing** is only left/right in 2D (`fx`); `c.face` exists but is undefined until first movement and flips
  hard when fleeing with the ±0.4 weave: smooth the yaw. Initial yaw: `fx > 0 ? 0 : π`.
- **Walk cycle timing** comes from `c.walk` (advances `speed × dt × 0.5`), not from time: drive the clip phase from it
  so fleeing looks faster. The hen peck is a pure render-side dice roll on `g.t` and `c.seed`.
- **Beam x-ray** (white flicker / black body with bones at 18 Hz) is a per-sprite pixel trick; in 3D swap to a flat
  black material with a bone overlay or a simple strobe.
- **Charred livestock** use a brightness-to-charcoal remap of the sprite; in 3D a charcoal material swap plus ember
  particle. White cows die as brown corpses in 2D (a quirk; the 3D port can keep the coat, since the corpse record has
  no seed: it would have to be matched by position at death, or accept brown).
- **Corpse identity:** `g.corpses` entries have no id and no seed; match them to the critter that died by position on
  the frame it appears (to carry coat, yaw and pose over), and remove on disappearance (40 s, or raised by a necro).
- **Pens:** pigs are held in only by `solidPush`, and fences are not solid, so in 2D pigs can already wander through
  a standing fence when fleeing; do not add fence collision in 3D.
- **Hex-coloured particles:** `knockDown` passes the kind's `leaves` hex string as the particle `kind`
  (`PAL[p.kind] || p.kind`), so the 3D particle code must accept raw hex kinds, not only the named ones.
- **Chimney smoke** on huts is render-only (not in `g`); the hut has no chimney in the model, the wisp comes from the
  smoke hole at the apex.

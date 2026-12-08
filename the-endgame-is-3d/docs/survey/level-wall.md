# Survey: Level 5, THE CITY WALL (`the-endgame-is-me/js/levels/wall.js`)

Read-only survey for the 3D port. All line refs are `wall.js` unless a file is named. World px = three units
(SPEC.md: world x -> X, world y -> Z, height -> Y). "North" = small y = the wall.

## 1. Identity

| field | value | ref |
|---|---|---|
| n / id | `5` / `'wall'` | :1023 |
| name / sub | `THE CITY WALL` / `THEY PULLED UP THE BRIDGE.` | :1023 |
| mode | `'timed'` (no laps-to-win, no Chaos meter; raids on a clock) | :1023, world.js:1530 |
| map size | `WW = 1284`, `WH = 180` (`w`,`h`) | :17, :157 |
| scroll | `scroll: 'x'`, and **`wrapW: 1284`**: the world is a ring | :157 |
| start | `{ x: 70, y: 122, face: 0 }`; `enter: { x: 70, y: 196 }` (boss is walked on from below the screen by `enterStep`, world.js:787, at `BOSS_SPEED*0.9` = 20.7 px/s; no control until it arrives, `g.entering`) | :87, :157 |
| camera (2D) | `cam.x = max(m.looped ? -Inf : 0, b.x - 160)`, `cam.y = 0` (world.js:375). Left edge holds until the first lap is done | |
| arena | `x0 = 5` until `m.looped`, then `-Infinity`; `x1 = Infinity`; `y0 = 16`, `y1 = 160` (world.js:351, :358, wall.js:234) | |
| hero spawns | `edges: [0, 1, 3]` (left, right, bottom: never the top), `sideBand: [86, 140]` (world.js:1512) | :158 |
| raids | first when `g.t - g.levelT0 > 55`, then every 110 s with no raid up: 25-man, every third one 40-man (world.js:1531). 5-mans/riders as usual | |
| ends | a wall section's prop leaves `'up'` -> `s.breached`; boss walks into the gap (`b.y < 48`, `b.x` within the section +/-2) -> `api.walkOff` -> `levelCleared('INTO THE CITY', 'THE HOARD OPENS IN A MOMENT.')`; boss auto-walks north at `BOSS_SPEED*1.1` steering to the breach centre; when `b.y < V.y - 26` event `'walkoff'`, 1 s later `g.store = true` (world.js:711-730, :452). Camera freezes during the walk-off (world.js:373) | :197-205 |
| alt exit | kill the Evil Cow -> `api.scene(g,'cow',x,y)` -> secret level (fen) | :253 |
| hud line | `hud(g)` :304: `INTO THE CITY` (walkoff) / `THE WAY IS OPEN. WALK IN` (any breach) / `WALL n/40`, `TOWER n/48`, `GATE n/36` for the most-hurt standing section (`hits = round((maxhp-hp)/45)`, capped at total-1) / else flavour rotating every 9 s: `THE GATES ARE SHUT`, `THE CITY HOLDS ITS BREATH`, `THEY ARE WATCHING FROM THE WALL`, `THE MOAT IS DEEP AND COLD` | |

Constants (:16-30): `MOAT0 = 42`, `MOAT1 = 72`, `WALL_B = 42`, `BASH = 45`, `GATE_X0 = 848`, `GATE_X1 = 874`,
`OLD_X = 300`, `roadY(x) = 128 + sin(x*TAU/WW*2)*7 + sin(x*TAU/WW*6 + 1)*2` (periodic over one lap; also exported as
`level.roadY` and `g.map.roadY`), `gateLaneX(y) = 861 + sin(y/15)*3`, `oldLaneX(y) = 300 + sin(y/11)*4`.

Bands of the map, north to south (world y):

| y | what |
|---|---|
| 0..42 | the wall's hitboxes (one solid rect prop per section). 2D ground under it: dark scarp |
| 42..72 | the moat: water grid rows 7..11 (cell 6 px), 5 rows deep, all the way round |
| 72..76 | muddy outer bank |
| 76..~140 | town ground ("yard"), houses at y 86..120, lanes up to the two bridges |
| roadY(x) +/-6 (121..137) | the paved high street, kerbs at +/-6 |
| 138..143 | a short row of cottages/houses south of the street |
| ~144..180 | fringe: grass, three ploughed plots |

## 2. Map build (`build(g, rng, P)` :86-159)

Order matters for the rng stream; a 3D port should not re-run build, it should read the results off `g`:
`g.water`, `g.props`, `g.critters`, `g.map.wall`, `g.map.paths`, `g.map.debris`, `g.map.key`.

**Water** (:88-107). `P.makeWater(1284, 180, 6)` -> `cols = 214`, `rows = 30`, `a: Uint8Array` (0 land, 1 water,
2 filled/walkable). `setWater(0, 42, 1283, 71, 1)` -> rows 7..11 all water. `water.wrap = true` (x wraps;
props.js:267). Pre-filled cells (value 2):
- old bridge at `oc = 50` (x 300): row 7: col 50; row 8: 50; row 9: 49,50; row 10: 50; row 11: 49,50,51 (fixed).
- drawbridge outer landing: row 11, cols 142..144 (x 852..870) (fixed).
- silt: 26 tries, random col, row 11 (75%) or row 10; skipped within 30 px of OLD_X or of x 861, and never within 2
  cells of another filled cell in that row (random).
Nothing starts crossable: the boss (r 10) is stopped by `hitsWater` sampling 8 points at radius 8.5 (world.js:648,
props.js:289), so a causeway must be about 3 cells (18 px) wide. `g.waterDirty = true` is set whenever cells change
(build, `fillWater`); nobody in the 2D code clears it, so the 3D side may clear it after rebuilding its water mesh.

**The wall** (`layoutWall()` :60-84, fixed, no rng). 38 sections `g.map.wall[i] = { i, kind, x0, x1, postern?,
banner?, total, label, drawn, prev, next, prop, hit?, breached?, openL?, openR? }`; 36 have a prop (sections 0 and
37 are padding outside 0..1284 for the 2D texture only: `prop` undefined). 28 curtains, 7 towers, 1 gate:

```
1:c[0,39] 2:c[39,79] 3:c[79,118] 4:c[118,158] 5:T[158,182] 6:c[182,220] 7:c[220,257] 8:c[257,295]
9:c+postern[295,333] 10:c[333,370] 11:c[370,408] 12:T[408,432] 13:c[432,469] 14:c[469,506] 15:c[506,544]
16:c[544,581] 17:c[581,618] 18:T[618,642] 19:c[642,679] 20:c[679,716] 21:c[716,752] 22:c[752,789] 23:c[789,826]
24:T+banner[826,848] 25:GATE[848,874] 26:T+banner[874,896] 27:c[896,939] 28:c[939,982] 29:c[982,1025]
30:c[1025,1068] 31:T[1068,1092] 32:c[1092,1134] 33:c[1134,1176] 34:c[1176,1218] 35:c[1218,1260] 36:T[1260,1284]
```
(curtain widths 37..43; plain towers 24 wide, the two gatehouse towers 22 wide; the tower at 1260..1284 "stands over
the join".) Each prop: `P.addProp(g, s.kind, (a+b)/2, 21, { w: b-a, h: 42, lastHp: hp, sec: s.i })`, so `p.w`
overrides the kind's nominal `w`. `s.prev`/`s.next` are ring neighbours among real sections (used so two adjacent
breaches lose the stubs between them).

**Buildings** (:120-141, random). `keep` circles: around the start column (x 70, y 112..180 step 8, r 26), along the
gate lane (r 18) and old lane (r 14) for y 70..140, plus (300, 88, r 20) and (600, 94, r 22).
- `scatter(rng, 74, 20, 86, 1264, 120, 25, keep)` minus spots within 15 px of the street: up to 74 buildings north of
  the street, min spacing 25.
- `scatter(rng, 16, 24, 138, 1260, 143, 34, keep)` minus near-street: up to 16 south of the street.
- kind by `k = rng()`: north of the street `<0.34 wl_cottage`, `<0.72 wl_house`, `<0.86 wl_barn`, else `wl_watch`;
  south: `<0.6 wl_cottage` else `wl_house`. Positions rounded to whole px.
- 45% of cottages/houses get 1..2 `chicken` critters (kind defined in farms.js:29) on the street side of the building.
- each building pushes a cobbled path into `g.map.paths`: `{ x, y0, y1, w (1|2 half-width), wob }` from its door
  side to `roadY(p.x)`; centre line `x + sin(y/7 + wob)*1.5`.

**Street furniture** (:143-148). 14 tries of `wl_cart`/`wl_stall` (50/50) at `x = 120 + rng*1084`,
`y = roadY(x) +/- 10` (skipped near start or keep circles); two fixed `wl_stall` beside the gate lane at
(gateLaneX(96)-17, 96) and (gateLaneX(112)+18, 112).

**Starting rubble** (:150-151, fixed): `wl_timber` at (278,96), (314,104), (330,90) (the old bridge's timbers);
`wl_block` x5 at (588,88), (600,86), (612,90), (594,98), (608,100) (mason's yard).

**Stored on the map** (:157): `wall`, `paths`, `debris` (`[{ kind, x, y, p }]`, the home of every rubble lump),
`laps: 0`, `maxX: 70`, `edges`, `sideBand`, `key` (random int, the 2D texture cache key; fine as a 3D seed), `roadY`.
Set later by `update`: `looped`, `lastX`, `dist`, `dir`, `cowGone`. `g.lvlCow = null` at build.

**The ring** (world.js:950-969 `wrapWorld`). Every step, every prop, critter, unit, add, corpse, fire, ice, ghost,
shot, stuck shaft, crater, particle and ring whose x is outside `[boss.x - 642, boss.x + 642)` is moved by a whole
`1284`. So entity x values in `g` are unbounded and always the copy nearest the boss; the 3D view just mirrors
`p.x`. Things NOT in `g` (ground, wall section canonical `x0/x1`, paths, ploughed plots, the water grid) must be placed
at `x + 1284 * round((ref - x) / 1284)` with `ref` = camera/boss x, or tiled. A section's live x is `s.prop.x`.

## 3. Prop kinds (`kinds` :34-50; defaults props.js:11)

Common prop fields (props.js:35): `id, kind, x, y, r, w, h, hp, maxhp, state ('up'|'down'|'gone'|'carried'),
burning, burnT, paid, seed, fallA, hitT (0.12 s white flash), vx, vy, broken`, plus `bashT`, `tracked`, wall extras
`lastHp`, `sec`. Rect when `w` is set (centre x,y), else circle `r`.

### Wall pieces: `wl_curtain`, `wl_tower`, `wl_gate`

| kind | footprint | hp | bashes | notes |
|---|---|---|---|---|
| `wl_curtain` | (37..43) x 42, y 0..42 | 1800 | 40 | `label 'WALL'` |
| `wl_tower` | 24 (22 at the gate) x 42 | 2160 | 48 | `'TOWER'`; the only kind with a ballista |
| `wl_gate` | 26 x 42 | 1620 | 36 | `'GATE'` |

`solid: true, breaks: true`, value 0, not flammable, no rubble. Bashing: walking into it deals `b.bash || 45` every
0.4 s (`bashT`, props.js:191); swipes/stomps etc. also hit through `damageZone`. **Hits only count from across the
moat**: in `update` (:170-183) if `b.y >= 75` the hp is put back to `p.lastHp` (30% chance of one `'spark'`
particle at y 38); if `b.y < 75` `lastHp = hp`, `s.hit = true`, 4 `'dust'` particles near the boss's x at y 32..40.
When hp <= 0 `knockDown` sets `state = 'gone'` (props.js:110) and `update` marks `s.breached` (:184-194):
`g.shake >= 0.7`, 40 particles (`'dust'` 60% / `'rock2'`) fanning up from y 22..42 across the section, score
`round(3000 * g.mult)`, text `+N` gold at (p.x, 56), sound `'collapse'`, banner `THE GATE IS DOWN` or
`THE WALL IS DOWN` / `THE CITY IS OPEN. WALK IN.` (4 s). The level does not end until the boss walks in, so more
sections can be broken afterwards (achievement `ALL_OF_IT` when all 36 are down, world.js:3160).

Renderer states: `stageOf(s)` :562: by `f = hp/maxhp`: `>0.8 -> 0`, `>0.55 -> 1`, `>0.3 -> 2`, else `3`; not `'up'`
-> `4` (breach). Plus `p.hitT > 0`: a white overlay across the whole section, alpha `hitT/0.12*0.45` (:685).

2D look (a 48 px tall texture, `TH = 48`, drawn with its row 0 at world y 0; the face's foot is at row 44 ~ y 42..45;
palette `ST = #2b2924 #423e35 #555046 #6a6455 #827b67 #9a927b #b3aa90` limestone dark->lit, `MOSS = #2f3c20 #3e4e28
#4f6230`, `WOOD = #3a2416 #553620 #6e4a2a #866034`, `IRON = #1e1e22 #3a3a40 #62626a`, `INK = #14100c`):
- **curtain** (`paintCurtain` :345): rows 10..14 wall walk (flagstones, `ST[5]`), rows 15..21 crenellation: merlons
  5 px wide every 7 px (lit top `ST[6]`, shadow side `ST[1]`), row 22 string course `ST[6]`, rows 24..41 coursed
  ashlar (courses 4 px, stones 6..9 px long, joints `ST[1]`), moss/grime increasing below row 34, drain stains every
  23 px, rows 42..44 mossy waterline, last row `#1d2a2e`. One arrow slit (1 px wide, rows 27..32) at the section's
  middle. So face height ~34 px to the walk, ~28 px to the top of the merlons' base; **visible height ~34 px**.
  `postern` section (i 9): a bricked-up arch 13 px wide, rows 26..41, centred x 300 (bricks `#4a4038`,
  `#5e5348/#6a5c4e/#544a40`, pale ring).
- **tower** (`paintTower` :431): a round drum 24 wide, rows 1..44 (**~43 px tall**, ~9 px taller than the curtain),
  shaded as a cylinder (`lit = 3.3 - nx*1.6 - nx^2*1.1`, lit from the left), parapet ring rows 1..7 with merlons,
  machicolations rows 8..9 (checker of INK/stone), ink outline on both edges, arrow slits at centre rows 15..20 and
  +/-5 px rows 28..32, moss low down. `banner` towers (the two at the gate): a 7 px wide red swallowtail banner rows
  11..25 (`#a8362a` / `#8a2a20`, edge `#4a140f`) with a gold device (`#e8c050`), iron hooks. Towers stand proud of the
  curtain: `under` draws an 8 px flank strip (`wl-towerside`) where the drum turns.
- **gate** (`paintGate` :477): gatehouse 26 wide, top at row 8 (**~36 px tall**), merlons 4 of every 6 px rows
  10..15, string course row 16; a round arch (radius 9, springing row 30, crown row 21) filled by the **raised
  drawbridge**: vertical boards 3 px wide (`WOOD`), iron bands at rows 25 and 36 with rivets, voussoirs round the
  arch (`ST[5]/ST[4]`, darker on the right), two chains from the drawbridge's top corners up into the gatehouse
  (rows 16..23, IRON). Damage on the gate: splintered boards (dark `#1a120a` streaks), from stage 2 holes showing
  the portcullis (`IRON[1]` grid on `#0c0a08`).
- **damage** (`damage` :396) on curtain/tower: `stage*2` jagged vertical cracks (length `8..18 + stage*3`, `#16130f`);
  stage >= 2: `stage-1` merlons knocked off (5 px gaps, pale fresh scars `ST[6]/ST[2]`); stage 3: a hole in the face
  ~13 x 11 px showing the dark rubble core (`#1a1712`, pale rim `ST[6]`), 9 bits of spall at the foot.
- **breach** (`paintBreach` :532, stage 4): the section is cleared; ragged broken stubs 3 px wide at each end rising
  to rows 14..23 (omitted on a side whose neighbour is also breached: `s.openL/openR`), a rubble mound up to 13 px
  high centred in the gap (parabola, `ST` tones), and behind it the dark street inside (`#15120e`, floor `#2c261e`/
  `#3a3226`, a few lamp-lit windows `#f0c060`/`#b07a30`, dark house blocks `#1f1a14`).

### Outlying buildings (drawn by `drawBuilding` :906)

| kind | footprint (px) | hp (bashes) | flags | rubble left | value |
|---|---|---|---|---|---|
| `wl_cottage` | 18 x 12 | 135 (3) | solid, flammable `burnTime 8`, `spread 0.25` | 2 x `wl_timber` | 320 pts, venge 0.3 |
| `wl_house` | 20 x 14 | 270 (6) | solid, not flammable | 3 x `wl_stones` | 480, 0.42 |
| `wl_barn` | 28 x 16 | 225 (5) | solid, flammable `burnTime 10`, `spread 0.3` | 3 x `wl_timber` | 520, 0.45 |
| `wl_watch` | circle r 7 | 360 (8) | solid, not flammable | 3 x `wl_block` | 650, 0.55 |
| `wl_cart` | circle r 4 | 1 | not solid (trampled by walking through), flammable `burnTime 4` | 1 x `wl_timber` | 60, 0.06 |
| `wl_stall` | 12 x 8 | 1 | not solid, flammable `burnTime 4` | 1 x `wl_timber` | 90, 0.08 |

State machine (props.js): `'up'` -> `knockDown` -> `'down'` if flammable (cottage, barn, cart, stall: a ruin that
can still burn) or `'gone'` if not (house, watchtower vanish, leaving only their rubble props). Burning
(`p.burning`, `p.burnT` 0..burnTime) ends in `'gone'` + an entry in `g.ashes` (`{x,y,r,w,h,seed}`, a scorch stamped
on the ground). Rubble spawns within `min(w,h)/3` (or r) of the centre at knock-down; 16 `'splinter'` particles,
shake 0.2, sound `'collapse'` (solid) / 7 particles + `'crunch'` (cart, stall).

2D look, `v = p.seed % 4` (roof palettes `THATCH = #4a3a1e #64502a #7e6834 #9a8244 #b49a56`, `SLATE = #262b34
#343b48 #454e5e #5a6476 #727c90`, `SHINGLE = #3a2016 #55301e #6e4028 #875234 #9e6440`):
- **3/4 house** (`paintHouse` :813): the roof covers the whole footprint (W x D) lifted by the wall height (6 px; 7
  for the barn), a gabled roof with the ridge running east-west through the middle (north slope lit, ridge
  brightest, south slope shaded), ink eaves; the south (front) wall shows below it, W x wallH; soft shadow to the
  lower right `rgba(6,8,6,0.4)`. Drawn so the footprint's south edge is the wall's top: sprite spans
  y `p.y - h/2 - wallH - 1` .. `p.y + h/2 + 3`. **So total 3D height ~6-7 px wall + roof pitch.**
  - cottage: thatch roof (mottled), half-timbered front (`#c8b48a` daub, `#4a3020` posts at the corners, middle and
    sill/plate), door 3 x 4 (`#2e1c10`) at `0.3 + (v%3)*0.15` of W, two 2 x 1 windows, 70% lit `#f0c050`/`#ffe890`.
  - house: slate roof with staggered slates, coursed stone front (`#7a7464 #8a8370 #6c6758`, joints `#4a463d`),
    same door/windows, a chimney 4 x 5 near the right end (`#8a8370`/`#5a564a`).
  - barn: shingle roof, plank front (`WOOD`), a double door 8 x 6 with X bracing (`WOOD[3]` on `WOOD[1]`) centred, a
    hay-loft door/vent 3 px at the ridge middle.
- **watchtower** (`paintWatch` :876, sprite 19 x 28): a round stone tower 13 px across, body 15 px tall (rows
  10..25, `ST` coursed, shaded as a cylinder) under a **conical roof** 11 px tall and up to 17 px wide (slate if
  `v % 2` else shingle, seams from the apex, ink eave), gold finial `#e8c050`, a 3 x 5 door, one lit slit window
  `#e8b04a`. Foot at `p.y + 4`. **Total ~25 px tall: the tallest thing south of the moat.**
- **damage on any building**: when `k = 1 - hp/maxhp > 0.3`, `floor(k*8)` short ink cracks at seeded spots; burning:
  sprite darkened toward `#1a120c` by `min(0.85, burnT/burnTime*0.9)` plus `drawFlames` (render.js:324: 3..16 flame
  pixels flickering at 12 Hz along the top edge, `PAL.fire1..3`) and smoke (smoke.js); hit: white flash alpha 0.6
  while `hitT > 0`.
- **ruin** (`drawRuin` :935, state `'down'`: cottage, barn, cart, stall only), `v = seed % 3`: a flat patch the size
  of the footprint (+2) of charred/ashen speckle (`#1c1814`, `#2a241e`, `#5a5248`, thatch `#4a3a1e`) with
  `3 + (W>>3)` fallen beams (`WOOD[0..1]`, 4..W/2 px long, random angles); the stall's ruin keeps a red rag
  (`#a8362a`) and a cream scrap (`#d8c39a`). Burning ruin darkened as above. Ruins sort under everything
  (`sy = p.y - 40`, render.js:120).
- **cart** (`drawCart` :955, sprite 12 x 10, `v = seed % 2`): a small two-wheeled cart, body 7 x 5; load is hay
  (`THATCH[2..3]`) if `v` else cut stone (`#7a7464`/`#5a564a` with pale blocks `#8f8873`), wood sill, two 3 x 3 ink
  wheels with `WOOD[1]` hubs, a shaft sticking out to the right.
- **stall** (`drawStall` :972, sprite 15 x 13, `v = seed % 3`): a counter (`WOOD[2]`) with goods dots (`#d8a040`,
  `#a8c050`, `#c05a3a`) under a striped awning 13 x 5: cream `#f4ecd2`/`#d8cfb4` alternating with
  `['#a8362a', '#3a6a9a', '#5a8a3a'][v]` (and its 0.72 shade).

### Rubble (drawn by `drawRubble` :993): `wl_stones`, `wl_timber`, `wl_block`

| kind | r | fill | look (sprite 11 x 10, `v = seed % 3`) |
|---|---|---|---|
| `wl_stones` | 3 | 1 | a heap of 4 broken stones (3 px and 2 px lumps, `ST[3]` body, `ST[5]` top, `ST[2]` side); `v == 2` adds a stick of wood |
| `wl_timber` | 3 | 1 | two beams crossed (7 and 6 px, `WOOD[2..3]`, ink outline) and a pale splinter `#d8c39a` |
| `wl_block` | 3.5 | 2 | one cut ashlar block 7 x 6: lit top `ST[6]`, front `ST[4]`, shaded side `ST[2]` |

`push: true`: created in state `'down'` (props.js:35), no hp. Behaviour:
- **shoved** by the boss walking into it (props.js:199): `vx,vy` set to `max(40, speed*2.2)` along the move + 25
  away; slides with drag `exp(-5 dt)`.
- **carried**: the boss's mouth picks up a lump within `r + 2.5` (`state = 'carried'`, `g.boss.carry = p`,
  world.js:771); it follows `mouthAt(b)`; dropped into water it is released with velocity 30 along `b.face`;
  `dropCarry` on pin/scene. 2D draws a carried lump last, at the snout tip (render.js:241).
- **into the moat** (props.js:241): a moving lump over a water cell calls `fillWater(x, y, fill)`: turns up to
  `2 + fill*2` cells (the cell and its neighbours, order centre, E, W, S, N, diagonals) from 1 to 2, `state =
  'gone'`, sound `'splash'`, 8 `'splash'` particles. So stones/timber fill up to 4 cells, a block up to 6.
- `update` :207-222: rubble cannot pass north of y 45 (`MOAT0 + 3`); a lump at rest on a filled cell inside the moat
  band tumbles (speed 38 per cell of distance) into the nearest open water among the `TUMBLE` offsets.
- **respawn** (`debris()` :266-277, 4 times a second): every lump has a home in `m.debris`; when the boss is more
  than `WW/2 - 30 = 612` px from that home (i.e. it is on the far side of the ring), a lump that is `'gone'` is
  re-added at home, and one lying > 4 px from home is teleported home. Never visible if the 3D camera sees less than
  ~600 px either way: **keep the 3D draw distance/fog under ~600 px or pops will show.**

## 4. Critters

| kind | def | behaviour | 2D look | corpse |
|---|---|---|---|---|
| `chicken` (farms.js:29, not registered by wall.js) | `r 1.5, hp 10, spd 10, flee 30, fear 34, bits 'cream', feathers: true`, 60 pts | wanders within +/-15 x, +/-10 y of home (`hx,hy`); flees the boss inside 34 px (or 4 s after a hit) with a wobble; trampled by the boss | `HEN` 4 x 5 px, white `#f2efe2`/`#c8c0ac`, red comb `#d8473a`, yellow beak/legs `#e8b83a`, 2 walk frames + a peck frame; `c.fx` = facing (+1/-1), `c.moving`, `c.walk`, `c.hitT` flash | `g.corpses` entry `{ critter: 'chicken', charred, squish, fx }` (`HEN_DEAD` 5 x 4) + 16 floating feather particles (`#f2efe2`/`#c8c0ac`, or `'ember'`/`'flame'` if burnt) that puff out into a 10 x 8 cloud and settle (props.js:338) |
| `evil_cow` (:52-54) | `r 3.5, hp 60, spd 3, flee 0, fear 0, noCorpse: true, cry 'moo'`, 666 pts, venge 0.1 | see section 6. Ambles at 3 px/s near home, never runs (`fear 0`, `flee 0`: when hit it just stands), `trample` default true so **walking into her kills her** | farms.js `drawCow` with `seed: 0` -> the black-and-white variant `COW_PAL2` (`#ece6d6` back, `#d4ccba` body, `#9a9284` belly, black patches/head `#2a2420`, horns `#e6d9b8`, pink nose `#e0a8a0`, dark legs `#3a2418`, tail `#4a2c1c`), sprite 13 x 6 (+1 px outline), facing right unless `c.fx < 0`, 2 walk frames, 1 px bob, white flash on `hitT` | none (`noCorpse`); the cutscene draws her instead |

Hens belong to the farms asset set; the cow model is shared with farms (`cow`, variant b) and the fen.

## 5. Adds / special units / projectiles

No `adds` export. The level's "garrison" is abstract: nobody is drawn on the wall in 2D, the shots just appear.

**`shooters(g)`** (:281-289) -> one entry per standing section within 240 px of the boss:
`{ x: p.x + (((s.i*7) % 5) - 2) * 3, y: 40, h: 38 (tower) | 32 (curtain, gate), kind: 'both' (tower) | 'arrow' }`.
`updateShots` (world.js:827): not while `g.lull`, `g.scene`, `g.entering`, `g.walkoff`, evade, clear.

| shot | `SHOT` (world.js:819) | when | effect |
|---|---|---|---|
| arrow | `spd 115, grav 240, dmg 9, every 0.5 (x0.6..1.4), spread 0.2, range 96, stick 4, lie 9` | nearest shooter < 96 px | sound `'bow'`; hit: `b.arrows.push({ lx, ly, a, t, life: 4 })` (boss-local, max 14), sound `'thunk'` |
| bolt (ballista, towers only) | `spd 80, grav 130, dmg 380, every 11, spread 0.14, range 230, pin 10, lie 14` | nearest shooter >= 96 and a tower within 230 | sound `'ballista'`; hit: `b.pinned = 10`, `b.pin = { lx, ly, a }`, shake 0.45, text `PINNED! ROAR TO TEAR FREE`; Roar frees |

In flight: `g.shots[] = { kind, x, y, z, vx, vy, vz, a, t }`: a true ballistic arc from `z = h` (32/38) down to 0;
hits the boss only when `z <= 15` (`SHOT_TALL`) and within `b.r -1/+1`. 2D (render.js:1408-1425): arrow = 4 px
shaft (`#8a5a36`, steel tip `#c8ccd4`, pale fletching `#e8e0cc`), bolt = 11 px shaft with a 3 px ink outline
(`#7a5232`, iron head `#aeb4c0`, fletching from px 8), drawn at `y - z` pointing along `(vx, vy - vz)`, plus a
ground shadow 3/6 px long. Landed: `g.stuck[] = { kind, x, y, a, pitch, t, life }` stuck in the ground pointing
back up its arc (bolt buried a third), or `{ flat: true, spin, svx, svy, slide }` for an arrow that clattered off
stone and slid; fade over the last second. `surface(g, x, y)` (:292): `'water'` (splash particles, nothing left) /
`'hard'` (y < 42, the street +/-6, the two lanes, the drawbridge landing) / `'soft'`. Stuck in the boss: arrows 4 px
(`#6e4a2a`, fletching `#e8e0cc`) at boss-local `(lx, ly)`; the pin is a thick shaft through the body into the
ground (render.js:1405), under and over halves.

Heroes: standard classes; `update` :223 teleports any living unit with `u.y < 42` to `y = 76` (they cannot cross),
except a rider in state `'climb'`.

## 6. `update(g, dt, api)` and scripted events

1. `laps()` (:231-261):
   - `m.maxX`; at `b.x >= 1282` first time: `m.looped = true`, `m.arena.x0 = -Infinity`, banner `IT GOES ALL THE
     WAY ROUND` / `THE CITY IS ROUND. SO IS THE MOAT.` (3.5 s). Before that the world stops at x 5 on the left.
   - `m.dist` accumulates |dx| walked either way (steps >= 20 px ignored: wrap jumps); `m.dir` = last sign;
     `m.laps = floor(dist / 1284)`; gold text `LAP n` above the boss.
   - **Evil Cow**: when `m.laps >= 2` and `m.dist >= 2.55 * 1284` (and none yet, `!m.cowGone`, no clear/walkoff):
     `g.lvlCow = addCritter(g, 'evil_cow', x, 118, { fx: -dir })` at the copy of the start spot (`70 + k*1284`) at
     least 190 px ahead in the walking direction. While she is within 175 px of the screen middle
     (`|cow.x - (g.cam.x + 160)| < 175`): `g.lull = true` once -> every party scatters (`api.scatter`), banner
     `...A COW?` / `THE HEROES WANT NOTHING TO DO WITH THIS`, sound `'moo'`; no hero spawns, no raids, **the wall
     stops shooting** (world.js:829, :1528). Off screen again -> `g.lull = false`. **`on` is computed from the 2D
     camera `g.cam.x`, not the 3D camera**: g.cam must keep being updated by the rules (it is, in `step`).
   - cow dead -> `m.cowGone = true`, `api.scene(g, 'cow', cow.x, cow.y)`.
2. `debris()`: rubble homes (section 3).
3. wall hit gating / breach (section 3).
4. walk-off test (section 1).
5. rubble clamps/tumbles; units kept south of the moat.

**The cow cutscene** (`g.scene = { kind: 'cow', t, x, y, seed }`; world.js:908-948 `SCENE.cow = { suck: 3.6, end:
6.2 }`; drawn by render.js:1468 `drawScene`). Controls off, pin cleared, parties scatter, `g.lull`, event `'moo'`.
| t (s) | what is drawn / happens |
|---|---|
| 0..1.4 | the cow sprite (static frame `COW[0]`, `COW_PAL2`, via `h.cowSprite` set in `ground` :739) rises `22 * min(1, t/1.4)` px above (x, y-12) |
| 1.4..2.1 | hangs there shivering: 1 px sideways jitter at 30 Hz |
| 2.0+ | particles (90% of steps): colour `#3a5aff`, spawned on an ellipse r 6..32 (y x0.6) and whirling inward, life 0.7 |
| 2.1..3.7 | splits down the middle: the two halves drift apart to `gap = 14` px each and up `gap*0.3`, alpha `1 - 0.9*split`; 6 wavering streams of dark-blue energy (`#3a5aff`/`#1a2a9a`, alpha 0.6) pour from her down to the ground; a 20 x 6 glow on the ground (alpha 0.35) |
| 2.2..3.4 | the crater opens: an ellipse (y squashed x1.7) growing to radius 18, concentric swirling bands `#0a1040` (pit), `#1a2a9a`, `#3a5aff`, rim `#a8c0ff`, rotating at 1.5 rad/s; in it a glowing ball (half-size `2 + round(open*2 + sin(8t))`, `#a8c0ff` with a white 2 x 2 core and a pulsing `#3a5aff` ring) |
| 3.6..5.8 | event `'vortex'`; the boss is dragged to (x, y), `b.face += dt*(3 + 14k)` (spins), `b.scale` 1 -> 0 (**the 3D boss must honour `b.scale`**); shake 0.15 (0.04 before) |
| 6.2 | `nextMap(g, SECRET, { label: '??', banner: ['THE UDDERLY SECRET LEVEL', 'SOMETHING IS MOOING IN THE DARK'], drop: true })`: the fen level, boss dropping from `z = 90` |

`iceWall(g, x)` (:1028): for Ice Floor patches the 2D folds the snowflake up the wall face where a standing section
is (`{ foot: 42, top: -6 }`, render.js:510). In 3D: clip the frost decal at the wall foot, or project it up the face.

## 7. Art hooks

`art = { ground, under, critters, props, canopy: false, theme: { leash: false } }`. No `decorate`, no `over`, no
canopy/foreground, no weather. Lighting is baked: lit from the left/upper-left, shadows fall to the lower right.

**`ground(ctx, m, h)`** (:737-804), painted once into a 1284 x 180 canvas and tiled every lap (render.js:85):
- y < 42: scarp under the wall `#1a1a16` (y <= 30), `#22231a`/`#2a2a20` below. (Hidden by the wall texture in 2D.)
- y 42..75: moat bed `#22343c` under the water layer; y 72: `#1e2218`; y 73..75 muddy bank `DIRT[0..1]` with grass
  (`GR[2]`) growing over its edge.
- y >= 76: noise-mixed tones. "Town" (above `FRINGE - 4 + 0..7` = y ~140..147): `YARD = #3a3428 #433c2e #4c4434
  #554c3a` with grass patches (`GR = #28381e #2f4224 #374c2a #415833`) where `vnoise(x/14+7, y/14) > 0.62`; below it
  all grass `GR`.
- three ploughed plots (fixed): (160,150, 90 x 22), (520,152, 70 x 20), (1100,148, 110 x 24), furrows every 3 px in
  `DIRT = #3f3222 #4e3f2a #5e4c32 #6e5a3a`.
- the high street: 11 px of cobbles centred on `roadY(x)` (`COB = #3c3933 #48443c #534e45 #5e584d #6a6356`, mortar
  `#33302a`, setts 5 x 3 px in a running bond) with a 1 px kerb each side at +/-6 (`KERB = #3a3833 #6e6a5e #8d8878`).
- two paved lanes from the bank (y 74) to the street: gate lane half-width 7 along `gateLaneX(y)`, old-bridge lane
  half-width 5 along `oldLaneX(y)`, kerbed.
- house paths from `m.paths` (rough cobbles, 3 or 5 px wide, stones missing).
- the drawbridge's landing: a 31 x 13 slab of cut stone at x 846..876, y 71..83 (`#6b6c63 #5f6058 #7a7a70`, joints
  `#3f403a`) and two chain posts 2 x 5 px (`#55564f`, cap `#8f8f84`) at x 847 and 874, y 72.
- scatter: `2568` seeded dots: in town puddles 3 x 2 (`#2a3a44` + glint `#5f7e8e`, 8%) and straw (`#a88c44`, 10%);
  in the fringe stones `#8f8f84`, flowers `#c8b85a` / `#b07aa0`, grass tufts `#4a6a2e` / `#22301a`.
- scorch marks from `g.ashes` are stamped on top (render.js:91, :289).

**Water** (render.js `drawWater` :301, not level art): open cell = 6 px checker `#2a4a5e`/`#2e5266`, a 2 x 1 ripple
glint `#5f8ea6` on ~20% of cells changing 3 times a second, a dark lip `#16262e` where water meets land to the north.
Filled cell (2) = six 2 x 2 lumps of rubble (`#6b6c63 #55564f #7a5a3a #8f8f84 #5a3d29 #3f403a`) under a 35% dark wash.

**`under(ctx, g, h)`** (:613-719), drawn after the water and before everything else:
- the wall and city as a turning drum: wall texture (1364 x 48) projected per screen column through `asin` with drum
  radius `R = 200` and the base lifting `CURVE = 26` px at the screen edges; the rooftops strip (1284 x 24,
  `paintRoofs`) on a smaller drum (`R2 = 168`, `CURVE2 = 12`) for parallax. The wall pivots about the boss (within
  +/-38 px of the screen middle), the roofs about the screen middle. Shading: darker to both edges, much darker on
  the right (`rgba(8,10,14, 0.08..0.68)`), a faint warm highlight left of centre. Hit flash per section.
- **the city skyline** (`paintRoofs` :571, seeded by `m.key % 997`): on `#121310`, a back row of roofs 7..14 px wide
  (three palettes: tile `#3a1c14..#8c5434`, slate `#20242c..#525c6e`, thatch-brown `#3a3018..#867044`), some with
  chimneys; church spires every 150..240 px from x 90 (slate cone 16 px tall, gold tip `#e8c050`, stone base with a
  lit window `#e8b04a`); **the castle keep** at x 860 behind the gate (32 px wide, crenellated, `#3e3a32..#7a7362`,
  lit windows `#e8b04a`); a lower front row of roofs. In 2D only the top ~10 px show above the curtain.
- on the moat: the wall's shadow (two bands, `rgba(6,10,14,0.28)` y 44..48 and `0.14` y 48..51); five old bridge
  piles at x 300 +/- (posts 2 x 3, `WOOD[1]`, lit top `WOOD[3]`, a pale water ring) at (-8,49), (7,50), (-9,61),
  (8,62), (2,56) relative to x 300; reeds along the outer bank where the cell at y 70 is still water (16% of
  columns, 4..6 px tall, `MOSS[1..2]`, some with a brown head `#5a4428`, swaying 1 px at 2 Hz); up to 6 lily pads
  3 x 2 (`#2e4a26`/`#4a6a34`) at y 54..68.

**Draw order facts** (render.js:94-146): water -> `under` (wall) -> ice -> fires -> telegraphs -> corpses -> rings
-> y-sorted list (units, adds, props by foot `p.y + h/2`, ruins/rubble under everybody via `y - 40`, loot, stuck
shafts, critters, fireballs, boss) -> beams, bolts, **shots**, **scene**, slashes, particles, smoke, steam, ghosts,
carried rubble, texts.

Particles used here (`g.parts` kinds): `'dust'`, `'spark'`, `'rock2'`, `'splash'`, `'splinter'`, `'flame'`,
feather colours, and the literal colour `'#3a5aff'` (scene motes).

## 8. 3D asset list

Sizes in world px (= Blender metres). "Wall height" figures follow the shooters' muzzle heights (32 curtain/gate, 38
tower), so arcs leave from the parapet.

| # | asset | type | suggested size (x along wall, depth, height) | variants | states / animation |
|---|---|---|---|---|---|
| 1 | `wall_curtain` | destructible, modular | 40 long (scale x to 37..43), ~12 thick (face at y 42, body northward), walk at 30, merlons to 36 | plain; `postern` (bricked-up arch, section 9) | 5 damage stages: 0 intact; 1-3 cracks (decal or morph), knocked merlons (stage >= 2), face hole (stage 3); 4 = `wall_breach`. `hitT` white flash. No clips; optional collapse burst in fx |
| 2 | `wall_tower` | destructible | drum 24 across (22 at the gate), standing ~6 proud of the curtain, 44 tall, machicolated parapet, ballista on top (implied by 2D; model one, ~10 long) | plain; `banner` (red swallowtail + gold device, x2 at the gate) | as curtain. Optional clip `ballista_fire` (recoil) triggered when a bolt appears in `g.shots` near it; banner sway (shader/bone) |
| 3 | `wall_gate` | destructible | 26 long, 36 tall gatehouse, arch 18 wide x 20 high filled by the raised drawbridge (boards, iron bands), 2 chains | 1 | stages 1-3: splintered boards, then holes showing a portcullis; 4 = breach. Flash |
| 4 | `wall_breach` | static, per section | fits any section width: 2 ragged stubs (each removable: `openL/openR`), rubble ramp ~13 high sloping to the moat | curtain / tower / gate width | none (dust burst = fx) |
| 5 | `city_skyline` | static backdrop | a strip behind the wall, 1284 long (tiling), roofs 10..25 above the parapet at depth 20..80 north | houses x3 roof palettes, `spire`, `keep` (x 860, 32 wide, tallest) | none; lit windows emissive. Also the dark street + lamp-lit windows seen through a breach |
| 6 | `moat_water` | dynamic mesh (engine) | 1284 x 30 strip, y 42..72, built from `g.water.a` | - | shader ripple; rebuild on `g.waterDirty` |
| 7 | `moat_fill` | static, instanced per cell | 6 x 6 x ~2 rubble heap just above the water | 3-4 | appears when a cell becomes 2 (optional pop/splash) |
| 8 | `bridge_piles` | static | 5 posts 2 across x ~5 tall at x 300 | 1 | none |
| 9 | `reeds`, `lily_pad` | static, instanced | reeds 4..6 tall on the outer bank; pads 3 x 2 | 2 / 1 | wind sway (shader); a reed disappears if its cell is filled |
| 10 | `drawbridge_landing` + `chain_post` | static | slab 31 x 13 at (861, 77); posts 2 x 2 x 5 | 1 | none |
| 11 | ground: street, lanes, paths, plots | engine-generated (texture or meshes from `roadY`, `gateLaneX`, `oldLaneX`, `m.paths`, the 3 plot rects) | 1284 x 180 tile | - | none; scorch decals from `g.ashes` |
| 12 | `wl_cottage` | destructible | 18 x 12 footprint, wall 6 + thatch gable ~5 | 4 (`seed % 4`: door position, lit windows) | up (cracks when hp < 70%, burn darkening by `burnT/8`, flash); down = `ruin_timber`; gone |
| 13 | `wl_house` | destructible | 20 x 14, wall 6 + slate gable ~6, chimney | 4 | up (cracks, flash); gone (no ruin; leaves 3 `wl_stones`) |
| 14 | `wl_barn` | destructible | 28 x 16, wall 7 + shingle gable ~7, double door, loft door | 4 | up (cracks, burn by `burnT/10`, flash); down = ruin; gone |
| 15 | `wl_watch` | destructible | round, 14 across, body 15 + cone roof 11 (~26 tall), finial | 2 roof colours (slate/shingle) x seed | up (cracks, flash); gone (leaves 3 `wl_block`) |
| 16 | `wl_cart` | destructible | ~9 long x 6 x 5, two wheels, shaft | 2 loads (hay / cut stone) | up (flash); down = small ruin; burning; gone |
| 17 | `wl_stall` | destructible | 12 x 8 x ~8, counter + striped awning | 3 awning colours (`#a8362a`, `#3a6a9a`, `#5a8a3a`) | up (burn by `burnT/4`, flash); down = small ruin with red rag; gone |
| 18 | `ruin_timber` | static (state `'down'`) | flat charred patch + fallen beams, footprint-sized: 18 x 12, 28 x 16, 9 x 6, 12 x 8 | 3 per size (`seed % 3`) | burn darkening; flames/smoke from fx |
| 19 | `wl_stones` | pushable prop | ~6 across, 3 tall heap | 3 | no clips; slides (`vx,vy`), `'carried'` in the boss's mouth, splash on entering water |
| 20 | `wl_timber` | pushable prop | 2 crossed beams ~7 long | 3 | same |
| 21 | `wl_block` | pushable prop | 7 x 6 x 5 ashlar block | 3 | same |
| 22 | `chicken` | critter (shared with farms/village/city) | ~4 long, 4 tall | 1 | clips: idle, peck, walk, run; death = feather puff fx + corpse (normal / charred / squished) |
| 23 | `cow` black-and-white (`evil_cow`) | critter (shared with farms) | ~13 long, 7 tall at the shoulder | the `COW_PAL2` colouring | clips: idle, walk. Cutscene: needs to be splittable down the middle (two half meshes or a clip plane), fade, float |
| 24 | cow cutscene fx | effect (engine) | crater up to 36 x 21 on the ground, glowing ball ~8, six energy streams 22 tall | - | timeline in section 6; blue palette `#0a1040 #1a2a9a #3a5aff #a8c0ff` |
| 25 | `arrow` (flying, stuck in ground, flat on stone, stuck in boss) | projectile | 4 long | 1 | orientation from velocity / `a`, `pitch`, `spin`; fade last 1 s (SPEC `props.glb` already has an arrow) |
| 26 | `ballista_bolt` (flying, stuck, pinning the boss) | projectile | 11 long, thick, iron head | 1 | same; pin: through the boss at `b.pin` |
| 27 | wall hit / breach fx | effect | dust, sparks, `rock2` chunks, section flash | - | from `g.parts` kinds + `s.breached` edge |
| 28 | archers on the wall (optional, not in 2D) | dressing | ~6 tall figures at `shooters(g)` x positions | - | optional loose clip; hide while `g.lull`/scene |

Count: **20 modelled assets new to this level** (rows 1-5, 7-10, 12-21, 26; row 4 in three widths) + 2 shared
critters (chicken, cow) + engine-built ground/water/fx (rows 6, 11, 24, 27) + arrow reuse; ~55 meshes with all
variants and wall damage stages.

## 9. Risks / open questions for 3D

1. **The drum projection is a 2D illusion; the hitboxes are a straight line.** A really curved 3D wall would not
   match the collision. Recommended: a straight wall with fog/haze and a slight camera yaw or vertex-shader bend
   (bend only the wall/skyline meshes away from the camera by x-distance from the boss, as the 2D does with pivot =
   boss x) so it still reads "the city is round". Anything bent must stay 1:1 near the boss.
2. **Wrap seam.** Entities are re-centred on the boss every step (`wrapWorld`), static scenery is not. The 3D view
   must place ground tiles, wall sections (`s.prop.x`, or wrap `x0/x1` for the 2 unpropped ends: not needed), the
   skyline, plots, reeds and the water mesh relative to the boss/camera with modulo 1284, and must not keep any
   per-entity interpolation across a 1284 jump (detect |dx| > 600 and snap). Before `m.looped` the 2D shows nothing
   left of x 0 (camera clamps at 0, arena stops at 5): a perspective camera will see past x 0, where the wrapped
   copy of the far end already exists in `g` only if within 642 px; simplest is to always draw the ring.
3. **Draw distance vs. rubble respawn**: `debris()` teleports/respawns rubble when the boss is > 612 px from its
   home; `wrapWorld` jumps things at 642 px. Keep fog/far plane along x under ~600 px.
4. **The wall hides the top of the playfield in 2D** (it covers y 0..45 and the HUD sits over it). In 3D a 30-44 px
   high wall at the north edge with a camera looking north-down is natural, but the boss standing at y ~52 against
   the wall must not be hidden: fine from the south; check any camera drift never looks from the north.
5. **Wall props are `'gone'` when breached, never `'down'`**, and `g.props` is compacted when it exceeds 1500
   entries (props.js:249): always reach wall state through `g.map.wall[i].prop` and `stageOf` logic (re-implement:
   it is not exported), not by scanning `g.props`. Houses/watchtowers also go straight to `'gone'`: a 3D collapse
   animation must be driven by the `up -> gone` transition, with the model kept alive on the 3D side.
6. **Damage that does not count.** From the far bank `hitT` still fires (flash + `'thump'`) but hp is restored the
   same step; stage visuals must read `p.hp` after `update`, which they will if read at render time.
7. **Nobody is on the wall in 2D.** Shots leave from `(shooter.x, y 40, z 32|38)`. If archers/ballistae are modelled
   they need positions consistent with `shooters(g)` (offset `(((i*7)%5)-2)*3` from the section centre) and must
   stop when `g.lull`. The ballista only exists as a sound + bolt; adding one per tower is an invention (reasonable).
8. **3/4 house sprites**: footprints are small (18 x 12) and the 2D lifts roofs 6-7 px; the SPEC wants heroes 6-7
   tall, so literal houses would be hero-height. Decide a scenery scale-up (e.g. walls 9-10, ridge 14-16) while
   keeping footprints exact (they are the colliders). Same for the wall (34 px in 2D vs a 15 px-tall boss: it reads
   as only twice the boss's height; could be taller in 3D, but shot arcs start at z 32/38).
9. **Carried rubble** is drawn at the snout tip on top of everything in 2D; in 3D attach it to the boss's `mouth`
   bone while `p.state === 'carried'` (its `p.x, p.y` already follow `mouthAt(b)`).
10. **The cow scene** uses a sprite split in two halves with alpha, pixel streams and `b.scale`; needs a bespoke 3D
    sequence (section 6 timings) and the boss model must support uniform scale to 0 and fast spin. `g.scene` is
    drawn above all sorted entities in 2D.
11. **Lull detection uses `g.cam.x`** (the 2D camera): with a wider 3D field of view the cow may be visible before
    the heroes react / the wall stops firing (175 px from the 2D screen middle). Either accept or keep her fogged
    beyond ~180 px.
12. **Ice Floor on the wall face** (`iceWall`), ash stamps (`g.ashes`, wrapped modulo 1284), smoke.js clouds and
    `drawFlames` are 2D-layer effects needing decals/particles.
13. **Water readability**: the moat is 5 cells deep with single filled cells; the player must see exactly which 6 px
    cells are walkable (causeway >= 3 cells wide). Filled cells need a clear, grid-true look; do not smooth the
    water mesh across cell edges.
14. Hero spawn points are computed from the 2D view rect `V` (off the left/right/bottom of a 320 x 180 window): with
    a 3D camera that sees more, heroes will pop in inside the view unless fog/framing hides x beyond +/-170 of the
    2D camera centre and y > 184.

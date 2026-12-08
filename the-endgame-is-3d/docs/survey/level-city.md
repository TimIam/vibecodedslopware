# Survey: Level 6, "INSIDE THE WALLS" (`the-endgame-is-me/js/levels/city.js`)

All line refs are `city.js` unless another file is named. World px: x east, y south. Read-only survey; nothing in
`the-endgame-is-me/` may be edited. Counts marked "measured" come from running `createGame(seed)` + `jumpToLevel(g, 6)`
headless in node for seeds 1, 2, 3, 12345.

## 1. Identity

| field | value |
|---|---|
| `n` / `id` | 6 / `'city'` (l.1108) |
| `name` / `sub` | `INSIDE THE WALLS` / `GO NORTH TO THE CASTLE. BREAK YOUR WAY IN.` |
| `mode` | `'timed'` (raids on a timer: first after 55 s, then every 110 s with no raid up; every third is a 40-man, else 25; world.js:1530) |
| map | `MW = 320`, `MH = 1350` (l.17); `scroll: 'y'`; arena `{x0:5, y0:16, x1:315, y1:1330}` (world.js:353) |
| start | `{ x: 160, y: 1316, face: -PI/2 }` (bottom centre, facing north) |
| camera (2D) | `cam.y = clamp(boss.y - 98, 0, 1170)`, `cam.x = 0` (world.js:372). View 320 x 180 |
| ends | A castle-front piece reaches hp 0 (breach), boss walks into the hole (`b.y < s.bot + 4`, `s.x0-2 < b.x < s.x1+2`) -> `api.walkOff(g, {x, title:'INTO THE CASTLE', sub:'THE HOARD OPENS IN A MOMENT. THEN THE CASTLE.'})` (l.274). Input is ignored, boss walks north at `BOSS_SPEED*1.1` steering onto `walkoff.x`, ignoring solids; when `b.y < cam.y - 26` event `'walkoff'`, 1 s later the store opens (world.js:452, 711-731). Camera freezes during the walk-off |
| HUD line (`hud(g)`, l.297) | `INTO THE CASTLE` (walk-off) / `THE WAY IS OPEN. WALK IN` (any breach) / `WALL n/40`, `TOWER n/48`, `GATE n/36` (most-battered piece, hits = `(maxhp-hp)/45`) / `THE GATE IS SHUT. BREAK SOMETHING` (b.y < 150) / `NORTH TO THE CASTLE  N M` with `N = round((b.y - 84) / 4)` |
| other hooks | `shooters(g)` (wall shoots back), `surface(g,x,y)` -> `'water'` or `'hard'`, `iceWall(g,x)`, no `adds`, no `decorate`, no `over`, no scenes/cutscenes |

## 2. Map build (`build(g, rng, P)`, l.154-212)

Stored on the map (`g.map`): `canals`, `plazas`, `foots`, `front`, `southWall` (+ `w,h,scroll,start`). Also `g.water`, `g.ruins = []`.

### Fixed skeleton (never random)

- **Canals** (`CANALS`, `CANAL_H = 18`, full width x 0..320), y0..y1 and bridges (`BR_W = 36`, x0..x1):

| canal y0..y1 | bridges x0..x1 |
|---|---|
| 1194..1212 | 60..96, 240..276 |
| 996..1014 | 180..216 |
| 798..816 | 252..288 |
| 600..618 | 144..180 |
| 402..420 | 36..72, 222..258 |
| 204..222 | 246..282 |

  `g.water = makeWater(320, 1350)` (cell size 6, 54 x 225 cells; props.js:256). Canal cells = 1 (water), bridge cells = 2
  ("filled", walkable). `m.canals[i] = { y0, y1, bridges:[{x0,x1}], cross:[centre x] }`; `update` adds `.open` (list of
  `{x, half}` crossings recomputed every 0.5 s by `crossings()`, includes rubble-filled runs >= 2 cells).
- **Five maze bands** (`BANDS`, one north of each canal except the top one). For band bottom `yB` (= canal y0):
  row1 (south) y `yB-76 .. yB-24`, row2 (north) y `yB-156 .. yB-104`. Streets: 24 px quay south of row1, 28 px
  street between the rows, 24 px quay north of row2 (to the next canal's south bank at `yB-180`). Rows span x 10..310,
  cut by vertical streets (30 px wide) given per row:

| yB | row1 y | row1 streets x | row2 y | row2 streets x |
|---|---|---|---|---|
| 1194 | 1118..1170 | 30-60, 170-200 | 1038..1090 | 90-120, 240-270 |
| 996 | 920..972 | 110-140, 260-290 | 840..892 | 40-70, 180-210 |
| 798 | 722..774 | 40-70, 200-230 | 642..694 | 100-130, 262-292 |
| 600 | 524..576 | 60-90, 250-280 | 444..496 | 160-190 |
| 402 | 326..378 | 130-160 | 246..298 | 20-50, 200-230 |

- **Castle square** (top): building row y 136..176 with streets x 20-50 and 150-180; plaza `{66,76,254,132}`;
  `city_fountain` at (160,108); 4 `city_tent` at (92,88) (92,120) (228,88) (228,120) (random `v` 0..3); 4 `city_stall` at
  (112,104) (208,104) (136,126) (184,126); `city_inn` rect x 12..56, y 80..130; `city_pub` x 264..308, y 80..104;
  `city_shop` x 264..308, y 106..130; lamps at (66,133), (254,133).
- **South gate area** (`SOUTH = 450`): plaza `{60,1272,260,1310}`; two markets x 60..140 and 180..260, y 1272..1306;
  building runs x 10..50 and 270..310, y 1274..1298; lamps at x 60,140,180,260, y 1312.
- **Castle front** (`FRONT = { face: 30, bot: 74 }`, `FRONT_SECS`, l.26): seven solid props across y 0..74 (towers to 80).
  The wall walk (top surface) is y 0..30, the south face y 30..74.

| x0..x1 | kind | prop centre | w x h | hp | hits (`total`) | label |
|---|---|---|---|---|---|---|
| 0..52 | cf_wall | (26, 37) | 52 x 74 | 1800 | 40 | WALL |
| 52..97 | cf_wall | (74.5, 37) | 45 x 74 | 1800 | 40 | WALL |
| 97..147 | cf_tower | (122, 40) | 50 x 80 | 2160 | 48 | TOWER |
| 147..173 | cf_gate | (160, 37) | 26 x 74 | 1620 | 36 | GATE |
| 173..223 | cf_tower | (198, 40) | 50 x 80 | 2160 | 48 | TOWER |
| 223..268 | cf_wall | (245.5, 37) | 45 x 74 | 1800 | 40 | WALL |
| 268..320 | cf_wall | (294, 37) | 52 x 74 | 1800 | 40 | WALL |

  `m.front[i] = { x0, x1, kind, prop, total, label, bot, breached:false }`. Note the painted round towers are centred
  at `TOWER_X = [114, 206]` (radius 17), not at the tower props' centres (122, 198): each tower prop covers the round
  tower plus the bit of curtain between it and the gate.
- `southWall: !!g.viaPortal` (true only when the boss arrived up out of the secret level; then it also drops in from
  `b.z = 90`, world.js:395). Normally false -> the south wall is a ruin.

### Random (from `g.rng`, so read everything from `g.props` / `g.critters` at runtime, never re-roll)

- `fillRow` -> `fillBlock` per block between streets (l.128): 12% (block >= 36 wide) a **market**; else 20%
  (block >= 40 wide) one **deep building** (60% `city_inn`, 40% `city_chapel`, w 36..43, full row height 52, or 40 in the
  castle row) at the left or right end with two back-to-back strips beside it; else two back-to-back strips. Strips are
  24 px deep (18 in the castle row) with a 4 px alley between them. `placeRun` fills a strip with buildings w 22..39
  (last one takes the remainder, so 16..54), 2-4 px alleys between, kind 42% `city_house`, 30% `city_shop`, 28% `city_pub`.
- `addBuilding` (l.76): rect props with their own `w,h`; `hp = round(d.hp * sqrt(w*h / (d.w*d.h)))`; `p.v = p.seed % 3`.
- `market` (l.117): pushes a plaza rect; grid step 19 x 15 from (x0+4, y0+4): 55% `city_tent` at (x+7, y+5) with
  `v = 0..3`, 25% `city_stall` at (x+6, y+4), 20% empty; one lamp at ((x0+x1)/2 + 3, y1 - 3) if wider than 40.
- Lamps: along each canal's north quay at `y = yB - 3` every 46-65 px from x 22 (skipped near bridges), and along the
  north side of the street between the two rows at `y = yB - 102` every 60-89 px from x 30.
- 51 `city_folk` at random free street spots, x 14..306, y 90..1300, `col = 0..5`.
- `cityHensAndRats` (l.98): 35% of `city_house` get 1-2 `chicken` just south of the front; 12 `rat` at the south foot
  of random solid buildings, `col` 0 (black) or 1 (brown).
- `m.foots` = footprints `{x0,y0,x1,y1}` of solid rect buildings at build time (not the castle front, not the fountain).

Measured totals: buildings 132-151 (house 45-69, shop 39-51, pub 33-44, inn 2-7, chapel 0-2), lamps 55-60, tents
17-58, stalls 14-30, fountain 1, plazas 6-9, folk 51, chickens 15-25, rats 12. Building sizes: house w 18-54, shop/pub w
16-44, h 18 or 24; inn/chapel w 36-44, h 40, 50 or 52.

## 3. Prop kinds (`kinds`, l.49-63; defaults props.js:12)

Common behaviour (props.js): `hitProp` sets `p.hitT = 0.12` (counts down); solid `'up'` props block and are bashed by the
boss walking into them (45 dmg per 0.4 s); non-solid `'up'` props are knocked down on touch. `knockDown`: flammable or
push kinds go to `state 'down'`, everything else to `'gone'`; spawns `rubbleN` x `city_rubble` within min(w,h)/3 of the
centre; 16 `'splinter'` particles; shake 0.2; calls `onDown`. Burning: `p.burning`, `p.burnT` up to `burnTime`, then
`state 'gone'`, `p.ash = true`, and `g.ashes.push({x,y,r,w,h,seed})` (a persistent scorch on the ground, render.js:289,
colours `#5a5248 / #1c1814 / #2a241e`).

| kind | footprint | hp | flags | value pts | rubble | notes |
|---|---|---|---|---|---|---|
| `cf_wall` | 45 x 74 (52 at the ends) | 1800 | solid | 0 | 3 | castle front |
| `cf_tower` | 50 x 80 | 2160 | solid | 0 | 4 | castle front |
| `cf_gate` | 26 x 74 | 1620 | solid | 0 | 2 | castle front |
| `city_house` | 30 x 24 nominal | 300 scaled | solid (STONE) | 300 | 2 | `onDown: ruinOf` |
| `city_chapel` | 40 x 48 nominal | 560 scaled | solid (STONE) | 650 | 4 | `onDown: ruinOf` |
| `city_shop` | 26 x 24 | 190 scaled | solid, flammable, burnTime 9, spread 0.3 | 240 | 1 | TIMBER |
| `city_pub` | 30 x 24 | 220 scaled | solid, flammable, burnTime 8, spread 0.4 | 280 | 1 | TIMBER |
| `city_inn` | 40 x 48 | 380 scaled | solid, flammable, burnTime 12, spread 0.3 | 450 | 3 | TIMBER |
| `city_fountain` | circle r 8 (drawn R 9) | 260 | solid | 300 | 3 | `onDown: ruinOf` (round) |
| `city_tent` | 14 x 10 | 1 | flammable, burnTime 3, not solid | 70 | - | `p.v` 0..3 |
| `city_stall` | 10 x 6 | 1 | flammable, burnTime 3, not solid | 40 | - | |
| `city_lamp` | circle r 1.5 | 1 | not solid, not flammable | 15 | - | touched -> `'gone'` |
| `city_rubble` | circle r 3 | 1 | `push: true`, `fill: 2`; starts `'down'` | 0 | - | shoved, carried, fills water |

TIMBER spreads STONE, so **timber buildings also call `ruinOf`** when knocked down.

### Life cycles the renderer must show

- **Stone house / chapel / fountain**: `up` (damage stage `stageOf(p)`: 0, 1 when hp < 67%, 2 when hp < 34%; l.669)
  -> `gone` + entry in `g.ruins` `{x, y, w, h, round, seed, kind}` + rubble. Never burn.
- **Shop / pub / inn**: `up` (stages 0-2, may be `burning`) -> either knocked down: `state 'down'` (wreck heap on the
  plot, no longer solid, walkable, drawn under everybody, can still be set alight) + a `g.ruins` entry + rubble; or burnt
  while standing: straight to `gone` with an ash stamp, **no ruin and no rubble**. A `down` wreck that burns also ends
  `gone` + ash, leaving the ruin showing.
- **Tent / stall**: `up` -> trampled `down` (flattened sprite; `p.fallA` is set but the 2D art ignores it) -> may burn
  -> `gone` + ash. Or burnt standing.
- **Lamp**: `up` -> `gone`.
- **Rubble**: `down` (lying), `p.vx/vy` while sliding (decay `exp(-5 dt)`), `carried` (in the boss's mouth, positioned
  at the mouth each step, world.js:757), `gone` when it drops into water (8 `'splash'` particles, `fillWater(.., 2)` turns
  up to 6 water cells to 2, sets `g.waterDirty`).
- **Castle front piece**: `up` with crack stage `st = min(4, floor((1 - hp/maxhp) * 5))` (0..4) -> `gone`, then the
  breach (section 6).

### 2D art per kind

Palettes: `STONEP = #3a3a35 #55564f #6b6c63 #8f8f84 #aeac9b #c8c5b2`; `INK = #14100c`; roofs `ROOF.slate = #1e2630
#2c3744 #3c4a59 #4f6072 #66798c #8496a8`, `tile = #3a1610 #5a2218 #7a3020 #9a4028 #b85834 #d47a4c`, `shingle = #24180f
#3a2716 #4e341e #644328 #7c5634 #966a42`, `thatch = #3e3016 #5c4a22 #7a642e #98803a #b49c4c #d0ba66`; `PLASTER =
#7a6a4a #a8966e #c8b88e #e0d2aa`; `BEAM = #3e2716`; window `GLASS #1a222c`, lit `#e8b850`; `TENT` pairs `[#a8302a,
#e2d6b8] [#2e5a9a, #e2d6b8] [#3e7a3a, #e8dcb8] [#c8962a, #6a2a1e]`.

- **Buildings** (`buildingSprite`, l.429; sprite is exactly the footprint `w x h`, seen from above and a little south):
  the top `h - F` rows are a pitched roof, the bottom `F` rows (7; 9 for inn/chapel) are the **south street front**.
  Shadow: footprint rect offset (+3, +2), `#05080a` alpha 0.3.
  - Roof style: house `slate` (`v` 0, 1) or `tile` (`v` 2); chapel `slate`; pub `thatch`; inn `tile`; shop `shingle`.
    Ridge runs east-west at 42% of the roof depth (north slope lit); for non-big buildings with `v === 1` and `w < 34` it
    runs north-south (west slope lit). Bright ridge line, dark eave.
  - Front: house and chapel coursed stone (STONEP); shop, pub, inn plaster with dark beams every 6 px (half-timbered).
    Windows 2 x 2 every 6 px (about 45% lit `#e8b850`), sill under each; door 3 wide, `#5a3a22` (chapel `#4a2a18`),
    brass knob `#c8a050`, at a seeded x.
  - Extras: house one chimney (3 x 4 stone, dark flue); inn two chimneys; shop a 7 px striped awning in `TENT[seed % 4]`
    beside the door; pub and inn a hanging sign on a bracket (pub `#c8962a`, inn `#8a2a22`, gold dot `#f4d070`), pub also
    two barrels `#6a4224` by the door; chapel a 14 x 14 square bell tower at the north-west corner (offset 3, 2) with a
    slate pyramid roof and gold finial `#ffd75a`, and a round stained window over the door (`#c8962a #3a6ab0 #a83a3a`).
  - Damage (`paintDamage`, l.409): stage 1 = 2 dark roof holes + 2 cracks down the front; stage 2 = 5 holes, 4 cracks and
    a caved-in roof hole up to 9 x 6 (`#0e0a07`) with rafters `#5a3a22` across it.
  - Burning (`burnTint`): sprite darkened towards `#1a120c`, alpha `min(0.85, burnT/burnTime * 0.95)`; plus flames
    (render.js:325, 12 fps, `PAL.fire1..3`, along the roof line) and smoke (smoke.js). Hit: white tint alpha 0.5 while
    `hitT > 0`, and the sprite jogs 1 px east while `hitT > 0.07`.
  - `wreckSprite` (timber `down`, l.457): scattered patches of fallen roof in the building's roof palette, 3+ beams at
    random angles (`#6a4628 / #84603a`, 6-16 px long), plaster and stone flecks. No shadow.
- **Ruins** (`ruinSprite`, l.483, drawn in `under`, beneath everything): for house/shop/pub: a broken 2 px ring of wall
  stubs round the footprint (30% gaps, STONEP 2-4, ink drop shadow) and grit inside. Fountain: a broken ring. For
  **inn and chapel** (`BIG`): `paintInterior` (l.506), variant `seed % 4` (`flip = v & 1`, `alt = v >> 1`):
  - inn: floorboards (`#44301e #4a3420 #523a24`), stone outer wall stubs with a door gap on the south, a timber
    partition at 40% depth; two beds (blankets `#8a2a22 / #3a5a7a / #3e7a3a`), chairs, a hearth on the west wall with
    embers (`#e8702a #ffd75a #a8301a`), an L-shaped bar with mugs, 2-3 barrels (one rolled), 2 tables (one tipped),
    3 fallen stones. Furniture wood `WOOD = #3a2414 #6a4628 #8a6238 #a8804a #c8a060`.
  - chapel: flagstone floor, tower base at the north-west filled with fallen stone, a cracked bronze bell (`#a87a24`,
    5 x 4), chancel wall with an arch gap, altar 8 x 3 with a cloth and gold, two candle stands (one down), two blocks of
    pews with a centre aisle (some gone or shifted), a font with water (`#3a6ab0`), stained-glass shards along the walls
    (`GLASSES = #3a6ab0 #a83a3a #c8962a #3e7a3a #6a9ad0`), 4 fallen stones.
  - (`paintInterior` is also used by village.js; `ruinSprite`, `rubbleSprite`, `steerHeroes`, `paintGround`, `sideWall`,
    `cityHensAndRats` by castle.js.)
- **Tent** (`drawTent`, l.680): 14 x 10 striped awning in `TENT[v]` (2 px stripes), north third lit, south darker,
  scalloped valance, dark doorway 2 x 2; shadow offset (+2,+2). Down: a 16 x 9 flattened striped ellipse with two poles
  (3 seeded variants).
- **Stall** (`drawStall`, l.710): 10 x 7: a crate (`#a07a44`) with red apples, a barrel (`#7a4e2a`) with a green one.
  Down: 6 scattered planks (`#8a6a3a / #a07a44`), an apple and a yellow fruit.
- **Lamp** (`drawLamp`, l.730): a 1 px ink post 6 tall, a 3 x 3 ink lantern on top (8 px high in all), a flame pixel
  flickering `#f4c860` / `#e8a040` (`floor(g.t*3 + seed) % 7`), a soft glow `#ffd070` alpha 0.12 (7 x 6).
- **Fountain** (`drawFountain`, l.738): round basin diameter 18, stone rim 2 px lit from the north-west, water
  `#2e5a72 / #346680` checker, a stone centre post; two cracks on the rim when stage > 0; a spout of 4 droplets
  (`#bfe8ff / #7fc0e0`) re-seeded at 6 fps.
- **Rubble** (`rubbleSprite`, l.650): a 9 x 7 heap of 5 ink-outlined stone blocks (2-3 px, STONEP 2-4), 4 variants
  (`seed % 4`); the `big` flavour (11 x 9, 7 blocks) is for the castle level.
- **Castle front pieces** (`drawFront`, l.1056): the standing stone is painted into the ground (section 7); the prop
  draw only adds cracks for `st` 1..4 (`st*2` (+1 if w > 30) cracks wandering down the face from y 32-42, 10 to 14+6st px
  long, `#120e0a`; `st*3` chips out of the merlons and face) and a white flash over the face rect (y 30..h) with alpha
  `hitT/0.12 * 0.3`.

## 4. Critters (`critters`, l.64; defaults props.js:15; AI props.js:347)

Shared AI: wanders within about 15 x 10 px of home (`hx, hy`) at `spd`; flees straight away from the boss at `flee`
when within `fear` px or `scared > 0` (4 s after a hit), with a sine wobble. Fields to read: `x, y, fx` (+1/-1),
`face`, `moving`, `walk` (phase), `scared`, `hitT`, `col`, `zapT` (rattling in the beam), `dead`. Trampled by the boss
(dies, `squish` corpse). Corpses go to `g.corpses` `{critter, x, y, t, fx, charred, squish}`, fade from 30 to 40 s.

| kind | r | hp | spd / flee / fear | value | 2D look | corpse |
|---|---|---|---|---|---|---|
| `city_folk` | 2 | 15 | 12 / 34 / 44 | 35 pts | 3 x 4 px: two ink feet (alternate when moving), 3 x 2 tunic in `FOLK[col]` = `#7a3a2a #3a5a7a #5a6a2a #8a6a3a #6a3a6a #9a8a6a`, skin head `#e8b48a`; when `scared > 0` two skin pixels above the head (arms thrown up, waving); white when hit. `human: true`, `raise: 'skeleton'` (a Necromancer add raises it as the generic `skeleton` add) | lying: blood line `#7a1a14` 5 px, tunic 3 px (colour picked from x), head at one end |
| `rat` | 1 | 4 | 7 / 42 / 30 | 15 pts | 3 x 1 body + head pixel, `RAT_COL` `[#1c1a1c, #3a363a]` (black) or `[#5a3c26, #7a5636]` (brown), ear highlight, pink tail `#c98a8a`; stretches by one pixel when running | body line, pink feet up, one blood pixel `#a3201a` |
| `chicken` (farms.js:29) | 1.5 | 10 | 10 / 30 / 34 | 60 pts | registered by the farms level; white hen `HEN_PAL` (`#f2efe2`, comb `#d8473a`, beak `#e8b83a`), pecks; dies in a 16-feather cloud (props.js:338) | farms.js `HEN_DEAD` |

## 5. Adds, special units, projectiles

No `adds` export and no special heroes. The only level-specific combat is the **castle front shooting back**
(`shooters(g)`, l.288; engine world.js:812-900), active only while `boss.y <= 330`:

- One shooter per standing front piece at `(prop.x, s.bot + 2)`; height `h = 48` for wall and gate, `h = 60` for towers.
  Walls and the gate fire `'arrow'`, towers `'both'` (arrows + a ballista).
- `SHOT.arrow`: speed 115, gravity 240, 9 dmg, one about every 0.5 s (x0.6-1.4), range 96 from the nearest shooter;
  sticks in the hide 4 s (`boss.arrows[]`, max 14, boss-local `lx, ly, a`). `SHOT.bolt`: speed 80, gravity 130, 380 dmg,
  about every 11 s, range 230, fired only when the nearest shooter is >= 96 away; pins the boss 10 s (`boss.pinned`,
  `boss.pin`), text `PINNED! ROAR TO TEAR FREE`.
- In flight: `g.shots[] = {kind, x, y, z, vx, vy, vz, a}` (a real arc; `z` is height). Misses: `g.stuck[]`; on this
  level the ground is `'hard'`, so arrows clatter and lie flat (`flat: true`, `spin`, slide 0.35 s, 2 `'spark'`
  particles, life 9 s), bolts stick in at `pitch` (life 14 s); into a canal: splash particles only.
- 2D look (render.js:1415): arrow 4 px shaft `#8a5a36`, head `#c8ccd4`, pale fletching `#e8e0cc`; bolt 11 px, 3 px thick
  ink outline, wood `#7a5232`, iron head `#aeb4c0`; each with a ground shadow. Nobody is drawn on the wall: no archers,
  no ballista sprite.

Heroes: the usual 5-mans, riders and timed raids. Level-specific handling in `update` (section 6).

## 6. `update(g, dt, api)` (l.250-285) and events

1. `steerHeroes(g, dt, m.canals)`: a hero within 14 px of a canal that lies between it and its target slides along the
   bank at 46 px/s to the nearest crossing, then crosses at 14 px/s. Positions only; nothing extra to draw.
2. While `g.cam.y < 90` (the castle front is on the 2D screen): `m.edges = [0, 1, 3]` (heroes arrive from the west,
   east and south edges of the **2D view rectangle**, never the north) and `m.sideBand = [96, 150]`; otherwise both
   `undefined`. Spawn points are relative to the 2D 320 x 180 view (world.js:1509).
3. **Breach**, once per front piece when `prop.state !== 'up'`: `s.breached = true`; `g.shake >= 0.7`; 40 particles
   (60% `'dust'`, 40% `'splinter'`) thrown from across the piece, y from `s.bot` up 30 px; `+round(3000 * g.mult)` gold
   text at `(p.x, s.bot + 12)`; sound `'collapse'`; `round(p.w / 3.5)` extra `city_rubble` (15 / 13 / 14 / 7 for 52 / 45 /
   50 / 26 wide) scattered over x `p.x +- (w+6)/2`, y 36 .. `s.bot + 56`; banner `THE CASTLE GATE IS DOWN` / `THE TOWER
   IS DOWN` / `THE CASTLE WALL IS DOWN`, sub `WALK IN.`, 4 s. Several pieces can be breached; the hole then runs on.
4. **Walk-in** triggers the walk-off (section 1). The boss leaves north past y = 0 to about y = -26.
5. Heroes are kept out of standing wall pieces (`u.y` forced to `s.bot + 3`), and fleeing heroes whose exit is north are
   redirected off the west or east side.

What 2D draws for a breach (`breachSprite`, l.935, in `under`; covers x `s.x0-1 .. s.x1+1`, y 0 .. `s.bot + 30`):
ragged torn masonry edges each side (unless the neighbour is down too: `openL / openR`), a cobbled passage running
north in shadow (darker the further in, top 4 rows near black), a fan of dusty broken stone spilling 30 px south of the
foot and banked along the passage sides, about `3.4 * W` ink-outlined blocks, a beam per 14 px (`#6e4a2a / #5a3a22`);
for the gate also six split door planks lying flat and the portcullis twisted across them (`#62626a / #3a3a40`).

Ice Floor ability: `iceWall(g, x)` returns `{ foot: 74, top: 30 }` under any standing front piece, and render.js:507
folds the part of an ice patch past the wall's foot up the wall face.

## 7. Art

- `theme: { leash: false }`, `canopy: false`. No weather, no day/night code. The palette is dusky: dark grey cobbles,
  lit windows, glowing lamps, torches by the gate.
- **`ground(ctx, m, h)`** (l.834) paints the whole 320 x 1350 base once:
  - zones via `paintGround` (l.794): 0 cobbles (5 x 3 stones, `COBBLE = #3c3933 #48443c #534e45 #5e584d #6a6356`, mortar
    `#33302a`, large grime patches one shade darker); 1 flagstones in `m.plazas` (8 x 7 slabs, `FLAG = #4e4a42 #5e594f
    #6a6559 #777164 #847d6e`); 2 dark foundation under each `m.foots` rect grown by 1 px (`#2a2620 #322d26 #3a342b`; this
    is what shows when a building is gone); 3 a 3 px stone kerb along both banks of every canal (`KERB = #3a3833
    #6e6a5e #8d8878 #a8a290`).
  - 160 seeded decals on cobbles/flags (`hash(i,71)`): 25% puddle 3 x 2 `#2a3a44` with a glint `#5f7e8e`, 25% straw
    (`#a88c44 / #c4a85a`), 10% a 3 x 3 drain, 40% nothing.
  - `sideWall` x 0..6 and 314..320, full height: crenellated wall tops (merlons every 6 px on the outer edge), a 2 px
    shadow on the city side. Painted only; the arena clamp (x 5..315) is what stops the boss.
  - `castleFront` (l.862): wall walk y 0..30 (flat stone, a parapet line at y 22, merlons 4 x 5 every 7 px at y 24..30),
    the face y 30..74 in 4 px courses of 10 px blocks, arrow slits 2 x 6 at y 44 every 24 px for x < 100 and x > 220, a
    4 px shadow under the foot. Two round towers at x 114 and 206: radius 17, round crenellated top centred y 20, body
    down to y 80, lit from the west; each with a long red banner 9 x 20 (`#8a1e18`, highlight `#c83a2a`, gold crown
    `#ffd75a`, swallow-tail) at y 40..62 and a lit window at y 66..71. The gate x 148..172: a small pointed arch (top
    about y 44), oak double doors (`#6e4a2a / #5a3a22`, iron straps `#2e2e30`), a portcullis fully down in front (bars
    `#62626a / #4a4a52`, cross-bars `#8a8a92`, spiked feet `#a9a9b2`), a stone hood, prouder merlons above, a torch each
    side at about (140, 54) and (177, 54) (`#d64a18 #ffa22b #fff07a`).
  - South edge, y 1336..1350: `southRuin` (normal: a ragged bank of broken stone, six wall stumps at x 14, 70, 118,
    196, 251, 300, widths 6-12, heights 5-9, and 70 thrown blocks) or `southGate` when `m.southWall` (a wall with merlons
    and a 44 px opening at x 138..182 with ink gateposts).
- **Water** (render.js:302): cells of 6 px; open water checker `#2a4a5e / #2e5266` with moving glints `#5f8ea6` (3 fps)
  and a dark lip `#16262e` under the north bank; filled cells (value 2) a heap of rubble flecks (`#6b6c63 #55564f
  #7a5a3a #8f8f84 #5a3d29 #3f403a`) under a blue-grey wash. Bridge cells are value 2 too but are covered by the bridge.
- **`under(ctx, g, h)`** (l.1021), after water, before everything else: breach sprites; bridges (36 x 24 at
  `(b.x0, c.y0 - 3)`: cobbled deck, a 3 px stone parapet along the west and east edges, an arch shadow on the south
  side); `g.ruins`.
- No `decorate`, no `over`. Draw order (render.js:65-141): ground, ash stamps, water, `under`, ice, fires, telegraphs,
  corpses, then one y-sorted list (heroes, adds, props by their south edge, `down` props at y - 40 so they sit under
  everyone, loot, stuck shots, critters, boss), beams, shots, particles, smoke.

## 8. 3D asset list

Suggested heights are new (2D has none); footprints are the game's. Boss is r 10 (about 15 tall), heroes 6-7 tall.

| # | asset | type | size (world px) | variants | animation / states |
|---|---|---|---|---|---|
| 1 | `city_house` | destructible | footprint w 16-54 x d 18/24, walls about 9, ridge about 16 | slate E-W ridge, slate N-S ridge (`v`=1, w<34), tile (`v`=2); must stretch to any w | 3 damage stages (holes, caved roof), hit flash + jolt; no clips |
| 2 | `city_shop` | destructible | same range | shingle roof, half-timber, awning in 4 colours (`seed % 4`) | 3 stages, burn darkening, hit flash |
| 3 | `city_pub` | destructible | same range | thatch roof, hanging sign, 2 barrels | as shop |
| 4 | `city_inn` | destructible | w 36-44 x d 40-52, walls about 12, ridge about 22 | tile roof, 2 chimneys, sign | as shop |
| 5 | `city_chapel` | destructible | w 36-44 x d 40-52, nave ridge about 22, bell tower 14 x 14 x about 32 at the NW corner | one | 3 stages, hit flash (never burns) |
| 6 | timber wreck | state of 2-4 | fills the plot, under 3 tall | roof palette per kind | static heap; burn darkening |
| 7 | wall-stub ruin | scenery (from `g.ruins`) | footprint ring, stubs 1-3 tall | rect any size; round (fountain) | static |
| 8 | inn interior ruin | scenery | 36-44 x 40-52 | 4 (`seed % 4`: flip, alt) | static: beds, bar, barrels, tables, hearth |
| 9 | chapel interior ruin | scenery | same | 4 | static: bell, altar, pews, font, glass shards |
| 10 | `city_fountain` | destructible | diameter 18, basin about 3 tall, post about 6 | cracked rim at stage > 0 | spout particles / water shimmer |
| 11 | `city_tent` | destructible | 14 x 10, about 8 tall | 4 colour pairs (`p.v`) | up, flattened (`down`), burning |
| 12 | `city_stall` | destructible | 10 x 6, about 4 tall | one (+3 smashed layouts) | up, smashed, burning |
| 13 | `city_lamp` | destructible | post about 9 tall | one | flicker light; vanishes |
| 14 | `city_rubble` | pushable | diameter about 7, 3 tall | 4 (`seed % 4`) | slides, carried in the mouth, sinks with a splash |
| 15 | castle curtain wall section | destructible | 45 or 52 wide, 30 deep walk + face, about 46 tall (shots start at z 48) | 2 widths; arrow slits on the outer four | crack stages 0-4 (decal or mesh swap), face flash |
| 16 | round gate tower | destructible (part of `cf_tower`, with a curtain stub) | radius 17, about 56 tall (shots at z 60), centre x 114 / 206, y 20 | mirrored pair; red crown banner, lit window | cracks 0-4; banner sway optional |
| 17 | gatehouse | destructible | 26 wide, arch about 20 wide, doors + portcullis, stone hood, 2 torches | one | cracks 0-4; torch flame |
| 18 | breach set | state of 15-17 | section width + 2, spill 30 px south | wall, tower, gate (doors + twisted portcullis); open-left / open-right ends | appears on breach with a dust burst |
| 19 | bridge | scenery | 36 x 24 deck (flat, at street level), parapets 3 wide on W and E | one | none |
| 20 | canal: quay walls, kerb, water surface | scenery | 320 x 18 each, six of them; water below street level | one | water shader ripples |
| 21 | rubble-filled water cell | state (from `g.water.a == 2` outside bridges) | 6 x 6 cells | seeded | appears when `g.waterDirty` |
| 22 | side walls | scenery | 6 wide, 1350 long, about 20+ tall (or lower on the camera side) | W, E | none |
| 23 | south wall | scenery | y 1336..1350 | ruin (default) and intact gate (`m.southWall`) | none |
| 24 | street ground | scenery | 320 x 1350 | cobbles, plaza flags, foundations, kerb; decals: puddle, straw, drain | none (bake `paintGround` to a texture or re-author) |
| 25 | `city_folk` | critter | about 5 tall | 6 tunic colours | idle, walk, run with arms up (scared), death; corpse (normal, squashed, charred) |
| 26 | `rat` | critter | about 3 long | black, brown | idle, scurry, death; corpse |
| 27 | `chicken` | critter | shared with the farms level | - | idle, peck, run, feather burst |
| 28 | arrow / ballista bolt | projectile | arrow 4 long (exists in props.glb), bolt 11 long | flying, stuck at pitch, lying flat (arrow), in the hide, pinning the boss | no clips; oriented along velocity |
| 29 | castle beyond the wall | backdrop | north of y = 0, to at least y = -60 | one | none; needed because the boss walks off north |
| - | effects (three.js) | fx | - | - | building fire + smoke, burn darkening, ash scorch decals, dust/splinter bursts, splashes, sparks, lamp and torch glow, lit windows, fountain spout, white hit flash |

29 models (about 22 new unique meshes once shared states are counted with their parent), plus effects.

## 9. Risks and open questions

- **Continuous building sizes.** Widths 16-54 and depths 18/24/40/50/52 are per-prop. Fixed GLBs will not fit; build
  buildings parametrically (three.js geometry or a GLB kit of roof/wall/chimney/sign pieces scaled per prop) and
  instance them: 130-150 buildings, 55+ lamps, up to 90 tents/stalls, and rubble that grows into the hundreds.
- **Facades face south only.** 2D shows the roof plus the south front. A camera south of the boss looking north matches
  this, but tall buildings then hide the 24-28 px streets and the boss behind them. Keep walls low (about 9), consider
  fading or cutting away buildings between camera and boss. Back-to-back strips share a 4 px alley.
- **Collision is the 2D rectangle**, whatever the model's shape: the chapel tower, awnings, signs and tower roundness
  must stay inside it; the round towers are a painted shape inside a 50 x 80 box that is offset from the box centre.
- **Things that are flat on purpose.** Wrecks (`down`), ruins and interiors are walked over and sorted under everyone;
  in 3D they must be near-flat decals/low stubs, not obstacles. Ruin and wreck overlap for knocked-down timber
  buildings (both exist at once).
- **Ground painted, not modelled.** The castle front, side walls, south wall, kerbs and foundations are pixels in the
  ground image; only cracks and the breach are drawn dynamically. In 3D they need real meshes placed from the
  constants (`FRONT`, `FRONT_SECS`, `TOWER_X`, `GATE_X0/X1`, `CANALS`, `BR_W`), which are not all exported: `FRONT`,
  `STONEP`, `ROOF_PAL`, `INK`, `COBBLE`, `kinds`, `stageOf`, `ruinSprite`, `rubbleSprite`, `paintInterior`,
  `paintGround`, `castleFront`, `sideWall`, `crossings`, `shade` are exported; `CANALS`, `BANDS`, `FRONT_SECS`,
  `TOWER_X`, `TENT`, `FOLK`, `RAT_COL` are not (read `g.map.canals`, `g.map.front`, or copy the values).
- **Wall height vs shots.** Shots spawn at z 48 (walls, gate) and 60 (towers) from `(prop.x, bot + 2)`: the wall top
  and tower top should sit at about those heights or arrows will appear out of thin air or out of the stone. No
  archers or ballistae exist in 2D; adding them is decoration only.
- **Walk-off north.** The boss walks to about y = -26 with the camera frozen; there is no map north of y = 0. Needs
  ground, a passage through the 30 px thick wall and a backdrop. In 2D the wall "top" (y 0..30) is the wall walk seen
  from above, so the wall is 30 px thick in plan and the passage is 74 px long.
- **Hero spawn edges** are the edges of the 2D 320 x 180 view rectangle around `g.cam`. A perspective camera showing
  more than that will show heroes popping in; one showing less hides arrivals. With `cam.y < 90` they come only from
  the sides (screen y 96..150) and the south.
- **Ice Floor up the wall** (`iceWall`): a screen-space fold in 2D; in 3D wrap the ice decal onto the wall face
  (foot y = 74, up to the top).
- **Water level.** Gameplay is flat: bridges are walkable cells level with the street, and parapets are not solid.
  Sunken canals need quay walls; humped bridges would only be visual (units keep y on the plane). Rubble-filled cells
  must read as a causeway at street level; watch `g.waterDirty`. Canals run under the side walls.
- **Hit feedback**: 2D uses a full white tint and a 1 px jog for 0.12 s; damage stages are sprite swaps keyed by
  `stageOf(p)`; front cracks have 5 seeded variants (`seed % 5`). Decide between decals and mesh swaps.
- **Burn fade**: buildings darken continuously with `burnT / burnTime`, then vanish in one frame leaving an ash stamp
  sized to the footprint. A collapse animation would be new, and must not outlast the prop's state.
- **Persistent stamps**: `g.ashes` (stamped once, `a.stamped`) and `g.ruins` only grow; the 3D side needs its own
  "already built" tracking. `g.props` is compacted when it exceeds 1500, so key 3D objects by `p.id`, not by index.
- **Length**: 1350 px of city; cull by distance from the camera (2D culls to the screen +- 30-40 px), limit shadow range.
- **Tiny critters**: rats are 3 px, folk 4 px; at 3/4 perspective they need to be scaled up to read (as SPEC does for
  heroes) without changing `r`.
- **Lighting choice**: 2D reads as dusk (lit windows, lamp glow, torches) while the demo's look is sunlit. Pick one;
  the lit windows and lamp flicker are the level's only animated scenery besides the fountain and the water.

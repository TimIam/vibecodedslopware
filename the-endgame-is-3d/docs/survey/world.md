# Survey: world.js beyond Level 1 (for the 3D port)

Source: `the-endgame-is-me/js/world.js` (3262 lines, read in full), plus `render.js`, `smoke.js`, `props.js`,
`levels/index.js` where they draw or feed what world.js owns. `W:` = world.js line, `R:` = render.js line.
Units: 1 world px = 1 three unit; world x → X, world y → Z; heights (`z`) → Y. Colours are `PAL` keys from
`art.js:3-21` with their hex given once in §8.

What the 3D demo already has (so a builder does not redo it): `render3d.js` has clip hooks (`hooks.boss` etc. :45),
`syncTelegraph` (:1695, already does cone/circle/lane/beam-side lanes/roar ring), `syncRare` (:1827, crude stand-ins
for `g.balls`, `g.ice`, the beam, `g.ashes`), `syncAdds` (:1478, lumps from `addPlaceholder` :327), bolts, drains,
rings, slash, fires, parts, loot, corpses, ghosts, marker (sparkles only). `BOSS_CLIP` (:43) maps tail→`swipe`,
ice→`stomp`, summon/beam→`roar`, charge→`evade_run`. Nothing exists for: `g.shots`, `g.stuck`, `g.steam`, `g.smoke`,
`g.props`, `g.critters`, `g.water`, `g.scene`, `g.entering`, `g.walkoff`, `g.end`, `b.arrows`, `b.pin`, `b.ward`,
`b.carry`, `u.encase`, `u.burn`, `u.zapT` (x-ray), ice chunks, king, scrolling camera, looks other than fur/cow.

**One rule that shapes everything:** the sim uses the 2D screen rectangle `V = g.cam` (320×180, `syncView` W:220) as
a game object: spawn edges (`edgeSpot` W:1510), raid staging (W:1621), flee exits (`nearestExit` W:1876), "gone"
tests (W:1981, W:2229), burning heroes bouncing (W:2281), `visible()` (W:1451), the store-opens test (W:453), the
walk-off (`b.y < V.y - 26`, W:730) and **the beam's length** (`beamEnd` W:1101 clips to `V ± 4`). The 3D camera must
therefore always show at least the rectangle `[g.cam.x, g.cam.x+320] × [g.cam.y, g.cam.y+180]`, and should not show
much more, or heroes pop in/out and beams stop in mid-air.

---

## 1. Abilities beyond the first four

### Common state machine (all abilities)

- `ABIL` (W:23-35) are base numbers; **read `g.abil[k]`** (per-run copy with upgrades, built by `applyLevels` W:2867).
  Levels are `g.lvl[id]` (0..3; `summon` 0..2, `maxLevel` W:2864).
- `tryCast(g,k)` (W:972) sets `b.act = { kind, t:0, fired:false, tick:0, fireT:0, n:0, balls:0, ballT:0 }`,
  `b.cd[k] = d.cd`, pushes event `'wind_'+k`. Refused while `b.act`, `b.evade`, `b.dead`, `b.cd[k]>0`, `g.walkoff`,
  `g.store`, `g.scene`, `b.pinned>0` (Roar is allowed), `b.stunT>0`, `g.entering`.
- `advanceAct0` (W:1017): `a.t += dt`; at `a.t >= d.wind` → `a.fired = true; fire(g,k)` (pushes event `k`); ends at
  `a.t >= d.wind + d.dur`. Multi-hit: `a.n++`, and if `a.n < d.hits` then `a.t = d.wind * (d.rewind||0); a.fired =
  false` (W:1083-1087). **The same `b.act` object lives through all strikes** (the 3D hook keys clips on `a`, so it
  must restart/seek on `a.t` going backwards; it already syncs by `a.t`).
- While acting the boss walks at `BOSS_SPEED(23) * d.move`; turn rate (rad/s) 5.5 normally, 7 taunted, **1.5 breath
  channel, 1.2 beam channel**, 0 while charging (`locked`), ×0.45 when `b.slowT>0` (W:553-557).
- `telegraph(g)` (W:1394): what heroes dodge — `breath`/`beam` for the whole act, `swipe|stomp|tail|charge` only
  before `fired`. `inZone(g,k,x,y,pad)` (W:1378): beam → `beamLane>0`; charge → lane `-4 < lx < range`, `|ly| <
  width`; stomp/roar/shake → circle `range`; others → `dist < 6` or within `arc/2` of `zoneFace(g,k)` (= `b.face`,
  `+π` when `d.back`, W:1376).
- 2D telegraph: `drawTelegraph` R:843 (red `PAL.tele #ff3b2a` dither: edge alpha .85, filled part grows to `8 +
  (R-8)*prog`, blink 10 Hz → 24 Hz after 60%); lanes `drawLane` R:890. Nothing is drawn for `shake`, `summon`, `ice`,
  `haste`. Roar: one cream ring radius `6 + a.t/d.wind*8` before it fires (R:856).
- 2D boss sprite reactions (`drawBoss` R:161-206): mouth open frame for `breath|roar|beam|summon`; stomp wind-up
  lifts sprite `a.t/wind*3` px; charge wind-up pulls back 2 px along `-face`; shake jitters ±1 px at 30 Hz; beam
  wind-up jitters 1 px at 24 Hz; tints: `flash>0` white .55, beam `PAL.beam` (wind-up ramps to .6 pulsing `sin(t*40)`,
  .35 while firing), summon `PAL.shadow` .3.

### Numbers per level (computed from `applyLevels`)

| ability | cd | wind / dur | level 0 → 3 | last level adds |
|---|---|---|---|---|
| swipe | 0.7 | .22 / .14 | dmg 110,143,176,209×0.75; range 28,31,34,37; arc 2.0; kb 16 | `hits 2`; dmg, kb, wind, dur ×0.75 (`TWICE`): wind .165, dur .105; strikes at t=.165 and .435, act ends .54 |
| stomp | 4.5 | .85 / .2 | dmg 190,247,304,361×0.75; range 37, 41.4, 45.9, 50.3; kb 30 | `hits 2`, ×0.75: wind .6375, dur .15; strikes at .6375 and 1.425, ends 1.575 |
| breath | 9 | .45 / 1.7 | dps 95→181 (×1.3,1.6,1.9), first hit dmg 40→76; range 74, 85.1, 96.2, 107.3; arc 0.8 | `balls 5` (fireballs, below) |
| roar | 16 | .35 / .45 | range 92, 105.8, 119.6, 133.4; fear 3.2, 3.8, 4.4, 5.0 s | `stun 1` s before anyone runs |
| shake | .32 | 0 / .3 | range 16, kb 12 (no levels) | — |
| tail | 3.2 | .3 / .16 | dmg 120,156,192,228; range = **swipe's range × 1.5** (42 … 55.5, follows the *Swipe* level, W:2884); arc 2.3; kb 26; move .4 | `hits 3` (2 at levels 0-2); `rewind .5` |
| summon | 18 | .5 / .3 | lvl 0: 2 gnashers; lvl 1: 4 spitters; lvl 2: 1 necromancer | (max level is 2) |
| beam | 14 | .9 / 1.4 | dps 260, 351, 442, 533; range 170, 204, 238, 272; `width 5` (half-width) | `side 0.5`: two side columns |
| ice | 12 | .3 / .2 | range 42, 52.5, 63, 73.5; life 7, 9, 11, 13 s; move .3 | `root 1` s, `slow .3` instead of .4, `deep:true` |
| charge | 8 | .35 / 4 (cap) | dmg 150,195,240,285; range 52, 62.4, 72.8, 83.2; stun 1.6, 2.1, 2.6, 3.1; width 11; kb 20; speed 150 | `trample` on the way out, `leap` back + free Stomp |
| haste | 15 | 0 / .1 | time 4, 5.5, 7, 8.5 s; boost .8, 1.0, 1.2, 1.4 | — |
| fur | passive | — | `b.maxhp = 4000 × (1 + .25·lvl)` → 4000/5000/6000/7000 | no visual in 2D |

### Tail Sweep (`tail`)

- Zone: the swipe cone turned round: `zoneFace = b.face + π`, arc 2.3 rad, radius `g.abil.tail.range`.
- Timing: strike 1 at `a.t = .30`; act would end at .46 but rewinds to `a.t = .15` → next strike .15 s later. Strikes
  land **.31 s apart**; total act .77 s (2 strikes) or 1.08 s (3).
- `fire0` (W:1124-1135): damage + `knock` to units in zone, `P.damageZone` on props/critters; `g.shake ≥ .08`; pushes
  `g.rings` entry `{ x, y, face: zoneFace, t:0, col:'slash', big:true, reach: d.range, flip: (b.act.n % 2 === 1) }`
  (lives .18 s). `flip` = the sweep comes back the other way on strike 2.
- 2D: `drawSlash` R:929 — three arcs at `reach × (.55, .75, .95)`, sweep 2.2 rad, direction ×−1 when `flip`, white for
  the first half then cream, alpha `1 − t/.18`, drawn progressively (`i/n > k*1.6 + .2` cut). No boss tail animation
  in 2D (sprite only). Bark `'TAIL!'`.
- 3D needs: a real `tail` clip (strike at .30, loopable from the .15 pose so the second/third sweep mirrors), slash
  arcs behind the boss that honour `reach` and `flip`.

### Swipe ×2, Stomp ×2 (last level)

Same zones and effects as level 1, fired twice per cast (see table). Each stomp calls `slam` (W:1186): ring `{col:
'dust', r:4, max: range}`, `g.shake = .35`, 28 dust parts. Each swipe pushes a `slash` ring with `flip` false then
true. Clip must be played at `HIT/d.wind` speed (already done) and restart when `a.t` drops to 0.

### Fire Breath level 3: fireballs (`BALL`, W:66)

`BALL = { n:5, gap:.2, v0:110, drag:.8, r:3, dmg:90, far:.25, farAt:130, stone:2, life:4, steam:2 }`.

- While `a.kind==='breath' && a.fired`, one `spit(g)` (W:1271) every .2 s from the moment it fires, 5 in all
  (`a.balls` counts, `a.ballT` times). Event `'spit'`.
- `g.balls[]` entry: `{ id, x, y, ox, oy (origin), vx, vy, r:3, t, hit:[ids], seed, done }`. Born `b.r + 4` = 14 px
  ahead of the boss centre along `b.face` at 110 px/s; speed decays `e^(−.8t)` (rolls ≈132 px in its 4 s life,
  i.e. past the end of the cone). Solid to each other (they stack up, W:1299), to the two rocks, to solid props
  (`P.solidPush`), clamped to the arena.
- Hit (W:1309-1351): `ballDmg(o)` = 90 at the mouth falling linearly to 22.5 at 130 px. Units within `r+2`: damage,
  `u.fireT = g.t`, and non-tank non-pet non-rider heroes are set alight (`ignite` W:2268 → `u.burn`, see §3). Critters
  hurt; flammable props ignite; solid non-flammable props take `dmg × 2` once. Chars corpses it touches. In water (or
  `level.wet`) → removed and a `g.steam` entry `{ x, y, t, life:2, seed }` + event `'splash'`. At `t ≥ 4`: 6 ember
  parts, removed. Trail: flame/ember parts at 35%/step.
- 2D: `drawBall` R:791 (7×7 roiling ball, 4 frames at 14 Hz, white-hot centre `#fff` → `fire3 → fire2 → fire1 →
  fire0/#4a0e08` rind, fade `min(1, (4−t)/.5, t/.08+.4)`), `drawBallLight` R:796 (additive warm glow radius 15, no
  shadow — it lights the ground), `drawSteam` R:809 (6 white billows that swell and rise 10 px over 2 s).
- The rest of the breath is as in the demo: tick every .1 s, ground fires every .11 s (max 40) at 16..range px, 3
  flame/ember parts per step from 14 px ahead.

### Roar level 3 (stun)

`fire0` W:1138-1151: every unit within `d.range` gets `u.fear = fear × (.8..1.2)`, and when `d.stun`: heroes `u.stun
= 1` (stand still, stars; fear starts counting after), the horse guy `u.daze = 1` (stands still mounted). Critters
within range `c.scared = 5`. Also: Roar clears a ballista pin (`b.pinned = 0; b.pin = null`, text `TORN FREE` gold)
and drops carried rubble. 2D: stun stars = two `gold` pixels orbiting the head at `g.t*6` (R:1041); nothing extra for
the roar ring.

### Call Adds (`summon`)

- Cast: `wind .5`, boss stands (`move 0`), mouth open, sprite tinted `PAL.shadow` 30%. At `.5` → `summon(g)` (W:2564),
  `g.shake ≥ .2`.
- `spawnAdd(g, kind)` (W:2581): position in a 90° arc ahead, `dist = b.r + D.r + 6 + rnd × (spitter ? 18 : 8)`; text
  `'<NAME>!'` gold (skeletons: `'RISE'` heal); 12 parts (`dust`, or `heal` for necro/skeletons) at speed 20–45;
  event `'summon'` / `'nether'` (necro) / `'rise'` (skeleton). Cap `MAX_ADDS = 8` non-skeleton adds.
- lvl 2: one necromancer per cast up to `MAX_NECROS = 3`; with three already, the cast heals them all (text
  `'MENDED'` heal). Adds are detailed in §2.

### Lightning Beam (`beam`)

- Fields: only `b.act` (`kind:'beam'`, `t`, `fired`, `tick`). No list on `g`.
- Wind-up .9 s: boss cannot move; `g.shake ≥ .03`; spark parts spiral in from radius 11 (60%/step). Telegraph: lane
  from 8 px out to `beamEnd(g).len`, half-width `d.width` (5); with side columns a second, half-alpha lane of
  half-width `d.width × 3` (15) under it (R:849-853).
- Firing 1.4 s (`a.fired`): `g.shake = .3` at fire then `≥ .12`; **steering** = the boss still turns toward the mouse
  at 1.2 rad/s (so the beam sweeps ≤ 1.68 rad per cast); 2 spark parts per step at the end point.
- `beamEnd(g)` (W:1101) → `{ x, y, len }`: `len = min(d.range, distance to the 2D screen edge ± 4 px)`.
- `beamLane(g,x,y,pad)` (W:1093): in boss frame `lx` along face, `ly` across; `0` if `lx ≤ 6` or `lx ≥ len`; `1` if
  `|ly| < 5`; `2` if `d.side` and `|ly| < 15`; else 0. So: core 10 px wide, plus a 10 px column each side at ×0.5.
- Tick .1 s: units in lane take `dps × .1 × share` and `u.zapT = g.t + .22` (held in place, "rattling"; killed by the
  beam → charred corpse via `g.cause = 'beam'`). Critters likewise (`c.zapT`). Props: `P.igniteZone` (chance .7) and
  `P.damageZone` per lane.
- 2D: `drawBeam` R:580 — from 10 px out to `len`: white core (`|k| < 1.2`), `PAL.beam #7fe8ff` sheath to 60% width,
  `PAL.blue` outside, wobble `sin(l*.3 + frame)*.6` at 30 Hz, fades over the last .25 s; side columns as a sparse
  checker of `blue`/`beam` with `spark` flecks; 4 jagged `spark` forks crawling along it per frame. Zapped things:
  `zapped()` R:1220 alternates at 18 Hz between a white silhouette and a black body with a bone-white (`#f4ecd2`)
  cartoon skeleton.

### Ice Floor (`ice`)

- `fire0` W:1163: `g.ice.push({ x, y, r: d.range, t:0, life: d.life, seed, slow: d.slow, deep: !!d.root })`, at most
  3 patches (oldest dropped). Ring `{ col:'ice', r:6, max: range }`, 30 `frost` parts at speed 20–80. Patches do not
  move with the boss.
- Effect while `t < life − .5`: `iceSlow` (W:1937) multiplies every unit's speed by `.4` (`.3` when deep). `onIce`
  W:1932.
- Last level: units under it when it forms get `u.root = 1` (cannot walk, can still attack/cast) and, except the
  rider, `u.encase = u.encaseMax = 1`, `u.encIce = patch`. A unit hit while `u.encase > 0` by Swipe/Stomp/Tail
  (`g.strike`) or by trample/charge (`g.cause==='melee'`) **shatters** (`u.shatter`, W:2300): no corpse; `iceChunks`
  (W:2342) throws 14 frost parts, `g.shake ≥ .1`, and adds 9 chunks to `patch.chunks[]`: `{ dx, dy (relative to the
  patch centre), z, vx, vy, vz, sz (2 for the first three, else 1), t0, pool (0..1 blood pool), seed }`, gravity 160,
  stepped by `stepChunks` (W:2355); max 60 per patch; they die with the patch.
- 2D: `drawIce` R:507 — a six-fold snowflake canvas the size of the patch (`flakeCanvas` R:464: arms to `.97 R`, a
  hex plate at `.15 R`, faint frost `ice0/ice2` at alpha .17 over the whole disc), fade in .2 s / out last 1.2 s, six
  white glints at 4 Hz; `level.iceWall(g, x)` folds it up wall faces (levels 5, 6). `drawChunks` R:542 (chunk colour
  goes `#9fd8ee → #8a1a14` over the patch's remaining life, blood pool grows under landed chunks). `drawIceBlock`
  R:566: a 7×9 px clear block round the hero that shrinks from the top as `encase/encaseMax` falls, with a puddle and
  drips. Rooted feet: three ice pixels under the unit (R:1046). Note `drawIce` caches `i.cv` on the patch object.

### Stun Charge (`charge`)

- Wind-up .35 s: lane telegraph `range × (2 × 11)`, sprite pulled back 2 px. At fire (W:1158): `a.start = {x,y}`,
  `a.out = 0`, `a.back = false`, `a.hitIds = new Set()`, `a.z = 0`, `g.shake ≥ .12`. Facing is locked from here.
- `chargeStep` (W:1219) **out**: moves `150 px/s` along `b.face` through `moveBoss`; `a.out` accumulates; dust part
  behind at 70%/step; `chargeHit` (W:1201): every unit within `b.r + 5` once → `d.dmg`, `stun(g,u,d.stun)` (`u.stun`;
  the rider is dismounted into state `'stun'`), sideways knock `d.kb × 5`. Standing props it touches take `d.dmg × 2`.
  With `d.trample`: `trample()` too (kills everyone in front but tanks, texts `SQUISH` red / `TRAMPLED` steelHi).
  Turn when `a.out ≥ d.range` or blocked: `a.back = true; a.pause = .15; a.hitIds` reset.
- **back** (no leap): walks to `a.start` at 120 px/s, hitting again; `b.act = null` on arrival. Whole act ≈ .35 +
  range/150 + .15 + range/120 s (1.28 s at level 0).
- **back with `d.leap`** (W:1242-1257): `a.from = {x,y}`, `a.jt`; `T = max(.25, dist/220)`; position lerps
  `from → start`, height `a.z = sin(kπ) × 10`; hits nobody in the air (`separate` skips the boss while `a.z > 0`,
  W:2493). Landing: tramples all four sides, `slam(g, 190, 37, 30)` (un-upgraded Stomp: dust ring to 37, shake .35,
  28 dust parts), event `'stomp'`.
- 2D: no special frames; `lift = −round(a.z)` with the shadow left on the ground (R:171). 3D uses `evade_run` at
  speed 1.8 for the whole act — needs wind-up crouch, run, skid/turn, and a leap arc driven by `a.z`.
- While charging: no leash evade (W:622), tanks cannot taunt (W:2073).

### Zoomies (`haste`) and trample

- `fire0`: `b.haste = d.time` (counts down), `g.zoomies = 0`, text `ZOOMIES` gold 1.2 s. Speed ×`(1 + boost)`.
- Visible: dust part behind the boss at 50%/step while moving (W:586); 2D gold afterimage (`tinted(spr, gold)`
  alpha .18, 6 px behind, R:193); HUD word `ZOOMIES` left of the slots (R:1626).
- Trample (`trampleUnder` W:665) runs on **every** boss move, hasted or not: units within `b.r + 2.05` and ahead of
  the motion (`cos > .35`) die (`SQUISH`), tanks lose half their health and are thrown sideways (`TRAMPLED`); 4 dust
  parts each, `g.shake ≥ .1`; corpse gets `squish:true`.

### Thicker Fur (`fur`)

Passive, three levels, only `b.maxhp` (and `b.hp` raised by the same amount). No visual in 2D.

---

## 2. Adds (`g.adds`)

`ADDS` table W:89-103 (levels merge their own kinds in, W:114 — e.g. farms' `skel_cow`, `skel_pig`). Entry made by
`spawnAdd` (W:2589):

`{ id, kind, x, y, hp, maxhp, r, atk (cooldown, starts .5), walk, moving, fx (±1 facing), hit (flash, .1 s), t (age),
swing (attack/cast pose timer), slot (random angle for heel), owner (necro id | null), charges, chargeT }` plus per
kind: spitter `spits`, `life`; bone rider `mode, modeT, tgt, dir, v, ran, z, seekT, backT`; demo `primed`.

Shared: `updateAdd` W:2749. Boss dead → they freeze. A skeleton whose `owner` necro is gone `crumble`s (8 `bone`
parts). `hurtAdd` W:2547: `a.hit = .1`; on death text `'<NAME> DOWN'` pink, 10 parts (`bone` for skeletons, else
`fur`), event `'adddie'`. Heroes attack adds (`pickFoe` W:2512; hero bolts get `foe: add`). Adds are pushed out of
the boss and solid props (`separate` W:2494-2507); units are pushed out of adds. `heel` (W:2663) = trail behind the
boss at angle `b.face + π + sin(a.slot) × 1.3`, distance `b.r + a.r + 6`.

2D drawing: `drawAdd` R:1149 from `ADD_ART` pixel maps R:1125 (drawn facing right, mirrored when `a.fx < 0`), white
when `a.hit > 0`, 1 px ground shadow `2r+1` wide, gold hp bar 5 px wide when hurt (7 px up; 10 for the necro),
level-owned kinds via `LEVEL_ADD_ART`.

| kind | hp / r / spd | behaviour (fields) | 2D look |
|---|---|---|---|
| `gnasher` | 160 / 2.5 / 36 | Chases the nearest hero within 80 px (not further than 95 from the boss, else heels); bites 26 every .8 s (×.85–1.15) at `r+4`; `a.swing = .2`, event `'bite'` | 6×5 beast with two horn nubs, **fur in the boss's coat colours** (`gnasherCol` R:1144: `coatRamp(look)[3]`, `[2]`), yellow eye; 2 walk frames; hops 1 px while `swing>0` |
| `spitter` | 140 / 3 / 0 | Never moves. Spits every 1.5 s at the nearest hero within 70 px: `a.swing = .25`, `a.spits--` (10), event `'spit'`. Dies (`'SPENT'` cream, 8 green parts) after 10 spits or `a.life` (15–25 s) | 7×6 red-brown blob (`#b8452a`/`#7e2a18`), eye, dark mouth `#3a120a`; frame 2 (while `swing>0`) opens the mouth with `fire3` |
| `necro` | 220 / 3 / 26 | Stands at the boss's shoulders: angle `b.face + [.75π, −.75π, π][index]`, distance `b.r + 12`. Gains a raise charge every 5 s (`a.chargeT`, `a.charges` ≤ 2). `necroRaise` W:2620: best corpse within 90 px (rider > hero > civilian/animal) → removes the corpse, `spawnAdd(skel_*, corpse.x, corpse.y, a.id)`, `a.swing = .4`; max 2 skeletons each (will crumble a worse one to upgrade). With both up: **soul steal** | 8×7 purple robe (`#4a2a5e`/`#2e1a3c`), green eye, brown staff whose tip lights `PAL.heal` while `swing>0`; two pips over the head (`heal` if charged, else `#2e1a3c`) |
| `skeleton` | 80 / 2 / 30 | Plain bones (a critter whose `CRITTERS[kind].raise` says so). Melee 14 / .9 s like a gnasher | 3×4 bone stick figure |
| `skel_tank` | 340 / 2 / 26 | From a warrior. Melee 12 / 1.0 s | bones + steel helm and shield |
| `skel_melee` | 190 / 2 / 31 | From rogue/berserker/paladin. Melee 26 / .8 s | bones + blade; 3rd frame = swing |
| `skel_caster` | 45 / 2 / 26 | From mage/warlock/hunter. Heels; with a hero within 62 px stands and throws a homing `shadow` bolt (32) every 1.4 s, `a.swing = .25` | bones, blue robe `#3a3f8e`, staff; cast frame lights the tip white |
| `skel_healer` | 60 / 2 / 26 | From priest/druid. Heels; within `b.r + 40` of the boss every 1.5 s: heals the boss 30 (4 `heal` parts on the boss) or, at full health, adds 30 to `b.ward` up to `WARD_MAX × maxhp` (4 `frost` parts round the boss); `a.swing = .3` | bones, green robe `#2f7a48`, a green light in hand |
| `skel_rider` | 110 / 2 / 30 | The Weird Guy's skeleton, see RUN below | bones with his tan hat and a knife, no horse |
| `skel_king` | 60 / 2 / 22 | Trophy: only heels | bones, gold crown with red stone, gold plate, red cape, a white glint now and then |

`SKEL_OF` (W:112): role → kind (`tank, melee, ranged→skel_caster, healer, rider, king`). Pets cannot be raised.

**Spit** (`flySpit` W:2393): a `g.bolts` entry `{ x, y: a.y−3, vx, vy, dmg:110, kind:'spit', ally:true, free:true,
from: add, fly:95, flown, poison:{ r:12, dps:14, t:4 }, t }` — straight, unguided, 90 px/s, aimed once. Hits the first
hero within 3.5 px, else another add, else a critter, or lands after 95 px. Either way `splashPoison` (W:2369):
units within 12 px get `u.poison = { t:4, dps:14 }` (refreshed, not stacked), 14 parts in `SPIT_COL #9ae03a`, ring
`{ col:'poison', r:2, max:12 }`. **There is no pool list**: the "pool of poison" is that ring + particles, and the
lasting part is per-unit `u.poison` (`updatePoison` W:2380: green part rising off the unit ~6/s). 2D bolt:
`drawBolt` R:1330 (3×3 dark green `#2e5a10` blob with a `#9ae03a` pixel and trail).

**SOUL** (`{ dmg:24, heal:36, rate:2.0, range:70 }`, W:107): bolt `{ kind:'ghost', ally:true, tgt, soul: necroId,
dmg:24 }`, homing at 100 px/s; on landing `soulHeal` (W:2650) heals the worst-off of the necro and his skeletons by
36: 5 `ghost` parts streaming from victim to them, 3 `heal` parts on them.

**WARD** (`WARD_MAX = .1`): `b.ward` (hp of shield), `b.wardHit` (.15 s flash when it soaks a hit, W:1407). Reset
to 0 on each level load. 2D: `wardSprite` R:952 — bubble radius 18 centred 1 px above the boss: blue fill
`rgb(91,140,255)` alpha .1→.32 toward the edge, bright rim `rgb(159,216,255)` .8, highlight top-left, soft halo;
alpha `(.55 + .45k) × (.85 + .15 sin 3t)`, `k = ward / (maxhp × .1)`; white flash on `wardHit`. HUD: the bar turns
blue (`#2a5a9a/#6ab0ff`), a frost strip over its right end, text `WARD n`.

**RUN** — bone rider (`updateBoneRider` W:2689), `RUN = { v0:18, acc:130, top:120, kill:80, min:38, ideal:46,
leap:13, leapT:.22, clump:9, turn:.9, rest:.9 }`. `a.mode`:
- `seek`: picks `a.tgt` (`riderTarget` W:2670: a hero ~46 px away, within 110 of the boss, not in a knot of 3+);
  backs off if closer than 38 (≤ 2 s); approaches if further than 56; else → `run` with `a.dir`, `a.v = 18`.
- `run`: straight line, `a.v += 130/s` up to 120, may lean `.9 rad/s`; `a.ran` distance. Within 13 px at `v ≥ 80` →
  `leap`. Stopped/passed/`ran > 110` → `rest` (text `TOO SLOW` bone if within 6 px).
- `leap`: .22 s, homes onto the target, **`a.z = sin(π·modeT/.22) × 7`**; landing within 8 px kills (`CRUNCH` bone,
  shake .12, 6 dust parts, event `'bite'`) → `rest` .9 s.
- 2D: sprite raised by `round(a.z)`, shadow stays down (R:1158).

---

## 3. Everything on `g` a renderer mirrors

### Lists (all in `ARRAYS` W:324; emptied by `loadLevel`)

| list | entry | lifetime / notes | 2D draw |
|---|---|---|---|
| `units` | see "a unit" below | filtered when `dead` or `gone` | `drawUnit` R:969, `drawRider` R:1083, `drawClimber` R:1110, `drawHorse` R:1055 |
| `parties` | `{ id, type:'dungeon'|'raid'|'rider', power, units[], skill, engaged, done, fleeing, t, brez, deadList[], barkT, final, stage, leader, post, guard, king, countdown, engT, hitT, fleeT, wiped }` | not drawn; `countdown` drives `PULL IN n` banners | — |
| `corpses` | `{ u|null, x, y, cls|null, critter?, t, charred, squish, fx, charAt?, demo?, smokeAcc? }` | 40 s (fade from 30), max 90; removed when raised/rezzed | `drawCorpse` R:1256: squish = blood pool + body scaled 1.45×0.6; charred = `charredArt` R:1205 (blackened `#1c1814`, grey ash flecks, embers for 6 s) |
| `ghosts` | `{ x, y, t, vx }` | 3.5 s, rises 7 px/s | `drawGhost` R:1321 |
| `fires` | `{ x, y, r 3.5–6, t, life 7–9, smokeAcc? }` | burn units 32/s while `t < life − .4` | `drawFires` R:824 |
| `ice` | `{ x, y, r, t, life, seed, slow, deep, chunks?[], hum?, cv? }` | max 3 | `drawIce` R:507 |
| `bolts` | hero: `{ x, y, dmg, kind:'frost'|'shadow'|'arrow'|'fireball', u, t, foe? }` (homing: arrow 150, fireball 90, else 100 px/s, 2 s timeout); add: `{ …, ally:true, tgt, soul? }` or spit `{ free:true, vx, vy, from, fly, flown, poison }`; `vx, vy` always set | `drawBolt` R:1330 (colour `PAL[kind]`) |
| `parts` | `{ x, y, vx, vy, t, life, kind }`, max 400, drag `e^(−4t)`. `kind` is a `PAL` key **or a raw hex** (`SPIT_COL`, scene colours, feather colours). Special: `{ horse:true, face, walk }` (a riderless horse running off, life 4, no drag) and `{ float:true, rx, ry, drop, fall, seed }` (feathers, W:2450) | kinds seen: `dust, fur, flame, ember, spark, frost, heal, blood, smoke, shadow, ghost, bone, splash, splinter` (+ `leaf`/`needle` from props) | `drawPart` R:1340 (1 px; flame goes fire3→fire2→fire1; heal/dust fade) |
| `texts` | `{ x, y, s, col (PAL key), t, life }` | rises 10 px over its life, fades in the last 30% | R:147 |
| `barks` | `{ u|null, x, y, s, t, life:2 }`, max 6, follows `u` | bubble 14 px above | `drawBark` R:1359 |
| `rings` | `{ x, y, r, max, t, col:'dust'|'roar'|'ice'|'poison' }` (.45 s, radius eases `r→max`) or `{ x, y, face, t, col:'slash', big, reach, flip }` (.18 s) | | `drawRing` R:920, `drawSlash` R:929 |
| `adds` | §2 | | `drawAdd` R:1149 |
| `balls`, `steam` | §1 fireballs | | `drawBall`, `drawBallLight`, `drawSteam` |
| `drains` | `{ u (warlock), t, life:.45, seed }` (`DRAIN` W:2108) | | `drawDrain` R:1451 |
| `shots` | wall arrows and ballista bolts in flight, below | | `drawShot` R:1420 |
| `stuck` | shots that landed, below | max 70 | `drawLanded` R:1432 |
| `craters` | fen only: `{ x, y, r, seed, t }` (levels/fen.js:240) | max 90 | level art |
| `loot` | `{ kind:'coin'|sword|axe|helm|shield|chest|staff|boots, x, y, vx, vy, z, vz, rot, spin, t, seed }` | stays | `drawLoot` R:1302 |
| `props` | props.js `addProp`: `{ id, kind, x, y, r, w, h, hp, maxhp, state:'up'|'down'|'gone'|'carried', burning, burnT, paid, seed, fallA, hitT, vx, vy, broken, ash?, bashT? }` | level surveys cover kinds | `PROP_ART[kind]` + `drawFlames` R:325 |
| `critters` | props.js `addCritter`: `{ id, kind, x, y, hx, hy, hp, r, dead, gone, walk, fx, face?, moving, tx, ty, scared, hitT, seed, zapT?, bolting? }` | removed when dead/gone | `CRITTER_ART[kind]` / `drawCritterNow` R:1250 |
| `ashes` | `{ x, y, r, w, h, seed, stamped? }` where a prop burnt away | permanent scorch | `stampAsh` R:289 (`#1c1814/#2a241e/#5a5248`) |

There is **no** `g.zones`, `g.pools` or `g.marks`. `g.lastMark` is `'A'|'B'` (the rock last touched; `destRock(g)`
W:281 is the other one).

**Smoke** (`g.smoke`, smoke.js:47): `{ map, clouds[], rng, mergeT, ashSeen, smoulder[], stats }`; a cloud `{ x, y, r
(≤30), m (mass), vx, vy, age, v (0..2) }`, density `min(1, m/r²)`, max 140. Sources: burning props, `g.fires`,
charred corpses for 9 s, fresh `g.ashes` for 4–8 s. Wind `g.map.wind = { ang, spd 6–15, x, y ≤ 0, name }` (picked
per map, never downward; clouds rise 5 px/s for their first 2 s). 2D: `drawSmoke` R:745 (dithered billow sprites,
greys `#3a3733 … #c9c4b6`, alpha `min(.9, .28 + .64·d^1.3)`, drawn **over** the canopy and all units). The 3D
grass/cloud wind should use the same `g.map.wind`.

**Shots** (`SHOT` W:819; only on levels with `level.shooters(g)` = `[{ x, y, h, kind:'arrow'|'bolt'|'both' }]`):
`arrow { spd:115, grav:240, dmg:9, every:.5, range:96, stick:4, lie:9 }`, `bolt { spd:80, grav:130, dmg:380,
every:11, range:230, pin:10, lie:14 }`. `g.shots` entry `{ kind, x, y, z, vx, vy, vz, a (heading), t }` — a real
ballistic arc from height `h` (default 20); hits the boss if `z ≤ 15` and within `b.r ∓ 1`. `g.shotCd = { arrow,
bolt }`.
- Arrow hit: `b.arrows.push({ lx, ly, a (boss-local, ×.8), t, life:4 })` (max 14), event `'thunk'`. 2D `drawStuck`
  R:1396: 4 px shaft `#6e4a2a` with pale fletching `#e8e0cc`, fades in its last .5 s.
- Bolt hit: `b.pinned = 10`, `b.pin = { lx, ly, a, t }`, `b.struggle = 0`, act cancelled, carry dropped, shake .45,
  text `PINNED! ROAR TO TEAR FREE` red, event `'pinned'`. While pinned: no moving or turning, only Roar; dust parts;
  sprite jitters (`floor(t*14)%3 − 1`), walk frames cycle at 9 Hz; ends with text `FREE` cream. 2D `drawPin` R:1405
  (thick shaft `#7a5232`, iron end `#d8d0b8`, drawn half under and half over the body).
- Miss (`landShot` W:883): water → `splash` parts; hard ground + arrow → `g.stuck` `{ kind:'arrow', flat:true, x, y,
  a, spin, sw, svx, svy, slide:.35, t, life:9 }` (skitters, 2 `spark` parts, event `'clatter'`); else `g.stuck`
  `{ kind, x, y, a, pitch, t, life }` (bolt: shake .18, 6 dust parts, `'boltland'`). 2D shafts `SHAFT` R:1414: arrow
  4 px, bolt 11 px with 3 px dark outline; ground shadow under flying shots.

**Carry** (`mouth` W:758, `dropCarry` W:777): `b.carry` = a prop with `state:'carried'` (a `push` kind picked up
when the mouth point `mouthAt(b)` = 11 px ahead touches it); its `x, y` are set to the mouth each step; dropped into
water (`P.fillWater`), or thrown `±.9 rad` to one side on Roar/Breath/Beam/stun/pin/scene; `b.carryCd`. 2D:
`drawCarried` R:241 draws it last, at the snout tip.

**Sigil** (`sigilGlow(g)` W:736 → 0..1; `SIGIL = { x:−4, y:0 }` boss-local): 0 unless a rider is alive or due
(`g.dir.nextType === 'rider'` within `SIGIL_SOON = 5` s → up to .8); `.35..1` by distance (`SIGIL_NEAR = 150`); 1
while he climbs. 2D R:217-228: a `PAL.sigil #6ff3e8` pixel 4 px behind centre, plus-shaped pulse.

**Other boss-attached draws**: taunt tether (red dotted line to `b.taunt.u`, R:208); evade blink (alpha .55/.85 at
12 Hz); dead = tinted `rock0` up to 60% over 1.5 s; `b.scale` (cutscene shrink, R:178); `b.z` (drop-in height,
shadow alpha `max(.1, .4 − z/200)`); low-health blood fringe on screen under 25% hp (`drawBlood` R:1522).

**Thought** `g.thought = { s, t }` (2.4 s, cream bubble 32 px above the boss, `drawThought` R:1364); pools:
`BARK.thoughts` (patrol), `BARK.wreckThoughts` (chaos/timed), `BARK.fightThoughts`, or `level.thoughts`.
**Banner** `g.banner = { s, sub, t, dur }`. **Events** `g.events[]` (strings → `audio.play`, except `over`, `store`,
`won`, `stage`, `cowunlock`; main.js:779).

### Top-level fields of `g` (`createGame` W:285, plus what is added later)

| field | meaning |
|---|---|
| `seed`, `rng` | run seed; mulberry32 (`rng.rngState()`) |
| `t` | sim time, s |
| `map` | the level's map (below) |
| `cam` | `{ x, y }` top-left of the 320×180 window in world px (`updateCam` W:372) |
| `boss` | below |
| lists | the table above |
| `water` | `null` or `{ cs:6, cols, rows, a: Uint8Array (0 land, 1 water, 2 rubble-filled), wrap? }` (props.js:256); `g.waterDirty` set when a cell fills |
| `chaos` | 0..1.25 Chaos meter (chaos mode) |
| `vengeT` | s since the last Vengeance gain |
| `won`, `winT`, `wonSent` | the castle is down; `'won'` event after 6 s |
| `abil` | this run's ability numbers |
| `owned` | `Set` of ability ids |
| `lvl` | `{ id: level }` |
| `slots` | 5 ability ids or null (LMB, RMB, Q, E, R); Roar/Shake live on Space (`spaceKey(g)` W:970) |
| `look` | `{ head, horns, neck, back, tail, limbs, legs, marker, fur, cow? }` |
| `ng` | New Game+ round |
| `score`, `points`, `spent` | score; Hoard currency; spent |
| `mult` | 1..5: AIMLESS (patrol) / VENGEANCE (other modes) |
| `laps`, `lapsMap`, `kills`, `summoned`, `maps`, `escaped`, `patrolDist` | counters |
| `wipes` | `{ raid, dungeon, rider, final }` |
| `lastMark`, `onPatrol`, `offLane` | patrol state |
| `banner`, `thought`, `thoughtT`, `lastThought` | UI text |
| `clear` | `{ t }` once the level is beaten (heroes run; store opens at `t > 4.5` and screen empty, or `t > 9`) |
| `store` | true = the Hoard is open; `step()` returns at once |
| `dir` | director `{ next, n, lastRaid, raids, final, nextType }` |
| `blame` | recent damage by party type |
| `events`, `shake`, `over`, `nextId` | sound events; shake seconds; game over; id counter |
| `levelT0`, `lull`, `scene`, `shotCd`, `entering`, `walkoff`, `viaPortal`, `pgrid`, `propsDirty` | set by `loadLevel`/levels (see §4) |
| `cause`, `strike`, `rec`, `counts`, `sndT`, `zoomies`, `flatKing`, `humans`, `razeT`, `razed`, `usedRanged`, `grew`, `loadoutChanged`, `jumped` | transient / achievements; not drawn |
| `deathBy`, `lootChat` | game-over line; loot chatter `{ t, rolls[], gear[], long }` |
| `smoke` | smoke.js state |
| `demo`, `end` | store preview state; ending script state (§4) |
| level-owned | `g.fen`, `g.ruins`, `g.lvlCow`, `g.lvlCarts`, `g.crossT`, `g.lastBlow`, `g.cs` (see the level surveys) |

`migrate(g)` (W:328) only back-fills old saves (`balls`, `steam`, `drains`, `shots`, `stuck`, `craters`,
`boss.arrows`, Roar out of the slots); nothing to draw.

### `g.map`

Patrol (`makeMap` W:227): `{ n, theme, A, B, pts[{x,y,s}], len, df (W×H distance field), seed }`. Every level
(`loadLevel` W:344): `+ level (module), mode, name, theme:{ id: level.id, name }, w, h, scroll:'none'|'x'|'y'|'xy',
arena:{ x0:5, y0:16, x1:w−5, y1:h−20 }, chaosNeed, wind, label?, plain?` and from `level.build`: `start{x,y,face}`,
`enter?`, `wrapW?`, `wrapH?`, `looped?`, `edges?`, `sideBand?`, plus level data (`wall`, `canals`, `marsh`, …).

### `g.boss`

| field | meaning |
|---|---|
| `x, y, face, r (10)` | position, heading (atan2 dy,dx), radius |
| `hp, maxhp` | health |
| `act`, `queue` | current ability (§1) and a press queued for .5 s `{ k, t }` |
| `cd` | `{ ability: seconds left }` |
| `walk`, `moving` | walk phase (`+= moved × .3`; 2D frame `floor(walk/2.2) % 4`), moved this step |
| `evade` | `{ x, y }` while leashing home at 62 px/s (untouchable, regenerates) |
| `taunt` | `{ u, t }` forced facing toward a tank for 1.2 s |
| `flash` | .06 s white flash when hurt |
| `dead`, `deadT` | dead; seconds dead (game over at 4, or 8 with heroes on screen) |
| `calmT` | s since last hit/ability (regen 1.2%/s after 5) |
| `haste` | Zoomies seconds left |
| `name` | HUD name |
| `arrows[]`, `pinned`, `pin`, `struggle` | stuck arrows; pinned seconds; the bolt; struggle clock |
| `stunT`, `slowT` | the Minotaur's charge (no control, 2D jitter ±1 px at 6 Hz) and roar (×.45 speed/turn) |
| `carry`, `carryCd` | rubble in the mouth |
| `z` | height off the ground (drop-in) |
| `scale` | 1 → 0 while sucked into a cutscene vortex |
| `ward`, `wardHit` | bone priests' shield |
| `spaceWas` | `'shake'|'roar'` last step |
| `bash` | optional prop-bash damage (default 45, props.js:194) |

### A unit (`mkUnit` W:1560 + later)

| field | meaning |
|---|---|
| `id, party, cls, role` | `role`: tank, healer, melee, ranged, pet, rider, king |
| `x, y, hp, maxhp, spd` | |
| `state` | heroes: `travel, stage, post, fight, afk, pull, flee`; rider: `arrive, orbit, charge, climb, flung, stun, tohorse, leave` |
| `atk`, `cast` | melee cooldown (counts down to the hit); cast progress (counts up to `CLASS.rate`) |
| `swing`, `glow`, `stab` | .15 s weapon swing; .4 s healer glow; .25 s rider stab |
| `kx, ky` | knockback velocity (decays `e^(−9t)`) |
| `hit` | .12 s white flash |
| `dead, gone` | dead; left the screen |
| `moving, fx, walk` | walking; facing ±1; walk phase |
| `slot, slotA, slotD` | where it stands in the fight |
| `fear`, `stun`, `slow`, `root`, `daze` | running away s; stunned s; speed factor (ice, mud); rooted s; rider frozen s |
| `encase, encaseMax, encIce, shatter` | Ice Floor block |
| `zapT` | held by the beam until this time |
| `burn` | `{ t, dir, turn }` alight: runs a zigzag at `spd × 1.35`, dies in ~3.6 s, corpse charred (`burnStep` W:2273); 2D blackens toward `rgb(26,20,16)` by `min(1, t/3.2) × .9` with flame pixels on the head |
| `fireT`, `inFire`, `fireOk`, `charred` | last touched by fire; standing in ground fire; "this is fine" (a flame pixel over the head) |
| `poison` | `{ t, dps }` |
| `react, willDodge, inCone` | dodge AI |
| `tauntCd`, `foe`, `foeT`, `repos`, `trampT`, `rezT`, `dance` | AI; `dance` set once the boss is dead (they bob) |
| `home, stage, post, exit` | waypoints |
| `afk`, `saidBrb` | AFK timer (2D floats a `Z`) |
| `owner` | pet's master |
| `king` | true for the king (`role:'king'`, cls `king`: gold, hp 30, spd 14, cape `#8a1e18`, crown; never fights, shies 70 px from the boss round his post, barks `BARK.king`; made by `spawnKing` W:1703) |
| rider only | `mounted, grip (0..100), hface, horse{ x, y, face, walk, tx, ty }, orbitT, orbitA, orbitDir, lx, ly (boss-local while climbing), grabbed, stunT, flungT, vx, vy` |

Garrisons (`garrison` W:1677, levels 5–7): ordinary heroes with `state:'post'`, `u.post`, party `post`, `guard`; they
stand facing the boss until it comes within `guard` px.

---

## 4. Level modes and the flow around a level

`levels/index.js`: `CAMPAIGN = [clearing, forest, farms, village, wall, city, castle]`, `SECRET = fen`.
`levelFor(n) = CAMPAIGN[min(n,7) − 1]`, `lastLevel() = 7`.

| n | id | name | mode | map |
|---|---|---|---|---|
| 1 | clearing | THE CLEARING | patrol | 320×180, no scroll |
| 2 | forest | THE LOW WOOD | chaos | `scroll:'x'` |
| 3 | farms | THE FARMS | chaos (`chaosK .52`) | `scroll:'x'` |
| 4 | village | THE VILLAGES | chaos (`chaosK .525`) | `scroll:'x'` |
| 5 | wall | THE CITY WALL | timed | `scroll:'x'`, `wrapW`, `enter`, `edges:[0,1,3]`, `sideBand:[86,140]`, `shooters`, water (moat) |
| 6 | city | INSIDE THE WALLS | timed | `scroll:'y'`, canals |
| 7 | castle | THE CASTLE | timed | `scroll:'y'`, canals, king, garrisons |
| 5 (`label '??'`) | fen | THE UDDERLY SECRET LEVEL | timed, `noHeroes`, `secret` | `scroll:'xy'`, `wrapW`, `wrapH`, `looped` |

- **`step()` order** (W:411): boss (or `sceneStep`) → `wrapWorld` → `updateCam` → `director` → `P.updateProps`
  (props burn/slide, critters) → `level.update(g, dt, LAPI)` → parties → units → adds → `separate` → bolts → poison
  → balls → shots → achievements → `updateFx` → `updateSmoke` → loot → death/win/clear timers.
- **Level hooks read by world.js**: `update`, `bossSlow(g,x,y)` (speed factor), `shooters(g)`, `surface(g,x,y)`
  (`'soft'|'hard'|'water'`), `wet(g,x,y)`, `thoughts`, `noHeroes`, `chaosK`, `hud(g)`, `hudWon(g)`, `iceWall` (draw
  only), `kinds/critters/adds`. `LAPI` (W:485) is what `update` may call: `endLevel, win, banner, text, part,
  addScore, vengeance, sound, spawnRaid, spawnDungeon, addAdd, hurtUnit, flee, walkOff, garrison, king, scatter,
  scene, hurtBoss, hurtCritter, stunBoss, slowBoss, bark, alive`.
- **Chaos mode**: `m.chaosNeed = max(1, Σ value.chaos of all props and critters × (chaosK ?? .55))` (W:354).
  Destroying things calls `addChaos` (W:469): `g.chaos += c / chaosNeed` (cap 1.25); texts `CHAOS 50%` / `CHAOS
  100%` gold above the boss. `director` (W:1526): at `chaos ≥ .5` a 25-man (again every 80 s if none is up), at
  `≥ 1` the final 40-man (`d.final`, nothing after it); beating it → `mapCleared`. Patrol uses `lapsMap/20` the same
  way. 5-mans and riders come all level (`d.next` interval `max(14, 30 − 1.2n − 2·map.n) + 0..8` s, faster in NG+;
  up to 2 riders from level 3).
- **Vengeance** (`vengeance` W:463, not on patrol): each wrecked thing adds its `value.venge` to `g.mult` (cap 5),
  resets `g.vengeT`; after 4 s idle the multiplier drains `.1/s`. HUD words: `VENGEANCE Xn.nn`, `WRECK IT` /
  `VENGEANCE FADING`, the Chaos bar (40 px, tick at 50%), goal line `CHAOS nn%  RAID AT 50 | BIG ONE AT 100` (R:1556).
- **Wrecking score**: props.js `pay` (props.js:91): a prop pays `value.pts × g.mult` once (text `+n`, `flame`
  coloured if by fire), plus venge and chaos; critters likewise in `hurtCritter` (props.js:315).
- **Timed mode**: a raid when none is up, 55 s into the level and 110 s after the last (`raids % 3 === 2` → 40-man,
  else 25); the level ends itself (`LAPI.endLevel`, `walkOff`, `win`).
- **Scrolling** (`updateCam` W:372): target `x = clamp(b.x − 160, 0, m.w − 320)` when scroll has x (wrap: `b.x −
  160`, not below 0 until `m.looped`), `y = clamp(b.y − 98, 0, m.h − 180)` when it has y (wrap: `b.y − 98`);
  smoothed `1 − e^(−6dt)`; frozen during a walk-off. Arena = map minus margins; `wrapW` opens `x1`, `wrapH` opens all.
- **Wrapping** (`wrapWorld` W:953): props, critters, units (and their waypoints), adds, corpses, fires, ice, ghosts,
  shots, stuck, craters, parts, rings, `g.fen.booms`, `g.ruins` are teleported by a whole `wrapW`/`wrapH` to stay
  within half a lap of the boss. **3D views must follow an object's position each frame without interpolating
  across such a jump**; static scenery must be drawn per lap (2D draws the ground at `k × wrapW`, R:85-88).
- **Water** (`g.water`): the boss cannot enter open water (`moveBoss` slides along it, W:648); units/adds are pushed
  out; shoved or carried rubble fills cells (value 2, walkable); fireballs die in it (steam). 2D `drawWater` R:302:
  6 px cells `#2a4a5e/#2e5266`, ripple glints `#5f8ea6` at 3 Hz, dark lip `#16262e` on the north bank; filled cells
  = scattered rubble colours with a dark wash.
- **Props/critters hooks**: `P.updateProps(g,dt)` (burning: `burnT` up to `KINDS.burnTime`, spreads, hurts units 20/s,
  then `state:'gone'`, `ash:true`, an `g.ashes` entry; shoved rubble slides), `P.bossTouch` (walking into things:
  solid → bash 45 every .4 s; non-solid standing → knocked down; rubble → shoved), `P.damageZone`, `P.igniteZone`,
  `P.hitProp(p.hitT = .12)`, `knockDown` (`p.fallA` = fall direction, parts `splinter`/kind's `leaves`, rubble
  spawned), `updateCritters` (flee within `fear`, wander near `hx,hy`, `c.scared`, `c.zapT`, kinds with `ai`).
- **Entering** (`g.entering`, `enterStep` W:790): `{ x, y }` = the boss is walked from `m.enter` to its start at
  20.7 px/s with no control; `{ drop:true }` = falls from `b.z = 90` (`z = 90(1 − t/.85)²`), lands at .85 s (shake
  .6, dust ring 4→34, 30 dust parts, event `'stomp'`), control at 1.35 s. Untouchable meanwhile.
- **Walk-off** (`walkOff` W:711, `g.walkoff = { x, t, off, offT }`): input ignored, the boss walks north at 25.3
  px/s steering to `x`, through everything; camera frozen; `off` when `b.y < V.y − 26` (event `'walkoff'`), store 1 s
  later.
- **End of a level**: `mapCleared` / `levelCleared` → `g.clear = { t:0 }`, banner, event `'clear'`, `sendHome`
  (every hero `state:'flee'` to `nearestExit`, rider `'leave'`). Then `g.store = true`, `g.maps++`, event `'store'`.
  `winGame` (castle): `g.won`, banner `THE KINGDOM IS RUBBLE`, event `'won'` after 6 s.
- **`nextMap(g, L, o)`** (W:383): called when the Hoard closes. Keeps hp (clamped ≥ 1) and upgrades; resets act,
  cds, haste, pins, carry, arrows, `z`, mult, `lastMark`; `loadLevel(n+1)` (or `L` = SECRET keeping `n`); new
  director; banner `LEVEL n: NAME` + `level.sub` (4 s); `o.drop` → drop-in; events `'newmap'`, `'stage'`.
  `isLastLevel(g)`. `jumpToLevel(g, n)` (W:400): tests only; `n > 7` → the secret level.
- **THEMES** (W:145: clearing, autumn, ash, snow): `makeMap` gives patrol map `n` the theme `THEMES[(n−1) % 4]`, but
  `loadLevel` then overwrites `m.theme` with `{ id: level.id, name }` and only level 1 is a patrol level, so in the
  shipped campaign **the theme is always `clearing`**; autumn/ash/snow palettes (`THEME_PAL` R:47) and the wigglier
  `n > 1` paths are unreachable. No 3D work needed beyond the Clearing.
- **New Game+** (`newGamePlus(prev, look)` W:3181): fresh `createGame`, `ng = prev.ng + 1`, same `owned`, `lvl`,
  `slots`, full hp. Effects: hero hp ×`(1 + .6·ng)` (`NG_HP`), damage to the boss ×`(1 + .4·ng)` (`NG_HIT`), spawn
  pace ÷`(1 + .25·ng)` (`NG_PACE`). Nothing to draw.
- **SCENE** (`startScene` W:913, `sceneStep` W:923): `g.scene = { kind:'cow'|'mino', t, x, y, seed, pulled }`,
  `SCENE = { cow:{ suck:3.6, end:6.2 }, mino:{ suck:3.4, end:6 } }`. Boss has no control; parties scatter; `g.lull`.
  Motes (parts in `#3a5aff` cow / `#b04aff` mino) swirl in from 6–32 px (cow from t=2, mino from .2). After `suck`:
  the boss is pulled to `(x,y)`, spins (`face += dt(3 + 14k)`), `b.scale = 1 − k`, event `'vortex'`; shake .04 →
  .15. At `end`: cow → `nextMap(SECRET, { label:'??', drop:true })`; mino → event `'cowunlock'`, `nextMap(null,
  { drop:true })`. 2D `drawScene` R:1468: a pit of radius `4 + 14·open` (squashed ×1/1.7 in y) in four swirling tones
  (cow `#0a1040 #1a2a9a #3a5aff #a8c0ff`, mino `#200a30 #5a1a8a #b04aff #f0c0ff`), opening over t 2.2–3.4 (cow) /
  1.8–3.2 (mino), a pulsing ball in it; cow: rises 22 px in 1.4 s, shivers 1.4–2.1, splits in two halves that drift
  14 px apart and fade by 3.7 while dark-blue energy pours down; mino: sinks to 20% height and turns to purple light
  over 2.2 s. Boss during the pull: spinning through headings at 12 Hz, shrinking, tinted `#2a4aff`/`#b04aff`.
- **Ending** (`createEnding(look)` W:3203, `endingStep(e, dt)` W:3212): a separate game on level 1 with no spawns.
  `e.end = { wp[], t, phase:'walk'|'other'|'cross'|'rock'|'home', caption, capT, hearts[{ x, y, vx, t }], at, side,
  patT, heartT, done:false }`. Walk in from the bottom-right at ×.55 pace → rock B (`OTHER ROCK!`, 6 hearts, a
  Shake) → 2.6 s → zoomies to rock A (`ROCK!!`, 9 hearts) → 2.6 s → `home`: dashes between the rocks forever
  (`haste.boost = 3.2`), a Shake + 4 hearts at each pat, 1 heart every .11 s. Hearts rise 9 px/s, live 2.4 s
  (`t < 0` = not yet shown). main.js:792 draws 5×5 hearts (`#e2486a`, highlight `#ffd0dc`, ink outline), letterbox
  bars (16 px top, 22 px bottom), the caption typed at 28 chars/s, a warm `#ff9a4a` wash up to 32%.
- **Store preview** (`createDemo(look)` W:2982, `demoSet(d, id, lvl, look)` W:2991, `demoStep(d, dt)` W:3034): a
  second game `d` on a plain level-1 field (`map.plain = true`, rocks moved to (−400,−400): draw **no henge, no
  path, no marker**), boss at (110, 96) facing +x, a weak 5-man (warrior, priest, rogue, mage, hunter; behind the
  boss for `tail`) walking in again and again; the boss casts the shown ability every 3.2 s when the party is in
  range (Swipe held within 34 px; Zoomies runs left-right laps), cannot die, events/banners cleared. Call Adds lvl 2
  keeps two demo corpses for the necromancer and ≤ 4 adds. The 3D store needs a second renderer target (or the
  same renderer pointed at `d`) showing a ~320×180 field round (110, 96).

---

## 5. The store (Hoard) API a UI needs

- Catalogue: `ABILITIES` (W:38): `{ id, name, desc, start?, space?, passive?, cost, ups[] | up, upCost? }`. Costs:
  summon 12000 (ups 25000, 40000), beam 20000, ice 10000, charge 12000, haste 8000, tail 9000, fur 6000; upgrades
  `UP_COST = [16000, 24000, 38000]` (fur: 6000, 24000, 38000).
- `abilityOffer(g, id)` → `{ it, owned, lvl, max, buyCost|null, upCost|null, upText }`.
- `buyAbility(g, id, free?)` → bool; adds to `g.owned`, drops it in the first empty slot.
- `upgradeAbility(g, id, free?)` → bool; `g.lvl[id]++`, `applyLevels`. `unmutateAbility(g, id)`: debug only.
- `setSlot(g, i, id)`: puts an owned ability on key `i` (0..4), emptying the slot it came from; Roar cannot be slotted.
- `healOffer(g)` → `{ missing, hp, afford, cost, full }` (`HEAL_COST 2.5` points per hp, `HEAL_STEP .25` of the bar per
  press); `healBoss(g, free?)` → bool.
- `spend(g, n)`; currency is `g.points`. Icons: `ICONS` in art.js:65 (8×8 bitmaps incl. `tail, charge, summon, beam,
  ice, haste, fur, lock, empty`). HUD keys: `SLOT_KEYS`, `KEY_HINT`.
- Flow: event `'store'` → UI opens → on close `nextMap(g)` (main.js:478). Preview: §4.

## 6. LOOKS

`LOOKS` (W:78): head 6, horns 5, neck 5, back 5, tail 6, limbs 4, legs 4, marker 5 options; `g.look` holds indices
plus `fur` (`'#rrggbb'` or null) and `cow` (white coat with spots of the fur colour). Cow-only options: head
`Booper`, horns `Short Horns`, tail `Switch`, and `cow` (appearance.js:15; unlocked by event `'cowunlock'`).

**Looks change no rule.** world.js only stores `g.look` (W:303, W:2996); radius, reach, speed, the mouth point
(`MOUTH = 11`), the sigil point and every hit test are the same for every look (e.g. `legs: None` still walks,
`back: Bat wings` does not fly, `tail: Club` does not hit harder). The only cross-links are visual: gnashers wear the
boss's coat colours, and `look.marker` picks the destination marker (`markerAt` R:635): 0 gold sparkles circling the
rock + ring; 1 a black hole 13 px above it with an orange/purple accretion swirl and a dark dithered shadow; 2 a
blue `#3a7bff` sat-nav arrow bobbing 16 px above with the path distance left (`'nn M'` / `'ARRIVE'` under 20, from
`pathNearest(...).s`); 3 a ragged victim on a wooden cross 22 px tall who says `HELP` now and then; 4 a disco ball
on a string 18 px up throwing coloured 2×1 light flecks round the rock.

---

## 7. What the 3D renderer must add

**Boss animations (new clips or procedural)**
- `tail`: sweep behind, strike at .30 s, re-enterable at .15 s, mirrored on odd strikes (`ring.flip`).
- `beam`: .9 s charge-up (brace, glow building, sparks in), 1.4 s sustained open-mouth fire; origin at the `mouth` bone.
- `summon`: .5 s call with a shadow-purple glow (currently reuses `roar`).
- `ice`: .3 s wind-up then a ground touch (currently reuses `stomp`, whose hit frame is .85 — far too slow).
- `charge`: .35 s crouch back, flat-out run, .15 s skid/turn, run back; last level a leap driven by `b.act.z` (0..10).
- Double strike: swipe/stomp clips restarting when `a.t` rewinds within one `b.act`.
- `pinned` struggle loop (10 s) and `stunned` (`b.stunT`), slowed walk (`b.slowT`).
- Drop-in: falling pose keyed to `b.z` (90 → 0 in .85 s) + landing squash; vortex exit: spin + `b.scale`.
- Carrying: jaw closed on a prop at the `mouth` bone; ending: the Shake reads as a rock pat.
- Looks: 28 non-default part variants (head 5, horns 4, neck 4, back 4, tail 5, limbs 3, legs 3) + cow skin.

**Units and adds**
- 10 add models: gnasher (boss-coat fur), spitter, necromancer (2 charge pips, staff tip glow), skeleton, and
  `skel_tank / melee / caster / healer / rider / king` (one bone rig + accessories is enough); clips idle, walk,
  attack keyed to `a.swing`, spawn/rise, death/crumble; bone rider run + leap (`a.z` up to 7).
- King (`cls 'king'`): gold plate, crown, red cape; walk/cower.
- Hero states not in the demo: encased in ice (block that melts with `encase/encaseMax`), rooted feet, burning
  (flames + progressive charring + panic run), zapped (white / x-ray skeleton flicker at 18 Hz), poisoned (green
  motes), shattered (no corpse), squished corpse (flattened, blood pool), charred corpse (black, smoking, embers),
  roar-stunned stars, `post` guard stance, AFK `Z`.
- Level adds registered through `level.adds` (e.g. farms `skel_cow`, `skel_pig`) and all props/critters: see the
  level surveys.

**Effects**
- Fireballs (`g.balls`): rolling ball r 3 with ground light, ember trail, burst at 4 s; steam (`g.steam`).
- Beam proper: core + sheath + side columns (`g.abil.beam.side`) + forks, length from `beamEnd(g)`, fade last .25 s.
- Ice patch: snowflake decal radius `i.r`, fade in .2 / out 1.2 s, glints, up-the-wall fold (`level.iceWall`), ice
  ring, frost burst, chunks (`i.chunks`) with blood pools.
- Slash arcs with `big`/`reach`/`flip`; rings in `ice` and `poison` colours.
- Poison splash (ring 2→12 + green motes) and spit projectile; ghost soul bolt + soul stream; shadow bolt from adds.
- Ward bubble (`b.ward`, `b.wardHit`); zoomies afterimage/dust; trample dust + `SQUISH`.
- Wall shots: arrows/bolts on ballistic arcs with ground shadows (`g.shots`), stuck/skittering ones (`g.stuck`),
  arrows in the hide (`b.arrows`, boss-local), the pin bolt through the boss (`b.pin`).
- Smoke clouds (`g.smoke.clouds`) drifting on `g.map.wind`; prop flames; ash scorch decals (`g.ashes`).
- Water grid (`g.water.a`: water / rubble-filled), splashes.
- Cutscene vortex/crater + motes (`g.scene`), the cow split and the Minotaur melt; drop-in dust ring.
- Ending hearts (`g.end.hearts`), letterbox, caption, warm wash.
- Markers 1–4 (black hole, sat-nav arrow with distance label, victim on a cross, disco ball).
- Low-health blood fringe (HUD overlay), feathers (`parts` with `float`), raw-hex particle colours.

**Lists / systems to mirror**
- `g.adds` (real models), `g.balls`, `g.steam`, `g.shots`, `g.stuck`, `g.craters`, `g.props`, `g.critters`,
  `g.ashes`, `g.water`, `g.smoke`, `g.scene`, `g.entering`, `g.walkoff`, `g.end`, `g.demo` game, `b.carry`.
- Camera: follow `g.cam` on scrolling maps and keep the 2D window in frame (see the rule at the top); freeze on
  walk-off; handle `wrapW`/`wrapH` teleports and per-lap scenery.
- HUD already copies `drawHud`: confirm the Chaos bar, `VENGEANCE` wording, `WARD`, `ZOOMIES`, `level.hud`,
  `map.label` (`'??'`) all show.
- A Hoard screen (§5) with the ability preview running `demoStep` on a second game; New Game+ and the ending flow
  (main.js:263, :372, :449).

---

## 8. Palette used above (`art.js:3`)

`tele #ff3b2a`, `fire0 #7a1a0e`, `fire1 #d64a18`, `fire2 #ffa22b`, `fire3 #fff07a`, `flame #ff9a2e`, `ember #ffe066`,
`fireball #ff8a1f`, `beam #7fe8ff`, `spark #bff6ff`, `blue #5b8cff`, `ice0 #b8e4f2`, `ice1 #dff4fb`, `ice2 #8cc8de`,
`frost #9fd8ff`, `shadow #c27bff`, `ghost #bfe8ff`, `heal #7cff8a`, `bone #e8e2cc`, `gold #ffd75a`, `cream #f4ecd2`,
`dust #b4a27c`, `dirt3 #7e6744`, `blood #a3201a`, `sigil #6ff3e8`, `steelHi #dde6f0`, `pink #ee8fbf`, `red #d8473a`,
`purple #a463e0`, `orange #e8892e`, `smoke #6b665c`, `splash #9fd0e8`, `splinter #c8a070`, `rock0 #2f302c`,
`ink #14100c`, `fur #6e4229`; poison `SPIT_COL #9ae03a` (dark `#4a8a1a`, `#2e5a10`); drain `#8a3ad0 / #e0a0ff /
#4a1a7a`.

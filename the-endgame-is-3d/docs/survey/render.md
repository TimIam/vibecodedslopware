# Survey: the 2D renderer (render.js, art.js, smoke.js)

Source: `the-endgame-is-me/js/render.js` (1658 lines), `art.js` (487), `smoke.js` (191). Line numbers are for those
files unless a path is given. 3D side checked: `the-endgame-is-3d/js/render3d.js`, `fx3d.js`, `hud.js`, `main3d.js`.
"3D: yes / partial / new" means: an equivalent exists in the Level 1 demo / a rough stand-in exists / nothing exists.

World constants used throughout: `W = 320`, `H = 180` (screen in world px), `TAU`, `PAL` (art.js:3-20, every named
colour below is a key of it; hex values listed in section 9).

---

## 1. Module API

### Exports of render.js

| Export | Line | What |
|---|---|---|
| `setCalm(on)` | 57 | Sets module-level `calm`. Only effect: `render()` computes the shake offset `s` as 0 when `calm` (line 79). Applies to every renderer on the page (main `R`, the store's `PR`, humanstiary's `sceneR`). Nothing else is calmed (no flash/blink changes). |
| `createRenderer()` | 59 | Returns `{ buf, render, reset }` (line 253). |
| `bossPreview(look, dir, frame = 0)` | 258 | A 56x56 canvas of the boss for one look, heading index `dir` (0..31) and sprite index `frame` (0..3 walk, +4 = mouth open). Cached per `bossKey(look)`. |
| `markerPreview(style, t)` | 266 | One shared 56x56 canvas: `markerAt(under)` + `drawRock(x=28,y=40,R=6.2,kind 1,seed 3)` + `markerAt(over, label '42 M')`. |
| `drawThing` | 1652 | `{ unit, rider, add, horse, critter, prop, rock }`, see section 6. |

### The renderer object

- `buf`: a 320x180 canvas (`newCanvas(W, H)`). Callers draw extra things on it after `render` (title card, ending
  hearts/letterbox, debug overlay) and then blit it scaled with `imageSmoothingEnabled = false`.
- `render(g, view = {})` returns `buf`. `view` fields read: `bare` (skip `drawBlood` and `drawHud`), `cursor` (draw the
  crosshair), `mx`, `my` (crosshair position in SCREEN px, not world), `muted` (HUD prints `MUTED`).
- `reset()`: `tctx.clearRect(0, 0, W, H)` clears the scorch-mark layer (note: only the first 320x180 of it; a map
  change re-creates the layer anyway at line 73).

Per-renderer private state: `boss` (sprite sheet, rebuilt when `bossKey(g.look)` changes, line 66), `bg`/`fg`/`bgFor`
(ground and canopy caches for the current `g.map` object, rebuilt when `g.map` identity changes, lines 68-74),
`trail`/`tctx` (persistent ash layer sized `m.w x m.h`), `bossDrawn` (`{ spr, x, y, a }` of the last boss draw, used by
`drawCarried`), `shadow` (28x22 ink ellipse).

### Call sites

| Where | Call |
|---|---|
| main.js:20 | `const R = createRenderer()` (the game) |
| main.js:97, 120 | `setCalm(calm)`; Settings toggle, stored in `localStorage['bosshours.calm']` ('1'/'0') |
| main.js:135, 254, 373, 479, 783, 951 | `R.reset()` on level jump, new run, respawn, stage change |
| main.js:430, 590 | `PR = createRenderer()`; `PR.render(demo, { bare: true })`, then crops `buf` at (10,28) 240x135 into the store's demo canvas |
| main.js:793 | `R.render(ending, { bare: true })`, then hearts (5x5 `HEART` map, `#e2486a`, highlight `#ffd0dc`), letterbox bars `#0a0806` (top 16, bottom 22), warm wash `#ff9a4a` alpha up to 0.32, typed caption, `CLICK TO SKIP`, `ANY KEY TO CONTINUE...` |
| main.js:826 | title: `R.render(attract.g, { bare: true })` then a black wash alpha 0.65 (+0.35 fading over 0.14 s after each cut), then `title.draw(c)` |
| main.js:841 | play: `R.render(g, { mx: cx, my: cy, cursor: mode === 'play', muted: audio.muted })`; with a pad, `cx, cy = boss + face * AIM_AT - g.cam` |
| appearance.js:155 | `markerPreview(look.marker, now/1000)` or `bossPreview(look, dir, floor(now/300) % 4)` |
| humanstiary.js:184-277 | `drawThing.rider/unit/critter/horse/rock/prop`; `sceneR = createRenderer()` and `sceneR.render(g, { mx: 0, my: 0, cursor: false, bare: true })` to cut wall/castle-front sections out of a rendered frame |
| debug.js:104-110 | `bossPreview(g.look, dir, 0)` and all of `drawThing` |
| menu.js, attract.js | do not import render.js (attract only supplies `attract.g`) |

The 3D renderer today (`createRenderer3D`, render3d.js:801) returns `{ render(g, view), reset(), rebuild(),
setSize(w,h,dpr), pick(cx,cy) -> world {x,y}, project(x,h,y) -> overlay px, debugCam, bossView(), views(kind),
stats(), renderer, scene, camera, quality, fx, glInfo }`. Its `view` takes `{ cursor, mx, my (WORLD px), calm, titleK,
frozen, live }`. It has no equivalent of `bossPreview`, `markerPreview` or `drawThing`.

---

## 2. The frame

### Camera, scroll, wrap, shake (render.js:75-88)

- `VIEW.x = round(g.cam.x)`, `VIEW.y = round(g.cam.y)`: world px of the screen's top-left. `g.cam` is moved by
  `updateCam` (world.js:372-379): target `tx = clamp(b.x - 160, 0, m.w - 320)` when `m.scroll` is `'x'` or `'xy'`,
  `ty = clamp(b.y - 90 - 8, 0, m.h - 180)` when `'y'` or `'xy'`; wrapped maps skip the clamp (`m.wrapW`: `max(m.looped ?
  -inf : 0, b.x - 160)`; `m.wrapH`: `b.y - 98`); eased with `k = 1 - exp(-6 dt)`; frozen while `g.walkoff`.
- Scroll per level: clearing `none` 320x180; forest, farms, village `x`; wall `x` + `wrapW`; city, castle `y`; fen
  `xy` + `wrapW` + `wrapH` + `looped`.
- Shake: `s = g.shake > 0 && !calm ? ceil(g.shake * 4) : 0` px; `ox = +-s` flipping at 40 Hz (`floor(g.t*40) % 2`),
  `oy = +-s * 0.6` flipping at 33 Hz. Whole world layer is translated by `(round(ox) - VIEW.x, round(oy) - VIEW.y)`.
  HUD, blood fringe and cursor are NOT shaken (transform reset at line 154). `g.shake` values set in world.js range
  0.03 to 0.6 and decay 1 per second (world.js:416).
- Wrap tiling: `laps = [floor(VIEW.x / wrapW), floor((VIEW.x + W) / wrapW)]`, same for Y; `tiles(img)` draws the
  ground cache (and ash layer) once per visible lap at `(k * wrapW, j * wrapH)`. Entities need no tiling: world.js
  `wrapWorld` keeps everything within half a lap of the boss.
- `onScreen(x, y, m = 30)`: culling helper against VIEW with margin `m`.
- `spriteBudget = 6` ms per frame for painting new cached sprites (`sprite(key, w, h, paint)`, lines 18-30); over
  budget it reuses the last sprite with the same 2-part key prefix and size.

### Draw order of `render()` (lines 65-159)

1. Rebuild boss sheet if look changed; rebuild `bg`/`fg`/`trail` if `g.map` changed.
2. Fill screen `PAL.night` `#141a12`; translate by shake and camera.
3. `tiles(bg)`: the ground cache. `m.mode === 'patrol'` -> `makeBackground(m)` (320x180, theme palette, path, tufts,
   flowers, pebbles, rocks A/B, labels) else `makeGround(m)` (fill `PAL.grass1`, then `art.ground(ctx, m, H_ART)` at
   `m.w x m.h`). Then `art.decorate(bgctx, m, H_ART)` once if present and `!m.plain`.
4. Ashes: each `g.ashes[i]` not yet `stamped` is painted once into `trail` by `stampAsh`; `tiles(trail)` if any.
5. `drawWater(ctx, g)` if `g.water`.
6. `art.under?.(ctx, g, H_ART)`.
7. `drawIce` for each `g.ice`.
8. `drawFires(ctx, g)` (`g.fires`).
9. `drawTelegraph(ctx, g)`.
10. `drawCorpse` for each on-screen `g.corpses`.
11. `drawRing` for each `g.rings` with `col !== 'slash'`.
12. `drawMarker(ctx, g, false)` (under part) if `m.mode === 'patrol' && !m.plain && !g.clear`.
13. The y-sorted list (ascending sort key, lines 105-129):
    - units: rider -> loose horse (`!u.mounted`, key `u.horse.y`) and `drawRider` (unless `u.state === 'climb'`, key
      `u.y`); everyone else `drawUnit` (key `u.y`)
    - `g.parts` with `p.horse` -> `drawHorse` (a riderless horse running off)
    - `g.adds` -> `drawAdd` (key `a.y`)
    - `g.props`: skipped if `state === 'gone'`, off screen (margin 40), no `PROP_ART[p.kind]`, or `state === 'carried'`.
      Key: `p.y - 40` when `state === 'down'` (fallen things lie under everybody), else `p.y + (p.h ? p.h / 2 : 0) +
      (p.sortY || 0)`. Draw: `PROP_ART[kind](ctx, p, g, H_ART)` then `drawFlames(ctx, p, g.t)` if `p.burning`.
    - `g.loot` (key `l.y - (l.z > 0 ? 0 : 30)`) -> `drawLoot`
    - `g.stuck` (landed arrows/bolts, key `o.y`) -> `drawLanded`
    - `g.critters` (key `c.y`) -> `drawCritterNow`
    - `g.balls` (key `o.y + 1`) -> `drawBall`
    - the boss (key `g.boss.y + 2`) -> `drawBoss`
14. `drawBallLight(ctx, g)` (additive) if any balls.
15. `drawClimber` for each rider with `state === 'climb'` (always over the boss).
16. `art.over?.(ctx, g, H_ART)`.
17. `drawMarker(ctx, g, true)` (over part), same condition as 12.
18. `drawBeam(ctx, g)`.
19. `drawDrain` for each `g.drains`.
20. `drawBolt` for each `g.bolts`.
21. `drawShot` for each `g.shots`.
22. `drawScene(ctx, g, H_ART)` if `g.scene`.
23. `drawSlash` for each `g.rings` with `col === 'slash'`.
24. `drawPart` for each `g.parts` without `horse`.
25. Canopy: `ctx.drawImage(fg, VIEW.x, VIEW.y)` if `fg` (screen-fixed; only made when `art.canopy` is true = clearing).
26. `drawSmoke(ctx, g)` (`g.smoke.clouds`).
27. `drawSteam` for each `g.steam`.
28. `drawGhost` for each `g.ghosts`.
29. `drawCarried(ctx, g)` if `g.boss.carry?.state === 'carried'`.
30. Floating texts `g.texts`: `drawText(t.s, t.x, t.y - k*10, t.col, center)`, `k = t.t / t.life`, alpha 1 until
    `k > 0.7` then `(1 - k) / 0.3`.
31. `drawBark` for each `g.barks`.
32. `drawThought(ctx, g)` if `g.thought && !g.boss.dead`.
33. Transform reset. Unless `view.bare`: `drawBlood(ctx, g)` then `drawHud(ctx, g, view)`.
34. `drawCursor(ctx, view.mx, view.my, g)` if `view.cursor`.

There is no "weather" pass. The only atmosphere is smoke (wind-driven), steam and the canopy. Wind is `g.map.wind`
(smoke.js `pickWind`).

### Level art hooks

Collected at module load from every level in `LEVELS` (lines 9-12): `PROP_ART`, `CRITTER_ART`, `LEVEL_ADD_ART`,
`CORPSE_ART` are flat maps by kind (kind names are global across levels).

| Hook | Signature | Called |
|---|---|---|
| `art.ground` | `(ctx, m, h)` | once per map into the `m.w x m.h` cache (non-patrol levels only) |
| `art.decorate` | `(ctx, m, h)` | once per map onto the cache, skipped when `m.plain` (clearing: henge + trees) |
| `art.under` | `(ctx, g, h)` | every frame after water, before ice/fires (castle, city, fen, wall) |
| `art.over` | `(ctx, g, h)` | every frame after the sorted list and climber, before beams/bolts (castle, fen, wall) |
| `art.props[kind]` | `(ctx, p, g, h)` | per prop in the sorted list; also by `drawCarried` and `drawThing.prop` |
| `art.critters[kind]` | `(ctx, c, g, h)` | per critter (inside `zapped` when `c.zapT > g.t`) |
| `art.adds[kind]` | `(ctx, a, g, h)` | per add of that kind instead of `ADD_ART` (farms: `skel_cow`, `skel_pig`) |
| `art.corpses[kind]` | `(ctx, c, h)` (no `g`) | per critter corpse; a truthy `.charred` property on the function means it draws its own charred look |
| `art.canopy` | boolean | true only for clearing: build and draw `makeForeground` |
| `art.theme` | `{ leash: bool }` | NOT read by render.js (world/other modules); true only for clearing |
| `level.iceWall` | `(g, x) -> { foot, top } or null` | by `drawIce`, per pixel column (wall.js:1028, city.js:1113) |
| `level.hud`, `level.hudWon` | `(g) -> string` | by `drawHud` for the goal line |

`H_ART` (line 279), the helper object `h` passed to every hook:

| Helper | What |
|---|---|
| `px(ctx, x, y, col)` | one pixel |
| `PAL` | the palette |
| `hash(x, y)` | art.js integer hash -> 0..1 |
| `vnoise(x, y)` | smoothstepped value noise over `hash` (lines 35-41) |
| `drawText(ctx, s, x, y, col, opts)` | the 3x5 font |
| `textWidth(s, scale)` | `(len * 4 - 1) * scale` |
| `sprite(key, w, h, paint)` | the budgeted sprite cache |
| `tinted(canvas, col)` | solid-colour silhouette of a canvas (cached) |
| `ring(ctx, cx, cy, r, col, alpha)` | 1 px circle outline |
| `VIEW` | live camera `{ x, y }` |
| `W`, `H` | 320, 180 |
| `cowSprite()` | added at runtime by wall.js:739 (`mapSprite(h, 'fm-cowb', COW[0], COW_PAL2)`), used by `drawScene` |
| `minoSprite()`, `minoPad` | added at runtime by fen.js:291, used by `drawScene` |

Levels mutate `H_ART` (it is one shared object). A 3D port that never calls the 2D art will not have `cowSprite` /
`minoSprite`; `drawScene` falls back to plain boxes (lines 1518-1519).

---

## 3. Inventory of everything drawn in play

Timing in seconds; `g.t` is game time. Sizes in px = world units.

### Ground and persistent layers

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Patrol ground | `makeBackground` 345-394 | `m.theme.id`, `m.seed`, `m.df` (distance to path), `m.n`, `m.plain`, `m.A`, `m.B` | 4 grass levels from 2-octave `vnoise` + checker dither; path half-width `5.2 + vnoise*2.6` in 4 dirt shades with dark rim; 700 tufts, 60 flowers (not within 9 px of path), 40 pebbles (`rock1`+`rock0`); rocks; labels `ROCK` / `OTHER ROCK` at `y + 10`, `rock3`, alpha 0.75 | yes (`groundMaterial`, grass, labels in hud.js `drawWorldText`) |
| Rocks A, B | `drawRock` 396-410 | `m.A`, `m.B` | A: `R = 6.2`, kind 1 (lumpier, squashed 1.15 in y), seed 3. B: `R = 5.6`, kind 2 (smoother, moss `#4f6a32` on its shaded side), seed 7. 4 rock shades + ink outline, drop shadow offset (2,2) `rgba(10,14,8,.45)` | yes (`rockA`, `rockB` in env.glb) |
| Level ground | `makeGround` 282-287 | `art.ground` | whole map painted once | new (per level) |
| Decoration | `art.decorate` | clearing henge | stones 2 px wide x 3-4 tall, cairns of 4 rocks, trees | yes (clearing) |
| Scorch marks | `stampAsh` 289-299 | `g.ashes[]: { x, y, r, w?, h?, seed, stamped }` | disc radius `r` (or `w x h` box), 75% of pixels filled: `#2a241e` / `#1c1814` / rare `#5a5248`; permanent until `reset()` | partial (`syncRare`: flat `#1a1410` disc, opacity 0.55, box form ignored) |
| Water | `drawWater` 302-322 | `g.water: { cs, cols, rows, a[], wrap }` | cell value 1 = open water: checker `#2a4a5e` / `#2e5266`, a 2x1 glint `#5f8ea6` on ~20% of cells re-rolled at 3 Hz, 1 px lip `#16262e` where land is above. Value 2 = rubble fill: six 2x2 stones (`#6b6c63 #55564f #7a5a3a #8f8f84 #5a3d29 #3f403a`) under `rgba(30,40,46,.35)` | new |
| Canopy ring | `makeForeground` 413-444 | theme id | blobs radius 8-14 along all four screen edges (outside the inner rect inset 26 x, 22 y), 4 canopy shades + ink edge, light from top-left; drawn over everything, fixed to the screen | yes in spirit (real trees round the henge) |

### Ground effects

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Ice Floor | `drawIce`, `flakeCanvas` 463-539 | `g.ice[]: { x, y, r, t, life, seed, chunks?, cv }` | faint frost disc (checker `ice0`/`ice2`, alpha 0.17, ragged past 88% radius) + six-arm snowflake: main arm to 0.97 R tapering 2.1 -> 0.6 half-width, 5 branch pairs at 0.28/0.45/0.6/0.74/0.86 R at 60 deg each with 3 sub-twigs, hex plate 0.15 R. Core `#ffffff` a 0.85, edge `ice1` a 0.72, halo `ice0` a 0.4. Fade in 0.2 s, out over last 1.2 s. Glints: up to 6 white px, changing at 4 Hz. With `level.iceWall`: the part past the wall foot is folded up the face, stretched x1.5 (`ICE_UP`), fading 45% toward the top, with an `ice1` seam at the foot | partial (flat `ice0` disc, opacity 0.45; no flake, no wall fold, no glints) |
| Ice chunks | `drawChunks` 542-559 | `i.chunks[]: { dx, dy, z, sz, pool, t0, seed }` | a `sz x sz` square lifted by `z`, colour lerps `#9fd8ee` -> `#8a1a14` (top-left px `#e8f8ff` -> `#c8302a`) over the rest of the patch's life; blood pool ellipse radius `pool * (1.5 + sz)` x 1.1 under it once landed; shadow while airborne | new |
| Ice block on a hero | `drawIceBlock` 566-577 | `u.encase`, `u.encaseMax`, `u.id` | 7 wide, `h = max(2, round(9 * (0.4 + 0.6k)))`, `k = encase / encaseMax`; fill `ice1` a 0.3, white top/left edges, `ice2` right/bottom, 2 white glints, puddle line `ice2` growing as it melts, a drip every 4th frame at 6 Hz when `k < 0.8` | partial (one soft `ice1` glow point) |
| Ground fire | `drawFires` 824-841 | `g.fires[]: { x, y, r, t, life }` | disc of noise re-rolled at 10 Hz; core `fire3`, mid `fire2`, rim `fire1`/`fire0`; denser in the middle; fade in 0.25 s, out over last 1.2 s | yes (`doFires`) |
| Flames on a burning prop | `drawFlames` 325-334 | `p.burning`, `p.w` or `p.r`, `p.h`, `p.state`, `p.seed` | `min(16, 3 + w/2)` flame pixels across the top edge, re-rolled at 12 Hz, 1-2 px tall, `fire1/2/3` | new |
| Telegraph, arc/circle | `drawTelegraph` 843-888 | `b.act { kind, t, fired }`, `g.abil[k] { range, arc, wind }`, `zoneFace(g, k)` | `PAL.tele` `#ff3b2a`. Annulus from 8 px to `range`; stomp = full circle, others = arc `+-arc/2` round `zoneFace`. Edge alpha 0.85; the filled part grows with `prog = t / wind` in a checker (0.42 / 0.16) that swaps at 10 Hz, 24 Hz once `prog > 0.6`; unfilled part checker 0.12. Breath keeps showing while channelled (`fired`): edge 0.35, fill 0.12 / 0.04. Not drawn for shake, summon, ice, haste | yes (`doTelegraph`) |
| Telegraph, roar | same, 856-861 | | a cream ring radius `6 + t/wind * 8`, alpha 0.6, until fired | yes |
| Telegraph, lane | `drawLane` 890-905 | charge: `range`, `width`; beam: `beamEnd(g).len`, `width`, and `width * 3` at dim 0.5 when `abil.beam.side` | rectangle from 8 px to `range` ahead, half-width `width`, same edge/fill/blink rules | yes (`uLane`) |
| Rings | `drawRing` 920-927 | `g.rings[]: { x, y, r, max, t, col }` | life 0.45 s; radius eases out `r -> max`; two 1 px rings. `dust`: `PAL.dust` a 0.9 + `dirt3` at 0.8 r a 0.5. `poison`: `#9ae03a` a 0.8 + `#4a8a1a` at 0.7 r. `ice`: white a 0.9 + `ice0` at 0.85 r. default (roar): cream a 0.8 + cream at 0.7 r a 0.45. All alpha x `(1 - k)` | yes (dust, roar, ice, poison colours present) |
| Slash arcs | `drawSlash` 929-945 | rings with `col === 'slash'`: `{ x, y, face, t, big, reach, flip }` | life 0.18 s; 3 arcs, radii 17/21/25 (big: 16/21/26, or `reach * (0.55 + 0.2j)` for the tail), sweep 1.9 rad (big 2.2), drawn progressively, white then cream, alpha `1 - k`; `flip` reverses direction | yes (`doSlash`) |
| Destination marker | `drawMarker`, `markerAt` 626-703 | `destRock(g)`, `g.look.marker`, `pathNearest`, `m.len` | see section 4.6 | styles 0, 1, 2, 4 yes; style 3 new (falls back to sparkles) |

### Characters

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Hero | `drawUnitBody` 974-1052 | `u.x, y, fx, moving, walk, hit, cls, role, swing, cast, glow, dance, burn, stun, root, state, inFire, fireOk, hp, maxhp, party.engaged, id` | 3 px wide body in `PAL[CLASS[cls].col]`, 2 tall (tank and king 3), 1 px head (`skin`, tank `steelHi`), ink feet alternating with `floor(walk) % 2`; faces `fx` when moving else toward the boss. Role gear: tank = 1x3 `steelHi` shield in front; melee = 2 px `steelHi` blade that drops on `swing > 0`; ranged hunter = 1x3 `tan` bow; mage/warlock = 1x4 `brown` staff with a tip px (`frost` / `shadow`, flashing white at 10 Hz while `cast > 0.3`); healer = `cream` hand px and a 3 px `heal` halo while `glow > 0`. 3x1 shadow `rgba(8,10,6,.4)` | yes (9 hero GLBs) |
| King | same, 1016-1025 | `role === 'king'` (class `king`, colour gold, castle level) | 3 tall, dark red cape `#8a1e18` behind, gold plate with dark side `#c8962a`, highlight `#fff2b0`, white glint when `floor(g.t * 2.3 + id) % 5 === 0`, 3-point gold crown with red stone `#e0403a` | new |
| Voidwalker | 989-997 | `cls === 'voidwalker'` | legless 3x3 blob `#2c2f7e`, top and eye-side `#4a50c0`, one `frost` eye, ragged hem alternating at 4 Hz, arm px on `swing` | yes |
| Imp | 998-1004 | `cls === 'imp'` | 1 px wide, 3 tall, `red` body, `orange` head, two ink horns, `fire0` tail, flame in hand (`fire3`/`fire2` at 10 Hz) while `cast > 0.3` | yes |
| Hunter's pet | 1005-1011 | `role === 'pet'` | 3x2 body in class colour (`brown`), `brown` head px, ink nose, two ink legs stepping at `floor(walk * 1.5) % 2` | yes |
| Hit flash | 978-982 | `u.hit > 0` | all colours white (unless charring) | yes (`tintView` flash + fx star) |
| Burning | 979-987 | `u.burn.t` | colours lerp toward `#1a1410` by `min(1, burn.t / 3.2) * 0.9`; 2 flame px over the head at 14 Hz | yes |
| Dance | 976 | `u.dance` | 1 px hop at `floor(dance * 7) % 2` | yes |
| AFK | 1038 | `u.state === 'afk'` | a `Z` drifting up-right, 3 steps at 2 Hz, cream a 0.7 | yes (hud.js) |
| In fire, immune | 1039 | `u.inFire && u.fireOk` | one `fire2` px over the head | yes |
| Stun stars | 1041-1045 | `u.stun > 0` | two gold px orbiting the head, radius 3, `a = g.t * 6 + id` | yes |
| Rooted | 1046 | `u.root > 0` | white, `ice1`, white px under the feet | yes |
| Hero health bar | 1047-1051 | `u.hp < u.maxhp && u.party.engaged` | 3x1 over the head, `hpBg`, fill `heal` above 40% else `red` | yes (hud.js) |
| Zapped x-ray | `zapped` 1220-1247, from `drawUnit` 970, `drawCritterNow` 1252 | `u.zapT > g.t`, `c.zapT > g.t` | flickers at 18 Hz between a white silhouette (a 0.85) and a black `#14100c` silhouette with a bone `#f4ecd2` skeleton: wide things get spine + ribs every 2 px + 2 leg bones + 2x2 skull at the `fx` end; tall things get skull, spine, arm bar, two feet | partial (heroes play `stunned`; no x-ray; critters: nothing) |
| Horse | `drawHorse` 1055-1081 | `hx, hy, face, walk` | top-down, rotated to `face`: body ellipse 3.6 x 1.9, neck to x = 5, head radius 1.25 at x = 5, mane strip and tail blob `PAL.mane`, 4 legs `horseD` in a 4-frame gait `floor(walk / 1.6) % 4`, body `PAL.horse`, ink outline; 7x1 shadow | yes |
| Rider mounted | `drawRider` 1086-1091 | `u.mounted`, `u.horse` | 2 px `tan` body, `hair` head, sword px `steel` flashing white 1 frame in 4 at 3 Hz | yes |
| Rider flung / stunned | 1092-1101 | `u.state` in `flung`, `stun` | lying flat: 3x1 `tan`, `hair` px; stunned adds two orbiting gold px | yes (`fall` clip) |
| Rider on foot | 1102-1107 | | 3x2 `tan`, `hair` head, `steelHi` sword px, ink feet | yes |
| Climber on the boss | `drawClimber` 1110-1122 | `u.walk`, `u.stab`, `u.grip` | 4x5 ink backing, `tan` body, wiggles 1 px with `floor(walk) % 2`; stabbing: white px + `sigil` px; else `steelHi` sword. Grip meter 12x1 gold on a 14x3 ink bar at boss `(x - 6, y - 22)` | yes (meter in hud.js) |
| Adds (core) | `drawAdd`, `ADD_ART` 1125-1170 | `g.adds[]: { kind, x, y, fx, hit, swing, moving, walk, z, r, hp, maxhp, charges, id }` | pixel maps facing right, flipped on `fx < 0`, white on `hit`; shadow width `2 * ceil(r) + 1`; `z` lifts it (leap). See the add table below | placeholder only (gnasher blob, spitter ball, one capsule for all the rest) |
| Add health bar | 1165-1169 | `a.hp < a.maxhp` | 5x1 gold on ink, at `y - 7` (necro `y - 10`) | yes (hud.js) |
| Necro charge pips | 1164 | `a.charges` | 2 px over the head, `heal` when ready else `#2e1a3c` | yes |
| Level adds | `LEVEL_ADD_ART` | farms `skel_cow`, `skel_pig` | level art | new |
| Critters | `drawCritterNow` 1250-1254, fallback `drawCritter` 337-341 | `g.critters[]` | level art; fallback 3x2 `brown` lump (white on `hitT`) with an ink eye px | new |
| Props | `PROP_ART` | `g.props[]: { kind, x, y, w, h, r, state: up/down/gone/carried, burning, seed, sortY }` | level art | new (clearing has none) |
| Hero corpse | `drawCorpse` 1256-1287 | `g.corpses[]: { x, y, t, cls, squish, charred, charAt, critter }` | 3x1 (pet 2x1) in class colour + head px (`skin`, pet `brown`), 1-2 blood px (2nd for the first 8 s). Squished: blood pool 7x2 (+ lip) at a 0.75, body scaled 1.45 x 0.6. Fades over `t` 30 -> 40 s. Alpha 0.85 | yes (death clip, squish, blood decal, char) |
| Critter corpse | same, 1268-1272 | `c.critter` | `CORPSE_ART[kind](ctx, c, h)`; fallback 3x1 `brown` + blood px; squish pool half-width 4 | new (`syncCorpses` skips `c.critter`) |
| Charred | `charredArt` 1205-1216 | `c.charred`, `c.charAt` | silhouette tinted `#1c1814` a 0.9, 20% grey ash flecks `#4a463e` / `#6a655a`, a few `fire1` embers blinking at 3 Hz for the first 6 s | partial (heroes: `char: 0.85` tint; no flecks or embers) |
| Ghost | `drawGhost` 1321-1328 | `g.ghosts[]: { x, y, t }` | 5 px blob `PAL.ghost` `#bfe8ff`, sways `sin(t * 4) * 1.2`, alpha `(1 - t / 3.5) * 0.7` | yes |

Add pixel maps (render.js:1125-1140). Stats from world.js `ADDS`.

| kind | Size (w x h) | Frames | Colours | Stats (hp, r) |
|---|---|---|---|---|
| `gnasher` | 6x5 | 2 (legs apart / together), hops 1 px on `swing` | fur from the boss's coat: `coatRamp(look)[3]` body, `[2]` belly (`gnasherCol`); eye `PAL.eye`; two horn px `PAL.horn`; ink outline | 160, 2.5 |
| `spitter` | 7x6 | idle; spitting (`swing > 0`): mouth row becomes 3 `fire3` px | red blob `#b8452a`, darker stripe `#7e2a18`, eye, mouth `#3a120a`; does not move (`spd 0`) | 140, 3 |
| `necro` | 8x7 | idle; casting: staff tip lights `heal` | robe `#4a2a5e`, shade `#2e1a3c`, green face glow `heal`, brown staff 5 px tall on the right, 2 feet | 220, 3 |
| `skeleton` | 3x4 | 2 walk | all `PAL.bone` `#e8e2cc` | 80, 2 |
| `skel_tank` | 5x5 | 2 walk | bone, `steelHi` helm px and 4 px shield column | 340, 2 |
| `skel_melee` | 5x4 | 2 walk + swing | bone, `steelHi` blade | 190, 2 |
| `skel_caster` | 5x4 | 2 walk + cast (tip white) | bone head, robe `#3a3f8e`, brown staff, `shadow` tip | 45, 2 |
| `skel_healer` | 5x4 | 2 walk + cast (light raised) | bone head, robe `#2f7a48`, `heal` light in hand | 60, 2 |
| `skel_rider` | 5x5 | 2 walk | bone, `tan` hat (3 px), `steelHi` knife; leaps (`a.z`) | 110, 2 |
| `skel_king` | 5x5 | 2 walk | gold crown with red stone `#e0403a`, gold plate (`#c8962a` shade), cape `#8a1e18`; white glint like the king | 60, 2 |

### The boss (`drawBoss`, 161-238)

| Visual | Lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Sprite | 163-200 | `b.face`, `b.moving`, `b.walk`, `b.act` | heading `round(face / TAU * 32) % 32`; walk frame `floor(walk / 2.2) % 4` when moving; mouth-open set when `act.kind` is `breath`, `roar`, `beam` or `summon`; drawn centred, 56x56 | yes (default look only) |
| Stomp wind-up hop | 169 | `act.kind === 'stomp' && !act.fired` | lifts up to 3 px over `abil.stomp.wind` | yes (clip) |
| Charge | 170-171 | `act.kind === 'charge'` | pulled back 2 px along `face` before firing; `act.z` lifts it in the leap back (shadow stays) | partial (`evade_run` clip, `a.z` lift) |
| Shake | 172 | `act.kind === 'shake'` | x jitter +-1 at 30 Hz, walk frames at 20 Hz | yes |
| Beam wind-up | 173, 204 | `act.kind === 'beam'` | x jitter 0/1 at 24 Hz; `PAL.beam` tint, alpha up to 0.6 pulsing `sin(g.t * 40)`, 0.35 while firing | yes (glow tint) |
| Summon | 205 | `act.kind === 'summon'` | `PAL.shadow` tint a 0.3 | yes |
| Pinned | 175 | `b.pinned > 0` | x jitter -1/0/1 at 14 Hz, walk frames at 9 Hz | partial (jitter only) |
| Stunned | 176 | `b.stunT > 0` | x jitter +-1 at 6 Hz | yes |
| Airborne | 177, 188 | `b.z > 0` | lifted by `z`; shadow alpha `max(0.1, 0.4 - z / 200)` | yes |
| Shadow | 188-190 | | 28x22 ink ellipse (radii 13 x 10), alpha 0.4, at `(x - 14, y - 9)` | yes (real shadow) |
| Sucked into a crater | 179-186 | `b.scale < 0.999`, `g.scene.kind` | sprite scaled by `scale`, spinning through headings at 12 per second, tinted `#2a4aff` (cow) or `#b04aff` (mino) at alpha `0.5 * (1 - scale)`; hidden at `scale <= 0.02`; no shadow | partial (scale only; no spin or tint) |
| Zoomies afterimage | 193-197 | `b.haste > 0 && b.moving` | gold silhouette 6 px behind, alpha 0.18 | partial (gold glow dots) |
| Evade flicker | 199 | `b.evade` | alpha 0.55 / 0.85 at 12 Hz | yes |
| Dead | 202 | `b.dead`, `b.deadT` | `rock0` `#2f302c` tint, alpha `min(0.6, deadT * 0.4)` | yes |
| Hit flash | 203 | `b.flash > 0` | white tint a 0.55 | yes |
| Taunt tether | 208-212 | `b.taunt.u` | red dotted line (2 of every 3 px, crawling at 20 Hz) from boss to the tank | yes |
| Arrows in the hide | `drawStuck` 1396-1403 | `b.arrows[]: { lx, ly, a, t, life }` | 4 px shaft `#6e4a2a` with fletching px `#e8e0cc`, at boss-local `(lx, ly)`, pointing back the way it came; fades over its last 0.5 s | new |
| Ballista pin | `drawPin` 1405-1411 | `b.pin: { lx, ly, a }` | thick shaft: 3x3 `#14100c` outline, wood `#7a5232` / `#9a6a40`, pale head end `#d8d0b8` / white for `i > 6`; two halves: 6 px under the body, 9 px rising over it | new |
| Weak-spot sigil | 217-228 | `sigilGlow(g)`, rider `climb` | 1 px `PAL.sigil` `#6ff3e8` 4 px behind centre; a plus-shaped pulse; with a climber it blinks at 8 Hz, alpha 0.9 | yes |
| Ward bubble | 230-237, `wardSprite` 951-967 | `b.ward`, `b.maxhp`, `b.wardHit` | radius `WARD_R = 18` round `(x, y - 1)`: fill `rgba(91,140,255)` a `0.1 + 0.22 (d/R)^3`, bright rim `rgb(159,216,255)` a 0.8, highlight arc top-left `rgb(235,246,255)`; halo +-4 px a up to 0.5. Brightness `k = min(1, ward / (maxhp * 0.1))`, beat `0.85 + 0.15 sin(3 g.t)`; white flash on `wardHit` | new |
| Rubble in the mouth | `drawCarried` 241-249, `snoutTip` 1377-1392 | `b.carry` (a prop with `state === 'carried'`) | the prop's own art drawn at the snout tip (the sprite pixel furthest along the heading, minus 1.5 px), over everything | new |

### Projectiles, beams, particles

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Lightning beam | `drawBeam` 580-623 | `b.act` (`beam`, fired), `beamEnd(g) { len }`, `abil.beam { width, wind, dur, side }` | from 10 px ahead to `len`: white core (`|k| < 1.2`), `PAL.beam` sheath to 0.6 width, `PAL.blue` edge a 0.35; whole beam wobbles `sin(l * 0.3 + frame) * 0.6` at 30 Hz. With `side`: checkered columns from `width` to `3 * width` each side (`blue` a 0.34, outer 1.5 px `beam` a 0.5, 2.5% `spark` px). 4 forks of 10 px `PAL.spark` re-rolled at 30 Hz. Fades over the last 0.25 s | partial (one additive cylinder, radius `0.8 * width`) |
| Hero bolt | `drawBolt` 1330-1338 | `g.bolts[]: { x, y, vx, vy, kind }` | 1 px in `PAL[kind]` (`frost`, `shadow`, `arrow`, `fireball`) + a 60% trailing px; arrow adds a `tan` tail px; `spit` = 3x3 `#2e5a10` blob with `#9ae03a` centre | yes |
| Wall arrows, ballista bolts | `drawShot`, `shaft` 1414-1429 | `g.shots[]: { x, y, z, vx, vy, vz, kind: arrow/bolt }` | arrow 4 px (head `#c8ccd4`, shaft `#8a5a36`, fletch `#e8e0cc`); bolt 11 px with a 3 px black outline (head 2 px `#aeb4c0`, shaft `#7a5232`, fletch from px 8). Drawn at height `z`, pitched by `vz`; ground shadow 3 px (bolt 6) a 0.3 | new |
| Landed arrows / bolts | `drawLanded` 1432-1449 | `g.stuck[]: { x, y, a, pitch, kind, flat, spin, t, life }` | stuck at its entry pitch, arrow 1 px buried, bolt 4 px, with a short shadow; `flat` arrows lie on the ground at `a + spin`; bolt has a 3 px dirt mark `#3a2a1a`; fades over its last second | new |
| Warlock drain | `drawDrain` 1451-1462 | `g.drains[]: { u, t, life, seed }` | wavering line from `(u.x, u.y - 3)` to `(b.x, b.y - 2)`, amplitude 1.2 px, `#8a3ad0` with every 4th px `#e0a0ff` crawling at 40 Hz, `#4a1a7a` under-glow; fade in over 20%, out over last 30% | yes |
| Fireball | `drawBall`, `ballSprite` 763-795 | `g.balls[]: { x, y, t, seed }`, `BALL { r: 3, life: 4 }` | 7x7 ball, 4 frames at 14 Hz: white/`fire3` core, `fire2`, `fire1`, rind `fire0` / `#4a0e08`; no shadow; fade in 0.08 s, out over last 0.5 s | partial (two glow points) |
| Fireball light | `drawBallLight`, `ballGlow` 775-806 | same | additive warm light radius 15 (squashed 1.25 in y), 3 dithered steps `rgba(255,170,70,.32)` / `(255,120,30,.2)` / `(.1)`, flicker 0.8-1.0 at 12 Hz | new |
| Steam | `drawSteam` 809-822 | `g.steam[]: { x, y, t, life, seed }` | 6 white billows (smoke sprites washed `#f4f9fb`) spreading and rising 10 px over life; alpha rises over 12% then falls, peak 0.85 | new |
| Smoke | `drawSmoke`, `smokeSprite` 705-759; smoke.js | `g.smoke.clouds[]: { x, y, r, m, vx, vy, age, v }` | see section 7 | new (fx3d has its own decorative smoke, not driven by `g.smoke`) |
| Particles | `drawPart` 1340-1347 | `g.parts[]: { x, y, t, life, kind }` (not `horse`) | 1 px: `PAL[kind]` or a raw colour; `flame` goes `fire3` -> `fire2` -> `fire1` at 30% / 60% of life; `heal` and `dust` fade out | yes (`doParts`) |
| Loot | `drawLoot` 1291-1319 | `g.loot[]: { x, y, z, kind, rot, seed }` | coin: 1-2 px gold, edge-on `#b8902a` while spinning, glint `#fff8d0` now and then; gear sprites sword 5x5, axe 4x5, helm 5x4, shield 5x5, chest 5x4, staff 3x5, boots 4x3 (`LOOT_COL` m `#c9ccd4`, d `#6d7280`, g `#ffd75a`, w `#8a5a32`, l `#6b4528`, r `#b8332a`); shadow while `z > 0.5` | yes |
| Cutscene | `drawScene` 1468-1516 | `g.scene: { kind: cow/mino, t, x, y }`, `SCENE` (cow: suck 3.6, end 6.2; mino: suck 3.4, end 6) | Pit: opens over `t` 2.2 -> 3.4 (cow) or 1.8 -> 3.2 (mino) to radius `4 + 14 * open` (squashed 1.7 in y), 4-colour swirl (cow `#0a1040 #1a2a9a #3a5aff #a8c0ff`, mino `#200a30 #5a1a8a #b04aff #f0c0ff`) rotating 1.5 (mino 3) rad/s, glowing ball at the centre + pulsing ring. Cow: rises 22 px over 1.4 s, shivers 1.4 -> 2.1 at 30 Hz, splits in two halves drifting 14 px apart over 1.6 s and fading, 6 streams of blue energy pouring down, a 20x6 glow on the ground. Mino: sinks (height to 20%) and fades to a `#b04aff` tint over 2.2 s | new |

### Text over the world

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Floating text | 147-150 | `g.texts[]: { s, x, y, col, t, life }` | rises 10 px, fades after 70% | yes (hud.js `drawWorldText`) |
| Bark | `drawBark`, `bubble` 1349-1362 | `g.barks[]: { s, x, y, t, life, u }` | ink box a 0.82 with cream text, 14 px above; in 0.1 s, out 0.3 s; clamped to the screen | yes |
| Boss thought | `drawThought` 1364-1371 | `g.thought: { s, t }` | cream box with ink text 32 px above the boss, tail px; in 0.2 s, holds to 2.1, out by 2.4 | yes |

### Screen overlays

| Visual | Function, lines | Reads | Look / timing | 3D |
|---|---|---|---|---|
| Blood fringe | `drawBlood` 1522-1540 | `b.hp < 0.25 * b.maxhp` | ragged border, thickness `10 + 14k` px (`k` = how far under a quarter), `#5a0606` / `#a00c12` / 10% `#e01c22`, pulsing at `4 + 4k` rad/s | yes (copied) |
| Crosshair | `drawCursor` 1642-1649 | `view.mx, my`, `b.act` | 4 arms of 2 px (gap 1), cream, gold while acting, 1 px ink drop shadow | yes (copied; plus a ground glow ring) |

---

## 4. The boss sprite system (art.js)

### 4.1 Mechanics

- `BOSS_DIRS = 32`, `BOSS_SIZE = 56` (art.js:311). One sprite = one heading x one walk frame (0..3) x mouth (0/1).
- `makeBossSprites(look)` (339-353): fills defaults `{ head: 0, horns: 0, neck: 0, back: 0, tail: 0, limbs: 0, legs: 0 }`,
  sets `L.F` (coat ramp: `COW_WHITE` if `look.cow`, else `furRamp(look.fur)`) and `L.S` (spot ramp: `furRamp(look.fur)`
  if a fur colour is picked, else `COW_DARK`). Returns `{ key, get(dir, idx) }` with `idx = mouth * 4 + frame`, built
  lazily by `buildSprite`.
- `bossKey(l)` (358): `[head, horns, neck, back, tail, limbs, legs].join('.') + (fur || '') + (cow ? 'cow' : '')`.
  Marker is not part of it.
- `buildSprite` (317-336): for each of the 56x56 pixels, rotate back into boss space (`lx` toward the head, `ly` to its
  right; origin = `b.x, b.y`) and ask `material(lx, ly, frame, mouth, L)` what is there. Pixels on the silhouette edge
  are `PAL.ink`, except hard parts which get their own darker outline from `BONE` (horn `#a8977a`, talon `#a88a3a`,
  plate `#5f8496`, grey beak `#5c615d` / `#3b3f3c`, yellow beak `#a8701a` / `#8a5512`, cow horn `#9c8f6c` / `#7d7052`,
  muzzle `#9c4f5c`).
- It is a TOP-DOWN drawing: every part is symmetric about the spine (`ay = |ly|`), except the tail wag and the creep.
  A 3D modeller must invent the heights; only plan-view sizes below are canon.
- `shade` (402-463): light from the upper left of the SCREEN (`light = (-sx * 0.55 - sy * 0.8) / 14`), so shading does
  not turn with the boss. Fur picks 1 of 5 ramp steps by `light` (thresholds 0.5, -0.05, -0.55), jittered by a hash
  (10% one step darker, 4% lighter). Unless cow: a dark stripe down the spine from `lx` -12 to 3, 3 px wide, wavy.
- `material()` test order (first hit wins, so this is also the layering, top first): eyes, horns, mouth/snout/beak,
  head, neck, back ornaments, body fur, bat wings, tail, limbs.

Canon plan-view body (all looks): body ellipse centred `lx = -2`, half-length `12.6`, half-width `10.2`, ragged edge
(+-1.2 px, 7 lobes per radian). Head disc centre `lx = 9`, radius `5.7`. So the default boss spans about `lx` -23.5
(tail tuft) to +16.5 (snout), 20 px wide in the body, 37 px across the horn tips. World collision radius is 10.

### 4.2 Fur colour and cow skin

- `furRamp(hex)` (382-386): no colour -> natural brown `[#2a1912, #46291b, #633b25, #835233, #a06a43]` (`fur0..fur4`).
  With a colour: converted to HSL; the picked colour is the middle step; lightness steps `[-0.15, -0.078, 0, +0.09,
  +0.178]` clamped 0.04..0.96; hue shifts 4 deg per step (darker = +, lighter = -); saturation x `1 + (2 - i) * 0.06`.
- `coatRamp(look)` (356): `look.cow ? COW_WHITE : furRamp(look.fur)`. Used by render.js for the gnashers' fur and by
  render3d.js for the boss tint (it uses only step `[4]`).
- Cow Skin (360-377): coat ramp `COW_WHITE = [#9d988c, #c4bfb2, #e2ddd0, #f2eee4, #fbf9f3]`. Spots in boss space (they
  turn with the body): a 7 px grid (`COW_CELL`); each cell has a 70% chance of one blob, centre jittered inside the
  cell, radius 1.9-3.8, squashed 1.1 in y, wobbly edge. Spot colour ramp `L.S` = the picked fur colour's ramp, or
  near-black `COW_DARK = [#0d0a08, #1a1310, #271c16, #36281f, #46352a]` when no fur is picked. Spots show on the
  materials in `COAT`: `fur, head, neckFur, tail, leg, mane, tailSeg, tailTip`. With cow there is no spine stripe, and
  the nostril uses `L.S[0]`.
- Parts that take the coat colour: body, head, long neck, mane (darker 3 steps), legs (`F[2]` lit / `F[1]`), tail
  (`F[2]` / `F[1]`), croc snout (`F[3]` / `F[2]`), default snout highlight `F[4]`, nostril `F[0]`. Everything else has
  fixed colours.
- Unlock gating (world.js:74-77): Booper, Short Horns, Switch and Cow Skin only after the Minotaur is beaten.

### 4.3 Part options

Coordinates are boss-local px: `X = lx - hx` where `hx = 4` if Long neck (the whole head, horns, eyes and mouth shift
forward 4 px), else 0. `ay = |ly|` (mirrored both sides). Colours are lit / shaded.

**head** (`LOOKS.head`, world.js:79)

| # | Name | Shape | Colours |
|---|---|---|---|
| 0 | Snout | head disc r 5.7 at X 9. Snout disc r 2.9 at X 13.6 (tip at X 16.5). Two nostrils r 0.65 at (15.1, +-1.1). Two eyes r 1.05 at (10.6, +-2.7). Mouth open: a red slot X 13.2-17, half-width 1.6 | snout `#8d5f42` (`F[4]` where lit), nostril `F[0]`, eyes `#ffd23f`, mouth `#c0392b` |
| 1 | Cyclops | head disc r 6.2 (bigger). One eye on the centre line at X 11.2: white r 2.1, pupil r 0.9. Snout, nostrils and mouth as Snout | eye white `#f2efe2`, pupil `#14100c` |
| 2 | Croc snout | long tapering snout from X 10.5 to 20.5, half-width 2.8 at the base to 1.7 at the tip; teeth along both edges on every other px (outer 0.9 px); eyes r 1.05 at (9.4, +-3.1), further back and wider; mouth open: red strip X > 12, half-width 1 | snout in the coat `F[3]` / `F[2]`, teeth `#e6d9b8` (outline `#a8977a`) |
| 3 | Turtle beak | squat hooked beak from X 12.4, length 7.4 (tip X 19.8), half-width `4.3 * (1 - t)^0.55` (x 0.8 when open); its gape runs back along the cheeks. Round eyes with whites r 1.35, pupils r 0.75 at (9.7, +-3.9). Open: the two halves part in a V (gap `0.3 + 2.2 t^1.2`) round a red mouth for the first 60% | beak grey `#a9aea8` / `#868c86`, ridge `#bcc1ba`, tip (last 30%) `#5e635f` |
| 4 | Bird beak | long pointed beak from X 12.4, length 10.8 (tip X 23.2), half-width `3.1 * (1 - t)^0.9`; open: two thin halves (`1.9 - 1.2 t`) in a V. Eyes as turtle at (9.9, +-3.6) | yellow `#f5c531` / `#dfa522`, ridge `#ffe67e`, tip (last 16%) `#d98a1c` |
| 5 | Booper | big round cartoon cow muzzle: ellipse centre X 15.4, half-length 4.2, half-width 4.8 (wider than long, tip X 19.6); two dark nostrils r ~1.2 at (17, +-2); eyes as Snout; open: a red mouth showing past the front, X 17.6-20.6 | muzzle pink `#f6c9cc` / `#e9aab2`, highlight `#fde2e2` at its back centre, nostrils `#3a1a22` |

**horns** (`LOOKS.horns`)

| # | Name | Shape | Colours |
|---|---|---|---|
| 0 | Bull horns | each side a polyline `(7.5, 3.8) -> (9.5, 6.8) -> (12.5, 8.8) -> (16, 9.2) -> (18.4, 7.6)`: out from the side of the head, sweeping forward, tips curling back in. Thickness 1.9 at the base tapering to 0.8 at the tip. Tip to tip 18.4 px across at the widest (ay 9.2), reaching X 18.4 (past the snout) | `#e6d9b8`, last segment `#a8977a` |
| 1 | Ram curls | a ring (annulus) each side centred (7, +-6.8), inner r 1.3, outer r 3.4: a tight curl beside the head | outer band `#e6d9b8`, inner band (r < 2.2) `#a8977a` |
| 2 | Antlers | each side: main beam `(7, 3.5) -> (4.5, 8.5) -> (1.5, 12.5)` sweeping out and BACK; tines `(4.5, 8.5) -> (7.5, 11.5)`, `(2.6, 11) -> (3.6, 14.5)`, and a brow tine `(6.2, 5.5) -> (9.5, 7.2)`. All 1.6 px thick. Span 29 px | `#e6d9b8` |
| 3 | No horns | nothing | |
| 4 | Short Horns | each side one stubby cone from (8.2, 4.4) to (9.8, 9.4): straight out sideways and a little forward, thickness 1.9 -> 1.15, 5 px long | cream `#f6efd6` / `#e4d8b4`, last quarter `#cbbd94` |

**neck** (`LOOKS.neck`)

| # | Name | Shape | Colours |
|---|---|---|---|
| 0 | Bare | nothing | |
| 1 | Lion mane | a ragged disc centred `lx = 5`, radius 8.4 +- 1.1 (6 lobes per radian), under the head, over the shoulders | coat ramp, 1-2 steps darker than the body (`F[0..2]`), 30% of px a step darker |
| 2 | Spiked collar | a leather band across the neck at `lx = 4.5`, 2.8 px wide, spanning `ay < 10.2`; a spike at each end pointing outward (ay 10.2 -> 12.2); 2 spikes per side at `ay = 3` and `7` pointing forward, 2 px long, base 2.6 wide | leather `#3a2618`, spikes `#e6d9b8` |
| 3 | Long neck | a neck strip `lx` 2-10, half-width 3.4, and the whole head moved 4 px forward | coat (`neckFur`, shaded as the head) |
| 4 | Frill | a half-ring behind the head, centred `lx = 6.5`, inner r 5, outer r 10.8, only where `0 < lx < 8.5` (it fans out sideways and back, like a frilled lizard), in alternating radial stripes (5 per radian) | `#d8673f` / `#c0533a`, dark stripes `#7e2a18` |

**back** (`LOOKS.back`)

| # | Name | Shape | Colours |
|---|---|---|---|
| 0 | Shag | nothing extra; the body fur with its dark spine stripe | coat |
| 1 | Dorsal plates | 5 diamond plates along the spine at `lx = -11, -7.5, -4, -0.5, 3`; diamond half-size `2.7 - |lx + 4| * 0.07` (biggest in the middle), slightly narrower across | steel blue `#8fb3c4`, centre `#c7e3ee`, outline `#5f8496` |
| 2 | Shell | an ellipse over the whole back, centre `lx = -3`, half-length 10.5, half-width 8.6, with a brick-offset grid of scutes about 3.8 x 3.3 px, dark seams and a dark rim (outer 20%). It does NOT stretch when a legless body creeps | scutes `#77843f` / `#5f6b34`, seams and rim `#36401c` |
| 3 | Mushrooms | 5 round caps on the back at `(lx, ly, r)`: `(-7, -3, 2.2)`, `(-2, 3.6, 1.9)`, `(-9.5, 4, 1.6)`, `(1, -4, 1.5)`, `(-4, 0, 1.7)` (not mirrored); 28% of cap px are white dots; plus moss flecks on 16% of the body | caps red `#d0432f` / `#a82c20`, dots `#f2efe2`, moss `#4f6a32` |
| 4 | Bat wings | each side a wing hinged at the shoulder `(0, +-4.5)`, fanning from straight out sideways (angle 1.5 rad) to straight back (3.15 rad), radius up to 14 with a scalloped trailing edge (3 scallops, 3 px deep), 4 finger bones at 0 / 34 / 67 / 100% of the fan. Drawn under the body. Tips reach `ay` 18.5 and `lx` -14 | membrane `#5a3d68` / `#432c50`, bones `#2a1a33` |

**tail** (`LOOKS.tail`). All start at the rump `(-13, 0)`. `wag = [0, 1, 0, -1][frame] * 1.2` px sideways.

| # | Name | Shape | Colours |
|---|---|---|---|
| 0 | Tuft | a 2.3 px thick stalk from (-13, 0) to (-19, 1.5), ending in a ball r 3 at (-20.5, 2) | coat `F[2]` / `F[1]` |
| 1 | Club | a thin stalk (1.6) to (-18, 0), then a ball r 3.2 at (-20.4, 0) with 6 spikes round it (from r 3 to 4.6, 1.2 thick) | ball `#a8977a` / `#7e6f56`, spikes `#e6d9b8`, stalk coat |
| 2 | Stinger | a scorpion tail curling round to one side: `(-13, 0) -> (-16.5, 0.5) -> (-19.5, 2.5) -> (-21, 6) -> (-19.5, 9.5)`, thickness 2.3 tapering to 1.4, in 8 alternating segments; a red sting r 1.4 at (-18, 11) | segments alternate `F[2]/F[1]` and `F[1]`; sting `#d8473a` |
| 3 | Whip | long and thin: `(-13, 0) -> (-17, -1.5) -> (-21, 1) -> (-23.5, 2.5)`, thickness 1.3 -> 0.8, wagging more toward the tip (x 1.6, x 2) | coat, last 15% `F[0]` |
| 4 | Fox brush | a fat ellipse centre (-18.5, 0), half-length 6, half-width 3.8 (reaches -24.5) | coat, tip (`lx < -22.2`) white `#f2efe2` |
| 5 | Switch | a thin cow tail (1.45 thick) `(-13, 0) -> (-16.5, 0.4) -> (-19.5, 1.3) -> (-22, 2.2)`, ending in a shaggy ragged tuft about 3.5 x 2.6 at (-24.2, 2.6) | tail coat; tuft in the spot ramp `L.S[2]/[1]`, 35% `L.S[0]` |

**limbs** x **legs** (`LOOKS.limbs`, `LOOKS.legs`; `GAITS`, art.js:110-115). Legs come in pairs at positions `at` along
the flank, feet at `ay = y`, scaled by `size`. Walk: feet shift `[0, 2.2, 0, -2.2][frame] * swing` px fore-aft;
neighbours along a flank and the two of a pair move opposite ways.

| legs # | Name | `at` (lx of each pair) | `y` | `size` | `swing` | Notes |
|---|---|---|---|---|---|---|
| 0 | Four legs | 5, -8 | 10.2 | 1 | 1 | |
| 1 | Six legs | 7.5, -1.25, -10 | 10.8 | 0.86 | 0.72 | `fan 0.15`: a 1.9 px strut ties each foot back to the flank at `(fx * 0.85, +-5)` |
| 2 | Eight legs | 8.5, 2.6, -3.3, -9.2 | 11.2 | 0.72 | 0.45 | `fan 0.2`, same struts |
| 3 | None | (none) | | | 0 | no limbs at all whatever `limbs` says; the body creeps like a slug (`creep`, 123-132): over the 4 walk frames the front of the middle section (rest length 11, centred `lx = -2`) reaches forward 2.6 px while the back holds, then the back draws up 2.6; the middle thins when stretched and fattens when bunched (width x `sqrt(length ratio)`); head and tail ride along unchanged; a Shell does not deform |

| limbs # | Name | Shape per foot | Colours |
|---|---|---|---|
| 0 | Claws | a round paw r `3.1 * size` with one claw dot r 1.15 at its front-outer corner (+2.6, +1.4 outward) | paw coat `F[2]` / `F[1]`, claw `#e6d9b8` |
| 1 | Hooves | the same paw with a hoof disc r 1.7 at (+1.6, +1.1 outward) | hoof `#2a2420` |
| 2 | Talons | a smaller paw r 2.6 with 3 thin toes (1.2 thick) from its front-outer corner: forward 4, forward-out (3.6, 2.2), out (0.8, 3.6); with eight legs only 2 toes: (4.4, -0.2), (1.4, 4) | toes `#e8c86a`, outline `#a88a3a` |
| 3 | Tentacles | no paw: each limb is a tentacle running straight out sideways from `ay` 6.5 to 15.5, 2 px thick at the root tapering to 0.8, wriggling in a sine (amplitude 2.4 x `wriggle` 1 / 0.85 / 0.65) that advances each frame; with many legs they fan apart | purple `#93619f` / `#7a4a8a`, 20% dark spots `#4e2c5a` |

Any head takes any horns; any limb style comes in any leg count. Combinations: 6 x 5 x 5 x 5 x 6 x 4 x 4 = 72,000
looks, plus fur colour and cow skin.

### 4.4 What reads the look besides the sprite

- `g.look.marker` (render.js:627), the 5 markers below.
- Gnashers wear the boss's coat (`gnasherCol`, render.js:1144).
- `snoutTip` finds the mouth from the drawn sprite, so carried rubble sits at the tip of whichever head is worn (a bird
  beak is 6.7 px longer than a snout). World.js has its own `mouthAt(b)` for where fire starts; in 3D use a `mouth`
  empty per head.

### 4.5 `bossPreview`

`bossPreview(look, dir, frame)` returns the cached 56x56 sprite. appearance.js draws it turning (its own `dir`) and
walking (`floor(now / 300) % 4`); debug.js stamps it centred on a point. A 3D port needs a small offscreen render of
the assembled boss (or a second scene/camera) to replace it; nothing in the-endgame-is-3d does this yet.

### 4.6 The five markers (`markerAt`, render.js:635-703)

`over = false` is drawn under the actors, `over = true` above them. `(x, y)` = the destination rock.

| # | Name | Under | Over | 3D |
|---|---|---|---|---|
| 0 | Sparkles | nothing | 6 four-point sparkles circling the rock: orbit radius `9 + sin(2t + i) * 2`, squashed 0.6, centred 3 px above, angular speed 0.8 rad/s; each twinkles at `sin(6t + 1.7i)`: gold px, white when bright, growing a plus and then 2 px arms; a gold ring radius 7, alpha `0.35 + 0.25 sin(3t)` | yes |
| 1 | Black hole | a dithered ink shadow ellipse 22 x 18 at alpha 0.3, 13 px above the rock | 28 px orbiting at radii 5.5 / 6.9 / 8.3 (squashed 0.45), speeds 2.4 / 2.0 / 1.6 rad/s, white / orange `#e8892e` / purple `#a463e0`; a black disc r ~3.2; a purple ring r 4 alpha 0.6 | yes |
| 2 | TomTom arrow | nothing | a 7x4 downward arrow (white outline, fill `#3a7bff`) with an ink bar over it, bobbing `sin(4t) * 1.5` at 16 px above; label above it in `#9fc4ff`: `ARRIVE` when under 20 px of path is left, else `<n> M` (path distance from `pathNearest`) | yes (label via `view3d.markerLabel`) |
| 3 | Victim on a cross | nothing | a wooden cross 15 px tall, 9 wide, `PAL.horse` `#5a3d29` with ink outline, top 22 px above the rock; a figure: `skin` head lolling +-0.6 px at 1.5 rad/s, white rags 3x4, `skin` hands at the ends of the bar, a `skin` foot px; every 12 s it says `HELP` (cream, alpha 0.85) for 1.6 s | new (3D draws sparkles instead) |
| 4 | Disco ball | 14 coloured 2x1 light spots (pink, blue, gold, green, purple) sweeping round the rock at radii 6-18 (squashed 0.6), 1.3 rad/s, alpha 0.7 | a ball r ~2.2 hanging 18 px up on a 6 px string (`rock2`), facets `rock3` / `rock2` with white facets cycling at 8 Hz | yes as glow dots; a modelled ball would be new |

`markerPreview(style, t)`: a 56x56 canvas with rock A at (28, 40) wearing the marker (label `42 M`).

---

## 5. The HUD (`drawHud`, render.js:1546-1640)

All text is the 3x5 font (4 px advance, `drawText`, art.js:44), upper-cased, with a 1 px ink drop shadow unless
`shadow: false`. Screen px, origin top-left.

| Element | Position | Content and rules |
|---|---|---|
| Backing boxes | (0, 0) 136x36; top-right `max(108, textWidth(b.name) + 8)` x 24 | ink at alpha 0.28 |
| Score | (4, 3), scale 2 | `fmt(g.score)` with thousands commas, cream |
| Multiplier | (4, 15) | `AIMLESS X1.00` in patrol mode, `VENGEANCE X1.00` otherwise; cream, yellow at `mult >= 2`, gold at `>= 4` |
| Level line | (4, 22) | `LV <m.label or m.n>  <goal>`; `rock3`, red when `g.dir.final`. Goal, first match: `g.won` -> `L.hudWon(g)` or `YOU WIN`; `g.clear` -> `LEVEL CLEARED`; `L.hud(g)` if the level has one (timed levels: timers and objectives); `g.dir.final` -> `BEAT THE 40-MAN`; patrol -> `LAP n/RAID_LAPS TO THE RAID` then `LAP n/FINAL_LAPS TO THE BIG ONE`; chaos -> `CHAOS nn%  RAID AT 50` / `BIG ONE AT 100`. If wider than 136 the backing is extended at (136, 21) |
| Chaos meter | x = `8 + textWidth('HOARD ' + points)`, y 30, 42x4 | chaos mode only: ink frame, 40x2 fill orange (red at 100%), a cream tick at the middle (the 25-man at 50%) |
| Hoard | (4, 29) | `HOARD <points>`, gold, alpha 0.85 |
| Boss name | right-aligned at (316, 3) | `b.name`, cream |
| Health bar | x 216-316, y 10, 100x5 in a 102x7 ink frame | background `hpBg`; fill two-tone (top 3 rows lighter): green `#2a7a2e` / `#5ccf4a` above 60%, yellow `#9a7a16` / `#f0d040` above 30%, red `#8a1a14` / `#e8402a`; blue `#2a5a9a` / `#6ab0ff` while `b.ward > 0`; a white 1 px leading edge while `b.flash > 0`; ink notches every 10 px on the bottom row |
| Ward | over the right end of the bar, 2 rows | `frost`, width `max(1, round(100 * ward / maxhp))`; and `WARD <n>` at (216, 17) |
| Health numbers | right-aligned at (316, 17) | `ceil(hp) / maxhp`, `rock3` |
| Status | (4, 170) | `DEFEATED` red; `EVADING...` cream blinking at 3 Hz; non-patrol: `WRECK IT` orange, or `VENGEANCE FADING` red blinking when `g.vengeT > 4 && g.mult > 1`; patrol: `ON PATROL` `tuftHi` when `g.onPatrol`, else `OFF THE PATH` / `AIMLESSNESS FADING` (when `g.offLane > 3`) red blinking |
| Clock | right-aligned at (316, 170) | `m:ss` of `g.t`, `rock3` |
| Muted | right-aligned at (316, 163) | `MUTED`, `rock2`, when `view.muted` |
| Ability bar | 6 boxes of 14x14, gap 3, centred, x0 = 110, y 160 | slots 0-4 = `g.slots[0..4]` (a slot holding `'roar'` shows as empty), slot 5 = `spaceKey(g)` (Roar, or Shake while somebody is in the fur). Box: ink alpha 0.8; frame gold while that ability is the current `b.act`, `rock3` when ready, `rock1` on cooldown; 8x8 icon from `ICONS[k]` at (+3, +3), cream (gold when active), `rock2` on cooldown; cooldown shade from the top, height `ceil(12 * cd / abil[k].cd)`, ink alpha 0.6, and the seconds left (`ceil(cd)`) while `cd > 1`; key label under the box from `SLOT_KEYS[i]` / `KEY_HINT.space`. Empty slot: `rock1` frame, `ICONS.empty` (a dash), dim key label |
| Zoomies | right-aligned at (106, 163) | `ZOOMIES`, gold, while `b.haste > 0` |
| Climb prompt | centred at (160, 151) | `HE IS IN YOUR FUR! SHAKE! [<KEY_HINT.shake>]`, gold, blinking 1 / 0.55; else `TAUNTED` red while `b.taunt` |
| Banner | centred at (160, 34) scale 2, sub-line at (160, 47) | `g.banner { s, sub, t, dur }`: fade in 0.2 s, out over the last 0.5 s; cream, sub in `rock4` |

Icons defined (art.js:65-80): `swipe, stomp, breath, roar, shake, tail, charge, summon, beam, ice, haste, fur, lock,
empty`.

Not in `drawHud` (they live in main.js / menu.js as DOM or separate canvas work): the Hoard store and its prompts,
pause menu, game-over, level intro cards, the ending's letterbox. There is no separate timer widget: timed levels put
their timers in the level line through `L.hud(g)`.

### Compared with the-endgame-is-3d/js/hud.js

The copy has every element of `drawHud`: score, multiplier, level line (including `L.hud` / `L.hudWon`, chaos text),
Chaos meter, Hoard, name, health bar with ward colours and the `WARD` text, status line with the chaos-mode strings,
clock, `MUTED`, the 6-slot ability bar with cooldowns, `ZOOMIES`, climb prompt / `TAUNTED`, banner. `drawBlood` and
`drawCursor` are exact copies. Deliberate differences: a 1 px ink outline instead of the drop shadow; snug "pills"
instead of the two big backing boxes; extra backings under status, clock, key labels, prompt and banner.

What it lacks or gets wrong for the later levels:

1. `WARD <n>` (hud.js:121) has no pill behind it, and the Chaos meter (hud.js:93-96) has only its own ink frame. Both
   have never been seen over a 3D scene (Level 1 has neither chaos mode nor bone priests): check them on a chaos level
   and with a ward up.
2. `drawWorldText` clamps bubbles to the 320x180 overlay, which is right, but it projects with fixed heights `HEAD =
   { boss: 19, unit: 9.5, pet: 5.5, rider: 12.5 }`. Nothing for the king (3 tall), adds' texts, critters, or a boss
   with a long neck / antlers / wings, or a boss in the air (`b.z`).
3. Add health bars use one height (6) for every kind; 2D uses `y - 7`, necro `y - 10`. Level adds (`skel_cow`,
   `skel_pig`) may need more.
4. Rock labels are drawn only for patrol maps (correct), but nothing draws the text that later levels paint INTO the
   ground or props through `h.drawText` in their art (signs, labels on wall sections, the `LABEL[p.kind]` names). Those
   are level art, to be listed by the level surveys, and need a projected-text path like the rock labels.
5. No crosshair conversion issue today, but note `view.mx, my` in 2D are screen px; main3d passes world px to
   `R.render` and separately projects for `drawCursor`.
6. The ending overlay (hearts, letterbox, caption), the title card and the store's demo reel are composited onto
   `buf` by main.js; the 3D main has its own title and no ending or store.
7. No `view.bare` path: 2D callers rely on `bare` to get a frame with no HUD and no blood fringe.

---

## 6. `drawThing` (render.js:1652-1658)

```
drawThing = {
  unit(ctx, u, g),            // drawUnit: body, plus zap x-ray and ice block
  rider(ctx, u, g),           // drawRider: mounted (with his horse), flung, or on foot
  add(ctx, a, g),             // drawAdd: core or level art, pips, health bar
  horse(ctx, o, g),           // drawHorse(o.x, o.y, o.face, o.walk, false, g.t)
  critter(ctx, c, g),         // level art or the fallback lump (no zap)
  prop(ctx, p, g),            // PROP_ART[p.kind], nothing if the kind has no art
  rock(ctx, x, y, other),     // rock A (R 6.2, kind 1, seed 3) or, other = true, rock B (R 5.6, kind 2, seed 7)
}
```

Users:
- `humanstiary.js` (the Humanstiary, the bestiary of everything you can kill): portraits made by drawing one thing
  alone at `AT = (100, 100)` in a spare never-stepped game (`specimenGame()`, boss parked at 9000, 9000) through
  `isolate(...)`, which crops to the drawn pixels. Uses `rider`, `unit`, `critter`, `horse`, `rock`, `prop` (big props
  get a larger scratch area `{ hx: 90, up: 130, down: 50 }`). Wall and castle-front sections (`wl_curtain, wl_tower,
  wl_gate` on level 5; `cf_wall, cf_tower, cf_gate` on level 6) are not props: `sceneShot` loads the level, moves the
  camera, renders a bare frame with its own `createRenderer()` and crops the section's rectangle.
- `debug.js:104-110` (the debug inspector): redraws a picked thing on its overlay with `bossPreview` and every
  `drawThing` entry.

For 3D this means a "render one model alone to a small transparent canvas" facility (a portrait scene with a fixed
camera and light, results cached per kind/look) is needed if the Humanstiary and the Phenotype screen are in scope.

---

## 7. Themes, weather, canopy, calm

- `THEME_PAL` (render.js:44-53) has four palettes, each `{ grass[4], tuft[2], canopy[4], dirt[4], flowers[] }`:
  - `clearing`: grass `#24331d #2c3e23 #364b2a #425a31`, tuft `#56763a #6c8f46`, canopy `#0f1a10 #16261a #1f3523
    #2c4a2c`, dirt `#3f3222 #54432d #6a5538 #7e6744`, flowers cream, yellow, pink, frost.
  - `autumn`: grass `#3a2a16 #4a3519 #5c4220 #6e5126`, tuft `#8a5a22 #b06f26`, canopy `#1c0e08 #4a1a0e #7a2c12
    #b0501c`, dirt `#33251a #4a3825 #5e4830 #72583a`, flowers gold, red, orange.
  - `ash`: grass `#24221e #2c2a25 #35322c #3f3b34`, tuft `#4a463e #5a554b`, canopy `#0b0a09 #161412 #211e1b #2e2a25`,
    dirt `#1a1714 #26221e #322d27 #3e3830`, flowers `#ff6a2a #ffb02e #c0392b`.
  - `snow`: grass `#aab8c3 #bccad4 #cfdbe3 #e2eaf0`, tuft `#93a5b3 #a3b4c1`, canopy `#0b1812 #13261d #1d382a #dfe8ee`,
    dirt `#6e6459 #83786b #968a7c #a99d8e`, flowers `#ffffff #9fd8ff`.
- **Autumn, ash and snow are dead code in the current game.** `makeMap` (world.js:267) picks
  `THEMES[(n - 1) % 4]`, but `loadLevel` (world.js:350) then overwrites `m.theme = { id: L.id, name: L.name }`, and
  the only patrol level is `clearing` (n = 1). `THEME_PAL` is only read for patrol maps (`makeBackground`) and for the
  canopy (`makeForeground`, only when `art.canopy`). No other file names these ids. Do not build 3D variants for them
  unless a level survey finds a use; later levels colour themselves in their own `ground` art.
- `art.theme = { leash: true|false }`: not read by render.js. True only for clearing (the leash/henge rule).
- **Weather**: none in render.js. The per-map wind `g.map.wind = { ang, spd, x, y, name }` (smoke.js `pickWind`:
  one of 5 headings LEFT, UP-LEFT, UP, UP-RIGHT, RIGHT with +-0.15 rad jitter, never downward, speed 6-15 px/s) only
  drives smoke. The 3D demo already feeds it to grass sway and clouds (`SHARED.uWind`, render3d.js:1992).
- **Smoke** (smoke.js, drawn by `drawSmoke`): state `g.smoke = { map, clouds[], rng, ... }`, stepped by
  `updateSmoke(g, dt)` inside the rules' own step (world.js:436), so `g.smoke.clouds` is already live in the 3D build
  and only needs drawing. Sources: burning props (rate `(1.2 + size * 0.22) * heat`), ground fires, charred corpses for 9 s, fresh ash
  for 4-8 s. Cloud `{ x, y, r, m, vx, vy, age, v }`: density `min(1, m / r^2)`, rises 5 px/s for its first 2 s then
  drifts with the wind, grows `0.9 / (1 + r/8)` px/s up to 30, mass decays with a 9 s time constant, dies under
  density 0.045; cap `SMOKE_MAX = 140`; clouds merge. Note `y` is a SCREEN-space coordinate: "up" is -y, which in a
  3/4 3D view must become height, not north (see risks). Drawing: nearest radius of `SMOKE_R = [2, 3, 4, 5, 6, 7, 8,
  10, 12, 14, 16, 19, 22, 26, 30]`, 5 density steps, 3 variants; a billow of one middle lump plus 4-6 rim lumps, lit
  from the top-left, 6 greys `#3a3733 #55514a #6b665c #8a857a #aba69a #c9c4b6`, dithered ragged rim when thin; alpha
  `min(0.9, 0.28 + 0.64 * density^1.3)`, fading in over 0.35 s.
- **Canopy**: section 3 (clearing only, screen-fixed frame of treetops).
- **Calm**: `setCalm(true)` zeroes screen shake only. The 3D renderer takes `view.calm` per frame instead
  (render3d.js:1961) and main3d reads the same `localStorage['bosshours.calm']`.

---

## 8. Risks for 3D

1. **The boss is 72,000 looks.** The 2D sheet is procedural per pixel; 3D needs a modular rig: swappable heads (6),
   horns (4 meshes), neck pieces (4), back pieces (4), tails (6), feet (4 styles), and body/rig variants for 4, 6, 8
   and 0 legs, each with walk, attack and death clips. Six- and eight-leg gaits and the legless slug creep (body
   stretch) are new animation sets, and every ability clip (swipe is a foreleg strike) must work with no legs and with
   tentacles. Long neck moves the head, eyes, horns and the `mouth` empty 4 px forward.
2. **Top-down canon only.** art.js gives plan-view outlines; heights do not exist. Parts that overlap in plan (lion
   mane vs. spiked collar position, shell vs. wings, frill vs. horns) never co-occur within one slot, but any cross-slot
   mix does (shell + mane + antlers). Each piece must attach cleanly to a shared set of sockets.
3. **Cow skin spots are in boss space on a grid.** A procedural shader in object space (same 7 px cell hash) or a
   baked texture per body variant; it must cover head, legs, tail and mane, and the spot colour follows the fur picker.
   The current 3D tint uses one colour (`coatRamp(look)[4]`) and has no spots.
4. **Mouth position depends on the head.** `snoutTip`/carried rubble and the fire origin: provide a `mouth` empty on
   every head mesh. The rules' own `mouthAt(b)` does not change with the look, so effects must still start where the
   rules say damage starts.
5. **Screen-space "up".** The 2D game fakes height as -y: `b.z`, `a.z`, loot `z`, shots (`y - z`, pitch from `vz`),
   charge leap, ice folded up wall faces (`iceWall` gives `foot` and `top` in screen y), smoke rising (`vy < 0`),
   steam, floating text. In a 3/4 view each must be mapped to real height, and smoke's stored `y` already has the rise
   baked in (a cloud at `y - 20` may mean 20 px up or 20 px north). Suggested: treat a cloud's displacement from its
   source as height for young clouds, or re-simulate smoke on the 3D side from the same sources.
6. **Level art is immediate-mode 2D.** `ground`, `decorate`, `under`, `over`, `props`, `critters`, `adds`, `corpses`
   are canvas painters; none can be reused. Walls and castle fronts are painted as backdrop with `under`/`over`
   splitting what is behind and in front of the actors, a painter's-algorithm trick with no 3D meaning. The y-sort
   rules (`p.y + p.h / 2 + sortY`, fallen props at `y - 40`) encode intended depth and should be read as hints.
7. **Scrolling and wrapping maps.** The demo camera frames a fixed 320x180 henge (`fitCamera`). Later levels are up to
   several screens (`scroll` x / y / xy) and two wrap (`wrapW`, `wrapW + wrapH`): the camera must follow `g.cam` (the
   rules cull and spawn relative to it: smoke `seen`, `syncView`), static scenery must be instanced per visible lap
   (`k * wrapW`), and aiming (`pick`) and the overlay projection must agree with what the rules think is on screen.
   Showing more than 320x180 of world in a perspective view will reveal spawn pop-in at the rules' screen edge.
8. **Persistent ground changes.** Ash stamps are permanent and unbounded in number (a decal layer or a render-target
   splat map per map is needed; the demo makes one mesh per ash). Water cells turn to rubble at runtime (`g.water.a`
   changes).
9. **Per-pixel effects with gameplay meaning.** Telegraph fill/blink timing, the beam's width and side columns, ice
   patch radius, fire radius and smoke density (it hides things) must match the rules' shapes exactly from the tilted
   camera; decals on the ground plane are fine, but tall props and walls will occlude them (2D draws telegraphs under
   everything, yet they are always visible because nothing is tall).
10. **The zap x-ray, charring and white hit flash** are silhouette tricks on a scratch canvas (`alone`, `tint`). 3D
    needs material overrides (flash, char lerp to `#1a1410`, a skeleton overlay or a bone-texture swap at 18 Hz) for
    every model, including critters and props that char.
11. **Sprite budget fallbacks do not apply**, but their reason does: a toppling tower spawns dozens of props in one
    frame. Instancing and pooled views are needed for `castle_*`, `city_*`, wall rubble.
12. **Consumers outside the game frame.** `bossPreview` / `markerPreview` (Phenotype screen), `drawThing` + `sceneShot`
    (Humanstiary, debug), `PR` (the store's demo reel, a second live renderer on a `plain` map with rocks parked at
    -400), the ending (hearts and letterbox drawn onto `buf`), the title's attract fights (`bare`, darkened). Each needs
    a 3D answer or an explicit decision to keep the 2D picture.
13. **HUD overlay is 320x180** scaled up; world-anchored text (labels painted by level art, barks, health bars) is
    projected. Dozens of units in a 40-man raid means dozens of projections per frame and bars overlapping from the
    tilted view; the fixed `HEAD` heights do not cover new unit types.
14. **Adds wear the look** (gnasher fur from `coatRamp`), the king and `skel_king` share a glint timing, and skeleton
    kinds must read by role at a glance (helm + shield, blade, robe + staff, green robe + light, hat, crown).
15. **`H_ART.cowSprite` / `minoSprite`** are installed by level art as a side effect of drawing; the cutscene in 3D
    must take its cow and Minotaur models from the level's asset set directly.

---

## 9. New 3D work implied by this file (level-specific props, critters and scenery are counted in the level surveys)

Modelled assets, 49:

- Boss parts, 28: heads Cyclops, Croc snout, Turtle beak, Bird beak, Booper (5); horns Ram curls, Antlers, Short
  Horns (3); neck Lion mane, Spiked collar, Long neck, Frill (4); back Dorsal plates, Shell, Mushrooms, Bat wings (4);
  tails Club, Stinger, Whip, Fox brush, Switch (5); feet Hooves, Talons, Tentacles (3); body/rig variants six legs,
  eight legs, legless (3); cow-skin coat material (1).
- Characters, 11: the king; gnasher, spitter, necromancer, skeleton, bone tank, bone blade, bone mage, bone priest,
  bone guy, bone king (the last ten exist only as primitives today).
- Objects, 10: victim on a cross, disco ball, TomTom arrow, wall arrow (reuse `arrow` from props.glb), ballista bolt
  (flying, stuck in the ground, and the pin through the boss), ice block, ice chunk, fireball, rubble-fill tile for
  water, generic critter lump with its corpse.

Effects (shader/particle, no modelling), about 20: water cells with glints and lips; ice floor snowflake decal with
wall fold and glints; ice block melt; chunk blood pools; prop flames; fireball light; steam; rules-driven smoke clouds;
beam core, sheath, forks and side columns; ward bubble; zap x-ray; char flecks and embers; arrows stuck in the hide;
shot arcs with ground shadows; landed arrows fading; cutscene pit/vortex; cow rise, split and energy streams; Minotaur
sink; boss shrink-spin-tint; carried rubble at the mouth; critter corpses with squish pools; proper ash stamps.

Palette (art.js:3-20) for reference: ink `#14100c`, night `#141a12`, rock0-4 `#2f302c #55564f #7f7f74 #aeac9b
#d2cfbd`, moss `#4f6a32`, horn `#e6d9b8`, hornD `#a8977a`, eye `#ffd23f`, snout `#8d5f42`, mouth `#c0392b`, sigil
`#6ff3e8`, steel `#a9b4c2`, steelHi `#dde6f0`, white `#f2efe2`, orange `#e8892e`, yellow `#e8d23a`, red `#d8473a`, pink
`#ee8fbf`, blue `#5b8cff`, purple `#a463e0`, green `#58b84a`, brown `#8a5a32`, tan `#d8c39a`, skin `#e8b48a`, hair
`#2a1d14`, horse `#5a3d29`, horseD `#3a281b`, mane `#1a120c`, tele `#ff3b2a`, fire0-3 `#7a1a0e #d64a18 #ffa22b
#fff07a`, heal `#7cff8a`, frost `#9fd8ff`, shadow `#c27bff`, arrow `#e8d8b0`, fireball `#ff8a1f`, flame `#ff9a2e`,
ember `#ffe066`, blood `#a3201a`, dust `#b4a27c`, cream `#f4ecd2`, gold `#ffd75a`, ghost `#bfe8ff`, smoke `#6b665c`,
splash `#9fd0e8`, hpBg `#2a1310`, bone `#e8e2cc`, spark `#bff6ff`, beam `#7fe8ff`, ice0-2 `#b8e4f2 #dff4fb #8cc8de`.

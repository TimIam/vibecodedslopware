# Effects (`js/fx3d.js`)

Owner files: `js/fx3d.js`, `tools/fxshots.mjs` (extended), this doc. Nothing else was edited.

`createFx(group, helpers)` is made once **per game state** by render3d (up to four at once); it keeps no module-level
state. render3d calls `fx.begin()`, lets the level and world3d add to `fx.layers`, then `fx.update(g, dt, view)`.
Everything is read from `g`; nothing is written to it or hung on it (per-object state is in `WeakMap`s).
Each effect runs inside `run(fn, …)`: one that throws logs a `console.error` once and is left out from then on.

Time is `g.t` (a frozen game shows a still). Stateful bits, all cleared by `fx.reset()` and when `g` changes or
`g.t` goes backwards: footfall/charge/zoomies dust puffs (`local`, cap 320 high / 160 low), scorches, stomp scuffs,
`bursts` (cap 48), which fireballs / tramples / charge hits were already seen.

## Effect → trigger → function

Colours are the 2D ones (`PAL`, and the hexes in `survey/world.md` §8). "2D" = the draw function in render.js it copies.

| effect | trigger in `g` | function | what is drawn, timings | `fx.counts` key |
|---|---|---|---|---|
| Telegraphs | `b.act` before it fires (breath: also while channelled) | `doTelegraph` | sector `range`/`arc` round `zoneFace(g, k)` (so **Tail Sweep's is behind**), full circle for Stomp, lane for `charge` (`range × width`) and `beam` (`beamEnd(g).len × width`, plus a dim ×3 lane when `abil.beam.side`), Roar's ring 6 → 14 px. Shown again for each strike of a multi-hit (`a.fired` goes false on the rewind). None for `shake, summon, ice, haste` (as 2D) | `telegraph` |
| Slash arcs, Tail Sweep | `g.rings` with `col: 'slash'` `{ face, big, reach, flip, t }` | `doSlash` | 3 ribbons over 0.18 s; radii 17/21/25, big 16/21/26, tail `reach × (0.55, 0.75, 0.95)`; sweep 1.9 (big 2.2) rad; `flip` reverses. The tail's are lower (4.6 px), wider, and drag dust and torn grass off the outer arc. 18 ribbons (6 slashes) at once | `slash` |
| Double Swipe / Stomp | the same rings, twice per cast (`abil.swipe/stomp.hits = 2`) | `doSlash`, `doRings` | nothing special: second slash has `flip`; each Stomp ring leaves its own cracks | `slash`, `ring` |
| Rings | `g.rings` `{ r, max, t, col }`, 0.45 s | `doRings` | `dust` (level dust colours, dust wall, clods, leaves or grit, cracks for 3 s when `max ≥ 25`), `roar`/none (wisps, leaves), `ice` (white + `ice0`, stars, cold mist), `poison` (`#9ae03a` + `#4a8a1a`, a green puddle to the ring, droplets, bubbles) | `ring` |
| Fire Breath | `b.act.kind === 'breath'` | `doBreath` | unchanged from the demo | — |
| Fireballs | `g.balls` `{ x, y, ox, oy, vx, vy, r, t, seed }` | `doBalls` | ball r 3 at height 3: rind `#4a0e08`/`fire0`, `fire1`, `fire2`, `fire3`, white core, roiling at 14 Hz, rind flecks turning with the distance rolled; ground light r 15 (additive, flicker 12 Hz); a lick of flame and embers trailing; fade `min(1, (4 − t)/0.5, t/0.08 + 0.4)`. When one leaves the list: `burst('ball')` 0.45 s (flash, embers, smoke, scorch) | `ball`, `burst` |
| Steam | `g.steam` `{ x, y, t, life, seed }` | `doSteam` | 6 white billows spreading and rising 10 px over `life`, alpha up over 12% then down (peak 0.85); droplets in the first 30% | `steam` |
| Beam charge-up | `b.act.kind === 'beam'`, not fired (0.9 s) | `doBeam` | glow at the mouth bone growing with `a.t / wind`, pulsing `sin(40 t)`; 14 sparks spiralling in from 11 px; 3 little arcs re-rolled at 24 Hz; cyan light on the ground; cyan point light | `beamcharge` |
| Lightning Beam | same, fired (1.4 s) | `doBeam` | camera-facing ribbon from the mouth to `beamEnd(g)` (sinking to 5.5 px up at the far end): white core `< 1.2 px`, `PAL.beam` to 60% of `width`, `PAL.blue` to `width`, wobble `sin(0.3 l + frame)` at 30 Hz; a strip on the ground along the lane; with `abil.beam.side` a flat strip at beam height and a ground wash from `width` to `3 × width` (crackling haze, brighter outer edge, spark flecks) and sparks leaping in the columns; 4 forks of 10 steps re-rolled at 30 Hz; flares at both ends; all × `min(1, (wind + dur − a.t) / 0.25)` | `beam` |
| Ice Floor | `g.ice` `{ x, y, r, t, life, seed, chunks? }` | `doIce` (decal style `D_FLAKE`) | six-armed snowflake of radius `r` (arm to 0.97 r, 5 branch pairs at 0.28/0.45/0.6/0.74/0.86 r with 3 twigs, hex plate 0.15 r; same per-seed jitter) over a faint frost sheet; in 0.2 s, out over the last 1.2 s; up to 6 white glints moving at 4 Hz; a little cold mist | `ice` |
| Ice chunks | `i.chunks` `{ dx, dy, z, sz, pool, t0, seed }` | `doIce` | a shard `sz` px at height `z`, `#9fd8ee → #8a1a14` over the rest of the patch's life; a blood blot under it once `pool > 0` | — |
| Stun Charge | `b.act.kind === 'charge'` and fired | `doCharge` | dust puffs behind every 0.03 s of game time and air streaks down both flanks while it runs; `burst('hit')` (white star, gold sparks, dust; 0.28 s) on each new id in `a.hitIds` (units and `'p' + prop id`); `burst('skid')` (thrown earth, cracks; 0.5 s) when `a.back` turns true; during the leap (`a.z > 0`) a shadow blot under it and wisps. The landing is the game's own dust ring (`doRings`) | `charge`, `burst` |
| Zoomies | `b.haste > 0` | `doHaste`, `afterimage` | gold ring under the boss; while moving: **the boss again in see-through gold 6 px behind** (alpha 0.18, as 2D), gold motes, dust puffs every 0.045 s | `haste` |
| Trample | a corpse with `squish` younger than 0.25 s; a unit whose `trampT` was just set (tanks) | `doUnits` → `burst('squish')` | dust squeezed out flat, a white star; 0.45 s (the `SQUISH` / `TRAMPLED` words are hud.js's) | `burst` |
| Call Adds | `b.act.kind === 'summon'` (0.5 s wind + 0.3) | `doSummon` | shadow-purple ring closing in under the boss, motes rising into the mouth, mouth glow | `summon` |
| Add arriving | each `g.adds` entry with `t < 0.6` | `doSummon` | glowing circle + rising motes; `PAL.heal` green for `necro` and `skel*`, `PAL.shadow` purple otherwise | `summonglow` |
| Spit | `g.bolts` `kind: 'spit'` | `doBolts` | dark green gob `#2e5a10` with a `#9ae03a` middle, wobbling, dripping | `bolt` |
| Poison | ring `col: 'poison'`; parts whose kind is `#9ae03a` | `doRings`, `doParts` (mode `poison`) | splash and puddle (above); droplets / motes rising off the poisoned | `ring`, `part` |
| Soul steal | bolt `kind: 'ghost'`; parts `kind: 'ghost'` moving faster than 12 px/s | `doBolts`, `doParts` (mode `stream`) | a pale wisp with a tail of light; the stream of soul from the victim to whoever it mends (the `heal` plus signs were already there) | `bolt`, `part` |
| Shadow bolt from adds | bolt `kind: 'shadow'`, `ally: true` | `doBolts` | the warlock's bolt model and trail, heading for `o.tgt` | `bolt` |
| Ward bubble | `b.ward > 0` | `doWard` | sphere r 18 centred 7 px up (follows `b.z`, the leap, `b.scale`): fill 0.1 → 0.32 toward the edge, bright rim, highlight upper left; alpha `(0.55 + 0.45 k)(0.85 + 0.15 sin 3t)`, `k = ward / (maxhp × WARD_MAX)`; white while `b.wardHit > 0`; a ring where it meets the ground, frost motes | `ward` |
| Cutscene | `g.scene` `{ kind: 'cow' \| 'mino', t, x, y }` | `doScene` (decal `D_SWIRL`), `doParts` (mode `mote`) | pit opening over 2.2 → 3.4 s (mino 1.8 → 3.2) to r 18, swirl at 1.5 (3) rad/s in the 2D colours, glowing ball + pulsing ring; cow: six streams of energy from 2.1 s and the glow where they land; mino: the puddle of purple light before the pull; from `SCENE[kind].suck` light whirling into the middle. The game's own motes (parts in `#3a5aff` / `#b04aff`) rise as glowing specks | `scene` |
| Drop in | `g.entering.drop` and `b.z > 0` | `doEnter` | shadow blot gathering under it (2D alpha `max(0.1, 0.4 − z/200)`), air streaks; the landing ring is `doRings` | `dropin` |
| Marker 0 sparkles | patrol map, `g.look.marker` | `doMarker` | as the demo | `marker` |
| Marker 1 black hole | | `doMarker` | black disc with purple ring 15 px up, 28 specks in three orbits (2.4/2.0/1.6 rad/s), dark halo, shadow blot | `marker` |
| Marker 2 sat-nav arrow | | `doMarker`, `arrowModel` | white-rimmed blue arrow under an ink bar, facing the camera, bobbing `sin(4t) × 1.5`; sets `view3d.markerLabel = { x, y, s }` (`ARRIVE` under 20 px of path, else `<n> M`) which hud.js draws | `marker` |
| Marker 3 victim on a cross | | `doMarker`, `crossModel` | wooden cross with a figure (lolling head), top 22 px above the ground; `HELP` (the game's letters on a sprite) for 1.6 s every 12 s | `marker` |
| Marker 4 disco ball | | `doMarker`, `discoModel` | faceted ball r 2.3 on a string 18 px up, facets flashing at 8 Hz, 14 coloured spots sweeping at 1.3 rad/s | `marker` |
| Particles | `g.parts` | `doParts` | as the demo, plus: `leaf`, `needle`, `splinter` shapes; feathers (`p.float`: a petal rocking down, height from `p.drop`); raw-hex kinds; `dust` in the level's colours | `part` |
| Fires, bolts, drains, ghosts, loot, hit stars, fear, leash, feet | unchanged | `doFires` … `doLeash` | as the demo (dust in the level's colours) | as before |

Not here (world3d.js owns them): prop fires, `g.smoke` clouds, water, `g.shots` / `g.stuck`, `g.ashes`, unit states
(ice block, burning, zapped, poisoned tint, stun stars).

## Per-level colours

`levelPal(g)` (also `fx.palette(g)`) → `{ d0, d1, d2 (dust dark/mid/light), foot, clod, cr0, cr1 (cracks), leaves[],
grit }` as `THREE.Color`s, cached per map. Built-in sets for `clearing, forest, farms, village, wall, city, castle,
fen` (`LEVEL_FX` in fx3d.js). A level module overrides any of it in its `palette`:

```js
palette: {
  dust: '#c2a56e',                      // or [dark, mid, light]
  foot: '#eadcb0', clod: '#6a4a2a',     // footfall puffs; clods thrown by a Stomp
  crack: ['#4a3420', '#6e5232'],        // Stomp cracks [dark, light]
  leaves: ['#e0c060', '#a7c957'],       // what Roar, Stomp and the Tail Sweep throw about
  grit: true,                           // the "leaves" are chips of stone (flakes, not blades)
}
```

Used by: dust rings, Stomp clods/cracks, Roar leaves, `dust` parts, footfalls, charge and zoomies dust, tail sweep.

## Layers, caps, culling

| layer | high / low |
|---|---|
| `NORM`, `ADD` points | 6000 / 2800 each (was 3000 / 1600) |
| `DEC` decals | 700 / 400 (was 400 / 240) |
| `DECA` additive decals | 360 / 200 (was 160 / 100) |
| `FLAMES` cards | 900 / 420 (was 360 / 200; world3d's prop fires share it) |

Measured peaks with every ability at its last level and a 25-man about (levels 1, 5, 6, 8): NORM ≤ 393, ADD ≤ 470,
DEC ≤ 56, DECA ≤ 30, so the caps leave plenty for world3d and the levels.

New decal styles in `fx.layers.decals`: `D_FLAKE` (6, the snowflake: `c0` edge, `c1` halo/frost), `D_BLOT` (7, a
ragged flat blot `c0` → `c1` by `p1`; blood, puddles, shadows), `D_SWIRL` (8, the pit: `p1` = swirl phase, `c0` dark,
`c1` bright). `add(x, y, R, style, seed, alpha, p1, p2, p3, p4, c0, c1)` as before.

`fx.far(x, y)` → true when a ground point is outside a circle round where the camera looks (radius `max(300,
0.95 × view distance)`). Fires, rings, parts, bolts, ghosts, balls, steam, ice, units, loot and bursts skip their
drawing (not their counting) when far. World3d may use it too.

A fix on the way: the point shader sampled the atlas after a `discard`; on SwiftShader big flame sprites came out
as flat squares. It samples first now.

## How to stage (in the page, localhost)

```js
const B = __bh3, W = await B.world(), g = B.g;
B.start(); B.freeze(true);
W.buyAbility(g, 'beam', true);                      // learn it (free); ids: tail summon beam ice charge haste
W.upgradeAbility(g, 'beam', true);                  // one level up (×3 for the last level; summon ×2)
g.boss.act = null; g.boss.cd.beam = 0; W.TEST.tryCast(g, 'beam');   // cast now
B.step(54 + 30);                                    // to the frame you want (beam: wind 0.9 s = 54 steps)
B.R.debugCam = { x: g.boss.x, y: g.boss.y + 10, dist: 150, pitch: 0.8, h: 4 };  B.shot();
```

Things with no ability behind them: `g.boss.ward = g.boss.maxhp * 0.1` (and `b.wardHit = 0.15`); `g.scene = { kind:
'cow', t: 0, x, y, seed: 1 }` then step (stop before `SCENE[kind].end`, it changes level); `g.entering = { drop: true
}; g.boss.z = 90`; `g.look.marker = 0..4`; `g.steam.push({ x, y, t: 0.5, life: 2, seed: 1 })`; `g.lull = true` keeps
heroes from coming. `await B.jump(n)` for another level's colours.

`tools/fxshots.mjs` does all of it and saves a game-camera shot and close-ups:

```
PORT=3154 node tools/dev.mjs
node the-endgame-is-3d/tools/fxshots.mjs --out <dir> --port 3154 [--only tail,beam]
```

| section | shots | should show |
|---|---|---|
| `tail` | `tail_wind`, `tail_slash(_game)`, `tail_flip`, `tail3_third` | cone behind; arcs behind; the second sweep the other way; level 3's third strike at full reach |
| `double` | `swipe2_first/rewind/second`, `stomp2_wind/first/wind2/second(_game)` | telegraph returns between the two strikes; second slash flipped; two dust rings |
| `balls` | `balls_breath(_game)`, `balls_roll_game`, `balls_close`, `balls_rest`, `balls_burst`, `steam` | five balls out of the mouth, rolling with their light, heaped at rest, bursting; three ages of steam |
| `beam` | `beam_charge_early`, `beam_charge(_game)`, `beam_fire(_game/_low)`, `beam_fade`, `beam3_charge_game`, `beam3_side(_game/_low)` | charge glow and lane; core/sheath/forks; fade; side columns and the wide lane |
| `ice` | `ice_form`, `ice_patch(_game/_top)`, `ice_fade`, `ice3_shatter`, `ice3_chunks(_game)`, `ice3_chunks_red` | ring + frost; the snowflake; fading; chunks flying, landed with pools, redder later |
| `charge` | `charge_wind`, `charge_run(_game)`, `charge_turn`, `charge_back`, `charge3_trample`, `charge3_leap(_game)`, `charge3_land` | lane; dust and streaks; impact stars and the skid; the leap with its shadow; the landing ring |
| `haste` | `haste_start`, `haste_run(_game/_side)`, `trample(_game)` | gold ring; gold afterimage, motes, dust; the squish burst |
| `summon` | `summon_call(_game)`, `summon_rise`, `summon_spitters`, `spit_fly`, `poison_splash(2)`, `poison_game`, `summon_necro`, `soul_bolt(_game)` | the call; adds coming up through their circles; a spit in flight; its splash; the necromancer; a soul bolt if the fight allows one |
| `gallery2` | `gallery2`, `gallery2_bolts`, `gallery2_poison` | soul bolt + stream + heals, an add's shadow bolt, a spit, a poison splash, an ice ring, feathers, leaf/needle/splinter/bone parts (placed by hand) |
| `ward` | `ward_low`, `ward_full(_game/_low)`, `ward_hit` | the bubble at 40% and full; white on a hit |
| `scene` | `scene_cow_open/pit(_game)/pull`, `scene_mino_open/pit(_game)/pull` | motes; the pit and its swirl; the boss shrinking into it |
| `dropin` | `dropin_fall(_game)`, `dropin_land`, `dropin_ring` | shadow under the falling boss; the dust ring |
| `markers` | `marker1_hole`, `marker2_arrow`, `marker3_cross`, `marker4_disco` (+ `_game`), `marker0_sparkle` | each marker over the rock |
| `palette` | `pal_<farms/wall/fen>_stomp/roar/walk` | the same Stomp, Roar and footfalls in each level's colours (runs last: it leaves Level 1) |

The helpers it defines in the page are reusable from other tools: `__own(id, lvl)`, `__cast(id)`, `__hold(n, dir?,
render?)`, `__face(x, y)`, `__clear()`, `__alive()` (back into play with a new run if the game left it).

Three things the tool had to learn, which other tools will meet too:

- `__bh3.respawn()` now resumes the save **on the pause menu** (the shell's new flow), so a bot that calls it after a
  death or a cleared level sits behind "ON BREAK" for ever. Use `__bh3.newRun()` (and `resume()` if `mode ===
  'paused'`). `tools/check.mjs` still calls `respawn()`.
- On software GL every `__bh3.step()` queues a frame the GPU process draws later; a few hundred in a row and the next
  `page.screenshot` times out behind them. `shot()` in fxshots reads one pixel back first, which waits for the queue.
- Staging that needs heroes in reach (`ice3_*`, `trample`, `soul_bolt`, impact stars in `charge_*`) depends on
  how the fight goes; the tool prints what it got (`{"ice3":{"enc":…}}`, `{"trample":…}`, `{"necro":…}`).

## Verified (2026-12-07, headless Chrome on SwiftShader, 1280×720)

- Every shot above was taken and looked at, the new ones next to the 2D game staged the same way (ice + beam with
  side columns + ward; fireballs + cross marker; tail sweep + disco ball; the Minotaur's pit + black hole).
- A bot casting all ten abilities at their last level with raids about, 1500–2400 steps each on levels 1 (low
  quality), 5, 6 and 8: no page or console errors; every new count seen (`ball, steam, ice, beam, beamcharge, summon,
  summonglow, ward, charge, haste, burst, dropin`).
- `tools/check.mjs` on Levels 1 and 5: no errors, no mismatches, nothing never drawn.
- `tools/fxshots.mjs` start to finish: 141 shots, no page or console errors.
- `R.renderTo` with a second game (the Hoard's demo): its own fx instance, no errors.

## Gaps

- **Ice up the wall** (`level.iceWall`, levels 5 and 6): the patch stays flat on the ground; where a wall stands on it
  the wall covers it. Folding it up a face needs the wall's geometry from the level module.
- **Leap landing**: no telegraph (2D has none either); the boss's own shadow and a blot mark the spot.
- **The cow and the Minotaur themselves** (the cow rising and splitting, the Minotaur sinking) are not drawn here:
  the level modules own those models. The streams are drawn from a fixed height (27 px) over `g.scene.x, y`.
- **Afterimage**: one gold copy on the boss's own skeleton (detached-bind copies of its skinned meshes). If the boss
  view has no skinned mesh (the placeholder) or anything throws, four soft gold blobs stand in. boss3d.js still adds
  its own three gold glow points; both show.
- (Done at integration: render3d's `syncRare` skips its plain fireballs, ice disc and beam cylinder when
  `fx.handles` has `'balls'`, `'ice'`, `'beam'`; `hidePlain` is gone, and so is boss3d's haste glow trail.)
- `tools/check.mjs` does not know the new lists: add `ball: g.balls.length`, `ice: g.ice.length`, `steam:
  g.steam.length` to `__present` there to have them checked like `fire`.
- Not tuned on a real GPU: additive strengths were judged on SwiftShader screenshots.

## Needs from others

- **core (render3d.js)**: in `syncRare` skip the plain versions when `fx.handles` has `'balls'`, `'ice'`, `'beam'`
  (all three are in the set now); then `hidePlain` in fx3d.js becomes a no-op and can go.
- **boss (boss3d.js)**: the haste glow trail (three `glow.add` at the end of `sync`) can go; fx draws the afterimage.
  The beam starts at `helpers.mouth(g)`: keep the `mouth` tip where the muzzle opens in the `beam` clip.
- **levels**: set `palette.dust / leaves / grit / clod / crack / foot` if the built-in set for your level is off.
  The wall and fen modules draw the cow and the Minotaur for `g.scene`; fx draws the pit, streams and motes at
  `g.scene.x, y`.
- **shell (hud.js)**: nothing needed. (`view3d.markerLabel` is still set only for marker 2.) See the note on
  `__bh3.respawn()` above: tools that respawn end up paused.

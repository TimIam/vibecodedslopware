# Performance and loading

Owner: the performance pass (2026-12-08). Code: `js/quality3d.js` (new), the quality, scheduling, flush and crowd
code in `js/render3d.js`, loading in `js/assets3d.js`, a few lines in `js/main3d.js`. Tools: `tools/perf.mjs`,
`tools/quality-test.mjs`.

**What has and has not been measured.** Counts (draw calls, triangles, skinned meshes, bytes) and the milliseconds of
the renderer's own JavaScript are measured and are the same on any machine of this speed. Frame rate on an ordinary
laptop GPU or a phone has **not** been measured: there is no such device here. The only real GPU tried is this
desktop's (an RTX 5070, section 6), which says nothing about a laptop. What the pass does about that is make the game
adjust itself to whatever it runs on (section 3), and that logic is tested with made-up frame times.

## 1. How it is measured

`node the-endgame-is-3d/tools/perf.mjs --port <port>` (dev server running). For each level it starts the **same**
game (`createGame(20261208)`; the rules are deterministic from the seed and the renderer never writes to `g`, so two
builds of the renderer are measured on exactly the same fight), jumps to the level, lets a bot wreck and burn its way
in for 700 steps, spawns the level's last raid (40 heroes), has the boss call adds (levels 3 and up), lets the raid
close in, then draws 300 frames, one game step each, and takes the median of:

- draw calls and triangles of the whole frame (`renderer.info`), and of the shadow pass alone (the same frame drawn
  once more with the shadow map left as it was);
- visible skinned meshes (bodies + outline hulls), instanced batches, shadow casters;
- the ms of each part of the renderer's sync (`R.prof = {}` makes `render3d.js` time `under, boss, units, world,
  rest, over, fx`, the whole `sync`, and `draw` = three's `renderer.render`, which is the CPU side of the draw: the
  GPU's work is not in it);
- GLB bytes fetched.

Headless Chrome draws with SwiftShader at 1280×720, quality tier `low` (what the tools have always used). Other
modes: `--break <level>` (where the draws go, by kind), `--tiers <level>` (what each quality tier draws, pictures
with `--out`, and the governor driven through the real renderer by `R.feedFrame`), `--load` (what a first visit
downloads), `--gpu --live <level> [--throttle n] [--dpr n]` (real frames on this machine's GPU), `--path <folder>`
(another copy of the page, to compare two builds).

## 2. Every level at its busiest: before and after

Same fight in both columns (same seed, same bot). "Before" is the code as the integration pass left it.

| level | on the map | draw calls | of which shadow pass | triangles | shadow-pass triangles | skinned meshes (+ outlines) | sync ms (units / world / fx) | draw ms |
|---|---|---|---|---|---|---|---|---|
| 1 clearing | 30 heroes, 23 bodies, 0 adds, 0 critters, 0 props, 16 fires | 337 → **285** (peak 350 → 308) | 101 → **82** | 1234k → **1221k** | 388k → **375k** | 62+37 → **40+37** | 0.5 (0.2 / 0 / 0.1) → **0.5** (0.2 / 0 / 0.2) | 1.8 → 1.6 |
| 2 forest | 45 heroes, 15 bodies, 0 adds, 0 critters, 293 props, 7 fires | 384 → **376** (peak 391 → 387) | 107 → **107** | 1200k → **1199k** | 325k → **325k** | 62+45 → **47+45** | 0.7 (0.3 / 0.2 / 0.1) → **0.8** (0.3 / 0.2 / 0.1) | 2.6 → 1.9 |
| 3 farms | 32 heroes, 27 bodies, 2 adds, 62 critters, 643 props, 9 fires | 402 → **384** (peak 426 → 418) | 101 → **101** | 888k → **887k** | 200k → **200k** | 77+49 → **54+49** | 1 (0.3 / 0.5 / 0.2) → **0.9** (0.2 / 0.4 / 0.1) | 2.6 → 2.1 |
| 4 village | 35 heroes, 33 bodies, 1 adds, 97 critters, 235 props, 16 fires | 435 → **397** (peak 448 → 416) | 102 → **97** | 893k → **856k** | 192k → **192k** | 73+42 → **50+42** | 0.9 (0.3 / 0.4 / 0.2) → **1.1** (0.3 / 0.4 / 0.2) | 2.5 → 3 |
| 5 wall | 44 heroes, 5 bodies, 3 adds, 25 critters, 127 props, 0 fires | 381 → **376** (peak 400 → 395) | 129 → **129** | 814k → **750k** | 223k → **223k** | 65+56 → **61+56** | 0.8 (0.3 / 0.4 / 0.1) → **0.9** (0.3 / 0.4 / 0.1) | 1.9 → 1.9 |
| 6 city | 39 heroes, 24 bodies, 0 adds, 77 critters, 254 props, 16 fires | 391 → **378** (peak 407 → 397) | 103 → **98** | 1232k → **1097k** | 220k → **201k** | 76+50 → **60+50** | 0.9 (0.3 / 0.3 / 0.2) → **1.3** (0.4 / 0.4 / 0.2) | 2.2 → 3.8 |
| 7 castle | 113 heroes, 54 bodies, 2 adds, 23 critters, 258 props, 13 fires | 591 → **363** (peak 650 → 471) | 125 → **105** | 996k → **963k** | 155k → **124k** | 188+45 → **62+45** | 2.1 (0.8 / 0.7 / 0.2) → **1.4** (0.4 / 0.7 / 0.2) | 6.8 → 2.9 |
| 8 fen | 43 heroes, 0 bodies, 8 adds, 5 critters, 0 props, 0 fires | 244 → **244** (peak 249 → 249) | 100 → **100** | 454k → **454k** | 145k → **145k** | 66+19 → **66+19** | 0.5 (0.2 / 0.1 / 0) → **0.5** (0.3 / 0.1 / 0) | 1.5 → 2 |

At the tier the tools run (`low`), the pass took 2 to 15% of the draw calls off six levels and 39% off the Castle
(591 → 363; its peak 650 → 471); the Fens and the City Wall draw their own scenery and did not change. Triangles
moved little: they are the models (section 7). The larger cuts for a slow machine are the tiers of section 3: the
same Castle scene with the garrison and a raid is 393 calls at `high`, 379 at `low`, 245 to 312 at `lean` (the
shadow map is drawn every other frame) and 225 to 288 at the `floor`; Level 1 with a raid is 298, 298, 174 to 229
and 174 to 221, with 1.19 M, 1.19 M, 0.71 to 1.01 M and 0.68 to 0.97 M triangles.

JS time is small everywhere: the renderer's own sync is about 1 ms a frame on this desktop with a raid on screen
(2 ms in the Castle), most of it `syncUnits` (the mixers of 40 to 110 skinned heroes) and `world3d.sync`. A phone's
CPU is 4 to 6 times slower: 4 to 12 ms, which fits. The CPU side of the draw scales with draw calls, which is why
they are what was cut.

### What was cut

| what | where | effect |
|---|---|---|
| **One draw a scenery model.** A GLB object is one mesh per material (2 to 11 each: 4.9 on average in the city, 5.7 on the wall). The flush folds the plain ones into one geometry with the material colours in its vertex colours | `bakedScenery` in `render3d.js` | with the next two rows: Level 1's scenery 66 → 56 draws in the picture and 43 → 24 in the shadow pass; the city's 36 → 33 and 21 → 11; the Low Wood's 70 → 65. Batches whose placements pass `opts.material` (swaying rows, tinted ferns: most of the Low Wood) are left alone |
| **Heavy batches are cut up by place.** Levels use one big chunk to save draws (the Clearing, the city, the Castle), so a whole town was one draw that is never off screen. A batch over 36 000 triangles is halved along its longer side until its pieces are under that; each piece is culled on its own | `splitList` | the city's scenery in view 650k → 533k triangles (it costs a few of the draws the folding saved); nothing changes for light batches, or on Level 1, whose fixed camera sees its whole forest ring |
| **Flat things cast no shadow.** A model under 1.6 px tall (flower beds, flagstones) is left out of the shadow pass | flush | a few shadow draws a level |
| **Bodies are frozen.** A corpse was a skinned clone with its own skeleton and mixer for 40 s. Once its death clip has played it is an instance of its class's baked last frame (skinned once on the CPU, eyes shut, colours drained: looks the same, picture compared) | `corpsePose`, `syncCorpses` | a raid's bodies: one skinned draw and one skeleton each → one draw a class (10 at most), no skeletons. Level 1 with 23 bodies: 62 → 40 skinned meshes |
| **Guards standing at their posts are instanced.** In a crowd, a hero in state `post`, beyond outline range, idle and untouched, is an instance of the first frame of his class's idle clip with a soft spot for a shadow; he gets his own view again the moment he moves, is hit, or the boss comes near | `stillBatch`, `syncUnits` | the Castle with the whole garrison: 522 → 420 calls; 71 of 97 posted guards are instances |
| **A budget for the crowd.** Only the `cast` nearest heroes cast a real shadow and the `ink` nearest keep their outline (48 / 48 at `low`; a 40-man raid is under both). The rest get a soft spot under them, all in one draw | `syncUnits`, `TIERS` | a garrison costs what a raid costs |
| **Grass in a scattered order**, so a lower tier just draws a prefix of each batch | flush, `thinGrass` | no rebuild to thin it |
| Per-frame work | | nothing found worth changing: props, splats, glow points and effect layers were already reused buffers; no static thing is rebuilt per frame |

Not cut, and why: section 7.

## 3. Quality that follows the frame rate

`js/quality3d.js`. Five tiers; moving between them changes numbers the renderer reads every frame, so nothing is
rebuilt and no shader is compiled (the shadow map is the one thing reallocated):

| tier | name | pixel ratio (cap) | shadow map | shadow redrawn | grass | outlines | crowd distances | real shadows / outlines at most |
|---|---|---|---|---|---|---|---|---|
| 4 | `high` | 1.5 | 2048 | every frame | 100% | everyone | ×1 | 64 / 64 |
| 3 | `medium` | 1.25 | 1024 | every frame | 75% | everyone | ×1 | 48 / 48 |
| 2 | `low` | 1 | 1024 | every frame | 50% | everyone | ×1 | 48 / 48 |
| 1 | `lean` | 0.85 | 1024 | every 2nd frame | 35% | near the boss only (any party) | ×0.6 | 24 / 20 |
| 0 | `floor` | 0.7 | 512 | every 2nd frame | 20% | the boss only | ×0.4 | 12 / 0 |

The pixel ratio is `min(devicePixelRatio, cap)`: on a 1× screen tiers 4 to 2 draw the same pixels and differ in
shadows and grass; on a 3× phone every tier is fewer pixels. Tier 2 is exactly what `?q=low` has always been, tier 4
what `?q=high` has been. The floor keeps the game readable: 70% scale under the crisp HUD (the HUD is its own canvas
and is never scaled), class colours, the boss's outline, real shadows for the dozen heroes at the boss and a soft spot
under the others, every effect. Pictures of all tiers: `perf.mjs --tiers 1 --out <dir>`.

Decided once at build time and not by the tier (`R.quality`, `ctx.quality`: `'high'` when the page starts at tier 3
or 4, else `'low'`): effect particle caps (`fx3d.js`), flame budgets (`world3d.js`), a level's own density (the
Clearing's flowers, the Low Wood's ferns, crops), and how much grass is scattered at all (a `low` build scatters
half, and the tier's share is taken of that).

### The governor

`createGovernor()` is fed the real length of every frame (the time between two `R.render()` calls; a hidden tab and
frames over 250 ms are thrown away) and answers with a tier now and then:

- frames are averaged over half-second buckets. A bucket is **slow** (mean over 20 ms: under 50 a second), **fast**
  (under 17.3 ms: 58 a second or better) or neither, and in between nothing moves;
- 2 s of slow buckets in a row: one tier down;
- 6 s of fast buckets in a row: one tier up, on probation. If it turns slow again within 10 s the step failed: back
  down, and the wait before the next try doubles (to 2 minutes at most). Three failed tries at the same tier make
  that tier the ceiling until the run moves to another level. A step up that holds for 30 s halves the wait again;
- after any change, while a level is being built, and when new models land, frames are ignored for 1.2 to 1.5 s;
- if it has gone all the way to the floor and the frame is still slow and not 15% shorter than where the slide
  began, the GPU is not what the frame is waiting for (a slow CPU, a 30 Hz screen): it goes back up to where it
  started and does not step down again for a minute (then 2, 4 … 10). Quality that buys no frames is not kept.

A vsync'd screen cannot show headroom, which is why stepping up is a probe with back-off rather than a measurement.
Worst case on a machine that sits between two tiers: three two-second dips in the first minute, then none.

Start: `high` on a desktop GPU, `low` on a phone (user agent, or a small touch screen), or wherever the last visit
settled (`localStorage endgame3d.tier`). Software GL (the test tools) is fixed at `low` with the governor off, so
tool pictures do not change under them; `?q=auto` turns it on there too.

### Manual override

- URL: `?q=auto | floor | lean | low | medium | high` or `?q=0..4`. A name or number holds that tier.
- Code or console: `__bh3.R.setQuality('lean')`, `R.setQuality('auto')`; `{ save: true }` keeps it for later visits
  (`localStorage endgame3d.q`). `R.qualityInfo()` → the tier in force, the frame time it sees, the ceiling, the log
  of its last 20 changes.
- `?fps=1` shows the tier, whether it is automatic, and the mean frame time beside the frame rate.
- There is no menu entry: the settings menu is the 2D game's module, which this port does not edit.

### Tests of the stepping

`node the-endgame-is-3d/tools/quality-test.mjs` (no browser): 18 checks on made-up frame times against a pretend GPU
whose frame time depends on the tier. A fast GPU never moves; a laptop that makes its frames at `low` settles there
after 2 + 2 s, probes upward at 13 s, 30 s and 59 s and then stops; a machine bound by pixels on a 1× screen goes to
`lean`; a phone goes to the floor and stays; nothing goes below the floor; a heavy moment then calm goes down and
comes back up; hitches, a hidden tab, 1.4 s dips and 55 frames a second (the dead band) move nothing; a 30 Hz screen
looks at the floor once, comes back to `high`, and looks again after 1, 2, 4 and 8 minutes; `min` and `hold()` are
respected. All pass.

`perf.mjs --tiers 1` drives the same thing through the real renderer with `R.feedFrame(ms)`: the pixel ratio went
1 → 0.85, the buffer 1187×667 → 1008×566, grass 2800 → 1962 → 1122 instances, and back, with no error.

## 4. Loading

| | before | after |
|---|---|---|
| before the title shows | 6.71 MB of GLB (30 files: boss, 10 heroes, riders, pets, 12 adds, `env.glb`, `props.glb`) | **6.51 MB** (29 files: the King now comes with the Castle) |
| behind the title | every level's files, **11.31 MB**, for everyone | `env_forest.glb`, **0.33 MB** (the Low Wood: a new run needs it next, and it gives the title a second level to cut to), plus the levels this browser has played before (from its cache) |
| a first-time visitor, to playing Level 1 | 18.02 MB of GLB fetched or on its way | **6.51 MB of GLB** (+0.33 MB behind the title) |

With the page's own files a first visit to playing Level 1 is 6.51 MB GLB + 4.10 MB JavaScript (three.js, the 2D
game's rules and shell, the 3D modules, every level module) + 0.02 MB of HTML and JSON = **10.6 MB uncompressed**,
measured with `perf.mjs --load` (fonts, the site's splash and sound are not in it). The dev server does not
compress. The GLBs gzip to about a third (the boot set 6.51 → 2.36 MB, all of them 18.02 → 5.76 MB): **check that production serves
`.glb` with `content-encoding`**; if it does not, that is the cheapest megabytes left.

Per level, fetched when it is entered (behind the LOADING card) or, normally, already while the Hoard before it is
open (`openStore` → `R.preloadNext(g)`):

| level | new files in campaign order | bytes | if jumped to directly (Continue on a new browser) |
|---|---|---|---|
| 1 Clearing | none (boot) | 0 | 0 |
| 2 Low Wood | `env_forest` | 0.33 MB (already fetched behind the title) | 0.33 MB |
| 3 Farms | `env_farms`, cow, pig, chicken | 0.85 MB | 1.17 MB |
| 4 Villages | `env_village`, villager, cart | 0.93 MB | 1.92 MB |
| 5 City Wall | `env_wall`, evil cow | 2.89 MB | 3.55 MB |
| 6 Inside the Walls | `env_city`, city folk, rat | 3.90 MB | 4.56 MB |
| 7 Castle | `env_castle`, `hero_king` | 2.27 MB | 6.50 MB |
| the Fens (secret) | `env_fen`, steer, minotaur | 0.34 MB | 0.34 MB |

The whole game is still 18.02 MB; a player who stops at Level 3 has fetched 7.69 MB of it.

How it works:

- `loadAssets()` (boot) takes every manifest file that is not a level's: `env_*`, `props_*`, `critter_*` and now
  `hero_king` are left out. Adds stay in: the title's fights call them up.
- `R.ensureLevel(id)` / `R.levelReady(id)`: the level module's `assets` plus `hero_king.glb` for the Castle.
- `R.preloadNext(g)`: the level after the one `g` is on, in the background (called when the Hoard opens; measured on
  the local server before the Low Wood joined the title's preload: ready 0.2 s after the Hoard opened, and leaving
  the Hoard did not wait). The Fens are entered
  without a Hoard, so they load behind the card (0.34 MB).
- `R.preloadKnown()`: called once when boot is done. The Low Wood, and every level this browser has **played**
  (`localStorage endgame3d.levels`, noted when a run is drawn on a level), in one batch so the scene is rebuilt
  once. Those are in the browser's cache, so a returning player's title cuts between all the levels he has seen and
  Continue does not wait.
- The title only plays levels that are loaded: `attractNext()` in `main3d.js` steers attract.js's own level roll
  (it answers the one `Math.random()` call that picks the level) to a level that is `R.levelReady`. Verified: 20 s of
  title on a fresh profile showed the Clearing and the Low Wood only and fetched nothing else. Before this, drawing
  a level that was not loaded made `render()` fetch it.
- Every batch of files that lands bumps `registry.epoch`, and the next frame rebuilds views and built levels from
  the registry. That hitch now happens behind the title, in the Hoard or behind the LOADING card, never in a fight.

## 5. Check after the pass

`check.mjs --level 1..8 --frames 1500`: exit 0 on all eight; no page errors, console errors, warnings, count
mismatches or kinds never drawn; Level 1's Hoard opens with its preview and leaving it lands in Level 2 in play
(levels 1, 2 and 7 were run once more on the final code). `quality-test.mjs`: all pass. Pictures looked at: the
bot's on every level, each tier on Level 1 and the Castle, frozen bodies against skinned ones side by side.

## 6. This machine's real GPU

`perf.mjs --gpu --live <level>`: headless Chrome on ANGLE/D3D11, an RTX 5070, vsync off, 1187×667, the game
running live with the garrison or a raid on screen, 3 s per tier. This is a fast desktop: it shows the renderer is
bound by the CPU here, not what a laptop does.

| scene | `high` | `low` | `floor` | renderer's share of a frame at `high` |
|---|---|---|---|---|
| Level 1, 40-man raid | 388 fps | 387 | 415 | sync 0.2 ms + draw 1.3 ms of 2.5 ms |
| Castle, garrison + raid (153 units) | 161 fps | 165 | 177 | sync 0.8 ms + draw 2.1 ms of 5.3 ms |
| Level 1, CPU slowed 4× (Chrome's throttle) | 88 fps | 90 | (noisy) | sync 1.1 ms + draw 4.8 ms of 11 ms |
| Castle, CPU slowed 4× | 12 fps | 12 | 13 | sync 5 to 7 ms + draw 13 to 27 ms of 45 to 80 ms |
| City, raid, CPU slowed 4×, 2× screen | 19 fps | 23 | 22 | sync 4 to 5 ms + draw 13 to 27 ms of 36 to 46 ms |

The throttled rows are rough (the throttle is uneven and other work was running on the machine), but they say one
thing clearly: on a CPU four times slower than this one, the busiest moments of the later levels are **bound by
JavaScript, not by the GPU**, and no quality tier changes that much. About half of such a frame is the renderer (its
sync and the CPU side of 250 to 450 draw calls) and the rest is the 2D game's own rules, which step up to six times
a frame once frames are slow, and the HUD canvas. The governor's last rule exists for exactly this case: it tries
the tiers, sees they buy nothing, and gives the quality back. What would help there is fewer draw calls (section 7,
first item), not fewer pixels.

## 7. Still heavy, and not done

- **Heroes are still three draws each** (body, outline hull, shadow), each with its own skeleton: 40 fighting heroes
  are about 120 of a frame's 300 to 400 calls, and the Castle's yard with the garrison in the fight is the worst
  case. The cure is instanced skinning (bone matrices in a texture, one draw a class); it was not attempted. The
  still-pose instancing above only covers those who are doing nothing.
- **Triangles are what the art is.** Level 1 shows 575k triangles of forest ring from its fixed camera (oaks are
  3 000 triangles, in the picture and again in the shadow pass) and a hero is 1 400 to 1 900 (×3 passes). A frame is
  0.8 to 1.3 million triangles at every tier above the floor. Fine for a laptop GPU; heavy for a phone. Needs lower
  detail models (a second, coarser LOD from Blender for far trees and for hero shadows), not code.
- **Level modules that map materials** (`opts.material`: the Low Wood's rows and ferns, crops) are not folded, and
  the Low Wood and the Villages still draw 150 to 200 instanced batches. Their modules could fold their own.
- **Effects** are not thinned by tier (particles are stateless and re-added every frame; thinning them by count
  flickers). Their caps are the build-time `low`/`high`. Pixel ratio is what cuts their cost at low tiers.
- **Shader compiling** no longer stops the page (2027-01-01). `R.warm(g, view)` hands a picture's shaders to the driver
  and waits without blocking: during the splash, behind a level's LOADING card, and before the title cuts to a level
  not drawn yet. It includes whoever is not in the scene yet (heroes, critters, adds, shots, the see-through boss), so
  something new that appears mid-fight with a shader of its own belongs in `cast()`. `tools/late.mjs` lists any shader
  that still arrives in play.
- **Not measured**: any laptop or phone GPU, memory on a phone, battery. A 15-minute play on one real mid-range
  phone and one integrated-GPU laptop with `?fps=1` would say whether the start tiers (`low` on phones) are right.

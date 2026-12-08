# Engine core: what it is and how to use it

Owner files: `js/render3d.js`, `js/assets3d.js`, `js/levels3d/index.js`, `js/levels3d/clearing.js`,
`js/levels3d/generic.js`. Created for others to take over: `js/boss3d.js` (boss agent), `js/world3d.js` (world agent),
`js/levels3d/<id>.js` stubs (level agents). Small changes made elsewhere: `fx3d.js` (`fx.layers`, `fx.begin`),
`main3d.js` (`__bh3.jump`), `tools/scenes.mjs`, `tools/check.mjs`.

Coordinates as before: 1 world px = 1 three unit, world x → X, world y → **Z** (south = +Z), height → +Y. A model
facing +X is yawed with `rotation.y = -face`.

## 1. The picture in one page

```
render3d.js   createRenderer3D(canvas, opts) -> R
  scene: lights, backdrop (sky, clouds, hills), levelsG (one Group per built level), one root Group per game state
  level entry  = levels3d module + map  -> ground plane + chunked instanced scenery (+ wrap copies)   [cached]
  game state   = everything kept for one game g: unit views (pools), boss3d, world3d, fx3d, camera    [WeakMap by g]
  per frame    : state for g -> level entry for g.map -> camera from g.cam -> L3.under -> boss.sync -> units ->
                 world.sync -> corpses, loot… -> L3.over -> fx.update -> renderer.render
```

Nothing is hung on `g`; nothing writes to `g`.

## 2. Renderer API (`R`)

| member | what |
|---|---|
| `R.render(g, view)` | draws game `g` on the main canvas. `view`: `{ cursor, mx, my (world px), calm, frozen, live, bare, titleK, crop }`. `bare`: no aim glow. `frozen`: effect time is `g.t`. `live`: animate on the wall clock (a game whose `g.t` does not run). `titleK` 0..1: Level 1's low title shot. `crop`: see renderTo |
| `R.renderTo(canvas2d, g2, view)` | draws another game into a 2D canvas (its own state, same GL context, same shaders). `view.crop = { x, y, w, h }` frames that world rectangle (e.g. the Hoard preview `{ x: 10, y: 28, w: 240, h: 135 }`); without it the 320×180 window on `g2.cam`. The picture is drawn into a corner of the GL canvas and copied out **at the start of the next `R.render()`** (or on the next animation frame if nobody calls render), so it costs no extra pass. `view.sync: true` copies immediately and repaints the main view (tools, one-off thumbnails). `view.after(ctx2d)` is called right after the copy, for the caller's own drawing over it (the Hoard preview's floating texts). Size comes from `canvas2d.width/height` (capped at the GL canvas size) |
| `R.reset(g?)` | forgets every view and effect state of the main game (or of `g`). Scenery is kept |
| `R.rebuild()` | everything is made again from the model registry (bumps `registry.epoch`) |
| `R.setSize(w, h, dpr)` | as before |
| `R.pick(clientX, clientY)` → `{ x, y }` or null | world px on the ground, through the **main** view's camera |
| `R.project(x, h, y[, g])` → `{ x, y, z }` | world → 320×180 overlay px, main view (`z > 1`: behind the camera). With `g`: through the camera of that game's own state (a `renderTo` picture) |
| `R.ensureLevel(id)` → Promise<string[]> | loads `LEVELS3D[id].assets` not loaded yet (files missing from `manifest.json` are skipped; never rejects) |
| `R.levelReady(id)` → bool | nothing of that level is still to fetch |
| `R.levels` | the `LEVELS3D` registry |
| `R.debugCam` | `{ x, y, dist, pitch, h, yaw }` or null: overrides the camera (tests) |
| `R.bossView(g?)`, `R.views(kind, g?)`, `R.stats(g?)` | of the main game, or of `g` |
| `R.debug()` | `{ states, levels: [{ key, chunks, batches, placed, tufts, tiles }], cam, seen, epoch }` |
| `R.setQuality(q, { save })`, `R.qualityInfo()`, `R.tiers`, `R.feedFrame(ms)` | quality tiers and the frame-time governor: see `docs/perf.md` §3. `R.quality` is still `'low' | 'high'`: what was decided at build time |
| `R.preloadLevel(id)`, `R.preloadNext(g)`, `R.preloadKnown()`, `R.knownLevels()`, `R.levelIdOf(n)` | background loading: `docs/perf.md` §4. `ensureLevel('castle')` also fetches `hero_king.glb` |
| `R.prof = {}` | tools: every frame fills it with the ms of each part of the sync (`under, boss, units, world, rest, over, fx, sync, draw`) |
| `actorKit` (export of render3d.js, not on `R`) | `{ fromModel, makers, tintView, animate, track, heading, HERO_K, kit }`: how heroes, pets, the rider, the horse and bodies are built and posed. They hold no state and sit at module level so `js/portrait3d.js` builds the same views the game does |
| `R.camera`, `R.fx` | getters: the main state's camera / fx instance. `R.renderer`, `R.scene`, `R.quality`, `R.glInfo` as before |

`render()` also starts `ensureLevel` by itself when it meets a level whose files are not loaded: placeholders show
until they land, then the level is rebuilt. Call `await R.ensureLevel(id)` behind a loading screen to avoid the pop.

## 3. Camera rules

- Default: the 2D screen. Window = `view.crop` or `{ x: g.cam.x, y: g.cam.y, w: 320, h: 180 }`. Camera target = the
  window's centre (plus a small bias `dz`), pitch 52°, FOV 30°, looking north, at the distance at which the whole
  window (feet, and heads 8 px up) is on screen between NDC `y ∈ [-0.76, 0.70]` (HUD bands) and `x ∈ ±0.99`. With
  `crop` the bands are ±1 and no head room. Fitted once per aspect and rectangle size (`fitRect`). At 16:9 this is
  about 370 px away: the window fills the width at its south edge; perspective shows about 140 px more beyond the top
  and about 70 px beyond each side at the top. No smoothing is added: `g.cam` is already eased by the rules, so
  `R.pick` is exact.
- Shake: from `g.shake` as before (off with `view.calm`).
- Follows the camera's **anchor** (default: the window's centre): the sun and its 500 × 380 px shadow box (moved in
  whole shadow texels), the sky dome, the hills, the clouds. Fog: `near = dist × 1.04`, `far = dist × 4.1`.
- A level module may change any of it in `camera(g, cam, ctx)`; `cam` arrives filled with the default:
  `{ x, z (look-at on the ground), dist, pitch, lookH, yaw, fov, aspect, dt (wall s), t (wall clock), view, crop,
  win { x, y, w, h }, anchorX, anchorZ, fogNear (null = default), fogFar }`. Mutate it. Level 1 does (its henge fit,
  gentle follow, title shot, anchor fixed at (160, 98), fog 380…1500) and returns early for `crop` and `m.plain`.
- `R.debugCam` wins over everything.
- Wrapping maps (`m.wrapW`, `m.wrapH`): the camera just follows `g.cam` (which runs on past the lap); the ground
  plane slides under the camera along a wrapping axis; the chunked scenery is drawn once per lap the camera can see
  (at most 3 per axis). Views do not turn or speed up when the rules move a thing by a lap (jumps over 200 px are
  ignored by `heading()` and `track()`).

## 4. Level modules: `js/levels3d/<id>.js`

`index.js` exports `LEVELS3D`, `level3dFor(mapOrId)`, `levelsReady` (Promise), `registerLevel3D(mod)`, `GENERIC`,
`LEVEL_IDS`. `clearing` and `generic` are static imports; `forest, farms, village, wall, city, castle, fen` are
imported dynamically from `./<id>.js` (a module that throws on import costs a warning and falls back to generic).
**To add a level, replace the stub `js/levels3d/<id>.js`; `index.js` needs no edit.** Every hook is called inside a
try/catch: one that throws is warned about once and not called again.

```js
export default {
  id: 'farms',
  assets: ['env_farms.glb', 'critter_cow.glb'],   // fetched by R.ensureLevel('farms'); names as in assets/manifest.json
  chunk: 256,                    // optional: size in px of the scenery chunks (clearing uses 4096 = one chunk)
  palette: {                     // optional, any subset; defaults shown
    background: '#cfe0e6', fog: '#d6e6e0', sky: ['#6aa6d8', '#9ec9e2', '#e9f0e2'],        // [top, mid, horizon]
    hemi: ['#cfe6f5', '#6f8f45', 1.18], sun: ['#fff0cc', 2.72], fill: ['#b8d4ff', 0.45],  // [sky, ground, k] [col, k]
    beyond: '#2d4a3e',           // what the ground fades to past the map's edges
    hills: true, clouds: true, cloudShadows: 1,
    // dust, leaves, …: free for world3d/fx to read through ctx.level().palette
  },
  cacheKey(m) {},                // optional: return a string if two maps of this level with the same string have the
                                 // same static scenery (then the built level is reused). Default: per map object
                                 // (patrol maps: per seed)
  ground(m, ctx) {},             // -> { key, uniforms, fragmentHead, color [, vertexHead, vertexBegin, light] } for
                                 //    patchWorld, or a THREE.Material, or nothing (generic meadow)
  decorate(m, ctx) {},           // static scenery, once per built map: ctx.place(...), ctx.add(...)
  grass(m, ctx) {},              // once per built map: ctx.scatterGrass(...) and/or ctx.tuft(...); omit for no grass
  under(g, ctx, dt, t) {},       // every frame before the boss and units are synced
  over(g, ctx, dt, t) {},        // every frame after everything else is synced, before fx.update
  camera(g, cam, ctx) {},        // optional: change the default framing (§3)
  dispose(ctx) {},               // the built level is being dropped: free what ctx.add()ed things own
  props: {}, critters: {}, adds: {}, corpses: {},   // read by world3d.js, not by the core (see docs of the world agent)
};
```

`dt` in `under/over` is game seconds since this game's last frame (0 while paused); `t` is effect time (`g.t` when
`view.frozen`, else a wall clock).

### The ground block

`ground()` returns code for `patchWorld`. In `color` you get `vec2 p` (world px: `p.x` = world x, `p.y` = world y) and
`vec3 c`, which you assign; `eg_hash`, `eg_noise`, `eg_fbm`, `uTime`, `uWind` are available. The engine adds the
fade to `palette.beyond` beyond `m.w × m.h` (no fade along a wrapping axis) and writes `diffuseColor.rgb = c`. Also
declared for you: `uniform vec4 uEgMap` (`m.w, m.h, fadeX 0|1, fadeY 0|1`). `key` must differ between different
shader texts of one level; `programKey` (optional) names a shader text shared by several levels so it compiles once.
The ground material of a dropped level is deliberately not disposed (its program would be recompiled at the next
cut); textures made with `ctx.mask` are. The plane is `(m.w + 3200) × (m.h + 2600)`, flat at Y = 0. `generic.js` exports
`MEADOW_COLS`, `MEADOW_HEAD`, `MEADOW_GLSL` (the Level 1 meadow without path or flowers) to paint under your own
roads and fields. Return `fade: false` to leave the fade to `palette.beyond` out (a block that paints its own
country past the edges); `ctx.mask(fn, { cell, w, h })` bakes a `THREE.DataTexture` (RGBA8, linear, repeats on wrapping
axes) from `fn(x, y) -> [r, g, b, a]` in 0..1 sampled every `cell` px (default 2) — sample it with
`texture2D(uMask, p / uEgMap.xy)`.

### `ctx` (one per built level)

Static (always there):

| member | what |
|---|---|
| `THREE, models, toon, patchWorld, cloneMat, sway, instanceModel, hash, PAL, quality, SHARED, W, H` | engine helpers (`sway(mat, height)` makes a material bend in the wind; `quality` is `'low' \| 'high'`) |
| `kit` | `{ part, grp, geo, sphere, sphereLo, cyl, cone, box, capsule, matKit, col }` placeholder builders |
| `m` | the map (`g.map`) this level was built for |
| `group`, `tile` | the level's Group, and the Group of chunked scenery inside it (repeated per wrap lap) |
| `state` | `{}` for the module's own per-build state |
| `has(name)` → bool | is there a model `models.env[name]` or `models.props[name]` |
| `model(name, ph?)` → Object3D or null | that model, else the built-in placeholder (Level 1 names), else a box if `ph = [w, h, d, colour]` is given |
| `place(name, t, opts?)` | one more static copy of model `name`. `t = { x, y, h?, rot?, s?, sx?, sy?, sz? }` (world px; `rot` about Y, radians). `opts = { shadows = true, group, key, material: src => mat, outline: Material, ph: [w, h, d, colour] }`. Placements with the same `name + group + shadows + key` form a batch; the first `opts` object of a batch is used. `material` maps each source material once per group; `outline` adds an instanced hull with that material |
| `add(obj, { tiled = true })` → obj | adds your own Object3D (tiled: inside `tile`, so it repeats with the wrap; call it in `decorate`, before copies exist) |
| `tuft(t)` | one grass tuft `{ x, y, rot, s }` |
| `scatterGrass(density, { rate = 0.037, side = 70, top = 140, bottom = 70, size = 1 })` | jittered-grid tufts over the map plus margins (wrapping axes: exactly one lap); `density(x, y, m) -> 0..1`; `rate` tufts per px² at density 1 (halved on low quality) |
| `materials(group)` → Material[] | the materials `place(..., { group, material })` made, to animate in `under()` |
| `per(g)` → object | a scratch object per game (camera easing and the like) |
| `mask(fn, opts)` | see above |

`ctx.g` is also set while the level is **built** (`ground`, `decorate`, `grass`): the game that first showed the
map, so static scenery can be placed against `g.props`. (A built level can be shared by another game on a map with
the same `cacheKey`.) A level shown before its files have landed is built twice; the "placed models that are not
loaded" warning is only given when the files are all here.

Set every frame before `under`, `over`, `camera`: `ctx.g`, `ctx.view`, `ctx.clock` (wall seconds of this game's
state), `ctx.glow` (`add(x, h, y, hex, alpha, size)` soft points), `ctx.fx` (fx3d's layers, §7, or null),
`ctx.camera` (THREE camera), `ctx.project(x, h, y)`, `ctx.seen` (`{ x0, y0, x1, y1 }` the ground the camera sees).

Flush (performance pass, `docs/perf.md` §2): a placed model whose materials are the plain shared toon ones is
folded into **one** geometry with the material colours in its vertex colours (one draw a model instead of one a
material; not for batches with `opts.material`); a batch of more than 36 000 triangles is cut up by position so its
pieces can be culled; a model under 1.6 px tall casts no shadow; grass batches are in a scattered order so a lower
tier draws a prefix of them.

Flush: after `decorate` and `grass`, placements are bucketed into chunks of `chunk` px (chunk 0,0 is centred on the
origin) and become one `InstancedMesh` per chunk × mesh of the model, each with its own bounding sphere, so three's
frustum test drops chunks that are off screen and outside the shadow box. Grass uses `grass_tuft_1..3` by turns,
with the sway material. A name with no model and no placeholder is skipped with one warning.

Cost: a level is built when a game first shows a map (`decorate` + flush: keep it under ~10 ms; attract mode makes a
new game on a new level every 2–5 s). Up to 4 built levels are kept; one is reused when `cacheKey(m)` matches.

## 5. Assets (`assets3d.js`)

- `models = { boss, heroBase, hero: {}, rider, horse, pet: {}, env: {}, props: {}, critter: {}, add: {}, extra: {} }`.
  A record is `{ scene, clips, file, prefix? }`.
- Routing by file name (without `.glb`):

| file | goes to | notes |
|---|---|---|
| `boss` | `models.boss` | not merged |
| `hero_<class>` (incl. `hero_king`) | `models.hero[class]` | skinned parts merged |
| `hero` | `models.heroBase` | |
| `rider`, `horse`, `pet`, `voidwalker`, `imp`, `pets` | as before | merged |
| `env`, `env_<level>` | `models.env[objectName]` | split by top-level object; x/z zeroed, y, rotation, scale kept |
| `props`, `props_<level>` | `models.props[objectName]` | same |
| `critter_<kind>` | `models.critter[kind]` | merged |
| `add_<kind>` | `models.add[kind]` | merged |
| anything else | `models.extra[name]` | |

  Names in `env`/`props` are global: a later file's object replaces an earlier one of the same name. Scenery lookups
  (`ctx.place`, `ctx.model`) try `models.env[name]`, then `models.props[name]`.
- `loadAssets(onProgress, files?)`: boot. Without `files`: every manifest file **except** `env_*`, `props_*`,
  `critter_*` and `hero_king` (those belong to levels; the King comes with the Castle). With `files`: just those. Resolves with the files loaded now.
- `loadFiles(files, onProgress)`: loads those that are in the manifest and not loaded; safe to call repeatedly and
  concurrently; a file that fails is warned about, skipped and not retried. `filesReady(files)` → bool.
  `manifest()` → Promise<Set>.
- `registry = { epoch, loaded: Set, failed: Set }`. `epoch` goes up once per batch that loaded something; render3d
  then drops all views and built levels and makes them again from the registry.
- `assets/manifest.json` is written by `node the-endgame-is-3d/tools/manifest.mjs` (check.mjs runs it). A GLB not in
  it is never requested.

## 6. Several games at once

All per-game renderer state (unit view pools, the boss view, world3d, fx3d with its lights, camera, clocks, which
level it stands in) is one **state**, found by the game object in a WeakMap. Up to 4 states exist; a fifth game
takes over the state drawn longest ago (never the main one). Spare views (heroes, pets, critters… by kind) are
shared by all states: a state not drawn for 1.5 s hands its views back, and the next game's units reuse them. Switching between
games that have a state costs nothing. Built levels are shared between states and cached (§4).

- `R.render(gA)` then `R.render(gB)` on later frames: two states, each keeps its views.
- `R.renderTo(canvas, g2, view)`: §2. One WebGL context for everything.
- The title's attract mode (a fresh `createGame` + `jumpToLevel` every 2–5 s) works by just calling
  `R.render(attract.g, { bare: true })`: each new game builds its level (cached per level module's `cacheKey`).
  Measured: see "Verification".

### Heroes in a crowd

A hero is three draws (body, outline, shadow). `syncUnits`: one outside what the camera sees (40 px margin; not
on wrapping maps) gets no view at all; with more than 36 units on the map those further than 120 px from the boss
lose their outline, and with more than 60 those further than 190 px their cast shadow (posted guards at 0.6 of
both distances). The Castle's first view went from about 680 to about 415 draw calls; a fight in the yard with
the whole garrison in view is still about 600.

Since the performance pass (`docs/perf.md`): a hero whose cast shadow the rule has taken away gets a soft dark spot
instead (all of them one instanced draw); the two lowest quality tiers apply the rule to any party at shorter
distances, and the lowest draws no outlines but the boss's (the others' outlines are on camera layer 1). A body that
has finished its death clip is an instance of its class's frozen pose (`corpsePose`), not a skinned view.

## 7. boss3d.js, world3d.js, fx layers

**boss3d.js** (extraction, no behaviour change; documented at the top of the file): `createBoss3D(ctx)` →
`{ sync(g, dt, t), view(), object(), mouth(g), onBack(lx, ly, localYaw, sink, outP, outQ), backTop(), reset() }`;
exports `BOSS_K`, `BOSS_HIT`, `BOSS_CLIP`, `BOSS_PACE`, `bossHook`, `bossPlaceholder`. render3d keeps
`hooks.boss = bossHook` and `HIT.boss = BOSS_HIT`. `ctx = { THREE, models, PAL, kit, actors, glow, count, hooks,
fromModel, tintView, animate, track }`. The view is still keyed on `[look.fur, look.cow]` (`lookKey` in the file);
the back-height grid is cached per `models.boss` record.

**world3d.js** (stub): `createWorld3D(ctx)` → `{ sync(g, dt, t), reset(g), dispose() }`, one per game state, called
after the units and before the corpses. The stub draws adds (`models.add[kind]` or the old placeholder; the old
`v.body` crash is fixed; `hooks.add(a, g, st)` is used if someone defines it), critters (`models.critter[kind]` or a
blob; `hooks.critter`) and props as instanced toon boxes of their footprint. `ctx = { THREE, models, PAL, quality,
kit, actors, effects, glow, count(kind), hooks, view(obj, kind, make), fromModel(rec, opts, fallback, k),
tintView(v, opts), animate(v, want, dt), track(v, x, y, g, atk), heading(v, x, y, tx, ty, dt, rate), boss, camera,
level() -> current level module, levelCtx() -> its ctx, fx() -> fx layers or null, fxApi() -> the fx instance }`.
Views made with `ctx.view()` are pooled, swept and cleared by render3d.

**fx layers**: `fx.layers = { NORM, ADD, DEC, DECA, FLAMES, C, cells: { SOFT, PUFF, … }, decals: { D_RING, … } }`
and `fx.begin()`. render3d calls `fx.begin()` before `L3.under`, so a level's `under/over` and `world3d.sync` may
add to the layers (`ctx.fx.NORM.add(...)`); `fx.update()` then adds its own and ends them. `ctx.fx` is null if the
fx module has no `begin` (then nothing added would survive).

## 8. How to test a level

Dev server: `PORT=3151 node tools/dev.mjs` from the worktree root. Then:

- `node the-endgame-is-3d/tools/scenes.mjs --out <dir> --port 3151 --only level5` (or `wall`; `level2 … level8`,
  8 = the secret level): jumps there, walks the scroll direction, spawns a 5-man, saves `<scene>-a.png` and
  `<scene>.png`, prints map size, `g.cam`, where the boss lands on the overlay, and what was built.
  `--only hoard` shows `renderTo` with the Hoard preview; `--only attract` cuts through ten games on different levels
  and prints build times.
- `node the-endgame-is-3d/tools/check.mjs --url http://localhost:3151/the-endgame-is-3d/ --level 5 --frames 1500
  [--shots <dir>]`: a bot plays the level (goes for the nearest hero, else the nearest prop or critter, else along
  the scroll; all abilities); exit 1 on any page error, console error, HTTP ≥ 400 or a kind never drawn.
- In the page: `await __bh3.jump(n)` (1..7, 8 = secret), `__bh3.R.debugCam = { x, y, dist, pitch, h, yaw }`,
  `__bh3.R.debug()`.

## 9. Verification (2026-12-07, headless Chrome on SwiftShader, 1280×720)

- Level 1 before/after (`scenes.mjs` title, start, fight, breath, raid40, close, corpses, climb; reference shots
  taken before any change): same framing, henge, trees, grass, light and shadows; with the old `boss.glb` the empty
  field was 154 draw calls / 0.90 M triangles before and after. (Runs differ only by the random seed's flower drifts
  and the cloud phase. The boss in later shots differs because the boss agent replaced `boss.glb` meanwhile.) The
  real title shot (`titleK = 1`) still shows hills, clouds and forest.
- `check.mjs` on Level 1: no errors, no count mismatches, DEMO COMPLETE card works.
- `check.mjs --level 2 … 8 --frames 1500`: every level loads and runs with no page errors (placeholder world).
- Camera: on levels 2–8 the boss projects to overlay x ≈ 160–163; the 2D window's corners project to
  (42, 35) (278, 35) (4, 155) (316, 155) on the 320×180 overlay at 16:9.
- Wrap: level 5 walked to the seam (x 1266 of 1284): two tiles drawn, no gap; the fen draws four tiles.
- `renderTo`: the Hoard preview (`createDemo`) into a 480×270 canvas with the crop, main game untouched
  (`scenes.mjs --only hoard`).
- Attract-style cuts (`scenes.mjs --only attract`; SwiftShader): building a level's scenery 2–14 ms; first frame on
  a level already visited this session 11–18 ms; the **first** visit to each level 0.6–1 s, all of it the one-off
  compile of that level's ground shader (and its GLB fetch). Levels that return the same `programKey` from
  `ground()` share one program (the generic meadow does).

Known gaps: the first cut to each level stalls once for its shader compile (could be warmed at boot with
`renderer.compileAsync` once the level modules exist); skinned critter views are one clone each (a village's 105
villagers cost a visible hitch the first time: world3d should instance the many-of-a-kind ones); spare views are
shared between game states, so later cuts reuse them.

## 10. Needs from others

- **fx agent**: keep `layers` and `begin` in what `createFx` returns (and keep `update()` skipping its own
  `begin()` when `begin()` was called). `createFx(scene, helpers)` is now called once **per game state** with a
  Group as `scene` and a stand-in `helpers.renderer` whose `domElement.height` is the height of the viewport being
  drawn; do not keep module-level state that assumes one instance. Stateful fx (scorches, footfall dust) may assume
  one game per instance.
- **boss agent**: owns `boss3d.js`. To key the view on the whole look, change `lookKey`; `onBack`/`backTop` should
  then use the visible parts. Keep the interface in the file header.
- **world agent**: owns `world3d.js`; replace the stub's body. Count what you draw with `ctx.count('prop')`,
  `ctx.count('critter')`, `ctx.count('add')` (check.mjs wants `add` exact, `prop` and `critter` at least once when
  present). Critter corpses are still skipped by render3d's `syncCorpses` (`if (c.critter) continue`): draw them in
  `world3d.sync`.
- **level agents**: replace `js/levels3d/<id>.js`. List your GLBs in `assets`. Dress about 140 px beyond the top and
  70 px beyond the sides and bottom of the map. Keep `decorate` cheap and give a `cacheKey` if you can.
- **shell agent**: `__bh3.jump(n)` is what the tools call (they fall back to `__bh3.level(n)`); please keep one of
  them, and `R.reset()` after a jump. `R.render(g, view)` no longer needs `titleK` unless you want Level 1's title
  shot. `R.rebuild()` after `loadAssets` is still fine but no longer needed.

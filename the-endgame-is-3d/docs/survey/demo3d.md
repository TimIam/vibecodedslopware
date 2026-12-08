# Survey: the existing 3D demo (`the-endgame-is-3d/`)

Read-only survey of the Level 1 demo as it stands on branch `endgame-3d`, written for the builders who will port the
rest of the game. Line numbers are for the files as of this survey (render3d.js 2064 lines, fx3d.js 1173,
assets3d.js 435, hud.js 286, main3d.js 423). three.js is r187, vendored at `vendor/three/` (import map in
`index.html`: `three` → `build/three.module.js`, `three/addons/` → `examples/jsm/`; only GLTFLoader, SkeletonUtils and
BufferGeometryUtils are vendored).

Coordinates everywhere: 1 world px = 1 three unit; world x → X, world y → **Z** (south = +Z), height → +Y. A model
facing +X at rest is yawed with `rotation.y = -face` where `face = atan2(dy, dx)` in world space.

---

## 1. Architecture map

### 1.1 Files

| file | role | exports |
|---|---|---|
| `index.html` | page shell: `<canvas id="view">` (WebGL) under `<canvas id="hud" width=320 height=180>` (pixelated overlay, `z-index:2`), two CSS gradients on `#stage::before/::after` (cool haze top, warm vignette), cards `#title #paused #over #done #nogl #soundGate`, `#loadBar` | none |
| `js/main3d.js` | trimmed copy of the 2D `main.js`: sound gate, title, play, pause, game over → respawn, DEMO COMPLETE; input; fixed step; test hooks | none (module side effects; `window.__bh3` on localhost) |
| `js/render3d.js` | the three.js scene that mirrors `g` each frame | `HIT`, `hooks`, `createRenderer3D(canvas, opts)` |
| `js/fx3d.js` | the effects layer (particles, decals, flames, telegraphs, slashes, drains, leash line, lights) | `createFx(scene, helpers)` |
| `js/assets3d.js` | GLB loading, model registry, toon materials, outlines, instancing | `BASE`, `HERO_CLASSES`, `PET_KINDS`, `models`, `SHARED`, `gradientMap`, `GLSL_NOISE`, `patchWorld`, `toon`, `addOutline`, `mergeSkinnedParts`, `clipKey`, `loadAssets`, `instantiate`, `cloneMat`, `instanceModel` |
| `js/hud.js` | copy of the 2D HUD drawn on the 320×180 overlay, plus world-anchored text projected from 3D | `W`, `H`, `drawBlood`, `drawHud`, `drawCursor`, `HEAD`, `drawWorldText`, `view3d` |

Imports from the 2D game (never edited): `world.js` (`createGame, step, W, H, LANE, LEASH, CLASS, zoneFace, beamEnd,
destRock, sigilGlow, mouthAt, pathNearest, pathDist, RAID_LAPS, FINAL_LAPS, SLOT_KEYS, KEY_HINT, spaceKey`),
`art.js` (`PAL, coatRamp, hash, drawText, textWidth, ICONS`), `audio.js`, `music.js` (`setScene`), `appearance.js`
(`currentLook, bossName`), `debug.js` (`isSecretName`), `controls.js`.

### 1.2 main3d.js

- L20-23 `R = createRenderer3D(view, { quality })`; `?q=low|high` forces quality.
- L43-51 state: `g = fresh()` (`createGame(undefined, currentLook())`), `mode` ∈ `title | play | paused | over | done`,
  `DT = 1/60`, `frozen`, `titleK` (1 on the title's wide shot, eases to 0 over 1.4 s, L377).
- L53-95 sound gate (`soundBlocked`, `soundGate`), then `audio.setStage('title')`.
- L98-108 `loadAssets(progress)` → on success `R.rebuild()`; Start is disabled until done.
- L112-192 input: `keys`, `mouse`, `press`; `refreshAim()` L156 calls `R.pick(clientX, clientY)` → `aim = {x, y}`;
  `readInput()` L164 returns `{ mx, my, ax, ay, press, hold: { slot0 } }` (controller: `TURN = 3.4`, `AIM_AT = 40`).
- L199-217 flow: `start(next)` (calls `audio.setStage(1, 1)`, hard-coded to stage 1), `begin`, `newRun`, `respawn`,
  `pause`, `resume`. L235 `gameOver()`, L259 `demoDone()`.
- L295-303 `drain()`: `g.events` → `'over'` → gameOver; **`'store'` or `'won'` → `demoDone()`** (this is where the 2D
  game opens the Hoard / moves to the next level); `'stage' | 'cowunlock' | 'newmap'` are swallowed; everything else is
  `audio.play(e)`.
- L308-318 `fit()`: stage is the largest 16:9 (W:H) box in the window under the 52 px top bar; `R.setSize(cssW, cssH, dpr)`.
- L322-339 `paint()`: `R.render(g, { cursor, mx, my, calm, titleK, frozen, live: mode === 'title' })`, then on the HUD
  canvas `drawWorldText(hctx, g, R.project, g.look)`, `drawBlood`, `drawHud`, `drawCursor`.
- L372-393 `frame()`: pad poll, accumulator loop `step(g, readInput(), DT)` + `drain()`, `audio.setCombat(...)`, `paint()`.
- L397-423 `window.__bh3` (see §5.5).

What it does **not** have (all needed for the full game): the Hoard/store, appearance/Phenotype screen, saves,
level select, the intro/ending scenes (`g.scene`, `createEnding`), New Game+, achievements/tallies (deliberately off,
L197), touch controls, `audio.setStage` for other levels, the `'newmap'`/`'stage'` events.

### 1.3 render3d.js

Module level:

- L32-38 `HIT`: hit frames the clips were authored to: boss `swipe 0.22, tail 0.22, stomp 0.85, ice 0.85, breath 0.45,
  roar 0.35, summon 0.35, beam 0.35`; heroes `melee 0.375`, `ranged 0.44`; pets `pet 0.3, voidwalker 0.33, imp 0.43`;
  rider `stab 0.42`.
- L41 `PACE` (px/s each loop was made for): `boss 23, evade 25.3, hero 3.4, run 5, rider 6, horse 15, pet 6, imp 4,
  voidwalker 6`; L42 `paced(pace, nat, lo, hi)` = clamped `pace / nat` → clip timeScale.
- L43 `BOSS_CLIP`: act kind → clip: `swipe→swipe, tail→swipe, stomp→stomp, ice→stomp, breath→breath, roar→roar,
  summon→roar, beam→roar, shake→shake`.
- L45-109 `hooks` (exported, replaceable): `boss, hero, pet, rider, horse` (see §1.6).
- L114-125 `leashRing(m, leash, step)`: stadium round a straight horizontal A–B.
- L129-146 shared placeholder geometry (`geo`, `sphere`, `cyl`, `cone`, `box`, `capsule`, `part`, `grp`), L149 `matKit`.
- Placeholders (primitive stand-ins used when a GLB slot is empty): `bossPlaceholder` L155, `heroPlaceholder` L199,
  `petPlaceholder` L259, `horsePlaceholder` L290, `riderPlaceholder` L308, `addPlaceholder` L327 (the only art the
  adds have: gnasher, spitter, necro, skeleton/skel_*), `corpsePlaceholder` L447, `lootPlaceholder` L1558,
  `envPlaceholder` L492.
- L349-366 `stoneOutline()`, `footMat()` (henge outline + contact shadow blob); L370 `splatTexture()` (blood alpha).
- L394-445 dead bodies: `deadColor`, `shutEyes`, `foldAway`, `deadGeometry(geo, role)` (cached per source geometry in a
  WeakMap; uses `geo.userData.roleRanges` from `mergeSkinnedParts`), `closeEyes(scene)`.
- L542-610 `groundMaterial(m)`: one toon material whose fragment paints meadow, path, treeline AO, wildflowers and the
  forest floor outside the field. L613-652 `grassMaterial`, `sway(mat, height)`, `grassGeo` (fallback 5-blade tuft).
- L654 `skyDome()` (radius 2600, 3-colour gradient `#6aa6d8 / #9ec9e2 / #e9f0e2`), L669 `cloudGroup(seed)`.
- L684-797 fallback effect materials: `fireMat`, `teleMat`, `slashMat`, `glowPoints(cap)`.

`createRenderer3D(canvas, opts)` L801-2064, internals:

| lines | what |
|---|---|
| 802-808 | `WebGLRenderer({ antialias, powerPreference: 'high-performance' })`, `PCFShadowMap`, sRGB; `quality` = `'low'` if the GL renderer string matches `swiftshader|llvmpipe|software`, else `'high'` |
| 810-813 | scene background `#cfe0e6`, `Fog(#d6e6e0, 380, 1500)`, `PerspectiveCamera(30°, 16/9, 5, 6000)` |
| 817-831 | lights (see §1.8) |
| 833-844 | sky dome, 7 cloud groups, 26 far hills |
| 847-869 | layer groups `world` (scenery; child `level` rebuilt per map), `actors`, `effects`; `glow = glowPoints(2400)`; the instanced blood pools (`BLOOD_CAP = 256`) |
| 874-1030 | `buildLevel(g)` |
| 1035-1059 | view pools: `view(obj, kind, make)`, `sweep()`, `clearViews()` |
| 1062-1105 | `fromModel(rec, opts, fallback, k)`; `BOSS_K = 0.84`, `HERO_K = 1.15`, `CLIMB_K = 1.25`; `makers` |
| 1108-1143 | `tintView(v, { flash, char, alpha, tint, tintK, glow, dead })` |
| 1146-1167 | `animate(v, want, dt)` |
| 1170-1195 | `track(v, x, y, g, atk)`, `heading(v, x, y, tx, ty, dt, rate)` |
| 1204-1289 | `syncBoss` |
| 1292-1300 | `bossBack()`, `mouth(g)` |
| 1302-1347 | `syncUnits` |
| 1352-1403 | `backHeight`, `backBones`, `onBack` (rider on the boss's back) |
| 1405-1476 | `syncRider`, `syncHorse` |
| 1478-1489 | `syncAdds` |
| 1491-1539 | `syncCorpses` |
| 1541-1555 | `syncGhosts` (fallback; fx3d handles ghosts) |
| 1557-1595 | `lootPlaceholder`, `syncLoot` |
| 1597-1864 | fallback `syncBolts, syncFires, syncRings, syncSlash, syncTelegraph, syncBreath, syncParts, syncDrains, syncMarker`, and **`syncRare`** (always runs: `g.balls`, `g.ice`, the Lightning Beam, `g.ashes`) |
| 1868-1964 | camera: `cam`, `fitCamera`, `sceneryFrusta`, `placeCamera` |
| 1968-1974 | `fx = createFx(scene, { THREE, toon, SHARED, PAL, camera, renderer, quality, at, mouth, bossObject })`; `H_(name)` = `fx.handles.has(name)` |
| 1978-2029 | `render(g, view)` |
| 2031-2063 | `api`: `debugCam, renderer, scene, camera, quality, fx, glInfo, render, reset(), rebuild(), setSize(w, h, dpr), pick(cx, cy), project(x, h, y), bossView(), views(kind), stats()` |

### 1.4 Per-frame flow (`render(g, view)`, L1978-2029)

1. Clocks: `dt` = wall-clock (≤ 0.1), `clock += dt`; `t = view.frozen ? g.t : clock`; `adt` = game-time delta
   (`g.t - lastGT`, 0 on a new `g`) unless `view.live` (title) → characters animate on **game time**, so a pause or a
   test step holds/jumps them exactly; the title breathes on the wall clock.
2. `if (levelFor !== g.map) { buildLevel(g); levelFor = g.map; clearViews(); }` — scenery is keyed on the **identity of
   `g.map`**, so `nextMap()` rebuilds everything.
3. `SHARED.uWind` ← `g.map.wind` (default `(6, -3)`), `SHARED.uTime` ← `clock`.
4. Camera: refit when aspect or map changed (`fitCamera`), then `placeCamera(g, view, dt)`.
5. Clouds drift (`x += wind.x * dt * 2`, wrap at 1800 by −2900); henge evade glow (L2001-2004).
6. `glow.begin()`, then: `syncBoss`, `syncUnits` (→ `syncRider` → `syncHorse`), `syncAdds`, `syncCorpses`, then each
   fallback sync **only if fx3d does not handle it** (`handles` = `fires, rings, slash, telegraph, parts, bolts, drains,
   ghosts, marker, breath`; so in practice only `syncLoot` runs, plus loose horses from `g.parts` via `syncHorse`),
   `syncRare`, the aim-point glow, `glow.end()`.
7. `sweep()` removes views whose object was not seen this frame (free list ≤ 60 per kind).
8. `fx.update(g, dt, { t, calm, mx, my })`, point-size uniform, `renderer.render(scene, camera)`.

State of `g` that is **never read** by the 3D view today: `g.cam`, `g.props`, `g.critters`, critter corpses
(`syncCorpses` skips `c.critter`, L1494), `g.shots`, `g.stuck`, `g.water`, `g.scene`, `m.wrapW/wrapH`, `m.w/m.h`,
`m.theme`, `m.pts` (curved paths), `g.look.head/horns/neck/back/tail/limbs/legs`, prop fires (`p.burning`).

### 1.5 GLB loading, registry, instancing (assets3d.js)

- `models` L44: `{ boss, heroBase, hero: {}, rider, horse, pet: {}, env: {}, props: {}, extra: {} }`. A record is
  `{ scene, clips, file, prefix? }` (L285).
- `loadAssets(onProgress)` L309: fetches `assets/manifest.json` (array of file names), loads all in parallel; never
  rejects (a bad file warns and stays a placeholder). Routing by file name (L327-336): `boss`, `hero`,
  `hero_<class>`, `rider`, `horse`, `pets` (split by top-level object with clip-name prefixes), `pet|voidwalker|imp`,
  `env` and `props` (**split by top-level object name** via `split()` L290: each child's x/z zeroed, y kept, wrapped in
  a named Group → `models.env[name]`, `models.props[name]`), anything else → `models.extra[<file name>]`.
- Before conversion, files matching `/^(hero(_\w+)?|rider|horse|pet|voidwalker|imp)$/` go through
  `mergeSkinnedParts(scene, { keep: ['flame'] })` L211: all non-emissive primitives of one skeleton are merged into one
  SkinnedMesh named `body` with the material colour baked into vertex colours; emissive or `keep` roles stay as
  separate groups of the same geometry. Records `geometry.userData.roleRanges = [{ role, start, count, baked }]`.
  Sets `frustumCulled = false`. **The boss is not merged** (12 primitives → 12 SkinnedMeshes, so each role can be tinted).
- `convert(root)` L196: every material → `toToon()` (L174): a shared `MeshToonMaterial` per `name|color|emissive|vc|map`
  key, `userData.role = baseRole(name)` (`"cloth_main.001"` → `cloth_main`); `castShadow = receiveShadow = true`.
- `instantiate(rec, { outline, tint, prefix, only })` L351: `SkeletonUtils.clone` if skinned; **clones every material
  per instance** (`cloneMat`, keeps `onBeforeCompile`) and stores `userData.base = { color, opacity, transparent,
  emissive }`; `tint` is `{ role: colour }`; `only: { others: [...] }` hides objects whose name starts with
  `<other>_` (for a single `hero.glb` with per-class pieces); optional inverted-hull outline; an `AnimationMixer` and
  `byName` map keyed by `clipKey(name, prefix)` (`"Armature|walk"`, `"boss_walk"`, `"walk.001"` → `walk`). Returns
  `{ scene, mats, mixer, byName, cur, curName, mouth, play(name, o), has(name) }`; `mouth` =
  `scene.getObjectByName('mouth')`.
- `play(inst, name, { loop, speed, fade, restart, alt })` L392: falls back through `alt`, crossfades
  (`crossFadeFrom(cur, fade)`), one-shots `LoopOnce + clampWhenFinished`.
- `instanceModel(root, transforms, { shadows })` L412: one `InstancedMesh` per mesh in the model;
  `transforms = [{ x, y (world), h, rot, s | sx, sy, sz }]`. Static: matrices are written once. Shares the source
  geometry and (shared toon) material.

### 1.6 Views, pools and clip selection

`view(obj, kind, make)` keeps a `Map(obj → view)` per `kind` string (`'hero:mage'`, `'pet:imp'`, `'rider'`, `'horse'`,
`'add:gnasher'`, `'corpse:warrior'`, `'loot:sword'`, `'ghost'`, `'arrow'`, `'fire'`, `'ring'`, `'slash'`, `'ice'`,
`'ash'`). A view is `{ root, inst?, mats, placeholder?, st, f, fresh, k, ... }`; `st` is per-view state (`track`:
`pace` px/s smoothed on game time, `cycle` attack counter; `heading`: smoothed `yaw`).

`animate(v, want, dt)` L1146 applies a hook result `{ clip, loop, speed, alt, key, at, sync, soft, fade }`:

- `soft` + a running one-shot → leave the one-shot (follow-through);
- a new `key` restarts a one-shot; `at` seeks into it (so the blow lands on the game's damage frame);
- `sync` pins `clip.time` to a value (boss abilities follow `b.act.t`).

Hooks (L45-109), in priority order:

- **boss**: `dead → death`; `b.act.kind` in `BOSS_CLIP` → that clip, `sync: a.t * (HIT.boss[k] / g.abil[k].wind)` (an
  upgraded shorter wind-up plays faster); `charge → evade_run ×1.8`; `b.evade → evade_run`; `b.moving → walk` (speed
  `pace/23`, 0.5–2.4); `st.hitAge < 0.3 → hit`; else `idle`. `haste` has no clip.
- **hero**: `dead → death`; `stun | root | zapT → stunned`; `burn | fear | state 'flee' → run`; `dance → heal ×1.6`;
  tank/melee within `b.r + 7` and `0 < u.atk ≤ 0.375` → `attack_melee` at `0.375 - u.atk`; ranged: last 0.44 s of the
  cast → `attack_ranged`, `u.cast > 0.3` → `cast` (hunter: `idle`); healer: `u.glow > 0 → heal`, mid-cast → `cast`;
  `moving → walk`; else `idle`.
- **pet**: death / `attack` (melee by `u.atk`, imp by cast) / `walk` / `idle`.
- **rider**: death; `climb` → `attack` when at the sigil (`hypot(-4 - u.lx, u.ly) ≤ 1.3`) and `u.atk ≤ 0.42`, else
  `climb` (0.45× at the sigil, 1.3× crawling); `flung | stun → fall`; `mounted → ride` (speed = the horse's);
  `walk`; `idle`.
- **horse**: `gallop` when its tracked pace > 3 px/s, else `idle`.

Other per-entity behaviour:

- Boss (`syncBoss`): rebuilt when `JSON.stringify([look.fur, look.cow, !!models.boss])` changes (L1206); position
  `(b.x, lift, b.y)`, `rotation.y = -b.face`, `scale = b.scale ?? 1`; `tintView`: flash 0.25 on `b.flash`, evade
  flicker alpha 0.55/0.85 at 12 Hz, dead → lerp to `PAL.rock0` up to 0.6, glow for `beam` (`PAL.beam`) and `summon`
  (`PAL.shadow`); sigil glow point via `onBack(-4, 0, …)`; taunt tether; haste trail.
- Units: hero tint `{ cloth_main: PAL[CLASS[cls].col] }` (L1073); char on `u.burn` (`min(1, burn.t/3.2) * 0.9`); imp
  `flame` material shown only while `u.cast > 0.3`; glow points for burn, stun stars, root, heal, caster staff tip
  (`v.tip`, placeholder only), `inFire`, `encase`.
- Rider: mounted → parented by copying the horse's `seat` empty world transform (h 4.81); climbing → `onBack(u.lx,
  u.ly, yaw, 0.4, …)` blends the `body` and `spine` bone matrices (k = `clamp((lx + 3) / 7)`), height from `backHeight`
  (a 1 px grid of max bind-pose Y over the boss's skinned meshes, skipping `leaf`); scale `CLIMB_K`, warm glow.
- Corpses: a fresh `instantiate` of the unit's model held on its `death` clip, time = `min(c.t, dur)`; no outline, no
  shadow, `closeEyes`, `tintView({ dead: true, char: 0.85 if charred, alpha })`; fade from `c.t > 30` to 40; yaw taken
  from the living view's `st.yaw`; squish scale `(1.45, 0.35, 1.45)`; one instanced blood quad each (none if charred).
- Loot: `models.props[l.kind]` (sword, axe, helm, shield, chest, staff, boots, coin) or placeholder; coins ×1.6 and
  emissive `#7a5a00`.
- Adds: `models.extra['add_' + kind]` or `addPlaceholder`. **Bug waiting:** L1485 writes `v.body.position.y`, and a
  `fromModel` view has no `body`, so the first real add GLB will throw; there is also no `animate()` call for adds.

### 1.7 Materials, toon shading, outlines

- `gradientMap()` L58: 4 texels `[96, 158, 212, 255]`, nearest filter.
- `toon(opts)` L128 = `patchWorld(new MeshToonMaterial({ gradientMap, ...opts }))`.
- `patchWorld(m, extra)` L102: injects `vEgWorld` (world position, instancing-aware), `GLSL_NOISE` (`eg_hash`,
  `eg_noise`, `eg_fbm`, uniforms `uTime uWind uCloud`, `eg_cloud(xz)`), multiplies `outgoingLight` by the cloud shadow
  and lifts saturation 10%. `extra` = `{ key, uniforms, vertexHead, vertexBegin, fragmentHead, color, light }`;
  `customProgramCacheKey = 'eg-world' + key`. **Every lit thing in the scene is a patched toon material.**
- `addOutline(root, thick, color = '#1c1410')` L154: inverted hull (`MeshBasicMaterial`, `BackSide`, vertices pushed
  along normals by `uThick`), one extra mesh per mesh (skinned copies bind to the same skeleton; instanced copies
  share `instanceMatrix`); skipped for meshes with `userData.noOutline` (the boss's `leaf` and `glint`, L1078).
  Thickness: boss 0.3, heroes/rider/horse 0.12, pets/adds 0.1, henge stones 0.14 (`stoneOutline`, colour `#2d3a2e`).
  Trees, bushes, grass, loot, corpses: no outline.
- `tintView` writes each instance's cloned materials (see §1.3); it is keyed by a string so unchanged views do no work.

### 1.8 Lighting, shadows, sky, clouds, grass

- `HemisphereLight(#cfe6f5, #6f8f45, 1.18)`.
- Sun `DirectionalLight(#fff0cc, 2.72)` at `(10, 230, -22)` → target `(160, 0, 98)`; the only shadow caster; map
  2048² (1024² low); ortho frustum `left -250, right 250, top 190, bottom -190, near 10, far 700`; `bias -0.0006`,
  `normalBias 0.25`, `radius 3`, `PCFShadowMap`.
- Fill `DirectionalLight(#b8d4ff, 0.45)` at `(400, 120, 300)`.
- fx3d adds two `PointLight`s (`breathLight` `#ff9a3c` range 150, `fireLight` `#ff8a30` range 130), intensity 0 when idle.
- Cloud shadows are **not** shadow-mapped: `eg_cloud()` in every toon material (noise at scale 330 px plus two soft
  blobs on a 640 × 420 tile centred on `(160, 98)`, drifting with `uWind * uTime * 0.9`; tint `(0.82, 0.88, 0.99) * 0.71`).
  The visible clouds (7 groups of 9 Lambert spheres far to the north, `z ≈ -1000…-1400`) are decoration for the title shot.
- Far hills: 26 squashed toon spheres on a half ring of radius 820–1340 round `(160, 98)`.
- Grass: 2800 tufts (1400 low) as `InstancedMesh`es of `grass_tuft_1..3` (every third each), material cloned and
  patched with `sway(mat, 2.2)` (tips bend by `(y/height)²` along `uWind`), no shadow casting; scattered over
  `x ∈ [-30, 350], y ∈ [-10, 190]`, kept off the path (`m.df < 9`) and 8 px off the rocks.
- Ground: one `PlaneGeometry(3200, 2400)` at `(160, 0, 98)` with `groundMaterial(m)`.

### 1.9 Camera, picking, projection

- `cam` L1868: `pitch = 52°`, FOV 30°. `fitCamera(m, aspect)` L1871 binary-searches the distance at which the leash
  outline (`leashRing(LEASH + 4, 12)`, feet and 6 px heads) fits NDC `x ∈ ±0.95`, `y ∈ [-0.76, 0.70]` (room for the
  HUD's top lines and ability bar) **and** the field edges `x = 2 / 318` for `y = 60…160` fit `±0.99`; result
  `cam.dist`, `cam.tx = (A.x + B.x) / 2`, `cam.tz`, `cam.hengeDist`.
- `placeCamera` L1935: follows 7% of the boss's x offset and 5% of `(b.y - 98)`, eased `1 - exp(-2.5 dt)`; ±1.2 px
  sine drift; title shot (`titleK`): pitch → 0.24 rad, dist → `hengeDist * 0.92`, +34 px east, z → 78, look-at height 16;
  `api.debugCam = { x, y, dist, pitch, h, yaw }` overrides; shake from `g.shake` (`ceil(shake * 4)`, alternating at 40
  and 33 Hz, ×0.6) unless `view.calm`.
- `pick(cx, cy)` L2045: ray from the camera through the client point onto plane Y = 0 → `{ x, y }` world. This is the
  whole aim model: no object picking.
- `project(x, h, y)` L2053: world → `{ x, y }` in **320×180 overlay px**, `z` > 1 = behind the camera.

### 1.10 HUD and world text (hud.js)

- `drawHud(ctx, g, view)` L72 is a hand copy of render.js `drawHud` (must be kept in step): score, `AIMLESS/VENGEANCE
  X<mult>`, level goal line (uses `L.hud(g)`, `L.hudWon(g)`, laps or Chaos %), the Chaos meter (`mp.mode === 'chaos'`),
  `HOARD`, boss name + hp bar (+ward), patrol status line, clock, `MUTED`, six ability slots with cooldowns and
  `ICONS`, `ZOOMIES`, the SHAKE prompt, `TAUNTED`, `g.banner`. Differences from 2D: every text line gets a 1 px ink
  outline (`drawText` wrapper L20) and its own backing pill, since the meadow is bright.
- `drawBlood` L52 (low-health fringe), `drawCursor` L186, `bubble` L195.
- `drawWorldText(ctx, g, P, look)` L212, all placed with `P = R.project`: rock labels `ROCK` / `OTHER ROCK` (patrol
  only), AFK `Z`s, 3 px unit hp bars, the rider's grip meter, adds' hp bars, the TomTom label (`view3d.markerLabel`,
  written by fx3d `doMarker`), `g.texts` (floating numbers at height 6, rising `k * 10` overlay px), `g.barks`
  (bubbles), `g.thought`. Heights: `HEAD = { boss: 19, unit: 9.5, pet: 5.5, rider: 12.5 }`.
- Not copied from 2D: `drawScene` (cutscenes), anything the level `art.over` writes, prop/critter labels.

### 1.11 Effects (fx3d.js)

Infrastructure (all inside `createFx`, L132):

| layer | lines | what | caps (high / low) |
|---|---|---|---|
| sprite atlas | 49-119 | 4×4 cells of 128 px on a canvas: `SOFT 0, PUFF 1, FLAME 2, STAR 3, DOT 4, TUFT 5, DROP 6, RING 7, PLUS 8, FLAKE 9, WISP 10, PETAL 11, GHOST 12` | 3 cells free |
| `NORM`, `ADD` point layers | 143-200 | `THREE.Points`, per-point colour/alpha/size/cell/rotation; `add(x, h, y, color, a, size, cell, rot)` | 3000 / 1600 each |
| `DEC`, `DECA` ground decals | 205-300 | instanced quads at fixed height `0.14 + style*0.01`; styles `D_RING 0, D_DISC 1, D_SCORCH 2, D_FIREBED 3, D_SECTOR 4, D_CRACKS 5`; `add(x, y, R, style, seed, a, p1..p4, c0, c1)` | 400 / 240 and 160 / 100 |
| `FLAMES` | 305-361 | camera-facing instanced flame cards; `add(x, y, h, w, seed, a, lean, base)` | 360 / 200 |
| telegraph meshes | 368-421 | 2 planes with `teleMat` (sector or lane, brushed hatching) | 2 |
| slash arcs | 427-471 | ribbon meshes | 18 / 12 (3 per slash) |
| drain ribbons | 475-508 | camera-facing ribbons, 30 segments | 12 |
| leash line | 514-550 | ribbon along `leashRing(m, LEASH, 1.5)`, rebuilt per map (patrol only) | 1 |
| lights | 555-557 | `breathLight`, `fireLight` | 2 |
| bolt models | 561-574 | clones of `models.props.frost_bolt / shadow_bolt / arrow`, pooled | grows |

Almost everything is a pure function of `g.t` and the effect's own clock (a frozen game shows a still). Stateful:
`partInfo` (WeakMap per `g.parts` entry), `boltPrev`, `fireSeen`/`scorches`, `scuffs`, `seenRings`, `local` (footfall
dust, ≤ 160), `unitWalk`. `reset()` L1162 clears them; `update` auto-resets on a new `g` or when `g.t` goes backwards.

Every effect and its trigger (`update` L593 calls them in this order):

| function | lines | trigger in `g` | draws |
|---|---|---|---|
| `doTelegraph` | 626 | `b.act` and not dead; skipped for `shake, summon, ice, haste`; `roar` (before fired): ring growing 6 → 14 px + air wisps into the mouth; `charge`/`beam` (before fired): lane of `d.range` (or `beamEnd(g).len`) × `d.width` (+ a dim ×3-wide side lane if `d.side`); others until fired (`breath` also while channelling, dimmer): sector `d.range`, half-arc `d.arc/2` (stomp: full circle), facing `zoneFace(g, k)`, filled to `a.t/d.wind`, blink 10 Hz → 24 Hz past 60% | `tele[0..1]`, `DEC` |
| `doBreath` | 672 | `b.act.kind === 'breath'`: wind-up → mouth glow, gathering stars, smoke, `breathLight` 12k; fired → ground sector glow, 46/30 flame sprites along the cone (period 0.55 s), 20/10 embers, white-hot mouth, light 70 | `ADD`, `NORM`, `DECA`, light |
| `doFires` | 732 | each `g.fires` `{ x, y, r, t, life }`: fade in 0.25 s / out over last 1.2 s; scorch under it, fire bed, glow disc, `2 + round(r*0.6)` flame cards, embers, smoke with `g.map.wind`, ash flecks when dying; a fire that disappears leaves a scorch for 6 s; `fireLight` at the weighted centre | `DEC`, `DECA`, `FLAMES`, `ADD`, `NORM`, light |
| `doRings` | 791 | each `g.rings` (not `slash`): radius `r + (max - r)(1 - (1-k)²)`, `k = t/0.45`; colours by `r.col`: `dust` (Stomp: dust wall, clods, grass tufts; `max ≥ 25` leaves a `D_CRACKS` scuff for 3 s), `roar`/none (wisps, leaves and petals), `ice` (stars), `poison` | `DEC`, `NORM`, `ADD` |
| `doSlash` | 838 | `g.rings` with `col === 'slash'` `{ x, y, face, flip, big, reach, t }`: 3 arcs sweeping over 0.18 s, radius 17/21/25 (big: 16/21/26, or `reach * (0.55 + 0.2j)`), sweep 1.9 (big 2.2) rad, glints | slash meshes, `ADD` |
| `doParts` | 869 | each `g.parts` (not `p.horse`), by `p.kind`: `flame/ember` (mode `breath` if fast and the boss is breathing, else `rise`), `heal` (plus signs), `smoke`, `ghost`, `splash`, `dust`, `blood`, `fur` (coat colours from `coatRamp(g.look)`), `frost`, `shadow`, `spark`, `bone`; default: a dot of `PAL[kind]` or a `#hex` kind. Heights from `PART_H`, hops from `HOP` | `NORM`, `ADD` |
| `doBolts` | 922 | each `g.bolts` by `o.kind`: `frost`, `shadow`, `arrow` (GLB model + trail), `fireball`, `spit`, `ghost`; default soft dot of `PAL[kind]`. Height 4.5, drawn at `y + 3` | models, `ADD`, `NORM` |
| `doDrains` | 969 | each `g.drains` `{ u, t, life, seed }`: ribbon from the warlock (h 5.2) to the boss (h 9), motes | ribbons, `ADD`, `NORM` |
| `doGhosts` | 1010 | each `g.ghosts` `{ x, y, t }`: `GHOST` sprite rising 7 px/s for 3.5 s, halo scaled by `min(1, 8 / count)` | `NORM`, `ADD` |
| `doMarker` | 1026 | patrol and not `g.clear`: at `destRock(g)`, by `g.look.marker`: 0 sparkles + gold ring (also used for 3, the cross), 1 black hole, 2 TomTom arrow + `view3d.markerLabel`, 4 disco ball | `ADD`, `NORM`, `DEC`, `DECA` |
| `doUnits` | 1072 | `u.hit > 0` → white star (0.12 s); `u.fear > 0` → sweat drops; adds `a.hit > 0` → star (0.1 s) | `ADD`, `NORM` |
| `doLoot` | 1096 | `g.loot` in the air (`l.z > 0`) → gold dust trail; on the ground → periodic glint (coins every 3 s, others 4 s) | `ADD` |
| `doFeet` | 1121 | boss footfalls (every 1.6 of `b.walk`), extra when evading/hasted; unit footfalls (high quality only) | `NORM` via `local` |
| `doLeash` | 1151 | leash ribbon visible when `b.evade` (blink 12 Hz) or the boss is within 18 px of the leash (`pathDist(m, …)`) | leash mesh |

Still drawn by render3d (plain versions): `g.balls` (two glow points each), `g.ice` (a flat disc, `r || 30`), the
Lightning Beam (an additive cylinder), `g.ashes` (black discs), the burn/stun/root/heal/cast glow points on units,
the sigil, taunt tether, haste trail, necro charge pips, the aim-point glow.

No effect exists for: prop fires and smoke (`p.burning`), prop debris/knock-down, water and splashes, `g.shots`
(arrow volleys, catapults and the like), `g.stuck`, poison pools beyond the ring, the `charge` run itself, `haste`,
`summon` portals, lightning zaps (`u.zapT`), cutscene beams (`g.scene`).

---

## 2. What is hard-coded to Level 1 / a 320×180 non-scrolling field

### 2.1 The list

| where | what is assumed | needed for big scrolling maps / other modes |
|---|---|---|
| render3d L114-125, fx3d L33-44, common.py `leash_ring` | the path is a **straight horizontal** A–B (`len = B.x - A.x`, `A.y == B.y`) | patrol maps with `n > 1` have a Catmull-Rom `m.pts` path; offset `m.pts` by the leash instead, or sample `m.df` |
| render3d L543-549 `groundMaterial` | `uA/uB` default to `(92, 98)/(228, 98)`; `uPath` on only for patrol | per-level ground: a path polyline/texture, or none |
| render3d L574-591 | path painted from `segD(p, uA, uB)` (straight segment), width `5.6 + noise*2.8` | paint from a distance-field texture (`m.df`) or per-level mask |
| render3d L577-579 | treeline AO band at 60–80 px from segment A–B, **applied even when `uPath = 0`** (a chaos map would get a dark stadium ring round the default segment) | move into the per-level ground module |
| render3d L604-605 | "outside the clearing" = outside `-4…324 × -4…184`, blended to `uGC[8]` `#2d4a3e` over 70 px | use `m.w`, `m.h` (and nothing for wrapping maps) |
| render3d L542 `GROUND_COLS` | the meadow palette only (12 colours) | per theme/level palette (2D `THEME_PAL`: clearing, autumn, ash, snow) |
| render3d L812 | fog 380…1500 tuned to one camera distance | scale with camera distance |
| render3d L819-828 | sun target `(160, 0, 98)`; shadow frustum ±250 × ±190 (500 × 380 px) fixed in the world | make the shadow camera follow the game camera's ground footprint (snap to texels to stop shimmer) |
| render3d L835, L1999 | cloud groups along `x -1100…1420`, `z -1000…-1400`; wrap constants 1800 / 2900 | position relative to the camera target |
| render3d L838-844 | hills on a ring round `(160, 98)` | re-centre on the map/camera, or per-level backdrop |
| render3d L879-880 | ground plane 3200 × 2400 centred `(160, 98)` | size from `m.w × m.h` + margin, or follow the camera |
| render3d L883 | `if (m.mode !== 'patrol' || m.plain) return;` → **chaos/timed maps get a bare meadow plane, nothing else** | the per-level scenery hook goes here (§6.1) |
| render3d L886-929 | rockA/rockB at `m.A/m.B`, henge on `leashRing(m, LEASH, 9)` with the 2D cull bounds `x<3 \|\| x>316 \|\| y<40 \|\| y>160`, env names `rockA rockB stone_tall stone_short cairn` | move to `levels3d/clearing.js` |
| render3d L931-987 | trees on `leashRing(m, 74, 15)`; the canopy ring seeded `31 + 'clearing'.length * 7` along `W`/`H` edges; 3 far forest rows round `W × H`; bushes and 7 flower drifts over `W × H`; `offPath` assumes a horizontal path; names `pine_1..3 oak_1..3 bush_1..3 flowers_1..3` | per-level module; for scrolling maps the "frame of forest" must follow the map bounds, not the screen |
| render3d L988-1000, L1920-1933 `sceneryFrusta` | build-time culling against the fixed play camera (3 aspects) and the title shot; culled scenery is **never built** | impossible with a moving camera: replace with spatial chunks + per-chunk frustum culling |
| render3d L1002-1029 | grass over `[-30, W+30] × [-10, H+10]`, uses `m.df` indexed `W × H` | chunked grass round the camera; a per-level "may grass grow here" test |
| render3d L1206 | boss rebuilt only on `look.fur`, `look.cow` | key on the whole look (2D `bossKey`: `head.horns.neck.back.tail.limbs.legs + fur + cow`) |
| render3d L1292, L1352-1370 | `bossBack()` = `12.8 * BOSS_K`; `backGrid` cached once for the process | per look (shell, plates, wings change the back) |
| render3d L1308 | every non-rider unit is `hero:<cls>` or `pet:<cls>`; unknown classes (the castle's `king`, role `'king'`, col `gold`) fall to `heroPlaceholder` with warrior defaults | a `king` model/hook; garrison units |
| render3d L1478-1489 | adds: placeholders only; would crash on a real GLB (§1.6) | add models, hooks, `ADDS` kinds incl. level adds `skel_cow`, `skel_pig` |
| render3d L1494 | critter corpses skipped | draw them (2D `art.corpses`) |
| render3d L1868, L1871-1915 | camera fitted to the leash ring and to the field edges x 2…318, y 60…160; `tx` = midpoint of A–B | a follow camera (§2.2) |
| render3d L1939 | follow uses `(b.y - 98)` | relative to the camera target |
| render3d L1946-1948 | title shot constants (z 78, +34 px) | title only; keep for Level 1 |
| render3d L2001-2004 | henge evade glow | level module's `update` |
| assets3d L90-91 | cloud-shadow blobs on a 640 × 420 tile centred `(160, 98)` | already periodic, so it tiles any map; only the phase is arbitrary |
| assets3d L324 | the merge whitelist is a regex of file names | add new swarm kinds (adds, critters, villagers) or flag it in the record |
| assets3d L39-40 | `HERO_CLASSES`, `PET_KINDS` lists | extend (king …) |
| fx3d L223 | decals at a constant Y (flat ground at 0) | fine while the ground stays flat (recommended) |
| fx3d L532-550, L1151-1160 | leash ribbon from `leashRing`; `pathDist` reads `m.df` (W × H) | patrol only; curved paths need the offset polyline |
| fx3d L789, L905, L1128 | leaf/petal/dust colours of a meadow (`LEAF_C`, `#f3ead2`, `#d8c8a4`) | per-level effect palette (stone dust in the city, snow, ash) |
| fx3d L1026 | marker only for patrol | fine |
| hud.js L215-221 | rock labels at `A`, `B` | fine (patrol only) |
| render3d L2053 `project`, hud.js | overlay is exactly `W × H` = 320 × 180 | unchanged: the HUD stays 320 × 180 |
| main3d L207, L298 | `audio.setStage(1, 1)`; `'store'`/`'won'` end the demo; `'newmap'`, `'stage'` ignored | full flow: store, `nextMap`, stage music |
| main3d L116 | initial `aim` at `(W/2 + 40, H/2)` | start near the boss |
| tools | `check.mjs` bot walks A↔B; `scenes.mjs` positions (e.g. boss at `(150, 98)`); `env_stage.py` `A`, `B` | per-level scenes and bots |

### 2.2 What must be generalised

1. **Camera.** The 2D game scrolls a 320×180 window: `g.cam.{x, y}` is the world px of the screen's top-left,
   eased toward the boss along `m.scroll` (`'none' | 'x' | 'y' | 'xy'`), clamped to `0…m.w - W`, or unbounded on
   wrapping maps (`m.wrapW`, `m.wrapH`); world.js L371-378. The 3D camera should be driven by the **same** `g.cam`:
   target = `(g.cam.x + W/2, g.cam.y + H/2 + bias)`, pitch 52°, and a distance fitted once per aspect so that a ground
   rectangle of 320 × 180 world px (the 2D screen) is on screen between the HUD bands (replace the leash-ring point set
   in `fitCamera` with the four corners and mid-edges of that rectangle, feet and heads). That keeps "what the player
   can see and aim at" equal to 2D, and units staged off-screen in 2D stay off-screen in 3D. Because of perspective the
   far edge shows more than 180 px of depth; the level module must dress about 120 px beyond the top and 60 px beyond
   the sides of the 2D screen.
2. **Scenery lifetime and culling.** Replace build-time frusta with a uniform grid of chunks (e.g. 160 × 160 px).
   Static instanced scenery is bucketed per chunk and per model (`instanceModel` already returns a Group; give each
   its own bounding sphere) so three's frustum culling drops whole chunks. For wrapping maps, draw chunk groups at
   `k * m.wrapW` offsets for the laps in view, as render.js `tiles()` does.
3. **Shadows.** Shadow camera follows the camera target; keep the 500 × 380 px footprint (it matches one screen plus
   margin) and snap its position to shadow texels.
4. **Ground.** One plane per level sized to the map (plus a margin), with a per-level fragment block. Levels need
   roads, fields, cobbles, water, walls' footprints: provide either extra `patchWorld` code per level (as today) or a
   baked low-res mask texture (R = path, G = water, B = paving …) generated from the level's own data in JS at build
   time and sampled in the shader. The mask route is the general one; `m.df` for patrol is already such a field.
5. **Grass/flowers.** Per chunk, from a per-level density function; skip on paving/water.
6. **Dynamic world objects.** `g.props` (48 kinds across the levels, states `up | down | gone | carried`, `burning`,
   `broken`, `hitT`, `fallA`), `g.critters` (11 kinds), critter corpses, `g.shots`, `g.stuck`, `g.water`; see §6.
7. **Flow.** main3d needs the store, `nextMap`, stage music, saves and the look screen (out of this survey's scope,
   but `drain()` L295 and `start()` L199 are the two places to open up).

---

## 3. Performance notes

Measured with `tools/scenes.mjs --q high` at 1280×720 (SwiftShader; counts are GPU-independent).
`renderer.info` totals **include the shadow pass**:

| scene | draw calls | triangles |
|---|---|---|
| title / empty field (boss only) | 154 | 0.99 M |
| 5-man engaged (5 heroes + 1 pet) | 184 | 1.04 M |
| 5 corpses + 5 ghosts + 1 pet | 171 | 1.01 M |
| 40-man (45 heroes + 3 pets on the field) | 348 | 1.42 M |

- **The empty scene is already ~1 M triangles and 154 calls**, nearly all scenery: about 20 env models × 2–4 material
  primitives each, as `InstancedMesh`es, with the tree models placed twice (near list with shadows, far list without),
  each shadow caster drawn again in the shadow pass. Oaks are 3.1k tris each, pines 0.7–0.9k, stones 1.3k each (~45
  of them, plus an outline copy = another draw per stone mesh), grass 2800 × 45–90 tris. An `InstancedMesh` is culled
  as one object, so nothing inside a batch is ever culled at runtime.
- **A hero costs ≈ 4 draw calls and ≈ 8.9k triangles** ((348 − 154) / 48, (1.42 M − 0.99 M) / 48): body, outline hull,
  shadow, plus an emissive group. Heroes are 2.5k–3.5k tris (the SPEC target was 1.5k). 100 heroes ≈ 400 calls and
  0.9 M tris on top of scenery: acceptable on a real GPU, heavy on integrated ones. If needed: drop outlines and
  shadows by distance or by count (e.g. past 40 units, shadows become the `footMat` blob), or lower `seg=` in heroes.py.
- The boss: 12 skinned meshes + 10 outlines (leaf/glint excluded) + 12 shadow draws ≈ 34 calls, 8.3k tris × 3.
- **Skinned units are never batched**: each has its own skeleton, mixer and **its own clone of every material**
  (`instantiate`). Programs are shared (cache keys), so it is draw calls and uniform uploads, not compiles.
- `view()` pooling is per object; the free list keeps ≤ 60 views per kind. Corpses are full skinned clones (no
  outline, no shadow) living up to 40 s, so a wiped 40-man adds ~40 skinned draws.
- **Would not scale as-is to hundreds of props:** anything routed through `view()` + `fromModel()` is one Group with
  cloned materials per object (≥ 1 draw + 1 shadow each, + outline). Props must be instanced per `(kind, state)` with
  per-instance colour for flash/char (§6.3).
- Per-frame CPU that grows with unit count: `tintView` builds a key string per view per frame; `col(tint)` allocates
  a `THREE.Color` per material when a tint is active; `mouth()` allocates a Vector3 and forces
  `updateMatrixWorld(true)`; `renderer.getSize(new Vector2())` each frame; the henge glow traverses all stone meshes
  each frame (L2003); casters with a `tip` call `updateMatrixWorld(true)`; `syncCorpses` does a pool lookup on first
  sight only. None of it is a problem at 50 units; at 150+ make `tintView` skip the string (compare numbers).
- Particles: `glow` 2400 points, `NORM`/`ADD` 3000 each, decals 400 + 160, flames 360, each **one draw call**;
  overflow is silently dropped (`if (n >= cap) return`). A map with many simultaneous fires (burning villages) will
  hit `FLAMES` (360) and `DEC` (400) first: raise the caps or cull fires off screen before adding.
- Lights: 3 directional/hemi + 2 point lights, constant count (no recompiles). Do not add per-fire lights.
- Shadow map: one 2048² over 500 × 380 px ≈ 4 texels per px; fine. `PCFShadowMap` with `radius 3`.
- Pixel ratio is capped at 1.5 (1 on low) in `setSize`; `antialias: true`.
- Quality switch: only `'low'` (software GL) vs `'high'`; low halves grass, particle caps and the shadow map. There is
  no mid tier and no runtime adaptation; `?fps=1` shows fps, worst frame, calls, tris.

---

## 4. The asset pipeline (how-to for a new asset builder)

### 4.1 Rules

- Every asset is built by a Python script in `the-endgame-is-3d/blender/`, run headless, reproducible, **no hand
  edits**; output goes to `the-endgame-is-3d/assets/<name>.glb`. Document each in `assets/README-<name>.md`.
- Blender 5.1: `B="/c/Program Files/Blender Foundation/Blender 5.1/blender.exe"`; run from the worktree root:
  `"$B" --background --factory-startup --python the-endgame-is-3d/blender/<script>.py [-- args]`.
- Units and axes: 1 Blender metre = 1 world px. **+X forward** (the face direction), **+Z up**, +Y = the model's left.
  The exporter (`export_yup=True`) maps Blender (x, y, z) → three (x, z, −y); a world point (x, y) is Blender
  (x, −y, 0) (`common.world_to_blender`).
- Origin at the ground contact, centred in X/Y (`common.set_origin_base`). Exceptions: projectiles are centred on
  their middle; the rider's `ride` clip has its origin at the seat, `climb`/`attack` at the belly.
- Colour: **no textures, no UVs** (`export_texcoords=False`). Each material is a Principled BSDF with a plain Base
  Color (→ `baseColorFactor`); each mesh has one float colour attribute named `Color` on corners (→ `COLOR_0`) holding
  near-white shading (AO, gradients, hue shifts, typically 0.5–1.1). The engine multiplies the two.
- Material **names are roles** and are what the engine keys on (`toToon` shares one toon material per
  `name|colour|emissive`). Roles the engine treats specially today: `cloth_main` (tinted to the class colour), `fur`
  (tinted to the coat), `flame` (imp: shown only while casting; also kept out of the merge), `leaf` and `glint` on the
  boss (no outline), `eye glow` (eyes shut on corpses), `eye_hi glint` (hidden on corpses), `eye eye_hi glow glint
  sclera` (inked on corpses), `stone` and `lichen` on the henge (warmed + evade glow). Emissive materials stay
  separate draw groups and are not lit by tint flashes; use emission for crystals, eyes, bolts.
  Existing role vocabulary: env `stone moss lichen bark leaf leaf_pine leaf_bush grass petal_white petal_yellow
  petal_pink flower_center stone_dark`; props `metal metal_dark gold wood leather leather_light cloth_red feather gem
  frost frost_core shadow shadow_core`; heroes `cloth_main cloth_trim cloth_dark skin hair eye eye_hi blush mouth
  leather boots metal gold wood leaf fur horn glow_frost glow_shadow glow_holy glow_nature`; boss `fur skin nose horn
  claw eye sclera pupil glint mouth moss leaf`; riders/pets add `hat brass mane sock hoof muzzle ear_in fur_light
  fur_dark nose void void_hi void_dark void_glow belly flame`.
- Custom normals are exported and must be kept (bent foliage normals, soft fur locks): the engine never calls
  `computeVertexNormals()` on GLB meshes. All faces must be wound outward or the inverted-hull outline hides them.
- Budgets used so far: boss 8.3k tris / 25 bones; hero 2.5–3.5k / 10 bones; rider 2.1k / 13; horse 3.7k / 14; pets
  1.2–2.1k / 7–8; oak 3.1k; pine 0.7–0.9k; stone 1.3k; bush 0.7–1k; flowers ~260; grass tuft 45–90. For anything that
  appears by the hundred (props, villagers, critters) aim for ≤ 600 tris.
- Sizes are a little larger than the 2D sprites so they read from the 52° camera: heroes ~6.3 tall (drawn ×1.15),
  boss ~26 nose to rump (drawn ×0.84), loot 3–5 px.

### 4.2 `common.py` helpers

Paths: `HERE`, `ROOT` (`the-endgame-is-3d/`), `ASSETS`, `TAU`.

| helper | what it does |
|---|---|
| `hash2(x, y)` | port of art.js `hash()` (same numbers), so Python placement matches the game |
| `leash_ring(A, B, leash, step)` | port of clearing.js `leashRing`; returns `(x, y, nx, ny)` tuples |
| `js_round(v)` | JS `Math.round` |
| `world_to_blender(x, y, z=0)` | `Vector((x, -y, z))` |
| `reset_scene()` | factory-empty scene, removes collections |
| `collection(name, parent=None)` | get/create and link a collection |
| `link(obj, coll=None)` | move an object to a collection (or the scene root) |
| `hex_rgb(h, a=1.0)` | `'#rrggbb'` → linear RGBA tuple |
| `mat(name, color, rough=0.9, metal=0.0, emit=None, emit_strength=0.0)` | get/create a role-named Principled material with a plain base colour (hex or tuple); stores `m['base_hex']` |
| `mesh_obj(name, bm, mats=(), coll=None)` | bmesh → mesh object with materials, linked; frees the bmesh |
| `smooth(ob, on=True)` | shade smooth/flat |
| `apply_modifiers(ob)` | bake the modifier stack into the mesh |
| `join(objs, name)` | join objects into the first, rename |
| `apply_transform(ob)` | bake `matrix_basis` into the mesh |
| `tri_count(ob)` | triangle count |
| `set_origin_base(ob, drop_to_ground=True)` | origin to the ground contact: centre X/Y, min Z → 0 |
| `dims(ob)` | (x, y, z) extents |
| `fbm(p, octaves=3, seed=0.0)`, `n3(p, seed=0.0)` | Perlin fractal / single noise |
| `paint(ob, fn, name='Color')` | write the `Color` corner attribute from `fn(co, normal, poly) -> (r, g, b)` linear |
| `grey(v)`, `lerp(a, b, t)`, `clamp(v, a=0, b=1)`, `smoothstep(e0, e1, x)` | small maths |
| `export_glb(path, objects)` | **static** export: selection only, `export_apply=True`, Y-up, materials, active vertex colour only, normals, no UVs, `export_animations=False`, `export_extras=True` |
| `toon_material(src, name=None, steps=…, shadow_tint='#8590b0', light_tint='#fff0cc', grain=0.06, emit=None)` | Eevee preview twin of a material (Diffuse → Shader to RGB → stepped ramp × base colour × `Color`) |
| `FLAT_LIT` | roles previewed flat: `grass petal_white petal_yellow petal_pink petal_blue flower_center` |
| `toonify(objs, **kw)` | swap every slot for its preview twin |
| `look_dev_world(sky='#9ec9e2', ground='#7fb069', strength=1.0)` | preview world colour |
| `soft_normals(ob, direction, mix=0.6, mats=None)` | bend custom normals toward `direction(co)` (crowns outward, grass up); exported as mesh normals |

Only `env.py`, `env_stage.py` and (for two functions) `boss.py`/`boss_preview.py` import common; `heroes.py` and
`riders.py` carry their own copies of `hex_rgb`/`mat`/export. New scripts should import common.

### 4.3 How the existing scripts are structured

**Static (`env.py`, 1167 lines → `env.glb` + `props.glb`).** `materials()` / `prop_materials()` return dicts of role
materials; geometry helpers `ico`, `merge`, `tube(bm, pts, radii, segs, mi, …)`, `bez`, `blob_mesh(name, balls, …)`
(metaball → decimated mesh), `boulder_bm`, `mossify`, `blade`, `flower_head`; one builder per object returning a mesh
object **named as the engine will look it up** (`rock_a`, `standing_stone(M, name, h, w, d, seed)`, `cairn`,
`pine(M, name, H, R, seed, tiers)`, `oak`, `bush`, `flowers`, `grass_tuft`, `p_sword` … `p_gravestone`), each ending
in `bm_to_obj(name, bm, mats_order)` (recalc normals, `mesh_obj`, `set_origin_base`) and a `paint(...)`.
`build_env()` L814 and `build_props()` L1133 list the objects; `main()` L1156: `reset_scene()`, build, `export_glb`,
`report()` (prints `ASSET name tris size mats`). **To add a static model: write a builder, add it to a `build_*`
list; each top-level object in the GLB becomes `models.<file>[<object name>]` only for files named `env` or `props`**
(for a new file, extend the routing in `loadAssets`, §6.2).

**Rigged, one skinned mesh (`boss.py`, 1333 lines, module-level script).**
- L71-104 `mat(name, hex, rough)` + `MAT_LIST` (index order = material slots).
- L114-142 `BONES = [(name, head, tail, parent)]`, mirrored `_L → _R` / `FL → FR` / `BL → BR`;
  `assert len(BONES) <= 25`; head bones scaled by `HS = 1.18` about `HPIV`; everything scaled by `GS = 0.85` on the way
  out; `use_deform` off for `root` and `mouth`.
- L179-226 one global bmesh; `add_part(verts, faces, mat_name, weight, color=1.0, normals=None, fix_winding=True)`:
  `weight` is a dict `{bone: w}`, a list per vertex, or `fn(co) -> dict` (normalised to 4 influences); `color` a
  float/tuple or `fn(i, co)`; on `fur` a plain shade is relative to the mid coat. Shape helpers: `uv_sphere(center,
  semi, seg, rings, rot)`, `sweep(points, radius, sides, flat, up, cap_tip)` (tapered tubes: horns, tusks, claws,
  tail), `catmull(pts, per)`.
- L366-420 the body is **one metaball surface** (`ell(c, semi, rot)`, `both(...)` mirrored): shoulders, belly,
  haunches, neck, head, snout, jowls **and all four legs and paws**, decimated to 10%; weights from `body_w(p)` /
  `torso_w`. So head, snout and legs are not separate parts today.
- L451-560 face parts, each an `add_part` weighted to `head` or `jaw`: chin, tongue, mouth roof, tusks, nose, eyes
  (`sclera`, `eye`, `pupil`, `glint`), lids/brows, ears (`ear_L/R`), **horns** (two `sweep`s, material `horn`, bone
  `head`), claws (3 per paw on `paw_*`), tail (`sweep` weighted along `tail1..3` by `tail_w(t)`) + tuft.
- L559-770 fur: `clump(root, dirn, length, width, droop, wts, …)` tapered locks laid by `scatter`/`lay` over `LAYERS`,
  raycast onto the body (`BVH`), partly weighted to the `coat` bone. L772-797 the mossy saddle and sprout.
- L798-828 mesh object `BossMesh` parented to armature `Boss`, custom normals, vertex groups = `DEFORM`.
- L830-1010 posing: `apply_pose(P)` takes a dict `{bone: (rx, ry, rz) degrees, 'root_loc', 'body_loc', 'coat_loc',
  'coat_tuck', 'foot_<L>': ('world'|'local', target), 'pawrot_<L>'}`; legs are solved by two-bone IK
  (`solve_leg`); `make_clip(name, seconds, fn, loop=False)` calls `fn(t, u) -> pose` for **every frame at 30 fps**,
  keys all bones (`key_all`), linear interpolation, stashes the action in a muted NLA track named after the clip.
  Helpers `ease`, `env(t, a, b, c, d)`, `S`, `C`, `wv`, `add`, `sc`, `foot_world`, `gait(u, phase, duty, stride, lift)`.
- L1028-1312 the clip functions `idle, walk, evade_run, swipe, stomp, breath, roar, shake, hit, death`.
- L1315-1333 export: selection = armature + mesh, `export_apply=False`, `export_animations=True, export_skins=True,
  export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
  export_optimize_animation_size=True, export_anim_single_armature=True, export_reset_pose_bones=True`.
  Options: `-- --out <glb> --blend <file.blend>`; `BOSS_DEBUG=1`.

**Rigged, many characters (`heroes.py`, 878 lines → 9 × `hero_<class>.glb`).** `BONES` (10: `root > hips > chest >
head, arm_L > hand_L, arm_R > hand_R; hips > leg_L, leg_R`); class `Body` collects parts with **rigid skinning** (one
bone per part): `push/pop` transform stack, `sphere(c, s, mat, bone, seg, rot, cut, thick)`, `cyl`, `box`, `tube`,
`slab`, `leaf`, `merge`, `tag`; `base_body`, `face`, `hair`; props `sword, dagger, axe, staff, round_shield`;
`build_<class>(B)`; tables `CLASS_COL`, `TRIM`, `DARK`, `HAIR`, `SCALE = {'warrior': 1.08}`, `BUILD`;
`make_material(name, cls)`; `make_clip(arm, name, keys, base)` with sparse keys
`[(frame, {bone: (rx, ry, rz), 'bone@': (x, y, z)})]` at 24 fps, **every bone keyed (rot, loc, scale) on every key**
so crossfades never leave stale channels; `clips_for(cls)`; `CLIP_ORDER`; `build(cls)`, `export(cls, arm, ob)`,
`main()` (`-- mage warlock` builds only those).

**Rigged, misc (`riders.py`, 1253 lines → rider, horse, pet, voidwalker, imp).** class `Kit` (`ball, box, tube, cone`
parts with one material + one bone or a weight fn), `make_armature(name, bones)`, `paint_parts`, `skin(name, kit,
ao)`, `scale_rig`, **`marker(name, ao, bone, at)`** (an empty parented to a bone, axis-aligned at rest: the way to
make a socket; used for `seat` on the horse's `saddle` bone and `hand` on the imp's `arm_R`; pass it to `export`),
`apply_pose(ao, spec)`, `clip(ao, name, frames, keys, loop)` (keys = list or `f(u)` sampled every frame, 30 fps),
`export(path, objs)`; `build_rider/horse/pet/voidwalker/imp`; built-in previews (`-- --preview <dir>`,
`-- --only rider,horse`).

Clip names the engine expects: boss `idle walk swipe stomp breath roar shake hit evade_run death`; hero `idle walk run
attack_melee attack_ranged cast heal stunned death`; rider `idle walk ride climb attack fall death`; horse `idle gallop
death`; pets `idle walk attack death`. Loops must loop cleanly; one-shots end on a pose that can be held. Clips are
in place (no root travel) and authored to a stated pace (px/s) so the engine can scale `timeScale`.

### 4.4 The manifest

`node the-endgame-is-3d/tools/manifest.mjs` lists `assets/*.glb` sorted into `assets/manifest.json` (a plain JSON
array; rewritten only when changed) and prints the list. `check.mjs` runs it first. A GLB not in the manifest is never
requested. Currently 17 files: `boss, env, hero_{berserker,druid,hunter,mage,paladin,priest,rogue,warlock,warrior},
horse, imp, pet, props, rider, voidwalker`. Total ≈ 3.5 MB; all are fetched before Start is enabled (no per-level
loading yet).

### 4.5 Preview scripts

| command (after `"$B" --background --factory-startup --python the-endgame-is-3d/blender/…`) | output |
|---|---|
| `boss_preview.py -- --out <dir> [--only turn,poses,game,report] [--glb <file>]` | re-imports `boss.glb`; **fails if a clip in `EXPECT` is missing**; prints bone/tri/material counts; `turnaround.png`, `poses_1/2.png` (4 key times per clip), `game.png`, and a report of paw/mouth positions at hit frames |
| `heroes_preview.py -- <outdir> [lineup\|poses\|all] [clip,clip]` | re-imports every hero GLB (import check); line-up and pose sheets |
| `riders.py -- --preview <dir> [--only …]` | builds and renders turnarounds, key poses, a face close-up, the rider seated on the horse from the re-imported GLBs |
| `env_stage.py -- stage <png> 1920x1080` / `hero <png> 1920x1080` / `lineup <png>` / `props <png>` / `closeup <png> rockA,cairn 45 [targetZ]` (+ `save <file.blend>`) | Level 1 staged in Blender at the game camera (55°, 365 away, 40 mm), a low cinematic shot, asset line-ups, close-ups |
| browser: `/the-endgame-is-3d/tools/view-riders.html?t=0.2&cam=game\|side&horse=idle&pet=attack&clips=idle,climb` | three.js viewer for the rider/horse/pets with toon materials; `window.__v.at(t)` poses all mixers |

Workflow for a new asset: write/extend the script → build → run a preview and **look at the PNGs** (write them to
the scratchpad, not the repo) → `node the-endgame-is-3d/tools/manifest.mjs` → `tools/scenes.mjs` for an in-engine shot
→ `tools/check.mjs`.

---

## 5. Tools

All browser tools use `playwright-core` with system Chrome (`channel: 'chrome'`), headless, with
`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --mute-audio` (so the page
picks quality `low` unless `?q=high`). They need the dev server.

### 5.1 Dev server

`PORT=31xx node tools/dev.mjs` from the worktree root (default 3131); static site + `api/*.js`. Page at
`http://localhost:<port>/the-endgame-is-3d/`. `__bh3` exists only on `localhost`, `127.0.0.1`, `[::1]`. Query flags:
`?q=low|high`, `?fps=1`, `?gate=1` (keep the sound gate under webdriver).

### 5.2 `tools/check.mjs`

`node the-endgame-is-3d/tools/check.mjs [--url http://localhost:3141/the-endgame-is-3d/] [--frames 6000] [--shots <dir>] [--headed]`
(default port from `PORT` or 3141). Runs `manifest.mjs`, loads the page, waits for `__bh3.booted` and `assetsReady`,
starts and freezes, then steps `--frames` frames in chunks of 60 with an in-page bot (`window.__bot(i)`: walks to the
rock it has not just marked, aims at the nearest unit, holds Swipe within 34 px, Fire Breath every 150 frames within
70, Stomp within 36, Space every 12 frames while a rider climbs, Roar with ≥ 4 units within 40). After each chunk it
compares `B.shot()` (the renderer's drawn counts) with `window.__present()` (counts derived from `g`): kinds
`boss, hero, hero:<cls>, pet, pet:<cls>, rider, horse, corpse, ghost, loot, fire, drain, add` must match **exactly**;
`part, bolt, ring, slash, telegraph` are recorded only. Respawns on `over`/`done`. Then pushes `'store'` into
`g.events` and checks the DEMO COMPLETE card and its link, measures live fps for 3 s, prints a JSON report
`{ errors, warnings, samples, mismatches, drawn, present, neverDrawn, done, fps, stats, assets, respawns }`.
**Exit 1** on any page error, console error, HTTP ≥ 400, or a kind present in `g` but never drawn.
For the full game: `__present` and the strict list need `prop`, `critter` and the new add kinds, and the bot needs a
per-mode strategy (chaos: wreck things; timed: survive).

### 5.3 `tools/scenes.mjs`

`node the-endgame-is-3d/tools/scenes.mjs --out <dir> [--only fight,raid40] [--port 3142] [--w 1280 --h 720] [--q high] [--close]`.
One fresh page per scene; each scene is a JS snippet run with `B = window.__bh3`, `T = (await B.world()).TEST`,
`S(name)` (extra screenshot `<scene>-<name>.png`). Scenes: `title, start, fight, swipe, breath, stomp, roar, rider,
climb, corpses, raid25, raid40, close, acts` (boss abilities at key frames from the side: `walk, swipe-hit,
stomp-rear, stomp-hit, breath-early, breath-mid, roar, death`), `riders` (`ride, climb, stab, shake, flung, stun`),
`lineup` (all nine classes and three pets). `--close` adds `<scene>_close.png`. Prints per-scene `{ stats, mode,
units, errors }`. `TEST` helpers available from world.js L2860: `spit, slam, tryCast, stun, spawnAdd, summon, kill,
hurt, hurtAdd, hurtBoss, mkUnit, newParty, spawnDungeon, spawnRaid, spawnRider, spawnKing, garrison, raidComp,
dungeonComp, raiseKind, necroRaise`. To stage other levels use world.js `jumpToLevel(g, n)` via `B.world()`.

### 5.4 `tools/fxshots.mjs`

`node the-endgame-is-3d/tools/fxshots.mjs --out <dir> [--only breath,stomp] [--port 3143] [--url …] [--headed]`
(forces `q=high`). Plays with a bot until a party is engaged, then stages each effect and takes a game-camera shot
and close-ups via `R.debugCam`: `marker_*`, `swipe_wind/slash`, `breath_wind/fire/fire_low`, `fires_after/ash`,
`stomp_wind/hit/ring`, `roar_wind/ring/fear`, `casters_*`, `drain_*`, `deaths_*`, `ghosts_close`, `loot_0..3`,
`gallery*` (every small effect placed by hand, render only), `walk_close`, `evade_game`. Prints a JSON line per shot
with the drawn counts, and page errors.

### 5.5 `datacenter/tools/shot.mjs` (generic)

`node datacenter/tools/shot.mjs <url> [--out f.png] [--wait 4000] [--w 1280] [--h 800] [--mobile] [--eval "<js>"]
[--click x,y] [--actions '<json>|@file'] [--lenient]`. Prints `{ url, errors, console, eval, title, out }`; exit 1 on
page/console errors. Good for one-off shots: `--eval "(__bh3.start(), __bh3.freeze(true), __bh3.step(120))"`.

### 5.6 `window.__bh3`

| member | meaning |
|---|---|
| `g` (getter) | the live game state |
| `mode` (getter) | `title \| play \| paused \| over \| done` |
| `booted` (getter) | sound gate passed |
| `R` | the renderer api: `debugCam` (`{ x, y, dist, pitch, h, yaw }` or null), `renderer, scene, camera, quality, fx, glInfo, render, reset, rebuild, setSize, pick, project, bossView(), views(kind), stats()` |
| `audio`, `models` | the audio object, the model registry |
| `assetsReady` | promise → list of loaded files |
| `start()` | title → play (`titleK = 0`), returns mode |
| `newRun()`, `respawn()`, `pause()`, `resume()`, `demoDone()` | flow |
| `freeze(on = true)` | stop the real-time loop stepping (`frozen`); rendering then uses `g.t` as effect time |
| `aim(x, y)` | set the world aim point |
| `input()` | what `readInput()` returns now |
| `step(n = 60, inp = {})` | n fixed steps with input (default aim 30 px east of the boss; `press` only on the first), drain events, paint once; returns `{ t, score, hp, units, mult, mode }` |
| `tick(inp)` | one step + drain, no render (bots) |
| `shot()` | paint, return `R.stats()` |
| `stats()` | `{ boss, hero, 'hero:<cls>', pet, rider, horse, add, corpse, loot, …, fx counts (fire, ring, slash, telegraph, part, bolt, drain, ghost, marker), glow, calls, tris }` |
| `drain()` | process `g.events` |
| `world()` | `import('/the-endgame-is-me/js/world.js')` (for `TEST`, `jumpToLevel`, …) |

---

## 6. Proposed extension design

Principle kept from the demo: rules imported untouched; the 3D side reads `g` and never writes it; anything a level
needs that the rules do not expose is solved on the 3D side.

### 6.1 Per-level scenery modules: `js/levels3d/<id>.js`

A registry mirroring `levels/index.js`, keyed by `g.map.level.id` (`clearing, forest, farms, village, wall, city,
castle, fen`):

```js
// js/levels3d/index.js
import clearing from './clearing.js'; …
export const LEVELS3D = { clearing, forest, farms, village, wall, city, castle, fen };
export const level3dFor = m => LEVELS3D[m.level?.id] || LEVELS3D.clearing;
```

Each module exports the 3D twin of the 2D `art` block (same keys, so a builder can port a level by walking its 2D art
block top to bottom):

```js
export default {
  id: 'farms',
  assets: ['env_farms.glb'],                 // files this level needs (for per-level loading)
  palette: { ground: [...12 hex], fog: '#…', sky: [top, mid, hor], dust: '#…', leaves: [...] },
  // 2D art.ground: the ground shader for this level. Returns the `extra` object for patchWorld
  // ({ key, uniforms, fragmentHead, color }) or a mask texture; ctx.groundMask(fn) bakes a W×H-per-px mask.
  ground(m, ctx) {},
  // 2D art.decorate: static scenery, built once per map. Push transforms; the engine instances and chunks them.
  decorate(m, ctx) { ctx.place('oak_2', { x, y, rot, s }); … },
  // 2D art.props / critters / adds / corpses: how each kind is drawn (see 6.3)
  props:    { hay_bale: { model: 'hay_bale', states: { up: 'hay_bale', down: 'hay_bale_down', broken: 'hay_bale_rubble' }, shadow: true } },
  critters: { cow: { model: 'cow', hook: 'quadruped', k: 1 } },
  adds:     { skel_cow: { model: 'skel_cow', hook: 'add' } },
  corpses:  { cow: { model: 'cow', clip: 'death' } },
  // 2D art.under / art.over: per-frame level-specific drawing under / over the actors (water, bridges, banners,
  // wall tops, lighting moods). Receives the same helper bag every frame.
  under(g, ctx, dt, t) {}, over(g, ctx, dt, t) {},
  // level-specific camera/lighting tweaks (optional)
  camera(g, cam) {}, dispose(ctx) {},
};
```

`ctx` (the helper bag, the 3D twin of render.js `H_ART`) is created in `createRenderer3D` and exposes what a level
needs without importing render3d internals: `THREE, models, toon, patchWorld, cloneMat, sway, instanceModel, hash,
PAL, quality, level` (the Group to add to), `place(name, transform, { shadows, layer })`, `glow` (the point buffer),
`fx` (`NORM/ADD/DEC/DECA/FLAMES` adders — export them from `createFx` as `fx.layers`), `project`, `SHARED`.

Where it plugs in:

- `buildLevel(g)` L874: keep the first 8 lines (dispose the old group, make the ground plane from
  `L3.ground(m, ctx)`), then replace everything from L883 to L1029 with `L3.decorate(m, ctx)` followed by a generic
  "flush placements into chunked InstancedMeshes" step (the current `place`/`keep`/`instanceModel` code, minus
  `sceneryFrusta`). The whole current L884-1029 body moves verbatim into `levels3d/clearing.js` (`decorate`), the
  henge evade glow (L2001-2004) into its `under()`.
- `groundMaterial(m)` L543: the meadow/path/treeline/flower code moves to `levels3d/clearing.js` `ground()`; what stays
  generic is the plane, `patchWorld`, cloud shadows and the "beyond the map" fade using `m.w`, `m.h`.
- `render()` L2006-2021: call `L3.under(g, ctx, adt, t)` before `syncBoss` and `L3.over(...)` after `syncRare`; add
  `syncProps(g, adt, t)`, `syncCritters(g, adt, t)`, critter corpses in `syncCorpses`, `syncShots`, `syncWater`.
- Camera: `fitCamera`/`placeCamera` switch to the `g.cam`-driven model of §2.2; `L3.camera` may bias it.
- Themes: patrol maps other than Level 1 (`m.theme.id` ∈ `clearing, autumn, ash, snow`, world.js `THEMES`) reuse the
  clearing module with `palette` picked by theme, and the curved-path versions of `leashRing`.

### 6.2 Asset registry changes (assets3d.js)

- Generalise the routing in `loadAssets` L327-336: a GLB named `env_<level>.glb` or `props_<level>.glb` is `split()`
  into `models.env` / `models.props` (names must be unique across files; prefix by level if needed); `add_<kind>.glb`
  → `models.add[kind]`; `critter_<kind>.glb` → `models.critter[kind]`; `boss_parts.glb` → `models.bossParts[name]`
  (§6.4). Today everything unknown lands in `models.extra[fileName]` and the only reader is `makers.add`
  (`models.extra['add_' + kind]`).
- Let a record say whether to merge its skinned parts instead of the file-name regex at L324 (e.g. merge every
  `add_*`, `critter_*`, villager).
- Per-level loading: `manifest.json` stays the list of what exists; `loadAssets(files)` should accept a subset so a
  level loads `LEVELS3D[id].assets` (plus the shared set) at `nextMap`, behind the store screen.

### 6.3 Props with states, and critters

**Props** (`g.props[i]`: `{ id, kind, x, y, r, w, h, hp, maxhp, state: 'up'|'down'|'gone'|'carried', burning, burnT,
seed, fallA, hitT, vx, vy, broken, … }`, kinds from props.js `KINDS`; 48 kinds across the levels). They can number in
the hundreds, mostly static, so **do not** use `view()`:

- One `InstancedMesh` set per `(model name)` where model name = `spec.states[p.state]` (or `spec.model`), sized to a
  capacity that grows by doubling, `instanceMatrix` `DynamicDrawUsage`, plus `instanceColor` for per-instance tint
  (white normally; `lerp → #1a1410` by burn progress for char; ×(1 + 3·flash) while `p.hitT > 0`). `MeshToonMaterial`
  multiplies `instanceColor` with vertex colours for free, so no material clones.
- A `PropBatcher` keeps `Map(prop → { model, slot })`. Per frame it only touches props that are **dirty**: the rules
  set `g.propsDirty` on add (props.js L40); on the 3D side also compare a cheap signature per prop
  (`state, burning, broken, hitT > 0, x, y, fallA`) for props inside the camera's chunk window. A state change moves
  the prop to another model's batch (swap-remove in the old one).
- Falling: `state === 'down'` with `fallA` → rotate the instance about its foot toward `fallA` over ~0.3 s (keep a
  small per-prop tween on the 3D side), or switch to the `_down` model when the tween ends.
- `carried` (rubble in the boss's mouth): one ordinary object parented to the boss's `mouth` bone (`inst.mouth`).
- `p.burning`: add `FLAMES`/smoke through `fx.layers` (the code in `doFires` L746-769 reused with the prop's size),
  capped by distance to the camera.
- Sort order is free in 3D (depth buffer); the 2D `sortY` hacks are not needed. Tall props (walls, towers) between
  the camera and the boss will hide him: give `spec.fade = true` kinds a second, alpha-faded batch used while the
  prop's screen rectangle covers the boss (the 2D game handles this in `art.over`; check each level's art block).
- Chunk the batches (one batch per chunk × model) only for maps where a single batch would exceed a few hundred
  instances; otherwise set `frustumCulled = false` and rely on the instance count.

**Critters** (`g.critters[i]`: `{ id, kind, x, y, hp, r, dead, gone, walk, fx, moving, scared, hitT, seed, … }`;
11 kinds: `cow, pig, chicken, cart, horse, villager, evil_cow, rat, city_folk, fen_steer, fen_mino`): tens, animated,
so they fit the existing actor path:

- `syncCritters(g, dt, t)`: `view(c, 'critter:' + c.kind, makers.critter(c.kind))`, `heading()` for yaw (they only
  have `fx` = ±1), `track()` for pace, a new `hooks.critter(c, g, st)` → `idle | walk | run (c.scared > 0) | death`,
  `tintView({ flash: c.hitT > 0 ? 0.4 : 0 })`. Merge their skinned parts (one draw each), outline 0.1, shadow optional.
- If a level has many identical critters (rats, chickens: > 30), use rigid instancing instead: an un-skinned model
  with a 2–3 frame "hop" done by bobbing/rotating the instance matrix, in the prop batcher.
- Critter corpses: remove the `if (c.critter) continue` at L1494 and route `c.kind` to
  `LEVELS3D.corpses[kind]` (model on the last frame of `death`, drained colours via `deadGeometry`).
- Level adds: fix `syncAdds` first (wrap `fromModel` views so `v.body` exists, e.g. `body = inst.scene`; call
  `animate(v, hooks.add(a, g, st), dt)`), add `hooks.add` (`idle | walk | attack` keyed on `a.swing`/`a.cast`,
  `death` is never seen: adds vanish), and models for `gnasher, spitter, necro, skeleton, skel_tank, skel_melee,
  skel_caster, skel_healer, skel_rider, skel_king, skel_cow, skel_pig` (the `skel_*` hero variants can be one skeleton
  rig with swappable gear, like `hero.glb`'s `only` mechanism).

### 6.4 The boss's modular LOOKS

`LOOKS` (world.js L78): `head` 6 (`Snout, Cyclops, Croc snout, Turtle beak, Bird beak, Booper`), `horns` 5 (`Bull
horns, Ram curls, Antlers, No horns, Short Horns`), `neck` 5 (`Bare, Lion mane, Spiked collar, Long neck, Frill`),
`back` 5 (`Shag, Dorsal plates, Shell, Mushrooms, Bat wings`), `tail` 6 (`Tuft, Club, Stinger, Whip, Fox brush,
Switch`), `limbs` 4 (`Claws, Hooves, Talons, Tentacles`), `legs` 4 (`Four legs, Six legs, Eight legs, None`),
`marker` 5 (effects only, already done in fx3d `doMarker`, except 3 "Victim on a cross" which shows sparkles), plus
`look.fur` (`#rrggbb` or null) and `look.cow`. `g.look.<part>` is the option index.

What `boss.glb` offers today: one skinned mesh `BossMesh` (12 primitives by material) on armature `Boss`, 25 bones:
`root > body > spine > neck > head > { jaw, mouth (non-deform, the fire origin), ear_L, ear_R }`; `body > { tail1 >
tail2 > tail3, coat }`; `spine > leg_F{L,R}_up > leg_F{L,R}_low > paw_F{L,R}`; `body > leg_B{L,R}_up > leg_B{L,R}_low
> paw_B{L,R}`. There are **no sockets other than the bones**, and the default parts are not separable: horns, tusks,
claws, tail and fur locks are `add_part` calls into the one bmesh, and the head, snout and legs are part of the
metaball body (§4.3).

Proposed (smallest change that scales to 6·5·5·5·6·4·4 combinations without a GLB per combination):

1. **Tag parts by slot in boss.py.** Give `add_part` a `slot` argument (`'head:0'`, `'horns:0'`, `'neck:0'`,
   `'back:0'`, `'tail:0'`, `'limbs:0'`, `'legs:0'`, or `'core'`) and collect faces per slot. At the end build **one
   mesh object per slot option** instead of one `BossMesh`, each parented to the same armature with the same vertex
   groups, named `<slot>_<index>_<name>` (`horns_0_bull`, `horns_1_ram`, `back_2_shell` …) and `core`. Export all in
   one `boss.glb` (the glTF exporter writes them as several skinned meshes sharing one skin; three loads them bound
   to one skeleton, and `SkeletonUtils.clone` keeps that).
2. **Engine.** `makers.bossOf(look)` passes a visibility filter to `instantiate` (generalise `only`):
   hide every object whose name matches `/^(head|horns|neck|back|tail|limbs|legs)_(\d+)_/` with index ≠
   `look[slot]`. Hidden meshes cost nothing; outlines are children of their mesh, so they hide too. Key the boss view
   on `bossKey(look)` (art.js L358) instead of L1206's `[fur, cow]`. Invalidate `backGrid` per key and build it only
   from visible meshes (`backHeight` L1353), so the rider and the sigil sit on a shell or plates correctly.
3. **Where each slot attaches** (bone weights for new parts):
   - `horns` → `head` (rigid). Default: two `sweep`s at boss.py L514-520.
   - `head` → `head` + `jaw` (+ `ear_*`); **`mouth` must stay at the mouth tip of each head** — either author every
     head to the same mouth point (rest three (16.18, 7.28, 0) × 0.85·1.18 scaling as built), or add one non-deform
     bone per head `mouth_<i>` and have the engine pick `scene.getObjectByName('mouth_' + i)`. Requires taking the
     head, snout and jowl metaballs out of the body (end the core at the neck; the seam hides under the ruff), and
     building the default Snout as `head_0_snout`.
   - `neck` → `neck`/`spine` (mane, collar, frill rigid on `neck`; "Long neck" changes proportions: either a longer
     neck mesh with the head bone's rest position unchanged and the head mesh drawn further out via a per-look
     offset on the `neck` bone at runtime — `bone.position` add after `mixer.update` — or a separate core variant).
   - `back` → `body`/`spine` blended as `torso_w` does; the shag locks (`LAYERS`, L726) become `back_0_shag` and keep
     the `coat` bone; plates/shell/mushrooms rigid on `spine`/`body`; bat wings want two extra bones (`wing_L`,
     `wing_R`, children of `spine`) keyed in `idle`, `walk`, `roar`, `evade_run`.
   - `tail` → `tail1..3` (`tail_w(t)`); club/stinger tips rigid on `tail3`.
   - `limbs` → `paw_*` (claws at L525-536; hooves/talons replace them; tentacles replace the lower legs: weight along
     `leg_*_low` → `paw_*`).
   - `legs` is the hard one: the rig has 4 legs solved by IK in every clip. Build the legs as their own metaball
     meshes (not in the core body), add middle pairs `leg_M{L,R}_*`/`leg_N{L,R}_*` to `BONES` (raise the 25-bone
     assert to ~37), solve them in `apply_pose` with phase-shifted copies of the existing foot targets (`PHASE` L1051,
     `gait()` L1014), and export `legs_0_four`, `legs_1_six`, `legs_2_eight`; `legs_3_none` is an empty slot plus a
     runtime drop of the `body` bone height (or a slug-skirt mesh on `body`). Unused leg bones animate invisibly.
4. **Fur colour and cow.** Unchanged for colour: tint role `fur` to `coatRamp(look)[4]` (L1079); extend the tint to
   every visible part that uses `fur` (it already does: tint is by role). Cow spots: add a second material `fur_spot`
   on a noise-selected subset of body faces in boss.py; the engine tints `fur` white and `fur_spot` to `look.fur`
   when `look.cow`, and both to the coat otherwise.
5. Bone budget: 25 now; with wings and 8 legs ~39. Fine for one boss.
6. `boss_preview.py`: extend `EXPECT`, and render a sheet per slot (each option on the default body).

### 6.5 New boss clips and abilities

Ability kinds in `ABIL` (world.js L23): `swipe, stomp, breath, roar, shake` (have clips), `tail` (plays `swipe`; it
hits **behind**: `back: true`, wind 0.3), `summon` (plays `roar`; wind 0.5), `beam` (plays `roar`; wind 0.9, dur 1.4),
`ice` (plays `stomp`; wind 0.3), `charge` (plays `evade_run` ×1.8; wind 0.35 then a run at 150 px/s), `haste` (none).
The stand-ins are mistimed against their own `HIT` entries (`tail` 0.22 vs wind 0.3 is rescaled by the hook's
`HIT/wind` factor, so the strike still lands on time, but the pose is a front paw swipe for a tail sweep).

To add a clip:

1. boss.py: write `def tail(t, u): return { 'body': (…), 'tail1': (…), 'foot_FL': foot_world('FL', …), … }` next to
   the others (L1028-1312) and register it with `make_clip('tail', 0.6, tail)` in the clip list; put the hit at the
   ability's `wind` (0.3 s for `tail`) and say so in `README-boss.md`. Add the name to `EXPECT` in
   `boss_preview.py` L34 (the preview then fails if it is missing) and to its pose sheets.
2. render3d.js: set `BOSS_CLIP.tail = 'tail'` (L43) and `HIT.boss.tail = <the clip's hit time>` (L33). Nothing else:
   `hooks.boss` L49-54 syncs the clip to `a.t * HIT/wind`, `animate` handles the fade. For clips with phases that do
   not map linearly onto `a.t` (charge: wind-up, run, skid) return different clips from the hook by `a.fired`
   (`charge_wind` one-shot, then `evade_run` loop while running; the hook already special-cases `charge` at L55).
3. Suggested new clips: `tail` (spin/sweep behind), `summon` (rear + slam, 0.5), `beam` (brace, head low, mouth open
   held for 1.4 s — the beam should start at `mouth`, today `syncRare` L1846 starts it 10 px ahead at height 8),
   `ice` (short stomp, 0.3), `charge_wind` (paw the ground, 0.35), `haste` (a quick shake-off, optional), and the
   level scenes if any use the boss (`g.scene`: cow abduction, minotaur — check world.js `SCENE` L912).
4. Effects for a new ability go in fx3d: a `doX(g, T)` called from `update` (L605-617), drawing through
   `NORM/ADD/DEC/DECA/FLAMES`; if it replaces a render3d fallback, add its name to `handles` (L1168) and count it with
   `cnt('<kind>')` so `check.mjs` can see it. Telegraph shapes come for free from `doTelegraph` as long as the ability
   has `range` and either `arc` (sector) or `width` (lane) in `g.abil[k]`.
5. Hero/add clips follow the same pattern: add to `clips_for` + `CLIP_ORDER` (heroes.py) or a `clip(...)` call
   (riders.py), then return the name from the relevant hook. Hooks are exported and replaceable
   (`import { hooks } from './render3d.js'`).

### 6.6 Order of work suggested by the code

1. Camera on `g.cam` + shadow follow + chunked scenery flush (unblocks every non-Level-1 map).
2. `levels3d/` registry; move Level 1 into `levels3d/clearing.js` with no visual change (`scenes.mjs` before/after).
3. Prop batcher + critter views + critter corpses + fixed adds; extend `check.mjs` `__present` and the strict kinds.
4. Boss slots in boss.py + look-keyed boss view.
5. Per-level modules and assets, level by level; missing fx (prop fires, water, shots).
6. main3d flow (store, `nextMap`, music stages, saves, look screen).

### 6.7 Asset count (from the registries, for planning)

Existing: 17 GLB files (boss; 9 heroes; rider; horse; 3 pets; `env.glb` with 20 objects; `props.glb` with 12).
New models implied by the rules' registries: **48 prop kinds** (many with 2–3 state variants: up / down / rubble),
**11 critter kinds** (8 of which have corpse art), **12 add kinds** (10 in `ADDS` + `skel_cow`, `skel_pig`), **28
non-default boss look parts** (35 slot options once the 7 defaults are split out) + wing/leg bones, 1 `king`, and
per-level scenery (ground dressing, trees per theme, walls/buildings where they are not props). About **100 new
models**, before state variants.

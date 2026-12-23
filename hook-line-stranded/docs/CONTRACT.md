# Hook, Line & Stranded: builder's contract

A first-person 3D fishing adventure for vibecodedslopware.com. three.js r188 (vendored), plain ES modules, **no build
step, no downloads, no paid services, no network assets**. Everything is made here: code, Sculta, Blender.

## The game

**Phase 1, survival.** Washed up on Castaway Cay. Fish, sell to the island's vendor, keep yourself fed, buy the
island's best rod, reel and bait, then buy the boat to the next island: Castaway Cay (white-sand tropics, noon) →
Mangrove Hollow (swamp, golden hour) → Frostfang Fjord (snow and black water, cold morning) → Lantern Harbor (stone
quays, paper lanterns, dusk into night) → Ember Atoll (black sand, volcano, red sunset) → your own hull.
Sometimes you reel up a boot.

**Phase 2, the Open Blue.** Your boat starts as a raft. Salvage flotsam, build it up module by module into a huge
ship, sail between spots, enter fishing tournaments against rival anglers.

## The bar

The owner asked for AAA, "almost photorealistic", and above all **fish that look real**. Realistic water, a beautiful
sky, unique islands, piers and docks. Never trade looks for speed of delivery. Concretely:

1. **Material**: every surface shows what it is (grain, pores, wear), with normal/roughness detail. No flat colour.
2. **Shape in three sizes**: silhouette, secondary forms, small accents. Nothing is a bare box, cylinder or cone.
   Edges bevelled or worn. Nothing perfectly straight or evenly spaced in nature or on an old dock.
3. **Colour that moves**: hue and value vary within one material; dirt and wetness at the base; baked AO.
4. **Character**: each place and object has one idea you remember. Original designs only; no brands, nothing copied.
5. Judge **in the game**, at the camera the player uses, beside its neighbours. Screenshot, look, criticise like a
   hard art director, fix. At least three rounds on anything important.

## Rules for builders

- **Edit only the files you own** (table below), plus new files inside your own folder/prefix. Need a change
  elsewhere? Say so in your final report (or SendMessage to "main"). Do not "quickly fix" another owner's file.
- Never run git. Never start a long-running server. Never touch the deployed site. Do not install packages.
- Many builders share one PC. Run Blender through the queue:
  `node hook-line-stranded/tools/slot.mjs "C:/Program Files/Blender Foundation/Blender 5.1/blender.exe" --background --factory-startup --python your.py`
  (tools/shot.mjs queues by itself). One heavy job of yours at a time.
- Screenshots: `node hook-line-stranded/tools/shot.mjs --url "?autostart&nosave&island=frostfang" --out <png> [--eval "..."] [--fps]`
  (read its header). Put your shots in `hook-line-stranded/docs/shots/<your-name>-*.png`. For studio views of your own
  models, write a small page `hook-line-stranded/tools/<name>-view.html` (set `window.__ready = true` when drawn) and
  shoot it with `--url "tools/<name>-view.html"`. Use the same importmap as index.html with `../vendor/...`.
  Do not use the Browser pane or computer-use tools: they are shared and will collide.
- Performance budget: 60 fps at 1600x900 on a mid GPU. A whole location should stay under ~500 draw calls and
  ~1.5 M triangles. Instance vegetation and repeated props. Runtime-generated textures: 512–1024 px (2048 only for a
  hero), generated once and cached. A location must build in under ~3 s.
- Shared things you cache across locations must be marked `geometry.userData.shared = true`,
  `material.userData.shared = true`, `texture.userData.shared = true`, or `world.load` will dispose them.
- A failed module is logged to `ctx.errors` and replaced by nothing. shot.mjs prints it. Zero errors from you.
- End with a short report: what is done, what is not, full paths of your best screenshots, lines you need in files
  you do not own.

## Conventions

Metres, +Y up, sea level y = 0. `yaw` is three's `rotation.y`; the camera at yaw 0 looks -Z, at PI looks +Z.
Camera near 0.1, far 5000. Layer 1 (`ctx.LAYER_NOREFLECT`): visible to the player, left out of reflections (rod,
line, held fish, particles). Tone mapping and post belong to the pipeline: materials are ordinary linear PBR, colour
textures `SRGBColorSpace`, do not tone map in your own shaders (include `<tonemapping_fragment>` /
`<colorspace_fragment>` in custom ShaderMaterials so three handles it).

## ctx (window.__hls)

`ctx.{renderer, scene, camera, events, input, state, params, time:{t,dt}, mode, setMode(m), travelTo(locationId)}`
and one field per module: `audio surfaces flora sky water fx pipeline ui world player fishing sea tournament life`.
Modes: `title, walk, fish, catch, menu, sail, build`. Test helpers: `ctx.step(n)`, URL `?autostart&nosave&island=ID
&money=N&gear=max&phase=2&manual`. Read the core before you start: js/main.js, js/core/*.js, js/data/*.js,
js/world/world.js, js/player/player.js. Data tables (fish, gear, islands) are the orchestrator's: ask for changes.

## Loading

Target: title up within 3 s, playable within 8 s. `js/boot-title.js` draws the title card before three.js has
arrived; `js/main.js` builds the island behind it. Slow work goes to a module worker (fishWorker, gearWorker,
junk-plate-worker). Workers have no import map: anything a worker loads imports three by relative path. Shaders are
asked for early with `renderer.compile` / `compileAsync` so the driver links them in parallel.
`renderer.debug.checkShaderErrors` is off (several seconds of a cold start): add `?shadercheck` while writing shaders.
New surface recipes used by an island go in `USES` in world/surfaces.js (only speed depends on it).

## Module APIs

Factories are `createX(ctx)` (may be async) returning the object stored on ctx. `update(dt, t)` is called per frame.
The stubs in the tree are the working minimum: replace them, keep the signatures.

### render/sky.js (sky)
`{ sunDir: Vector3, sunColor: Color, sun: DirectionalLight, preset, setLocation(id), update(dt,t) }`
Owns sky dome (physically plausible atmosphere, clouds with depth and lighting, stars/moon where the preset calls for
it, distant horizon), all global lighting (sun with soft shadows that follow the player, ambient), `scene.environment`
(PMREM of the sky, so metals, water and fish reflect the real sky) and `scene.fog`. Presets per location in
`render/presets.js`: castaway noon, mangrove golden hour with haze, frostfang cold clear morning (maybe aurora-tinted),
lantern dusk/blue hour with stars, ember red-orange sunset with volcanic haze, open = big weather sky. `preset` must
expose what water needs: `{ deepColor, shallowColor, waveScale, choppiness, clarity, foam, fogColor, fogDensity,
night: 0..1 }`. The sky mesh must be drawn in the reflection pass too.

### render/water.js, render/effects.js, render/pipeline.js (water)
water: `{ mesh, heightAt(x,z,t?) , normalAt(x,z,out), setLocation(id), update(dt,t), setUnderwater? }` — CPU
`heightAt` must match the displaced surface (bobber, boats and flotsam float on it). Realistic ocean: Gerstner/FFT-like
swell plus fine normal detail, sky reflection plus planar reflection of the scene, depth-based refraction and
absorption from the scene depth (clear turquoise shallows showing sand and swimming fish, murky in the mangroves, black
in the fjord), shoreline foam and wet lapping, sun glitter, caustics on the shallow bed, no visible tiling, sensible
horizon. Swell must be calm enough near shore that docks (deck y ≈ 1.1) never submerge: amplitude ≤ 0.25 m inshore,
may be larger in `open`. Reads colours from `ctx.sky.preset`.
effects (ctx.fx): `splash(pos, scale=1)`, `ripple(pos, scale=1)`, `drip(pos)`, `sparkle(pos)`, `update(dt,t)`.
pipeline: `{ render(dt), resize(w,h), setQuality('low'|'high') }` — reflection pass, opaque pass with depth, water,
post (HDR, bloom, ACES/AgX-style tone map, per-location grade, subtle vignette, anti-aliasing). Honour
`ctx.state.data.settings.quality`.

### world/surfaces.js (surfaces)
`get(name, opts={}) -> MeshStandardMaterial|MeshPhysicalMaterial` with generated tileable map + normalMap +
roughnessMap (cached, `userData.shared`). **1 UV unit = 1 metre.** `opts` = any material params, plus
`{ tint, repeat, vertexColors, wet }`. Names (all must work): sand wet_sand black_sand rock cliff granite basalt soil
mud grass snow ice moss bark palm_bark leaf palm_frond pine_needles planks old_planks painted_wood thatch rope canvas
rust iron brass copper roof_tile stone_block cobble plaster paper glass.
`terrain({ layers:[n0,n1,n2,n3], ... }) -> material` for heightfields: blends up to 4 named surfaces by a vec4
geometry attribute `splat` (weights), world-space projected (triplanar on steep faces), with macro colour variation so
it never tiles visibly, vertex colour as paint if present, and darkening/wetness near y = 0.
`names`: the list.

### world/flora.js (flora)
`createFlora(ctx)` returns builders, each returning an Object3D with its origin at the ground:
`palm({height,lean,seed}) pine({height,seed,snow}) mangrove({height,seed})` (arching prop roots into water)
`broadleaf({height,seed}) blossom({height,seed}) deadTree({height,seed}) bush({size,seed}) fern({size,seed})
rock({size,seed,kind:'granite'|'basalt'|'limestone'|'mossy'})`, and scatterers that take `points:[{x,y,z,s?}]` and
return one (instanced) object: `grass({points,height,color,seed}) reeds({points,seed}) flowers({points,seed,color})`.
`update(dt,t)` drives wind (call is from main.js). Real-looking foliage (alpha-tested leaf cards / frond meshes,
translucency), not blobs or cones. Geometry is cached per seed bucket and shared.

### world/islands/<id>.js (island builders, one owner each)
`export async function build(ctx)` returning
```
{ group,
  heightAt(x,z),                   // terrain height, any x,z (seabed is negative; falls off to -12 or deeper)
  decks:[{x,z,w,l,yaw,y,surface}], // flat walkable rectangles above terrain (dock, pier, porch); surface 'wood'|'stone'
  colliders:[{x,z,r,top?}],        // blockers (trunks, rocks, stall counter, railings as a row of circles). `top` =
                                   // height of the blocker: it blocks only while the ground being stepped onto (walkY at
                                   // the destination) is below `top`. world.canStand also rejects steps of more than
                                   // 0.65 m up or down, and terrain rising more than 0.9 m over 0.6 m (decks exempt)
  spawn:{x,z,yaw}, vendor:{x,z,yaw}, mooring:{x,z,yaw},
  interactables:[{id:'vendor'|'boat'|..., pos:Vector3, radius, label:string|fn, action:fn, enabled?:fn}],
  update?(dt,t), dispose?() }
```
Layout rules are at the top of js/data/islands.js. The two interactables `vendor` (emit `'vendor:open'`) and `boat`
(at the end of the dock, emit `'passage:open'`) are required; copy them from world/islands/_stub.js. Player walks
where `walkY >= -0.35` with steps ≤ 0.65 m: check the walk from spawn to vendor and to the dock end works
(`ctx.world.canStand`). The dock end must have ≥ 3 m of water around it and open sea ahead (+Z) to cast into, at
least 45 m clear. Build your own unique dock/pier, vendor stall (put `createVendor(ctx,'<id>').object` from
`../../characters/vendors.js` behind its counter and call its `update`), landmarks and set dressing; use
`ctx.surfaces` and `ctx.flora` for materials and plants; make the seabed near shore interesting (it is seen through
the water). Draw something on the horizon (far islets, mountains) so the sea is not empty. Put your file and helpers in
`world/islands/<id>*.js`; don't edit index.js or _stub.js.

### characters/vendors.js (vendors)
`createVendor(ctx, islandId) -> { object, update(dt,t) }`. Five distinct, believable people (names and titles in
data/islands.js), standing, origin at the feet, facing +Z, ~1.75 m, idle animation (breathing, weight shift, head
turns toward the player when near). Sculpted properly (Blender/Sculta GLB in `assets/vendors/`, or code): real faces,
hands, clothes with folds; no capsule-and-ball mannequins.

### fish/fish.js, fish/species/*.js (fish-engine, then fish artists)
`createFish(id, { length, hi=false }) -> { object, length, info, built, ready, update(dt, {speed=1, turn=0, thrash=0}),
dispose() }`. It returns at once: the meshes are built in a worker and arrive with `ready`; `info` is null until then.
object: Group, origin at body centre, **nose +Z**, up +Y, nose-to-tail = `length` metres (default the species' mid
size). `hi:true` is the close-up hero (catch screen, field guide). Swimming: travelling body wave + fin motion;
`thrash` for a fish on the line or held out of water. Low detail instances must be cheap (≤ 1.5 k tris, shared).
`async fishPortrait(ctx, id, {w=512,h=320}) -> dataURL` side-on studio render (cached), used by the field guide.
Species specs: `fish/species/{castaway,mangrove,frostfang,lantern,ember,open}.js`, one owner each, keyed by the ids in
data/fish.js. The fish engine writes the spec schema in `docs/FISH.md`.

### fish/junk.js (junk)
`createJunk(id) -> { object, length, update(dt), dispose() }`, ids in data/fish.js JUNK. Origin at centre.

### fishing/gearModels.js (gear-models)
`createRod(rodId, reelId) -> { object, tip: Object3D, setBend(amount 0..1, dirX -1..1), spinReel(speed), update(dt,t), dispose() }`
object origin at the grip (where the right hand holds), rod pointing -Z (view space), total length 1.8–2.4 m, first
person **with hands/forearms** on it. Each of the 11 rods and 11 reels looks different (ids in data/gear.js). `tip` is
where the line leaves. `createLure(baitId) -> { object, update, dispose }` a float/bobber + lure per bait.

### fishing/fishing.js (fishing)
`{ hud, busy(), cancel(), update(dt,t) }`,
`hud = { state:'idle'|'charging'|'flying'|'waiting'|'nibble'|'bite'|'fight'|'landed', power, tension, stamina,
distance, hint, fishDir:-1|0|1, jumping }` (ui draws it).
In `walk` mode with water ahead: hold LMB to charge, release to cast (power + rod.cast → distance). Then mode
`fish`. Line, bobber on `water.heightAt`, visible fish shadows/real `createFish` swimming below, hotspots (swirls,
jumping fish) that improve the catch (`rollCatch({hotspot:true})`). Nibbles, then a bite window: click to hook (too
early spooks). Fight: hold LMB reels, release eases; A/D leans the rod against the run; tension vs rod.strength and
reel.drag; fish stamina; jumps you must not reel through; line snaps or hook slips. RMB/Q reels in. Junk comes up
lazily. Landing: mode `catch`, the real model presented to camera (turnable by mouse, splash, drips), then ui shows
the card and emits `'catch:resolve' {action:'keep'|'release'|'eat'}`; fishing calls `state.record` at landing and
`state.addCatch` on keep (`eat` = `state.feed`). Uses `core/catch.js`, `state.starving` weakens reeling.
Emits: `fishing:state`, `fishing:cast {power}`, `fishing:splash {pos}`, `fishing:nibble`, `fishing:bite`,
`fishing:hooked {catch}`, `fishing:jump`, `fishing:lost {reason}`, `fishing:landed {catch, newSpecies, record}`,
and `sfx`. Must work from a boat deck (phase 2) too. Expose `ctx.fishing.debug.force(speciesOrJunkId)` to skip to a
landed catch for tests, and `debug.hook(id)` to start a fight.
Other modules may register extra cast targets: `ctx.events.emit('fishing:target', {id,pos,radius,onReel})` /
`'fishing:target:remove' {id}` — if the lure lands within radius, fishing drags it in and calls `onReel()`
(sea uses this for flotsam salvage).

### ui/ui.js, css/ui.css (ui)
`{ root, panelOpen, openPanel({id,title,className,render(body,ui),onClose}) -> close, refresh(), closePanel(),
toast(text, kind), fade(async fn), update(dt,t) }`. openPanel sets mode `menu` and restores it on close. Owns: title
screen (start/continue/new, emits `game:start {fresh}`), HUD (money, cooler, hunger, equipped gear, location,
objective/progress toward passage), prompts (`prompt {text}`), toasts (`toast {text,kind}`), fight HUD from
`ctx.fishing.hud`, catch card (on `fishing:landed`, after the reveal; emits `catch:resolve`), vendor shop (`vendor:open`:
sell, gear tiers with stats, food, greetings), passage panel (`passage:open`: what is missing, buy boat →
`state.buyPassage()`), cooler/inventory (I), field guide of all species with `fishPortrait` and a turnable 3D viewer
(J or L), pause/settings (P or Esc; volume, music, quality, mouse sensitivity, reset save), how-to-play hints for the
first minutes, touch controls on touch devices (drive `ctx.input.setKey/setMouse/addLook`). Beautiful and restrained:
a game UI, not a web page. System fonts or fonts copied from elsewhere in this repo (with their licence) into assets/.

### sea/sea.js, sea/openworld.js, sea/build.js, sea/salvage.js (sea)
Handles `passage:bought {to}`: a playable voyage (you steer the newly bought boat across open water to the next
island's silhouette, W/S throttle, A/D rudder, chase camera, wake, ~30–45 s, skippable with a key) then
`ctx.travelTo(to)`. Location `open` (openworld.js, same builder shape as an island): the Open Blue with your vessel,
distant harbors/islands, fishing spots, drifting flotsam (salvage via `fishing:target`). The vessel is walkable (decks)
and drivable (E at the helm → mode `sail`; E again to stop). Build menu (B) buys modules with money + materials
(state.data.modules/materials), and the ship visibly grows in stages from a raft to a great vessel. Sail back to any
unlocked island and return. Module ids used elsewhere: `livewell`, `cold_hold` (bigger cooler), `galley` (slower
hunger). Owns state.data.boat/modules/materials writes. Emits `voyage:arrived {id}`.

### sea/boats.js (boats-art)
`createBoat(ctx, kind, opts) -> { object, kind, length, width, maxSpeed, decks:[{x,z,w,l,y}] (boat-local),
helm:{x,y,z}, colliders:[{x,z,r}], setModules?(ids), update(dt,t), dispose() }`. Bow toward +Z, waterline at y = 0.
Kinds: `dinghy skiff cruiser trawler` (the passage boats, also moored at docks: `rowboat` for decoration) and the
player's vessel `raft deck sloop trawler_own flagship` (hull stages) with `opts.modules` adding visible modules:
`sail engine engine2 livewell cold_hold galley cabin fish_finder outriggers rod_holders fighting_chair crane
trophy_mast lanterns figurehead`. `opts.name` / `opts.port` set the `cruiser`'s transom lettering.

### sea/tournament.js (tournament)
`{ active: null | {name, timeLeft, rows:[{name,kg,you}]}, update(dt,t) }`. Five tournaments of rising stakes held in
the `open` location (entry at a committee boat / buoy interactable or the key T in `open`): entry fee, 3–5 minutes,
rival anglers with personalities whose catches arrive over time (core/catch.js), live leaderboard (own DOM, consistent
with css/ui.css), prizes, trophies (`state.data.trophies`), the final one crowns the game with an ending. Scores from
`fishing:landed`.

### world/life.js (life)
Ambient life per location (listen to `location`): gulls/frigatebirds/herons circling and perching, crabs scuttling,
turtles and dolphins surfacing, small reef/shore fish schools in the shallows (use createFish low), fireflies,
butterflies, falling snow, lantern moths, embers. Cheap, instanced, believable.

### audio/audio.js (audio)
All sound synthesised with WebAudio (no files): per-location ambience (surf, wind, birds, frogs, harbour, volcano),
adaptive music per location and for fights and tournaments, and effects for `sfx {name,volume?,pos?}` and the fishing
events (cast whoosh, plop, splash, reel clicks tied to reel speed, drag scream, tension creak, snap, land fanfare by
rarity), shop and UI sounds, engine/sail sounds in `sail` mode. Starts on first user gesture. Honour
`state.data.settings.volume/music`. Sfx names: step_sand step_wood buy sell eat cast plop splash splash_big reel snap
bite nibble land land_rare ui_click ui_open salvage build horn engine.

## Ownership

| owner | files |
|---|---|
| orchestrator | index.html, style.css, js/main.js, js/core/*, js/data/*, js/world/world.js, js/world/islands/index.js + _stub.js, js/player/*, tools/shot.mjs, tools/slot.mjs, docs/CONTRACT.md |
| sky | js/render/sky.js, js/render/presets.js, js/render/clouds*.js |
| water | js/render/water.js, pipeline.js, effects.js, post*.js |
| surfaces | js/world/surfaces*.js |
| flora | js/world/flora*.js |
| island:ID | js/world/islands/ID*.js, assets/ID/ |
| vendors | js/characters/*, assets/vendors/ |
| fish-engine | js/fish/fish*.js, js/fish/species/castaway.js, docs/FISH.md |
| fish:ID | js/fish/species/ID.js |
| junk | js/fish/junk*.js, assets/junk/ |
| gear-models | js/fishing/gearModels*.js, assets/gear/ |
| fishing | js/fishing/fishing*.js, js/fishing/line*.js |
| ui | js/ui/*, css/ui.css, assets/ui/ |
| sea | js/sea/sea.js, openworld.js, build.js, salvage.js, voyage.js |
| boats-art | js/sea/boats*.js, assets/boats/ |
| tournament | js/sea/tournament*.js |
| life | js/world/life*.js |
| audio | js/audio/* |

## Tools for art

- **Sculta** (`sculta --help`, `sculta spec`, `--topic scene|curves|deform|uv`): local modelling engine, very good at
  hard surfaces (bevels, booleans, lofts, revolves, arrays): boats, reels, lanterns, hardware, junk, architecture.
  `sculta eval --scene --out x.glb --render x.png x.sculta`. The owner asked for it to be used: keep `.sculta` sources
  in `tools/sculta/<your-name>/`. Import its GLB in Blender to sculpt further, UV, paint vertex colour, bake AO and
  export; or load it directly and give it `ctx.surfaces` materials by mesh/material name.
- **Blender 5.1** headless (see the queue above): organic shapes, rigs, AO bakes. Keep the build script in
  `tools/blender/<your-name>/` so assets rebuild. Seed any noise.
- **Code** (three.js) for anything generated at run time (usually smallest download and most controllable).
- GLB budget: keep total downloads of your area under 3 MB (assets/vendors: 4 MB, for hair and the baked face maps); no texture images in GLBs (materials come from code).

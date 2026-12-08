# The Endgame is 3D — the rest of the game

Tim's brief (2026-12-07, after the Level 1 demo shipped): **"do the rest of the game."** Same rule as the demo:
**only the assets and the rendering change; everything else stays exactly the same** — rules, numbers, levels, raids,
abilities, the Hoard, saves, menus, wording, sounds, music. Look: somewhat cartoony, like a Miyazaki film (painterly,
warm, lush, soft), our own designs. Read `../SPEC.md` (the demo's contract) first; everything in it still holds unless
this file says otherwise.

Surveys of the 2D game and of the demo's code are in `docs/survey/` — **read the ones for your job before you start**:
`demo3d.md` (engine map, asset how-to, tools), `render.md` (what the 2D renderer draws, boss parts, HUD), `world.md`
(abilities, adds, every list on `g`), `meta.md` (shell: title, menus, Hoard, saves), `level-<id>.md` (one per level).

## Ground rules for every agent

- Worktree `C:\Projects\vibecodedslopware-endgame3d`, branch `endgame-3d`. Touch only `the-endgame-is-3d/` and only
  the files your task owns (listed in your brief). **Never edit `the-endgame-is-me/`.** Do not commit, stash, reset or
  switch branches; the orchestrator commits. Other agents are working in the same folder at the same time on other
  files: never revert or "clean up" a file you do not own, and re-read a shared file right before you edit it.
- If you need something from a file you do not own, solve it on your side, or leave a note in your doc file under
  "Needs from others" and code defensively (feature-detect, fall back) so nothing crashes meanwhile.
- The 3D side reads `g` and never writes to it, and never hangs objects off `g` (the save packer throws). Keep
  renderer state in `WeakMap`s / `Map`s keyed by the game object or the entity.
- Verify by running it: dev server `PORT=<your port> node tools/dev.mjs` from the worktree root (stop it when done),
  screenshots with the tools in `tools/` or `node datacenter/tools/shot.mjs` (see `survey/demo3d.md` §5), and **look
  at the pictures**. Blender: `"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background
  --factory-startup --python <script>`; render previews to your scratch folder and look at them.
  No Python on PATH outside Blender; use node for scripts.
- Write what you built in your doc file (named in your brief) so the next agent can use it without reading your code:
  the API, names, how to test, known gaps. Be exact.
- A missing model must never crash the game: every lookup falls back to a placeholder.

## Architecture (who owns what)

```
the-endgame-is-3d/
  js/main3d.js, index.html, js/hud.js      shell      (near-verbatim copy of the 2D main.js on the 3D renderer)
  js/render3d.js                           core       (renderer shell: scene, camera on g.cam, lights, chunks, views)
  js/assets3d.js                           core       (loading, registry, per-level loading)
  js/levels3d/index.js + <id>.js           levels     (one module per level: ground, scenery, prop/critter mapping)
  js/world3d.js                            world      (props, critters, adds, corpses, shots, water, smoke, unit states)
  js/boss3d.js                             boss       (boss view, clips per ability, modular looks, portrait)
  js/fx3d.js                               fx         (ability and ambient effects)
  blender/<name>.py -> assets/<name>.glb   assets     (one script per GLB family; common.py is read-only now)
  docs/*.md                                one per agent
```

### Camera and the 2D window

The rules use the 2D screen, a 320×180 window whose top-left is `g.cam`, for spawns, exits and aim. The 3D camera is
driven by the **same** `g.cam`: target = centre of that window, pitch about 52°, distance fitted per aspect so the
whole 320×180 ground rectangle is in frame between the HUD bands. What 2D shows, 3D shows; because of perspective 3D
also shows more beyond the far edge and the sides, so levels dress about 140 px beyond the top and 70 px beyond the
sides and bottom of the window. Level 1 keeps its current framing (its level module may override the camera).
Wrapping maps (`m.wrapW`, `m.wrapH`: the City Wall ring, the fen) draw static scenery at the wrap offsets in view and
must not interpolate entities across a wrap jump.

### Level modules: `js/levels3d/<id>.js`

The 3D twin of the 2D level `art` block, keyed by `g.map.level.id` (`clearing, forest, farms, village, wall, city,
castle, fen`). Final shape is whatever `docs/engine-core.md` documents; the intent:

```js
export default {
  id, assets: ['env_farms.glb', 'critter_cow.glb', ...],   // loaded when the level is entered
  palette: { ground: [...], fog, sky, dust, leaves },
  ground(m, ctx),            // ground material / mask for this map (roads, fields, cobbles, water beds)
  decorate(m, ctx),          // static scenery once per map: ctx.place(modelName, { x, y, rot, s }, opts)
  props:    { <kind>: spec },   // how each prop kind is shown per state (see asset names below)
  critters: { <kind>: spec }, adds: { <kind>: spec }, corpses: { <kind>: spec },
  under(g, ctx, dt, t), over(g, ctx, dt, t),   // per-frame level drawing: water, banners, cutscenes, level events
  camera(g, cam), dispose(ctx),
};
```

### Dynamic world (`world3d.js`)

- **Props** (`g.props`, hundreds, 48 kinds): instanced per model, per-instance colour for hit flash and charring,
  state changes move the instance between batches, a short fall tween for `down` with `fallA`, flames and smoke on
  `burning`, permanent scorch decals from `g.ashes`. Tall props that stand between the camera and the boss (or the
  aim point) are **dither-faded** so the fight stays readable. Unknown kind or missing model → a toon box of the
  prop's footprint (`p.w × p.h`, or `p.r`) in a colour hashed from the kind.
- **Critters** (`g.critters`): animated actors (merged single mesh); many-of-a-kind small ones (chickens, rats) may
  be rigid-instanced with a hop. Critter corpses drawn. **Adds** (`g.adds`) with real models. **King.**
- **Shots / stuck / arrows in the hide / pin**, **water** (`g.water` grid: water, rubble-filled), **smoke**
  (`g.smoke.clouds`), **craters**, hero states the demo lacks (encased in ice, burning, zapped, poisoned, squished or
  charred corpses, stun stars, AFK Z).

### Boss (`boss3d.js` + `blender/boss.py`)

One `boss.glb`. Every look option is its own skinned mesh on the shared armature, named `<slot>_<index>_<name>`
(`horns_1_ram`, `back_2_shell`, …) plus `core`; the engine shows the ones in `look` and keys the view on the whole
look. Legs: extra bone pairs for six and eight legs, solved in every clip; "None" hides the legs and lowers the body.
New clips: `tail, summon, beam, ice, charge_wind, charge_run, charge_leap, haste, pinned, stunned, fall, carry`
(final list in `docs/boss-rig.md`). Cow skin = second fur material `fur_spot`.

### Shell (`main3d.js`)

A near-verbatim copy of the 2D `main.js` (see `survey/meta.md` §8.4) importing every 2D shell module unchanged from
`/the-endgame-is-me/js/`: title + attract behind it, menus, Phenotype, Humanstiary, controls, the Hoard with its
ability preview, saves, pause, game over, level flow (`nextMap`), the secret level, the ending, New Game+. Menus,
title logo and HUD draw on the 320×180 overlay or in the DOM exactly as in 2D. Saves and settings **share the 2D
game's `bosshours.*` keys** (same rules, same save). The Humanstiary's portraits are the 3D models (`docs/humanstiary.md`); a 2D sketch shows only until its model has loaded, or where there is none. Test hook
`window.__bh3` keeps every member of the 2D `__bh` plus the demo's extras.

Renderer API the shell codes against (core provides it; feature-detect anything marked *later*):
`R.render(g, view)`, `R.reset()`, `R.setSize(w, h, dpr)`, `R.pick(cx, cy) -> {x, y}` (world px), `R.project(x, h, y)`
-> overlay px, `R.renderTo(canvas2d, g, view)` (a second game, own scene state, e.g. the Hoard preview with
`view.crop = { x: 10, y: 28, w: 240, h: 135 }`), `R.ensureLevel(id) -> Promise` (load a level's assets),
`R.levelReady(id) -> bool`, *later* `R.bossPortrait(canvas2d, look, yaw)`.

## Asset contract (additions to `../SPEC.md`)

- 1 Blender metre = 1 world px. World x → Blender +X, world y (south) → Blender −Y, up = +Z. A building's 2D front
  (its south face) faces Blender −Y. Origin at the centre of the footprint on the ground. A solid prop's footprint
  matches the rules' footprint (`p.w × p.h`, or radius `p.r`) so collisions look right.
- Scale: heroes are 6.5 tall. A door is ~8 tall, a storey ~10, a cottage ridge ~18, a barn ~24, an inn ~26, city
  houses 22–32. Where the rules give a height (wall and tower tops that shots leave from) the model matches it; the
  level survey says so.
- Files: `env_<level>.glb` holds that level's static scenery and prop-state models as separately named objects;
  `critter_<kind>.glb` one rigged critter each; `add_<kind>.glb` one add each; `hero_king.glb`.
- Object names in `env_<level>.glb`: `<kind>[_<variant>][__<state>]` — `<kind>` is the rules' prop kind name exactly;
  `<variant>` is 1..n when there are look variants (picked by `p.seed % n`); `<state>` is omitted for the intact
  model and otherwise one of `down`, `burnt`, `ruin`, `rubble`, `stage1`..`stageN` (damage stages, 1 = lightly
  damaged). Scenery that is not a prop takes any clear unique name. Names are global across files: a kind is modelled
  **once**, by the level that introduces it (farms: wheat, cabbage, hay, fence, barn, hut, cow, pig, chicken;
  village: cottage, inn, well, stall, barrel, crate, cart, villager; wall, city, castle, fen: their own kinds; the
  city set is shared with the castle yard and belongs to city).
- Budgets (triangles): crops, fence segments, barrels, crates ≤ 80; hay, wells, stalls, rubble, stumps ≤ 300;
  buildings ≤ 900 (ruins ≤ 400); towers and gates ≤ 1500; critters ≤ 900 and ≤ 10 bones, exported as **one** skinned
  mesh; adds ≤ 1400 and ≤ 12 bones; the king as a hero. These maps hold hundreds of props: stay under budget.
- Colour from material base colours named by role (`wood, thatch, plaster, stone, roof, leaf, bark, cloth_main, skin,
  fur, bone, metal, …`) and/or vertex colours. No textures. Smooth shading on organic shapes.
- Critter clips: `idle, walk, run, death` (+ what the survey calls for). Add clips: `idle, walk, attack, spawn,
  death` (+ `cast` for casters). All face +X. Looping clips loop cleanly.
- Each asset script writes `assets/README-<name>.md`: every object or file, its size, triangle count, states,
  variants, clips, and a table `rules kind → state → object name` that the level module can copy.
- Do **not** run `tools/manifest.mjs` or edit `assets/manifest.json` (the integrator does).

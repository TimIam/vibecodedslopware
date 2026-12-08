# Level 2 "The Low Wood": `js/levels3d/forest.js`

The 3D twin of `the-endgame-is-me/js/levels/forest.js` (`id: 'forest'`, 1440 × 180, scrolls in x). Rules, numbers and
layout are untouched: the trees are `g.props`, drawn by world3d; this module paints the floor, closes the wood round
the strip, dresses it, and says how the three prop kinds look. Files: `js/levels3d/forest.js` only. No asset was
rebuilt, no engine file was edited.

## What the module does

| hook | what |
|---|---|
| `assets` | `env_forest.glb` (the standing `pine/oak/bush_1..3`, grass and flowers come from `env.glb`, loaded at boot) |
| `chunk` | 512 px (two or three chunks in view) |
| `palette` | dim cool hemisphere, warm low sun, green haze; `beyond` `#1f3226`; cloud shadows at 0.75; fx colours (`dust`, `foot`, `clod`, `crack`, `leaves` with needle `#2e5a3a` and leaf `#4e7a32`) |
| `ground` | shader block, key `lowwood2`: the floor, the glades, the two deer trails, litter, edge shade (below) |
| `decorate` | border wood, both ends, understory, floor dressing: 3013 placements, 21 batches, 6–10 ms |
| `props` | `pine`, `oak`, `bush` specs (below) |
| `under` | first frame of a game on the map: `bakeGlades` (below) |
| `over` | crown fire on burning trees and bushes (`crownFire`, see Review), then sun motes over the glades in view through `ctx.glow` (30–60 points) |
| `camera` | the engine's default framing (the 2D window on `g.cam`); only the fog is set: `near = dist × 0.98`, `far = dist × 2.5`. Untouched for `crop` |
| `dispose` | frees the glade instances |

No `grass` hook, no `critters`, `adds`, `corpses`: the wood has none. No level events, banners or cutscenes exist in
2D (the survey's A6); `CHAOS 50%` / `100%`, the level card and `LEVEL CLEARED` are the shell's.

### Ground (2D `ground()` → shader)

| 2D | 3D |
|---|---|
| four greens by `vnoise(x/26)·0.55 + vnoise(x/8+30)·0.3` | the same two octaves (+ a fine one) as soft washes of `FLOOR[0..3]` (the 2D palette lifted for the 3D light) |
| two deer trails, `cy = 60 + 60k + sin(x/70 + 2.1k)·18 + sin(x/23)·4`, 5 px wide, 75% / 45% coverage, `#4a3d29 / #5a4a32` | the same centre line (`trailY(x, k)`, exported, and `lwTrail` in GLSL), width 2.3–3.8 px each side, broken up by noise, packed earth `FLOOR[8..9]`, paler down the middle |
| 4320 litter and moss pixels | slanted leaf dabs on a 2.6 px grid (10% of cells; four litter browns, 2% moss), plus `litter_*` models |
| nothing (glades are only gaps) | **glades**: an openness mask (360 × 45 texels, r = px to the nearest trunk / 40) makes the floor sunlit grass where no trunk is within about 18–36 px, brown mould and darker under the crowns, moss cushions in the shade, small drifting dabs of light where the wood is closed |
| screen edge | cool shade toward y < 24, y > 160 and both ends; the engine's fade to `beyond` outside the map |

`bakeGlades(g, ctx)` runs once per built map, in `under`, because `decorate` has no game and the rules do not keep
the glades: it stamps every `pine`/`oak` in `g.props` (any state, so a loaded save gives the same floor) and the
border trunks into the mask, then instances `grass_tuft_1..3` (swaying) and `flowers_1..2` where the wood is open
and off the trails. Before that frame the mask says "closed wood" everywhere.

### Static scenery

| what | models | where |
|---|---|---|
| far side | `pine_far_1/2`, `oak_far_1/2` (60% pines) | seven rows at y = 9, −5, −21, −40, −62, −88, −118, x −128 … 1568, taller and wider apart toward the back. Rows 0–2 cast shadows (group `far0`); rows 3–6 use the two big models, cooler and darker, no shadows (group `far1`) |
| both ends | same, group `far0` | x −128 … −9 and 1449 … 1568, y 18 … 166 (the arena stops at x 5 and 1435) |
| near side (y 165 … 264) | `fern_1..3`, `bush_1/3`, `mushrooms_*`, `litter_*`, `log_mossy`, `stump_mossy`, `root_1` | low things only, so nothing hides the bottom of the strip |
| understory of the far side and the ends | ferns, bushes, mushrooms, mossy logs, stumps, roots | y 13 … −91; deadwood only at y < 11 |
| inside the playfield | ferns (sway), mushrooms, litter | one per ~480 px² off the trails, thicker along the trail edges. Nothing that looks solid, nothing with a shadow |

Logs, stumps and roots are kept outside the arena (y < 16 or y > 160), as the asset README asks.

### Props

| kind | state | model (world3d's name resolution) | this module adds |
|---|---|---|---|
| `pine` | `up` | `pine_<seed % 4 + 1>` | scale 0.72–0.86 by seed, cool dark tint (5 tints by seed), seeded yaw (world3d default) |
| `pine` | falling (0.34 s) | the standing model tipping toward `fallA` | keeps the standing scale while it tips (see `standing()`) |
| `pine` | `down` | `pine_<seed % 2 + 1>__down`, yaw `−fallA` | scale 1 (the 2D size) |
| `pine` | `gone` + `ash` | `pine__burnt` on the scorch | scale 1 |
| `oak` | as pine | `oak_1..4`, `oak_1..2__down`, `oak__burnt` | olive and gold tints (6) |
| `bush` | `up` | `bush_1..4` | scale 1.30–1.45, 4 tints |
| `bush` | `down` | `bush_1..2__down` | `downYaw: −fallA` (the flat mat is pushed 4 px along the fall), scale 1 |
| `bush` | `gone` + `ash` | `bush__burnt` | scale 1 |

A burning tree keeps its standing model until the rules remove it and gets crown fire from this module (see Review, 1 and 2). Burning (char tint, world3d's own flames, smoke), the hit flash, the scorch decals and the dither fade of trees between the
camera and the boss are world3d's and work unchanged.

## How to stage (localhost, in the page)

```js
const B = __bh3, W = await B.world(), T = W.TEST, P = await import('/the-endgame-is-me/js/props.js');
await B.jump(2); B.freeze(true); const g = B.g, b = g.boss; g.lull = true;
const tp = (x, y = 98) => { b.x = x; b.y = y; g.cam.x = Math.max(0, Math.min(1120, x - 160)); B.step(2); };
tp(46); tp(720); tp(1400);                               // start glade, middle, east end
const near = g.props.filter(p => Math.hypot(p.x - b.x, p.y - b.y) < 120 && p.state === 'up');
near.forEach((p, i) => i % 3 === 0 ? P.knockDown(g, p, i * 0.7) : i % 3 === 1 ? P.ignite(g, p) : 0);
B.step(8);    // tipping   B.step(60): burning   B.step(600): burnt stumps on ash
g.lull = false; T.spawnDungeon(g); T.spawnRaid(g, 40, true);
B.R.debugCam = { x: b.x, y: b.y + 6, dist: 110, pitch: 0.6, h: 4 }; B.shot();
```

The same map in 2D and 3D: make `Math.random` return a constant while the run is created (`B.start()` in 3D,
`B.newRun()` in 2D), then `jump(2)` / `await __bh.level(2)`; both pages then hold the same 293 props.

## Verified (2026-12-07, headless Chrome on SwiftShader, 1280 × 720, pictures looked at)

- Same seed in 2D and 3D at the start, the middle and the east end: trees, bushes and both trails in the same
  places.
- Knocked down (tip, then the fallen model along `fallA`), burning, burnt out (stumps on scorches), a 5-man and a
  40-man among the trees, fire round a raid, an oak dither-fading in front of the boss, close-ups of the start glade
  and of a burnt patch.
- `tools/check.mjs --level 2 --frames 1500`: exit 0, no errors, no mismatches, nothing never drawn.
- Cost: empty wood 163 draw calls / 0.88 M triangles (Level 1: 154 / 0.90 M); a 40-man with the wood alight
  389 calls / 1.38 M (the heroes are about 220 of those calls; world3d's trees 26 calls / 0.31 M).

## Engine edits

None.

## Needs from others

- **core**: `decorate(m, ctx)` and `grass(m, ctx)` have no game, so anything that depends on `g.props` (here the
  glades) has to wait for the first `under`. A `ctx.g` at build time would let it use `ctx.place` / `ctx.tuft`
  (chunked) instead of its own unchunked instances.
- **world**: a spec cannot tell "falling" from "down" (`scale` is called with the prop only); this module keeps its
  own clock per prop to hold the standing scale during the tip. Passing the phase (or a `downScale` field) would be
  cleaner. The standing oaks are 3 k triangles each (0.31 M for the trees in view, shadow pass included).

## Known gaps

- At the first frame after a cold load, if `env_forest.glb` is not there yet, the engine warns once that the border
  models are missing and rebuilds the level when the file lands (the engine's normal placeholder path).
- The glade grass and flowers are one unchunked set of instances for the whole strip (9 draw calls, always
  submitted).
- Only looked at in 16:9 on low quality (software GL); high quality doubles the glade tufts and the shadow map.
- No canopy layer or light shafts (2D has `canopy: false`); the motes and the dappled floor stand in for them.
- Border trees cannot be wrecked or burnt (they are not props); they stand outside the arena.

## Review (2026-12-07, second agent; headless Chrome on SwiftShader, 1280 × 720, every picture looked at)

Played 2D and 3D side by side with the same seed (`Math.random` pinned while the run is made): seven places along
the strip (boss x 46, 240, 480, 720, 960, 1200, 1400), trees knocked down, tipping, lying, burning, burnt out, a
5-man, a 40-man, fire round the raid, the whole wood set alight, Chaos 100% → the final 40-man → `LEVEL CLEARED` →
the Hoard; close-ups of the far edge, both ends and the near side. Pictures: scratch `lv-forest/r1` … `r8`.

### Found and fixed (all in `js/levels3d/forest.js`)

| # | found | fix |
|---|---|---|
| 1 | **A burning tree turned into a 3 px burnt stump at 55% of its fire** (world3d's default for `up` + late fire is `<kind>__burnt`), while the rules still have it standing and slowing heroes and 2D draws the whole charred crown until it is gone. Bushes vanished after 1.6 s. A burning wood looked half cleared | `props.<kind>.states.up = upName`: the standing model for as long as the rules say `up` (char tint is world3d's). In the last quarter of the fire the tree sinks to half size (`sink(p)` inside `treeScale` / `bushScale`, a plain number so world3d's fade test still gets a height), so the change to the stump on the scorch is not a pop |
| 2 | **Fire hardly showed in the play view.** world3d sizes a prop's flames by its rules footprint, which for a tree is the trunk (r 2–4): one or two small tongues on an 18 px tree. In 2D every burning tree is covered in licks | `crownFire(g, ctx, t)` in `over`: for every burning `pine/oak/bush` in view, 5 tongues up the crown (bush 2), or along the trunk and crown when it lies, plus a warm glow, through `ctx.world.flame` (feature-detected). Thinned to 4, then 3 a tree when more than 30 / 70 props burn (the flame layer is shared; a whole wood alight is about 270 tongues, cap 420 on low) |
| 3 | The burnt stump and its ash mound took the tree's green tint | the tint functions return nothing for `gone` |
| 4 | One console warning on a cold load ("placed models that are not loaded …") when the level was built before `env_forest.glb` had landed | `decorate` places nothing until `pine_far_1` is there; the engine builds the level again when the file arrives. No warning in any later run |
| 5 | Looks: the floor read as a bright lawn with trees on it; nearly every gap between two trees counted as a glade, and the near edge was a sunny band | glades start at 18–36 px from a trunk (was 16–34), glade grass a step deeper and mixed at 0.66 (was 0.74), the near-side shade starts at y 150. The real glades (start, the eight random ones) still glow; the wood between is darker. Ground key is now `lowwood2` |

### Checked and found right

- Layout: the 293 props, both trails and the start glade sit where 2D has them at all seven places; fallen trees
  lie the way 2D draws them (stump at the prop, crown at the far end along `fallA`).
- No placeholder boxes in any state; nothing floats or sinks (logs, stumps, ferns, mushrooms, fallen trees and
  burnt stumps looked at from 2–6 px above the ground).
- The fight reads: 5-man, 40-man, final 40-man on a burnt-out wood; an oak in front of the boss dither-fades.
- Scenery covers the picture at both ends and beyond the far side; no pop-in while scrolling (the page is always
  letterboxed to 16:9, so other window shapes show the same framing: tried 1024 × 768, 1720 × 720, 480 × 860).
- Level flow: `CHAOS` line, 40-man, `PULL IN n`, `LEVEL CLEARED`, the Hoard opens; no errors.
- `tools/check.mjs --level 2 --frames 6000` after the last edit: exit 0, no errors, no warnings, no mismatches,
  nothing never drawn.
- Level build 5–7 ms (the 222 ms seen on the first visit is the one-off shader compile and model bake).

### Cost (low quality)

| view | draw calls | triangles |
|---|---|---|
| empty wood, seven places | 161–169 | 0.81–0.98 M |
| whole wood alight (121 props in view burning) | 165 | 0.88 M |
| final 40-man on the burnt wood | 314 | 0.94 M |
| busiest: 40-man + a 5-man + pets (50 heroes, 5 pets), fire round them | 427 | 1.35 M |

The level itself (ground, border, dressing, glades, props) stays near 160 calls; everything above that is hero and
pet views (about 5 calls each), which are the core's.

### Still open

- **Draw calls over 300 with a raid on screen** (427 at worst): hero and pet views are one draw per mesh and
  outline; nothing in this module can change it (needs instanced or merged heroes in render3d).
- **Smoke is thin next to 2D's** (world3d draws `g.smoke.clouds` as 2–3 soft puffs each); a burning wood in 2D is
  half hidden by smoke. Left alone: it is world3d's, and the thinner smoke keeps the fight readable.
- **The glade mask is baked once.** After the wood is burnt the floor keeps its dark patches under where the crowns
  were (and the glades stay glades). Reads fine with the scorches; re-baking would make the floor change under
  the player's feet.
- High quality was not looked at (software GL only); the glade tufts are still one unchunked set (9 calls).
- Prop trees do not sway (world3d's prop batches share one material without wind); border trees do not burn.
- The 3D boss and heroes are smaller on screen than in 2D (perspective and model size; boss and core agents').

### Engine edits

None. No asset was rebuilt.

### Needs from others (added by the review)

- **world**: for kinds whose footprint is a trunk (`pine`, `oak`, and wherever else they stand: farms, village,
  wall), size prop flames by the model (`bk.sx/sz`), not by `p.r`, and do not swap a standing tree for
  `__burnt` at 55%: this module now does both for itself, other levels with trees still get the stump and the
  two small tongues. A `phase` argument for `scale` (standing / falling / down) would remove the `lastUp` clock.
- **core**: instanced or merged hero views to bring a 40-man under 300 calls.
